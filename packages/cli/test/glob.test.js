import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as globModule from '../src/io/glob.js';
import { globToRegExp } from './helpers/glob-oracle.js';

const { matchGlob, compileGlob, MAX_GLOB_LENGTH, GlobError } = globModule;

test('* ? and ** semantics', () => {
  assert.equal(matchGlob('*.html', 'index.html'), true);
  assert.equal(matchGlob('*.html', 'a/index.html'), false);
  assert.equal(matchGlob('**/*.html', 'index.html'), true);
  assert.equal(matchGlob('**/*.html', 'a/b/index.html'), true);
  assert.equal(matchGlob('/listings/**', '/listings/a/'), true);
  assert.equal(matchGlob('/listings/**', '/about/'), false);
  assert.equal(matchGlob('listings/**/index.html', 'listings/index.html'), true);
  assert.equal(matchGlob('listings/**/index.html', 'listings/a/b/index.html'), true);
  assert.equal(matchGlob('p?ge', 'page'), true);
  assert.equal(matchGlob('p?ge', 'p/ge'), false);
  assert.equal(matchGlob('x', undefined), false);
});

test('regex metacharacters are literal (C8)', () => {
  assert.equal(matchGlob('a(b)+c.html', 'a(b)+c.html'), true);
  assert.equal(matchGlob('a(b)+c.html', 'abbbcXhtml'), false);
  assert.equal(matchGlob('a.b', 'axb'), false);
  assert.equal(matchGlob('[x]{2}|y$^\\', '[x]{2}|y$^\\'), true);
  assert.equal(matchGlob('a-b', 'a-b'), true);
});

test('repeated ** collapse and long patterns are rejected', () => {
  assert.equal(globToRegExp('**/**/**/x').source, globToRegExp('**/x').source);
  assert.equal(globToRegExp('a/****').source, globToRegExp('a/**').source);
  assert.throws(() => globToRegExp('a'.repeat(MAX_GLOB_LENGTH + 1)), GlobError);
  assert.throws(() => globToRegExp(3), GlobError);
  assert.doesNotThrow(() => globToRegExp('a'.repeat(MAX_GLOB_LENGTH)));
});

test('J1-17: a pathological pattern (*a × 100 then *b) against 200 a characters is false in under 200 ms', () => {
  const pattern = '*a'.repeat(100) + '*b';
  assert.ok(pattern.length <= MAX_GLOB_LENGTH);
  const value = 'a'.repeat(200);
  const t0 = performance.now();
  assert.equal(matchGlob(pattern, value), false);
  const ms = performance.now() - t0;
  assert.ok(ms < 200, `took ${ms} ms`);
  assert.equal(matchGlob(pattern, `${value}b`), true);
});

test('J1-17: compileGlob agrees with the reference RegExp translation on generated cases', () => {
  // Deterministic pseudo-random patterns and values over a small alphabet (short, so the RegExp stays fast).
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const pick = (alphabet, len) => Array.from({ length: len }, () => alphabet[rnd(alphabet.length)]).join('');
  let checked = 0;
  for (let i = 0; i < 3000; i += 1) {
    const pattern = pick(['a', 'b', '/', '*', '**', '**/', '?', '.', '\n'], 1 + rnd(7));
    const m = compileGlob(pattern);
    const re = globToRegExp(pattern);
    for (let j = 0; j < 5; j += 1) {
      const value = pick(['a', 'b', '/', '.', '\n'], rnd(9));
      assert.equal(m(value), re.test(value), `pattern ${JSON.stringify(pattern)} value ${JSON.stringify(value)}`);
      checked += 1;
    }
  }
  assert.equal(checked, 15000);
  assert.equal(compileGlob('a')(undefined), false);
});

test('J2-9: the RegExp oracle lives in test helpers; production glob.js exports no globToRegExp', () => {
  assert.equal(Object.hasOwn(globModule, 'globToRegExp'), false);
});
