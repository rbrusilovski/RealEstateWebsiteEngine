// Reg Z scope cases (the compliance.reg-z family; Step 7.4 rewrites them to read data-re-ad marks).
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
import {
  pageFromHtml, nearestGroupingBlock, scopeBlock, blocksBelowPage, GROUPING_BLOCKS,
} from '../src/checks/compliance/markup.js';
import { adScope, textRuns } from '../src/checks/compliance/reg-z.js';
import {
  byId, checkVariant, VARIANTS, container, containerRow, noMain, wrap, skipLink, noLandmarks,
} from './helpers/scope-variants.js';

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
}
