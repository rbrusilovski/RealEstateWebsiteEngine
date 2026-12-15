import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createContentSchemas } from '../src/content/index.js';
import { site, listing, person } from './helpers.js';

function spy(target) {
  const counts = {};
  const proxy = new Proxy(target, {
    get(t, prop, recv) {
      const v = Reflect.get(t, prop, recv);
      if (typeof v === 'function' && (prop === 'strictObject' || prop === 'object')) {
        return (...args) => { counts[prop] = (counts[prop] ?? 0) + 1; return v.apply(t, args); };
      }
      return v;
    },
  });
  return { proxy, counts };
}

test('createContentSchemas builds with the injected z instance', () => {
  const { proxy, counts } = spy(z);
  const s = createContentSchemas({ z: proxy });
  assert.ok(counts.strictObject > 20, `expected many strictObject calls, got ${counts.strictObject}`);
  assert.equal(s.site.safeParse(site()).success, true);
  assert.equal(s.listing.safeParse(listing()).success, true);
  assert.equal(s.person.safeParse(person()).success, true);
});

test('default z works and every schema key is present', () => {
  const s = createContentSchemas();
  for (const k of ['site', 'person', 'listing', 'claim', 'review', 'neighborhood', 'post', 'marketReport', 'imageSchemas', 'shared']) {
    assert.ok(s[k], k);
  }
  assert.equal(typeof s.site.safeParse, 'function');
});

test('two factory calls produce independent schema objects', () => {
  assert.notEqual(createContentSchemas().site, createContentSchemas().site);
});

test('person: licensed needs licenses; headshot may be TODO; misc fields', () => {
  const { person: P } = createContentSchemas();
  assert.equal(P.safeParse(person({ licenses: [] })).success, false);
  assert.equal(P.safeParse(person({ is_licensed: false, licenses: [] })).success, true);
  assert.equal(P.safeParse(person({ headshot: 'TODO: book a portrait session' })).success, true);
  assert.equal(P.safeParse(person({ order: -1 })).success, false);
  assert.equal(P.safeParse(person({ contact: { phone: '409-555-0142', phone_label: 'cell' }, languages: ['English'], designations: [{ name: 'ABR', issuer: 'Fixture Council', url: 'https://abr.test' }], interview: [{ question: 'Why here?', answer: 'The tide.', date: '2026-10-01' }] })).success, true);
});

test('claim, review, neighborhood, post and market report schemas', () => {
  const s = createContentSchemas();
  const src = { name: 'Client spreadsheet', as_of: '2026-12-01' };
  assert.equal(s.claim.safeParse({ schema_version: 1, kind: 'statistic', label: 'Homes closed', value: 31, source: src }).success, true);
  assert.equal(s.claim.safeParse({ schema_version: 1, kind: 'award', label: 'Award', value: 'Chamber award', source: { ...src, url: 'https://chamber.test' } }).success, true);
  const review = { schema_version: 1, text: 'Great.', verbatim: true, reviewer_display_name: 'D.', platform: 'other', date: '2026-01-01', url: 'https://r.test/1' };
  assert.equal(s.review.safeParse(review).success, false);
  assert.equal(s.review.safeParse({ ...review, platform_name: 'Fixture Reviews' }).success, true);
  assert.equal(s.review.safeParse({ ...review, platform: 'google', verbatim: false }).success, false);
  assert.equal(s.review.safeParse({ ...review, platform: 'google', rating: 6 }).success, false);
  const photo = { src: 'a.png', alt: 'Street', rights: 'owned', credit: 'X', provenance: 'photographer' };
  const nb = { schema_version: 1, name: 'Salt Cedar Flats', kind: 'neighborhood', client_notes: 'x'.repeat(40), photos: [photo] };
  assert.equal(s.neighborhood.safeParse(nb).success, true);
  assert.equal(s.neighborhood.safeParse({ ...nb, client_notes: 'too short' }).success, false);
  assert.equal(s.neighborhood.safeParse({ ...nb, median_income: 1 }).success, false);
  const post = { schema_version: 1, title: 'Winter notes', date: '2026-12-01', author: 'maren-okafor' };
  const pv = s.post.parse(post);
  assert.equal(pv.draft, false);
  assert.deepEqual(pv.sources, []);
  assert.equal(s.post.safeParse({ ...post, date: undefined }).success, false);
  const mr = { schema_version: 1, title: 'Q4', date: '2026-12-10', period: { start: '2026-10-01', end: '2026-12-31' }, data_as_of: '2026-12-05', sources: [src], author: 'maren-okafor' };
  assert.equal(s.marketReport.safeParse(mr).success, true);
  assert.equal(s.marketReport.safeParse({ ...mr, sources: [] }).success, false);
  assert.equal(s.marketReport.safeParse({ ...mr, period: { start: '2027-01-01', end: '2026-01-01' } }).success, false);
});
