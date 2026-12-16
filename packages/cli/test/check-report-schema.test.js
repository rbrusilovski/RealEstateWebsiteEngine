import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { makeAjv } from '../../../test/helpers/ajv.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const schema = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages/cli/schema/report.schema.json'), 'utf8'));

test('JSON reports from pass, fail, error, suppressed and acknowledged runs validate against report.schema.json', async () => {
  const validate = makeAjv().compile(schema);
  const reports = [];
  const json = async (args, opts = {}) => {
    const r = await main([...args, '--format', 'json'], { env: { ...ENV, ...opts.env }, cwd: REPO_ROOT, plugins: opts.plugins });
    reports.push([args.join(' '), JSON.parse(r.stdout)]);
    return JSON.parse(r.stdout);
  };
  const harbor = await json(['check', 'test/fixtures/html/minimal', '--site', 'test/fixtures/clients/harbor-solo-tx']);
  assert.equal(harbor.result.status, 'pass');
  // Phase 2 Step 6.1: a compliance report carries the broker-review line and every rule to confirm a reason.
  assert.equal(harbor.disclaimer, 'Compliance checklist for review by your broker of record. Not legal advice.');
  assert.ok(harbor.rules_to_confirm.length > 0 && harbor.rules_to_confirm.every((e) => typeof e.reason === 'string'));
  assert.equal(schema.properties.disclaimer.const, harbor.disclaimer);
  assert.ok(!schema.required.includes('disclaimer'), 'disclaimer is optional (report_version 1)');
  assert.equal((await json(['check', 'test/fixtures/html/core/two-h1'])).result.status, 'fail');

  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([
    { id: 'FAKE-CONFIRM', check: 'fake.confirm', severity: 'confirm', confidence: 'unverified' },
    { id: 'FAKE-BOOM', check: 'fake.boom', severity: 'warn' },
  ]) });
  try {
    fs.copyFileSync(fixture('suppressions/valid.yaml'), path.join(site, 'suppressions.yaml'));
    const sup = await json(['check', 'test/fixtures/html/core/two-h1', '--site', site]);
    assert.equal(sup.summary.suppressed, 1);

    const confirm = { id: 'fake.confirm', title: 'Confirm', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-CONFIRM'], run(ctx) { ctx.report('FAKE-CONFIRM', { message: 'Please confirm' }); } };
    editYaml(path.join(site, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], { acknowledged: [{ rule: 'FAKE-CONFIRM', by: 'Fixture Operator', role: 'operator', date: '2026-12-15', note: 'Checked with the broker.' }] }));
    const boom = { id: 'fake.boom', title: 'Boom', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-BOOM'], run() { throw new Error('x'); } };
    // J1-3: every rule in the engine data needs a registered producer, so both fake plugins are registered
    // and --only selects the one under test.
    const all = [...defaultPlugins, confirm, boom];
    const ack = await json(['check', 'test/fixtures/html/minimal', '--site', site, '--only', 'fake.confirm'], { env: { RE_ENGINE_ROOT: root }, plugins: all });
    assert.equal(ack.summary.acknowledged, 1);
    // Step 4.4: the national checklist-only CAN-SPAM-POSTAL-ADDRESS and CONSENT-10DLC-WORDING now sort before it.
    assert.equal(ack.rules_to_confirm.find((e) => e.id === 'FAKE-CONFIRM')?.confidence, 'unverified');

    assert.equal((await json(['check', 'test/fixtures/html/minimal', '--only', 'fake.boom'], { env: { RE_ENGINE_ROOT: root }, plugins: all })).result.status, 'error');
  } finally { removeCopy(site); removeEngineRoot(root); }

  await json(['data', 'validate', 'test/fixtures/data/bad-missing-sources.yaml']);
  await json(['content', 'validate', 'test/fixtures/clients/harbor-solo-tx']);
  assert.ok(reports.length >= 7);
  for (const [name, rep] of reports) assert.ok(validate(rep), `${name}: ${JSON.stringify(validate.errors)}`);
});
