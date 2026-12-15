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
  ...['data-file', 'state-profile', 'mls-profile', 'term-list', 'rule', 'source', 'knowledge-frontmatter'].map((n) => `data/schema/${n}.schema.json`),
  'packages/cli/schema/report.schema.json',
];
const load = (rel) => JSON.parse(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'));

test('schemas:check reports no drift', () => {
  const r = spawnSync(process.execPath, ['--import', NO_NETWORK, 'scripts/export-json-schemas.js', '--check'], { cwd: REPO_ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /JSON Schemas up to date \(19 files\)/);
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

// J1-5: every exported object schema's `required` equals the keys Zod itself requires.
function zodSchemasByFile() {
  return import('@website-engine/schema').then(async (S) => {
    const { reportSchema } = await import('../../packages/cli/src/model/report.js');
    const c = S.createContentSchemas();
    const d = S.createDataSchemas();
    return {
      'packages/schema/json/site.schema.json': c.site,
      'packages/schema/json/person.schema.json': c.person,
      'packages/schema/json/listing.schema.json': c.listing,
      'packages/schema/json/claim.schema.json': c.claim,
      'packages/schema/json/review.schema.json': c.review,
      'packages/schema/json/neighborhood.schema.json': c.neighborhood,
      'packages/schema/json/post.schema.json': c.post,
      'packages/schema/json/market-report.schema.json': c.marketReport,
      'packages/schema/json/intake.schema.json': S.createIntakeSchema(),
      'packages/schema/json/brief.schema.json': S.createBriefSchema(),
      'packages/schema/json/suppressions.schema.json': S.createSuppressionsSchema().file,
      'data/schema/data-file.schema.json': d.dataFile,
      'data/schema/state-profile.schema.json': d.byKind['state-profile'],
      'data/schema/mls-profile.schema.json': d.byKind['mls-profile'],
      'data/schema/term-list.schema.json': d.byKind['term-list'],
      'data/schema/rule.schema.json': d.rule,
      'data/schema/source.schema.json': d.source,
      'data/schema/knowledge-frontmatter.schema.json': d.knowledgeFrontmatter,
      'packages/cli/schema/report.schema.json': reportSchema,
      z: S.z,
    };
  });
}

/** Keys Zod reports as missing when an object is parsed from `{}` (behaviour, not the emitter). */
function zodRequiredKeys(obj) {
  const r = obj.safeParse({});
  if (r.success) return [];
  const missing = new Set(r.error.issues.filter((i) => i.path.length === 1).map((i) => String(i.path[0])));
  return Object.keys(obj._zod.def.shape).filter((k) => missing.has(k));
}

test('J1-5: every exported object schema has required = the Zod object\'s non-optional keys', async () => {
  const { z, ...byFile } = await zodSchemasByFile();
  let objects = 0;
  for (const [rel, schema] of Object.entries(byFile)) {
    const found = [];
    z.toJSONSchema(schema, {
      io: 'input', unrepresentable: 'any', target: 'draft-2020-12',
      override: ({ zodSchema, path: p }) => { if (zodSchema._zod.def.type === 'object') found.push([p, zodSchema]); },
    });
    const json = load(rel);
    for (const [p, obj] of found) {
      let node = p.reduce((n, k) => n?.[k], json);
      // A nullable object is emitted as anyOf [object, null] at the same path.
      if (node && node.type !== 'object' && Array.isArray(node.anyOf)) node = node.anyOf.find((alt) => alt.type === 'object');
      assert.ok(node && node.type === 'object', `${rel} #/${p.join('/')}: no object node`);
      assert.deepEqual([...(node.required ?? [])].sort(), zodRequiredKeys(obj).sort(), `${rel} #/${p.join('/')}`);
      objects += 1;
    }
  }
  assert.ok(objects > 30, `only ${objects} object schemas checked`);
});

test('J1-5: Ajv rejects a closed listing without status_date and a claim source without as_of', () => {
  const ajv = makeAjv();
  const listing = ajv.compile(load('packages/schema/json/listing.schema.json'));
  const data = readEntry(fixture('clients/harbor-solo-tx/content/listings/412-heron-way.md'));
  assert.ok(listing(data));
  const { status_date: _sd, ...noDate } = { ...data, status: 'closed' };
  assert.ok(!listing(noDate));
  assert.ok(listing.errors.some((e) => e.keyword === 'required' && e.params.missingProperty === 'status_date'));
  const claim = ajv.compile(load('packages/schema/json/claim.schema.json'));
  const c = readEntry(fixture('clients/harbor-solo-tx/content/claims/homes-closed-2025.yaml'));
  assert.ok(claim(c), JSON.stringify(claim.errors));
  const { as_of: _a, ...source } = c.source;
  assert.ok(!claim({ ...c, source }));
  assert.ok(claim.errors.some((e) => e.keyword === 'required' && e.params.missingProperty === 'as_of'));
});
