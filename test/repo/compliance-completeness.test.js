// Compliance data completeness (Phase 2 Step 6.3; roadmap § "Phase 2", In scope and Acceptance criteria).
// One repo test proves that data/compliance/** holds every data file the roadmap lists, that every listed
// [UNVERIFIED]/[S] item stays unverified (confidence unverified, severity info) and reaches the broker
// through "Rules to confirm", that the TX inspector rule is not encoded, that every check area the roadmap
// lists has a registered compliance.* plugin, and that the state files are named and identified
// consistently. Provenance of each rule is test/repo/compliance-provenance.test.js's job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { REPO_ROOT } from '../helpers/paths.js';
import { main } from '../../packages/cli/src/main.js';
import { defaultPlugins } from '../../packages/cli/src/checks/index.js';

const COMPLIANCE = path.join(REPO_ROOT, 'data', 'compliance');
const VERIFIED = '2026-12-15';
const NOW = '2026-12-15T12:00:00.000Z';
const MINIMAL = 'test/fixtures/html/minimal';

/** Parsed compliance data file by its path under data/compliance/. */
const load = (rel) => parse(fs.readFileSync(path.join(COMPLIANCE, rel), 'utf8'));

/** Every `.yaml` file under data/compliance/, as POSIX paths relative to it (sorted). */
function complianceFiles(dir = COMPLIANCE) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...complianceFiles(p));
    else if (/\.ya?ml$/.test(e.name)) out.push(path.relative(COMPLIANCE, p).split(path.sep).join('/'));
  }
  return out.sort();
}

/** Every rule of every compliance file, with the file it lives in. */
function allRules() {
  const out = [];
  for (const f of complianceFiles()) for (const r of load(f).rules ?? []) out.push({ file: f, rule: r });
  return out;
}

// The data files roadmap Phase 2 lists under "In scope" (file names as the roadmap spells them).
const ROADMAP_FILES = [
  'federal.yaml',
  'states/CA.yaml', 'states/TX.yaml', 'states/FL.yaml', 'states/NY.yaml', 'states/WA.yaml', 'states/_unsupported.yaml',
  'mls/_strict-default.yaml', 'mls/example-nnrmls.yaml',
  'fair-housing-terms.yaml',
  'realtor-marks.yaml', 'nar-code.yaml', 'consent.yaml', 'reg-z-triggers.yaml',
];

// The seven items the roadmap says keep their [UNVERIFIED]/[S] status, mapped to the rule ids that encode
// them, and a client fixture whose site is in each rule's scope (its "Rules to confirm" must list them).
//
// | Roadmap item                              | Rule ids                                                   | Site in scope      |
// |-------------------------------------------|------------------------------------------------------------|--------------------|
// | EHO website mandate                       | EHO-WEBSITE-MANDATE                                        | harbor-solo-tx     |
// | NY Reasonable Accommodation link and SOP  | NY-REASONABLE-ACCOMMODATION-LINK, NY-SOP-POSTING           | hudson-team-ny     |
// | 10DLC exact wording                       | CONSENT-10DLC-WORDING                                      | harbor-solo-tx     |
// | AB 723 effective date                     | CA-AB723-EFFECTIVE-DATE                                    | cove-team-ca       |
// | per-MLS "last updated" rule               | MLS-LAST-UPDATED                                           | harbor-solo-tx     |
// | NAR January 2026 MLS changes              | MLS-NAR-2026-CHANGES                                       | harbor-solo-tx     |
// | state protected-class lists               | CA-, TX-, FL-, NY-, WA-PROTECTED-CLASSES (one per state)   | each state's client |
const UNVERIFIED_ITEMS = [
  { item: 'EHO website mandate', ids: ['EHO-WEBSITE-MANDATE'], sites: ['harbor-solo-tx'] },
  { item: 'NY Reasonable Accommodation link and SOP', ids: ['NY-REASONABLE-ACCOMMODATION-LINK', 'NY-SOP-POSTING'], sites: ['hudson-team-ny'] },
  { item: '10DLC exact wording', ids: ['CONSENT-10DLC-WORDING'], sites: ['harbor-solo-tx'] },
  { item: 'AB 723 effective date', ids: ['CA-AB723-EFFECTIVE-DATE'], sites: ['cove-team-ca'] },
  { item: 'per-MLS "last updated" rule', ids: ['MLS-LAST-UPDATED'], sites: ['harbor-solo-tx'] },
  { item: 'NAR January 2026 MLS changes', ids: ['MLS-NAR-2026-CHANGES'], sites: ['harbor-solo-tx'] },
  {
    item: 'state protected-class lists',
    ids: ['CA-PROTECTED-CLASSES', 'TX-PROTECTED-CLASSES', 'FL-PROTECTED-CLASSES', 'NY-PROTECTED-CLASSES', 'WA-PROTECTED-CLASSES'],
    // Each state's rule is checked against that state's client (paired by position).
    sites: ['cove-team-ca', 'harbor-solo-tx', 'palmetto-team-fl', 'hudson-team-ny', 'cascade-solo-wa'],
  },
];

