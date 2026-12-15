import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main } from '../src/main.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';

const run = (args, now) => main(args, { env: { RE_ENGINE_NOW: now }, cwd: REPO_ROOT });

test('data stale: fresh data has no findings', async () => {
  const r = await run(['data', 'stale', 'data/engine/core-rules.yaml', '--format', 'json'], '2026-12-15');
  assert.equal(r.exitCode, 0, r.stderr);
  const rep = JSON.parse(r.stdout);
  assert.equal(rep.kind, 'data-stale');
  assert.equal(rep.options.days, 90);
  assert.equal(rep.findings.length, 0);
});

test('data stale: old data -> DATA-STALE warnings, exit 0; --days widens the window', async () => {
  const r = await run(['data', 'stale', 'data/engine/core-rules.yaml', 'test/fixtures/knowledge/good-note.md', '--format', 'json'], '2027-04-01');
  assert.equal(r.exitCode, 0);
  const rep = JSON.parse(r.stdout);
  assert.ok(rep.findings.length > 1);
  assert.ok(rep.findings.every((f) => f.rule === 'DATA-STALE' && f.severity === 'warn'));
  assert.ok(rep.findings.some((f) => f.location.field === '/meta/last_verified'));
  assert.ok(rep.findings.some((f) => /^rule HTML-LANG /.test(f.message)));
  assert.ok(rep.findings.some((f) => f.location.file === 'test/fixtures/knowledge/good-note.md'));
  assert.equal(rep.findings[0].evidence.limit_days, 90);
  const wide = await run(['data', 'stale', 'data/engine/core-rules.yaml', '--days', '400', '--format', 'json'], '2027-04-01');
  assert.equal(JSON.parse(wide.stdout).findings.length, 0);
  const md = await run(['data', 'stale', 'data/engine/core-rules.yaml'], '2027-04-01');
  assert.match(md.stdout, /^# re-engine data stale report\nTarget: data\/engine\/core-rules\.yaml · Days: 90 ·/);
});

test('data stale: invalid files -> exit 1; bad --days and missing paths -> exit 2', async () => {
  const bad = await run(['data', 'stale', 'test/fixtures/data/bad-missing-sources.yaml'], '2026-12-15');
  assert.equal(bad.exitCode, 1);
  const d = await run(['data', 'stale', '--days', 'ten'], '2026-12-15');
  assert.equal(d.exitCode, 2);
  assert.match(d.stderr, /--days must be a whole number/);
  const m = await run(['data', 'stale', 'missing-dir'], '2026-12-15');
  assert.equal(m.exitCode, 2);
});

test('J1-2: data stale still reports engine-domain data (core-rules.yaml) with a 2030 clock', async () => {
  const r = await run(['data', 'stale', '--format', 'json'], '2030-01-01T12:00:00Z');
  assert.equal(r.exitCode, 0);
  const rep = JSON.parse(r.stdout);
  assert.ok(rep.findings.some((f) => f.rule === 'DATA-STALE' && f.location.file === 'data/engine/core-rules.yaml' && f.location.field === '/meta/last_verified'));
});

test('J1-24: data stale --days -3 exits 2 and says how to pass the value (--days=)', async () => {
  const r = await run(['data', 'stale', '--days', '-3'], '2026-12-15');
  assert.equal(r.exitCode, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /--days=/);
  assert.match(r.stderr, /^re-engine: Option '--days' argument is ambiguous\..*\nUsage: re-engine data stale /);
  const eq = await run(['data', 'stale', '--days=-3'], '2026-12-15');
  assert.equal(eq.exitCode, 2);
  assert.match(eq.stderr, /--days must be a whole number of days \(got "-3"\)/);
});
