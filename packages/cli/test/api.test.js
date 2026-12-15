// Phase 2 Step 1.2: the programmatic API returns the same report and exit code as the CLI's --format json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as api from '@website-engine/cli/api';
import { runCli, DEFAULT_NOW } from '../../../test/helpers/run-cli.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: DEFAULT_NOW };
const COMMON = { env: ENV, cwd: REPO_ROOT };
const HARBOR = fixture('clients', 'harbor-solo-tx');
const rel = (abs) => path.relative(REPO_ROOT, abs);

/** Drop `checks[].duration_ms`, the one field that differs between two runs. */
function normalize(report) {
  const r = structuredClone(report);
  for (const c of r.checks) delete c.duration_ms;
  return r;
}

/** Run the CLI in a child process (pinned clock, no network) and the API in-process; compare both. */
async function same(args, call) {
  const cli = runCli([...args, '--format', 'json']);
  assert.notEqual(cli.code, 2, `CLI exit 2: ${cli.stderr}`);
  const { report, exitCode } = await call();
  assert.equal(exitCode, cli.code, `exit code: api ${exitCode}, cli ${cli.code}`);
  assert.equal(report.result.exit_code, exitCode);
  // The API returns the object itself; round-trip it as the CLI renders it before comparing.
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(report))), normalize(cli.json()));
  return { report, exitCode };
}

/** A copy of the harbor fixture with `file` replaced by malformed YAML. */
function brokenCopy(file) {
  const site = copyFixture(HARBOR);
  fs.writeFileSync(path.join(site, file), 'display_name: [unclosed\n');
  return site;
}

test('API exports the six command functions and the error classes', () => {
  for (const fn of ['dataValidate', 'dataStale', 'intakeValidate', 'briefValidate', 'contentValidate', 'check']) {
    assert.equal(typeof api[fn], 'function', fn);
  }
  assert.equal(typeof api.UsageError, 'function');
  assert.equal(typeof api.EngineError, 'function');
  assert.equal(api.DEFAULT_STALE_DAYS, 90);
});

test('data validate: repo defaults pass (exit 0), a bad data file fails (exit 1)', async () => {
  const ok = await same(['data', 'validate'], () => api.dataValidate(COMMON));
  assert.equal(ok.exitCode, 0);
  assert.equal(ok.report.kind, 'data-validate');
  const bad = fixture('data', 'bad-duplicate-id.yaml');
  const fail = await same(['data', 'validate', rel(bad)], () => api.dataValidate({ ...COMMON, paths: [bad] }));
  assert.equal(fail.exitCode, 1);
});

test('data stale: repo defaults pass (exit 0), an invalid file fails (exit 1); days is honoured', async () => {
  const ok = await same(['data', 'stale'], () => api.dataStale(COMMON));
  assert.equal(ok.exitCode, 0);
  assert.equal(ok.report.options.days, 90);
  const bad = fixture('data', 'bad-duplicate-id.yaml');
  const fail = await same(['data', 'stale', rel(bad), '--days', '0'], () => api.dataStale({ ...COMMON, paths: [bad], days: 0 }));
  assert.equal(fail.exitCode, 1);
  assert.equal(fail.report.options.days, 0);
});

test('intake validate: harbor passes (exit 0), malformed YAML fails (exit 1)', async () => {
  const file = path.join(HARBOR, 'intake.yaml');
  const ok = await same(['intake', 'validate', rel(file)], () => api.intakeValidate({ ...COMMON, file }));
  assert.equal(ok.exitCode, 0);
  assert.equal(ok.report.kind, 'intake-validate');
  const site = brokenCopy('intake.yaml');
  try {
    const bad = path.join(site, 'intake.yaml');
    const fail = await same(['intake', 'validate', bad], () => api.intakeValidate({ ...COMMON, file: bad }));
    assert.equal(fail.exitCode, 1);
    assert.ok(fail.report.findings.some((f) => f.rule === 'INTAKE-SCHEMA'));
  } finally { removeCopy(site); }
});

test('brief validate: harbor passes (exit 0), malformed YAML fails (exit 1)', async () => {
  const file = path.join(HARBOR, 'brief.yaml');
  const ok = await same(['brief', 'validate', rel(file)], () => api.briefValidate({ ...COMMON, file }));
  assert.equal(ok.exitCode, 0);
  assert.equal(ok.report.kind, 'brief-validate');
  const site = brokenCopy('brief.yaml');
  try {
    const bad = path.join(site, 'brief.yaml');
    const fail = await same(['brief', 'validate', bad], () => api.briefValidate({ ...COMMON, file: bad }));
    assert.equal(fail.exitCode, 1);
    assert.ok(fail.report.findings.some((f) => f.rule === 'BRIEF-SCHEMA'));
  } finally { removeCopy(site); }
});

test('content validate: harbor passes (exit 0), a site without content/site fails (exit 1)', async () => {
  const ok = await same(['content', 'validate', rel(HARBOR)], () => api.contentValidate({ ...COMMON, siteDir: HARBOR }));
  assert.equal(ok.exitCode, 0);
  assert.equal(ok.report.kind, 'content-validate');
  const site = copyFixture(HARBOR);
  try {
    fs.rmSync(path.join(site, 'content', 'site'), { recursive: true });
    const fail = await same(['content', 'validate', site], () => api.contentValidate({ ...COMMON, siteDir: site }));
    assert.equal(fail.exitCode, 1);
  } finally { removeCopy(site); }
});

