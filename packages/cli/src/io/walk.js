// Safe recursive directory walk: never follows symlinks, POSIX relative paths, sorted output.
import fs from 'node:fs';
import path from 'node:path';
import { EngineError } from '../util/errors.js';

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
    let listing;
    try { listing = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { throw fsError('cannot read directory', dir, e); }
    const entries = listing.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      const parts = [...relParts, e.name];
      if (e.isSymbolicLink()) {
        out.push({ file: parts.join('/'), abs, ext: path.extname(e.name).toLowerCase(), size: 0, type: 'symlink', text: false, oversize: false });
      } else if (e.isDirectory()) {
        visit(abs, parts);
      } else if (e.isFile()) {
        const ext = path.extname(e.name).toLowerCase();
        let size;
        try { ({ size } = fs.lstatSync(abs)); } catch (err) { throw fsError('cannot read', abs, err); }
        const text = textExtensions.includes(ext);
        out.push({ file: parts.join('/'), abs, ext, size, type: 'file', text, oversize: text && size > maxTextBytes });
      }
    }
  };
  visit(root, []);
  return out;
}

/**
 * Read a text file with a size cap; returns `{ ok: true, text }` or `{ ok: false, reason, size? }` with
 * reason `symlink`, `not-file` or `oversize` (the file is then never read). `allowSymlink` follows a
 * symbolic link (only for a path the operator gave explicitly).
 * @param {string} abs
 * @param {{ maxBytes?: number, allowSymlink?: boolean }} [opts]
 */
export function readTextCapped(abs, { maxBytes = MAX_TEXT_BYTES, allowSymlink = false } = {}) {
  try {
    const st = allowSymlink ? fs.statSync(abs) : fs.lstatSync(abs);
    if (st.isSymbolicLink()) return { ok: false, reason: 'symlink' };
    if (!st.isFile()) return { ok: false, reason: 'not-file', directory: st.isDirectory() };
    if (st.size > maxBytes) return { ok: false, reason: 'oversize', size: st.size };
    return { ok: true, text: fs.readFileSync(abs, 'utf8') };
  } catch (e) {
    throw fsError('cannot read', abs, e);
  }
}

/** An EngineError (exit 2) naming the path and the file-system problem (J1-19); never "internal error". */
export function fsError(action, abs, e) {
  if (e instanceof EngineError) return e;
  return new EngineError(`${action} ${abs}: ${e?.code ?? e?.message ?? e}`);
}

/** Message for a text file over the cap (J1-13). */
export function oversizeMessage(size, maxBytes = MAX_TEXT_BYTES) {
  return `File is ${size} bytes, larger than the ${Math.round(maxBytes / 1048576)} MB limit for text inputs; it was not parsed`;
}
