// A minimal MCP stdio test client. It shares no code with packages/mcp/src: it spawns the server bin as
// Claude Code would (a child process speaking newline-delimited JSON-RPC 2.0 on stdin/stdout), with the
// no-network hook in NODE_OPTIONS, writes requests and reads responses by id (ADR-0005).
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { NO_NETWORK, REPO_ROOT } from '../../../../test/helpers/paths.js';

export const MCP_BIN = path.join(REPO_ROOT, 'packages', 'mcp', 'bin', 're-engine-mcp.js');

/**
 * Spawn the MCP server.
 * @param {{ env?: Record<string,string|undefined>, cwd?: string, bin?: string, timeoutMs?: number }} [opts]
 */
export function startServer(opts = {}) {
  const env = { ...process.env, CLAUDE_PLUGIN_ROOT: REPO_ROOT, ...opts.env };
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k];
  env.NODE_OPTIONS = [env.NODE_OPTIONS, `--import=${pathToFileURL(NO_NETWORK).href}`].filter(Boolean).join(' ');
  const child = spawn(process.execPath, [opts.bin ?? MCP_BIN], {
    cwd: opts.cwd ?? REPO_ROOT, env, stdio: ['pipe', 'pipe', 'pipe'],
  });
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const lines = []; // every stdout line, raw
  const messages = []; // every stdout line, parsed (or { unparsable: line })
  const waiters = []; // { match, resolve, reject, timer }
  let stdoutBuf = '';
  let stderr = '';
  let nextId = 1;

  const exited = new Promise((resolve) => {
    child.on('close', (code, signal) => {
      for (const w of waiters.splice(0)) { clearTimeout(w.timer); w.reject(new Error(`server exited (code ${code}) before a response; stderr: ${stderr}`)); }
      resolve({ code, signal });
    });
  });

  function deliver(msg) {
    const i = waiters.findIndex((w) => w.match(msg));
    if (i >= 0) {
      const [w] = waiters.splice(i, 1);
      clearTimeout(w.timer);
      w.resolve(msg);
    }
  }

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    stdoutBuf += chunk;
    let nl = stdoutBuf.indexOf('\n');
    while (nl >= 0) {
      const line = stdoutBuf.slice(0, nl);
      stdoutBuf = stdoutBuf.slice(nl + 1);
      lines.push(line);
      let msg;
      try { msg = JSON.parse(line); } catch { msg = { unparsable: line }; }
      messages.push(msg);
      deliver(msg);
      nl = stdoutBuf.indexOf('\n');
    }
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (d) => { stderr += d; });

  /** Wait for the first message (already received or future) that matches. */
  function waitFor(match, label = 'message') {
    const already = messages.find(match);
    if (already) return Promise.resolve(already);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const i = waiters.findIndex((w) => w.timer === timer);
        if (i >= 0) waiters.splice(i, 1);
        reject(new Error(`timed out waiting for ${label}; stderr: ${stderr}`));
      }, timeoutMs);
      waiters.push({ match, resolve, reject, timer });
    });
  }

  /** Write one raw line (a newline is added). */
  function sendRaw(line) { child.stdin.write(`${line}\n`); }

  return {
    child,
    lines,
    messages,
    get stderr() { return stderr; },
    sendRaw,
    waitFor,
    /** Send a request and resolve with the response that carries its id. */
    request(method, params) {
      const id = nextId;
      nextId += 1;
      const msg = { jsonrpc: '2.0', id, method };
      if (params !== undefined) msg.params = params;
      const p = waitFor((m) => m && m.id === id && ('result' in m || 'error' in m), `response to ${method} (id ${id})`);
      sendRaw(JSON.stringify(msg));
      return p;
    },
    /** Send a notification (no id, no response). */
    notify(method, params) {
      const msg = { jsonrpc: '2.0', method };
      if (params !== undefined) msg.params = params;
      sendRaw(JSON.stringify(msg));
    },
    /** Close stdin and wait for the process to exit. */
    async close() {
      child.stdin.end();
      return exited;
    },
    exited,
  };
}
