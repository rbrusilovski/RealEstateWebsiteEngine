// Safe recursive directory walk: never follows symlinks, POSIX relative paths, sorted output.
import fs from 'node:fs';
import path from 'node:path';

export const TEXT_EXTENSIONS = Object.freeze(['.html', '.htm', '.css', '.js', '.mjs', '.svg', '.json', '.xml', '.txt', '.webmanifest', '.yaml', '.yml', '.md']);
export const MAX_TEXT_BYTES = 5 * 1024 * 1024;

/**
 * @typedef {{ file: string, abs: string, ext: string, size: number, type: 'file'|'symlink', text: boolean, oversize: boolean }} WalkEntry
 */

/**
 * Walk `root` recursively. Symlinks (to files or directories) are returned as `type: 'symlink'` and
 * never followed. Text files over `maxTextBytes` are flagged `oversize`.
 * @param {string} root
 * @param {{ maxTextBytes?: number, textExtensions?: readonly string[] }} [opts]
 * @returns {WalkEntry[]}
 */
export function walk(root, { maxTextBytes = MAX_TEXT_BYTES, textExtensions = TEXT_EXTENSIONS } = {}) {
  const out = [];
  const visit = (dir, relParts) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      const parts = [...relParts, e.name];
      if (e.isSymbolicLink()) {
        out.push({ file: parts.join('/'), abs, ext: path.extname(e.name).toLowerCase(), size: 0, type: 'symlink', text: false, oversize: false });
      } else if (e.isDirectory()) {
        visit(abs, parts);
      } else if (e.isFile()) {
        const ext = path.extname(e.name).toLowerCase();
        const { size } = fs.lstatSync(abs);
        const text = textExtensions.includes(ext);
        out.push({ file: parts.join('/'), abs, ext, size, type: 'file', text, oversize: text && size > maxTextBytes });
      }
    }
  };
  visit(root, []);
  return out;
}

/**
 * Read a text file with a size cap; returns `{ ok: true, text }` or `{ ok: false, reason }`.
 * @param {string} abs
 * @param {{ maxBytes?: number }} [opts]
 */
export function readTextCapped(abs, { maxBytes = MAX_TEXT_BYTES } = {}) {
  const st = fs.lstatSync(abs);
  if (st.isSymbolicLink()) return { ok: false, reason: 'symlink' };
  if (st.size > maxBytes) return { ok: false, reason: 'oversize' };
  return { ok: true, text: fs.readFileSync(abs, 'utf8') };
}
