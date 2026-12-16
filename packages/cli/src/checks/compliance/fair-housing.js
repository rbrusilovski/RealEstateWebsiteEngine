// compliance.fair-housing (Phase 2 Step 4.1): the fair-housing copy linter. A versioned, explicitly
// non-exhaustive term list (`data/compliance/fair-housing-terms.yaml`, kind `term-list`) drives it; each
// category of the list is one `FH-<CATEGORY>` rule (`params.category`), a `confirm` finding (plan A5: it flags,
// it never rejects). `check` lints the visible text of built pages whose kind the rule covers
// (`applies_to.pages`); `content validate` lints the string fields and Markdown bodies of site content files.
// `lintFairHousing(text, data)` is the pure matcher the Step 6.5 lookup tool reuses.
import { isTodo } from '@website-engine/schema';
import { toPointer } from '../../util/pointer.js';
import { pageKind, rulePagesInclude, visibleText } from './markup.js';

export const FAIR_HOUSING_PLUGIN_ID = 'compliance.fair-housing';
/** `meta.id` of the term list the plugin reads. */
export const FAIR_HOUSING_TERM_LIST = 'fair-housing-terms';
/** One rule per term-list category: `FH-` + the category id in upper case. */
export const FAIR_HOUSING_RULES = Object.freeze([
  'FH-DEMOGRAPHICS-RATINGS', 'FH-DISABILITY', 'FH-EXCLUSIVITY', 'FH-FAMILIAL-STATUS', 'FH-OCCUPANTS',
  'FH-RACE-NATIONAL-ORIGIN', 'FH-RELIGION', 'FH-SAFETY-CODE-WORDS', 'FH-SEX-ORIENTATION-GENDER', 'FH-SOURCE-OF-INCOME',
]);

/** The rule id of a term-list category. */
export const fairHousingRuleId = (categoryId) => `FH-${String(categoryId).toUpperCase()}`;

const paramsSchema = (z) => z.strictObject({
  // The term-list category whose terms this rule flags.
  category: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});

/** Case- and accent-folded text, apostrophes unified. Keeps a 1:1 index map when lengths agree. */
export const fold = (s) => String(s).normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[‘’ʼ]/g, "'");
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Space and hyphen runs inside a phrase match any run of white space or hyphens. */
const SEP = '[\\s\\-\\u2010\\u2011\\u2013\\u2014]+';

/** Matches nothing: the pattern of a phrase with no word parts (R5-C13). */
const NEVER = '(?!)';

/**
 * A whole-word, case- and accent-insensitive pattern for a term or guard phrase. A phrase with no word parts (only
 * white space and hyphens or dashes, such as a full name "-") matches nothing: never the empty string, which would
 * match everywhere and stall a loop over its matches (R5-C13).
 * @param {string} phrase
 * @returns {RegExp}
 */
export function phrasePattern(phrase) {
  const parts = fold(phrase).trim().split(/[\s\-‐‑–—]+/).filter(Boolean).map(escapeRe);
  if (parts.length === 0) return new RegExp(NEVER, 'gu');
  return new RegExp(`(?<![\\p{L}\\p{N}])${parts.join(SEP)}(?![\\p{L}\\p{N}])`, 'gu');
}

const compiled = new WeakMap();

/** Compiled categories of a term list (memoised per frozen categories array). */
function compile(categories) {
  let c = compiled.get(categories);
  if (!c) {
    c = categories.map((cat) => ({
      cat,
      terms: cat.terms.map((t) => ({ term: t, re: phrasePattern(t) })),
      guards: cat.guards.map(phrasePattern),
    }));
    compiled.set(categories, c);
  }
  return c;
}

/**
 * The term-list categories, from a term-list body (`{ categories }`), a DataSet (`byId`) or a categories array.
 * @param {any} data
 * @returns {any[]}
 */
export function termCategories(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.categories)) return data.categories;
  if (typeof data?.byId === 'function') {
    const file = data.byId(FAIR_HOUSING_TERM_LIST);
    if (Array.isArray(file?.body?.categories)) return file.body.categories;
  }
  throw new Error(`fair-housing term list "${FAIR_HOUSING_TERM_LIST}" is not loaded`);
}

