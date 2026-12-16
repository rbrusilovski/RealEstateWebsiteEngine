// compliance.listings (Phase 2 Step 5.2): sold claims, listing status labels and MLS photo rights (niche report
// §2.4, §3.1-3.2; N09, N22, N23). Rules in `data/compliance/nar-code.yaml`:
//   NAR-12-7               a "sold" claim is tied to a closed listing the client took part in (SoP 12-7): not a
//                          listing the content does not hold, not a listing whose status is not closed, and a
//                          sale closed at a prior firm (`prior_firm_name`) names that firm next to the claim.
//   LISTING-SOLD-ROLE      a closed listing shown as sold states the client's role (`client_role`: listing side,
//                          buyer side or both); "Sold by [agent]" alone is not a role.
//   LISTING-STATUS-LABEL   a closed or pending listing shown on a page carries its status label.
//   LISTING-MLS-PHOTO-RIGHTS  (info, unverified) a listing with MLS photos, for the broker to confirm the rights.
//
// Where it looks (docs/contracts/compliance-markup.md § Listing, IDX and image marks): every visible
// `data-re-listing="<id>"` element is one listing block; outside them, each place a page's visible text names a
// content listing's street address is one, grown block by block, through grouping blocks (a card's `li`,
// `figure`, a "Recently sold" `section`), while it stays narrower than the page (structural `isPageWide`), names
// no other listing and holds no marked listing (fail closed: a mention always counts, and reads wide); past a
// card boundary (`li`, `dd`, `article`, `section`, `aside`) it takes in only an `li`/`dd` around the card or a
// block whose other children are headings. A `listing` page with no listing mark that names exactly one listing
// is that listing's block as a whole. The role is read from `data-re-sold-role` elements in the block, else from
// the block's text. Text matching is whole words, case and accents ignored (`phrasesIn`).
import { DEFAULT_MLS_PROFILE } from '../../site/mls-profile.js';
import { toPointer } from '../../util/pointer.js';
import { elements, isHidden, lineText, locationOf, marked, pageKind, rulePagesInclude, blockOf, isPageWide, hasVisibleContent } from './markup.js';
import { fold, phrasePattern } from './fair-housing.js';
import { idxBlocks, phrasesIn } from './idx.js';

export const LISTINGS_PLUGIN_ID = 'compliance.listings';
export const LISTING_RULES = Object.freeze({
  sold: 'NAR-12-7',
  role: 'LISTING-SOLD-ROLE',
  status: 'LISTING-STATUS-LABEL',
  photos: 'LISTING-MLS-PHOTO-RIGHTS',
});
/** Confirm twin of each scope-dependent blocker (D-019), keyed by the base rule: declared in `rules` only, with no
 * paramsSchemas entry (a twin has no params; the producer reads the base rule's) and outside the rule lists `run`
 * loops over. */
export const LISTING_TWINS = Object.freeze(Object.fromEntries([LISTING_RULES.sold, LISTING_RULES.role, LISTING_RULES.status].map((id) => [id, `${id}-UNMARKED`])));
export const CLIENT_ROLE_VALUES = Object.freeze(['listing', 'buyer', 'both']);
/** Statuses that need a label wherever the listing is shown. */
export const LABELLED_STATUSES = Object.freeze(['closed', 'pending']);

const phrases = (z) => z.array(z.string().min(1)).min(1);
const paramsSchemas = {
  [LISTING_RULES.sold]: (z) => z.strictObject({ sold_words: phrases(z) }),
  [LISTING_RULES.role]: (z) => z.strictObject({ role_phrases: z.strictObject({ listing: phrases(z), buyer: phrases(z), both: phrases(z) }) }),
  [LISTING_RULES.status]: (z) => z.strictObject({ status_labels: z.strictObject({ closed: phrases(z), pending: phrases(z) }) }),
  [LISTING_RULES.photos]: (z) => z.strictObject({}),
};

const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const contains = (outer, inner) => {
  for (let n = inner; n; n = n.parentNode) if (n === outer) return true;
  return false;
};

// Street-type words and their usual abbreviations, so "88 Pelican Ct." names "88 Pelican Court".
const STREET_TYPES = [
  ['street', 'st'], ['avenue', 'ave'], ['road', 'rd'], ['drive', 'dr'], ['court', 'ct'], ['lane', 'ln'],
  ['boulevard', 'blvd'], ['place', 'pl'], ['circle', 'cir'], ['terrace', 'ter'], ['parkway', 'pkwy'],
  ['highway', 'hwy'], ['trail', 'trl'], ['square', 'sq'], ['way', 'wy'],
];

