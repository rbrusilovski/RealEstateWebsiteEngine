// J1-2: the acceptance scripts pin the clock before their first CLI call. Phase 2 Step 6.6: `npm run acceptance`
// runs phase-1.sh then phase-2.sh, and phase-2.sh names every roadmap Phase 2 acceptance criterion beside its
// B-check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../helpers/paths.js';

const read = (...p) => fs.readFileSync(path.join(REPO_ROOT, ...p), 'utf8');

for (const script of ['phase-1.sh', 'phase-2.sh']) {
  test(`${script} exports RE_ENGINE_NOW before the first $CLI use`, () => {
    const lines = read('scripts', 'acceptance', script).split('\n');
    const pin = lines.findIndex((l) => /^export RE_ENGINE_NOW=2026-12-15T12:00:00Z\s*$/.test(l));
    const firstCli = lines.findIndex((l) => /^\s*[^#]*\$CLI\b/.test(l));
    assert.ok(pin >= 0, 'export RE_ENGINE_NOW=2026-12-15T12:00:00Z is missing');
    assert.ok(firstCli >= 0, 'no $CLI use found');
    assert.ok(pin < firstCli, `RE_ENGINE_NOW is set on line ${pin + 1}, after the first $CLI use on line ${firstCli + 1}`);
  });
}

test('npm run acceptance runs phase-1.sh and then phase-2.sh', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts.acceptance, 'bash scripts/acceptance/phase-1.sh && bash scripts/acceptance/phase-2.sh');
});

test('phase-2.sh has B1..B15 with unique ids and ends ALL PASS or exit 1', () => {
  const text = read('scripts', 'acceptance', 'phase-2.sh');
  const ids = [...text.matchAll(/^\s*rc=\$\?; expect "?(B[0-9A-Za-z:$-]+)"? /gm)].map((m) => m[1]);
  const literal = ids.filter((id) => !id.includes('$'));
  assert.equal(new Set(literal).size, literal.length, `duplicate ids: ${literal}`);
  const numbers = new Set(ids.map((id) => Number(id.match(/^B(\d+)/)[1])));
  for (let n = 1; n <= 15; n += 1) assert.ok(numbers.has(n), `B${n} missing`);
  assert.match(text, /^if \[ "\$FAILED" = 0 \]; then echo "ALL PASS"; exit 0; fi\necho "SOME FAILED"; exit 1\n?$/m);
  assert.match(text, /^set -u$/m);
  // No network beyond the install phase-1.sh already does: every node:test run goes through the no-network hook.
  const testDef = text.split('\n').find((l) => l.startsWith('TEST='));
  assert.equal(testDef, 'TEST="node --test --import ./test/setup/no-network.js"');
  assert.ok(!/\bnode --test\b/.test(text.split('\n').filter((l) => !l.startsWith('TEST=')).join('\n')), 'run node:test through $TEST');
});

// Stage 7 Step 7.10: B16 runs the review rounds 2-4 scope regression table through $TEST, commented as a
// regression check rather than a roadmap criterion.
test('phase-2.sh B16:scope-regression runs the scope regression table through $TEST', () => {
  const lines = read('scripts', 'acceptance', 'phase-2.sh').split('\n');
  const at = lines.findIndex((l) => /^rc=\$\?; expect B16:scope-regression 0 "\$rc"$/.test(l));
  assert.ok(at > 0, 'B16:scope-regression check missing');
  assert.match(lines[at - 1], /^\$TEST packages\/cli\/test\/compliance-scope-regression\.test\.js\b/);
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'packages', 'cli', 'test', 'compliance-scope-regression.test.js')));
  let start = at - 2;
  while (start > 0 && lines[start - 1].startsWith('#')) start -= 1;
  const comment = lines.slice(start, at - 1).join(' ');
  assert.match(comment, /rounds 2-4 regression/);
  assert.match(comment, /not a roadmap acceptance criterion/);
});

// Each roadmap Phase 2 acceptance criterion (docs/research/roadmap.md, Phase 2 "Acceptance criteria", including
// the MCP item from section 1.8), by a phrase quoted from the roadmap. The phrase must stand in the roadmap and in
// a comment of phase-2.sh that is followed by a B-check before the next comment.
const CRITERIA = [
  '`re-engine data validate` exits 0.',
  'Provenance tests assert',
  'no `blocker` has confidence other than `primary`',
  'is present with `confidence: unverified` and severity `info`',
  "Each state's good fixture exits 0. Each bad fixture exits 1 with the expected rule IDs (golden tests).",
  'A team-name test table passes, with each case citing its data rule',
  'The fair-housing linter flags at least one term per category, each with a reason and an alternative.',
  'False-positive guard tests pass',
  'Intake for an unsupported state (fixture OR) exits 1 without acknowledgment, and 0 with a warning once acknowledged.',
  'An altered image without an original link: blocker in the CA fixture, warn in the TX fixture.',
  "`--broker-checklist` writes a file that lists every confirm and unverified rule for the site's state.",
  'a test starts the server over stdio, lists its tools and calls each one',
  'the team-name lookup tool returns the same verdicts as the team-name table above',
  'the check tool returns a report equal to `re-engine check --format json` on the same fixture',
  'the registry cross-check passes',
  '`claude plugin validate .` still exits 0',
];

test('phase-2.sh names every roadmap Phase 2 acceptance criterion in a comment beside its B-check', () => {
  const flat = (s) => s.replace(/\s+/g, ' ');
  const roadmap = flat(read('docs', 'research', 'roadmap.md'));
  const lines = read('scripts', 'acceptance', 'phase-2.sh').split('\n');
  const isComment = (l) => /^#(?!!)/.test(l);
  // Comment blocks: consecutive `#` lines, joined, with the index of the line after the block.
  const blocks = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!isComment(lines[i])) continue;
    let j = i;
    while (j < lines.length && isComment(lines[j])) j += 1;
    blocks.push({ text: flat(lines.slice(i, j).map((l) => l.replace(/^# ?/, '')).join(' ')), after: j });
    i = j;
  }
  for (const phrase of CRITERIA) {
    assert.ok(roadmap.includes(phrase), `not in the roadmap: ${phrase}`);
    const block = blocks.find((b) => b.text.includes(phrase));
    assert.ok(block, `no phase-2.sh comment names: ${phrase}`);
    const rest = lines.slice(block.after);
    const next = rest.findIndex(isComment);
    const scope = next < 0 ? rest : rest.slice(0, next);
    assert.ok(scope.some((l) => /expect "?B\d+/.test(l)), `no B-check follows the comment naming: ${phrase}`);
  }
});
