import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { z } from 'zod';
import {
  TODO_RE, isTodo, todo, orTodo, isoDate, httpsUrl, relOrHttpsUrl, relativePath, email, phone, normalizePhone,
  stateCode, STATE_CODES, slug, ruleId, checkId, kebab, cssCustomProperty, nonEmpty, schemaVersion, fixtureFlag,
  strict, segment, SEGMENTS, profilePlatform, PROFILE_PLATFORMS, flattenIssues, issuePath,
} from '../src/primitives.js';
import { SCHEMA_VERSION, ENGINE_VERSION } from '../src/version.js';
import { createSharedSchemas } from '../src/content/shared.js';

const ok = (s, v) => assert.equal(s.safeParse(v).success, true, `expected ${JSON.stringify(v)} to pass`);
const bad = (s, v) => assert.equal(s.safeParse(v).success, false, `expected ${JSON.stringify(v)} to fail`);
const msg = (s, v) => s.safeParse(v).error.issues.map((i) => i.message).join(' | ');

test('version constants', () => {
  assert.equal(SCHEMA_VERSION, 1);
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(ENGINE_VERSION, pkg.version);
});

test('TODO regex and isTodo', () => {
  assert.match('TODO: ask client for volume', TODO_RE);
  assert.doesNotMatch('TODO:', TODO_RE);
  assert.doesNotMatch('todo: x', TODO_RE);
  assert.equal(isTodo('  TODO: x  '), true);
  assert.equal(isTodo('TBD'), false);
  assert.equal(isTodo(3), false);
  ok(todo(z), 'TODO: something');
  assert.match(msg(todo(z), 'TBD'), /must start with 'TODO:'/);
});

test('orTodo accepts the value or a TODO and has one clear message (C7)', () => {
  const b = orTodo(z, z.boolean(), 'a boolean');
  ok(b, true); ok(b, 'TODO: confirm with broker');
  const expected = 'Expected a boolean or a "TODO: <what is missing>" value';
  assert.equal(msg(b, 'yes'), expected);
  assert.equal(msg(b, 3), expected);
  const p = orTodo(z, phone(z), 'a phone number');
  assert.equal(p.parse('(409) 555-0142'), '+14095550142');
  ok(p, 'TODO: get office phone');
  assert.equal(msg(p, '555'), 'Expected a phone number or a "TODO: <what is missing>" value');
  const e = orTodo(z, z.enum(['a', 'b']), 'a or b');
  assert.equal(msg(e, 'c'), 'Expected a or b or a "TODO: <what is missing>" value');
  const o = orTodo(z, z.strictObject({ alt: z.string() }), 'an object');
  const issues = flattenIssues(o.safeParse({}).error.issues);
  assert.deepEqual(issues[0].path, ['alt']);
  assert.equal(orTodo(z, z.string()).safeParse(1).error.issues[0].message, 'Expected a value or a "TODO: <what is missing>" value');
});

test('isoDate accepts strings and Dates, rejects invalid dates (C5)', () => {
  const d = isoDate(z);
  assert.equal(d.parse('2026-12-15'), '2026-12-15');
  assert.equal(d.parse(new Date('2026-01-02T00:00:00Z')), '2026-01-02');
  bad(d, '2026-13-01'); bad(d, '2026-02-30'); bad(d, 12); bad(d, new Date('nope')); bad(d, '15/12/2026');
  const js = z.toJSONSchema(d, { io: 'input' });
  assert.equal(js.type, 'string');
  assert.equal(js.format, 'date');
});

test('httpsUrl rejects http, javascript and data URLs', () => {
  const u = httpsUrl(z);
  ok(u, 'https://okafor-homes.test/');
  bad(u, 'http://okafor-homes.test/'); bad(u, 'javascript:alert(1)'); bad(u, 'data:text/html,hi'); bad(u, 'nope');
});

test('relativePath and relOrHttpsUrl', () => {
  const r = relativePath(z);
  ok(r, '../../media/a.png'); ok(r, 'media/a.png');
  bad(r, '/etc/passwd'); bad(r, 'C:\\x'); bad(r, 'a\\b'); bad(r, 'file:x'); bad(r, '');
  const u = relOrHttpsUrl(z);
  ok(u, 'https://x.test/a.png'); ok(u, '../a.png'); bad(u, 'http://x.test/a.png'); bad(u, '/abs.png');
});

test('email', () => {
  ok(email(z), 'maren@okafor-homes.test');
  bad(email(z), 'not-an-email');
});

test('phone normalises to E.164 and rejects junk', () => {
  const p = phone(z);
  for (const v of ['(409) 555-0142', '409-555-0142', '409.555.0142', '4095550142', '+1 409 555 0142', '+14095550142']) {
    assert.equal(p.parse(v), '+14095550142', v);
  }
  bad(p, '555-0142'); bad(p, '+44 20 7946 0958'); bad(p, 'call me'); bad(p, 4095550142);
  assert.equal(normalizePhone('1-409-555-0142'), '+14095550142');
});

