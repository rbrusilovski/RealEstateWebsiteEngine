// Phase 2 Step 2.3: compliance markup helpers over inline HTML (docs/contracts/compliance-markup.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_KINDS } from '@website-engine/schema';
import {
  pageFromHtml, pageKind, pageKindInfo, rulePagesInclude, contactPoints, identityLines, requiredLinks,
  visibleText, lineText, nearestCommonBlock, adjacent, marked, isHidden, elements, blockOf, locationOf,
  PAGE_KIND_VALUES,
} from '../src/checks/compliance/markup.js';

const doc = (body, head = '') => `<!doctype html><html lang="en"><head><title>T</title>${head}</head><body>${body}</body></html>`;
const page = (body, urlPath = '/', head = '') => pageFromHtml(doc(body, head), { urlPath });
const find = (p, pred) => [...elements(p.tree())].find(pred);
const byId = (p, id) => find(p, (el) => el.attrs?.some((a) => a.name === 'id' && a.value === id));

// ---- page kinds ----

test('PAGE_KINDS adds listings-index, legal and other; pageKind never returns all', () => {
  for (const k of ['listings-index', 'legal', 'other', 'home', 'contact', 'listing', 'person', 'neighborhood', 'post']) {
    assert.ok(PAGE_KINDS.includes(k), k);
  }
  assert.ok(!PAGE_KIND_VALUES.includes('all'));
  assert.deepEqual([...PAGE_KIND_VALUES], PAGE_KINDS.filter((k) => k !== 'all'));
});

test('pageKind: the re-page-kind meta wins over the URL path', () => {
  const p = page('<h1>x</h1>', '/listings/', '<meta name="re-page-kind" content="contact">');
  assert.deepEqual(pageKindInfo(p), { kind: 'contact', source: 'meta' });
  const upper = page('<h1>x</h1>', '/', '<meta name="RE-PAGE-KIND" content=" Listings-Index ">');
  assert.equal(pageKind(upper), 'listings-index');
});

test('pageKind: an unknown or empty meta value falls back to the path heuristic', () => {
  assert.deepEqual(pageKindInfo(page('', '/listings/', '<meta name="re-page-kind" content="all">')), { kind: 'listings-index', source: 'path' });
  assert.deepEqual(pageKindInfo(page('', '/about/', '<meta name="re-page-kind" content="bogus">')), { kind: 'other', source: 'default' });
  assert.deepEqual(pageKindInfo(page('', '/', '<meta name="re-page-kind">')), { kind: 'home', source: 'path' });
});

test('pageKind: URL-path heuristics', () => {
  const cases = {
    '/': 'home',
    '/index.html': 'home',
    '/contact/': 'contact',
    '/contact-us.html': 'contact',
    '/listings/': 'listings-index',
    '/listings': 'listings-index',
    '/listings/index.html': 'listings-index',
    '/search/': 'listings-index',
    '/homes-for-sale.html': 'listings-index',
    '/sold/': 'listings-index',
    '/listings/412-heron-way/': 'listing',
    '/properties/88-pelican-ct.html': 'listing',
    '/people/maren-okafor/': 'person',
    '/team/rivera/': 'person',
    '/neighborhoods/salt-cedar-flats/': 'neighborhood',
    '/posts/winter-market-notes/': 'post',
    '/market-reports/2026-q4/': 'post',
    '/privacy/': 'legal',
    '/sms-terms/': 'legal',
    '/fair-housing.html': 'legal',
    '/legal/notices/': 'legal',
    '/about/': 'other',
    '/listingsx/': 'other',
    '/neighborhoods/': 'other',
  };
  for (const [urlPath, kind] of Object.entries(cases)) assert.equal(pageKind(page('', urlPath)), kind, urlPath);
  // A page object without urlPath is treated as the home page.
  assert.equal(pageKind({ tree: page('').tree }), 'home');
});