/** `[start, end)` of every match of a global pattern in a text. */
export function spans(re, text) {
  const out = [];
  for (const m of text.matchAll(re)) out.push([m.index, m.index + m[0].length]);
  return out;
}

/**
 * Fair-housing flags in a text: every term match not inside one of its category's guards, in text order.
 * Pure: no I/O, no rule registry. `phrase` is the matched text as written when folding kept its length.
 * @param {string} text
 * @param {any} data term-list body, DataSet or categories array
 * @param {{ categories?: string[] }} [opts] limit to these category ids
 * @returns {Array<{ rule: string, category: string, label: string, reason: string, alternatives: string[],
 *   term: string, phrase: string, index: number }>}
 */
export function lintFairHousing(text, data, opts = {}) {
  const raw = String(text ?? '');
  const folded = fold(raw);
  const same = folded.length === raw.length;
  const only = opts.categories ? new Set(opts.categories) : null;
  const out = [];
  for (const { cat, terms, guards } of compile(termCategories(data))) {
    if (only && !only.has(cat.id)) continue;
    const guarded = guards.flatMap((g) => spans(g, folded));
    const found = terms.flatMap(({ term, re }) => spans(re, folded)
      .filter(([s, e]) => !guarded.some(([gs, ge]) => gs <= s && e <= ge))
      .map(([s, e]) => ({ term, s, e })));
    // Longest first: a shorter term inside a longer match of the same category ("safe" in "safe
    // neighborhood") is one flag, the longer one.
    found.sort((a, b) => (b.e - b.s) - (a.e - a.s) || a.s - b.s);
    const kept = [];
    for (const f of found) {
      if (kept.some((k) => k.s <= f.s && f.e <= k.e)) continue;
      kept.push(f);
      out.push({
        rule: fairHousingRuleId(cat.id), category: cat.id, label: cat.label, reason: cat.reason,
        alternatives: [...cat.alternatives], term: f.term, phrase: (same ? raw : folded).slice(f.s, f.e), index: f.s,
      });
    }
  }
  return out.sort((a, b) => a.index - b.index || a.rule.localeCompare(b.rule));
}

/** Group matches by (rule, term): first match plus the count, in first-seen order. */
function groupMatches(matches) {
  const groups = new Map();
  for (const m of matches) {
    const k = `${m.rule}|${fold(m.term)}`;
    const g = groups.get(k);
    if (g) g.occurrences += 1;
    else groups.set(k, { ...m, occurrences: 1 });
  }
  return [...groups.values()];
}

const MAX_EXCERPT = 160;
/** A line trimmed to at most 160 characters around the phrase. */
export function excerptAround(line, phrase) {
  const t = line.trim();
  if (t.length <= MAX_EXCERPT) return t;
  const i = Math.max(0, fold(t).indexOf(fold(phrase)) - 60);
  return `${i > 0 ? '…' : ''}${t.slice(i, i + MAX_EXCERPT)}…`;
}

const evidenceOf = (g) => ({
  category: g.category, label: g.label, reason: g.reason, alternatives: g.alternatives,
  term: g.term, phrase: g.phrase, occurrences: g.occurrences,
});

const MAX_MESSAGE = 500;
function message(g, where) {
  const base = `"${g.phrase}" ${where} may indicate a preference fair-housing rules forbid (${g.label}): ${g.reason}`;
  const withAlt = `${base} Instead: ${g.alternatives[0]}.`;
  if (withAlt.length <= MAX_MESSAGE) return withAlt;
  return base.length <= MAX_MESSAGE ? base : `${base.slice(0, MAX_MESSAGE - 3)}...`;
}

/** Rules of this plugin that apply to the run, keyed by category id. */
function activeRules(ctx) {
  const categories = termCategories(ctx.data);
  const known = new Set(categories.map((c) => c.id));
  const byCategory = new Map();
  for (const id of FAIR_HOUSING_RULES) {
    const rule = ctx.rules.get(id);
    if (!known.has(rule.params.category)) throw new Error(`${id} names category "${rule.params.category}", which ${FAIR_HOUSING_TERM_LIST} does not have`);
    if (ctx.applies(id)) byCategory.set(rule.params.category, rule);
  }
  return { categories, byCategory };
}

