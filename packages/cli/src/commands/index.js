// Command registry (ordered). `--help` lists exactly these.
import { helpCommand } from './help.js';
import { dataValidateCommand } from './data-validate.js';
import { dataStaleCommand } from './data-stale.js';

/** @type {import('../types.js').Command[]} */
export const COMMANDS = Object.freeze([
  dataValidateCommand,
  dataStaleCommand,
  helpCommand,
]);
