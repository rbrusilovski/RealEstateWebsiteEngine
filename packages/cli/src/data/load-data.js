// Discover, parse and validate data and knowledge files (plan 5.8, 6.1; C2, C4, C10, C17).
import fs from 'node:fs';
import path from 'node:path';
import {
  createDataSchemas, checkRulePolicy, checkMetaPolicy, checkKnowledgePolicy, ruleIdForIssuePath, refFile, flattenIssues, issuePath, safeParseBounded,
} from '@website-engine/schema';
import { parseYamlText } from '../io/yaml.js';
import { parseFrontmatter } from '../io/frontmatter.js';
import { walk, readTextCapped, oversizeMessage } from '../io/walk.js';
import { isWithin, toPosixRel } from '../util/paths.js';
import { toPointer } from '../util/pointer.js';
import { EngineError } from '../util/errors.js';
import { makeFinding } from '../model/finding.js';
import { cappedAdder, OVERFLOW_KEY } from '../model/cap.js';
import { createRuleRegistry, effectiveRule, producerProblem, staleDeferredMessage } from '../rules/registry.js';

const schemas = createDataSchemas();

/**
 * First line of a yaml-library message without the trailing context excerpt and without the
 * library's own ` at line N, column M` (J1-14: that position is relative to the YAML text, not the
 * file; the finding location already holds the file position).
 */
export function yamlMessage(message) {
  return String(message).split('\n')[0].replace(/:\s*$/, '').replace(/ at line \d+, column \d+$/, '');
}
const DATA_EXT = new Set(['.yaml', '.yml']);

/** J3-2: specific fixes for the file-level DATA-SCHEMA findings (the rule's own fix names a field). */
export const FILE_FIX = Object.freeze({
  symlink: 'Replace the link with a regular file inside the directory, or pass the target as an explicit file argument',
  'not-file': 'Replace it with a regular file',
  oversize: 'Split the file or shrink it below 5 MB',
});

/**
 * Rule id of a (flattened) schema issue. An unknown key is always DATA-SCHEMA (J2-8): its path may
 * contain `sources`, `confidence` or the like (e.g. `applies_to.confidence`), which must not read as a
 * provenance problem.
 */
export function issueRuleId(iss, fallback) {
  if (iss.code === 'unrecognized_keys') return 'DATA-SCHEMA';
  return ruleIdForIssuePath(iss.path, fallback);
}

/** Deep-freeze a value graph (C2: ctx.data is read-only). */
export function deepFreeze(value, seen = new WeakSet()) {
  if (value && typeof value === 'object' && !seen.has(value)) {
    seen.add(value);
    for (const v of Object.values(value)) deepFreeze(v, seen);
    Object.freeze(value);
  }
  return value;
}

/** True when the symbolic link at `abs` points at a directory (stat only; nothing is read). */
function linksToDirectory(abs) {
  try { return fs.statSync(abs).isDirectory(); } catch { return false; }
}

/**
 * List data (.yaml/.yml) and knowledge (.md) files under the given paths, sorted, as `{ abs, symlink }`.
 * README.md files and anything under `<engineRoot>/data/schema/` are skipped. J2-5: a symbolic link found
 * by a directory walk (to a `.yaml`, `.yml` or `.md` file, or to a directory) is listed with
 * `symlink: true` so the loader reports it instead of dropping it silently; it is never followed. An
 * explicit file argument is listed as a plain entry even when it is a link (the operator's choice).
 * @returns {Array<{ abs: string, symlink: boolean }>}
 */
export function discover(paths, { engineRoot } = {}) {
  const out = new Map();
  // J1-20: only the engine's generated-schema directory is skipped, not any directory named `schema`.
  const schemaDir = engineRoot ? path.join(engineRoot, 'data', 'schema') : null;
  for (const p of paths) {
    const st = fs.statSync(p);
    if (st.isFile()) { if (!out.has(p)) out.set(p, { abs: p, symlink: false }); continue; }
    for (const e of walk(p)) {
      const base = path.basename(e.file);
      if (base === 'README.md') continue;
      if (schemaDir && isWithin(schemaDir, e.abs)) continue;
      const dataLike = DATA_EXT.has(e.ext) || e.ext === '.md';
      if (e.type === 'symlink') {
        if (dataLike || linksToDirectory(e.abs)) out.set(e.abs, { abs: e.abs, symlink: true });
        continue;
      }
      if (e.type === 'file' && dataLike && !out.has(e.abs)) out.set(e.abs, { abs: e.abs, symlink: false });
    }
  }
  return [...out.values()].sort((a, b) => (a.abs < b.abs ? -1 : a.abs > b.abs ? 1 : 0));
}

