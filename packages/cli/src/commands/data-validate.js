// `re-engine data validate [paths...]` (plan 6.1).
import { REPORT_OPTIONS, REPORT_OPTION_HELP } from './common.js';
import { prepareDataRun, loadForRun } from './data-shared.js';
import { buildReport } from '../model/report.js';
import { emitReport } from '../reporters/emit.js';
import { defaultPlugins } from '../checks/index.js';

/** Validate data and knowledge files; returns { findings, dataVersions, files }. */
export function validateData(run, { cwd, plugins = defaultPlugins } = {}) {
  const ds = loadForRun(run, { cwd, plugins: plugins.map((p) => ({ id: p.id, rules: p.rules })) });
  return { findings: ds.issues, dataVersions: ds.versions, dataSet: ds };
}

export const dataValidateCommand = {
  name: 'data validate',
  summary: 'Validate engine data files and knowledge notes (schema, provenance policy, references).',
  usage: 're-engine data validate [paths...] [--format md|json] [--out-dir DIR]',
  description: 'Default paths: the engine data/ and knowledge/ directories. With default paths, rule producers are cross-checked against the check plugin registry.',
  options: { ...REPORT_OPTIONS },
  optionHelp: [...REPORT_OPTION_HELP],
  positionals: { min: 0, max: null, names: ['paths'] },
  async run({ positionals, values, io, env, cwd, plugins = defaultPlugins }) {
    const run = prepareDataRun({ positionals, values, env, cwd });
    const { findings, dataVersions } = validateData(run, { cwd, plugins });
    const report = buildReport({
      kind: 'data-validate',
      now: run.now,
      inputs: { files: run.paths },
      options: {},
      findings,
      dataVersions,
      rules: run.meta,
    });
    io.stdout(emitReport(report, { format: values.format, outDir: values['out-dir'], cwd, display: { target: run.display } }));
    return report.result.exit_code;
  },
};