/**
 * Spellings of a street address a page may use: the address itself and, when its last word is a street type,
 * the same address with the type's other spelling. Pure.
 * @param {string} street
 * @returns {string[]}
 */
export function streetVariants(street) {
  const s = String(street ?? '').replace(/\s+/g, ' ').trim();
  if (s === '') return [];
  const words = s.split(' ');
  const last = fold(words[words.length - 1]).replace(/\.$/, '');
  const pair = STREET_TYPES.find((p) => p.includes(last));
  const key = (v) => fold(v).replace(/\.$/, '');
  const out = new Map([[key(s), s]]);
  if (pair && words.length > 1) {
    for (const alt of pair) {
      const v = [...words.slice(0, -1), alt].join(' ');
      if (!out.has(key(v))) out.set(key(v), v);
    }
  }
  return [...out.values()];
}

/** Card boundaries: once a listing block is, or has taken in, one of these, it grows only as `takesIn` allows. */
const CARD_BOUNDARIES = new Set(['li', 'dd', 'article', 'section', 'aside']);
const HEADING_LIKE = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hgroup', 'header']);

/**
 * Whether a listing block that is, or holds, a card boundary takes in `parent` (review round 3, C8): when the
 * parent is itself an `li` or `dd` (an item wrapping an `article` and a badge is one card), or when every visible
 * child of the parent other than the one holding the unit is heading-like (`h1`-`h6`, `hgroup`, `header`). The
 * parent is narrower than the page here, so a `header` in it is never a page landmark.
 */
function takesIn(parent, unit) {
  if (parent.tagName === 'li' || parent.tagName === 'dd') return true;
  return (parent.childNodes ?? []).every((c) => contains(c, unit) || !hasVisibleContent(c) || HEADING_LIKE.has(c.tagName));
}

const PATTERNS = new Map();
/** How many times `text` names one of `variants` (whole words, case and accents ignored). Pure. */
export function countIn(text, variants) {
  const folded = fold(text ?? '');
  let n = 0;
  for (const v of variants ?? []) {
    let re = PATTERNS.get(v);
    if (!re) PATTERNS.set(v, (re = phrasePattern(v)));
    n += [...folded.matchAll(re)].length;
  }
  return n;
}

/**
 * The site's listings: `{ id, entry, data, variants }` for every valid content listing (variants are empty when
 * `display_address` is false), plus the ids of invalid listing entries (known, but not checked).
 * @param {any} site loaded SiteModel
 */
export function siteListings(site) {
  const listings = [];
  const invalidIds = new Set();
  for (const entry of site?.entries?.get('listings') ?? []) {
    if (!entry.data) {
      invalidIds.add(entry.id);
      continue;
    }
    const d = entry.data;
    const street = typeof d.address?.street === 'string' && !/^TODO:/i.test(d.address.street.trim()) ? d.address.street : '';
    listings.push({ id: entry.id, entry, data: d, variants: d.display_address === false ? [] : streetVariants(street) });
  }
  return { listings, invalidIds };
}

/**
 * Listing blocks on a page: `{ element, listingId, source }`, where source is `markup` (a `data-re-listing`
 * element), `address` (a block around a listing's street address) or `page` (a `listing` page naming one listing).
 * @param {any} page
 * @param {Array<{ id: string, variants: string[] }>} listings
 */
export function listingBlocks(page, listings) {
  const out = marked(page, 'listing').map((element) => ({ element, listingId: (attr(element, 'data-re-listing') ?? '').trim(), source: 'markup' }));
  const markedEls = out.map((u) => u.element);
  const body = [...elements(page.tree())].find((e) => e.tagName === 'body');
  if (!body) return out;
  // Mentions of a listing's address in an element's text outside the marked listing blocks inside it.
  const mentions = (el, listing) => {
    const own = countIn(lineText(el), listing.variants);
    if (own === 0) return 0;
    return own - markedEls.filter((m) => m !== el && contains(el, m)).reduce((n, m) => n + countIn(lineText(m), listing.variants), 0);
  };
  const onPage = listings.filter((l) => l.variants.length > 0 && mentions(body, l) > 0);
  if (onPage.length === 0) return out;
  if (markedEls.length === 0 && onPage.length === 1 && pageKind(page) === 'listing') {
    return [{ element: body, listingId: onPage[0].id, source: 'page' }];
  }
  const visible = [...elements(body)].filter((el) => !isHidden(el) && !markedEls.some((m) => contains(m, el)));
  for (const listing of onPage) {
    const others = onPage.filter((l) => l !== listing);
    const holders = visible.filter((el) => mentions(el, listing) > 0);
    const innermost = holders.filter((el) => !holders.some((h) => h !== el && contains(el, h)));
    const seen = new Set();
    for (const el of innermost) {
      let unit = blockOf(el);
      if (!unit || isPageWide(unit)) unit = el;
      let carded = CARD_BOUNDARIES.has(unit.tagName) || [...elements(unit)].some((e) => CARD_BOUNDARIES.has(e.tagName));
      for (;;) {
        // Growth takes in grouping blocks (a "Recently sold" section around a card, a badge beside a figure ...)
        // and stops below the page, short of another listing and short of a marked listing (review round 2, C4).
        // Past a card boundary it takes in only an item around the card or a block adding headings to it, so a
        // bio's "sold" in a sibling section is not read into the card (review round 3, C8).
        const parent = unit.parentNode?.tagName ? blockOf(unit.parentNode) : null;
        if (!parent || isPageWide(parent)) break;
        if (others.some((l) => mentions(parent, l) > 0) || markedEls.some((m) => contains(parent, m))) break;
        if (carded && !takesIn(parent, unit)) break;
        unit = parent;
        if (CARD_BOUNDARIES.has(unit.tagName)) carded = true;
      }
      if (seen.has(unit)) continue;
      seen.add(unit);
      out.push({ element: unit, listingId: listing.id, source: 'address' });
    }
  }
  return out;
}

