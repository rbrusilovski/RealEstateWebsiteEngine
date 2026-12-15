// `re-engine help [command]`.
import { UsageError } from '../util/errors.js';
import { ENGINE_VERSION } from '@website-engine/schema';

/** Global help text listing every registered command. */
export function globalHelp(commands) {
  const width = Math.max(...commands.map((c) => c.name.length));
  const lines = [
    `re-engine ${ENGINE_VERSION} — validators and checkers for the real estate website engine`,
    '',
    'Usage: re-engine <command> [options]',
    '',
    'Commands:',
    ...commands.map((c) => `  ${c.name.padEnd(width)}  ${c.summary}`),
    '',
    'Global options:',
    '  --help, -h   Show help (also: re-engine <command> --help, re-engine help <command>).',
    '  --version    Print the version.',
    '',
    'Exit codes: 0 pass, 1 blocker or unacknowledged confirm finding, 2 usage or runtime error.',
    'Environment: RE_ENGINE_NOW (pin the clock), RE_ENGINE_ROOT (engine root), RE_ENGINE_CHROMIUM (Phase 3).',
  ];
  return `${lines.join('\n')}\n`;
}

/** Help text for one command. */
export function commandHelp(cmd) {
  const lines = [`Usage: ${cmd.usage}`, '', cmd.summary];
  if (cmd.description) lines.push('', cmd.description);
  if (cmd.optionHelp?.length) {
    const width = Math.max(...cmd.optionHelp.map(([f]) => f.length));
    lines.push('', 'Options:', ...cmd.optionHelp.map(([f, d]) => `  ${f.padEnd(width)}  ${d}`));
  }
  return `${lines.join('\n')}\n`;
}

export const helpCommand = {
  name: 'help',
  summary: 'Show help for re-engine or for one command.',
  usage: 're-engine help [command]',
  options: {},
  optionHelp: [],
  positionals: { min: 0, max: null, names: ['command'] },
  async run({ positionals, io, commands }) {
    if (positionals.length === 0) {
      io.stdout(globalHelp(commands));
      return 0;
    }
    const name = positionals.join(' ');
    const cmd = commands.find((c) => c.name === name);
    if (!cmd) throw new UsageError(`unknown command "${name}"`);
    io.stdout(commandHelp(cmd));
    return 0;
  },
};
