// Listing-block scope cases (the compliance.listings family; Step 7.5 rewrites them to read listing marks and groups).
// Moved verbatim from compliance-page-wide.test.js (Phase 2 Step 7.2; plan/phase2/stage7.md, A30) with its
// review-round notes, so the Wave B step that rewrites this family owns the file. Original header:
// Phase 2 review round 1, fix C6: page-wideness is structural, not by tag name alone. A root wrapper around the
// whole page (`<div class="page">`, `<div id="app">` ...) or a page with no <main> must not turn "same block"
// into "same page": the Reg Z trigger still needs its disclosures in its own section, a nav "Sold" link is not a
// sold claim for a listing named in the content, a brokerage name far from a contact point is not next to it,
// and an altered image's label or original link elsewhere on the page is not next to it
// (docs/contracts/compliance-markup.md § Adjacency and block scope).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageFromHtml, lineText } from '../src/checks/compliance/markup.js';
import { listingBlocks, siteListings } from '../src/checks/compliance/listings.js';
import {
  checkVariant, VARIANTS, container, containerRow,
} from './helpers/scope-variants.js';

test('listing blocks grow through grouping blocks, below a page-wide wrapper and short of another listing (review round 2, C4)', () => {
  const { listings } = siteListings({ entries: new Map([['listings', [
    { id: '412-heron-way', data: { status: 'active', client_role: 'listing', address: { street: '412 Heron Way' } } },
  ]]]) });
  const units = (html) => listingBlocks(pageFromHtml(html, { urlPath: '/' }), listings).map((u) => u.element.attrs?.find((a) => a.name === 'id')?.value ?? u.element.tagName);
  assert.deepEqual(units('<body><div id="page"><header><nav><a href="/sold/">Sold</a></nav></header><div id="content"><p id="p">New: 412 Heron Way.</p></div><footer>f</footer></div></body>'), ['content']);
  assert.deepEqual(units('<body><div id="page"><p id="p">New: 412 Heron Way.</p><p>Sold homes nearby.</p></div></body>'), ['p']);
  assert.deepEqual(units('<body><main><section id="s"><h2>Sold</h2><ul><li id="li"><p>412 Heron Way</p></li></ul></section></main></body>'), ['s']);
  assert.deepEqual(units('<body><main><p>Homes</p><div id="card"><figure><img alt="Cottage"><figcaption>412 Heron Way</figcaption></figure><p>Sold</p></div></main></body>'), ['card']);
  assert.deepEqual(units('<body><main><section id="s"><h2>Sold</h2><article><h3>412 Heron Way</h3></article></section><p>More</p></main></body>'), ['s']);
  // A lone section in main is not a wrapper, so the listing block takes it in; main itself stops growth.
  assert.deepEqual(units('<body><main><div class="container"><section id="s"><h2>Sold</h2><ul><li><p>412 Heron Way</p></li></ul></section></div></main></body>'), ['s']);
});

