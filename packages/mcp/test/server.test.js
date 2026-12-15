// Step 1.1 (ADR-0005): the stdio MCP server core. Spawned tests speak the wire protocol through
// test/helpers/stdio-client.js, which shares no code with src/; in-process tests call the dispatcher.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Writable } from 'node:stream';
import { REPO_ROOT } from '../../../test/helpers/paths.js';
import { MCP_BIN, startServer } from './helpers/stdio-client.js';
import {
  createServer, runStdio, negotiateProtocolVersion, isMissingDependency, missingDependencyText,
  ERROR, PROTOCOL_VERSIONS, LATEST_PROTOCOL_VERSION, PLUGIN_ROOT, SERVER_NAME, SERVER_VERSION,
} from '../src/server.js';

// Read the ADR independently of the server code: the protocol versions it lists.
const ADR = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'decisions', 'ADR-0005-mcp-server.md'), 'utf8');
const VERSIONS_LINE = ADR.split('\n').find((l) => l.startsWith('Supported protocol versions:')) ?? '';
const ADR_VERSIONS = [...VERSIONS_LINE.matchAll(/`(\d{4}-\d{2}-\d{2})`/g)].map((m) => m[1]);
const INIT_PARAMS = (protocolVersion) => ({
  protocolVersion, capabilities: {}, clientInfo: { name: 'stdio-test-client', version: '0.0.0' },
});
const silent = () => {};

// ---------------------------------------------------------------- spawned server (wire protocol)

test('spawned server: initialize, ping, tools/list, -32601, -32700 and only JSON-RPC on stdout', async () => {
  const c = startServer();
  try {
    const init = await c.request('initialize', INIT_PARAMS('2025-06-18'));
    assert.equal(init.jsonrpc, '2.0');
    assert.equal(init.result.serverInfo.name, 'website-engine');
    assert.equal(typeof init.result.serverInfo.version, 'string');
    assert.equal(init.result.protocolVersion, '2025-06-18');
    assert.ok(ADR_VERSIONS.includes(init.result.protocolVersion), 'protocolVersion must be one the ADR lists');
    assert.deepEqual(init.result.capabilities, { tools: { listChanged: false } });
    c.notify('notifications/initialized');

    // Step 1.3 registers the validate and check tools (packages/mcp/test/tools.test.js covers them).
    const list = await c.request('tools/list');
    assert.deepEqual(list.result.tools.map((t) => t.name),
      ['data_validate', 'data_stale', 'intake_validate', 'brief_validate', 'content_validate', 'check',
        'compliance_requirements', 'team_name_check', 'fair_housing_lint', 'rule_info']);

    const ping = await c.request('ping');
    assert.deepEqual(ping.result, {});

    const unknown = await c.request('no/such/method', {});
    assert.equal(unknown.error.code, -32601);
    assert.equal(unknown.result, undefined);

    c.sendRaw('{"jsonrpc":"2.0","id":99,"method":'); // malformed JSON
    const parseErr = await c.waitFor((m) => m?.error?.code === -32700, 'parse error');
    assert.equal(parseErr.id, null);

    // The server keeps serving after the malformed line.
    const ping2 = await c.request('ping');
    assert.deepEqual(ping2.result, {});

    const { code } = await c.close();
    assert.equal(code, 0);
    // stdout carried only JSON-RPC messages: one per line, each a 2.0 response with an id.
    assert.ok(c.lines.length >= 6);
    for (const line of c.lines) {
      const msg = JSON.parse(line);
      assert.equal(msg.jsonrpc, '2.0', line);
      assert.ok('id' in msg && ('result' in msg || 'error' in msg), line);
    }
    // The notification got no response: exactly one response per request sent, plus the parse error.
    assert.equal(c.lines.length, 6);
  } finally {
    c.child.kill();
  }
});

test('spawned server: an unsupported protocol version gets the newest the ADR lists', async () => {
  const c = startServer();
  try {
    const init = await c.request('initialize', INIT_PARAMS('1999-01-01'));
    assert.equal(init.result.protocolVersion, ADR_VERSIONS[0]);
    for (const v of ADR_VERSIONS) {
      const again = await c.request('initialize', INIT_PARAMS(v));
      assert.equal(again.result.protocolVersion, v);
    }
  } finally {
    await c.close();
  }
});

