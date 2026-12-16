// `re-engine data stale [paths...] [--days N]` (plan 6.1); the work is `api.dataStale`.
import path from 'node:path';
import { REPORT_OPTIONS, REPORT_OPTION_HELP, apiOptions, writeReport } from './common.js';
import { dataDisplay } from './data-validate.js';
import { checkFormat } from '../reporters/emit.js';
import { UsageError } from '../util/errors.js';
import { dataStale, DEFAULT_STALE_DAYS } from '../api.js';

/** Parse --days. */
export function parseDays(v) {
  if (v === undefined) return undefined;
  if (!/^\d+$/.test(v)) throw new UsageError(`--days must be a whole number of days (got "${v}")`);
  return Number(v);
}

export const dataStaleCommand = {
  name: 'data stale',
  summary: 'List rules, data files and knowledge notes not verified within N days (default 90).',
  usage: 're-engine data stale [paths...] [--days N] [--format md|json] [--out-dir DIR]',
  options: { ...REPORT_OPTIONS, days: { type: 'string' } },
  optionHelp: [['--days N', `Age limit in days (default ${DEFAULT_STALE_DAYS}).`], ...REPORT_OPTION_HELP],
  positionals: { min: 0, max: null, names: ['paths'] },
  async run(ctx) {
    const { positionals, values, io, cwd } = ctx;
    const days = parseDays(values.days) ?? DEFAULT_STALE_DAYS;
    checkFormat(values.format);
    const res = await dataStale({
      ...apiOptions(ctx), paths: positionals.map((p) => path.resolve(cwd, p)), labels: positionals, days,
    });
    return writeReport(res, { values, io, cwd, display: { target: dataDisplay(positionals) } });
  },
};
