// J3-1: one bound on findings and report size. Bucket cap (per rule per file and page) at production
// time; report caps (1 000 per rule, 10 000 in total) at report time, after suppressions and
// acknowledgments, with summary and exit code over every finding of the run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { runChecks } from '../src/checks/runner.js';
import { loadCoreRules } from '../src/data/load-data.js';
import { makeFinding, compareFindings, MAX_EVIDENCE_BYTES } from '../src/model/finding.js';
import { buildReport, MAX_REPORT_FINDINGS, MAX_REPORT_FINDINGS_PER_RULE } from '../src/model/report.js';
import { emitReport } from '../src/reporters/emit.js';
import { EngineError } from '../src/util/errors.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { makeAjv } from '../../../test/helpers/ajv.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';

const NOW = '2026-12-15T12:00:00.000Z';
const ENV = { RE_ENGINE_NOW: NOW };
const HARBOR = fixture('clients/harbor-solo-tx');
const MINIMAL = 'test/fixtures/html/minimal';
const of = (rep, rule) => rep.findings.filter((f) => f.rule === rule);
const isOverflow = (f) => / more [A-Z0-9-]+ findings? in .* left out/.test(f.message);
const SUPP_ENTRY = (rule, target) => [
  `  - rule: ${rule}`, `    target: ${target}`,
  '    justification: Brief signature move, the template repeats this on purpose across these pages.',
  '    brief_ref: signature_move', '    added_by: Fixture Operator', '    date: 2026-12-15',
];
const writeSuppressions = (site, entries) => fs.writeFileSync(path.join(site, 'suppressions.yaml'),
  ['schema_version: 1', 'fixture: true', 'suppressions:', ...entries.flat(), ''].join('\n'));
const plugin = (id, rules, run) => ({ id, title: id, tags: ['fake'], inputs: ['dist'], rules, run });

/** Run `check` on the minimal dist with a fake engine root, optional site edits and extra plugins. */
async function check({ rules, plugins, site: editSite, args = [] }) {
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml(rules) });
  const site = editSite ? copyFixture(HARBOR) : null;
  try {
    if (site) editSite(site);
    const r = await main(['check', MINIMAL, ...(site ? ['--site', site] : []), '--format', 'json', ...args],
      { env: { ...ENV, RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, ...plugins] });
    assert.doesNotMatch(r.stderr, /internal error/);
    return { ...r, report: r.stdout ? JSON.parse(r.stdout) : null };
  } finally {
    if (site) removeCopy(site);
    removeEngineRoot(root);
  }
}

// ---- T1: the bucket is (rule, root, file, page) ----

test('J3-1 T1(a): one rule on 150 pages located by page alone -> 150 findings, no overflow', async () => {
  const p = plugin('fake.pages', ['FAKE-PAGE'], (ctx) => {
    for (let i = 0; i < 150; i += 1) ctx.report('FAKE-PAGE', { message: `page ${i}`, location: { page: `/p${i}/` } });
  });
  const r = await check({ rules: [{ id: 'FAKE-PAGE', check: 'fake.pages', severity: 'warn' }], plugins: [p], args: ['--only', 'fake.pages'] });
  const fs1 = of(r.report, 'FAKE-PAGE');
  assert.equal(fs1.length, 150);
  assert.ok(!fs1.some(isOverflow));
  assert.equal(new Set(fs1.map((f) => f.location.page)).size, 150);
});

test('J3-1 T1(b): 150 findings of one rule on one page -> 101, the overflow located at that page only', async () => {
  const p = plugin('fake.one', ['FAKE-ONE'], (ctx) => {
    for (let i = 0; i < 150; i += 1) ctx.report('FAKE-ONE', { message: `n ${i}`, location: { page: '/p1/', selector: `li:nth-child(${i})`, line: i + 1 }, key: `k${i}` });
  });
  const r = await check({ rules: [{ id: 'FAKE-ONE', check: 'fake.one', severity: 'warn' }], plugins: [p], args: ['--only', 'fake.one'] });
  const fs1 = of(r.report, 'FAKE-ONE');
  assert.equal(fs1.length, 101);
  const over = fs1.filter(isOverflow);
  assert.equal(over.length, 1);
  assert.equal(over[0].message, '50 more FAKE-ONE findings in /p1/ were left out (at most 100 findings of one rule per file and page are reported)');
  assert.deepEqual(over[0].location, { root: 'dist', file: null, page: '/p1/', line: null, column: null, selector: null, field: null, excerpt: null });
  assert.deepEqual(over[0].evidence, { left_out: 50, limit: 100 });
});

