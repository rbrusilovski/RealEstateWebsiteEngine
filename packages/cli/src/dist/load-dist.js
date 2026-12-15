// Dist model (plan 6.4, C3): every regular file listed; HTML pages parsed lazily with parse5.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'parse5';
import { walk, MAX_TEXT_BYTES } from '../io/walk.js';
import { EngineError } from '../util/errors.js';
import { isWithin } from '../util/paths.js';

export const PAGE_EXTENSIONS = Object.freeze(['.html', '.htm']);
/** Default cap of `DistFile.readBytes()` (J1-7). */
export const MAX_READ_BYTES = 50 * 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true });

/** URL path a static host serves a file at: `index.html` -> `/`, `about/index.html` -> `/about/`. */
export function urlPathFor(file) {
  if (file === 'index.html' || file === 'index.htm') return '/';
  const m = /^(.*\/)index\.html?$/.exec(file);
  return m ? `/${m[1]}` : `/${file}`;
}

/** Build a Page with memoised parse5 tree and parse errors. */
export function makePage(file, abs, size) {
  const bytes = fs.readFileSync(abs);
  let html = '';
  let utf8 = true;
  try { html = decoder.decode(bytes); } catch { utf8 = false; html = bytes.toString('utf8'); }
  if (html.charCodeAt(0) === 0xfeff) html = html.slice(1);
  let parsed = null;
  const doParse = () => {
    if (!parsed) {
      const errors = [];
      const tree = parse(html, {
        sourceCodeLocationInfo: true,
        onParseError: (e) => errors.push({ code: e.code, line: e.startLine, col: e.startCol }),
      });
      parsed = { tree, errors };
    }
    return parsed;
  };
  return Object.freeze({
    file,
    urlPath: urlPathFor(file),
    size,
    html,
    utf8,
    tree: () => doParse().tree,
    parseErrors: () => doParse().errors,
  });
}

/**
 * Read a dist file's bytes with the loader's guarantees (J1-7): the path must still be a regular file
 * (not a symbolic link) whose real path is inside the dist root, and at most `maxBytes` long.
 * @returns {Buffer}
 */
export function readDistBytes(root, file, abs, { maxBytes = MAX_READ_BYTES, api = 'readBytes()' } = {}) {
  const st = fs.lstatSync(abs);
  if (st.isSymbolicLink() || !st.isFile()) throw new EngineError(`dist file ${file} is not a regular file`);
  if (!isWithin(fs.realpathSync(root), fs.realpathSync(abs))) throw new EngineError(`dist file ${file} resolves outside the dist directory`);
  if (st.size > maxBytes) throw new EngineError(`dist file ${file} is ${st.size} bytes, more than the ${maxBytes}-byte limit of ${api}`);
  return fs.readFileSync(abs);
}

/**
 * Load a dist directory.
 * @returns {{ dist: { root: string, pages: any[], files: any[] }, skipped: Array<{ file: string, reason: string }> }}
 */
export function loadDist(distDir, { maxTextBytes = MAX_TEXT_BYTES } = {}) {
  if (!fs.existsSync(distDir) || !fs.statSync(distDir).isDirectory()) {
    throw new EngineError(`dist directory not found: ${distDir}`);
  }
  const root = path.resolve(distDir);
  const pages = [];
  const files = [];
  const skipped = [];
  for (const w of walk(root, { maxTextBytes })) {
    if (w.type === 'symlink') { skipped.push({ file: w.file, reason: 'symbolic link (not followed)' }); continue; }
    if (w.oversize) { skipped.push({ file: w.file, reason: `text file larger than ${Math.round(maxTextBytes / 1048576)} MB` }); continue; }
    files.push(Object.freeze({
      file: w.file,
      ext: w.ext,
      size: w.size,
      // J2-13: readText() has the same guarantees as readBytes(), with the 5 MB text cap.
      readText: () => readDistBytes(root, w.file, w.abs, { maxBytes: MAX_TEXT_BYTES, api: 'readText()' }).toString('utf8'),
      readBytes: ({ maxBytes } = {}) => readDistBytes(root, w.file, w.abs, { maxBytes }),
    }));
    if (PAGE_EXTENSIONS.includes(w.ext)) pages.push(makePage(w.file, w.abs, w.size));
  }
  return { dist: { root, pages, files }, skipped };
}
