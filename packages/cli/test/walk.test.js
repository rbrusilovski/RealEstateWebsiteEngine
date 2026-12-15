import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { walk, readTextCapped } from '../src/io/walk.js';

function tree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 're-walk-'));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 're-walk-out-'));
  fs.mkdirSync(path.join(root, 'b', 'c'), { recursive: true });
  fs.writeFileSync(path.join(root, 'index.html'), '<!doctype html>');
  fs.writeFileSync(path.join(root, 'b', 'c', 'page.html'), 'x');
  fs.writeFileSync(path.join(root, 'big.css'), 'a'.repeat(2000));
  fs.writeFileSync(path.join(root, 'photo.png'), Buffer.alloc(3000));
  fs.writeFileSync(path.join(outside, 'secret.html'), 'secret');
  fs.symlinkSync(path.join(outside, 'secret.html'), path.join(root, 'link.html'));
  fs.symlinkSync(outside, path.join(root, 'linkdir'));
  return { root, outside, cleanup: () => { fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); } };
}

test('walk lists files sorted with posix paths and never follows symlinks', () => {
  const t = tree();
  try {
    const entries = walk(t.root, { maxTextBytes: 1000 });
    assert.deepEqual(entries.map((e) => e.file), ['b/c/page.html', 'big.css', 'index.html', 'link.html', 'linkdir', 'photo.png']);
    const link = entries.find((e) => e.file === 'link.html');
    assert.equal(link.type, 'symlink');
    assert.ok(!entries.some((e) => e.file.startsWith('linkdir/')));
    assert.equal(entries.find((e) => e.file === 'big.css').oversize, true);
    const png = entries.find((e) => e.file === 'photo.png');
    assert.equal(png.text, false);
    assert.equal(png.oversize, false, 'binary files are never oversize-skipped');
    assert.equal(png.size, 3000);
  } finally { t.cleanup(); }
});

test('readTextCapped refuses symlinks and oversize files', () => {
  const t = tree();
  try {
    assert.deepEqual(readTextCapped(path.join(t.root, 'index.html')), { ok: true, text: '<!doctype html>' });
    const big = readTextCapped(path.join(t.root, 'big.css'), { maxBytes: 100 });
    assert.equal(big.ok, false);
    assert.equal(big.reason, 'oversize');
    assert.ok(big.size > 100); // J1-13: the size is reported for the message
    assert.deepEqual(readTextCapped(path.join(t.root, 'link.html')), { ok: false, reason: 'symlink' });
    assert.equal(readTextCapped(path.join(t.root, 'link.html'), { allowSymlink: true }).ok, true);
    assert.deepEqual(readTextCapped(t.root), { ok: false, reason: 'not-file', directory: true });
  } finally { t.cleanup(); }
});
