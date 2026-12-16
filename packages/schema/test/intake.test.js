import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createIntakeSchema, RAW_MATERIAL_KEYS } from '../src/intake.js';
import { flattenIssues, issuePath } from '../src/primitives.js';

const S = createIntakeSchema();
const intake = (over = {}) => ({
  schema_version: 1,
  fixture: true,
  segment: 'solo_agent',
  display_name: 'Maren Okafor',
  brokerage: { licensed_name: 'Tidewater Lane Realty LLC', phone: '(409) 555-0100' },
  people: [{ id: 'maren-okafor', full_name: 'Maren Okafor', is_licensed: true, licenses: [{ state: 'TX', type: 'sales_agent', number: '0999142', fixture: true }] }],
  license_states: ['TX'],
  is_realtor_member: true,
  mls: { names: ['Gulf Shore MLS (fictional)'] },
  listing_mode: 'manual',
  texts_leads: true,
  ccpa: { meets_thresholds: false, sells_or_shares_personal_info: false },
  markets: [{ name: 'Port Alder', kind: 'city', state: 'TX' }],
  contact: { phone: '(409) 555-0142', email: 'maren@okafor-homes.test' },
  raw_material: Object.fromEntries(RAW_MATERIAL_KEYS.map((k) => [k, 'collected'])),
  ...over,
});
const paths = (v) => flattenIssues(S.safeParse(v).error.issues).map(issuePath).sort();

test('valid intake parses with defaults', () => {
  const v = S.parse(intake());
  assert.equal(v.mls.display_rules_received, false);
  assert.deepEqual(v.acknowledgments, []);
});

test('intake booleans accept TODO with a clear message otherwise (C7)', () => {
  assert.equal(S.safeParse(intake({ is_realtor_member: 'TODO: ask client', texts_leads: 'TODO: ask', ccpa: { meets_thresholds: 'TODO: ask', sells_or_shares_personal_info: false } })).success, true);
  const r = S.safeParse(intake({ is_realtor_member: 'maybe' }));
  assert.equal(r.error.issues[0].message, 'Expected a boolean or a "TODO: <what is missing>" value');
  assert.deepEqual(r.error.issues[0].path, ['is_realtor_member']);
});

test('phone field error message (C7)', () => {
  const r = S.safeParse(intake({ contact: { phone: '12345', email: 'maren@okafor-homes.test' } }));
  assert.equal(flattenIssues(r.error.issues)[0].message, 'Expected a phone number or a "TODO: <what is missing>" value');
  assert.equal(S.safeParse(intake({ contact: { phone: 'TODO: cell number', email: 'TODO: email' } })).success, true);
});

test('team required for team segment; registered may be TODO', () => {
  assert.deepEqual(paths(intake({ segment: 'team' })), ['team']);
  assert.equal(S.safeParse(intake({ segment: 'team', team: { name: 'Tide Team', registered: 'TODO: check TREC' } })).success, true);
});

test('people: min 1, unique ids, licensed needs license', () => {
  assert.deepEqual(paths(intake({ people: [] })), ['people']);
  const p = intake().people[0];
  assert.deepEqual(paths(intake({ people: [p, p] })), ['people.1.id']);
  assert.deepEqual(paths(intake({ people: [{ ...p, licenses: [] }] })), ['people.0.licenses']);
});

test('raw material statuses are required and enumerated (N54)', () => {
  assert.deepEqual(paths(intake({ raw_material: { ...intake().raw_material, photos: 'maybe' } })), ['raw_material.photos']);
  const { interview, ...rest } = intake().raw_material;
  assert.deepEqual(paths(intake({ raw_material: rest })), ['raw_material.interview']);
});

test('unknown keys and bad enums rejected; injected z works', () => {
  assert.deepEqual(paths(intake({ favourite_colour: 'teal' })), ['favourite_colour']);
  assert.deepEqual(paths(intake({ listing_mode: 'api' })), ['listing_mode']);
  assert.equal(createIntakeSchema({ z }).safeParse(intake({ operator: { name: 'Op' }, notes: 'n', site_url: 'https://okafor-homes.test' })).success, true);
});

test('mls.profile: optional kebab-case profile id, same rule as site.yaml (Step 2.5)', () => {
  assert.equal(S.parse(intake()).mls.profile, undefined);
  assert.equal(S.parse(intake({ mls: { names: ['X MLS'], profile: 'test-mls' } })).mls.profile, 'test-mls');
  for (const bad of ['_strict-default', 'TEST', 'a b', '']) {
    assert.deepEqual(paths(intake({ mls: { names: ['X MLS'], profile: bad } })), ['mls.profile'], bad);
  }
});
