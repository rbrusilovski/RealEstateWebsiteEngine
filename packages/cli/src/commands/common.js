// Option definitions shared by report-producing commands.

export const REPORT_OPTIONS = Object.freeze({
  format: { type: 'string', default: 'md' },
  'out-dir': { type: 'string' },
});

export const REPORT_OPTION_HELP = Object.freeze([
  ['--format md|json', 'Output format on stdout (default md).'],
  ['--out-dir DIR', 'Also write report.md and report.json into DIR (created if missing).'],
]);
