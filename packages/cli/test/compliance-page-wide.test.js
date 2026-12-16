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
  pageFromHtml, isPageWide, adjacent, nearestGroupingBlock, scopeBlock, blocksBelowPage, elements, GROUPING_BLOCKS,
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
const VARIANTS = [
  ['as built', (h) => h],
  ['wrapper div', wrap],
  ['no main', noMain],
  ['wrapper div and no main', (h) => wrap(noMain(h))],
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

test('isPageWide: html, body, main, role=main, their ancestors, ancestors of page landmarks and whole-body wrappers', () => {
  const p = pageFromHtml(`<html><body><div id="app"><div id="page">
    <header id="head"><a href="/">Brand</a><nav id="nav"><a href="/sold/">Sold</a></nav></header>
    <div id="content"><section id="sec"><p id="p1">x</p></section><article id="art"><header id="ah">h</header><p>y</p></article></div>
    <footer id="foot"><nav id="fnav"><a href="/privacy/">Privacy</a></nav><p id="fp">z</p></footer>
  </div></div><script>var a = 1;</script></body></html>`);
  for (const id of ['app', 'page']) assert.equal(isPageWide(byId(p, id)), true, id);
  for (const id of ['head', 'nav', 'content', 'sec', 'p1', 'art', 'ah', 'foot', 'fnav', 'fp']) assert.equal(isPageWide(byId(p, id)), false, id);
  // A page landmark makes its ancestors page-wide, not itself; a nav inside the page footer is not a page landmark.
  const lone = pageFromHtml('<body><div id="w"><nav id="n">Menu</nav><p>a</p></div><p>b</p></body>');
  assert.equal(isPageWide(byId(lone, 'w')), true);
  assert.equal(isPageWide(byId(lone, 'n')), false);
  const role = pageFromHtml('<body><div id="r" role="main"><div id="inner"><p>a</p></div></div><div id="side"><div id="m"><main>m</main></div></div><p>tail</p></body>');
  for (const [id, want] of [['r', true], ['inner', false], ['side', true], ['m', true]]) assert.equal(isPageWide(byId(role, id)), want, id);
  // A wrapper that holds the whole body content is page-wide even with no landmark; blank, hidden and script siblings do not count.
  const bare = pageFromHtml('<body><div id="a"><div id="b"><p id="c">one</p><p>two</p></div></div><div id="empty"> </div><div hidden>gone</div><script>x</script></body>');
  for (const [id, want] of [['a', true], ['b', true], ['c', false], ['empty', false]]) assert.equal(isPageWide(byId(bare, id)), want, id);
  const img = pageFromHtml('<body><div id="d"><p>text</p></div><img alt="A photo"></body>');
  assert.equal(isPageWide(byId(img, 'd')), false, 'alt text is content');
  assert.equal(isPageWide(null), false);
  assert.equal(isPageWide(p.tree()), false);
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

test('listing blocks stop at the nearest grouping block and below a page-wide wrapper', () => {
  const { listings } = siteListings({ entries: new Map([['listings', [
    { id: '412-heron-way', data: { status: 'active', client_role: 'listing', address: { street: '412 Heron Way' } } },
  ]]]) });
  const units = (html) => listingBlocks(pageFromHtml(html, { urlPath: '/' }), listings).map((u) => u.element.attrs?.find((a) => a.name === 'id')?.value ?? u.element.tagName);
  assert.deepEqual(units('<body><div id="page"><header><nav><a href="/sold/">Sold</a></nav></header><div id="content"><p id="p">New: 412 Heron Way.</p></div><footer>f</footer></div></body>'), ['content']);
  assert.deepEqual(units('<body><div id="page"><p id="p">New: 412 Heron Way.</p><p>Sold homes nearby.</p></div></body>'), ['p']);
  assert.deepEqual(units('<body><main><section id="s"><h2>Sold</h2><ul><li id="li"><p>412 Heron Way</p></li></ul></section></main></body>'), ['li']);
});

// ---- the C6 probes on fixture variants ----------------------------------------------------------------

for (const [label, variant] of VARIANTS) {
  test(`regz-payment-no-terms (${label}): still exits 1 with only REGZ-TRIGGER`, async () => {
    const r = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', variant);
    assert.deepEqual([r.exit, r.rules], [1, ['REGZ-TRIGGER']]);
    const regz = r.report.findings.filter((f) => f.rule === 'REGZ-TRIGGER');
    assert.deepEqual(regz.map((f) => [f.location.page, f.evidence.scope, f.evidence.triggers.map((t) => t.phrase)]), [['/', 'section', ['payment of $1,850']]]);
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
