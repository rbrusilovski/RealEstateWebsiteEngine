import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { main } from '../src/main.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml, freshenHarborDates } from '../../../test/helpers/fixture-copy.js';
import { parse } from 'yaml';
import { runCli } from '../../../test/helpers/run-cli.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';
import { defaultPlugins } from '../src/checks/index.js';
import { stateSupport, isStateSupported, UNSUPPORTED_SEGMENTS } from '../src/checks/compliance/state-support.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const run = (file, cwd = REPO_ROOT) => main(['intake', 'validate', file, '--format', 'json'], { env: ENV, cwd });
const rules = (r) => [...new Set(JSON.parse(r.stdout).findings.map((f) => f.rule))].sort();

test('harbor intake -> exit 0, no findings', async () => {
  const r = await run('test/fixtures/clients/harbor-solo-tx/intake.yaml');
  assert.equal(r.exitCode, 0, r.stdout);
  assert.deepEqual(JSON.parse(r.stdout).findings, []);
  const md = await main(['intake', 'validate', 'test/fixtures/clients/harbor-solo-tx/intake.yaml'], { env: ENV, cwd: REPO_ROOT });
  // Review round 1 (C3): compliance plugins ran, so the report starts with the broker-review line.
  assert.match(md.stdout, /^Compliance checklist for review by your broker of record\. Not legal advice\.\n\n# re-engine intake validate report/);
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

// ---------------------------------------------------------------------------------------------------------
// Phase 2 Step 3.3: unsupported state and segment, and acknowledgments in intake validate and content validate.

const OR_DIR = fixture('clients/willamette-solo-or');
const OR_WARNING = parse(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance/states/_unsupported.yaml'), 'utf8')).state.operator_warning;
const byRule = (rep, rule) => rep.findings.filter((f) => f.rule === rule);
const ack = (rule, extra = {}) => ({ rule, by: 'Fixture Operator', role: 'operator', date: '2026-12-15', note: 'The operator accepts a manual build and review.', ...extra });
const lineOf = (file, prefix) => fs.readFileSync(file, 'utf8').split('\n').findIndex((l) => l.startsWith(prefix)) + 1;

test('Step 3.3: OR intake -> exit 1, open INTAKE-STATE-UNSUPPORTED confirm and a STATE-MANUAL-REVIEW warn', () => {
  const file = path.join(OR_DIR, 'intake.yaml');
  const r = runCli(['intake', 'validate', file, '--format', 'json']);
  assert.equal(r.code, 1, r.stdout);
  const rep = r.json();
  assert.deepEqual(rep.findings.map((f) => [f.rule, f.severity, f.status]).sort(), [
    ['INTAKE-STATE-UNSUPPORTED', 'confirm', 'open'], ['STATE-MANUAL-REVIEW', 'warn', 'open'],
  ]);
  const [f] = byRule(rep, 'INTAKE-STATE-UNSUPPORTED');
  assert.equal(f.check, 'compliance.state-support');
  assert.equal(f.location.root, 'input');
  assert.equal(f.location.field, '/license_states/0');
  assert.equal(f.location.line, lineOf(file, 'license_states:'));
  assert.deepEqual(f.evidence, { state: 'OR', supported_states: ['CA', 'FL', 'NY', 'TX', 'WA'] });
  const [w] = byRule(rep, 'STATE-MANUAL-REVIEW');
  assert.equal(w.message, `OR: ${OR_WARNING}`);
  assert.deepEqual(w.evidence, { state: 'OR', profile: 'state-unsupported' });
  assert.equal(rep.summary.confirm, 1);
  assert.equal(rep.checks.find((c) => c.id === 'compliance.state-support').findings, 2);
});

test('Step 3.3: OR intake-acknowledged.yaml -> exit 0, the confirm is acknowledged and the warn stays', () => {
  const r = runCli(['intake', 'validate', path.join(OR_DIR, 'intake-acknowledged.yaml'), '--format', 'json']);
  assert.equal(r.code, 0, r.stdout);
  const rep = r.json();
  const [f] = byRule(rep, 'INTAKE-STATE-UNSUPPORTED');
  assert.equal(f.status, 'acknowledged');
  assert.deepEqual(f.acknowledgment, { by: 'Fixture Operator', role: 'operator', date: '2026-12-15', note: 'Oregon is unsupported; the operator accepts a manual build and review with federal-only defaults.' });
  assert.equal(byRule(rep, 'STATE-MANUAL-REVIEW').length, 1);
  assert.equal(byRule(rep, 'STATE-MANUAL-REVIEW')[0].status, 'open');
  assert.deepEqual(byRule(rep, 'ACK-UNUSED'), []);
  assert.equal(rep.summary.acknowledged, 1);
  assert.equal(rep.summary.warn, 1);
  assert.equal(rep.result.status, 'pass');
});

test('Step 3.3: investor segment -> INTAKE-SEGMENT-UNSUPPORTED until acknowledged (no STATE-MANUAL-REVIEW in TX)', () => {
  const dir = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    const file = path.join(dir, 'intake.yaml');
    editYaml(file, (d) => d.setIn(['segment'], 'investor'));
    const r = runCli(['intake', 'validate', file, '--format', 'json']);
    assert.equal(r.code, 1, r.stdout);
    const rep = r.json();
    assert.deepEqual(rep.findings.map((f) => [f.rule, f.status]), [['INTAKE-SEGMENT-UNSUPPORTED', 'open']]);
    assert.equal(rep.findings[0].location.field, '/segment');
    assert.equal(rep.findings[0].location.line, lineOf(file, 'segment:'));
    assert.equal(rep.findings[0].evidence.segment, 'investor');
    editYaml(file, (d) => d.setIn(['acknowledgments'], [ack('INTAKE-SEGMENT-UNSUPPORTED')]));
    const a = runCli(['intake', 'validate', file, '--format', 'json']);
    assert.equal(a.code, 0, a.stdout);
    assert.deepEqual(a.json().findings.map((f) => [f.rule, f.status]), [['INTAKE-SEGMENT-UNSUPPORTED', 'acknowledged']]);
    // Every v1-unsupported segment is held; the three supported ones are not.
    for (const [segment, held] of [['property_manager', true], ['mortgage', true], ['appraiser_inspector', true], ['brokerage', false]]) {
      editYaml(file, (d) => { d.setIn(['segment'], segment); d.deleteIn(['acknowledgments']); });
      const s = runCli(['intake', 'validate', file, '--format', 'json']);
      assert.equal(s.code, held ? 1 : 0, `${segment}: ${s.stdout}`);
    }
  } finally { removeCopy(dir); }
});

test('Step 3.3: acknowledgments that change nothing -> ACK-UNUSED (info) at their line, exit unchanged', () => {
  const dir = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    const file = path.join(dir, 'intake.yaml');
    editYaml(file, (d) => d.setIn(['acknowledgments'], [
      ack('INTAKE-STATE-UNSUPPORTED'), // did not fire: TX is supported
      ack('STATE-MANUAL-REVIEW'), // a warn rule: only confirm findings can be acknowledged
      ack('NOPE-NOT-A-RULE'),
    ]));
    const r = runCli(['intake', 'validate', file, '--format', 'json']);
    assert.equal(r.code, 0, r.stdout);
    const unused = byRule(r.json(), 'ACK-UNUSED');
    assert.equal(unused.length, 3);
    assert.deepEqual(unused.map((f) => f.location.field).sort(), ['/acknowledgments/0', '/acknowledgments/1', '/acknowledgments/2']);
    assert.ok(unused.every((f) => f.severity === 'info' && f.location.root === 'input' && f.location.line > 1));
    const msg = Object.fromEntries(unused.map((f) => [f.location.field, f.message]));
    assert.match(msg['/acknowledgments/0'], /INTAKE-STATE-UNSUPPORTED matched no confirm finding/);
    assert.match(msg['/acknowledgments/1'], /severity is warn; only confirm findings can be acknowledged/);
    assert.match(msg['/acknowledgments/2'], /the rule is unknown/);
  } finally { removeCopy(dir); }
});

// Fake plugins with confirm rules (both are always registered: every loaded rule needs its producer).
// The intake one reports two findings, to test the matcher (id and glob targets).
async function withFakeRoot(fn) {
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([
    { id: 'FAKE-INTAKE-CONFIRM', check: 'fake.intake-confirm', severity: 'confirm' },
    { id: 'FAKE-CONTENT-CONFIRM', check: 'fake.content-confirm', severity: 'confirm' },
  ]) });
  try { return await fn({ RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z', RE_ENGINE_ROOT: root }); } finally { removeEngineRoot(root); }
}
const intakeConfirm = {
  id: 'fake.intake-confirm', title: 'Fake intake confirm', tags: ['fake'], inputs: ['intake'], commands: ['intake-validate'], rules: ['FAKE-INTAKE-CONFIRM'],
  run(ctx) {
    for (const field of ['/display_name', '/contact']) ctx.report('FAKE-INTAKE-CONFIRM', { message: `confirm ${field}`, location: { root: 'input', file: ctx.intake.file, field }, key: field });
  },
};
const contentConfirm = {
  id: 'fake.content-confirm', title: 'Fake content confirm', tags: ['fake'], inputs: ['site'], commands: ['content-validate'], rules: ['FAKE-CONTENT-CONFIRM'],
  run(ctx) { ctx.report('FAKE-CONTENT-CONFIRM', { message: 'a flag for the broker', location: { file: 'content/site/site.yaml' } }); },
};

test('Step 3.3: fake plugin -> intake acknowledgments match by finding id and by file glob, like check', async () => {
  await withFakeRoot(async (env) => {
    const dir = copyFixture(fixture('clients/harbor-solo-tx'));
    try {
      const file = path.join(dir, 'intake.yaml');
      const plugins = [...defaultPlugins, intakeConfirm, contentConfirm];
      const go = async () => JSON.parse((await main(['intake', 'validate', file, '--format', 'json'], { env, cwd: REPO_ROOT, plugins })).stdout);
      const before = await go();
      assert.equal(before.result.exit_code, 1);
      const ids = byRule(before, 'FAKE-INTAKE-CONFIRM').map((f) => f.id);
      assert.equal(ids.length, 2);
      // By id: only that finding is acknowledged; the other keeps the run failing.
      editYaml(file, (d) => d.setIn(['acknowledgments'], [ack('FAKE-INTAKE-CONFIRM', { target: ids[0] })]));
      const one = await go();
      assert.equal(one.result.exit_code, 1);
      assert.deepEqual(byRule(one, 'FAKE-INTAKE-CONFIRM').map((f) => [f.id, f.status]), [[ids[0], 'acknowledged'], [ids[1], 'open']]);
      // A glob over location.file covers both; a glob for another file matches nothing (ACK-UNUSED).
      editYaml(file, (d) => d.setIn(['acknowledgments'], [ack('FAKE-INTAKE-CONFIRM', { target: '**/intake.yaml' }), ack('FAKE-INTAKE-CONFIRM', { target: '**/brief.yaml' })]));
      const both = await go();
      assert.equal(both.result.exit_code, 0);
      assert.ok(byRule(both, 'FAKE-INTAKE-CONFIRM').every((f) => f.status === 'acknowledged'));
      assert.deepEqual(byRule(both, 'ACK-UNUSED').map((f) => f.location.field), ['/acknowledgments/1']);
    } finally { removeCopy(dir); }
  });
});

test('Step 3.3: a confirm finding fails content validate until site.yaml acknowledges it (no ACK-UNUSED there)', async () => {
  await withFakeRoot(async (env) => {
    const dir = copyFixture(fixture('clients/harbor-solo-tx'));
    // Step 5.4: date harbor's listing and statistic today, so compliance.staleness adds no warn to the exact lists.
    freshenHarborDates(dir);
    try {
      const plugins = [...defaultPlugins, intakeConfirm, contentConfirm];
      const go = async () => main(['content', 'validate', dir, '--format', 'json'], { env, cwd: REPO_ROOT, plugins });
      const before = await go();
      assert.equal(before.exitCode, 1, before.stdout);
      assert.deepEqual(JSON.parse(before.stdout).findings.map((f) => [f.rule, f.status]), [['FAKE-CONTENT-CONFIRM', 'open']]);
      editYaml(path.join(dir, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], { acknowledged: [
        ack('FAKE-CONTENT-CONFIRM', { role: 'broker', note: 'The broker of record checked the wording.' }),
        ack('INTAKE-STATE-UNSUPPORTED'), // matches nothing here: check reports it, content validate does not
      ] }));
      const after = await go();
      assert.equal(after.exitCode, 0, after.stdout);
      const rep = JSON.parse(after.stdout);
      assert.deepEqual(rep.findings.map((f) => [f.rule, f.status, f.acknowledgment?.role]), [['FAKE-CONTENT-CONFIRM', 'acknowledged', 'broker']]);
    } finally { removeCopy(dir); }
  });
});

test('Step 3.3: check --site holds an OR site until site.yaml acknowledges it; intake.yaml acknowledgments do not count', () => {
  const dir = copyFixture(OR_DIR);
  try {
    const go = () => runCli(['check', fixture('html/minimal'), '--site', dir, '--format', 'json']);
    // intake.yaml acknowledgments are for intake validate only.
    fs.copyFileSync(path.join(dir, 'intake-acknowledged.yaml'), path.join(dir, 'intake.yaml'));
    const before = go();
    assert.equal(before.code, 1, before.stdout);
    const rep = before.json();
    assert.deepEqual(rep.findings.map((f) => [f.rule, f.status]).sort(), [['INTAKE-STATE-UNSUPPORTED', 'open'], ['STATE-MANUAL-REVIEW', 'open']]);
    assert.equal(byRule(rep, 'INTAKE-STATE-UNSUPPORTED')[0].location.field, '/identity/license_states/0');
    assert.equal(byRule(rep, 'INTAKE-STATE-UNSUPPORTED')[0].location.file, 'content/site/site.yaml');
    editYaml(path.join(dir, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], { acknowledged: [ack('INTAKE-STATE-UNSUPPORTED')] }));
    const after = go();
    assert.equal(after.code, 0, after.stdout);
    assert.deepEqual(after.json().findings.map((f) => [f.rule, f.status]).sort(), [['INTAKE-STATE-UNSUPPORTED', 'acknowledged'], ['STATE-MANUAL-REVIEW', 'open']]);
  } finally { removeCopy(dir); }
});

test('Step 3.3: an intake that fails its schema gets no acknowledgment processing', () => {
  const dir = copyFixture(OR_DIR);
  try {
    const file = path.join(dir, 'intake-acknowledged.yaml');
    editYaml(file, (d) => d.setIn(['listing_mode'], 'sometimes'));
    const r = runCli(['intake', 'validate', file, '--format', 'json']);
    assert.equal(r.code, 1);
    assert.deepEqual([...new Set(r.json().findings.map((f) => f.rule))], ['INTAKE-SCHEMA']);
  } finally { removeCopy(dir); }
});

test('Step 3.3: stateSupport reads the state profiles; the fallback warning covers a root without the federal-only profile', () => {
  const files = [
    { meta: { id: 'state-tx' }, body: { state: { code: 'TX', supported: true } } },
    { meta: { id: 'state-ca' }, body: { state: { code: 'CA', supported: true } } },
  ];
  const data = { byKind: (k) => (k === 'state-profile' ? files : []) };
  const s = stateSupport(data);
  assert.deepEqual(s.supported, ['CA', 'TX']);
  assert.equal(s.profile, null);
  assert.match(s.warning, /^Manual review required/);
  assert.equal(isStateSupported('tx', data), true);
  assert.equal(isStateSupported('OR', data), false);
  assert.deepEqual(UNSUPPORTED_SEGMENTS, ['property_manager', 'investor', 'mortgage', 'appraiser_inspector']);
});

// Review round 1, C3: intake validate is compliance output (compliance.team-name and compliance.state-support
// run), so its report carries the broker-review line on a clean pass and on an unsupported state alike.
const BROKER_REVIEW = 'Compliance checklist for review by your broker of record. Not legal advice.';

test('C3: intake validate (JSON and Markdown) carries the broker-review line for harbor-solo-tx and willamette-solo-or', async () => {
  for (const [file, exit] of [['test/fixtures/clients/harbor-solo-tx/intake.yaml', 0], ['test/fixtures/clients/willamette-solo-or/intake.yaml', 1]]) {
    const r = await run(file);
    assert.equal(r.exitCode, exit, file);
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.disclaimer, BROKER_REVIEW, file);
    assert.ok(rep.checks.some((c) => c.id.startsWith('compliance.') && c.status === 'ran'), file);
    // No compliance-category finding: the line comes from the compliance plugins that ran.
    assert.ok(rep.findings.every((f) => f.category !== 'compliance'), file);
    const md = await main(['intake', 'validate', file], { env: ENV, cwd: REPO_ROOT });
    assert.ok(md.stdout.startsWith(`${BROKER_REVIEW}\n\n# re-engine intake validate report\n`), file);
  }
});
