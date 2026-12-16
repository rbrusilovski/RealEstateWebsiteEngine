import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { main } from '../src/main.js';
import { fixtureFlags } from '../src/checks/core/site-gates.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const NOW = '2026-12-15T12:00:00.000Z';
const H = 'test/fixtures/clients/harbor-solo-tx';
const run = async (site, args = [], now = NOW) => {
  const r = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--format', 'json', ...args], { env: { RE_ENGINE_NOW: now }, cwd: REPO_ROOT });
  return { ...r, report: JSON.parse(r.stdout) };
};
const open = (rep, sev) => [...new Set(rep.findings.filter((f) => f.status === 'open' && f.severity === sev).map((f) => f.rule))].sort();

async function variant(edit, args, now) {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try { await edit(site); return await run(site, args, now); } finally { removeCopy(site); }
}

test('harbor --release -> exit 1, open blockers exactly [FIXTURE-CONTENT], warn BRIEF-NOT-HUMAN-APPROVED', async () => {
  const r = await run(H, ['--release']);
  assert.equal(r.exitCode, 1);
  assert.deepEqual(open(r.report, 'blocker'), ['FIXTURE-CONTENT']);
  // Phase 2 Step 5.4: harbor's stale listing and statistic warn in draft and release mode alike.
  assert.deepEqual(open(r.report, 'warn'), ['BRIEF-NOT-HUMAN-APPROVED', 'STAT-STALE', 'TX-LISTING-STATUS-STALE']);
  assert.deepEqual(open(r.report, 'confirm'), []);
  assert.equal(r.report.options.release, true);
  const files = r.report.findings.filter((f) => f.rule === 'FIXTURE-CONTENT').map((f) => f.location.file);
  assert.ok(files.includes('content/site/site.yaml') && files.includes('intake.yaml') && files.includes('brief.yaml'));
  const draft = await run(H);
  assert.equal(draft.exitCode, 0);
});

test('operator-approved brief -> no BRIEF-NOT-HUMAN-APPROVED', async () => {
  const r = await variant((s) => editYaml(path.join(s, 'brief.yaml'), (d) => d.setIn(['approved_by'], { type: 'operator', name: 'Fixture Operator', date: '2026-12-15' })), ['--release']);
  assert.deepEqual(open(r.report, 'warn'), ['STAT-STALE', 'TX-LISTING-STATUS-STALE'], 'Step 5.4: only the staleness warns remain');
  assert.deepEqual(open(r.report, 'blocker'), ['FIXTURE-CONTENT']);
});

test('TODO copy -> CONTENT-TODO in draft and release mode', async () => {
  const edit = (s) => editYaml(path.join(s, 'content/people/maren-okafor.md'), (d) => d.setIn(['headshot'], 'TODO: new headshot'));
  const draft = await variant(edit);
  assert.equal(draft.exitCode, 1);
  assert.deepEqual(open(draft.report, 'blocker'), ['CONTENT-TODO']);
  const rel = await variant(edit, ['--release']);
  assert.deepEqual(open(rel.report, 'blocker'), ['CONTENT-TODO', 'FIXTURE-CONTENT']);
});

test('unapproved or missing brief -> BRIEF-UNAPPROVED-CHECK', async () => {
  const r = await variant((s) => editYaml(path.join(s, 'brief.yaml'), (d) => d.deleteIn(['approved_by'])));
  assert.deepEqual(open(r.report, 'blocker'), ['BRIEF-UNAPPROVED-CHECK']);
  const fs = await import('node:fs');
  const m = await variant((s) => fs.rmSync(path.join(s, 'brief.yaml')));
  assert.deepEqual(open(m.report, 'blocker'), ['BRIEF-UNAPPROVED-CHECK']);
});

