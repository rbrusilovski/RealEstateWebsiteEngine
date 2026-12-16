// Listing scope cases (the compliance.listings family), rewritten in Phase 2 Step 7.5 (plan/phase2/stage7.md; D-017,
// D-018, D-021) to the marks-based reading of docs/contracts/compliance-markup.md § Listing blocks and sold claims:
// a listing block is a `data-re-listing` card plus the text of its `data-re-listing-group`s outside the cards; outside
// the cards each run naming a content listing is judged with two readings, the run and the page, and a verdict that
// depends on the reading is the rule's `-UNMARKED` confirm twin. The cases moved here from compliance-page-wide.test.js
// in Step 7.2 (review rounds 2 and 3, C4, C6, C8, C16) keep their shapes with the new verdicts; the probe shapes
// (c6a, c6b, c17, j_c2, c8a, c8b, r4_l1-r4_l5) are the round 3-4 review probes
// (process/phases/phase-2/round-4/probes/, copied into test/fixtures/html/scope-probes/ by Step 7.9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageFromHtml } from '../src/checks/compliance/markup.js';
import { listingBlocks, siteListings } from '../src/checks/compliance/listings.js';
import { checkVariant, VARIANTS, container, containerRow } from './helpers/scope-variants.js';

const LISTING_FAMILY = /^(NAR-12-7|LISTING-SOLD-ROLE|LISTING-STATUS-LABEL)(-UNMARKED)?$/;
const familyRules = (r) => r.rules.filter((id) => LISTING_FAMILY.test(id));
const familyFindings = (r) => r.report.findings.filter((f) => LISTING_FAMILY.test(f.rule));
const { listings: HARBOR } = siteListings({ entries: new Map([['listings', [
  { id: '412-heron-way', data: { status: 'active', client_role: 'listing', address: { street: '412 Heron Way' } } },
  { id: '88-pelican-ct', data: { status: 'closed', client_role: 'buyer', address: { street: '88 Pelican Court' } } },
]]]) });
const idOf = (el) => el.attrs?.find((a) => a.name === 'id')?.value ?? el.tagName;
const units = (html, urlPath = '/') => listingBlocks(pageFromHtml(html, { urlPath }), HARBOR).map((u) => [u.listingId, idOf(u.element), u.source, u.text]);

/** tx-good's homepage with `html` inserted before its <h1> (inside <main>). */
const beforeH1 = (html) => ({ 'index.html': (h) => h.replace('<h1>', `${html}\n<h1>`) });
/** tx-good's homepage with the content of <main> replaced by `html`. */
const intoMain = (html) => ({ 'index.html': (h) => h.replace(/<main>[\s\S]*<\/main>/, `<main>\n${html}\n</main>`) });
const asBuilt = (h) => h;

// ---- listing units (the two growth tests of Step 7.2, rewritten to marked and run units) -------------------

