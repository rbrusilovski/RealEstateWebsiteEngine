import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml, setBody } from '../../../test/helpers/fixture-copy.js';
import { findTodos, findBodyTodos } from '../src/site/todo.js';
import { imagePaths } from '../src/site/images.js';
import { resolvePattern } from '../src/site/refs.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const HARBOR = fixture('clients/harbor-solo-tx');
const run = async (dir, cwd = REPO_ROOT) => {
  const r = await main(['content', 'validate', dir, '--format', 'json'], { env: ENV, cwd });
  return { ...r, report: r.stdout ? JSON.parse(r.stdout) : null };
};
const rules = (rep) => [...new Set(rep.findings.map((f) => f.rule))].sort();

/** Run `edit(siteCopy)` on a fresh harbor copy, then content validate it. */
async function variant(edit) {
  const site = copyFixture(HARBOR);
  try {
    await edit(site);
    return await run(site);
  } finally { removeCopy(site); }
}

test('harbor validates clean (exit 0)', async () => {
  const r = await main(['content', 'validate', 'test/fixtures/clients/harbor-solo-tx'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(r.exitCode, 0, r.stdout);
  assert.match(r.stdout, /^# re-engine content validate report\nTarget: test\/fixtures\/clients\/harbor-solo-tx ·/);
  const j = await run('test/fixtures/clients/harbor-solo-tx');
  assert.deepEqual(j.report.findings, []);
  assert.equal(j.report.kind, 'content-validate');
});

test('TODO draft: exit 0 with CONTENT-TODO-DRAFT for a T field, any string and a body line (C7)', async () => {
  const r = await variant((s) => {
    editYaml(path.join(s, 'content/people/maren-okafor.md'), (d) => d.setIn(['headshot'], 'TODO: new headshot from the porch shoot'));
    editYaml(path.join(s, 'content/site/site.yaml'), (d) => d.setIn(['display_name'], 'TODO: confirm the display name'));
    setBody(path.join(s, 'content/posts/winter-market-notes.md'), 'Intro paragraph.\n\nTODO: add the December numbers\n');
  });
  assert.equal(r.exitCode, 0, JSON.stringify(r.report.findings));
  assert.deepEqual(rules(r.report), ['CONTENT-TODO-DRAFT']);
  const fields = r.report.findings.map((f) => `${f.location.file}|${f.location.field}`).sort();
  assert.deepEqual(fields, [
    'content/people/maren-okafor.md|/headshot',
    'content/posts/winter-market-notes.md|null',
    'content/site/site.yaml|/display_name',
  ]);
  const body = r.report.findings.find((f) => f.location.file === 'content/posts/winter-market-notes.md');
  assert.ok(body.location.line > 10);
  assert.equal(body.severity, 'warn');
});

test('invalid site -> exit 1 with CONTENT-SCHEMA at file:line', async () => {
  const r = await variant((s) => editYaml(path.join(s, 'content/site/site.yaml'), (d) => d.setIn(['segment'], 'mega_brokerage')));
  assert.equal(r.exitCode, 1);
  assert.deepEqual(rules(r.report), ['CONTENT-SCHEMA']);
  const f = r.report.findings[0];
  assert.equal(f.location.root, 'site');
  assert.equal(f.location.file, 'content/site/site.yaml');
  assert.equal(f.location.field, '/segment');
  assert.ok(f.location.line >= 1);
  assert.match(f.message, /^segment: /);
  const md = await main(['content', 'validate', 'test/fixtures/clients/harbor-solo-tx'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(md.exitCode, 0);
});

test('missing image -> CONTENT-IMAGE-MISSING', async () => {
  const r = await variant((s) => fs.rmSync(path.join(s, 'media/listings/412-heron-way-2.png')));
  assert.equal(r.exitCode, 1);
  assert.deepEqual(rules(r.report), ['CONTENT-IMAGE-MISSING']);
  assert.equal(r.report.findings[0].location.field, '/images/1/src');
});

test('path escapes (C9): ../../../etc/passwd, a missing outside path, a symlink to a file outside', async () => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-outside-'));
  try {
    fs.writeFileSync(path.join(outside, 'secret.png'), 'not really a png');
    const r = await variant((s) => {
      const listing = path.join(s, 'content/listings/412-heron-way.md');
      editYaml(listing, (d) => {
        d.setIn(['images', 0, 'src'], '../../../etc/passwd');
        d.setIn(['images', 1, 'src'], '../../../nowhere/missing.png');
      });
      fs.symlinkSync(path.join(outside, 'secret.png'), path.join(s, 'media/people/linked.png'));
      editYaml(path.join(s, 'content/people/maren-okafor.md'), (d) => d.setIn(['headshot', 'src'], '../../media/people/linked.png'));
    });
    assert.equal(r.exitCode, 1);
    assert.deepEqual(rules(r.report), ['CONTENT-PATH-ESCAPE']);
    const got = r.report.findings.map((f) => `${f.location.file}|${f.location.field}`).sort();
    assert.deepEqual(got, [
      'content/listings/412-heron-way.md|/images/0/src',
      'content/listings/412-heron-way.md|/images/1/src',
      'content/people/maren-okafor.md|/headshot/src',
    ]);
    assert.ok(r.report.findings.some((f) => /symbolic link/.test(f.message)));
  } finally { fs.rmSync(outside, { recursive: true, force: true }); }
});

test('broken references -> CONTENT-REF (agent, neighborhood, author, primary_people)', async () => {
  const r = await variant((s) => {
    editYaml(path.join(s, 'content/listings/412-heron-way.md'), (d) => {
      d.setIn(['agent'], 'nobody-here');
      d.setIn(['neighborhood'], 'no-such-place');
    });
    editYaml(path.join(s, 'content/posts/winter-market-notes.md'), (d) => d.setIn(['author'], 'ghost-writer'));
    editYaml(path.join(s, 'content/site/site.yaml'), (d) => d.setIn(['identity', 'primary_people', 0], 'someone-else'));
  });
  assert.equal(r.exitCode, 1);
  assert.deepEqual(rules(r.report), ['CONTENT-REF']);
  assert.deepEqual(r.report.findings.map((f) => f.location.field).sort(), ['/agent', '/author', '/identity/primary_people/0', '/neighborhood']);
  assert.ok(r.report.findings.every((f) => f.location.line >= 1));
});

test('no site.yaml -> CONTENT-LAYOUT-SITE-MISSING; a second site entry is also reported', async () => {
  const r = await variant((s) => fs.rmSync(path.join(s, 'content/site/site.yaml')));
  assert.equal(r.exitCode, 1);
  assert.ok(rules(r.report).includes('CONTENT-LAYOUT-SITE-MISSING'));
  const r2 = await variant((s) => fs.copyFileSync(path.join(s, 'content/site/site.yaml'), path.join(s, 'content/site/other.yaml')));
  assert.deepEqual(rules(r2.report), ['CONTENT-LAYOUT-SITE-MISSING']);
  assert.equal(r2.report.findings[0].location.file, 'content/site/other.yaml');
});

test('layout warnings: unknown dir, wrong extension, bad id, nested dir, stray file', async () => {
  const r = await variant((s) => {
    fs.mkdirSync(path.join(s, 'content/blog'));
    fs.writeFileSync(path.join(s, 'content/blog/a.md'), '---\ntitle: x\n---\n');
    fs.writeFileSync(path.join(s, 'content/claims/note.txt'), 'x');
    fs.copyFileSync(path.join(s, 'content/claims/chamber-award.yaml'), path.join(s, 'content/claims/Bad_Name.yaml'));
    fs.mkdirSync(path.join(s, 'content/people/old'));
    fs.writeFileSync(path.join(s, 'content/people/old/x.md'), '---\n---\n');
    fs.writeFileSync(path.join(s, 'content/readme.md'), 'hi');
  });
  assert.equal(r.exitCode, 0, 'layout problems are warnings');
  assert.deepEqual(rules(r.report), ['CONTENT-LAYOUT']);
  assert.deepEqual(r.report.findings.map((f) => f.location.file).sort(), [
    'content/blog/a.md', 'content/claims/Bad_Name.yaml', 'content/claims/note.txt', 'content/people/old/x.md', 'content/readme.md',
  ]);
});

test('YAML errors, missing frontmatter and missing required body are CONTENT-SCHEMA', async () => {
  const r = await variant((s) => {
    fs.writeFileSync(path.join(s, 'content/claims/broken.yaml'), 'a: [1,\n');
    fs.writeFileSync(path.join(s, 'content/neighborhoods/plain.md'), 'no frontmatter here\n');
    setBody(path.join(s, 'content/market-reports/2026-q4.md'), '\n');
  });
  assert.equal(r.exitCode, 1);
  assert.deepEqual(rules(r.report), ['CONTENT-SCHEMA']);
  const byFile = Object.fromEntries(r.report.findings.map((f) => [f.location.file, f.message]));
  assert.match(byFile['content/claims/broken.yaml'], /^YAML error/);
  assert.match(byFile['content/neighborhoods/plain.md'], /no YAML frontmatter/);
  assert.match(byFile['content/market-reports/2026-q4.md'], /need a Markdown body/);
});

test('missing site dir or a file instead of a dir -> exit 2', async () => {
  const r = await main(['content', 'validate', 'test/fixtures/clients/nope'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(r.exitCode, 2);
  assert.match(r.stderr, /site directory not found: test\/fixtures\/clients\/nope/);
  const f = await main(['content', 'validate', 'package.json'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(f.exitCode, 2);
  const u = await main(['content', 'validate'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(u.exitCode, 2);
  assert.match(u.stderr, /missing site-dir/);
});

test('helpers: findTodos, findBodyTodos, imagePaths, resolvePattern', () => {
  assert.deepEqual(findTodos({ a: ['x', 'TODO: y'], b: { c: 'see TODO: z' }, d: 'TODOS: no', e: new Date(0) }).map((t) => t.path), [['a', 1], ['b', 'c']]);
  assert.deepEqual(findBodyTodos('a\nTODO: b\n', 5), [{ line: 6, text: 'TODO: b' }]);
  const paths = imagePaths({ hero: { src: 'a.png', alt: 'x', original_url: 'https://x.test/a.png' }, more: [{ src: 'b.png', rights: 'owned', original_url: 'orig/b.png' }, { src: 'TODO: later', alt: 'x' }] });
  assert.deepEqual(paths.map((p) => p.value), ['a.png', 'b.png', 'orig/b.png']);
  assert.deepEqual([...resolvePattern({ a: [{ b: 'x' }, { b: 'y' }] }, ['a', '*', 'b'])].map(([p, v]) => `${p.join('.')}=${v}`), ['a.0.b=x', 'a.1.b=y']);
  assert.deepEqual([...resolvePattern({ a: 1 }, ['a', '*'])], []);
});
