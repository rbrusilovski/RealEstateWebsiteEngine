// Command registry (ordered). `--help` lists exactly these.
import { helpCommand } from './help.js';
import { dataValidateCommand } from './data-validate.js';
import { dataStaleCommand } from './data-stale.js';
import { intakeValidateCommand } from './intake-validate.js';
import { briefValidateCommand } from './brief-validate.js';
import { contentValidateCommand } from './content-validate.js';
import { checkCommand } from './check.js';

/** @type {import('../types.js').Command[]} */
export const COMMANDS = Object.freeze([
  dataValidateCommand,
  dataStaleCommand,
  intakeValidateCommand,
  briefValidateCommand,
  contentValidateCommand,
  checkCommand,
  helpCommand,
]);
