// `re-engine data stale [paths...] [--days N]` (plan 6.1).
import { REPORT_OPTIONS, REPORT_OPTION_HELP } from './common.js';
import { prepareDataRun, loadForRun, parseDays } from './data-shared.js';
import { staleItems, DEFAULT_STALE_DAYS } from '../data/stale.js';
import { buildReport } from '../model/report.js';
import { makeFinding } from '../model/finding.js';
import { emitReport } from '../reporters/emit.js';

export const dataStaleCommand = {
  name: 'data stale',
  summary: 'List rules, data files and knowledge notes not verified within N days (default 90).',
  usage: 're-engine data stale [paths...] [--days N] [--format md|json] [--out-dir DIR]',
  options: { ...REPORT_OPTIONS, days: { type: 'string' } },
  optionHelp: [['--days N', `Age limit in days (default ${DEFAULT_STALE_DAYS}).`], ...REPORT_OPTION_HELP],
  positionals: { min: 0, max: null, names: ['paths'] },
  async run({ positionals, values, io, env, cwd }) {
    const days = parseDays(values.days) ?? DEFAULT_STALE_DAYS;
    const run = prepareDataRun({ positionals, values, env, cwd });
    const ds = loadForRun(run, { cwd });

    // Knowledge notes with a valid date, as loaded (and size-capped) by loadData (CODE-19).
    const { knowledge } = ds;
    const roots = new Map([...ds.files.map((f) => [f.path, f.root]), ...knowledge.map((k) => [k.path, k.root])]);
    const rule = run.meta.get('DATA-STALE');
    const findings = ds.issues.slice();
    for (const it of staleItems(ds, knowledge, { now: run.now, days })) {
      const what = it.kind === 'rule' ? `rule ${it.id}` : it.kind === 'file' ? `data file ${it.id}` : 'knowledge note';
      findings.push(makeFinding(rule, {
        message: `${what} was last verified on ${it.date}, ${it.age} days ago (limit ${days})`,
        location: { root: roots.get(it.path) ?? 'engine', file: it.path, field: it.field },
        evidence: { date: it.date, age_days: it.age, limit_days: days },
        key: it.id ?? it.path,
      }));
    }
    const report = buildReport({
      kind: 'data-stale',
      now: run.now,
      inputs: { files: run.paths },
      options: { days },
      findings,
      dataVersions: ds.versions,
      rules: run.meta,
    });
    io.stdout(emitReport(report, { format: values.format, outDir: values['out-dir'], cwd, display: { target: run.display } }));
    return report.result.exit_code;
  },
};
