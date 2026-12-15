import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitFrontmatter, parseFrontmatter } from '../src/io/frontmatter.js';

test('splits frontmatter and body with line numbers', () => {
  const s = splitFrontmatter('---\na: 1\nb: 2\n---\n# Title\nBody\n');
  assert.equal(s.hasFrontmatter, true);
  assert.equal(s.yamlText, 'a: 1\nb: 2\n');
  assert.equal(s.body, '# Title\nBody\n');
  assert.equal(s.yamlStartLine, 2);
  assert.equal(s.bodyStartLine, 5);
});

test('positions are offset by the opening fence', () => {
  const p = parseFrontmatter('---\na: 1\nb: [\n---\n');
  assert.equal(p.yaml.ok, false);
  const q = parseFrontmatter('---\na: 1\nb: 2\n---\n');
  assert.deepEqual(q.yaml.locate(['b']), { line: 3, column: 1 });
});

test('strips a UTF-8 BOM and accepts CRLF (C17)', () => {
  const p = parseFrontmatter('\uFEFF---\r\ntitle: x\r\nn: 2\r\n---\r\nBody\r\n');
  assert.equal(p.hasFrontmatter, true);
  assert.equal(p.yaml.ok, true);
  assert.deepEqual(p.yaml.value, { title: 'x', n: 2 });
  assert.equal(p.body, 'Body\r\n');
  assert.deepEqual(p.yaml.locate(['n']), { line: 3, column: 1 });
});

test('no frontmatter, unclosed frontmatter, empty frontmatter, no body', () => {
  assert.equal(parseFrontmatter('# Just markdown\n').hasFrontmatter, false);
  assert.equal(parseFrontmatter('# Just markdown\n').yaml, null);
  assert.equal(splitFrontmatter('---\na: 1\n').hasFrontmatter, false);
  const e = splitFrontmatter('---\n---\nBody');
  assert.equal(e.hasFrontmatter, true);
  assert.equal(e.yamlText, '');
  assert.equal(e.body, 'Body');
  const n = splitFrontmatter('---\na: 1\n---');
  assert.equal(n.body, '');
});
