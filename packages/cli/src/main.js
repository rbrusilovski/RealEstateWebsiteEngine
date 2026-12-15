// re-engine entry: parse argv, dispatch through the command registry, map errors to exit 2.
import { parseArgs } from 'node:util';
import { ENGINE_VERSION } from '@website-engine/schema';
import { COMMANDS } from './commands/index.js';
import { globalHelp, commandHelp } from './commands/help.js';
import { UsageError, EngineError } from './util/errors.js';

function findCommand(argv, commands) {
  const byLength = [...commands].sort((a, b) => b.name.split(' ').length - a.name.split(' ').length);
  for (const cmd of byLength) {
    const words = cmd.name.split(' ');
    if (words.every((w, i) => argv[i] === w)) return { cmd, rest: argv.slice(words.length) };
  }
  return null;
}

/**
 * Run the CLI in-process.
 * @param {string[]} argv
 * @param {{ env?: Record<string, string|undefined>, cwd?: string, commands?: any[], plugins?: any[], getBrowser?: Function }} [ctx]
 *   `plugins`/`getBrowser` replace the default check plugins and browser provider (tests).
 * @returns {Promise<{ exitCode: number, stdout: string, stderr: string }>}
 */
export async function main(argv, { env = process.env, cwd = process.cwd(), commands = COMMANDS, plugins, getBrowser } = {}) {
  let stdout = '';
  let stderr = '';
  const io = { stdout: (s) => { stdout += s; }, stderr: (s) => { stderr += s; } };
  const done = (exitCode) => ({ exitCode, stdout, stderr });
  let usage = 're-engine <command> [options] (see re-engine --help)';

  try {
    if (argv.length === 0) throw new UsageError('missing command');
    if (argv[0] === '--help' || argv[0] === '-h') { io.stdout(globalHelp(commands)); return done(0); }
    if (argv[0] === '--version') { io.stdout(`${ENGINE_VERSION}\n`); return done(0); }
    const found = findCommand(argv, commands);
    if (!found) {
      if (argv[0].startsWith('-')) throw new UsageError(`unknown option "${argv[0]}"`);
      throw new UsageError(`unknown command "${argv.filter((a) => !a.startsWith('-')).slice(0, 2).join(' ')}"`);
    }
    const { cmd, rest } = found;
    usage = cmd.usage;
    if (rest.includes('--help') || rest.includes('-h')) { io.stdout(commandHelp(cmd)); return done(0); }
    let parsed;
    try {
      parsed = parseArgs({ args: rest, options: cmd.options, strict: true, allowPositionals: true });
    } catch (e) {
      // J1-24: for an option value Node's explanatory lines are kept ("… use '--days=-XYZ'"), so a value
      // that starts with a dash says how to pass it; other parse errors keep their first line.
      const lines = String(e.message).split('\n').filter((l) => l.trim() !== '');
      const text = e.code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE' ? lines.join(' ') : lines[0];
      throw new UsageError(text.replace(/\. To specify a positional.*$/, ''));
    }
    const { min, max } = cmd.positionals;
    if (parsed.positionals.length < min) throw new UsageError(`missing ${cmd.positionals.names[parsed.positionals.length] ?? 'argument'}`);
    if (max !== null && parsed.positionals.length > max) throw new UsageError(`too many arguments: ${parsed.positionals.slice(max).join(' ')}`);
    const extra = {};
    if (plugins) extra.plugins = plugins;
    if (getBrowser) extra.getBrowser = getBrowser;
    const code = await cmd.run({ positionals: parsed.positionals, values: parsed.values, io, env, cwd, commands, ...extra });
    return done(code);
  } catch (e) {
    if (e instanceof UsageError) {
      io.stderr(`re-engine: ${e.message}\nUsage: ${e.usage ?? usage}\n`);
      return done(2);
    }
    if (e instanceof EngineError) {
      io.stderr(`re-engine: ${e.message}\n`);
      return done(2);
    }
    io.stderr(`re-engine: internal error: ${e?.message ?? e}\n`);
    return done(2);
  }
}