test('marked blocks read the card and its groups\' text outside the cards; nothing grows (rewrites review round 2, C4)', () => {
  // A group heading counts for every card in the group; a card's text leaves out the other cards.
  assert.deepEqual(units('<body><main><section id="s" data-re-listing-group><h2>Recently sold</h2><ul><li id="a" data-re-listing="412-heron-way"><h3>412 Heron Way</h3></li><li id="b" data-re-listing="88-pelican-ct"><h3>88 Pelican Court</h3><p data-re-sold-role>Represented the buyer.</p></li></ul></section></main></body>'), [
    ['412-heron-way', 'a', 'markup', '412 Heron Way \n Recently sold'],
    ['88-pelican-ct', 'b', 'markup', '88 Pelican Court Represented the buyer. \n Recently sold'],
  ]);
  // Nested groups each add their text outside the cards; a hidden group adds nothing.
  assert.deepEqual(units('<body><div data-re-listing-group><p>Our homes</p><div data-re-listing-group><p>Sold</p><p id="c" data-re-listing="88-pelican-ct">88 Pelican Court</p></div></div><div hidden data-re-listing-group><p>Gone</p></div></body>'), [
    ['88-pelican-ct', 'c', 'markup', '88 Pelican Court \n Sold \n Our homes Sold'],
  ]);
  // A card's text is its visible text: image alt text in, script and hidden text out, <br> a space.
  assert.deepEqual(units('<body><div data-re-listing-group><p id="c" data-re-listing="412-heron-way"><img alt="Cottage at 412 Heron Way"><script>var sold = 1;</script>Ready<br>now<span hidden>Sold</span></p></div></body>'), [
    ['412-heron-way', 'c', 'markup', 'Cottage at 412 Heron Way Ready now'],
  ]);
  const page = pageFromHtml('<body><div data-re-listing-group><article id="a" data-re-listing="412-heron-way"><h3>412 Heron Way</h3></article></div><article id="u" data-re-listing="88-pelican-ct"><h3>88 Pelican Court</h3><p data-re-sold-role>Buyer side</p></article></body>');
  assert.deepEqual(listingBlocks(page, HARBOR).map((u) => [idOf(u.element), u.grouped, u.roleMarks.length]), [['a', true, 0], ['u', false, 1]]);
  // Unmarked: each run naming a listing is its own unit, the run's own text; no wrapper, section or card is taken in.
  assert.deepEqual(units('<body><div id="page"><header><nav><a href="/sold/">Sold</a></nav></header><div id="content"><p id="p">New: 412 Heron Way.</p></div><footer>f</footer></div></body>'), [['412-heron-way', 'p', 'run', 'New: 412 Heron Way.']]);
  assert.deepEqual(units('<body><main><section id="s"><h2>Sold</h2><ul><li id="li"><p id="p">412 Heron Way</p></li></ul></section></main></body>'), [['412-heron-way', 'p', 'run', '412 Heron Way']]);
  assert.deepEqual(units('<body><main><p>Homes</p><div id="card"><figure><img alt="Cottage"><figcaption id="fc">412 Heron Way</figcaption></figure><p>Sold</p></div></main></body>'), [['412-heron-way', 'fc', 'run', '412 Heron Way']]);
  assert.deepEqual(units('<body><main><section id="s"><h2>Sold</h2><article id="a">412 Heron Way <ul><li>Three bedrooms</li></ul> by the marsh</article></section></main></body>'), [['412-heron-way', 'a', 'run', '412 Heron Way by the marsh']]);
  // A listing page is read run by run like any page (D-021: no whole-body block).
  assert.deepEqual(units('<html><head><meta name="re-page-kind" content="listing"></head><body><main><h1 id="h">88 Pelican Court</h1><p>Sold</p></main></body></html>', '/listings/88-pelican-ct/'), [['88-pelican-ct', 'h', 'run', '88 Pelican Court']]);
});

test('run units: one per run naming a listing outside the cards, or naming another listing inside a card (rewrites review round 3, C8)', () => {
  const bio = '<p>Maren has sold more than 200 homes in Port Alder since 2012.</p>';
  // A bio section, article or paragraph beside the mention is never in its unit.
  assert.deepEqual(units(`<body><main><section><h2>About Maren</h2>${bio}</section><section><h2>Featured home</h2><p id="c">412 Heron Way: Active.</p></section></main></body>`), [['412-heron-way', 'c', 'run', '412 Heron Way: Active.']]);
  assert.deepEqual(units(`<body><main>${bio}<ul class="grid"><li><h3 id="h">412 Heron Way</h3><p>Active.</p></li></ul></main></body>`), [['412-heron-way', 'h', 'run', '412 Heron Way']]);
  // Two listings in one run give one unit each, with the same narrow reading; two plain-div cards one each.
  assert.deepEqual(units('<body><p id="p">412 Heron Way and 88 Pelican Ct.</p></body>').map((u) => u.slice(0, 3)), [['412-heron-way', 'p', 'run'], ['88-pelican-ct', 'p', 'run']]);
  assert.deepEqual(units('<body><div><div><p id="a">412 Heron Way</p></div><div><p id="b">88 Pelican Court</p><p>Sold</p></div></div></body>').map((u) => u.slice(0, 3)), [['412-heron-way', 'a', 'run'], ['88-pelican-ct', 'b', 'run']]);
  // Inside a card: the card's own listing is the card's; another content listing named there is its own run.
  assert.deepEqual(units('<body><ul data-re-listing-group><li id="c" data-re-listing="88-pelican-ct"><h3>88 Pelican Court</h3><p id="x">Next door: 412 Heron Way — Sold</p></li></ul></body>'), [
    ['88-pelican-ct', 'c', 'markup', '88 Pelican Court Next door: 412 Heron Way — Sold'],
    ['412-heron-way', 'x', 'run', 'Next door: 412 Heron Way — Sold'],
  ]);
  // An inline card in a run: the run's unmarked text leaves the card out.
  assert.deepEqual(units('<body><p id="p">See <span id="s" data-re-listing="412-heron-way">412 Heron Way</span> and 88 Pelican Court.</p></body>'), [
    ['412-heron-way', 's', 'markup', '412 Heron Way'],
    ['88-pelican-ct', 'p', 'run', 'See and 88 Pelican Court.'],
  ]);
  // Role marks in the run go with the run unit; a hidden run is no unit.
  const page = pageFromHtml('<body><p id="p">88 Pelican Court. <span data-re-sold-role>Represented the buyer.</span></p><p hidden>412 Heron Way</p></body>');
  assert.deepEqual(listingBlocks(page, HARBOR).map((u) => [u.listingId, idOf(u.element), u.roleMarks.length]), [['88-pelican-ct', 'p', 1]]);
});

