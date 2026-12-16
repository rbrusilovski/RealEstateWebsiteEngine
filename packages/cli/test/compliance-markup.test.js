// Phase 2 Step 2.3: compliance markup helpers over inline HTML (docs/contracts/compliance-markup.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_KINDS } from '@website-engine/schema';
import {
  pageFromHtml, pageKind, pageKindInfo, rulePagesInclude, contactPoints, identityLines, requiredLinks,
  visibleText, lineText, marked, isHidden, elements, blockOf, locationOf,
  PAGE_KIND_VALUES, IDENTITY_PARTS, SCOPE_MARKS, markScope, textRuns, runText, sameRun, pageText, scopeVerdict,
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

test('blockOf and locationOf', () => {
  const p = page(`
    <main id="main">
      <footer id="foot">
        <p id="p1"><span id="s1">Harbor Realty LLC</span> <a id="t1" href="tel:5125550100">512-555-0100</a></p>
      </footer>
    </main>`);
  const el = (id) => byId(p, id);
  assert.equal(blockOf(el('s1')), el('p1'));
  assert.equal(blockOf(el('t1')), el('p1'));
  assert.equal(blockOf(el('p1')), el('p1'));
  assert.equal(blockOf(el('foot')), el('foot'));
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

// ---- Stage 7 (Step 7.1): scope marks and the two readings (contract § Scope marks) ----

test('SCOPE_MARKS: frozen table of the scope marks; IDENTITY_PARTS gains title', () => {
  assert.ok(Object.isFrozen(SCOPE_MARKS));
  assert.deepEqual(SCOPE_MARKS.map((m) => m.mark), [
    'data-re-ad', 'data-re-listing-group', 'data-re-listing', 'data-re-contact-area', 'data-re-identity="title"',
    'data-re-altered', 'data-re-consent-disclosure',
  ]);
  for (const m of SCOPE_MARKS) {
    assert.ok(Object.isFrozen(m) && Object.isFrozen(m.rules), m.mark);
    assert.equal(m.attribute, `data-re-${m.name}`, m.mark);
    assert.equal(m.mark, m.value ? `${m.attribute}="${m.value}"` : m.attribute);
    for (const k of ['values', 'scopes', 'renderedBy']) assert.ok(typeof m[k] === 'string' && m[k].length > 0, `${m.mark} ${k}`);
    assert.ok(m.rules.length > 0 && m.rules.every((r) => /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(r)), m.mark);
    assert.equal(typeof m.containerOnly, 'boolean');
  }
  assert.deepEqual(SCOPE_MARKS.filter((m) => m.containerOnly).map((m) => m.mark), ['data-re-altered']);
  assert.ok(IDENTITY_PARTS.includes('title'));
  assert.ok(Object.isFrozen(IDENTITY_PARTS));
});

test('contract: the § Scope marks table lists exactly the marks in SCOPE_MARKS', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { REPO_ROOT } = await import('../../../test/helpers/paths.js');
  const doc = fs.readFileSync(path.join(REPO_ROOT, 'docs', 'contracts', 'compliance-markup.md'), 'utf8');
  const start = doc.indexOf('\n## Scope marks\n');
  assert.ok(start >= 0, '§ Scope marks missing');
  assert.ok(start < doc.indexOf('\n## Adjacency and block scope\n'), '§ Scope marks must come before § Adjacency');
  const section = doc.slice(start + 1, doc.indexOf('\n## ', start + 1));
  const rows = section.split('\n').filter((l) => /^\| `data-re-/.test(l));
  const listed = rows.map((l) => l.split('|')[1].trim().replace(/^`|`$/g, ''));
  assert.deepEqual(listed, SCOPE_MARKS.map((m) => m.mark));
  for (const m of SCOPE_MARKS) {
    const row = rows[listed.indexOf(m.mark)];
    for (const r of m.rules) assert.ok(row.includes(`\`${r}\``), `${m.mark}: ${r} not in its row`);
    assert.ok(row.includes(m.renderedBy), `${m.mark}: ${m.renderedBy} not in its row`);
  }
});

