// Reg Z scope cases (the compliance.reg-z family). Moved from compliance-page-wide.test.js in Phase 2 Step 7.2 and
// rewritten in Step 7.4 (plan/phase2/stage7.md, D-017, D-018): an ad's scope comes only from its `data-re-ad`
// mark, so the review-round shapes (c5 container divs, c6 cards, c7 a card's own header, c9 terms lists, c12 a
// terms ul in main's lone container, c14 8,000 runs, c18 a rate and its APR in two paragraphs) pass inside a mark
// and keep a payment-only mark a REGZ-TRIGGER blocker whatever wrapper surrounds it; outside every mark the run
// and the page are the two readings, so the same shapes give REGZ-TRIGGER-UNMARKED (confirm) or the confirm rules
// where the page supplies what the run lacks, and REGZ-TRIGGER where the page lacks it too
// (docs/contracts/compliance-markup.md § Scope marks, § Adjacency and block scope).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { pageFromHtml } from '../src/checks/compliance/markup.js';
import { regZ, REGZ_RULE, REGZ_TERM_RULE, REGZ_RATE_RULE } from '../src/checks/compliance/reg-z.js';
import {
  checkVariant, VARIANTS, container, containerRow, noMain, wrap, skipLink, noLandmarks,
} from './helpers/scope-variants.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';

const TWIN = 'REGZ-TRIGGER-UNMARKED';
const regzOf = (r) => r.report.findings.filter((f) => f.rule.startsWith('REGZ-'));
const ruleReading = (r) => regzOf(r).map((f) => [f.rule, f.evidence.reading]);
const FULL = `Example for a $420,000 home: with 10% down ($42,000), a 30-year fixed-rate loan has 360 monthly payments
of $2,388. 6.875% APR. The rate is fixed and will not increase.`;
const ALL_MISSING = { missing: ['down_payment', 'repayment_terms', 'apr', 'rate_change'] };
/** Add `data-re-ad="financing"` to the first start tag of an HTML snippet. */
const ad = (html) => html.replace(/^<(\w+)/, '<$1 data-re-ad="financing"');

// ---- c5: the payment and a full example two paragraphs apart in main -----------------------------------

const C5 = (mark) => `<p>14 Heron Way, Port Alder: own it for a payment of $1,850 a month.</p>
<p>The cottage sits two streets from the marsh.</p>
<p>${FULL}</p>
`.replace(/<p>(14 Heron|Example)/g, mark ? '<p data-re-ad="financing">$1' : '<p>$1');
for (const [label, variant] of [['as built', (h) => h], ['container div in main', container], ['container and row divs in main', containerRow]]) {
  test(`c5 (${label}): each example in its own data-re-ad gives REGZ-TRIGGER on the payment; unmarked, REGZ-TRIGGER-UNMARKED`, async () => {
    const edit = (mark) => ({ 'index.html': (h) => h.replace(/<section>[\s\S]*<\/section>\n/, C5(mark)) });
    const marked = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', variant, edit(true));
    assert.deepEqual([marked.exit, marked.rules], [1, [REGZ_RULE]]);
    assert.deepEqual(regzOf(marked).map((f) => [f.rule, f.evidence.reading, f.evidence.scope, f.evidence.triggers.map((t) => t.phrase)]),
      [[REGZ_RULE, 'marked', 'p', ['payment of $1,850']]]);
    const loose = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', variant, edit(false));
    assert.deepEqual([loose.exit, loose.rules], [1, [TWIN]]);
    const [f, ...rest] = regzOf(loose);
    assert.deepEqual(rest, []);
    assert.deepEqual([f.rule, f.severity, f.evidence.reading, f.evidence.scope, f.evidence.narrow, f.evidence.wide],
      [TWIN, 'confirm', 'unmarked', null, ALL_MISSING, {}]);
    assert.match(f.message, /the page states them elsewhere, but no data-re-ad mark puts them in one ad with it/);
  });
}

// ---- c12, c9a, c9b, c9c: a fully disclosed terms list ---------------------------------------------------

