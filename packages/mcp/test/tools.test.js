// Step 1.3: the validate and check MCP tools. Spawned tests speak the wire protocol through
// test/helpers/stdio-client.js (no shared code with src/) and compare each tool's report with the CLI's
// `--format json` output on the same inputs and clock; in-process tests call the handlers directly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { runCli, DEFAULT_NOW } from '../../../test/helpers/run-cli.js';
import { MCP_BIN, startServer } from './helpers/stdio-client.js';
import { createServer, missingDependencyText } from '../src/server.js';
import { TOOLS, CLI_ONLY } from '../src/tools/index.js';
import {
  reportResult, errorResult, runTool, rejectUnknown, ToolArgumentError,
} from '../src/tools/validate.js';
import { COMMANDS } from '../../cli/src/commands/index.js';

const HARBOR = fixture('clients', 'harbor-solo-tx');
const MINIMAL = fixture('html', 'minimal');
const DATA = path.join(REPO_ROOT, 'data');
const ENV = { RE_ENGINE_NOW: DEFAULT_NOW };
const COMMAND_NAMES = ['data_validate', 'data_stale', 'intake_validate', 'brief_validate', 'content_validate', 'check'];
const LOOKUP_NAMES = ['compliance_requirements', 'team_name_check', 'fair_housing_lint', 'rule_info']; // Step 6.5
const NAMES = [...COMMAND_NAMES, ...LOOKUP_NAMES];
const INIT = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'tools-test', version: '0.0.0' } };

/** Each tool on the harbor fixture, the CLI command line that mirrors it and the report kind. */
const CASES = [
  { name: 'data_validate', args: {}, cli: ['data', 'validate'], kind: 'data-validate' },
  { name: 'data_stale', args: { paths: [DATA] }, cli: ['data', 'stale', 'data'], kind: 'data-stale' },
  { name: 'intake_validate', args: { file: path.join(HARBOR, 'intake.yaml') }, cli: ['intake', 'validate', 'test/fixtures/clients/harbor-solo-tx/intake.yaml'], kind: 'intake-validate' },
  { name: 'brief_validate', args: { file: path.join(HARBOR, 'brief.yaml') }, cli: ['brief', 'validate', 'test/fixtures/clients/harbor-solo-tx/brief.yaml'], kind: 'brief-validate' },
  { name: 'content_validate', args: { site_dir: HARBOR }, cli: ['content', 'validate', 'test/fixtures/clients/harbor-solo-tx'], kind: 'content-validate' },
  { name: 'check', args: { dist: MINIMAL, site: HARBOR }, cli: ['check', 'test/fixtures/html/minimal', '--site', 'test/fixtures/clients/harbor-solo-tx'], kind: 'check' },
];

/** A report without timings, which differ between two runs. */
function withoutDurations(report) {
  const copy = structuredClone(report);
  for (const c of copy.checks ?? []) delete c.duration_ms;
  return copy;
}

async function started(opts = {}) {
  const c = startServer({ ...opts, env: { ...ENV, ...opts.env } });
  const init = await c.request('initialize', INIT);
  assert.equal(init.result.serverInfo.name, 'website-engine');
  c.notify('notifications/initialized');
  return c;
}

const callOver = async (c, name, args) => (await c.request('tools/call', { name, arguments: args })).result;

// ---------------------------------------------------------------- spawned server (wire protocol)

test('stdio: tools/list lists the ten tools with closed object input schemas and no internals', async () => {
  const c = await started();
  try {
    const { result } = await c.request('tools/list');
    assert.deepEqual(result.tools.map((t) => t.name), NAMES);
    for (const t of result.tools) {
      assert.equal(typeof t.description, 'string');
      assert.equal(t.inputSchema.type, 'object');
      assert.equal(t.inputSchema.$schema, 'https://json-schema.org/draft/2020-12/schema');
      assert.equal(t.inputSchema.additionalProperties, false);
      assert.equal(t.handler, undefined);
      assert.equal(t.cliCommand, undefined, 'cliCommand is registry data, not part of tools/list');
    }
    const check = result.tools.find((t) => t.name === 'check');
    assert.deepEqual(check.inputSchema.required, ['dist']);
  } finally {
    await c.close();
  }
});