/**
 * Load and validate data/knowledge files.
 * @param {string[]} paths absolute file or directory paths
 * @param {{ engineRoot: string, cwd?: string, now?: Date, meta: import('../types.js').RuleRegistry,
 *   referenceRules?: import('../types.js').RuleRegistry, crossCheck?: { plugins: Array<{ id: string, rules: string[] }> } }} opts
 *   `meta` is the registry that holds the DATA-* rule metadata used to build findings.
 * @returns {import('../types.js').DataSet & { versions: Record<string, number> }}
 */
export function loadData(paths, { engineRoot, cwd = process.cwd(), now = new Date(), meta, referenceRules, crossCheck } = {}) {
  const issues = [];
  const files = [];
  const rules = [];
  const knowledge = [];
  const versions = {};

  const where = (abs) => (isWithin(engineRoot, abs)
    ? { root: 'engine', file: toPosixRel(engineRoot, abs) }
    : { root: 'input', file: toPosixRel(cwd, abs) });
  // J3-1: the bucket cap (100 findings of one rule per file, then one overflow finding) applies to data and
  // knowledge findings too. `extra.location` may be a function, so a dropped finding's position is never
  // computed.
  const capped = cappedAdder(issues, (ruleId, location, message) => makeFinding(meta.get(ruleId), { message, location, key: OVERFLOW_KEY }));
  const report = (ruleId, abs, message, extra = {}) => {
    const rule = meta.get(ruleId);
    if (!rule) throw new EngineError(`rule ${ruleId} is missing from the engine core rules`);
    const base = where(abs);
    capped(ruleId, base, () => {
      const loc = typeof extra.location === 'function' ? extra.location() : extra.location;
      return makeFinding(rule, { message, location: { ...base, ...loc }, evidence: extra.evidence, key: extra.key, fix: extra.fix });
    });
  };
  const at = (locate, p) => {
    const { line, column } = locate(p);
    return { line, column, field: toPointer(p) };
  };

  // A YAML syntax error usually cascades; report the first one (C10: one root cause, one finding).
  const reportYaml = (abs, errors) => {
    const e = errors[0];
    const more = errors.length > 1 ? ` (${errors.length - 1} further YAML error${errors.length > 2 ? 's' : ''} may follow from it)` : '';
    report('DATA-YAML-PARSE', abs, `YAML error: ${yamlMessage(e.message)}${more}`, { location: { line: e.line, column: e.column }, key: e.code });
  };
  const checkRef = (abs, locate, p, ref) => {
    if (typeof ref !== 'string') return;
    const target = path.resolve(engineRoot, refFile(ref));
    if (!isWithin(engineRoot, target) || !fs.existsSync(target)) {
      report('DATA-UNKNOWN-REF', abs, `ref "${ref}" does not resolve to a file inside the engine`, { location: () => at(locate, p), key: p.join('.') });
    }
  };
  const checkSourceRefs = (abs, locate, base, sources) => {
    if (!Array.isArray(sources)) return;
    sources.forEach((s, i) => { if (s && typeof s === 'object') checkRef(abs, locate, [...base, 'sources', i, 'ref'], s.ref); });
  };

  for (const { abs, symlink } of discover(paths, { engineRoot })) {
    // J2-5: a symbolic link found in a walked data or knowledge tree is a blocker, never read or followed.
    if (symlink) {
      report('DATA-SCHEMA', abs, 'Symbolic link; not read (data and knowledge trees must hold regular files)', { location: { line: null }, key: 'read:symlink', fix: FILE_FIX.symlink });
      continue;
    }
    // J1-13: every data and knowledge file is read through the 5 MB cap; an oversize file is not parsed.
    // An explicit file argument may be a symbolic link (followed: the operator's choice, J1-12).
    const read = readTextCapped(abs, { allowSymlink: true });
    if (!read.ok) {
      report('DATA-SCHEMA', abs, read.reason === 'oversize' ? oversizeMessage(read.size) : 'Not a regular file; it was not read', { location: { line: null }, key: `read:${read.reason}`, fix: FILE_FIX[read.reason] ?? FILE_FIX['not-file'] });
      continue;
    }
    const { text } = read;
    if (abs.endsWith('.md')) {
      const fm = parseFrontmatter(text);
      if (!fm.hasFrontmatter) {
        report('KNOWLEDGE-FRONTMATTER', abs, 'Knowledge file has no YAML frontmatter', { location: { line: 1 } });
        continue;
      }
      if (!fm.yaml.ok) {
        reportYaml(abs, fm.yaml.errors);
        continue;
      }
      const value = fm.yaml.value;
      const r = safeParseBounded(schemas.knowledgeFrontmatter, value);
      if (!r.success) {
        const seen = new Set();
        for (const iss of flattenIssues(r.error.issues)) {
          const id = issueRuleId(iss, 'KNOWLEDGE-FRONTMATTER');
          const k = `${id}:${issuePath(iss)}`;
          if (seen.has(k)) continue;
          seen.add(k);
          report(id, abs, `${issuePath(iss) || 'frontmatter'}: ${iss.message}`, { location: () => at(fm.yaml.locate, iss.path), key: k });
        }
      }
      for (const p of checkKnowledgePolicy(value, { now })) {
        report(p.rule, abs, p.message, { location: () => at(fm.yaml.locate, p.path), key: `policy:${p.rule}` });
      }
      checkSourceRefs(abs, fm.yaml.locate, [], value?.sources);
      knowledge.push({ abs, value, locate: fm.yaml.locate, valid: r.success, ...where(abs) });
      continue;
    }

    const y = parseYamlText(text);
    if (!y.ok) {
      reportYaml(abs, y.errors);
      continue;
    }
    const doc = y.value;
    const r = schemas.parseDataFile(doc);
    // One root cause, one finding (C10): at most one finding per rule id per rule/meta scope.
    const seen = new Set();
    const scope = (p) => (p[0] === 'rules' && p.length > 1 ? `rules.${String(p[1])}` : String(p[0] ?? ''));
    if (!r.success) {
      for (const iss of flattenIssues(r.error.issues)) {
        const id = issueRuleId(iss);
        const k = `${id}:${scope(iss.path)}`;
        if (seen.has(k)) continue;
        seen.add(k);
        report(id, abs, `${issuePath(iss) || 'file'}: ${iss.message}`, { location: () => at(y.locate, iss.path), key: k });
      }
    }
    const rawMeta = doc && typeof doc === 'object' ? doc.meta : undefined;
    for (const p of checkMetaPolicy(rawMeta, { now })) {
      if (seen.has(`${p.rule}:meta`)) continue;
      seen.add(`${p.rule}:meta`);
      report(p.rule, abs, `meta: ${p.message}`, { location: () => at(y.locate, ['meta', ...p.path]), key: `meta:${p.rule}` });
    }
    if (rawMeta && typeof rawMeta === 'object') checkSourceRefs(abs, y.locate, ['meta'], rawMeta.sources);
    const rawRules = Array.isArray(doc?.rules) ? doc.rules : [];
    rawRules.forEach((rule, i) => {
      for (const p of checkRulePolicy(rule, rawMeta, { now })) {
        if (seen.has(`${p.rule}:rules.${i}`)) continue;
        seen.add(`${p.rule}:rules.${i}`);
        report(p.rule, abs, `rule ${rule?.id ?? i}: ${p.message}`, { location: () => at(y.locate, ['rules', i, ...p.path]), key: `rule:${i}:${p.rule}` });
      }
      if (rule && typeof rule === 'object') {
        checkSourceRefs(abs, y.locate, ['rules', i], rule.sources);
        if (Array.isArray(rule.knowledge)) rule.knowledge.forEach((k, j) => checkRef(abs, y.locate, ['rules', i, 'knowledge', j], k));
      }
    });

    const metaOk = safeParseBounded(schemas.meta, rawMeta);
    if (metaOk.success) {
      const m = metaOk.data;
      const rel = where(abs);
      const body = Object.fromEntries(Object.entries(doc).filter(([k]) => k !== 'meta'));
      files.push({ path: rel.file, root: rel.root, meta: m, body, abs, locate: y.locate });
      versions[m.id] = m.version;
      rawRules.forEach((rule, i) => {
        const pr = safeParseBounded(schemas.rule, rule);
        if (pr.success) rules.push({ rule: effectiveRule(pr.data, m, rel.file), abs, locate: y.locate, index: i });
      });
    }
  }

  // Duplicates: meta ids and rule ids across the loaded set.
  const metaSeen = new Map();
  for (const f of files) {
    if (metaSeen.has(f.meta.id)) {
      report('DATA-DUPLICATE-ID', f.abs, `meta.id "${f.meta.id}" is also used by ${metaSeen.get(f.meta.id)}`, { location: () => at(f.locate, ['meta', 'id']), key: `meta:${f.meta.id}` });
    } else metaSeen.set(f.meta.id, f.path);
  }
  const ruleSeen = new Map();
  for (const r of rules) {
    if (ruleSeen.has(r.rule.id)) {
      report('DATA-DUPLICATE-ID', r.abs, `rule id ${r.rule.id} is defined more than once (first in ${ruleSeen.get(r.rule.id)})`, { location: () => at(r.locate, ['rules', r.index, 'id']), key: `rule:${r.rule.id}:${r.index}` });
    } else ruleSeen.set(r.rule.id, r.rule.file);
  }
  const registry = createRuleRegistry(rules.map((r) => r.rule));

  // Knowledge rule_ids must exist in the loaded rules (or the engine's own rules).
  for (const k of knowledge) {
    const ids = Array.isArray(k.value?.rule_ids) ? k.value.rule_ids : [];
    ids.forEach((id, i) => {
      if (!registry.has(id) && !referenceRules?.has(id)) {
        report('DATA-UNKNOWN-REF', k.abs, `rule_ids: ${id} is not defined in the loaded rule data`, { location: () => at(k.locate, ['rule_ids', i]), key: `rule_ids:${id}` });
      }
    });
  }

  // Cross-checks (default engine data set only): producers and plugin-declared rules.
  if (crossCheck) {
    const pluginIds = new Set(crossCheck.plugins.map((p) => p.id));
    for (const r of rules) {
      const c = r.rule.check;
      const problem = producerProblem(r.rule, pluginIds);
      if (problem === 'unregistered') {
        report('DATA-UNKNOWN-REF', r.abs, `rule ${r.rule.id}: check "${c}" is not a known engine producer or registered check plugin`, { location: () => at(r.locate, ['rules', r.index, 'check']), key: `check:${r.rule.id}` });
      } else if (problem === 'stale-deferred') {
        // Step 2.4: a later-phase rule whose producer is registered now would be checked and listed twice.
        report('DATA-UNKNOWN-REF', r.abs, staleDeferredMessage(r.rule), { location: () => at(r.locate, ['rules', r.index, 'deferred']), key: `deferred:${r.rule.id}`, fix: 'Remove the deferred key: the phase that evaluates this rule has registered its producer.' });
      }
    }
    for (const p of crossCheck.plugins) {
      for (const id of p.rules) {
        if (!registry.has(id)) {
          const anchor = files[0];
          report('DATA-UNKNOWN-REF', anchor ? anchor.abs : engineRoot, `check plugin ${p.id} declares rule ${id}, which is missing from the rule data`, { location: { line: null }, key: `plugin:${p.id}:${id}` });
        }
      }
    }
  }

  const dataFiles = files.map(({ path: p, root, meta: m, body }) => ({ path: p, root, meta: m, body }));
  const ds = makeDataSet(dataFiles, registry, issues, versions);
  // Knowledge notes with a valid last_checked (CODE-19: `data stale` uses these, never re-reads files).
  ds.knowledge = [];
  for (const k of knowledge) {
    // YAML 1.2 core schema (J1-27): dates are strings, never Date objects.
    const date = k.value?.last_checked;
    if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) ds.knowledge.push({ path: k.file, root: k.root, last_checked: date });
  }
  return ds;
}