// ---- marked cases --------------------------------------------------------------------------------------

const ACTIVE_CARD = '<li data-re-listing="412-heron-way"><h3>412 Heron Way</h3><p>A raised cottage two streets from the marsh.</p></li>';
const CLOSED_CARD = '<li data-re-listing="88-pelican-ct"><h3>88 Pelican Court</h3><p>Two bedrooms. Maren Okafor represented the buyer.</p></li>';
const soldGroup = (cards, heading = 'Recently sold') => `<section data-re-listing-group><h2>${heading}</h2><ul>${cards}</ul></section>`;

for (const [vlabel, variant] of [['as built', asBuilt], ['container div in main', container], ['container and row divs in main', containerRow]]) {
  test(`marked: a group "Recently sold" heading over an active card is NAR-12-7; over a closed card with its role it passes (${vlabel})`, async () => {
    const active = await checkVariant('tx-good', 'harbor-solo-tx', variant, beforeH1(soldGroup(ACTIVE_CARD)));
    assert.deepEqual([active.exit, active.rules], [1, ['NAR-12-7']]);
    assert.deepEqual(familyFindings(active).map((f) => [f.evidence.problem, f.evidence.status, f.evidence.reading, f.evidence.block]), [['status-not-closed', 'active', 'marked', 'markup']]);
    const closed = await checkVariant('tx-good', 'harbor-solo-tx', variant, beforeH1(soldGroup(CLOSED_CARD)));
    assert.deepEqual([closed.exit, closed.rules], [0, []]);
  });
}

const BIO = '<p>Maren has sold more than 200 homes in Port Alder since 2012.</p>';
const BIO_AND_GROUP = `<section><h2>About Maren</h2>${BIO}</section><section data-re-listing-group><h2>Featured home</h2><ul>${ACTIVE_CARD}</ul></section>`;
for (const [label, variant] of [...VARIANTS, ['astro-island around the sections', (h) => h.replace(BIO_AND_GROUP, `<astro-island>${BIO_AND_GROUP}</astro-island>`)]]) {
  test(`marked: a bio "has sold 200 homes" outside the group of a marked active card gives nothing (${label})`, async () => {
    const r = await checkVariant('tx-good', 'harbor-solo-tx', variant, beforeH1(BIO_AND_GROUP));
    assert.deepEqual([r.exit, r.rules], [0, []]);
    assert.deepEqual(familyFindings(r), []);
  });
}

test('marked: the same bio beside an ungrouped marked active card is NAR-12-7-UNMARKED; its marked findings are unchanged', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1(`<section><h2>About Maren</h2>${BIO}</section><ul>${ACTIVE_CARD}</ul>`));
  assert.deepEqual([r.exit, r.rules], [1, ['NAR-12-7-UNMARKED']]);
  const [f] = familyFindings(r);
  assert.deepEqual([f.severity, f.evidence.listing, f.evidence.block, f.evidence.reading, f.evidence.sold_words, f.evidence.wide], ['confirm', '412-heron-way', 'markup', 'unmarked', ['sold'], { found: ['sold'] }]);
  assert.match(f.message, /outside every data-re-listing-group/);
  // A "Recently sold" heading over an ungrouped card (the c6 shape on a partly marked page): the twin, never a pass.
  const heading = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1(`<section><h2>Recently sold</h2><ul>${ACTIVE_CARD}</ul></section>`));
  assert.deepEqual([heading.exit, heading.rules], [1, ['NAR-12-7-UNMARKED']]);
  // A sold word in the ungrouped card itself stays the marked blocker, with no twin beside it.
  const own = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1(`<ul>${ACTIVE_CARD.replace('A raised', 'Sold! A raised')}</ul>`));
  assert.deepEqual([own.exit, own.rules], [1, ['NAR-12-7']]);
  // Text inside other marked cards is not read for it: a closed card's "Sold" beside an ungrouped active card.
  const other = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1(`<ul>${ACTIVE_CARD}${CLOSED_CARD.replace('Two bedrooms.', 'Sold.')}</ul>`));
  assert.deepEqual([other.exit, other.rules], [0, []]);
});