test('stdio: each tool on the harbor fixture returns the CLI report of its command', async () => {
  const c = await started();
  try {
    for (const { name, args, cli, kind } of CASES) {
      const res = await callOver(c, name, args);
      assert.equal(res.isError, undefined, `${name}: ${res.content?.[0]?.text}`);
      assert.equal(res.content[0].type, 'text');
      const fromText = JSON.parse(res.content[0].text);
      assert.deepEqual(res.structuredContent, fromText, `${name}: structuredContent equals the JSON text`);
      assert.equal(res.structuredContent.kind, kind, `${name} returns a ${kind} report`);
      const run = runCli([...cli, '--format', 'json']);
      assert.ok([0, 1].includes(run.code), `${cli.join(' ')} exited ${run.code}: ${run.stderr}`);
      assert.equal(res.structuredContent.result.exit_code, run.code, `${name}: exit code as the CLI`);
      assert.deepEqual(withoutDurations(res.structuredContent), withoutDurations(run.json()), `${name}: same report as ${cli.join(' ')}`);
    }
  } finally {
    await c.close();
  }
});

test('stdio: check on minimal with site harbor deep-equals `re-engine check --format json`', async () => {
  const c = await started();
  try {
    const res = await callOver(c, 'check', { dist: MINIMAL, site: HARBOR });
    const run = runCli(['check', 'test/fixtures/html/minimal', '--site', 'test/fixtures/clients/harbor-solo-tx', '--format', 'json']);
    assert.equal(run.code, 0, run.stderr);
    assert.equal(res.isError, undefined);
    assert.deepEqual(withoutDurations(res.structuredContent), withoutDurations(run.json()));
    assert.equal(res.structuredContent.generated_at, '2026-12-15T12:00:00.000Z');
  } finally {
    await c.close();
  }
});

test('stdio: a relative path and a missing directory each return isError naming the problem', async () => {
  const c = await started();
  try {
    const rel = await callOver(c, 'check', { dist: 'test/fixtures/html/minimal' });
    assert.equal(rel.isError, true);
    assert.match(rel.content[0].text, /dist must be an absolute path, got "test\/fixtures\/html\/minimal"/);
    assert.equal(rel.structuredContent, undefined);

    const missingDist = path.join(REPO_ROOT, 'test', 'fixtures', 'no-such-dist');
    const missing = await callOver(c, 'check', { dist: missingDist });
    assert.equal(missing.isError, true);
    assert.match(missing.content[0].text, /dist directory not found: .*no-such-dist/);

    const missingSite = await callOver(c, 'content_validate', { site_dir: path.join(REPO_ROOT, 'no-such-site') });
    assert.equal(missingSite.isError, true);
    assert.match(missingSite.content[0].text, /site directory not found: .*no-such-site/);

    const relFile = await callOver(c, 'intake_validate', { file: 'intake.yaml' });
    assert.equal(relFile.isError, true);
    assert.match(relFile.content[0].text, /file must be an absolute path/);
  } finally {
    await c.close();
  }
});

