// compliance.idx (Phase 2 Step 5.1): IDX display rules (niche report §3.1-3.2, §4.7). Every IDX block on a
// built page (docs/contracts/compliance-markup.md § Listing, IDX and image marks) must show the MLS disclaimer,
// the MLS icon, the listing firm and the MLS copyright notice, and must show no confidential MLS field and no
// offer of compensation.
//
// Rules and values (decision D-011): the rules `IDX-DISCLAIMER`, `IDX-MLS-ICON`, `IDX-LISTING-FIRM`,
// `IDX-COPYRIGHT` and `IDX-NO-CONFIDENTIAL` are defined once, in `data/compliance/mls/_strict-default.yaml`, and
// `IDX-NO-COMPENSATION` in `data/compliance/federal.yaml`; the plugin reads them from the registry. The values
// (disclaimer text, icon file, copyright notice, confidential fields, attribution) come from the site's MLS
// profile (`site.mls.profile`, absent means `strict-default`), and any value the profile leaves null falls back
// to the strict default's. An unknown profile is MLS-PROFILE-UNKNOWN (Step 2.5) and is checked as the strict
// default. Severity is the rule's, the same under every profile.
//
// Where it looks: every visible `data-re-idx="block"` element; on a page with IDX parts but no block mark, and
// (for a site with `listing_mode: idx_vendor`) on every listings-index or listing page without a block mark,
// the page's body stands for one block (fail closed).
import { DEFAULT_MLS_PROFILE, MLS_PROFILE_KIND, mlsProfileId } from '../../site/mls-profile.js';
import { elements, isHidden, lineText, locationOf, marked, pageKind, rulePagesInclude } from './markup.js';
import { fold, phrasePattern } from './fair-housing.js';

export const IDX_PLUGIN_ID = 'compliance.idx';
export const IDX_RULES = Object.freeze({
  disclaimer: 'IDX-DISCLAIMER',
  icon: 'IDX-MLS-ICON',
  firm: 'IDX-LISTING-FIRM',
  copyright: 'IDX-COPYRIGHT',
  confidential: 'IDX-NO-CONFIDENTIAL',
  compensation: 'IDX-NO-COMPENSATION',
});
/** Page kinds an `idx_vendor` site's IDX content is assumed to be on when no block is marked. */
export const IDX_VENDOR_PAGE_KINDS = Object.freeze(['listings-index', 'listing']);

const phrases = (z) => z.array(z.string().min(1)).min(1);
const paramsSchemas = {
  [IDX_RULES.disclaimer]: (z) => z.strictObject({ reliability_phrases: phrases(z) }),
  [IDX_RULES.icon]: (z) => z.strictObject({ icon_words: phrases(z) }),
  [IDX_RULES.firm]: (z) => z.strictObject({ phrases: phrases(z) }),
  [IDX_RULES.copyright]: (z) => z.strictObject({ markers: phrases(z) }),
  [IDX_RULES.confidential]: (z) => z.strictObject({ field_labels: z.record(z.string().min(1), phrases(z)) }),
  [IDX_RULES.compensation]: (z) => z.strictObject({ labels: phrases(z) }),
};

const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const ws = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * The effective MLS profile values of a site: the strict default's `mls` header overlaid with the named
 * profile's non-null values. `id` is the profile used (`strict-default` when the named one is not loaded).
 * @param {{ byKind: (kind: string) => Array<{ meta: { id: string }, body: any }> }} data loaded engine data
 * @param {string} [requested] profile id (absent means strict-default)
 * @returns {{ id: string, requested: string, values: Record<string, any> }}
 */
export function mlsProfileValues(data, requested = DEFAULT_MLS_PROFILE) {
  const files = data.byKind(MLS_PROFILE_KIND);
  const strict = files.find((f) => f.meta.id === DEFAULT_MLS_PROFILE);
  const chosen = files.find((f) => f.meta.id === requested);
  const values = { ...(strict?.body?.mls ?? {}) };
  for (const [k, v] of Object.entries(chosen?.body?.mls ?? {})) if (v !== null && v !== undefined) values[k] = v;
  return { id: chosen ? requested : DEFAULT_MLS_PROFILE, requested, values };
}