test('markScope: the innermost visible mark at or above a node, else null', () => {
  const p = page(`<main data-re-ad="financing" id="m">
      <section data-re-ad id="outer"><div><p id="p1">x <span id="s1">y</span></p>
        <aside data-re-ad="other" id="inner"><p id="p2">z</p></aside></div></section>
      <p id="free">w</p>
      <div data-re-ad hidden id="hid"><p id="p3">h</p></div>
      <div style="display: none"><div data-re-listing="a" id="hid2"><p id="p4">h</p></div></div>
    </main>`);
  const el = (id) => byId(p, id);
  assert.equal(markScope(el('s1'), 'ad'), el('outer'));
  assert.equal(markScope(el('s1').childNodes[0], 'ad'), el('outer'), 'a text node is read through its parent');
  assert.equal(markScope(el('p2'), 'ad'), el('inner'), 'innermost mark wins; any value counts');
  assert.equal(markScope(el('inner'), 'ad'), el('inner'), 'a marked node is its own scope');
  assert.equal(markScope(el('free'), 'ad'), el('m'), 'marks are trusted wherever they sit, main included');
  assert.equal(markScope(el('p3'), 'ad'), el('m'), 'a hidden mark is skipped');
  assert.equal(markScope(el('p4'), 'listing'), null, 'a mark inside a hidden element is skipped');
  assert.equal(markScope(el('p1'), 'listing'), null);
  assert.equal(markScope(null, 'ad'), null);
  const unmarked = page('<p id="a">x</p>');
  assert.equal(markScope(byId(unmarked, 'a'), 'ad'), null);
});

test('markScope: a data-re-identity="line" element counts as a contact area; other identity parts do not', () => {
  const p = page(`<div data-re-contact-area id="area"><p data-re-identity=" Line " id="line">
      <a href="tel:+14095550100" id="tel">call</a> <span data-re-identity="brokerage" id="b">B</span></p>
      <a href="mailto:a@b.test" id="mail">mail</a></div>
    <footer><span data-re-identity="brokerage"><a href="tel:+14095550101" id="tel2">call</a></span></footer>
    <p data-re-identity="line" hidden><a href="tel:+14095550102" id="tel3">x</a></p>`);
  const el = (id) => byId(p, id);
  assert.equal(markScope(el('tel'), 'contact-area'), el('line'), 'the innermost of a line and an area');
  assert.equal(markScope(el('mail'), 'contact-area'), el('area'));
  assert.equal(markScope(el('tel2'), 'contact-area'), null, 'a brokerage part is not a contact area');
  assert.equal(markScope(el('tel3'), 'contact-area'), null, 'a hidden line is skipped');
  assert.equal(markScope(el('b'), 'identity'), el('b'), 'other names read data-re-<name> only');
  assert.equal(markScope(el('tel'), 'listing-group'), null);
});

test('textRuns: runs break at blocks; text on both sides of a nested block shares the block', () => {
  const p = page(`<div>Intro <b>bold</b><ul><li>one</li><li>two <img src="a.png" alt="pic"> x</li></ul>tail<br>end</div>
    <p hidden>gone</p><script>no</script><p>  </p><main><p>a<span style="display:none">b</span>c</p></main>`);
  const runs = textRuns(p);
  assert.deepEqual(runs.map((r) => r.text), ['Intro bold', 'one', 'two pic x', 'tail\nend', 'ac']);
  assert.equal(runs[0].block, runs[3].block, 'text on both sides of a nested block shares the block');
  assert.deepEqual(textRuns(pageFromHtml('<p>x</p>')).map((r) => r.text), ['x']);
});

