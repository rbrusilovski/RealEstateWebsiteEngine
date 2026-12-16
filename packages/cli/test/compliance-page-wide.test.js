// Phase 2 review round 1, fix C6: page-wideness is structural, not by tag name alone. A root wrapper around the
// whole page (`<div class="page">`, `<div id="app">` ...) or a page with no <main> must not turn "same block"
// into "same page": the Reg Z trigger still needs its disclosures in its own section, a nav "Sold" link is not a
// sold claim for a listing named in the content, a brokerage name far from a contact point is not next to it,
// and an altered image's label or original link elsewhere on the page is not next to it
// (docs/contracts/compliance-markup.md § Adjacency and block scope).
//
// Phase 2 Step 7.2: the end-to-end cases and the unit tests of code a Wave B step rewrites (adScope, the Reg Z
// scopeBlock cases, listing-block growth) moved to compliance-scope-{regz,listings,identity,altered}.test.js.
// What stays tests markup.js helpers only, until Step 7.9 deletes this file with them (plan A30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageFromHtml, isPageWide, adjacent } from '../src/checks/compliance/markup.js';
import { byId } from './helpers/scope-variants.js';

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
