import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDataSchemas } from '../src/data/index.js';
import { DATA_KINDS, DATA_KIND_NAMES } from '../src/data/kinds.js';
import { REF_RE, refFile } from '../src/data/source.js';
import * as kinds from '../src/data/kinds.js';
import { MLS_PROFILE_FIELDS } from '../src/data/kinds.js';
import { issuePath } from '../src/primitives.js';

const D = createDataSchemas();
const P = { title: 'WCAG 2.2 SC 3.1.1', url: 'https://www.w3.org/TR/WCAG22/#language-of-page', evidence_label: 'P', retrieved: '2026-12-15' };
const E = { title: 'Niche research', ref: 'docs/research/niche.md#2.2', evidence_label: 'E' };
const meta = (over = {}) => ({ id: 'core-rules', title: 'Engine core rules', kind: 'rules', domain: 'engine', version: 1, last_verified: '2026-12-15', confidence: 'engine', sources: [E], verify_note: 'Re-read the roadmap section.', ...over });
const rule = (over = {}) => ({ id: 'HTML-LANG', description: 'html element needs a lang', category: 'a11y', check: 'core.html-basics', severity: 'blocker', ...over });
const paths = (s, v) => s.safeParse(v).error.issues.map(issuePath).sort();
const URL_P = { title: 'Texas Real Estate Commission', url: 'https://www.trec.texas.gov/', evidence_label: 'P', retrieved: '2026-12-15' };
const cmeta = (over = {}) => meta({ id: 'state-tx', domain: 'compliance', confidence: 'primary', sources: [URL_P], ...over });
const stateHeader = (over = {}) => ({ code: 'TX', name: 'Texas', regulator: 'Texas Real Estate Commission', supported: true, ...over });
const mlsHeader = (over = {}) => ({
  listing_firm_attribution: { required: true, size_rule: 'Not smaller than the median listing type' },
  mls_icon_url: 'https://mls.example.test/icon.png', copyright_notice: 'Copyright Fixture MLS', disclaimer_text: null,
  refresh_hours: 12, last_updated_display: true, sold_display_allowed: true, sold_display_years: 3,
  confidential_fields: ['showing_instructions'], compensation_display: false, avm_opt_out_supported: true,
  comments_opt_out_supported: true, example: true, label: 'Fixture MLS (example only)', ...over,
});
const category = (over = {}) => ({ id: 'occupants', label: 'Preferred occupants', reason: 'Describe the property, not the people.', alternatives: ['describe the rooms'], terms: ['ideal for'], guards: ['family room'], ...over });
const termList = (over = {}) => ({ meta: cmeta({ id: 'terms', kind: 'term-list' }), not_exhaustive: true, reviewed_by: 'TODO: human review pending', categories: [category()], ...over });

test('source: url or ref, retrieved with url, evidence label', () => {
  assert.equal(D.source.safeParse(P).success, true);
  assert.equal(D.source.safeParse(E).success, true);
  assert.deepEqual(paths(D.source, { title: 'x', evidence_label: 'P' }), ['url']);
  assert.deepEqual(paths(D.source, { title: 'x', url: 'https://a.test', evidence_label: 'P' }), ['retrieved']);
  assert.deepEqual(paths(D.source, { ...P, evidence_label: 'X' }), ['evidence_label']);
  assert.deepEqual(paths(D.source, { ...P, url: 'http://insecure.test' }), ['url']);
  assert.equal(D.source.safeParse({ ...P, locator: 'para 2' }).success, true);
});

test('ref format: relative POSIX, no .. segment (C4)', () => {
  for (const ok of ['docs/research/niche.md#2.2', 'docs/research/roadmap.md', 'a/b.c-d_e/f.md#x', 'a..b.md']) assert.match(ok, REF_RE, ok);
  for (const bad of ['/etc/passwd', '../x.md', 'docs/../x.md', 'docs/..', 'a\\b.md', 'https://x.test', 'docs//x.md', '']) assert.doesNotMatch(bad, REF_RE, bad);
  assert.equal(refFile('docs/a.md#x.y'), 'docs/a.md');
  assert.equal(refFile('docs/a.md'), 'docs/a.md');
});

