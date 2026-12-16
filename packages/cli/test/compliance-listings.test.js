// Phase 2 Step 5.2: sold claims, listing status labels and MLS photo rights (compliance.listings; rules NAR-12-7,
// LISTING-SOLD-ROLE, LISTING-STATUS-LABEL and LISTING-MLS-PHOTO-RIGHTS in data/compliance/nar-code.yaml). A sold
// listing shown with its role passes; "Sold by [agent]" without a role fails; harbor's own closed listing renders
// with its role in tx-good; closed and pending listings need their status label; a sold claim needs a closed
// listing the client took part in; MLS photos are listed for the broker (info).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import {
  listingsPlugin, listingBlocks, listingProblems, rolesNamed, streetVariants, countIn, siteListings,
  LISTINGS_PLUGIN_ID, LISTING_RULES, LISTING_TWINS,
} from '../src/checks/compliance/listings.js';
import { pageFromHtml } from '../src/checks/compliance/markup.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const OURS = new Set(Object.values(LISTING_RULES));
const HARBOR = fixture('clients/harbor-solo-tx');
const TX_GOOD = fixture('html/compliance/tx-good/dist');
const NAR = parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance/nar-code.yaml'), 'utf8'));
const PARAMS = Object.fromEntries(Object.values(LISTING_RULES).map((id) => [id, NAR.rules.find((r) => r.id === id).params ?? {}]));

const SOLD = fs.readFileSync(path.join(TX_GOOD, 'sold/index.html'), 'utf8');
const MAIN_START = SOLD.indexOf('<main>');
const MAIN_END = SOLD.indexOf('</main>') + '</main>'.length;
/** tx-good's sold page with its <main> content replaced by `inner` (with a heading when `inner` has no h1). */
const soldPage = (inner) => `${SOLD.slice(0, MAIN_START)}<main>\n${inner.includes('<h1') ? '' : '<h1>Recently sold in Port Alder</h1>\n'}${inner}\n</main>${SOLD.slice(MAIN_END)}`;
const card = (id, body) => `<li data-re-listing="${id}"><h2>${id}</h2>${body}</li>`;

/**
 * Check a copy of tx-good's dist (with `files` written; null removes a file) against a copy of harbor-solo-tx
 * after `editListings(dir)` edits its content/listings/. Returns exit, report and this plugin's findings.
 */