test('marked: a closed card under a "Sold" group heading needs no label of its own; without it, LISTING-STATUS-LABEL', async () => {
  const card = '<li data-re-listing="88-pelican-ct"><h3>88 Pelican Court</h3><p>Two bedrooms.</p><p data-re-sold-role>Maren Okafor represented the buyer.</p></li>';
  const ok = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1(soldGroup(card, 'Sold')));
  assert.deepEqual([ok.exit, ok.rules], [0, []]);
  const bad = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1(soldGroup(card, 'Our homes')));
  assert.deepEqual([bad.exit, bad.rules], [1, ['LISTING-STATUS-LABEL']]);
  assert.equal(familyFindings(bad)[0].evidence.reading, 'marked');
});

test('marked: "412 Heron Way — Sold" inside another listing\'s marked card, 412 being active, is NAR-12-7 (its own run)', async () => {
  const card = '<li data-re-listing="88-pelican-ct"><h3>88 Pelican Court</h3><p>Sold in August 2026. Maren Okafor represented the buyer.</p><p>Next door: 412 Heron Way — Sold</p></li>';
  const r = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1(soldGroup(card)));
  assert.deepEqual([r.exit, r.rules], [1, ['NAR-12-7']]);
  assert.deepEqual(familyFindings(r).map((f) => [f.evidence.listing, f.evidence.block, f.evidence.reading, f.evidence.problem, f.evidence.narrow]), [['412-heron-way', 'run', 'unmarked', 'status-not-closed', { found: ['sold'] }]]);
});

// ---- unmarked cases: the review probes -------------------------------------------------------------------

const PROBE = {
  c6a: '<h1>Homes</h1><section><h2>Recently sold</h2><div class="grid"><div class="card"><h3>412 Heron Way</h3><p>A raised cottage two streets from the marsh.</p></div><div class="card"><h3>88 Pelican Court</h3><p>Maren Okafor represented the buyer.</p></div></div></section>',
  c6b: '<div class="container"><h1>Recently sold</h1><div class="grid"><div class="card"><h2>412 Heron Way</h2><p>A raised cottage two streets from the marsh.</p></div></div><p>Maren Okafor helps families.</p></div>',
  c17: '<section><h2>Recently sold</h2><ul><li><h3>88 Pelican Court</h3><p>Sold in August 2026. Maren Okafor represented the buyer.</p></li><li><h3>412 Heron Way</h3><p>A raised cottage two streets from the marsh.</p></li></ul></section><h1>Homes</h1><p>Maren Okafor helps families.</p>',
  j_c2: '<h1>Homes</h1><h2>412 Heron Way</h2><p class="badge">Sold</p><p>A raised cottage two streets from the marsh.</p>',
  c8b: `<h1>Homes in Port Alder</h1><div><section><h2>About Maren</h2>${BIO}</section><section><h2>Featured home</h2><p>412 Heron Way: three bedrooms by the marsh. Active.</p></section></div>`,
  r4_l1: `<h1>Homes in Port Alder</h1><div><section><h2>About Maren</h2>${BIO}</section><div class="featured"><h2>Featured home</h2><p>412 Heron Way: three bedrooms by the marsh. Active.</p></div></div>`,
  r4_l2: '<h1>Homes in Port Alder</h1><section><header><h2>Featured home</h2><p>Picked by Maren, who has sold more than 200 homes in Port Alder.</p></header><article><h3>412 Heron Way</h3><p>Three bedrooms by the marsh. Active.</p></article></section>',
  r4_l3: `<h1>Homes in Port Alder</h1><div><section><h2>About Maren</h2>${BIO}</section><a class="card" href="/412/"><article><h3>412 Heron Way</h3><p>Three bedrooms by the marsh. Active.</p></article></a></div>`,
  r4_l4: `<h1>Homes in Port Alder</h1><div class="home"><astro-island><section><h2>About Maren</h2>${BIO}</section><section><h2>Featured home</h2><p>412 Heron Way: three bedrooms by the marsh. Active.</p></section></astro-island></div>`,
  r4_l5: `<h1>Homes in Port Alder</h1><div class="home"><home-sections><section><h2>About Maren</h2>${BIO}</section><article><h2>Featured home</h2><p>412 Heron Way: three bedrooms by the marsh. Active.</p></article></home-sections></div>`,
};
const IDENTITY_LINE = '<p data-re-identity="line"><span data-re-identity="licensee">Maren Okafor</span>, <span data-re-identity="license-type">sales agent</span> with <span data-re-identity="brokerage">Tidewater Lane Realty LLC</span>. Call <a data-re-contact="phone" href="tel:+14095550142">(409) 555-0142</a>.</p>';

