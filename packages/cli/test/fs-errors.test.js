// J1-19: plausible operator mistakes with paths exit 2 with a message naming the path, never "internal error".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00Z' };
const run = (args) => main(args, { env: ENV, cwd: REPO_ROOT });
const named = (r, p) => {
  assert.equal(r.exitCode, 2, r.stderr);
  assert.equal(r.stdout, '');
  assert.ok(r.stderr.includes(p), `stderr names ${p}: ${r.stderr}`);
  assert.doesNotMatch(r.stderr, /internal error/);
};

test('J1-19: --out-dir pointing at a regular file -> exit 2 naming the path', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-out-'));
  try {
    const file = path.join(dir, 'not-a-dir');
    fs.writeFileSync(file, 'x');
    named(await run(['check', 'test/fixtures/html/minimal', '--out-dir', file]), file);
    named(await run(['data', 'validate', 'data/engine/core-rules.yaml', '--out-dir', path.join(file, 'sub')]), file);
    // A directory where report.json should be written.
    const out = path.join(dir, 'out');
    fs.mkdirSync(path.join(out, 'report.json'), { recursive: true });
    named(await run(['check', 'test/fixtures/html/minimal', '--out-dir', out]), path.join(out, 'report.json'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J1-19: brief validate / intake validate on a directory and content validate on a file -> exit 2 naming the path', async () => {
  const site = fixture('clients/harbor-solo-tx');
  const rel = 'test/fixtures/clients/harbor-solo-tx';
  named(await run(['brief', 'validate', rel]), rel);
  named(await run(['intake', 'validate', rel]), rel);
  assert.match((await run(['brief', 'validate', rel])).stderr, /is a directory, expected a file/);
  named(await run(['content', 'validate', `${rel}/brief.yaml`]), `${rel}/brief.yaml`);
  assert.ok(fs.statSync(site).isDirectory());
});

test('J1-19: check --site with brief.yaml (or intake.yaml) as a directory -> exit 2 naming the path', async () => {
  for (const name of ['brief.yaml', 'intake.yaml']) {
    const site = copyFixture(fixture('clients/harbor-solo-tx'));
    try {
      fs.rmSync(path.join(site, name));
      fs.mkdirSync(path.join(site, name));
      const r = await run(['check', 'test/fixtures/html/minimal', '--site', site]);
      named(r, path.join(site, name));
      assert.match(r.stderr, /is a directory; expected a file/);
    } finally { removeCopy(site); }
  }
});

test('J1-19: an unreadable site file -> exit 2 naming the path', { skip: process.getuid?.() === 0 && 'root can read any file' }, async () => {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  const f = path.join(site, 'content/people/maren-okafor.md');
  try {
    fs.chmodSync(f, 0o000);
    named(await run(['content', 'validate', site]), f);
  } finally { fs.chmodSync(f, 0o644); removeCopy(site); }
});
