import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';

test('--out-dir writes report.md and report.json; JSON equals stdout JSON; Markdown shows paths as given', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-out-'));
  try {
    const dir = path.join(out, 'reports', 'run1');
    const r = await main(['check', 'test/fixtures/html/core/two-h1', '--format', 'json', '--out-dir', dir], { env: { RE_ENGINE_NOW: '2026-12-15' }, cwd: REPO_ROOT });
    assert.equal(r.exitCode, 1);
    assert.equal(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'), r.stdout);
    const md = fs.readFileSync(path.join(dir, 'report.md'), 'utf8');
    // Phase 2 Step 6.1: the run lists compliance rules to confirm, so the report starts with the broker-review line.
    assert.match(md, /^Compliance checklist for review by your broker of record\. Not legal advice\.\n\n# re-engine check report\nTarget: test\/fixtures\/html\/core\/two-h1 · Site: none · Mode: draft/);
    assert.ok(!md.includes(REPO_ROOT), 'no absolute paths in Markdown (C20)');
    assert.equal(JSON.parse(r.stdout).inputs.dist, path.join(REPO_ROOT, 'test/fixtures/html/core/two-h1'));
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
