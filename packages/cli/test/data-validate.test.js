import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { loadData, loadCoreRules, loadEngineData, deepFreeze } from '../src/data/load-data.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { runCli } from '../../../test/helpers/run-cli.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const run = (args, env = {}) => main(args, { env: { ...ENV, ...env }, cwd: REPO_ROOT });
const rulesOf = (r) => [...new Set(JSON.parse(r.stdout).findings.map((f) => f.rule))].sort();

/** Minimal engine root in a temp dir (plugin manifest, core rules, research copies). */
function tempEngine() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-root-'));
  for (const rel of ['.claude-plugin/plugin.json', 'data/engine/core-rules.yaml', 'docs/research/niche.md', 'docs/research/design.md', 'docs/research/roadmap.md']) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.copyFileSync(path.join(REPO_ROOT, rel), path.join(dir, rel));
  }
  // Step 3.2: registered compliance plugins declare rules that live in data/compliance/ (as makeEngineRoot).
  fs.cpSync(path.join(REPO_ROOT, 'data', 'compliance'), path.join(dir, 'data', 'compliance'), { recursive: true });
  // Step 6.4: the compliance rules' `knowledge` paths must resolve inside the engine root.
  fs.cpSync(path.join(REPO_ROOT, 'knowledge', 'compliance'), path.join(dir, 'knowledge', 'compliance'), { recursive: true });
  return dir;
}

const BAD = {
  'bad-missing-sources.yaml': ['DATA-SOURCES-MISSING'],
  'bad-missing-last-verified.yaml': ['DATA-LAST-VERIFIED-MISSING'],
  'bad-missing-verify-note.yaml': ['DATA-VERIFY-NOTE-MISSING'],
  'bad-confidence-value.yaml': ['DATA-CONFIDENCE-INVALID'],
  'bad-blocker-secondary.yaml': ['DATA-SEVERITY-POLICY'],
  'bad-unverified-warn.yaml': ['DATA-SEVERITY-POLICY'],
  'bad-engine-confidence-compliance.yaml': ['DATA-CONFIDENCE-INVALID'],
  'bad-duplicate-id.yaml': ['DATA-DUPLICATE-ID'],
  'bad-yaml-syntax.yaml': ['DATA-YAML-PARSE'],
  'bad-unknown-kind.yaml': ['DATA-SCHEMA'],
  'bad-compliance-category-outside-domain.yaml': ['DATA-SEVERITY-POLICY'], // J1-26
  'bad-future-retrieved.yaml': ['DATA-SEVERITY-POLICY'], // J2-7
  // Phase 2 Step 2.1: state-profile, mls-profile and term-list kinds and the compliance meta provenance rule.
  'bad-state-profile-unsupported-no-warning.yaml': ['DATA-SCHEMA'],
  'bad-mls-profile-missing-field.yaml': ['DATA-SCHEMA'],
  'bad-mls-profile-engine-confidence.yaml': ['DATA-CONFIDENCE-INVALID'],
  'bad-term-list-exhaustive.yaml': ['DATA-SCHEMA'],
  'bad-term-list-meta-ref-source.yaml': ['DATA-SOURCES-MISSING'],
};

for (const [file, expected] of Object.entries(BAD)) {
  test(`data validate ${file} -> exit 1 with exactly ${expected.join(', ')}`, async () => {
    const r = await run(['data', 'validate', `test/fixtures/data/${file}`, '--format', 'json']);
    assert.equal(r.exitCode, 1, r.stderr);
    assert.deepEqual(rulesOf(r), expected);
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.kind, 'data-validate');
    assert.equal(rep.findings.length, 1, 'one root cause, one finding (C10)');
    assert.equal(rep.findings[0].location.root, 'engine'); // fixtures live inside the engine root
    assert.ok(rep.findings[0].location.line >= 1);
  });
}