test('rule: required fields, enums, defaults', () => {
  const r = D.rule.parse(rule());
  assert.equal(r.non_suppressible, false);
  assert.deepEqual(paths(D.rule, { ...rule(), description: 'short' }), ['description']);
  assert.deepEqual(paths(D.rule, rule({ category: 'legal' })), ['category']);
  assert.deepEqual(paths(D.rule, rule({ severity: 'error' })), ['severity']);
  assert.deepEqual(paths(D.rule, rule({ check: 'Core' })), ['check']);
  assert.deepEqual(paths(D.rule, rule({ confidence: 'certain' })), ['confidence']);
  assert.deepEqual(paths(D.rule, rule({ sources: [] })), ['sources']);
  assert.deepEqual(paths(D.rule, rule({ unknown: 1 })), ['']);
  assert.equal(D.rule.safeParse(rule({ check: 'engine.runner', applies_to: { segments: ['team'], states: ['CA', '*'], pages: ['home'] }, params: { min: 1 }, fix: 'Add lang', knowledge: ['knowledge/a.md'] })).success, true);
  assert.deepEqual(paths(D.rule, rule({ applies_to: { states: ['ZZ'] } })), ['applies_to.states.0']);
  assert.deepEqual(paths(D.rule, rule({ knowledge: ['../x.md'] })), ['knowledge.0']);
});

test('meta envelope and kind "rules" file (C2)', () => {
  assert.equal(D.dataFile.safeParse({ meta: meta(), rules: [rule()] }).success, true);
  assert.equal(D.dataFile.safeParse({ meta: meta() }).success, true);
  assert.deepEqual(paths(D.dataFile, { meta: meta(), rules: [], extra: {} }), ['']);
  assert.deepEqual(paths(D.dataFile, { meta: meta({ kind: 'wordlist' }) }), ['meta.kind']);
  assert.deepEqual(paths(D.dataFile, { meta: meta({ version: 0 }) }), ['meta.version']);
  assert.deepEqual(paths(D.dataFile, { meta: meta({ id: 'Core Rules' }) }), ['meta.id']);
  assert.deepEqual(paths(D.dataFile, { meta: meta({ domain: 'legal' }) }), ['meta.domain']);
  assert.deepEqual(paths(D.dataFile, { meta: meta({ sources: [] }) }), ['meta.sources']);
  assert.deepEqual(paths(D.dataFile, { meta: meta({ verify_note: 'short' }) }), ['meta.verify_note']);
});

test('parseDataFile dispatches on meta.kind and rejects unknown kinds', () => {
  assert.equal(D.parseDataFile({ meta: meta(), rules: [rule()] }).success, true);
  // Step 2.1: term-list is a kind now, so the unknown-kind case uses a name that is not one.
  const r = D.parseDataFile({ meta: meta({ kind: 'wordlist' }) });
  assert.deepEqual(r.error.issues.map(issuePath), ['meta.kind']);
  assert.equal(D.parseDataFile('nope').success, false);
  assert.equal(D.parseDataFile(null).success, false);
  assert.deepEqual(Object.keys(D.byKind), ['rules', 'state-profile', 'mls-profile', 'term-list']);
  // A header of one kind is an unknown top-level key in another.
  assert.deepEqual(D.parseDataFile({ meta: meta(), state: stateHeader() }).error.issues.map(issuePath), ['']);
  assert.deepEqual(D.parseDataFile({ meta: cmeta({ kind: 'term-list' }), state: stateHeader() }).error.issues.map(issuePath).sort(), ['', 'categories', 'not_exhaustive', 'reviewed_by']);
});

test('kinds map is static and frozen; no registerDataKind export (C2)', () => {
  assert.deepEqual(DATA_KIND_NAMES, ['rules', 'state-profile', 'mls-profile', 'term-list']);
  for (const k of DATA_KIND_NAMES) assert.ok(Object.isFrozen(DATA_KINDS[k]), k);
  assert.ok(Object.isFrozen(DATA_KINDS));
  assert.throws(() => { DATA_KINDS.extra = {}; }, TypeError);
  assert.equal('registerDataKind' in kinds, false);
});

