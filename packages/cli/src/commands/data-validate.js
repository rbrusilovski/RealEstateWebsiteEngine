// `re-engine data validate [paths...]` (plan 6.1); the work is `api.dataValidate`.
import path from 'node:path';
import { REPORT_OPTIONS, REPORT_OPTION_HELP, apiOptions, writeReport } from './common.js';
import { checkFormat } from '../reporters/emit.js';
import { dataValidate } from '../api.js';

/** Display name of the data paths in the Markdown header. */
export const dataDisplay = (positionals) => (positionals.length === 0 ? 'data, knowledge (engine defaults)' : positionals.join(', '));

export const dataValidateCommand = {
  name: 'data validate',
  summary: 'Validate engine data files and knowledge notes (schema, provenance policy, references).',
  usage: 're-engine data validate [paths...] [--format md|json] [--out-dir DIR]',
  description: 'Default paths: the engine data/ and knowledge/ directories. With default paths, rule producers are cross-checked against the check plugin registry (the producer of a later-phase rule must not be registered yet).',
  options: { ...REPORT_OPTIONS },
  optionHelp: [...REPORT_OPTION_HELP],
  positionals: { min: 0, max: null, names: ['paths'] },
  async run(ctx) {
    const { positionals, values, io, cwd } = ctx;
    checkFormat(values.format);
    const res = await dataValidate({
      ...apiOptions(ctx), paths: positionals.map((p) => path.resolve(cwd, p)), labels: positionals,
    });
    return writeReport(res, { values, io, cwd, display: { target: dataDisplay(positionals) } });
  },
};