/** Build a DataSet value (frozen file list, lookup helpers). */
export function makeDataSet(files, registry, issues = [], versions = {}) {
  const frozen = deepFreeze(files);
  return {
    files: frozen,
    byId: (id) => frozen.find((f) => f.meta.id === id),
    byKind: (kind) => frozen.filter((f) => f.meta.kind === kind),
    rules: registry,
    issues,
    versions,
  };
}

/** Default data paths of an engine root. */
export function defaultDataPaths(engineRoot) {
  return [path.join(engineRoot, 'data'), path.join(engineRoot, 'knowledge')].filter((p) => fs.existsSync(p));
}

/**
 * Load the engine's own core rules (data/engine/core-rules.yaml) for finding metadata.
 * Throws EngineError (exit 2) when the file is missing or invalid.
 */
export function loadCoreRules(engineRoot) {
  const file = path.join(engineRoot, 'data', 'engine', 'core-rules.yaml');
  if (!fs.existsSync(file)) throw new EngineError(`engine core rules not found at ${file}`);
  const read = readTextCapped(file, { allowSymlink: true });
  if (!read.ok) throw new EngineError(`engine core rules at ${file} cannot be read (${read.reason})`);
  const y = parseYamlText(read.text);
  const r = y.ok ? schemas.parseDataFile(y.value) : null;
  if (!r || !r.success) {
    throw new EngineError('engine rule data invalid (data/engine/core-rules.yaml); run re-engine data validate data/engine/core-rules.yaml');
  }
  const m = r.data.meta;
  const reg = createRuleRegistry((r.data.rules ?? []).map((rule) => effectiveRule(rule, m, 'data/engine/core-rules.yaml')));
  return reg;
}

/**
 * Load all engine data (data/ dir) as the DataSet used by `check` and the validate commands.
 * Any issue in engine data is an EngineError (exit 2).
 */
export function loadEngineData(engineRoot, { now = new Date(), cwd } = {}) {
  const meta = loadCoreRules(engineRoot);
  const ds = loadData([path.join(engineRoot, 'data')], { engineRoot, cwd, now, meta });
  const blocking = ds.issues.filter((f) => f.severity === 'blocker');
  if (blocking.length > 0) {
    throw new EngineError(`engine rule data invalid (${blocking[0].rule} in ${blocking[0].location.file}: ${blocking[0].message}); run re-engine data validate`);
  }
  return ds;
}
