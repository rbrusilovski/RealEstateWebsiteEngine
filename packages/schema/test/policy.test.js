import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRulePolicy, checkMetaPolicy, ruleIdForIssuePath } from '../src/data/policy.js';

const P = { title: 'Statute', url: 'https://law.test/s1', evidence_label: 'P', retrieved: '2026-12-01' };
const S = { title: 'Trade article', url: 'https://news.test/a', evidence_label: 'S', retrieved: '2026-12-01' };
const E = { title: 'Engine reasoning', ref: 'docs/research/niche.md#4.2', evidence_label: 'E' };
const compMeta = { domain: 'compliance', confidence: 'primary', sources: [P], last_verified: '2026-12-01', verify_note: 'Re-read the statute.' };
const engMeta = { domain: 'engine', confidence: 'engine', sources: [E], last_verified: '2026-12-15', verify_note: 'Re-read the roadmap.' };
const comp = (over = {}) => ({ id: 'TX-X', severity: 'blocker', confidence: 'primary', sources: [P], last_verified: '2026-12-01', verify_note: 'Check TREC rule text.', non_suppressible: true, ...over });
const ids = (r, m = compMeta, now = '2026-12-15') => checkRulePolicy(r, m, { now }).map((i) => i.rule).sort();

test('valid compliance rules pass (primary blocker, secondary confirm, unverified info)', () => {
  assert.deepEqual(ids(comp()), []);
  assert.deepEqual(ids(comp({ severity: 'confirm', confidence: 'secondary', sources: [S] })), []);
  assert.deepEqual(ids(comp({ severity: 'info', confidence: 'unverified', sources: [S] })), []);
});

