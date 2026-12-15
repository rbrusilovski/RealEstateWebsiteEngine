// `re-engine content validate <site-dir>` (plan 6.1).
import fs from 'node:fs';
import { REPORT_OPTIONS, REPORT_OPTION_HELP } from './common.js';
import { prepareValidate, requirePath, reportTodoDrafts, finishValidate } from './validate-shared.js';
import { findingSink, loadSite } from '../site/load-site.js';
import { EngineError } from '../util/errors.js';
import { runValidatePlugins } from '../checks/runner.js';
import { defaultPlugins } from '../checks/index.js';

/** Validate the content of a site directory; returns { findings, site }. */
export function validateContent(siteAbs, { rules }) {
  const site = loadSite(siteAbs, { rules });
  const { findings, add } = findingSink(rules, 'site');
  for (const list of site.entries.values()) for (const e of list) if (e.raw !== undefined) reportTodoDrafts(add, e);
  return { findings: [...site.issues, ...findings], site };
}

export const contentValidateCommand = {
  name: 'content validate',
  summary: 'Validate a site content directory: schemas, layout, references, images and TODOs.',
  usage: 're-engine content validate <site-dir> [--format md|json] [--out-dir DIR]',
  options: { ...REPORT_OPTIONS },
  optionHelp: [...REPORT_OPTION_HELP],
  positionals: { min: 1, max: 1, names: ['site-dir'] },
  async run({ positionals, values, io, env, cwd, plugins = defaultPlugins, getBrowser }) {
    const run = prepareValidate({ values, env });
    const abs = requirePath(cwd, positionals[0], 'site directory');
    if (!fs.statSync(abs).isDirectory()) throw new EngineError(`not a directory: ${positionals[0]}`);
    const { findings, site } = validateContent(abs, { rules: run.rules });
    // C12: plugins registered for content-validate run with the loaded site model.
    const extra = await runValidatePlugins({ engineRoot: run.root, now: run.now, command: 'content-validate', inputs: { site }, plugins, getBrowser });
    return finishValidate({ kind: 'content-validate', now: run.now, files: [abs], findings, values, io, cwd, display: positionals[0], plugins: extra });
  },
};
