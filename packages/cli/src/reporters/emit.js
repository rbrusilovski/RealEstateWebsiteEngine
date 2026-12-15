// Shared output for every report-producing command: stdout in --format, optional --out-dir files.
import fs from 'node:fs';
import path from 'node:path';
import { renderJson } from './json.js';
import { renderMarkdown } from './markdown.js';
import { UsageError, EngineError } from '../util/errors.js';

export const FORMATS = Object.freeze(['md', 'json']);

export function checkFormat(format) {
  if (!FORMATS.includes(format)) throw new UsageError(`--format must be md or json, got "${format}"`);
  return format;
}

/**
 * Render the report to stdout text and write report.md/report.json into outDir when given.
 * @returns {string} stdout text
 */
export function emitReport(report, { format = 'md', outDir, cwd = process.cwd(), display, headerLines } = {}) {
  const md = renderMarkdown(report, { display, headerLines });
  const json = renderJson(report);
  if (outDir) {
    const dir = path.resolve(cwd, outDir);
    // J1-19: a bad --out-dir is an operator error that names the path, not an internal error.
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch (e) {
      throw new EngineError(`--out-dir ${outDir}: cannot create the directory ${dir} (${e?.code ?? e?.message})`);
    }
    for (const [name, text] of [['report.md', md], ['report.json', json]]) {
      try {
        fs.writeFileSync(path.join(dir, name), text);
      } catch (e) {
        throw new EngineError(`--out-dir ${outDir}: cannot write ${path.join(dir, name)} (${e?.code ?? e?.message})`);
      }
    }
  }
  return format === 'json' ? json : md;
}