test('listing blocks stop at the card: past an li, dd, article, section or aside only an item or a heading block is taken in (review round 3, C8)', () => {
  const { listings } = siteListings({ entries: new Map([['listings', [
    { id: '412-heron-way', data: { status: 'active', client_role: 'listing', address: { street: '412 Heron Way' } } },
    { id: '88-pelican-ct', data: { status: 'closed', client_role: 'buyer', address: { street: '88 Pelican Court' } } },
  ]]]) });
  const units = (html) => listingBlocks(pageFromHtml(html, { urlPath: '/' }), listings).map((u) => u.element.attrs?.find((a) => a.name === 'id')?.value ?? u.element.tagName);
  const bio = '<p>Maren has sold more than 200 homes in Port Alder since 2012.</p>';
  // A bio section, article or paragraph beside the card stays out of the card's block.
  assert.deepEqual(units(`<body><main><p>Homes</p><div><section><h2>About Maren</h2>${bio}</section><section id="c"><h2>Featured home</h2><p>412 Heron Way: Active.</p></section></div></main></body>`), ['c']);
  assert.deepEqual(units(`<body><main><p>Homes</p><div><article><h2>About Maren</h2>${bio}</article><article id="c"><h2>Featured home</h2><p>412 Heron Way: Active.</p></article></div></main></body>`), ['c']);
  assert.deepEqual(units(`<body><main><p>Homes</p><div>${bio}<ul id="u" class="grid"><li><h3>412 Heron Way</h3><p>Active.</p></li></ul></div></main></body>`), ['u']);
  // An li around an article and a badge is one card; a header beside the card is a heading.
  assert.deepEqual(units('<body><main><p>Homes</p><ul><li id="i"><article><h3>412 Heron Way</h3></article><p>Sold</p></li><li>Other</li></ul></main></body>'), ['i']);
  assert.deepEqual(units('<body><main><p>Homes</p><div id="d"><header><h2>Sold</h2></header><aside><p>412 Heron Way</p></aside></div></main></body>'), ['d']);
  // Before the first card boundary growth is unchanged (figure, generic divs); two plain-div cards in one grid
  // keep one block each, short of another listing.
  assert.deepEqual(units('<body><main><p>Homes</p><div id="g"><div id="a"><p>412 Heron Way</p></div><div id="b"><p>88 Pelican Court</p></div></div></main></body>'), ['a', 'b']);
  // A two-listing ul grid gives each listing its own li (review round 3, C16).
  assert.deepEqual(units('<body><main><section><h2>Our homes</h2><ul><li id="a"><h3>412 Heron Way</h3></li><li id="b"><h3>88 Pelican Court</h3><p class="badge">Sold</p></li></ul></section></main></body>'), ['a', 'b']);
});

// ---- review round 2, C4: a "Recently sold" section or a card's badge is part of the listing block ----------

const NEW_LISTING = '<h1>';
for (const [label, html] of [
  ['section heading over a ul card', '<section><h2>Recently sold</h2><ul><li><p>412 Heron Way</p><p>A raised cottage two streets from the marsh.</p></li></ul></section>'],
  ['figure card with a badge', '<div class="card"><figure><img alt="Cottage"><figcaption>412 Heron Way</figcaption></figure><p class="badge">Sold</p></div>'],
  ['section heading over an article', '<section><h2>Recently sold</h2><article><h3>412 Heron Way</h3><p>A raised cottage two streets from the marsh.</p></article></section>'],
]) {
  for (const [vlabel, variant] of [['as built', (h) => h], ['container div in main', container], ['container and row divs in main', containerRow]]) {
    test(`tx-good with an active listing shown as sold (${label}, ${vlabel}): NAR-12-7`, async () => {
      const r = await checkVariant('tx-good', 'harbor-solo-tx', variant, { 'index.html': (h) => h.replace(NEW_LISTING, `${html}\n${NEW_LISTING}`) });
      assert.deepEqual([r.exit, r.rules], [1, ['NAR-12-7']]);
      assert.deepEqual(r.report.findings.filter((f) => f.rule === 'NAR-12-7').map((f) => [f.evidence.problem, f.evidence.status]), [['status-not-closed', 'active']]);
    });
  }
}

test('tx-good with a two-listing card grid and "Sold" on the closed card only: no NAR-12-7, one block per li (review round 3, C16)', async () => {
  const grid = `<section><h2>Our homes</h2><ul>
<li><h3>412 Heron Way</h3><p>A raised cottage two streets from the marsh.</p></li>
<li><h3>88 Pelican Court</h3><p class="badge">Sold</p><p>Sold in August 2026. Maren Okafor represented the buyer.</p></li>
</ul></section>`;
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, { 'index.html': (h) => h.replace(NEW_LISTING, `${grid}\n${NEW_LISTING}`) });
  assert.deepEqual(r.report.findings.filter((f) => ['NAR-12-7', 'LISTING-SOLD-ROLE', 'LISTING-STATUS-LABEL'].includes(f.rule)), []);
  assert.deepEqual([r.exit, r.rules], [0, []]);
  const { listings } = siteListings({ entries: new Map([['listings', [
    { id: '412-heron-way', data: { status: 'active', client_role: 'listing', address: { street: '412 Heron Way' } } },
    { id: '88-pelican-ct', data: { status: 'closed', client_role: 'buyer', address: { street: '88 Pelican Court' } } },
  ]]]) });
  const blocks = listingBlocks(pageFromHtml(`<body><main>${grid}<h1>Homes</h1></main></body>`, { urlPath: '/' }), listings);
  assert.deepEqual(blocks.map((u) => [u.listingId, u.element.tagName, lineText(u.element).slice(0, 16)]), [['412-heron-way', 'li', '412 Heron Way A '], ['88-pelican-ct', 'li', '88 Pelican Court']]);
});

