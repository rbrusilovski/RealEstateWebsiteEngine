import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { main } from '../src/main.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const run = (file) => main(['brief', 'validate', file, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
const rules = (r) => [...new Set(JSON.parse(r.stdout).findings.map((f) => f.rule))].sort();

async function withBrief(edit) {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    const file = path.join(site, 'brief.yaml');
    editYaml(file, edit);
    return await run(file);
  } finally { removeCopy(site); }
}

test('harbor brief (approved) -> exit 0, no warnings', async () => {
  const r = await run('test/fixtures/clients/harbor-solo-tx/brief.yaml');
  assert.equal(r.exitCode, 0);
  assert.deepEqual(JSON.parse(r.stdout).findings, []);
});

test('unapproved brief -> BRIEF-UNAPPROVED warn, exit 0', async () => {
  const r = await withBrief((d) => d.deleteIn(['approved_by']));
  assert.equal(r.exitCode, 0);
  assert.deepEqual(rules(r), ['BRIEF-UNAPPROVED']);
});

test('TODO -> warn, exit 0', async () => {
  const r = await withBrief((d) => d.setIn(['direction', 'rationale'], 'TODO: write the rationale after the call'));
  assert.equal(r.exitCode, 0);
  assert.deepEqual(rules(r), ['CONTENT-TODO-DRAFT']);
});

test('schema error -> BRIEF-SCHEMA with line, exit 1', async () => {
  const r = await withBrief((d) => d.setIn(['direction', 'id'], 'neon-future'));
  assert.equal(r.exitCode, 1);
  assert.deepEqual(rules(r), ['BRIEF-SCHEMA']);
  const f = JSON.parse(r.stdout).findings[0];
  assert.equal(f.location.field, '/direction/id');
  assert.ok(f.location.line > 1);
  const bad = await withBrief((d) => d.setIn(['approved_by', 'type'], 'robot'));
  assert.equal(bad.exitCode, 1);
  assert.deepEqual(rules(bad), ['BRIEF-SCHEMA']);
});

test('missing file -> exit 2', async () => {
  const r = await run('missing/brief.yaml');
  assert.equal(r.exitCode, 2);
});
