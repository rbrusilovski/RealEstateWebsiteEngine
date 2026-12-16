// J4-3: a document with too many schema errors to list (zod overflows V8's stack on one element with
// ~125 000+ issues) gives one schema blocker at the file's root, never an internal error.
// Fixtures are generated at test time in temp dirs, not committed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const HARBOR = fixture('clients/harbor-solo-tx');
const MINIMAL = 'test/fixtures/html/minimal';
const LICENSES = [
  '    licenses:',
  '      - state: TX',
  '        type: sales_agent',
  '        number: "0999142"',
  '        fixture: true',
].join('\n');

/** Harbor copy whose people[0].licenses is a flow list of `n` zeros. */
function harborWithLicenses(n) {
  const site = copyFixture(HARBOR);
  const f = path.join(site, 'intake.yaml');
  const text = fs.readFileSync(f, 'utf8');
  assert.equal(text.split(LICENSES).length, 2, 'fixture changed: people[0].licenses block not found');
  fs.writeFileSync(f, text.replace(LICENSES, `    licenses: [${Array.from({ length: n }, () => '0').join(', ')}]`));
  return site;
}

const MLS_NAMES = '  names: [Gulf Shore MLS (fictional)]';

/** Replace mls.names in a site copy's intake.yaml with a flow list of `n` valid strings. */
function withManyMlsNames(site, n) {
  const f = path.join(site, 'intake.yaml');
  const text = fs.readFileSync(f, 'utf8');
  assert.equal(text.split(MLS_NAMES).length, 2, 'fixture changed: mls.names line not found');
  fs.writeFileSync(f, text.replace(MLS_NAMES, `  names: [${Array.from({ length: n }, (_, i) => `MLS ${i}`).join(', ')}]`));
}

const intakeSchema = (rep) => rep.findings.filter((x) => x.rule === 'INTAKE-SCHEMA');

function assertOneRootIntakeBlocker(rep) {
  const fs_ = intakeSchema(rep);
  assert.equal(fs_.length, 1, JSON.stringify(fs_.slice(0, 3).map((x) => x.message)));
  const [f] = fs_;
  assert.equal(f.location.file, 'intake.yaml');
  assert.equal(f.status, 'open');
  assert.equal(f.severity, 'blocker');
  assert.match(f.message, /Too many schema errors to list; validation stopped; the longest list is people\.0\.licenses with 140000 items/);
  assert.ok(!f.message.includes('Fix that list first'), f.message);
  return f;
}

test('J4-3 (a): intake.yaml with 140 000 invalid licenses -> intake validate exit 1, one open INTAKE-SCHEMA naming people.0.licenses', async () => {
  const site = harborWithLicenses(140000);
  try {
    const r = await main(['intake', 'validate', 'intake.yaml', '--format', 'json'], { env: ENV, cwd: site });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 1, r.stderr);
    const rep = JSON.parse(r.stdout);
    assertOneRootIntakeBlocker(rep);
    assert.equal(rep.result.status, 'fail');
  } finally { removeCopy(site); }
});

