import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSuppressionsSchema, BRIEF_REF_RE } from '../src/suppressions.js';
import { issuePath } from '../src/primitives.js';

const { file, entry } = createSuppressionsSchema();
const just = 'Brief signature move: the masthead repeats the street name as a second h1 on purpose.';
const e = (over = {}) => ({ rule: 'HTML-ONE-H1', target: { page: '/listings/**' }, justification: just, brief_ref: 'signature_move', added_by: 'Op Name', date: '2026-12-15', ...over });
const paths = (v) => entry.safeParse(v).error.issues.map(issuePath).sort();

test('file schema: structure only', () => {
  assert.equal(file.safeParse({ schema_version: 1, suppressions: [{ anything: 1 }] }).success, true);
  assert.equal(file.safeParse({ schema_version: 1, suppressions: 'yes' }).success, false);
  assert.equal(file.safeParse({ schema_version: 1, suppressions: ['x'] }).success, false);
  assert.equal(file.safeParse({ suppressions: [] }).success, false);
});

test('valid entry', () => {
  assert.equal(entry.safeParse(e()).success, true);
  assert.equal(entry.safeParse(e({ target: { finding: 'HTML-ONE-H1#3f9a1c2b7e', selector: 'header h1' }, expires: '2027-03-15' })).success, true);
});

test('justification: required, 40+ chars, not a placeholder', () => {
  const { justification, ...rest } = e();
  assert.deepEqual(paths(rest), ['justification']);
  assert.deepEqual(paths(e({ justification: 'too short' })), ['justification']);
  for (const p of ['TODO: explain why this is fine for the brief later', 'TBD - will write this justification after the review', 'N/A because the client asked for it in the meeting', 'none of the usual reasons apply here, it is special']) {
    assert.deepEqual(paths(e({ justification: p })), ['justification'], p);
  }
});

test('brief_ref pattern', () => {
  for (const ok of ['signature_move', 'attributes[0].word', 'direction.rationale', 'tokens.overrides']) assert.match(ok, BRIEF_REF_RE);
  for (const bad of ['', 'Signature', 'a..b', 'a[x]', '../x', 'a.[0]']) assert.doesNotMatch(bad, BRIEF_REF_RE);
  assert.deepEqual(paths(e({ brief_ref: 'palette secret' })), ['brief_ref']);
  const { brief_ref, ...rest } = e();
  assert.deepEqual(paths(rest), ['brief_ref']);
});

test('target needs at least one key and no unknown keys', () => {
  assert.deepEqual(paths(e({ target: {} })), ['target']);
  assert.deepEqual([...new Set(paths(e({ target: { url: '/x' } })))], ['target']);
});

test('rule id, dates, unknown keys', () => {
  assert.deepEqual(paths(e({ rule: 'html-one-h1' })), ['rule']);
  assert.deepEqual(paths(e({ date: '2026-13-01' })), ['date']);
  assert.deepEqual(paths(e({ expires: 'soon' })), ['expires']);
  assert.deepEqual(paths(e({ reason: 'x' })), ['']);
});
