import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { main } from '../src/main.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const run = (file, cwd = REPO_ROOT) => main(['intake', 'validate', file, '--format', 'json'], { env: ENV, cwd });
const rules = (r) => [...new Set(JSON.parse(r.stdout).findings.map((f) => f.rule))].sort();

test('harbor intake -> exit 0, no findings', async () => {
  const r = await run('test/fixtures/clients/harbor-solo-tx/intake.yaml');
  assert.equal(r.exitCode, 0, r.stdout);
  assert.deepEqual(JSON.parse(r.stdout).findings, []);
  const md = await main(['intake', 'validate', 'test/fixtures/clients/harbor-solo-tx/intake.yaml'], { env: ENV, cwd: REPO_ROOT });
  assert.match(md.stdout, /^# re-engine intake validate report/);
});

test('TODO values -> CONTENT-TODO-DRAFT warn, exit 0', async () => {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    const file = path.join(site, 'intake.yaml');
    editYaml(file, (d) => {
      d.setIn(['texts_leads'], 'TODO: ask whether she texts leads');
      d.setIn(['display_name'], 'TODO: confirm the display name');
    });
    const r = await run(file);
    assert.equal(r.exitCode, 0, r.stdout);
    assert.deepEqual(rules(r), ['CONTENT-TODO-DRAFT']);
    const rep = JSON.parse(r.stdout);
    assert.deepEqual(rep.findings.map((f) => f.location.field).sort(), ['/display_name', '/texts_leads']);
    assert.ok(rep.findings.every((f) => f.location.root === 'input' && f.location.line >= 1));
  } finally { removeCopy(site); }
});

test('schema error -> INTAKE-SCHEMA with line, exit 1; YAML error -> INTAKE-SCHEMA', async () => {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    const file = path.join(site, 'intake.yaml');
    editYaml(file, (d) => d.setIn(['segment'], 'not_a_segment'));
    const r = await run(file);
    assert.equal(r.exitCode, 1);
    assert.deepEqual(rules(r), ['INTAKE-SCHEMA']);
    const f = JSON.parse(r.stdout).findings[0];
    assert.equal(f.location.field, '/segment');
    assert.equal(f.location.line, fs.readFileSync(file, 'utf8').split('\n').findIndex((l) => l.startsWith('segment:')) + 1);
    fs.writeFileSync(file, 'segment: [\n');
    const y = await run(file);
    assert.equal(y.exitCode, 1);
    assert.match(JSON.parse(y.stdout).findings[0].message, /^YAML error/);
  } finally { removeCopy(site); }
});

test('missing file -> exit 2; too many arguments -> exit 2', async () => {
  const r = await run('nope/intake.yaml');
  assert.equal(r.exitCode, 2);
  assert.match(r.stderr, /file not found: nope\/intake\.yaml/);
  const t = await main(['intake', 'validate', 'a', 'b'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(t.exitCode, 2);
});
