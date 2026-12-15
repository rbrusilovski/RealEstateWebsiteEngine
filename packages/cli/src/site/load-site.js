// Load a client site directory into a SiteModel (plan 5.2, 6.4; C7, C9, C11).
import fs from 'node:fs';
import path from 'node:path';
import {
  createContentSchemas, createIntakeSchema, createBriefSchema, SITE_LAYOUT, SITE_FILES, SITE_ENTRY_ID, SLUG_RE,
  flattenIssues,
} from '@website-engine/schema';
import { parseYamlText } from '../io/yaml.js';
import { parseFrontmatter } from '../io/frontmatter.js';
import { walk } from '../io/walk.js';
import { toPosixRel } from '../util/paths.js';
import { toPointer } from '../util/pointer.js';
import { EngineError } from '../util/errors.js';
import { makeFinding } from '../model/finding.js';
import { brokenRefs } from './refs.js';
import { imagePaths, checkImagePath } from './images.js';
import { yamlMessage } from '../data/load-data.js';

const content = createContentSchemas();
const DIR_TO_COLLECTION = new Map(Object.entries(SITE_LAYOUT).map(([name, def]) => [def.dir.split('/')[1], name]));

/**
 * Builds findings for site-relative locations.
 * @param {import('../types.js').RuleRegistry} rules
 * @param {string} root 'site' | 'input'
 */
export function findingSink(rules, root = 'site') {
  const findings = [];
  const add = (ruleId, f) => {
    const rule = rules.get(ruleId);
    if (!rule) throw new EngineError(`rule ${ruleId} is missing from the engine core rules`);
    findings.push(makeFinding(rule, { ...f, location: { root, ...f.location } }));
  };
  return { findings, add };
}

