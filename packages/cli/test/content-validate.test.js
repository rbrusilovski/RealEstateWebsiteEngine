import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml, setBody, freshenHarborDates } from '../../../test/helpers/fixture-copy.js';
import { findTodos, findBodyTodos } from '../src/site/todo.js';
import { imagePaths } from '../src/site/images.js';
import { resolvePattern } from '../src/site/refs.js';
import { mlsProfileId, docsNamingMlsProfile, reportUnknownMlsProfiles, DEFAULT_MLS_PROFILE } from '../src/site/mls-profile.js';
import { makeEngineRoot, removeEngineRoot } from '../../../test/helpers/engine-root.js';
import { htmlBasics } from '../src/checks/core/html-basics.js';
import { siteGates } from '../src/checks/core/site-gates.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const HARBOR = fixture('clients/harbor-solo-tx');
const run = async (dir, cwd = REPO_ROOT) => {
  const r = await main(['content', 'validate', dir, '--format', 'json'], { env: ENV, cwd });
  return { ...r, report: r.stdout ? JSON.parse(r.stdout) : null };
};
const rules = (rep) => [...new Set(rep.findings.map((f) => f.rule))].sort();
/**
 * A harbor copy with its listing and statistic dated today (Phase 2 Step 5.4): the real fixture's stale listing and
 * statistic give two compliance.staleness warns at the pinned clock (asserted below and in
 * compliance-staleness.test.js); the variant tests here are about the content loader and keep exact expectations.
 */
const harborCopy = () => {
  const site = copyFixture(HARBOR);
  freshenHarborDates(site);
  return site;
};

/** Run `edit(siteCopy)` on a fresh harbor copy, then content validate it. */
async function variant(edit) {
  const site = harborCopy();
  try {
    await edit(site);
    return await run(site);
  } finally { removeCopy(site); }
}

