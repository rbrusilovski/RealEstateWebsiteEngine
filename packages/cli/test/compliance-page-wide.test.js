// Phase 2 review round 1, fix C6: page-wideness is structural, not by tag name alone. A root wrapper around the
// whole page (`<div class="page">`, `<div id="app">` ...) or a page with no <main> must not turn "same block"
// into "same page": the Reg Z trigger still needs its disclosures in its own section, a nav "Sold" link is not a
// sold claim for a listing named in the content, a brokerage name far from a contact point is not next to it,
// and an altered image's label or original link elsewhere on the page is not next to it
// (docs/contracts/compliance-markup.md § Adjacency and block scope).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/main.js';
import {
  pageFromHtml, isPageWide, adjacent, nearestGroupingBlock, scopeBlock, blocksBelowPage, elements, lineText, GROUPING_BLOCKS,
} from '../src/checks/compliance/markup.js';
import { adScope, textRuns } from '../src/checks/compliance/reg-z.js';
import { listingBlocks, siteListings } from '../src/checks/compliance/listings.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const byId = (page, id) => [...elements(page.tree())].find((e) => e.attrs?.some((a) => a.name === 'id' && a.value === id));
const openRules = (report) => [...new Set(report.findings
  .filter((f) => f.status === 'open' && (f.severity === 'blocker' || f.severity === 'confirm')).map((f) => f.rule))].sort();

// ---- page variants ------------------------------------------------------------------------------------

/** Wrap everything inside <body> in one `<div class="page">`, as a framework's root element does. */
const wrap = (html) => html.replace(/<body>([\s\S]*)<\/body>/, '<body>\n<div class="page">$1</div>\n</body>');
/** Replace <main> with a plain div (a page with no main landmark). */
const noMain = (html) => html.replace(/<main>/g, '<div class="content">').replace(/<\/main>/g, '</div>');
/** Wrap the content of <main> in `<div class="container">` (Tailwind, Bootstrap), or in a container and a row. */
const container = (html) => html.replace(/<main>/g, '<main>\n<div class="container">').replace(/<\/main>/g, '</div>\n</main>');
const containerRow = (html) => html.replace(/<main>/g, '<main>\n<div class="container"><div class="row">').replace(/<\/main>/g, '</div></div>\n</main>');
/** Put a body-level skip link or cookie bar before the page (review round 2, C12). */
const skipLink = (html) => html.replace('<body>', '<body>\n<a href="#content">Skip to content</a>');
const cookieBar = (html) => html.replace('<body>', '<body>\n<div class="cookie-bar"><p>This site uses cookies to remember your choices.</p><button>OK</button></div>');
/** Turn main, header, footer and nav into divs inside one `<div class="page">` (a layout with no landmarks). */
const noLandmarks = (html) => wrap(html.replace(/<(main|header|footer|nav)>/g, '<div class="$1">').replace(/<\/(?:main|header|footer|nav)>/g, '</div>'));
const VARIANTS = [
  ['as built', (h) => h],
  ['wrapper div', wrap],
  ['no main', noMain],
  ['wrapper div and no main', (h) => wrap(noMain(h))],
  ['container div in main', container],
  ['container and row divs in main', containerRow],
  ['skip link', skipLink],
  ['cookie bar', cookieBar],
  ['skip link and no landmarks', (h) => skipLink(noLandmarks(h))],
  ['cookie bar and no landmarks', (h) => cookieBar(noLandmarks(h))],
];

/**
 * Copy a fixture's dist, edit pages (relative path -> fn(html)), apply a variant to every HTML page, and run
 * `check --site <site> --format json` in process.
 */