/** `check`: the visible text of each built page whose kind the category's rule covers. */
function lintPages(ctx, { categories, byCategory }) {
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    const cats = [...byCategory.values()].filter((r) => rulePagesInclude(r, kind)).map((r) => r.params.category);
    if (cats.length === 0) continue;
    const lines = visibleText(page).split('\n');
    const matches = lines.flatMap((line) => lintFairHousing(line, categories, { categories: cats }).map((m) => ({ ...m, line })));
    for (const g of groupMatches(matches)) {
      ctx.report(g.rule, {
        message: message(g, `on ${page.urlPath}`),
        location: { root: 'dist', file: page.file, page: page.urlPath, excerpt: excerptAround(g.line, g.phrase) },
        key: `${g.category}|${fold(g.term)}`,
        evidence: { ...evidenceOf(g), page_kind: kind },
      });
    }
  }
}

/** A string that is an address, path or e-mail rather than copy (one token with `/`, `@` or `:`). */
const notCopy = (s) => /^\S+$/.test(s.trim()) && /[/@:]/.test(s);

/** Every copy string of a content entry with its path (site.yaml's `compliance` record is not copy). */
function copyStrings(entry) {
  const out = [];
  const visit = (v, p) => {
    if (typeof v === 'string') { if (!isTodo(v) && !notCopy(v)) out.push({ path: p, value: v }); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => visit(x, [...p, i])); return; }
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visit(x, [...p, k]);
  };
  for (const [k, v] of Object.entries(entry.raw ?? {})) {
    if (entry.collection === 'site' && k === 'compliance') continue;
    visit(v, [k]);
  }
  return out;
}

/** `content validate`: the string fields and Markdown bodies of every content entry. */
function lintContent(ctx, { categories, byCategory }) {
  const cats = [...byCategory.keys()];
  if (cats.length === 0) return;
  const lint = (text) => lintFairHousing(text, categories, { categories: cats });
  for (const entries of ctx.site.entries.values()) {
    for (const entry of entries) {
      for (const { path, value } of copyStrings(entry)) {
        const field = toPointer(path);
        for (const g of groupMatches(lint(value))) {
          ctx.report(g.rule, {
            message: message(g, `in ${entry.file} ${field}`),
            location: { root: 'site', file: entry.file, ...entry.locate(path), field, excerpt: excerptAround(value.split('\n')[0], g.phrase) },
            key: `${g.category}|${fold(g.term)}`,
            evidence: evidenceOf(g),
          });
        }
      }
      if (typeof entry.body !== 'string') continue;
      const lines = entry.body.split(/\r?\n/);
      const matches = lines.flatMap((line, i) => lint(line).map((m) => ({ ...m, line, lineNo: (entry.bodyStartLine ?? 1) + i })));
      for (const g of groupMatches(matches)) {
        ctx.report(g.rule, {
          message: message(g, `in the body of ${entry.file}`),
          location: { root: 'site', file: entry.file, line: g.lineNo, excerpt: excerptAround(g.line, g.phrase) },
          key: `body|${g.category}|${fold(g.term)}`,
          evidence: evidenceOf(g),
        });
      }
    }
  }
}

export const fairHousing = {
  id: FAIR_HOUSING_PLUGIN_ID,
  title: 'Fair-housing copy linter',
  tags: ['compliance', 'fair-housing'],
  // No required input: `check` lints the built pages (with or without --site), `content validate` the
  // site's content files.
  inputs: [],
  commands: ['check', 'content-validate'],
  rules: [...FAIR_HOUSING_RULES],
  paramsSchemas: Object.fromEntries(FAIR_HOUSING_RULES.map((id) => [id, paramsSchema])),
  run(ctx) {
    if (ctx.options.command === 'content-validate') {
      if (ctx.site) lintContent(ctx, activeRules(ctx));
      return;
    }
    if (ctx.dist) lintPages(ctx, activeRules(ctx));
  },
};