test('harbor validates clean (exit 0)', async () => {
  const r = await main(['content', 'validate', 'test/fixtures/clients/harbor-solo-tx'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(r.exitCode, 0, r.stdout);
  // Phase 2 Step 6.1: harbor's compliance warns (below) put the broker-review line first.
  assert.match(r.stdout, /^Compliance checklist for review by your broker of record\. Not legal advice\.\n\n# re-engine content validate report\nTarget: test\/fixtures\/clients\/harbor-solo-tx ·/);
  const j = await run('test/fixtures/clients/harbor-solo-tx');
  // Phase 2 Step 5.4: at the pinned clock harbor's active listing (status_date 2026-11-20) and statistic (as_of
  // 2026-01-05) are stale: two warns, still exit 0. With both dated today the site has no finding at all.
  assert.deepEqual(j.report.findings.map((f) => [f.rule, f.severity, f.location.file]), [
    ['STAT-STALE', 'warn', 'content/claims/homes-closed-2025.yaml'],
    ['TX-LISTING-STATUS-STALE', 'warn', 'content/listings/412-heron-way.md'],
  ]);
  assert.equal(j.report.kind, 'content-validate');
  const fresh = await variant(() => {});
  assert.equal(fresh.exitCode, 0);
  assert.deepEqual(fresh.report.findings, []);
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

// J1-12: site files and directories are never read through a symbolic link or from outside the site.
const MARKER = 'OUTSIDE-MARKER-7f3c9a';
async function escapeCase(setup) {
  const site = harborCopy();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-outside-'));
  try {
    setup(site, outside);
    const cv = await main(['content', 'validate', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const cvMd = await main(['content', 'validate', site], { env: ENV, cwd: REPO_ROOT });
    const ck = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const ckMd = await main(['check', 'test/fixtures/html/minimal', '--site', site], { env: ENV, cwd: REPO_ROOT });
    for (const r of [cv, cvMd, ck, ckMd]) assert.ok(!`${r.stdout}${r.stderr}`.includes(MARKER), 'outside content leaked into a report');
    return { cv, ck, cvRep: cv.stdout ? JSON.parse(cv.stdout) : null, ckRep: ck.stdout ? JSON.parse(ck.stdout) : null };
  } finally { removeCopy(site); fs.rmSync(outside, { recursive: true, force: true }); }
}
const escapes = (rep) => rep.findings.filter((f) => f.rule === 'CONTENT-PATH-ESCAPE');

test('J1-12: symlinked content/ -> CONTENT-PATH-ESCAPE, nothing under it read', async () => {
  const r = await escapeCase((site, outside) => {
    fs.cpSync(path.join(site, 'content'), path.join(outside, 'content'), { recursive: true });
    fs.writeFileSync(path.join(outside, 'content/claims/marker.yaml'), `schema_version: 1\nfixture: true\nkind: award\nlabel: "TODO: ${MARKER}"\nvalue: x\n`);
    fs.rmSync(path.join(site, 'content'), { recursive: true });
    fs.symlinkSync(path.join(outside, 'content'), path.join(site, 'content'));
  });
  for (const [code, rep] of [[r.cv.exitCode, r.cvRep], [r.ck.exitCode, r.ckRep]]) {
    assert.equal(code, 1);
    assert.deepEqual(escapes(rep).map((f) => [f.location.file, f.severity, f.non_suppressible]), [['content', 'blocker', true]]);
    assert.ok(!rep.findings.some((f) => f.rule === 'CONTENT-LAYOUT-SITE-MISSING'), 'one root cause, one finding');
  }
});

for (const name of ['intake.yaml', 'brief.yaml']) {
  test(`J1-12: symlinked ${name} -> CONTENT-PATH-ESCAPE in check --site, not read`, async () => {
    const r = await escapeCase((site, outside) => {
      const text = fs.readFileSync(path.join(site, name), 'utf8').replace(/^schema_version: 1$/m, `schema_version: 1\nnotes: "TODO: ${MARKER}"`);
      fs.writeFileSync(path.join(outside, name), text);
      fs.rmSync(path.join(site, name));
      fs.symlinkSync(path.join(outside, name), path.join(site, name));
    });
    assert.equal(r.ck.exitCode, 1);
    assert.deepEqual(escapes(r.ckRep).map((f) => f.location.file), [name]);
  });
}

test('J1-12: symlinked suppressions.yaml -> check exits 2 without reading it', async () => {
  const r = await escapeCase((site, outside) => {
    fs.writeFileSync(path.join(outside, 'suppressions.yaml'), `schema_version: 1\nsuppressions:\n  - rule: HTML-ONE-H1\n    target: { page: "/" }\n    justification: ${MARKER} brief signature move repeated heading by design.\n    brief_ref: signature_move\n    added_by: Fixture Operator\n    date: 2026-12-15\n`);
    fs.symlinkSync(path.join(outside, 'suppressions.yaml'), path.join(site, 'suppressions.yaml'));
  });
  assert.equal(r.ck.exitCode, 2);
  assert.match(r.ck.stderr, /suppressions\.yaml is a symbolic link/);
  assert.equal(r.cv.exitCode, 0, 'content validate does not use suppressions.yaml');
});

test('J1-12 / SEC-9(b): a symlinked content entry -> CONTENT-PATH-ESCAPE from the walk, not read', async () => {
  const r = await escapeCase((site, outside) => {
    const text = fs.readFileSync(path.join(site, 'content/people/maren-okafor.md'), 'utf8').replace('full_name: Maren Okafor', `full_name: "TODO: ${MARKER}"`);
    fs.writeFileSync(path.join(outside, 'x.md'), text);
    fs.symlinkSync(path.join(outside, 'x.md'), path.join(site, 'content/people/x.md'));
  });
  for (const [code, rep] of [[r.cv.exitCode, r.cvRep], [r.ck.exitCode, r.ckRep]]) {
    assert.equal(code, 1);
    const [f] = escapes(rep);
    assert.equal(escapes(rep).length, 1);
    assert.equal(f.location.file, 'content/people/x.md');
    // The message of the walk's symlink branch (load-site.js); the read-time guard words it differently.
    assert.equal(f.message, 'content/people/x.md is a symbolic link; it was not read (content files and directories must be regular files inside the site)');
  }
});

test('J1-14: an unquoted "title: TODO: pick title" reports the file line, with no contradicting "at line" in the message', async () => {
  const site = copyFixture(HARBOR);
  try {
    const f = path.join(site, 'content/posts/winter-market-notes.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('title: Winter market notes for Port Alder', 'title: TODO: pick title'));
    for (const format of ['json', 'md']) {
      const r = await main(['content', 'validate', site, '--format', format], { env: ENV, cwd: REPO_ROOT });
      assert.equal(r.exitCode, 1);
      assert.doesNotMatch(r.stdout, /at line \d/);
      if (format === 'json') {
        const hit = JSON.parse(r.stdout).findings.find((x) => x.location.file === 'content/posts/winter-market-notes.md');
        assert.equal(hit.rule, 'CONTENT-SCHEMA');
        assert.equal(hit.location.line, 4, 'line 4 of the file (the title line)');
        assert.match(hit.message, /^YAML error: Nested mappings are not allowed in compact mappings$/);
      }
    }
  } finally { removeCopy(site); }
});

test('J1-15: unknown keys are reported one per key, at the key (claim title on line 11, source.pages)', async () => {
  const site = copyFixture(HARBOR);
  try {
    const f = path.join(site, 'content/claims/homes-closed-2025.yaml');
    const orig = fs.readFileSync(f, 'utf8');
    fs.writeFileSync(f, orig.replace('person: maren-okafor', 'title: Extra key\nperson: maren-okafor'));
    let r = await main(['content', 'validate', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.equal(r.exitCode, 1);
    let hits = JSON.parse(r.stdout).findings.filter((x) => x.location.file === 'content/claims/homes-closed-2025.yaml');
    assert.deepEqual(hits.map((x) => [x.rule, x.location.line, x.location.field, x.message]),
      [['CONTENT-SCHEMA', 11, '/title', 'title: Unrecognized key: "title"']]);
    fs.writeFileSync(f, orig.replace('  as_of: 2026-01-05', '  as_of: 2026-01-05\n  pages: 3\n  edition: 2'));
    r = await main(['content', 'validate', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    hits = JSON.parse(r.stdout).findings.filter((x) => x.location.file === 'content/claims/homes-closed-2025.yaml');
    assert.deepEqual(hits.map((x) => [x.location.line, x.location.field]), [[10, '/source/pages'], [11, '/source/edition']]);
  } finally { removeCopy(site); }
});

test('J1-27: a !!timestamp value in site content -> CONTENT-SCHEMA', async () => {
  const site = copyFixture(HARBOR);
  try {
    const f = path.join(site, 'content/posts/winter-market-notes.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('date: 2026-12-01', 'date: !!timestamp 2026-12-01'));
    const r = await main(['content', 'validate', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.equal(r.exitCode, 1);
    const hits = JSON.parse(r.stdout).findings.filter((x) => x.location.file === 'content/posts/winter-market-notes.md');
    assert.deepEqual(hits.map((x) => [x.rule, x.location.line]), [['CONTENT-SCHEMA', 5]]);
    assert.match(hits[0].message, /Unresolved tag/);
  } finally { removeCopy(site); }
});

// J2-6: a symlinked entry, collection directory or site file is one root cause, one finding.
const linkOutside = (rel, dir = false) => (site, outside) => {
  const target = path.join(outside, path.basename(rel));
  if (dir) fs.cpSync(path.join(site, rel), target, { recursive: true });
  else fs.writeFileSync(target, fs.readFileSync(path.join(site, rel), 'utf8').replace(/^(full_name|title|tagline): .*$/m, (l) => `${l} ${MARKER}`));
  fs.rmSync(path.join(site, rel), { recursive: true });
  fs.symlinkSync(target, path.join(site, rel));
};
for (const [rel, dir] of [['content/people/maren-okafor.md', false], ['content/people', true]]) {
  test(`J2-6: symlinked ${rel} -> exactly one CONTENT-PATH-ESCAPE, zero CONTENT-REF`, async () => {
    const r = await escapeCase(linkOutside(rel, dir));
    for (const [code, rep] of [[r.cv.exitCode, r.cvRep], [r.ck.exitCode, r.ckRep]]) {
      assert.equal(code, 1);
      assert.deepEqual(escapes(rep).map((f) => f.location.file), [rel]);
      assert.deepEqual(rep.findings.filter((f) => f.rule === 'CONTENT-REF'), []);
    }
    assert.deepEqual(r.cvRep.findings.map((f) => f.rule), ['CONTENT-PATH-ESCAPE'], 'content validate: the escape is the only finding');
  });
}

test('J2-6: symlinked content/site/site.yaml -> CONTENT-PATH-ESCAPE, no CONTENT-LAYOUT-SITE-MISSING', async () => {
  const r = await escapeCase(linkOutside('content/site/site.yaml'));
  for (const rep of [r.cvRep, r.ckRep]) {
    assert.deepEqual(escapes(rep).map((f) => f.location.file), ['content/site/site.yaml']);
    assert.ok(!rep.findings.some((f) => f.rule === 'CONTENT-LAYOUT-SITE-MISSING'));
  }
  const d = await escapeCase(linkOutside('content/site', true));
  for (const rep of [d.cvRep, d.ckRep]) {
    assert.deepEqual(escapes(rep).map((f) => f.location.file), ['content/site']);
    assert.ok(!rep.findings.some((f) => f.rule === 'CONTENT-LAYOUT-SITE-MISSING'));
  }
});

// ---------------------------------------------------------------------------------------------------------
// Phase 2 Step 2.5: mls.profile in site.yaml and intake.yaml must name a loaded mls-profile data file.

const TEST_MLS = fs.readFileSync(fixture('data/good-mls-profile.yaml'), 'utf8').replace('id: fixture-mls', 'id: test-mls');

/** content validate, intake validate and check --site on a harbor copy whose site.yaml and intake.yaml name `profile`. */
async function mlsCase(root, profile, { files = ['content/site/site.yaml', 'intake.yaml'], plugins } = {}) {
  const site = copyFixture(HARBOR);
  try {
    for (const rel of files) editYaml(path.join(site, rel), (d) => (profile === undefined ? d.deleteIn(['mls', 'profile']) : d.setIn(['mls', 'profile'], profile)));
    const env = { ...ENV, RE_ENGINE_ROOT: root };
    const json = async (args) => {
      const r = await main([...args, '--format', 'json'], { env, cwd: REPO_ROOT, ...(plugins ? { plugins } : {}) });
      return { exit: r.exitCode, rep: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
    };
    return {
      cv: await json(['content', 'validate', site]),
      iv: await json(['intake', 'validate', path.join(site, 'intake.yaml')]),
      ck: await json(['check', 'test/fixtures/html/minimal', '--site', site]),
      ckMd: (await main(['check', 'test/fixtures/html/minimal', '--site', site], { env, cwd: REPO_ROOT, ...(plugins ? { plugins } : {}) })).stdout,
    };
  } finally { removeCopy(site); }
}
const mlsFindings = (rep) => rep.findings.filter((f) => f.rule === 'MLS-PROFILE-UNKNOWN');

test('Step 2.5: mls.profile naming a loaded mls-profile validates in content validate, intake validate and check', async () => {
  const root = makeEngineRoot({ 'compliance/mls/test-mls.yaml': TEST_MLS });
  try {
    const r = await mlsCase(root, 'test-mls');
    for (const [name, x] of Object.entries({ cv: r.cv, iv: r.iv, ck: r.ck })) {
      assert.equal(x.exit, 0, `${name}: ${JSON.stringify(x.rep.findings)}`);
      assert.deepEqual(mlsFindings(x.rep), [], name);
    }
    const absent = await mlsCase(root, undefined);
    for (const x of [absent.cv, absent.iv, absent.ck]) assert.equal(x.exit, 0, JSON.stringify(x.rep.findings));
  } finally { removeEngineRoot(root); }
});

test('Step 2.5: an unknown mls.profile is MLS-PROFILE-UNKNOWN at /mls/profile (exit 1) in all three commands', async () => {
  const root = makeEngineRoot({ 'compliance/mls/test-mls.yaml': TEST_MLS });
  try {
    const r = await mlsCase(root, 'nope');
    const where = (rep) => mlsFindings(rep).map((f) => `${f.location.root}|${f.location.file}|${f.location.field}|${f.severity}`).sort();
    assert.equal(r.cv.exit, 1);
    assert.deepEqual(where(r.cv.rep), ['site|content/site/site.yaml|/mls/profile|blocker']);
    assert.equal(r.iv.exit, 1);
    assert.equal(mlsFindings(r.iv.rep).length, 1);
    assert.equal(mlsFindings(r.iv.rep)[0].location.root, 'input');
    assert.equal(mlsFindings(r.iv.rep)[0].location.field, '/mls/profile');
    assert.equal(r.ck.exit, 1);
    // check --site reads the site's intake.yaml too, so both documents are reported.
    assert.deepEqual(where(r.ck.rep), ['site|content/site/site.yaml|/mls/profile|blocker', 'site|intake.yaml|/mls/profile|blocker']);
    const f = mlsFindings(r.cv.rep)[0];
    assert.ok(f.location.line > 1);
    // Step 5.1: every temporary root copies data/compliance/, so the repo's real profiles load beside test-mls.
    assert.match(f.message, /no mls-profile data file has meta\.id "nope" \(loaded profiles: example-nnrmls, strict-default, test-mls\)/);
    assert.match(r.ckMd, /MLS-PROFILE-UNKNOWN/);
    assert.match(r.ckMd, /remove mls\.profile to use strict-default/);
    for (const x of [r.cv, r.iv, r.ck]) assert.equal(x.rep.findings.filter((g) => g.rule !== 'MLS-PROFILE-UNKNOWN' && g.severity === 'blocker').length, 0);
  } finally { removeEngineRoot(root); }
});

test('Step 2.5: only mls-profile files count; a root with none reports "loaded profiles: none"', async () => {
  // A rules file's meta.id is not a profile.
  const root = makeEngineRoot({ 'compliance/mls/test-mls.yaml': TEST_MLS });
  try {
    const r = await mlsCase(root, 'core-rules', { files: ['content/site/site.yaml'] });
    assert.equal(r.cv.exit, 1);
    assert.equal(mlsFindings(r.cv.rep).length, 1);
  } finally { removeEngineRoot(root); }
  // Step 5.1: the repo now ships mls/_strict-default.yaml and mls/example-nnrmls.yaml, and every temporary root
  // copies data/compliance/ (the registered compliance.idx needs the IDX rules defined there), so a root's loaded
  // profiles are those two; a profile the root does not hold is still MLS-PROFILE-UNKNOWN.
  const bare = makeEngineRoot();
  try {
    const r = await mlsCase(bare, 'test-mls', { files: ['content/site/site.yaml'] });
    assert.equal(r.cv.exit, 1);
    assert.match(mlsFindings(r.cv.rep)[0].message, /loaded profiles: example-nnrmls, strict-default\)/);
    assert.equal(r.iv.exit, 0, 'intake.yaml names no profile');
    const real = await mlsCase(bare, 'example-nnrmls', { files: ['content/site/site.yaml'] });
    assert.equal(real.cv.exit, 0, 'the repo\'s example profile is loaded data');
    assert.deepEqual(mlsFindings(real.cv.rep), []);
  } finally { removeEngineRoot(bare); }
  // No engine root can hold no profile now (the IDX rules live in the strict default), so the "none" wording is
  // shown on the reporting helper with data that has no mls-profile file.
  const found = [];
  const doc = { file: 'content/site/site.yaml', data: { mls: { profile: 'test-mls' } }, locate: () => ({ line: 3, column: 3 }) };
  reportUnknownMlsProfiles((rule, f) => found.push([rule, f.message]), [doc], { byKind: () => [] });
  assert.deepEqual(found, [['MLS-PROFILE-UNKNOWN', 'mls.profile: no mls-profile data file has meta.id "test-mls" (loaded profiles: none)']]);
});

test('Step 2.5: engine data is loaded only when a profile is named (invalid engine data exits 2 then)', async () => {
  const root = makeEngineRoot({ 'compliance/mls/test-mls.yaml': TEST_MLS, 'broken.yaml': 'meta:\n  id: broken\n' });
  // Step 3.2: compliance.team-name is registered for content-validate and intake-validate, so with the
  // default plugins those commands now always load engine data; the Step 2.5 rule is shown with the
  // Phase 1 plugins (none registered for a validate command).
  const phase1Plugins = [htmlBasics, siteGates];
  try {
    const none = await mlsCase(root, undefined, { files: ['content/site/site.yaml'], plugins: phase1Plugins });
    assert.equal(none.cv.exit, 0, 'no profile named: Phase 1 behaviour, engine data not loaded');
    assert.equal(none.iv.exit, 0);
    const named = await mlsCase(root, 'test-mls', { files: ['content/site/site.yaml'], plugins: phase1Plugins });
    assert.equal(named.cv.exit, 2);
    assert.match(named.cv.stderr, /engine rule data invalid/);
    assert.equal(none.ck.exit, 2, 'check always loads engine data');
    const withValidatePlugin = await mlsCase(root, undefined, { files: ['content/site/site.yaml'] });
    assert.equal(withValidatePlugin.cv.exit, 2, 'a registered content-validate plugin loads engine data');
    assert.equal(withValidatePlugin.iv.exit, 2, 'a registered intake-validate plugin loads engine data');
  } finally { removeEngineRoot(root); }
});

test('Step 2.5: helpers mlsProfileId and docsNamingMlsProfile', () => {
  assert.equal(DEFAULT_MLS_PROFILE, 'strict-default');
  assert.equal(mlsProfileId({ mls: { names: [] } }), 'strict-default');
  assert.equal(mlsProfileId(null), 'strict-default');
  assert.equal(mlsProfileId({ mls: { profile: 'test-mls' } }), 'test-mls');
  const a = { file: 'a', data: { mls: { profile: 'x' } } };
  assert.deepEqual(docsNamingMlsProfile([a, null, undefined, { file: 'b', data: null }, { file: 'c', data: { mls: {} } }]), [a]);
});