async function checkVariant(name, site, variant, edits = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-page-wide-'));
  try {
    fs.cpSync(fixture(`html/compliance/${name}/dist`), dir, { recursive: true });
    for (const [rel, edit] of Object.entries(edits)) {
      const file = path.join(dir, rel);
      fs.writeFileSync(file, edit(fs.readFileSync(file, 'utf8')));
    }
    for (const e of fs.readdirSync(dir, { recursive: true })) {
      const file = path.join(dir, e);
      if (file.endsWith('.html')) fs.writeFileSync(file, variant(fs.readFileSync(file, 'utf8')));
    }
    const r = await main(['check', dir, '--site', fixture(`clients/${site}`), '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, rules: openRules(report) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ---- helpers ------------------------------------------------------------------------------------------

test('isPageWide: html, body, main, role=main, their ancestors and whole-body wrappers', () => {
  const p = pageFromHtml(`<html><body><div id="app"><div id="page">
    <header id="head"><a href="/">Brand</a><nav id="nav"><a href="/sold/">Sold</a></nav></header>
    <div id="content"><section id="sec"><p id="p1">x</p></section><article id="art"><header id="ah">h</header><p>y</p></article></div>
    <footer id="foot"><nav id="fnav"><a href="/privacy/">Privacy</a></nav><p id="fp">z</p></footer>
  </div></div><script>var a = 1;</script></body></html>`);
  for (const id of ['app', 'page']) assert.equal(isPageWide(byId(p, id)), true, id);
  for (const id of ['head', 'nav', 'content', 'sec', 'p1', 'art', 'ah', 'foot', 'fnav', 'fp']) assert.equal(isPageWide(byId(p, id)), false, id);
  // A page landmark is not page-wide itself; a nav inside the page footer is not a page landmark. A nav in a
  // div beside other page content is not at the page's top, so it does not make that div page-wide (review
  // round 2, C7); as the root wrapper (its sibling is small) the div is page-wide.
  const lone = pageFromHtml('<body><div id="w"><nav id="n">Menu</nav><p>a</p></div><p>b</p></body>');
  assert.equal(isPageWide(byId(lone, 'w')), false);
  assert.equal(isPageWide(byId(lone, 'n')), false);
  const root = pageFromHtml('<body><div id="w"><nav id="n">Menu</nav><p>Homes along the marsh, street by street.</p></div><p>b</p></body>');
  assert.equal(isPageWide(byId(root, 'w')), true);
  assert.equal(isPageWide(byId(root, 'n')), false);
  const role = pageFromHtml('<body><div id="r" role="main"><div id="inner"><p>a</p></div></div><div id="side"><div id="m"><main>m</main></div></div><p>tail</p></body>');
  // The lone wrapper inside role=main holds its whole content (review round 2, C5).
  for (const [id, want] of [['r', true], ['inner', true], ['side', true], ['m', true]]) assert.equal(isPageWide(byId(role, id)), want, id);
  // A wrapper that holds the whole body content is page-wide even with no landmark; blank, hidden and script siblings do not count.
  const bare = pageFromHtml('<body><div id="a"><div id="b"><p id="c">one</p><p>two</p></div></div><div id="empty"> </div><div hidden>gone</div><script>x</script></body>');
  for (const [id, want] of [['a', true], ['b', true], ['c', false], ['empty', false]]) assert.equal(isPageWide(byId(bare, id)), want, id);
  const img = pageFromHtml('<body><div id="d"><p>text</p></div><img alt="A photo"></body>');
  assert.equal(isPageWide(byId(img, 'd')), false, 'alt text is content');
  assert.equal(isPageWide(null), false);
  assert.equal(isPageWide(p.tree()), false);
});

test('isPageWide: lone wrappers inside main, down every chain; a lone grouping block or landmark is not a wrapper (review round 2, C5)', () => {
  const p = pageFromHtml(`<body><header>Brand</header><main><div id="c"><div id="r"><p id="p1">a</p><p>b</p></div></div></main><footer>f</footer></body>`);
  for (const [id, want] of [['c', true], ['r', true], ['p1', false]]) assert.equal(isPageWide(byId(p, id)), want, id);
  const sec = pageFromHtml('<body><main><div id="c"><section id="s"><h2>Sold</h2><div id="in"><p>a</p></div></section></div></main></body>');
  for (const [id, want] of [['c', true], ['s', false], ['in', false]]) assert.equal(isPageWide(byId(sec, id)), want, id);
  const role = pageFromHtml('<body><div role="main"><div id="c"><p>a</p><p>b</p></div></div><p>tail</p></body>');
  assert.equal(isPageWide(byId(role, 'c')), true);
  const hidden = pageFromHtml('<body><main><div id="c"><p>a</p></div><div hidden>gone</div><script>x</script></main></body>');
  assert.equal(isPageWide(byId(hidden, 'c')), true, 'hidden and script siblings show nothing');
  const two = pageFromHtml('<body><main><div id="a"><p>a</p></div><div id="b"><p>b</p></div></main></body>');
  for (const id of ['a', 'b']) assert.equal(isPageWide(byId(two, id)), false, id);
  // Resolved once per page: a second call answers from the cache, the same as the first.
  assert.equal(isPageWide(byId(p, 'c')), true);
});

test('isPageWide: with no main, the wrapper below <body> may have small siblings and holds most of the body (review round 2, C12)', () => {
  const content = '<div id="h"><a href="/">Harbor Realty LLC</a></div><div id="c"><p>We help families buy and sell homes along the marsh, street by street, tide by tide.</p><p>Call 512-555-0100.</p></div><div id="f"><p>Harbor Realty LLC, 15 Front Street.</p></div>';
  const cases = [
    ['skip link', '<a href="#c">Skip to content</a>'],
    ['skip links in a div', '<div class="skip"><a href="#c">Skip to content</a> <a href="#f">Skip to footer</a></div>'],
    ['cookie bar', '<div id="cookie-notice"><p>This site uses cookies so that the forms remember what you typed in them, nothing more.</p><button>OK</button></div>'],
    ['dialog', '<div role="dialog" aria-label="Newsletter"><p>Get new listings by email every week from our whole team, with prices and photos.</p></div>'],
    ['alertdialog', '<div role="alertdialog"><p>Our office is closed on Friday for the holiday, and the phones are answered on Monday.</p></div>'],
    ['dialog element', '<dialog open><p>Get new listings by email every week from our whole team, with prices and photos.</p></dialog>'],
    ['small sibling', '<p>Open Sat.</p>'],
  ];
  for (const [label, sibling] of cases) {
    for (const html of [`<body>${sibling}<div id="page">${content}</div></body>`, `<body><div id="app"><div id="page">${content}</div>${sibling}</div></body>`]) {
      const p = pageFromHtml(html);
      assert.equal(isPageWide(byId(p, 'page')), true, `${label}: ${html}`);
      for (const id of ['h', 'c', 'f']) assert.equal(isPageWide(byId(p, id)), false, `${label} ${id}`);
    }
  }
  // An off-page skip link, a big sibling, or a landmark sibling stops the descent; so does a page with a main.
  const stops = [
    `<body><a href="/elsewhere/">A link to another page with a long label that is not small at all</a><div id="page">${content}</div></body>`,
    `<body><div id="page">${content}</div><div><p>${'A second column of text as long as the page itself. '.repeat(4)}</p></div></body>`,
    `<body><header>Brand</header><div id="page">${content}</div></body>`,
    `<body><a href="#c">Skip to content</a><div id="page">${content}</div><main>m</main></body>`,
  ];
  for (const html of stops) assert.equal(isPageWide(byId(pageFromHtml(html), 'page')), false, html);
  // The far brokerage name and the phone link in the content meet only at the wrapper, so they are not adjacent.
  const far = pageFromHtml(`<body><a href="#c">Skip to content</a><div class="page"><div><p id="tel"><a href="tel:5125550100">Call</a></p></div><div><p id="name">Harbor Realty LLC</p></div></div></body>`);
  assert.equal(adjacent(byId(far, 'tel'), byId(far, 'name')), false);
});

test('isPageWide: a header, footer or nav is a page landmark only under <body> or the root wrapper chain (review round 2, C7)', () => {
  // No main: a card's own header and a testimonial's footer do not make the card (or the content) page-wide.
  const p = pageFromHtml(`<body><div id="content"><div id="card"><header><h2>Financing example</h2></header><p>a</p><p>b</p></div>
    <div id="quote-card"><blockquote><p>They found us a house.</p><footer>— Jo</footer></blockquote><p>c</p></div>
    <ul id="list"><li><header>h</header><p>d</p></li></ul><figure id="fig"><img alt="x"><figcaption><nav>n</nav></figcaption></figure>
    <form id="form"><header>Write to us</header><textarea></textarea></form></div><p>${'Long text outside the content. '.repeat(5)}</p></body>`);
  for (const id of ['content', 'card', 'quote-card', 'list', 'fig', 'form']) assert.equal(isPageWide(byId(p, id)), false, id);
  // At the page's top (under <body> or a root wrapper) a landmark bounds the content but is not page-wide itself.
  const top = pageFromHtml('<body><a href="#c">Skip to content</a><div id="page"><header id="h">Brand <nav id="n">Menu</nav></header><div id="mid"><p>Our homes along the marsh, street by street.</p></div><footer id="f">f</footer></div></body>');
  assert.equal(isPageWide(byId(top, 'page')), true);
  for (const id of ['h', 'n', 'mid', 'f']) assert.equal(isPageWide(byId(top, id)), false, id);
});

test('adjacent: a root wrapper is page-wide, so things on either side of it are not adjacent', () => {
  const p = pageFromHtml(`<body><div class="page">
    <header id="head"><span id="brand">Harbor Realty LLC</span> <a id="tel1" href="tel:5125550100">Call</a></header>
    <div class="content"><p><a id="tel2" href="tel:5125550101">Call</a></p><p id="far">Harbor Realty LLC</p></div>
    <footer><p id="foot">Harbor Realty LLC</p></footer>
  </div></body>`);
  const el = (id) => byId(p, id);
  assert.equal(adjacent(el('brand'), el('tel1')), true, 'inside the page header');
  assert.equal(adjacent(el('foot'), el('tel2')), false, 'footer and content meet only at the wrapper');
  assert.equal(adjacent(el('brand'), el('tel2')), false, 'header and content meet only at the wrapper');
  // Without a <main>, the content div is narrower than the page (contract § Adjacency): its parts are adjacent.
  assert.equal(adjacent(el('far'), el('tel2')), true);
});

test('adScope: the nearest grouping block narrower than the page, then the nearest container, never a root wrapper', () => {
  const p = pageFromHtml(`<body><div class="page"><header>Brand<nav>Menu</nav></header><div id="content">
    <section id="sec"><div id="row"><p id="pay">A payment of $1,850 a month.</p></div><div><p>terms</p></div></section>
    <div id="box"><div id="inner"><p id="box-p">A payment of $1,850.</p></div><p>APR</p></div>
    <ul id="list"><li id="li"><p id="li-p">5% down</p></li></ul>
    <p id="lone">A payment of $1,850.</p>
  </div><footer>f</footer></div></body>`);
  const el = (id) => byId(p, id);
  assert.equal(adScope(el('pay')), el('sec'), 'the section, not the row div inside it');
  assert.equal(adScope(el('box-p')), el('inner'), 'no grouping block: the nearest container');
  assert.equal(adScope(el('li-p')), el('list'), 'a list item stands for its list (review round 1, boss addition)');
  assert.equal(adScope(el('lone')), el('content'), 'no grouping block or nearer container: the content div');
  assert.equal(nearestGroupingBlock(el('pay')), el('sec'));
  assert.equal(nearestGroupingBlock(el('lone')), null);
  assert.ok(GROUPING_BLOCKS.has('section') && GROUPING_BLOCKS.has('li') && !GROUPING_BLOCKS.has('div'));
  const wrapped = pageFromHtml('<body><div class="page"><p id="a">A payment of $1,850.</p><p>APR</p></div></body>');
  assert.equal(scopeBlock(byId(wrapped, 'a')), byId(wrapped, 'a'), 'the whole-body wrapper is never the scope');
  assert.equal(blocksBelowPage(byId(wrapped, 'a')).length, 1);
  const wideList = pageFromHtml('<body><ul><li id="wl">A payment of $1,850.</li><li>APR</li></ul></body>');
  assert.equal(scopeBlock(byId(wideList, 'wl')), byId(wideList, 'wl'), 'a list that holds the whole body is page-wide: the item stays its own scope');
  const dl = pageFromHtml('<body><main><p>Terms</p><dl id="dl"><div><dt id="dt">Payment</dt><dd id="dd">$1,850</dd></div></dl></main></body>');
  assert.equal(scopeBlock(byId(dl, 'dd')), byId(dl, 'dl'), 'through a div inside a dl');
  assert.equal(scopeBlock(byId(dl, 'dt')), byId(dl, 'dl'));
  const direct = pageFromHtml('<body><div class="page">A payment of $1,850.<p>APR</p></div></body>');
  assert.equal(adScope(textRuns(direct)[0].block), null, 'text directly in a page-wide wrapper is its own scope');
});

test('scopeBlock: a line item stands for its list; a card item (heading, figure, img with alt text, article, two blocks) is its own scope (review round 2, C6; round 3, C9)', () => {
  const items = {
    inline: '<li id="x">Payment of <b>$1,850</b> a month</li>',
    'single p': '<li id="x"><p>Payment of $1,850 a month</p></li>',
    heading: '<li id="x"><h3>14 Heron Way</h3>Payment of $1,850 a month</li>',
    figure: '<li id="x"><figure><img alt="Cottage"></figure><p>Payment of $1,850 a month</p></li>',
    img: '<li id="x"><img alt="Cottage"> Payment of $1,850 a month</li>',
    article: '<li id="x"><article><p>Payment of $1,850 a month</p></article></li>',
    'two blocks': '<li id="x"><p>14 Heron Way</p><p>Payment of $1,850 a month</p></li>',
    'one div': '<li id="x"><div>Payment of $1,850 a month</div></li>',
    'label span and one div': '<li id="x"><span>Term</span><div>Payment of $1,850 a month</div></li>',
    'one div of blocks': '<li id="x"><div><p>14 Heron Way</p><p>Payment of $1,850 a month</p></div></li>',
    'decorative img': '<li id="x"><img src="/check.svg" alt=""> Payment of $1,850 a month</li>',
    'presentation img': '<li id="x"><img src="/check.svg" alt="Check" role="presentation"> Payment of $1,850 a month</li>',
    'aria-hidden img': '<li id="x"><img src="/check.svg" alt="Check" aria-hidden="true"> Payment of $1,850 a month</li>',
    'img without alt': '<li id="x"><img src="/check.svg"> Payment of $1,850 a month</li>',
  };
  const want = {
    inline: 'list', 'single p': 'list', heading: 'x', figure: 'x', img: 'x', article: 'art', 'two blocks': 'x', 'one div': 'list',
    'label span and one div': 'list', 'one div of blocks': 'x', 'decorative img': 'list', 'presentation img': 'list', 'aria-hidden img': 'list', 'img without alt': 'x',
  };
  for (const [label, li] of Object.entries(items)) {
    const p = pageFromHtml(`<body><main><p>Homes</p><ul id="list">${li.replace('<article>', '<article id="art">')}<li>Other</li></ul></main></body>`);
    const run = textRuns(p).find((r) => r.text.includes('Payment'));
    assert.equal(adScope(run.block), byId(p, want[label] === 'list' ? 'list' : want[label]), label);
  }
  const dl = pageFromHtml('<body><main><p>Terms</p><dl id="dl"><dt>Payment</dt><dd id="dd"><h4>Monthly</h4><p>$1,850</p></dd></dl></main></body>');
  assert.equal(scopeBlock(byId(dl, 'dd')), byId(dl, 'dd'), 'a card dd is its own scope');
});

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

// ---- review round 2, C5: a container div inside main is page-wide ---------------------------------------

for (const [label, variant] of [['as built', (h) => h], ['container div in main', container], ['container and row divs in main', containerRow]]) {
  test(`regz-payment-no-terms with the payment and a full example two paragraphs apart in main (${label}): REGZ-TRIGGER`, async () => {
    const r = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', variant, {
      'index.html': (h) => h.replace(/<section>[\s\S]*<\/section>\n/, `<p>14 Heron Way, Port Alder: own it for a payment of $1,850 a month.</p>
<p>The cottage sits two streets from the marsh.</p>
<p>Example for a $420,000 home: with 10% down ($42,000), a 30-year fixed-rate loan has 360 monthly payments
of $2,388. 6.875% APR. The rate is fixed and will not increase.</p>
`),
    });
    assert.deepEqual([r.exit, r.rules], [1, ['REGZ-TRIGGER']]);
    assert.deepEqual(r.report.findings.filter((f) => f.rule === 'REGZ-TRIGGER').map((f) => f.evidence.triggers.map((t) => t.phrase)), [['payment of $1,850']]);
  });

  test(`fl-good with the brokerage name four blocks above the phone link in main (${label}): FL-IDENTITY`, async () => {
    const r = await checkVariant('fl-good', 'palmetto-team-fl', variant, {
      'index.html': (h) => h.replace(/<p data-re-identity="line">\n<span data-re-identity="team">Delgado Team<\/span> at\n<span data-re-identity="brokerage">Coralline Key Realty LLC<\/span>\.\n/, `<p data-re-identity="line"><span data-re-identity="brokerage">Coralline Key Realty LLC</span></p>
<p>Sunsets on the west canals come late in summer.</p>
<p>East canals get the morning light.</p>
<p>Every street has a boat ramp within a mile.</p>
<p data-re-identity="line">
<span data-re-identity="team">Delgado Team</span>.
`),
    });
    assert.deepEqual([r.exit, r.rules], [1, ['FL-IDENTITY']]);
    assert.deepEqual(r.report.findings.filter((x) => x.rule === 'FL-IDENTITY').map((x) => [x.location.page, x.evidence.contact.kind, x.evidence.missing]), [['/', 'phone', ['brokerage']]]);
  });
}

// ---- review round 3, C7 and C12: a no-main page shell beside a big sibling; no lone line block below <body> ----

test('isPageWide: with no main, the one page shell (its own header and footer) beside big siblings is the root wrapper (review round 3, C7)', () => {
  const shell = '<div id="shell"><header id="h"><a href="/">Delgado Team</a></header><div id="c"><p>The team helps buyers pick a street by where the sunset falls, and it walks every block with you before you buy.</p><p>Call 239-555-0121.</p></div><footer id="f"><p>Coralline Key Realty LLC, 9 Causeway Boulevard.</p></footer></div>';
  for (const sibling of [
    '<nav class="offcanvas"><a href="/p1/">Menu item number 1</a><a href="/p2/">Menu item number 2</a></nav>',
    '<div class="sidebar"><p>Open houses this weekend on the west canals.</p><p>New boat ramps open in spring.</p></div>',
  ]) {
    const p = pageFromHtml(`<body>${shell}${sibling}</body>`);
    assert.equal(isPageWide(byId(p, 'shell')), true, sibling);
    for (const id of ['h', 'c', 'f']) assert.equal(isPageWide(byId(p, id)), false, id);
  }
  const roles = pageFromHtml(`<body><div id="shell"><div role="banner">Delgado Team</div><div id="c"><p>${'Streets by the sunset. '.repeat(6)}</p></div><div role="contentinfo">Coralline Key Realty LLC</div></div><nav><a href="/a/">A menu link</a><a href="/b/">Another menu link</a></nav></body>`);
  assert.equal(isPageWide(byId(roles, 'shell')), true, 'the ARIA roles banner and contentinfo count');
  // Two shells, or one holding half of the body's text or less, are not picked; neither is one where main exists.
  const card = (id) => `<div id="${id}"><header><h2>Card ${id}</h2></header><p>${'A short card body about one street. '.repeat(2)}</p><footer>More</footer></div>`;
  const two = pageFromHtml(`<body>${card('a')}${card('b')}<div><p>${'A third block of plain text. '.repeat(2)}</p></div></body>`);
  for (const id of ['a', 'b']) assert.equal(isPageWide(byId(two, id)), false, id);
  const smallShell = pageFromHtml(`<body>${card('a')}<div><p>${'A long column of plain text, longer than the card. '.repeat(4)}</p></div></body>`);
  assert.equal(isPageWide(byId(smallShell, 'a')), false);
  const withMain = pageFromHtml(`<body>${shell.replace('<div id="c">', '<main id="c">').replace('</div><footer', '</main><footer')}<div class="sidebar"><p>Open houses this weekend on the west canals.</p><p>New boat ramps open in spring.</p></div></body>`);
  assert.equal(isPageWide(byId(withMain, 'shell')), true, 'an ancestor of main');
  assert.equal(isPageWide(byId(withMain, 'h')), false);
});

test('isPageWide: a lone list, paragraph or blockquote below <body> is never a wrapper (review round 3, C12)', () => {
  const p = pageFromHtml('<body><header>Brand</header><main><div id="c"><div id="t"><ul id="u"><li>a</li><li>b</li></ul></div></div></main><footer>f</footer></body>');
  for (const [id, want] of [['c', true], ['t', true], ['u', false]]) assert.equal(isPageWide(byId(p, id)), want, id);
  const lone = pageFromHtml('<body><main><ul id="u"><li>a</li><li>b</li></ul></main></body>');
  assert.equal(isPageWide(byId(lone, 'u')), false, 'a lone ul in main');
  for (const tag of ['p', 'blockquote', 'ol', 'dl']) {
    const q = pageFromHtml(`<body><main><div id="c"><${tag} id="x">text</${tag}></div></main></body>`);
    assert.equal(isPageWide(byId(q, 'x')), false, tag);
  }
  const custom = pageFromHtml('<body><main><app-root id="r"><p>a</p><p>b</p></app-root></main></body>');
  assert.equal(isPageWide(byId(custom, 'r')), true, 'a custom element is still a wrapper');
});

const SHELL = '<div class="shell"><header><a href="/">Delgado Team</a></header><div class="content"><h1>Waterfront streets in Coralline Key</h1><p>The team helps buyers pick a street by where the sunset falls, and it walks every block with you before you buy.</p><p><span data-re-identity="team">Delgado Team</span>. Call <a data-re-contact="phone" href="tel:+12395550121">(239) 555-0121</a>.</p></div><footer><p data-re-identity="line"><span data-re-identity="brokerage">Coralline Key Realty LLC</span>, <span data-re-identity="broker-address">9 Causeway Boulevard, Coralline Key, FL 33999</span>, <span data-re-identity="broker-phone">(239) 555-0120</span>. <span data-re-identity="team">Delgado Team</span>: <span data-re-identity="licensee">Inez Delgado</span>, <span data-re-identity="license-type">sales associate</span>; <span data-re-identity="licensee">Marcus Thorne</span>, <span data-re-identity="license-type">sales associate</span>.</p><p data-re-eho>Equal Housing Opportunity.</p></footer></div>';
const SHELL_PAGES = {
  c7a: SHELL + '<nav class="offcanvas"><a href="/p1/">Menu item number 1</a><a href="/p2/">Menu item number 2</a><a href="/p3/">Menu item number 3</a><a href="/p4/">Menu item number 4</a><a href="/p5/">Menu item number 5</a><a href="/p6/">Menu item number 6</a><a href="/p7/">Menu item number 7</a><a href="/p8/">Menu item number 8</a><a href="/p9/">Menu item number 9</a><a href="/p10/">Menu item number 10</a><a href="/p11/">Menu item number 11</a><a href="/p12/">Menu item number 12</a></nav>',
  j_c7_sidebar: SHELL + '<div class="sidebar"><p>Open houses this weekend on the west canals.</p><p>New boat ramps open in spring.</p><p>Ask about flood zones.</p></div>',
  c7b: SHELL,
};
for (const [label, body] of Object.entries(SHELL_PAGES)) {
  test(`fl-good with no main: a page shell with the brokerage only in its footer (${label}): FL-IDENTITY`, async () => {
    const r = await checkVariant('fl-good', 'palmetto-team-fl', (h) => h, { 'index.html': (h) => h.replace(/<body>[\s\S]*<\/body>/, `<body>${body}</body>`) });
    assert.deepEqual([r.exit, r.rules], [1, ['FL-IDENTITY']]);
    assert.deepEqual(r.report.findings.filter((x) => x.rule === 'FL-IDENTITY').map((x) => [x.location.page, x.evidence.contact.kind, x.evidence.missing]), [['/', 'phone', ['brokerage']]]);
  });
}

test('tx-good with the disclosed terms in a ul inside main\'s lone container and terms div (c12): no Reg Z finding', async () => {
  const terms = '<div class="container"><div class="terms"><ul><li>A $420,000 home with 10% down ($42,000)</li><li>360 monthly payments of $2,388</li><li>6.875% APR; the rate is fixed and will not increase</li></ul></div></div>';
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, {
    'index.html': (h) => h.replace('<a href="/">Maren Okafor, Port Alder Homes</a>', '<h1><a href="/">Maren Okafor, Port Alder Homes</a></h1>')
      .replace(/<main>[\s\S]*<\/main>/, `<main>${terms}</main>`),
  });
  assert.deepEqual(r.report.findings.filter((f) => f.rule.startsWith('REGZ-')), []);
  assert.deepEqual([r.exit, r.rules], [0, []]);
});

// ---- review round 2, C6: listing cards in a list are scoped one by one, like article cards ----------------

const CARD_1 = '<h3>14 Heron Way</h3>\n<p>Own it for a payment of $1,850 a month.</p>';
const CARD_2 = `<h3>A full financing example</h3>
<p>Example for a $420,000 home: with 10% down ($42,000), a 30-year fixed-rate loan has 360 monthly payments
of $2,388. 6.875% APR. The rate is fixed and will not increase.</p>`;
for (const [label, cards] of [
  ['ul of li cards', `<ul class="cards"><li>${CARD_1}</li><li>${CARD_2}</li></ul>\n`],
  ['article cards', `<div class="cards"><article>${CARD_1}</article><article>${CARD_2}</article></div>\n`],
]) {
  test(`${label}, card 1 a payment only and card 2 a full example: REGZ-TRIGGER on card 1 only`, async () => {
    const r = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', (h) => h, {
      'index.html': (h) => h.replace(/<section>[\s\S]*<\/section>\n/, cards),
    });
    assert.deepEqual([r.exit, r.rules], [1, ['REGZ-TRIGGER']]);
    assert.deepEqual(r.report.findings.filter((f) => f.rule === 'REGZ-TRIGGER').map((f) => [f.evidence.scope, f.evidence.triggers.map((t) => t.phrase)]),
      [[label === 'article cards' ? 'article' : 'li', ['payment of $1,850']]]);
  });
}

