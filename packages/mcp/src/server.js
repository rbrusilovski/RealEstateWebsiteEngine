// Engine MCP server core (ADR-0005): a minimal, zero-dependency JSON-RPC 2.0 server over stdio with
// newline-delimited messages. It imports only node built-ins so that it starts, and answers `initialize`,
// `ping` and `tools/list`, even when the plugin's npm dependencies are not installed (risk R3). Tool
// handlers load the CLI API lazily; a missing module becomes a tool result with `isError: true` that
// tells the operator to run `npm ci` in the plugin root.
//
// stdout carries only JSON-RPC messages. Every log line goes to stderr through the `log` option.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export const SERVER_NAME = 'website-engine';
export const SERVER_VERSION = PKG.version;

/** MCP protocol revisions this server speaks, newest first (ADR-0005). */
export const PROTOCOL_VERSIONS = Object.freeze(['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']);
export const LATEST_PROTOCOL_VERSION = PROTOCOL_VERSIONS[0];

/** JSON-RPC 2.0 error codes used by the server (ADR-0005). */
export const ERROR = Object.freeze({
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
});

/** The plugin root: the repo that holds `packages/mcp` (`${CLAUDE_PLUGIN_ROOT}` when run by Claude Code). */
export const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Text of the tool result returned when a tool cannot load its modules (risk R3). */
export function missingDependencyText(pluginRoot = PLUGIN_ROOT) {
  return `The engine's npm dependencies are not installed. Run \`npm ci\` in the plugin root (${pluginRoot}), then call the tool again.`;
}

const MISSING_MODULE_CODES = new Set(['ERR_MODULE_NOT_FOUND', 'MODULE_NOT_FOUND']);

/** True when the error (or one of its causes) says a module or package could not be found. */
export function isMissingDependency(err) {
  for (let e = err, depth = 0; e && depth < 5; e = e.cause, depth += 1) {
    if (MISSING_MODULE_CODES.has(e.code)) return true;
  }
  return false;
}

/** The protocol version to answer with: the client's if supported, otherwise the newest this server speaks. */
export function negotiateProtocolVersion(requested) {
  return PROTOCOL_VERSIONS.includes(requested) ? requested : LATEST_PROTOCOL_VERSION;
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isValidId = (id) => typeof id === 'string' || (typeof id === 'number' && Number.isInteger(id));

function errorResponse(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: '2.0', id, error };
}

const resultResponse = (id, result) => ({ jsonrpc: '2.0', id, result });

const defaultLog = (msg) => { process.stderr.write(`[website-engine mcp] ${msg}\n`); };

function checkTool(tool, seen) {
  if (!isPlainObject(tool)) throw new TypeError('MCP tool must be an object');
  if (typeof tool.name !== 'string' || !/^[A-Za-z0-9_.-]{1,128}$/.test(tool.name)) {
    throw new TypeError(`MCP tool name is invalid: ${String(tool.name)}`);
  }
  if (seen.has(tool.name)) throw new TypeError(`MCP tool name is duplicated: ${tool.name}`);
  if (typeof tool.description !== 'string' || tool.description.trim() === '') {
    throw new TypeError(`MCP tool ${tool.name} needs a description`);
  }
  if (!isPlainObject(tool.inputSchema) || tool.inputSchema.type !== 'object') {
    throw new TypeError(`MCP tool ${tool.name} needs an inputSchema of type "object"`);
  }
  if (typeof tool.handler !== 'function') throw new TypeError(`MCP tool ${tool.name} needs a handler`);
  seen.add(tool.name);
}

/** The `tools/list` entry of a tool: its public fields only (never the handler). */
function describeTool(tool) {
  const out = { name: tool.name };
  if (tool.title !== undefined) out.title = tool.title;
  out.description = tool.description;
  out.inputSchema = tool.inputSchema;
  if (tool.annotations !== undefined) out.annotations = tool.annotations;
  return out;
}

const isToolResult = (r) => isPlainObject(r) && Array.isArray(r.content);
const textResult = (text, isError) => ({ content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) });

/**
 * Create the MCP dispatcher.
 * @param {{
 *   tools?: Array<{ name: string, title?: string, description: string, inputSchema: object,
 *     annotations?: object, handler: (args: object, ctx: { pluginRoot: string }) => Promise<object>|object }>,
 *   log?: (msg: string) => void,
 *   pluginRoot?: string,
 * }} [options]
 */
