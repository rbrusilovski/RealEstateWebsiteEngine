#!/usr/bin/env node
// Engine MCP server over stdio (ADR-0005). stdout carries only JSON-RPC messages; logs go to stderr.
// This file imports only node built-ins (through src/server.js), so the server still starts and answers
// `initialize` and `tools/list` when the plugin's npm dependencies are not installed (risk R3).
import { createServer, runStdio } from '../src/server.js';

const server = createServer();
runStdio(server, { input: process.stdin, output: process.stdout });
