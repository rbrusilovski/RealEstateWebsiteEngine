// J2-11: large finding counts never crash the CLI; at most 100 findings of one rule per file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { fingerprint, normalizeLocation } from '../src/model/finding.js';
import { cappedAdder, overflowMessage, OVERFLOW_KEY } from '../src/model/cap.js';
import { parseYamlText } from '../src/io/yaml.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy } from '../../../test/helpers/fixture-copy.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const HARBOR = fixture('clients/harbor-solo-tx');
const count = (rep, rule) => rep.findings.filter((f) => f.rule === rule).length;

test('J2-11: a page with 300 000 parse errors -> report with 101 HTML-PARSE-ERROR findings, no internal error', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-dist-'));
  try {
    // No lang attribute, so the page has one blocker (HTML-LANG) and the run exits 1; HTML-PARSE-ERROR is warn.
    fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><html><head><title>x</title></head><body><h1>x</h1>${'</>'.repeat(300000)}</body></html>`);
    const r = await main(['check', dir, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.doesNotMatch(r.stderr, /internal error/);
    assert.equal(r.exitCode, 1, r.stderr);
    const rep = JSON.parse(r.stdout);
    assert.equal(count(rep, 'HTML-PARSE-ERROR'), 101);
    const over = rep.findings.filter((f) => f.rule === 'HTML-PARSE-ERROR' && /more HTML-PARSE-ERROR findings/.test(f.message));
    assert.equal(over.length, 1);
    assert.match(over[0].message, /^299900 more HTML-PARSE-ERROR findings in index\.html were left out/);
    assert.equal(over[0].severity, 'warn');
    assert.equal(over[0].location.file, 'index.html');
    assert.deepEqual(over[0].evidence, { left_out: 299900, limit: 100 });
    // Markdown rendering of the same run does not crash either.
    const md = await main(['check', dir], { env: ENV, cwd: REPO_ROOT });
    assert.equal(md.exitCode, 1, md.stderr);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J2-11: a content entry with 200 000 TODO values -> exit 1 within 10 s, CONTENT-TODO capped at 101', async () => {
  const site = copyFixture(HARBOR);
  try {
    const f = path.join(site, 'content/people/maren-okafor.md');
    const many = Array.from({ length: 200000 }, (_, i) => `"TODO: l${i}"`).join(', ');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('languages: [English, Spanish]', `languages: [${many}]`));
    const t0 = performance.now();
    const r = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const ms = performance.now() - t0;
    assert.equal(r.exitCode, 1, r.stderr);
    assert.ok(ms < 10000, `took ${ms} ms`);
    const rep = JSON.parse(r.stdout);
    assert.equal(count(rep, 'CONTENT-TODO'), 101);
    assert.ok(rep.findings.some((x) => x.rule === 'CONTENT-TODO' && /^199900 more CONTENT-TODO findings in content\/people\/maren-okafor\.md/.test(x.message)));
  } finally { removeCopy(site); }
});

test('J2-11: the site finding sink caps CONTENT-SCHEMA at 100 per file plus one overflow finding', async () => {
  const site = copyFixture(HARBOR);
  try {
    const f = path.join(site, 'content/people/maren-okafor.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('languages: [English, Spanish]', `languages: [${Array.from({ length: 150 }, () => '""').join(', ')}]`));
    const r = await main(['content', 'validate', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.equal(r.exitCode, 1);
    const rep = JSON.parse(r.stdout);
    assert.equal(count(rep, 'CONTENT-SCHEMA'), 101);
    assert.ok(rep.findings.some((x) => /^50 more CONTENT-SCHEMA findings/.test(x.message)));
  } finally { removeCopy(site); }
});

test('J2-11: a site content file using an anchor and alias -> CONTENT-SCHEMA at the alias; intake, brief, suppressions too', async () => {
  const site = copyFixture(HARBOR);
  try {
    const f = path.join(site, 'content/people/maren-okafor.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('languages: [English, Spanish]', 'languages: &langs [English, Spanish]\ndesignations_note: *langs'));
    const r = await main(['content', 'validate', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.equal(r.exitCode, 1);
    const hits = JSON.parse(r.stdout).findings.filter((x) => x.location.file === 'content/people/maren-okafor.md');
    assert.deepEqual(hits.map((x) => x.rule), ['CONTENT-SCHEMA']);
    assert.match(hits[0].message, /alias \*langs is not allowed/);
    assert.ok(hits[0].location.line > 1);
    for (const [name, rule] of [['intake.yaml', 'INTAKE-SCHEMA'], ['brief.yaml', 'BRIEF-SCHEMA']]) {
      const p = path.join(site, name);
      fs.writeFileSync(p, `${fs.readFileSync(p, 'utf8')}x_anchor: &a 1\nx_alias: *a\n`);
      const c = await main([name.replace('.yaml', ''), 'validate', p, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
      assert.deepEqual(JSON.parse(c.stdout).findings.map((x) => x.rule), [rule], name);
    }
    fs.writeFileSync(path.join(site, 'suppressions.yaml'), `${fs.readFileSync(fixture('suppressions/valid.yaml'), 'utf8')}x: &a 1\ny: *a\n`);
    const s = await main(['check', 'test/fixtures/html/minimal', '--site', site], { env: ENV, cwd: REPO_ROOT });
    assert.equal(s.exitCode, 2);
    assert.match(s.stderr, /suppressions\.yaml is not valid YAML .*alias \*a is not allowed/);
  } finally { removeCopy(site); }
  // Engine data parsing keeps its alias limit (aliases allowed up to it).
  assert.equal(parseYamlText('a: &x 1\nb: *x\n').ok, true);
  assert.equal(parseYamlText('a: &x 1\nb: *x\n', { maxAliasCount: 0 }).ok, false);
});

test('J2-11: a fake plugin reporting 150 findings of one rule in one file -> 101 findings, overflow says 50 more; a suppression aimed at a dropped one is SUPPRESSION-UNUSED', async () => {
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([{ id: 'FAKE-MANY', check: 'fake.many', severity: 'warn' }]) });
  const site = copyFixture(HARBOR);
  const many = {
    id: 'fake.many', title: 'Many', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-MANY'],
    run(ctx) {
      for (let i = 1; i <= 150; i += 1) ctx.report('FAKE-MANY', { message: `finding ${i}`, location: { file: 'index.html', page: '/' }, key: `k${i}` });
      ctx.report('FAKE-MANY', { message: 'other file', location: { file: 'about.html' }, key: 'k1' });
    },
  };
  try {
    const dropped = fingerprint('FAKE-MANY', normalizeLocation({ root: 'dist', file: 'index.html', page: '/' }), 'k150');
    fs.writeFileSync(path.join(site, 'suppressions.yaml'), [
      'schema_version: 1', 'fixture: true', 'suppressions:', '  - rule: FAKE-MANY', `    target: { finding: "${dropped}" }`,
      '    justification: Brief signature move, aimed at a finding that the cap leaves out of the report.',
      '    brief_ref: signature_move', '    added_by: Fixture Operator', '    date: 2026-12-15', '',
    ].join('\n'));
    const r = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--only', 'fake.many', '--format', 'json'],
      { env: { ...ENV, RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, many] });
    const rep = JSON.parse(r.stdout);
    const inIndex = rep.findings.filter((f) => f.rule === 'FAKE-MANY' && f.location.file === 'index.html');
    assert.equal(inIndex.length, 101);
    const over = inIndex.filter((f) => f.message.startsWith('50 more'));
    assert.equal(over.length, 1);
    assert.equal(over[0].message, overflowMessage('FAKE-MANY', 'index.html', 50));
    assert.equal(over[0].id, fingerprint('FAKE-MANY', normalizeLocation({ root: 'dist', file: 'index.html', page: '/' }), OVERFLOW_KEY));
    assert.equal(rep.findings.filter((f) => f.rule === 'FAKE-MANY' && f.location.file === 'about.html').length, 1);
    assert.ok(!rep.findings.some((f) => f.id === dropped));
    assert.equal(rep.findings.filter((f) => f.rule === 'SUPPRESSION-UNUSED').length, 1);
    assert.equal(rep.checks.find((c) => c.id === 'fake.many').findings, 102);
  } finally { removeCopy(site); removeEngineRoot(root); }
});

test('J2-11: cappedAdder keeps exactly the limit and counts the rest in one overflow finding', () => {
  const list = [];
  const add = cappedAdder(list, (rule, location, message) => ({ rule, location, message }), 2);
  for (let i = 0; i < 5; i += 1) add('R', { root: 'dist', file: 'a' }, () => ({ rule: 'R', n: i }));
  add('R', { root: 'dist', file: 'b' }, () => ({ rule: 'R', n: 'b' }));
  assert.equal(list.length, 4);
  assert.equal(list[2].message, overflowMessage('R', 'a', 3, 2));
  assert.deepEqual(list[2].evidence, { left_out: 3, limit: 2 });
  const one = [];
  const add1 = cappedAdder(one, (rule, location, message) => ({ message }), 0);
  add1('R', null, () => ({}));
  assert.equal(one[0].message, '1 more R finding in this input was left out (at most 0 findings of one rule per file and page are reported)');
});
