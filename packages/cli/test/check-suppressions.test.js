import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { resolveBriefRef, parseBriefRef, targetMatches } from '../src/suppressions/apply.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };

/** check <dist> --site <harbor copy with suppressions.yaml = fixture or text>. */
async function withSuppressions(supp, dist = 'test/fixtures/html/core/two-h1', format = 'json') {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    const text = supp.endsWith('.yaml') ? fs.readFileSync(fixture(`suppressions/${supp}`), 'utf8') : supp;
    fs.writeFileSync(path.join(site, 'suppressions.yaml'), text);
    const r = await main(['check', dist, '--site', site, '--format', format], { env: ENV, cwd: REPO_ROOT });
    return { ...r, report: format === 'json' && r.stdout ? JSON.parse(r.stdout) : null };
  } finally { removeCopy(site); }
}
const byRule = (rep, rule) => rep.findings.filter((f) => f.rule === rule);

test('valid suppression: HTML-ONE-H1 suppressed, exit 0, listed under Suppressed', async () => {
  const r = await withSuppressions('valid.yaml');
  assert.equal(r.exitCode, 0);
  const [f] = byRule(r.report, 'HTML-ONE-H1');
  assert.equal(f.status, 'suppressed');
  assert.equal(f.suppression.brief_ref, 'signature_move');
  assert.equal(f.suppression.expires, null);
  assert.equal(r.report.summary.suppressed, 1);
  const md = await withSuppressions('valid.yaml', 'test/fixtures/html/core/two-h1', 'md');
  assert.match(md.stdout, /## Suppressed\n- `HTML-ONE-H1` index\.html:9:1 \(page \/, selector h1\)/);
  assert.match(md.stdout, /Suppressed: Brief signature move/);
});

test('no justification -> SUPPRESSION-INVALID and the HTML-ONE-H1 finding stays open -> exit 1', async () => {
  const r = await withSuppressions('no-justification.yaml');
  assert.equal(r.exitCode, 1);
  const [inv] = byRule(r.report, 'SUPPRESSION-INVALID');
  assert.match(inv.message, /justification/);
  assert.equal(inv.location.root, 'site');
  assert.equal(inv.location.file, 'suppressions.yaml');
  assert.equal(inv.location.line, 4);
  assert.equal(byRule(r.report, 'HTML-ONE-H1')[0].status, 'open');
});

test('short justification, bad brief_ref and expired entries are SUPPRESSION-INVALID; the finding stays open', async () => {
  for (const [file, re] of [['short-justification.yaml', /justification/], ['bad-brief-ref.yaml', /brief_ref palette\.secret does not exist/], ['expired.yaml', /expired on 2026-01-01/]]) {
    const r = await withSuppressions(file);
    assert.equal(r.exitCode, 1, file);
    const inv = byRule(r.report, 'SUPPRESSION-INVALID');
    assert.equal(inv.length, 1, file);
    assert.match(inv[0].message, re, file);
    assert.equal(byRule(r.report, 'HTML-ONE-H1')[0].status, 'open', file);
  }
});

test('non-suppressible HTML-LANG suppressed -> finding still an open blocker + SUPPRESSION-NOT-ALLOWED -> exit 1', async () => {
  const r = await withSuppressions('non-suppressible.yaml', 'test/fixtures/html/core/missing-lang');
  assert.equal(r.exitCode, 1);
  const [lang] = byRule(r.report, 'HTML-LANG');
  assert.equal(lang.status, 'open');
  assert.equal(lang.severity, 'blocker');
  const [na] = byRule(r.report, 'SUPPRESSION-NOT-ALLOWED');
  assert.equal(na.severity, 'warn');
});

test('unused suppression -> SUPPRESSION-UNUSED info', async () => {
  const r = await withSuppressions('unused.yaml');
  assert.equal(r.exitCode, 1);
  assert.equal(byRule(r.report, 'SUPPRESSION-UNUSED')[0].severity, 'info');
  assert.equal(byRule(r.report, 'HTML-ONE-H1')[0].status, 'open');
});

test('brief_ref: constructor, __proto__ and out-of-range indices do not resolve (C8); unknown rule is invalid', async () => {
  const entry = (ref, rule = 'HTML-ONE-H1') => `schema_version: 1\nsuppressions:\n  - rule: ${rule}\n    target:\n      page: "/"\n    justification: Brief signature move, the tide-table schedule repeats the street name.\n    brief_ref: ${ref}\n    added_by: Fixture Operator\n    date: 2026-12-15\n`;
  for (const ref of ['constructor', 'attributes[9].word', 'signature_move.description.length']) {
    const r = await withSuppressions(entry(ref));
    assert.equal(byRule(r.report, 'SUPPRESSION-INVALID').length, 1, ref);
  }
  const ok = await withSuppressions(entry('attributes[0].word'));
  assert.equal(ok.exitCode, 0);
  const unknown = await withSuppressions(entry('signature_move', 'NOPE-RULE'));
  assert.match(byRule(unknown.report, 'SUPPRESSION-INVALID')[0].message, /NOPE-RULE is not a known rule/);
  assert.equal(resolveBriefRef({ a: [{ b: 1 }] }, 'a[0].b'), true);
  assert.equal(resolveBriefRef({ a: [] }, 'a[0]'), false);
  assert.equal(resolveBriefRef({}, '__proto__'), false);
  assert.equal(resolveBriefRef({}, 'Bad'), false);
  assert.deepEqual(parseBriefRef('a.b[2].c'), ['a', 'b', 2, 'c']);
});

test('target matching: finding id, page/file globs, selector; all given keys must match', () => {
  const f = { id: 'HTML-ONE-H1#abc', location: { page: '/about/', file: 'about/index.html', selector: 'h1' } };
  assert.ok(targetMatches({ finding: 'HTML-ONE-H1#abc' }, f));
  assert.ok(targetMatches({ page: '/about/*' }, f) || targetMatches({ page: '/about/' }, f));
  assert.ok(targetMatches({ file: '**/index.html', selector: 'h1' }, f));
  assert.ok(!targetMatches({ file: '**/index.html', selector: 'h2' }, f));
  assert.ok(!targetMatches({ finding: 'other' }, f));
  assert.ok(!targetMatches({ page: '/x/' }, { ...f, location: { ...f.location, page: null } }));
});

test('suppressions without a brief are invalid', async () => {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    fs.rmSync(path.join(site, 'brief.yaml'));
    fs.copyFileSync(fixture('suppressions/valid.yaml'), path.join(site, 'suppressions.yaml'));
    const r = await main(['check', 'test/fixtures/html/core/two-h1', '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const rep = JSON.parse(r.stdout);
    assert.match(byRule(rep, 'SUPPRESSION-INVALID')[0].message, /no valid brief\.yaml/);
    assert.equal(byRule(rep, 'BRIEF-UNAPPROVED-CHECK').length, 1);
  } finally { removeCopy(site); }
});

test('J1-10: duplicate fingerprints get final ids before suppressions and acknowledgments match', async () => {
  const { defaultPlugins } = await import('../src/checks/index.js');
  const { makeEngineRoot, removeEngineRoot, fakeRulesYaml } = await import('../../../test/helpers/engine-root.js');
  const { editYaml } = await import('../../../test/helpers/fixture-copy.js');
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([
    { id: 'FAKE-DUP', check: 'fake.dup', severity: 'blocker' },
    { id: 'FAKE-DUPCONFIRM', check: 'fake.dup', severity: 'confirm' },
  ]) });
  // Same rule, same location fields and key -> same fingerprint; lines differ so the order is fixed.
  const dup = {
    id: 'fake.dup', title: 'Dup', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-DUP', 'FAKE-DUPCONFIRM'],
    run(ctx) {
      for (const rule of ['FAKE-DUP', 'FAKE-DUPCONFIRM']) {
        ctx.report(rule, { message: 'first', location: { file: 'index.html', line: 1 } });
        ctx.report(rule, { message: 'second', location: { file: 'index.html', line: 2 } });
      }
    },
  };
  const go = async ({ supp, acks }) => {
    const site = copyFixture(fixture('clients/harbor-solo-tx'));
    try {
      if (supp) fs.writeFileSync(path.join(site, 'suppressions.yaml'), supp);
      if (acks) editYaml(path.join(site, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], { acknowledged: acks }));
      const r = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--format', 'json', '--only', 'fake.dup'], {
        env: { ...ENV, RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, dup],
      });
      return JSON.parse(r.stdout);
    } finally { removeCopy(site); }
  };
  try {
    const base = await go({});
    const ids = byRule(base, 'FAKE-DUP').map((f) => [f.message, f.id]);
    assert.equal(ids.length, 2);
    const [[, first], [, second]] = ids;
    assert.equal(second, `${first}-2`);
    const cids = byRule(base, 'FAKE-DUPCONFIRM').map((f) => f.id);
    const supp = (finding) => `schema_version: 1\nsuppressions:\n  - rule: FAKE-DUP\n    target:\n      finding: "${finding}"\n    justification: Brief signature move, this duplicate is the intended repeated element.\n    brief_ref: signature_move\n    added_by: Fixture Operator\n    date: 2026-12-15\n`;
    for (const [target, suppressedMsg] of [[second, 'second'], [first, 'first']]) {
      const r = await go({ supp: supp(target) });
      const fs2 = byRule(r, 'FAKE-DUP');
      assert.deepEqual(fs2.filter((f) => f.status === 'suppressed').map((f) => f.message), [suppressedMsg], target);
      assert.deepEqual(fs2.filter((f) => f.status === 'open').length, 1);
      assert.deepEqual(byRule(r, 'SUPPRESSION-UNUSED'), [], target);
    }
    const ack = (target) => [{ rule: 'FAKE-DUPCONFIRM', target, by: 'Fixture Broker', role: 'broker', date: '2026-12-15', note: 'Reviewed with the broker of record.' }];
    for (const [target, ackMsg] of [[cids[1], 'second'], [cids[0], 'first']]) {
      const r = await go({ acks: ack(target) });
      assert.deepEqual(byRule(r, 'FAKE-DUPCONFIRM').filter((f) => f.status === 'acknowledged').map((f) => f.message), [ackMsg], target);
      assert.deepEqual(byRule(r, 'ACK-UNUSED'), [], target);
    }
  } finally { removeEngineRoot(root); }
});

