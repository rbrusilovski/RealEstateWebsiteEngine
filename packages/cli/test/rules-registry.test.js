import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRuleRegistry, effectiveRule, appliesTo, ENGINE_PRODUCERS } from '../src/rules/registry.js';
import { loadCoreRules } from '../src/data/load-data.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';

// Every rule id of plan 6.6, with severity and suppressibility.
const PLAN_RULES = {
  'HTML-PARSE': ['blocker', false], 'HTML-PARSE-ERROR': ['warn', true], 'HTML-LANG': ['blocker', false],
  'HTML-ONE-H1': ['blocker', true], 'DIST-EMPTY': ['blocker', false], 'DIST-SKIPPED-FILE': ['warn', false],
  'CHECK-SKIPPED': ['info', false], 'CHECK-CRASHED': ['blocker', false], 'BROWSER-SKIPPED': ['blocker', false],
  'BROWSER-UNAVAILABLE': ['blocker', false], 'CONTENT-SCHEMA': ['blocker', false], 'CONTENT-LAYOUT': ['warn', false],
  'CONTENT-LAYOUT-SITE-MISSING': ['blocker', false], 'CONTENT-REF': ['blocker', false],
  'CONTENT-IMAGE-MISSING': ['blocker', false], 'CONTENT-PATH-ESCAPE': ['blocker', false],
  'CONTENT-FILE-TOO-LARGE': ['blocker', false], // J1-13
  'CONTENT-TODO-DRAFT': ['warn', false], 'CONTENT-TODO': ['blocker', false], 'INTAKE-SCHEMA': ['blocker', false],
  'BRIEF-SCHEMA': ['blocker', false], 'BRIEF-UNAPPROVED': ['warn', false], 'BRIEF-UNAPPROVED-CHECK': ['blocker', false],
  'BRIEF-NOT-HUMAN-APPROVED': ['warn', false], 'FIXTURE-CONTENT': ['blocker', false],
  'RELEASE-DATA-STALE': ['blocker', false], 'DATA-YAML-PARSE': ['blocker', false], 'DATA-SCHEMA': ['blocker', false],
  'DATA-SOURCES-MISSING': ['blocker', false], 'DATA-LAST-VERIFIED-MISSING': ['blocker', false],
  'DATA-VERIFY-NOTE-MISSING': ['blocker', false], 'DATA-CONFIDENCE-INVALID': ['blocker', false],
  'DATA-SEVERITY-POLICY': ['blocker', false], 'DATA-DUPLICATE-ID': ['blocker', false],
  'DATA-UNKNOWN-REF': ['blocker', false], 'KNOWLEDGE-FRONTMATTER': ['blocker', false], 'DATA-STALE': ['warn', false],
  'SUPPRESSION-INVALID': ['blocker', false], 'SUPPRESSION-NOT-ALLOWED': ['warn', false],
  'SUPPRESSION-UNUSED': ['info', false], 'ACK-UNUSED': ['info', false],
  'REPORT-TRUNCATED': ['warn', false], // J3-1
};

test('core-rules.yaml defines exactly the plan 6.6 rule ids with their severities', () => {
  const reg = loadCoreRules(REPO_ROOT);
  assert.deepEqual(reg.all().map((r) => r.id).sort(), Object.keys(PLAN_RULES).sort());
  for (const [id, [severity, suppressible]] of Object.entries(PLAN_RULES)) {
    const r = reg.get(id);
    assert.equal(r.severity, severity, id);
    assert.equal(r.non_suppressible, !suppressible, id);
    assert.equal(r.last_verified, '2026-12-15', id);
    assert.equal(r.domain, 'engine');
    assert.ok(r.sources.length > 0 && r.verify_note && r.confidence, id);
  }
  assert.equal(reg.get('HTML-LANG').confidence, 'primary');
  assert.ok(reg.get('HTML-LANG').sources.some((s) => s.evidence_label === 'P' && /WCAG/.test(s.title)));
  assert.ok(reg.get('HTML-PARSE').sources.some((s) => s.evidence_label === 'P' && /WHATWG/.test(s.title)));
  assert.match(reg.get('HTML-PARSE-ERROR').description, /tokenizer-level parse errors/i);
  for (const r of reg.all()) {
    if (r.check.startsWith('engine.')) assert.ok(ENGINE_PRODUCERS.includes(r.check), r.id);
    for (const s of r.sources) if (s.ref) assert.ok(fs.existsSync(path.join(REPO_ROOT, s.ref.split('#')[0])), s.ref);
  }
});

test('effective rules inherit provenance from meta outside compliance only', () => {
  const meta = { id: 'm', domain: 'engine', confidence: 'engine', sources: [{ title: 't', ref: 'x', evidence_label: 'E' }], last_verified: '2026-01-01', verify_note: 'note note note' };
  const r = effectiveRule({ id: 'A-B', severity: 'warn' }, meta, 'f.yaml');
  assert.equal(r.confidence, 'engine');
  assert.equal(r.last_verified, '2026-01-01');
  assert.equal(r.file, 'f.yaml');
  const own = effectiveRule({ id: 'A-B', confidence: 'primary' }, meta, 'f.yaml');
  assert.equal(own.confidence, 'primary');
  const c = effectiveRule({ id: 'A-B' }, { ...meta, domain: 'compliance' }, 'f.yaml');
  assert.equal(c.confidence, undefined);
});

test('registry get/has/all, first definition wins, rules are frozen', () => {
  const reg = createRuleRegistry([{ id: 'A-ONE', n: 1 }, { id: 'B-TWO' }, { id: 'A-ONE', n: 2 }]);
  assert.equal(reg.get('A-ONE').n, 1);
  assert.ok(reg.has('B-TWO'));
  assert.ok(!reg.has('C-THREE'));
  assert.equal(reg.all().length, 2);
  assert.throws(() => { reg.get('A-ONE').n = 3; }, TypeError);
});

test('appliesTo filters by segment and state', () => {
  assert.ok(appliesTo({}, { segment: 'solo', states: ['TX'] }));
  const r = { applies_to: { segments: ['team'], states: ['TX', 'CA'] } };
  assert.ok(appliesTo(r, { segment: 'team', states: ['TX'] }));
  assert.ok(!appliesTo(r, { segment: 'solo', states: ['TX'] }));
  assert.ok(!appliesTo(r, { segment: 'team', states: ['NY'] }));
  assert.ok(appliesTo({ applies_to: { states: ['*'] } }, { states: ['NY'] }));
  assert.ok(appliesTo(r, {}));
});
