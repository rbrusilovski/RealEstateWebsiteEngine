// Provenance of the compliance rule data (Phase 2 Step 3.2; roadmap Phase 2 acceptance "Provenance tests").
// Every rule under data/compliance/** carries its own checkable provenance, and its severity follows its
// evidence (PLAN.md A3): no blocker without confidence primary, unverified only as info, and a rule whose
// sources are all secondary [S] at most confirm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { REPO_ROOT } from '../helpers/paths.js';

const COMPLIANCE = path.join(REPO_ROOT, 'data', 'compliance');
const SEVERITY_RANK = { info: 0, warn: 1, confirm: 2, blocker: 3 };

/** Every `.yaml`/`.yml` file under a directory (sorted, POSIX paths relative to the repo). */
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
 * Provenance problems of one compliance rule (raw YAML object), as short messages.
 * @param {any} rule
 * @returns {string[]}
 */
export function provenanceProblems(rule) {
  const problems = [];
  const sources = Array.isArray(rule.sources) ? rule.sources : [];
  if (!sources.some((s) => s && typeof s.url === 'string' && s.url.length > 0 && typeof s.retrieved === 'string' && s.retrieved.length > 0)) {
    problems.push('needs at least one source with url and retrieved');
  }
  if (typeof rule.last_verified !== 'string' || rule.last_verified.length === 0) problems.push('needs last_verified');
  if (typeof rule.verify_note !== 'string' || rule.verify_note.trim().length === 0) problems.push('needs verify_note');
  if (rule.non_suppressible !== true) problems.push('needs non_suppressible: true');
  if (rule.severity === 'blocker' && rule.confidence !== 'primary') problems.push(`blocker needs confidence primary (got ${rule.confidence})`);
  if (rule.confidence === 'unverified' && rule.severity !== 'info') problems.push(`unverified allows info only (got ${rule.severity})`);
  const labels = sources.map((s) => s?.evidence_label);
  if (labels.length > 0 && labels.every((l) => l === 'S') && (SEVERITY_RANK[rule.severity] ?? 0) > SEVERITY_RANK.confirm) {
    problems.push(`a rule with only [S] sources is at most confirm (got ${rule.severity})`);
  }
  return problems;
}

/** Every rule of every compliance data file: `{ file, rule }`. */
function complianceRules() {
  const out = [];
  for (const file of yamlFiles(COMPLIANCE)) {
    const doc = parse(fs.readFileSync(file, 'utf8'));
    for (const rule of doc?.rules ?? []) out.push({ file: path.relative(REPO_ROOT, file).split(path.sep).join('/'), rule });
  }
  return out;
}

test('data/compliance holds the state profiles and their rules', () => {
  const files = yamlFiles(COMPLIANCE).map((f) => path.relative(COMPLIANCE, f).split(path.sep).join('/'));
  for (const f of ['states/CA.yaml', 'states/TX.yaml', 'states/FL.yaml', 'states/NY.yaml', 'states/WA.yaml', 'states/_unsupported.yaml']) {
    assert.ok(files.includes(f), `missing data/compliance/${f}`);
  }
  assert.ok(complianceRules().length >= 5, 'at least the five team-name rules');
});

test('every compliance rule has provenance and a severity its evidence allows', () => {
  const bad = [];
  for (const { file, rule } of complianceRules()) {
    for (const p of provenanceProblems(rule)) bad.push(`${file} ${rule.id}: ${p}`);
  }
  assert.deepEqual(bad, []);
});

test('the provenance check catches each kind of gap', () => {
  const good = {
    id: 'X-RULE', severity: 'blocker', confidence: 'primary', last_verified: '2026-12-15', verify_note: 'Re-read the cited page.',
    non_suppressible: true, sources: [{ title: 'Primary', url: 'https://example.test/', retrieved: '2026-12-15', evidence_label: 'P' }],
  };
  assert.deepEqual(provenanceProblems(good), []);
  const cases = [
    [{ sources: [{ title: 'Ref only', ref: 'docs/research/niche.md', evidence_label: 'P' }] }, /source with url and retrieved/],
    [{ sources: [{ title: 'No date', url: 'https://example.test/', evidence_label: 'P' }] }, /source with url and retrieved/],
    [{ sources: undefined }, /source with url and retrieved/],
    [{ last_verified: undefined }, /needs last_verified/],
    [{ verify_note: ' ' }, /needs verify_note/],
    [{ non_suppressible: false }, /non_suppressible/],
    [{ confidence: 'secondary' }, /blocker needs confidence primary/],
    [{ confidence: 'unverified', severity: 'warn' }, /unverified allows info only/],
    [{ confidence: 'secondary', severity: 'blocker', sources: [{ title: 'Trade press', url: 'https://example.test/', retrieved: '2026-12-15', evidence_label: 'S' }] }, /only \[S\] sources is at most confirm/],
  ];
  for (const [patch, re] of cases) {
    const problems = provenanceProblems({ ...good, ...patch });
    assert.ok(problems.some((p) => re.test(p)), `${JSON.stringify(patch)} -> ${JSON.stringify(problems)}`);
  }
  // [S]-only at confirm is allowed; unverified info is allowed.
  assert.deepEqual(provenanceProblems({ ...good, severity: 'confirm', confidence: 'secondary', sources: [{ title: 'S', url: 'https://example.test/', retrieved: '2026-12-15', evidence_label: 'S' }] }), []);
  assert.deepEqual(provenanceProblems({ ...good, severity: 'info', confidence: 'unverified' }), []);
});
