// Generated JSON Schemas: no drift, strict-compilable, accept harbor, no "anything" branches (plan 5.9, C5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'yaml';
import { REPO_ROOT, NO_NETWORK, fixture } from '../helpers/paths.js';
import { makeAjv } from '../helpers/ajv.js';
import { SITE_LAYOUT } from '@website-engine/schema';

const SCHEMA_FILES = [
  ...['site', 'person', 'listing', 'claim', 'review', 'neighborhood', 'post', 'market-report', 'intake', 'brief', 'suppressions']
    .map((n) => `packages/schema/json/${n}.schema.json`),
  ...['data-file', 'rule', 'source', 'knowledge-frontmatter'].map((n) => `data/schema/${n}.schema.json`),
  'packages/cli/schema/report.schema.json',
];
const load = (rel) => JSON.parse(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'));

test('schemas:check reports no drift', () => {
  const r = spawnSync(process.execPath, ['--import', NO_NETWORK, 'scripts/export-json-schemas.js', '--check'], { cwd: REPO_ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /JSON Schemas up to date \(16 files\)/);
});

test('every generated schema compiles under Ajv strict mode and has a .invalid $id', () => {
  const ajv = makeAjv();
  for (const rel of SCHEMA_FILES) {
    const s = load(rel);
    assert.match(s.$id, /^https:\/\/website-engine\.invalid\/schema\/[a-z-]+\.schema\.json$/, rel);
    assert.equal(s.$schema, 'https://json-schema.org/draft/2020-12/schema');
    assert.match(s.description, /refinements/);
    assert.doesNotThrow(() => ajv.compile(s), rel);
  }
});

function* walkAlternatives(node, where = '#') {
  if (Array.isArray(node)) { for (const [i, v] of node.entries()) yield* walkAlternatives(v, `${where}/${i}`); return; }
  if (!node || typeof node !== 'object') return;
  for (const key of ['anyOf', 'oneOf']) {
    if (Array.isArray(node[key])) for (const [i, alt] of node[key].entries()) yield [`${where}/${key}/${i}`, alt];
  }
  for (const [k, v] of Object.entries(node)) yield* walkAlternatives(v, `${where}/${k}`);
}

test('no exported schema has an empty {} alternative inside anyOf/oneOf (C5)', () => {
  for (const rel of SCHEMA_FILES) {
    for (const [where, alt] of walkAlternatives(load(rel))) {
      assert.ok(!(alt && typeof alt === 'object' && Object.keys(alt).length === 0), `${rel} ${where}`);
    }
  }
});

function readEntry(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (file.endsWith('.md')) return parse(/^---\n([\s\S]*?)\n---/.exec(text)[1]);
  return parse(text);
}

test('the harbor fixture validates against the JSON Schemas', () => {
  const ajv = makeAjv();
  const site = fixture('clients/harbor-solo-tx');
  const byKey = { site: 'site', people: 'person', listings: 'listing', claims: 'claim', reviews: 'review', neighborhoods: 'neighborhood', posts: 'post', 'market-reports': 'market-report' };
  let count = 0;
  for (const [collection, def] of Object.entries(SITE_LAYOUT)) {
    const validate = ajv.compile(load(`packages/schema/json/${byKey[collection]}.schema.json`));
    const dir = path.join(site, def.dir);
    for (const f of fs.readdirSync(dir)) {
      const data = readEntry(path.join(dir, f));
      assert.ok(validate(data), `${collection}/${f}: ${JSON.stringify(validate.errors)}`);
      count += 1;
    }
  }
  assert.ok(count >= 10);
  for (const [name, file] of [['intake', 'intake.yaml'], ['brief', 'brief.yaml']]) {
    const v = ajv.compile(load(`packages/schema/json/${name}.schema.json`));
    assert.ok(v(readEntry(path.join(site, file))), `${name}: ${JSON.stringify(v.errors)}`);
  }
  const dv = ajv.compile(load('data/schema/data-file.schema.json'));
  assert.ok(dv(parse(fs.readFileSync(path.join(REPO_ROOT, 'data/engine/core-rules.yaml'), 'utf8'))), JSON.stringify(dv.errors));
});

test('a listing with status_date: 12 fails JSON Schema validation (C5)', () => {
  const ajv = makeAjv();
  const v = ajv.compile(load('packages/schema/json/listing.schema.json'));
  const data = readEntry(fixture('clients/harbor-solo-tx/content/listings/412-heron-way.md'));
  assert.ok(v(data));
  assert.ok(!v({ ...data, status_date: 12 }));
  assert.ok(v.errors.some((e) => e.instancePath === '/status_date'));
});
