import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContentSchemas } from '../src/content/index.js';
import { SEGMENTS, flattenIssues, issuePath } from '../src/primitives.js';
import { site } from './helpers.js';

const { site: S } = createContentSchemas();
const paths = (v) => flattenIssues(S.safeParse(v).error.issues).map(issuePath);

test('valid site parses with defaults', () => {
  const v = S.parse(site());
  assert.equal(v.locale, 'en-US');
  assert.deepEqual(v.profiles, []);
  assert.equal(v.contact.phone, '+14095550142');
  assert.equal(v.identity.brokerage.phone, '+14095550100');
});

test('all seven segments are accepted; others rejected', () => {
  for (const s of SEGMENTS) {
    const over = s === 'team' ? { segment: s, identity: { ...site().identity, team: { name: 'Tide Team', registered: true, members: ['maren-okafor'] } } } : { segment: s };
    assert.equal(S.safeParse(site(over)).success, true, s);
  }
  assert.deepEqual(paths(site({ segment: 'realtor' })), ['segment']);
});

test('team segment requires identity.team', () => {
  assert.deepEqual(paths(site({ segment: 'team' })), ['identity.team']);
});

test('idx_vendor requires MLS names and vendor', () => {
  assert.deepEqual(paths(site({ listing_mode: 'idx_vendor', mls: { names: [] } })).sort(), ['mls.idx_vendor', 'mls.names']);
  assert.equal(S.safeParse(site({ listing_mode: 'idx_vendor', mls: { names: ['X MLS'], idx_vendor: 'Fixture IDX' } })).success, true);
});

test('analytics: provider/endpoint and no ad pixels (N46)', () => {
  assert.deepEqual(paths(site({ analytics: { provider: 'web-vitals' } })), ['analytics.endpoint']);
  assert.equal(S.safeParse(site({ analytics: { provider: 'web-vitals', endpoint: 'https://rum.okafor-homes.test/v' } })).success, true);
  assert.equal(S.safeParse(site({ analytics: { ad_pixels: false } })).success, true);
  assert.deepEqual(paths(site({ analytics: { ad_pixels: true } })), ['analytics.ad_pixels']);
  for (const key of ['meta_pixel', 'gtag_id', 'pixels']) {
    const r = S.safeParse(site({ analytics: { provider: 'none', [key]: 'x' } }));
    assert.equal(r.error.issues[0].message, 'Ad pixels are not allowed in v1 (N46)');
  }
});

test('license_states unique and non-empty; primary_people required', () => {
  assert.deepEqual(paths(site({ identity: { ...site().identity, license_states: ['TX', 'TX'] } })), ['identity.license_states.1']);
  assert.deepEqual(paths(site({ identity: { ...site().identity, license_states: [] } })), ['identity.license_states']);
  assert.deepEqual(paths(site({ identity: { ...site().identity, primary_people: [] } })), ['identity.primary_people']);
});

test('profiles (C11)', () => {
  assert.equal(S.safeParse(site({ profiles: [{ platform: 'zillow', url: 'https://zillow.test/p/1' }] })).success, true);
  assert.deepEqual(paths(site({ profiles: [{ platform: 'myspace', url: 'https://x.test' }] })), ['profiles.0.platform']);
  assert.deepEqual(paths(site({ profiles: [{ platform: 'zillow', url: 'http://x.test' }] })), ['profiles.0.url']);
});

test('TODO allowed in T fields, not in enums or booleans', () => {
  assert.equal(S.safeParse(site({ display_name: 'TODO: confirm name' })).success, true);
  assert.deepEqual(paths(site({ texts_leads: 'TODO: ask' })), ['texts_leads']);
  assert.deepEqual(paths(site({ listing_mode: 'TODO: ask' })), ['listing_mode']);
});

test('compliance acknowledgments and brokerage constraints', () => {
  const v = S.parse(site({ compliance: {} }));
  assert.deepEqual(v.compliance.acknowledged, []);
  assert.equal(S.safeParse(site({ compliance: { acknowledged: [{ rule: 'FIXTURE-RULE', by: 'Op Name', role: 'broker', date: '2026-12-01', note: 'Broker reviewed.' }] } })).success, true);
  assert.equal(S.safeParse(site({ brokerage_constraints: { required_colors: [{ name: 'navy', value: '#001f3f' }], notes: 'Logo top-left' } })).success, true);
  assert.deepEqual(paths(site({ locale: 'english!' })), ['locale']);
});

test('mls.profile: optional kebab-case profile id; absent means strict-default (Step 2.5)', async () => {
  const { DEFAULT_MLS_PROFILE } = await import('../src/index.js');
  assert.equal(DEFAULT_MLS_PROFILE, 'strict-default');
  assert.equal(S.parse(site()).mls.profile, undefined);
  for (const id of ['test-mls', 'strict-default', 'example-nnrmls']) {
    assert.equal(S.parse(site({ mls: { names: ['X MLS'], profile: id } })).mls.profile, id);
  }
  for (const bad of ['_strict-default', 'Test-MLS', 'test_mls', '', 'x'.repeat(65), 7]) {
    assert.deepEqual(paths(site({ mls: { names: ['X MLS'], profile: bad } })), ['mls.profile'], String(bad));
  }
  const msg = flattenIssues(S.safeParse(site({ mls: { profile: '_strict-default' } })).error.issues)[0].message;
  assert.match(msg, /MLS profile id/);
});
