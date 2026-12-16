import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseDocument } from 'yaml';

/** Copy a fixture directory into a fresh temp dir; returns the copy's path. */
export function copyFixture(src, prefix = 're-engine-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dest = path.join(dir, path.basename(src));
  fs.cpSync(src, dest, { recursive: true, verbatimSymlinks: true });
  return dest;
}

export function removeCopy(dest) {
  fs.rmSync(path.dirname(dest), { recursive: true, force: true });
}

function splitFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw new Error('no frontmatter');
  return { yaml: m[1], body: m[2] };
}

/**
 * Edit a YAML file or the frontmatter of a Markdown file in place.
 * `edit(doc)` receives a yaml Document (use doc.setIn / doc.deleteIn) and may return nothing.
 */
export function editYaml(file, edit) {
  const text = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.md')) {
    const { yaml, body } = splitFrontmatter(text);
    const doc = parseDocument(yaml);
    edit(doc);
    fs.writeFileSync(file, `---\n${String(doc)}---\n${body}`);
  } else {
    const doc = parseDocument(text);
    edit(doc);
    fs.writeFileSync(file, String(doc));
  }
}

/** Replace the Markdown body (after the frontmatter) of a file. */
export function setBody(file, body) {
  const { yaml } = splitFrontmatter(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, `---\n${yaml}\n---\n${body}`);
}

/** The pinned test clock's date (`RE_ENGINE_NOW=2026-12-15T12:00:00Z`). */
export const PINNED_DATE = '2026-12-15';

/**
 * Phase 2 Step 5.4: in a copy of harbor-solo-tx, date its active listing (412-heron-way) and its statistic claim
 * (homes-closed-2025) `date`, so compliance.staleness reports nothing (its market report, data_as_of 2026-12-05,
 * is already current at the pinned clock). At the pinned
 * clock the real fixture gives one TX-LISTING-STATUS-STALE and one STAT-STALE warn (asserted in
 * compliance-staleness.test.js); tests about other behaviour use this to keep their exact expectations. Files the
 * copy no longer holds are skipped.
 * @param {string} site path of the harbor copy
 * @param {string} [date]
 */
export function freshenHarborDates(site, date = PINNED_DATE) {
  const edits = [
    ['content/listings/412-heron-way.md', ['status_date']],
    ['content/claims/homes-closed-2025.yaml', ['source', 'as_of']],
  ];
  for (const [rel, at] of edits) {
    const file = path.join(site, rel);
    if (fs.existsSync(file)) editYaml(file, (d) => d.setIn(at, date));
  }
}
