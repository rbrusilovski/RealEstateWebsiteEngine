import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { loadDist, urlPathFor } from '../src/dist/load-dist.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const check = async (dist) => {
  const r = await main(['check', dist, '--only', 'core.html-basics', '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  return { ...r, report: JSON.parse(r.stdout) };
};

const CASES = {
  'missing-lang': ['HTML-LANG', 2, 1],
  'empty-lang': ['HTML-LANG', 2, 1],
  'two-h1': ['HTML-ONE-H1', 9, 1],
  'no-h1': ['HTML-ONE-H1', null, 1],
  quirks: ['HTML-PARSE', 1, 1],
  'parse-error': ['HTML-PARSE-ERROR', 9, 0],
};

for (const [name, [rule, line, exit]] of Object.entries(CASES)) {
  test(`html/core/${name} yields exactly ${rule} at line ${line}`, async () => {
    const r = await check(`test/fixtures/html/core/${name}`);
    assert.equal(r.exitCode, exit);
    assert.deepEqual(r.report.findings.map((f) => f.rule), [rule]);
    const f = r.report.findings[0];
    assert.equal(f.location.line, line);
    assert.equal(f.location.root, 'dist');
    assert.equal(f.location.file, 'index.html');
    assert.equal(f.location.page, '/');
    assert.equal(f.check, 'core.html-basics');
  });
}

test('details: parse error evidence, h1 count and excerpt, lang selector', async () => {
  const pe = (await check('test/fixtures/html/core/parse-error')).report.findings[0];
  assert.deepEqual(pe.evidence, { code: 'duplicate-attribute', line: 9, col: 15 });
  const h1 = (await check('test/fixtures/html/core/two-h1')).report.findings[0];
  assert.deepEqual(h1.evidence, { count: 2 });
  assert.equal(h1.location.selector, 'h1');
  assert.match(h1.location.excerpt, /^<h1>Second heading/);
  const lang = (await check('test/fixtures/html/core/missing-lang')).report.findings[0];
  assert.equal(lang.location.selector, 'html');
  assert.equal(lang.non_suppressible, true);
});

test('minimal fixture yields no html-basics findings', async () => {
  const r = await check('test/fixtures/html/minimal');
  assert.equal(r.exitCode, 0);
  assert.deepEqual(r.report.findings, []);
  assert.deepEqual(r.report.checks.map((c) => [c.id, c.status]), [['core.html-basics', 'ran']]);
});

test('empty and non-UTF-8 files are HTML-PARSE; dist model lists every file (C3)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-dist-'));
  try {
    fs.writeFileSync(path.join(dir, 'empty.html'), '   \n');
    fs.mkdirSync(path.join(dir, 'latin'));
    fs.writeFileSync(path.join(dir, 'latin', 'index.html'), Buffer.from([0x3c, 0x70, 0x3e, 0xe9, 0x3c, 0x2f, 0x70, 0x3e]));
    fs.writeFileSync(path.join(dir, 'logo.png'), Buffer.alloc(10));
    const r = await check(dir);
    assert.equal(r.exitCode, 1);
    assert.deepEqual(r.report.findings.map((f) => `${f.rule}|${f.location.page}|${f.message}`).sort(), [
      'HTML-PARSE|/empty.html|File is empty',
      'HTML-PARSE|/latin/|File is not valid UTF-8',
    ]);
    const { dist } = loadDist(dir);
    assert.deepEqual(dist.files.map((f) => f.file), ['empty.html', 'latin/index.html', 'logo.png']);
    assert.equal(dist.files[2].size, 10);
    assert.equal(dist.pages.length, 2);
    assert.equal(dist.files[0].readText(), '   \n');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('urlPathFor', () => {
  assert.equal(urlPathFor('index.html'), '/');
  assert.equal(urlPathFor('about/index.html'), '/about/');
  assert.equal(urlPathFor('a/b.html'), '/a/b.html');
  assert.equal(urlPathFor('x/index.htm'), '/x/');
});

test('J1-7: DistFile.readBytes() returns the exact bytes of a binary file; a smaller cap throws', async () => {
  const { fixture } = await import('../../../test/helpers/paths.js');
  const dir = fixture('clients/harbor-solo-tx/media/listings');
  const { dist } = loadDist(dir);
  const f = dist.files.find((x) => x.file === '412-heron-way-1.png');
  const bytes = f.readBytes();
  const expected = fs.readFileSync(path.join(dir, '412-heron-way-1.png'));
  assert.ok(Buffer.isBuffer(bytes));
  assert.equal(bytes.length, expected.length);
  assert.ok(bytes.equals(expected));
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.throws(() => f.readBytes({ maxBytes: 8 }), (e) => e.name === 'EngineError' && /412-heron-way-1\.png/.test(e.message));
});

test('J1-7: readBytes() refuses a file that became a symbolic link after loading', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-bytes-'));
  try {
    fs.writeFileSync(path.join(dir, 'a.bin'), Buffer.from([1, 2, 3]));
    fs.writeFileSync(path.join(dir, 'outside.bin'), Buffer.from([9]));
    const { dist } = loadDist(dir);
    const f = dist.files.find((x) => x.file === 'a.bin');
    assert.deepEqual([...f.readBytes()], [1, 2, 3]);
    fs.rmSync(path.join(dir, 'a.bin'));
    fs.symlinkSync(path.join(dir, 'outside.bin'), path.join(dir, 'a.bin'));
    assert.throws(() => f.readBytes(), /not a regular file/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J2-13: readText() returns a normal text file, refuses a symlink swapped in after loading, throws over 5 MB', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-text-'));
  try {
    fs.writeFileSync(path.join(dir, 'a.css'), 'body { color: red; }\n');
    fs.writeFileSync(path.join(dir, 'b.css'), 'p {}\n');
    fs.writeFileSync(path.join(dir, 'outside.txt'), 'SECRET');
    const { dist } = loadDist(dir);
    const a = dist.files.find((x) => x.file === 'a.css');
    const b = dist.files.find((x) => x.file === 'b.css');
    assert.equal(a.readText(), 'body { color: red; }\n');
    fs.rmSync(path.join(dir, 'a.css'));
    fs.symlinkSync(path.join(dir, 'outside.txt'), path.join(dir, 'a.css'));
    assert.throws(() => a.readText(), (e) => e.name === 'EngineError' && /a\.css is not a regular file/.test(e.message));
    fs.writeFileSync(path.join(dir, 'b.css'), Buffer.alloc(5 * 1024 * 1024 + 1, 0x20));
    assert.throws(() => b.readText(), (e) => e.name === 'EngineError' && /b\.css is 5242881 bytes, more than the 5242880-byte limit of readText\(\)/.test(e.message));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J1-16: an <h1> inside <template> content is not document structure (html/core/h1-in-template -> exit 0)', async () => {
  const r = await check('test/fixtures/html/core/h1-in-template');
  assert.equal(r.exitCode, 0, r.stdout);
  assert.deepEqual(r.report.findings, []);
  const all = await main(['check', 'test/fixtures/html/core/h1-in-template'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(all.exitCode, 0, all.stdout);
});