const TERMS = ['A $420,000 home with 10% down ($42,000)', '360 monthly payments of $2,388', '6.875% APR; the rate is fixed and will not increase'];
const SHAPES = {
  c12: `<div class="container"><div class="terms"><ul>${TERMS.map((t) => `<li>${t}</li>`).join('')}</ul></div></div>`,
  c9a: `<ul class="terms">${TERMS.map((t) => `<li>${t}</li>`).join('')}</ul>`,
  c9b: `<ul class="terms">${TERMS.map((t) => `<li><img src="/check.svg" alt="">${t}</li>`).join('')}</ul>`,
  c9c: `<ul class="terms">${TERMS.map((t) => `<li><span class="k">Term</span><div class="v">${t}</div></li>`).join('')}</ul>`,
};
const atTop = (html) => ({ 'index.html': (h) => h.replace('<h1>', `${html}\n<h1>`) });
for (const [label, shape] of Object.entries(SHAPES)) {
  test(`${label}: a fully disclosed terms list in tx-good passes inside a data-re-ad; unmarked, each line lacking the others is REGZ-TRIGGER-UNMARKED`, async () => {
    const marked = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop(ad(shape)));
    assert.deepEqual(regzOf(marked), []);
    assert.deepEqual([marked.exit, marked.rules], [0, []]);
    const loose = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop(shape));
    assert.deepEqual([loose.exit, loose.rules], [1, [TWIN]]);
    assert.deepEqual(regzOf(loose).map((f) => [f.rule, f.evidence.reading, f.evidence.triggers.map((t) => t.kind)]),
      [[TWIN, 'unmarked', ['down_payment']], [TWIN, 'unmarked', ['term', 'payment']]], 'the APR line has no trigger');
  });
}

test('c12 with the mark on main\'s lone container div (a mark is trusted wherever it sits): no Reg Z finding', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, {
    'index.html': (h) => h.replace('<a href="/">Maren Okafor, Port Alder Homes</a>', '<h1><a href="/">Maren Okafor, Port Alder Homes</a></h1>')
      .replace(/<main>[\s\S]*<\/main>/, `<main>${ad(SHAPES.c12)}</main>`),
  });
  assert.deepEqual(regzOf(r), []);
  assert.deepEqual([r.exit, r.rules], [0, []]);
});

// ---- c6: listing cards, card 1 a payment only and card 2 a full example ---------------------------------

const CARD_1 = '<h3>14 Heron Way</h3>\n<p>Own it for a payment of $1,850 a month.</p>';
const CARD_2 = `<h3>A full financing example</h3>\n<p>${FULL}</p>`;
for (const [label, tag, outer] of [['ul of li cards', 'li', 'ul'], ['article cards', 'article', 'div']]) {
  const cards = (mark) => {
    const open = mark ? `<${tag} data-re-ad="financing">` : `<${tag}>`;
    return `<${outer} class="cards">${open}${CARD_1}</${tag}>${open}${CARD_2}</${tag}></${outer}>\n`;
  };
  test(`c6 ${label}: each card its own data-re-ad gives REGZ-TRIGGER on card 1 only; unmarked, REGZ-TRIGGER-UNMARKED on card 1`, async () => {
    const edit = (mark) => ({ 'index.html': (h) => h.replace(/<section>[\s\S]*<\/section>\n/, cards(mark)) });
    const marked = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', (h) => h, edit(true));
    assert.deepEqual([marked.exit, marked.rules], [1, [REGZ_RULE]]);
    assert.deepEqual(regzOf(marked).map((f) => [f.evidence.scope, f.evidence.reading, f.evidence.triggers.map((t) => t.phrase)]), [[tag, 'marked', ['payment of $1,850']]]);
    const loose = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', (h) => h, edit(false));
    assert.deepEqual([loose.exit, loose.rules], [1, [TWIN]]);
    assert.deepEqual(regzOf(loose).map((f) => [f.rule, f.evidence.triggers.map((t) => t.phrase)]), [[TWIN, ['payment of $1,850']]]);
  });
}