const compiled = new Map();
const pattern = (p) => {
  let re = compiled.get(p);
  if (!re) compiled.set(p, (re = phrasePattern(p)));
  return re;
};
/** Phrases of `list` found in `text` (whole words, case and accents ignored). Pure. */
export function phrasesIn(text, list) {
  const folded = fold(text ?? '');
  return (list ?? []).filter((p) => {
    const re = pattern(p);
    re.lastIndex = 0;
    return re.test(folded);
  });
}
/** Whether `text` holds `exact` word for word (white space runs ignored, case and punctuation kept). */
export const holdsExact = (text, exact) => ws(text).includes(ws(exact));

/**
 * IDX blocks on a page: `{ element, source }`, where source is `markup` (a `data-re-idx="block"` element),
 * `parts` (IDX parts on a page with no block mark) or `page` (an idx_vendor listings page with no IDX mark).
 * @param {any} page
 * @param {{ idxVendor?: boolean }} [opts]
 */
export function idxBlocks(page, { idxVendor = false } = {}) {
  const blocks = marked(page, 'idx', 'block');
  if (blocks.length > 0) return blocks.map((element) => ({ element, source: 'markup' }));
  const parts = marked(page, 'idx').length > 0;
  if (!parts && !(idxVendor && IDX_VENDOR_PAGE_KINDS.includes(pageKind(page)))) return [];
  const body = [...elements(page.tree())].find((e) => e.tagName === 'body');
  return body ? [{ element: body, source: parts ? 'parts' : 'page' }] : [];
}

const isImage = (el) => el.tagName === 'img' || el.tagName === 'svg'
  || (el.tagName === 'input' && (attr(el, 'type') ?? '').toLowerCase() === 'image');
/** Visible images of an element: the element itself when it is one, else the images inside it. */
const imagesOf = (el) => (isImage(el) ? [el] : [...elements(el)].filter(isImage)).filter((img) => !isHidden(img));

