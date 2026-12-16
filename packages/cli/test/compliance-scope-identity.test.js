// FL identity scope cases (the compliance.identity family). Moved from compliance-page-wide.test.js in Phase 2
// Step 7.2 and rewritten in Step 7.6 (plan/phase2/stage7.md; D-017, D-018, A29): a contact point's scope comes
// only from its contact area (`data-re-contact-area`, or a `data-re-identity="line"` element), whatever wrappers,
// containers or page shell surround it; a contact point in no area is read with the two readings (its run and
// the page), giving FL-IDENTITY-UNMARKED when the brokerage is only elsewhere on the page and FL-IDENTITY when the
// page lacks it. The review-round shapes kept here: round 2 C5 (container divs in main), round 3 C7 (a no-main
// page shell beside a big sibling, c7a / c7b / j_c7_sidebar) and the C6 wrapper variants
// (docs/contracts/compliance-markup.md § Identity line, § Scope marks).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkVariant, VARIANTS, container, containerRow,
} from './helpers/scope-variants.js';

/** FL identity findings of a report: rule, page, contact kind, reading and missing elements. */
const flFindings = (r) => r.report.findings.filter((x) => x.rule.startsWith('FL-IDENTITY'))
  .map((x) => [x.rule, x.location.page, x.evidence.contact.kind, x.evidence.reading, x.evidence.missing]);

// ---- review round 2, C5: container divs inside main (an identity line is the contact area) --------------

for (const [label, variant] of [['as built', (h) => h], ['container div in main', container], ['container and row divs in main', containerRow]]) {
  test(`fl-good with the brokerage name four blocks above the phone link's identity line in main (${label}): FL-IDENTITY`, async () => {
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
    // The phone link's identity line is its contact area: the brokerage line four blocks above is outside it.
    assert.deepEqual(flFindings(r), [['FL-IDENTITY', '/', 'phone', 'marked', ['brokerage']]]);
  });
}

// ---- review round 3, C7: a no-main page shell beside a big sibling ----------------------------------------

const SHELL = '<div class="shell"><header><a href="/">Delgado Team</a></header><div class="content"><h1>Waterfront streets in Coralline Key</h1><p>The team helps buyers pick a street by where the sunset falls, and it walks every block with you before you buy.</p><p><span data-re-identity="team">Delgado Team</span>. Call <a data-re-contact="phone" href="tel:+12395550121">(239) 555-0121</a>.</p></div><footer><p data-re-identity="line"><span data-re-identity="brokerage">Coralline Key Realty LLC</span>, <span data-re-identity="broker-address">9 Causeway Boulevard, Coralline Key, FL 33999</span>, <span data-re-identity="broker-phone">(239) 555-0120</span>. <span data-re-identity="team">Delgado Team</span>: <span data-re-identity="licensee">Inez Delgado</span>, <span data-re-identity="license-type">sales associate</span>; <span data-re-identity="licensee">Marcus Thorne</span>, <span data-re-identity="license-type">sales associate</span>.</p><p data-re-eho>Equal Housing Opportunity.</p></footer></div>';
const SHELL_PAGES = {
  c7a: SHELL + '<nav class="offcanvas"><a href="/p1/">Menu item number 1</a><a href="/p2/">Menu item number 2</a><a href="/p3/">Menu item number 3</a><a href="/p4/">Menu item number 4</a><a href="/p5/">Menu item number 5</a><a href="/p6/">Menu item number 6</a><a href="/p7/">Menu item number 7</a><a href="/p8/">Menu item number 8</a><a href="/p9/">Menu item number 9</a><a href="/p10/">Menu item number 10</a><a href="/p11/">Menu item number 11</a><a href="/p12/">Menu item number 12</a></nav>',
  j_c7_sidebar: SHELL + '<div class="sidebar"><p>Open houses this weekend on the west canals.</p><p>New boat ramps open in spring.</p><p>Ask about flood zones.</p></div>',
  c7b: SHELL,
};
/** The SHELL contact paragraph (team and phone link, no brokerage) and two marked forms of it. */
const SHELL_CONTACT = '<p><span data-re-identity="team">Delgado Team</span>. Call <a data-re-contact="phone" href="tel:+12395550121">(239) 555-0121</a>.</p>';
const SHELL_AREA = '<div data-re-contact-area><p><span data-re-identity="team">Delgado Team</span> at <span data-re-identity="brokerage">Coralline Key Realty LLC</span>.</p><p>Call <a data-re-contact="phone" href="tel:+12395550121">(239) 555-0121</a>.</p></div>';
const SHELL_AREA_OUTSIDE = '<p><span data-re-identity="brokerage">Coralline Key Realty LLC</span></p><div data-re-contact-area><p><span data-re-identity="team">Delgado Team</span>. Call <a data-re-contact="phone" href="tel:+12395550121">(239) 555-0121</a>.</p></div>';
const shellPage = (body) => ({ 'index.html': (h) => h.replace(/<body>[\s\S]*<\/body>/, `<body>${body}</body>`) });

