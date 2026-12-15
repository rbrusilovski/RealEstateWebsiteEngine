import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createImageSchemas } from '../src/content/image.js';
import { flattenIssues, issuePath } from '../src/primitives.js';
import { img } from './helpers.js';

const S = createImageSchemas({ z });
const paths = (s, v) => flattenIssues(s.safeParse(v).error.issues).map(issuePath);
const ok = (s, v) => assert.equal(s.safeParse(v).success, true, JSON.stringify(s.safeParse(v).error?.issues));

test('alt is required; empty alt rejected; TODO alt accepted', () => {
  const { alt, ...noAlt } = img();
  assert.deepEqual(paths(S.image, noAlt), ['alt']);
  assert.deepEqual(paths(S.image, img({ alt: '   ' })), ['alt']);
  assert.deepEqual(paths(S.image, img({ alt: 'x'.repeat(301) })), ['alt']);
  ok(S.image, img({ alt: 'TODO: describe the photo' }));
});

test('altered: true requires original_url', () => {
  assert.deepEqual(paths(S.image, img({ altered: true })), ['original_url']);
  ok(S.image, img({ altered: true, original_url: '../../media/a-original.png' }));
  ok(S.image, img({ altered: true, original_url: 'https://photos.test/a.png' }));
  assert.equal(S.image.parse(img()).altered, false);
  assert.match(S.image.safeParse(img({ altered: true })).error.issues[0].message, /AB 723/);
});

test('focal point is 0-100 percent; unknown keys rejected; src is a relative path', () => {
  ok(S.image, img({ focal_point: { x: 0, y: 100 } }));
  assert.deepEqual(paths(S.image, img({ focal_point: { x: 101, y: 5 } })), ['focal_point.x']);
  assert.deepEqual(paths(S.image, img({ caption: 'x' })), ['caption']);
  assert.deepEqual(paths(S.image, img({ src: '/etc/passwd' })), ['src']);
  assert.deepEqual(paths(S.image, img({ rights: 'stolen' })), ['rights']);
});

test('headshot variant: credit required, no stock/illustration/ai', () => {
  const { credit, ...noCredit } = img();
  assert.deepEqual(paths(S.headshotImage, noCredit), ['credit']);
  for (const p of ['stock', 'illustration', 'ai_generated']) {
    assert.deepEqual(paths(S.headshotImage, img({ provenance: p })), ['provenance']);
  }
  ok(S.headshotImage, img());
  ok(S.image, noCredit);
});

test('listing variant rejects ai_generated, illustration and stock (J1-8)', () => {
  assert.deepEqual(paths(S.listingImage, img({ provenance: 'ai_generated' })), ['provenance']);
  assert.deepEqual(paths(S.listingImage, img({ provenance: 'illustration' })), ['provenance']);
  assert.deepEqual(paths(S.listingImage, img({ provenance: 'stock' })), ['provenance']);
  ok(S.listingImage, img({ provenance: 'mls' }));
});

test('place variant: owned or licensed rights, real local photos', () => {
  assert.deepEqual(paths(S.placeImage, img({ rights: 'mls' })), ['rights']);
  assert.deepEqual(paths(S.placeImage, img({ rights: 'permission' })), ['rights']);
  assert.deepEqual(paths(S.placeImage, img({ provenance: 'stock' })), ['provenance']);
  ok(S.placeImage, img({ rights: 'licensed' }));
});

test('injected image helper is used for src', () => {
  let calls = 0;
  const image = () => { calls += 1; return z.object({ width: z.number() }); };
  const T = createImageSchemas({ z, image });
  assert.ok(calls >= 4);
  ok(T.image, img({ src: { width: 64 } }));
  assert.equal(T.image.safeParse(img()).success, false);
});
