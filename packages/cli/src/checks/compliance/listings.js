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
// Where it looks (docs/contracts/compliance-markup.md § Listing blocks and sold claims, § Scope marks; Stage 7 Step
// 7.5, D-017, D-018, D-021): scope comes only from marks. Every visible `data-re-listing="<id>"` element is one listing
// block, read as its own text plus the text of each enclosing `data-re-listing-group` outside the group's cards (a
// "Recently sold" heading counts for every card under it); its findings keep their severity
// (`evidence.reading: 'marked'`). A card outside every group is a partly marked page: a sold word beside its active
// or pending listing that only the page text outside the other cards holds gives NAR-12-7-UNMARKED. Outside the
// cards, each run naming a content listing's street address (and each run inside a card naming another content
// listing) is one unit judged with two readings, the run and the page, through `scopeVerdict`: the base rule when
// the problem holds under both, its `-UNMARKED` confirm twin when it holds under the strict composition only. No
// block grows and a `listing` page is read like any other. Text matching is whole words, case and accents ignored
// (`phrasesIn`).
import { DEFAULT_MLS_PROFILE } from '../../site/mls-profile.js';
import { toPointer } from '../../util/pointer.js';
import {
  BLOCK_ELEMENTS, blockOf, elements, isHidden, lineText, locationOf, markScope, marked, pageKind, pageText, rulePagesInclude,
  runText, scopeVerdict, textRuns,
} from './markup.js';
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

const NO_TEXT = new Set(['script', 'style', 'template', 'noscript', 'iframe', 'object', 'head', 'title']);
const altText = (el) => ((el.tagName === 'img' || (el.tagName === 'input' && (attr(el, 'type') ?? '').toLowerCase() === 'image')) ? (attr(el, 'alt') ?? '') : '');

/**
 * Visible text of `root` on one line, leaving out the elements in `skip` (each stands as one space) and, with
 * `runOnly`, the block-level elements nested in it (the run's own text, as `runText`).
 */
function readText(root, { skip = null, runOnly = false } = {}) {
  if (!root || isHidden(root)) return '';
  const visit = (n, top) => {
    if (n.nodeName === '#text') return n.value;
    if (!n.tagName) return '';
    if (!top && (skip?.has(n) || (runOnly && BLOCK_ELEMENTS.has(n.tagName)))) return ' ';
    if (NO_TEXT.has(n.tagName) || (!top && isHidden(n))) return '';
    let s = altText(n) ? ` ${altText(n)} ` : '';
    for (const c of n.childNodes ?? []) s += visit(c, false);
    return BLOCK_ELEMENTS.has(n.tagName) || n.tagName === 'br' ? ` ${s} ` : s;
  };
  return visit(root, true).replace(/\s+/g, ' ').trim();
}

/** The enclosing visible `data-re-listing-group` elements of a card, innermost first (the card itself included). */
function groupsOf(card) {
  const out = [];
  for (let g = markScope(card, 'listing-group'); g; g = markScope(g.parentNode, 'listing-group')) out.push(g);
  return out;
}

/**
 * Listing units on a page (contract § Listing blocks and sold claims):
 * - `{ source: 'markup', element, listingId, text, roleMarks, grouped }` for every visible `data-re-listing`
 *   element: `text` is the card's visible text (cards nested in it left out) plus, for each enclosing
 *   `data-re-listing-group`, the group's visible text outside its cards; `roleMarks` the `data-re-sold-role`
 *   elements whose innermost card is this one, or which sit in one of its groups outside every card; `grouped`
 *   whether any group encloses it;
 * - `{ source: 'run', element, listingId, text, roleMarks }` for every run (its block) naming a content listing's
 *   street address outside every marked card, or inside a marked card naming a content listing other than that
 *   card's own: `text` is the run's own text (inline cards in it left out), the narrow reading; `roleMarks` the
 *   `data-re-sold-role` elements in the run.
 * Nothing grows and no page kind is special (D-021).
 * @param {any} page
 * @param {Array<{ id: string, variants: string[] }>} listings
 */