// ---- c7: a fully disclosed financing card with its own <header> -----------------------------------------

const CARD = (mark) => `<div class="card"${mark ? ' data-re-ad="financing"' : ''}><header><h2>Financing example</h2></header>
<p>14 Heron Way, Port Alder: own it for a payment of $2,388 a month.</p>
<p>${FULL}</p></div>
`;
for (const [label, variant] of [['as built', (h) => h], ['no main', noMain], ['wrapper div and no main', (h) => wrap(noMain(h))], ['skip link and no landmarks', (h) => skipLink(noLandmarks(h))]]) {
  test(`c7 (${label}): the card marked passes; unmarked, its payment line is REGZ-TRIGGER-UNMARKED`, async () => {
    const edit = (mark) => ({ 'index.html': (h) => h.replace(/<section>[\s\S]*<\/section>\n/, CARD(mark)) });
    const marked = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', variant, edit(true));
    assert.deepEqual(regzOf(marked), []);
    assert.deepEqual([marked.exit, marked.rules], [0, []]);
    const loose = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', variant, edit(false));
    assert.deepEqual([loose.exit, ruleReading(loose)], [1, [[TWIN, 'unmarked']]]);
  });
}

// ---- c18a: a rate and its APR in two paragraphs of one section ------------------------------------------

test('c18a: a rate and its APR in two paragraphs pass inside one data-re-ad; unmarked, REGZ-RATE-NO-APR with apr_on_page', async () => {
  const C18A = '<section><p>Rates from 6.25%.</p><p>6.41% APR; the rate is fixed and will not increase.</p></section>';
  const marked = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop(ad(C18A)));
  assert.deepEqual([marked.exit, regzOf(marked)], [0, []]);
  const loose = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop(C18A));
  assert.deepEqual([loose.exit, loose.rules], [1, [REGZ_RATE_RULE]]);
  const [f] = regzOf(loose);
  assert.deepEqual([f.severity, f.evidence.reading, f.evidence.apr_on_page, f.evidence.rates, f.evidence.narrow, f.evidence.wide],
    ['confirm', 'unmarked', true, ['Rates from 6.25%'], { missing: ['apr', 'rate_change'] }, {}]);
  assert.match(f.message, /an APR elsewhere on the page is in no data-re-ad mark with it/);
});

// ---- the payment with no disclosure anywhere on the page ------------------------------------------------

test('an unmarked payment with no disclosure anywhere on the page is REGZ-TRIGGER (the problem holds under both readings)', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop('<p>Own it for a payment of $1,850 a month.</p>'));
  assert.deepEqual([r.exit, r.rules], [1, [REGZ_RULE]]);
  const [f] = regzOf(r);
  assert.deepEqual([f.severity, f.evidence.reading, f.evidence.narrow, f.evidence.wide], ['blocker', 'unmarked', ALL_MISSING, ALL_MISSING]);
  assert.match(f.message, /in the same block or anywhere else on the page \(12 CFR §1026\.24\(d\)\)\.$/);
});

test('an unmarked term stated alone stays REGZ-TERM-MENTION (a confirm rule keeps its id), with both readings in evidence', async () => {
  const r = await checkVariant('regz-unmarked-split', 'harbor-solo-tx', (h) => h, atTop('<p>The 30-year fixed averaged 6.5% this month.</p>'));
  assert.deepEqual(regzOf(r).filter((f) => f.rule === REGZ_TERM_RULE).map((f) => [f.evidence.reading, f.evidence.narrow, f.evidence.wide]),
    [['unmarked', ALL_MISSING, {}]]);
});

// ---- c14: 8,000 trigger runs in one list item ------------------------------------------------------------

const RULES = parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance/reg-z-triggers.yaml'), 'utf8')).rules;
/** Run the plugin alone over parsed pages with every Reg Z rule on, collecting its reports. */
function runRegZ(pages) {
  const rules = new Map(RULES.map((r) => [r.id, r]));
  const out = [];
  regZ.run({
    options: { command: 'check' }, dist: { pages }, rules: { get: (id) => rules.get(id) }, applies: () => true,
    report: (rule, f) => out.push({ rule, ...f }),
  });
  return out;
}