test('spawned server: logs go to stderr, never stdout', async () => {
  const c = startServer();
  try {
    c.sendRaw('not json');
    await c.waitFor((m) => m?.error?.code === -32700, 'parse error');
    const { code } = await c.close();
    assert.equal(code, 0);
    assert.match(c.stderr, /parse error/);
    for (const line of c.lines) assert.equal(JSON.parse(line).jsonrpc, '2.0');
  } finally {
    c.child.kill();
  }
});

test('R3: the server answers initialize and tools/list with no node_modules installed', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-mcp-r3-'));
  try {
    const dest = path.join(tmp, 'packages', 'mcp');
    fs.mkdirSync(dest, { recursive: true });
    for (const p of ['bin', 'src']) fs.cpSync(path.join(path.dirname(MCP_BIN), '..', p), path.join(dest, p), { recursive: true });
    fs.copyFileSync(path.join(path.dirname(MCP_BIN), '..', 'package.json'), path.join(dest, 'package.json'));
    assert.equal(fs.existsSync(path.join(tmp, 'node_modules')), false);
    const c = startServer({ bin: path.join(dest, 'bin', 're-engine-mcp.js'), cwd: tmp, env: { CLAUDE_PLUGIN_ROOT: tmp } });
    try {
      const init = await c.request('initialize', INIT_PARAMS(LATEST_PROTOCOL_VERSION));
      assert.equal(init.result.serverInfo.name, 'website-engine');
      const list = await c.request('tools/list');
      assert.ok(Array.isArray(list.result.tools));
    } finally {
      await c.close();
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- in-process dispatcher

test('constants: name, version, protocol versions match the ADR', () => {
  assert.equal(SERVER_NAME, 'website-engine');
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages', 'mcp', 'package.json'), 'utf8'));
  assert.equal(SERVER_VERSION, pkg.version);
  assert.ok(ADR_VERSIONS.length > 0, 'ADR-0005 needs a "Supported protocol versions:" line');
  assert.deepEqual([...PROTOCOL_VERSIONS], ADR_VERSIONS);
  assert.equal(LATEST_PROTOCOL_VERSION, PROTOCOL_VERSIONS[0]);
  assert.equal(PLUGIN_ROOT, REPO_ROOT);
  assert.deepEqual(ERROR, {
    PARSE_ERROR: -32700, INVALID_REQUEST: -32600, METHOD_NOT_FOUND: -32601, INVALID_PARAMS: -32602, INTERNAL_ERROR: -32603,
  });
  for (const code of Object.values(ERROR)) assert.ok(ADR.includes(String(code)), `ADR must list ${code}`);
});

test('in-process: initialize, ping, tools/list and unknown method', async () => {
  const s = createServer({ log: silent });
  const init = await s.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: INIT_PARAMS('2025-03-26') });
  assert.deepEqual(init, {
    jsonrpc: '2.0', id: 1,
    result: { protocolVersion: '2025-03-26', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'website-engine', version: SERVER_VERSION } },
  });
  assert.equal(s.state.protocolVersion, '2025-03-26');
  assert.deepEqual(s.state.clientInfo, { name: 'stdio-test-client', version: '0.0.0' });
  assert.equal(await s.handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
  assert.equal(s.state.initialized, true);
  assert.deepEqual(await s.handle({ jsonrpc: '2.0', id: 'p', method: 'ping' }), { jsonrpc: '2.0', id: 'p', result: {} });
  assert.deepEqual(await s.handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' }), { jsonrpc: '2.0', id: 2, result: { tools: [] } });
  const nf = await s.handle({ jsonrpc: '2.0', id: 3, method: 'resources/list' });
  assert.equal(nf.error.code, -32601);
  assert.equal(nf.id, 3);
});

test('in-process: initialize without a protocol version is -32602; clientInfo is optional', async () => {
  const s = createServer({ log: silent });
  assert.equal((await s.handle({ jsonrpc: '2.0', id: 1, method: 'initialize' })).error.code, -32602);
  assert.equal((await s.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: 5 } })).error.code, -32602);
  const r = await s.handle({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: 'x' } });
  assert.equal(r.result.protocolVersion, LATEST_PROTOCOL_VERSION);
  assert.equal(s.state.clientInfo, null);
});