test('kind state-profile: state header, unsupported profile needs operator_warning (Step 2.1)', () => {
  const S = D.byKind['state-profile'];
  const file = (state, over = {}) => ({ meta: cmeta({ kind: 'state-profile' }), state, ...over });
  assert.equal(S.safeParse(file(stateHeader())).success, true);
  assert.equal(S.safeParse(file(stateHeader(), { rules: [rule()] })).success, true);
  assert.equal(S.safeParse(file(stateHeader({ code: '_unsupported', supported: false, operator_warning: 'Only federal rules are checked here.' }))).success, true);
  assert.deepEqual(paths(S, file(stateHeader({ code: '_unsupported', supported: false }))), ['state.operator_warning']);
  assert.deepEqual(paths(S, file(stateHeader({ code: 'ZZ' }))), ['state.code']);
  assert.deepEqual(paths(S, file(stateHeader({ supported: 'yes' }))), ['state.supported']);
  assert.deepEqual(paths(S, file(stateHeader({ extra: 1 }))), ['state']);
  const { regulator: _r, ...noRegulator } = stateHeader();
  assert.deepEqual(paths(S, file(noRegulator)), ['state.regulator']);
  assert.deepEqual(paths(S, { meta: cmeta({ kind: 'state-profile' }) }), ['state']);
  assert.equal(D.parseDataFile(file(stateHeader())).success, true);
});

test('kind mls-profile: every niche §3.2 field plus example and label is required (Step 2.1)', () => {
  const M = D.byKind['mls-profile'];
  const file = (mls) => ({ meta: cmeta({ id: 'fixture-mls', kind: 'mls-profile', confidence: 'secondary', sources: [{ ...URL_P, evidence_label: 'S' }] }), mls });
  assert.equal(M.safeParse(file(mlsHeader())).success, true);
  assert.equal(M.safeParse(file(mlsHeader({ mls_icon_url: null, copyright_notice: null, sold_display_allowed: false, sold_display_years: null, confidential_fields: [] }))).success, true);
  assert.deepEqual([...MLS_PROFILE_FIELDS].sort(), Object.keys(mlsHeader()).sort());
  for (const k of MLS_PROFILE_FIELDS) {
    const { [k]: _drop, ...rest } = mlsHeader();
    assert.deepEqual(paths(M, file(rest)), [`mls.${k}`], k);
  }
  assert.deepEqual(paths(M, file(mlsHeader({ refresh_hours: 0 }))), ['mls.refresh_hours']);
  assert.deepEqual(paths(M, file(mlsHeader({ mls_icon_url: 'http://insecure.test/i.png' }))), ['mls.mls_icon_url']);
  assert.deepEqual(paths(M, file(mlsHeader({ compensation_display: 'no' }))), ['mls.compensation_display']);
  assert.deepEqual(paths(M, file(mlsHeader({ listing_firm_attribution: { required: true, colour: 'red' } }))), ['mls.listing_firm_attribution']);
});

test('kind term-list: not_exhaustive literal true, reviewed_by, categories (Step 2.1)', () => {
  const T = D.byKind['term-list'];
  assert.equal(T.safeParse(termList()).success, true);
  assert.equal(T.safeParse(termList({ reviewed_by: { name: 'A Reviewer', date: '2026-12-15' } })).success, true);
  assert.equal(T.safeParse(termList({ categories: [category({ guards: [] })] })).success, true);
  assert.deepEqual(paths(T, termList({ not_exhaustive: false })), ['not_exhaustive']);
  const { not_exhaustive: _n, ...noFlag } = termList();
  assert.deepEqual(paths(T, noFlag), ['not_exhaustive']);
  assert.deepEqual(paths(T, termList({ reviewed_by: 'approved' })), ['reviewed_by']);
  assert.deepEqual(paths(T, termList({ reviewed_by: { name: 'A Reviewer' } })), ['reviewed_by']);
  assert.deepEqual(paths(T, termList({ categories: [] })), ['categories']);
  assert.deepEqual(paths(T, termList({ categories: [category({ alternatives: [] })] })), ['categories.0.alternatives']);
  assert.deepEqual(paths(T, termList({ categories: [category({ terms: [] })] })), ['categories.0.terms']);
  const { guards: _g, ...noGuards } = category();
  assert.deepEqual(paths(T, termList({ categories: [noGuards] })), ['categories.0.guards']);
  assert.deepEqual(paths(T, termList({ categories: [category({ id: 'Occupants' })] })), ['categories.0.id']);
  assert.deepEqual(paths(T, termList({ categories: [category(), category()] })), ['categories.1.id']);
  assert.deepEqual(paths(T, termList({ categories: [category({ reason: 'short' })] })), ['categories.0.reason']);
});