// Timed in this process's CPU time (user + system), not wall time, so a busy shared machine does not fail it; the
// bound guards against work that grows faster than the number of runs (review round 3, C14).
test('c14: one list item holding 8,000 trigger paragraphs is checked in well under 2 s, marked or not', () => {
  const para = '<p>Own it for a payment of $1,850 a month.</p>'.repeat(8000);
  for (const [label, li, want] of [['marked', `<li data-re-ad="financing">${para}</li>`, 1], ['unmarked', `<li>${para}</li>`, 8000]]) {
    const page = pageFromHtml(`<body><main><h1>Pay</h1><ul>${li}<li>Other</li></ul></main></body>`);
    const t0 = process.cpuUsage();
    const found = runRegZ([page]);
    const { user, system } = process.cpuUsage(t0);
    const ms = (user + system) / 1000;
    assert.ok(ms < 2000, `${label}: ${Math.round(ms)} ms of CPU time`);
    assert.equal(found.length, want, label);
    assert.ok(found.every((f) => f.rule === REGZ_RULE && f.evidence.reading === label), label);
    assert.equal(new Set(found.map((f) => f.key)).size, want, `${label}: keys stay unique`);
  }
});

// ---- the fixtures on wrapper variants: marks decide, wrappers do not --------------------------------------

for (const [label, variant] of VARIANTS) {
  test(`regz-payment-no-terms (${label}): REGZ-TRIGGER on the payment-only mark, not the fully disclosed one`, async () => {
    const r = await checkVariant('regz-payment-no-terms', 'harbor-solo-tx', variant);
    assert.deepEqual([r.exit, r.rules], [1, [REGZ_RULE]]);
    assert.deepEqual(regzOf(r).map((f) => [f.rule, f.location.page, f.evidence.scope, f.evidence.reading, f.evidence.triggers.map((t) => t.phrase)]),
      [[REGZ_RULE, '/', 'p', 'marked', ['payment of $1,850']]]);
  });

  test(`regz-rate-no-apr (${label}): only REGZ-RATE-NO-APR, for the rate mark without its APR`, async () => {
    const r = await checkVariant('regz-rate-no-apr', 'harbor-solo-tx', variant);
    assert.deepEqual([r.exit, r.rules], [1, [REGZ_RATE_RULE]]);
    assert.deepEqual(regzOf(r).map((f) => [f.location.page, f.evidence.scope, f.evidence.reading, f.evidence.rates]), [['/', 'section', 'marked', ['Rates from 6.25%']]]);
  });

  test(`regz-unmarked-split (${label}): only REGZ-TRIGGER-UNMARKED, for the payment`, async () => {
    const r = await checkVariant('regz-unmarked-split', 'harbor-solo-tx', variant);
    assert.deepEqual([r.exit, r.rules], [1, [TWIN]]);
    assert.deepEqual(regzOf(r).map((f) => [f.rule, f.evidence.reading, f.evidence.triggers.map((t) => t.phrase)]), [[TWIN, 'unmarked', ['payment of $1,850']]]);
  });
}

// ---- review round 5, C7/C11: a mark is judged from its own text, whatever blocks its phrases span ------------

