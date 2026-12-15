// Compliance knowledge files (Phase 2 Step 6.4; roadmap § "Phase 2", knowledge/compliance/*.md, N30).
// Proves that knowledge/compliance/ holds the ten notes the roadmap names, each with full frontmatter and the
// broker-review line; that every compliance rule id is explained in at least one note and every rule's
// `knowledge` paths list it back (and the other way round); that no note presents the fair-housing term
// list as approved or exhaustive; that ad-targeting.md and privacy.md cover what the plan asks of them; and
// that `data stale` finds no knowledge note out of date at the pinned clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { REPO_ROOT } from '../helpers/paths.js';
import { main } from '../../packages/cli/src/main.js';
import { BROKER_REVIEW_LINE } from '../../packages/cli/src/model/report.js';

const KNOWLEDGE = path.join(REPO_ROOT, 'knowledge', 'compliance');
const COMPLIANCE = path.join(REPO_ROOT, 'data', 'compliance');
const CHECKED = '2026-12-15';
const NOW = '2026-12-15T12:00:00.000Z';

// The ten notes roadmap Phase 2 lists (plan Step 6.4).
const NOTES = ['overview', 'fair-housing', 'state-disclosures', 'realtor-marks', 'tcpa-sms-consent', 'privacy',
  'nar-settlement', 'altered-images', 'mls-idx-display', 'ad-targeting'];
const notePath = (name) => `knowledge/compliance/${name}.md`;

/** Frontmatter (parsed) and body of a knowledge note. */
function readNote(name) {
  const text = fs.readFileSync(path.join(KNOWLEDGE, `${name}.md`), 'utf8');
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  assert.ok(m, `${name}.md has no frontmatter`);
  return { fm: parse(m[1]), body: m[2] };
}

/** Every rule of every compliance data file. */
function allRules(dir = COMPLIANCE) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...allRules(p));
    else if (/\.ya?ml$/.test(e.name)) out.push(...(parse(fs.readFileSync(p, 'utf8')).rules ?? []));
  }
  return out;
}

test('the ten notes exist with full frontmatter: sources with URL, P/S label and retrieved, last_checked, rule_ids', () => {
  const present = fs.readdirSync(KNOWLEDGE).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
  assert.deepEqual(present, [...NOTES].sort());
  const problems = [];
  for (const name of NOTES) {
    const { fm } = readNote(name);
    for (const k of ['title', 'summary', 'confidence', 'verify_note']) if (!fm[k]) problems.push(`${name}: ${k} missing`);
    if (String(fm.last_checked) !== CHECKED) problems.push(`${name}: last_checked is ${fm.last_checked}`);
    if (!Array.isArray(fm.sources) || fm.sources.length === 0) problems.push(`${name}: no sources`);
    for (const [i, s] of (fm.sources ?? []).entries()) {
      if (!/^https:\/\//.test(s.url ?? '')) problems.push(`${name}: sources[${i}] has no https url`);
      if (!['P', 'S'].includes(s.evidence_label)) problems.push(`${name}: sources[${i}] evidence_label is ${s.evidence_label}`);
      if (String(s.retrieved) !== CHECKED) problems.push(`${name}: sources[${i}] retrieved is ${s.retrieved}`);
    }
    if (!Array.isArray(fm.rule_ids) || fm.rule_ids.length === 0) problems.push(`${name}: no rule_ids`);
    if (fm.fixture) problems.push(`${name}: marked as a fixture`);
  }
  assert.deepEqual(problems, []);
});

test('every compliance rule is explained in a note and its knowledge paths list it back (both ways)', () => {
  const rules = allRules();
  assert.ok(rules.length > 0);
  const ruleIds = new Set(rules.map((r) => r.id));
  const noteIds = new Map(NOTES.map((n) => [notePath(n), new Set(readNote(n).fm.rule_ids ?? [])]));
  const problems = [];
  for (const r of rules) {
    const listed = [...noteIds].filter(([, ids]) => ids.has(r.id)).map(([p]) => p);
    if (listed.length === 0) problems.push(`${r.id}: in no note's rule_ids`);
    const paths = Array.isArray(r.knowledge) ? r.knowledge : [];
    if (paths.length === 0) problems.push(`${r.id}: no knowledge path`);
    for (const p of paths) {
      if (!noteIds.has(p)) problems.push(`${r.id}: knowledge path ${p} is not a compliance note`);
      else if (!noteIds.get(p).has(r.id)) problems.push(`${r.id}: ${p} does not list it in rule_ids`);
    }
    for (const p of listed) if (!paths.includes(p)) problems.push(`${r.id}: listed by ${p} but its knowledge does not name it`);
  }
  for (const [p, ids] of noteIds) {
    for (const id of ids) if (!ruleIds.has(id)) problems.push(`${p}: rule_ids names ${id}, which is not a compliance rule`);
  }
  assert.deepEqual(problems, []);
});

test('each note carries the broker-review line and names every rule it lists', () => {
  const problems = [];
  for (const name of NOTES) {
    const { fm, body } = readNote(name);
    if (!body.includes(BROKER_REVIEW_LINE)) problems.push(`${name}: broker-review line missing`);
    for (const id of fm.rule_ids ?? []) if (!body.includes(`\`${id}\``)) problems.push(`${name}: body does not explain ${id}`);
  }
  assert.deepEqual(problems, []);
});

test('no note presents the fair-housing term list as approved or exhaustive', () => {
  const problems = [];
  for (const name of NOTES) {
    const { body } = readNote(name);
    // Every sentence that speaks of a list, terms or words as approved, exhaustive, complete or
    // authoritative must say so in the negative.
    for (const sentence of body.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/)) {
      if (!/\b(approved|exhaustive|complete|authoritative)\b/i.test(sentence)) continue;
      if (!/\b(lists?|terms?|words?|linter)\b/i.test(sentence)) continue;
      if (!/\b(not|no|never|nor)\b/i.test(sentence)) problems.push(`${name}: "${sentence}"`);
    }
  }
  assert.deepEqual(problems, []);
  const fh = readNote('fair-housing').body.replace(/\s+/g, ' ');
  assert.match(fh, /is not exhaustive and is not an approved list/);
  assert.match(fh, /no authoritative list of banned words/);
});

test('ad-targeting.md covers proxy targeting, the housing special ad category and the 2025-09-17 withdrawal (N30)', () => {
  const body = readNote('ad-targeting').body.replace(/\s+/g, ' ');
  for (const re of [/ZIP-code exclusions/, /lookalike audiences/, /housing special ad category/, /withdrawn effective 2025-09-17/, /Act remains enforceable/]) {
    assert.match(body, re);
  }
});

test('privacy.md covers CalOPPA, the CCPA thresholds and 12-11 as Phase 6 context', () => {
  const body = readNote('privacy').body.replace(/\s+/g, ' ');
  for (const re of [/CalOPPA/, /\$26,625,000/, /\$28,488,750/, /`NAR-12-11`/, /Phase 6/]) assert.match(body, re);
});

test('data stale reports no knowledge note older than 90 days at the pinned clock', async () => {
  const r = await main(['data', 'stale', '--format', 'json'], { env: { RE_ENGINE_NOW: NOW }, cwd: REPO_ROOT });
  assert.equal(r.exitCode, 0);
  const rep = JSON.parse(r.stdout);
  assert.deepEqual(rep.findings.filter((f) => String(f.location?.file ?? '').startsWith('knowledge/')), []);
});