test('rulePagesInclude: absent, empty or all covers every kind; otherwise the listed kinds only', () => {
  assert.equal(rulePagesInclude({}, 'post'), true);
  assert.equal(rulePagesInclude({ applies_to: {} }, 'post'), true);
  assert.equal(rulePagesInclude({ applies_to: { pages: [] } }, 'post'), true);
  assert.equal(rulePagesInclude({ applies_to: { pages: ['all'] } }, 'legal'), true);
  assert.equal(rulePagesInclude({ applies_to: { pages: ['home', 'listings-index'] } }, 'listings-index'), true);
  assert.equal(rulePagesInclude({ applies_to: { pages: ['home'] } }, 'listing'), false);
  assert.equal(rulePagesInclude(undefined, 'home'), true);
});

// ---- visible text ----

test('visibleText excludes script, style, template, noscript, iframe and hidden elements, and includes alt text', () => {
  const p = page(`
    <h1>Harbor   Realty</h1>
    <script>var secret = "SCRIPT";</script>
    <style>.x{content:"STYLE"}</style>
    <template><p>TEMPLATE</p></template>
    <noscript>NOSCRIPT</noscript>
    <iframe>IFRAME</iframe>
    <p hidden>HIDDENATTR</p>
    <p style="display: none">DISPLAYNONE</p>
    <div style="color:red; visibility:hidden !important"><span>VISHIDDEN</span></div>
    <input type="hidden" value="INPUTHIDDEN">
    <p>Call <b>us</b>today<br>now</p>
    <img src="a.png" alt="Equal Housing Opportunity logo">
    <input type="image" src="b.png" alt="Submit picture">
    <p style="color: blue">shown</p>`, '/', '<meta name="description" content="HEADTEXT">');
  const t = visibleText(p);
  for (const hidden of ['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'HIDDENATTR', 'DISPLAYNONE', 'VISHIDDEN', 'INPUTHIDDEN', 'HEADTEXT', 'T\n']) {
    assert.ok(!t.includes(hidden), `${hidden} leaked into ${JSON.stringify(t)}`);
  }
  assert.ok(t.startsWith('Harbor Realty\n'), t);
  assert.ok(t.includes('Call ustoday\nnow'), t);
  assert.ok(t.includes('Equal Housing Opportunity logo'));
  assert.ok(t.includes('Submit picture'));
  assert.ok(t.endsWith('shown'));
});

test('visibleText of an element, of a hidden element and of an image; lineText joins lines', () => {
  const p = page('<div id="a"><p>One</p><p>Two</p></div><p id="h" hidden>gone</p><div hidden><p id="hc">child</p></div><img id="i" alt=" Logo ">');
  assert.equal(visibleText(byId(p, 'a')), 'One\nTwo');
  assert.equal(lineText(byId(p, 'a')), 'One Two');
  assert.equal(visibleText(byId(p, 'h')), '');
  assert.equal(visibleText(byId(p, 'hc')), '');
  assert.equal(visibleText(byId(p, 'i')), 'Logo');
  assert.equal(isHidden(byId(p, 'hc')), true);
  assert.equal(isHidden(byId(p, 'a')), false);
});

test('visibleText of a page without a body element falls back to the document', () => {
  const fake = { urlPath: '/', tree: () => ({ nodeName: '#document', childNodes: [{ nodeName: '#text', value: ' bare  text ' }] }) };
  assert.equal(visibleText(fake), 'bare text');
});

// ---- contact points ----

test('contactPoints: marked elements, with their kinds and values', () => {
  const p = page(`
    <p data-re-contact="phone" id="m1">Call <a href="tel:+15125550142">512-555-0142</a></p>
    <a data-re-contact="email" href="mailto:hello@harbor.test">Email</a>
    <form data-re-contact="form" action="/thanks/"><input type="text" name="q"></form>
    <address data-re-contact="address">1 Dock St</address>
    <a data-re-contact href="sms:+15125550143">Text</a>
    <div data-re-contact="whatsapp">Chat with us</div>
    <form data-re-contact="Bogus" action="/x/"></form>`);
  const cps = contactPoints(p);
  assert.deepEqual(cps.map((c) => [c.kind, c.source]), [
    ['phone', 'markup'], ['email', 'markup'], ['form', 'markup'], ['address', 'markup'], ['sms', 'markup'], ['other', 'markup'], ['form', 'markup'],
  ]);
  assert.equal(cps[0].value, 'Call 512-555-0142');
  assert.equal(cps[1].value, 'mailto:hello@harbor.test');
  assert.equal(cps[2].value, '/thanks/');
  assert.equal(cps[3].value, '1 Dock St');
  assert.equal(cps[0].element, byId(p, 'm1'));
  assert.equal(typeof cps[0].line, 'number');
});

test('contactPoints: heuristics find tel:, mailto:, sms: links and contact forms without markup', () => {
  const p = page(`
    <a href="tel:512-555-0142">Call</a>
    <a href="MAILTO:hi@harbor.test">Mail</a>
    <a href="sms:5125550143">Text</a>
    <a href="/about/">About</a>
    <a>No href</a>
    <form action="/lead/"><input type="email" name="e"></form>
    <form action="/msg/"><textarea name="m"></textarea></form>
    <form action="/tel/"><input type="TEL" name="p"></form>
    <form action="/search/"><input type="search" name="q"></form>
    <form role="search" action="/s1/"><input type="email"></form>
    <search><form action="/s2/"><textarea></textarea></form></search>
    <form action="/plain/"><input type="text"></form>
    <p hidden><a href="tel:5125550199">hidden</a></p>`);
  const cps = contactPoints(p);
  assert.deepEqual(cps.map((c) => [c.kind, c.value, c.source]), [
    ['phone', 'tel:512-555-0142', 'heuristic'],
    ['email', 'MAILTO:hi@harbor.test', 'heuristic'],
    ['sms', 'sms:5125550143', 'heuristic'],
    ['form', '/lead/', 'heuristic'],
    ['form', '/msg/', 'heuristic'],
    ['form', '/tel/', 'heuristic'],
  ]);
});

test('contactPoints: markup never hides an unmarked contact point; links inside a mark are not counted twice', () => {
  const p = page(`
    <p data-re-contact="phone">Call <a href="tel:5125550142">512-555-0142</a></p>
    <a href="mailto:x@harbor.test">Unmarked email</a>
    <form action="/f/"><input type="email"></form>`);
  const cps = contactPoints(p);
  assert.deepEqual(cps.map((c) => [c.kind, c.source]), [['phone', 'markup'], ['email', 'heuristic'], ['form', 'heuristic']]);
});

// ---- identity lines ----

test('identityLines: marked lines hold their parts; a part outside every line is its own line', () => {
  const p = page(`
    <header><span data-re-identity="brokerage" id="hb">Harbor Realty LLC</span></header>
    <footer>
      <p data-re-identity="line" id="line1">
        <span data-re-identity="licensee">Maren Okafor</span>, <span data-re-identity="license-type">Sales Agent</span>,
        TX License <span data-re-identity="license-number">0700123</span> with
        <span data-re-identity="brokerage">Harbor Realty LLC</span>
        <span data-re-identity="line" id="inner"><span data-re-identity="broker-phone">512-555-0100</span></span>
      </p>
      <p data-re-identity="line" hidden><span data-re-identity="team">Hidden Team</span></p>
    </footer>`);
  const lines = identityLines(p, { brokerage: ['Something Else'] });
  assert.equal(lines.length, 3);
  assert.equal(lines[0].element, byId(p, 'hb'));
  assert.deepEqual(Object.keys(lines[0].parts), ['brokerage']);
  assert.equal(lines[1].element, byId(p, 'line1'));
  assert.deepEqual(Object.keys(lines[1].parts).sort(), ['brokerage', 'license-number', 'license-type', 'licensee']);
  assert.equal(lines[1].parts['license-number'][0].text, '0700123');
  assert.ok(lines[1].text.startsWith('Maren Okafor, Sales Agent, TX License 0700123'));
  // The innermost line owns a nested part.
  assert.equal(lines[2].element, byId(p, 'inner'));
  assert.deepEqual(lines[2].parts['broker-phone'].map((x) => x.text), ['512-555-0100']);
  assert.ok(lines.every((l) => l.source === 'markup'));
});

test('identityLines: without marks, the heuristic finds blocks holding the expected values', () => {
  const p = page(`
    <header><div id="hd"><strong>harbor  realty llc</strong> | Brokerage</div></header>
    <p id="ft">Maren Okafor, licensed with Harbor Realty <b>LLC</b>. License 0700123.</p>
    <p hidden>Harbor Realty LLC hidden</p>
    <script>"Harbor Realty LLC"</script>`);
  const lines = identityLines(p, { brokerage: ['Harbor Realty LLC'], licensee: ['Maren Okafor', '  ', 42], 'license-number': ['0700123'], team: undefined });
  assert.deepEqual(lines.map((l) => l.element), [byId(p, 'hd'), byId(p, 'ft')]);
  assert.ok(lines.every((l) => l.source === 'heuristic'));
  assert.equal(lines[0].parts.brokerage[0].element.tagName, 'strong');
  assert.equal(lines[1].parts.brokerage[0].element, byId(p, 'ft'));
  assert.deepEqual(Object.keys(lines[1].parts).sort(), ['brokerage', 'license-number', 'licensee']);
  assert.deepEqual(identityLines(p), []);
  assert.deepEqual(identityLines(page('<p>nothing here</p>'), { brokerage: ['Harbor'] }), []);
});

// ---- required links ----

test('requiredLinks: marked links for a rule, and every marked link without a rule', () => {
  const p = page(`
    <a data-re-required-link="TX-IABS-LINK" href="/iabs.pdf">Texas Real Estate Commission Information About Brokerage Services</a>
    <span data-re-required-link="TX-CPN-LINK"><a href="https://www.trec.texas.gov/cpn">Consumer Protection Notice</a></span>
    <span data-re-required-link="NY-NOTICE">no link here</span>
    <a data-re-required-link="TX-IABS-LINK" href="/x/" hidden>hidden</a>`);
  const iabs = requiredLinks(p, { rule: 'TX-IABS-LINK', labels: ['ignored when marked'] });
  assert.deepEqual(iabs.map((l) => [l.rule, l.href, l.label, l.source]), [
    ['TX-IABS-LINK', '/iabs.pdf', 'Texas Real Estate Commission Information About Brokerage Services', 'markup'],
  ]);
  assert.deepEqual(requiredLinks(p).map((l) => [l.rule, l.href]), [
    ['TX-IABS-LINK', '/iabs.pdf'], ['TX-CPN-LINK', 'https://www.trec.texas.gov/cpn'], ['NY-NOTICE', null],
  ]);
});

test('requiredLinks: without a mark for the rule, the heuristic matches link labels', () => {
  const p = page(`
    <a href="/iabs.pdf">  TREC   information about brokerage services </a>
    <a href="/cpn/">Consumer Protection Notice</a>
    <a>no href</a>
    <a href="/h/" hidden>TREC Information About Brokerage Services</a>`);
  const hit = requiredLinks(p, { rule: 'TX-IABS-LINK', labels: ['TREC Information About Brokerage Services', 'Texas Real Estate Commission Information About Brokerage Services'] });
  assert.deepEqual(hit.map((l) => [l.href, l.source, l.rule]), [['/iabs.pdf', 'heuristic', null]]);
  assert.deepEqual(requiredLinks(p, { rule: 'TX-IABS-LINK' }).map((l) => l.href), ['/iabs.pdf', '/cpn/']);
  assert.deepEqual(requiredLinks(p, { rule: 'TX-IABS-LINK', labels: ['Missing label'] }), []);
  assert.deepEqual(requiredLinks(p), []);
});

test('requiredLinks: a marked container stands for its first visible link (Step 3.5)', () => {
  const p = page(`
    <li data-re-required-link="TX-CPN-LINK"><a href="/h.pdf" hidden>Hidden</a><a href="/cpn.pdf">TREC Consumer Protection Notice</a> (PDF, 1 page)</li>
    <section data-re-required-link="NY-HOUSING-NOTICE"><h2>Housing and Anti-Discrimination Notice</h2></section>`);
  assert.deepEqual(requiredLinks(p).map((l) => [l.rule, l.href, l.label]), [
    ['TX-CPN-LINK', '/cpn.pdf', 'TREC Consumer Protection Notice'],
    ['NY-HOUSING-NOTICE', null, 'Housing and Anti-Discrimination Notice'],
  ]);
});

// ---- marks, blocks and adjacency ----

test('marked returns visible elements with a data-re attribute, optionally with a value', () => {
  const p = page('<p data-re-eho id="e">Equal Housing Opportunity</p><div data-re-idx="disclaimer" id="d">d</div><div data-re-idx="icon">i</div><div hidden data-re-eho>h</div>');
  assert.deepEqual(marked(p, 'eho'), [byId(p, 'e')]);
  assert.deepEqual(marked(p, 'idx', 'disclaimer'), [byId(p, 'd')]);
  assert.equal(marked(p, 'idx').length, 2);
});

test('nearestCommonBlock and adjacent', () => {
  const p = page(`
    <main id="main">
      <footer id="foot">
        <p id="p1"><span id="s1">Harbor Realty LLC</span> <a id="t1" href="tel:5125550100">512-555-0100</a></p>
        <p id="p2"><a id="t2" href="tel:5125550101">512-555-0101</a></p>
      </footer>
      <section id="sec"><a id="t3" href="tel:5125550102">Call</a></section>
    </main>
    <div id="out"><span id="s4">x</span></div>`);
  const el = (id) => byId(p, id);
  assert.equal(nearestCommonBlock(el('s1'), el('t1')), el('p1'));
  assert.equal(nearestCommonBlock(el('s1'), el('t2')), el('foot'));
  assert.equal(nearestCommonBlock(el('s1'), el('t3')), el('main'));
  assert.equal(nearestCommonBlock(el('s1'), el('s4')).tagName, 'body');
  assert.equal(nearestCommonBlock(el('s1'), el('s1')), el('p1'));
  assert.equal(nearestCommonBlock(el('p1'), el('s1')), el('p1'));
  assert.equal(adjacent(el('s1'), el('t1')), true);
  assert.equal(adjacent(el('s1'), el('t2')), true);
  assert.equal(adjacent(el('s1'), el('t3')), false);
  assert.equal(adjacent(el('s1'), el('s4')), false);
  const other = page('<p id="z">z</p>');
  assert.equal(nearestCommonBlock(el('s1'), byId(other, 'z')), null);
  assert.equal(adjacent(el('s1'), byId(other, 'z')), false);
  assert.equal(blockOf(p.tree()), null);
  assert.deepEqual(locationOf({}), { line: null, column: null });
});

test('helpers work on pages loaded from dist (minimal fixture)', async () => {
  const { loadDist } = await import('../src/dist/load-dist.js');
  const { REPO_ROOT } = await import('../../../test/helpers/paths.js');
  const path = await import('node:path');
  const { dist } = loadDist(path.join(REPO_ROOT, 'test', 'fixtures', 'html', 'minimal'));
  const home = dist.pages.find((pg) => pg.urlPath === '/');
  assert.equal(pageKind(home), 'home');
  assert.ok(visibleText(home).length > 0);
  assert.ok(Array.isArray(contactPoints(home)));
});