const SPANNING = {
  'r2-regz-dl-marked': '<section data-re-ad="financing"><h2>Own 14 Heron Way</h2><dl><dt>Monthly payment</dt><dd>$1,850</dd><dt>Down payment</dt><dd>10%</dd></dl></section>',
  'r2-regz-estimate-marked': '<article data-re-ad="financing"><h2>412 Heron Way</h2><div class="est"><div class="label">Est. payment</div><div class="value">$2,150/mo</div></div></article>',
  'r2-regz-table-marked': '<table data-re-ad="financing"><tr><th>Payment</th><td>$1,850 a month</td></tr><tr><th>Term</th><td>30 years</td></tr></table>',
  'r2-regz-strong-marked': '<div data-re-ad="financing"><p>Own it for a monthly payment of</p><p><strong>$1,850</strong></p></div>',
  'C11 stat tiles': '<section data-re-ad="financing"><div class="stat"><div>3.5%</div><div>down payment</div></div><div class="stat"><div>$1,850</div><div>monthly payment</div></div></section>',
  'C11 dl with colons': '<section data-re-ad="financing"><dl><dt>Down payment:</dt><dd>$10,000</dd><dt>Payment:</dt><dd>$1,850 a month</dd></dl></section>',
};
for (const [label, html] of Object.entries(SPANNING)) {
  test(`${label}: a trigger split over blocks of one data-re-ad is REGZ-TRIGGER (marked)`, async () => {
    const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop(html));
    assert.deepEqual([r.exit, r.rules], [1, [REGZ_RULE]]);
    const [f, ...rest] = regzOf(r);
    assert.deepEqual(rest, [], 'one finding per mark');
    assert.deepEqual([f.rule, f.severity, f.evidence.reading, f.evidence.scope], [REGZ_RULE, 'blocker', 'marked', html.match(/^<(\w+)/)[1]]);
    assert.ok(f.evidence.triggers.every((t) => !t.phrase.includes('\n')), 'phrases are reported on one line');
  });
}

test('r2-regz-rate-dd-marked: a rate split over a dt and its dd in a data-re-ad is REGZ-RATE-NO-APR (marked)', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop('<dl data-re-ad="financing"><dt>Rates from</dt><dd>6.25%</dd></dl>'));
  assert.deepEqual([r.exit, r.rules], [1, [REGZ_RATE_RULE]]);
  assert.deepEqual(regzOf(r).map((f) => [f.evidence.reading, f.evidence.scope, f.evidence.rates]), [['marked', 'dl', ['Rates from 6.25%']]]);
});

const FULL_SPLIT = {
  'stat tiles': `<section data-re-ad="financing"><div class="stat"><div>10%</div><div>down payment</div></div>
<div class="stat"><div>$2,388</div><div>monthly payment</div></div><div class="stat"><div>360</div><div>monthly payments</div></div>
<div class="stat"><div>6.875%</div><div>APR</div></div><div class="stat"><div>Fixed rate</div><div>will not increase</div></div></section>`,
  dl: `<section data-re-ad="financing"><dl><dt>Down payment:</dt><dd>$42,000 (10%)</dd><dt>Payment:</dt><dd>$2,388 a month</dd>
<dt>Term:</dt><dd>360 monthly payments</dd><dt>APR:</dt><dd>6.875%</dd><dt>Rate:</dt><dd>fixed rate; it will not increase</dd></dl></section>`,
};
for (const [label, html] of Object.entries(FULL_SPLIT)) {
  test(`a marked ${label} ad with the down payment, term, APR and rate-change lines in other blocks of the mark passes`, async () => {
    const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop(html));
    assert.deepEqual([r.exit, regzOf(r)], [0, []]);
  });
}

test('a nested data-re-ad keeps its text: the outer mark is judged without it', async () => {
  const html = `<section data-re-ad="financing"><p>Own it for a payment of $1,850 a month.</p>
<div data-re-ad="financing"><p>${FULL}</p></div></section>`;
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop(html));
  assert.deepEqual([r.exit, r.rules], [1, [REGZ_RULE]]);
  assert.deepEqual(regzOf(r).map((f) => [f.evidence.scope, f.evidence.triggers.map((t) => t.phrase)]), [['section', ['payment of $1,850']]]);
});

