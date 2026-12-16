// Phase 2 Step 3.4: compliance.identity — brokerage identity per state placement (every page, homepage,
// next to each contact point), CA license numbers of each named licensee, CA team advertising naming a
// licensed member, the site content those rules need, and the Phase 3 prominence rules listed under
// "Rules to confirm". Pages are written to temp dist folders and checked in process against the base clients.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { pageFromHtml } from '../src/checks/compliance/markup.js';
import {
  identity, identityFacts, identityRequirements, pageIdentity, phoneVariants, IDENTITY_RULES, IDENTITY_TWINS, IDENTITY_ELEMENTS, PLACEMENTS,
} from '../src/checks/compliance/identity.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const CLIENT = {
  CA: fixture('clients/cove-team-ca'),
  TX: fixture('clients/harbor-solo-tx'),
  FL: fixture('clients/palmetto-team-fl'),
  NY: fixture('clients/hudson-team-ny'),
  WA: fixture('clients/cascade-solo-wa'),
};
const IDENTITY_IDS = new Set([...IDENTITY_RULES, ...Object.values(IDENTITY_TWINS)]);

/** A whole page around a body fragment (one h1, so core checks pass); `kind` adds the page-kind meta. */
const html = (body, kind) => `<!doctype html>\n<html lang="en-US">\n<head>\n<meta charset="utf-8">\n${kind ? `<meta name="re-page-kind" content="${kind}">\n` : ''}<title>Fixture</title>\n</head>\n<body>\n<h1>Fixture page</h1>\n${body}\n</body>\n</html>\n`;

/**
 * Check a temp dist (urlPath-ish relative file -> body fragment or [fragment, kind]) against a site.
 * @returns {Promise<{ exit: number, report: any, ids: string[], findings: any[] }>}
 */
