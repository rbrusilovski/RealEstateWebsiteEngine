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
/** Block-level elements: they start new lines in visible text and bound runs (`textRuns`, `runText`). */
export const BLOCK_ELEMENTS = Object.freeze(new Set([
  'html', 'body', 'address', 'article', 'aside', 'blockquote', 'caption', 'details', 'dialog', 'dd', 'div', 'dl',
  'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header',
  'hgroup', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'search', 'section', 'summary', 'table', 'tbody', 'td',
  'tfoot', 'th', 'thead', 'tr', 'ul',
]));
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

/** Placeholders while a run is built: an inline element's start or end, and a `<br>` (private-use characters). */
const EDGE = '\uE000';
const BREAK = '\uE001';

/**
 * A run's raw text, tidied: white space collapses to one space, a `<br>` (`BREAK`) is one `\n` with no space
 * around it and none at either end, and each inline element edge (`EDGE`) is taken out and its offset in the
 * tidied text recorded in `bounds` (sorted, unique; an edge with white space after it sits before that space).
 * @param {string} raw
 * @returns {{ text: string, bounds: number[] }}
 */
function tidyRun(raw) {
  let text = '';
  let space = false;
  const bounds = [];
  for (const ch of raw) {
    if (ch === EDGE) {
      if (bounds.at(-1) !== text.length) bounds.push(text.length);
    } else if (ch === BREAK) {
      if (text && !text.endsWith('\n')) text += '\n';
      space = false;
    } else if (/\s/u.test(ch)) {
      space = true;
    } else {
      if (space && text && !text.endsWith('\n')) text += ' ';
      space = false;
      text += ch;
    }
  }
  if (text.endsWith('\n')) text = text.slice(0, -1);
  return { text, bounds: bounds.filter((b) => b <= text.length) };
}

/**
 * Runs of visible text (contract § Adjacency and block scope): the text inside one block-level element with no
 * block between, image `alt` text included, hidden elements skipped, white space collapsed. A `<br>` is a line
 * break (`\n`) in the run's text, never joining white space (review round 5, C8). `bounds` holds the offsets in
 * `text` where an inline element (or an image's alt text) starts or ends, so a matcher can tell that two words
 * come from different elements (`lintRate`; review round 5, C12). A block that holds a nested block gives one run
 * before it and one after it, each with that block as `block`.
 * @param {any} page
 * @returns {Array<{ block: any, text: string, bounds: number[] }>}
 */
export function textRuns(page) {
  const body = [...elements(page.tree())].find((e) => e.tagName === 'body');
  const runs = [];
  let cur = null;
  const flush = () => {
    if (cur) {
      const { text, bounds } = tidyRun(cur.text);
      if (text) runs.push({ block: cur.block, text, bounds });
    }
    cur = null;
  };
  const add = (block, s) => {
    if (!cur || cur.block !== block) { flush(); cur = { block, text: '' }; }
    cur.text += s;
  };
  const visit = (node, block) => {
    if (node.nodeName === '#text') { add(block, node.value.replace(/[\uE000\uE001]/g, ' ')); return; }
    if (!node.tagName || NEVER_TEXT.has(node.tagName) || isHidden(node)) return;
    const isBlock = BLOCK_ELEMENTS.has(node.tagName);
    if (isBlock) flush();
    const own = isBlock ? node : block;
    if (node.tagName === 'br') { add(own, BREAK); return; }
    if (!isBlock) add(own, EDGE);
    const alt = altOf(node);
    if (alt) add(own, ` ${alt.replace(/[\uE000\uE001]/g, ' ')} `);
    for (const child of node.childNodes ?? []) visit(child, own);
    if (isBlock) flush();
    else add(own, EDGE);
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
