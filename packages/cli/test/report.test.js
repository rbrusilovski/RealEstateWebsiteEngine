import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, summarize, exitCodeFor, reportSchema } from '../src/model/report.js';
import { makeFinding } from '../src/model/finding.js';

const now = new Date('2026-12-15T12:00:00.000Z');
const R = (id, severity) => ({ id, severity, category: 'engine', check: 'engine.runner', confidence: 'engine', non_suppressible: false, sources: [] });
const F = (id, severity, status = 'open') => ({ ...makeFinding(R(id, severity), { message: id, location: { root: 'dist', file: `${id}.html` } }), status });

test('summary counts open findings per severity plus suppressed and acknowledged', () => {
  const s = summarize([F('A', 'blocker'), F('B', 'blocker', 'suppressed'), F('C', 'confirm', 'acknowledged'), F('D', 'warn'), F('E', 'info'), F('G', 'confirm')]);
  assert.deepEqual(s, { blocker: 1, confirm: 1, warn: 1, info: 1, suppressed: 1, acknowledged: 1 });
});

test('exit codes: every combination, errors take precedence', () => {
  const rep = (findings, errors = []) => ({ findings, errors });
  assert.equal(exitCodeFor(rep([])), 0);
  assert.equal(exitCodeFor(rep([F('A', 'warn'), F('B', 'info')])), 0);
  assert.equal(exitCodeFor(rep([F('A', 'blocker')])), 1);
  assert.equal(exitCodeFor(rep([F('A', 'confirm')])), 1);
  assert.equal(exitCodeFor(rep([F('A', 'blocker', 'suppressed')])), 0);
  assert.equal(exitCodeFor(rep([F('A', 'confirm', 'acknowledged')])), 0);
  assert.equal(exitCodeFor(rep([], [{ code: 'X', message: 'y' }])), 2);
  assert.equal(exitCodeFor(rep([F('A', 'blocker')], [{ code: 'X', message: 'y' }])), 2);
});

test('buildReport fills defaults, sorts findings and validates against the schema', () => {
  const r = buildReport({ kind: 'check', now, findings: [F('B', 'warn'), F('A', 'blocker')], inputs: { dist: '/abs/dist' }, options: { release: true } });
  assert.equal(r.report_version, 1);
  assert.equal(r.generated_at, '2026-12-15T12:00:00.000Z');
  assert.deepEqual(r.tool, { name: 're-engine', version: '0.1.0' });
  assert.deepEqual(r.inputs, { dist: '/abs/dist', site: null, files: [] });
  assert.deepEqual(r.options, { release: true, only: [], browser: false, days: null });
  assert.deepEqual(r.result, { status: 'fail', exit_code: 1 });
  assert.deepEqual(r.findings.map((f) => f.rule), ['A', 'B']);
  assert.equal(reportSchema.safeParse(r).success, true, JSON.stringify(reportSchema.safeParse(r).error?.issues));
  assert.deepEqual(buildReport({ kind: 'data-stale', now }).result, { status: 'pass', exit_code: 0 });
  assert.deepEqual(buildReport({ kind: 'check', now, errors: [{ code: 'E', message: 'm' }] }).result, { status: 'error', exit_code: 2 });
});

test('report schema rejects unknown kinds and extra keys', () => {
  const r = buildReport({ kind: 'check', now });
  assert.equal(reportSchema.safeParse({ ...r, kind: 'lint' }).success, false);
  assert.equal(reportSchema.safeParse({ ...r, extra: 1 }).success, false);
});