async function checkPages(pages, site) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-identity-'));
  try {
    for (const [file, v] of Object.entries(pages)) {
      const [body, kind] = Array.isArray(v) ? v : [v, undefined];
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), html(body, kind));
    }
    const r = await main(['check', dir, '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    const findings = report.findings.filter((f) => IDENTITY_IDS.has(f.rule));
    return { exit: r.exitCode, report, findings, ids: [...new Set(findings.map((f) => f.rule))].sort() };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Step 3.5: a TX homepage also needs the two TREC notice links (compliance.required-links); their targets are
// https addresses, which need no file in the temp dist.
// Step 4.2: harbor and cove are REALTOR® members, so a page shows the firm name (NAR-12-5) and one page the
// states of licensure (NAR-12-9).
const TX_LINE = '<p>Maren Okafor, sales agent with Tidewater Lane Realty LLC. Licensed in Texas.</p><p><a href="https://notices.harbor.test/iabs.pdf">TREC Information About Brokerage Services</a> <a href="https://notices.harbor.test/cpn.pdf">TREC Consumer Protection Notice</a></p>';
const NY_LINE = '<p data-re-identity="line"><span data-re-identity="brokerage">Kestrel Falls Realty LLC</span>, <span data-re-identity="broker-phone">(518) 555-0130</span></p>';
const CA_LINE = '<p>Rivera Group with Marisol Coast Realty Inc. Lucia Rivera, DRE #01999101. Licensed in California.</p>';


/** Step 7.3 (D-019): a twin is its base rule's confirm copy: same producer, scope, sources and note; no params. */
function assertTwin(base, twin) {
  assert.ok(base && twin, `${base?.id}: twin missing`);
  assert.equal(twin.id, `${base.id}-UNMARKED`);
  assert.deepEqual([twin.category, twin.check, twin.severity, twin.confidence, twin.non_suppressible, twin.params, twin.last_verified], ['compliance', base.check, 'confirm', 'primary', true, undefined, '2026-12-15'], twin.id);
  assert.deepEqual([twin.applies_to, twin.sources, twin.knowledge], [base.applies_to, base.sources, base.knowledge], twin.id);
  assert.match(twin.verify_note, new RegExp(`^Scope fallback twin of ${base.id} \\(D-017, D-018, D-019`), twin.id);
  assert.match(twin.fix, /template/, twin.id);
  assert.match(twin.fix, /acknowledge.*target naming the page/, twin.id);
}

test('plugin shape: inputs dist and site, check only, one params schema per base rule, rules and twins declared in data', () => {
  assert.deepEqual(identity.inputs, ['dist', 'site']);
  assert.deepEqual(identity.commands, ['check']);
  assert.deepEqual(identity.tags, ['compliance', 'identity']);
  assert.deepEqual(identity.rules, ['CA-IDENTITY', 'CA-LICENSE-NUMBER', 'CA-TEAM-LICENSE', 'FL-IDENTITY', 'NY-IDENTITY', 'TX-IDENTITY', 'WA-IDENTITY', 'FL-IDENTITY-UNMARKED']);
  // Step 7.3: the twin is declared after the base rules, has no params schema and is not in IDENTITY_RULES (run loops over it).
  assert.deepEqual(IDENTITY_TWINS, { 'FL-IDENTITY': 'FL-IDENTITY-UNMARKED' });
  assert.deepEqual(Object.keys(identity.paramsSchemas).sort(), [...IDENTITY_RULES]);
  assert.ok(!IDENTITY_RULES.includes('FL-IDENTITY-UNMARKED'));
  const fl = parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance/states/FL.yaml'), 'utf8')).rules;
  assertTwin(fl.find((r) => r.id === 'FL-IDENTITY'), fl.find((r) => r.id === 'FL-IDENTITY-UNMARKED'));
  assert.deepEqual(PLACEMENTS, ['every-page', 'home', 'contact-points']);
  assert.deepEqual(IDENTITY_ELEMENTS, ['brokerage', 'licensee', 'licensee-or-team', 'broker-contact']);
});

test('identityRequirements lists each state\'s identity rules with placement, elements and page kinds', async () => {
  const rules = ['CA', 'TX', 'FL', 'NY', 'WA'].flatMap((st) => parseYaml(fs.readFileSync(path.join(REPO_ROOT, `data/compliance/states/${st}.yaml`), 'utf8')).rules);
  const req = (st) => identityRequirements([st], rules).map((r) => [r.rule, r.pages, r.params.placement ?? null, r.params.elements ?? null]);
  assert.deepEqual(req('CA'), [
    ['CA-IDENTITY', ['all'], 'every-page', ['brokerage', 'licensee-or-team']],
    ['CA-LICENSE-NUMBER', ['all'], null, null],
    ['CA-TEAM-LICENSE', ['all'], null, null],
  ]);
  assert.deepEqual(req('TX'), [['TX-IDENTITY', ['home'], 'home', ['brokerage', 'licensee-or-team']]]);
  assert.deepEqual(req('fl'), [['FL-IDENTITY', ['all'], 'contact-points', ['brokerage']], ['FL-IDENTITY-UNMARKED', ['all'], null, null]]); // Step 7.3: the twin has no params
  assert.deepEqual(req('NY'), [['NY-IDENTITY', ['all'], 'every-page', ['brokerage', 'broker-contact']]]);
  assert.deepEqual(req('WA'), [['WA-IDENTITY', ['all'], 'every-page', ['brokerage', 'licensee']]]);
  assert.deepEqual(identityRequirements(['OR'], rules), []);
  const ca = rules.find((r) => r.id === 'CA-LICENSE-NUMBER');
  assert.equal(ca.params.digits, 8);
});

test('phoneVariants covers the usual US spellings of a number', () => {
  const v = phoneVariants('(409) 555-0100');
  for (const s of ['(409) 555-0100', '409-555-0100', '409.555.0100', '409 555 0100', '+1 409-555-0100', '1-409-555-0100', '+1-409-555-0100']) assert.ok(v.includes(s), s);
  assert.deepEqual(phoneVariants('555-0100'), ['555-0100']);
});

test('pageIdentity: marked pages count only marked parts naming the expected values; hidden marks do not count', () => {
  const facts = {
    brokerage: ['Tidewater Lane Realty LLC'], phone: '(409) 555-0100', street: '15 Front Street', team: null,
    people: [{ id: 'maren-okafor', name: 'Maren Okafor', licensed: true, licenses: [] }],
  };
  const marked = pageFromHtml(html('<p data-re-identity="line"><span data-re-identity="brokerage">Other Realty LLC</span> <span data-re-identity="broker-phone">409.555.0100</span></p><p>Tidewater Lane Realty LLC</p>'));
  const m = pageIdentity(marked, facts);
  assert.equal(m.marked, true);
  assert.equal(m.parts.brokerage, undefined, 'a marked brokerage naming another firm does not count, and unmarked text does not either');
  assert.equal(m.parts['broker-phone'].length, 1, 'a marked phone matches by digits');
  const hidden = pageFromHtml(html('<p data-re-identity="brokerage" hidden>Tidewater Lane Realty LLC</p><p>Maren Okafor</p>'));
  const h = pageIdentity(hidden, facts);
  assert.equal(h.marked, false, 'a hidden mark is not a mark');
  assert.equal(h.parts.brokerage, undefined);
  assert.equal(h.parts.licensee.length, 1);
  const plain = pageFromHtml(html('<footer><p>Tidewater Lane Realty LLC, 409-555-0100, 15 front street</p></footer>'));
  const p = pageIdentity(plain, facts);
  assert.deepEqual(Object.keys(p.parts).sort(), ['broker-address', 'broker-phone', 'brokerage']);
});

test('identityFacts leaves TODO values out and keeps assumed names', () => {
  const site = {
    config: { identity: { brokerage: { licensed_name: 'TODO: brokerage', assumed_names: ['Cove Homes'], phone: '(805) 555-0110' }, team: { name: 'TODO: team', members: [] } } },
    entries: new Map([['people', [{ id: 'x', data: { full_name: 'TODO: name', is_licensed: true, licenses: [] } }]]]),
  };
  const f = identityFacts(site);
  assert.deepEqual(f.brokerage, ['Cove Homes']);
  assert.equal(f.team, null);
  assert.equal(f.people[0].name, null);
  assert.equal(f.street, null);
  assert.equal(identityFacts({ config: null }), null);
});

test('TX: the homepage must show the broker and the license holder; other pages are not checked', async () => {
  const ok = await checkPages({ 'index.html': TX_LINE, 'about/index.html': '<p>Tidewater Lane Realty LLC. No licensee is named here.</p>' }, CLIENT.TX);
  assert.deepEqual(ok.ids, []);
  assert.equal(ok.exit, 0);

  const bad = await checkPages({ 'index.html': '<p>Maren Okafor helps families.</p>', 'about/index.html': TX_LINE }, CLIENT.TX);
  assert.equal(bad.exit, 1);
  assert.deepEqual(bad.findings.map((f) => [f.rule, f.severity, f.location.page, f.evidence.missing]), [['TX-IDENTITY', 'blocker', '/', ['brokerage']]]);
  assert.match(bad.findings[0].message, /does not show the brokerage's licensed name, which TX requires on the homepage \(TX-IDENTITY\)/);

  // The meta, not the path, decides which page is the homepage.
  const meta = await checkPages({ 'start/index.html': [TX_LINE, 'home'], 'index.html': ['<p>Hello.</p>', 'other'] }, CLIENT.TX);
  assert.deepEqual(meta.ids, []);

  // No homepage at all: one finding at the dist root.
  const none = await checkPages({ 'about/index.html': TX_LINE }, CLIENT.TX);
  assert.deepEqual(none.findings.map((f) => [f.rule, f.location.root, f.location.file]), [['TX-IDENTITY', 'dist', null]]);
  assert.match(none.findings[0].message, /No homepage was found/);
});

test('NY: every page, search pages included, shows the brokerage with its address or phone', async () => {
  const ok = await checkPages({
    'index.html': NY_LINE,
    'search/index.html': [`<search><form role="search"><input name="q"></form></search><footer><p>Kestrel Falls Realty LLC, 518-555-0130</p></footer>`, 'listings-index'],
    'legal/index.html': '<footer><p>Kestrel Falls Realty LLC, 31 Mill Street, Kestrel Falls, NY 12999</p></footer>',
  }, CLIENT.NY);
  assert.deepEqual(ok.ids, []);

  const bad = await checkPages({
    'index.html': NY_LINE,
    'search/index.html': ['<p>Search homes in Kestrel Falls Realty LLC territory.</p>', 'listings-index'],
    'contact/index.html': '<p data-re-identity="line"><span data-re-identity="brokerage">Kestrel Falls Realty LLC</span> <span data-re-identity="broker-phone">(518) 555-0199</span></p>',
  }, CLIENT.NY);
  assert.equal(bad.exit, 1);
  assert.deepEqual(bad.findings.map((f) => [f.location.page, f.evidence.missing, f.evidence.marked]).sort(), [
    ['/contact/', ['broker-contact'], true],
    ['/search/', ['broker-contact'], false],
  ]);
});

test('WA: every viewable page shows the firm name and the broker\'s licensed name', async () => {
  const ok = await checkPages({ 'index.html': '<p>Ingrid Solberg, broker, Fernmoor Realty LLC</p>', 'contact/index.html': '<p>Ingrid Solberg with Fernmoor Realty LLC</p>' }, CLIENT.WA);
  assert.deepEqual(ok.ids, []);
  const bad = await checkPages({ 'index.html': '<p>Ingrid Solberg, broker, Fernmoor Realty LLC</p>', 'contact/index.html': '<p>Fernmoor Realty LLC</p>' }, CLIENT.WA);
  assert.deepEqual(bad.findings.map((f) => [f.rule, f.location.page, f.evidence.missing]), [['WA-IDENTITY', '/contact/', ['licensee']]]);
});

// Stage 7 Step 7.6 (D-017, D-018, A29): a contact point's scope comes only from its contact area
// (data-re-contact-area or an identity line); outside every area the run is the narrow reading and the page the
// wide one: FL-IDENTITY when the page lacks the brokerage, FL-IDENTITY-UNMARKED when it is only elsewhere.
const FL_FINDING = (f) => [f.rule, f.location.page, f.evidence.contact.kind, f.evidence.reading, f.evidence.missing];

test('FL unmarked contact points: the brokerage in the run passes, elsewhere on the page is the twin, absent is FL-IDENTITY', async () => {
  const ok = await checkPages({
    // Brokerage and phone in one <p>; a link inside the text that names the brokerage.
    'index.html': '<p>Delgado Team at Coralline Key Realty LLC. Call <a href="tel:+12395550121">(239) 555-0121</a>.</p>',
    // Text directly in main is main's own run (no structure is guessed, A27).
    'contact/index.html': '<main>Coralline Key Realty LLC <a href="mailto:inez@delgado-team.test">Email</a></main>',
    'about/index.html': '<p>About the team, no contact point.</p>',
  }, CLIENT.FL);
  assert.deepEqual([ok.exit, ok.ids], [0, []]);

  const twin = await checkPages({
    // The phone link sits in main; the brokerage only in the footer.
    'index.html': '<main><p>Call <a href="tel:+12395550121">(239) 555-0121</a></p></main><footer><p>Coralline Key Realty LLC</p></footer>',
    // A sibling <p> in one wrapper is another run: once a scope guess, now the twin.
    'contact/index.html': '<div><p>Delgado Team at Coralline Key Realty LLC</p><p><a href="mailto:inez@delgado-team.test">Email</a></p></div>',
    // A contact form's run leaves out the <p> nested in it; a search form is not a contact point.
    'form/index.html': '<form action="/x"><p>Coralline Key Realty LLC</p><textarea name="m"></textarea></form><form role="search"><input type="email" name="q"></form>',
  }, CLIENT.FL);
  assert.equal(twin.exit, 1);
  assert.deepEqual(twin.findings.map(FL_FINDING).sort(), [
    ['FL-IDENTITY-UNMARKED', '/', 'phone', 'unmarked', ['brokerage']],
    ['FL-IDENTITY-UNMARKED', '/contact/', 'email', 'unmarked', ['brokerage']],
    ['FL-IDENTITY-UNMARKED', '/form/', 'form', 'unmarked', ['brokerage']],
  ]);
  const home = twin.findings.find((f) => f.location.page === '/');
  assert.equal(home.severity, 'confirm');
  assert.equal(typeof home.location.line, 'number');
  assert.deepEqual([home.evidence.narrow, home.evidence.wide], [{ missing: ['brokerage'] }, {}]);
  assert.match(home.message, /The phone contact point "tel:\+12395550121" on \/ does not have the brokerage's licensed name in the same block; the page shows it elsewhere.*data-re-contact-area.*\(FL-IDENTITY-UNMARKED\)/);

  // No brokerage anywhere on the page: the rule itself, whatever the scope.
  const none = await checkPages({ 'index.html': '<main><p>Delgado Team. Call <a href="tel:+12395550121">(239) 555-0121</a></p></main>' }, CLIENT.FL);
  assert.equal(none.exit, 1);
  assert.deepEqual(none.findings.map(FL_FINDING), [['FL-IDENTITY', '/', 'phone', 'unmarked', ['brokerage']]]);
  assert.deepEqual([none.findings[0].severity, none.findings[0].evidence.narrow, none.findings[0].evidence.wide], ['blocker', { missing: ['brokerage'] }, { missing: ['brokerage'] }]);
  assert.match(none.findings[0].message, /does not have the brokerage's licensed name in the same block, and the page does not show the brokerage's licensed name anywhere, which FL requires next to every point of contact \(FL-IDENTITY\)/);

  // Two identical contact points on one page get distinct, stable ids.
  const twice = await checkPages({ 'index.html': '<main><p><a href="tel:+12395550121">A</a></p><p><a href="tel:+12395550121">B</a></p></main><footer><p>Coralline Key Realty LLC</p></footer>' }, CLIENT.FL);
  assert.deepEqual(twice.findings.map((f) => f.rule), ['FL-IDENTITY-UNMARKED', 'FL-IDENTITY-UNMARKED']);
  assert.notEqual(twice.findings[0].id, twice.findings[1].id);
});

test('FL contact areas: the area alone decides; the brokerage must lie inside it', async () => {
  const ok = await checkPages({
    // Brokerage and phone in different blocks of one area.
    'index.html': '<main><div data-re-contact-area><p>Delgado Team at Coralline Key Realty LLC</p><div><p>Call <a href="tel:+12395550121">(239) 555-0121</a></p></div></div></main>',
    // An identity line counts as a contact area; the form's own run lacks the brokerage, the area holds it.
    'contact/index.html': '<section data-re-identity="line"><p><span data-re-identity="team">Delgado Team</span> at <span data-re-identity="brokerage">Coralline Key Realty LLC</span></p><form action="/x"><textarea name="m"></textarea></form></section>',
  }, CLIENT.FL);
  assert.deepEqual([ok.exit, ok.ids], [0, []]);

  const bad = await checkPages({
    // The brokerage shares the phone link's run but sits outside the area: the area alone is judged.
    'index.html': '<p>Coralline Key Realty LLC <span data-re-contact-area>Call <a href="tel:+12395550121">(239) 555-0121</a></span></p>',
    // The brokerage just outside the area, in the block before it.
    'contact/index.html': '<p>Coralline Key Realty LLC</p><div data-re-contact-area><p>Email <a href="mailto:inez@delgado-team.test">inez@delgado-team.test</a></p></div>',
    // A hidden area is no area: the phone link is unmarked and the brokerage is only in the footer.
    'about/index.html': '<div data-re-contact-area hidden><p>Coralline Key Realty LLC</p></div><main><p><a href="tel:+12395550121">Call</a></p></main><footer><p>Coralline Key Realty LLC</p></footer>',
  }, CLIENT.FL);
  assert.equal(bad.exit, 1);
  assert.deepEqual(bad.findings.map(FL_FINDING).sort(), [
    ['FL-IDENTITY', '/', 'phone', 'marked', ['brokerage']],
    ['FL-IDENTITY', '/contact/', 'email', 'marked', ['brokerage']],
    ['FL-IDENTITY-UNMARKED', '/about/', 'phone', 'unmarked', ['brokerage']],
  ]);
  const home = bad.findings.find((f) => f.location.page === '/');
  assert.equal(home.evidence.narrow, undefined);
  assert.match(home.message, /The phone contact point "tel:\+12395550121" on \/ sits in a contact area that does not hold the brokerage's licensed name, which FL requires next to every point of contact \(FL-IDENTITY\)/);
});

test('CA: broker identity on every page; the license number of each named licensee; marks only on marked pages', async () => {
  const ok = await checkPages({
    'index.html': CA_LINE,
    'contact/index.html': '<p>Rivera Group at Marisol Coast Realty Inc.</p><p>Theo Banerjee (DRE 01999102) and Lucia Rivera (DRE 01999101)</p>',
  }, CLIENT.CA);
  assert.deepEqual(ok.ids, []);
  assert.equal(ok.exit, 0);

  const bad = await checkPages({
    // No broker identity on this page.
    'index.html': '<p>Rivera Group. Lucia Rivera, DRE #01999101.</p>',
    // Theo is named without his number; Lucia's number is shown.
    'contact/index.html': '<p>Rivera Group at Marisol Coast Realty Inc.</p><p>Lucia Rivera 01999101, Theo Banerjee</p>',
    // A marked page: the number is in the text but not marked, so it does not count.
    'people/lucia/index.html': '<p data-re-identity="line"><span data-re-identity="licensee">Lucia Rivera</span>, DRE 01999101, <span data-re-identity="team">Rivera Group</span>, <span data-re-identity="brokerage">Marisol Coast Realty Inc.</span></p>',
  }, CLIENT.CA);
  assert.equal(bad.exit, 1);
  assert.deepEqual(bad.findings.map((f) => [f.rule, f.location.page, f.evidence.person ?? f.evidence.missing?.join()]).sort(), [
    ['CA-IDENTITY', '/', 'brokerage'],
    ['CA-LICENSE-NUMBER', '/contact/', 'theo-banerjee'],
    ['CA-LICENSE-NUMBER', '/people/lucia/', 'lucia-rivera'],
  ]);
  const theo = bad.findings.find((f) => f.evidence.person === 'theo-banerjee');
  assert.match(theo.message, /names CA licensee Theo Banerjee but does not show their 8-digit license number \(01999102\)/);
  assert.match(bad.findings.find((f) => f.location.page === '/people/lucia/').message, /only a marked license-number part counts/);
});

test('CA: a page showing the team name names at least one licensed member (only CA-TEAM-LICENSE when none is named)', async () => {
  const r = await checkPages({ 'index.html': '<p>The Rivera Group at Marisol Coast Realty Inc.</p>', 'about/index.html': '<p>Marisol Coast Realty Inc. Lucia Rivera, DRE #01999101.</p>' }, CLIENT.CA);
  assert.deepEqual(r.findings.map((f) => [f.rule, f.location.page]), [['CA-TEAM-LICENSE', '/']]);
  assert.deepEqual(r.findings[0].evidence, { state: 'CA', team: 'Rivera Group', members: ['lucia-rivera', 'theo-banerjee'] });
});

test('CA site content: license numbers must be eight digits; a team needs a member with a CA license number', async () => {
  const site = copyFixture(CLIENT.CA);
  try {
    editYaml(path.join(site, 'content/people/theo-banerjee.md'), (doc) => { doc.setIn(['licenses', 0, 'number'], '1999102'); });
    editYaml(path.join(site, 'content/people/lucia-rivera.md'), (doc) => { doc.setIn(['licenses', 0, 'state'], 'NV'); });
    const r = await checkPages({ 'index.html': '<p>Rivera Group, Marisol Coast Realty Inc.</p>' }, site);
    const byRule = (id) => r.findings.filter((f) => f.rule === id);
    assert.deepEqual(byRule('CA-LICENSE-NUMBER').map((f) => [f.location.root, f.location.file, f.location.field, typeof f.location.line]), [
      ['site', 'content/people/theo-banerjee.md', '/licenses/0/number', 'number'],
    ]);
    // Theo still has a (bad) CA number, so the team has a CA licensee; the page names no member.
    assert.deepEqual(byRule('CA-TEAM-LICENSE').map((f) => f.location.root), ['dist']);

    editYaml(path.join(site, 'content/people/theo-banerjee.md'), (doc) => { doc.setIn(['licenses', 0, 'state'], 'NV'); });
    const r2 = await checkPages({ 'index.html': '<p>Marisol Coast Realty Inc. Our agents: Lucia Rivera, Theo Banerjee.</p>' }, site);
    assert.deepEqual(r2.findings.map((f) => [f.rule, f.location.root, f.location.field ?? null]).sort(), [
      ['CA-TEAM-LICENSE', 'site', '/identity/team/members'],
    ], 'no CA licensee: the content finding; names of non-CA licensees need no CA number');
  } finally { removeCopy(site); }
});

test('scope: a TX site gets no CA, FL, NY or WA identity finding; a site.yaml that did not validate gives none', async () => {
  const r = await checkPages({ 'index.html': TX_LINE, 'contact/index.html': '<p><a href="tel:+14095550142">Call</a></p>' }, CLIENT.TX);
  assert.deepEqual(r.ids, []);
  const site = copyFixture(CLIENT.TX);
  try {
    editYaml(path.join(site, 'content/site/site.yaml'), (doc) => { doc.deleteIn(['identity', 'license_states']); });
    const bad = await checkPages({ 'index.html': '<p>Nothing.</p>' }, site);
    assert.deepEqual(bad.ids, []);
    assert.ok(bad.report.findings.some((f) => f.rule === 'CONTENT-SCHEMA'));
  } finally { removeCopy(site); }
});

test('without --site the plugin is skipped; the deferred prominence rules are listed under Rules to confirm by state', async () => {
  const r = await main(['check', 'test/fixtures/html/minimal', '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  const rep = JSON.parse(r.stdout);
  assert.deepEqual(rep.checks.find((c) => c.id === 'compliance.identity').status, 'skipped');

  const deferred = async (site) => {
    const out = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    return JSON.parse(out.stdout).rules_to_confirm.filter((e) => e.reason === 'checked from Phase 3').map((e) => e.id);
  };
  // Step 3.5 adds the TX link-label sizes and the NY notice placement (above the fold); Step 4.2 the national
  // Block R size and isolation rule (no state scope, so every site lists it).
  assert.deepEqual(await deferred(CLIENT.TX), ['REALTOR-BLOCK-R-SIZE', 'TX-BROKER-NAME-SIZE', 'TX-CPN-LINK-SIZE', 'TX-IABS-LINK-SIZE']);
  assert.deepEqual(await deferred(CLIENT.CA), ['CA-BROKER-PROMINENCE', 'CA-LICENSE-NUMBER-SIZE', 'REALTOR-BLOCK-R-SIZE']);
  assert.deepEqual(await deferred(CLIENT.FL), ['FL-TEAM-NAME-SIZE', 'REALTOR-BLOCK-R-SIZE']);
  assert.deepEqual(await deferred(CLIENT.NY), ['NY-HOUSING-NOTICE-PLACEMENT', 'REALTOR-BLOCK-R-SIZE']);
  assert.deepEqual(await deferred(CLIENT.WA), ['REALTOR-BLOCK-R-SIZE']);
});
