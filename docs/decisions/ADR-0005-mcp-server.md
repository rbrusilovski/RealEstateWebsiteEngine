# ADR-0005: The engine's MCP server is a minimal zero-dependency stdio JSON-RPC server

Status: Accepted (2026-12-15, Phase 2 Step 1.1)

## Context

Roadmap section 1.8 (decision D-008) adds an MCP server, `packages/mcp`, declared in the plugin's
`.mcp.json`, so an agent gets a structured answer in one tool call instead of shelling out to
`re-engine` and parsing a report. Every tool is a thin adapter over the functions the CLI commands use;
the server holds no rules. The roadmap leaves the implementation to the Phase 2 planner, who recorded a
lean (plan A7) and left the decision to this ADR. Risk R3 (the plugin's npm dependencies are not
installed until the operator runs `npm ci`) applies to the server as it does to the CLI.

The server needs only the tools part of MCP: `initialize`, `notifications/initialized`, `ping`,
`tools/list` and `tools/call`, over stdio, to one client (Claude Code) that starts it as a child process.
It needs no resources, prompts, sampling, HTTP transport, authentication or server-to-client requests.

## Options

**(a) The official SDK, `@modelcontextprotocol/sdk`.** `npm view` on 2026-12-15: version 1.32.2 with 17
runtime dependencies (among them `express`, `hono`, `cors`, `jose`, `eventsource`,
`express-rate-limit`, `zod`), most of them for the HTTP transports and OAuth the engine does not use.
Its `types.js` lists the protocol revisions `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05` and
`2024-10-07`. For: maintained against the spec, schema validation of every message, future features
for free. Against: a large install for a plugin that already needs a first-run `npm ci` (R3), a second
`zod` copy beside `@website-engine/schema`'s, an upgrade cadence the engine would have to follow, and
under R3 the server itself could not start without `node_modules`, so it could not even tell the
operator what is missing.

**(b) A minimal zero-dependency implementation:** newline-delimited JSON-RPC 2.0 over stdin/stdout in
one module (`packages/mcp/src/server.js`, about 270 lines) using only node built-ins. For: no new
dependency or licence, starts with no `node_modules` (R3), small enough to read in one sitting, fully
covered by the engine's tests. Against: the engine owns protocol conformance and must add any future
protocol feature by hand.

## Decision

Option (b). The tools part of MCP over stdio is a small, stable surface; the SDK's weight is almost all
in parts the engine does not use; and only (b) lets the server answer when dependencies are missing.
No registry package is added for the server (`DEPENDENCIES.md`); `packages/mcp` depends only on the
workspace link `@website-engine/cli` (`file:../cli`), which tool handlers load lazily from Step 1.2 on.

### Transport and framing

- One JSON-RPC 2.0 message per line on stdin and stdout, UTF-8, `\n`-terminated (a trailing `\r` is
  ignored; blank lines are skipped). stdout carries only JSON-RPC messages; every log line goes to
  stderr with the prefix `[website-engine mcp]`.
- Requests are answered as they complete (responses carry the request id; order is not guaranteed).
- When stdin ends, the server answers every pending request and exits 0. If stdout fails (the client
  closed the pipe), the server logs to stderr and stops reading.
- JSON-RPC batches (arrays) are refused with -32600; MCP removed batching in `2025-06-18`, and no client
  of this server sends them.

### Protocol versions

Supported protocol versions: `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`

`initialize` answers with the client's `protocolVersion` when it is in this list, otherwise with the
newest one (the MCP negotiation rule: the client then decides whether it can continue). The result is
`{ protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: { name:
"website-engine", version } }`, `version` being `packages/mcp/package.json`'s. The server does not
refuse requests that arrive before `notifications/initialized` (Claude Code sends `tools/list` right
after it; being lenient costs nothing for a read-only list).

Claude Code 2.1.347 (the client on this machine) speaks a newer revision, 2026-07-28, first: it sends a
`server/discover` probe and, when the server answers "method not found", falls back to the
`initialize` handshake of the 2025 revisions. Observed on 2026-12-15 with `claude mcp list` against this
server in a temporary `HOME` (wire log captured through a tee wrapper):

