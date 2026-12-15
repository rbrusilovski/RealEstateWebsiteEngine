import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { engineRoot, isWithin, toPosixRel, isEngineRoot, resolveFrom } from '../src/util/paths.js';
import { now, isoDay, daysBetween } from '../src/util/clock.js';
import { EngineError } from '../src/util/errors.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';

test('engineRoot defaults to the repo and honours RE_ENGINE_ROOT', () => {
  assert.equal(engineRoot({}), REPO_ROOT);
  assert.equal(isEngineRoot(REPO_ROOT), true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-root-'));
  try {
    assert.throws(() => engineRoot({ RE_ENGINE_ROOT: dir }), EngineError);
    fs.mkdirSync(path.join(dir, '.claude-plugin'));
    fs.writeFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), '{}');
    assert.equal(engineRoot({ RE_ENGINE_ROOT: dir }), dir);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('isWithin and toPosixRel', () => {
  assert.equal(isWithin('/a/b', '/a/b'), true);
  assert.equal(isWithin('/a/b', '/a/b/c/d'), true);
  assert.equal(isWithin('/a/b', '/a/bc'), false);
  assert.equal(isWithin('/a/b', '/a/b/../c'), false);
  assert.equal(isWithin('/a/b', '/etc/passwd'), false);
  assert.equal(toPosixRel('/a', '/a/b/c.html'), 'b/c.html');
  assert.equal(resolveFrom('/x', 'y'), '/x/y');
});

test('clock honours RE_ENGINE_NOW', () => {
  assert.equal(now({ RE_ENGINE_NOW: '2027-04-01' }).toISOString(), '2027-04-01T00:00:00.000Z');
  assert.equal(now({ RE_ENGINE_NOW: '2026-12-15T12:00:00Z' }).toISOString(), '2026-12-15T12:00:00.000Z');
  assert.ok(Math.abs(now({}).getTime() - Date.now()) < 5000);
  assert.ok(now({ RE_ENGINE_NOW: '' }) instanceof Date);
  assert.throws(() => now({ RE_ENGINE_NOW: 'tomorrow' }), EngineError);
  assert.throws(() => now({ RE_ENGINE_NOW: '2026-13-45' }), EngineError);
  assert.equal(isoDay(new Date('2026-12-15T23:00:00Z')), '2026-12-15');
  assert.equal(daysBetween('2026-12-15', new Date('2027-03-15T05:00:00Z')), 90);
});

test('J1-11: RE_ENGINE_NOW rejects impossible calendar dates and reads offset-less date-times as UTC', () => {
  assert.throws(() => now({ RE_ENGINE_NOW: '2026-02-30' }), (e) => e instanceof EngineError && /RE_ENGINE_NOW/.test(e.message));
  assert.throws(() => now({ RE_ENGINE_NOW: '2026-02-29T10:00Z' }), EngineError);
  assert.equal(now({ RE_ENGINE_NOW: '2028-02-29' }).toISOString(), '2028-02-29T00:00:00.000Z');
  assert.equal(now({ RE_ENGINE_NOW: '2026-12-15T10:00' }).toISOString(), '2026-12-15T10:00:00.000Z');
  assert.equal(now({ RE_ENGINE_NOW: '2026-12-15T10:00:30.5' }).toISOString(), '2026-12-15T10:00:30.500Z');
  assert.equal(now({ RE_ENGINE_NOW: '2026-12-15T09:00:00+13:00' }).toISOString(), '2026-12-14T20:00:00.000Z');
});

test('J1-11: CLI with RE_ENGINE_NOW east of UTC, an impossible date, and an offset-less time under two TZs', async () => {
  const { main } = await import('../src/main.js');
  const { runCli } = await import('../../../test/helpers/run-cli.js');
  const { REPO_ROOT } = await import('../../../test/helpers/paths.js');
  const east = await main(['check', 'test/fixtures/html/minimal'], { env: { RE_ENGINE_NOW: '2026-12-15T09:00:00+13:00' }, cwd: REPO_ROOT });
  assert.equal(east.exitCode, 0, east.stderr);
  const bad = await main(['check', 'test/fixtures/html/minimal'], { env: { RE_ENGINE_NOW: '2026-02-30' }, cwd: REPO_ROOT });
  assert.equal(bad.exitCode, 2);
  assert.match(bad.stderr, /RE_ENGINE_NOW/);
  for (const TZ of ['UTC', 'America/Los_Angeles']) {
    const r = runCli(['check', 'test/fixtures/html/minimal', '--format', 'json'], { env: { RE_ENGINE_NOW: '2026-12-15T10:00', TZ } });
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.json().generated_at, '2026-12-15T10:00:00.000Z', TZ);
  }
});
