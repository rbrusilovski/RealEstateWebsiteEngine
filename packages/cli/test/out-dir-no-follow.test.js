// Review round 1, C13 (roadmap §1.8 write rule): report.md, report.json and broker-checklist.md are written
// only inside the directory the caller names. A symlink (or a directory) at one of those names in the output
// directory is refused with exit 2 naming the path, and the link's target, existing or not, is left alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCli } from '../../../test/helpers/run-cli.js';
import { check, writeReportFiles, writeBrokerChecklist, EngineError } from '../src/api.js';
import { assertWritableTarget, writeFileNoFollow } from '../src/io/write-file.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';

const MINIMAL = 'test/fixtures/html/minimal';
const HARBOR = 'test/fixtures/clients/harbor-solo-tx';
const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const NAMES = ['report.md', 'report.json', 'broker-checklist.md'];

/** A fresh temp tree: `out/` (the output directory) and `victim/secret.txt` holding ORIGINAL. */
function tree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-nofollow-'));
  const out = path.join(root, 'out');
  const victim = path.join(root, 'victim');
  fs.mkdirSync(out);
  fs.mkdirSync(victim);
  fs.writeFileSync(path.join(victim, 'secret.txt'), 'ORIGINAL');
  return { root, out, victim, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

/** Temp files the helper might leave behind. */
const leftovers = (dir) => fs.readdirSync(dir).filter((n) => n.endsWith('.tmp'));

for (const name of NAMES) {
  for (const existing of [true, false]) {
    test(`CLI check --out-dir: a symlinked ${name} (target ${existing ? 'existing' : 'missing'}) exits 2 and leaves the target alone`, () => {
      const t = tree();
      try {
        const target = path.join(t.victim, existing ? 'secret.txt' : 'new.md');
        const link = path.join(t.out, name);
        fs.symlinkSync(target, link);
        const r = runCli(['check', MINIMAL, '--site', HARBOR, '--out-dir', t.out, '--broker-checklist']);
        assert.equal(r.code, 2, r.stderr);
        assert.ok(r.stderr.includes(link), `stderr names ${link}: ${r.stderr}`);
        assert.match(r.stderr, /it is a symbolic link/);
        assert.doesNotMatch(r.stderr, /internal error/);
        if (existing) assert.equal(fs.readFileSync(target, 'utf8'), 'ORIGINAL');
        else assert.equal(fs.existsSync(target), false, `${target} must not be created`);
        assert.deepEqual(fs.readdirSync(t.victim), ['secret.txt']);
        assert.ok(fs.lstatSync(link).isSymbolicLink(), 'the link itself is left in place');
        assert.deepEqual(leftovers(t.out), []);
        // A report.md / report.json link stops the run before either report file is written.
        if (name !== 'broker-checklist.md') assert.deepEqual(fs.readdirSync(t.out), [name]);
      } finally { t.done(); }
    });
  }
}

test('CLI check --out-dir: an output directory that is itself a symlink is the caller\'s choice and is written into', () => {
  const t = tree();
  try {
    const real = path.join(t.root, 'real');
    fs.mkdirSync(real);
    const linkDir = path.join(t.root, 'linked-out');
    fs.symlinkSync(real, linkDir);
    const r = runCli(['check', MINIMAL, '--site', HARBOR, '--out-dir', linkDir, '--broker-checklist']);
    assert.notEqual(r.code, 2, r.stderr);
    assert.deepEqual(fs.readdirSync(real).sort(), ['broker-checklist.md', 'report.json', 'report.md']);
  } finally { t.done(); }
});

test('CLI --out-dir: an existing regular report.md is replaced, and a hard link to it keeps its old content', () => {
  const t = tree();
  try {
    const report = path.join(t.out, 'report.md');
    fs.writeFileSync(report, 'OLD');
    const hard = path.join(t.victim, 'hard.md');
    fs.linkSync(report, hard);
    const r = runCli(['check', MINIMAL, '--out-dir', t.out]);
    assert.notEqual(r.code, 2, r.stderr);
    assert.match(fs.readFileSync(report, 'utf8'), /# re-engine check report/);
    assert.equal(fs.readFileSync(hard, 'utf8'), 'OLD');
    assert.deepEqual(leftovers(t.out), []);
  } finally { t.done(); }
});

test('API: writeReportFiles and writeBrokerChecklist refuse a symlinked target with an EngineError naming it', async () => {
  const res = await check({ dist: path.join(REPO_ROOT, MINIMAL), site: path.join(REPO_ROOT, HARBOR), env: ENV, brokerChecklist: true });
  for (const name of NAMES) {
    const t = tree();
    try {
      const target = path.join(t.victim, 'secret.txt');
      const link = path.join(t.out, name);
      fs.symlinkSync(target, link);
      const write = name === 'broker-checklist.md'
        ? () => writeBrokerChecklist(res.brokerChecklist, t.out)
        : () => writeReportFiles(res.report, t.out);
      assert.throws(write, (e) => e instanceof EngineError && e.message.includes(link) && /symbolic link/.test(e.message));
      assert.equal(fs.readFileSync(target, 'utf8'), 'ORIGINAL');
    } finally { t.done(); }
  }
});

test('io/write-file: missing and regular targets are written; links, directories and unreadable paths are refused', () => {
  const t = tree();
  try {
    const file = path.join(t.out, 'a.txt');
    assert.doesNotThrow(() => assertWritableTarget(file));
    assert.equal(writeFileNoFollow(file, 'one'), file);
    assert.equal(writeFileNoFollow(file, 'two'), file);
    assert.equal(fs.readFileSync(file, 'utf8'), 'two');
    const link = path.join(t.out, 'link.txt');
    fs.symlinkSync(path.join(t.victim, 'secret.txt'), link);
    assert.throws(() => writeFileNoFollow(link, 'x', { prefix: '--out-dir out' }), (e) => e instanceof EngineError
      && e.message === `--out-dir out: cannot write ${link} (it is a symbolic link; only a regular file is replaced, a link is never followed)`);
    const dangling = path.join(t.out, 'dangling.txt');
    fs.symlinkSync(path.join(t.victim, 'nope.txt'), dangling);
    assert.throws(() => writeFileNoFollow(dangling, 'x'), /cannot write .*dangling\.txt \(it is a symbolic link/);
    assert.equal(fs.existsSync(path.join(t.victim, 'nope.txt')), false);
    const dir = path.join(t.out, 'sub');
    fs.mkdirSync(dir);
    assert.throws(() => writeFileNoFollow(dir, 'x'), /cannot write .*sub \(it is a directory/);
    fs.writeFileSync(path.join(t.out, 'plain'), 'x');
    assert.throws(() => assertWritableTarget(path.join(t.out, 'plain', 'child')), /cannot write .*child \(ENOTDIR\)/);
    assert.throws(() => writeFileNoFollow(path.join(t.out, 'missing-dir', 'f.txt'), 'x'), /cannot write .*f\.txt \(ENOENT\)/);
    assert.equal(fs.readFileSync(path.join(t.victim, 'secret.txt'), 'utf8'), 'ORIGINAL');
    assert.deepEqual(leftovers(t.out), []);
  } finally { t.done(); }
});