test('J1-17: a backtracking-prone file target against a 40-character directory finishes check in under 5 s', async () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-glob-'));
  try {
    const dir = path.join(dist, 'a'.repeat(40));
    fs.mkdirSync(dir);
    fs.copyFileSync(path.join(REPO_ROOT, 'test/fixtures/html/core/two-h1/index.html'), path.join(dir, 'index.html'));
    const supp = `schema_version: 1\nsuppressions:\n  - rule: HTML-ONE-H1\n    target:\n      file: "*a*a*a*a*a*a*a*a*a*a*a*a*b"\n    justification: Brief signature move, the tide-table schedule repeats the street name as a heading.\n    brief_ref: signature_move\n    added_by: Fixture Operator\n    date: 2026-12-15\n`;
    const t0 = performance.now();
    const r = await withSuppressions(supp, dist);
    const ms = performance.now() - t0;
    assert.ok(ms < 5000, `took ${ms} ms`);
    assert.equal(r.exitCode, 1);
    assert.equal(byRule(r.report, 'HTML-ONE-H1')[0].status, 'open');
    assert.equal(byRule(r.report, 'SUPPRESSION-UNUSED').length, 1);
  } finally { fs.rmSync(dist, { recursive: true, force: true }); }
});

test('J1-21: parse-error and body-TODO ids survive a blank line inserted above; identical parse errors stay distinct', async () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-ids-'));
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    const page = path.join(dist, 'index.html');
    const html = fs.readFileSync(path.join(REPO_ROOT, 'test/fixtures/html/core/parse-error/index.html'), 'utf8')
      .replace('<div id="a" id="b">Duplicate attribute</div>', '<div id="a" id="b">One</div>\n<div id="c" id="d">Two</div>');
    fs.writeFileSync(page, html);
    const post = path.join(site, 'content/posts/winter-market-notes.md');
    fs.writeFileSync(post, `${fs.readFileSync(post, 'utf8')}\nTODO: add the December numbers\n\nTODO: add the December numbers\n`);
    const ids = async () => {
      const r = await main(['check', dist, '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
      const rep = JSON.parse(r.stdout);
      const cv = JSON.parse((await main(['content', 'validate', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT })).stdout);
      return {
        parse: rep.findings.filter((f) => f.rule === 'HTML-PARSE-ERROR').map((f) => [f.id, f.location.line]),
        todo: rep.findings.filter((f) => f.rule === 'CONTENT-TODO' && f.location.field === null).map((f) => [f.id, f.location.line]),
        draft: cv.findings.filter((f) => f.rule === 'CONTENT-TODO-DRAFT' && f.location.field === null).map((f) => [f.id, f.location.line]),
      };
    };
    const before = await ids();
    assert.equal(before.parse.length, 2);
    assert.notEqual(before.parse[0][0], before.parse[1][0], 'identical parse errors get distinct ids');
    assert.equal(before.todo.length, 2);
    assert.notEqual(before.todo[0][0], before.todo[1][0], 'identical TODO lines get distinct ids');
    assert.equal(before.draft.length, 2);
    // Insert a blank line above everything that is reported.
    fs.writeFileSync(page, html.replace('<body>', '<body>\n'));
    fs.writeFileSync(post, fs.readFileSync(post, 'utf8').replace('---\nInventory', '---\n\nInventory'));
    const after = await ids();
    for (const k of ['parse', 'todo', 'draft']) {
      assert.deepEqual(after[k].map(([id]) => id), before[k].map(([id]) => id), `${k} ids unchanged`);
      assert.deepEqual(after[k].map(([, line]) => line), before[k].map(([, line]) => line + 1), `${k} lines moved`);
    }
  } finally { fs.rmSync(dist, { recursive: true, force: true }); removeCopy(site); }
});