test('every good-*/bad-* data fixture through the CLI binary: good exit 0, bad exit 1 with its rule id', () => {
  const dir = fixture('data');
  const files = fs.readdirSync(dir).filter((f) => /^(good|bad)-.*\.yaml$/.test(f)).sort();
  const good = files.filter((f) => f.startsWith('good-'));
  const bad = files.filter((f) => f.startsWith('bad-'));
  assert.deepEqual(bad, Object.keys(BAD).sort(), 'every bad data fixture has an expected rule id in BAD');
  for (const k of ['good-state-profile.yaml', 'good-state-profile-unsupported.yaml', 'good-mls-profile.yaml', 'good-term-list.yaml']) assert.ok(good.includes(k), k);
  for (const f of good) {
    const r = runCli(['data', 'validate', `test/fixtures/data/${f}`, '--format', 'json']);
    assert.equal(r.code, 0, `${f}: ${r.stdout}${r.stderr}`);
    assert.deepEqual(r.json().findings, [], f);
  }
  for (const f of bad) {
    const r = runCli(['data', 'validate', `test/fixtures/data/${f}`, '--format', 'json']);
    assert.equal(r.code, 1, `${f}: ${r.stderr}`);
    assert.deepEqual([...new Set(r.json().findings.map((x) => x.rule))].sort(), BAD[f], f);
  }
});

test('new kinds load into the DataSet with their headers as body keys (Step 2.1)', () => {
  const ds = loadData(['state-profile.yaml', 'state-profile-unsupported.yaml', 'mls-profile.yaml', 'term-list.yaml'].map((n) => fixture(`data/good-${n}`)), { engineRoot: REPO_ROOT, meta: loadCoreRules(REPO_ROOT), now: '2026-12-15' });
  assert.deepEqual(ds.issues, []);
  assert.deepEqual(ds.byKind('state-profile').map((f) => f.body.state.code).sort(), ['TX', '_unsupported']);
  assert.equal(ds.byKind('mls-profile')[0].body.mls.refresh_hours, 12);
  assert.equal(ds.byKind('term-list')[0].body.not_exhaustive, true);
  assert.ok(ds.rules.has('FX-STATE-RULE'), 'rules in a state profile join the registry');
});