test('stdio: check writes no file without out_dir, and report.md and report.json only into out_dir', async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-mcp-cwd-'));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-mcp-out-'));
  const c = await started({ cwd });
  try {
    const plain = await callOver(c, 'check', { dist: MINIMAL, site: HARBOR });
    assert.equal(plain.isError, undefined);
    assert.equal(plain.content.length, 1);
    assert.deepEqual(fs.readdirSync(cwd), [], 'no file written in the working directory');

    const dir = path.join(out, 'reports');
    const res = await callOver(c, 'check', { dist: MINIMAL, site: HARBOR, out_dir: dir });
    assert.equal(res.isError, undefined);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['report.json', 'report.md']);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')), res.structuredContent);
    assert.match(fs.readFileSync(path.join(dir, 'report.md'), 'utf8'), /harbor-solo-tx/);
    assert.match(res.content[1].text, /^Wrote .*report\.md and .*report\.json\.$/);
    assert.deepEqual(fs.readdirSync(cwd), []);
  } finally {
    await c.close();
    fs.rmSync(cwd, { recursive: true, force: true });
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('stdio: intake_validate carries the broker-review line for harbor-solo-tx and willamette-solo-or (review round 1, C3)', async () => {
  const c = await started();
  try {
    for (const [site, exit] of [[HARBOR, 0], [fixture('clients', 'willamette-solo-or'), 1]]) {
      const res = await callOver(c, 'intake_validate', { file: path.join(site, 'intake.yaml') });
      assert.equal(res.isError, undefined, res.content?.[0]?.text);
      assert.equal(res.structuredContent.result.exit_code, exit, site);
      assert.equal(res.structuredContent.disclaimer, 'Compliance checklist for review by your broker of record. Not legal advice.', site);
      assert.ok(res.structuredContent.findings.every((f) => f.category !== 'compliance'), site);
    }
  } finally {
    await c.close();
  }
});

test('stdio: check with broker_checklist and out_dir writes the same broker-checklist.md as the CLI (Step 6.1)', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-mcp-broker-'));
  const c = await started();
  try {
    const dist = path.join(REPO_ROOT, 'test', 'fixtures', 'html', 'compliance', 'tx-good', 'dist');
    const mcpDir = path.join(out, 'mcp');
    const res = await callOver(c, 'check', { dist, site: HARBOR, out_dir: mcpDir, broker_checklist: true });
    assert.equal(res.isError, undefined, res.content?.[0]?.text);
    assert.deepEqual(fs.readdirSync(mcpDir).sort(), ['broker-checklist.md', 'report.json', 'report.md']);
    assert.match(res.content[1].text, /^Wrote .*report\.md, .*report\.json and .*broker-checklist\.md\.$/);
    assert.equal(res.structuredContent.disclaimer, 'Compliance checklist for review by your broker of record. Not legal advice.');

    const cliDir = path.join(out, 'cli');
    const run = runCli(['check', 'test/fixtures/html/compliance/tx-good/dist', '--site', 'test/fixtures/clients/harbor-solo-tx', '--out-dir', cliDir, '--broker-checklist']);
    assert.equal(run.code, 0, run.stderr);
    const mcpText = fs.readFileSync(path.join(mcpDir, 'broker-checklist.md'), 'utf8');
    assert.ok(mcpText.startsWith('# Broker checklist\n'));
    assert.equal(mcpText, fs.readFileSync(path.join(cliDir, 'broker-checklist.md'), 'utf8'));

    for (const [args, re] of [
      [{ dist, out_dir: mcpDir, broker_checklist: true }, /broker_checklist requires site/],
      [{ dist, site: HARBOR, broker_checklist: true }, /broker_checklist requires out_dir/],
      [{ dist, site: HARBOR, out_dir: mcpDir, broker_checklist: 'yes' }, /broker_checklist must be true or false/],
    ]) {
      const bad = await callOver(c, 'check', args);
      assert.equal(bad.isError, true);
      assert.match(bad.content[0].text, re);
    }
  } finally {
    await c.close();
    fs.rmSync(out, { recursive: true, force: true });
  }
});

/**
 * Review round 1, C13 (roadmap §1.8 write rule): for each of report.md, report.json and broker-checklist.md,
 * a symlink at that name in out_dir, to an existing file and to a missing one, makes `check` an isError
 * result naming the path; the existing target keeps its content and the missing one is not created.
 * @param {(args: object) => Promise<any>} callCheck
 */
