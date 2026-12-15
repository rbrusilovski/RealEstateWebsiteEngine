// Every harbor fixture entry parses; TODO accepted in T fields, rejected in enums/booleans (plan 8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { createContentSchemas } from '../src/content/index.js';
import { createIntakeSchema } from '../src/intake.js';
import { createBriefSchema } from '../src/brief.js';
import { SITE_LAYOUT } from '../src/layout.js';
import { flattenIssues, issuePath } from '../src/primitives.js';

const HARBOR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../test/fixtures/clients/harbor-solo-tx');
const schemas = createContentSchemas();

function load(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (!file.endsWith('.md')) return parse(text);
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  return parse(m[1]);
}

const entries = [];
for (const [collection, layout] of Object.entries(SITE_LAYOUT)) {
  const dir = path.join(HARBOR, layout.dir);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).sort()) entries.push({ collection, schemaKey: layout.schemaKey, file: path.join(dir, f) });
}

test('harbor has entries in every collection', () => {
  assert.deepEqual([...new Set(entries.map((e) => e.collection))], Object.keys(SITE_LAYOUT));
});

for (const e of entries) {
  test(`harbor ${e.collection}/${path.basename(e.file)} parses`, () => {
    const r = schemas[e.schemaKey].safeParse(load(e.file));
    assert.equal(r.success, true, JSON.stringify(r.error?.issues));
  });
}

test('harbor intake and brief parse', () => {
  const i = createIntakeSchema().safeParse(load(path.join(HARBOR, 'intake.yaml')));
  assert.equal(i.success, true, JSON.stringify(i.error?.issues));
  const b = createBriefSchema().safeParse(load(path.join(HARBOR, 'brief.yaml')));
  assert.equal(b.success, true, JSON.stringify(b.error?.issues));
  assert.equal(b.data.approved_by.type, 'agent-rubric');
});

test('TODO values are accepted in T fields', () => {
  const site = load(path.join(HARBOR, 'content/site/site.yaml'));
  site.display_name = 'TODO: confirm how the client wants to be named';
  site.nap.phone = 'TODO: office phone';
  site.identity.brokerage.licensed_name = 'TODO: exact licensed name from TREC';
  assert.equal(schemas.site.safeParse(site).success, true);
  const listing = load(path.join(HARBOR, 'content/listings/88-pelican-ct.md'));
  listing.status_date = 'TODO: closing date from the settlement statement';
  listing.images[0].alt = 'TODO: describe the photo';
  assert.equal(schemas.listing.safeParse(listing).success, true);
  const person = load(path.join(HARBOR, 'content/people/maren-okafor.md'));
  person.headshot = 'TODO: schedule a portrait session';
  assert.equal(schemas.person.safeParse(person).success, true);
});

test('TODO values are rejected in enums, booleans and ids', () => {
  const site = load(path.join(HARBOR, 'content/site/site.yaml'));
  for (const [key, set] of [['segment', (s) => { s.segment = 'TODO: x'; }], ['is_realtor_member', (s) => { s.is_realtor_member = 'TODO: x'; }], ['ccpa.meets_thresholds', (s) => { s.ccpa.meets_thresholds = 'TODO: x'; }], ['identity.primary_people.0', (s) => { s.identity.primary_people = ['TODO: x']; }], ['schema_version', (s) => { s.schema_version = 'TODO: x'; }]]) {
    const copy = structuredClone(site);
    set(copy);
    const r = schemas.site.safeParse(copy);
    assert.equal(r.success, false, key);
    assert.deepEqual(flattenIssues(r.error.issues).map(issuePath), [key]);
  }
  const listing = load(path.join(HARBOR, 'content/listings/412-heron-way.md'));
  listing.images[0].src = 'TODO: photo';
  assert.deepEqual(flattenIssues(schemas.listing.safeParse(listing).error.issues).map(issuePath), ['images.0.src'], 'image src never accepts TODO');
  listing.images[0].src = '../../media/listings/412-heron-way-1.png';
  listing.status = 'TODO: x';
  assert.equal(schemas.listing.safeParse(listing).success, false);
});