test('textRuns: a <br> is a line break in run text and never joining white space; bounds mark inline element edges (review round 5, C8, C12)', () => {
  const runs = (html) => textRuns(page(html)).map((r) => [r.text, r.bounds]);
  assert.deepEqual(runs('<p>No lender fees<br>Rates from 5.99%</p>'), [['No lender fees\nRates from 5.99%', []]]);
  assert.deepEqual(runs('<p>a <br> <br>\n b<br></p><p><br>c</p>'), [['a\nb', []], ['c', []]], 'spaces around and runs of breaks collapse to one break; none at the ends');
  assert.deepEqual(runs('<p>a\n  b</p>'), [['a b', []]], 'a source line break is white space');
  assert.deepEqual(runs('<p><strong>No lender fees</strong> Rates from 5.99%</p>'), [['No lender fees Rates from 5.99%', [0, 14]]]);
  assert.deepEqual(runs('<p>Low <em> taxes </em> rates</p>'), [['Low taxes rates', [3, 9]]], 'a bound sits where the text stood when the element began or ended, before any space');
  assert.deepEqual(runs('<p>one <img src="x.png" alt="pic"> two</p>'), [['one pic two', [3, 7]]], 'alt text is its own element');
  assert.deepEqual(runs('<p>x<span hidden>y</span>z</p>'), [['xz', []]], 'a hidden element leaves no bound');
  for (const r of textRuns(page('<div>a <b>b</b><p>c</p><i>d</i> e<br>f</div>'))) {
    assert.ok(r.bounds.every((b, i) => b >= 0 && b <= r.text.length && (i === 0 || b > r.bounds[i - 1])), `${r.text}: ${r.bounds}`);
  }
});

test('runText: the text of the node\'s block without nested blocks', () => {
  const p = page(`<div id="d">Lead <p id="p">Payment <b id="b">$1,900</b> a month<br>see terms</p>
      <ul><li id="li">Down payment 10%</li></ul> after <img src="x.png" alt="chart"> <span hidden>no</span></div>
    <section hidden><p id="h">hidden</p></section>`);
  const el = (id) => byId(p, id);
  assert.equal(runText(el('p')), 'Payment $1,900 a month see terms');
  assert.equal(runText(el('b')), 'Payment $1,900 a month see terms', 'an inline node reads its block');
  assert.equal(runText(el('b').childNodes[0]), 'Payment $1,900 a month see terms', 'a text node too');
  assert.ok(!runText(el('p')).includes('Down payment'), 'the nested list is left out');
  assert.equal(runText(el('d')), 'Lead after chart', 'nested p and ul left out, alt text in, hidden text out');
  assert.equal(runText(el('li')), 'Down payment 10%');
  assert.equal(runText(el('h')), '');
  assert.equal(runText(p.tree()), '');
  assert.equal(runText(null), '');
});

test('sameRun: true inside one block, false across sibling blocks', () => {
  const p = page(`<div><p id="p1"><span id="s">Call</span> <a href="tel:+14095550100" id="a">555-0100</a></p>
    <p id="p2"><b id="b">Harbor Realty</b></p></div>`);
  const el = (id) => byId(p, id);
  assert.equal(sameRun(el('s'), el('a')), true);
  assert.equal(sameRun(el('s').childNodes[0], el('a')), true, 'a text node is read through its parent');
  assert.equal(sameRun(el('p1'), el('s')), true);
  assert.equal(sameRun(el('p1'), el('p2')), false);
  assert.equal(sameRun(el('a'), el('b')), false);
  assert.equal(sameRun(p.tree(), p.tree()), false, 'nodes with no block share no run');
  assert.equal(sameRun(null, null), false);
});

test('pageText: the visible text of the whole page, memoised per parsed document', () => {
  const p = page('<header><a href="tel:+14095550100">Call</a></header><main><p>Body <span hidden>x</span></p></main><footer>Harbor Realty</footer>');
  assert.equal(pageText(p), visibleText(p));
  assert.equal(pageText(p), 'Call\nBody\nHarbor Realty');
  assert.equal(pageText(p), pageText(p));
  const tree = p.tree();
  const twin = { ...p, tree: () => tree };
  assert.equal(pageText(twin), pageText(p));
});

test('scopeVerdict: the full truth table of the strict and lenient compositions', () => {
  const rows = [
    [{ strict: false, lenient: false }, 'pass'],
    [{ strict: true, lenient: true }, 'rule'],
    [{ strict: true, lenient: false }, 'unmarked'],
    [{ strict: false, lenient: true }, 'unmarked'], // a correct caller never produces this row
  ];
  for (const [input, want] of rows) assert.equal(scopeVerdict(input), want, JSON.stringify(input));
});
