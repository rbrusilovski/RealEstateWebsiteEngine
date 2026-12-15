// @website-engine/schema stays self-contained: only relative imports inside the package or `zod` (C18).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../helpers/paths.js';

const PKG = path.join(REPO_ROOT, 'packages/schema');
const IMPORT_RE = /(?:^|[\s;])(?:import|export)\s[^'"`]*?from\s*['"]([^'"]+)['"]|(?:^|[\s;(])import\s*\(?\s*['"]([^'"]+)['"]/g;

function* jsFiles(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* jsFiles(p);
    else if (e.name.endsWith('.js')) yield p;
  }
}

test('every import in packages/schema/src is relative inside the package or exactly zod', () => {
  let seen = 0;
  for (const file of jsFiles(path.join(PKG, 'src'))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(IMPORT_RE)) {
      const spec = m[1] ?? m[2];
      seen += 1;
      assert.ok(!spec.startsWith('node:'), `${file}: ${spec}`);
      if (spec === 'zod') continue;
      assert.ok(spec.startsWith('./') || spec.startsWith('../'), `${file}: non-relative import ${spec}`);
      const target = path.resolve(path.dirname(file), spec);
      assert.ok(target.startsWith(`${PKG}${path.sep}`), `${file}: ${spec} leaves the package`);
      assert.ok(fs.existsSync(target), `${file}: ${spec} does not exist`);
    }
  }
  assert.ok(seen > 20);
});

test('packages/schema dependencies are exactly { zod: 4.6.7 }', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8'));
  assert.deepEqual(pkg.dependencies, { zod: '4.6.7' });
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);
});