test('J1-2: engine-domain data never makes a release stale (2030 clock -> only compliance data is stale)', async () => {
  // Phase 2 Step 3.2: the repo now holds compliance data (data/compliance/, last verified 2026-12-15), which
  // is rightly stale in 2030; the engine-domain core rules (also 2026-12-15) must still never be.
  const { loadEngineData } = await import('../src/data/load-data.js');
  const { engineStale } = await import('../src/data/stale.js');
  const now = new Date('2030-01-01T12:00:00Z');
  const st = engineStale(loadEngineData(REPO_ROOT, { now }), { now });
  assert.ok(st.items.length > 0);
  assert.deepEqual(st.items.filter((i) => !i.path.startsWith('data/compliance/')), [], 'only compliance-domain items are stale');
  const r = await run(H, ['--release'], now.toISOString());
  assert.equal(r.exitCode, 1);
  assert.deepEqual(open(r.report, 'blocker'), ['FIXTURE-CONTENT', 'RELEASE-DATA-STALE']);
  assert.match(r.report.findings.find((f) => f.rule === 'RELEASE-DATA-STALE').location.file, /^data\/compliance\//);
});

test('J1-2: a stale compliance-domain file -> RELEASE-DATA-STALE (release only)', async () => {
  const fs = await import('node:fs');
  const { makeEngineRoot, removeEngineRoot } = await import('../../../test/helpers/engine-root.js');
  const { defaultPlugins } = await import('../src/checks/index.js');
  // last_verified 2026-12-01; 2027-03-10 is 99 days later. Step 3.2: the copied repo compliance data
  // (2026-12-15) is 85 days old then, inside the 90-day limit, so only the fixture file is stale.
  const root = makeEngineRoot({ 'good-compliance-rules.yaml': fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8') });
  const fx = { id: 'compliance.fixture', title: 'Fixture compliance', tags: ['compliance'], inputs: ['dist'], rules: ['FX-PRIMARY-BLOCKER', 'FX-SECONDARY-CONFIRM', 'FX-UNVERIFIED-INFO'], run() {} };
  try {
    const go = async (args) => {
      const res = await main(['check', 'test/fixtures/html/minimal', '--site', H, '--format', 'json', ...args], { env: { RE_ENGINE_NOW: '2027-03-10T12:00:00Z', RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, fx] });
      return JSON.parse(res.stdout);
    };
    const rel = await go(['--release']);
    assert.deepEqual(open(rel, 'blocker'), ['FIXTURE-CONTENT', 'RELEASE-DATA-STALE']);
    const f = rel.findings.find((x) => x.rule === 'RELEASE-DATA-STALE');
    assert.equal(f.location.root, 'engine');
    assert.equal(f.location.file, 'data/good-compliance-rules.yaml');
    assert.equal(f.evidence.oldest, '2026-12-01');
    const draft = await go([]);
    assert.deepEqual(open(draft, 'blocker'), []);
  } finally { removeEngineRoot(root); }
});

test('J3-3: RELEASE-DATA-STALE names the oldest effective date, a rule older than its file included', async () => {
  const fs = await import('node:fs');
  const { makeEngineRoot, removeEngineRoot } = await import('../../../test/helpers/engine-root.js');
  const { defaultPlugins } = await import('../src/checks/index.js');
  const { loadEngineData } = await import('../src/data/load-data.js');
  const { engineStale } = await import('../src/data/stale.js');
  // Meta and two rules re-verified 2027-03-01; FX-PRIMARY-BLOCKER (the first rule) still 2026-12-01.
  // Step 3.2: at 2027-03-10 the copied repo compliance data (2026-12-15) is 85 days old, not stale.
  let text = fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8').replaceAll('last_verified: 2026-12-01', 'last_verified: 2027-03-01');
  const first = text.indexOf('last_verified: 2027-03-01', text.indexOf('- id: FX-PRIMARY-BLOCKER'));
  text = `${text.slice(0, first)}last_verified: 2026-12-01${text.slice(first + 'last_verified: 2027-03-01'.length)}`;
  const root = makeEngineRoot({ 'good-compliance-rules.yaml': text });
  const now = new Date('2027-03-10T12:00:00Z');
  const fx = { id: 'compliance.fixture', title: 'Fixture compliance', tags: ['compliance'], inputs: ['dist'], rules: ['FX-PRIMARY-BLOCKER', 'FX-SECONDARY-CONFIRM', 'FX-UNVERIFIED-INFO'], run() {} };
  try {
    const st = engineStale(loadEngineData(root, { now }), { now });
    assert.equal(st.oldest, '2026-12-01');
    assert.equal(st.items.length, 1);
    const res = await main(['check', 'test/fixtures/html/minimal', '--site', H, '--release', '--format', 'json'], { env: { RE_ENGINE_NOW: now.toISOString(), RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, fx] });
    const f = JSON.parse(res.stdout).findings.find((x) => x.rule === 'RELEASE-DATA-STALE');
    assert.ok(f, res.stdout);
    assert.equal(f.evidence.oldest, '2026-12-01');
    assert.match(f.message, /oldest last verified 2026-12-01/);
    assert.equal(f.location.field, '/rules/0/last_verified');
  } finally { removeEngineRoot(root); }
});

test('J2-2: a stale quality-domain file never makes a release stale; data stale still reports it', async () => {
  const fs = await import('node:fs');
  const { makeEngineRoot, removeEngineRoot, fakeRulesYaml } = await import('../../../test/helpers/engine-root.js');
  const { defaultPlugins } = await import('../src/checks/index.js');
  // fakeRulesYaml (domain quality) re-dated to 2026-12-01; 2027-03-10 is 99 days later. Step 3.2: the
  // copied repo compliance data (2026-12-15) is 85 days old then, so it does not gate the release either.
  const quality = fakeRulesYaml([{ id: 'FAKE-QUALITY', check: 'fake.quality', severity: 'warn' }]).replace('last_verified: 2026-12-15', 'last_verified: 2026-12-01');
  const root = makeEngineRoot({ 'quality-fake.yaml': quality });
  const fq = { id: 'fake.quality', title: 'Fake quality', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-QUALITY'], run() {} };
  const env = { RE_ENGINE_NOW: '2027-03-10T12:00:00Z', RE_ENGINE_ROOT: root };
  try {
    const res = await main(['check', 'test/fixtures/html/minimal', '--site', H, '--release', '--format', 'json'], { env, cwd: REPO_ROOT, plugins: [...defaultPlugins, fq] });
    const rel = JSON.parse(res.stdout);
    assert.ok(!rel.findings.some((f) => f.rule === 'RELEASE-DATA-STALE'), 'quality data gated the release');
    assert.deepEqual(open(rel, 'blocker'), ['FIXTURE-CONTENT']);
    const st = await main(['data', 'stale', '--format', 'json'], { env, cwd: REPO_ROOT });
    const rep = JSON.parse(st.stdout);
    assert.ok(rep.findings.some((f) => f.rule === 'DATA-STALE' && f.location.file === 'data/quality-fake.yaml'), st.stdout);
    assert.ok(fs.existsSync(path.join(root, 'data', 'quality-fake.yaml')));
  } finally { removeEngineRoot(root); }
});

// Phase 2 Step 6.2: RELEASE-DATA-STALE is scoped to the compliance rules that apply to the site's license
// states and segment (and the meta of the files holding them). Temporary engine roots add one fixture
// compliance file under data/compliance/; at 2027-03-10 the copied repo compliance data (2026-12-15) is 85
// days old, inside the 90-day limit, so only the fixture data can be stale.
const LATER = '2027-03-10T12:00:00Z';

/**
 * YAML text of a fixture compliance file of checklist-only rules (producer engine.checklist).
 * @param {string} metaDate the file's meta.last_verified
 * @param {Array<{ id: string, date: string, applies_to?: object }>} rules
 */
function scopedComplianceYaml(metaDate, rules, id = 'fixture-scope') {
  const src = (d) => ['      - title: Fixture source (fictional test data)', '        url: https://www.trec.texas.gov/', '        evidence_label: S', `        retrieved: ${d}`];
  const lines = [
    'meta:', `  id: ${id}`, '  title: Fixture scoped compliance rules (fictional test data)', '  kind: rules', '  domain: compliance',
    '  version: 1', `  last_verified: ${metaDate}`, '  confidence: unverified', '  sources:',
    '    - title: Fixture source (fictional test data)', '      url: https://www.trec.texas.gov/', '      evidence_label: S', `      retrieved: ${metaDate}`,
    '  verify_note: Fixture file; nothing to verify.', '  fixture: true', 'rules:',
  ];
  for (const r of rules) {
    lines.push(`  - id: ${r.id}`, `    description: Fixture checklist-only rule ${r.id} used by the scoped release-staleness tests.`,
      '    category: compliance', '    check: engine.checklist');
    if (r.applies_to) lines.push(`    applies_to: ${JSON.stringify(r.applies_to)}`);
    lines.push('    severity: info', '    confidence: unverified', '    sources:', ...src(r.date), `    last_verified: ${r.date}`,
      '    verify_note: Fixture rule; nothing to verify.', '    non_suppressible: true');
  }
  return `${lines.join('\n')}\n`;
}

async function releaseWith(yamlText, { site = H } = {}) {
  const { makeEngineRoot, removeEngineRoot } = await import('../../../test/helpers/engine-root.js');
  const root = makeEngineRoot({ 'compliance/fixture-scope.yaml': yamlText });
  try {
    const res = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--release', '--format', 'json'], { env: { RE_ENGINE_NOW: LATER, RE_ENGINE_ROOT: root }, cwd: REPO_ROOT });
    const report = JSON.parse(res.stdout);
    const stale = await main(['data', 'stale', '--format', 'json'], { env: { RE_ENGINE_NOW: LATER, RE_ENGINE_ROOT: root }, cwd: REPO_ROOT });
    return { exitCode: res.exitCode, report, staleIds: JSON.parse(stale.stdout).findings.map((f) => f.location.file) };
  } finally { removeEngineRoot(root); }
}
const releaseStale = (rep) => rep.findings.filter((f) => f.rule === 'RELEASE-DATA-STALE');

test('Step 6.2: TX site with only a stale CA-only rule (and file) -> no RELEASE-DATA-STALE', async () => {
  const r = await releaseWith(scopedComplianceYaml('2026-12-01', [{ id: 'CA-FIXTURE-STALE', date: '2026-12-01', applies_to: { states: ['CA'] } }]));
  assert.deepEqual(releaseStale(r.report), []);
  assert.deepEqual(open(r.report, 'blocker'), ['FIXTURE-CONTENT']);
  // The data is stale all the same: data stale (every domain, unscoped) still lists the file and the rule.
  assert.ok(r.staleIds.includes('data/compliance/fixture-scope.yaml'), JSON.stringify(r.staleIds));
});

test('Step 6.2: TX site with a stale federal rule -> one RELEASE-DATA-STALE blocker naming it', async () => {
  // File meta fresh (2027-03-01), so the rule is the only stale item.
  const r = await releaseWith(scopedComplianceYaml('2027-03-01', [{ id: 'FED-FIXTURE-STALE', date: '2026-12-01' }]));
  assert.equal(r.exitCode, 1);
  assert.deepEqual(open(r.report, 'blocker'), ['FIXTURE-CONTENT', 'RELEASE-DATA-STALE']);
  const f = releaseStale(r.report);
  assert.equal(f.length, 1);
  assert.match(f[0].message, /oldest last verified 2026-12-01: rule FED-FIXTURE-STALE \(data\/compliance\/fixture-scope\.yaml\)/);
  assert.deepEqual({ file: f[0].location.file, field: f[0].location.field }, { file: 'data/compliance/fixture-scope.yaml', field: '/rules/0/last_verified' });
  assert.deepEqual({ oldest: f[0].evidence.oldest, kind: f[0].evidence.oldest_kind, id: f[0].evidence.oldest_id, items: f[0].evidence.items }, { oldest: '2026-12-01', kind: 'rule', id: 'FED-FIXTURE-STALE', items: 1 });
});

test('Step 6.2: TX site with a stale TX rule -> blocker; the finding names the oldest applicable item, not an older CA one', async () => {
  const r = await releaseWith(scopedComplianceYaml('2027-03-01', [
    { id: 'CA-FIXTURE-OLDER', date: '2026-11-01', applies_to: { states: ['CA'] } },
    { id: 'TX-FIXTURE-STALE', date: '2026-12-01', applies_to: { states: ['TX'] } },
  ]));
  assert.deepEqual(open(r.report, 'blocker'), ['FIXTURE-CONTENT', 'RELEASE-DATA-STALE']);
  const [f] = releaseStale(r.report);
  assert.equal(f.evidence.oldest_id, 'TX-FIXTURE-STALE');
  assert.equal(f.evidence.oldest, '2026-12-01');
  assert.equal(f.evidence.items, 1, 'the CA rule is not counted');
  assert.equal(f.location.field, '/rules/1/last_verified', 'the pointer is the rule\'s place in the file');
  assert.doesNotMatch(f.message, /CA-FIXTURE-OLDER/);
});

test('Step 6.2: a stale file header counts only when the file holds a rule for the site; segments scope too', async () => {
  // Stale meta, fresh TX rule: the TX site counts the header (the file holds a rule that applies).
  const tx = await releaseWith(scopedComplianceYaml('2026-12-01', [{ id: 'TX-FIXTURE-FRESH', date: '2027-03-01', applies_to: { states: ['TX'] } }]));
  const [f] = releaseStale(tx.report);
  assert.ok(f, JSON.stringify(tx.report.findings.map((x) => x.rule)));
  assert.deepEqual({ kind: f.evidence.oldest_kind, id: f.evidence.oldest_id, field: f.location.field }, { kind: 'file', id: 'fixture-scope', field: '/meta/last_verified' });
  assert.match(f.message, /oldest last verified 2026-12-01: file fixture-scope \(data\/compliance\/fixture-scope\.yaml\)/);
  // A stale rule for the team segment only: harbor is solo_agent, so nothing applies and nothing blocks.
  const team = await releaseWith(scopedComplianceYaml('2026-12-01', [{ id: 'FED-FIXTURE-TEAM', date: '2026-12-01', applies_to: { segments: ['team'] } }]));
  assert.deepEqual(releaseStale(team.report), []);
});

test('Step 6.2: engineStale with applies keeps rule-less compliance files and the original rule indexes', async () => {
  const { engineStale } = await import('../src/data/stale.js');
  const now = new Date(LATER);
  const meta = (id, d) => ({ id, domain: 'compliance', last_verified: d });
  const ds = { files: [
    { path: 'data/compliance/mls/x.yaml', meta: meta('x', '2026-12-01'), body: {} },
    { path: 'data/compliance/ca.yaml', meta: meta('ca', '2026-11-01'), body: { rules: [{ id: 'CA-R', applies_to: { states: ['CA'] }, last_verified: '2026-11-01' }] } },
    { path: 'data/compliance/mix.yaml', meta: meta('mix', '2027-03-01'), body: { rules: [{ id: 'CA-S', applies_to: { states: ['CA'] }, last_verified: '2026-10-01' }, { id: 'TX-S', applies_to: { states: ['TX'] }, last_verified: '2026-12-02' }] } },
    { path: 'data/engine/core-rules.yaml', meta: { id: 'core-rules', domain: 'engine', last_verified: '2020-01-01' }, body: { rules: [] } },
  ] };
  const { appliesTo } = await import('../src/rules/registry.js');
  const st = engineStale(ds, { now, applies: (r) => appliesTo(r, { states: ['TX'], segment: 'solo_agent' }) });
  assert.deepEqual(st.items.map((i) => [i.kind, i.id, i.field]), [['file', 'x', '/meta/last_verified'], ['rule', 'TX-S', '/rules/1/last_verified']]);
  assert.equal(st.oldest, '2026-12-01');
  assert.equal(st.oldestItem.id, 'x');
  // Without applies (the engine-wide summary) every compliance rule counts, the CA ones included.
  const all = engineStale(ds, { now });
  assert.equal(all.oldestItem.id, 'CA-S');
  assert.equal(all.items.length, 5);
  assert.deepEqual(engineStale({ files: [] }, { now }), { days: 90, oldest: null, stale: false, items: [], oldestItem: null });
});

test('site content problems are findings of the check run', async () => {
  const r = await variant((s) => editYaml(path.join(s, 'content/listings/412-heron-way.md'), (d) => d.setIn(['agent'], 'nobody')));
  assert.equal(r.exitCode, 1);
  assert.deepEqual(open(r.report, 'blocker'), ['CONTENT-REF']);
  const b = await variant((s) => editYaml(path.join(s, 'brief.yaml'), (d) => d.setIn(['direction', 'id'], 'nope')));
  assert.deepEqual(open(b.report, 'blocker'), ['BRIEF-SCHEMA']);
});

test('fixtureFlags finds nested flags', () => {
  assert.deepEqual(fixtureFlags({ fixture: true, licenses: [{ fixture: true }, { fixture: false }] }), [['fixture'], ['licenses', 0, 'fixture']]);
});

test('J1-1: --release with --only is a usage error (exit 2, no report); --release alone still fails on FIXTURE-CONTENT', async () => {
  const r = await main(['check', 'test/fixtures/html/minimal', '--site', H, '--release', '--only', 'html'], { env: { RE_ENGINE_NOW: NOW }, cwd: REPO_ROOT });
  assert.equal(r.exitCode, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /--release/);
  assert.match(r.stderr, /--only/);
  const full = await run(H, ['--release']);
  assert.equal(full.exitCode, 1);
  assert.deepEqual(open(full.report, 'blocker'), ['FIXTURE-CONTENT']);
});