test('J4-3 (b, c): the same site through check --site -> exit 1, fail, finding open; a suppression of it is SUPPRESSION-NOT-ALLOWED', async () => {
  const site = harborWithLicenses(140000);
  try {
    const r = await main(['check', MINIMAL, '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 1, r.stderr);
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.result.status, 'fail');
    assertOneRootIntakeBlocker(rep);

    fs.writeFileSync(path.join(site, 'suppressions.yaml'), [
      'schema_version: 1', 'fixture: true', 'suppressions:',
      '  - rule: INTAKE-SCHEMA',
      '    target: { file: intake.yaml }',
      '    justification: Brief signature move, the template repeats this on purpose across these pages.',
      '    brief_ref: signature_move', '    added_by: Fixture Operator', '    date: 2026-12-15', '',
    ].join('\n'));
    const r2 = await main(['check', MINIMAL, '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.doesNotMatch(r2.stderr, /internal error/);
    assert.equal(r2.exitCode, 1, r2.stderr);
    const rep2 = JSON.parse(r2.stdout);
    assert.equal(rep2.result.status, 'fail');
    assertOneRootIntakeBlocker(rep2);
    const na = rep2.findings.filter((x) => x.rule === 'SUPPRESSION-NOT-ALLOWED');
    assert.equal(na.length, 1);
    assert.equal(na[0].location.file, 'suppressions.yaml');
    assert.equal(rep2.findings.filter((x) => x.status === 'suppressed').length, 0);
  } finally { removeCopy(site); }
});

test('J4-3 (d): a rules file whose first rule has 60 000 invalid sources -> data validate exit 1, one DATA-SCHEMA naming rules.0.sources', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-bounded-'));
  try {
    const text = fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8');
    const lines = text.split('\n');
    // Replace the first rule's `sources:` list (the block after the first `    sources:` line).
    const start = lines.indexOf('    sources:');
    assert.ok(start > lines.indexOf('rules:'), 'fixture changed: no rule sources');
    let end = start + 1;
    while (end < lines.length && /^ {6}/.test(lines[end])) end += 1;
    const many = Array.from({ length: 60000 }, (_, i) => `{t: ${i}}`).join(', ');
    lines.splice(start, end - start, `    sources: [${many}]`);
    const file = path.join(dir, 'r.yaml');
    fs.writeFileSync(file, lines.join('\n'));
    const r = await main(['data', 'validate', file, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 1, r.stderr);
    const rep = JSON.parse(r.stdout);
    const ds = rep.findings.filter((x) => x.rule === 'DATA-SCHEMA' && x.location.file.endsWith('r.yaml'));
    assert.equal(ds.length, 1, JSON.stringify(ds.slice(0, 3).map((x) => x.message)));
    assert.equal(ds[0].status, 'open');
    assert.match(ds[0].message, /Too many schema errors to list; validation stopped; the longest list is rules\.0\.sources with 60000 items/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J5-1 (f): a long valid list beside the bad one -> the hint names it only as a lead, never "Fix that list first"', async () => {
  const valid = copyFixture(HARBOR);
  const bad = harborWithLicenses(140000);
  try {
    // Without the bad licenses, 200 000 mls.names pass: the list the hint names is valid.
    withManyMlsNames(valid, 200000);
    const r0 = await main(['intake', 'validate', 'intake.yaml', '--format', 'json'], { env: ENV, cwd: valid });
    assert.doesNotMatch(r0.stderr, /internal error/);
    assert.equal(r0.exitCode, 0, r0.stderr);
    assert.equal(JSON.parse(r0.stdout).result.status, 'pass');

    withManyMlsNames(bad, 200000);
    const r = await main(['intake', 'validate', 'intake.yaml', '--format', 'json'], { env: ENV, cwd: bad });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 1, r.stderr);
    const rep = JSON.parse(r.stdout);
    assert.equal(rep.result.status, 'fail');
    const fs_ = intakeSchema(rep);
    assert.equal(fs_.length, 1, JSON.stringify(fs_.slice(0, 3).map((x) => x.message)));
    const [f] = fs_;
    assert.equal(f.location.file, 'intake.yaml');
    assert.equal(f.status, 'open');
    assert.equal(f.severity, 'blocker');
    assert.ok(!f.message.includes('Fix that list first'), f.message);
    assert.ok(f.message.includes('it may be another list'), f.message);
  } finally { removeCopy(valid); removeCopy(bad); }
});

// Phase 2 Step 2.6: every rule that can carry the overflow issue says what to do when validation stopped.
const OVERFLOW_FIX = 'Correct the field named in the message; if validation stopped, find the list with very many invalid items.';
const KNOWLEDGE_FIX = 'Add frontmatter with title, sources, last_checked, confidence and verify_note, or correct the field named in the message; if validation stopped, find the list with very many invalid items.';

test('Step 2.6: the md report for the overflow case (140 000 invalid licenses beside 200 000 valid mls.names) shows the reworded INTAKE-SCHEMA Fix line', async () => {
  const site = harborWithLicenses(140000);
  try {
    withManyMlsNames(site, 200000);
    const r = await main(['intake', 'validate', 'intake.yaml'], { env: ENV, cwd: site });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 1, r.stderr);
    const lines = r.stdout.split('\n');
    const at = lines.findIndex((l) => l.startsWith('- `INTAKE-SCHEMA` intake.yaml') && l.includes('Too many schema errors to list; validation stopped'));
    assert.ok(at >= 0, r.stdout.slice(0, 2000));
    assert.equal(lines.filter((l) => l.startsWith('- `INTAKE-SCHEMA`')).length, 1);
    assert.ok(lines[at + 1].startsWith(`  Fix: ${OVERFLOW_FIX} · id \`INTAKE-SCHEMA#`), lines[at + 1]);
  } finally { removeCopy(site); }
});

test('Step 2.6: CONTENT-, INTAKE-, BRIEF- and DATA-SCHEMA carry the overflow fix; KNOWLEDGE-FRONTMATTER is reworded (its overflow stays KNOWLEDGE-FRONTMATTER)', async () => {
  const { loadCoreRules } = await import('../src/data/load-data.js');
  const rules = loadCoreRules(REPO_ROOT);
  for (const id of ['CONTENT-SCHEMA', 'INTAKE-SCHEMA', 'BRIEF-SCHEMA', 'DATA-SCHEMA']) assert.equal(rules.get(id).fix, OVERFLOW_FIX, id);
  assert.equal(rules.get('KNOWLEDGE-FRONTMATTER').fix, KNOWLEDGE_FIX);
  // The knowledge case: a frontmatter schema issue at the root (where the overflow issue sits) maps to
  // KNOWLEDGE-FRONTMATTER, whose Markdown Fix line now covers a stopped validation too.
  const { issueRuleId } = await import('../src/data/load-data.js');
  assert.equal(issueRuleId({ code: 'custom', path: [], message: 'Too many schema errors to list; validation stopped' }, 'KNOWLEDGE-FRONTMATTER'), 'KNOWLEDGE-FRONTMATTER');
  const r = await main(['data', 'validate', 'test/fixtures/knowledge/bad-no-frontmatter.md'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(r.exitCode, 1);
  // The Markdown reporter escapes `_` in Fix text.
  assert.ok(r.stdout.includes(`  Fix: ${KNOWLEDGE_FIX.replace(/_/g, '\\_')} · id \`KNOWLEDGE-FRONTMATTER#`), r.stdout);
});