test('r2-regz-dl-unmarked: a trigger split over unmarked blocks gives a finding (exit 1), never a silent pass', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h,
    atTop('<section><h2>Own 14 Heron Way</h2><dl><dt>Monthly payment</dt><dd>$1,850</dd></dl></section>'));
  assert.deepEqual([r.exit, r.rules], [1, [REGZ_RULE]], 'tx-good states no disclosure anywhere');
  const [f] = regzOf(r);
  assert.deepEqual([f.evidence.reading, f.evidence.scope, f.evidence.triggers.map((t) => t.phrase), f.evidence.narrow, f.evidence.wide],
    ['unmarked', null, ['payment $1,850'], ALL_MISSING, ALL_MISSING]);
  // With the disclosures elsewhere on the page, the twin.
  const twin = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h,
    atTop(`<section><h2>Own 14 Heron Way</h2><dl><dt>Monthly payment</dt><dd>$1,850</dd></dl></section>\n<p>${FULL}</p>`));
  assert.deepEqual([twin.exit, twin.rules], [1, [TWIN]]);
  // A full example split over unmarked blocks: no run holds a trigger, so its narrow reading is the phrase alone and
  // the page's disclosures give the confirm twin, never a pass and never a blocker.
  const full = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop(FULL_SPLIT.dl.replace(' data-re-ad="financing"', '')));
  // (The "360 monthly payments" dd is a term alone in its run: REGZ-TERM-MENTION, as before.)
  assert.deepEqual([full.exit, full.rules], [1, [REGZ_TERM_RULE, TWIN]]);
  const spanned = regzOf(full).filter((x) => x.rule === TWIN);
  assert.deepEqual(spanned.map((x) => [x.evidence.reading, x.evidence.triggers.map((t) => t.phrase)]), [
    ['unmarked', ['Down payment: $42,000', 'payment: $42,000']], ['unmarked', ['Payment: $2,388']],
  ], 'one unit per stretch of runs a phrase spans (a dt and its dd)');
  assert.match(spanned[0].message, /in one block \(its words sit in different blocks\); the page states them elsewhere/);
});

test('a rate split over unmarked blocks is REGZ-RATE-NO-APR (unmarked)', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop('<dl><dt>Rates from</dt><dd>6.25%</dd></dl>'));
  assert.deepEqual([r.exit, r.rules], [1, [REGZ_RATE_RULE]]);
  assert.deepEqual(regzOf(r).map((f) => [f.evidence.reading, f.evidence.rates, f.evidence.apr_on_page]), [['unmarked', ['Rates from 6.25%'], false]]);
  const cap = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop('<dl><dt>Cap rates from</dt><dd>5.5%</dd></dl>'));
  assert.deepEqual(regzOf(cap), [], 'an exclusion in the same run still applies');
});

// ---- review round 5, C8/C12: rate exclusions stop at a dash, a line break and an element boundary -----------

const RATE_COPY = {
  'r2-regz-rate-dash': '<section><h2>Buy with us</h2><p>No lender fees - rates from 5.99% this week.</p></section>',
  'r2-regz-rate-br': '<section><h2>Buy with us</h2><p>No lender fees<br>Rates from 5.99% this week.</p></section>',
  'strong badge': '<section><h2>Buy with us</h2><p><strong>No lender fees</strong> Rates from 5.99% this week.</p></section>',
};
for (const [label, html] of Object.entries(RATE_COPY)) {
  for (const mark of [false, true]) {
    const form = mark ? 'marked' : 'unmarked';
    test(`${label} (${form}): the rate after an exclusion word in another clause is REGZ-RATE-NO-APR`, async () => {
      const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h, atTop(mark ? ad(html) : html));
      assert.deepEqual([r.exit, r.rules], [1, [REGZ_RATE_RULE]]);
      assert.deepEqual(regzOf(r).map((f) => [f.evidence.reading, f.evidence.rates.map((p) => p.toLowerCase())]), [[form, ['rates from 5.99%']]]);
    });
  }
}

test('the strong badge in its own p, as the judge ran it: <section data-re-ad><p><strong>No lender fees</strong> Rates from 5.99% ...', async () => {
  const r = await checkVariant('tx-good', 'harbor-solo-tx', (h) => h,
    atTop('<section data-re-ad="financing"><p><strong>No lender fees</strong> Rates from 5.99% this week.</p></section>'));
  assert.deepEqual([r.exit, r.rules], [1, [REGZ_RATE_RULE]]);
});
