#!/usr/bin/env node
import { main } from '../src/main.js';

const result = await main(process.argv.slice(2), { env: process.env, cwd: process.cwd() });
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
