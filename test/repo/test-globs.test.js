// J1-6: the offline `npm test` globs cover every package and repo test, and nothing under test/e2e,
// test/browser or test/template; workspace scripts use the no-network hook.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../helpers/paths.js';

const pkg = (rel) => JSON.parse(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'));
const globsOf = (script) => [...script.matchAll(/"([^"]*\*[^"]*\.test\.js)"/g)].map((m) => m[1]);
const matches = (globs, file) => globs.some((g) => path.matchesGlob(file, g));

function testFiles(dir, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...testFiles(path.join(dir, e.name), r));
    else if (e.name.endsWith('.test.js')) out.push(r);
  }
  return out;
}

test('root test and test:coverage globs: every *.test.js in the repo, never later-phase dirs', () => {
  const { scripts } = pkg('package.json');
  for (const name of ['test', 'test:coverage']) {
    const globs = globsOf(scripts[name]);
    assert.deepEqual(globs, ['packages/*/test/**/*.test.js', 'test/repo/**/*.test.js'], name);
    assert.match(scripts[name], /--import \.\/test\/setup\/no-network\.js/);
    for (const f of testFiles(REPO_ROOT)) assert.ok(matches(globs, f), `${name} does not match ${f}`);
    for (const later of ['test/e2e/x.test.js', 'test/browser/x.test.js', 'test/template/x.test.js']) {
      assert.ok(!matches(globs, later), `${name} would run ${later}`);
    }
  }
});

test('workspace test scripts use the root no-network hook and a glob matching their tests', () => {
  for (const p of ['schema', 'cli']) {
    const script = pkg(`packages/${p}/package.json`).scripts.test;
    assert.match(script, /--import \.\.\/\.\.\/test\/setup\/no-network\.js/, p);
    const globs = globsOf(script);
    assert.deepEqual(globs, ['test/**/*.test.js'], p);
    const files = testFiles(path.join(REPO_ROOT, 'packages', p, 'test'), 'test');
    assert.ok(files.length > 0);
    for (const f of files) assert.ok(matches(globs, f), `${p}: ${f}`);
  }
});
