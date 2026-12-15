// `re-engine brief validate <file>` (plan 6.1).
import { REPORT_OPTIONS, REPORT_OPTION_HELP } from './common.js';
import { prepareValidate, requirePath, reportTodoDrafts, finishValidate } from './validate-shared.js';
import { findingSink, loadSiteDoc, reportIssues } from '../site/load-site.js';
import { toPosixRel } from '../util/paths.js';

/** Validate one direction brief; returns its findings. */
export function validateBrief(abs, { rules, cwd }) {
  const { findings, add } = findingSink(rules, 'input');
  const doc = loadSiteDoc(abs, 'brief', toPosixRel(cwd, abs), { allowSymlink: true });
  if (doc.error) add('BRIEF-SCHEMA', { message: doc.error.message, location: { file: doc.file, line: doc.error.line, column: doc.error.column } });
  reportIssues(add, 'BRIEF-SCHEMA', doc.file, doc.locate, doc.issues);
  const raw = doc.raw;
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.approved_by === undefined) {
    add('BRIEF-UNAPPROVED', { message: 'The brief has no approved_by; it is a draft until the operator or the rubric reviewer approves it', location: { file: doc.file, line: 1 } });
  }
  if (raw !== undefined) reportTodoDrafts(add, doc);
  return { findings, doc };
}

export const briefValidateCommand = {
  name: 'brief validate',
  summary: 'Validate a direction brief (schema; warns when it is not approved yet).',
  usage: 're-engine brief validate <file> [--format md|json] [--out-dir DIR]',
  options: { ...REPORT_OPTIONS },
  optionHelp: [...REPORT_OPTION_HELP],
  positionals: { min: 1, max: 1, names: ['file'] },
  async run({ positionals, values, io, env, cwd }) {
    const run = prepareValidate({ values, env });
    const abs = requirePath(cwd, positionals[0]);
    const { findings } = validateBrief(abs, { rules: run.rules, cwd });
    return finishValidate({ kind: 'brief-validate', now: run.now, rules: run.rules, files: [abs], findings, values, io, cwd, display: positionals[0] });
  },
};