test('check: minimal with harbor passes (exit 0), a page with no h1 fails (exit 1)', async () => {
  const dist = fixture('html', 'minimal');
  const ok = await same(['check', rel(dist), '--site', rel(HARBOR)], () => api.check({ ...COMMON, dist, site: HARBOR }));
  assert.equal(ok.exitCode, 0);
  assert.equal(ok.report.kind, 'check');
  const bad = fixture('html', 'core', 'no-h1');
  const fail = await same(['check', rel(bad)], () => api.check({ ...COMMON, dist: bad }));
  assert.equal(fail.exitCode, 1);
  assert.ok(fail.report.findings.some((f) => f.rule === 'HTML-ONE-H1'));
  const only = await same(['check', rel(bad), '--only', 'core.html-basics', '--no-browser'],
    () => api.check({ ...COMMON, dist: bad, only: ['core.html-basics'], browser: false }));
  assert.deepEqual(only.report.options.only, ['core.html-basics']);
});

test('explicit now and engineRoot options replace the environment', async () => {
  const now = new Date(DEFAULT_NOW);
  const { report } = await api.dataValidate({ env: {}, cwd: REPO_ROOT, now, engineRoot: REPO_ROOT });
  assert.equal(report.generated_at, DEFAULT_NOW);
  // Defaults: process.env and process.cwd() (the test runs with the repo as an engine root).
  const dflt = await api.intakeValidate({ file: path.join(HARBOR, 'intake.yaml'), now });
  assert.equal(dflt.exitCode, 0);
  await assert.rejects(api.dataValidate({ ...COMMON, now: new Date('nope') }), api.UsageError);
  await assert.rejects(api.dataValidate({ ...COMMON, now: DEFAULT_NOW }), /now must be a valid Date/);
  await assert.rejects(api.dataValidate({ ...COMMON, engineRoot: 'relative/root' }), /engineRoot must be an absolute path/);
  await assert.rejects(api.dataValidate({ ...COMMON, engineRoot: path.join(REPO_ROOT, 'docs') }),
    (e) => e instanceof api.EngineError && /no \.claude-plugin\/plugin\.json/.test(e.message));
  await assert.rejects(api.dataValidate({ ...COMMON, env: { RE_ENGINE_NOW: 'bad' } }), api.EngineError);
  await assert.rejects(api.dataValidate({ ...COMMON, cwd: 'rel' }), /cwd must be an absolute path/);
});

test('usage errors: relative or missing paths and bad options throw UsageError (the CLI exits 2)', async () => {
  const cases = [
    [() => api.intakeValidate({ ...COMMON, file: 'test/fixtures/clients/harbor-solo-tx/intake.yaml' }), /file must be an absolute path/],
    [() => api.briefValidate({ ...COMMON }), /file must be a non-empty path/],
    [() => api.contentValidate({ ...COMMON, siteDir: 'x' }), /siteDir must be an absolute path/],
    [() => api.dataValidate({ ...COMMON, paths: ['data'] }), /path must be an absolute path/],
    [() => api.dataStale({ ...COMMON, paths: 'data' }), /paths must be an array/],
    [() => api.dataStale({ ...COMMON, days: -1 }), /days must be a whole number/],
    [() => api.dataStale({ ...COMMON, days: 1.5 }), /days must be a whole number/],
    [() => api.check({ ...COMMON, dist: 'dist' }), /dist must be an absolute path/],
    [() => api.check({ ...COMMON, dist: fixture('html', 'minimal'), site: 'rel' }), /site must be an absolute path/],
    [() => api.check({ ...COMMON, dist: fixture('html', 'minimal'), release: true }), /--release requires --site/],
    [() => api.check({ ...COMMON, dist: fixture('html', 'minimal'), site: HARBOR, release: true, only: ['html'] }), /cannot be combined/],
    [() => api.check({ ...COMMON, dist: fixture('html', 'minimal'), only: 'html' }), /only must be an array/],
  ];
  for (const [call, re] of cases) await assert.rejects(call(), (e) => e instanceof api.UsageError && re.test(e.message), String(re));
  assert.equal(runCli(['check', 'test/fixtures/html/minimal', '--release']).code, 2);
});

test('engine errors: missing inputs throw EngineError naming the label or the path (the CLI exits 2)', async () => {
  const missing = path.join(REPO_ROOT, 'no-such-dir');
  const cases = [
    [() => api.intakeValidate({ ...COMMON, file: missing, label: 'no-such-dir' }), 'file not found: no-such-dir'],
    [() => api.briefValidate({ ...COMMON, file: HARBOR }), `file is a directory, expected a file: ${HARBOR}`],
    [() => api.contentValidate({ ...COMMON, siteDir: path.join(HARBOR, 'intake.yaml'), label: 'x' }), 'site directory is not a directory: x'],
    [() => api.dataValidate({ ...COMMON, paths: [missing] }), `path not found: ${missing}`],
    [() => api.dataStale({ ...COMMON, paths: [path.join(HARBOR, 'media')], labels: ['media'] }), 'no data or knowledge files under media'],
    [() => api.check({ ...COMMON, dist: missing, labels: { dist: 'd' } }), 'dist directory not found: d'],
    [() => api.check({ ...COMMON, dist: fixture('html', 'minimal'), site: missing }), `site directory not found: ${missing}`],
  ];
  for (const [call, msg] of cases) await assert.rejects(call(), (e) => e instanceof api.EngineError && e.message.includes(msg), msg);
  const cli = runCli(['check', 'no-such-dir']);
  assert.equal(cli.code, 2);
  assert.match(cli.stderr, /dist directory not found: no-such-dir/);
});