async function assertSymlinkedOutputsRefused(callCheck) {
  for (const name of ['report.md', 'report.json', 'broker-checklist.md']) {
    for (const existing of [true, false]) {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-mcp-nofollow-'));
      try {
        const out = path.join(root, 'out');
        const victim = path.join(root, 'victim');
        fs.mkdirSync(out);
        fs.mkdirSync(victim);
        fs.writeFileSync(path.join(victim, 'secret.txt'), 'ORIGINAL');
        const target = path.join(victim, existing ? 'secret.txt' : 'new.md');
        const link = path.join(out, name);
        fs.symlinkSync(target, link);
        const res = await callCheck({ dist: MINIMAL, site: HARBOR, out_dir: out, broker_checklist: true });
        const label = `${name} -> ${existing ? 'existing' : 'missing'} target`;
        assert.equal(res.isError, true, label);
        assert.ok(res.content[0].text.includes(link), `${label}: ${res.content[0].text}`);
        assert.match(res.content[0].text, /it is a symbolic link/, label);
        if (existing) assert.equal(fs.readFileSync(target, 'utf8'), 'ORIGINAL', label);
        else assert.equal(fs.existsSync(target), false, `${label}: target created`);
        assert.deepEqual(fs.readdirSync(victim), ['secret.txt'], label);
        assert.ok(fs.lstatSync(link).isSymbolicLink(), label);
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    }
  }
}

test('stdio C13: a symlinked report.md, report.json or broker-checklist.md in out_dir is an isError result and the link target is untouched', async () => {
  const c = await started();
  try {
    await assertSymlinkedOutputsRefused((args) => callOver(c, 'check', args));
  } finally {
    await c.close();
  }
});

test('stdio R3: with no node_modules the tools are listed and a call asks for npm ci', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-mcp-r3-tools-'));
  try {
    const dest = path.join(tmp, 'packages', 'mcp');
    fs.mkdirSync(dest, { recursive: true });
    for (const p of ['bin', 'src']) fs.cpSync(path.join(path.dirname(MCP_BIN), '..', p), path.join(dest, p), { recursive: true });
    fs.copyFileSync(path.join(path.dirname(MCP_BIN), '..', 'package.json'), path.join(dest, 'package.json'));
    const c = await started({ bin: path.join(dest, 'bin', 're-engine-mcp.js'), cwd: tmp, env: { CLAUDE_PLUGIN_ROOT: tmp } });
    try {
      const { result } = await c.request('tools/list');
      assert.deepEqual(result.tools.map((t) => t.name), NAMES);
      const res = await callOver(c, 'check', { dist: MINIMAL });
      assert.equal(res.isError, true);
      assert.match(res.content[0].text, /Run `npm ci` in the plugin root/);
      assert.equal(res.content[0].text, missingDependencyText(tmp));
    } finally {
      await c.close();
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- registry and in-process handlers

test('registry: six tools mirror six CLI commands, four lookups wrap none; help is CLI-only with a reason', () => {
  assert.deepEqual(TOOLS.map((t) => t.name), NAMES);
  const commands = COMMANDS.map((c) => c.name);
  const commandTools = TOOLS.filter((t) => t.cliCommand !== null);
  assert.deepEqual(commandTools.map((t) => t.name), COMMAND_NAMES);
  assert.deepEqual(TOOLS.filter((t) => t.cliCommand === null).map((t) => t.name), LOOKUP_NAMES);
  for (const t of commandTools) assert.ok(commands.includes(t.cliCommand), `${t.name}: ${t.cliCommand} is a CLI command`);
  const mapped = new Set([...commandTools.map((t) => t.cliCommand), ...CLI_ONLY.map((e) => e.command)]);
  assert.deepEqual([...mapped].sort(), [...commands].sort());
  assert.deepEqual(CLI_ONLY.map((e) => e.command), ['help']);
  for (const e of CLI_ONLY) assert.ok(e.reason.length >= 20);
  assert.doesNotThrow(() => createServer({ tools: TOOLS, log: () => {} }));
});

test('tools hold no rule logic: they import only node:path, each other and (lazily) the CLI API', () => {
  const dir = path.join(REPO_ROOT, 'packages', 'mcp', 'src', 'tools');
  for (const f of fs.readdirSync(dir)) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const statics = [...src.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
    for (const s of statics) assert.ok(s === 'node:path' || s.startsWith('./'), `${f} imports ${s}`);
    const dynamics = [...src.matchAll(/import\(\s*'([^']+)'\s*\)/g)].map((m) => m[1]);
    for (const d of dynamics) assert.equal(d, '@website-engine/cli/api', `${f} imports ${d}`);
  }
});

const tool = (name) => TOOLS.find((t) => t.name === name);
const call = (name, args) => tool(name).handler(args, { pluginRoot: REPO_ROOT });

test('in-process: each handler returns its report kind (pinned clock through the environment)', async () => {
  const saved = process.env.RE_ENGINE_NOW;
  process.env.RE_ENGINE_NOW = DEFAULT_NOW;
  try {
    for (const { name, args, kind } of CASES) {
      const res = await call(name, args);
      assert.equal(res.isError, undefined, `${name}: ${res.content?.[0]?.text}`);
      assert.equal(res.structuredContent.kind, kind);
      assert.equal(res.structuredContent.generated_at, DEFAULT_NOW);
    }
    const stale = await call('data_stale', { paths: [DATA], days: 0 });
    assert.equal(stale.structuredContent.options.days, 0);
    const noBrowser = await call('check', { dist: MINIMAL, site: HARBOR, browser: false, release: false });
    assert.equal(noBrowser.structuredContent.options.browser, false);
    const only = await call('check', { dist: MINIMAL, only: [' core.html-basics '] });
    assert.deepEqual(only.structuredContent.options.only, ['core.html-basics']);
  } finally {
    if (saved === undefined) delete process.env.RE_ENGINE_NOW; else process.env.RE_ENGINE_NOW = saved;
  }
});

test('in-process: bad arguments and API usage or engine errors are isError results naming the problem', async () => {
  const bad = [
    ['data_validate', { paths: 'data' }, /paths must be an array of absolute paths/],
    ['data_validate', { paths: ['data'] }, /paths\[0\] must be an absolute path/],
    ['data_validate', { paths: [''] }, /paths\[0\] must be a non-empty absolute path/],
    ['data_validate', { path: [DATA] }, /unknown argument: path \(accepted: paths\)/],
    ['data_stale', { days: -1 }, /days must be a whole number/],
    ['data_stale', { days: 1.5 }, /days must be a whole number/],
    ['intake_validate', {}, /missing required argument file/],
    ['intake_validate', { file: 42 }, /file must be a non-empty absolute path/],
    ['brief_validate', { file: path.join(HARBOR, 'no-brief.yaml') }, /file not found/],
    ['brief_validate', { file: HARBOR }, /expected a file/],
    ['content_validate', { site_dir: path.join(HARBOR, 'brief.yaml') }, /not a directory/],
    ['check', { site: HARBOR }, /missing required argument dist/],
    ['check', { dist: MINIMAL, only: [] }, /only must be a non-empty array/],
    ['check', { dist: MINIMAL, only: [3] }, /only must be a non-empty array/],
    ['check', { dist: MINIMAL, release: 'yes' }, /release must be true or false/],
    ['check', { dist: MINIMAL, browser: 0 }, /browser must be true or false/],
    ['check', { dist: MINIMAL, release: true }, /--release requires --site/],
    ['check', { dist: MINIMAL, site: HARBOR, release: true, only: ['core'] }, /cannot be combined/],
    ['check', { dist: MINIMAL, out_dir: 'reports' }, /out_dir must be an absolute path/],
    ['check', { dist: MINIMAL, site: 'harbor' }, /site must be an absolute path/],
    ['check', { dist: path.join(MINIMAL, 'index.html') }, /dist directory not found/],
    ['check', { dist: MINIMAL, site: path.join(HARBOR, 'nope') }, /site directory not found/],
    ['check', { dist: MINIMAL, extra: 1, more: 2 }, /unknown arguments: extra, more/],
  ];
  for (const [name, args, re] of bad) {
    const res = await call(name, args);
    assert.equal(res.isError, true, `${name} ${JSON.stringify(args)}`);
    assert.equal(res.structuredContent, undefined);
    assert.match(res.content[0].text, re, `${name} ${JSON.stringify(args)}: ${res.content[0].text}`);
  }
});

test('in-process: an out_dir that cannot be created is an isError result naming it', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-mcp-outfile-'));
  try {
    const file = path.join(tmp, 'a-file');
    fs.writeFileSync(file, 'x');
    const res = await call('check', { dist: MINIMAL, out_dir: path.join(file, 'sub') });
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /cannot create the directory/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('in-process C13: a symlinked report.md, report.json or broker-checklist.md in out_dir is an isError result and the link target is untouched', async () => {
  await assertSymlinkedOutputsRefused((args) => call('check', args));
});

test('helpers: result shapes, isError only for exit 2, other errors left to the server', async () => {
  const report = { kind: 'check', result: { exit_code: 1 } };
  assert.deepEqual(reportResult({ report, exitCode: 1 }), {
    content: [{ type: 'text', text: JSON.stringify(report, null, 2) }], structuredContent: report,
  });
  assert.equal(reportResult({ report, exitCode: 0 }).isError, undefined);
  assert.equal(reportResult({ report, exitCode: 2 }).isError, true);
  assert.deepEqual(errorResult('nope'), { content: [{ type: 'text', text: 'nope' }], isError: true });
  assert.throws(() => rejectUnknown([], ['a']), ToolArgumentError);
  assert.doesNotThrow(() => rejectUnknown({}, []));
  await assert.rejects(runTool(async () => { throw new TypeError('boom'); }), /boom/);
  // The server turns such an error into a generic tool failure.
  const s = createServer({
    log: () => {},
    tools: [{ name: 'boom', description: 'd', inputSchema: { type: 'object' }, handler: () => runTool(async () => { throw new TypeError('boom'); }) }],
  });
  const r = await s.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'boom' } });
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /Tool boom failed: boom/);
});