test('good compliance file and the engine core rules validate clean', async () => {
  for (const p of ['test/fixtures/data/good-compliance-rules.yaml', 'data/engine/core-rules.yaml']) {
    const r = await run(['data', 'validate', p]);
    assert.equal(r.exitCode, 0, r.stdout);
    assert.match(r.stdout, /^# re-engine data validate report/);
    assert.match(r.stdout, /Result: PASS \(exit 0\)/);
  }
});

test('knowledge notes: good passes, each bad note gets its specific rule id', async () => {
  const cases = {
    'good-note.md': [],
    'bad-no-frontmatter.md': ['KNOWLEDGE-FRONTMATTER'],
    'bad-missing-sources.md': ['DATA-SOURCES-MISSING'],
    'bad-missing-last-checked.md': ['DATA-LAST-VERIFIED-MISSING'],
    'bad-future-last-checked.md': ['DATA-SEVERITY-POLICY'], // J2-7
  };
  for (const [file, expected] of Object.entries(cases)) {
    const r = await run(['data', 'validate', `test/fixtures/knowledge/${file}`, '--format', 'json']);
    assert.equal(r.exitCode, expected.length ? 1 : 0, file);
    assert.deepEqual(rulesOf(r), expected, file);
  }
});

test('a directory path loads every file; duplicates across files are reported', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-data-'));
  try {
    const good = fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8');
    fs.writeFileSync(path.join(dir, 'a.yaml'), good);
    fs.writeFileSync(path.join(dir, 'b.yaml'), good);
    fs.writeFileSync(path.join(dir, 'README.md'), '# not a knowledge note\n');
    const r = await run(['data', 'validate', dir, '--format', 'json']);
    assert.equal(r.exitCode, 1);
    const rep = JSON.parse(r.stdout);
    assert.deepEqual(rulesOf(r), ['DATA-DUPLICATE-ID']);
    // one meta.id duplicate + three rule id duplicates
    assert.equal(rep.findings.length, 4);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('missing path -> exit 2 on stderr; bad --format -> exit 2', async () => {
  const r = await run(['data', 'validate', 'nope/does-not-exist.yaml']);
  assert.equal(r.exitCode, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /path not found: nope\/does-not-exist\.yaml/);
  const f = await run(['data', 'validate', 'data', '--format', 'xml']);
  assert.equal(f.exitCode, 2);
  assert.match(f.stderr, /--format must be md or json/);
});

test('--out-dir writes report.md and report.json', async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-out-'));
  try {
    const r = await run(['data', 'validate', 'data/engine/core-rules.yaml', '--out-dir', path.join(out, 'nested')]);
    assert.equal(r.exitCode, 0);
    assert.equal(fs.readFileSync(path.join(out, 'nested', 'report.md'), 'utf8'), r.stdout);
    assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'nested', 'report.json'), 'utf8')).data_versions['core-rules'], 8); // Phase 2 Steps 2.5, 2.6 and 3.3 bumped core-rules to version 7, Step 6.2 (RELEASE-DATA-STALE wording) to 8
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('refs: a source ref or rule knowledge path that does not exist -> DATA-UNKNOWN-REF; .. refs are schema errors', async () => {
  const root = tempEngine();
  try {
    const core = fs.readFileSync(path.join(root, 'data/engine/core-rules.yaml'), 'utf8');
    fs.writeFileSync(path.join(root, 'data/engine/core-rules.yaml'), core.replace('ref: docs/research/roadmap.md\n', 'ref: docs/research/missing.md#1\n'));
    const r = await run(['data', 'validate', 'data/engine/core-rules.yaml', '--format', 'json'], { RE_ENGINE_ROOT: root });
    // engine path given relative to cwd (the repo), so load the temp copy by absolute path instead
    const r2 = await main(['data', 'validate', path.join(root, 'data/engine/core-rules.yaml'), '--format', 'json'], { env: { ...ENV, RE_ENGINE_ROOT: root }, cwd: root });
    assert.equal(r.exitCode, 0, 'the repo copy is unchanged');
    assert.equal(r2.exitCode, 1);
    assert.deepEqual(rulesOf(r2), ['DATA-UNKNOWN-REF']);
    const f = JSON.parse(r2.stdout).findings[0];
    assert.equal(f.location.root, 'engine');
    assert.equal(f.location.file, 'data/engine/core-rules.yaml');
    assert.equal(f.location.field, '/meta/sources/0/ref');

    const extra = `meta:
  id: extra
  title: Extra rules
  kind: rules
  domain: quality
  version: 1
  last_verified: 2026-12-01
  confidence: engine
  sources:
    - title: Up a level
      ref: ../outside.md
      evidence_label: E
  verify_note: Fixture-like temp data for a test.
rules:
  - id: EXTRA-ONE
    description: A temp rule with a knowledge path that is missing.
    category: quality
    check: engine.data
    severity: info
    knowledge: [knowledge/missing.md]
`;
    fs.writeFileSync(path.join(root, 'data', 'extra.yaml'), extra);
    const r3 = await main(['data', 'validate', path.join(root, 'data', 'extra.yaml'), '--format', 'json'], { env: { ...ENV, RE_ENGINE_ROOT: root }, cwd: root });
    assert.deepEqual(rulesOf(r3), ['DATA-SOURCES-MISSING', 'DATA-UNKNOWN-REF']);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('default paths cross-check producers and plugin-declared rules', () => {
  const root = REPO_ROOT;
  const meta = loadCoreRules(root);
  const ds = loadData([path.join(root, 'data')], {
    engineRoot: root, meta, crossCheck: { plugins: [
      { id: 'core.html-basics', rules: ['HTML-PARSE', 'HTML-PARSE-ERROR', 'HTML-LANG', 'HTML-ONE-H1'] },
      { id: 'core.site-gates', rules: ['CONTENT-TODO', 'NOPE-MISSING'] },
      // Step 3.2: the repo's compliance data needs its producer too.
      { id: 'compliance.team-name', rules: ['CA-TEAM-NAME', 'FL-TEAM-NAME', 'NY-TEAM-NAME', 'TX-TEAM-NAME', 'WA-TEAM-NAME'] },
      // Step 3.3: the engine rules it produces live in core-rules.yaml.
      { id: 'compliance.state-support', rules: ['INTAKE-STATE-UNSUPPORTED', 'INTAKE-SEGMENT-UNSUPPORTED', 'STATE-MANUAL-REVIEW'] },
      // Step 3.4: the identity rules of the state profiles.
      { id: 'compliance.identity', rules: ['CA-IDENTITY', 'CA-LICENSE-NUMBER', 'CA-TEAM-LICENSE', 'FL-IDENTITY', 'NY-IDENTITY', 'TX-IDENTITY', 'WA-IDENTITY'] },
      // Step 3.5: the required-link and license-label rules of the TX and NY profiles.
      { id: 'compliance.required-links', rules: ['NY-BROKER-SITE-LINK', 'NY-HOUSING-NOTICE', 'TX-CPN-LINK', 'TX-IABS-LINK'] },
      { id: 'compliance.license-labels', rules: ['NY-LICENSE-TYPE', 'TX-LICENSE-TITLE'] },
      // Step 4.1: the fair-housing term list's FH-* rules.
      { id: 'compliance.fair-housing', rules: ['FH-DEMOGRAPHICS-RATINGS', 'FH-DISABILITY', 'FH-EXCLUSIVITY', 'FH-FAMILIAL-STATUS', 'FH-OCCUPANTS', 'FH-RACE-NATIONAL-ORIGIN', 'FH-RELIGION', 'FH-SAFETY-CODE-WORDS', 'FH-SEX-ORIENTATION-GENDER', 'FH-SOURCE-OF-INCOME'] },
      // Step 4.2: the REALTOR® marks and NAR Article 12 rules.
      { id: 'compliance.realtor', rules: ['NAR-12-5', 'NAR-12-9', 'REALTOR-ADJACENT', 'REALTOR-BLOCK-R', 'REALTOR-CASE', 'REALTOR-DESCRIPTOR', 'REALTOR-FOOTNOTE', 'REALTOR-NON-MEMBER'] },
      // Step 4.3: the "free" claims and Regulation Z rules.
      { id: 'compliance.free-claims', rules: ['NAR-12-1'] },
      { id: 'compliance.reg-z', rules: ['REGZ-RATE-NO-APR', 'REGZ-TERM-MENTION', 'REGZ-TRIGGER'] }, // REGZ-TERM-MENTION: review round 1 C1; REGZ-RATE-NO-APR: round-2 research (D-014)
      // Step 4.4: the EHO statement and the SMS consent markup rules.
      { id: 'compliance.eho', rules: ['EHO-STATEMENT'] },
      { id: 'compliance.consent', rules: ['CONSENT-SMS-DISCLOSURE', 'CONSENT-SMS-SEPARATE', 'CONSENT-SMS-UNCHECKED'] },
      // Step 5.1: the IDX display rules (mls/_strict-default.yaml and federal.yaml).
      { id: 'compliance.idx', rules: ['IDX-COPYRIGHT', 'IDX-DISCLAIMER', 'IDX-LISTING-FIRM', 'IDX-MLS-ICON', 'IDX-NO-COMPENSATION', 'IDX-NO-CONFIDENTIAL'] },
      // Step 5.2: the sold-claim, status-label and MLS photo rules (nar-code.yaml).
      { id: 'compliance.listings', rules: ['LISTING-MLS-PHOTO-RIGHTS', 'LISTING-SOLD-ROLE', 'LISTING-STATUS-LABEL', 'NAR-12-7'] },
      // Step 5.3: the altered-image rules (states/CA.yaml and federal.yaml).
      { id: 'compliance.altered-images', rules: ['ALTERED-IMAGE', 'CA-ALTERED-IMAGE'] },
      // Step 5.4: the staleness rules (states/TX.yaml and nar-code.yaml; D-012).
      { id: 'compliance.staleness', rules: ['LISTING-STATUS-STALE', 'STAT-STALE', 'TX-LISTING-STATUS-STALE'] },
    ] },
  });
  assert.deepEqual(ds.issues.map((f) => f.rule), ['DATA-UNKNOWN-REF']);
  assert.match(ds.issues[0].message, /core\.site-gates declares rule NOPE-MISSING/);
  const none = loadData([path.join(root, 'data')], { engineRoot: root, meta, crossCheck: { plugins: [] } });
  assert.ok(none.issues.some((f) => /check "core\.html-basics" is not a known/.test(f.message)));
});

test('knowledge rule_ids must exist in the loaded rules', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-k-'));
  try {
    const good = fs.readFileSync(fixture('knowledge/good-note.md'), 'utf8');
    fs.writeFileSync(path.join(dir, 'note.md'), good.replace(/^---\n/, '---\nrule_ids: [HTML-LANG, NOPE-RULE]\n'));
    const r = await run(['data', 'validate', dir, '--format', 'json']);
    assert.equal(r.exitCode, 1);
    assert.deepEqual(rulesOf(r), ['DATA-UNKNOWN-REF']);
    assert.match(JSON.parse(r.stdout).findings[0].message, /NOPE-RULE/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('DataSet: byId, byKind, rules registry, deep-frozen files', () => {
  const ds = loadEngineData(REPO_ROOT);
  assert.equal(ds.byId('core-rules').meta.kind, 'rules');
  // Step 4.1: data/compliance/federal.yaml is the second `rules` file; the term list is its own kind.
  // Step 4.2: nar-code.yaml and realtor-marks.yaml are `rules` files too; Step 4.4: consent.yaml.
  assert.deepEqual(ds.byKind('rules').map((f) => f.meta.id).sort(), ['consent', 'core-rules', 'federal', 'nar-code', 'realtor-marks', 'reg-z-triggers']);
  assert.deepEqual(ds.byKind('term-list').map((f) => f.meta.id), ['fair-housing-terms']);
  assert.ok(ds.rules.has('HTML-LANG'));
  assert.equal(ds.byId('nope'), undefined);
  assert.throws(() => { ds.files[0].meta.id = 'x'; }, TypeError);
  assert.throws(() => { ds.files[0].body.rules.push({}); }, TypeError);
  assert.throws(() => { ds.files.push({}); }, TypeError);
  const v = deepFreeze({ a: { b: [1] } });
  assert.ok(Object.isFrozen(v.a.b));
});

test('a kind rules file with an extra top-level key fails DATA-SCHEMA', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-x-'));
  try {
    const good = fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8');
    fs.writeFileSync(path.join(dir, 'x.yaml'), `${good}terms: []\n`);
    const r = await run(['data', 'validate', path.join(dir, 'x.yaml'), '--format', 'json']);
    assert.equal(r.exitCode, 1);
    assert.deepEqual(rulesOf(r), ['DATA-SCHEMA']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('invalid engine core rules -> exit 2', async () => {
  const root = tempEngine();
  try {
    fs.writeFileSync(path.join(root, 'data/engine/core-rules.yaml'), 'meta: [\n');
    const r = await main(['data', 'validate', path.join(root, 'data')], { env: { ...ENV, RE_ENGINE_ROOT: root }, cwd: root });
    assert.equal(r.exitCode, 2);
    assert.match(r.stderr, /engine rule data invalid/);
    fs.rmSync(path.join(root, 'data/engine/core-rules.yaml'));
    const r2 = await main(['data', 'validate', path.join(root, 'data')], { env: { ...ENV, RE_ENGINE_ROOT: root }, cwd: root });
    assert.equal(r2.exitCode, 2);
    assert.match(r2.stderr, /engine core rules not found/);
    assert.throws(() => loadEngineData(root), /not found/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('future last_verified is a policy violation', async () => {
  const r = await run(['data', 'validate', 'test/fixtures/data/good-compliance-rules.yaml', '--format', 'json'], { RE_ENGINE_NOW: '2026-11-01' });
  assert.equal(r.exitCode, 1);
  assert.deepEqual(rulesOf(r), ['DATA-SEVERITY-POLICY']);
});

test('J1-15: data and knowledge unknown keys are reported one per key, at the key', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-keys-'));
  try {
    const rules = fs.readFileSync(path.join(REPO_ROOT, 'test/fixtures/data/good-compliance-rules.yaml'), 'utf8')
      .replace('    category: compliance\n', '    category: compliance\n    owner: someone\n    notes: extra\n');
    fs.writeFileSync(path.join(dir, 'rules.yaml'), rules);
    let r = await run(['data', 'validate', path.join(dir, 'rules.yaml'), '--format', 'json']);
    assert.equal(r.exitCode, 1);
    // One finding per rule id per rule scope (C10) keeps the first key; it is now located at that key.
    assert.deepEqual(JSON.parse(r.stdout).findings.map((f) => [f.rule, f.location.line, f.location.field, f.message]),
      [['DATA-SCHEMA', 21, '/rules/0/owner', 'rules.0.owner: Unrecognized key: "owner"']]);
    const note = fs.readFileSync(path.join(REPO_ROOT, 'test/fixtures/knowledge/good-note.md'), 'utf8')
      .replace('confidence: primary\n', 'confidence: primary\nauthor: someone\n');
    fs.writeFileSync(path.join(dir, 'note.md'), note);
    r = await run(['data', 'validate', path.join(dir, 'note.md'), '--format', 'json']);
    assert.equal(r.exitCode, 1);
    assert.deepEqual(JSON.parse(r.stdout).findings.map((f) => [f.rule, f.location.line, f.location.field]),
      [['DATA-SCHEMA', 11, '/author']]); // J2-8: unknown keys are DATA-SCHEMA in knowledge too
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J1-20: an explicit path with no data files exits 2; a schema/ directory outside the engine is not skipped', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-discover-'));
  try {
    const empty = path.join(dir, 'empty');
    fs.mkdirSync(empty);
    fs.writeFileSync(path.join(empty, 'notes.txt'), 'not data');
    for (const cmd of ['validate', 'stale']) {
      const r = await run(['data', cmd, empty]);
      assert.equal(r.exitCode, 2, cmd);
      assert.equal(r.stdout, '');
      assert.match(r.stderr, new RegExp(`no data or knowledge files under ${empty.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    }
    fs.mkdirSync(path.join(dir, 'pack', 'schema'), { recursive: true });
    fs.copyFileSync(fixture('data/bad-missing-sources.yaml'), path.join(dir, 'pack', 'schema', 'rules.yaml'));
    const r = await run(['data', 'validate', path.join(dir, 'pack'), '--format', 'json']);
    assert.equal(r.exitCode, 1, r.stderr);
    assert.ok(rulesOf(r).includes('DATA-SOURCES-MISSING'), JSON.stringify(rulesOf(r)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const repo = await run(['data', 'validate']);
  assert.equal(repo.exitCode, 0, repo.stdout);
  const explicitEngineData = await run(['data', 'validate', 'data', '--format', 'json']);
  assert.equal(explicitEngineData.exitCode, 0, explicitEngineData.stdout);
});

test('J1-27: !!timestamp and a %YAML 1.1 directive in data -> DATA-YAML-PARSE', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-yaml11-'));
  try {
    const good = fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8');
    const cases = {
      'timestamp.yaml': good.replace('  last_verified: 2026-12-01\n  confidence: primary', '  last_verified: !!timestamp 2099-01-01\n  confidence: primary'),
      'yaml11.yaml': `%YAML 1.1\n---\n${good}`,
    };
    for (const [name, text] of Object.entries(cases)) {
      assert.notEqual(text, good, name);
      fs.writeFileSync(path.join(dir, name), text);
      const r = await run(['data', 'validate', path.join(dir, name), '--format', 'json']);
      assert.equal(r.exitCode, 1, name);
      const f = JSON.parse(r.stdout).findings;
      assert.deepEqual(f.map((x) => x.rule), ['DATA-YAML-PARSE'], name);
      assert.ok(f[0].location.line >= 1, name);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J2-5: a symlinked data file in an explicit dir -> DATA-SCHEMA at the link (exit 1); link-only dir is exit 1, not 2', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-data-'));
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-target-'));
  try {
    fs.copyFileSync(fixture('data/bad-missing-sources.yaml'), path.join(other, 'bad.yaml'));
    fs.copyFileSync(fixture('data/good-compliance-rules.yaml'), path.join(dir, 'good-compliance-rules.yaml'));
    fs.symlinkSync(path.join(other, 'bad.yaml'), path.join(dir, 'linked.yaml'));
    const r = await run(['data', 'validate', dir, '--format', 'json']);
    assert.equal(r.exitCode, 1, r.stdout + r.stderr);
    const rep = JSON.parse(r.stdout);
    assert.deepEqual(rep.findings.map((f) => f.rule), ['DATA-SCHEMA']);
    assert.match(rep.findings[0].location.file, /linked\.yaml$/);
    assert.match(rep.findings[0].message, /symbolic link; not read/i);
    // a directory holding only the link: findings, not the J1-20 "nothing to validate" error
    fs.rmSync(path.join(dir, 'good-compliance-rules.yaml'));
    const only = await run(['data', 'validate', dir, '--format', 'json']);
    assert.equal(only.exitCode, 1, only.stderr);
    assert.deepEqual(JSON.parse(only.stdout).findings.map((f) => f.rule), ['DATA-SCHEMA']);
    // an explicit file argument that is a link keeps J1-12 behaviour (followed, validated)
    const explicit = await run(['data', 'validate', path.join(dir, 'linked.yaml'), '--format', 'json']);
    assert.deepEqual(rulesOf(explicit), ['DATA-SOURCES-MISSING']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(other, { recursive: true, force: true });
  }
});

test('J2-5: a symlinked rule file in engine data -> data validate exit 1, check exit 2 naming the file', async () => {
  const root = tempEngine();
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-target-'));
  try {
    fs.copyFileSync(fixture('data/good-compliance-rules.yaml'), path.join(other, 'rules.yaml'));
    fs.symlinkSync(path.join(other, 'rules.yaml'), path.join(root, 'data', 'compliance', 'tx.yaml'));
    const v = await run(['data', 'validate', '--format', 'json'], { RE_ENGINE_ROOT: root });
    assert.equal(v.exitCode, 1, v.stderr);
    const f = JSON.parse(v.stdout).findings;
    assert.deepEqual(f.map((x) => [x.rule, x.severity, x.location.root, x.location.file]), [['DATA-SCHEMA', 'blocker', 'engine', 'data/compliance/tx.yaml']]);
    const c = await run(['check', 'test/fixtures/html/minimal'], { RE_ENGINE_ROOT: root });
    assert.equal(c.exitCode, 2);
    assert.match(c.stderr, /DATA-SCHEMA in data\/compliance\/tx\.yaml/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(other, { recursive: true, force: true });
  }
});

test('J2-5: a symlinked directory under the data root -> DATA-SCHEMA, its files not read', async () => {
  const root = tempEngine();
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-target-'));
  try {
    fs.copyFileSync(fixture('data/bad-missing-sources.yaml'), path.join(other, 'bad.yaml'));
    // Step 3.2: the link sits inside data/compliance/, which now holds the repo's real compliance data.
    fs.symlinkSync(other, path.join(root, 'data', 'compliance', 'linked'));
    const v = await run(['data', 'validate', '--format', 'json'], { RE_ENGINE_ROOT: root });
    assert.equal(v.exitCode, 1, v.stderr);
    const f = JSON.parse(v.stdout).findings;
    assert.deepEqual(f.map((x) => [x.rule, x.location.file]), [['DATA-SCHEMA', 'data/compliance/linked']]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(other, { recursive: true, force: true });
  }
});

test('J2-7: future last_checked / retrieved: exactly one DATA-SEVERITY-POLICY each; one day after the UTC date still passes', async () => {
  const kn = await run(['data', 'validate', 'test/fixtures/knowledge/bad-future-last-checked.md', '--format', 'json']);
  const kf = JSON.parse(kn.stdout).findings;
  assert.deepEqual(kf.map((f) => [f.rule, f.location.field]), [['DATA-SEVERITY-POLICY', '/last_checked']]);
  const dr = await run(['data', 'validate', 'test/fixtures/data/bad-future-retrieved.yaml', '--format', 'json']);
  assert.deepEqual(JSON.parse(dr.stdout).findings.map((f) => [f.rule, f.location.field]), [['DATA-SEVERITY-POLICY', '/rules/0/sources/0/retrieved']]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-data-'));
  try {
    const good = fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8');
    const note = fs.readFileSync(fixture('knowledge/good-note.md'), 'utf8');
    const write = (name, text) => { const f = path.join(dir, name); fs.writeFileSync(f, text); return f; };
    // now = 2026-12-15T12:00Z: 2026-12-16 is allowed, 2026-12-17 is not.
    for (const [day, ok] of [['2026-12-16', true], ['2026-12-17', false]]) {
      const every = write(`rules-${day}.yaml`, good.replaceAll('retrieved: 2026-12-01', `retrieved: ${day}`));
      const meta = write(`meta-${day}.yaml`, good.replace('retrieved: 2026-12-01', `retrieved: ${day}`));
      const kno = write(`note-${day}.md`, note.replace('last_checked: 2026-12-01', `last_checked: ${day}`).replace('retrieved: 2026-12-01', `retrieved: ${day}`));
      for (const f of [every, meta, kno]) {
        const r = await run(['data', 'validate', f, '--format', 'json']);
        assert.equal(r.exitCode, ok ? 0 : 1, `${path.basename(f)}: ${r.stdout}`);
        if (!ok) assert.deepEqual([...new Set(JSON.parse(r.stdout).findings.map((x) => x.rule))], ['DATA-SEVERITY-POLICY']);
      }
      if (!ok) {
        // every rule's source and the meta source are future: one finding per scope (meta + 3 rules)
        const r = await run(['data', 'validate', every, '--format', 'json']);
        assert.deepEqual(JSON.parse(r.stdout).findings.map((x) => x.location.field),
          ['/meta/sources/0/retrieved', '/rules/0/sources/0/retrieved', '/rules/1/sources/0/retrieved', '/rules/2/sources/0/retrieved']);
        const k = await run(['data', 'validate', kno, '--format', 'json']);
        assert.equal(JSON.parse(k.stdout).findings.length, 1, 'one finding per note');
      }
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J2-8: unknown keys under applies_to (confidence, last_verified, verify_note, sources) are DATA-SCHEMA', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-keys-'));
  const PROVENANCE = ['DATA-CONFIDENCE-INVALID', 'DATA-LAST-VERIFIED-MISSING', 'DATA-VERIFY-NOTE-MISSING', 'DATA-SOURCES-MISSING'];
  const good = fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8');
  const extra = { confidence: 'primary', last_verified: '2026-12-01', verify_note: 'x', sources: '[]' };
  const withKeys = (keys) => good.replace('    category: compliance\n', `    category: compliance\n    applies_to:\n${keys.map((k) => `      ${k}: ${extra[k]}\n`).join('')}`);
  try {
    for (const k of Object.keys(extra)) {
      const f = path.join(dir, `${k}.yaml`);
      fs.writeFileSync(f, withKeys([k]));
      const r = await run(['data', 'validate', f, '--format', 'json']);
      assert.equal(r.exitCode, 1, k);
      const found = JSON.parse(r.stdout).findings;
      assert.deepEqual(found.map((x) => [x.rule, x.location.field]), [['DATA-SCHEMA', `/rules/0/applies_to/${k}`]], k);
    }
    const all = path.join(dir, 'all.yaml');
    fs.writeFileSync(all, withKeys(Object.keys(extra)));
    const r = await run(['data', 'validate', all, '--format', 'json']);
    const rules = JSON.parse(r.stdout).findings.map((x) => x.rule);
    assert.deepEqual(rules, ['DATA-SCHEMA'], 'one finding for the rule scope (C10), and it is DATA-SCHEMA');
    for (const id of PROVENANCE) assert.ok(!rules.includes(id), id);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J3-2: file-level DATA-SCHEMA findings carry specific fixes; a future last_checked carries the DATA-SEVERITY-POLICY text', async () => {
  const { mock } = await import('node:test');
  const { MAX_TEXT_BYTES } = await import('../src/io/walk.js');
  const meta = loadCoreRules(REPO_ROOT);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-data-'));
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-target-'));
  try {
    const good = fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8');
    fs.writeFileSync(path.join(other, 'target.yaml'), good);
    fs.symlinkSync(path.join(other, 'target.yaml'), path.join(dir, 'linked.yaml'));
    fs.writeFileSync(path.join(dir, 'big.yaml'), `${good}#${'x'.repeat(MAX_TEXT_BYTES)}\n`);
    const swapped = path.join(dir, 'swapped.yaml');
    fs.writeFileSync(swapped, good);
    // `swapped.yaml` is replaced by a non-regular file between discovery and reading: the read sees a
    // stat that is neither a file nor a directory (as for a FIFO), and the loader reports `read:not-file`.
    const ds = loadData([dir], { engineRoot: REPO_ROOT, cwd: REPO_ROOT, now: new Date(ENV.RE_ENGINE_NOW), meta });
    const realStat = fs.statSync;
    let calls = 0;
    const fakeStat = { isSymbolicLink: () => false, isFile: () => false, isDirectory: () => false, size: 0 };
    const m = mock.method(fs, 'statSync', function stat(p, ...rest) {
      if (p === swapped && (calls += 1) > 1) return fakeStat; // call 1: discovery (real); call 2: the read
      return realStat.call(this, p, ...rest);
    });
    let ds2;
    try {
      ds2 = loadData([swapped], { engineRoot: REPO_ROOT, cwd: REPO_ROOT, now: new Date(ENV.RE_ENGINE_NOW), meta });
    } finally { m.mock.restore(); }
    const byFile = (d, name) => d.issues.find((f) => f.rule === 'DATA-SCHEMA' && f.location.file.endsWith(name));
    assert.equal(byFile(ds, 'linked.yaml').fix, 'Replace the link with a regular file inside the directory, or pass the target as an explicit file argument');
    assert.equal(byFile(ds, 'big.yaml').fix, 'Split the file or shrink it below 5 MB');
    assert.equal(byFile(ds2, 'swapped.yaml').fix, 'Replace it with a regular file');
    assert.match(byFile(ds2, 'swapped.yaml').message, /Not a regular file/);
    assert.match(meta.get('DATA-SCHEMA').description, /a file found in a walked data or knowledge tree is a symbolic link, not a regular file, or larger than 5 MB/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(other, { recursive: true, force: true });
  }
  const kn = await run(['data', 'validate', 'test/fixtures/knowledge/bad-future-last-checked.md', '--format', 'json']);
  const f = JSON.parse(kn.stdout).findings.find((x) => x.rule === 'DATA-SEVERITY-POLICY');
  assert.equal(f.location.field, '/last_checked');
  assert.match(f.fix, /or correct a future date to the day the sources were checked\.$/);
  const rule = meta.get('DATA-SEVERITY-POLICY');
  assert.equal(f.fix, rule.fix);
  assert.match(rule.description, /^A rule, meta envelope or knowledge note breaks the provenance policy/);
  assert.match(rule.description, /a `last_verified`, `last_checked` or `sources\[\]\.retrieved` date in the future/);
});
