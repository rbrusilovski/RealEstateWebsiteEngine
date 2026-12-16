// compliance.reg-z (Phase 2 Step 4.3; scope from data-re-ad marks since Stage 7 Step 7.4): Regulation Z trigger
// terms in mortgage examples, 12 CFR §1026.24(d) (niche report §4.9). Rule data: `REGZ-TRIGGER` in
// `data/compliance/reg-z-triggers.yaml`, whose params hold the trigger phrase templates (down payment, term,
// payment, finance charge) and the disclosure templates (APR, whether it may increase). `check` reads the visible
// text of built pages run by run (docs/contracts/compliance-markup.md § Scope marks, § Adjacency and block scope).
// Runs inside a `data-re-ad` mark are one ad, judged on the mark's text alone (`evidence.reading: 'marked'`): a
// trigger with a missing disclosure (the down payment, the terms of repayment, the APR, whether it may increase)
// is a blocker (`REGZ-TRIGGER`), unless the mark's only trigger is a term of repayment ("30-year fixed" in market
// commentary): that is `REGZ-TERM-MENTION`, a confirm finding the broker of record can acknowledge (review round 1,
// C1); a rate of finance charge stated with no trigger term and no APR ("Rates from 6.25%") is `REGZ-RATE-NO-APR`
// (confirm, §1026.24(c); research loop, D-014). One finding per mark, in the order REGZ-TRIGGER,
// REGZ-TERM-MENTION, REGZ-RATE-NO-APR. A run outside every mark is judged with the two readings of D-018
// (`evidence.reading: 'unmarked'`): the run (narrow) and the page's visible text (wide). A missing disclosure is a
// missing requirement: none missing from the run passes; a term-only run is `REGZ-TERM-MENTION`; otherwise
// `scopeVerdict` gives `REGZ-TRIGGER` when the page also lacks a disclosure the run lacks, else the confirm twin
// `REGZ-TRIGGER-UNMARKED` (D-019). An unmarked rate run with no trigger and no APR in it is `REGZ-RATE-NO-APR`, with
// `apr_on_page`. `lintRegZ(text, params)` and `lintRate(text, params)` are the pure matchers.
import { locationOf, markScope, pageKind, pageText, rulePagesInclude, scopeVerdict, textRuns, visibleText } from './markup.js';
import { excerptAround, fold, spans } from './fair-housing.js';

// Kept for importers of the Step 4.3 export; the one definition is markup.js's (Stage 7 Step 7.4).
export { textRuns };

export const REGZ_PLUGIN_ID = 'compliance.reg-z';
export const REGZ_RULE = 'REGZ-TRIGGER';
/** A term of repayment stated with no down payment, payment amount or finance charge in its scope (confirm). */
export const REGZ_TERM_RULE = 'REGZ-TERM-MENTION';
/** A rate of finance charge stated with no trigger term and no APR in its scope (confirm, §1026.24(c)). */
export const REGZ_RATE_RULE = 'REGZ-RATE-NO-APR';
/** Trigger kinds of §1026.24(d)(1), in report order. */
export const REGZ_TRIGGER_KINDS = Object.freeze(['down_payment', 'term', 'payment', 'finance_charge']);
/** Required disclosures of §1026.24(d)(2), in report order. */
export const REGZ_DISCLOSURES = Object.freeze([
  { id: 'down_payment', label: 'the down payment' },
  { id: 'repayment_terms', label: 'the terms of repayment (the number or period of payments and the payment amount)' },
  { id: 'apr', label: 'the "annual percentage rate" (APR)' },
  { id: 'rate_change', label: 'whether the APR may increase' },
]);

const templates = (z) => z.array(z.string().min(1)).min(1);
const paramsSchema = (z) => z.strictObject({
  triggers: z.strictObject(Object.fromEntries(REGZ_TRIGGER_KINDS.map((k) => [k, templates(z)]))),
  disclosures: z.strictObject({ apr: templates(z), rate_change: templates(z) }),
});
const rateParamsSchema = (z) => z.strictObject({
  rate_statements: templates(z),
  rate_exclusions: z.array(z.string().min(1)),
});

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const NUM = '(?:\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
const PLACEHOLDER = { '$#': `\\$\\s?${NUM}`, '#%': `${NUM}\\s?%`, '#': NUM };
const SEP = '[\\s\\-\\u2010\\u2011\\u2013\\u2014]+';

