import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globToRegExp, matchGlob, MAX_GLOB_LENGTH, GlobError } from '../src/io/glob.js';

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
