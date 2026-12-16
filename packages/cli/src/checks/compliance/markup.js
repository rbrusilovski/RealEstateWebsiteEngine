// Compliance markup helpers (Phase 2 Step 2.3): find what `docs/contracts/compliance-markup.md` marks in a
// parsed page, with the heuristic fallbacks the contract names. Pure functions over a Page
// (`dist/load-dist.js`) or any object with `urlPath` and a memoised parse5 `tree()`. No rule logic lives here.
import { parse } from 'parse5';
import { PAGE_KINDS } from '@website-engine/schema';

/** Kinds a page can have (`all` is a rule-data wildcard, never a page's kind). */
export const PAGE_KIND_VALUES = Object.freeze(PAGE_KINDS.filter((k) => k !== 'all'));
/** `data-re-contact` values. */
export const CONTACT_KINDS = Object.freeze(['phone', 'email', 'sms', 'form', 'address', 'chat']);
/** `data-re-identity` part values (`line` marks the whole identity line). */
export const IDENTITY_PARTS = Object.freeze([
  'brokerage', 'team', 'licensee', 'license-number', 'license-type', 'license-states', 'broker-address', 'broker-phone',
  'title',
]);

const scopeMark = (m) => Object.freeze({ ...m, rules: Object.freeze([...m.rules]) });
/**
 * The scope marks (contract § Scope marks, Stage 7 / D-017): each tells a check which text belongs together.
 * `attribute` is the attribute, `value` the one value that makes it a scope mark (null: any value, an empty one
 * included), `mark` how the contract's table writes it, `containerOnly` that only a mark on an element holding
 * the thing (not on the thing itself) is a scope, `rules` the rule ids judged inside the scope and `renderedBy` the
 * roadmap phase whose template components emit it. `markScope(node, name)` finds them.
 */
export const SCOPE_MARKS = Object.freeze([
  scopeMark({
    name: 'ad', attribute: 'data-re-ad', value: null, mark: 'data-re-ad', containerOnly: false,
    values: 'financing (any other or empty value is read the same: fail closed)',
    scopes: 'one financing ad or payment/rate example and its disclosures',
    rules: ['REGZ-TRIGGER', 'REGZ-TERM-MENTION', 'REGZ-RATE-NO-APR'], renderedBy: 'Phase 4',
  }),
  scopeMark({
    name: 'listing-group', attribute: 'data-re-listing-group', value: null, mark: 'data-re-listing-group', containerOnly: false,
    values: 'none (any value is ignored)',
    scopes: 'an element holding listing cards; its own text outside the cards (a heading, a ribbon) is read into every card inside it',
    rules: ['NAR-12-7', 'LISTING-SOLD-ROLE', 'LISTING-STATUS-LABEL'], renderedBy: 'Phase 5',
  }),
  scopeMark({
    name: 'listing', attribute: 'data-re-listing', value: null, mark: 'data-re-listing', containerOnly: false,
    values: 'the content listing id',
    scopes: 'one listing card or block',
    rules: ['NAR-12-7', 'LISTING-SOLD-ROLE', 'LISTING-STATUS-LABEL', 'IDX-LISTING-FIRM'], renderedBy: 'Phase 5',
  }),
  scopeMark({
    name: 'contact-area', attribute: 'data-re-contact-area', value: null, mark: 'data-re-contact-area', containerOnly: false,
    values: 'none (any value is ignored)',
    scopes: 'contact points and the identity shown next to them (a data-re-identity="line" element also counts as one)',
    rules: ['FL-IDENTITY'], renderedBy: 'Phase 4',
  }),
  scopeMark({
    name: 'identity', attribute: 'data-re-identity', value: 'title', mark: 'data-re-identity="title"', containerOnly: false,
    values: 'title',
    scopes: "a licensee's displayed title or role",
    rules: ['TX-LICENSE-TITLE', 'NY-LICENSE-TYPE'], renderedBy: 'Phase 4',
  }),
  scopeMark({
    name: 'altered', attribute: 'data-re-altered', value: null, mark: 'data-re-altered', containerOnly: true,
    values: 'none (any value is ignored)',
    scopes: 'on a container such as a <figure>: the altered image, its label and its original link',
    rules: ['CA-ALTERED-IMAGE', 'ALTERED-IMAGE'], renderedBy: 'Phase 5',
  }),
  scopeMark({
    name: 'consent-disclosure', attribute: 'data-re-consent-disclosure', value: null, mark: 'data-re-consent-disclosure', containerOnly: false,
    values: 'none (any value is ignored)',
    scopes: 'the SMS consent disclosure of every SMS box in its form',
    rules: ['CONSENT-SMS-DISCLOSURE'], renderedBy: 'Phase 6',
  }),
]);