// The check areas roadmap Phase 2 lists under "Checks under packages/cli/src/checks/compliance/", each
// mapped to its registered plugin (file in that directory) and the rule ids that plugin must declare.
const CHECK_AREAS = [
  { area: 'identity (brokerage name where the state requires it, next to contact points)', plugin: 'compliance.identity', file: 'identity.js', rules: ['CA-IDENTITY', 'TX-IDENTITY', 'FL-IDENTITY', 'NY-IDENTITY', 'WA-IDENTITY'] },
  { area: 'license numbers (CA eight-digit number for each named licensee)', plugin: 'compliance.identity', file: 'identity.js', rules: ['CA-LICENSE-NUMBER'] },
  { area: 'required links and their labels', plugin: 'compliance.required-links', file: 'required-links.js', rules: ['TX-IABS-LINK', 'TX-CPN-LINK', 'NY-HOUSING-NOTICE'] },
  { area: 'license-type labels', plugin: 'compliance.license-labels', file: 'license-labels.js', rules: ['TX-LICENSE-TITLE', 'NY-LICENSE-TYPE'] },
  { area: 'REALTOR® linter', plugin: 'compliance.realtor', file: 'realtor.js', rules: ['REALTOR-CASE', 'REALTOR-ADJACENT', 'REALTOR-DESCRIPTOR', 'REALTOR-FOOTNOTE', 'REALTOR-BLOCK-R', 'REALTOR-NON-MEMBER'] },
  { area: '"free" linter (12-1 / settlement)', plugin: 'compliance.free-claims', file: 'free-claims.js', rules: ['NAR-12-1'] },
  { area: 'sold-role check', plugin: 'compliance.listings', file: 'listings.js', rules: ['LISTING-SOLD-ROLE'] },
  { area: 'fair-housing linter', plugin: 'compliance.fair-housing', file: 'fair-housing.js', rules: ['FH-FAMILIAL-STATUS'] },
  { area: 'consent markup check', plugin: 'compliance.consent', file: 'consent.js', rules: ['CONSENT-SMS-UNCHECKED', 'CONSENT-SMS-SEPARATE', 'CONSENT-SMS-DISCLOSURE'] },
  { area: 'altered-image check (blocker in CA, warn elsewhere)', plugin: 'compliance.altered-images', file: 'altered-images.js', rules: ['CA-ALTERED-IMAGE', 'ALTERED-IMAGE'] },
  { area: 'IDX/MLS display check', plugin: 'compliance.idx', file: 'idx.js', rules: ['IDX-DISCLAIMER', 'IDX-MLS-ICON', 'IDX-LISTING-FIRM', 'IDX-COPYRIGHT', 'IDX-NO-CONFIDENTIAL', 'IDX-NO-COMPENSATION'] },
  { area: 'staleness check (listing status, statistics)', plugin: 'compliance.staleness', file: 'staleness.js', rules: ['TX-LISTING-STATUS-STALE', 'LISTING-STATUS-STALE', 'STAT-STALE'] },
  { area: 'Reg Z trigger check', plugin: 'compliance.reg-z', file: 'reg-z.js', rules: ['REGZ-TRIGGER', 'REGZ-TERM-MENTION', 'REGZ-RATE-NO-APR'] },
  { area: 'EHO statement presence', plugin: 'compliance.eho', file: 'eho.js', rules: ['EHO-STATEMENT'] },
  { area: 'team-name validation per state (intake validate)', plugin: 'compliance.team-name', file: 'team-name.js', rules: ['CA-TEAM-NAME', 'TX-TEAM-NAME', 'FL-TEAM-NAME', 'NY-TEAM-NAME', 'WA-TEAM-NAME'] },
];