// ---- review round 3, C8: a bio's "sold" beside a card is not read into the card's listing block -----------

const BIO = '<p>Maren has sold more than 200 homes in Port Alder since 2012.</p>';
for (const [label, html] of [
  ['c8b: two sections', `<div><section><h2>About Maren</h2>${BIO}</section><section><h2>Featured home</h2><p>412 Heron Way: three bedrooms by the marsh. Active.</p></section></div>`],
  ['j_c8_article: two articles', `<div><article><h2>About Maren</h2>${BIO}</article><article><h2>Featured home</h2><p>412 Heron Way: three bedrooms by the marsh. Active.</p></article></div>`],
  ['j_c8_li: a bio paragraph over a one-card grid', `<div>${BIO}<ul class="grid"><li><h3>412 Heron Way</h3><p>Three bedrooms by the marsh. Active.</p></li></ul></div>`],
]) {
  test(`tx-good with an agent bio beside an active listing card (${label}): no NAR-12-7`, async () => {
    const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, { 'index.html': (h) => h.replace(NEW_LISTING, `${html}\n${NEW_LISTING}`) });
    assert.deepEqual(r.report.findings.filter((f) => f.rule === 'NAR-12-7'), []);
    assert.deepEqual([r.exit, r.rules], [0, []]);
  });
}

test('tx-good with no main, a bio section beside an active listing section in div.content (c8a): no NAR-12-7', async () => {
  const body = `<header><a href="/">Maren Okafor, Port Alder Homes</a></header><div class="content"><h1>Homes in Port Alder</h1><section><h2>About Maren</h2>${BIO}</section><section><h2>Featured home</h2><p>412 Heron Way: three bedrooms by the marsh. Active.</p></section><p data-re-identity="line"><span data-re-identity="licensee">Maren Okafor</span>, <span data-re-identity="license-type">sales agent</span> with <span data-re-identity="brokerage">Tidewater Lane Realty LLC</span>. Call <a data-re-contact="phone" href="tel:+14095550142">(409) 555-0142</a>.</p></div>`;
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, {
    'index.html': (h) => h.replace(/<body>[\s\S]*<footer>/, `<body>\n${body}\n<footer>`),
  });
  assert.deepEqual(r.report.findings.filter((f) => f.rule === 'NAR-12-7'), []);
  assert.deepEqual([r.exit, r.rules], [0, []]);
});

test('tx-good with a container holding a bio and an active div card (j_fp_cont_divcard): no NAR-12-7', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, {
    'index.html': (h) => h.replace(/<main>[\s\S]*<\/main>/, `<main><div class="container"><h1>Homes in Port Alder</h1>${BIO}<div class="card"><h2>412 Heron Way</h2><p>Three bedrooms by the marsh. Active.</p></div></div></main>`),
  });
  assert.deepEqual([r.exit, r.rules], [0, []]);
});

// ---- the C6 probes on fixture variants ----------------------------------------------------------------

for (const [label, variant] of VARIANTS) {
  test(`tx-good with a "Sold" nav link and "New: 412 Heron Way." (${label}): no NAR-12-7; a real sold claim still is`, async () => {
    const edit = (para) => ({
      'index.html': (h) => h.replace('<nav><a href="/contact/">Contact</a></nav>', '<nav><a href="/contact/">Contact</a> <a href="/sold/">Sold</a></nav>')
        .replace('<h1>', `<p>${para}</p>\n<h1>`),
    });
    const ok = await checkVariant('tx-good', 'harbor-solo-tx', variant, edit('New: 412 Heron Way.'));
    assert.deepEqual(ok.report.findings.filter((f) => f.rule === 'NAR-12-7'), []);
    assert.deepEqual([ok.exit, ok.rules], [0, []]);
    const sold = await checkVariant('tx-good', 'harbor-solo-tx', variant, edit('Sold: 412 Heron Way.'));
    assert.deepEqual(sold.report.findings.filter((f) => f.rule === 'NAR-12-7').map((f) => [f.evidence.problem, f.evidence.status]), [['status-not-closed', 'active']]);
  });
}