/**
 * A whole-word, case- and accent-insensitive pattern for a phrase template: `#` a number, `#%` a percentage,
 * `$#` a dollar amount; a space or hyphen matches any run of white space or hyphens.
 * @param {string} template
 * @returns {RegExp}
 */
export function templatePattern(template) {
  const parts = fold(template).trim().split(/[\s\-‐‑–—]+/).filter(Boolean)
    .map((part) => part.split(/(\$#|#%|#)/).map((x) => PLACEHOLDER[x] ?? escapeRe(x)).join(''));
  return new RegExp(`(?<![\\p{L}\\p{N}])${parts.join(SEP)}(?![\\p{L}\\p{N}])`, 'gu');
}

const compiled = new WeakMap();
function compile(params) {
  let c = compiled.get(params);
  if (!c) {
    const list = (ts) => ts.map((t) => ({ template: t, re: templatePattern(t) }));
    c = {
      triggers: Object.fromEntries(REGZ_TRIGGER_KINDS.map((k) => [k, list(params.triggers[k])])),
      apr: list(params.disclosures.apr),
      rate_change: list(params.disclosures.rate_change),
    };
    compiled.set(params, c);
  }
  return c;
}

const matchesIn = (list, folded) => list.flatMap(({ template, re }) => spans(re, folded).map(([s, e]) => ({ template, s, e })));

/** The whole word directly before a rate match, with only white space or hyphens between (never other punctuation). */
const EXCLUDED_BEFORE = /(?<![\p{L}\p{N}])([\p{L}\p{N}]+)[\s\-\u2010\u2011]*$/u;

const compiledRates = new WeakMap();
function compileRates(params) {
  let c = compiledRates.get(params);
  if (!c) {
    c = {
      statements: params.rate_statements.map((t) => ({ template: t, re: templatePattern(t) })),
      exclusions: new Set(params.rate_exclusions.map((w) => fold(w).trim())),
    };
    compiledRates.set(params, c);
  }
  return c;
}

/**
 * Rates of finance charge stated in a text (`REGZ-RATE-NO-APR` params): each `rate_statements` match, less those
 * whose whole word directly before is in `rate_exclusions` ("cap rates from 5.5%", "vacancy-rates as low as 3%"),
 * compared as folded and with a trailing "s" or "es" removed ("property taxes", "rents", "commissions"). Only
 * white space and hyphens (`-`, U+2010, U+2011) may stand between the word and the match: across any other
 * punctuation (`.` `!` `?` `,` `;` `:`, an en or em dash ...) the word belongs to another phrase and excludes
 * nothing ("No lender fees. Rates from 6.25%." matches; review round 4, R3-1/R2-4). Overlapping matches
 * ("interest rates from 6%" and "rates from 6%") are kept once, the earliest and longest. Pure.
 * @param {string} text
 * @param {any} params the `REGZ-RATE-NO-APR` params
 * @returns {Array<{ template: string, phrase: string, index: number }>}
 */
export function lintRate(text, params) {
  const raw = String(text ?? '');
  const folded = fold(raw);
  const same = folded.length === raw.length;
  const c = compileRates(params);
  const before = (i) => EXCLUDED_BEFORE.exec(folded.slice(Math.max(0, i - 40), i))?.[1] ?? '';
  const excluded = (w) => c.exclusions.has(w) || (w.endsWith('s') && c.exclusions.has(w.slice(0, -1)))
    || (w.endsWith('es') && c.exclusions.has(w.slice(0, -2)));
  const found = matchesIn(c.statements, folded)
    .filter((m) => !excluded(before(m.s)))
    .sort((a, b) => a.s - b.s || b.e - a.e);
  const out = [];
  let end = -1;
  for (const m of found) {
    if (m.s < end) continue;
    out.push({ template: m.template, phrase: (same ? raw : folded).slice(m.s, m.e), index: m.s });
    end = m.e;
  }
  return out;
}

/**
 * Trigger terms stated in a text, and which disclosures the same text carries. Pure.
 * @param {string} text
 * @param {any} params the `REGZ-TRIGGER` params
 * @returns {{ triggers: Array<{ kind: string, template: string, phrase: string, index: number }>,
 *   disclosed: Record<string, boolean>, missing: string[] }}
 */
export function lintRegZ(text, params) {
  const raw = String(text ?? '');
  const folded = fold(raw);
  const same = folded.length === raw.length;
  const c = compile(params);
  const triggers = REGZ_TRIGGER_KINDS.flatMap((kind) => matchesIn(c.triggers[kind], folded)
    .map((m) => ({ kind, template: m.template, phrase: (same ? raw : folded).slice(m.s, m.e), index: m.s })))
    .sort((a, b) => a.index - b.index || REGZ_TRIGGER_KINDS.indexOf(a.kind) - REGZ_TRIGGER_KINDS.indexOf(b.kind));
  const has = (list) => matchesIn(list, folded).length > 0;
  const disclosed = {
    down_payment: has(c.triggers.down_payment),
    repayment_terms: has(c.triggers.term) && has(c.triggers.payment),
    apr: has(c.apr),
    rate_change: has(c.rate_change),
  };
  return { triggers, disclosed, missing: REGZ_DISCLOSURES.map((d) => d.id).filter((id) => !disclosed[id]) };
}

const listOf = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** Whether a scope's triggers are only terms of repayment (no down payment, payment amount or finance charge). */
export const termOnly = (triggers) => triggers.length > 0 && triggers.every((t) => t.kind === 'term');

/** Confirm twin of each scope-dependent blocker (D-019), keyed by the base rule: declared in `rules` only, with no
 * paramsSchemas entry (a twin has no params; the producer reads the base rule's) and outside the rule lists `run`
 * loops over. */
export const REGZ_TWINS = Object.freeze({ [REGZ_RULE]: `${REGZ_RULE}-UNMARKED` });

const RULE_IDS = [REGZ_RULE, REGZ_TERM_RULE, REGZ_RATE_RULE];
const TWIN = REGZ_TWINS[REGZ_RULE];

/** The labels of missing disclosure ids, joined for a message. */
const labelsOf = (missing) => listOf(missing.map((id) => REGZ_DISCLOSURES.find((d) => d.id === id).label));
/** `{ missing }` when the reading lacks something, else `{}` (check-plugins.md § Confirm twins: empty when the
 * problem does not hold under that reading). */
const summary = (missing) => (missing.length > 0 ? { missing } : {});

/** One Reg Z finding at `at` (a mark or a run's block); `seen` numbers repeated phrases per rule and page, so keys
 * stay unique. */
function emit(ctx, { page, kind, seen }, ruleId, { phrases, at, line, message, evidence }) {
  const base = fold(phrases[0]);
  const n = (seen.get(`${ruleId}|${base}`) ?? 0) + 1;
  seen.set(`${ruleId}|${base}`, n);
  ctx.report(ruleId, {
    message,
    location: { root: 'dist', file: page.file, page: page.urlPath, ...locationOf(at), excerpt: excerptAround(line, phrases[0]) },
    key: `${base}|${n}`,
    evidence: { ...evidence, page_kind: kind },
  });
}

const quote = (phrases) => phrases.map((p) => `"${p}"`).join(', ');
const RATE_ACK = 'in an ad for credit the rate must be stated as an APR (12 CFR §1026.24(c)); if it is market commentary, the broker of record can acknowledge it.';
const TERM_ACK = 'in an ad for credit it is a Regulation Z trigger term (12 CFR §1026.24(d)); if it is market commentary, the broker of record can acknowledge it.';

/** A marked ad scope (contract § Scope marks): the mark's own text decides, whatever lies outside it. */
function judgeMarked(ctx, env, { mark, triggers, rates }) {
  const { page, params, on, rateOn } = env;
  const scoped = lintRegZ(visibleText(mark).replace(/\n/g, ' '), params);
  const scope = mark.tagName;
  if (triggers.length === 0) {
    // No trigger term in the mark's runs: only a stated rate can make a finding (§1026.24(c)).
    if (!rateOn || scoped.disclosed.apr) return;
    const phrases = [...new Set(rates.map((r) => r.phrase))];
    emit(ctx, env, REGZ_RATE_RULE, {
      phrases, at: mark, line: rates[0].line,
      message: `The page ${page.urlPath} states ${quote(phrases)}, a rate, without the "annual percentage rate" (APR) in the same ad (its data-re-ad mark): ${RATE_ACK}`,
      evidence: { rates: phrases, missing: ['apr', ...(scoped.disclosed.rate_change ? [] : ['rate_change'])], scope, reading: 'marked' },
    });
    return;
  }
  const { missing } = scoped;
  if (missing.length === 0) return;
  // A term of repayment with no payment, down-payment or finance-charge trigger anywhere in the mark may be market
  // commentary: REGZ-TERM-MENTION (confirm). Any other trigger keeps the REGZ-TRIGGER blocker.
  const ruleId = termOnly(scoped.triggers) ? REGZ_TERM_RULE : REGZ_RULE;
  if (!on(ruleId)) return;
  const phrases = [...new Set(triggers.map((t) => t.phrase))];
  emit(ctx, env, ruleId, {
    phrases, at: mark, line: triggers[0].line,
    message: ruleId === REGZ_RULE
      ? `The page ${page.urlPath} states ${quote(phrases)}, a Regulation Z trigger term, without ${labelsOf(missing)} in the same ad (its data-re-ad mark) (12 CFR §1026.24(d)).`
      : `The page ${page.urlPath} states ${quote(phrases)}, a term of repayment, with no payment, down payment or finance charge in the same ad (its data-re-ad mark) and without ${labelsOf(missing)}: ${TERM_ACK}`,
    evidence: { triggers: triggers.map((t) => ({ kind: t.kind, phrase: t.phrase })), missing, scope, reading: 'marked' },
  });
}

/**
 * A run outside every `data-re-ad` mark (contract § Scope marks, D-018): the run is the narrow reading and the
 * page's visible text the wide one. A missing disclosure is a missing requirement: strict = missing from the run,
 * lenient = missing from the page.
 */
function judgeUnmarked(ctx, env, { run, lint: narrow, triggers, rates }) {
  const { page, on, rateOn, wide } = env;
  if (triggers.length === 0) {
    // A rate with no trigger term in its run: the APR must be in the run (one block is the strict reading); the
    // broker of record can acknowledge it as market commentary, and `apr_on_page` says whether the page states one.
    if (!rateOn || narrow.disclosed.apr) return;
    const phrases = [...new Set(rates.map((r) => r.phrase))];
    const missing = ['apr', ...(narrow.disclosed.rate_change ? [] : ['rate_change'])];
    const onPage = wide().disclosed;
    emit(ctx, env, REGZ_RATE_RULE, {
      phrases, at: run.block, line: run.text,
      message: `The page ${page.urlPath} states ${quote(phrases)}, a rate, without the "annual percentage rate" (APR) in the same block${onPage.apr ? ' (an APR elsewhere on the page is in no data-re-ad mark with it)' : ''}: ${RATE_ACK}`,
      evidence: {
        rates: phrases, missing, scope: null, reading: 'unmarked', apr_on_page: onPage.apr,
        narrow: summary(missing), wide: summary(missing.filter((id) => !onPage[id])),
      },
    });
    return;
  }
  const runMissing = narrow.missing;
  if (runMissing.length === 0) return;
  const pageMissing = runMissing.filter((id) => !wide().disclosed[id]);
  const phrases = [...new Set(triggers.map((t) => t.phrase))];
  const evidence = {
    triggers: triggers.map((t) => ({ kind: t.kind, phrase: t.phrase })), missing: runMissing, scope: null,
    reading: 'unmarked', narrow: summary(runMissing), wide: summary(pageMissing),
  };
  if (termOnly(narrow.triggers)) {
    // A confirm rule keeps its id outside the marks (D-019): the strict reading already holds.
    if (!on(REGZ_TERM_RULE)) return;
    emit(ctx, env, REGZ_TERM_RULE, {
      phrases, at: run.block, line: run.text, evidence,
      message: `The page ${page.urlPath} states ${quote(phrases)}, a term of repayment, with no payment, down payment or finance charge in the same block and without ${labelsOf(runMissing)}: ${TERM_ACK}`,
    });
    return;
  }
  const verdict = scopeVerdict({ strict: true, lenient: pageMissing.length > 0 });
  const ruleId = verdict === 'rule' ? REGZ_RULE : TWIN;
  if (!on(ruleId)) return;
  emit(ctx, env, ruleId, {
    phrases, at: run.block, line: run.text, evidence,
    message: ruleId === REGZ_RULE
      ? `The page ${page.urlPath} states ${quote(phrases)}, a Regulation Z trigger term, without ${labelsOf(pageMissing)} in the same block or anywhere else on the page (12 CFR §1026.24(d)).`
      : `The page ${page.urlPath} states ${quote(phrases)}, a Regulation Z trigger term, without ${labelsOf(runMissing)} in the same block; the page states them elsewhere, but no data-re-ad mark puts them in one ad with it (12 CFR §1026.24(d)). Put the example and its disclosures in one data-re-ad mark, as the template does, or have the broker of record confirm they are one ad and acknowledge it.`,
  });
}

function lintPages(ctx) {
  // REGZ-TRIGGER, REGZ-TERM-MENTION and REGZ-TRIGGER-UNMARKED read the phrase templates of REGZ-TRIGGER;
  // REGZ-RATE-NO-APR has its own rate templates and reads the APR and rate-change templates of REGZ-TRIGGER.
  const { params } = ctx.rules.get(REGZ_RULE);
  const rateParams = ctx.rules.get(REGZ_RATE_RULE)?.params;
  const ruleOn = Object.fromEntries([...RULE_IDS, TWIN].map((id) => [id, ctx.applies(id) ? ctx.rules.get(id) : null]));
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    const on = (id) => !!ruleOn[id] && rulePagesInclude(ruleOn[id], kind);
    const rateOn = on(REGZ_RATE_RULE) && !!rateParams;
    if (!on(REGZ_RULE) && !on(REGZ_TERM_RULE) && !on(TWIN) && !rateOn) continue;
    // Trigger and rate runs, in document order: grouped by their innermost visible data-re-ad mark, or each its own
    // unit outside every mark.
    const marks = new Map();
    const units = [];
    for (const run of textRuns(page)) {
      const lint = lintRegZ(run.text, params);
      const found = lint.triggers;
      const rates = rateOn ? lintRate(run.text, rateParams) : [];
      if (found.length === 0 && rates.length === 0) continue;
      const triggers = found.map((t) => ({ ...t, line: run.text }));
      const lines = rates.map((r) => ({ ...r, line: run.text }));
      const mark = markScope(run.block, 'ad');
      if (!mark) { units.push({ run, lint, triggers, rates: lines }); continue; }
      if (!marks.has(mark)) { marks.set(mark, { mark, triggers: [], rates: [] }); units.push(marks.get(mark)); }
      marks.get(mark).triggers.push(...triggers);
      marks.get(mark).rates.push(...lines);
    }
    // The wide reading, linted once per page and only when an unmarked run needs it.
    let pageLint = null;
    const wide = () => (pageLint ??= lintRegZ(pageText(page).replace(/\n/g, ' '), params));
    const env = { page, kind, params, on, rateOn, wide, seen: new Map() };
    for (const unit of units) (unit.mark ? judgeMarked : judgeUnmarked)(ctx, env, unit);
  }
}

export const regZ = {
  id: REGZ_PLUGIN_ID,
  title: 'Regulation Z trigger terms and rates (12 CFR §1026.24(c), (d))',
  tags: ['compliance', 'reg-z'],
  // No required input: `check` reads the built pages with or without --site.
  inputs: [],
  commands: ['check'],
  rules: [...RULE_IDS, ...Object.values(REGZ_TWINS)],
  paramsSchemas: { [REGZ_RULE]: paramsSchema, [REGZ_RATE_RULE]: rateParamsSchema },
  run(ctx) {
    if (ctx.dist && RULE_IDS.some((id) => ctx.applies(id))) lintPages(ctx);
  },
};
