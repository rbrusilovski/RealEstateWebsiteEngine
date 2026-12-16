// Phase 2 Step 4.3: the "free" claims linter (NAR-12-1 in data/compliance/nar-code.yaml, compliance.free-claims)
// and the Regulation Z trigger check (REGZ-TRIGGER in data/compliance/reg-z-triggers.yaml, compliance.reg-z).
// "Free consultation" in a service line is flagged (confirm) and the guards ("toll-free", "feel free" ...) are
// not; a payment example with full terms in its data-re-ad mark passes, a trigger without them in its mark is a
// blocker (Stage 7 Step 7.4: the ad scope comes only from the mark; outside every mark the run and the page are
// the two readings, giving REGZ-TRIGGER-UNMARKED where only the page has the disclosures).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { freeClaims, lintFreeClaims, FREE_CLAIMS_PLUGIN_ID, FREE_CLAIMS_RULE } from '../src/checks/compliance/free-claims.js';
import {
  regZ, regZUnits, lintRegZ, lintRate, templatePattern, termOnly, REGZ_PLUGIN_ID, REGZ_RULE, REGZ_TERM_RULE, REGZ_RATE_RULE,
  REGZ_DISCLOSURES, REGZ_TWINS,
} from '../src/checks/compliance/reg-z.js';
import { markScope, pageFromHtml, textRuns } from '../src/checks/compliance/markup.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const TX = fixture('clients/harbor-solo-tx'); // a REALTOR® member
const FL = fixture('clients/palmetto-team-fl'); // not a member
const TWIN = 'REGZ-TRIGGER-UNMARKED';
const OURS = new Set([FREE_CLAIMS_RULE, REGZ_RULE, REGZ_TERM_RULE, REGZ_RATE_RULE, TWIN]);
const ids = (findings) => [...new Set(findings.map((f) => f.rule))].sort();
const load = (f) => parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance', f), 'utf8'));
const NAR = load('nar-code.yaml');
const REGZ = load('reg-z-triggers.yaml');
const FREE = NAR.rules.find((r) => r.id === FREE_CLAIMS_RULE);
const TRIGGER = REGZ.rules.find((r) => r.id === REGZ_RULE);
const TERM = REGZ.rules.find((r) => r.id === REGZ_TERM_RULE);
const RATE = REGZ.rules.find((r) => r.id === REGZ_RATE_RULE);
const free = (text) => lintFreeClaims(text, FREE.params).map((m) => m.phrase);

const FULL_TERMS = 'Example for a $420,000 home: with 10% down ($42,000), a 30-year fixed-rate loan has 360 monthly payments of $2,388. 6.875% APR. The rate is fixed and will not increase.';
/** Add `data-re-ad="financing"` to every start tag of these names in an HTML snippet (one mark per element). */
const ad = (html, tags = ['section', 'article', 'aside', 'ul', 'ol', 'dl']) => html.replace(new RegExp(`<(${tags.join('|')})>`, 'g'), '<$1 data-re-ad="financing">');
const GOOD = { [TX]: 'tx-good', [FL]: 'fl-good' };

/**
 * Check a state's good page set (tx-good or fl-good, which pass on their own) with `snippet` added at the top
 * of the homepage's <main>, against its site (or with no --site), in process.
 */
