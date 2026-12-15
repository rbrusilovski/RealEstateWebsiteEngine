// J4-3 (e): safeParseBounded turns only V8's stack overflow into one root issue; everything else is rethrown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { safeParseBounded, longestList } from '../src/primitives.js';
import * as pkg from '../src/index.js';

const stub = (fn) => ({ safeParse: fn });
const recurse = (n) => recurse(n + 1) + 1;

test('J4-3 (e): a real stack overflow inside safeParse gives success: false with one issue at the root', () => {
  const r = safeParseBounded(stub(() => recurse(0)), { a: [1, 2, 3], b: { c: [1, 2, 3, 4, 5] } });
  assert.equal(r.success, false);
  assert.equal(r.error.issues.length, 1);
  assert.deepEqual(r.error.issues[0].path, []);
  assert.equal(r.error.issues[0].code, 'custom');
  assert.equal(r.error.issues[0].message, 'Too many schema errors to list; validation stopped; the longest list is b.c with 5 items (a list with very many invalid items causes this; it may be another list)');
});

test('J4-3 (e): a stack-overflow RangeError by message alone is caught; a root list is named (root); no list omits the hint', () => {
  const thrower = stub(() => { throw new RangeError('Maximum call stack size exceeded'); });
  const r = safeParseBounded(thrower, [0, 0, 0]);
  assert.equal(r.success, false);
  assert.deepEqual(r.error.issues, [{ code: 'custom', path: [], message: 'Too many schema errors to list; validation stopped; the longest list is (root) with 3 items (a list with very many invalid items causes this; it may be another list)' }]);
  const none = safeParseBounded(thrower, { a: 1 });
  assert.equal(none.success, false);
  assert.deepEqual(none.error.issues, [{ code: 'custom', path: [], message: 'Too many schema errors to list; validation stopped' }]);
});

test('J4-3 (e): any other RangeError and any TypeError are rethrown unchanged', () => {
  const bad = new RangeError('Invalid time value');
  assert.throws(() => safeParseBounded(stub(() => { throw bad; }), {}), (e) => e === bad);
  const len = new RangeError('Invalid string length');
  assert.throws(() => safeParseBounded(stub(() => { throw len; }), {}), (e) => e === len);
  const te = new TypeError('boom');
  assert.throws(() => safeParseBounded(stub(() => { throw te; }), {}), (e) => e === te);
  assert.throws(() => safeParseBounded(stub(() => { throw new Error('Maximum call stack size exceeded'); }), {}), /Maximum call stack/);
});

test('J4-3 (e): a stub that succeeds, or fails normally, returns its own result unchanged', () => {
  const ok = { success: true, data: { x: 1 } };
  assert.equal(safeParseBounded(stub(() => ok), {}), ok);
  const fail = { success: false, error: { issues: [{ code: 'custom', path: ['x'], message: 'no' }] } };
  assert.equal(safeParseBounded(stub(() => fail), {}), fail);
  const s = z.strictObject({ a: z.number() });
  assert.deepEqual(safeParseBounded(s, { a: 1 }), s.safeParse({ a: 1 }));
  assert.equal(safeParseBounded(s, { a: 'x' }).success, false);
});

test('J4-3: longestList is iterative, ends on cycles and shared references, and never throws', () => {
  assert.equal(longestList(5), null);
  assert.equal(longestList(null), null);
  assert.deepEqual(longestList({ a: [1], b: [{ c: [1, 2, 3] }] }), { path: 'b.0.c', length: 3 });
  const cyc = { list: [1, 2] };
  cyc.self = cyc;
  cyc.list.push(cyc);
  assert.deepEqual(longestList(cyc), { path: 'list', length: 3 });
  const shared = [1, 2, 3, 4];
  assert.deepEqual(longestList({ a: shared, b: shared }), { path: 'a', length: 4 });
  let deep = [];
  for (let i = 0; i < 200000; i += 1) deep = [deep];
  assert.equal(longestList(deep).length, 1);
  const hostile = { list: [1, 2] };
  Object.defineProperty(hostile, 'boom', { enumerable: true, get() { throw new Error('getter'); } });
  assert.doesNotThrow(() => longestList(hostile));
});

test('J4-3: safeParseBounded and longestList are exported from the package index', () => {
  assert.equal(pkg.safeParseBounded, safeParseBounded);
  assert.equal(pkg.longestList, longestList);
});