test('J1-21: a target.finding suppression of a parse error still matches after a line is inserted above it', async () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-ids-'));
  try {
    const page = path.join(dist, 'index.html');
    const html = fs.readFileSync(path.join(REPO_ROOT, 'test/fixtures/html/core/parse-error/index.html'), 'utf8');
    fs.writeFileSync(page, html);
    const first = await main(['check', dist, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const id = JSON.parse(first.stdout).findings.find((f) => f.rule === 'HTML-PARSE-ERROR').id;
    fs.writeFileSync(page, html.replace('<body>', '<body>\n<p>New paragraph above.</p>\n'));
    const supp = `schema_version: 1\nsuppressions:\n  - rule: HTML-PARSE-ERROR\n    target:\n      finding: "${id}"\n    justification: Brief signature move, the tide-table widget markup repeats an attribute by design.\n    brief_ref: signature_move\n    added_by: Fixture Operator\n    date: 2026-12-15\n`;
    const r = await withSuppressions(supp, dist);
    const pe = byRule(r.report, 'HTML-PARSE-ERROR');
    assert.deepEqual(pe.map((f) => [f.id, f.status, f.location.line]), [[id, 'suppressed', 11]]);
    assert.equal(byRule(r.report, 'SUPPRESSION-UNUSED').length, 0);
  } finally { fs.rmSync(dist, { recursive: true, force: true }); }
});

test('J1-29 / SEC-9(a): a confirm finding is never suppressed; the suppression is SUPPRESSION-UNUSED', async () => {
  const { defaultPlugins } = await import('../src/checks/index.js');
  const { makeEngineRoot, removeEngineRoot, fakeRulesYaml } = await import('../../../test/helpers/engine-root.js');
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([{ id: 'FAKE-CONFIRM', check: 'fake.confirm', severity: 'confirm' }]) });
  const confirm = {
    id: 'fake.confirm', title: 'Confirm', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-CONFIRM'],
    run(ctx) { ctx.report('FAKE-CONFIRM', { message: 'Needs a human', location: { file: 'index.html', page: '/', line: 1 } }); },
  };
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    fs.writeFileSync(path.join(site, 'suppressions.yaml'), 'schema_version: 1\nsuppressions:\n  - rule: FAKE-CONFIRM\n    target:\n      page: "/"\n    justification: Brief signature move, the operator decided this confirm finding does not apply here.\n    brief_ref: signature_move\n    added_by: Fixture Operator\n    date: 2026-12-15\n');
    const r = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--format', 'json', '--only', 'fake.confirm'], {
      env: { ...ENV, RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, confirm],
    });
    const rep = JSON.parse(r.stdout);
    const [f] = byRule(rep, 'FAKE-CONFIRM');
    assert.equal(f.severity, 'confirm');
    assert.equal(f.non_suppressible ?? false, false, 'the rule itself is suppressible; only the confirm guard applies');
    assert.equal(f.status, 'open');
    assert.equal(f.suppression ?? null, null);
    assert.equal(byRule(rep, 'SUPPRESSION-UNUSED').length, 1);
    assert.equal(byRule(rep, 'SUPPRESSION-NOT-ALLOWED').length, 0);
    assert.equal(r.exitCode, 1, 'an unacknowledged confirm fails the check');
  } finally { removeCopy(site); removeEngineRoot(root); }
});
