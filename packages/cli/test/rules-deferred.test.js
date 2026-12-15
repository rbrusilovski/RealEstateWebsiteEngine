// Phase 2 Step 2.4: checklist-only rules (check engine.checklist, always info) and later-phase rules
// (deferred: { phase, reason }) in data; the producer cross-check of `data validate` and `check`; their
// listing under "Rules to confirm" with a reason when `check --site` runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { producerProblem, unevaluatedReason, staleDeferredMessage, ENGINE_PRODUCERS, CHECKLIST_PRODUCER } from '../src/rules/registry.js';
import { checkRulePolicy } from '@website-engine/schema';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { makeAjv } from '../../../test/helpers/ajv.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';

const NOW = '2026-12-15T12:00:00Z';
const HARBOR = fixture('clients/harbor-solo-tx');
const DIST = 'test/fixtures/html/minimal';
const reportSchema = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages/cli/schema/report.schema.json'), 'utf8'));

const P_SOURCE = ['      - title: Texas Real Estate Commission rules', '        url: https://www.trec.texas.gov/', '        evidence_label: P', '        retrieved: 2026-12-15'];
const S_SOURCE = ['      - title: Trade press summary (fixture)', '        url: https://www.nar.realtor/', '        evidence_label: S', '        retrieved: 2026-12-15'];

/**
 * A compliance-domain data file (own provenance on every rule).
 * @param {Array<{ id: string, check: string, severity: string, confidence: string, deferred?: { phase: number, reason: string }, states?: string[] }>} rules
 */
function complianceYaml(rules, { id = 'test-deferred' } = {}) {
  const lines = [
    'meta:', `  id: ${id}`, '  title: Step 2.4 test rules (fictional)', '  kind: rules', '  domain: compliance', '  version: 1',
    '  last_verified: 2026-12-15', '  confidence: primary', '  sources:', ...P_SOURCE.map((l) => l.slice(2)),
    '  verify_note: Test-only file; re-check the cited pages if this ever becomes real data.', '  fixture: true', 'rules:',
  ];
  for (const r of rules) {
    lines.push(`  - id: ${r.id}`, `    description: Test compliance rule ${r.id} for Step 2.4.`, '    category: compliance', `    check: ${r.check}`,
      `    severity: ${r.severity}`, `    confidence: ${r.confidence}`, '    sources:', ...(r.confidence === 'primary' ? P_SOURCE : S_SOURCE),
      '    last_verified: 2026-12-15', '    verify_note: Re-read the cited page and confirm the requirement still applies.', '    non_suppressible: true');
    if (r.deferred) lines.push(`    deferred: ${JSON.stringify(r.deferred)}`);
    if (r.states) lines.push(`    applies_to: ${JSON.stringify({ states: r.states })}`);
  }
  return `${lines.join('\n')}\n`;
}

const T_CHECKLIST = { id: 'T-CHECKLIST', check: 'engine.checklist', severity: 'info', confidence: 'unverified' };
const T_CHECKLIST_CA = { id: 'T-CHECKLIST-CA', check: 'engine.checklist', severity: 'info', confidence: 'unverified', states: ['CA'] };
const T_DEFERRED = { id: 'T-DEFERRED', check: 'browser.prominence', severity: 'blocker', confidence: 'primary', deferred: { phase: 3, reason: 'Needs computed sizes from the Phase 3 browser harness.' } };
const GOOD = [T_CHECKLIST, T_CHECKLIST_CA, T_DEFERRED];

const env = (root) => ({ RE_ENGINE_NOW: NOW, RE_ENGINE_ROOT: root });

async function dataValidate(root, plugins) {
  const r = await main(['data', 'validate', '--format', 'json'], { env: env(root), cwd: REPO_ROOT, plugins });
  const rep = JSON.parse(r.stdout);
  return { exit: r.exitCode, rep, ids: [...new Set(rep.findings.map((f) => f.rule))].sort() };
}

async function check(root, site, { plugins, format = 'json' } = {}) {
  const args = ['check', DIST, ...(site ? ['--site', site] : []), '--format', format];
  return main(args, { env: env(root), cwd: REPO_ROOT, plugins });
}