test('in-process: negotiateProtocolVersion', () => {
  for (const v of PROTOCOL_VERSIONS) assert.equal(negotiateProtocolVersion(v), v);
  assert.equal(negotiateProtocolVersion('2026-07-28'), LATEST_PROTOCOL_VERSION);
  assert.equal(negotiateProtocolVersion(undefined), LATEST_PROTOCOL_VERSION);
});

test('in-process: invalid requests get -32600; notifications and client responses get nothing', async () => {
  const logs = [];
  const s = createServer({ log: (m) => logs.push(m) });
  const inv = async (msg) => (await s.handle(msg)).error;
  assert.deepEqual(await inv([{ jsonrpc: '2.0', id: 1, method: 'ping' }]), { code: -32600, message: 'Batch requests are not supported' });
  assert.equal((await inv(42)).code, -32600);
  assert.equal((await inv(null)).code, -32600);
  const v1 = await s.handle({ jsonrpc: '1.0', id: 7, method: 'ping' });
  assert.equal(v1.error.code, -32600);
  assert.equal(v1.id, 7);
  assert.equal((await s.handle({ jsonrpc: '1.0', id: {}, method: 'ping' })).id, null);
  const noMethod = await s.handle({ jsonrpc: '2.0', id: 8 });
  assert.equal(noMethod.error.code, -32600);
  assert.equal(noMethod.id, 8);
  assert.equal((await s.handle({ jsonrpc: '2.0', id: true })).id, null);
  const badMethod = await s.handle({ jsonrpc: '2.0', id: 9, method: 12 });
  assert.equal(badMethod.error.code, -32600);
  assert.equal(badMethod.id, 9);
  assert.equal((await s.handle({ jsonrpc: '2.0', id: [], method: 12 })).id, null);
  for (const id of [null, 1.5, {}, false]) {
    const r = await s.handle({ jsonrpc: '2.0', id, method: 'ping' });
    assert.equal(r.error.code, -32600, `id ${JSON.stringify(id)}`);
    assert.equal(r.id, null);
  }
  assert.equal(await s.handle({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 1 } }), null);
  assert.equal(await s.handle({ jsonrpc: '2.0', method: 'ping' }), null, 'a request without id is a notification');
  assert.equal(await s.handle({ jsonrpc: '2.0', id: 5, result: {} }), null);
  assert.equal(await s.handle({ jsonrpc: '2.0', id: 6, error: { code: 1, message: 'x' } }), null);
  assert.ok(logs.some((m) => m.includes('ignored a response')));
});

test('in-process: handleLine parses lines, skips blanks and CRLF, reports -32700', async () => {
  const s = createServer({ log: silent });
  assert.equal(await s.handleLine(''), null);
  assert.equal(await s.handleLine('   \r'), null);
  assert.deepEqual(JSON.parse(await s.handleLine('{"jsonrpc":"2.0","id":1,"method":"ping"}\r')), { jsonrpc: '2.0', id: 1, result: {} });
  assert.deepEqual(JSON.parse(await s.handleLine('{oops')), { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
  assert.equal(await s.handleLine('{"jsonrpc":"2.0","method":"notifications/initialized"}'), null);
});

test('in-process: tools/list describes tools without handlers; tools/call runs them', async () => {
  const echo = {
    name: 'echo', title: 'Echo', description: 'Echo the text argument.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
    annotations: { readOnlyHint: true },
    handler: async (args, ctx) => ({ content: [{ type: 'text', text: `${args.text ?? ''}|${ctx.pluginRoot}` }] }),
  };
  const plain = { name: 'plain', description: 'No title.', inputSchema: { type: 'object' }, handler: () => ({ content: [] }) };
  const s = createServer({ tools: [echo, plain], log: silent, pluginRoot: '/plugin' });
  const list = await s.handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.deepEqual(list.result.tools, [
    { name: 'echo', title: 'Echo', description: 'Echo the text argument.', inputSchema: echo.inputSchema, annotations: { readOnlyHint: true } },
    { name: 'plain', description: 'No title.', inputSchema: { type: 'object' } },
  ]);
  const call = await s.handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'echo', arguments: { text: 'hi' } } });
  assert.deepEqual(call.result, { content: [{ type: 'text', text: 'hi|/plugin' }] });
  const noArgs = await s.handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'echo' } });
  assert.equal(noArgs.result.content[0].text, '|/plugin');
  assert.deepEqual((await s.handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'plain' } })).result, { content: [] });
});

