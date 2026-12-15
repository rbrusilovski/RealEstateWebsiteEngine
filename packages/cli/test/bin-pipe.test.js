// J1-18: a closed stdout pipe is not a crash.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { CLI_BIN, NO_NETWORK, REPO_ROOT } from '../../../test/helpers/paths.js';
import { DEFAULT_NOW } from '../../../test/helpers/run-cli.js';

/** Spawn the CLI, read the first stdout chunk, then close the read end of the pipe. */
function runAndCloseEarly(args) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, RE_ENGINE_NOW: DEFAULT_NOW };
    env.NODE_OPTIONS = [env.NODE_OPTIONS, `--import=${pathToFileURL(NO_NETWORK).href}`].filter(Boolean).join(' ');
    const child = spawn(process.execPath, [CLI_BIN, ...args], { cwd: REPO_ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    let first = 0;
    child.stderr.on('data', (d) => { stderr += d; });
    child.stdout.once('data', (d) => { first = d.length; child.stdout.destroy(); });
    child.on('error', reject);
    child.on('close', (code, signal) => resolve({ code, signal, stderr, first }));
  });
}

test('J1-18: closing stdout after the first chunk of a report over 64 KB keeps exit code 1 and prints no stack trace', async () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-pipe-'));
  try {
    // No lang attribute (HTML-LANG, blocker: exit 1) and 1500 duplicate-attribute parse errors (warn).
    const lines = ['<!doctype html><html><head><meta charset="utf-8"><title>Pipe</title></head><body><h1>Pipe</h1>'];
    for (let i = 0; i < 1500; i += 1) lines.push('<p x x></p>');
    lines.push('</body></html>');
    fs.writeFileSync(path.join(dist, 'index.html'), lines.join('\n'));
    for (const format of ['md', 'json']) {
      const r = await runAndCloseEarly(['check', dist, '--format', format]);
      assert.ok(r.first > 0, 'read a first chunk');
      assert.equal(r.signal, null);
      assert.equal(r.code, 1, r.stderr);
      assert.doesNotMatch(r.stderr, /Unhandled 'error' event/);
      assert.doesNotMatch(r.stderr, /EPIPE|at .*\(node:/);
    }
  } finally { fs.rmSync(dist, { recursive: true, force: true }); }
});

test('J1-18: any other stdout write error exits 2 with one line on stderr', { skip: !fs.existsSync('/dev/full') && 'no /dev/full' }, async () => {
  const out = fs.openSync('/dev/full', 'w');
  try {
    const env = { ...process.env, RE_ENGINE_NOW: DEFAULT_NOW };
    env.NODE_OPTIONS = [env.NODE_OPTIONS, `--import=${pathToFileURL(NO_NETWORK).href}`].filter(Boolean).join(' ');
    const r = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [CLI_BIN, 'check', 'test/fixtures/html/core/two-h1'], { cwd: REPO_ROOT, env, stdio: ['ignore', out, 'pipe'] });
      let stderr = '';
      child.stderr.on('data', (d) => { stderr += d; });
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, stderr }));
    });
    assert.equal(r.code, 2);
    assert.equal(r.stderr, 're-engine: cannot write the report to stdout: ENOSPC\n');
  } finally { fs.closeSync(out); }
});