test('data validate: checklist-only and later-phase rules pass; check --site lists both with reasons and reports neither', async () => {
  const root = makeEngineRoot({ 'compliance/test-deferred.yaml': complianceYaml(GOOD) });
  const caCopy = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-harbor-ca-'));
  try {
    const dv = await dataValidate(root);
    assert.equal(dv.exit, 0, JSON.stringify(dv.rep.findings));
    assert.deepEqual(dv.ids, []);

    // TX site (harbor): both rules listed with their reasons; the CA-only checklist rule is out of scope.
    const r = await check(root, HARBOR);
    assert.equal(r.exitCode, 0, r.stdout + r.stderr);
    const rep = JSON.parse(r.stdout);
    const validate = makeAjv().compile(reportSchema);
    assert.ok(validate(rep), JSON.stringify(validate.errors));
    const listed = rep.rules_to_confirm.filter((e) => e.id.startsWith('T-'));
    assert.deepEqual(listed.map((e) => [e.id, e.reason, e.confidence]), [
      ['T-CHECKLIST', 'checklist-only', 'unverified'],
      ['T-DEFERRED', 'checked from Phase 3', 'primary'],
    ]);
    assert.equal(listed[0].verify_note, 'Re-read the cited page and confirm the requirement still applies.');
    assert.deepEqual(listed[1].sources, [{ title: 'Texas Real Estate Commission rules', url: 'https://www.trec.texas.gov/', evidence_label: 'P' }]);
    assert.ok(rep.findings.every((f) => !f.rule.startsWith('T-')), 'no finding carries a checklist-only or deferred rule id');
    assert.ok(rep.rules_to_confirm.every((e, i, a) => i === 0 || a[i - 1].id < e.id), 'sorted by id');
    // Step 3.4: the repo's own later-phase rules for TX (TX-BROKER-NAME-SIZE; Step 3.5 adds the two link-label
    // sizes) are listed with their reason too; every other entry is a plugin rule and carries none.
    // Step 4.1 adds the repo's checklist-only FHA-AD-TARGETING (federal) and TX-PROTECTED-CLASSES.
    // Step 4.2 adds the national later-phase REALTOR-BLOCK-R-SIZE (Phase 3) and NAR-12-11 (Phase 6).
    const repoDeferred = ['REALTOR-BLOCK-R-SIZE', 'TX-BROKER-NAME-SIZE', 'TX-CPN-LINK-SIZE', 'TX-IABS-LINK-SIZE', 'NAR-12-11'];
    // Step 4.4 adds the national checklist-only EHO-WEBSITE-MANDATE, CAN-SPAM-POSTAL-ADDRESS,
    // TCPA-WRITTEN-CONSENT (federal) and CONSENT-10DLC-WORDING (consent).
    // Step 5.1 adds the national checklist-only MLS-LAST-UPDATED and MLS-NAR-2026-CHANGES (mls/_strict-default.yaml).
    const repoChecklist = ['CAN-SPAM-POSTAL-ADDRESS', 'CONSENT-10DLC-WORDING', 'EHO-WEBSITE-MANDATE', 'FHA-AD-TARGETING', 'MLS-LAST-UPDATED', 'MLS-NAR-2026-CHANGES', 'TCPA-WRITTEN-CONSENT', 'TX-PROTECTED-CLASSES'];
    const repoListed = [...repoDeferred.map((id) => [id, id === 'NAR-12-11' ? 'checked from Phase 6' : 'checked from Phase 3']), ...repoChecklist.map((id) => [id, 'checklist-only'])]
      .sort((x, y) => x[0].localeCompare(y[0]));
    // Step 6.1: every entry carries a reason; plugin rules give their confidence (unverified or secondary).
    const unevaluated = (e) => e.reason === 'checklist-only' || e.reason.startsWith('checked from');
    assert.deepEqual(rep.rules_to_confirm.filter((e) => !e.id.startsWith('T-') && unevaluated(e)).map((e) => [e.id, e.reason]), repoListed);
    assert.ok(rep.rules_to_confirm.filter((e) => !e.id.startsWith('T-') && !repoDeferred.includes(e.id) && !repoChecklist.includes(e.id)).every((e) => e.reason === e.confidence), 'plugin rules give their confidence as reason');

    // Markdown shows the reason.
    const md = (await check(root, HARBOR, { format: 'md' })).stdout;
    assert.match(md, /## Rules to confirm/);
    assert.match(md, /- `T-CHECKLIST` \(unverified; checklist-only\) — /);
    assert.match(md, /- `T-DEFERRED` \(primary; checked from Phase 3\) — /);

    // CA copy of harbor: the CA-only checklist rule is listed too.
    fs.cpSync(HARBOR, caCopy, { recursive: true });
    const siteYaml = path.join(caCopy, 'content/site/site.yaml');
    fs.writeFileSync(siteYaml, fs.readFileSync(siteYaml, 'utf8').replace('license_states: [TX]', 'license_states: [CA]'));
    const ca = JSON.parse((await check(root, caCopy)).stdout);
    assert.deepEqual(ca.rules_to_confirm.filter((e) => e.id.startsWith('T-')).map((e) => e.id), ['T-CHECKLIST', 'T-CHECKLIST-CA', 'T-DEFERRED']);

    // Without --site: Phase 1 behaviour (only the unverified/secondary rules of plugins that ran).
    const bare = await check(root, null);
    assert.equal(bare.exitCode, 0);
    assert.deepEqual(JSON.parse(bare.stdout).rules_to_confirm.filter((e) => e.id.startsWith('T-')), []);
    assert.doesNotMatch((await check(root, null, { format: 'md' })).stdout, /T-CHECKLIST|T-DEFERRED/);
  } finally {
    removeEngineRoot(root);
    fs.rmSync(caCopy, { recursive: true, force: true });
  }
});

test('data validate: bad variants fail with the named rule id; check refuses them (exit 2)', async () => {
  const own = { id: 'fake.registered', title: 'Registered', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-REGISTERED'], run() {} };
  const ownRule = fakeRulesYaml([{ id: 'FAKE-REGISTERED', check: 'fake.registered', severity: 'info' }]);
  const cases = [
    {
      name: 'checklist-only warn',
      rules: [{ id: 'T-CHECKLIST-WARN', check: 'engine.checklist', severity: 'warn', confidence: 'secondary' }],
      ids: ['DATA-SEVERITY-POLICY'], message: /rule T-CHECKLIST-WARN: A checklist-only rule \(check engine\.checklist\) must have severity info \(got warn\)/,
      stderr: /engine rule data invalid \(DATA-SEVERITY-POLICY in data\/compliance\/test-deferred\.yaml: rule T-CHECKLIST-WARN: A checklist-only rule/,
    },
    {
      name: 'deferred phase 2',
      rules: [{ ...T_DEFERRED, id: 'T-DEFERRED-NOW', deferred: { phase: 2, reason: 'Phase 2 is the phase being built.' } }],
      ids: ['DATA-SCHEMA'], message: /deferred\.phase must be a later roadmap phase \(3 to 7\)/,
      stderr: /engine rule data invalid \(DATA-SCHEMA in data\/compliance\/test-deferred\.yaml: .*deferred\.phase must be a later roadmap phase/,
    },
    {
      name: 'deferred rule whose producer is registered',
      rules: [{ ...T_DEFERRED, id: 'T-DEFERRED-STALE', check: 'fake.registered' }],
      ids: ['DATA-UNKNOWN-REF'], message: /rule T-DEFERRED-STALE is deferred to phase 3, but its producer "fake\.registered" is registered now; remove its deferred key/,
      stderr: /rule T-DEFERRED-STALE is deferred to phase 3, but its producer "fake\.registered" is registered now; remove its deferred key; run re-engine data validate/,
    },
    {
      name: 'deferred checklist-only rule (engine producers are always registered)',
      rules: [{ ...T_CHECKLIST, id: 'T-CHECKLIST-DEFERRED', deferred: { phase: 4, reason: 'Contradictory: checklist-only and deferred.' } }],
      ids: ['DATA-UNKNOWN-REF'], message: /rule T-CHECKLIST-DEFERRED is deferred to phase 4, but its producer "engine\.checklist" is registered now/,
      stderr: /T-CHECKLIST-DEFERRED is deferred to phase 4/,
    },
  ];
  for (const c of cases) {
    const root = makeEngineRoot({ 'compliance/test-deferred.yaml': complianceYaml([...GOOD, ...c.rules]), 'fake.yaml': ownRule });
    const plugins = [...defaultPlugins, own];
    try {
      const dv = await dataValidate(root, plugins);
      assert.equal(dv.exit, 1, c.name);
      assert.deepEqual(dv.ids, c.ids, `${c.name}: ${JSON.stringify(dv.rep.findings)}`);
      const f = dv.rep.findings.find((x) => x.rule === c.ids[0]);
      assert.match(f.message, c.message, c.name);
      assert.equal(f.location.file, 'data/compliance/test-deferred.yaml', c.name);
      const r = await check(root, HARBOR, { plugins });
      assert.equal(r.exitCode, 2, c.name);
      assert.equal(r.stdout, '', c.name);
      assert.match(r.stderr, c.stderr, c.name);
    } finally { removeEngineRoot(root); }
  }

  // The stale finding points at the deferred key and says how to fix it.
  const root = makeEngineRoot({ 'compliance/test-deferred.yaml': complianceYaml([{ ...T_DEFERRED, check: 'fake.registered' }]), 'fake.yaml': ownRule });
  try {
    const dv = await dataValidate(root, [...defaultPlugins, own]);
    const [f] = dv.rep.findings;
    assert.match(f.location.field, /\/deferred$/);
    assert.match(f.fix, /Remove the deferred key/);
    // Without fake.registered the deferred rule is fine; only FAKE-REGISTERED (not deferred) lacks a producer.
    const unreg = await dataValidate(root, defaultPlugins);
    assert.deepEqual(unreg.rep.findings.map((x) => [x.rule, /FAKE-REGISTERED/.test(x.message)]), [['DATA-UNKNOWN-REF', true]]);
  } finally { removeEngineRoot(root); }
});

test('producer cross-check helpers and the checklist-only policy item', () => {
  assert.ok(ENGINE_PRODUCERS.includes('engine.checklist'));
  assert.equal(CHECKLIST_PRODUCER, 'engine.checklist');
  const ids = new Set(['core.html-basics']);
  assert.equal(producerProblem({ id: 'A', check: 'core.html-basics' }, ids), null);
  assert.equal(producerProblem({ id: 'A', check: 'engine.checklist' }, ids), null);
  assert.equal(producerProblem({ id: 'A', check: 'nobody.home' }, ids), 'unregistered');
  assert.equal(producerProblem({ id: 'A', check: 'browser.prominence', deferred: { phase: 3 } }, ids), null);
  assert.equal(producerProblem({ id: 'A', check: 'core.html-basics', deferred: { phase: 3 } }, ids), 'stale-deferred');
  assert.equal(producerProblem({ id: 'A', check: 'engine.data', deferred: { phase: 5 } }, ids), 'stale-deferred');
  assert.equal(staleDeferredMessage({ id: 'A', check: 'x.y', deferred: { phase: 6 } }), 'rule A is deferred to phase 6, but its producer "x.y" is registered now; remove its deferred key');
  assert.equal(unevaluatedReason({ check: 'engine.checklist' }), 'checklist-only');
  assert.equal(unevaluatedReason({ check: 'compliance.legal-pages', deferred: { phase: 6 } }), 'checked from Phase 6');
  assert.equal(unevaluatedReason({ check: 'core.html-basics' }), null);

  const meta = { domain: 'quality' };
  const policy = (severity) => checkRulePolicy({ id: 'X', check: 'engine.checklist', severity }, meta).map((i) => i.rule);
  assert.deepEqual(policy('info'), []);
  for (const s of ['warn', 'confirm', 'blocker']) assert.deepEqual(policy(s), ['DATA-SEVERITY-POLICY'], s);
});