/**
 * The roles a text states (`listing`, `buyer`, `both`): naming both sides, or the listing and the buyer side,
 * states `both`. Pure.
 * @param {string} text
 * @param {{ listing: string[], buyer: string[], both: string[] }} rolePhrases
 * @returns {string[]}
 */
export function rolesNamed(text, rolePhrases) {
  const named = CLIENT_ROLE_VALUES.filter((r) => phrasesIn(text, rolePhrases[r]).length > 0);
  if (named.includes('both') || (named.includes('listing') && named.includes('buyer'))) return ['both'];
  return named;
}

/**
 * Problems of one listing block. Pure (no reporting).
 * @param {{ element: any, listingId: string, source: string }} unit
 * @param {{ id: string, data: any }|null} listing the content listing (null when the content holds none)
 * @param {Record<string, any>} params rule id -> params
 * @param {{ inIdx?: boolean, known?: boolean }} [opts] inIdx: the block sits in an IDX block; known: the id is an
 *   (invalid) content entry
 * @returns {Record<string, any>} rule id -> evidence of the problem (absent when the block passes that rule)
 */
export function listingProblems(unit, listing, params, { inIdx = false, known = false } = {}) {
  const out = {};
  const text = lineText(unit.element);
  const soldWords = phrasesIn(text, params[LISTING_RULES.sold].sold_words);
  const roleMarks = marked(unit.element, 'sold-role');
  const soldShown = soldWords.length > 0 || roleMarks.length > 0;
  if (!listing) {
    // Another firm's listing in an IDX display, or an invalid entry (CONTENT-SCHEMA reports it): no claim to check.
    if (soldShown && !inIdx && !known) out[LISTING_RULES.sold] = { problem: 'not-in-content', sold_words: soldWords };
    return out;
  }
  const d = listing.data;
  const labels = LABELLED_STATUSES.includes(d.status) ? phrasesIn(text, params[LISTING_RULES.status].status_labels[d.status]) : [];
  if (LABELLED_STATUSES.includes(d.status) && labels.length === 0) out[LISTING_RULES.status] = { problem: 'no-status-label', status: d.status };
  if (soldWords.length > 0 && d.status !== 'closed') out[LISTING_RULES.sold] = { problem: 'status-not-closed', status: d.status, sold_words: soldWords };
  if (d.status !== 'closed' || !(soldShown || labels.length > 0)) return out;
  if (d.prior_firm_name && soldShown && !fold(text).replace(/\s+/g, ' ').includes(fold(d.prior_firm_name).replace(/\s+/g, ' ').trim())) {
    out[LISTING_RULES.sold] = { problem: 'prior-firm-not-named', prior_firm_name: d.prior_firm_name };
  }
  const roleText = roleMarks.length > 0 ? roleMarks.map(lineText).join(' \n ') : text;
  const named = rolesNamed(roleText, params[LISTING_RULES.role].role_phrases);
  if (!(named.length === 1 && named[0] === d.client_role)) {
    out[LISTING_RULES.role] = { problem: named.length === 0 ? 'no-role' : 'wrong-role', client_role: d.client_role, roles_named: named, marked: roleMarks.length };
  }
  return out;
}

