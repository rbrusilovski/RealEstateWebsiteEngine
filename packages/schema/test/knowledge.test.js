import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDataSchemas } from '../src/data/index.js';
import { issuePath } from '../src/primitives.js';

const { knowledgeFrontmatter: K } = createDataSchemas();
const fm = (over = {}) => ({
  title: 'Texas IABS link', sources: [{ title: 'TREC rule', url: 'https://www.trec.texas.gov/', evidence_label: 'P', retrieved: '2026-12-01' }],
  last_checked: '2026-12-01', confidence: 'primary', verify_note: 'Re-read TREC rule text.', ...over,
});
const paths = (v) => K.safeParse(v).error.issues.map(issuePath).sort();

test('valid knowledge frontmatter', () => {
  assert.equal(K.safeParse(fm({ summary: 's', rule_ids: ['TX-IABS-LINK'], fixture: true })).success, true);
});

test('required fields', () => {
  for (const k of ['title', 'sources', 'last_checked', 'confidence', 'verify_note']) {
    const v = fm(); delete v[k];
    assert.deepEqual(paths(v), [k], k);
  }
  assert.deepEqual(paths(fm({ sources: [] })), ['sources']);
  assert.deepEqual(paths(fm({ rule_ids: ['bad id'] })), ['rule_ids.0']);
  assert.deepEqual(paths(fm({ tags: ['x'] })), ['']);
});
