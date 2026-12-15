#!/usr/bin/env node
import { main } from '../src/main.js';

const result = await main(process.argv.slice(2), { env: process.env, cwd: process.cwd() });

// J1-18: a reader that closes the pipe early (`re-engine check … | head`) is not a crash. EPIPE
// ends the process with the exit code already computed; any other write error exits 2 with one line.
function onWriteError(name) {
  return (err) => {
    if (err?.code === 'EPIPE') process.exit(result.exitCode);
    if (name !== 'stderr') {
      try { process.stderr.write(`re-engine: cannot write the report to ${name}: ${err?.code ?? err?.message ?? err}\n`); } catch { /* nothing left to report to */ }
    }
    process.exit(2);
  };
}
process.stdout.on('error', onWriteError('stdout'));
process.stderr.on('error', onWriteError('stderr'));

if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
process.exitCode = result.exitCode;
