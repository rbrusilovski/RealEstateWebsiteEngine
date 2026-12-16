// compliance.reg-z (Phase 2 Step 4.3): Regulation Z trigger terms in mortgage examples, 12 CFR §1026.24(d)
// (niche report §4.9). Rule data: `REGZ-TRIGGER` in `data/compliance/reg-z-triggers.yaml`, whose params hold
// the trigger phrase templates (down payment, term, payment, finance charge) and the disclosure templates
// (APR, whether it may increase). `check` reads the visible text of built pages: each run of text inside one
// block that states a trigger term must have, in the same block (docs/contracts/compliance-markup.md
// § Adjacency and block scope: the nearest grouping block around it that is narrower than the page), the down payment,
// the terms of repayment (a term and a payment amount), the APR and whether it may increase. A trigger with a
// missing disclosure is a blocker (`REGZ-TRIGGER`), unless the scope's only trigger is a term of repayment
// ("30-year fixed" in market commentary): that is `REGZ-TERM-MENTION`, a confirm finding the broker of record can
// acknowledge (review round 1, C1). `lintRegZ(text, params)` is the pure matcher.
import { BLOCK_ELEMENTS, isHidden, locationOf, pageKind, rulePagesInclude, scopeBlock, visibleText, elements } from './markup.js';
import { excerptAround, fold, spans } from './fair-housing.js';

export const REGZ_PLUGIN_ID = 'compliance.reg-z';
export const REGZ_RULE = 'REGZ-TRIGGER';
/** A term of repayment stated with no down payment, payment amount or finance charge in its scope (confirm). */
export const REGZ_TERM_RULE = 'REGZ-TERM-MENTION';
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

const NEVER_TEXT = new Set(['script', 'style', 'template', 'noscript', 'iframe', 'head', 'title', 'object']);
const altOf = (el) => (el.tagName === 'img' || (el.tagName === 'input' && el.attrs?.find((a) => a.name === 'type')?.value?.toLowerCase() === 'image')
  ? (el.attrs?.find((a) => a.name === 'alt')?.value ?? '') : '');

/**
 * Runs of visible text, each inside one block with no block between: `{ block, text }` in document order.
 * A child block ends the run before it and starts a new one after it.
 */
export function textRuns(page) {
  const body = [...elements(page.tree())].find((e) => e.tagName === 'body');
  const runs = [];
  let cur = null;
  const flush = () => { if (cur && cur.text.trim()) runs.push({ block: cur.block, text: cur.text.replace(/\s+/g, ' ').trim() }); cur = null; };
  const add = (block, s) => {
    if (!cur || cur.block !== block) { flush(); cur = { block, text: '' }; }
    cur.text += s;
  };
  const visit = (node, block) => {
    if (node.nodeName === '#text') { add(block, node.value); return; }
    if (!node.tagName || NEVER_TEXT.has(node.tagName) || isHidden(node)) return;
    const isBlock = BLOCK_ELEMENTS.has(node.tagName);
    if (isBlock) flush();
    const own = isBlock ? node : block;
    const alt = altOf(node);
    if (alt) add(own, ` ${alt} `);
    else if (node.tagName === 'br') add(own, ' ');
    for (const child of node.childNodes ?? []) visit(child, own);
    if (isBlock) flush();
  };
  if (body) visit(body, body);
  flush();
  return runs;
}

/**
 * The ad scope of a run's block (contract § Adjacency and block scope): the nearest grouping block (`section`,
 * `article`, `aside`, `figure`, `table` ...; a line item stands for its `ul`, `ol` or `dl`, a card item is its
 * own scope) narrower than the page; with none, the nearest container block
 * (`div` ...) narrower than the page; with none, the run's own block; null when the run sits directly in a
 * page-wide block. Page-wideness is structural (`isPageWide`), so a root wrapper never becomes the scope.
 */
export function adScope(block) {
  return scopeBlock(block);
}