for (const [name, want] of [
  // The sold-heading shapes: the sold word is not in 412's run, so the forbidden neighbour holds on the page only.
  // c6a and c17 also name harbor's closed 88 Pelican Court in a heading run of its own: its status label and role
  // (the conditional requirement: "shown as sold" taken from the page, the role from the run) are twins too.
  ['c6a', ['LISTING-SOLD-ROLE-UNMARKED', 'LISTING-STATUS-LABEL-UNMARKED', 'NAR-12-7-UNMARKED']],
  ['c6b', ['NAR-12-7-UNMARKED']],
  ['c17', ['LISTING-SOLD-ROLE-UNMARKED', 'LISTING-STATUS-LABEL-UNMARKED', 'NAR-12-7-UNMARKED']],
  ['j_c2', ['NAR-12-7-UNMARKED']],
  // The bio shapes: the bio's "sold" is elsewhere on the page, never NAR-12-7 itself.
  ['c8b', ['NAR-12-7-UNMARKED']],
  ['r4_l1', ['NAR-12-7-UNMARKED']],
  ['r4_l2', ['NAR-12-7-UNMARKED']],
  ['r4_l3', ['NAR-12-7-UNMARKED']],
  ['r4_l4', ['NAR-12-7-UNMARKED']],
  ['r4_l5', ['NAR-12-7-UNMARKED']],
]) {
  test(`unmarked probe ${name}: ${want.join(', ')}`, async () => {
    const r = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, intoMain(`${PROBE[name]}${IDENTITY_LINE}`));
    assert.equal(r.exit, 1);
    assert.deepEqual(familyRules(r), want);
    assert.deepEqual(r.rules, want, 'no other open finding');
    assert.ok(familyFindings(r).every((f) => f.severity === 'confirm' && f.evidence.reading === 'unmarked' && f.evidence.block === 'run'));
    const heron = familyFindings(r).find((f) => f.evidence.listing === '412-heron-way');
    assert.deepEqual([heron.evidence.narrow, heron.evidence.wide], [{}, { found: ['sold'] }]);
  });
}

test('unmarked probe c8a (no main, a bio section beside an active listing section in div.content): NAR-12-7-UNMARKED, not NAR-12-7', async () => {
  const body = `<header><a href="/">Maren Okafor, Port Alder Homes</a></header><div class="content"><h1>Homes in Port Alder</h1><section><h2>About Maren</h2>${BIO}</section><section><h2>Featured home</h2><p>412 Heron Way: three bedrooms by the marsh. Active.</p></section>${IDENTITY_LINE}</div>`;
  const r = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, { 'index.html': (h) => h.replace(/<body>[\s\S]*<footer>/, `<body>\n${body}\n<footer>`) });
  assert.deepEqual([r.exit, r.rules], [1, ['NAR-12-7-UNMARKED']]);
});

test('unmarked: "412 Heron Way — Sold" in one run for an active listing is NAR-12-7', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1('<p>412 Heron Way — Sold</p>'));
  assert.deepEqual([r.exit, r.rules], [1, ['NAR-12-7']]);
  assert.deepEqual(familyFindings(r).map((f) => [f.severity, f.evidence.reading, f.evidence.narrow, f.evidence.wide]), [['blocker', 'unmarked', { found: ['sold'] }, { found: ['sold'] }]]);
  assert.match(familyFindings(r)[0].message, /both the run naming it and the whole page show the problem/);
});

