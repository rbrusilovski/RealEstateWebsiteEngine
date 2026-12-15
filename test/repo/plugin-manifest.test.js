import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../helpers/paths.js';

const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, '.claude-plugin', 'plugin.json'), 'utf8'));
const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));

test('manifest has exactly the allowed keys', () => {
  assert.deepEqual(Object.keys(manifest).sort(), ['author', 'description', 'keywords', 'name', 'version']);
  assert.equal(manifest.license, undefined);
  assert.equal(manifest.homepage, undefined);
});

test('manifest name is kebab-case and version matches package.json', () => {
  assert.match(manifest.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.equal(manifest.version, rootPkg.version);
});

test('description is non-empty and at most 300 chars', () => {
  assert.equal(typeof manifest.description, 'string');
  assert.ok(manifest.description.trim().length > 0);
  assert.ok(manifest.description.length <= 300);
});

test('author and keywords are well-formed', () => {
  assert.equal(typeof manifest.author?.name, 'string');
  assert.ok(Array.isArray(manifest.keywords) && manifest.keywords.length > 0);
  for (const k of manifest.keywords) assert.match(k, /^[a-z0-9-]+$/);
});

test('no root bin/ directory (plugin runtime treats it as plugin binaries)', () => {
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'bin')), false);
});

test('skills/ is absent or contains only <name>/SKILL.md folders', () => {
  const dir = path.join(REPO_ROOT, 'skills');
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    assert.ok(e.isDirectory(), `skills/${e.name} must be a directory`);
    assert.ok(fs.existsSync(path.join(dir, e.name, 'SKILL.md')), `skills/${e.name}/SKILL.md missing`);
  }
});