test('J3-1 T1(c, d): a page suppression covers its own page\'s bucket and overflow only; a selector suppression never covers an overflow', async () => {
  const p = plugin('fake.block', ['FAKE-BLOCK'], (ctx) => {
    for (const page of ['/p100/', '/p101/']) {
      for (let i = 0; i < 150; i += 1) ctx.report('FAKE-BLOCK', { message: `b ${i}`, location: { page }, key: `k${i}` });
    }
    for (let i = 0; i < 150; i += 1) ctx.report('FAKE-BLOCK', { message: `s ${i}`, location: { page: '/p200/', selector: 'h2.repeat' }, key: `s${i}` });
  });
  const r = await check({
    rules: [{ id: 'FAKE-BLOCK', check: 'fake.block', severity: 'blocker' }],
    plugins: [p],
    args: ['--only', 'fake.block'],
    site: (s) => writeSuppressions(s, [SUPP_ENTRY('FAKE-BLOCK', '{ page: "/p100/" }'), SUPP_ENTRY('FAKE-BLOCK', '{ page: "/p200/", selector: "h2.repeat" }')]),
  });
  assert.equal(r.exitCode, 1);
  const fb = of(r.report, 'FAKE-BLOCK');
  const onPage = (page) => fb.filter((f) => f.location.page === page);
  // (c) /p100/: its 100 findings and its overflow suppressed; /p101/: everything open, overflow included.
  assert.equal(onPage('/p100/').length, 101);
  assert.ok(onPage('/p100/').every((f) => f.status === 'suppressed'));
  const over101 = onPage('/p101/').filter(isOverflow);
  assert.equal(over101.length, 1);
  assert.equal(over101[0].status, 'open');
  assert.ok(onPage('/p101/').every((f) => f.status === 'open'));
  // (d) /p200/: the selector target matches every kept member, but the overflow (selector null) stays open.
  const p200 = onPage('/p200/');
  assert.equal(p200.filter((f) => !isOverflow(f) && f.status === 'suppressed').length, 100);
  const over200 = p200.filter(isOverflow);
  assert.equal(over200.length, 1);
  assert.equal(over200[0].status, 'open');
  assert.equal(over200[0].location.selector, null);
  assert.equal(of(r.report, 'SUPPRESSION-UNUSED').length, 0);
});

// ---- T2: the data loader uses the bucket cap ----

function tempDir(prefix) { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); }
const goodNote = () => fs.readFileSync(fixture('knowledge/good-note.md'), 'utf8');
const noteWithRuleIds = (ids) => goodNote().replace('fixture: true\n---', `fixture: true\nrule_ids: [${ids.join(', ')}]\n---`);

