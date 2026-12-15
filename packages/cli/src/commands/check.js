// `re-engine check <dist>` (plan 6.1, 6.4); the work is `api.check`.
import path from 'node:path';
import { REPORT_OPTIONS, REPORT_OPTION_HELP, apiOptions, writeReport } from './common.js';
import { UsageError } from '../util/errors.js';
import { checkFormat } from '../reporters/emit.js';
import { check } from '../api.js';

export const checkCommand = {
  name: 'check',
  summary: 'Run check plugins over a built site (dist), optionally with its site directory.',
  usage: 're-engine check <dist> [--site DIR] [--only LIST] [--release] [--no-browser] [--format md|json] [--out-dir DIR]',
  description: 'Exit 0 when nothing blocks, 1 on an open blocker or unacknowledged confirm finding, 2 on a usage or runtime error (missing input, crashed check, browser unavailable).',
  options: {
    ...REPORT_OPTIONS,
    site: { type: 'string' },
    only: { type: 'string' },
    release: { type: 'boolean', default: false },
    'no-browser': { type: 'boolean', default: false },
  },
  optionHelp: [
    ['--site DIR', 'Client site directory (content, intake, brief, suppressions).'],
    ['--only LIST', 'Comma-separated check plugin ids or tags to run (not with --release).'],
    ['--release', 'Also run release gates (requires --site; cannot be combined with --only).'],
    ['--no-browser', 'Skip browser checks (each reports BROWSER-SKIPPED, a blocker).'],
    ...REPORT_OPTION_HELP,
  ],
  positionals: { min: 1, max: 1, names: ['dist'] },
  async run(ctx) {
    const { positionals, values, io, cwd } = ctx;
    checkFormat(values.format);
    if (values.release && !values.site) throw new UsageError('--release requires --site');
    // J1-1: a release run is the full gate; selecting plugins would skip release gates silently.
    if (values.release && values.only !== undefined) throw new UsageError('--release and --only cannot be combined: a release check runs every check plugin');
    const only = values.only === undefined ? [] : values.only.split(',').map((s) => s.trim()).filter(Boolean);
    if (values.only !== undefined && only.length === 0) throw new UsageError('--only needs at least one plugin id or tag');
    const distArg = positionals[0];
    const res = await check({
      ...apiOptions(ctx),
      dist: path.resolve(cwd, distArg),
      site: values.site ? path.resolve(cwd, values.site) : null,
      labels: { dist: distArg, site: values.site },
      only,
      release: values.release,
      browser: !values['no-browser'],
    });
    return writeReport(res, { values, io, cwd, display: { target: distArg, site: values.site ?? null } });
  },
};
