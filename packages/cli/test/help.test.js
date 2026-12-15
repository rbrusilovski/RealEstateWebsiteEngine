import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main } from '../src/main.js';
import { COMMANDS } from '../src/commands/index.js';
import { runCli } from '../../../test/helpers/run-cli.js';

test('--help lists exactly the seven Phase 1 commands and exits 0', async () => {
  const r = await main(['--help']);
  assert.equal(r.exitCode, 0);
  assert.deepEqual(COMMANDS.map((c) => c.name), ['data validate', 'data stale', 'intake validate', 'brief validate', 'content validate', 'check', 'help']);
  for (const c of COMMANDS) assert.match(r.stdout, new RegExp(`^  ${c.name}\\s`, 'm'));
  assert.match(r.stdout, /Usage: re-engine <command>/);
  assert.equal((await main(['-h'])).exitCode, 0);
  assert.equal((await main(['help'])).stdout, r.stdout);
});

test('help <command> and <command> --help print the command usage', async () => {
  const a = await main(['help', 'help']);
  assert.equal(a.exitCode, 0);
  assert.match(a.stdout, /^Usage: re-engine help \[command\]/);
  const b = await main(['help', '--help']);
  assert.equal(b.stdout, a.stdout);
});

test('--version prints the engine version', async () => {
  const r = await main(['--version']);
  assert.equal(r.exitCode, 0);
  assert.equal(r.stdout, '0.1.0\n');
});

test('unknown command, unknown flag, missing command and unknown help topic exit 2 with usage on stderr', async () => {
  for (const argv of [['frobnicate'], ['--frob'], [], ['help', 'nope'], ['help', '--frob']]) {
    const r = await main(argv);
    assert.equal(r.exitCode, 2, argv.join(' '));
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /^re-engine: .+\nUsage: /);
  }
});

test('positional limits and errors from commands', async () => {
  const { EngineError, UsageError } = await import('../src/util/errors.js');
  const mk = (run, positionals = { min: 1, max: 1, names: ['file'] }) => ({ name: 'x y', summary: 's', usage: 're-engine x y <file>', options: {}, positionals, run });
  const ok = mk(async ({ positionals, io }) => { io.stdout(positionals[0]); return 0; });
  assert.equal((await main(['x', 'y'], { commands: [ok] })).stderr, 're-engine: missing file\nUsage: re-engine x y <file>\n');
  assert.match((await main(['x', 'y', 'a', 'b'], { commands: [ok] })).stderr, /too many arguments: b/);
  assert.equal((await main(['x', 'y', 'a'], { commands: [ok] })).stdout, 'a');
  const eng = mk(async () => { throw new EngineError('engine data invalid'); });
  assert.deepEqual(await main(['x', 'y', 'a'], { commands: [eng] }), { exitCode: 2, stdout: '', stderr: 're-engine: engine data invalid\n' });
  const boom = mk(async () => { throw new Error('kaput'); });
  assert.match((await main(['x', 'y', 'a'], { commands: [boom] })).stderr, /internal error: kaput/);
  const use = mk(async () => { throw new UsageError('bad', { usage: 'custom usage' }); });
  assert.equal((await main(['x', 'y', 'a'], { commands: [use] })).stderr, 're-engine: bad\nUsage: custom usage\n');
  const longest = [mk(async ({ io }) => { io.stdout('xy'); return 0; }, { min: 0, max: null, names: [] }), { ...mk(async ({ io }) => { io.stdout('x'); return 0; }, { min: 0, max: null, names: [] }), name: 'x' }];
  assert.equal((await main(['x', 'y'], { commands: longest })).stdout, 'xy');
  assert.equal((await main(['x', 'z'], { commands: longest })).stdout, 'x');
});

test('the binary runs in a child process', () => {
  const r = runCli(['--version']);
  assert.equal(r.code, 0);
  assert.equal(r.stdout, '0.1.0\n');
  const bad = runCli(['nope']);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /unknown command "nope"/);
});
