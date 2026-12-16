// compliance.free-claims (Phase 2 Step 4.3): the "free" copy linter. NAR Code of Ethics Standard of Practice
// 12-1 and the NAR settlement (niche report §4.3, §4.7): copy may not call buyer or seller services "free",
// "no cost to you" or "seller pays" unless the firm receives no compensation from any source, which the
// engine cannot know, so every claim is a `confirm` finding (plan A5: it flags, it never rejects). The phrase
// list and its guards ("toll-free", "feel free", "free of" ...) are `NAR-12-1` params in
// `data/compliance/nar-code.yaml`. `check` lints the visible text of built pages whose kind the rule covers,
// on every site (members and non-members alike). `lintFreeClaims(text, params)` is the pure matcher.
import { pageKind, rulePagesInclude, visibleText } from './markup.js';
import { excerptAround, fold, phrasePattern, spans } from './fair-housing.js';

export const FREE_CLAIMS_PLUGIN_ID = 'compliance.free-claims';
export const FREE_CLAIMS_RULE = 'NAR-12-1';

const paramsSchema = (z) => z.strictObject({
  phrases: z.array(z.string().min(1)).min(1),
  guards: z.array(z.string().min(1)),
});

const compiled = new WeakMap();
function compile(params) {
  let c = compiled.get(params);
  if (!c) {
    c = {
      phrases: params.phrases.map((p) => ({ phrase: p, re: phrasePattern(p) })),
      guards: params.guards.map(phrasePattern),
    };
    compiled.set(params, c);
  }
  return c;
}

/**
 * "Free" claims in a text: every phrase match not inside a guard; a shorter phrase inside a longer match
 * ("no cost" in "no cost to you") is one claim, the longer one. Pure.
 * @param {string} text
 * @param {{ phrases: string[], guards: string[] }} params the `NAR-12-1` params
 * @returns {Array<{ term: string, phrase: string, index: number }>} in text order; `phrase` is the text as written
 */
export function lintFreeClaims(text, params) {
  const raw = String(text ?? '');
  const folded = fold(raw);
  const same = folded.length === raw.length;
  const { phrases, guards } = compile(params);
  const guarded = guards.flatMap((g) => spans(g, folded));
  const found = phrases.flatMap(({ phrase, re }) => spans(re, folded)
    .filter(([s, e]) => !guarded.some(([gs, ge]) => gs <= s && e <= ge))
    .map(([s, e]) => ({ term: phrase, s, e })));
  found.sort((a, b) => (b.e - b.s) - (a.e - a.s) || a.s - b.s);
  const kept = [];
  for (const f of found) if (!kept.some((k) => k.s <= f.s && f.e <= k.e)) kept.push(f);
  return kept
    .map((f) => ({ term: f.term, phrase: (same ? raw : folded).slice(f.s, f.e), index: f.s }))
    .sort((a, b) => a.index - b.index);
}

function lintPages(ctx) {
  const rule = ctx.rules.get(FREE_CLAIMS_RULE);
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    if (!rulePagesInclude(rule, kind)) continue;
    const groups = new Map();
    for (const line of visibleText(page).split('\n')) {
      for (const m of lintFreeClaims(line, rule.params)) {
        const k = fold(m.term);
        const g = groups.get(k);
        if (g) g.occurrences += 1;
        else groups.set(k, { ...m, line, occurrences: 1 });
      }
    }
    for (const [k, g] of groups) {
      ctx.report(FREE_CLAIMS_RULE, {
        message: `"${g.phrase}" on ${page.urlPath} may call a buyer's or seller's services free; NAR Standard of Practice 12-1 allows that only when the firm receives no compensation from any source. Confirm, or describe what the service includes instead.`,
        location: { root: 'dist', file: page.file, page: page.urlPath, excerpt: excerptAround(g.line, g.phrase) },
        key: k,
        evidence: { term: g.term, phrase: g.phrase, occurrences: g.occurrences, page_kind: kind },
      });
    }
  }
}

export const freeClaims = {
  id: FREE_CLAIMS_PLUGIN_ID,
  title: '"Free" claims linter (NAR 12-1)',
  tags: ['compliance', 'nar'],
  // No required input: `check` lints the built pages with or without --site.
  inputs: [],
  commands: ['check'],
  rules: [FREE_CLAIMS_RULE],
  paramsSchemas: { [FREE_CLAIMS_RULE]: paramsSchema },
  run(ctx) {
    if (ctx.dist && ctx.applies(FREE_CLAIMS_RULE)) lintPages(ctx);
  },
};
