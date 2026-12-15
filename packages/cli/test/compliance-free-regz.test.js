// Phase 2 Step 4.3: the "free" claims linter (NAR-12-1 in data/compliance/nar-code.yaml, compliance.free-claims)
// and the Regulation Z trigger check (REGZ-TRIGGER in data/compliance/reg-z-triggers.yaml, compliance.reg-z).
// "Free consultation" in a service line is flagged (confirm) and the guards ("toll-free", "feel free" ...) are
// not; a payment example with full terms in its block passes, a trigger without them in its block is a blocker.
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
  regZ, lintRegZ, templatePattern, textRuns, adScope, REGZ_PLUGIN_ID, REGZ_RULE, REGZ_DISCLOSURES,
} from '../src/checks/compliance/reg-z.js';
import { pageFromHtml } from '../src/checks/compliance/markup.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const TX = fixture('clients/harbor-solo-tx'); // a REALTOR® member
const FL = fixture('clients/palmetto-team-fl'); // not a member
const OURS = new Set([FREE_CLAIMS_RULE, REGZ_RULE]);
const ids = (findings) => [...new Set(findings.map((f) => f.rule))].sort();
const load = (f) => parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance', f), 'utf8'));
const NAR = load('nar-code.yaml');
const REGZ = load('reg-z-triggers.yaml');
const FREE = NAR.rules.find((r) => r.id === FREE_CLAIMS_RULE);
const TRIGGER = REGZ.rules.find((r) => r.id === REGZ_RULE);
const free = (text) => lintFreeClaims(text, FREE.params).map((m) => m.phrase);

const FULL_TERMS = 'Example for a $420,000 home: with 10% down ($42,000), a 30-year fixed-rate loan has 360 monthly payments of $2,388. 6.875% APR. The rate is fixed and will not increase.';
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
  assert.equal(NAR.meta.version, 5, 'Step 4.3 made it 2; Step 5.2 adds 12-7 and the listing rules; Step 5.4 the staleness rules; Step 6.4 knowledge paths');
  assert.deepEqual([FREE.check, FREE.severity, FREE.confidence, FREE.non_suppressible], [FREE_CLAIMS_PLUGIN_ID, 'confirm', 'primary', true], 'a copy linter flags (plan A5)');
  assert.equal(FREE.sources[0].url, 'https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12');
  assert.equal(FREE.sources[0].evidence_label, 'P');
  for (const p of ['free', 'no cost to you', 'seller pays']) assert.ok(FREE.params.phrases.includes(p), p);
  for (const g of ['toll-free', 'feel free', 'carefree', 'free of', 'freeway']) assert.ok(FREE.params.guards.includes(g), g);
  assert.deepEqual([REGZ.meta.id, REGZ.meta.kind, REGZ.meta.version], ['reg-z-triggers', 'rules', 2]); // version 2 since Step 6.4 (knowledge paths)
  assert.deepEqual([TRIGGER.check, TRIGGER.severity, TRIGGER.confidence, TRIGGER.non_suppressible], [REGZ_PLUGIN_ID, 'blocker', 'primary', true]);
  assert.equal(TRIGGER.sources[0].url, 'https://www.consumerfinance.gov/rules-policy/regulations/1026/24/');
  assert.equal(TRIGGER.sources[0].evidence_label, 'P');
  assert.deepEqual(Object.keys(TRIGGER.params.triggers), ['down_payment', 'term', 'payment', 'finance_charge']);
  assert.deepEqual(Object.keys(TRIGGER.params.disclosures), ['apr', 'rate_change']);
  assert.deepEqual(REGZ_DISCLOSURES.map((d) => d.id), ['down_payment', 'repayment_terms', 'apr', 'rate_change']);
});

test('both plugins are registered for check only, need no input, and own their one rule', () => {
  const ids = defaultPlugins.map((p) => p.id);
  assert.ok(ids.includes(FREE_CLAIMS_PLUGIN_ID) && ids.includes(REGZ_PLUGIN_ID));
  for (const [p, rule] of [[freeClaims, FREE_CLAIMS_RULE], [regZ, REGZ_RULE]]) {
    assert.deepEqual([p.inputs, p.commands, p.rules], [[], ['check'], [rule]]);
    assert.equal(typeof p.paramsSchemas[rule], 'function');
  }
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

test('textRuns and adScope: runs break at blocks; the scope is the nearest grouping block narrower than the page', () => {
  const page = pageFromHtml('<html><body><main>Lead text <section><h2>A</h2><p>One <b>two</b><br>three<img alt="pic"></p><p style="display:none">hidden</p></section>tail</main></body></html>');
  const runs = textRuns(page);
  assert.deepEqual(runs.map((r) => [r.block.tagName, r.text]), [['main', 'Lead text'], ['h2', 'A'], ['p', 'One two three pic'], ['main', 'tail']]);
  assert.equal(adScope(runs[2].block).tagName, 'section');
  assert.equal(adScope(runs[0].block), null, 'text directly in main has no narrower block');
  assert.deepEqual(textRuns(pageFromHtml('<p>x</p>')).map((r) => r.text), ['x']);
});

test('check: a payment example with full terms in its block passes (exit 0), also split over child blocks', async () => {
  const one = await checkHome(`<section><h2>Financing example</h2><p>${FULL_TERMS}</p></section>`);
  assert.deepEqual([one.exit, one.findings], [0, []]);
  const split = await checkHome(('<article><h2>Own it for a payment of $2,388 a month</h2><p>With 10% down, a 30-year fixed-rate loan: 360 monthly payments of $2,388.</p><p><small>6.875% annual percentage rate. The rate is fixed.</small></p></article>'));
  assert.deepEqual([split.exit, split.findings], [0, []]);
});

test('check: a trigger without its disclosures in the same block is a blocker; a sibling block\'s terms do not count', async () => {
  const r = await checkHome(`<section><p>14 Heron Way: own it for a payment of $1,850 a month.</p></section><section><p>${FULL_TERMS}</p></section>`);
  assert.equal(r.exit, 1);
  assert.deepEqual(ids(r.findings), [REGZ_RULE]);
  assert.equal(r.findings.length, 1);
  const [f] = r.findings;
  assert.equal(f.severity, 'blocker');
  assert.match(f.message, /^The page \/ states "payment of \$1,850", a Regulation Z trigger term, without the down payment, the terms of repayment .* and whether the APR may increase in the same block \(12 CFR §1026\.24\(d\)\)\.$/);
  assert.deepEqual(f.evidence.triggers, [{ kind: 'payment', phrase: 'payment of $1,850' }]);
  assert.deepEqual([f.evidence.missing, f.evidence.scope], [['down_payment', 'repayment_terms', 'apr', 'rate_change'], 'section']);
  assert.equal(f.location.excerpt, '14 Heron Way: own it for a payment of $1,850 a month.');
  assert.equal(typeof f.location.line, 'number');
});

test('check: hidden disclosures do not count; text directly in main is its own scope; no --site still checks', async () => {
  const hidden = await checkHome(`<section><p>Just 5% down on a 30-year loan.</p><p hidden>${FULL_TERMS}</p></section>`);
  assert.deepEqual(hidden.findings.map((f) => f.evidence.missing), [['repayment_terms', 'apr', 'rate_change']]);
  assert.deepEqual(hidden.findings[0].evidence.triggers.map((t) => t.kind), ['down_payment', 'term']);
  const bare = await checkHome(`A payment of $1,850 a month.<p>${FULL_TERMS}</p>`, TX, { withSite: false });
  assert.deepEqual(bare.findings.map((f) => [f.rule, f.evidence.scope]), [[REGZ_RULE, null]]);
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
