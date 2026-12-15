import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeFinding, fingerprint, normalizeLocation, compareFindings, finalizeFindings, findingSchema, MAX_MESSAGE,
} from '../src/model/finding.js';

const rule = {
  id: 'HTML-ONE-H1', severity: 'blocker', category: 'seo', check: 'core.html-basics', confidence: 'engine', non_suppressible: false,
  fix: 'Keep a single h1.', sources: [{ title: 'Roadmap', ref: 'docs/research/roadmap.md#1.4', evidence_label: 'E', locator: 'x' }],
};
const loc = { root: 'dist', file: 'about/index.html', page: '/about/', line: 12, column: 5, selector: 'h1' };

test('makeFinding copies rule metadata (K6) and normalises the location', () => {
  const f = makeFinding(rule, { message: 'Page has 2 <h1> elements; expected exactly 1.', location: loc, evidence: { count: 2 } });
  assert.equal(f.severity, 'blocker');
  assert.equal(f.category, 'seo');
  assert.equal(f.check, 'core.html-basics');
  assert.equal(f.fix, 'Keep a single h1.');
  assert.equal(f.status, 'open');
  assert.deepEqual(f.sources, [{ title: 'Roadmap', ref: 'docs/research/roadmap.md#1.4', evidence_label: 'E' }]);
  assert.deepEqual(f.location, { root: 'dist', file: 'about/index.html', page: '/about/', line: 12, column: 5, selector: 'h1', field: null, excerpt: null });
  assert.match(f.id, /^HTML-ONE-H1#[0-9a-f]{10}$/);
  assert.equal(findingSchema.safeParse(f).success, true);
  assert.equal(makeFinding(rule, { message: 'm', fix: 'custom' }).fix, 'custom');
  assert.equal(makeFinding({ ...rule, fix: undefined }, { message: 'm' }).fix, null);
});

test('fingerprint excludes line and column; key distinguishes (C23)', () => {
  const a = makeFinding(rule, { message: 'x', location: loc });
  const b = makeFinding(rule, { message: 'y', location: { ...loc, line: 99, column: 1 } });
  assert.equal(a.id, b.id);
  const k1 = makeFinding(rule, { message: 'x', location: loc, key: 'h1:0' });
  const k2 = makeFinding(rule, { message: 'x', location: loc, key: 'h1:1' });
  assert.notEqual(k1.id, k2.id);
  assert.equal(makeFinding(rule, { message: 'x', location: loc, key: 'h1:0' }).id, k1.id, 'stable across runs');
  assert.equal(fingerprint('A-B', normalizeLocation({ root: 'site' })), fingerprint('A-B', normalizeLocation({ root: 'site' })));
  assert.notEqual(fingerprint('A-B', normalizeLocation({ root: 'site' })), fingerprint('A-B', normalizeLocation({ root: 'dist' })));
});

test('message, excerpt and evidence are bounded', () => {
  const f = makeFinding(rule, { message: 'x'.repeat(900), location: { ...loc, excerpt: `<h1>\n  ${'y'.repeat(200)}` }, evidence: { big: 'z'.repeat(3000) } });
  assert.equal(f.message.length, MAX_MESSAGE);
  assert.equal(f.location.excerpt.length, 80);
  assert.ok(f.location.excerpt.startsWith('<h1> y'));
  assert.equal(f.evidence.truncated, true);
  assert.deepEqual(makeFinding(rule, { message: 'a', evidence: 3 }).evidence, { value: 3 });
  assert.equal(makeFinding(rule, { message: 'line one\n  line two' }).message, 'line one line two');
});

test('normalizeLocation defaults', () => {
  assert.deepEqual(normalizeLocation(), { root: 'input', file: null, page: null, line: null, column: null, selector: null, field: null, excerpt: null });
  assert.equal(normalizeLocation({ root: 'site', line: 0, column: 1.5, file: '' }).line, null);
});

test('ordering: severity, rule, file, line, column, id', () => {
  const mk = (r, sev, file, line) => makeFinding({ ...rule, id: r, severity: sev }, { message: 'm', location: { root: 'dist', file, line } });
  const list = [mk('B-RULE', 'warn', 'a', 1), mk('A-RULE', 'info', 'a', 1), mk('Z-RULE', 'blocker', 'b', 2), mk('Z-RULE', 'blocker', 'b', 1), mk('A-RULE', 'blocker', 'z', 1), mk('C-RULE', 'confirm', 'a', 1)];
  const sorted = [...list].sort(compareFindings).map((f) => `${f.severity}:${f.rule}:${f.location.file}:${f.location.line}`);
  assert.deepEqual(sorted, ['blocker:A-RULE:z:1', 'blocker:Z-RULE:b:1', 'blocker:Z-RULE:b:2', 'confirm:C-RULE:a:1', 'warn:B-RULE:a:1', 'info:A-RULE:a:1']);
});

test('finalizeFindings suffixes colliding ids deterministically', () => {
  const a = makeFinding(rule, { message: 'one', location: { ...loc, line: 1 } });
  const b = makeFinding(rule, { message: 'two', location: { ...loc, line: 2 } });
  const c = makeFinding(rule, { message: 'three', location: { ...loc, line: 3 } });
  const out = finalizeFindings([c, a, b]);
  assert.deepEqual(out.map((f) => f.location.line), [1, 2, 3]);
  assert.equal(out[1].id, `${out[0].id}-2`);
  assert.equal(out[2].id, `${out[0].id}-3`);
  assert.equal(findingSchema.safeParse(out[2]).success, true);
});

test('J1-10: finalizeFindings is idempotent (existing ids kept)', async () => {
  const { finalizeFindings, makeFinding } = await import('../src/model/finding.js');
  const rule = { id: 'X-RULE', severity: 'warn', category: 'quality', check: 'core.x', confidence: 'engine', non_suppressible: false };
  const a = makeFinding(rule, { message: 'a', location: { file: 'f', line: 1 } });
  const b = makeFinding(rule, { message: 'b', location: { file: 'f', line: 2 } });
  const once = finalizeFindings([b, a]).map((f) => f.id);
  assert.equal(once[1], `${once[0]}-2`);
  const c = makeFinding({ ...rule, id: 'A-RULE' }, { message: 'c' });
  const twice = finalizeFindings([a, c, b]);
  assert.deepEqual(twice.filter((f) => f.rule === 'X-RULE').map((f) => f.id), once);
});

test('J1-25: truncation never leaves a lone surrogate (498 a + two emoji, and excerpts)', () => {
  const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
  for (let pad = 495; pad <= 500; pad += 1) {
    const f = makeFinding(rule, { message: `${'a'.repeat(pad)}😀😀` });
    assert.doesNotMatch(f.message, LONE, `pad ${pad}`);
    assert.ok(f.message.length <= MAX_MESSAGE);
    assert.ok(findingSchema.safeParse(f).success);
  }
  const f = makeFinding(rule, { message: `${'a'.repeat(498)}😀😀` });
  assert.equal(f.message, `${'a'.repeat(498)}…`);
  const ex = makeFinding(rule, { message: 'm', location: { ...loc, excerpt: `${'b'.repeat(78)}😀😀` } });
  assert.doesNotMatch(ex.location.excerpt, LONE);
  assert.equal(ex.location.excerpt, `${'b'.repeat(78)}…`);
});
