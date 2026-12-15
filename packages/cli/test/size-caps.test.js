// J1-13: every text loader reads through the 5 MB cap (io/walk.js readTextCapped); an oversize
// file is reported, never parsed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import { MAX_TEXT_BYTES } from '../src/io/walk.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00Z' };
const run = (args, env = ENV) => main(args, { env, cwd: REPO_ROOT });
const HARBOR = fixture('clients/harbor-solo-tx');
const OVERSIZE = /larger than the 5 MB limit/;

/** Pad a valid file with YAML comment lines until it is just over the cap. */
function pad(text, comment = '#') {
  const line = `${comment} ${'x'.repeat(98)}\n`;
  const n = Math.ceil((MAX_TEXT_BYTES + 1 - Buffer.byteLength(text)) / line.length);
  const out = text + line.repeat(n);
  assert.ok(Buffer.byteLength(out) > MAX_TEXT_BYTES && Buffer.byteLength(out) < MAX_TEXT_BYTES + 200);
  return out;
}
function tmpDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-caps-')); }
const json = (r) => JSON.parse(r.stdout);
const ruleIds = (r) => json(r).findings.map((f) => f.rule);

test('J1-13: content validate -> CONTENT-FILE-TOO-LARGE (blocker, exit 1) for a content file over 5 MB', async () => {
  const site = copyFixture(HARBOR);
  try {
    const f = path.join(site, 'content/people/maren-okafor.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8') + '\n' + 'padding text. '.repeat(Math.ceil(MAX_TEXT_BYTES / 14) + 10));
    const r = await run(['content', 'validate', site, '--format', 'json']);
    assert.equal(r.exitCode, 1);
    const hits = json(r).findings.filter((x) => x.rule === 'CONTENT-FILE-TOO-LARGE');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].location.file, 'content/people/maren-okafor.md');
    assert.equal(hits[0].severity, 'blocker');
    assert.match(hits[0].message, OVERSIZE);
  } finally { removeCopy(site); }
});

for (const [name, cmd, rule] of [['intake.yaml', 'intake', 'INTAKE-SCHEMA'], ['brief.yaml', 'brief', 'BRIEF-SCHEMA']]) {
  test(`J1-13: ${name} over 5 MB -> ${rule}, explicit (${cmd} validate) and in a site (check --site)`, async () => {
    const site = copyFixture(HARBOR);
    try {
      const f = path.join(site, name);
      fs.writeFileSync(f, pad(fs.readFileSync(f, 'utf8')));
      const r = await run([cmd, 'validate', f, '--format', 'json']);
      assert.equal(r.exitCode, 1, r.stderr);
      const hit = json(r).findings.find((x) => x.rule === rule);
      assert.ok(hit, JSON.stringify(ruleIds(r)));
      assert.match(hit.message, OVERSIZE);
      const ck = await run(['check', 'test/fixtures/html/minimal', '--site', site, '--format', 'json']);
      assert.equal(ck.exitCode, 1, ck.stderr);
      assert.ok(json(ck).findings.some((x) => x.rule === rule && OVERSIZE.test(x.message)), JSON.stringify(ruleIds(ck)));
    } finally { removeCopy(site); }
  });
}

test('J1-13: data and knowledge files over 5 MB -> DATA-SCHEMA, not parsed', async () => {
  const dir = tmpDir();
  try {
    const data = path.join(dir, 'big-rules.yaml');
    fs.writeFileSync(data, pad(fs.readFileSync(path.join(REPO_ROOT, 'test/fixtures/data/good-compliance-rules.yaml'), 'utf8')));
    const note = path.join(dir, 'big-note.md');
    const good = fs.readFileSync(path.join(REPO_ROOT, 'test/fixtures/knowledge/good-note.md'), 'utf8');
    fs.writeFileSync(note, good + 'padding text. '.repeat(Math.ceil(MAX_TEXT_BYTES / 14) + 10));
    for (const f of [data, note]) {
      const r = await run(['data', 'validate', f, '--format', 'json']);
      assert.equal(r.exitCode, 1, r.stderr);
      const fs1 = json(r).findings;
      assert.deepEqual(fs1.map((x) => x.rule), ['DATA-SCHEMA'], path.basename(f));
      assert.match(fs1[0].message, OVERSIZE);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J1-13 / CODE-19: data stale reports an oversize knowledge file as DATA-SCHEMA and never parses it (no DATA-STALE)', async () => {
  const dir = tmpDir();
  try {
    const good = fs.readFileSync(path.join(REPO_ROOT, 'test/fixtures/knowledge/good-note.md'), 'utf8');
    fs.writeFileSync(path.join(dir, 'small-note.md'), good);
    fs.writeFileSync(path.join(dir, 'big-note.md'), good + 'padding text. '.repeat(Math.ceil(MAX_TEXT_BYTES / 14) + 10));
    // Far enough ahead that the small note is stale; the big one would be too if it were parsed.
    const r = await run(['data', 'stale', dir, '--format', 'json'], { RE_ENGINE_NOW: '2030-01-01' });
    assert.equal(r.exitCode, 1, r.stderr);
    const findings = json(r).findings;
    const big = findings.filter((x) => x.location.file.endsWith('big-note.md'));
    assert.deepEqual(big.map((x) => x.rule), ['DATA-SCHEMA']);
    assert.match(big[0].message, OVERSIZE);
    assert.ok(findings.some((x) => x.rule === 'DATA-STALE' && x.location.file.endsWith('small-note.md')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('J1-13: suppressions.yaml over 5 MB -> check exits 2 naming the limit', async () => {
  const site = copyFixture(HARBOR);
  try {
    fs.writeFileSync(path.join(site, 'suppressions.yaml'), pad('schema_version: 1\nsuppressions: []\n'));
    const r = await run(['check', 'test/fixtures/html/minimal', '--site', site]);
    assert.equal(r.exitCode, 2);
    assert.match(r.stderr, /suppressions\.yaml is \d+ bytes, larger than the 5 MB limit/);
  } finally { removeCopy(site); }
});
