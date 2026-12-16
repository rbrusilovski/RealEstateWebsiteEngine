import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy } from '../../../test/helpers/fixture-copy.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const run = (args, opts = {}) => main(args, { env: { ...ENV, ...opts.env }, cwd: REPO_ROOT, plugins: opts.plugins });
const H = 'test/fixtures/clients/harbor-solo-tx';

test('exit 0: minimal dist with and without the harbor site', async () => {
  assert.equal((await run(['check', 'test/fixtures/html/minimal', '--site', H])).exitCode, 0);
  const r = await run(['check', 'test/fixtures/html/minimal', '--format', 'json']);
  assert.equal(r.exitCode, 0);
  const rep = JSON.parse(r.stdout);
  // Step 3.4: compliance.identity (inputs dist and site) is skipped without --site too; Step 3.5:
  // compliance.required-links and compliance.license-labels likewise; Step 4.2: compliance.realtor too; Step 5.2:
  // compliance.listings too; Step 5.4: compliance.staleness (input site) too.
  assert.deepEqual(rep.findings.map((f) => [f.rule, f.severity]), [['CHECK-SKIPPED', 'info'], ['CHECK-SKIPPED', 'info'], ['CHECK-SKIPPED', 'info'], ['CHECK-SKIPPED', 'info'], ['CHECK-SKIPPED', 'info'], ['CHECK-SKIPPED', 'info'], ['CHECK-SKIPPED', 'info']]);
  assert.deepEqual(rep.findings.map((f) => f.message.split(' skipped')[0]), ['compliance.listings', 'core.site-gates', 'compliance.identity', 'compliance.staleness', 'compliance.realtor', 'compliance.required-links', 'compliance.license-labels']);
  assert.deepEqual(rep.checks.find((c) => c.id === 'core.site-gates'), { id: 'core.site-gates', title: 'Site release gates', status: 'skipped', reason: 'needs --site', findings: 0, duration_ms: 0 });
});

test('exit 1: two h1', async () => {
  const r = await run(['check', 'test/fixtures/html/core/two-h1']);
  assert.equal(r.exitCode, 1);
  assert.match(r.stdout, /Result: FAIL \(exit 1\)/);
});

test('exit 2: missing dist, missing site, unknown flag, --release without --site, --only matching nothing', async () => {
  const cases = [
    [['check', 'test/fixtures/html/does-not-exist'], /dist directory not found: test\/fixtures\/html\/does-not-exist/],
    [['check', 'test/fixtures/html/minimal', '--site', 'nope'], /site directory not found: nope/],
    [['check', 'test/fixtures/html/minimal', '--frob'], /Unknown option '--frob'|unknown option/i],
    [['check', 'test/fixtures/html/minimal', '--release'], /--release requires --site/],
    [['check', 'test/fixtures/html/minimal', '--only', 'nothing'], /matches no check plugin/],
    [['check', 'test/fixtures/html/minimal', '--only', ','], /--only needs/],
    [['check'], /missing dist/],
  ];
  for (const [args, re] of cases) {
    const r = await run(args);
    assert.equal(r.exitCode, 2, args.join(' '));
    assert.equal(r.stdout, '');
    assert.match(r.stderr, re, args.join(' '));
  }
});

test('exit 2: malformed suppressions file (YAML and structure)', async () => {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    fs.copyFileSync(fixture('suppressions/malformed.yaml'), path.join(site, 'suppressions.yaml'));
    const r = await run(['check', 'test/fixtures/html/minimal', '--site', site]);
    assert.equal(r.exitCode, 2);
    assert.match(r.stderr, /suppressions\.yaml is malformed/);
    fs.writeFileSync(path.join(site, 'suppressions.yaml'), 'suppressions: [\n');
    const y = await run(['check', 'test/fixtures/html/minimal', '--site', site]);
    assert.equal(y.exitCode, 2);
    assert.match(y.stderr, /not valid YAML/);
  } finally { removeCopy(site); }
});

test('exit 2: crashing plugin (CHECK-CRASHED finding and error); report still printed', async () => {
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([{ id: 'FAKE-BOOM', check: 'fake.boom', severity: 'warn' }]) });
  try {
    const boom = { id: 'fake.boom', title: 'Boom', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-BOOM'], run() { throw new Error('kaput'); } };
    const r = await run(['check', 'test/fixtures/html/minimal', '--format', 'json'], { env: { RE_ENGINE_ROOT: root }, plugins: [...defaultPlugins, boom] });
    assert.equal(r.exitCode, 2);
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.result.status, 'error');
    assert.ok(rep.findings.some((f) => f.rule === 'CHECK-CRASHED' && /kaput/.test(f.message)));
    assert.deepEqual(rep.errors.map((e) => e.code), ['CHECK-CRASHED']);
    assert.equal(rep.checks.find((c) => c.id === 'fake.boom').status, 'crashed');
  } finally { removeEngineRoot(root); }
});

test('exit 2: browser plugin without --no-browser (see check-browser.test.js); invalid engine data', async () => {
  const root = makeEngineRoot({ 'broken.yaml': 'meta:\n  id: broken\n' });
  try {
    const r = await run(['check', 'test/fixtures/html/minimal'], { env: { RE_ENGINE_ROOT: root } });
    assert.equal(r.exitCode, 2);
    assert.match(r.stderr, /engine rule data invalid/);
  } finally { removeEngineRoot(root); }
});

test('empty dist -> DIST-EMPTY; symlink and oversize file -> DIST-SKIPPED-FILE', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-dist-'));
  try {
    fs.writeFileSync(path.join(dir, 'style.css'), 'body{}');
    let r = await run(['check', dir, '--format', 'json']);
    assert.equal(r.exitCode, 1);
    assert.ok(JSON.parse(r.stdout).findings.some((f) => f.rule === 'DIST-EMPTY'));
    fs.copyFileSync(fixture('html/minimal/index.html'), path.join(dir, 'index.html'));
    fs.symlinkSync(path.join(dir, 'index.html'), path.join(dir, 'link.html'));
    fs.writeFileSync(path.join(dir, 'big.js'), Buffer.alloc(5 * 1024 * 1024 + 1, 0x20));
    fs.writeFileSync(path.join(dir, 'big.png'), Buffer.alloc(5 * 1024 * 1024 + 1));
    r = await run(['check', dir, '--format', 'json']);
    assert.equal(r.exitCode, 0);
    const skipped = JSON.parse(r.stdout).findings.filter((f) => f.rule === 'DIST-SKIPPED-FILE').map((f) => f.location.file).sort();
    assert.deepEqual(skipped, ['big.js', 'link.html']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('data validate on the repo defaults (with the real plugin registry) exits 0', async () => {
  const r = await run(['data', 'validate']);
  assert.equal(r.exitCode, 0, r.stdout);
});