test('stateCode', () => {
  ok(stateCode(z), 'TX'); ok(stateCode(z), 'DC'); ok(stateCode(z), 'PR');
  bad(stateCode(z), 'tx'); bad(stateCode(z), 'XX');
  assert.equal(STATE_CODES.length, 56);
});

test('segment and profile platform enums', () => {
  for (const s of SEGMENTS) ok(segment(z), s);
  bad(segment(z), 'realtor');
  assert.equal(SEGMENTS.length, 7);
  for (const p of PROFILE_PLATFORMS) ok(profilePlatform(z), p);
  bad(profilePlatform(z), 'myspace');
});

test('slug, ruleId, checkId, kebab, cssCustomProperty patterns', () => {
  ok(slug(z), 'maren-okafor'); bad(slug(z), 'Maren'); bad(slug(z), 'a--b'); bad(slug(z), 'a'.repeat(81));
  ok(ruleId(z), 'HTML-ONE-H1'); ok(ruleId(z), 'TX-IABS-LINK'); ok(ruleId(z), 'SLOP-C1');
  bad(ruleId(z), 'html-one-h1'); bad(ruleId(z), '1ABC'); bad(ruleId(z), 'A--B');
  ok(checkId(z), 'core.html-basics'); ok(checkId(z), 'compliance.identity'); ok(checkId(z), 'engine.runner');
  bad(checkId(z), 'core'); bad(checkId(z), 'Core.x');
  ok(kebab(z), 'tide-table'); bad(kebab(z), 'Tide');
  ok(cssCustomProperty(z), '--color-accent'); bad(cssCustomProperty(z), 'color'); bad(cssCustomProperty(z), '--Color');
});

test('nonEmpty, schemaVersion, fixtureFlag, strict', () => {
  ok(nonEmpty(z, 3), 'abc'); bad(nonEmpty(z, 3), '  ab  '); bad(nonEmpty(z), '   ');
  ok(schemaVersion(z), 1); bad(schemaVersion(z), 2);
  ok(fixtureFlag(z), true); ok(fixtureFlag(z), undefined); bad(fixtureFlag(z), 'yes');
  const s = strict(z, { a: z.string() });
  ok(s, { a: 'x' }); bad(s, { a: 'x', b: 1 });
});

test('shared sub-schemas', () => {
  const S = createSharedSchemas(z);
  const addr = S.postalAddress.parse({ city: 'Port Alder', state: 'TX', postal_code: '77999' });
  assert.equal(addr.hide_street, false);
  bad(S.postalAddress, { city: 'Port Alder', state: 'TX', postal_code: '7799' });
  ok(S.postalAddress, { city: 'TODO: city', state: 'TX', postal_code: 'TODO: zip' });
  const br = S.brokerage.parse({ licensed_name: 'Tidewater Lane Realty LLC', phone: '(409) 555-0100' });
  assert.equal(br.phone, '+14095550100');
  assert.deepEqual(br.assumed_names, []);
  ok(S.license, { state: 'TX', type: 'sales_agent', number: '0999142', fixture: true });
  bad(S.license, { state: 'TX', type: 'Sales Agent', number: '1' });
  ok(S.contact, { phone: '409-555-0142', email: 'a@b.test' });
  ok(S.market, { name: 'Port Alder', kind: 'city', state: 'TX' });
  bad(S.market, { name: 'Port Alder', kind: 'zip', state: 'TX' });
  ok(S.ccpa, { meets_thresholds: false, sells_or_shares_personal_info: false });
  bad(S.ccpa, { meets_thresholds: 'TODO: ask', sells_or_shares_personal_info: false });
  assert.deepEqual(S.mls.parse({}).names, []);
  ok(S.acknowledgment, { rule: 'X-Y', by: 'Op', role: 'operator', date: '2026-12-15', note: 'checked with broker' });
  bad(S.acknowledgment, { rule: 'X-Y', by: 'Op', role: 'client', date: '2026-12-15', note: 'checked with broker' });
  ok(S.factSource, { name: 'MLS stats', as_of: '2026-12-01' });
  bad(S.factSource, { name: 'MLS stats' });
});

test('flattenIssues keeps ambiguous unions and descends into the one matching branch', () => {
  const o = orTodo(z, z.strictObject({ a: z.strictObject({ alt: z.string() }) }), 'x');
  const flat = flattenIssues(z.strictObject({ h: o }).safeParse({ h: { a: {} } }).error.issues);
  assert.equal(issuePath(flat[0]), 'h.a.alt');
  const p = orTodo(z, phone(z), 'a phone number');
  const kept = flattenIssues(z.strictObject({ p }).safeParse({ p: '12' }).error.issues);
  assert.equal(kept[0].message, 'Expected a phone number or a "TODO: <what is missing>" value');
  assert.equal(issuePath(kept[0]), 'p');
  assert.equal(issuePath({ path: [] }), '');
});