```
C> {"jsonrpc":"2.0","id":"server-discover-probe-1","method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28",...}}}
S> {"jsonrpc":"2.0","id":"server-discover-probe-1","error":{"code":-32601,"message":"Method not found: server/discover"}}
C> {"method":"initialize","params":{"protocolVersion":"2025-11-25",...,"clientInfo":{"name":"claude-code",...,"version":"2.1.347"}},"jsonrpc":"2.0","id":0}
S> {"jsonrpc":"2.0","id":0,"result":{"protocolVersion":"2025-11-25","capabilities":{"tools":{"listChanged":false}},"serverInfo":{"name":"website-engine","version":"0.1.0"}}}
C> {"jsonrpc":"2.0","method":"notifications/initialized"}
C> {"method":"tools/list","jsonrpc":"2.0","id":1}
S> {"jsonrpc":"2.0","id":1,"result":{"tools":[]}}
```

`claude mcp list` reported `website-engine: ... - √ Connected`. The 2026-07-28 revision is therefore not
needed today; supporting it is a follow-up for when a client stops falling back (see Consequences).

### Error codes

| Code | When |
|---|---|
| -32700 Parse error | a line is not valid JSON (id `null`); the server keeps serving |
| -32600 Invalid Request | not a JSON-RPC 2.0 object, a batch, no or non-string `method`, or an id that is not a string or integer (id `null` when the id is unusable) |
| -32601 Method not found | any method other than `initialize`, `ping`, `tools/list`, `tools/call` (including `server/discover`) |
| -32602 Invalid params | `initialize` without a string `protocolVersion`; `tools/call` without a string `name`, with non-object `arguments`, or naming an unknown tool |
| -32603 Internal error | an unexpected exception in a method handler (details go to stderr only) |

Notifications (no `id`) never get a response; unknown notifications are ignored. Responses sent by the
client are ignored, because the server sends no requests. A tool that fails is not a JSON-RPC error:
`tools/call` returns a result with `isError: true` and a text explanation, as MCP specifies for tool
execution errors.

### Risk R3: dependencies not installed

`packages/mcp/bin/re-engine-mcp.js` and `src/server.js` import only node built-ins, and tool
definitions (names, descriptions, input schemas) are plain objects, so with no `node_modules` the
server still starts and answers `initialize`, `ping` and `tools/list`. Tool handlers load the CLI API
(`@website-engine/cli/api`, Step 1.2) with a dynamic `import()` when called. If that import fails with
`ERR_MODULE_NOT_FOUND` (or `MODULE_NOT_FOUND`, also as an error's `cause`), the call returns
`isError: true` with the text "The engine's npm dependencies are not installed. Run `npm ci` in the
plugin root (<path>), then call the tool again." Tested by spawning a copy of `packages/mcp` in an empty
temporary directory and by an in-process tool whose handler imports a package that does not exist.

### How the client test stays independent of the server code

`packages/mcp/test/helpers/stdio-client.js` imports nothing from `packages/mcp/src`. It spawns the bin
with `node` (as `.mcp.json` will tell Claude Code to), sets `CLAUDE_PLUGIN_ROOT` and the no-network hook
in `NODE_OPTIONS`, writes JSON-RPC lines to stdin and matches responses by id from stdout; it reads the
supported protocol versions from this ADR, not from the server. In-process tests call the dispatcher
(`createServer().handle`) directly so coverage does not depend on child processes. Steps 1.3 and 1.4
reuse the same client for the tool calls and the `.mcp.json` start-up test.

## Consequences

- No new registry dependency, licence or audit surface; `npm audit --omit=dev` is unchanged.
- The engine owns protocol conformance. When Claude Code (or another client the engine supports) stops
  falling back from 2026-07-28 to the `initialize` handshake, add that revision to the list above and
  implement what it requires (`server/discover` at least) in `src/server.js`, with a client test.
- `packages/mcp` holds transport and tool adapters only; rule logic stays in `packages/cli` (plan A8).
- Logging to stdout anywhere in a module the server loads would corrupt the protocol; the spawned test
  asserts that every stdout line is a JSON-RPC message.

## Fallback

If the hand-written server proves wrong against a client, switch to option (a): install
`@modelcontextprotocol/sdk` (exact version, `DEPENDENCIES.md`), keep the tool definitions and handlers
unchanged (they are plain objects and functions), and replace `createServer` / `runStdio` with the SDK's
`Server` and `StdioServerTransport`. The stdio client test, which shares no code with the server, then
checks the swap. R3 would then need a tiny dependency-free launcher that reports missing modules.