test('J3-1 T2(a): a knowledge note with 150 unknown rule_ids -> 101 DATA-UNKNOWN-REF, overflow "50 more"', async () => {
  const dir = tempDir('re-engine-kn-');
  try {
    const file = path.join(dir, 'note.md');
    fs.writeFileSync(file, noteWithRuleIds(Array.from({ length: 150 }, (_, i) => `UNKNOWN-${i}`)));
    const r = await main(['data', 'validate', file, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.equal(r.exitCode, 1, r.stderr);
    const refs = of(JSON.parse(r.stdout), 'DATA-UNKNOWN-REF');
    assert.equal(refs.length, 101);
    const over = refs.filter(isOverflow);
    assert.equal(over.length, 1);
    assert.match(over[0].message, /^50 more DATA-UNKNOWN-REF findings in .*note\.md were left out/);
    assert.equal(over[0].location.line, null);
    assert.equal(over[0].location.field, null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J3-1 T2(b): a note under 5 MB with 300 000 unknown rule_ids -> data validate exit 1 with a report in each format', async () => {
  const dir = tempDir('re-engine-kn-');
  try {
    const file = path.join(dir, 'note.md');
    fs.writeFileSync(file, noteWithRuleIds(Array.from({ length: 300000 }, (_, i) => `U-${i}`)));
    assert.ok(fs.statSync(file).size < 5 * 1024 * 1024);
    const out = path.join(dir, 'out');
    const r = await main(['data', 'validate', file, '--format', 'json', '--out-dir', out], { env: ENV, cwd: REPO_ROOT });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 1, r.stderr);
    const rep = JSON.parse(r.stdout);
    assert.equal(of(rep, 'DATA-UNKNOWN-REF').length, 101);
    assert.ok(of(rep, 'DATA-UNKNOWN-REF').some((f) => /^299900 more DATA-UNKNOWN-REF findings/.test(f.message)));
    assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8')).result.exit_code, 1);
    assert.match(fs.readFileSync(path.join(out, 'report.md'), 'utf8'), /^# re-engine data validate report/);
    const md = await main(['data', 'validate', file], { env: ENV, cwd: REPO_ROOT });
    assert.equal(md.exitCode, 1, md.stderr);
    assert.match(md.stdout, /299900 more DATA-UNKNOWN-REF findings/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J3-1 T2(c): a data file with 120 000 invalid rules -> exit 1 with a report, at most 101 findings per DATA-* rule', async () => {
  const dir = tempDir('re-engine-data-');
  try {
    const good = fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8');
    const meta = good.slice(0, good.indexOf('rules:'));
    const rules = Array.from({ length: 120000 }, (_, i) => `  - {id: X${i}, bogus: 1}`).join('\n');
    const file = path.join(dir, 'many.yaml');
    fs.writeFileSync(file, `${meta}rules:\n${rules}\n`);
    assert.ok(fs.statSync(file).size < 5 * 1024 * 1024);
    const r = await main(['data', 'validate', file, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 1, r.stderr);
    const rep = JSON.parse(r.stdout);
    const per = new Map();
    for (const f of rep.findings) per.set(f.rule, (per.get(f.rule) ?? 0) + 1);
    assert.ok(per.size > 0);
    for (const [rule, n] of per) {
      assert.match(rule, /^DATA-/);
      assert.ok(n <= 101, `${rule}: ${n}`);
    }
    assert.ok(rep.findings.some(isOverflow));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---- T3: many files ----

test('J3-1 T3(a): 120 pages with 120 parse errors each -> exit 0, 1 000 HTML-PARSE-ERROR kept plus REPORT-TRUNCATED, summary counts all', async () => {
  const dist = tempDir('re-engine-dist-');
  try {
    for (let i = 0; i < 120; i += 1) {
      const d = path.join(dist, `p${i}`);
      fs.mkdirSync(d);
      fs.writeFileSync(path.join(d, 'index.html'), `<!doctype html><html lang="en"><head><title>P${i}</title></head><body><h1>P${i}</h1>${'</>'.repeat(120)}</body></html>`);
    }
    const r = await main(['check', dist, '--only', 'core.html-basics', '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 0, r.stderr);
    const rep = JSON.parse(r.stdout);
    assert.equal(of(rep, 'HTML-PARSE-ERROR').length, 1000);
    const t = of(rep, 'REPORT-TRUNCATED');
    assert.equal(t.length, 1);
    assert.equal(t[0].severity, 'warn');
    assert.equal(t[0].status, 'open');
    assert.equal(t[0].evidence.left_out, 120 * 101 - 1000);
    assert.equal(t[0].message, '11 120 findings were left out of this report (at most 1 000 per rule and 10 000 in total); 0 of them are open blocker or confirm findings; the summary and exit code count every finding');
    const otherWarn = rep.findings.filter((f) => f.status === 'open' && f.severity === 'warn' && f.rule !== 'HTML-PARSE-ERROR' && f.rule !== 'REPORT-TRUNCATED').length;
    assert.equal(rep.summary.warn, 12120 + 1 + otherWarn);
    const schema = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'packages/cli/schema/report.schema.json'), 'utf8'));
    const validate = makeAjv().compile(schema);
    assert.ok(validate(rep), JSON.stringify(validate.errors));
  } finally { fs.rmSync(dist, { recursive: true, force: true }); }
});

test('J3-1 T3(b): a plugin reporting 101 findings on each of 3 000 pages (no files) through runChecks -> a report, at most 10 001 findings', async () => {
  // 303 000 findings flow through runPlugins (`own`, `run.findings`) and, with --site, `final`: lists far
  // above the measured spread limit (about 130 000), so a spread revert of any of the three loops crashes.
  const PAGES = 3000;
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([{ id: 'FAKE-BULK', check: 'fake.bulk', severity: 'warn' }]) });
  const bulk = plugin('fake.bulk', ['FAKE-BULK'], (ctx) => {
    for (let p = 0; p < PAGES; p += 1) {
      for (let i = 0; i < 101; i += 1) ctx.report('FAKE-BULK', { message: `b ${i}`, location: { page: `/p${p}/` }, key: `k${i}` });
    }
  });
  try {
    const rep = await runChecks({
      engineRoot: root, now: new Date(NOW), dist: path.join(REPO_ROOT, MINIMAL), site: HARBOR, only: ['fake.bulk'],
    }, { plugins: [...defaultPlugins, bulk] });
    assert.ok(rep.findings.length <= MAX_REPORT_FINDINGS + 1, String(rep.findings.length));
    assert.equal(of(rep, 'FAKE-BULK').length, MAX_REPORT_FINDINGS_PER_RULE);
    assert.equal(of(rep, 'REPORT-TRUNCATED').length, 1);
    assert.equal(rep.checks.find((c) => c.id === 'fake.bulk').findings, PAGES * 101);
    const otherWarn = rep.findings.filter((f) => f.status === 'open' && f.severity === 'warn' && f.rule !== 'FAKE-BULK' && f.rule !== 'REPORT-TRUNCATED').length;
    assert.equal(rep.summary.warn, PAGES * 101 + 1 + otherWarn);
    assert.equal(rep.result.exit_code, 0);
  } finally { removeEngineRoot(root); }
});

// ---- T4: suppressions, acknowledgments and exit codes are computed before the cut ----

const fifteenPages = (rule) => (ctx) => {
  for (let p = 0; p < 15; p += 1) {
    for (let i = 0; i < 100; i += 1) ctx.report(rule, { message: `${rule} ${i}`, location: { page: `/p${p}/` }, key: `k${i}` });
  }
};

test('J3-1 T4(a): 1 500 suppressible blocker findings all covered by one page glob -> exit 0, no SUPPRESSION-UNUSED, all counted as suppressed', async () => {
  const r = await check({
    rules: [{ id: 'FAKE-SB', check: 'fake.sb', severity: 'blocker' }],
    plugins: [plugin('fake.sb', ['FAKE-SB'], fifteenPages('FAKE-SB'))],
    args: ['--only', 'fake.sb'],
    site: (s) => writeSuppressions(s, [SUPP_ENTRY('FAKE-SB', '{ page: "/p*/" }')]),
  });
  assert.equal(r.exitCode, 0, r.stdout);
  assert.equal(r.report.result.status, 'pass');
  assert.equal(of(r.report, 'SUPPRESSION-UNUSED').length, 0);
  assert.equal(of(r.report, 'REPORT-TRUNCATED').length, 1);
  assert.equal(r.report.summary.suppressed, 1500);
  assert.equal(r.report.summary.blocker, 0);
  assert.equal(of(r.report, 'FAKE-SB').length, 1000);
});

test('J3-1 T4(b): the same 1 500 blocker findings without the suppression -> exit 1, summary.blocker counts all', async () => {
  const r = await check({
    rules: [{ id: 'FAKE-SB', check: 'fake.sb', severity: 'blocker' }],
    plugins: [plugin('fake.sb', ['FAKE-SB'], fifteenPages('FAKE-SB'))],
    args: ['--only', 'fake.sb'],
  });
  assert.equal(r.exitCode, 1);
  assert.equal(r.report.summary.blocker, 1500);
  const t = of(r.report, 'REPORT-TRUNCATED')[0];
  assert.equal(t.evidence.open_blocker_or_confirm, 500);
  assert.deepEqual(t.evidence.by_rule, [{ rule: 'FAKE-SB', severity: 'blocker', left_out: 500, open: 500 }]);
  assert.match(t.message, /; 500 of them are open blocker or confirm findings;/);
});

test('J3-1 T4(c): 1 500 confirm findings all acknowledged by a glob -> exit 0, no ACK-UNUSED', async () => {
  const r = await check({
    rules: [{ id: 'FAKE-CF', check: 'fake.cf', severity: 'confirm' }],
    plugins: [plugin('fake.cf', ['FAKE-CF'], fifteenPages('FAKE-CF'))],
    args: ['--only', 'fake.cf'],
    site: (s) => editYaml(path.join(s, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], {
      acknowledged: [{ rule: 'FAKE-CF', target: '/p*/', by: 'Fixture Broker', role: 'broker', date: '2026-12-15', note: 'Reviewed with the broker of record.' }],
    })),
  });
  assert.equal(r.exitCode, 0, r.stdout);
  assert.equal(of(r.report, 'ACK-UNUSED').length, 0);
  assert.equal(r.report.summary.acknowledged, 1500);
  assert.equal(r.report.summary.confirm, 0);
  assert.equal(of(r.report, 'REPORT-TRUNCATED').length, 1);
});

test('J3-1 T4(d): a suppression naming REPORT-TRUNCATED -> SUPPRESSION-NOT-ALLOWED; the truncation finding stays open', async () => {
  const r = await check({
    rules: [{ id: 'FAKE-SB', check: 'fake.sb', severity: 'warn' }],
    plugins: [plugin('fake.sb', ['FAKE-SB'], fifteenPages('FAKE-SB'))],
    args: ['--only', 'fake.sb'],
    site: (s) => writeSuppressions(s, [SUPP_ENTRY('REPORT-TRUNCATED', '{ page: "/**" }')]),
  });
  assert.equal(of(r.report, 'SUPPRESSION-NOT-ALLOWED').length, 1);
  const t = of(r.report, 'REPORT-TRUNCATED');
  assert.equal(t.length, 1);
  assert.equal(t[0].status, 'open');
  assert.equal(t[0].non_suppressible, true);
  assert.equal(t[0].location.root, 'engine');
});

test('J3-1 T4(e): buildReport with injected limits keeps findings in selection order; result and summary equal the uncut run', () => {
  const core = loadCoreRules(REPO_ROOT);
  const meta = (id, severity) => ({ id, severity, category: 'quality', check: 'fake', confidence: 'engine', non_suppressible: false });
  const mk = (id, severity, n, status = 'open') => Array.from({ length: n }, (_, i) => {
    const f = makeFinding(meta(id, severity), { message: `${id} ${status} ${i}`, location: { root: 'dist', file: `f${String(i).padStart(2, '0')}.html` }, key: status });
    f.status = status;
    if (status === 'suppressed') f.suppression = { justification: 'j', brief_ref: 'signature_move', added_by: 'x', date: '2026-12-15', expires: null };
    if (status === 'acknowledged') f.acknowledgment = { by: 'b', role: 'broker', date: '2026-12-15', note: 'n' };
    return f;
  });
  const all = () => [
    ...mk('A-BLOCK', 'blocker', 3, 'suppressed'), ...mk('A-BLOCK', 'blocker', 8),
    ...mk('B-CONFIRM', 'confirm', 4, 'acknowledged'), ...mk('B-CONFIRM', 'confirm', 4),
    ...mk('C-WARN', 'warn', 6), ...mk('D-INFO', 'info', 2),
    ...Array.from({ length: 12 }, (_, i) => mk(`E-INFO-${String(i).padStart(2, '0')}`, 'info', 1)).flat(),
  ];
  const base = { kind: 'check', now: new Date(NOW), rules: core };
  const full = buildReport({ ...base, findings: all(), limits: { perRule: Infinity, total: Infinity } });
  const cut = buildReport({ ...base, findings: all(), limits: { perRule: 5, total: 12 } });
  assert.equal(full.findings.length, 39);
  assert.ok(!full.findings.some((f) => f.rule === 'REPORT-TRUNCATED'));
  // Result and summary equal, apart from the truncation finding's own warn.
  assert.deepEqual(cut.result, full.result);
  assert.deepEqual(cut.result, { status: 'fail', exit_code: 1 });
  assert.deepEqual(cut.summary, { ...full.summary, warn: full.summary.warn + 1 });
  // Selection: open first, then compareFindings: 5 open A (per-rule limit), 4 open B, 3 open C = 12.
  const kept = cut.findings.filter((f) => f.rule !== 'REPORT-TRUNCATED');
  assert.equal(kept.length, 12);
  const tally = (list) => list.map((f) => `${f.rule}:${f.status}`).reduce((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {});
  assert.deepEqual(tally(kept), { 'A-BLOCK:open': 5, 'B-CONFIRM:open': 4, 'C-WARN:open': 3 });
  // Kept findings are the first of each rule in compareFindings order, with unchanged ids, output in that order.
  const fullOpen = (rule, n) => full.findings.filter((f) => f.rule === rule && f.status === 'open').slice(0, n).map((f) => f.id);
  assert.deepEqual(kept.map((f) => f.id), [...fullOpen('A-BLOCK', 5), ...fullOpen('B-CONFIRM', 4), ...fullOpen('C-WARN', 3)]);
  assert.deepEqual(cut.findings.map((f) => f.id), [...fullOpen('A-BLOCK', 5), ...fullOpen('B-CONFIRM', 4), ...cut.findings.filter((f) => f.rule === 'REPORT-TRUNCATED' || f.rule === 'C-WARN').map((f) => f.id)]);
  const t = cut.findings.find((f) => f.rule === 'REPORT-TRUNCATED');
  assert.equal(t.status, 'open');
  assert.equal(t.fix, 'Fix the cause of the most frequent findings (evidence.by_rule lists them; often one template) and run again; the left-out findings are listed once fewer remain.');
  assert.ok(!t.fix.includes('--only'), 'REPORT-TRUNCATED fix must not advise --only (J4-1)');
  assert.ok(!('truncated' in t.evidence), 'evidence was replaced by the size guard');
  assert.ok(Buffer.byteLength(JSON.stringify(t.evidence)) <= MAX_EVIDENCE_BYTES);
  assert.equal(t.evidence.left_out, 27);
  assert.equal(t.evidence.open_blocker_or_confirm, 3);
  assert.equal(t.evidence.limit_per_rule, 5);
  assert.equal(t.evidence.limit_total, 12);
  assert.equal(t.evidence.by_rule.length, 10);
  // Rules with open blocker/confirm findings left out first, then by count.
  assert.deepEqual(t.evidence.by_rule.slice(0, 4), [
    { rule: 'A-BLOCK', severity: 'blocker', left_out: 6, open: 3 },
    { rule: 'B-CONFIRM', severity: 'confirm', left_out: 4, open: 0 },
    { rule: 'C-WARN', severity: 'warn', left_out: 3, open: 3 },
    { rule: 'D-INFO', severity: 'info', left_out: 2, open: 2 },
  ]);
  assert.deepEqual(t.evidence.other_rules, { rules: 6, left_out: 6, open: 6 });
  assert.equal(t.message, '27 findings were left out of this report (at most 5 per rule and 12 in total); 3 of them are open blocker or confirm findings; the summary and exit code count every finding');
  // No cut: no truncation finding, and the default limits are 1 000 / 10 000.
  const small = buildReport({ ...base, findings: mk('C-WARN', 'warn', 3) });
  assert.ok(!small.findings.some((f) => f.rule === 'REPORT-TRUNCATED'));
  assert.equal(MAX_REPORT_FINDINGS_PER_RULE, 1000);
  assert.equal(MAX_REPORT_FINDINGS, 10000);
});

test('J4-4: a cut report whose selection order differs from sort order stays sorted; REPORT-TRUNCATED sits in sort order, not last', () => {
  const core = loadCoreRules(REPO_ROOT);
  const meta = (id, severity) => ({ id, severity, category: 'quality', check: 'fake', confidence: 'engine', non_suppressible: false });
  const mk = (id, severity, files, status = 'open') => files.map((file) => {
    const f = makeFinding(meta(id, severity), { message: `${id} ${status} ${file}`, location: { root: 'dist', file }, key: status });
    f.status = status;
    if (status === 'suppressed') f.suppression = { justification: 'j', brief_ref: 'signature_move', added_by: 'x', date: '2026-12-15', expires: null };
    if (status === 'acknowledged') f.acknowledgment = { by: 'b', role: 'broker', date: '2026-12-15', note: 'n' };
    return f;
  });
  // Suppressed and acknowledged findings interleave by file with open ones of the same rule and sort before
  // the open warn and info findings, so selection order (open first) differs from sort order. Z-INFO's
  // per-rule limit forces the cut; the total limit keeps every other finding.
  const all = () => [
    ...mk('A-BLOCK', 'blocker', ['a1.html', 'a3.html'], 'suppressed'), ...mk('A-BLOCK', 'blocker', ['a2.html', 'a4.html']),
    ...mk('B-CONFIRM', 'confirm', ['b1.html'], 'acknowledged'), ...mk('B-CONFIRM', 'confirm', ['b2.html']),
    ...mk('C-WARN', 'warn', ['c1.html', 'c2.html']), ...mk('D-INFO', 'info', ['d1.html', 'd2.html']),
    ...mk('Z-INFO', 'info', ['z1.html', 'z2.html', 'z3.html', 'z4.html', 'z5.html', 'z6.html']),
  ];
  const cut = buildReport({ kind: 'check', now: new Date(NOW), rules: core, findings: all(), limits: { perRule: 4, total: 100 } });
  const t = cut.findings.find((f) => f.rule === 'REPORT-TRUNCATED');
  assert.ok(t, 'no REPORT-TRUNCATED');
  assert.equal(t.evidence.left_out, 2);
  assert.equal(cut.findings.length, 16 - 2 + 1);
  // The kept set includes the suppressed and acknowledged findings, so selection order is not sort order.
  assert.equal(cut.findings.filter((f) => f.status !== 'open').length, 3);
  assert.ok(cut.findings.every((f, i, a) => i === 0 || compareFindings(a[i - 1], f) <= 0),
    cut.findings.map((f) => `${f.rule}:${f.status}:${f.location.file ?? '-'}`).join(' '));
  const tIndex = cut.findings.indexOf(t);
  assert.ok(cut.findings.some((f) => f !== t && compareFindings(t, f) < 0), 'fixture needs a kept finding sorting after the truncation finding');
  assert.notEqual(tIndex, cut.findings.length - 1, 'REPORT-TRUNCATED was appended instead of placed in sort order');
  assert.deepEqual(cut.findings.slice(tIndex - 2, tIndex + 2).map((f) => f.rule), ['C-WARN', 'C-WARN', 'REPORT-TRUNCATED', 'D-INFO']);
});

// ---- T5: rendering ----

test('J3-1 T5: only the requested format is rendered; a rendering RangeError is an EngineError naming the finding count', () => {
  const report = buildReport({ kind: 'data-validate', now: new Date(NOW), rules: loadCoreRules(REPO_ROOT) });
  const broken = { ...report, toJSON() { throw new Error('json must not be rendered'); } };
  assert.match(emitReport(broken, { format: 'md' }), /^# re-engine data validate report/);
  const huge = { ...report, findings: new Array(7), toJSON() { throw new RangeError('Invalid string length'); } };
  assert.throws(() => emitReport(huge, { format: 'json' }), (e) => e instanceof EngineError && e.message === 'report too large to render (7 findings)');
  const dir = tempDir('re-engine-out-');
  try {
    assert.throws(() => emitReport(huge, { format: 'md', outDir: dir }), (e) => e instanceof EngineError && /report too large to render \(7 findings\)/.test(e.message));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---- T6: fixtureFlags over a very long list ----

test('J3-1 T6: a content entry holding 200 000 { fixture: true } items -> check --release exit 1 with one FIXTURE-CONTENT for that file', async () => {
  const site = copyFixture(HARBOR);
  try {
    const f = path.join(site, 'content/people/maren-okafor.md');
    const many = Array.from({ length: 200000 }, () => '{fixture: true}').join(', ');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('languages: [English, Spanish]', `languages: [English, Spanish]\nflags_list: [${many}]`));
    const r = await main(['check', MINIMAL, '--site', site, '--release', '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 1, r.stderr);
    const rep = JSON.parse(r.stdout);
    const fx = rep.findings.filter((x) => x.rule === 'FIXTURE-CONTENT' && x.location.file === 'content/people/maren-okafor.md');
    assert.equal(fx.length, 1);
    assert.ok(fx[0].evidence.flags >= 200000, String(fx[0].evidence.flags));
  } finally { removeCopy(site); }
});
