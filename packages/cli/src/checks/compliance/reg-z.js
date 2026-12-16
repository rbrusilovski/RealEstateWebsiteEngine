// compliance.reg-z (Phase 2 Step 4.3; scope from data-re-ad marks since Stage 7 Step 7.4): Regulation Z trigger
// terms in mortgage examples, 12 CFR §1026.24(d) (niche report §4.9). Rule data: `REGZ-TRIGGER` in
// `data/compliance/reg-z-triggers.yaml`, whose params hold the trigger phrase templates (down payment, term,
// payment, finance charge) and the disclosure templates (APR, whether it may increase). `check` reads the visible
// text of built pages run by run (docs/contracts/compliance-markup.md § Scope marks, § Adjacency and block scope).
// Runs inside a `data-re-ad` mark are one ad, judged on the mark's text alone, its runs joined by line breaks, so a
// phrase split over blocks of the mark is found (`evidence.reading: 'marked'`; review round 5, C7, C11): a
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
// `apr_on_page`. The text outside every mark is also read as one: a phrase no single run holds is judged with the
// phrase alone as its narrow reading, so it never passes. `regZUnits(page, params, rateParams)` gives the units;
// `lintRegZ(text, params)` and `lintRate(text, params, { bounds })` are the pure matchers.
import { locationOf, markScope, pageKind, pageText, rulePagesInclude, scopeVerdict, textRuns } from './markup.js';
import { excerptAround, fold, spans } from './fair-housing.js';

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

/**
 * The whole word directly before a rate match, joined to it by plain horizontal white space or by one hyphen with
 * no space around it (`-`, U+2010, U+2011): never across a line break, a spaced hyphen or a hyphen run (" - ",
 * " -- ", clause punctuation) or any other punctuation (review round 5, C8).
 */
const EXCLUDED_BEFORE = /(?<![\p{L}\p{N}])([\p{L}\p{N}]+)(?:[^\S\n\r\f\v\u2028\u2029]+|[\-\u2010\u2011])$/u;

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
 * plain horizontal white space, or one hyphen with no space around it (`-`, U+2010, U+2011), may stand between the
 * word and the match: across a line break, a spaced hyphen or hyphen run (" - ", " -- ") or any other punctuation
 * (`.` `!` `?` `,` `;` `:`, an en or em dash ...) the word belongs to another phrase and excludes nothing ("No
 * lender fees. Rates from 6.25%." and "No lender fees - rates from 5.99%" match; review round 4, R3-1/R2-4; round
 * 5, C8). `bounds` (from `textRuns`) are offsets in `text` where an inline element starts or ends: a bound after
 * the word's first character and at or before the match start resets the exclusion too, so the word must come
 * from the same element as the match ("<strong>No lender fees</strong> Rates from 5.99%" matches; round 5, C12).
 * Overlapping matches ("interest rates from 6%" and "rates from 6%") are kept once, the earliest and longest. Pure.
 * @param {string} text
 * @param {any} params the `REGZ-RATE-NO-APR` params
 * @param {{ bounds?: number[] }} [opts]
 * @returns {Array<{ template: string, phrase: string, index: number }>}
 */