async function checkListings({ files = {}, editListings = null, withSite = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-listings-'));
  const site = copyFixture(HARBOR, 're-listings-site-');
  try {
    fs.cpSync(TX_GOOD, dir, { recursive: true });
    for (const [f, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      if (content === null) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
      else fs.writeFileSync(path.join(dir, f), content);
    }
    if (editListings) editListings(path.join(site, 'content/listings'));
    const r = await main(['check', dir, ...(withSite ? ['--site', site] : []), '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, findings: report.findings.filter((f) => OURS.has(f.rule)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    removeCopy(site);
  }
}
const ruleIds = (findings) => [...new Set(findings.map((f) => f.rule))].sort();
const listing = (dir, id, edit) => editYaml(path.join(dir, `${id}.md`), edit);

// ---- registration and fixtures ------------------------------------------------------------------------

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

test('compliance.listings is registered for check with its four rules and three twins and needs dist and site', () => {
  assert.ok(defaultPlugins.includes(listingsPlugin));
  assert.deepEqual([listingsPlugin.id, listingsPlugin.inputs, listingsPlugin.commands, listingsPlugin.tags], [LISTINGS_PLUGIN_ID, ['dist', 'site'], ['check'], ['compliance', 'listings']]);
  // Step 7.3: the three confirm twins are declared too, with no params schema (they read the base rules' params).
  assert.deepEqual([...listingsPlugin.rules].sort(), ['LISTING-MLS-PHOTO-RIGHTS', 'LISTING-SOLD-ROLE', 'LISTING-SOLD-ROLE-UNMARKED', 'LISTING-STATUS-LABEL', 'LISTING-STATUS-LABEL-UNMARKED', 'NAR-12-7', 'NAR-12-7-UNMARKED']);
  assert.deepEqual(Object.keys(listingsPlugin.paramsSchemas).sort(), Object.values(LISTING_RULES).sort());
  for (const [base, twin] of Object.entries(LISTING_TWINS)) assertTwin(NAR.rules.find((r) => r.id === base), NAR.rules.find((r) => r.id === twin));
  assert.deepEqual(Object.keys(LISTING_TWINS), ['NAR-12-7', 'LISTING-SOLD-ROLE', 'LISTING-STATUS-LABEL']);
});

test('the rules: NAR-12-7, LISTING-SOLD-ROLE and LISTING-STATUS-LABEL block (primary); photo rights is unverified info', () => {
  const rule = (id) => NAR.rules.find((r) => r.id === id);
  for (const id of ['NAR-12-7', 'LISTING-SOLD-ROLE', 'LISTING-STATUS-LABEL']) {
    assert.deepEqual([rule(id).severity, rule(id).confidence, rule(id).check, rule(id).non_suppressible], ['blocker', 'primary', LISTINGS_PLUGIN_ID, true], id);
    assert.ok(rule(id).sources.some((s) => s.evidence_label === 'P'), id);
  }
  const photos = rule('LISTING-MLS-PHOTO-RIGHTS');
  assert.deepEqual([photos.severity, photos.confidence, photos.check], ['info', 'unverified', LISTINGS_PLUGIN_ID]);
  assert.equal(NAR.meta.version, 6, 'Step 5.2 made it 3; Step 5.4 adds LISTING-STATUS-STALE and STAT-STALE; Step 6.4 knowledge paths; Step 7.3 the twins');
});

test("tx-good: harbor's closed listing renders with its role and status, and the check passes", async () => {
  assert.match(SOLD, /data-re-listing="88-pelican-ct"/);
  assert.match(SOLD, /<p data-re-sold-role>Maren Okafor represented the buyer\.<\/p>/);
  const r = await checkListings();
  assert.equal(r.exit, 0);
  assert.deepEqual(r.findings, []);
  assert.equal(r.report.checks.find((c) => c.id === LISTINGS_PLUGIN_ID).status, 'ran');
});

test('sold-without-role: "Sold by Maren Okafor" with no role is LISTING-SOLD-ROLE only', async () => {
  const dist = fixture('html/compliance/sold-without-role/dist');
  const r = await main(['check', dist, '--site', HARBOR, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(r.exitCode, 1);
  const f = JSON.parse(r.stdout).findings.filter((x) => OURS.has(x.rule));
  assert.deepEqual(f.map((x) => [x.rule, x.severity, x.location.page, x.evidence.problem, x.evidence.client_role, x.evidence.listing, x.evidence.block]),
    [['LISTING-SOLD-ROLE', 'blocker', '/sold/', 'no-role', 'buyer', '88-pelican-ct', 'markup']]);
  assert.match(f[0].message, /without the client's role in the sale \(client_role buyer: the buyer side\)/);
});

test('without --site the check is skipped', async () => {
  const r = await checkListings({ withSite: false });
  assert.deepEqual(r.findings, []);
  assert.equal(r.report.checks.find((c) => c.id === LISTINGS_PLUGIN_ID).status, 'skipped');
});

// ---- sold role ----------------------------------------------------------------------------------------

test('a role shown passes: marked or in the block text; a wrong role or "Sold by" alone fails', async () => {
  const cases = [
    [card('88-pelican-ct', '<p>Sold in August 2026.</p><p data-re-sold-role>Buyer\'s agent: Maren Okafor</p>'), []],
    [card('88-pelican-ct', '<p>Sold in August 2026. Maren Okafor represented the buyer.</p>'), []],
    [card('88-pelican-ct', '<p>Sold. Listing agent: Maren Okafor.</p>'), ['LISTING-SOLD-ROLE']],
    [card('88-pelican-ct', '<p>Sold by Maren Okafor.</p>'), ['LISTING-SOLD-ROLE']],
    [card('88-pelican-ct', '<p>Sold.</p><p data-re-sold-role>Maren Okafor</p>'), ['LISTING-SOLD-ROLE']],
    [card('88-pelican-ct', '<p>Sold.</p><p data-re-sold-role>Represented both buyer and seller</p>'), ['LISTING-SOLD-ROLE']],
  ];
  for (const [inner, want] of cases) {
    const r = await checkListings({ files: { 'sold/index.html': soldPage(`<ul>${inner}</ul>`) } });
    assert.deepEqual(ruleIds(r.findings), want, inner);
    assert.equal(r.exit, want.length > 0 ? 1 : 0, inner);
  }
  const wrong = await checkListings({ files: { 'sold/index.html': soldPage(`<ul>${card('88-pelican-ct', '<p>Sold. Listing agent: Maren Okafor.</p>')}</ul>`) } });
  assert.deepEqual([wrong.findings[0].evidence.problem, wrong.findings[0].evidence.roles_named], ['wrong-role', ['listing']]);
  assert.match(wrong.findings[0].message, /states the role listing for listing 88-pelican-ct, but its client_role in content is buyer/);
});

test('client_role both: naming both sides, or the listing and the buyer side, passes; one side fails', async () => {
  const both = (d) => listing(d, '88-pelican-ct', (doc) => doc.setIn(['client_role'], 'both'));
  for (const [text, want] of [
    ['Represented both buyer and seller.', []],
    ['Listing agent and buyer\'s agent: Maren Okafor.', []],
    ['Represented the buyer.', ['LISTING-SOLD-ROLE']],
  ]) {
    const r = await checkListings({ files: { 'sold/index.html': soldPage(`<ul>${card('88-pelican-ct', `<p>Sold.</p><p data-re-sold-role>${text}</p>`)}</ul>`) }, editListings: both });
    assert.deepEqual(ruleIds(r.findings), want, text);
  }
});

test('unmarked pages: "Sold" text is tied to a listing by its street address (abbreviations included)', async () => {
  const unmarked = (body) => soldPage(`<section><h2>Recently sold</h2><article><h3>88 Pelican Ct., Port Alder</h3>${body}</article><article><h3>412 Heron Way</h3><p>Active, $389,000.</p></article></section>`);
  const ok = await checkListings({ files: { 'sold/index.html': unmarked('<p>Sold August 2026. Represented the buyer.</p>') } });
  assert.deepEqual(ok.findings, []);
  const bad = await checkListings({ files: { 'sold/index.html': unmarked('<p>Sold by Maren Okafor.</p>') } });
  assert.deepEqual(bad.findings.map((f) => [f.rule, f.evidence.block, f.location.line]), [['LISTING-SOLD-ROLE', 'address', 15]]);
  // Each block grows to its card, the article, and stops there: the section around it also holds the other card
  // (not only a heading) and names the other listing (review round 3, C8 and C16).
  const page = pageFromHtml(unmarked('<p>Sold.</p>'), { urlPath: '/sold/' });
  const { listings } = siteListings({ entries: new Map([['listings', [
    { id: '88-pelican-ct', data: { status: 'closed', client_role: 'buyer', address: { street: '88 Pelican Court' } } },
    { id: '412-heron-way', data: { status: 'active', client_role: 'listing', address: { street: '412 Heron Way' } } },
  ]]]) });
  assert.deepEqual(listingBlocks(page, listings).map((u) => [u.listingId, u.element.tagName, u.source]), [['88-pelican-ct', 'article', 'address'], ['412-heron-way', 'article', 'address']]);
  // A generic sold claim with no listing address is not a listing claim.
  const generic = await checkListings({ files: { 'sold/index.html': soldPage('<p>Maren Okafor has sold homes along the marsh since 2014.</p>') } });
  assert.deepEqual(generic.findings, []);
});

test('a listing page naming one listing is that listing\'s block as a whole', async () => {
  const lp = (body) => soldPage(`<h1>88 Pelican Court</h1>${body}`).replace('content="listings-index"', 'content="listing"');
  const ok = await checkListings({ files: { 'listings/88-pelican-ct/index.html': lp('<p>Sold</p><p>Two bedrooms.</p><p>Maren Okafor represented the buyer.</p>') } });
  assert.deepEqual(ok.findings, []);
  const bad = await checkListings({ files: { 'listings/88-pelican-ct/index.html': lp('<p>Sold</p><p>Two bedrooms.</p>') } });
  assert.deepEqual(bad.findings.map((f) => [f.rule, f.evidence.block, f.location.page, f.location.line]), [['LISTING-SOLD-ROLE', 'page', '/listings/88-pelican-ct/', null]]);
});

// ---- status label -------------------------------------------------------------------------------------

test('closed and pending listings shown without their status label are LISTING-STATUS-LABEL', async () => {
  const closedNoLabel = await checkListings({ files: { 'sold/index.html': soldPage(`<ul>${card('88-pelican-ct', '<p>Two bedrooms, two baths.</p>')}</ul>`) } });
  assert.deepEqual(closedNoLabel.findings.map((f) => [f.rule, f.evidence.status]), [['LISTING-STATUS-LABEL', 'closed']]);
  assert.equal(closedNoLabel.exit, 1);
  const closedLabel = await checkListings({ files: { 'sold/index.html': soldPage(`<ul>${card('88-pelican-ct', '<p>Closed August 2026.</p><p data-re-sold-role>Buyer side</p>')}</ul>`) } });
  assert.deepEqual(closedLabel.findings, [], '"Closed" is a status label, with the role it needs');
  const pending = (d) => listing(d, '412-heron-way', (doc) => doc.setIn(['status'], 'pending'));
  const heron = (body) => ({ 'listings/index.html': soldPage(`<ul>${card('412-heron-way', body)}</ul>`).replace('Sold homes', 'Listings') });
  const noLabel = await checkListings({ files: heron('<p>$389,000. Three bedrooms.</p>'), editListings: pending });
  assert.deepEqual(noLabel.findings.map((f) => [f.rule, f.evidence.status]), [['LISTING-STATUS-LABEL', 'pending']]);
  const label = await checkListings({ files: heron('<p>Under contract. $389,000.</p>'), editListings: pending });
  assert.deepEqual(label.findings, []);
  const active = await checkListings({ files: heron('<p>$389,000. Three bedrooms.</p>') });
  assert.deepEqual(active.findings, [], 'an active listing needs no label');
});

// ---- NAR 12-7 -----------------------------------------------------------------------------------------

test('NAR-12-7: a sold claim for a listing the content lacks, or whose status is not closed', async () => {
  const unknown = await checkListings({ files: { 'sold/index.html': soldPage(`<ul>${card('9-gull-street', '<p>Sold. Represented the buyer.</p>')}</ul>`) } });
  assert.deepEqual(unknown.findings.map((f) => [f.rule, f.evidence.problem]), [['NAR-12-7', 'not-in-content']]);
  const active = await checkListings({ files: { 'sold/index.html': soldPage(`<ul>${card('412-heron-way', '<p>Sold! Listing agent Maren Okafor.</p>')}</ul>`) } });
  assert.deepEqual(active.findings.map((f) => [f.rule, f.evidence.problem, f.evidence.status]), [['NAR-12-7', 'status-not-closed', 'active']]);
  // Another firm's listing shown in an IDX block is not the client's claim.
  const idx = await checkListings({ files: { 'sold/index.html': soldPage(`<section data-re-idx="block"><ul>${card('mls-123', '<p>Sold. Listing courtesy of Sandpiper Coast Properties.</p>')}</ul></section>`) } });
  assert.deepEqual(idx.findings.filter((f) => f.rule === 'NAR-12-7'), []);
});

test('NAR-12-7: a sale closed at a prior firm names that firm', async () => {
  const prior = (d) => listing(d, '88-pelican-ct', (doc) => doc.setIn(['prior_firm_name'], 'Brackwater Realty (fictional)'));
  const missing = await checkListings({ editListings: prior });
  assert.deepEqual(missing.findings.map((f) => [f.rule, f.evidence.problem, f.evidence.prior_firm_name]), [['NAR-12-7', 'prior-firm-not-named', 'Brackwater Realty (fictional)']]);
  const named = await checkListings({
    editListings: prior,
    files: { 'sold/index.html': soldPage(`<ul>${card('88-pelican-ct', '<p>Sold in August 2026, closed while Maren Okafor was at Brackwater Realty (fictional).</p><p data-re-sold-role>Represented the buyer.</p>')}</ul>`) },
  });
  assert.deepEqual(named.findings, []);
});

// ---- photo rights -------------------------------------------------------------------------------------

test('a listing with MLS photos gives LISTING-MLS-PHOTO-RIGHTS (info) at its content file; the run still passes', async () => {
  const mls = (d) => listing(d, '88-pelican-ct', (doc) => {
    doc.setIn(['photo_rights'], 'mls');
    doc.setIn(['rights_note'], 'Fixture: the listing broker allowed reuse of the MLS photos.');
    doc.setIn(['images', 0, 'rights'], 'mls');
  });
  const r = await checkListings({ editListings: mls });
  assert.equal(r.exit, 0);
  assert.deepEqual(r.findings.map((f) => [f.rule, f.severity, f.location.root, f.location.file, f.location.field, f.evidence.mls_images]),
    [['LISTING-MLS-PHOTO-RIGHTS', 'info', 'site', 'content/listings/88-pelican-ct.md', '/photo_rights', [0]]]);
  assert.match(r.findings[0].message, /the broker confirms under the client's MLS rules/);
  const plain = await checkListings();
  assert.deepEqual(plain.findings.filter((f) => f.rule === 'LISTING-MLS-PHOTO-RIGHTS'), [], 'owned photos give nothing');
});

// ---- pure helpers -------------------------------------------------------------------------------------

test('streetVariants, countIn and rolesNamed', () => {
  assert.deepEqual(streetVariants('88 Pelican Court'), ['88 Pelican Court', '88 Pelican ct']);
  assert.deepEqual(streetVariants('  412   Heron Way '), ['412 Heron Way', '412 Heron wy']);
  assert.deepEqual(streetVariants('9 Gull St.'), ['9 Gull St.', '9 Gull street']);
  assert.deepEqual(streetVariants('1 Main'), ['1 Main']);
  assert.deepEqual(streetVariants(''), []);
  assert.equal(countIn('88 Pelican Ct. and 88 PELICAN COURT, not 188 Pelican Court', streetVariants('88 Pelican Court')), 2);
  const rp = PARAMS['LISTING-SOLD-ROLE'].role_phrases;
  assert.deepEqual(rolesNamed('Maren Okafor represented the buyer.', rp), ['buyer']);
  assert.deepEqual(rolesNamed("Listing agent and buyer's agent", rp), ['both']);
  assert.deepEqual(rolesNamed('Represented both sides', rp), ['both']);
  assert.deepEqual(rolesNamed('Sold by Maren Okafor', rp), []);
});

test('listingProblems is pure over a block, a listing and the params', () => {
  const unit = (html) => ({ element: pageFromHtml(`<body><div>${html}</div></body>`).tree().childNodes[0].childNodes[1].childNodes[0], listingId: 'x', source: 'markup' });
  const closed = { id: 'x', data: { status: 'closed', client_role: 'listing' } };
  assert.deepEqual(listingProblems(unit('<p>Sold. Listing agent.</p>'), closed, PARAMS), {});
  assert.deepEqual(Object.keys(listingProblems(unit('<p>Sold.</p>'), closed, PARAMS)), ['LISTING-SOLD-ROLE']);
  assert.deepEqual(Object.keys(listingProblems(unit('<p>A townhouse.</p>'), closed, PARAMS)), ['LISTING-STATUS-LABEL']);
  assert.deepEqual(listingProblems(unit('<p>Sold.</p>'), null, PARAMS, { known: true }), {}, 'an invalid entry is reported by CONTENT-SCHEMA');
  assert.deepEqual(listingProblems(unit('<p>Sold.</p>'), null, PARAMS, { inIdx: true }), {});
  assert.deepEqual(listingProblems(unit('<p>Three bedrooms.</p>'), null, PARAMS), {}, 'no claim, nothing to check');
});