test('in-process: tools/call parameter errors are -32602', async () => {
  const s = createServer({ log: silent });
  for (const params of [undefined, 'x', {}, { name: 3 }]) {
    const r = await s.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params });
    assert.equal(r.error.code, -32602, JSON.stringify(params));
  }
  const unknown = await s.handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'nope' } });
  assert.deepEqual(unknown.error, { code: -32602, message: 'Unknown tool: nope' });
  const s2 = createServer({ log: silent, tools: [{ name: 't', description: 'd', inputSchema: { type: 'object' }, handler: () => ({ content: [] }) }] });
  const badArgs = await s2.handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 't', arguments: [1] } });
  assert.equal(badArgs.error.code, -32602);
});

test('R3 in-process: a handler that cannot load its module returns isError with the npm ci hint', async () => {
  const logs = [];
  const tool = {
    name: 'needs_cli', description: 'Loads a module that is not installed.', inputSchema: { type: 'object' },
    handler: async () => { await import('@website-engine/not-installed-package-for-test'); return { content: [] }; },
  };
  const s = createServer({ tools: [tool], log: (m) => logs.push(m), pluginRoot: '/opt/plugin' });
  const r = await s.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'needs_cli' } });
  assert.equal(r.error, undefined, 'a tool failure is a result, not a JSON-RPC error');
  assert.equal(r.result.isError, true);
  assert.equal(r.result.content[0].text, missingDependencyText('/opt/plugin'));
  assert.match(r.result.content[0].text, /Run `npm ci` in the plugin root \(\/opt\/plugin\)/);
  assert.ok(logs.some((m) => m.includes('missing dependency')));
});

test('in-process: handler errors and invalid results become isError results', async () => {
  const mk = (name, handler) => ({ name, description: name, inputSchema: { type: 'object' }, handler });
  const s = createServer({
    log: silent,
    tools: [
      mk('throws', () => { throw new Error('boom'); }),
      mk('throws_string', () => { throw 'plain'; }), // eslint-disable-line no-throw-literal
      mk('bad_result', () => ({ text: 'no content array' })),
      mk('null_result', () => null),
    ],
  });
  const call = async (name) => (await s.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name } })).result;
  assert.deepEqual(await call('throws'), { content: [{ type: 'text', text: 'Tool throws failed: boom' }], isError: true });
  assert.equal((await call('throws_string')).content[0].text, 'Tool throws_string failed: plain');
  assert.equal((await call('bad_result')).isError, true);
  assert.equal((await call('null_result')).isError, true);
});

test('in-process: isMissingDependency follows causes; missingDependencyText defaults to the plugin root', () => {
  assert.equal(isMissingDependency(Object.assign(new Error('x'), { code: 'ERR_MODULE_NOT_FOUND' })), true);
  assert.equal(isMissingDependency(Object.assign(new Error('x'), { code: 'MODULE_NOT_FOUND' })), true);
  assert.equal(isMissingDependency(new Error('wrap', { cause: Object.assign(new Error('x'), { code: 'ERR_MODULE_NOT_FOUND' }) })), true);
  assert.equal(isMissingDependency(new Error('x')), false);
  assert.equal(isMissingDependency(undefined), false);
  assert.ok(missingDependencyText().includes(PLUGIN_ROOT));
});

test('in-process: an exception inside a method handler is -32603', async () => {
  const logs = [];
  const s = createServer({ log: (m) => logs.push(m) });
  const params = { get protocolVersion() { throw new Error('getter exploded'); } };
  const r = await s.handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params });
  assert.deepEqual(r.error, { code: -32603, message: 'Internal error' });
  assert.ok(logs.some((m) => m.includes('getter exploded')));
});

