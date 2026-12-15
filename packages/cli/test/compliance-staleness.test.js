// Phase 2 Step 5.4: listing status and statistic staleness (compliance.staleness; TX-LISTING-STATUS-STALE in
// states/TX.yaml, LISTING-STATUS-STALE and STAT-STALE in nar-code.yaml; decision D-012). With the clock pinned to
// 2026-12-15T12:00:00Z: an active or pending listing warns at 10 and 11 days after its status_date, not at 9, and a
// closed or off-market one never; a statistic or market report warns at 91 days, not at 89 or 90. A Texas client gets
// the Texas id, any other client the general one. Harbor (TX) gives exactly one TX-LISTING-STATUS-STALE and one
// STAT-STALE warn and still exits 0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import {
  stalenessPlugin, daysSince, listingStale, statStale, datedItems, STALENESS_PLUGIN_ID, STALENESS_RULES, STALE_LISTING_STATUSES,
} from '../src/checks/compliance/staleness.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const NOW = '2026-12-15T12:00:00.000Z';
const ENV = { RE_ENGINE_NOW: NOW };
const OURS = new Set(Object.values(STALENESS_RULES));
const HARBOR = fixture('clients/harbor-solo-tx');
const TX_GOOD = fixture('html/compliance/tx-good/dist');
const load = (f) => parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance', f), 'utf8'));
const rule = (doc, id) => doc.rules.find((r) => r.id === id);

/** The ISO date `n` calendar days before the pinned clock. */
const ago = (n) => new Date(Date.UTC(2026, 11, 15) - n * 86_400_000).toISOString().slice(0, 10);

const LISTING = 'content/listings/412-heron-way.md';
const CLOSED_LISTING = 'content/listings/88-pelican-ct.md';
const STAT = 'content/claims/homes-closed-2025.yaml';
const AWARD = 'content/claims/chamber-award.yaml';
const REPORT = 'content/market-reports/2026-q4.md';

/**
 * Copy harbor, make every dated item fresh (so only what `edit` sets can be stale), apply `edit(site)`, and run
 * `content validate` (or `check` of tx-good's pages with --site). Returns our findings as [rule, file, field].
 */
