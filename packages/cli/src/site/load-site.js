// Load a client site directory into a SiteModel (plan 5.2, 6.4; C7, C9, C11).
import fs from 'node:fs';
import path from 'node:path';
import {
  createContentSchemas, createIntakeSchema, createBriefSchema, SITE_LAYOUT, SITE_FILES, SITE_ENTRY_ID, SLUG_RE,
  flattenIssues, safeParseBounded,
} from '@website-engine/schema';
import { parseYamlText, SITE_YAML } from '../io/yaml.js';
import { parseFrontmatter } from '../io/frontmatter.js';
import { walk, readTextCapped, oversizeMessage } from '../io/walk.js';
import { toPosixRel, isWithin } from '../util/paths.js';
import { toPointer } from '../util/pointer.js';
import { EngineError } from '../util/errors.js';
import { makeFinding } from '../model/finding.js';
import { cappedAdder, OVERFLOW_KEY } from '../model/cap.js';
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
  // J2-11, J3-1: at most 100 findings of one rule per file and page, then one overflow finding.
  const capped = cappedAdder(findings, (ruleId, location, message) => makeFinding(rules.get(ruleId), { message, location, key: OVERFLOW_KEY }));
  const add = (ruleId, f) => {
    const rule = rules.get(ruleId);
    if (!rule) throw new EngineError(`rule ${ruleId} is missing from the engine core rules`);
    const location = { root, ...f.location };
    capped(ruleId, location, () => makeFinding(rule, { ...f, location }));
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

/** lstat that answers null for a path that does not exist (a dangling symlink still exists). */
export function lstatOrNull(abs) {
  try { return fs.lstatSync(abs); } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
    throw e;
  }
}

/**
 * Parse one YAML document or Markdown frontmatter file. The file is read through the 5 MB cap (J1-13)
 * and, unless `allowSymlink` (an explicit command argument), never through a symbolic link or from a
 * real path outside `realRoot` (J1-12).
 * @param {string} abs
 * @param {{ allowSymlink?: boolean, realRoot?: string }} [opts]
 * @returns {{ ok: boolean, raw: any, locate: Function, body?: string, bodyStartLine?: number, tooLarge?: boolean, escape?: boolean, error?: { message: string, line: number|null, column: number|null } }}
 */
