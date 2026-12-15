// Command registry (ordered). `--help` lists exactly these.
import { helpCommand } from './help.js';

/** @type {import('../types.js').Command[]} */
export const COMMANDS = Object.freeze([
  helpCommand,
]);
