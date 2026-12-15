#!/usr/bin/env node
// Engine MCP server over stdio (ADR-0005). stdout carries only JSON-RPC messages; logs go to stderr.
// This file imports only node built-ins (through src/server.js and src/tools/), so the server still starts
// and answers `initialize` and `tools/list` when the plugin's npm dependencies are not installed (risk R3);
// the tools load the CLI API lazily when called.
import { createServer, runStdio } from '../src/server.js';
import { TOOLS } from '../src/tools/index.js';

const server = createServer({ tools: TOOLS });
runStdio(server, { input: process.stdin, output: process.stdout });
