// Suppressions (plan 6.5, C8): load suppressions.yaml, validate entries, mark matching findings.
import fs from 'node:fs';
import { createSuppressionsSchema, BRIEF_REF_RE, flattenIssues, safeParseBounded } from '@website-engine/schema';
import { parseYamlText, SITE_YAML } from '../io/yaml.js';
import { readTextCapped, MAX_TEXT_BYTES } from '../io/walk.js';
import { isWithin } from '../util/paths.js';
import { compileGlob } from '../io/glob.js';
import { EngineError } from '../util/errors.js';
import { toPointer } from '../util/pointer.js';
import { yamlMessage } from '../data/load-data.js';

const schemas = createSuppressionsSchema();
export const SUPPRESSIONS_FILE = 'suppressions.yaml';

/** Parse a brief_ref (`a.b[0].c`) into path segments. */
export function parseBriefRef(ref) {
  if (typeof ref !== 'string' || !BRIEF_REF_RE.test(ref)) return null;
  const out = [];
  for (const m of ref.matchAll(/([a-z_][a-z0-9_]*)|\[(\d+)\]/g)) out.push(m[1] !== undefined ? m[1] : Number(m[2]));
  return out;
}

/** Resolve a brief_ref against the raw brief: own properties only, array indices within length (C8). */
export function resolveBriefRef(brief, ref) {
  const segs = parseBriefRef(ref);
  if (!segs) return false;
  let cur = brief;
  for (const s of segs) {
    if (typeof s === 'number') {
      if (!Array.isArray(cur) || s >= cur.length) return false;
      cur = cur[s];
    } else {
      if (!cur || typeof cur !== 'object' || Array.isArray(cur) || !Object.hasOwn(cur, s)) return false;
      cur = cur[s];
    }
  }
  return cur !== undefined;
}

/**
 * Load suppressions.yaml. File-level problems (a symbolic link or a real path outside the site (J1-12),
 * a file over 5 MB (J1-13), YAML, structure) throw EngineError (exit 2).
 * @param {string|null} file
 * @param {{ realRoot?: string }} [opts] real path of the site root
 * @returns {{ entries: any[], locate: Function } | null}
 */
export function loadSuppressions(file, { realRoot } = {}) {
  if (!file) return null;
  const read = readTextCapped(file);
  if (!read.ok && read.reason === 'symlink') throw new EngineError('suppressions.yaml is a symbolic link; it was not read (it must be a regular file inside the site)');
  if (!read.ok && read.reason === 'oversize') throw new EngineError(`suppressions.yaml is ${read.size} bytes, larger than the ${MAX_TEXT_BYTES / 1048576} MB limit; it was not parsed`);
  if (!read.ok) throw new EngineError(`suppressions.yaml is not a regular file: ${file}`);
  if (realRoot && !isWithin(realRoot, fs.realpathSync(file))) throw new EngineError('suppressions.yaml leads outside the site directory; it was not read');
  const y = parseYamlText(read.text, SITE_YAML);
  if (!y.ok) {
    const e = y.errors[0];
    throw new EngineError(`suppressions.yaml is not valid YAML (line ${e.line ?? '?'}): ${yamlMessage(e.message)}`);
  }
  const r = safeParseBounded(schemas.file, y.value);
  if (!r.success) {
    const iss = flattenIssues(r.error.issues)[0];
    throw new EngineError(`suppressions.yaml is malformed: ${iss.path.join('.') || '(root)'}: ${iss.message}`);
  }
  return { entries: y.value.suppressions, locate: y.locate };
}

/** Compile a target's globs once (J1-17). */
export function compileTarget(target) {
  return {
    page: target.page !== undefined ? compileGlob(target.page) : null,
    file: target.file !== undefined ? compileGlob(target.file) : null,
  };
}

/** True when every key given in `target` matches the finding. `compiled` comes from compileTarget. */
export function targetMatches(target, f, compiled = compileTarget(target)) {
  if (target.finding !== undefined && target.finding !== f.id) return false;
  if (compiled.page && (f.location.page === null || !compiled.page(f.location.page))) return false;
  if (compiled.file && (f.location.file === null || !compiled.file(f.location.file))) return false;
  if (target.selector !== undefined && target.selector !== f.location.selector) return false;
  return true;
}

/**
 * Apply suppressions to findings in place; returns the SUPPRESSION-* findings to add.
 * @param {any[]} findings
 * @param {{ entries: any[], locate: Function } | null} supp
 * @param {{ rules: any, brief: any, now: Date, makeSiteFinding: (ruleId: string, f: object) => any }} ctx
 */
export function applySuppressions(findings, supp, { rules, brief, now, makeSiteFinding }) {
  const out = [];
  if (!supp) return out;
  const today = now.toISOString().slice(0, 10);
  supp.entries.forEach((raw, i) => {
    const at = (p = []) => {
      const { line, column } = supp.locate(['suppressions', i, ...p]);
      return { file: SUPPRESSIONS_FILE, line, column, field: toPointer(['suppressions', i, ...p]) };
    };
    const invalid = (message, p) => out.push(makeSiteFinding('SUPPRESSION-INVALID', { message: `Suppression ${i + 1}: ${message}; entry ignored`, location: at(p), key: `invalid:${i}` }));
    const r = safeParseBounded(schemas.entry, raw);
    if (!r.success) {
      const iss = flattenIssues(r.error.issues)[0];
      invalid(`${iss.path.join('.') || 'entry'}: ${iss.message}`, iss.path);
      return;
    }
    const e = r.data;
    const rule = rules.get(e.rule);
    if (!rule) return invalid(`rule ${e.rule} is not a known rule`, ['rule']);
    if (!brief) return invalid(`brief_ref ${e.brief_ref} cannot be checked because the site has no valid brief.yaml`, ['brief_ref']);
    if (!resolveBriefRef(brief, e.brief_ref)) return invalid(`brief_ref ${e.brief_ref} does not exist in brief.yaml`, ['brief_ref']);
    if (e.expires && e.expires < today) return invalid(`expired on ${e.expires}`, ['expires']);
    if (rule.non_suppressible) {
      out.push(makeSiteFinding('SUPPRESSION-NOT-ALLOWED', { message: `Suppression ${i + 1}: rule ${e.rule} cannot be suppressed; matching findings stay open`, location: at(['rule']), key: `not-allowed:${i}` }));
      return;
    }
    let matched = 0;
    const compiled = compileTarget(e.target);
    for (const f of findings) {
      if (f.status !== 'open' || f.rule !== e.rule || f.severity === 'confirm') continue;
      if (!targetMatches(e.target, f, compiled)) continue;
      f.status = 'suppressed';
      f.suppression = { justification: e.justification, brief_ref: e.brief_ref, added_by: e.added_by, date: e.date, expires: e.expires ?? null };
      matched += 1;
    }
    if (matched === 0) {
      out.push(makeSiteFinding('SUPPRESSION-UNUSED', { message: `Suppression ${i + 1} for ${e.rule} matched no finding`, location: at(['target']), key: `unused:${i}` }));
    }
  });
  return out;
}