/** Elements whose content is never visible text (parse5 keeps the content of most of these as raw text). */
const NEVER_TEXT = new Set(['script', 'style', 'template', 'noscript', 'iframe', 'head', 'title', 'object']);
/** Block-level elements: they start new lines in visible text and bound adjacency. */
export const BLOCK_ELEMENTS = Object.freeze(new Set([
  'html', 'body', 'address', 'article', 'aside', 'blockquote', 'caption', 'details', 'dialog', 'dd', 'div', 'dl',
  'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header',
  'hgroup', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'search', 'section', 'summary', 'table', 'tbody', 'td',
  'tfoot', 'th', 'thead', 'tr', 'ul',
]));
/** Tags that are page-wide whatever they hold (contract § Adjacency); `isPageWide` adds the structural cases. */
export const PAGE_WIDE_BLOCKS = Object.freeze(new Set(['html', 'body', 'main']));
/**
 * Sectioning and grouping blocks: the nearest one that is not page-wide bounds a Reg Z ad scope (contract
 * § Adjacency and block scope); a lone one is never a wrapper (`isPageWide`).
 */
export const GROUPING_BLOCKS = Object.freeze(new Set([
  'article', 'aside', 'dd', 'details', 'dialog', 'fieldset', 'figure', 'form', 'li', 'section', 'table',
]));
/** Blocks that hold a line or a part of a list or table, never a whole ad: skipped when no grouping block bounds a scope. */
const LINE_BLOCKS = new Set([
  'address', 'blockquote', 'caption', 'dl', 'dt', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hgroup', 'ol',
  'p', 'pre', 'summary', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
]);
/** Landmarks: a header, footer or nav (or the ARIA role); never a lone wrapper and never a small sibling. */
const LANDMARK_TAGS = new Set(['header', 'footer', 'nav']);
const LANDMARK_ROLES = new Set(['banner', 'contentinfo', 'navigation']);

// URL-path heuristics, first match wins (contract § Page kinds). The path is lower-cased first.
const END = '(?:/(?:index\\.html?)?|\\.html?)?$';
const PATH_RULES = [
  [/^\/(?:index\.html?)?$/, 'home'],
  [new RegExp(`^/(?:contact|contact-us)${END}`), 'contact'],
  [new RegExp(`^/(?:privacy|privacy-policy|terms|terms-of-use|terms-of-service|sms-terms|accessibility|fair-housing|legal|notices|disclosures)(?:/|\\.html?$|$)`), 'legal'],
  [new RegExp(`^/(?:listings|properties|homes-for-sale|search|idx|sold)${END}`), 'listings-index'],
  [/^\/(?:listings|properties|homes-for-sale|sold)\/[^/]+/, 'listing'],
  [/^\/(?:people|agents|team)\/[^/]+/, 'person'],
  [/^\/(?:neighborhoods|areas|communities)\/[^/]+/, 'neighborhood'],
  [/^\/(?:posts|blog|news|market-reports)\/[^/]+/, 'post'],
];