/** File name part of an image `src` (query and fragment dropped). */
const fileName = (src) => String(src ?? '').split(/[?#]/)[0].split('/').pop();

/**
 * Problems of one IDX block under the effective profile values and the rules' params. Pure (no reporting).
 * @returns {Record<string, any>} rule id -> evidence of the problem (absent when the block passes that rule)
 */
export function blockProblems(block, values, params) {
  const out = {};
  const parts = (el, name) => marked(el, 'idx', name);
  const textOf = (els, fallback) => (els.length > 0 ? els.map(lineText) : [lineText(fallback)]);

  // IDX-DISCLAIMER
  {
    const marks = parts(block, 'disclaimer');
    const texts = textOf(marks, block);
    const exact = values.disclaimer_text ?? null;
    const ok = exact
      ? texts.some((t) => holdsExact(t, exact))
      : texts.some((t) => phrasesIn(t, params[IDX_RULES.disclaimer].reliability_phrases).length > 0);
    if (!ok) out[IDX_RULES.disclaimer] = { marked: marks.length, profile_text: exact !== null };
  }

  // IDX-MLS-ICON
  {
    const marks = parts(block, 'mls-icon');
    const url = values.mls_icon_url ?? null;
    const words = params[IDX_RULES.icon].icon_words;
    const candidates = marks.length > 0
      ? marks.flatMap(imagesOf)
      : imagesOf(block).filter((img) => (url ? true : phrasesIn(`${attr(img, 'alt') ?? ''} ${fileName(attr(img, 'src')).replace(/[._-]+/g, ' ')}`, words).length > 0));
    const ok = url ? candidates.some((img) => ws(attr(img, 'src')) === ws(url)) : candidates.length > 0;
    if (!ok) out[IDX_RULES.icon] = { marked: marks.length, profile_icon: url !== null };
  }

  // IDX-LISTING-FIRM
  if (values.listing_firm_attribution?.required !== false) {
    const cards = marked(block, 'listing');
    const units = cards.length > 0 ? cards : [block];
    const missing = units.filter((u) => {
      const marks = parts(u, 'listing-firm');
      if (marks.length > 0) return !marks.some((m) => ws(lineText(m)).length > 0);
      return phrasesIn(lineText(u), params[IDX_RULES.firm].phrases).length === 0;
    });
    if (missing.length > 0) {
      out[IDX_RULES.firm] = { listings: cards.length, missing: missing.length, missing_listing_ids: cards.length > 0 ? missing.map((u) => attr(u, 'data-re-listing') ?? '') : [] };
    }
  }

  // IDX-COPYRIGHT
  {
    const marks = parts(block, 'copyright');
    const texts = textOf(marks, block);
    const exact = values.copyright_notice ?? null;
    const markers = params[IDX_RULES.copyright].markers.map((m) => m.toLowerCase());
    const ok = exact
      ? texts.some((t) => holdsExact(t, exact))
      : texts.some((t) => markers.some((m) => (/^[\p{L}\p{N}]+$/u.test(m) ? phrasesIn(t, [m]).length > 0 : t.toLowerCase().includes(m))));
    if (!ok) out[IDX_RULES.copyright] = { marked: marks.length, profile_text: exact !== null };
  }

  const text = lineText(block);
  // IDX-NO-CONFIDENTIAL
  {
    const labels = params[IDX_RULES.confidential].field_labels;
    const found = (values.confidential_fields ?? []).map((field) => ({
      field,
      labels: phrasesIn(text, [...new Set([...(labels[field] ?? []), field.replace(/_/g, ' ')])]),
    })).filter((f) => f.labels.length > 0);
    if (found.length > 0) out[IDX_RULES.confidential] = { fields: found.map((f) => f.field), labels: found.flatMap((f) => f.labels) };
  }

  // IDX-NO-COMPENSATION
  {
    const found = phrasesIn(text, params[IDX_RULES.compensation].labels);
    if (found.length > 0) out[IDX_RULES.compensation] = { labels: found };
  }
  return out;
}

const MESSAGES = {
  [IDX_RULES.disclaimer]: (e, p) => (e.profile_text
    ? `does not show the disclaimer of MLS profile ${p} word for word`
    : `does not show an MLS disclaimer saying the information is deemed reliable but not guaranteed (MLS profile ${p} gives no disclaimer text)`),
  [IDX_RULES.icon]: (e, p) => (e.profile_icon
    ? `does not show the MLS icon file that MLS profile ${p} names`
    : `does not show the MLS icon${e.marked > 0 ? ' (its data-re-idx="mls-icon" element holds no image)' : ''}`),
  [IDX_RULES.firm]: (e) => (e.listings > 0
    ? `does not name the listing firm on ${e.missing} of its ${e.listings} listings`
    : 'does not name the listing firm'),
  [IDX_RULES.copyright]: (e, p) => (e.profile_text
    ? `does not show the copyright notice of MLS profile ${p} word for word`
    : 'does not show the MLS copyright notice'),
  [IDX_RULES.confidential]: (e) => `shows confidential MLS fields (${e.fields.join(', ')}: "${e.labels.join('", "')}")`,
  [IDX_RULES.compensation]: (e) => `shows an offer of compensation ("${e.labels.join('", "')}"), which IDX displays may not show since the NAR settlement`,
};

function checkPages(ctx) {
  const config = ctx.site?.config ?? null;
  const idxVendor = config?.listing_mode === 'idx_vendor';
  const profile = mlsProfileValues(ctx.data, mlsProfileId(config));
  const active = Object.values(IDX_RULES).filter((id) => ctx.applies(id));
  if (active.length === 0) return;
  const params = Object.fromEntries(Object.values(IDX_RULES).map((id) => [id, ctx.rules.get(id).params]));
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    idxBlocks(page, { idxVendor }).forEach(({ element, source }, i) => {
      const problems = blockProblems(element, profile.values, params);
      for (const ruleId of active) {
        const ev = problems[ruleId];
        if (!ev || !rulePagesInclude(ctx.rules.get(ruleId), kind)) continue;
        const where = source === 'markup' ? `The IDX block on ${page.urlPath}` : `${page.urlPath} (IDX content${source === 'page' ? ' of an idx_vendor site' : ''})`;
        ctx.report(ruleId, {
          message: `${where} ${MESSAGES[ruleId](ev, profile.id)}.`,
          location: { root: 'dist', file: page.file, page: page.urlPath, ...(source === 'markup' ? locationOf(element) : {}) },
          key: `block${i + 1}`,
          evidence: { ...ev, profile: profile.id, profile_requested: profile.requested, block: source, block_index: i + 1, page_kind: kind },
        });
      }
    });
  }
}

export const idx = {
  id: IDX_PLUGIN_ID,
  title: 'IDX display rules (MLS profile)',
  tags: ['compliance', 'idx'],
  // No required input: marked IDX blocks are checked with or without --site (strict default without one);
  // with --site the site's MLS profile and listing_mode apply.
  inputs: [],
  commands: ['check'],
  rules: Object.values(IDX_RULES),
  paramsSchemas,
  run(ctx) {
    if (ctx.dist) checkPages(ctx);
  },
};
