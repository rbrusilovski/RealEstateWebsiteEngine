import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createContentSchemas } from '../src/content/index.js';
import { flattenIssues, issuePath } from '../src/primitives.js';
import { listing, img } from './helpers.js';

const { listing: S } = createContentSchemas();
const paths = (v) => flattenIssues(S.safeParse(v).error.issues).map(issuePath).sort();
const ok = (v) => assert.equal(S.safeParse(v).success, true, JSON.stringify(S.safeParse(v).error?.issues));

test('valid active listing with defaults', () => {
  const v = S.parse(listing());
  assert.equal(v.display_address, true);
  assert.equal(v.source, 'manual');
  assert.equal(v.price.currency, 'USD');
});

test('active/pending: own listing, seller authorization, price, images', () => {
  assert.deepEqual(paths(listing({ client_role: 'buyer' })), ['client_role']);
  ok(listing({ client_role: 'both' }));
  assert.deepEqual(paths(listing({ status: 'pending', seller_authorization: false })), ['seller_authorization']);
  assert.deepEqual(paths(listing({ price: undefined })), ['price']);
  assert.deepEqual(paths(listing({ images: [] })), ['images']);
});

test('closed listing: buyer role, no price, no images is fine', () => {
  ok(listing({ status: 'closed', client_role: 'buyer', seller_authorization: false, price: undefined, images: [] }));
});

test('prior_firm_name (C11): allowed on closed sales only', () => {
  ok(listing({ status: 'closed', client_role: 'buyer', prior_firm_name: 'Old Harbor Realty (fictional)', price: undefined }));
  assert.deepEqual(paths(listing({ prior_firm_name: 'Old Harbor Realty (fictional)' })), ['prior_firm_name']);
  assert.deepEqual(paths(listing({ status: 'closed', client_role: 'prior_firm' })), ['client_role']);
});

test('neighborhood link (C11) is a slug', () => {
  ok(listing({ neighborhood: 'salt-cedar-flats' }));
  assert.deepEqual(paths(listing({ neighborhood: 'Salt Cedar' })), ['neighborhood']);
});

test('mls photo rights need a rights note; mls images need mls photo rights', () => {
  assert.deepEqual(paths(listing({ photo_rights: 'mls' })), ['rights_note']);
  ok(listing({ photo_rights: 'mls', rights_note: 'Client confirms MLS photo rights for own listing.' }));
  assert.deepEqual(paths(listing({ images: [img({ rights: 'mls' })] })), ['images.0.rights']);
});

test('price rules', () => {
  assert.deepEqual(paths(listing({ price: { amount: 0 } })), ['price.amount']);
  assert.deepEqual(paths(listing({ price: { amount: 10.5 } })), ['price.amount']);
  assert.deepEqual(paths(listing({ price: { amount: 1, currency: 'EUR' } })), ['price.currency']);
  ok(listing({ price: { amount: 'TODO: confirm list price' } }));
});

test('status_date TODO allowed, invalid date rejected; status enum', () => {
  ok(listing({ status_date: 'TODO: closing date' }));
  assert.deepEqual(paths(listing({ status_date: '2026-02-30' })), ['status_date']);
  assert.deepEqual(paths(listing({ status: 'sold' })), ['status']);
});
