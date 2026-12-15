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
