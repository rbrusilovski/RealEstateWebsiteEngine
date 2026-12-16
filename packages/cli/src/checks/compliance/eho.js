// compliance.eho (Phase 2 Step 4.4): the Equal Housing Opportunity statement (niche report §4.1). No federal
// regulation mandates it on a broker's website (HUD removed the Part 109 advertising guidelines in 1996), but it
// is near-universal and recommended, so `EHO-STATEMENT` in `data/compliance/federal.yaml` is a `warn`: every
// built page whose kind the rule covers should show it, usually in the footer. A page shows it when its visible
// text (logo `alt` text included) contains one of the rule's `params.statements`, or when an element marked
// `data-re-eho` holds the statement text or a logo image (docs/contracts/compliance-markup.md § Consent, EHO and
// REALTOR® marks). Whether a state mandates it is the checklist-only `EHO-WEBSITE-MANDATE`.
import { elements, locationOf, marked, pageKind, rulePagesInclude, visibleText } from './markup.js';
import { fold, phrasePattern } from './fair-housing.js';

export const EHO_PLUGIN_ID = 'compliance.eho';
export const EHO_RULE = 'EHO-STATEMENT';

const paramsSchema = (z) => z.strictObject({
  statements: z.array(z.string().min(1)).min(1),
});

const compiled = new WeakMap();
const patterns = (params) => {
  let c = compiled.get(params);
  if (!c) compiled.set(params, (c = params.statements.map(phrasePattern)));
  return c;
};

/**
 * Whether a text holds one of the statements (whole words, case and accents ignored). Pure.
 * @param {string} text
 * @param {{ statements: string[] }} params the `EHO-STATEMENT` params
 */
export function hasEhoStatement(text, params) {
  const folded = fold(text ?? '');
  return patterns(params).some((re) => {
    re.lastIndex = 0;
    return re.test(folded);
  });
}

const isImage = (el) => el.tagName === 'img' || el.tagName === 'svg'
  || (el.tagName === 'input' && el.attrs?.some((a) => a.name === 'type' && a.value.toLowerCase() === 'image'));

/**
 * Where a page shows the statement: `{ found, source, element }`. `markup` when a visible `data-re-eho` element
 * holds the statement text or a logo image (an `<img>`, `<svg>` or image input, itself or inside it), else
 * `text` when the page's visible text holds it, else `found: false`.
 * @param {any} page
 * @param {{ statements: string[] }} params
 */
export function ehoStatement(page, params) {
  for (const el of marked(page, 'eho')) {
    if (hasEhoStatement(visibleText(el), params) || isImage(el) || [...elements(el)].some(isImage)) {
      return { found: true, source: 'markup', element: el };
    }
  }
  if (hasEhoStatement(visibleText(page), params)) return { found: true, source: 'text', element: null };
  return { found: false, source: null, element: null };
}

function checkPages(ctx) {
  const rule = ctx.rules.get(EHO_RULE);
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    if (!rulePagesInclude(rule, kind) || ehoStatement(page, rule.params).found) continue;
    const marks = marked(page, 'eho');
    ctx.report(EHO_RULE, {
      message: `Page ${page.urlPath} (${kind}) does not show the Equal Housing Opportunity statement${marks.length > 0 ? ' (its data-re-eho element holds neither the statement nor a logo)' : ''}; it is recommended on every page, usually in the footer (not federally mandated on websites since HUD removed 24 CFR Part 109 in 1996).`,
      location: { root: 'dist', file: page.file, page: page.urlPath, ...(marks[0] ? locationOf(marks[0]) : {}) },
      evidence: { page_kind: kind, marked: marks.length },
    });
  }
}

export const eho = {
  id: EHO_PLUGIN_ID,
  title: 'Equal Housing Opportunity statement',
  tags: ['compliance', 'eho'],
  // No required input: a federal recommendation, checked on the built pages with or without --site.
  inputs: [],
  commands: ['check'],
  rules: [EHO_RULE],
  paramsSchemas: { [EHO_RULE]: paramsSchema },
  run(ctx) {
    if (ctx.dist && ctx.applies(EHO_RULE)) checkPages(ctx);
  },
};
