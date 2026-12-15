// Fixture hygiene (plan 7, R11): fixture flags, 555-0100..0199 phones, .test hosts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse } from 'yaml';
import { FIXTURES } from '../helpers/paths.js';

const TEXT_EXT = new Set(['.yaml', '.yml', '.md', '.html', '.js', '.json', '.txt']);

function listFiles(dir) {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath ?? e.path, e.name))
    .sort();
}
const rel = (f) => path.relative(FIXTURES, f).split(path.sep).join('/');
const all = listFiles(FIXTURES).filter((f) => TEXT_EXT.has(path.extname(f)));

function docOf(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.md')) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
    return m ? parse(m[1]) : null;
  }
  return parse(text);
}

function* walkValues(value, pathKeys = []) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) yield* walkValues(value[i], [...pathKeys, i]);
  } else if (value && typeof value === 'object') {
    yield { value, path: pathKeys };
    for (const [k, v] of Object.entries(value)) yield* walkValues(v, [...pathKeys, k]);
  } else {
    yield { value, path: pathKeys };
  }
}

/** Problems with the fixture flags of client documents: each needs fixture: true, and each license too. */
export function clientFlagProblems(files, relName = rel) {
  const problems = [];
  for (const f of files) {
    const doc = docOf(f);
    if (doc?.fixture !== true) problems.push(`${relName(f)} needs fixture: true`);
    for (const { value, path: p } of walkValues(doc)) {
      if (p.length >= 2 && p.at(-2) === 'licenses' && value && typeof value === 'object' && value.fixture !== true) {
        problems.push(`${relName(f)} license at ${p.join('.')} needs fixture: true`);
      }
    }
  }
  return problems;
}