export function parseDocumentFile(abs, { allowSymlink = false, realRoot } = {}) {
  const noLocate = () => ({ line: null, column: null });
  const read = readTextCapped(abs, { allowSymlink });
  if (!read.ok && read.reason === 'oversize') {
    return { ok: false, raw: undefined, locate: noLocate, tooLarge: true, error: { message: oversizeMessage(read.size), line: null, column: null } };
  }
  if (!read.ok && read.reason === 'symlink') {
    return { ok: false, raw: undefined, locate: noLocate, escape: true, error: { message: 'File is a symbolic link; it was not read', line: null, column: null } };
  }
  if (!read.ok) throw new EngineError(`${abs} is ${read.directory ? 'a directory' : 'not a regular file'}; expected a file`);
  if (realRoot && !isWithin(realRoot, fs.realpathSync(abs))) {
    return { ok: false, raw: undefined, locate: noLocate, escape: true, error: { message: 'File resolves outside the site directory; it was not read', line: null, column: null } };
  }
  const { text } = read;
  if (abs.endsWith('.md')) {
    const fm = parseFrontmatter(text, SITE_YAML);
    if (!fm.hasFrontmatter) return { ok: false, raw: undefined, locate: noLocate, error: { message: 'Markdown entry has no YAML frontmatter (--- ... ---)', line: 1, column: 1 } };
    if (!fm.yaml.ok) {
      const e = fm.yaml.errors[0];
      return { ok: false, raw: undefined, locate: noLocate, error: { message: `YAML error: ${yamlMessage(e.message)}`, line: e.line, column: e.column } };
    }
    return { ok: true, raw: fm.yaml.value, locate: fm.yaml.locate, body: fm.body, bodyStartLine: fm.bodyStartLine };
  }
  const y = parseYamlText(text, SITE_YAML);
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
export function loadSiteDoc(abs, kind, relFile, { allowSymlink = false, realRoot } = {}) {
  const schema = kind === 'intake' ? createIntakeSchema() : createBriefSchema();
  const doc = parseDocumentFile(abs, { allowSymlink, realRoot });
  const out = { file: relFile, abs, raw: doc.raw, data: null, locate: doc.locate, issues: [], error: doc.error, escape: Boolean(doc.escape) };
  if (!doc.ok) return out;
  const r = safeParseBounded(schema, doc.raw);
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
  const realRoot = fs.realpathSync(root);
  const { findings, add } = findingSink(rules, 'site');
  const entries = new Map(Object.keys(SITE_LAYOUT).map((c) => [c, []]));
  const contentDir = path.join(root, SITE_FILES.content);
  // J1-12: content/ and everything under it must be real files and directories inside the site.
  const contentStat = lstatOrNull(contentDir);
  let contentEscaped = false;
  if (contentStat?.isSymbolicLink() || (contentStat?.isDirectory() && !isWithin(realRoot, fs.realpathSync(contentDir)))) {
    contentEscaped = true;
    add('CONTENT-PATH-ESCAPE', { message: `${SITE_FILES.content}/ is a symbolic link or leads outside the site directory; nothing under it was read`, location: { file: SITE_FILES.content } });
  } else if (contentStat && !contentStat.isDirectory()) {
    throw new EngineError(`${path.join(siteDir, SITE_FILES.content)} is not a directory`);
  }
  const files = contentStat && !contentEscaped ? walk(contentDir) : [];
  const siteFiles = [];
  // J2-6: collections whose directory is a symbolic link; their ids are unknown, so references into
  // them are not reported (one root cause, one finding: the CONTENT-PATH-ESCAPE).
  const opaqueCollections = new Set();
  let siteEscaped = false;

  for (const w of files) {
    const rel = `${SITE_FILES.content}/${w.file}`;
    const parts = w.file.split('/');
    const collection = parts.length === 2 ? DIR_TO_COLLECTION.get(parts[0]) : undefined;
    if (w.type === 'symlink') {
      add('CONTENT-PATH-ESCAPE', { message: `${rel} is a symbolic link; it was not read (content files and directories must be regular files inside the site)`, location: { file: rel } });
      // J2-6: classify the link so dependent findings do not cascade; it is recorded but never read.
      if (parts.length === 1 && DIR_TO_COLLECTION.has(parts[0])) {
        const c = DIR_TO_COLLECTION.get(parts[0]);
        opaqueCollections.add(c);
        if (c === 'site') siteEscaped = true;
      } else if (collection) {
        const ext = path.extname(parts[1]);
        const id = path.basename(parts[1], ext);
        if (ext === SITE_LAYOUT[collection].ext && (collection === 'site' ? id === SITE_ENTRY_ID : SLUG_RE.test(id))) {
          if (collection === 'site') siteEscaped = true;
          entries.get(collection).push({ id, collection, file: rel, abs: w.abs, escaped: true });
        }
      }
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
  if (!siteEntry && !contentEscaped && !siteEscaped) {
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
      if (e.escaped) {
        // J2-6: present but not read; its CONTENT-PATH-ESCAPE is already reported.
        Object.assign(e, { raw: undefined, locate: () => ({ line: null, column: null }), body: undefined, bodyStartLine: undefined, data: null, valid: false });
        continue;
      }
      const doc = parseDocumentFile(e.abs, { realRoot });
      Object.assign(e, { raw: doc.raw, locate: doc.locate, body: doc.body, bodyStartLine: doc.bodyStartLine, data: null, valid: false });
      if (!doc.ok) {
        const ruleId = doc.tooLarge ? 'CONTENT-FILE-TOO-LARGE' : doc.escape ? 'CONTENT-PATH-ESCAPE' : 'CONTENT-SCHEMA';
        add(ruleId, { message: doc.error.message, location: { file: e.file, line: doc.error.line, column: doc.error.column } });
        continue;
      }
      const r = safeParseBounded(schema, doc.raw);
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
  for (const b of brokenRefs(entries, { opaque: opaqueCollections })) {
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
    suppressionsFile: lstatOrNull(path.join(root, SITE_FILES.suppressions)) ? path.join(root, SITE_FILES.suppressions) : null,
    realRoot,
    issues: findings,
  };

  if (docs) {
    for (const [kind, ruleId] of [['intake', 'INTAKE-SCHEMA'], ['brief', 'BRIEF-SCHEMA']]) {
      const abs = path.join(root, SITE_FILES[kind]);
      if (!lstatOrNull(abs)) continue;
      const d = loadSiteDoc(abs, kind, toPosixRel(root, abs), { realRoot });
      if (d.escape) {
        // J1-12: never read; the document stays absent.
        add('CONTENT-PATH-ESCAPE', { message: `${d.file} is a symbolic link or leads outside the site directory; it was not read`, location: { file: d.file } });
        continue;
      }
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