// ---- review round 3, C9: a decorative icon or a single inline-only div keeps a terms list one scope --------

for (const [label, items] of [
  ['c9b: each li led by a decorative icon', ['A $420,000 home with 10% down ($42,000)', '360 monthly payments of $2,388', '6.875% APR; the rate is fixed and will not increase'].map((t) => `<li><img src="/check.svg" alt="">${t}</li>`)],
  ['c9c: each li a label span and a value div', ['A $420,000 home with 10% down ($42,000)', '360 monthly payments of $2,388', '6.875% APR; the rate is fixed and will not increase'].map((t) => `<li><span class="k">Term</span><div class="v">${t}</div></li>`)],
]) {
  test(`tx-good with a fully disclosed terms list (${label}): no REGZ-TRIGGER`, async () => {
    const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, {
      'index.html': (h) => h.replace('<h1>', `<ul class="terms">${items.join('')}</ul>\n<h1>`),
    });
    assert.deepEqual(r.report.findings.filter((f) => f.rule.startsWith('REGZ-')), []);
    assert.deepEqual([r.exit, r.rules], [0, []]);
  });
}

test('scopeBlock: one list item holding 8,000 trigger paragraphs is scoped in well under 2 s (review round 3, C14)', () => {
  const p = pageFromHtml(`<body><main><p>Homes</p><ul id="list"><li id="big">${'<p>A payment of $1,850 a month.</p>'.repeat(8000)}</li><li>Other</li></ul></main></body>`);
  const runs = textRuns(p).filter((r) => r.text.includes('payment'));
  const big = byId(p, 'big');
  const t0 = performance.now();
  const scopes = runs.map((run) => adScope(run.block));
  const ms = performance.now() - t0;
  assert.ok(ms < 2000, `${Math.round(ms)} ms`);
  assert.ok(scopes.every((sc) => sc === big));
  assert.equal(runs.length, 8000);
});