test('every roadmap Phase 2 data file exists, last verified 2026-12-15 on the file and on each rule', () => {
  const files = complianceFiles();
  for (const f of ROADMAP_FILES) assert.ok(files.includes(f), `missing data/compliance/${f}`);
  const problems = [];
  for (const f of files) {
    const doc = load(f);
    if (doc?.meta?.domain !== 'compliance') problems.push(`${f}: meta.domain is ${doc?.meta?.domain}`);
    if (String(doc?.meta?.last_verified) !== VERIFIED) problems.push(`${f}: meta.last_verified is ${doc?.meta?.last_verified}`);
    for (const r of doc.rules ?? []) {
      if (String(r.last_verified) !== VERIFIED) problems.push(`${f} ${r.id}: last_verified is ${r.last_verified}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('federal.yaml holds the roadmap items: EHO statement, TCPA/10DLC, CAN-SPAM postal address, compensation display', () => {
  const ids = (load('federal.yaml').rules ?? []).map((r) => r.id);
  for (const id of ['EHO-STATEMENT', 'EHO-WEBSITE-MANDATE', 'TCPA-WRITTEN-CONSENT', 'CAN-SPAM-POSTAL-ADDRESS', 'IDX-NO-COMPENSATION', 'FHA-AD-TARGETING']) {
    assert.ok(ids.includes(id), `federal.yaml lacks ${id}`);
  }
  // FHA advertising: the term list says it is not exhaustive and names a human reviewer field (roadmap).
  const terms = load('fair-housing-terms.yaml');
  assert.equal(terms.not_exhaustive, true);
  assert.ok('reviewed_by' in terms);
  // The NNRMLS profile is labelled as one MLS's 2025 rules, an example only.
  const ex = load('mls/example-nnrmls.yaml');
  assert.equal(ex.mls.example, true);
  assert.match(ex.mls.label, /example only/);
});

test('nar-code.yaml holds NAR Article 12 standards 12-1, 12-5, 12-7, 12-9 and 12-11', () => {
  const ids = (load('nar-code.yaml').rules ?? []).map((r) => r.id);
  for (const n of ['12-1', '12-5', '12-7', '12-9', '12-11']) assert.ok(ids.includes(`NAR-${n}`), `nar-code.yaml lacks NAR-${n}`);
});

test('each roadmap-listed unverified item maps to rules with confidence unverified and severity info', () => {
  const byId = new Map(allRules().map(({ file, rule }) => [rule.id, { file, rule }]));
  const problems = [];
  for (const { item, ids } of UNVERIFIED_ITEMS) {
    assert.ok(ids.length > 0, `${item}: no rule ids`);
    for (const id of ids) {
      const hit = byId.get(id);
      if (!hit) { problems.push(`${item}: rule ${id} not found under data/compliance/`); continue; }
      if (hit.rule.confidence !== 'unverified') problems.push(`${item}: ${id} (${hit.file}) has confidence ${hit.rule.confidence}`);
      if (hit.rule.severity !== 'info') problems.push(`${item}: ${id} (${hit.file}) has severity ${hit.rule.severity}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('each roadmap-listed unverified item appears in "Rules to confirm" of check --site for a site in its scope', async () => {
  const confirmIds = new Map();
  const forSite = async (client) => {
    if (!confirmIds.has(client)) {
      const r = await main(['check', MINIMAL, '--site', `test/fixtures/clients/${client}`, '--format', 'json'], { env: { RE_ENGINE_NOW: NOW }, cwd: REPO_ROOT });
      const report = JSON.parse(r.stdout);
      confirmIds.set(client, new Map(report.rules_to_confirm.map((e) => [e.id, e])));
    }
    return confirmIds.get(client);
  };
  const problems = [];
  for (const { item, ids, sites } of UNVERIFIED_ITEMS) {
    for (const [i, id] of ids.entries()) {
      const client = sites.length === ids.length ? sites[i] : sites[0];
      const entry = (await forSite(client)).get(id);
      if (!entry) problems.push(`${item}: ${id} missing from rules_to_confirm for ${client}`);
      else if (entry.confidence !== 'unverified') problems.push(`${item}: ${id} listed for ${client} with confidence ${entry.confidence}`);
    }
  }
  assert.deepEqual(problems, []);
  // Scope holds both ways: a state's unverified rule is not listed for another state's site.
  assert.ok(!(await forSite('harbor-solo-tx')).has('CA-AB723-EFFECTIVE-DATE'));
  assert.ok(!(await forSite('harbor-solo-tx')).has('NY-SOP-POSTING'));
});

test('the TX inspector rule (22 TAC 535.221) is not encoded', () => {
  const problems = [];
  for (const f of complianceFiles()) {
    const text = fs.readFileSync(path.join(COMPLIANCE, f), 'utf8');
    if (/535\.221/.test(text)) problems.push(`${f} cites 22 TAC 535.221`);
    if (/inspector/i.test(text)) problems.push(`${f} mentions an inspector rule`);
  }
  assert.deepEqual(problems, []);
});

test('every check area the roadmap lists has a registered compliance.* plugin declaring its rules', () => {
  const byId = new Map(defaultPlugins.map((p) => [p.id, p]));
  const problems = [];
  for (const { area, plugin, file, rules } of CHECK_AREAS) {
    const p = byId.get(plugin);
    if (!p) { problems.push(`${area}: plugin ${plugin} is not registered`); continue; }
    if (!p.id.startsWith('compliance.') || !p.tags.includes('compliance')) problems.push(`${area}: ${plugin} is not a compliance plugin (id compliance.*, tag compliance)`);
    if (!fs.existsSync(path.join(REPO_ROOT, 'packages', 'cli', 'src', 'checks', 'compliance', file))) problems.push(`${area}: packages/cli/src/checks/compliance/${file} missing`);
    for (const id of rules) if (!p.rules.includes(id)) problems.push(`${area}: ${plugin} does not declare ${id}`);
  }
  assert.deepEqual(problems, []);
});

test('state files: state.code matches the file name, meta.id is state-<code>, _unsupported is unsupported', () => {
  const problems = [];
  const stateFiles = complianceFiles().filter((f) => f.startsWith('states/'));
  assert.deepEqual(stateFiles, ['states/CA.yaml', 'states/FL.yaml', 'states/NY.yaml', 'states/TX.yaml', 'states/WA.yaml', 'states/_unsupported.yaml']);
  for (const f of stateFiles) {
    const doc = load(f);
    const name = path.basename(f, '.yaml');
    if (doc.meta.kind !== 'state-profile') problems.push(`${f}: meta.kind is ${doc.meta.kind}`);
    if (doc.state?.code !== name) problems.push(`${f}: state.code is ${doc.state?.code}, expected ${name}`);
    const expectedId = name === '_unsupported' ? 'state-unsupported' : `state-${name.toLowerCase()}`;
    if (doc.meta.id !== expectedId) problems.push(`${f}: meta.id is ${doc.meta.id}, expected ${expectedId}`);
    const supported = name !== '_unsupported';
    if (doc.state?.supported !== supported) problems.push(`${f}: state.supported is ${doc.state?.supported}, expected ${supported}`);
    // A state file's rules apply only to its own state.
    for (const r of doc.rules ?? []) {
      if (!supported) { problems.push(`${f}: the federal-only profile holds rule ${r.id}`); continue; }
      if (!r.id.startsWith(`${name}-`)) problems.push(`${f}: rule ${r.id} does not start with ${name}-`);
      if (JSON.stringify(r.applies_to?.states) !== JSON.stringify([name])) problems.push(`${f}: rule ${r.id} applies_to.states is ${JSON.stringify(r.applies_to?.states)}`);
    }
  }
  assert.deepEqual(problems, []);
});