const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const hasAttr = (el, name) => !!el.attrs?.some((a) => a.name === name);
const lower = (v) => (v ?? '').trim().toLowerCase();
const offset = (el) => el.sourceCodeLocation?.startOffset ?? 0;
const byOffset = (a, b) => offset(a.element) - offset(b.element);
const norm = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * A Page built from an HTML string (same shape as the dist loader's), for unit tests and in-memory checks.
 * @param {string} html
 * @param {{ urlPath?: string, file?: string }} [opts]
 */
export function pageFromHtml(html, { urlPath = '/', file = 'index.html' } = {}) {
  let tree = null;
  return Object.freeze({
    file,
    urlPath,
    size: Buffer.byteLength(html),
    html,
    utf8: true,
    tree: () => (tree ??= parse(html, { sourceCodeLocationInfo: true })),
    parseErrors: () => [],
  });
}

/** Depth-first walk over the elements below `node` (document structure only: no <template> content). */
export function* elements(node) {
  for (const child of node.childNodes ?? []) {
    if (child.tagName) yield child;
    yield* elements(child);
  }
}

const isPage = (x) => typeof x?.tree === 'function';
const rootOf = (pageOrNode) => (isPage(pageOrNode) ? pageOrNode.tree() : pageOrNode);

/** The element hides itself: `hidden`, inline `display:none` or `visibility:hidden`, `<input type=hidden>`. */
function hidesItself(el) {
  if (hasAttr(el, 'hidden')) return true;
  if (el.tagName === 'input' && lower(attr(el, 'type')) === 'hidden') return true;
  const style = lower(attr(el, 'style')).replace(/\s+/g, '');
  return /(?:^|;)(?:display:none|visibility:hidden)(?:!important)?(?:;|$)/.test(style);
}

/**
 * Whether an element is hidden by markup alone: it or an ancestor hides itself, or an ancestor never
 * renders text (script, style, template, noscript, iframe, head, title, object). Stylesheet rules are not
 * evaluated (Phase 3's browser harness computes styles).
 */
export function isHidden(el) {
  for (let n = el; n && n.tagName; n = n.parentNode) {
    if (hidesItself(n)) return true;
    if (n !== el && NEVER_TEXT.has(n.tagName)) return true;
  }
  return false;
}

const visibleElements = (pageOrNode) => [...elements(rootOf(pageOrNode))].filter((el) => !isHidden(el) && !NEVER_TEXT.has(el.tagName));

/** Collapse white space within each line and drop empty lines. */
const tidy = (s) => s.split('\n').map((l) => l.replace(/[ \t\f\r ]+/g, ' ').trim()).filter(Boolean).join('\n');

const altOf = (el) => ((el.tagName === 'img' || (el.tagName === 'input' && lower(attr(el, 'type')) === 'image')) ? (attr(el, 'alt') ?? '') : '');

/**
 * Raw visible text of a node (line breaks around blocks, alt text in place), memoised per element in
 * `memo` so that text for every element of a page costs one pass per depth level.
 */
function rawText(node, memo) {
  if (node.nodeName === '#text') return node.value;
  if (!node.tagName && !node.childNodes) return '';
  if (node.tagName && (NEVER_TEXT.has(node.tagName) || hidesItself(node))) return '';
  if (memo?.has(node)) return memo.get(node);
  const alt = altOf(node);
  let s = alt ? ` ${alt} ` : '';
  for (const c of node.childNodes ?? []) s += rawText(c, memo);
  if (node.tagName && BLOCK_ELEMENTS.has(node.tagName)) s = `\n${s}\n`;
  else if (node.tagName === 'br') s = '\n';
  memo?.set(node, s);
  return s;
}

/**
 * Visible text of a page (its `<body>`) or of one element: text nodes outside script, style, template,
 * noscript, iframe and hidden elements, plus the `alt` text of images. Block elements start new lines;
 * white space inside a line collapses to one space.
 * @param {any} pageOrNode a Page or a parse5 node
 * @returns {string}
 */
export function visibleText(pageOrNode) {
  let start = rootOf(pageOrNode);
  if (isPage(pageOrNode)) start = [...elements(start)].find((e) => e.tagName === 'body') ?? start;
  if (start.tagName && isHidden(start)) return '';
  return tidy(rawText(start));
}

/** Visible text of a node on one line (line breaks become spaces). */
export const lineText = (node) => visibleText(node).replace(/\n/g, ' ');

/** Source position of an element's start tag, for finding locations. */
export function locationOf(el) {
  const s = el.sourceCodeLocation?.startTag ?? el.sourceCodeLocation ?? null;
  return { line: s?.startLine ?? null, column: s?.startCol ?? null };
}

/** Like pageKind, with where the answer came from: `meta`, `path` or `default`. */
export function pageKindInfo(page) {
  const meta = [...elements(page.tree())].find((el) => el.tagName === 'meta' && lower(attr(el, 'name')) === 're-page-kind');
  const value = meta ? lower(attr(meta, 'content')) : '';
  if (PAGE_KIND_VALUES.includes(value)) return { kind: value, source: 'meta' };
  const p = (page.urlPath ?? '/').toLowerCase();
  for (const [re, kind] of PATH_RULES) if (re.test(p)) return { kind, source: 'path' };
  return { kind: 'other', source: 'default' };
}

/**
 * A page's kind: the `<meta name="re-page-kind" content="...">` value when it names a known kind, else the
 * URL-path heuristic, else `other`.
 * @returns {string} one of PAGE_KIND_VALUES
 */
export function pageKind(page) {
  return pageKindInfo(page).kind;
}

/**
 * Whether a rule's `applies_to.pages` covers a page kind (absent, empty or containing `all` covers every
 * kind). Plugins call this with `pageKind(page)` before reporting on a page; the runner does not filter by page.
 * @param {{ applies_to?: { pages?: string[] } }} rule
 * @param {string} kind
 */
export function rulePagesInclude(rule, kind) {
  const pages = rule?.applies_to?.pages;
  return !pages || pages.length === 0 || pages.includes('all') || pages.includes(kind);
}

/**
 * Visible elements carrying `data-re-<name>` (with this exact value when given), in document order.
 * @param {any} page
 * @param {string} name attribute name without the `data-re-` prefix
 * @param {string} [value]
 */
export function marked(page, name, value) {
  const a = `data-re-${name}`;
  return visibleElements(page).filter((el) => hasAttr(el, a) && (value === undefined || attr(el, a) === value));
}

const contains = (outer, inner) => {
  for (let n = inner; n; n = n.parentNode) if (n === outer) return true;
  return false;
};

/** Kind of a link contact point from its href scheme, or null. */
function linkContactKind(el) {
  if (el.tagName !== 'a') return null;
  const href = lower(attr(el, 'href'));
  if (href.startsWith('tel:')) return 'phone';
  if (href.startsWith('mailto:')) return 'email';
  if (href.startsWith('sms:')) return 'sms';
  return null;
}

/** A form collects contact details (an email or tel field, or a textarea) and is not a search form. */
function isContactForm(form) {
  if (lower(attr(form, 'role')) === 'search') return false;
  for (let n = form.parentNode; n && n.tagName; n = n.parentNode) if (n.tagName === 'search') return false;
  return [...elements(form)].some((el) => el.tagName === 'textarea'
    || (el.tagName === 'input' && ['email', 'tel'].includes(lower(attr(el, 'type')))));
}

function contactValue(el, kind) {
  if (el.tagName === 'a' && attr(el, 'href')) return attr(el, 'href').trim();
  if (kind === 'form') return attr(el, 'action') ?? '';
  return lineText(el);
}

/**
 * Contact points on a page: every visible element marked `data-re-contact`, plus (fail closed) every visible
 * `tel:`, `mailto:` or `sms:` link and contact form that no marked element contains.
 * @returns {Array<{ element: any, kind: string, value: string, source: 'markup'|'heuristic', line: number|null, column: number|null }>}
 */
export function contactPoints(page) {
  const all = visibleElements(page);
  const marks = all.filter((el) => hasAttr(el, 'data-re-contact'));
  const out = marks.map((el) => {
    const v = lower(attr(el, 'data-re-contact'));
    const kind = CONTACT_KINDS.includes(v) ? v : (linkContactKind(el) ?? (el.tagName === 'form' ? 'form' : 'other'));
    return { element: el, kind, value: contactValue(el, kind), source: 'markup', ...locationOf(el) };
  });
  for (const el of all) {
    const kind = linkContactKind(el) ?? (el.tagName === 'form' && isContactForm(el) ? 'form' : null);
    if (!kind || marks.some((m) => contains(m, el))) continue;
    out.push({ element: el, kind, value: contactValue(el, kind), source: 'heuristic', ...locationOf(el) });
  }
  return out.sort(byOffset);
}

/**
 * Identity lines on a page. With any `data-re-identity` mark on the page, marks only: each
 * `data-re-identity="line"` element is a line holding the marked parts inside it (the innermost line owns a
 * part), and a marked part outside every line is a line of its own. Without marks, the heuristic: for each
 * expected value (from site content; case and white space ignored), the innermost visible elements whose
 * text holds it are parts, and their nearest block is the line.
 * @param {any} page
 * @param {Partial<Record<string, string[]>>} [expected] part name -> expected texts
 * @returns {Array<{ element: any, source: 'markup'|'heuristic', text: string, parts: Record<string, Array<{ element: any, text: string }>>, line: number|null, column: number|null }>}
 */
export function identityLines(page, expected = {}) {
  const marks = marked(page, 'identity');
  return marks.length > 0 ? markedIdentity(marks) : heuristicIdentity(page, expected);
}

function markedIdentity(marks) {
  const isLine = (el) => lower(attr(el, 'data-re-identity')) === 'line';
  const lines = marks.filter(isLine).map((el) => ({ element: el, source: 'markup', text: lineText(el), parts: {}, ...locationOf(el) }));
  const out = [...lines];
  for (const p of marks.filter((el) => !isLine(el))) {
    const name = lower(attr(p, 'data-re-identity'));
    const entry = { element: p, text: lineText(p) };
    const owners = lines.filter((l) => contains(l.element, p));
    if (owners.length === 0) {
      out.push({ element: p, source: 'markup', text: entry.text, parts: { [name]: [entry] }, ...locationOf(p) });
      continue;
    }
    const owner = owners.reduce((a, b) => (contains(a.element, b.element) ? b : a));
    (owner.parts[name] ??= []).push(entry);
  }
  return out.sort(byOffset);
}

function heuristicIdentity(page, expected) {
  const wanted = Object.entries(expected).flatMap(([part, values]) => (values ?? [])
    .filter((v) => typeof v === 'string' && v.trim()).map((v) => ({ part, value: norm(v) })));
  if (wanted.length === 0) return [];
  const memo = new WeakMap();
  const text = (el) => norm(rawText(el, memo));
  const all = visibleElements(page);
  const lines = new Map();
  for (const w of wanted) {
    const holders = all.filter((el) => text(el).includes(w.value)
      && !(el.childNodes ?? []).some((c) => c.tagName && text(c).includes(w.value)));
    for (const h of holders) {
      const block = blockOf(h);
      if (!block) continue;
      const line = lines.get(block) ?? { element: block, source: 'heuristic', text: lineText(block), parts: {}, ...locationOf(block) };
      (line.parts[w.part] ??= []).push({ element: h, text: lineText(h) });
      lines.set(block, line);
    }
  }
  return [...lines.values()].sort(byOffset);
}

/** The link a required-link mark stands for: the `<a>` itself, else the first visible `<a href>` inside it. */
const linkOf = (el) => (el.tagName === 'a' ? el : [...elements(el)].find((c) => c.tagName === 'a' && hasAttr(c, 'href') && !isHidden(c)) ?? null);

/**
 * Required links. With `rule`: the visible elements marked `data-re-required-link="<rule>"`; when none is
 * marked for that rule, the heuristic returns the visible `<a href>` links whose label equals one of
 * `labels` (case and white space ignored; every visible link when `labels` is absent or empty). Without
 * `rule`: every visible marked required link. A mark on a container stands for the first visible `<a href>`
 * inside it: `href` and `label` are that link's (a container with no link has `href` null and its own text
 * as `label`).
 * @param {any} page
 * @param {{ rule?: string, labels?: string[] }} [opts]
 * @returns {Array<{ element: any, rule: string|null, href: string|null, label: string, source: 'markup'|'heuristic', line: number|null, column: number|null }>}
 */
export function requiredLinks(page, { rule, labels } = {}) {
  const shape = (el, source) => {
    const link = linkOf(el);
    return {
      element: el,
      rule: attr(el, 'data-re-required-link') ?? null,
      href: link ? (attr(link, 'href') ?? null) : null,
      label: lineText(link ?? el),
      source,
      ...locationOf(el),
    };
  };
  const marks = marked(page, 'required-link', rule);
  if (marks.length > 0 || !rule) return marks.map((el) => shape(el, 'markup'));
  const want = (labels ?? []).map(norm);
  return visibleElements(page)
    .filter((el) => el.tagName === 'a' && hasAttr(el, 'href'))
    .filter((el) => want.length === 0 || want.includes(norm(lineText(el))))
    .map((el) => shape(el, 'heuristic'));
}

/** Nearest block-level element at or above a node, or null. */
export function blockOf(node) {
  for (let n = node; n && n.tagName; n = n.parentNode) if (BLOCK_ELEMENTS.has(n.tagName)) return n;
  return null;
}

/**
 * The scope a node sits in (contract § Scope marks): the innermost visible element at or above `node` carrying
 * `data-re-<name>` (any value), else null. For `contact-area`, a `data-re-identity="line"` element also counts.
 * Hidden marks are skipped (`isHidden`); marks are trusted wherever they sit, `<main>` and `<body>` included.
 * @param {any} node a parse5 node (element or text)
 * @param {string} name attribute name without the `data-re-` prefix (`ad`, `listing`, `listing-group` ...)
 * @returns {any|null}
 */
export function markScope(node, name) {
  const a = `data-re-${name}`;
  for (let n = node; n; n = n.parentNode) {
    if (!n.tagName) continue;
    const hit = hasAttr(n, a) || (name === 'contact-area' && lower(attr(n, 'data-re-identity')) === 'line');
    if (hit && !isHidden(n)) return n;
  }
  return null;
}

/**
 * Runs of visible text (contract § Adjacency and block scope): the text inside one block-level element with no
 * block between, image `alt` text included, hidden elements skipped, white space collapsed. A block that holds a
 * nested block gives one run before it and one after it, each with that block as `block`.
 * @param {any} page
 * @returns {Array<{ block: any, text: string }>}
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

/** Text of a block without its nested blocks (a nested block stands as one space), memoised per block. */
const runTexts = new WeakMap();
function ownText(block) {
  let s = runTexts.get(block);
  if (s !== undefined) return s;
  const visit = (node) => {
    if (node.nodeName === '#text') return node.value;
    if (!node.tagName || NEVER_TEXT.has(node.tagName) || hidesItself(node)) return '';
    if (node !== block && BLOCK_ELEMENTS.has(node.tagName)) return ' ';
    if (node.tagName === 'br') return ' ';
    let t = altOf(node) ? ` ${altOf(node)} ` : '';
    for (const c of node.childNodes ?? []) t += visit(c);
    return t;
  };
  s = isHidden(block) ? '' : visit(block).replace(/\s+/g, ' ').trim();
  runTexts.set(block, s);
  return s;
}

/**
 * The narrow reading of a node (contract § Scope marks): the visible text of `blockOf(node)` without the text of
 * block-level elements nested in it, on one line ('' when the node has no block or the block is hidden).
 * @param {any} node a parse5 node (element or text)
 * @returns {string}
 */
export function runText(node) {
  const block = blockOf(node?.tagName ? node : node?.parentNode);
  return block ? ownText(block) : '';
}

/** Whether two nodes share a run (one narrow reading): `blockOf(a) === blockOf(b)`, never for nodes with no block. */
export function sameRun(a, b) {
  const block = blockOf(a?.tagName ? a : a?.parentNode);
  return block !== null && block === blockOf(b?.tagName ? b : b?.parentNode);
}

const pageTexts = new WeakMap();
/**
 * The wide reading (contract § Scope marks): the visible text of the whole page (`visibleText(page)`), memoised
 * per parsed document.
 * @param {any} page
 * @returns {string}
 */
export function pageText(page) {
  const root = page.tree();
  let s = pageTexts.get(root);
  if (s === undefined) {
    s = visibleText(page);
    pageTexts.set(root, s);
  }
  return s;
}

/**
 * The verdict for a claim in unmarked text (contract § Scope marks, D-018 as amended). The caller computes
 * whether the rule's problem holds under the **strict** and under the **lenient** composition of the two
 * readings, the narrow one (the run: `runText`, `sameRun`) and the wide one (the page: `pageText`):
 * - a **missing requirement** (disclosures, the brokerage, a status label, an original link, consent text; a
 *   wider scope can only fix it): strict = the requirement missing from the narrow reading, lenient = missing
 *   from the wide reading;
 * - a **forbidden neighbour** (a sold word beside an active listing, a prohibited label beside a licensee's
 *   name; a wider scope can only add it): strict = the neighbour present in the wide reading, lenient = present
 *   in the narrow reading;
 * - a **conditional requirement** (a neighbour that makes a requirement apply: a sold word or status label
 *   makes a closed listing need its role statement or prior firm): strict = the neighbour in the wide reading
 *   and the requirement missing from the narrow one, lenient = the neighbour in the narrow reading and the
 *   requirement missing from the wide one.
 * So strict holds whenever lenient does, and every pass holds under the strict composition.
 * @param {{ strict: boolean, lenient: boolean }} problem whether the problem holds under each composition
 * @returns {'pass'|'rule'|'unmarked'} `pass` (neither), `rule` (both: report the rule itself) or `unmarked`
 *   (exactly one, including the lenient-only row a correct caller never produces: report the rule's
 *   `-UNMARKED` confirm twin, or the confirm or warn rule itself with `evidence.reading: 'unmarked'`)
 */
export function scopeVerdict({ strict, lenient }) {
  if (strict && lenient) return 'rule';
  if (strict || lenient) return 'unmarked';
  return 'pass';
}

/**
 * The nearest block-level element containing both nodes (the block at or above their lowest common
 * ancestor), or null when they share none.
 */
export function nearestCommonBlock(a, b) {
  const seen = new Set();
  for (let n = a; n; n = n.parentNode) seen.add(n);
  for (let n = b; n; n = n.parentNode) if (seen.has(n)) return blockOf(n);
  return null;
}

const roleOf = (el) => lower(attr(el, 'role'));
const isMainEl = (el) => el.tagName === 'main' || roleOf(el) === 'main';

/** Whether a node shows anything: visible non-blank text or `alt` text, outside hidden and never-text elements. */
const shows = new WeakMap();
export function hasVisibleContent(node) {
  if (node.nodeName === '#text') return /\S/.test(node.value);
  if (!node.tagName || NEVER_TEXT.has(node.tagName) || hidesItself(node)) return false;
  let v = shows.get(node);
  if (v === undefined) {
    v = !!altOf(node).trim() || (node.childNodes ?? []).some(hasVisibleContent);
    shows.set(node, v);
  }
  return v;
}

/** A `header`, `footer` or `nav` element, or an element with the ARIA role `banner`, `contentinfo` or `navigation`. */
const isLandmarkTag = (el) => LANDMARK_TAGS.has(el.tagName) || LANDMARK_ROLES.has(roleOf(el));

/** Share of `<body>`'s visible text at or under which a sibling of the root wrapper is small (page with no main). */
const SMALL_SHARE = 0.1;
/** Roles of a dialog laid over the page; `id`, `class` or `aria-label` words of a cookie or announcement bar. */
const DIALOG_ROLES = new Set(['dialog', 'alertdialog']);
const BAR_WORDS = /cookie|announcement/;

/** Visible characters (white space aside, `alt` text included) of a node, memoised per node. */
const sizes = new WeakMap();
function textSize(node) {
  if (node.nodeName === '#text') return node.value.replace(/\s+/g, '').length;
  if (!node.tagName || NEVER_TEXT.has(node.tagName) || hidesItself(node)) return 0;
  let n = sizes.get(node);
  if (n === undefined) {
    n = altOf(node).replace(/\s+/g, '').length;
    for (const c of node.childNodes ?? []) n += textSize(c);
    sizes.set(node, n);
  }
  return n;
}

/** A skip link: an `<a>` to an in-page anchor (`href="#..."`), or an element showing nothing but skip links. */
function isSkipLink(node) {
  if (!node.tagName) return false;
  if (node.tagName === 'a') return /^#./.test((attr(node, 'href') ?? '').trim());
  if (isLandmarkTag(node)) return false;
  const shown = (node.childNodes ?? []).filter(hasVisibleContent);
  return shown.length > 0 && shown.every(isSkipLink);
}

/**
 * A small sibling of the root wrapper on a page with no main: a skip link, a `dialog` or `role="dialog"` /
 * `alertdialog` element, a cookie or announcement bar (by its `id`, `class` or `aria-label`), or any node
 * whose visible text is at most `SMALL_SHARE` of the body's. A page landmark is never small.
 */
function isSmallSibling(node, total) {
  if (node.tagName) {
    if (isLandmarkTag(node) || isMainEl(node)) return false;
    if (node.tagName === 'dialog' || DIALOG_ROLES.has(roleOf(node)) || isSkipLink(node)) return true;
    if (BAR_WORDS.test(lower(`${attr(node, 'id') ?? ''} ${attr(node, 'class') ?? ''} ${attr(node, 'aria-label') ?? ''}`))) return true;
  }
  return textSize(node) <= total * SMALL_SHARE;
}

/** A page shell: an element with a `header` (or `role="banner"`) child and a `footer` (or `role="contentinfo"`) child of its own. */
function isPageShell(node) {
  const kids = (node.childNodes ?? []).filter((c) => c.tagName);
  return kids.some((c) => c.tagName === 'header' || roleOf(c) === 'banner')
    && kids.some((c) => c.tagName === 'footer' || roleOf(c) === 'contentinfo');
}

/**
 * The lone wrapper inside `n`: its one child that shows anything, when that child is an element and a wrapper
 * (neither a grouping block, `GROUPING_BLOCKS`, nor a landmark, nor below `<body>` a line block, `LINE_BLOCKS`);
 * else null.
 * `tolerant` (the descent from `<body>` on a page with no main) instead skips small siblings (`isSmallSibling`)
 * and takes the one other child, when it holds more than half of the body's visible text (`total`); when more
 * than one child of `<body>` is not small, it takes the one page shell (`isPageShell`) among them, if there is
 * exactly one and it holds more than half of the body's visible text (review round 3, C7).
 */
function loneWrapper(n, tolerant = null) {
  const shown = (n.childNodes ?? []).filter(hasVisibleContent);
  let pick = shown.length === 1 ? shown[0] : null;
  if (!pick && tolerant && shown.length > 1) {
    const { total, body } = tolerant;
    const big = shown.filter((c) => !isSmallSibling(c, total));
    if (big.length === 1 && textSize(big[0]) * 2 > total) [pick] = big;
    else if (big.length > 1 && n === body) {
      const shells = shown.filter((c) => c.tagName && isPageShell(c));
      if (shells.length === 1 && textSize(shells[0]) * 2 > total) [pick] = shells;
    }
  }
  if (!pick?.tagName || GROUPING_BLOCKS.has(pick.tagName) || isLandmarkTag(pick)) return null;
  // A line block (a list, `p`, `blockquote` ...) is never a wrapper below <body> (review round 3, C12); one that
  // holds the whole body stays page-wide, so its items keep their own scopes (review round 1, C1).
  if (LINE_BLOCKS.has(pick.tagName) && n.tagName !== 'body') return null;
  return pick;
}

/** Page-wide elements of one parsed document, computed once per tree; each element of the tree is resolved. */
const pageWideByRoot = new WeakMap();
const resolved = new WeakSet();
const wideEls = new WeakSet();
function pageWideSet(root) {
  let set = pageWideByRoot.get(root);
  if (set) return set;
  set = new Set();
  const all = [...elements(root)];
  const body = all.find((el) => el.tagName === 'body') ?? null;
  const hasMain = all.some(isMainEl);
  // The root wrapper chain: the lone wrappers from <body> down to (not into) a main, `<div id="app">`,
  // `<div class="page">` ...; with no main on the page, small siblings beside a wrapper do not count, and beside
  // other big children of <body> the one page shell (a header and a footer of its own) is the wrapper.
  const chain = new Set();
  if (body) {
    const tolerant = hasMain ? null : { total: textSize(body), body };
    for (let n = loneWrapper(body, tolerant); n && !isMainEl(n); n = loneWrapper(n, tolerant)) chain.add(n);
    set.add(body);
  }
  // A main and its ancestors are page-wide.
  for (const el of all) if (isMainEl(el)) for (let n = el; n && n.tagName; n = n.parentNode) set.add(n);
  for (const n of chain) set.add(n);
  // A lone wrapper holds the whole visible content of a page-wide element (`<main><div class="container">
  // <div class="row">` ...): it is page-wide too, down every such chain.
  const queue = [...set];
  for (let k = 0; k < queue.length; k += 1) {
    const n = loneWrapper(queue[k]);
    if (n && !set.has(n)) { set.add(n); queue.push(n); }
  }
  pageWideByRoot.set(root, set);
  for (const el of all) resolved.add(el);
  for (const el of set) wideEls.add(el);
  return set;
}

/**
 * Whether an element is page-wide, too wide to make two things in it adjacent (contract § Adjacency and block
 * scope): `html`, `body`, `main` or an element with `role="main"`; any element containing one of those; and any
 * lone wrapper: an element, neither a grouping block nor a landmark (nor, below `<body>`, a line block: `p`, a
 * list, a heading, `blockquote`, a table part ...), that holds the whole visible content of `<body>` or of a page-wide element
 * (`<div id="app">`, `<main><div class="container"><div class="row">` ...), down every chain of them. On a page
 * with no `main` or `role="main"`, the wrappers below `<body>` may have small visible siblings (a skip link to an
 * in-page anchor, a cookie or announcement bar, a `dialog` / `role="dialog"` / `alertdialog`, or a node with at
 * most a tenth of the body's visible text) and must hold more than half of the body's visible text; when more
 * than one child of `<body>` is not small, the one child of `<body>` with a `header` (or `role="banner"`) and a
 * `footer` (or `role="contentinfo"`) of its own, the page shell, is the wrapper if it is the only such child and
 * holds more than half of the body's visible text. O(1) per call once the page is resolved.
 */
export function isPageWide(el) {
  if (!el?.tagName) return false;
  if (PAGE_WIDE_BLOCKS.has(el.tagName) || roleOf(el) === 'main') return true;
  if (resolved.has(el)) return wideEls.has(el);
  let root = el;
  while (root.parentNode) root = root.parentNode;
  return pageWideSet(root).has(el);
}

/** Block-level elements at or above a node that are narrower than the page, nearest first. */
export function blocksBelowPage(node) {
  const out = [];
  for (let n = node; n && n.tagName; n = n.parentNode) {
    if (!BLOCK_ELEMENTS.has(n.tagName)) continue;
    if (isPageWide(n)) break;
    out.push(n);
  }
  return out;
}

/** The nearest grouping block (`GROUPING_BLOCKS`) at or above a node that is narrower than the page, or null. */
export function nearestGroupingBlock(node) {
  return blocksBelowPage(node).find((b) => GROUPING_BLOCKS.has(b.tagName)) ?? null;
}

/** List items and the lists that hold them: for a scope, the line items of one list share the list. */
const LIST_ITEMS = new Set(['li', 'dd', 'dt']);
const LISTS = new Set(['ul', 'ol', 'dl']);
/** Elements that make a list item a card wherever they sit in it (an `img` only when it shows alt text). */
const CARD_PARTS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figure', 'img', 'article']);

/** A decorative image: `alt=""` (or blank), `role="presentation"` / `"none"` or `aria-hidden="true"`. An `img` with no `alt` is not. */
const isDecorativeImg = (el) => (hasAttr(el, 'alt') && !attr(el, 'alt').trim())
  || ['presentation', 'none'].includes(roleOf(el)) || lower(attr(el, 'aria-hidden')) === 'true';

const isCardPart = (el) => CARD_PARTS.has(el.tagName) && !(el.tagName === 'img' && isDecorativeImg(el)) && !isHidden(el);

/** Whether a node holds a block-level element below it. */
function holdsBlock(node) {
  for (const el of elements(node)) if (BLOCK_ELEMENTS.has(el.tagName)) return true;
  return false;
}

/**
 * A line item: a list item holding only inline content, a single `p`, or a single block that holds no block
 * (`<div class="v">...</div>` beside a `<span>` label). An item holding a heading, `figure`, `article` or an
 * `img` that shows alt text (a decorative icon with `alt=""`, `role="presentation"` / `"none"` or
 * `aria-hidden="true"` does not count; one with no `alt` does), or two or more blocks, or one block holding
 * blocks, is a card (review round 2, C6; round 3, C9). Memoised per item (review round 3, C14).
 */
const lineItems = new WeakMap();
function isLineItem(item) {
  let v = lineItems.get(item);
  if (v === undefined) {
    v = lineItemOf(item);
    lineItems.set(item, v);
  }
  return v;
}
function lineItemOf(item) {
  for (const el of elements(item)) if (isCardPart(el)) return false;
  const blocks = (item.childNodes ?? []).filter((c) => c.tagName && BLOCK_ELEMENTS.has(c.tagName) && hasVisibleContent(c));
  return blocks.length === 0 || (blocks.length === 1 && (blocks[0].tagName === 'p' || !holdsBlock(blocks[0])));
}

/**
 * The scope of a block's content (Reg Z ad scope): the nearest grouping block narrower than the page, where a
 * line item (`li`, `dd`, `dt` holding only inline content, a single `p` or a single block holding no block) stands
 * for its list (`ul`, `ol`, `dl`, through any `div` between) when the list is narrower than the page, and a card
 * item (a heading, `figure`, an `img` showing alt text, `article`, two or more blocks) is its own scope; with none, the nearest block narrower than the page
 * that is not a line, list or table part (a `div`, a landmark ...); with none, the nearest block narrower than
 * the page; null when the node sits directly in a page-wide block.
 */
export function scopeBlock(node) {
  const chain = blocksBelowPage(node);
  const i = chain.findIndex((b) => GROUPING_BLOCKS.has(b.tagName) || LIST_ITEMS.has(b.tagName));
  if (i >= 0 && LIST_ITEMS.has(chain[i].tagName)) {
    if (!isLineItem(chain[i])) return chain[i];
    // The item's own list, if it is narrower than the page (blocksBelowPage stops below a page-wide one).
    for (let j = i + 1; j < chain.length; j += 1) {
      if (LISTS.has(chain[j].tagName)) return chain[j];
      if (chain[j].tagName !== 'div') break;
    }
    if (GROUPING_BLOCKS.has(chain[i].tagName)) return chain[i];
    return chain.slice(i + 1).find((b) => GROUPING_BLOCKS.has(b.tagName)) ?? chain.find((b) => !LINE_BLOCKS.has(b.tagName)) ?? chain[0];
  }
  if (i >= 0) return chain[i];
  return chain.find((b) => !LINE_BLOCKS.has(b.tagName)) ?? chain[0] ?? null;
}

/** Two nodes are adjacent when their nearest common block is narrower than the page (not page-wide, `isPageWide`). */
export function adjacent(a, b) {
  const block = nearestCommonBlock(a, b);
  return !!block && !isPageWide(block);
}