// ---- review round 2, C7: a card's own header is not a page landmark ------------------------------------

const CARD = `<div class="card"><header><h2>Financing example</h2></header>
<p>14 Heron Way, Port Alder: own it for a payment of $2,388 a month.</p>
<p>Example for a $420,000 home: with 10% down ($42,000), a 30-year fixed-rate loan has 360 monthly payments
of $2,388. 6.875% APR. The rate is fixed and will not increase.</p></div>
`;
for (const [label, variant] of [['as built', (h) => h], ['no main', noMain], ['wrapper div and no main', (h) => wrap(noMain(h))], ['skip link and no landmarks', (h) => skipLink(noLandmarks(h))]]) {
  test(`a fully disclosed financing card with its own <header> (${label}): no REGZ-TRIGGER`, async () => {
    const r = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', variant, {
      'index.html': (h) => h.replace(/<section>[\s\S]*<\/section>\n/, CARD),
    });
    assert.deepEqual(r.report.findings.filter((f) => f.rule.startsWith('REGZ-')), []);
    assert.deepEqual([r.exit, r.rules], [0, []]);
  });
}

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
  test(`regz-payment-no-terms (${label}): still exits 1 with only REGZ-TRIGGER`, async () => {
    const r = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', variant);
    assert.deepEqual([r.exit, r.rules], [1, ['REGZ-TRIGGER']]);
    const regz = r.report.findings.filter((f) => f.rule === 'REGZ-TRIGGER');
    assert.deepEqual(regz.map((f) => [f.location.page, f.evidence.scope, f.evidence.triggers.map((t) => t.phrase)]), [['/', 'section', ['payment of $1,850']]]);
  });

  test(`regz-rate-no-apr (${label}): still exits 1 with only REGZ-RATE-NO-APR, for the rate without its APR`, async () => {
    const r = await checkVariant('regz-rate-no-apr', 'harbor-solo-tx', variant);
    assert.deepEqual([r.exit, r.rules], [1, ['REGZ-RATE-NO-APR']]);
    const rate = r.report.findings.filter((f) => f.rule === 'REGZ-RATE-NO-APR');
    assert.deepEqual(rate.map((f) => [f.location.page, f.evidence.scope, f.evidence.rates]), [['/', 'section', ['Rates from 6.25%']]]);
  });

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

  test(`fl-good (${label}): passes; with the brokerage name only far from the phone link FL-IDENTITY still fails`, async () => {
    const good = await checkVariant('fl-good', 'palmetto-team-fl', variant);
    assert.deepEqual([good.exit, good.rules], [0, []]);
    const far = await checkVariant('fl-good', 'palmetto-team-fl', variant, {
      'index.html': (h) => h.replace('<span data-re-identity="team">Delgado Team</span> at\n<span data-re-identity="brokerage">Coralline Key Realty LLC</span>.', '<span data-re-identity="team">Delgado Team</span>.'),
    });
    assert.equal(far.exit, 1);
    assert.deepEqual(far.rules, ['FL-IDENTITY']);
    const f = far.report.findings.filter((x) => x.rule === 'FL-IDENTITY');
    assert.deepEqual(f.map((x) => [x.location.page, x.evidence.placement, x.evidence.contact.kind, x.evidence.missing]), [['/', 'contact-points', 'phone', ['brokerage']]]);
  });

  test(`altered-ca-no-original (${label}): a label or original link elsewhere on the page is not next to the image`, async () => {
    const page = 'listings/14-tidepool-lane/index.html';
    const link = '<a href="https://cove.test/photos/14-tidepool-lane-living.png">View the original photo</a>';
    const linkInFooter = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [page]: (h) => h.replace('<p data-re-eho>', `<p>${link}</p>\n<p data-re-eho>`),
    });
    assert.deepEqual([linkInFooter.exit, linkInFooter.rules], [1, ['CA-ALTERED-IMAGE']]);
    assert.deepEqual(linkInFooter.report.findings.filter((f) => f.rule === 'CA-ALTERED-IMAGE').map((f) => f.evidence.problems), [['no-original-link']]);
    const labelInFooter = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [page]: (h) => h.replace('<figcaption data-re-altered-label>Virtually staged.</figcaption>', `<figcaption>${link}</figcaption>`)
        .replace('<p data-re-eho>', '<p data-re-altered-label>Virtually staged.</p>\n<p data-re-eho>'),
    });
    assert.deepEqual([labelInFooter.exit, labelInFooter.rules], [1, ['CA-ALTERED-IMAGE']]);
    assert.deepEqual(labelInFooter.report.findings.filter((f) => f.rule === 'CA-ALTERED-IMAGE').map((f) => f.evidence.problems), [['no-label']]);
    const both = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [page]: (h) => h.replace('Virtually staged.</figcaption>', `Virtually staged. ${link}</figcaption>`),
    });
    assert.deepEqual([both.exit, both.rules], [0, []], 'label and link in the figure pass');
  });
}
