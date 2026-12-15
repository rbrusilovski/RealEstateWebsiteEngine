// `re-engine brief validate <file>` (plan 6.1); the work is `api.briefValidate`.
import path from 'node:path';
import { REPORT_OPTIONS, REPORT_OPTION_HELP, apiOptions, writeReport } from './common.js';
import { checkFormat } from '../reporters/emit.js';
import { briefValidate } from '../api.js';

export const briefValidateCommand = {
  name: 'brief validate',
  summary: 'Validate a direction brief (schema; warns when it is not approved yet).',
  usage: 're-engine brief validate <file> [--format md|json] [--out-dir DIR]',
  options: { ...REPORT_OPTIONS },
  optionHelp: [...REPORT_OPTION_HELP],
  positionals: { min: 1, max: 1, names: ['file'] },
  async run(ctx) {
    const { positionals, values, io, cwd } = ctx;
    checkFormat(values.format);
    const res = await briefValidate({ ...apiOptions(ctx), file: path.resolve(cwd, positionals[0]), label: positionals[0] });
    return writeReport(res, { values, io, cwd, display: { target: positionals[0] } });
  },
};
