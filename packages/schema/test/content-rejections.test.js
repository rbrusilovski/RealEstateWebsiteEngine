// File-driven rejection tests over test/fixtures/content-invalid (plan 7.3, roadmap Phase 1 acceptance A5b).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { createContentSchemas } from '../src/content/index.js';
import { flattenIssues, issuePath } from '../src/primitives.js';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../test/fixtures/content-invalid');
const schemas = createContentSchemas();
const SCHEMA_FOR = { review: 'review', claim: 'claim', listing: 'listing', person: 'person', neighborhood: 'neighborhood', site: 'site' };

// Local frontmatter splitter (the CLI helper lives in packages/cli).
function load(file) {
  const text = fs.readFileSync(path.join(DIR, file), 'utf8');
  if (!file.endsWith('.md')) return parse(text);
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  assert.ok(m, `${file}: no frontmatter`);
  return parse(m[1]);
}

const CASES = [
  ['review-no-platform.yaml', ['platform'], 'review without source or link'],
  ['review-no-url.yaml', ['url'], 'review without source or link'],
  ['claim-no-source.yaml', ['source'], 'statistic without source or as_of'],
  ['claim-no-as-of.yaml', ['source.as_of'], 'statistic without source or as_of'],
  ['listing-image-no-alt.md', ['images.0.alt'], 'image without alt'],
  ['listing-image-stock.md', ['images.0.provenance'], 'stock photo used as the client\'s listing (N58)'],
  ['person-headshot-no-alt.md', ['headshot.alt'], 'image without alt'],
  ['listing-closed-no-status-date.md', ['status_date'], 'closed listing without status_date or client_role'],
  ['listing-closed-no-client-role.md', ['client_role'], 'closed listing without status_date or client_role'],
  ['listing-altered-no-original.md', ['images.0.original_url'], 'altered image without original'],
  ['person-no-headshot.md', ['headshot'], 'person without headshot'],
  ['neighborhood-no-client-notes.md', ['client_notes'], 'neighborhood without client notes or owned photo'],
  ['neighborhood-stock-photo.md', ['photos.0.rights', 'photos.0.provenance'], 'neighborhood without client notes or owned photo'],
  ['neighborhood-no-photo.md', ['photos'], 'neighborhood without client notes or owned photo'],
  ['site-bad-segment.yaml', ['segment'], 'segment outside the enum'],
  ['site-ad-pixels.yaml', ['analytics.ad_pixels'], 'ad pixels'],
  ['site-meta-pixel-key.yaml', ['analytics.meta_pixel'], 'ad pixels'],
  ['listing-active-buyer-role.md', ['client_role'], 'own listings only (niche 3.1)'],
  ['neighborhood-school-rating.md', ['schools.0.rating'], 'no school ratings or demographics (N27)'],
];

test('every content-invalid fixture has a case and fixture: true', () => {
  const files = fs.readdirSync(DIR).sort();
  assert.deepEqual(files, CASES.map((c) => c[0]).sort());
  for (const f of files) assert.equal(load(f).fixture, true, f);
});

for (const [file, expectedPaths, bullet] of CASES) {
  test(`rejects ${file} (${bullet})`, () => {
    const key = SCHEMA_FOR[file.split('-')[0]];
    const result = schemas[key].safeParse(load(file));
    assert.equal(result.success, false, `${file} should be rejected`);
    const paths = flattenIssues(result.error.issues).map(issuePath);
    assert.ok(paths.length > 0);
    for (const p of paths) assert.ok(expectedPaths.includes(p), `${file}: unexpected issue path "${p}" (expected ${expectedPaths.join(' or ')})`);
  });
}

test('ad pixel rejections carry the N46 message', () => {
  for (const f of ['site-ad-pixels.yaml', 'site-meta-pixel-key.yaml']) {
    const r = schemas.site.safeParse(load(f));
    assert.match(r.error.issues.map((i) => i.message).join(' '), /Ad pixels are not allowed in v1 \(N46\)/);
  }
});

test('removing the defect makes a fixture valid (one defect per file)', () => {
  const site = load('site-bad-segment.yaml');
  site.segment = 'solo_agent';
  assert.equal(schemas.site.safeParse(site).success, true);
  const review = load('review-no-url.yaml');
  review.url = 'https://reviews.example-platform.test/r/1';
  assert.equal(schemas.review.safeParse(review).success, true);
  const listing = load('listing-active-buyer-role.md');
  listing.client_role = 'listing';
  assert.equal(schemas.listing.safeParse(listing).success, true);
  const nb = load('neighborhood-school-rating.md');
  delete nb.schools[0].rating;
  assert.equal(schemas.neighborhood.safeParse(nb).success, true);
  const person = load('person-headshot-no-alt.md');
  person.headshot.alt = 'Maren Okafor on her porch';
  assert.equal(schemas.person.safeParse(person).success, true);
});

test('J1-8: listing-image-stock.md is rejected at images.0.provenance with the N58 message', () => {
  const result = schemas.listing.safeParse(load('listing-image-stock.md'));
  assert.equal(result.success, false);
  const issues = flattenIssues(result.error.issues);
  assert.deepEqual(issues.map(issuePath), ['images.0.provenance']);
  assert.match(issues[0].message, /not stock/);
  assert.match(issues[0].message, /N58/);
  assert.match(issues[0].message, /niche §7\.2/);
});