/** Report schema issues of `result` against a document located by `locate`. */
export function reportIssues(add, ruleId, file, locate, issues) {
  const seen = new Set();
  for (const iss of flattenIssues(issues)) {
    const field = toPointer(iss.path);
    const k = `${field}|${iss.message}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const { line, column } = locate(iss.path);
    add(ruleId, {
      message: `${iss.path.length ? `${iss.path.join('.')}: ` : ''}${iss.message}`,
      location: { file, line, column, field },
      key: k,
    });
  }
}

/**
 * Parse one YAML document or Markdown frontmatter file.
 * @returns {{ ok: boolean, raw: any, locate: Function, body?: string, bodyStartLine?: number, error?: { message: string, line: number|null, column: number|null } }}
 */
export function parseDocumentFile(abs) {
  const text = fs.readFileSync(abs, 'utf8');
  const noLocate = () => ({ line: null, column: null });
  if (abs.endsWith('.md')) {
    const fm = parseFrontmatter(text);
    if (!fm.hasFrontmatter) return { ok: false, raw: undefined, locate: noLocate, error: { message: 'Markdown entry has no YAML frontmatter (--- ... ---)', line: 1, column: 1 } };
    if (!fm.yaml.ok) {
      const e = fm.yaml.errors[0];
      return { ok: false, raw: undefined, locate: noLocate, error: { message: `YAML error: ${yamlMessage(e.message)}`, line: e.line, column: e.column } };
    }
    return { ok: true, raw: fm.yaml.value, locate: fm.yaml.locate, body: fm.body, bodyStartLine: fm.bodyStartLine };
  }
  const y = parseYamlText(text);
  if (!y.ok) {
    const e = y.errors[0];
    return { ok: false, raw: undefined, locate: noLocate, error: { message: `YAML error: ${yamlMessage(e.message)}`, line: e.line, column: e.column } };
  }
  return { ok: true, raw: y.value, locate: y.locate };
}

/**
 * Load and validate a single intake or brief file.
 * @param {'intake'|'brief'} kind
 * @returns {{ file: string, abs: string, raw: any, data: any|null, locate: Function, issues: Array<{ path: any[], message: string }>, error?: object }}
 */
export function loadSiteDoc(abs, kind, relFile) {
  const schema = kind === 'intake' ? createIntakeSchema() : createBriefSchema();
  const doc = parseDocumentFile(abs);
  const out = { file: relFile, abs, raw: doc.raw, data: null, locate: doc.locate, issues: [], error: doc.error };
  if (!doc.ok) return out;
  const r = schema.safeParse(doc.raw);
  if (r.success) out.data = r.data;
  else out.issues = r.error.issues;
  return out;
}

/**
 * Load a site directory.
 * @param {string} siteDir absolute path
 * @param {{ rules: import('../types.js').RuleRegistry, docs?: boolean }} opts
 *   `docs`: also load intake.yaml and brief.yaml (check runs); content validate leaves them out.
 * @returns {import('../types.js').SiteModel}
 */
export function loadSite(siteDir, { rules, docs = false } = {}) {
  if (!fs.existsSync(siteDir) || !fs.statSync(siteDir).isDirectory()) {
    throw new EngineError(`site directory not found: ${siteDir}`);
  }
  const root = path.resolve(siteDir);
  const { findings, add } = findingSink(rules, 'site');
  const entries = new Map(Object.keys(SITE_LAYOUT).map((c) => [c, []]));
  const contentDir = path.join(root, SITE_FILES.content);
  const files = fs.existsSync(contentDir) ? walk(contentDir) : [];
  const siteFiles = [];

  for (const w of files) {
    const rel = `${SITE_FILES.content}/${w.file}`;
    const parts = w.file.split('/');
    const collection = parts.length === 2 ? DIR_TO_COLLECTION.get(parts[0]) : undefined;
    if (w.type === 'symlink') {
      add('CONTENT-LAYOUT', { message: `Symbolic link ${rel} is not followed; content files must be regular files`, location: { file: rel } });
      continue;
    }
    if (!collection) {
      const what = parts.length === 1 ? 'File directly under content/' : DIR_TO_COLLECTION.has(parts[0]) ? 'Nested directory in a collection' : `Unknown directory content/${parts[0]}/`;
      add('CONTENT-LAYOUT', { message: `${what}: ${rel} is not part of the site layout`, location: { file: rel } });
      continue;
    }
    const def = SITE_LAYOUT[collection];
    const ext = path.extname(parts[1]);
    const id = path.basename(parts[1], ext);
    if (ext !== def.ext) {
      add('CONTENT-LAYOUT', { message: `${rel}: collection ${collection} holds ${def.ext} files only`, location: { file: rel } });
      continue;
    }
    if (collection === 'site') {
      siteFiles.push({ rel, abs: w.abs, id });
      continue;
    }
    if (!SLUG_RE.test(id)) {
      add('CONTENT-LAYOUT', { message: `${rel}: entry id "${id}" must be lower-case words joined by hyphens`, location: { file: rel } });
      continue;
    }
    entries.get(collection).push({ id, collection, file: rel, abs: w.abs });
  }

  // The site collection: exactly content/site/site.yaml.
  const siteEntry = siteFiles.find((f) => f.id === SITE_ENTRY_ID);
  if (!siteEntry) {
    add('CONTENT-LAYOUT-SITE-MISSING', { message: 'content/site/site.yaml is missing; every site needs exactly one site entry', location: { file: 'content/site/site.yaml' } });
  }
  for (const f of siteFiles) {
    if (f.id !== SITE_ENTRY_ID) {
      add('CONTENT-LAYOUT-SITE-MISSING', { message: `${f.rel}: the site collection holds one entry, content/site/site.yaml`, location: { file: f.rel } });
    }
  }
  if (siteEntry) entries.get('site').push({ id: SITE_ENTRY_ID, collection: 'site', file: siteEntry.rel, abs: siteEntry.abs });

  // Parse and validate every entry.
  for (const [collection, list] of entries) {
    const def = SITE_LAYOUT[collection];
    const schema = content[def.schemaKey];
    for (const e of list) {
      const doc = parseDocumentFile(e.abs);
      Object.assign(e, { raw: doc.raw, locate: doc.locate, body: doc.body, bodyStartLine: doc.bodyStartLine, data: null, valid: false });
      if (!doc.ok) {
        add('CONTENT-SCHEMA', { message: doc.error.message, location: { file: e.file, line: doc.error.line, column: doc.error.column } });
        continue;
      }
      const r = schema.safeParse(doc.raw);
      if (r.success) {
        e.data = r.data;
        e.valid = true;
      } else {
        reportIssues(add, 'CONTENT-SCHEMA', e.file, doc.locate, r.error.issues);
      }
      if (def.body === 'required' && !(doc.body ?? '').trim()) {
        add('CONTENT-SCHEMA', { message: `${collection} entries need a Markdown body after the frontmatter`, location: { file: e.file, line: doc.bodyStartLine ?? null }, key: 'body' });
      }
    }
  }

  // References between entries.
  for (const b of brokenRefs(entries)) {
    const { line, column } = b.entry.locate(b.path);
    add('CONTENT-REF', {
      message: `${b.path.join('.')}: no ${b.target} entry with id "${b.value}" (expected content/${b.target}/${b.value}${SITE_LAYOUT[b.target].ext})`,
      location: { file: b.entry.file, line, column, field: toPointer(b.path) },
    });
  }

  // Local image paths.
  for (const list of entries.values()) {
    for (const e of list) {
      if (e.raw === undefined) continue;
      for (const p of imagePaths(e.raw)) {
        const problem = checkImagePath(root, e.abs, p.value);
        if (!problem) continue;
        const { line, column } = e.locate(p.path);
        add(problem.rule, { message: `${p.path.join('.')}: ${problem.message}`, location: { file: e.file, line, column, field: toPointer(p.path) } });
      }
    }
  }

  const model = {
    root,
    config: entries.get('site')[0]?.data ?? null,
    entries,
    intake: null,
    intakeDoc: null,
    brief: null,
    briefDoc: null,
    suppressions: null,
    suppressionsFile: fs.existsSync(path.join(root, SITE_FILES.suppressions)) ? path.join(root, SITE_FILES.suppressions) : null,
    issues: findings,
  };

  if (docs) {
    for (const [kind, ruleId] of [['intake', 'INTAKE-SCHEMA'], ['brief', 'BRIEF-SCHEMA']]) {
      const abs = path.join(root, SITE_FILES[kind]);
      if (!fs.existsSync(abs)) continue;
      const d = loadSiteDoc(abs, kind, toPosixRel(root, abs));
      if (d.error) add(ruleId, { message: d.error.message, location: { file: d.file, line: d.error.line, column: d.error.column } });
      reportIssues(add, ruleId, d.file, d.locate, d.issues);
      model[kind] = d.data;
      model[`${kind}Doc`] = d;
    }
  }
  return model;
}

/** All loaded documents of a site (entries plus intake and brief), for scans such as TODOs. */
export function siteDocuments(site) {
  const docs = [];
  for (const list of site.entries.values()) for (const e of list) if (e.raw !== undefined) docs.push(e);
  for (const d of [site.intakeDoc, site.briefDoc]) if (d && d.raw !== undefined) docs.push(d);
  return docs;
}