test('item 1: compliance rules carry their own provenance (C10 ids)', () => {
  const { sources, ...noSources } = comp();
  assert.deepEqual(ids(noSources), ['DATA-SOURCES-MISSING']);
  const { last_verified, ...noLv } = comp();
  assert.deepEqual(ids(noLv), ['DATA-LAST-VERIFIED-MISSING']);
  const { verify_note, ...noNote } = comp();
  assert.deepEqual(ids(noNote), ['DATA-VERIFY-NOTE-MISSING']);
  const { confidence, ...noConf } = comp();
  assert.deepEqual(ids(noConf), ['DATA-CONFIDENCE-INVALID']);
  assert.deepEqual(ids(comp({ confidence: 'engine' })), ['DATA-CONFIDENCE-INVALID']);
  assert.deepEqual(ids(comp({ non_suppressible: false })), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(ids(comp({ sources: [P, { ...E, url: 'https://notes.test/e', retrieved: '2026-12-01' }] })), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(ids(comp({ sources: [{ title: 'Ref only', ref: 'docs/a.md', evidence_label: 'P' }] })), ['DATA-SOURCES-MISSING']);
});

test('invalid present fields are left to the schema (one root cause, one finding)', () => {
  assert.deepEqual(ids(comp({ confidence: 'certain' })), []);
  assert.deepEqual(ids(comp({ sources: [] })), []);
  assert.deepEqual(ids(comp({ last_verified: 'yesterday' })), []);
});

test('item 2: compliance severity vs confidence', () => {
  assert.deepEqual(ids(comp({ confidence: 'secondary', sources: [S, P] })), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(ids(comp({ sources: [{ ...S }] })), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(ids(comp({ severity: 'warn', confidence: 'unverified', sources: [S] })), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(ids(comp({ severity: 'blocker', confidence: 'secondary', sources: [S] })), ['DATA-SEVERITY-POLICY']);
  const issues = checkRulePolicy(comp({ severity: 'blocker', confidence: 'secondary', sources: [S] }), compMeta, { now: '2026-12-15' });
  assert.equal(issues.length, 1);
  assert.match(issues[0].message, /primary/);
});

test('item 3: primary needs a P source in any domain', () => {
  const r = { id: 'Q-1', severity: 'warn', confidence: 'primary', sources: [S] };
  assert.deepEqual(ids(r, engMeta), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(ids({ id: 'Q-2', severity: 'warn', confidence: 'primary', sources: [P] }, engMeta), []);
});

test('item 4: engine/quality may block with confidence engine and inherit meta', () => {
  assert.deepEqual(ids({ id: 'HTML-LANG', severity: 'blocker' }, engMeta), []);
  assert.deepEqual(ids({ id: 'Q', severity: 'blocker' }, { ...engMeta, domain: 'quality' }), []);
});

test('item 5: last_verified not in the future (rule or inherited)', () => {
  assert.deepEqual(ids(comp({ last_verified: '2027-01-01' })), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(ids({ id: 'A', severity: 'info' }, { ...engMeta, last_verified: '2027-01-01' }), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(checkRulePolicy(comp(), compMeta, { now: new Date('2026-12-15T00:00:00Z') }), []);
  assert.equal(checkRulePolicy(comp({ last_verified: '2999-01-01' }), compMeta).length, 1);
});

test('non-objects are ignored', () => {
  assert.deepEqual(checkRulePolicy(null, compMeta), []);
  assert.deepEqual(checkMetaPolicy(null), []);
});

test('meta policy', () => {
  assert.deepEqual(checkMetaPolicy(engMeta, { now: '2026-12-15' }), []);
  assert.deepEqual(checkMetaPolicy({ ...compMeta, confidence: 'engine' }, { now: '2026-12-15' }).map((i) => i.rule), ['DATA-CONFIDENCE-INVALID']);
  assert.deepEqual(checkMetaPolicy({ ...compMeta, sources: [S] }, { now: '2026-12-15' }).map((i) => i.rule), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(checkMetaPolicy({ ...engMeta, last_verified: '2030-01-01' }, { now: '2026-12-15' }).map((i) => i.rule), ['DATA-SEVERITY-POLICY']);
});

test('meta policy, compliance domain: header facts need url sources with retrieved (Step 2.1)', () => {
  const refOnly = { title: 'Niche report', ref: 'docs/research/niche.md#4.1', evidence_label: 'P' };
  assert.deepEqual(checkMetaPolicy({ ...compMeta, sources: [P, refOnly] }, { now: '2026-12-15' }).map((i) => [i.rule, i.path]), [['DATA-SOURCES-MISSING', ['sources', '1']]]);
  assert.deepEqual(checkMetaPolicy({ ...compMeta, sources: [{ ...refOnly, url: 'https://law.test/s1' }] }, { now: '2026-12-15' }).map((i) => i.rule), ['DATA-SOURCES-MISSING']);
  assert.deepEqual(checkMetaPolicy({ ...compMeta, sources: [{ ...P, ref: 'docs/research/niche.md#4.1' }] }, { now: '2026-12-15' }), [], 'a ref may be added to a url source');
  assert.deepEqual(checkMetaPolicy({ ...engMeta, sources: [refOnly] }, { now: '2026-12-15' }), [], 'other domains keep ref sources');
  const two = checkMetaPolicy({ ...compMeta, sources: [refOnly, refOnly] }, { now: '2026-12-15' });
  assert.equal(two.length, 1, 'one finding per meta (C10)');
});

test('issue path mapping (C10)', () => {
  assert.equal(ruleIdForIssuePath(['rules', 0, 'sources']), 'DATA-SOURCES-MISSING');
  assert.equal(ruleIdForIssuePath(['rules', 0, 'sources', 0, 'url']), 'DATA-SOURCES-MISSING');
  assert.equal(ruleIdForIssuePath(['meta', 'last_verified']), 'DATA-LAST-VERIFIED-MISSING');
  assert.equal(ruleIdForIssuePath(['last_checked']), 'DATA-LAST-VERIFIED-MISSING');
  assert.equal(ruleIdForIssuePath(['verify_note']), 'DATA-VERIFY-NOTE-MISSING');
  assert.equal(ruleIdForIssuePath(['rules', 1, 'confidence']), 'DATA-CONFIDENCE-INVALID');
  assert.equal(ruleIdForIssuePath(['meta', 'kind']), 'DATA-SCHEMA');
  assert.equal(ruleIdForIssuePath(['title'], 'KNOWLEDGE-FRONTMATTER'), 'KNOWLEDGE-FRONTMATTER');
});

test('J1-11: last_verified may be one day after the UTC date of now, not two', () => {
  const now = new Date('2026-12-14T20:00:00Z'); // 2026-12-15 09:00 at +13:00
  assert.deepEqual(checkRulePolicy(comp({ last_verified: '2026-12-15' }), compMeta, { now }), []);
  assert.deepEqual(checkRulePolicy(comp({ last_verified: '2026-12-16' }), compMeta, { now }).map((i) => i.rule), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(checkMetaPolicy({ ...engMeta, last_verified: '2026-12-15' }, { now }), []);
  assert.deepEqual(checkMetaPolicy({ ...engMeta, last_verified: '2026-12-16' }, { now }).map((i) => i.rule), ['DATA-SEVERITY-POLICY']);
});

test('J1-26 item 6: category compliance outside the compliance domain is DATA-SEVERITY-POLICY; the reverse is allowed', () => {
  const qualityMeta = { ...compMeta, domain: 'quality' };
  const issues = checkRulePolicy(comp({ category: 'compliance' }), qualityMeta, { now: '2026-12-15' });
  assert.deepEqual(issues.map((i) => [i.rule, i.path.join('.')]), [['DATA-SEVERITY-POLICY', 'category']]);
  assert.match(issues[0].message, /domain is quality/);
  assert.deepEqual(ids(comp({ category: 'compliance' }), { ...engMeta }), ['DATA-SEVERITY-POLICY']);
  assert.deepEqual(ids(comp({ category: 'compliance' })), []);
  assert.deepEqual(ids(comp({ category: 'seo' })), []);
});