for (const [label, body] of Object.entries(SHELL_PAGES)) {
  test(`fl-good with no main, a page shell with the brokerage only in its footer (${label}): unmarked FL-IDENTITY-UNMARKED; a contact area holding it passes; one beside it FL-IDENTITY`, async () => {
    assert.ok(body.includes(SHELL_CONTACT));
    const unmarked = await checkVariant('fl-good', 'palmetto-team-fl', (h) => h, shellPage(body));
    assert.deepEqual([unmarked.exit, unmarked.rules], [1, ['FL-IDENTITY-UNMARKED']]);
    assert.deepEqual(flFindings(unmarked), [['FL-IDENTITY-UNMARKED', '/', 'phone', 'unmarked', ['brokerage']]]);
    const area = await checkVariant('fl-good', 'palmetto-team-fl', (h) => h, shellPage(body.replace(SHELL_CONTACT, SHELL_AREA)));
    assert.deepEqual([area.exit, area.rules], [0, []]);
    const outside = await checkVariant('fl-good', 'palmetto-team-fl', (h) => h, shellPage(body.replace(SHELL_CONTACT, SHELL_AREA_OUTSIDE)));
    assert.deepEqual([outside.exit, outside.rules], [1, ['FL-IDENTITY']]);
    assert.deepEqual(flFindings(outside), [['FL-IDENTITY', '/', 'phone', 'marked', ['brokerage']]]);
  });
}

// ---- the C6 probes on fixture variants ----------------------------------------------------------------

/** fl-good's home contact paragraph as a data-re-contact-area holding the brokerage in a block of its own. */
const homeArea = (h) => h.replace(/<p data-re-identity="line">\n<span data-re-identity="team">Delgado Team<\/span> at\n<span data-re-identity="brokerage">Coralline Key Realty LLC<\/span>\.\nCall (<a [^>]*>[^<]*<\/a>)\.\n<\/p>/, '<div data-re-contact-area>\n<p><span data-re-identity="team">Delgado Team</span> at <span data-re-identity="brokerage">Coralline Key Realty LLC</span>.</p>\n<p>Call $1.</p>\n</div>');
/** The same with the brokerage moved just outside the area. */
const homeAreaOutside = (h) => homeArea(h).replace('<div data-re-contact-area>\n<p><span data-re-identity="team">Delgado Team</span> at <span data-re-identity="brokerage">Coralline Key Realty LLC</span>.</p>', '<p><span data-re-identity="brokerage">Coralline Key Realty LLC</span></p>\n<div data-re-contact-area>\n<p><span data-re-identity="team">Delgado Team</span>.</p>');
/** The home contact paragraph with no marks at all around the phone link (the identity line taken off). */
const homeUnmarked = (h) => h.replace('<p data-re-identity="line">\n<span data-re-identity="team">Delgado Team</span> at\n<span data-re-identity="brokerage">Coralline Key Realty LLC</span>.\nCall', '<p>\n<span data-re-identity="team">Delgado Team</span>.\nCall');

for (const [label, variant] of VARIANTS) {
  test(`fl-good (${label}): passes; a contact area holding the phone link and the brokerage passes; the brokerage outside the phone link's area is FL-IDENTITY; with no area FL-IDENTITY-UNMARKED`, async () => {
    const good = await checkVariant('fl-good', 'palmetto-team-fl', variant);
    assert.deepEqual([good.exit, good.rules], [0, []]);
    const far = await checkVariant('fl-good', 'palmetto-team-fl', variant, {
      'index.html': (h) => h.replace('<span data-re-identity="team">Delgado Team</span> at\n<span data-re-identity="brokerage">Coralline Key Realty LLC</span>.', '<span data-re-identity="team">Delgado Team</span>.'),
    });
    assert.equal(far.exit, 1);
    assert.deepEqual(far.rules, ['FL-IDENTITY']);
    const f = far.report.findings.filter((x) => x.rule === 'FL-IDENTITY');
    assert.deepEqual(f.map((x) => [x.location.page, x.evidence.placement, x.evidence.contact.kind, x.evidence.reading, x.evidence.missing]), [['/', 'contact-points', 'phone', 'marked', ['brokerage']]]);

    const area = await checkVariant('fl-good', 'palmetto-team-fl', variant, { 'index.html': homeArea });
    assert.deepEqual([area.exit, area.rules], [0, []]);
    const outside = await checkVariant('fl-good', 'palmetto-team-fl', variant, { 'index.html': homeAreaOutside });
    assert.deepEqual([outside.exit, outside.rules], [1, ['FL-IDENTITY']]);
    assert.deepEqual(flFindings(outside), [['FL-IDENTITY', '/', 'phone', 'marked', ['brokerage']]]);
    const unmarked = await checkVariant('fl-good', 'palmetto-team-fl', variant, { 'index.html': homeUnmarked });
    assert.deepEqual([unmarked.exit, unmarked.rules], [1, ['FL-IDENTITY-UNMARKED']]);
    assert.deepEqual(flFindings(unmarked), [['FL-IDENTITY-UNMARKED', '/', 'phone', 'unmarked', ['brokerage']]]);
  });
}