export function listingBlocks(page, listings) {
  const cards = marked(page, 'listing');
  const roleMarks = marked(page, 'sold-role');
  const out = [];
  for (const element of cards) {
    const groups = groupsOf(element);
    const nested = new Set(cards.filter((c) => c !== element && contains(element, c)));
    const parts = [readText(element, { skip: nested })];
    for (const g of groups) parts.push(readText(g, { skip: new Set(cards.filter((c) => contains(g, c))) }));
    out.push({
      element,
      listingId: (attr(element, 'data-re-listing') ?? '').trim(),
      source: 'markup',
      text: parts.filter(Boolean).join(' \n '),
      roleMarks: roleMarks.filter((m) => {
        const card = markScope(m, 'listing');
        return card === element || (card === null && groups.some((g) => contains(g, m)));
      }),
      grouped: groups.length > 0,
    });
  }
  const named = listings.filter((l) => l.variants.length > 0);
  if (named.length === 0) return out;
  const seen = new Set();
  for (const { block } of textRuns(page)) {
    if (seen.has(block)) continue;
    seen.add(block);
    const card = markScope(block, 'listing');
    const ownId = card ? (attr(card, 'data-re-listing') ?? '').trim() : null;
    const inline = cards.filter((c) => !BLOCK_ELEMENTS.has(c.tagName) && blockOf(c) === block);
    const text = inline.length > 0 ? readText(block, { skip: new Set(inline), runOnly: true }) : runText(block);
    for (const l of named) {
      if (l.id === ownId || countIn(text, l.variants) === 0) continue;
      out.push({
        element: block,
        listingId: l.id,
        source: 'run',
        text,
        roleMarks: roleMarks.filter((m) => blockOf(m) === block && markScope(m, 'listing') === card),
      });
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
 * What one reading of a listing shows (pure): the sold words, whether it shows the listing as sold (a sold word or
 * a `data-re-sold-role` text), its status labels, whether it names the prior firm, the roles it states (from the
 * role texts when there are any, else from the text) and whether that is exactly the content's `client_role`.
 * @param {string} text
 * @param {string[]} roleTexts the visible text of each `data-re-sold-role` element in the reading
 * @param {any} d the content listing's data
 * @param {Record<string, any>} params rule id -> params
 */
export function readingFacts(text, roleTexts, d, params) {
  const soldWords = phrasesIn(text, params[LISTING_RULES.sold].sold_words);
  const labels = LABELLED_STATUSES.includes(d?.status) ? phrasesIn(text, params[LISTING_RULES.status].status_labels[d.status]) : [];
  const firmNamed = !d?.prior_firm_name || fold(text).replace(/\s+/g, ' ').includes(fold(d.prior_firm_name).replace(/\s+/g, ' ').trim());
  const named = rolesNamed(roleTexts.length > 0 ? roleTexts.join(' \n ') : text, params[LISTING_RULES.role].role_phrases);
  return {
    soldWords,
    soldShown: soldWords.length > 0 || roleTexts.length > 0,
    labels,
    firmNamed,
    named,
    roleOk: named.length === 1 && named[0] === d?.client_role,
    roleMarks: roleTexts.length,
  };
}

/**
 * Problems of one text read as one listing's block (a marked card's text). Pure (no reporting).
 * @param {string} text the text read
 * @param {{ id: string, data: any }|null} listing the content listing (null when the content holds none)
 * @param {Record<string, any>} params rule id -> params
 * @param {{ inIdx?: boolean, known?: boolean, roleTexts?: string[] }} [opts] inIdx: the block sits in an IDX
 *   block; known: the id is an (invalid) content entry; roleTexts: the text of each `data-re-sold-role` element in
 *   the block
 * @returns {Record<string, any>} rule id -> evidence of the problem (absent when the block passes that rule)
 */
export function listingProblems(text, listing, params, { inIdx = false, known = false, roleTexts = [] } = {}) {
  const out = {};
  if (!listing) {
    // Another firm's listing in an IDX display, or an invalid entry (CONTENT-SCHEMA reports it): no claim to check.
    const soldWords = phrasesIn(text, params[LISTING_RULES.sold].sold_words);
    if ((soldWords.length > 0 || roleTexts.length > 0) && !inIdx && !known) out[LISTING_RULES.sold] = { problem: 'not-in-content', sold_words: soldWords };
    return out;
  }
  const d = listing.data;
  const f = readingFacts(text, roleTexts, d, params);
  if (LABELLED_STATUSES.includes(d.status) && f.labels.length === 0) out[LISTING_RULES.status] = { problem: 'no-status-label', status: d.status };
  if (f.soldWords.length > 0 && d.status !== 'closed') out[LISTING_RULES.sold] = { problem: 'status-not-closed', status: d.status, sold_words: f.soldWords };
  if (d.status !== 'closed' || !(f.soldShown || f.labels.length > 0)) return out;
  if (f.soldShown && !f.firmNamed) out[LISTING_RULES.sold] = { problem: 'prior-firm-not-named', prior_firm_name: d.prior_firm_name };
  if (!f.roleOk) out[LISTING_RULES.role] = { problem: f.named.length === 0 ? 'no-role' : 'wrong-role', client_role: d.client_role, roles_named: f.named, marked: f.roleMarks };
  return out;
}

const uniq = (xs) => [...new Set(xs)];
const shownBy = (f) => uniq([...f.soldWords, ...f.labels, ...(f.roleMarks > 0 ? ['data-re-sold-role'] : [])]);

/**
 * The verdict inputs for an unmarked unit (pure): for each scope-dependent rule that applies to the listing's
 * status, `{ rule, strict, lenient, evidence, narrow, wide }`, composed as the contract's § Scope marks says from
 * the narrow reading `n` (the run) and the wide reading `w` (the page), both `readingFacts`:
 * `NAR-12-7` `status-not-closed` is a forbidden neighbour (a sold word), `LISTING-STATUS-LABEL` a missing
 * requirement, `LISTING-SOLD-ROLE` and `NAR-12-7` `prior-firm-not-named` conditional requirements (shown as sold:
 * strict from the page, lenient from the run; the role statement or prior firm: strict from the run, lenient from
 * the page). The wide reading holds the narrow one, so whatever the run shows the page shows too (made explicit
 * here, so strict holds whenever lenient does). `narrow` and `wide` summarise the problem under each reading alone.
 * @param {any} d the content listing's data
 * @param {ReturnType<typeof readingFacts>} n
 * @param {ReturnType<typeof readingFacts>} w
 */
export function unmarkedProblems(d, n, w) {
  const out = [];
  const soldN = n.soldWords.length > 0;
  const soldW = soldN || w.soldWords.length > 0;
  const labelN = n.labels.length > 0;
  const labelW = labelN || w.labels.length > 0;
  const soldShownW = n.soldShown || w.soldShown;
  const shownN = n.soldShown || labelN;
  const shownW = shownN || soldShownW || labelW;
  const firmW = n.firmNamed || w.firmNamed;
  const roleOkW = n.roleOk || w.roleOk;
  const wideFound = uniq([...shownBy(n), ...shownBy(w)]);
  if (LABELLED_STATUSES.includes(d.status)) {
    const miss = { missing: ['status-label'] };
    out.push({ rule: LISTING_RULES.status, strict: !labelN, lenient: !labelW, evidence: { problem: 'no-status-label', status: d.status }, narrow: labelN ? {} : miss, wide: labelW ? {} : miss });
  }
  if (d.status !== 'closed') {
    const words = uniq([...n.soldWords, ...w.soldWords]);
    out.push({ rule: LISTING_RULES.sold, strict: soldW, lenient: soldN, evidence: { problem: 'status-not-closed', status: d.status, sold_words: words }, narrow: soldN ? { found: n.soldWords } : {}, wide: soldW ? { found: words } : {} });
    return out;
  }
  if (d.prior_firm_name) {
    out.push({
      rule: LISTING_RULES.sold,
      strict: soldShownW && !n.firmNamed,
      lenient: n.soldShown && !firmW,
      evidence: { problem: 'prior-firm-not-named', prior_firm_name: d.prior_firm_name },
      narrow: n.soldShown && !n.firmNamed ? { found: shownBy(n), missing: ['prior-firm'] } : {},
      wide: soldShownW && !firmW ? { found: wideFound, missing: ['prior-firm'] } : {},
    });
  }
  out.push({
    rule: LISTING_RULES.role,
    strict: shownW && !n.roleOk,
    lenient: shownN && !roleOkW,
    evidence: { problem: n.named.length === 0 ? 'no-role' : 'wrong-role', client_role: d.client_role, roles_named: n.named, marked: n.roleMarks },
    narrow: shownN && !n.roleOk ? { found: shownBy(n), missing: ['role'] } : {},
    wide: shownW && !roleOkW ? { found: wideFound, missing: ['role'] } : {},
  });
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

// How an unmarked finding reads: the twin's problem depends on which reading is the listing's text.
const UNMARKED_LEAD = {
  'status-not-closed': 'read with the rest of the page, the text',
  'no-status-label': 'read alone, the text',
  'prior-firm-not-named': 'read as the page showing the sale and the run naming it, the text',
  'no-role': 'read as the page showing the sale and the run naming it, the text',
  'wrong-role': 'read as the page showing the sale and the run naming it, the text',
};
const TWIN_TAIL = 'the engine reads which text belongs to a listing only from data-re-listing marks, so the broker of record confirms it, or the card is marked (data-re-listing inside a data-re-listing-group) as the template does';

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
    const reportable = (id) => ctx.applies(id) && rulePagesInclude(ctx.rules.get(id), kind);
    const idx = idxBlocks(page, { idxVendor }).map((b) => b.element);
    const counts = new Map();
    const units = listingBlocks(page, listings);
    // Per page, computed once: the wide reading's facts per listing, and the text outside every marked card.
    const wideFacts = new Map();
    let outsideCards = null;
    const report = (ruleId, unit, n, message, evidence) => ctx.report(ruleId, {
      message,
      location: { root: 'dist', file: page.file, page: page.urlPath, ...locationOf(unit.element) },
      key: `${unit.listingId || '(none)'}#${n}`,
      evidence: { ...evidence, listing: unit.listingId, block: unit.source, page_kind: kind },
    });
    for (const unit of units) {
      const listing = byId.get(unit.listingId) ?? null;
      const n = (counts.get(unit.listingId) ?? 0) + 1;
      counts.set(unit.listingId, n);
      const roleTexts = unit.roleMarks.map(lineText);
      if (unit.source === 'markup') {
        const problems = listingProblems(unit.text, listing, params, { inIdx: idx.some((b) => contains(b, unit.element)), known: invalidIds.has(unit.listingId), roleTexts });
        for (const ruleId of pageRules) {
          const ev = problems[ruleId];
          if (!ev || !rulePagesInclude(ctx.rules.get(ruleId), kind)) continue;
          report(ruleId, unit, n, `The listing block on ${page.urlPath} ${MESSAGES[ruleId](ev, unit.listingId)}.`, { ...ev, reading: 'marked' });
        }
        // A card outside every group (a partly marked page, D-021): the sold word may sit in unmarked text over it.
        const twin = LISTING_TWINS[LISTING_RULES.sold];
        if (unit.grouped || !listing || listing.data.status === 'closed' || problems[LISTING_RULES.sold] || !reportable(twin)) continue;
        // The page text outside the other cards is the text outside every card plus this card's own text.
        outsideCards ??= readText([...elements(page.tree())].find((e) => e.tagName === 'body'), { skip: new Set(units.filter((u) => u.source === 'markup').map((u) => u.element)) });
        const words = phrasesIn(`${outsideCards} \n ${unit.text}`, params[LISTING_RULES.sold].sold_words);
        if (words.length === 0) continue;
        report(twin, unit, n, `The listing block on ${page.urlPath} shows listing ${unit.listingId} (${listing.data.status} in content) outside every data-re-listing-group, and the page text outside the other listing cards says "${words.join('", "')}"; whether that calls this listing sold depends on scope: ${TWIN_TAIL}.`,
          { problem: 'status-not-closed', status: listing.data.status, sold_words: words, reading: 'unmarked', narrow: {}, wide: { found: words } });
        continue;
      }
      const d = listing.data;
      const nf = readingFacts(unit.text, roleTexts, d, params);
      if (!wideFacts.has(listing.id)) wideFacts.set(listing.id, readingFacts(pageText(page), marked(page, 'sold-role').map(lineText), d, params));
      const wf = wideFacts.get(listing.id);
      for (const p of unmarkedProblems(d, nf, wf)) {
        const verdict = scopeVerdict({ strict: p.strict, lenient: p.lenient });
        if (verdict === 'pass') continue;
        const id = verdict === 'rule' ? p.rule : LISTING_TWINS[p.rule];
        if (!reportable(id)) continue;
        const base = MESSAGES[p.rule](p.evidence, unit.listingId);
        const message = verdict === 'rule'
          ? `${page.urlPath} names listing ${unit.listingId} outside every data-re-listing card, and both the run naming it and the whole page show the problem: the text ${base}.`
          : `${page.urlPath} names listing ${unit.listingId} outside every data-re-listing card; ${UNMARKED_LEAD[p.evidence.problem]} ${base}, and read the other way it does not; ${TWIN_TAIL}.`;
        report(id, unit, n, message, { ...p.evidence, reading: 'unmarked', narrow: p.narrow, wide: p.wide });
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