async function run(edit = () => {}, { command = 'content', states = null, fresh = true } = {}) {
  const site = copyFixture(HARBOR, 're-stale-');
  try {
    if (fresh) {
      editYaml(path.join(site, LISTING), (d) => d.setIn(['status_date'], ago(0)));
      editYaml(path.join(site, STAT), (d) => d.setIn(['source', 'as_of'], ago(0)));
      editYaml(path.join(site, REPORT), (d) => d.setIn(['data_as_of'], ago(0)));
    }
    if (states) editYaml(path.join(site, 'content/site/site.yaml'), (d) => d.setIn(['identity', 'license_states'], states));
    edit(site);
    const args = command === 'content' ? ['content', 'validate', site] : ['check', TX_GOOD, '--site', site];
    const r = await main([...args, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    const findings = report.findings.filter((f) => OURS.has(f.rule));
    return { exit: r.exitCode, report, findings, summary: findings.map((f) => [f.rule, f.location.file, f.location.field]).sort() };
  } finally {
    removeCopy(site);
  }
}
const setListing = (status, days, file = LISTING) => (site) => editYaml(path.join(site, file), (d) => {
  d.setIn(['status'], status);
  d.setIn(['status_date'], ago(days));
});

// ---- registration and data ----------------------------------------------------------------------------

test('compliance.staleness is registered for check and content validate, needs --site, and declares its three rules', () => {
  assert.ok(defaultPlugins.includes(stalenessPlugin));
  assert.deepEqual([stalenessPlugin.id, stalenessPlugin.inputs, stalenessPlugin.commands, stalenessPlugin.tags], [STALENESS_PLUGIN_ID, ['site'], ['check', 'content-validate'], ['compliance', 'staleness']]);
  assert.deepEqual([...stalenessPlugin.rules].sort(), ['LISTING-STATUS-STALE', 'STAT-STALE', 'TX-LISTING-STATUS-STALE']);
  assert.deepEqual(STALE_LISTING_STATUSES, ['active', 'pending']);
});

test('data (D-012): TX-LISTING-STATUS-STALE in TX.yaml (§535.155(d)(14) [P]); LISTING-STATUS-STALE and STAT-STALE in nar-code.yaml; all warn', () => {
  const tx = rule(load('states/TX.yaml'), 'TX-LISTING-STATUS-STALE');
  assert.deepEqual([tx.check, tx.severity, tx.confidence, tx.applies_to.states, tx.params, tx.non_suppressible], [STALENESS_PLUGIN_ID, 'warn', 'primary', ['TX'], { days: 10 }, true]);
  assert.deepEqual([tx.sources[0].url, tx.sources[0].evidence_label, tx.sources[0].locator], ['https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-535-155', 'P', '§535.155(d)(14)']);
  const nar = load('nar-code.yaml');
  const general = rule(nar, 'LISTING-STATUS-STALE');
  assert.deepEqual([general.check, general.severity, general.confidence, general.applies_to, general.params], [STALENESS_PLUGIN_ID, 'warn', 'primary', { exclude_states: ['TX'] }, { days: 10 }]);
  const stat = rule(nar, 'STAT-STALE');
  assert.deepEqual([stat.check, stat.severity, stat.confidence, stat.applies_to, stat.params], [STALENESS_PLUGIN_ID, 'warn', 'primary', undefined, { days: 90 }]);
  for (const r of [general, stat]) assert.deepEqual([r.sources[0].url, r.sources[0].locator], ['https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12', 'SoP 12-8']);
  // Rule ids are global: neither file defines the other's listing id.
  assert.equal(rule(load('states/TX.yaml'), 'LISTING-STATUS-STALE'), undefined);
  assert.equal(rule(nar, 'TX-LISTING-STATUS-STALE'), undefined);
});

// ---- pure helpers --------------------------------------------------------------------------------------

test('daysSince counts UTC calendar days; TODO values and non-dates give null', () => {
  const now = new Date(NOW);
  assert.equal(daysSince('2026-12-15', now), 0);
  assert.equal(daysSince('2026-12-05', now), 10);
  assert.equal(daysSince('2026-11-20', now), 25);
  assert.equal(daysSince('2026-12-16', now), -1);
  assert.equal(daysSince('2025-12-15', now), 365);
  // The time of day does not matter: one second after midnight UTC and one second before the next midnight.
  assert.equal(daysSince('2026-12-05', new Date('2026-12-15T00:00:01Z')), 10);
  assert.equal(daysSince('2026-12-05', new Date('2026-12-15T23:59:59Z')), 10);
  for (const bad of ['TODO: ask the client', '', null, undefined, 20261205, '2026-12-5']) assert.equal(daysSince(bad, now), null);
  assert.deepEqual([9, 10, 11].map((n) => listingStale('active', n, 10)), [false, true, true]);
  assert.deepEqual(['active', 'pending', 'closed', 'off_market'].map((s) => listingStale(s, 30, 10)), [true, true, false, false]);
  assert.equal(listingStale('active', null, 10), false);
  assert.deepEqual([89, 90, 91, null].map((n) => statStale(n, 90)), [false, false, true, false]);
});

test('datedItems reads listings, statistic claims (not awards) and market reports of valid entries', () => {
  const entry = (id, data, valid = true) => ({ id, file: `x/${id}`, data, valid });
  const site = { entries: new Map([
    ['listings', [entry('a', { status: 'active', status_date: '2026-12-01' }), entry('bad', null, false)]],
    ['claims', [entry('s', { kind: 'statistic', source: { as_of: '2026-01-01' } }), entry('w', { kind: 'award', source: { as_of: '2026-01-01' } })]],
    ['market-reports', [entry('m', { data_as_of: '2026-12-05' })]],
  ]) };
  assert.deepEqual(datedItems(site).map((i) => [i.kind, i.id, i.date, i.path.join('/')]), [
    ['listing', 'a', '2026-12-01', 'status_date'],
    ['statistic', 's', '2026-01-01', 'source/as_of'],
    ['market-report', 'm', '2026-12-05', 'data_as_of'],
  ]);
  assert.deepEqual(datedItems(null), []);
});

// ---- harbor at the pinned clock --------------------------------------------------------------------------

test('harbor: exactly one TX-LISTING-STATUS-STALE and one STAT-STALE warn; check and content validate exit 0', async () => {
  for (const command of ['content', 'check']) {
    const r = await run(() => {}, { command, fresh: false });
    assert.equal(r.exit, 0, `${command}: ${JSON.stringify(r.report.findings.filter((f) => f.status === 'open' && f.severity !== 'info').map((f) => f.rule))}`);
    assert.deepEqual(r.summary, [
      ['STAT-STALE', STAT, '/source/as_of'],
      ['TX-LISTING-STATUS-STALE', LISTING, '/status_date'],
    ], command);
    for (const f of r.findings) assert.deepEqual([f.severity, f.status, f.check, f.location.root], ['warn', 'open', STALENESS_PLUGIN_ID, 'site']);
    const listing = r.findings.find((f) => f.rule === 'TX-LISTING-STATUS-STALE');
    assert.deepEqual(listing.evidence, { item: 'listing', id: '412-heron-way', date: '2026-11-20', age_days: 25, limit_days: 10, status: 'active' });
    assert.equal(listing.location.line, 10);
    assert.match(listing.message, /412-heron-way is active with status_date 2026-11-20, 25 days ago .*Texas, 22 TAC §535\.155\(d\)\(14\)/);
    const stat = r.findings.find((f) => f.rule === 'STAT-STALE');
    assert.deepEqual(stat.evidence, { item: 'statistic', id: 'homes-closed-2025', date: '2026-01-05', age_days: 344, limit_days: 90 });
  }
});

test('the real harbor fixture via the CLI path: content validate stays exit 0 with only the two warns', async () => {
  const r = await main(['content', 'validate', 'test/fixtures/clients/harbor-solo-tx', '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(r.exitCode, 0);
  const report = JSON.parse(r.stdout);
  assert.deepEqual(report.findings.map((f) => [f.rule, f.severity]).sort(), [['STAT-STALE', 'warn'], ['TX-LISTING-STATUS-STALE', 'warn']]);
});

// ---- listing boundaries (9, 10, 11 days) -----------------------------------------------------------------

for (const [label, states, id] of [['TX client', null, 'TX-LISTING-STATUS-STALE'], ['non-TX client (WA)', ['WA'], 'LISTING-STATUS-STALE']]) {
  for (const status of ['active', 'pending']) {
    test(`${label}: a ${status} listing warns ${id} at 10 and 11 days, not at 9`, async () => {
      for (const [days, want] of [[9, []], [10, [[id, LISTING, '/status_date']]], [11, [[id, LISTING, '/status_date']]]]) {
        const r = await run(setListing(status, days), { states });
        assert.deepEqual(r.summary, want, `${status} at ${days} days`);
        if (want.length > 0) {
          const f = r.findings[0];
          assert.deepEqual([f.severity, f.evidence.age_days, f.evidence.status], ['warn', days, status]);
          assert.equal(/Texas/.test(f.message), id.startsWith('TX-'));
        }
      }
    });
  }

  test(`${label}: closed and off-market listings never warn, even at 11 days and older`, async () => {
    for (const status of ['closed', 'off_market']) {
      for (const days of [11, 400]) {
        const r = await run((s) => {
          setListing(status, days)(s);
          editYaml(path.join(s, CLOSED_LISTING), (d) => d.setIn(['status_date'], ago(days)));
        }, { states });
        assert.deepEqual(r.summary, [], `${status} at ${days} days`);
      }
    }
  });
}

test('the warns keep the run passing: content validate and check exit 0 with a stale listing (TX and non-TX)', async () => {
  for (const states of [null, ['WA']]) {
    const r = await run(setListing('pending', 11), { states });
    assert.equal(r.findings.length, 1);
    assert.equal(r.exit, 0, JSON.stringify(r.report.findings.map((f) => f.rule)));
  }
  const c = await run(setListing('pending', 11), { command: 'check' });
  assert.equal(c.exit, 0);
  assert.deepEqual(c.summary, [['TX-LISTING-STATUS-STALE', LISTING, '/status_date']]);
});

test('a site licensed in TX and another state gets only the Texas id; a TODO or future status_date gives nothing', async () => {
  const both = await run(setListing('active', 11), { states: ['CA', 'TX'] });
  assert.deepEqual(both.summary, [['TX-LISTING-STATUS-STALE', LISTING, '/status_date']]);
  const todo = await run((s) => editYaml(path.join(s, LISTING), (d) => d.setIn(['status_date'], 'TODO: ask the client')));
  assert.deepEqual(todo.summary, []);
  const future = await run(setListing('active', -3));
  assert.deepEqual(future.summary, []);
});

// ---- statistic and market report boundaries (89, 90, 91 days) ----------------------------------------------

test('a statistic claim warns STAT-STALE at 91 days, not at 89 or 90; an award claim never does', async () => {
  for (const [days, want] of [[89, []], [90, []], [91, [['STAT-STALE', STAT, '/source/as_of']]]]) {
    const r = await run((s) => {
      editYaml(path.join(s, STAT), (d) => d.setIn(['source', 'as_of'], ago(days)));
      editYaml(path.join(s, AWARD), (d) => d.setIn(['source', 'as_of'], ago(400)));
    });
    assert.deepEqual(r.summary, want, `statistic at ${days} days`);
    if (want.length > 0) assert.deepEqual([r.findings[0].severity, r.findings[0].evidence.age_days], ['warn', 91]);
  }
});

test('a market report warns STAT-STALE at 91 days (data_as_of), not at 89 or 90; for TX and non-TX clients alike', async () => {
  for (const states of [null, ['WA']]) {
    for (const [days, want] of [[89, []], [90, []], [91, [['STAT-STALE', REPORT, '/data_as_of']]]]) {
      const r = await run((s) => editYaml(path.join(s, REPORT), (d) => d.setIn(['data_as_of'], ago(days))), { states });
      assert.deepEqual(r.summary, want, `market report at ${days} days (${states ?? 'TX'})`);
      if (want.length > 0) assert.match(r.findings[0].message, /^Market report 2026-q4 \(data_as_of \d{4}-\d{2}-\d{2}\) is 91 days old, more than 90 days/);
    }
  }
});

// ---- without --site --------------------------------------------------------------------------------------

test('without --site the check is skipped (it reads content only)', async () => {
  const r = await main(['check', TX_GOOD, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  const report = JSON.parse(r.stdout);
  assert.deepEqual(report.findings.filter((f) => OURS.has(f.rule)), []);
  assert.deepEqual(report.checks.find((c) => c.id === STALENESS_PLUGIN_ID).status, 'skipped');
});
