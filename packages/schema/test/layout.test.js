import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SITE_LAYOUT, COLLECTIONS, SITE_FILES, SITE_ENTRY_ID } from '../src/layout.js';

test('layout lists the eight collections in order', () => {
  assert.deepEqual(COLLECTIONS, ['site', 'people', 'listings', 'claims', 'reviews', 'neighborhoods', 'posts', 'market-reports']);
});

test('every collection has dir, ext, cardinality, body and schemaKey', () => {
  for (const [name, c] of Object.entries(SITE_LAYOUT)) {
    assert.equal(c.dir, `content/${name}`);
    assert.ok(['.yaml', '.md'].includes(c.ext));
    assert.ok(['one', 'many'].includes(c.cardinality));
    assert.ok(['none', 'optional', 'required'].includes(c.body));
    assert.equal(typeof c.schemaKey, 'string');
    if (c.ext === '.yaml') assert.equal(c.body, 'none');
  }
  assert.equal(SITE_LAYOUT.site.cardinality, 'one');
  assert.equal(SITE_LAYOUT['market-reports'].schemaKey, 'marketReport');
  assert.equal(SITE_ENTRY_ID, 'site');
  assert.equal(SITE_FILES.intake, 'intake.yaml');
});

test('layout is frozen', () => {
  assert.throws(() => { SITE_LAYOUT.extra = {}; }, TypeError);
  assert.throws(() => { SITE_LAYOUT.site.dir = 'x'; }, TypeError);
});