// ---- review round 5, C9: an identity line nested in a contact area (probe r2-fl-nested-line) --------------

/** fl-good's contact block (an identity line holding the phone and email links). */
const CONTACT_BLOCK = /<div data-re-identity="line">\n<p><span data-re-identity="team">Delgado Team<\/span> at <span data-re-identity="brokerage">Coralline Key Realty LLC<\/span><\/p>\n<p>Cell: [\s\S]*?<\/div>/;
/** The probe's contact block: a contact area with the brokerage line above a per-agent identity line holding the phone. */
const NESTED_LINE = '<section data-re-contact-area>\n<p>The <span data-re-identity="team">Delgado Team</span> at <span data-re-identity="brokerage">Coralline Key Realty LLC</span></p>\n<p data-re-identity="line"><span data-re-identity="licensee">Inez Delgado</span>, <span data-re-identity="license-type">sales associate</span>: <a data-re-contact="phone" href="tel:+12395550121">(239) 555-0121</a></p>\n</section>';
const contactPage = (block) => ({ 'contact/index.html': (h) => { assert.match(h, CONTACT_BLOCK); return h.replace(CONTACT_BLOCK, block); } });

for (const [label, variant] of [['as built', (h) => h], ['container div in main', container]]) {
  test(`fl-good contact page with an identity line nested in a contact area that holds the brokerage above it (r2-fl-nested-line, ${label}): passes`, async () => {
    const r = await checkVariant('fl-good', 'palmetto-team-fl', variant, contactPage(NESTED_LINE));
    assert.deepEqual([r.exit, r.rules], [0, []]);
  });
}

test('fl-good contact page, an identity line nested in a contact area with no brokerage anywhere in the area: FL-IDENTITY (marked)', async () => {
  const noBrokerage = NESTED_LINE.replace(' at <span data-re-identity="brokerage">Coralline Key Realty LLC</span>', '');
  const r = await checkVariant('fl-good', 'palmetto-team-fl', (h) => h, contactPage(noBrokerage));
  assert.deepEqual([r.exit, r.rules], [1, ['FL-IDENTITY']]);
  assert.deepEqual(flFindings(r), [['FL-IDENTITY', '/contact/', 'phone', 'marked', ['brokerage']]]);
  // The brokerage just above the contact area is still outside it.
  const above = await checkVariant('fl-good', 'palmetto-team-fl', (h) => h, contactPage(`<p><span data-re-identity="brokerage">Coralline Key Realty LLC</span></p>\n${noBrokerage}`));
  assert.deepEqual([above.exit, above.rules], [1, ['FL-IDENTITY']]);
  assert.deepEqual(flFindings(above), [['FL-IDENTITY', '/contact/', 'phone', 'marked', ['brokerage']]]);
});

test('fl-good contact page, the brokerage in an outer contact area but not in the innermost one around the phone line: FL-IDENTITY (marked)', async () => {
  const inner = NESTED_LINE.replace(' at <span data-re-identity="brokerage">Coralline Key Realty LLC</span>', '').replace('<section data-re-contact-area>', '<div data-re-contact-area>').replace('</section>', '</div>');
  const outer = `<section data-re-contact-area>\n<p><span data-re-identity="brokerage">Coralline Key Realty LLC</span></p>\n${inner}\n</section>`;
  const r = await checkVariant('fl-good', 'palmetto-team-fl', (h) => h, contactPage(outer));
  assert.deepEqual([r.exit, r.rules], [1, ['FL-IDENTITY']]);
  assert.deepEqual(flFindings(r), [['FL-IDENTITY', '/contact/', 'phone', 'marked', ['brokerage']]]);
});

test('fl-good contact page, the r2-fl-nested-line block with its marks taken off: FL-IDENTITY-UNMARKED as before', async () => {
  const unmarked = NESTED_LINE.replace('<section data-re-contact-area>', '<section>').replace('<p data-re-identity="line">', '<p>');
  const r = await checkVariant('fl-good', 'palmetto-team-fl', (h) => h, contactPage(unmarked));
  assert.deepEqual([r.exit, r.rules], [1, ['FL-IDENTITY-UNMARKED']]);
  assert.deepEqual(flFindings(r), [['FL-IDENTITY-UNMARKED', '/contact/', 'phone', 'unmarked', ['brokerage']]]);
});
