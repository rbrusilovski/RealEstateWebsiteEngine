import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBriefSchema, DIRECTIONS } from '../src/brief.js';
import { flattenIssues, issuePath } from '../src/primitives.js';

const S = createBriefSchema();
const attrs = [
  { word: 'Tidal', not: 'Generic coastal' },
  { word: 'Neighborly', not: 'Corporate' },
  { word: 'Plainspoken', not: 'Salesy' },
  { word: 'Patient', not: 'Pushy' },
];
const brief = (over = {}) => ({
  schema_version: 1,
  fixture: true,
  client: 'Maren Okafor',
  attributes: attrs,
  audience: { who: 'Port Alder families moving up from starter homes', site_jobs: ['verify_referral', 'win_listings'] },
  direction: { id: 'warm-local', rationale: 'Her referrals come from neighbors who know her by name.' },
  signature_move: { description: 'A tide-table schedule for open houses', source_material: 'Interview answer about tides', source_ref: 'content/people/maren-okafor.md#interview[1]' },
  imagery: { existing: ['headshot'], to_shoot: ['marsh at dawn'], crop_ratios: ['4:3'] },
  not_this: ['stock beach sunsets'],
  ...over,
});
const paths = (v) => flattenIssues(S.safeParse(v).error.issues).map(issuePath).sort();

test('a draft brief (no approved_by) is valid', () => {
  assert.equal(S.safeParse(brief()).success, true);
});

test('3 to 5 attributes', () => {
  assert.deepEqual(paths(brief({ attributes: attrs.slice(0, 2) })), ['attributes']);
  assert.deepEqual(paths(brief({ attributes: [...attrs, { word: 'A', not: 'B' }, { word: 'C', not: 'D' }] })), ['attributes']);
  assert.equal(S.safeParse(brief({ attributes: attrs.slice(0, 3) })).success, true);
});

test('duplicate attribute words (case-insensitive) rejected', () => {
  assert.deepEqual(paths(brief({ attributes: [...attrs.slice(0, 3), { word: 'tidal', not: 'x' }] })), ['attributes.3.word']);
});

test('direction enum has the six directions (ADR-0003)', () => {
  assert.equal(DIRECTIONS.length, 6);
  for (const id of DIRECTIONS) assert.equal(S.safeParse(brief({ direction: { id, rationale: 'x'.repeat(20) } })).success, true);
  assert.deepEqual(paths(brief({ direction: { id: 'rural', rationale: 'x'.repeat(20) } })), ['direction.id']);
});

test('approved_by: operator and agent-rubric accepted; other types rejected (ADR-0002)', () => {
  assert.equal(S.safeParse(brief({ approved_by: { type: 'operator', name: 'Op Name', date: '2026-12-15' } })).success, true);
  assert.equal(S.safeParse(brief({ approved_by: { type: 'agent-rubric', agent: 'fixture-review-agent', date: '2026-12-15', mean_score: 4.2 } })).success, true);
  assert.deepEqual(paths(brief({ approved_by: { type: 'client', name: 'X', date: '2026-12-15' } })), ['approved_by.type']);
  assert.deepEqual(paths(brief({ approved_by: { type: 'agent-rubric', agent: 'a1', date: '2026-12-15', mean_score: 7 } })), ['approved_by.mean_score']);
  assert.deepEqual(paths(brief({ approved_by: { type: 'operator', name: 'Op', date: '2026-12-15', agent: 'x' } })), ['approved_by.agent']);
});

test('audience, signature move, tokens, imagery, style tiles', () => {
  assert.deepEqual(paths(brief({ audience: { who: 'short', site_jobs: ['win_listings'] } })), ['audience.who']);
  assert.deepEqual(paths(brief({ audience: { who: 'x'.repeat(10), site_jobs: ['a', 'b'] } })).length, 2);
  assert.deepEqual(paths(brief({ audience: { who: 'x'.repeat(10), site_jobs: ['verify_referral', 'win_listings', 'recruit_agents', 'showcase_listings'] } })), ['audience.site_jobs']);
  assert.deepEqual(paths(brief({ signature_move: { description: 'short', source_material: 'x'.repeat(10) } })), ['signature_move.description']);
  assert.equal(S.parse(brief({ tokens: {} })).tokens.overrides && true, true);
  assert.equal(S.safeParse(brief({ tokens: { overrides: { '--color-accent': '#0a5' } } })).success, true);
  assert.equal(S.safeParse(brief({ tokens: { overrides: { color: '#0a5' } } })).success, false);
  assert.deepEqual(paths(brief({ imagery: { existing: [], to_shoot: [], crop_ratios: ['wide'] } })), ['imagery.crop_ratios.0']);
  assert.deepEqual(paths(brief({ not_this: [] })), ['not_this']);
  assert.equal(S.safeParse(brief({ style_tiles: [{ direction: 'coastal' }, { direction: 'editorial', notes: 'n' }], hero_recipe: 'split-photo' })).success, true);
  assert.equal(S.safeParse(brief({ style_tiles: Array(4).fill({ direction: 'coastal' }) })).success, false);
});
