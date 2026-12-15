import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as yamlModule from '../src/io/yaml.js';

const { parseYamlText } = yamlModule;

test('parses YAML 1.2 core: dates stay strings', () => {
  const r = parseYamlText('a: 1\nb: 2026-01-01\nc: [x, y]\n');
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { a: 1, b: '2026-01-01', c: ['x', 'y'] });
});

test('locate returns 1-based line/column of keys and items, falling back to the nearest ancestor', () => {
  const text = 'meta:\n  id: x\nrules:\n  - id: A\n    severity: blocker\n  - id: B\n';
  const r = parseYamlText(text);
  assert.deepEqual(r.locate(['meta', 'id']), { line: 2, column: 3 });
  assert.deepEqual(r.locate(['rules', 1]), { line: 6, column: 5 });
  assert.deepEqual(r.locate(['rules', 0, 'severity']), { line: 5, column: 5 });
  assert.deepEqual(r.locate(['rules', 0, 'missing']), { line: 4, column: 5 });
  assert.deepEqual(r.locate(['rules', 9]), { line: 3, column: 1 });
  assert.deepEqual(r.locate([]), { line: 1, column: 1 });
  assert.deepEqual(parseYamlText('a: 1\n', { lineOffset: 10 }).locate(['a']), { line: 11, column: 1 });
});

test('duplicate keys are errors with a line', () => {
  const r = parseYamlText('a: 1\nb: 2\na: 3\n');
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].code, 'DUPLICATE_KEY');
  assert.equal(r.errors[0].line, 3);
});

test('syntax errors carry line and column; lineOffset shifts them', () => {
  const r = parseYamlText('a:\n  b: 1\n c: 2\n', { lineOffset: 1 });
  assert.equal(r.ok, false);
  assert.ok(r.errors[0].line >= 2);
  assert.equal(typeof r.errors[0].column, 'number');
});

test('unknown tags (warnings) are parse errors (C17)', () => {
  const r = parseYamlText('f: !!js/function "function () { return 1 }"\n');
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].code, 'TAG_RESOLVE_FAILED');
});

test('multiple documents are a parse error (C17)', () => {
  const r = parseYamlText('a: 1\n---\nb: 2\n');
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].code, 'MULTIPLE_DOCS');
});

test('alias bomb is rejected by maxAliasCount', () => {
  const bomb = ['a: &a [x, x, x, x, x, x, x, x, x, x]', 'b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a, *a]', 'c: &c [*b, *b, *b, *b, *b, *b, *b, *b, *b, *b]', 'd: &d [*c, *c, *c, *c, *c, *c, *c, *c, *c, *c]', 'e: [*d, *d, *d, *d, *d, *d, *d, *d, *d, *d]'].join('\n');
  const r = parseYamlText(bomb);
  assert.equal(r.ok, false);
  assert.equal(r.errors[0].code, 'ALIAS_LIMIT');
});

test('a __proto__ key stays an own property (no prototype pollution)', () => {
  const r = parseYamlText('__proto__:\n  polluted: true\n');
  assert.equal(r.ok, true);
  assert.equal(Object.hasOwn(r.value, '__proto__'), true);
  assert.equal({}.polluted, undefined);
});

test('J2-9: yaml.js exports no parseYamlFile; files are read through the capped readers, then parseYamlText', () => {
  assert.equal(Object.hasOwn(yamlModule, 'parseYamlFile'), false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-yaml-'));
  try {
    fs.writeFileSync(path.join(dir, 'a.yaml'), 'x: 1\n');
    assert.deepEqual(parseYamlText(fs.readFileSync(path.join(dir, 'a.yaml'), 'utf8')).value, { x: 1 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J1-27: YAML 1.1 tags and directives are parse errors with a position', () => {
  for (const [text, line] of [
    ['a: 1\nb: !!binary aGVsbG8=\n', 2],
    ['a: !!set {x, y}\n', 1],
    ['a: !!timestamp 2099-01-01\n', 1],
    ['a: !!omap [ {a: 1} ]\n', 1],
  ]) {
    const r = parseYamlText(text);
    assert.equal(r.ok, false, text);
    assert.equal(r.errors[0].line, line, text);
    assert.ok(r.errors[0].column >= 1, text);
  }
  const v = parseYamlText('# header\n%YAML 1.1\n---\na: 2099-01-01\nb: yes\n');
  assert.equal(v.ok, false);
  assert.deepEqual([v.errors[0].code, v.errors[0].line, v.errors[0].column], ['YAML_VERSION', 2, 1]);
  assert.match(v.errors[0].message, /only YAML 1\.2/);
  const ok12 = parseYamlText('%YAML 1.2\n---\na: 2099-01-01\nb: yes\nc: !!str 5\n');
  assert.equal(ok12.ok, true);
  assert.deepEqual(ok12.value, { a: '2099-01-01', b: 'yes', c: '5' });
});