export function lintRate(text, params, { bounds = [] } = {}) {
  const raw = String(text ?? '');
  const folded = fold(raw);
  const same = folded.length === raw.length;
  const c = compileRates(params);
  // Bounds move with the text when folding changes its length ("\ufb01" folds to "fi").
  const edges = same ? bounds : bounds.map((b) => fold(raw.slice(0, b)).length);
  const before = (i) => {
    const from = Math.max(0, i - 40);
    const m = EXCLUDED_BEFORE.exec(folded.slice(from, i));
    if (!m) return '';
    const start = from + m.index;
    return edges.some((b) => b > start && b <= i) ? '' : m[1];
  };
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

/** A marked ad scope (contract § Scope marks): the mark's own text decides, whatever lies outside it. `lint` is
 * `lintRegZ` over the mark's text, nested marks' text left out; `triggers` and `rates` are its matches. */
function judgeMarked(ctx, env, { mark, lint: scoped, triggers, rates }) {
  const { page, on, rateOn } = env;
  const scope = mark.tagName;
  if (triggers.length === 0) {
    // No trigger term in the mark: only a stated rate can make a finding (§1026.24(c)).
    if (!rateOn || rates.length === 0 || scoped.disclosed.apr) return;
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
 * lenient = missing from the page. A `span` unit is a phrase that no single run holds (its words sit in different
 * blocks): its narrow reading is the phrase alone, so strict always holds and it never passes.
 */
function judgeUnmarked(ctx, env, { kind, run, lint: narrow, triggers, rates }) {
  const { page, on, rateOn, wide } = env;
  const block = kind === 'span' ? 'in one block (its words sit in different blocks)' : 'in the same block';
  if (triggers.length === 0) {
    // A rate with no trigger term in its run: the APR must be in the run (one block is the strict reading); the
    // broker of record can acknowledge it as market commentary, and `apr_on_page` says whether the page states one.
    if (!rateOn || narrow.disclosed.apr) return;
    const phrases = [...new Set(rates.map((r) => r.phrase))];
    const missing = ['apr', ...(narrow.disclosed.rate_change ? [] : ['rate_change'])];
    const onPage = wide().disclosed;
    emit(ctx, env, REGZ_RATE_RULE, {
      phrases, at: run.block, line: run.text,
      message: `The page ${page.urlPath} states ${quote(phrases)}, a rate, without the "annual percentage rate" (APR) ${block}${onPage.apr ? ' (an APR elsewhere on the page is in no data-re-ad mark with it)' : ''}: ${RATE_ACK}`,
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
      message: `The page ${page.urlPath} states ${quote(phrases)}, a term of repayment, with no payment, down payment or finance charge ${block} and without ${labelsOf(runMissing)}: ${TERM_ACK}`,
    });
    return;
  }
  const verdict = scopeVerdict({ strict: true, lenient: pageMissing.length > 0 });
  const ruleId = verdict === 'rule' ? REGZ_RULE : TWIN;
  if (!on(ruleId)) return;
  emit(ctx, env, ruleId, {
    phrases, at: run.block, line: run.text, evidence,
    message: ruleId === REGZ_RULE
      ? `The page ${page.urlPath} states ${quote(phrases)}, a Regulation Z trigger term, without ${labelsOf(pageMissing)} ${block} or anywhere else on the page (12 CFR §1026.24(d)).`
      : `The page ${page.urlPath} states ${quote(phrases)}, a Regulation Z trigger term, without ${labelsOf(runMissing)} ${block}; the page states them elsewhere, but no data-re-ad mark puts them in one ad with it (12 CFR §1026.24(d)). Put the example and its disclosures in one data-re-ad mark, as the template does, or have the broker of record confirm they are one ad and acknowledge it.`,
  });
}

/** Runs joined by line breaks: the text, its inline element bounds and where each run starts. */
function joinRuns(runs) {
  let text = '';
  const bounds = [];
  const starts = [];
  runs.forEach((run, i) => {
    if (i > 0) text += '\n';
    starts.push(text.length);
    for (const b of run.bounds ?? []) bounds.push(text.length + b);
    text += run.text;
  });
  return { text, bounds, starts };
}

const oneLine = (s) => s.replace(/\s*\n\s*/g, ' ');

/**
 * The matches of joined runs, each placed in its runs: `first` and `last` are the indexes of the runs holding its
 * start and end (equal when one run holds it), `phrase` is on one line and `line` is the text of those runs.
 * `index` from `lintRegZ`/`lintRate` counts folded characters, so the run starts are counted the same way.
 */
function place(runs, matches) {
  const starts = [];
  let at = 0;
  for (const run of runs) { starts.push(at); at += fold(run.text).length + 1; }
  const runAt = (i) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= i) lo = mid; else hi = mid - 1;
    }
    return lo;
  };
  return matches.map((m) => {
    const first = runAt(m.index);
    const last = runAt(m.index + Math.max(fold(m.phrase).length, 1) - 1);
    const line = first === last ? runs[first].text : runs.slice(first, last + 1).map((r) => r.text).join('\n');
    return { ...m, phrase: oneLine(m.phrase), first, last, line: oneLine(line) };
  });
}

