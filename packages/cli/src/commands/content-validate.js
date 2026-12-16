// `re-engine content validate <site-dir>` (plan 6.1); the work is `api.contentValidate`.
import path from 'node:path';
import { REPORT_OPTIONS, REPORT_OPTION_HELP, apiOptions, writeReport } from './common.js';
import { checkFormat } from '../reporters/emit.js';
import { contentValidate } from '../api.js';

export const contentValidateCommand = {
  name: 'content validate',
  summary: 'Validate a site content directory: schemas, layout, references, images and TODOs.',
  usage: 're-engine content validate <site-dir> [--format md|json] [--out-dir DIR]',
  options: { ...REPORT_OPTIONS },
  optionHelp: [...REPORT_OPTION_HELP],
  positionals: { min: 1, max: 1, names: ['site-dir'] },
  async run(ctx) {
    const { positionals, values, io, cwd } = ctx;
    checkFormat(values.format);
    const res = await contentValidate({ ...apiOptions(ctx), siteDir: path.resolve(cwd, positionals[0]), label: positionals[0] });
    return writeReport(res, { values, io, cwd, display: { target: positionals[0] } });
  },
};