const CLIENT_DOC_RE = /\.(ya?ml|md)$/;
// Client documents: base clients, and the site copies inside compliance HTML fixtures (Phase 2 Step 3.1).
const isClientDoc = (f) => CLIENT_DOC_RE.test(f)
  && (rel(f).startsWith('clients/') || /^html\/compliance\/[^/]+\/site\//.test(rel(f)));

test('every client fixture document has fixture: true, and every license too', () => {
  const clientFiles = all.filter(isClientDoc);
  assert.ok(clientFiles.filter((f) => rel(f).startsWith('clients/')).length >= 10);
  assert.deepEqual(clientFlagProblems(clientFiles), []);
});

test('a compliance fixture site copy without fixture: true fails the hygiene check', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 're-hygiene-'));
  try {
    const site = path.join(tmp, 'html', 'compliance', 'bad-case', 'site');
    fs.mkdirSync(path.join(site, 'content', 'site'), { recursive: true });
    fs.mkdirSync(path.join(site, 'content', 'people'), { recursive: true });
    const siteYaml = path.join(site, 'content', 'site', 'site.yaml');
    const person = path.join(site, 'content', 'people', 'pat-example.md');
    fs.writeFileSync(siteYaml, 'schema_version: 1\nlocale: en-US\n');
    fs.writeFileSync(person, '---\nschema_version: 1\nfixture: true\nlicenses:\n  - state: TX\n    type: sales_agent\n    number: "1"\n---\nBody.\n');
    const tmpRel = (f) => path.relative(tmp, f).split(path.sep).join('/');
    const files = [siteYaml, person].filter((f) => /^html\/compliance\/[^/]+\/site\//.test(tmpRel(f)));
    assert.equal(files.length, 2, 'both temp files are site-copy documents');
    assert.deepEqual(clientFlagProblems(files, tmpRel), [
      'html/compliance/bad-case/site/content/site/site.yaml needs fixture: true',
      'html/compliance/bad-case/site/content/people/pat-example.md license at licenses.0 needs fixture: true',
    ]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('data, knowledge, suppression and content-invalid fixtures are flagged as fixtures', () => {
  for (const f of all.filter((x) => /^(data|suppressions|content-invalid)\//.test(rel(x)))) {
    let doc;
    try { doc = docOf(f); } catch { continue; } // deliberately broken YAML fixtures
    const flag = doc?.meta ? doc.meta.fixture : doc?.fixture;
    assert.equal(flag, true, `${rel(f)} needs fixture: true`);
  }
  for (const f of all.filter((x) => rel(x).startsWith('knowledge/'))) {
    const doc = docOf(f);
    if (doc) assert.equal(doc.fixture, true, `${rel(f)} needs fixture: true`);
  }
});

const NANP_RE = /(?:\+1[\s.-]?|(?<![\d+]))\(?(\d{3})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})(?!\d)/g;

test('every phone number is in the 555-0100..0199 range', () => {
  let seen = 0;
  for (const f of all) {
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(NANP_RE)) {
      seen += 1;
      const ok = m[2] === '555' && Number(m[3]) >= 100 && Number(m[3]) <= 199;
      assert.ok(ok, `${rel(f)}: phone-shaped number "${m[0]}" outside 555-0100..0199`);
    }
  }
  assert.ok(seen > 5, 'expected fixture phone numbers');
});

function exemptUrls(f) {
  if (!/^(data|knowledge)\//.test(rel(f))) return new Set();
  const out = new Set();
  let doc;
  try { doc = docOf(f); } catch {
    // Deliberately broken YAML: fall back to `url:` lines.
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/^\s*(?:- )?url: (\S+)$/gm)) out.add(m[1]);
    return out;
  }
  for (const { value, path: p } of walkValues(doc)) {
    if (typeof value === 'string' && p.at(-1) === 'url' && p.includes('sources')) out.add(value);
  }
  return out;
}

test('every e-mail and URL host ends in .test (except real regulator URLs in sources)', () => {
  const urlRe = /https?:\/\/([^/\s"'<>)]+)[^\s"'<>)]*/g;
  const mailRe = /[\w.+-]+@((?:[\w-]+\.)+[\w-]+)/g;
  for (const f of all) {
    if (rel(f).startsWith('tools/')) continue;
    const text = fs.readFileSync(f, 'utf8');
    const exempt = exemptUrls(f);
    for (const m of text.matchAll(urlRe)) {
      const host = m[1].toLowerCase();
      if (host.endsWith('.test') || host.endsWith('.invalid')) continue;
      assert.ok(exempt.has(m[0]), `${rel(f)}: URL host ${host} must end in .test`);
    }
    for (const m of text.matchAll(mailRe)) {
      assert.ok(m[1].toLowerCase().endsWith('.test'), `${rel(f)}: e-mail ${m[0]} must use a .test domain`);
    }
  }
});

test('fixture PNGs are regenerated byte-for-byte by tools/make-png.js', async () => {
  const { makePng, FIXTURE_IMAGES, CLIENT_IMAGES } = await import('../fixtures/tools/make-png.js');
  assert.equal(CLIENT_IMAGES['harbor-solo-tx'], FIXTURE_IMAGES);
  for (const [client, images] of Object.entries(CLIENT_IMAGES)) {
    for (const [p, rgb] of Object.entries(images)) {
      const file = path.join(FIXTURES, 'clients', client, 'media', p);
      assert.deepEqual(fs.readFileSync(file), makePng(64, 48, rgb), `${client}/${p}`);
    }
  }
});

test('every client fixture PNG is listed in tools/make-png.js', async () => {
  const { CLIENT_IMAGES } = await import('../fixtures/tools/make-png.js');
  const listed = new Set(Object.entries(CLIENT_IMAGES).flatMap(([c, imgs]) => Object.keys(imgs).map((p) => `clients/${c}/media/${p}`)));
  const pngs = listFiles(path.join(FIXTURES, 'clients')).filter((f) => f.endsWith('.png')).map(rel);
  assert.deepEqual(pngs.filter((p) => !listed.has(p)), []);
});