test('in-process: createServer rejects malformed tool definitions', () => {
  const ok = { name: 'a', description: 'd', inputSchema: { type: 'object' }, handler: () => ({ content: [] }) };
  const bad = [
    [null, /must be an object/],
    [{ ...ok, name: 'has space' }, /name is invalid/],
    [{ ...ok, name: 5 }, /name is invalid/],
    [{ ...ok, description: ' ' }, /needs a description/],
    [{ ...ok, inputSchema: { type: 'string' } }, /inputSchema/],
    [{ ...ok, inputSchema: [] }, /inputSchema/],
    [{ ...ok, handler: 'x' }, /needs a handler/],
  ];
  for (const [tool, re] of bad) assert.throws(() => createServer({ tools: [tool], log: silent }), re);
  assert.throws(() => createServer({ tools: [ok, ok], log: silent }), /duplicated/);
});

test('in-process: the default log writes to stderr only', async (t) => {
  const writes = [];
  t.mock.method(process.stderr, 'write', (s) => { writes.push(String(s)); return true; });
  const s = createServer();
  await s.handleLine('{bad');
  t.mock.restoreAll();
  assert.ok(writes.some((w) => w.startsWith('[website-engine mcp] parse error')));
});

// ---------------------------------------------------------------- in-process transport

function collect() {
  const chunks = [];
  const output = new Writable({ write(chunk, _enc, cb) { chunks.push(String(chunk)); cb(); } });
  return { output, text: () => chunks.join('') };
}

test('runStdio: newline framing across chunks, CRLF, a final line without newline, one response per request', async () => {
  const s = createServer({ log: silent });
  const input = new PassThrough();
  const { output, text } = collect();
  const done = runStdio(s, { input, output });
  input.write('{"jsonrpc":"2.0","id":1,');
  input.write('"method":"ping"}\r\n{"jsonrpc":"2.0","method":"notifications/initialized"}\n\n');
  input.write('garbage\n');
  input.end('{"jsonrpc":"2.0","id":2,"method":"tools/list"}');
  await done;
  const out = text().trimEnd().split('\n').map((l) => JSON.parse(l));
  assert.equal(out.length, 3);
  assert.deepEqual(out.find((m) => m.id === 1), { jsonrpc: '2.0', id: 1, result: {} });
  assert.deepEqual(out.find((m) => m.id === 2), { jsonrpc: '2.0', id: 2, result: { tools: [] } });
  assert.equal(out.find((m) => m.id === null).error.code, -32700);
  assert.ok(text().endsWith('\n'));
});

test('runStdio: waits for slow handlers before settling; logs dispatcher failures', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const slow = { name: 'slow', description: 'Waits.', inputSchema: { type: 'object' }, handler: async () => { await gate; return { content: [] }; } };
  const s = createServer({ tools: [slow], log: silent });
  const input = new PassThrough();
  const { output, text } = collect();
  let settled = false;
  const done = runStdio(s, { input, output }).then(() => { settled = true; });
  input.end('{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"slow"}}\n');
  await new Promise((r) => setImmediate(r));
  assert.equal(settled, false);
  release();
  await done;
  assert.deepEqual(JSON.parse(text()), { jsonrpc: '2.0', id: 1, result: { content: [] } });

  const logs = [];
  const failing = { log: (m) => logs.push(m), handleLine: async () => { throw new Error('dispatcher broke'); } };
  const in2 = new PassThrough();
  const c2 = collect();
  const done2 = runStdio(failing, { input: in2, output: c2.output });
  in2.end('x\n');
  await done2;
  assert.equal(c2.text(), '');
  assert.ok(logs.some((m) => m.includes('dispatcher broke')));
});

test('runStdio: an output error (closed pipe) settles and stops reading', async () => {
  const logs = [];
  const s = createServer({ log: (m) => logs.push(m) });
  const input = new PassThrough();
  const output = new Writable({ write(_c, _e, cb) { cb(Object.assign(new Error('pipe closed'), { code: 'EPIPE' })); } });
  const done = runStdio(s, { input, output });
  input.write('{"jsonrpc":"2.0","id":1,"method":"ping"}\n');
  await done;
  assert.ok(logs.some((m) => m.includes('EPIPE')));
  assert.equal(input.destroyed, true);
});