const ROLE_WORDS = { listing: 'the listing side', buyer: 'the buyer side', both: 'both sides' };
const MESSAGES = {
  [LISTING_RULES.sold]: (e, id) => ({
    'not-in-content': `calls listing ${id || '(no id)'} sold, but content/listings/ holds no such listing; only a closed transaction the client took part in may be called sold`,
    'status-not-closed': `calls listing ${id} sold, but its status in content is ${e.status}; only a closed transaction the client took part in may be called sold`,
    'prior-firm-not-named': `calls listing ${id} sold without naming ${e.prior_firm_name}, the firm the sale closed at (prior_firm_name); the current firm took no part in it`,
  })[e.problem],
  [LISTING_RULES.role]: (e, id) => (e.problem === 'no-role'
    ? `shows listing ${id} as sold without the client's role in the sale (client_role ${e.client_role}: ${ROLE_WORDS[e.client_role]})${e.marked > 0 ? '; its data-re-sold-role text names no role' : ''}`
    : `states the role ${e.roles_named.join(', ')} for listing ${id}, but its client_role in content is ${e.client_role} (${ROLE_WORDS[e.client_role]})`),
  [LISTING_RULES.status]: (e, id) => `shows listing ${id}, which is ${e.status} in content, without its status label (${e.status === 'closed' ? '"Sold" or "Closed"' : '"Pending" or "Under contract"'})`,
};

function checkPages(ctx, listings, invalidIds) {
  const pageRules = [LISTING_RULES.sold, LISTING_RULES.role, LISTING_RULES.status].filter((id) => ctx.applies(id));
  if (pageRules.length === 0) return;
  const params = Object.fromEntries(pageRules.map((id) => [id, ctx.rules.get(id).params]));
  // listingProblems reads every rule's params; rules out of scope get the data's params and are not reported.
  for (const id of [LISTING_RULES.sold, LISTING_RULES.role, LISTING_RULES.status]) params[id] ??= ctx.rules.get(id).params;
  const byId = new Map(listings.map((l) => [l.id, l]));
  const idxVendor = ctx.site?.config?.listing_mode === 'idx_vendor';
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    const idx = idxBlocks(page, { idxVendor }).map((b) => b.element);
    const counts = new Map();
    for (const unit of listingBlocks(page, listings)) {
      const listing = byId.get(unit.listingId) ?? null;
      const n = (counts.get(unit.listingId) ?? 0) + 1;
      counts.set(unit.listingId, n);
      const problems = listingProblems(unit, listing, params, { inIdx: idx.some((b) => contains(b, unit.element)), known: invalidIds.has(unit.listingId) });
      for (const ruleId of pageRules) {
        const ev = problems[ruleId];
        if (!ev || !rulePagesInclude(ctx.rules.get(ruleId), kind)) continue;
        const where = unit.source === 'markup' ? `The listing block on ${page.urlPath}` : `${page.urlPath}`;
        ctx.report(ruleId, {
          message: `${where} ${MESSAGES[ruleId](ev, unit.listingId)}.`,
          location: { root: 'dist', file: page.file, page: page.urlPath, ...(unit.source === 'page' ? {} : locationOf(unit.element)) },
          key: `${unit.listingId || '(none)'}#${n}`,
          evidence: { ...ev, listing: unit.listingId, block: unit.source, page_kind: kind },
        });
      }
    }
  }
}

function checkPhotoRights(ctx, listings) {
  if (!ctx.applies(LISTING_RULES.photos)) return;
  for (const { id, entry, data } of listings) {
    const images = (data.images ?? []).map((img, i) => ({ i, rights: img?.rights })).filter((x) => x.rights === 'mls').map((x) => x.i);
    if (data.photo_rights !== 'mls' && images.length === 0) continue;
    const p = ['photo_rights'];
    ctx.report(LISTING_RULES.photos, {
      message: `Listing ${id} uses MLS photos (photo_rights: mls); the broker confirms under the client's MLS rules that they may be shown on this site${data.rights_note ? ` (the client's statement: "${data.rights_note}")` : ''}.`,
      location: { root: 'site', file: entry.file, ...entry.locate(p), field: toPointer(p) },
      key: id,
      evidence: { listing: id, photo_rights: data.photo_rights, mls_images: images, rights_note: data.rights_note ?? null, mls_profile: ctx.site?.config?.mls?.profile ?? DEFAULT_MLS_PROFILE },
    });
  }
}

export const listingsPlugin = {
  id: LISTINGS_PLUGIN_ID,
  title: 'Sold claims, listing status labels and MLS photo rights',
  tags: ['compliance', 'listings'],
  inputs: ['dist', 'site'],
  commands: ['check'],
  rules: [...Object.values(LISTING_RULES), ...Object.values(LISTING_TWINS)],
  paramsSchemas,
  run(ctx) {
    const { listings, invalidIds } = siteListings(ctx.site);
    checkPhotoRights(ctx, listings);
    if (ctx.dist) checkPages(ctx, listings, invalidIds);
  },
};