const listOf = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** Whether a scope's triggers are only terms of repayment (no down payment, payment amount or finance charge). */
export const termOnly = (triggers) => triggers.length > 0 && triggers.every((t) => t.kind === 'term');

function lintPages(ctx) {
  // Both rules read the phrase templates of REGZ-TRIGGER.
  const { params } = ctx.rules.get(REGZ_RULE);
  const ruleOn = Object.fromEntries([REGZ_RULE, REGZ_TERM_RULE].map((id) => [id, ctx.applies(id) ? ctx.rules.get(id) : null]));
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    const on = (id) => !!ruleOn[id] && rulePagesInclude(ruleOn[id], kind);
    if (!on(REGZ_RULE) && !on(REGZ_TERM_RULE)) continue;
    // Trigger runs grouped by their ad scope (a run directly in a page-wide block is its own scope).
    const scopes = new Map();
    for (const run of textRuns(page)) {
      const found = lintRegZ(run.text, params).triggers;
      if (found.length === 0) continue;
      const scope = adScope(run.block);
      const k = scope ?? run;
      if (!scopes.has(k)) scopes.set(k, { scope, run, triggers: [] });
      scopes.get(k).triggers.push(...found.map((t) => ({ ...t, line: run.text })));
    }
    const seen = new Map();
    for (const { scope, run, triggers } of scopes.values()) {
      const text = scope ? visibleText(scope).replace(/\n/g, ' ') : run.text;
      const scoped = lintRegZ(text, params);
      const { missing } = scoped;
      if (missing.length === 0) continue;
      // A term of repayment with no payment, down-payment or finance-charge trigger anywhere in the scope may be
      // market commentary: REGZ-TERM-MENTION (confirm). Any other trigger keeps the REGZ-TRIGGER blocker.
      const ruleId = termOnly(scoped.triggers) ? REGZ_TERM_RULE : REGZ_RULE;
      if (!on(ruleId)) continue;
      const first = triggers[0];
      const labels = missing.map((id) => REGZ_DISCLOSURES.find((d) => d.id === id).label);
      const phrases = [...new Set(triggers.map((t) => t.phrase))];
      const base = fold(first.phrase);
      const n = (seen.get(`${ruleId}|${base}`) ?? 0) + 1;
      seen.set(`${ruleId}|${base}`, n);
      const quoted = phrases.map((p) => `"${p}"`).join(', ');
      ctx.report(ruleId, {
        message: ruleId === REGZ_RULE
          ? `The page ${page.urlPath} states ${quoted}, a Regulation Z trigger term, without ${listOf(labels)} in the same block (12 CFR §1026.24(d)).`
          : `The page ${page.urlPath} states ${quoted}, a term of repayment, with no payment, down payment or finance charge in the same block and without ${listOf(labels)}: in an ad for credit it is a Regulation Z trigger term (12 CFR §1026.24(d)); if it is market commentary, the broker of record can acknowledge it.`,
        location: { root: 'dist', file: page.file, page: page.urlPath, ...locationOf(scope ?? run.block), excerpt: excerptAround(first.line, first.phrase) },
        key: `${base}|${n}`,
        evidence: {
          triggers: triggers.map((t) => ({ kind: t.kind, phrase: t.phrase })),
          missing,
          scope: scope ? scope.tagName : null,
          page_kind: kind,
        },
      });
    }
  }
}

export const regZ = {
  id: REGZ_PLUGIN_ID,
  title: 'Regulation Z trigger terms (12 CFR §1026.24(d))',
  tags: ['compliance', 'reg-z'],
  // No required input: `check` reads the built pages with or without --site.
  inputs: [],
  commands: ['check'],
  rules: [REGZ_RULE, REGZ_TERM_RULE],
  paramsSchemas: { [REGZ_RULE]: paramsSchema },
  run(ctx) {
    if (ctx.dist && (ctx.applies(REGZ_RULE) || ctx.applies(REGZ_TERM_RULE))) lintPages(ctx);
  },
};
