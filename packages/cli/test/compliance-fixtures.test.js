// Compliance fixture runner (Phase 2 Step 3.1; PLAN.md A12): every folder under
// test/fixtures/html/compliance/ is checked against its site and compared with its expect.yaml.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse } from 'yaml';
import { runCli } from '../../../test/helpers/run-cli.js';
import { fixture } from '../../../test/helpers/paths.js';

const COMPLIANCE = fixture('html', 'compliance');
const CLIENTS = fixture('clients');
const EXPECT_KEYS = new Set(['site', 'exit', 'rules', 'warn']);

const idList = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.length > 0);
const idSet = (ids) => [...new Set(ids)].sort();

/** Fixture folders (every directory under test/fixtures/html/compliance/). */
export function fixtureFolders(root = COMPLIANCE) {
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

/**
 * Read and check a fixture folder's expect.yaml; resolve its dist and site folders.
 * @param {string} dir absolute fixture folder
 * @returns {{ dist: string, site: string, exit: number, rules: string[], warn: string[] | null }}
 */
export function loadExpect(dir) {
  const file = path.join(dir, 'expect.yaml');
  if (!fs.existsSync(file)) throw new Error(`${path.basename(dir)}: missing expect.yaml`);
  const doc = parse(fs.readFileSync(file, 'utf8'));
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error(`${path.basename(dir)}: expect.yaml must be a mapping`);
  for (const k of Object.keys(doc)) {
    if (!EXPECT_KEYS.has(k)) throw new Error(`${path.basename(dir)}: unknown expect.yaml key ${k}`);
  }
  if (typeof doc.site !== 'string' || doc.site.length === 0) throw new Error(`${path.basename(dir)}: expect.yaml needs site`);
  if (![0, 1, 2].includes(doc.exit)) throw new Error(`${path.basename(dir)}: expect.yaml exit must be 0, 1 or 2`);
  if (!idList(doc.rules)) throw new Error(`${path.basename(dir)}: expect.yaml rules must be a list of rule ids ([] for none)`);
  if (doc.warn !== undefined && !idList(doc.warn)) throw new Error(`${path.basename(dir)}: expect.yaml warn must be a list of rule ids`);
  const site = doc.site.startsWith('./') ? path.join(dir, doc.site) : path.join(CLIENTS, doc.site);
  const dist = path.join(dir, 'dist');
  if (!fs.existsSync(dist)) throw new Error(`${path.basename(dir)}: missing dist/`);
  if (!fs.existsSync(site)) throw new Error(`${path.basename(dir)}: site ${doc.site} not found`);
  return { dist, site, exit: doc.exit, rules: idSet(doc.rules), warn: doc.warn === undefined ? null : idSet(doc.warn) };
}

const openIds = (report, severities) => idSet(report.findings
  .filter((f) => f.status === 'open' && severities.includes(f.severity))
  .map((f) => f.rule));

test('the compliance fixture folder holds the tx-good case', () => {
  assert.ok(fixtureFolders().includes('tx-good'));
});

test('a fixture folder without expect.yaml (or with a bad one) fails the runner', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 're-compliance-fx-'));
  try {
    const dir = path.join(tmp, 'no-expect');
    fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
    assert.throws(() => loadExpect(dir), /no-expect: missing expect\.yaml/);
    fs.writeFileSync(path.join(dir, 'expect.yaml'), 'site: harbor-solo-tx\nexit: 0\nrules: []\nwarns: []\n');
    assert.throws(() => loadExpect(dir), /unknown expect\.yaml key warns/);
    fs.writeFileSync(path.join(dir, 'expect.yaml'), 'site: harbor-solo-tx\nexit: 0\n');
    assert.throws(() => loadExpect(dir), /rules must be a list/);
    fs.writeFileSync(path.join(dir, 'expect.yaml'), 'site: ./site\nexit: 1\nrules: [X-RULE]\n');
    assert.throws(() => loadExpect(dir), /site \.\/site not found/);
    fs.mkdirSync(path.join(dir, 'site'));
    assert.deepEqual(loadExpect(dir), { dist: path.join(dir, 'dist'), site: path.join(dir, 'site'), exit: 1, rules: ['X-RULE'], warn: null });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

for (const name of fixtureFolders()) {
  test(`compliance fixture ${name}`, () => {
    const exp = loadExpect(path.join(COMPLIANCE, name));
    const r = runCli(['check', exp.dist, '--site', exp.site, '--format', 'json']);
    const detail = () => `stderr: ${r.stderr.slice(0, 2000)}\nfindings: ${JSON.stringify((() => {
      try { return r.json().findings.map((f) => [f.rule, f.severity, f.status, f.location?.file ?? null]); } catch { return r.stdout.slice(0, 2000); }
    })())}`;
    assert.equal(r.code, exp.exit, `${name}: exit code\n${detail()}`);
    const report = r.json();
    assert.deepEqual(openIds(report, ['blocker', 'confirm']), exp.rules, `${name}: open blocker and confirm rule ids\n${detail()}`);
    if (exp.warn) assert.deepEqual(openIds(report, ['warn']), exp.warn, `${name}: open warn rule ids\n${detail()}`);
  });
}
