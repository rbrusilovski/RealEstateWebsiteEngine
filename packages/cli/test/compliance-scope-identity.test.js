// FL identity scope cases (the compliance.identity family; Step 7.6 rewrites them to read contact areas).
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
  checkVariant, VARIANTS, container, containerRow,
} from './helpers/scope-variants.js';

// ---- review round 2, C5: a container div inside main is page-wide ---------------------------------------

for (const [label, variant] of [['as built', (h) => h], ['container div in main', container], ['container and row divs in main', containerRow]]) {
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

// ---- review round 3, C7: a no-main page shell beside a big sibling ----------------------------------------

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

// ---- the C6 probes on fixture variants ----------------------------------------------------------------

for (const [label, variant] of VARIANTS) {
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
}