export function createServer(options = {}) {
  const tools = options.tools ?? [];
  const log = options.log ?? defaultLog;
  const pluginRoot = options.pluginRoot ?? PLUGIN_ROOT;
  const seen = new Set();
  for (const tool of tools) checkTool(tool, seen);
  const byName = new Map(tools.map((t) => [t.name, t]));
  const state = { initialized: false, protocolVersion: null, clientInfo: null };

  async function callTool(id, params) {
    if (!isPlainObject(params) || typeof params.name !== 'string') {
      return errorResponse(id, ERROR.INVALID_PARAMS, 'tools/call needs params.name (a string)');
    }
    if (params.arguments !== undefined && !isPlainObject(params.arguments)) {
      return errorResponse(id, ERROR.INVALID_PARAMS, 'tools/call params.arguments must be an object');
    }
    const tool = byName.get(params.name);
    if (!tool) return errorResponse(id, ERROR.INVALID_PARAMS, `Unknown tool: ${params.name}`);
    try {
      const result = await tool.handler(params.arguments ?? {}, { pluginRoot });
      if (!isToolResult(result)) {
        log(`tool ${tool.name} returned no content array`);
        return resultResponse(id, textResult(`Tool ${tool.name} returned an invalid result.`, true));
      }
      return resultResponse(id, result);
    } catch (err) {
      if (isMissingDependency(err)) {
        log(`tool ${tool.name}: missing dependency: ${err?.message ?? err}`);
        return resultResponse(id, textResult(missingDependencyText(pluginRoot), true));
      }
      log(`tool ${tool.name} failed: ${err?.stack ?? err}`);
      return resultResponse(id, textResult(`Tool ${tool.name} failed: ${err?.message ?? String(err)}`, true));
    }
  }

  async function request(id, method, params) {
    switch (method) {
      case 'initialize': {
        if (!isPlainObject(params) || typeof params.protocolVersion !== 'string') {
          return errorResponse(id, ERROR.INVALID_PARAMS, 'initialize needs params.protocolVersion (a string)');
        }
        state.protocolVersion = negotiateProtocolVersion(params.protocolVersion);
        state.clientInfo = isPlainObject(params.clientInfo) ? params.clientInfo : null;
        return resultResponse(id, {
          protocolVersion: state.protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        });
      }
      case 'ping':
        return resultResponse(id, {});
      case 'tools/list':
        return resultResponse(id, { tools: tools.map(describeTool) });
      case 'tools/call':
        return callTool(id, params);
      default:
        return errorResponse(id, ERROR.METHOD_NOT_FOUND, `Method not found: ${method}`);
    }
  }

  /**
   * Handle one parsed JSON-RPC message.
   * @returns {Promise<object|null>} the response, or null for notifications and client responses
   */
  async function handle(message) {
    if (Array.isArray(message)) {
      return errorResponse(null, ERROR.INVALID_REQUEST, 'Batch requests are not supported');
    }
    if (!isPlainObject(message) || message.jsonrpc !== '2.0') {
      const id = isPlainObject(message) && isValidId(message.id) ? message.id : null;
      return errorResponse(id, ERROR.INVALID_REQUEST, 'Invalid Request: expected a JSON-RPC 2.0 object');
    }
    if (!('method' in message)) {
      if ('result' in message || 'error' in message) {
        log('ignored a response: this server sends no requests');
        return null;
      }
      return errorResponse(isValidId(message.id) ? message.id : null, ERROR.INVALID_REQUEST, 'Invalid Request: no method');
    }
    if (typeof message.method !== 'string') {
      return errorResponse(isValidId(message.id) ? message.id : null, ERROR.INVALID_REQUEST, 'Invalid Request: method must be a string');
    }
    if (!('id' in message)) {
      if (message.method === 'notifications/initialized') state.initialized = true;
      return null; // notifications never get a response
    }
    if (!isValidId(message.id)) {
      return errorResponse(null, ERROR.INVALID_REQUEST, 'Invalid Request: id must be a string or an integer');
    }
    try {
      return await request(message.id, message.method, message.params);
    } catch (err) {
      log(`${message.method} failed: ${err?.stack ?? err}`);
      return errorResponse(message.id, ERROR.INTERNAL_ERROR, 'Internal error');
    }
  }

  /**
   * Handle one line of the stdio transport.
   * @returns {Promise<string|null>} the serialized response (no newline), or null when none is due
   */
  async function handleLine(line) {
    const text = line.endsWith('\r') ? line.slice(0, -1) : line;
    if (text.trim() === '') return null;
    let message;
    try {
      message = JSON.parse(text);
    } catch (err) {
      log(`parse error: ${err.message}`);
      return JSON.stringify(errorResponse(null, ERROR.PARSE_ERROR, 'Parse error'));
    }
    const response = await handle(message);
    return response === null ? null : JSON.stringify(response);
  }

  return { handle, handleLine, state, log };
}

/**
 * Serve a dispatcher over newline-delimited stdio streams.
 * Requests are handled as they arrive; each response is written as one line on `output`.
 * @param {ReturnType<typeof createServer>} server
 * @param {{ input: import('node:stream').Readable, output: import('node:stream').Writable }} streams
 * @returns {Promise<void>} settles when the input has ended and every pending request is answered
 */
export function runStdio(server, { input, output }) {
  return new Promise((resolve) => {
    let buffer = '';
    let pending = 0;
    let ended = false;
    const finish = () => { if (ended && pending === 0) resolve(); };

    output.on('error', (err) => {
      server.log(`cannot write to the client: ${err?.code ?? err?.message ?? err}`);
      ended = true;
      pending = 0;
      input.destroy?.();
      resolve();
    });

    const dispatch = (line) => {
      pending += 1;
      server.handleLine(line)
        .then((out) => { if (out !== null && output.writable) output.write(`${out}\n`); })
        .catch((err) => { server.log(`unhandled: ${err?.stack ?? err}`); })
        .finally(() => { pending -= 1; finish(); });
    };

    input.setEncoding?.('utf8');
    input.on('data', (chunk) => {
      buffer += chunk;
      let nl = buffer.indexOf('\n');
      while (nl >= 0) {
        dispatch(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf('\n');
      }
    });
    input.on('end', () => {
      if (buffer !== '') dispatch(buffer);
      buffer = '';
      ended = true;
      finish();
    });
  });
}