/**
 * The Reg Z units of a page (contract § Reg Z scope): every innermost visible `data-re-ad` mark that holds text,
 * read as one text (its runs joined by line breaks, the runs of nested marks left to them), so a trigger or rate
 * whose words sit in different blocks of the mark is found (review round 5, C7, C11); every run outside every mark
 * that holds a trigger or rate; and, for the text outside every mark read as one (the wide reading less the
 * marks), each trigger or rate that no single unmarked run holds, grouped by the runs it spans. Units are in
 * document order, the spanning ones last. `rateParams` null skips rates. Pure.
 * @param {any} page
 * @param {any} params the `REGZ-TRIGGER` params
 * @param {any|null} rateParams the `REGZ-RATE-NO-APR` params
 * @returns {Array<{ kind: 'mark', mark: any, lint: any, triggers: any[], rates: any[] }
 *   | { kind: 'run'|'span', run: { block: any, text: string }, lint: any, triggers: any[], rates: any[] }>}
 */
export function regZUnits(page, params, rateParams) {
  const marks = new Map();
  const loose = [];
  const order = [];
  for (const run of textRuns(page)) {
    const mark = markScope(run.block, 'ad');
    if (mark) {
      if (!marks.has(mark)) { marks.set(mark, []); order.push(mark); }
      marks.get(mark).push(run);
    } else {
      loose.push(run);
      order.push(run);
    }
  }
  const lintAll = (runs) => {
    const { text, bounds } = joinRuns(runs);
    const lint = lintRegZ(text, params);
    return {
      lint,
      triggers: place(runs, lint.triggers),
      rates: rateParams ? place(runs, lintRate(text, rateParams, { bounds })) : [],
    };
  };
  const units = [];
  for (const item of order) {
    if (marks.has(item)) {
      units.push({ kind: 'mark', mark: item, ...lintAll(marks.get(item)) });
      continue;
    }
    const { lint, triggers, rates } = lintAll([item]);
    if (triggers.length > 0 || rates.length > 0) units.push({ kind: 'run', run: { block: item.block, text: oneLine(item.text) }, lint, triggers, rates });
  }
  // The text outside every mark, read as one: a phrase no single run holds (a dt and its dd, stat tiles) is a claim
  // of its own, never a silent pass (D-018). No run holds it, so its narrow reading is the phrase alone.
  const wide = lintAll(loose);
  const spans = new Map();
  for (const [key, list] of [['triggers', wide.triggers], ['rates', wide.rates]]) {
    for (const m of list.filter((x) => x.first !== x.last)) {
      const id = `${m.first}-${m.last}`;
      if (!spans.has(id)) spans.set(id, { first: m.first, last: m.last, triggers: [], rates: [] });
      spans.get(id)[key].push(m);
    }
  }
  for (const s of [...spans.values()].sort((a, b) => a.first - b.first || a.last - b.last)) {
    const text = loose.slice(s.first, s.last + 1).map((r) => r.text).join('\n');
    const claims = [...s.triggers, ...s.rates].map((m) => m.phrase).join('\n');
    units.push({ kind: 'span', run: { block: loose[s.first].block, text: oneLine(text) }, lint: lintRegZ(claims, params), triggers: s.triggers, rates: s.rates });
  }
  return units;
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
    // The wide reading, linted once per page and only when an unmarked unit needs it.
    let pageLint = null;
    const wide = () => (pageLint ??= lintRegZ(pageText(page).replace(/\n/g, ' '), params));
    const env = { page, kind, params, on, rateOn, wide, seen: new Map() };
    for (const unit of regZUnits(page, params, rateOn ? rateParams : null)) (unit.kind === 'mark' ? judgeMarked : judgeUnmarked)(ctx, env, unit);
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
