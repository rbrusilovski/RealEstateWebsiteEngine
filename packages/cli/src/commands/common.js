// Option definitions and output shared by report-producing commands. The work itself is in `../api.js`.
import path from 'node:path';
import { emitReport } from '../reporters/emit.js';

export const REPORT_OPTIONS = Object.freeze({
  format: { type: 'string', default: 'md' },
  'out-dir': { type: 'string' },
});

export const REPORT_OPTION_HELP = Object.freeze([
  ['--format md|json', 'Output format on stdout (default md).'],
  ['--out-dir DIR', 'Also write report.md and report.json into DIR (created if missing).'],
]);

/** Common API options from a command's run context (paths in the API are absolute). */
export function apiOptions({ env, cwd, plugins, getBrowser }) {
  const opts = { env, cwd: path.resolve(cwd) };
  if (plugins) opts.plugins = plugins;
  if (getBrowser) opts.getBrowser = getBrowser;
  return opts;
}

/** Render an API result to stdout (and --out-dir); returns the exit code. */
export function writeReport({ report, exitCode }, { values, io, cwd, display }) {
  io.stdout(emitReport(report, { format: values.format, outDir: values['out-dir'], cwd, display }));
  return exitCode;
}
