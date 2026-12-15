// Local image paths (C9): lexical containment, then existence, then realpath containment.
import fs from 'node:fs';
import path from 'node:path';
import { isWithin } from '../util/paths.js';
import { TODO_TEXT_RE } from './todo.js';

const isImageObject = (v) => v && typeof v === 'object' && !Array.isArray(v)
  && Object.hasOwn(v, 'src') && (Object.hasOwn(v, 'alt') || Object.hasOwn(v, 'rights'));

/**
 * Every local path referenced by an image object (`src`, and `original_url` when not a URL).
 * @returns {Array<{ path: Array<string|number>, value: string }>}
 */
export function imagePaths(value) {
  const out = [];
  const add = (v, p) => {
    if (typeof v !== 'string' || v.trim() === '' || TODO_TEXT_RE.test(v)) return;
    if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return; // a URL (https://...), not a local path
    out.push({ path: p, value: v });
  };
  const visit = (v, p) => {
    if (Array.isArray(v)) { v.forEach((x, i) => visit(x, [...p, i])); return; }
    if (!v || typeof v !== 'object') return;
    if (isImageObject(v)) {
      add(v.src, [...p, 'src']);
      if (Object.hasOwn(v, 'original_url')) add(v.original_url, [...p, 'original_url']);
    }
    for (const [k, x] of Object.entries(v)) visit(x, [...p, k]);
  };
  visit(value, []);
  return out;
}

/**
 * Check one referenced path relative to the entry file's directory.
 * @returns {null | { rule: 'CONTENT-PATH-ESCAPE'|'CONTENT-IMAGE-MISSING', message: string }}
 */
export function checkImagePath(siteRoot, entryAbs, value) {
  const resolved = path.resolve(path.dirname(entryAbs), value);
  if (!isWithin(siteRoot, resolved)) {
    return { rule: 'CONTENT-PATH-ESCAPE', message: `Path "${value}" resolves outside the site directory` };
  }
  if (!fs.existsSync(resolved)) {
    return { rule: 'CONTENT-IMAGE-MISSING', message: `Image file "${value}" does not exist` };
  }
  const realRoot = fs.realpathSync(siteRoot);
  const real = fs.realpathSync(resolved);
  if (!isWithin(realRoot, real)) {
    return { rule: 'CONTENT-PATH-ESCAPE', message: `Path "${value}" leads outside the site directory through a symbolic link` };
  }
  if (!fs.statSync(real).isFile()) {
    return { rule: 'CONTENT-IMAGE-MISSING', message: `Image path "${value}" is not a file` };
  }
  return null;
}
