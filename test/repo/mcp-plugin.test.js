// Step 1.4: the plugin's `.mcp.json` declares the engine's MCP server and the declaration starts it. The test
// reads `.mcp.json`, substitutes `${CLAUDE_PLUGIN_ROOT}` with the repo root (as Claude Code does for a
// plugin), spawns the declared command with that variable set, the no-network hook in NODE_OPTIONS and an
// unrelated working directory (Claude Code starts plugin servers in the user's project, not the plugin
// root), then speaks newline-delimited JSON-RPC 2.0: `initialize`, `tools/list` and one `tools/call`
// (`data_validate` on the repo). It shares no code with packages/mcp/src.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT, NO_NETWORK } from '../helpers/paths.js';
import { DEFAULT_NOW } from '../helpers/run-cli.js';

const MCP_JSON = path.join(REPO_ROOT, '.mcp.json');
const PLACEHOLDER = '${CLAUDE_PLUGIN_ROOT}';
const sub = (s) => s.split(PLACEHOLDER).join(REPO_ROOT);

const config = JSON.parse(fs.readFileSync(MCP_JSON, 'utf8'));

test('.mcp.json declares exactly the website-engine stdio server through ${CLAUDE_PLUGIN_ROOT}', () => {
  assert.deepEqual(Object.keys(config), ['mcpServers']);
  assert.deepEqual(Object.keys(config.mcpServers), ['website-engine']);
  const server = config.mcpServers['website-engine'];
  assert.deepEqual(server, { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/packages/mcp/bin/re-engine-mcp.js'] });
  // The substituted path is the server bin in this repo.
  const bin = sub(server.args[0]);
  assert.equal(bin, path.join(REPO_ROOT, 'packages', 'mcp', 'bin', 're-engine-mcp.js'));
  assert.ok(fs.statSync(bin).isFile());
});

/** Spawn the declared server; resolve each request with the response that carries its id. */
function spawnDeclared(name) {
  const decl = config.mcpServers[name];
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-plugin-cwd-'));
  const env = { ...process.env, ...Object.fromEntries(Object.entries(decl.env ?? {}).map(([k, v]) => [k, sub(v)])) };
  env.CLAUDE_PLUGIN_ROOT = REPO_ROOT;
  env.RE_ENGINE_NOW = DEFAULT_NOW;
  delete env.RE_ENGINE_ROOT;
  // `node` resolves on PATH, as it does for Claude Code; put this test's own node first so the server runs
  // on the same (supported) version.
  env.PATH = [path.dirname(process.execPath), env.PATH].filter(Boolean).join(path.delimiter);
  env.NODE_OPTIONS = [env.NODE_OPTIONS, `--import=${pathToFileURL(NO_NETWORK).href}`].filter(Boolean).join(' ');
  const child = spawn(sub(decl.command), (decl.args ?? []).map(sub), { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });

  const lines = [];
  const pending = new Map();
  let buf = '';
  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (d) => { stderr += d; });
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    for (let nl = buf.indexOf('\n'); nl >= 0; nl = buf.indexOf('\n')) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      lines.push(line);
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      const p = pending.get(msg.id);
      if (p) { pending.delete(msg.id); clearTimeout(p.timer); p.resolve(msg); }
    }
  });
  const exited = new Promise((resolve) => {
    child.on('close', (code) => {
      for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error(`server exited (${code}); stderr: ${stderr}`)); }
      pending.clear();
      resolve(code);
    });
  });
  let nextId = 1;
  return {
    lines,
    get stderr() { return stderr; },
    request(method, params) {
      const id = nextId;
      nextId += 1;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new Error(`timed out waiting for ${method}; stderr: ${stderr}`)); }, 20_000);
        pending.set(id, { resolve, reject, timer });
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) })}\n`);
      });
    },
    notify(method) { child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method })}\n`); },
    async close() { child.stdin.end(); const code = await exited; fs.rmSync(cwd, { recursive: true, force: true }); return code; },
  };
}

test('the declared command starts the server: initialize, tools/list and data_validate on the repo', async () => {
  const c = spawnDeclared('website-engine');
  try {
    const init = await c.request('initialize', {
      protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'mcp-plugin-test', version: '0.0.0' },
    });
    assert.equal(init.error, undefined, JSON.stringify(init.error));
    assert.equal(init.result.serverInfo.name, 'website-engine');
    assert.equal(init.result.protocolVersion, '2025-11-25');
    assert.ok(init.result.capabilities.tools, 'server does not announce tools');
    c.notify('notifications/initialized');

    const list = await c.request('tools/list');
    const names = list.result.tools.map((t) => t.name);
    for (const n of ['data_validate', 'data_stale', 'intake_validate', 'brief_validate', 'content_validate', 'check']) {
      assert.ok(names.includes(n), `tools/list lacks ${n}`);
    }

    const call = await c.request('tools/call', { name: 'data_validate', arguments: {} });
    assert.equal(call.error, undefined, JSON.stringify(call.error));
    const { result } = call;
    assert.notEqual(result.isError, true, result.content?.[0]?.text);
    assert.equal(result.structuredContent.kind, 'data-validate');
    assert.equal(result.structuredContent.result.exit_code, 0);
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  } finally {
    const code = await c.close();
    assert.equal(code, 0, `server exit code; stderr: ${c.stderr}`);
  }
  // stdout carried only JSON-RPC 2.0 messages.
  for (const line of c.lines) assert.equal(JSON.parse(line).jsonrpc, '2.0');
});