test('unmarked: a closed listing named with no status label anywhere on the page is LISTING-STATUS-LABEL', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1('<p>88 Pelican Court: two bedrooms by the water.</p>'));
  assert.deepEqual([r.exit, r.rules], [1, ['LISTING-STATUS-LABEL']]);
  assert.deepEqual(familyFindings(r).map((f) => [f.evidence.listing, f.evidence.narrow, f.evidence.wide]), [['88-pelican-ct', { missing: ['status-label'] }, { missing: ['status-label'] }]]);
});

test('unmarked: a closed listing\'s run with no sold word under a "Sold" heading elsewhere, its role in another run, is LISTING-SOLD-ROLE-UNMARKED', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1('<section><h2>Sold</h2><p>88 Pelican Court: two bedrooms by the water.</p><p>Maren Okafor represented the buyer.</p></section>'));
  assert.deepEqual([r.exit, r.rules], [1, ['LISTING-SOLD-ROLE-UNMARKED', 'LISTING-STATUS-LABEL-UNMARKED']]);
  const role = familyFindings(r).find((f) => f.rule === 'LISTING-SOLD-ROLE-UNMARKED');
  assert.deepEqual([role.evidence.problem, role.evidence.narrow, role.evidence.wide], ['no-role', {}, {}]);
  assert.match(role.message, /read as the page showing the sale and the run naming it/);
  // The role statement in the run naming the listing, under the same heading: the label is still only elsewhere.
  const inRun = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1('<section><h2>Sold</h2><p>88 Pelican Court: Maren Okafor represented the buyer.</p></section>'));
  assert.deepEqual([inRun.exit, inRun.rules], [1, ['LISTING-STATUS-LABEL-UNMARKED']]);
  // Everything in the run: a pass.
  const all = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1('<p>88 Pelican Court: sold in August 2026; Maren Okafor represented the buyer.</p>'));
  assert.deepEqual([all.exit, all.rules], [0, []]);
});

test('the C16 grid with "Sold" on the closed card only: unmarked, the heading-only runs are twins; marked, it passes', async () => {
  const grid = (g, a, b) => `<section${g}><h2>Our homes</h2><ul>
<li${a}><h3>412 Heron Way</h3><p>A raised cottage two streets from the marsh.</p></li>
<li${b}><h3>88 Pelican Court</h3><p class="badge">Sold</p><p>Sold in August 2026. Maren Okafor represented the buyer.</p></li>
</ul></section>`;
  const unmarked = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1(grid('', '', '')));
  assert.deepEqual([unmarked.exit, familyRules(unmarked)], [1, ['LISTING-SOLD-ROLE-UNMARKED', 'LISTING-STATUS-LABEL-UNMARKED', 'NAR-12-7-UNMARKED']]);
  const marked = await checkVariant('tx-good', 'harbor-solo-tx', asBuilt, beforeH1(grid(' data-re-listing-group', ' data-re-listing="412-heron-way"', ' data-re-listing="88-pelican-ct"')));
  assert.deepEqual([marked.exit, marked.rules], [0, []]);
});

// ---- the C6 probes on fixture variants ----------------------------------------------------------------

for (const [label, variant] of VARIANTS) {
  test(`a "Sold" nav link and "New: 412 Heron Way." (${label}): NAR-12-7-UNMARKED unmarked, nothing marked; "Sold: 412 Heron Way." is NAR-12-7`, async () => {
    const edit = (para) => ({
      'index.html': (h) => h.replace('<nav><a href="/contact/">Contact</a></nav>', '<nav><a href="/contact/">Contact</a> <a href="/sold/">Sold</a></nav>')
        .replace('<h1>', `${para}\n<h1>`),
    });
    const unmarked = await checkVariant('tx-good', 'harbor-solo-tx', variant, edit('<p>New: 412 Heron Way.</p>'));
    assert.deepEqual([unmarked.exit, unmarked.rules], [1, ['NAR-12-7-UNMARKED']]);
    const marked = await checkVariant('tx-good', 'harbor-solo-tx', variant, edit('<div data-re-listing-group><p data-re-listing="412-heron-way">New: 412 Heron Way.</p></div>'));
    assert.deepEqual([marked.exit, marked.rules], [0, []]);
    const sold = await checkVariant('tx-good', 'harbor-solo-tx', variant, edit('<p>Sold: 412 Heron Way.</p>'));
    assert.deepEqual(familyFindings(sold).map((f) => [f.rule, f.evidence.problem, f.evidence.status]), [['NAR-12-7', 'status-not-closed', 'active']]);
  });
}