async function checkHome(snippet, site = TX, { withSite = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-free-regz-'));
  try {
    fs.cpSync(fixture(`html/compliance/${GOOD[site]}/dist`), dir, { recursive: true });
    const index = path.join(dir, 'index.html');
    fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace('<main>', `<main>\n${snippet}`));
    const r = await main(['check', dir, ...(withSite ? ['--site', site] : []), '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, findings: report.findings.filter((f) => OURS.has(f.rule)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const byPhrase = (findings) => findings.map((f) => [f.evidence.phrase, f.evidence.occurrences]).sort((a, b) => a[0].localeCompare(b[0]));

// ---- data ---------------------------------------------------------------------------------------------

test('NAR-12-1 (nar-code.yaml version 2; 3 since Step 5.2; 4 since Step 5.4) and REGZ-TRIGGER (reg-z-triggers.yaml) carry their producer, severity and primary source', () => {
  assert.equal(NAR.meta.version, 6, 'Step 4.3 made it 2; Step 5.2 adds 12-7 and the listing rules; Step 5.4 the staleness rules; Step 6.4 knowledge paths; Step 7.3 the twins');
  assert.deepEqual([FREE.check, FREE.severity, FREE.confidence, FREE.non_suppressible], [FREE_CLAIMS_PLUGIN_ID, 'confirm', 'primary', true], 'a copy linter flags (plan A5)');
  assert.equal(FREE.sources[0].url, 'https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12');
  assert.equal(FREE.sources[0].evidence_label, 'P');
  for (const p of ['free', 'no cost to you', 'seller pays']) assert.ok(FREE.params.phrases.includes(p), p);
  for (const g of ['toll-free', 'feel free', 'carefree', 'free of', 'freeway']) assert.ok(FREE.params.guards.includes(g), g);
  // version 2 since Step 6.4 (knowledge paths); 3 since review round 1 C1 (REGZ-TERM-MENTION); 4 since the
  // round-2 rate research (REGZ-RATE-NO-APR, D-014)
  // 6 since Step 7.3 (REGZ-TRIGGER-UNMARKED); 7 since Step 7.4 (rate exclusions read across spaces or hyphens only);
  // 8 since review round 5 C1 (fix text names the data-re-ad mark)
  assert.deepEqual([REGZ.meta.id, REGZ.meta.kind, REGZ.meta.version], ['reg-z-triggers', 'rules', 8]);
  assert.deepEqual([TRIGGER.check, TRIGGER.severity, TRIGGER.confidence, TRIGGER.non_suppressible], [REGZ_PLUGIN_ID, 'blocker', 'primary', true]);
  assert.deepEqual([TERM.check, TERM.severity, TERM.confidence, TERM.non_suppressible, TERM.params], [REGZ_PLUGIN_ID, 'confirm', 'primary', true, undefined],
    'a term stated alone is acknowledgeable; it reads the templates of REGZ-TRIGGER');
  assert.deepEqual([TERM.sources[0].url, TERM.sources[0].evidence_label, TERM.knowledge], [TRIGGER.sources[0].url, 'P', ['knowledge/compliance/overview.md']]);
  assert.equal(TRIGGER.sources[0].url, 'https://www.consumerfinance.gov/rules-policy/regulations/1026/24/');
  assert.equal(TRIGGER.sources[0].evidence_label, 'P');
  assert.deepEqual(Object.keys(TRIGGER.params.triggers), ['down_payment', 'term', 'payment', 'finance_charge']);
  assert.deepEqual(Object.keys(TRIGGER.params.disclosures), ['apr', 'rate_change']);
  assert.deepEqual(REGZ_DISCLOSURES.map((d) => d.id), ['down_payment', 'repayment_terms', 'apr', 'rate_change']);
});

/** Step 7.3 (D-019): a twin is its base rule's confirm copy: same producer, scope, sources and note; no params. */
function assertTwin(base, twin) {
  assert.ok(base && twin, `${base?.id}: twin missing`);
  assert.equal(twin.id, `${base.id}-UNMARKED`);
  assert.deepEqual([twin.category, twin.check, twin.severity, twin.confidence, twin.non_suppressible, twin.params, twin.last_verified], ['compliance', base.check, 'confirm', 'primary', true, undefined, '2026-12-15'], twin.id);
  assert.deepEqual([twin.applies_to, twin.sources, twin.knowledge], [base.applies_to, base.sources, base.knowledge], twin.id);
  assert.match(twin.verify_note, new RegExp(`^Scope fallback twin of ${base.id} \\(D-017, D-018, D-019`), twin.id);
  assert.match(twin.fix, /template/, twin.id);
  assert.match(twin.fix, /acknowledge.*target naming the page/, twin.id);
}

test('both plugins are registered for check only, need no input, and own their rules', () => {
  const ids = defaultPlugins.map((p) => p.id);
  assert.ok(ids.includes(FREE_CLAIMS_PLUGIN_ID) && ids.includes(REGZ_PLUGIN_ID));
  for (const [p, rules, withParams] of [
    [freeClaims, [FREE_CLAIMS_RULE], [FREE_CLAIMS_RULE]],
    // Step 7.3: the REGZ-TRIGGER-UNMARKED twin is declared after the rules run loops over, with no params schema.
    [regZ, [REGZ_RULE, REGZ_TERM_RULE, REGZ_RATE_RULE, 'REGZ-TRIGGER-UNMARKED'], [REGZ_RULE, REGZ_RATE_RULE]],
  ]) {
    assert.deepEqual([p.inputs, p.commands, p.rules], [[], ['check'], rules]);
    assert.deepEqual(Object.keys(p.paramsSchemas), withParams, 'REGZ-TERM-MENTION reads the params of REGZ-TRIGGER');
    for (const id of withParams) assert.equal(typeof p.paramsSchemas[id], 'function');
  }
  assert.deepEqual(REGZ_TWINS, { [REGZ_RULE]: 'REGZ-TRIGGER-UNMARKED' });
  assertTwin(TRIGGER, REGZ.rules.find((r) => r.id === 'REGZ-TRIGGER-UNMARKED'));
});

// ---- "free" claims --------------------------------------------------------------------------------------

test('lintFreeClaims flags free, no-cost and seller-pays claims, the longer phrase winning', () => {
  assert.deepEqual(free('Book a free consultation with Maren.'), ['free']);
  assert.deepEqual(free('Our services are FREE to buyers.'), ['FREE']);
  assert.deepEqual(free('There is no cost to you; the seller pays.'), ['no cost to you', 'the seller pays']);
  assert.deepEqual(free('A no-cost, seller-paid home warranty.'), ['no-cost', 'seller-paid']);
  assert.deepEqual(free('Home valuations free of charge, at no cost.'), ['free of charge', 'at no cost']);
  assert.deepEqual(free('Get it for free.'), ['for free']);
  const [m] = lintFreeClaims('Ask about our Frée consultation', FREE.params);
  assert.deepEqual([m.term, m.phrase, m.index], ['free', 'Frée', 14], 'accents fold; the phrase is reported as written');
  assert.deepEqual(free('ﬁne print: ＦＲＥＥ'), ['free'], 'compatibility forms fold; the folded phrase is reported when lengths differ');
});

test('lintFreeClaims guards: toll-free, feel free, carefree, free of, freeway and the like give no claim', () => {
  for (const t of [
    'Call our toll-free number, 1-800-555-0123.', 'Call our toll free line.', 'Feel free to call any time.',
    'Carefree living by the marsh.', 'The title is free of liens.', 'Two minutes off the freeway.',
    'A hands-free smart lock and a smoke-free home.', 'Freedom to choose; a freestanding garage.', '',
  ]) assert.deepEqual(free(t), [], t);
});

test('check: "free consultation" in a service line is flagged (confirm, exit 1); the guards pass', async () => {
  const bad = await checkHome(('<section><h2>Buyer services</h2><ul><li>Free consultation and a market tour.</li><li>Feel free to call the toll-free line.</li></ul></section>'));
  assert.equal(bad.exit, 1);
  assert.deepEqual(ids(bad.findings), [FREE_CLAIMS_RULE]);
  const [f] = bad.findings;
  assert.equal(f.severity, 'confirm');
  assert.match(f.message, /"Free" on \/ may call a buyer's or seller's services free/);
  assert.deepEqual([f.evidence.term, f.evidence.phrase, f.evidence.occurrences, f.evidence.page_kind], ['free', 'Free', 1, 'home']);
  assert.equal(f.location.excerpt, 'Free consultation and a market tour.');
  const good = await checkHome('<p>Feel free to call our toll-free line; carefree living, free of HOA dues, near the freeway.</p>');
  assert.deepEqual([good.exit, good.findings], [0, []]);
});

test('check: NAR-12-1 is linted on every site, a non-member\'s too, and without --site; claims group per page', async () => {
  const body = '<p>No cost to you: the seller pays. Free buyer guide.</p><p>Free market report.</p>';
  const fl = await checkHome(body, FL);
  assert.deepEqual([fl.exit, ids(fl.findings)], [1, [FREE_CLAIMS_RULE]]);
  assert.deepEqual(byPhrase(fl.findings), [['Free', 2], ['No cost to you', 1], ['the seller pays', 1]]);
  const none = await checkHome(body, TX, { withSite: false });
  assert.deepEqual(ids(none.findings), [FREE_CLAIMS_RULE]);
});

// ---- Regulation Z -------------------------------------------------------------------------------------

test('templatePattern: # is a number, #% a percentage, $# a dollar amount; space or hyphen between words', () => {
  const t = (tpl, s) => (s.toLowerCase().match(templatePattern(tpl)) ?? [])[0] ?? null;
  assert.equal(t('# year mortgage', 'A 30-year mortgage'), '30-year mortgage');
  assert.equal(t('# year mortgage', 'A 30 year  mortgage'), '30 year  mortgage');
  assert.equal(t('$# down payment', 'Only $10,000.00 down payment'), '$10,000.00 down payment');
  assert.equal(t('#% apr', 'at 6.875 % APR'), '6.875 % apr');
  assert.equal(t('#% (apr)', '7.1% (APR)'), '7.1% (apr)');
  assert.equal(t('payment: $#', 'Est. payment: $2,450/mo'), 'payment: $2,450');
  assert.equal(t('# year mortgage', 'a 30-yearly mortgage'), null, 'whole words');
  assert.equal(t('$# down payment', '10,000 down payment'), null, 'a dollar amount needs $');
});

test('lintRegZ: a payment example with full terms passes; each trigger alone lacks the other disclosures', () => {
  const full = lintRegZ(FULL_TERMS, TRIGGER.params);
  assert.deepEqual(full.missing, []);
  assert.deepEqual(full.triggers.map((t) => t.kind), ['down_payment', 'term', 'term', 'payment']);
  const payment = lintRegZ('Own it for a payment of $1,850 a month.', TRIGGER.params);
  assert.deepEqual(payment.triggers.map((t) => [t.kind, t.phrase]), [['payment', 'payment of $1,850']]);
  assert.deepEqual(payment.missing, ['down_payment', 'repayment_terms', 'apr', 'rate_change']);
  assert.deepEqual(lintRegZ('Buy with 3.5% down!', TRIGGER.params).missing, ['repayment_terms', 'apr', 'rate_change']);
  assert.deepEqual(lintRegZ('A 15-year fixed at 5.9% APR, which may increase.', TRIGGER.params).missing, ['down_payment', 'repayment_terms']);
  assert.deepEqual(lintRegZ('A finance charge of $96,000 over the loan.', TRIGGER.params).triggers.map((t) => t.kind), ['finance_charge']);
});

test('lintRegZ: prices, rents, HOA dues, market moves and years of experience are not trigger terms', () => {
  for (const t of [
    'Listed at $420,000.', 'Rent: $2,000 per month.', 'HOA dues $250 per month.', 'Prices are 5% down from last year.',
    'Serving Port Alder buyers for 20 years.', 'Down payment assistance programs are available; ask a lender.', 'Low down payment options.',
  ]) assert.deepEqual(lintRegZ(t, TRIGGER.params).triggers, [], t);
});

test('textRuns (markup.js, the one definition; reg-z.js no longer re-exports it) and markScope: runs break at blocks; the ad scope is the innermost visible data-re-ad', async () => {
  const page = pageFromHtml(`<html><body><main>Lead text <section data-re-ad><h2>A</h2><p>One <b>two</b><br>three<img alt="pic"></p>
    <p style="display:none">hidden</p><div data-re-ad="financing"><p>inner</p></div></section>tail<p data-re-ad hidden>gone</p></main></body></html>`);
  const runs = textRuns(page);
  assert.equal((await import('../src/checks/compliance/reg-z.js')).textRuns, undefined, 'one definition, in markup.js');
  assert.deepEqual(runs.map((r) => [r.block.tagName, r.text]), [['main', 'Lead text'], ['h2', 'A'], ['p', 'One two\nthree pic'], ['p', 'inner'], ['main', 'tail']]);
  assert.equal(markScope(runs[2].block, 'ad').tagName, 'section');
  assert.equal(markScope(runs[3].block, 'ad').tagName, 'div', 'the innermost mark');
  assert.equal(markScope(runs[0].block, 'ad'), null, 'text outside every mark has no ad scope');
  assert.deepEqual(textRuns(pageFromHtml('<p>x</p>')).map((r) => r.text), ['x']);
});

test('regZUnits: every mark read as one text (nested marks left to the inner one), unmarked runs, and phrases split over unmarked runs (review round 5, C7, C11)', () => {
  const page = pageFromHtml(`<body><main><h1>Pay</h1>
<section data-re-ad><dl><dt>Monthly payment</dt><dd>$1,850</dd></dl><div data-re-ad><p>Rates from</p><p>6.25%</p></div></section>
<p>Own it for a payment of $2,100 a month.</p><p>Nothing here.</p>
<dl><dt>Rates from</dt><dd>5.5%</dd><dt>Payment:</dt><dd>$1,900</dd></dl><table><tr><th>Payment</th><td>$1,700</td></tr></table>
<section data-re-ad><p>No numbers.</p></section></main></body>`);
  const units = regZUnits(page, TRIGGER.params, RATE.params);
  const show = (u) => [u.kind, u.kind === 'mark' ? u.mark.tagName : u.run.block.tagName, u.triggers.map((t) => t.phrase), u.rates.map((r) => r.phrase)];
  assert.deepEqual(units.map(show), [
    ['mark', 'section', ['payment $1,850'], []],
    ['mark', 'div', [], ['Rates from 6.25%']],
    ['run', 'p', ['payment of $2,100'], []],
    ['mark', 'section', [], []],
    ['span', 'dt', [], ['Rates from 5.5%']],
    ['span', 'dt', ['Payment: $1,900'], []],
    ['span', 'th', ['Payment $1,700'], []],
  ]);
  assert.equal(units[0].triggers[0].line, 'Monthly payment $1,850', 'a split phrase quotes the runs it spans, on one line');
  assert.equal(units[2].triggers[0].line, 'Own it for a payment of $2,100 a month.', 'a phrase in one run quotes that run');
  assert.deepEqual(units[5].lint.missing, ['down_payment', 'repayment_terms', 'apr', 'rate_change'], 'a span\'s narrow reading is the phrase alone');
  assert.ok(units.every((u) => u.kind !== 'mark' || u.lint.disclosed), 'marks carry their own lint');
  assert.deepEqual(regZUnits(page, TRIGGER.params, null).flatMap((u) => u.rates), [], 'no rate params: no rates');
  assert.deepEqual(regZUnits(pageFromHtml('<p>x</p>'), TRIGGER.params, RATE.params), []);
});

test('check: a payment example with full terms in its block passes (exit 0), also split over child blocks of one data-re-ad', async () => {
  const one = await checkHome(`<section><h2>Financing example</h2><p>${FULL_TERMS}</p></section>`);
  assert.deepEqual([one.exit, one.findings], [0, []], 'unmarked, but the run holds every disclosure');
  const article = '<article><h2>Own it for a payment of $2,388 a month</h2><p>With 10% down, a 30-year fixed-rate loan: 360 monthly payments of $2,388.</p><p><small>6.875% annual percentage rate. The rate is fixed.</small></p></article>';
  const split = await checkHome(ad(article));
  assert.deepEqual([split.exit, split.findings], [0, []]);
  const loose = await checkHome(article);
  assert.deepEqual(loose.findings.map((f) => [f.rule, f.evidence.reading, f.evidence.triggers.map((t) => t.kind)]),
    [[TWIN, 'unmarked', ['payment']], [TWIN, 'unmarked', ['down_payment', 'term', 'term', 'payment']]], 'unmarked, each run lacks what the next one states');
});

test('check: a trigger without its disclosures in its data-re-ad is a blocker; a sibling mark\'s terms do not count; unmarked, the twin', async () => {
  const html = `<section><p>14 Heron Way: own it for a payment of $1,850 a month.</p></section><section><p>${FULL_TERMS}</p></section>`;
  const loose = await checkHome(html);
  assert.deepEqual([loose.exit, loose.findings.map((f) => [f.rule, f.severity, f.evidence.reading])], [1, [[TWIN, 'confirm', 'unmarked']]]);
  const r = await checkHome(ad(html));
  assert.equal(r.exit, 1);
  assert.deepEqual(ids(r.findings), [REGZ_RULE]);
  assert.equal(r.findings.length, 1);
  const [f] = r.findings;
  assert.equal(f.severity, 'blocker');
  assert.match(f.message, /^The page \/ states "payment of \$1,850", a Regulation Z trigger term, without the down payment, the terms of repayment .* and whether the APR may increase in the same ad \(its data-re-ad mark\) \(12 CFR §1026\.24\(d\)\)\.$/);
  assert.deepEqual(f.evidence.triggers, [{ kind: 'payment', phrase: 'payment of $1,850' }]);
  assert.deepEqual([f.evidence.missing, f.evidence.scope, f.evidence.reading], [['down_payment', 'repayment_terms', 'apr', 'rate_change'], 'section', 'marked']);
  assert.equal(f.location.excerpt, '14 Heron Way: own it for a payment of $1,850 a month.');
  assert.equal(typeof f.location.line, 'number');
});

test('check: hidden disclosures do not count, marked or not; text directly in main is its own run; no --site still checks', async () => {
  for (const html of [`<section><p>Just 5% down on a 30-year loan.</p><p hidden>${FULL_TERMS}</p></section>`,
    `<section data-re-ad><p>Just 5% down on a 30-year loan.</p><p hidden>${FULL_TERMS}</p></section>`]) {
    const hidden = await checkHome(html);
    assert.deepEqual(hidden.findings.map((f) => [f.rule, f.evidence.missing]), [[REGZ_RULE, ['repayment_terms', 'apr', 'rate_change']]], html);
    assert.deepEqual(hidden.findings[0].evidence.triggers.map((t) => t.kind), ['down_payment', 'term']);
  }
  const bare = await checkHome(`A payment of $1,850 a month.<p>${FULL_TERMS}</p>`, TX, { withSite: false });
  assert.deepEqual(bare.findings.map((f) => [f.rule, f.evidence.scope, f.evidence.reading]), [[TWIN, null, 'unmarked']]);
  const two = await checkHome('<section><p>A payment of $1,850 a month.</p></section><aside><p>A payment of $1,850 a month.</p></aside>');
  assert.equal(new Set(two.findings.map((f) => f.id)).size, 2, 'two scopes, two findings with distinct ids');
});

test('html/minimal and the base good fixtures give no NAR-12-1 or REGZ-TRIGGER finding', async () => {
  const r = await main(['check', fixture('html/minimal'), '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  assert.deepEqual(JSON.parse(r.stdout).findings.filter((f) => OURS.has(f.rule)), []);
  for (const [name, site] of [['tx-good', 'harbor-solo-tx'], ['fl-good', 'palmetto-team-fl']]) {
    const g = await main(['check', fixture(`html/compliance/${name}/dist`), '--site', fixture(`clients/${site}`), '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.deepEqual(JSON.parse(g.stdout).findings.filter((f) => OURS.has(f.rule)), [], name);
  }
});

// ---- review round 1 C1: a term of repayment stated alone (market commentary) is acknowledgeable ---------

const MARKET = 'The 30-year fixed averaged 6.5% this month, down from 6.8% in October.';
const ACK = { rule: REGZ_TERM_RULE, by: 'Fixture Broker', role: 'broker', date: '2026-12-15', note: 'Market commentary, not an ad for credit.' };

/**
 * Add a `post` page (/posts/market-update/) to a copy of tx-good whose main holds `paragraph` in place of the
 * intro line, optionally acknowledge in a copy of harbor-solo-tx's site.yaml, and run `check --only
 * compliance.reg-z` and the full `check` in process.
 */
async function checkPost(paragraph, acks = null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-regz-post-'));
  const site = copyFixture(TX);
  try {
    fs.cpSync(fixture('html/compliance/tx-good/dist'), dir, { recursive: true });
    const home = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const post = home.replace('content="home"', 'content="post"')
      .replace('<p>Maren Okafor helps Port Alder families buy and sell homes near the marsh.</p>', `<p>${paragraph}</p>`);
    fs.mkdirSync(path.join(dir, 'posts/market-update'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'posts/market-update/index.html'), post);
    if (acks) editYaml(path.join(site, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], { acknowledged: acks }));
    const run = async (extra) => {
      const r = await main(['check', dir, '--site', site, ...extra, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
      const report = JSON.parse(r.stdout);
      return { exit: r.exitCode, report, findings: report.findings.filter((f) => OURS.has(f.rule)) };
    };
    return { only: await run(['--only', REGZ_PLUGIN_ID]), full: await run([]) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    removeCopy(site);
  }
}

test('termOnly: a scope whose only triggers are terms of repayment; any payment, down payment or finance charge is not', () => {
  const kinds = (t) => lintRegZ(t, TRIGGER.params).triggers;
  assert.equal(termOnly(kinds(MARKET)), true);
  assert.equal(termOnly(kinds('A 30-year mortgage is common in Port Alder.')), true);
  assert.equal(termOnly(kinds('A 30-year loan with 5% down.')), false);
  assert.equal(termOnly(kinds('A 30-year loan: payments of $1,850.')), false);
  assert.equal(termOnly(kinds('A 30-year loan, finance charge of $96,000.')), false);
  assert.equal(termOnly([]), false);
});

test('C1: market commentary on a post page gives REGZ-TERM-MENTION (confirm, exit 1); an acknowledgment clears it (exit 0)', async () => {
  const before = await checkPost(MARKET);
  for (const r of [before.only, before.full]) {
    assert.equal(r.exit, 1);
    assert.deepEqual(r.findings.map((f) => [f.rule, f.severity, f.status, f.location.page]), [[REGZ_TERM_RULE, 'confirm', 'open', '/posts/market-update/']]);
  }
  const [f] = before.only.findings;
  assert.deepEqual(f.evidence.triggers, [{ kind: 'term', phrase: '30-year fixed' }]);
  assert.deepEqual([f.evidence.missing, f.evidence.page_kind], [['down_payment', 'repayment_terms', 'apr', 'rate_change'], 'post']);
  assert.match(f.message, /^The page \/posts\/market-update\/ states "30-year fixed", a term of repayment, .*the broker of record can acknowledge it\.$/);
  const after = await checkPost(MARKET, [ACK]);
  for (const r of [after.only, after.full]) {
    assert.equal(r.exit, 0);
    assert.deepEqual(r.findings.map((x) => [x.rule, x.status]), [[REGZ_TERM_RULE, 'acknowledged']]);
    assert.deepEqual(r.report.findings.filter((x) => x.rule === 'ACK-UNUSED'), []);
  }
  const mortgage = await checkPost('A 30-year mortgage is common in Port Alder.');
  assert.deepEqual([mortgage.only.exit, mortgage.only.findings.map((x) => [x.rule, x.severity])], [1, [[REGZ_TERM_RULE, 'confirm']]]);
});

test('C1: a payment or down-payment example stays a REGZ-TRIGGER blocker, also next to a term; an acknowledgment does not clear it', async () => {
  const pay = await checkPost('A 30-year fixed for a payment of $1,850 a month.', [ACK, { ...ACK, rule: REGZ_RULE }]);
  assert.equal(pay.only.exit, 1);
  assert.deepEqual(pay.only.findings.map((f) => [f.rule, f.severity, f.status]), [[REGZ_RULE, 'blocker', 'open']]);
  assert.deepEqual(pay.only.findings[0].evidence.triggers.map((t) => t.kind), ['term', 'payment']);
  const down = await checkPost('Buy with 3.5% down on a 30-year loan.');
  assert.deepEqual(down.only.findings.map((f) => [f.rule, f.severity]), [[REGZ_RULE, 'blocker']]);
  const fixtureRun = await main(['check', fixture('html/compliance/regz-payment-no-terms/dist'), '--site', TX, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  const findings = JSON.parse(fixtureRun.stdout).findings.filter((x) => OURS.has(x.rule));
  assert.equal(fixtureRun.exitCode, 1);
  assert.deepEqual(findings.map((x) => [x.rule, x.severity, x.evidence.triggers.map((t) => t.phrase)]), [[REGZ_RULE, 'blocker', ['payment of $1,850']]]);
});

// ---- list items share their list as one ad scope -------------------------------------------------------

// Each line alone lacks the others; the list as a whole states every disclosure.
const BULLETS = ['Payment of $1,850 a month', 'With 20% down', '30-year term', '6.9% APR, may increase'];
const bulleted = (items) => `<section><h2>Own 14 Heron Way</h2><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul></section>`;
const bulletedBare = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;

test('a compliant ad listed as bullet points in one data-re-ad passes; the same list without its APR line is a REGZ-TRIGGER blocker', async () => {
  for (const html of [bulleted(BULLETS), bulletedBare(BULLETS), `<ol>${BULLETS.map((b) => `<li><p>${b}</p></li>`).join('')}</ol>`]) {
    const ok = await checkHome(ad(html, ['section', 'ul', 'ol']));
    assert.deepEqual([ok.exit, ok.findings], [0, []], html);
  }
  for (const [html, scope] of [[bulleted(BULLETS.slice(0, 3)), 'section'], [bulletedBare(BULLETS.slice(0, 3)), 'ul']]) {
    const bad = await checkHome(ad(html, ['section', 'ul']).replace(/(<section[^>]*>[\s\S]*)<ul data-re-ad="financing">/, '$1<ul>'));
    assert.equal(bad.exit, 1, html);
    assert.deepEqual(bad.findings.map((f) => [f.rule, f.severity, f.evidence.scope, f.evidence.missing]), [[REGZ_RULE, 'blocker', scope, ['apr', 'rate_change']]], html);
  }
  // Unmarked, each line is its own run: the page holds the other lines' disclosures, so the payment and down
  // payment lines are the confirm twin and the term line alone REGZ-TERM-MENTION.
  const loose = await checkHome(bulletedBare(BULLETS));
  assert.deepEqual(loose.findings.map((f) => [f.rule, f.evidence.reading, f.evidence.triggers[0].kind]).sort(),
    [[REGZ_TERM_RULE, 'unmarked', 'term'], [TWIN, 'unmarked', 'down_payment'], [TWIN, 'unmarked', 'payment']]);
  const dl = await checkHome(ad('<dl><dt>Payment</dt><dd>Payment of $1,850 a month</dd><dt>Down</dt><dd>With 20% down</dd><dt>Term</dt><dd>30-year term</dd><dd>6.9% APR, may increase</dd></dl>'));
  assert.deepEqual([dl.exit, dl.findings], [0, []], 'a definition list in one mark is one ad too');
  const twoLists = await checkHome(ad(`${bulletedBare(BULLETS.slice(0, 3))}<ul><li>6.9% APR, may increase</li></ul>`));
  assert.deepEqual(twoLists.findings.map((f) => [f.rule, f.evidence.missing]), [[REGZ_RULE, ['apr', 'rate_change']]], 'another mark is another ad');
  // "$1,850 a month" and "20% down" match no template (prices, rents and market moves must not trigger), so
  // this wording shows only its term: an acknowledgeable REGZ-TERM-MENTION, not a blocker.
  const plain = await checkHome(ad(bulletedBare(['$1,850 a month', '20% down', '30-year term', '6.9% APR, may increase'])));
  assert.deepEqual([plain.exit, plain.findings.map((f) => [f.rule, f.evidence.missing])], [1, [[REGZ_TERM_RULE, ['down_payment', 'repayment_terms']]]]);
});

// ---- round-2 research: a rate stated alone needs the APR (12 CFR §1026.24(c)) --------------------------

const rates = (text) => lintRate(text, RATE.params).map((m) => m.phrase);

test('REGZ-RATE-NO-APR (reg-z-triggers.yaml version 4; 5 since review round 3): confirm, primary, all pages, own params and §1026.24(c) sources', () => {
  assert.deepEqual([RATE.check, RATE.severity, RATE.confidence, RATE.non_suppressible, RATE.applies_to],
    [REGZ_PLUGIN_ID, 'confirm', 'primary', true, { pages: ['all'] }], 'acknowledgeable: commentary is not an ad (comment 2(a)(2)-1.ii.E)');
  assert.deepEqual(Object.keys(RATE.params), ['rate_statements', 'rate_exclusions']);
  assert.deepEqual([RATE.sources[0].url, RATE.sources[0].evidence_label, RATE.sources[0].locator.startsWith('§1026.24(c)')],
    ['https://www.consumerfinance.gov/rules-policy/regulations/1026/24/', 'P', true]);
  assert.deepEqual(RATE.knowledge, ['knowledge/compliance/overview.md']);
  for (const t of ['#% interest rate', 'rates from #%', 'rates as low as #%', '#% fixed rate', 'rate fixed at #%', 'rate is fixed at #%',
    'rates fixed at #%', '#% fixed for # years', 'financing at #%', 'bought down to #%']) {
    assert.ok(RATE.params.rate_statements.includes(t), t);
  }
  for (const bare of ['#% rate', 'rate of #%', '#% interest']) assert.ok(!RATE.params.rate_statements.includes(bare), bare);
  for (const loose of ['#% fixed', 'fixed at #%', '#% financing']) assert.ok(!RATE.params.rate_statements.includes(loose), `${loose} (review round 3, C10)`);
  for (const w of ['fee', 'fees', 'price', 'dues', 'commission', 'tax', 'rent']) assert.ok(RATE.params.rate_exclusions.includes(w), w);
  for (const triggers of Object.values(TRIGGER.params.triggers)) assert.ok(!triggers.some((t) => /\brates?\b/.test(t)), 'a rate is not a §1026.24(d)(1) trigger');
});

test('lintRate: stated rates of finance charge match, overlapping templates once, as written', () => {
  assert.deepEqual(rates('Rates from 6.25% this week.'), ['Rates from 6.25%']);
  assert.deepEqual(rates('A 6.25% interest rate on a 30-year fixed.'), ['6.25% interest rate']);
  assert.deepEqual(rates('A 30-year loan with the rate fixed at 6.25%.'), ['rate fixed at 6.25%']);
  assert.deepEqual(rates('5/1 ARM: 5.5% intro rate.'), ['5.5% intro rate']);
  assert.deepEqual(rates('Seller credit: bought down to 4.99%!'), ['bought down to 4.99%']);
  assert.deepEqual(rates('Mortgage rates as low as 5.875 %.'), ['Mortgage rates as low as 5.875 %']);
  assert.deepEqual(rates('Interest rates from 6% and financing from 5.99%.'), ['Interest rates from 6%', 'financing from 5.99%']);
  assert.deepEqual(rates('Financing at 6.1% interest.'), ['Financing at 6.1%']);
  const [m] = lintRate('Ask about RATES FROM 6.25%', RATE.params);
  assert.deepEqual([m.template, m.phrase, m.index], ['rates from #%', 'RATES FROM 6.25%', 10]);
});

test('lintRate: cap, vacancy, tax, commission, appreciation and other non-credit rates and percentages do not match', () => {
  for (const t of [
    'Cap rates from 5.5% on duplexes.', 'Vacancy rate of 4%.', 'Vacancy rates as low as 3%.', 'Property tax rate of 1.1%.',
    'A 3% commission.', 'Prices are 5% down from last year.', 'Occupancy rates as low as 90%.', 'Buyer agent compensation: 2.5%.',
    'A 3% rate of appreciation.', 'Appreciation rates from 4% a year.', 'We own a 50% interest in the lot.', 'Rental rates from 2% higher.',
    'Listed at $420,000.', 'Rent: $2,000 per month.', 'HOA dues $250 per month.', 'Serving Port Alder buyers for 20 years.', '',
  ]) assert.deepEqual(rates(t), [], t);
});

test('lintRate: fee, commission, escalation, price and loan-to-value percentages near "fixed" or "financing" do not match (review round 3, C10, C18)', () => {
  for (const t of [
    'We sell your home for a 1.5% fixed fee', 'Our listing commission is fixed at 2.5% of the sale price',
    'Rent increases at Salt Cedar Flats are fixed at 3% a year', 'Listing fee: 1% fixed', 'Property taxes fixed at 2%',
    'Seller pays 3% fixed closing costs', '100% financing available with USDA loans', 'We charge a 1% fixed commission',
    'Our 2% fixed listing fee', 'Prices are fixed at 5% above appraisal',
  ]) assert.deepEqual(rates(t), [], t);
});

test('lintRate: rates tied to "rate", a term or "financing at" still match; exclusions also match plurals', () => {
  for (const [t, want] of [
    ['Rates from 6.25%', ['Rates from 6.25%']],
    ['a 6.5% fixed rate', ['6.5% fixed rate']],
    ['fixed rate of 6.5%', ['fixed rate of 6.5%']],
    ['a 30-year loan with the rate fixed at 6.5%', ['rate fixed at 6.5%']],
    ['6.5% fixed for 30 years', ['6.5% fixed for 30 years']],
    ['financing at 3.9%', ['financing at 3.9%']],
    ['Our rate is fixed at 6.1% today.', ['rate is fixed at 6.1%']],
    ['cap rates from 5.5%', []],
    ['Tax rates fixed at 2% by the county.', []],
    ['Commissions rates from 2%.', []],
    ['Taxes rates from 1.2%.', []],
    ['Rents rates from 3%.', []],
  ]) assert.deepEqual(rates(t), want, t);
});

test('lintRate: an excluded word counts only directly before the match, across plain spaces or one unspaced hyphen, never across a line break, a spaced hyphen or other punctuation (review round 4, R3-1/R2-4/R2-5; round 5, C8)', () => {
  for (const w of ['escalation', 'increase', 'listing']) assert.ok(RATE.params.rate_exclusions.includes(w), `${w} (version 7)`);
  for (const [t, want] of [
    ['No lender fees. Rates from 6.25%.', ['Rates from 6.25%']],
    ['Reduced price! Rates from 5.75%', ['Rates from 5.75%']],
    ['Low fees, rates as low as 5.99%.', ['rates as low as 5.99%']],
    ['Zero origination fee: rates starting at 6%.', ['rates starting at 6%']],
    ['Homes at every price. Mortgage rates from 6.1%.', ['Mortgage rates from 6.1%']],
    ['Low property taxes, rates from 6.25%.', ['rates from 6.25%']],
    ['fees \u2014 rates from 6%', ['rates from 6%']],
    ['fees \u2013 rates from 6%', ['rates from 6%']],
    ['Low fees; rates from 6%', ['rates from 6%']],
    ['Low fees? Rates from 6%', ['Rates from 6%']],
    // Review round 5, C8/C12: a spaced hyphen or a hyphen run is clause punctuation, and a line break ends the phrase.
    ['No lender fees - rates from 5.99% this week.', ['rates from 5.99%']],
    ['No lender fees -- rates from 5.99%', ['rates from 5.99%']],
    ['Reduced price - rates as low as 5.5%', ['rates as low as 5.5%']],
    ['Low taxes - 5.99% fixed rate', ['5.99% fixed rate']],
    ['No lender fees -rates from 5.99%', ['rates from 5.99%']],
    ['No lender fees- rates from 5.99%', ['rates from 5.99%']],
    ['No lender fees--rates from 5.99%', ['rates from 5.99%']],
    ['No lender fees\nRates from 5.99% this week.', ['Rates from 5.99%']],
    ['No lender fees \n Rates from 5.99%', ['Rates from 5.99%']],
    ['cap rates from 5.5%', []],
    ['cap  rates from 5.5%', []],
    ['cap\u00a0rates from 5.5%', []],
    ['cap\trates from 5.5%', []],
    ['Tax rates fixed at 2%', []],
    ['commission rates from 2%', []],
    ['vacancy-rates as low as 3%', []],
    ['vacancy\u2010rates as low as 3%', []],
    ['vacancy\u2011rates as low as 3%', []],
    ['The rent escalation rate is fixed at 3% a year.', []],
    ['Our listing rate is fixed at 1% of the price.', []],
    ['Annual increase rate fixed at 3%.', []],
    ['Rent increases rates from 3% a year.', []],
  ]) assert.deepEqual(rates(t), want, t);
  // The round-3 C10 table still gives no rate.
  for (const t of [
    'We sell your home for a 1.5% fixed fee', 'Our listing commission is fixed at 2.5% of the sale price',
    'Rent increases at Salt Cedar Flats are fixed at 3% a year', '100% financing available with USDA loans',
  ]) assert.deepEqual(rates(t), [], t);
  assert.deepEqual(rates('Rates from 6.25% this week.'), ['Rates from 6.25%'], 'c10_5: a rate still matches');
});

test('lintRate: an element boundary (textRuns bounds) between the excluded word and the match resets the exclusion (review round 5, C12)', () => {
  const at = (t, bounds) => lintRate(t, RATE.params, { bounds }).map((m) => m.phrase);
  // <strong>No lender fees</strong> Rates from 5.99%: the strong element ends after "fees" (offset 14).
  assert.deepEqual(at('No lender fees Rates from 5.99% this week.', [0, 14]), ['Rates from 5.99%']);
  assert.deepEqual(at('No lender fees Rates from 5.99% this week.', [15]), ['Rates from 5.99%'], 'a bound at the match start');
  // <em>cap</em> rates: fail closed, the word is in another element.
  assert.deepEqual(at('cap rates from 5.5%', [3]), ['rates from 5.5%']);
  // Bounds outside the word-to-match stretch change nothing.
  assert.deepEqual(at('cap rates from 5.5%', [0, 19]), [], 'a bound before the word or after the match');
  assert.deepEqual(at('See cap rates from 5.5%', [3]), [], 'a bound before the word');
  assert.deepEqual(at('No lender fees Rates from 5.99%', []), [], 'no bounds: the plain reading');
  // Folding that changes the length ("\ufb01" folds to "fi") keeps each bound on the same character.
  assert.deepEqual(at('\ufb01 cap rates from 5.5%', [2]), [], 'a bound at the word start');
  assert.deepEqual(at('\ufb01 cap rates from 5.5%', [3]), ['rates from 5.5%'], 'a bound inside the word (c<i>ap</i>)');
});

const RATE_ACK = { rule: REGZ_RATE_RULE, by: 'Fixture Broker', role: 'broker', date: '2026-12-15', note: 'Market commentary, not an ad for credit.', target: '/posts/market-update/' };

test('check: a rate alone on a home page is REGZ-RATE-NO-APR (confirm, exit 1); with the APR in its data-re-ad it passes', async () => {
  const bad = await checkHome(ad('<section><h2>Financing</h2><p>Rates from 6.25% on our featured homes.</p></section>'));
  assert.equal(bad.exit, 1);
  assert.deepEqual(bad.findings.map((f) => [f.rule, f.severity, f.status]), [[REGZ_RATE_RULE, 'confirm', 'open']]);
  const [f] = bad.findings;
  assert.match(f.message, /^The page \/ states "Rates from 6\.25%", a rate, without the "annual percentage rate" \(APR\) in the same ad \(its data-re-ad mark\): .*\(12 CFR §1026\.24\(c\)\); if it is market commentary, the broker of record can acknowledge it\.$/);
  assert.deepEqual(f.evidence, { rates: ['Rates from 6.25%'], missing: ['apr', 'rate_change'], scope: 'section', reading: 'marked', page_kind: 'home' });
  assert.equal(f.location.excerpt, 'Rates from 6.25% on our featured homes.');
  const loose = await checkHome('<section><h2>Financing</h2><p>Rates from 6.25% on our featured homes.</p></section>');
  assert.deepEqual(loose.findings.map((x) => x.evidence), [{
    rates: ['Rates from 6.25%'], missing: ['apr', 'rate_change'], scope: null, reading: 'unmarked', apr_on_page: false,
    narrow: { missing: ['apr', 'rate_change'] }, wide: { missing: ['apr', 'rate_change'] }, page_kind: 'home',
  }], 'unmarked: the run is judged, and apr_on_page says the page states no APR');
  assert.match(loose.findings[0].message, /without the "annual percentage rate" \(APR\) in the same block: in an ad/);
  const fixed = await checkHome('<section><p>Today: 6.25% interest rate, fixed rate loans only.</p></section>');
  assert.deepEqual(fixed.findings.map((x) => [x.rule, x.evidence.missing]), [[REGZ_RATE_RULE, ['apr']]], 'the may-increase fact is not asked for when stated');
  const ok = await checkHome('<section><p>Rates from 6.25% (6.41% APR); the rate is fixed and will not increase.</p></section>');
  assert.deepEqual([ok.exit, ok.findings], [0, []]);
  const aprOnly = await checkHome('<section><p>Rates from 6.25%, 6.41% APR.</p></section>');
  assert.deepEqual([aprOnly.exit, aprOnly.findings], [0, []], 'an APR with no rate-change fact gives no finding: the fact is required only when true');
  const c18 = '<section><p>Rates from 6.25%.</p><p>6.41% APR; the rate is fixed and will not increase.</p></section>';
  const sameScope = await checkHome(ad(c18));
  assert.deepEqual([sameScope.exit, sameScope.findings], [0, []], 'the APR in another p of the same mark counts: the mark is judged, not the run (C18)');
  const c18Loose = await checkHome(c18);
  assert.deepEqual(c18Loose.findings.map((x) => [x.rule, x.evidence.reading, x.evidence.apr_on_page]), [[REGZ_RATE_RULE, 'unmarked', true]], 'unmarked, the run is judged and the APR elsewhere is noted');
  const sibling = await checkHome(ad('<section><p>Rates from 6.25%.</p></section><section><p>6.41% APR, fixed.</p></section>'));
  assert.deepEqual(sibling.findings.map((x) => [x.rule, x.evidence.scope]), [[REGZ_RATE_RULE, 'section']], 'a sibling mark\'s APR does not count');
  const guards = await checkHome('<section><p>Cap rates from 5.5%; property tax rate of 1.1%; a 3% commission.</p></section>');
  assert.deepEqual([guards.exit, guards.findings], [0, []]);
});

test('check: one finding per mark or unmarked run, REGZ-TRIGGER before REGZ-TERM-MENTION before REGZ-RATE-NO-APR', async () => {
  for (const mark of [false, true]) {
    const term = await checkHome((mark ? ad : String)('<section><p>Rates from 6.25% on a 30-year fixed.</p></section>'));
    assert.deepEqual(term.findings.map((f) => [f.rule, f.severity]), [[REGZ_TERM_RULE, 'confirm']]);
    assert.ok(term.findings[0].evidence.missing.includes('apr'), 'the term finding already asks for the APR');
    const pay = await checkHome((mark ? ad : String)('<section><p>Rates from 6.25%, payments of $1,850.</p></section>'));
    assert.deepEqual([pay.exit, pay.findings.map((f) => [f.rule, f.severity])], [1, [[REGZ_RULE, 'blocker']]]);
  }
  const split = await checkHome(ad('<section><p>Rates from 6.25%.</p><p>Own it for a payment of $1,850 a month.</p></section>'));
  assert.deepEqual(split.findings.map((f) => f.rule), [REGZ_RULE], 'a rate run and a payment run in one mark: the blocker only');
  const splitLoose = await checkHome('<section><p>Rates from 6.25%.</p><p>Own it for a payment of $1,850 a month.</p></section>');
  assert.deepEqual(splitLoose.findings.map((f) => f.rule).sort(), [REGZ_RATE_RULE, REGZ_RULE], 'unmarked, each run is its own unit');
  const full = await checkHome(ad(`<section><p>Rates from 6.25%.</p><p>${FULL_TERMS}</p></section>`));
  assert.deepEqual([full.exit, full.findings], [0, []], 'a full example with its APR covers the rate in the same mark');
  const fullLoose = await checkHome(`<section><p>Rates from 6.25%.</p><p>${FULL_TERMS}</p></section>`);
  assert.deepEqual(fullLoose.findings.map((f) => [f.rule, f.evidence.apr_on_page]), [[REGZ_RATE_RULE, true]], 'unmarked, the full example passes in its run and the rate run asks');
});

test('check: a rate on a post or listing page is held for the broker; a page-targeted acknowledgment clears it, not a blocker', async () => {
  const para = 'Mortgage rates as low as 5.875% this week, the lowest since spring.';
  const before = await checkPost(para);
  for (const r of [before.only, before.full]) {
    assert.equal(r.exit, 1);
    assert.deepEqual(r.findings.map((f) => [f.rule, f.severity, f.status, f.location.page, f.evidence.page_kind]),
      [[REGZ_RATE_RULE, 'confirm', 'open', '/posts/market-update/', 'post']]);
  }
  const after = await checkPost(para, [RATE_ACK]);
  for (const r of [after.only, after.full]) {
    assert.equal(r.exit, 0);
    assert.deepEqual(r.findings.map((x) => [x.rule, x.status]), [[REGZ_RATE_RULE, 'acknowledged']]);
    assert.deepEqual(r.report.findings.filter((x) => x.rule === 'ACK-UNUSED'), []);
  }
  const pay = await checkPost('Rates from 6.25%, payments of $1,850.', [RATE_ACK, { ...RATE_ACK, rule: REGZ_RULE }]);
  assert.deepEqual([pay.only.exit, pay.only.findings.map((f) => [f.rule, f.status])], [1, [[REGZ_RULE, 'open']]]);
  const listing = await checkHome('<article><h2>14 Heron Way</h2><p>Listed at $420,000. Financing at 5.99% available.</p></article>');
  assert.deepEqual(listing.findings.map((f) => [f.rule, f.evidence.rates]), [[REGZ_RATE_RULE, ['Financing at 5.99%']]]);
});

test('MARKET keeps its single REGZ-TERM-MENTION; regz-payment-no-terms and the good fixtures give no REGZ-RATE-NO-APR', async () => {
  const market = await checkPost(MARKET);
  assert.deepEqual(market.only.findings.map((f) => f.rule), [REGZ_TERM_RULE]);
  for (const [name, site] of [['regz-payment-no-terms', 'harbor-solo-tx'], ['idx-compensation-shown', null], ['tx-good', 'harbor-solo-tx']]) {
    const args = ['check', fixture(`html/compliance/${name}/dist`), ...(site ? ['--site', fixture(`clients/${site}`)] : []), '--format', 'json'];
    const r = await main(args, { env: ENV, cwd: REPO_ROOT });
    assert.deepEqual(JSON.parse(r.stdout).findings.filter((f) => f.rule === REGZ_RATE_RULE), [], name);
  }
});
