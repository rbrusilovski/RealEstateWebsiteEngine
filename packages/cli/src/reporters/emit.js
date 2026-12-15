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
 * Render one format; a RangeError (a string too long for V8) becomes an EngineError (exit 2) that names
 * the finding count (J3-1), never an internal error.
 */
export function renderFormat(report, format, { display, headerLines } = {}) {
  try {
    return format === 'json' ? renderJson(report) : renderMarkdown(report, { display, headerLines });
  } catch (e) {
    if (e instanceof RangeError) throw new EngineError(`report too large to render (${report.findings.length} findings)`);
    throw e;
  }
}

/**
 * Render the report to stdout text and write report.md/report.json into outDir when given. Only the
 * `--format` written to stdout is rendered, and both formats only with `--out-dir` (J3-1).
 * @returns {string} stdout text
 */
export function emitReport(report, { format = 'md', outDir, cwd = process.cwd(), display, headerLines } = {}) {
  if (!outDir) return renderFormat(report, format, { display, headerLines });
  const md = renderFormat(report, 'md', { display, headerLines });
  const json = renderFormat(report, 'json');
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
  return format === 'json' ? json : md;
}
