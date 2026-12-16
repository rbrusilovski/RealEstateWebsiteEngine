// Review round 5 C1/C10: the operator-facing text of the compliance rules describes the Stage 7 scopes
// (docs/contracts/compliance-markup.md § Scope marks, D-017/D-018). Step 7.9 removed the block-adjacency and
// nearest-common-block readings, so no rule's verify_note (what `rule_info` returns and the broker checklist
// prints as "Verify:") or fix may still send a reader to them. C2: docs/architecture.md, the entry document of the
// Phase 4 planner, states the same fallback (D-017/D-018) instead of "heuristics on unmarked pages".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { REPO_ROOT } from '../helpers/paths.js';

const COMPLIANCE = path.join(REPO_ROOT, 'data', 'compliance');
/** Phrases of the retired scope readings (case ignored). */
const RETIRED = ['nearest common block', 'same block'];

/** Every `.yaml`/`.yml` file under a directory (sorted). */
function yamlFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...yamlFiles(p));
    else if (/\.ya?ml$/.test(e.name)) out.push(p);
  }
  return out.sort();
}

/**
 * The retired-scope phrases in one rule's verify_note and fix, as `field: phrase` messages.
 * @param {any} rule
 * @returns {string[]}
 */
export function retiredScopeText(rule) {
  const out = [];
  for (const field of ['verify_note', 'fix']) {
    const text = typeof rule?.[field] === 'string' ? rule[field].toLowerCase().replace(/\s+/g, ' ') : '';
    for (const phrase of RETIRED) if (text.includes(phrase)) out.push(`${field}: "${phrase}"`);
  }
  return out;
}

test('no compliance rule verify_note or fix describes the retired block scope', () => {
  const bad = [];
  let rules = 0;
  for (const file of yamlFiles(COMPLIANCE)) {
    const doc = parse(fs.readFileSync(file, 'utf8'));
    for (const rule of doc?.rules ?? []) {
      rules += 1;
      for (const p of retiredScopeText(rule)) bad.push(`${path.relative(REPO_ROOT, file).split(path.sep).join('/')} ${rule.id} ${p}`);
    }
  }
  assert.ok(rules >= 90, `read every compliance rule (got ${rules})`);
  assert.deepEqual(bad, []);
});

test('the retired-scope check catches each phrase in each field, case and line breaks ignored', () => {
  assert.deepEqual(retiredScopeText({ verify_note: 'Adjacent means in the image\'s Nearest Common\nBlock.' }), ['verify_note: "nearest common block"']);
  assert.deepEqual(retiredScopeText({ fix: 'Put the name in the same block as the phone.' }), ['fix: "same block"']);
  assert.deepEqual(retiredScopeText({ verify_note: 'Inside the data-re-contact-area; outside one, its run.', fix: 'Mark the figure data-re-altered.' }), []);
  assert.deepEqual(retiredScopeText({}), []);
});

test('the base rules whose scope a mark sets name that mark in their fix (and CA and FL in their verify_note)', () => {
  /** @type {Map<string, any>} */
  const byId = new Map();
  for (const file of yamlFiles(COMPLIANCE)) for (const rule of parse(fs.readFileSync(file, 'utf8'))?.rules ?? []) byId.set(rule.id, rule);
  const MARK = {
    'CA-ALTERED-IMAGE': 'data-re-altered',
    'ALTERED-IMAGE': 'data-re-altered',
    'FL-IDENTITY': 'data-re-contact-area',
    'REGZ-TRIGGER': 'data-re-ad',
    'REGZ-TERM-MENTION': 'data-re-ad',
    'REGZ-RATE-NO-APR': 'data-re-ad',
  };
  for (const [id, mark] of Object.entries(MARK)) assert.ok(byId.get(id)?.fix?.includes(mark), `${id} fix names ${mark}`);
  assert.match(byId.get('CA-ALTERED-IMAGE').verify_note, /data-re-altered container; outside one, the image's run, else CA-ALTERED-IMAGE-UNMARKED/);
  assert.match(byId.get('FL-IDENTITY').verify_note, /data-re-contact-area or identity line as the contact point; outside one, its run, else FL-IDENTITY-UNMARKED/);
});

test('C2: architecture.md states the scope-mark fallback (D-017, D-018), not heuristics on unmarked pages', () => {
  const arch = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'architecture.md'), 'utf8').replace(/\s+/g, ' ');
  assert.ok(!arch.includes('fall back to heuristics on unmarked pages'), 'the retired heuristic fallback');
  assert.match(arch, /Checks take scope \([^)]*\) only from the scope marks \(`docs\/contracts\/compliance-markup\.md` § Scope marks\)/);
  assert.match(arch, /`-UNMARKED` confirm, never a silent pass \(D-017, D-018\)/);
  assert.match(arch, /template must emit the marks from Phase 4/);
});
