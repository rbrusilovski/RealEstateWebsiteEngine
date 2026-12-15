import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDataSchemas } from '../src/data/index.js';
import { DATA_KINDS, DATA_KIND_NAMES } from '../src/data/kinds.js';
import { REF_RE, refFile } from '../src/data/source.js';
import * as kinds from '../src/data/kinds.js';
import { issuePath } from '../src/primitives.js';

const D = createDataSchemas();
const P = { title: 'WCAG 2.2 SC 3.1.1', url: 'https://www.w3.org/TR/WCAG22/#language-of-page', evidence_label: 'P', retrieved: '2026-12-15' };
const E = { title: 'Niche research', ref: 'docs/research/niche.md#2.2', evidence_label: 'E' };
const meta = (over = {}) => ({ id: 'core-rules', title: 'Engine core rules', kind: 'rules', domain: 'engine', version: 1, last_verified: '2026-12-15', confidence: 'engine', sources: [E], verify_note: 'Re-read the roadmap section.', ...over });
const rule = (over = {}) => ({ id: 'HTML-LANG', description: 'html element needs a lang', category: 'a11y', check: 'core.html-basics', severity: 'blocker', ...over });
const paths = (s, v) => s.safeParse(v).error.issues.map(issuePath).sort();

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
  const r = D.parseDataFile({ meta: meta({ kind: 'term-list' }) });
  assert.deepEqual(r.error.issues.map(issuePath), ['meta.kind']);
  assert.equal(D.parseDataFile('nope').success, false);
  assert.equal(D.parseDataFile(null).success, false);
  assert.deepEqual(Object.keys(D.byKind), ['rules']);
});

test('kinds map is static and frozen; no registerDataKind export (C2)', () => {
  assert.deepEqual(DATA_KIND_NAMES, ['rules']);
  assert.ok(Object.isFrozen(DATA_KINDS));
  assert.throws(() => { DATA_KINDS.extra = {}; }, TypeError);
  assert.equal('registerDataKind' in kinds, false);
});
