// `re-engine intake validate <file>` (plan 6.1).
import { REPORT_OPTIONS, REPORT_OPTION_HELP } from './common.js';
import { prepareValidate, requirePath, reportTodoDrafts, finishValidate } from './validate-shared.js';
import { findingSink, loadSiteDoc, reportIssues } from '../site/load-site.js';
import { toPosixRel } from '../util/paths.js';
import { runValidatePlugins } from '../checks/runner.js';
import { defaultPlugins } from '../checks/index.js';

/** Validate one intake file; returns its findings (schema blockers and TODO warnings). */
export function validateIntake(abs, { rules, cwd }) {
  const { findings, add } = findingSink(rules, 'input');
  const doc = loadSiteDoc(abs, 'intake', toPosixRel(cwd, abs), { allowSymlink: true });
  if (doc.error) add('INTAKE-SCHEMA', { message: doc.error.message, location: { file: doc.file, line: doc.error.line, column: doc.error.column } });
  reportIssues(add, 'INTAKE-SCHEMA', doc.file, doc.locate, doc.issues);
  if (doc.raw !== undefined) reportTodoDrafts(add, doc);
  return { findings, doc };
}

export const intakeValidateCommand = {
  name: 'intake validate',
  summary: 'Validate a client intake file (schema; TODO values are warnings).',
  usage: 're-engine intake validate <file> [--format md|json] [--out-dir DIR]',
  options: { ...REPORT_OPTIONS },
  optionHelp: [...REPORT_OPTION_HELP],
  positionals: { min: 1, max: 1, names: ['file'] },
  async run({ positionals, values, io, env, cwd, plugins = defaultPlugins, getBrowser }) {
    const run = prepareValidate({ values, env });
    const abs = requirePath(cwd, positionals[0]);
    const { findings, doc } = validateIntake(abs, { rules: run.rules, cwd });
    // C12: plugins registered for intake-validate run when the intake parsed and validated.
    const intake = doc.data ? Object.freeze({ file: doc.file, data: doc.data, raw: doc.raw }) : null;
    const extra = await runValidatePlugins({ engineRoot: run.root, now: run.now, command: 'intake-validate', inputs: { intake }, plugins, getBrowser });
    return finishValidate({ kind: 'intake-validate', now: run.now, rules: run.rules, files: [abs], findings, values, io, cwd, display: positionals[0], plugins: extra });
  },
};
