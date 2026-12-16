import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../helpers/paths.js';

const read = (p) => fs.readFileSync(path.join(REPO_ROOT, p), 'utf8');
const pkgFiles = ['package.json', 'packages/schema/package.json', 'packages/cli/package.json', 'packages/mcp/package.json'];
const doc = read('DEPENDENCIES.md');
const lock = JSON.parse(read('package-lock.json'));

function depsOf(pkg) {
  const out = [];
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const [name, spec] of Object.entries(pkg[field] ?? {})) out.push({ name, spec, field });
  }
  return out;
}

test('every external dependency is pinned exactly and listed in DEPENDENCIES.md with that version', () => {
  for (const f of pkgFiles) {
    const pkg = JSON.parse(read(f));
    for (const { name, spec } of depsOf(pkg)) {
      if (name.startsWith('@website-engine/')) continue;
      assert.match(spec, /^\d+\.\d+\.\d+$/, `${f}: ${name}@${spec} must be an exact version`);
      const row = doc.split('\n').find((l) => l.includes(`\`${name}\``) && l.trim().startsWith('|'));
      assert.ok(row, `${name} missing from DEPENDENCIES.md`);
      assert.ok(row.includes(spec), `${name}: DEPENDENCIES.md must list version ${spec}`);
    }
  }
});

test('no ^ or ~ ranges in any package.json', () => {
  for (const f of pkgFiles) assert.doesNotMatch(read(f), /"[\^~]\d/, `${f} has a range`);
});

test('internal @website-engine/* dependencies use file: specs', () => {
  for (const f of pkgFiles) {
    const pkg = JSON.parse(read(f));
    for (const { name, spec } of depsOf(pkg)) {
      if (name.startsWith('@website-engine/')) assert.match(spec, /^file:\.\.\//, `${f}: ${name} must be file:`);
    }
  }
});

test('every @website-engine/* lockfile entry is a link and none resolves to a registry', () => {
  let seen = 0;
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    if (!/(^|\/)node_modules\/@website-engine\//.test(key)) continue;
    seen += 1;
    assert.equal(entry.link, true, `${key} must be a link`);
    assert.ok(!/^https?:/.test(entry.resolved ?? ''), `${key} resolves to a registry URL`);
  }
  assert.ok(seen >= 2, 'expected lockfile entries for both workspaces');
  assert.doesNotMatch(JSON.stringify(lock), /registry[^"]*@website-engine/);
});

test('lockfile versions of direct dependencies equal the pinned versions', () => {
  for (const f of pkgFiles) {
    const pkg = JSON.parse(read(f));
    for (const { name, spec } of depsOf(pkg)) {
      if (name.startsWith('@website-engine/')) continue;
      const entry = lock.packages[`node_modules/${name}`];
      assert.ok(entry, `${name} not in lockfile`);
      assert.equal(entry.version, spec);
    }
  }
});
