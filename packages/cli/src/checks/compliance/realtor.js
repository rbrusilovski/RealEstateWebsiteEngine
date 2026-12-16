// compliance.realtor (Phase 2 Step 4.2): the REALTOR® membership marks and NAR Code Article 12's firm-name
// and state-of-licensure display. Rule data: `data/compliance/realtor-marks.yaml` (the marks, NAR Membership
// Marks Manual) and `data/compliance/nar-code.yaml` (Standards of Practice 12-5 and 12-9). It reads
// `site.yaml` `is_realtor_member`: a member's pages are linted for the term's form (upper case and ®), its
// place next to a member's or the brokerage's name, descriptors, the definition footnote and the Block R
// logo, and must show the firm name on every page and the firm name with the states of licensure on the
// site; a non-member's pages may not use the term or the logo at all. Marks and heuristics:
// `docs/contracts/compliance-markup.md` § "REALTOR® marks". Size and isolation of the Block R logo are a
// later-phase rule (`browser.prominence`, Phase 3).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { STATE_CODES } from '@website-engine/schema';
import { isWithin } from '../../util/paths.js';
import { identityFacts, pageIdentity } from './identity.js';
import { pageKind, rulePagesInclude, visibleText, marked, elements, isHidden, locationOf } from './markup.js';

export const REALTOR_PLUGIN_ID = 'compliance.realtor';
/** Copy rules on the term in a member's pages (confirm: they flag, plan A5). */
export const REALTOR_TEXT_RULES = Object.freeze(['REALTOR-ADJACENT', 'REALTOR-CASE', 'REALTOR-DESCRIPTOR']);
export const REALTOR_RULES = Object.freeze([
  'NAR-12-5', 'NAR-12-9', 'REALTOR-ADJACENT', 'REALTOR-BLOCK-R', 'REALTOR-CASE', 'REALTOR-DESCRIPTOR',
  'REALTOR-FOOTNOTE', 'REALTOR-NON-MEMBER',
]);

/** US state and territory names by code (geography, not a legal fact), for "Licensed in Texas". */
export const STATE_NAMES = Object.freeze({
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan',
  MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina',
  ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island',
  SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  DC: 'District of Columbia', PR: 'Puerto Rico', GU: 'Guam', VI: 'U.S. Virgin Islands', AS: 'American Samoa',
  MP: 'Northern Mariana Islands',
});
for (const code of STATE_CODES) if (!STATE_NAMES[code]) throw new Error(`STATE_NAMES lacks ${code}`);

const phrase = (z) => z.string().min(1);
const PARAMS = {
  'REALTOR-CASE': (z) => z.strictObject({ symbol: z.string().min(1) }),
  'REALTOR-ADJACENT': (z) => z.strictObject({ separators: z.array(phrase(z)).min(1) }),
  'REALTOR-DESCRIPTOR': (z) => z.strictObject({ not_descriptors: z.array(phrase(z)) }),
  'REALTOR-FOOTNOTE': (z) => z.strictObject({ definition: phrase(z) }),
  'REALTOR-BLOCK-R': (z) => z.strictObject({ official_upload_dir: z.string().regex(/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9._/-]+$/) }),
  'NAR-12-9': (z) => z.strictObject({ license_states_phrases: z.array(phrase(z)).min(1) }),
};

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
/** Lower case, ® and (R) removed, white space collapsed: for comparing the definition text. */
const plain = (s) => norm(String(s ?? '').replace(/®|\(r\)/gi, ''));
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;

/** The term in any case, singular or plural, as a whole word. */
const TERM_RE = /(?<![\p{L}\p{N}])(realtors?)(?![\p{L}\p{N}])/giu;
/** An occurrence that ends an organization's name ("National Association of REALTORS®") is not a use of the mark. */
const ORG_NAME_RE = /\b(?:associations?|boards?) of\s*$/i;
/** `ORG_NAME_RE` on the text before `s`, read on a bounded tail (the longest name, "associations of", and one more character for `\b`). */
function endsWithOrgName(text, s) {
  let p = s;
  while (p > 0 && /\s/.test(text[p - 1])) p -= 1;
  return ORG_NAME_RE.test(text.slice(Math.max(0, p - 16), p));
}
/** A token that is a domain, e-mail address or URL ("realtor.com", "maren@okafor.realtor"). */
const DOMAINISH_RE = /^(?:[a-z][a-z0-9+.-]*:\/\/\S+|\S+@\S+|(?:[\p{L}\p{N}-]+\.)+[\p{L}\p{N}-]+(?:\/\S*)?|(?:[\p{L}\p{N}-]+\.)*[\p{L}\p{N}-]+\.[a-z]{2,}(?:\/\S*)?)$/iu;

/** The whitespace-delimited token around [s, e), without surrounding brackets, quotes and sentence punctuation. */
function tokenAround(line, s, e) {
  let a = s;
  let b = e;
  while (a > 0 && !/\s/.test(line[a - 1])) a -= 1;
  while (b < line.length && !/\s/.test(line[b])) b += 1;
  return line.slice(a, b).replace(/^[("'“‘[<]+/, '').replace(/[)"'”’\]>.,;:!?®]+$/, '');
}

/** Whether an occurrence sits in a domain, e-mail address or URL (allowed in lower case, without ®). */
export function inDomainOrEmail(line, s, e) {
  const tok = tokenAround(line, s, e);
  return tok.length > e - s && /[.@/]/.test(tok) && DOMAINISH_RE.test(tok);
}

/**
 * Uses of the term in one line of text: every whole-word "realtor"/"realtors" (any case) that is not part of
 * a domain, e-mail or URL and does not end an association's name.
 * @param {string} line
 * @returns {Array<{ index: number, end: number, written: string, symbol: boolean }>}
 */
export function termOccurrences(line, { symbol = '®' } = {}) {
  const text = String(line ?? '');
  const out = [];
  for (const m of text.matchAll(TERM_RE)) {
    const s = m.index;
    const e = s + m[0].length;
    if (inDomainOrEmail(text, s, e)) continue;
    if (endsWithOrgName(text, s)) continue;
    out.push({ index: s, end: e, written: m[0], symbol: text.startsWith(symbol, e) });
  }
  return out;
}

/** Whether `text` ends with one of `names` (case and white space ignored) at a word boundary. */
function endsWithName(text, names) {
  const t = norm(text).replace(/[\s.,]+$/, '');
  return names.some((n) => {
    const v = norm(n);
    if (!v || !t.endsWith(v)) return false;
    const before = t[t.length - v.length - 1];
    return before === undefined || !/[\p{L}\p{N}]/u.test(before);
  });
}

/**
 * `endsWithName(text.slice(from, to), names)`, read on a tail of the slice just long enough to hold the
 * longest name and the character before it, so the cost does not grow with the slice.
 */
function endsWithNameIn(text, from, to, names, need = Math.max(0, ...names.map((n) => norm(n).length)) + 1) {
  for (let span = 2 * need + 16; ; span *= 2) {
    const start = Math.max(from, to - span);
    const tail = text.slice(start, to);
    if (start === from || norm(tail).replace(/[\s.,]+$/, '').length > need) return endsWithName(tail, names);
  }
}

/** The last `n` whitespace-delimited words of `text.slice(from, to)`, in order, as `[start, end)` offsets. */
function lastWords(text, from, to, n) {
  const out = [];
  let i = to;
  while (out.length < n) {
    while (i > from && /\s/.test(text[i - 1])) i -= 1;
    if (i <= from) break;
    const end = i;
    while (i > from && !/\s/.test(text[i - 1])) i -= 1;
    out.unshift([i, end]);
  }
  return out;
}

/**
 * How many words before the term a member's name typed without punctuation may end ("Maren Okafor Top Port
 * Alder REALTOR®" has three): the scan back stops here, so one long comma-free line costs linear time.
 */
export const SCAN_BACK_WORDS = 12;

/**
 * The REALTOR® copy rules on one line of a member's page: case and ®, a member's or the brokerage's name
 * next to the term with punctuation ("Maren Okafor, REALTOR®"), and no descriptive words before it ("Top
 * Chicago REALTOR®"). Pure: no I/O, no rule registry.
 * @param {string} line
 * @param {{ names: string[], symbol?: string, separators?: string[], notDescriptors?: string[] }} opts
 * @returns {Array<{ rule: string, problem: string, written: string, index: number, descriptor?: string }>}
 */
export function lintRealtorLine(line, { names = [], symbol = '®', separators = [','], notDescriptors = [] } = {}) {
  const text = String(line ?? '');
  const sepRe = new RegExp(separators.map((s) => (s.trim() === s ? escapeRe(s) : `\\s${escapeRe(s.trim())}\\s`)).join('|'), 'g');
  const stop = new Set(notDescriptors.map(norm));
  const out = [];
  // The separators are found once per line; each occurrence takes the last one that ends before it.
  const allSeps = [...text.matchAll(sepRe)];
  const need = Math.max(0, ...names.map((n) => norm(n).length)) + 1;
  let next = 0;
  for (const o of termOccurrences(text, { symbol })) {
    const at = { written: o.written, shown: `${o.written}${o.symbol ? symbol : ''}`, index: o.index };
    if (o.written !== o.written.toUpperCase()) out.push({ rule: 'REALTOR-CASE', problem: 'case', ...at });
    else if (!o.symbol) out.push({ rule: 'REALTOR-CASE', problem: 'symbol', ...at });
    while (next < allSeps.length && allSeps[next].index + allSeps[next][0].length <= o.index) next += 1;
    const crossing = next < allSeps.length && allSeps[next].index < o.index;
    const last = crossing ? [...text.slice(0, o.index).matchAll(sepRe)].at(-1) : allSeps[next - 1];
    const gapStart = last ? last.index + last[0].length : 0;
    // Words between the punctuation (or the line start) and the term: a name typed without punctuation,
    // then descriptive words up to an article or conjunction. Only the last SCAN_BACK_WORDS + 1 words are
    // read: the name must end within SCAN_BACK_WORDS words of the term.
    const words = lastWords(text, gapStart, o.index, SCAN_BACK_WORDS + 1);
    const wordText = words.map(([a, b]) => text.slice(a, b));
    let nameInGap = false;
    let descriptor = [];
    for (let k = 0; k < words.length; k += 1) {
      if (endsWithNameIn(text, gapStart, words[words.length - 1 - k][1], names, need)) { nameInGap = true; descriptor = wordText.slice(words.length - k); break; }
    }
    if (!nameInGap) descriptor = wordText;
    // The word right before the term, and the capitalised words before it ("Top Chicago"), up to three,
    // stopping at an article or conjunction ("Find a REALTOR®" has no descriptor).
    const run = [];
    const capital = (w) => /^\p{Lu}/u.test(w);
    for (let i = descriptor.length - 1; i >= 0 && run.length < 3; i -= 1) {
      const w = descriptor[i].replace(/^[("'“‘]+|[)"'”’:]+$/g, '');
      if (stop.has(norm(w)) || w === '') break;
      if (run.length > 0 && !(capital(w) && capital(run[0]))) break;
      run.unshift(w);
    }
    if (run.length > 0) out.push({ rule: 'REALTOR-DESCRIPTOR', problem: 'descriptor', descriptor: run.join(' '), ...at });
    if (nameInGap) out.push({ rule: 'REALTOR-ADJACENT', problem: 'no-punctuation', ...at });
    else if (!(last && endsWithNameIn(text, 0, last.index, names, need))) out.push({ rule: 'REALTOR-ADJACENT', problem: 'no-name', ...at });
  }
  return out;
}

/**
 * States named in a text: each code (upper case, whole word) or name (case ignored, whole words).
 * @param {string} text
 * @param {string[]} codes the states to look for
 */
export function statesNamed(text, codes) {
  const t = String(text ?? '');
  return codes.filter((c) => new RegExp(`(?<![A-Za-z])${c}(?![A-Za-z])`).test(t)
    || (STATE_NAMES[c] && new RegExp(`(?<![\\p{L}])${STATE_NAMES[c].split(' ').map(escapeRe).join('\\s+')}(?![\\p{L}])`, 'iu').test(t)));
}

/** Clauses that follow a states-of-licensure phrase ("Licensed in Texas and Oklahoma."), up to . ; | or the line end. */
function licensureClauses(line, phrases) {
  const out = [];
  for (const p of phrases) {
    const re = new RegExp(`${p.trim().split(/\s+/).map(escapeRe).join('\\s+')}\\s*:?`, 'gi');
    for (const m of line.matchAll(re)) out.push(line.slice(m.index + m[0].length).split(/[;|]|\.(?:\s|$)/)[0]);
  }
  return out;
}

/**
 * The license states a page shows: with any `data-re-identity` mark, the marked `license-states` parts;
 * otherwise the clauses after a states-of-licensure phrase in the visible text.
 */
export function pageLicenseStates(page, codes, phrases) {
  const isMarked = marked(page, 'identity').length > 0;
  const texts = isMarked
    ? marked(page, 'identity', 'license-states').map((el) => visibleText(el).replace(/\n/g, ' '))
    : visibleText(page).split('\n').flatMap((l) => licensureClauses(l, phrases));
  return { marked: isMarked, states: [...new Set(texts.flatMap((t) => statesNamed(t, codes)))] };
}

// ---- Block R logo -------------------------------------------------------------------------------------------

/** Unmarked images that look like the Block R logo, by file name or alt text (fail closed). */
const BLOCK_R_SRC_RE = /(?:^|[/_.-])(?:block[-_]?r|realtor[-_]?(?:logo|mark|block))(?:[-_.]|$)/i;
const BLOCK_R_ALT_RE = /\bblock[\s-]?r\b|\brealtors?®?\s+(?:logo|mark|block)\b/i;

/** Block R images on a page: `data-re-block-r` marks (on the `<img>` or a container) plus look-alike images. */
export function blockRImages(page) {
  const imgs = [...elements(page.tree())].filter((el) => el.tagName === 'img' && !isHidden(el));
  const marks = marked(page, 'block-r');
  const markedImgs = new Set(marks.flatMap((m) => (m.tagName === 'img' ? [m] : [...elements(m)].filter((c) => c.tagName === 'img' && !isHidden(c)))));
  const out = [...markedImgs].map((el) => ({ element: el, source: 'markup' }));
  for (const el of imgs) {
    if (markedImgs.has(el)) continue;
    const src = String(attr(el, 'src') ?? '').replace(/[?#].*$/, '');
    if (BLOCK_R_SRC_RE.test(path.posix.basename(src)) || BLOCK_R_ALT_RE.test(attr(el, 'alt') ?? '')) out.push({ element: el, source: 'heuristic' });
  }
  for (const m of marks) if (m.tagName !== 'img' && ![...elements(m)].some((c) => c.tagName === 'img')) out.push({ element: m, source: 'markup', noImage: true });
  return out.sort((a, b) => (a.element.sourceCodeLocation?.startOffset ?? 0) - (b.element.sourceCodeLocation?.startOffset ?? 0));
}

/** The dist file an image `src` on a page loads, or a problem. */
function distFileFor(src, urlPath, byPath) {
  const h = String(src ?? '').trim();
  if (h === '' || h.startsWith('data:')) return { problem: 'no-file' };
  if (h.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(h)) return { problem: 'remote' };
  let p = h.replace(/[?#].*$/, '');
  try { p = decodeURIComponent(p); } catch { /* keep the raw path */ }
  const base = (urlPath ?? '/').endsWith('/') ? urlPath : path.posix.dirname(urlPath);
  const abs = path.posix.normalize(p.startsWith('/') ? p : path.posix.join(base || '/', p));
  const file = byPath.get(abs.replace(/^\/+/, ''));
  return file ? { file } : { problem: 'no-file' };
}

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/**
 * SHA-256 of each official Block R file the client uploaded under `<site>/<dir>`: regular files only, never
 * through a symbolic link or from a real path outside the site, at most 5 MB each.
 * @returns {Map<string, string>} hash -> site-relative file
 */
export function officialUploads(siteRoot, dir) {
  const out = new Map();
  if (!siteRoot) return out;
  const abs = path.resolve(siteRoot, dir);
  if (!isWithin(siteRoot, abs)) return out;
  try {
    const realRoot = fs.realpathSync(siteRoot);
    if (!fs.lstatSync(abs).isDirectory() || !isWithin(realRoot, fs.realpathSync(abs))) return out;
    for (const name of fs.readdirSync(abs).sort()) {
      const f = path.join(abs, name);
      const s = fs.lstatSync(f);
      if (!s.isFile() || s.size > MAX_LOGO_BYTES || !isWithin(realRoot, fs.realpathSync(f))) continue;
      out.set(sha256(fs.readFileSync(f)), path.posix.join(dir, name));
    }
  } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
  }
  return out;
}

// ---- reporting ----------------------------------------------------------------------------------------------

const pageLoc = (page) => ({ root: 'dist', file: page.file, page: page.urlPath });
const MAX_EXCERPT = 160;
const excerpt = (line, index) => {
  const t = line.trim();
  if (t.length <= MAX_EXCERPT) return t;
  const i = Math.max(0, index - 60);
  return `${i > 0 ? '…' : ''}${line.slice(i, i + MAX_EXCERPT).trim()}…`;
};

const ADJ_TEXT = {
  'no-name': 'is not next to a member\'s or the brokerage\'s name',
  'no-punctuation': 'follows a name without punctuation',
};

/** Names a member's term may sit next to: people's full and display names, the brokerage's names. */
function memberNames(site, facts) {
  const people = (site.entries.get('people') ?? []).flatMap((e) => {
    const d = e.data ?? e.raw ?? {};
    return [d.full_name, d.display_name];
  });
  return [...new Set([...people, ...facts.brokerage].filter((v) => typeof v === 'string' && v.trim() && !/^TODO:/.test(v.trim())))];
}

/** Page lines, with which lines belong to the definition footnote and the Block R images' alt texts. */
function pageLines(page, def) {
  const lines = visibleText(page).split('\n');
  const marks = marked(page, 'realtor-footnote');
  const markedLines = new Set(marks.flatMap((el) => visibleText(el).split('\n')));
  const isFootnote = (l) => (marks.length > 0 ? markedLines.has(l) : plain(l).includes(def));
  const defIndex = lines.findIndex((l) => isFootnote(l) && plain(l).includes(def));
  return { lines, isFootnote, defIndex, footnoteMarked: marks.length > 0 };
}

/** Index ranges in a line covered by one of the alt texts. */
const altRanges = (line, alts) => alts.flatMap((a) => {
  const out = [];
  for (let i = line.indexOf(a); a && i >= 0; i = line.indexOf(a, i + 1)) out.push([i, i + a.length]);
  return out;
});

function checkMemberPages(ctx, site, facts) {
  const get = (id) => (ctx.applies(id) ? ctx.rules.get(id) : null);
  const caseRule = get('REALTOR-CASE');
  const adjRule = get('REALTOR-ADJACENT');
  const descRule = get('REALTOR-DESCRIPTOR');
  const footRule = get('REALTOR-FOOTNOTE');
  const params = {
    names: memberNames(site, facts),
    symbol: ctx.rules.get('REALTOR-CASE').params.symbol,
    separators: ctx.rules.get('REALTOR-ADJACENT').params.separators,
    notDescriptors: ctx.rules.get('REALTOR-DESCRIPTOR').params.not_descriptors,
  };
  const def = plain(ctx.rules.get('REALTOR-FOOTNOTE').params.definition);
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    const { lines, isFootnote, defIndex, footnoteMarked } = pageLines(page, def);
    const alts = blockRImages(page).map((b) => attr(b.element, 'alt') ?? '').filter(Boolean);
    const counts = new Map();
    let firstUse = -1;
    lines.forEach((line, li) => {
      const inAlt = altRanges(line, alts);
      const keep = (x) => !inAlt.some(([s, e]) => s <= x.index && x.index < e);
      const uses = termOccurrences(line, params).filter(keep);
      if (uses.length > 0 && !isFootnote(line) && firstUse < 0) firstUse = li;
      for (const f of lintRealtorLine(line, params).filter(keep)) {
        if (f.rule !== 'REALTOR-CASE' && isFootnote(line)) continue;
        const rule = { 'REALTOR-CASE': caseRule, 'REALTOR-ADJACENT': adjRule, 'REALTOR-DESCRIPTOR': descRule }[f.rule];
        if (!rule || !rulePagesInclude(rule, kind)) continue;
        const what = f.rule === 'REALTOR-CASE' ? `${f.problem}|${f.written}` : f.rule === 'REALTOR-DESCRIPTOR' ? `descriptor|${norm(f.descriptor)}` : f.problem;
        const n = (counts.get(`${f.rule}|${what}`) ?? 0) + 1;
        counts.set(`${f.rule}|${what}`, n);
        const message = f.rule === 'REALTOR-CASE'
          ? (f.problem === 'case'
            ? `"${f.shown}" on ${page.urlPath} is not written in capital letters; the membership mark is REALTOR® (never lower case in text) (REALTOR-CASE).`
            : `"${f.written}" on ${page.urlPath} lacks the ® symbol; write ${f.written}® (REALTOR-CASE).`)
          : f.rule === 'REALTOR-DESCRIPTOR'
            ? `"${f.descriptor} ${f.shown}" on ${page.urlPath} puts descriptive words before the membership mark; the mark names membership, not a kind or rank of agent (REALTOR-DESCRIPTOR).`
            : `"${f.shown}" on ${page.urlPath} ${ADJ_TEXT[f.problem]}; the mark sits next to a member's or the brokerage's name with punctuation, as in "Maren Okafor, REALTOR®" (REALTOR-ADJACENT).`;
        ctx.report(f.rule, {
          message,
          location: { ...pageLoc(page), excerpt: excerpt(line, f.index) },
          key: `${what}|${n}`,
          evidence: { written: f.written, problem: f.problem, ...(f.descriptor ? { descriptor: f.descriptor } : {}), page_kind: kind },
        });
      }
    });
    if (firstUse < 0 || !footRule || !rulePagesInclude(footRule, kind)) continue;
    if (defIndex > firstUse) continue;
    const problem = defIndex < 0 ? 'missing' : 'above-first-use';
    ctx.report('REALTOR-FOOTNOTE', {
      message: problem === 'missing'
        ? `Page ${page.urlPath} uses the term REALTOR® but does not carry its definition ("${ctx.rules.get('REALTOR-FOOTNOTE').params.definition}") at the bottom of the page (REALTOR-FOOTNOTE)${footnoteMarked ? '; the page marks a footnote, so only marked footnotes count' : ''}.`
        : `The REALTOR® definition on ${page.urlPath} comes before the term's first use; put it at the bottom of the page (REALTOR-FOOTNOTE).`,
      location: { ...pageLoc(page), excerpt: excerpt(lines[firstUse], 0) },
      evidence: { problem, page_kind: kind, marked: footnoteMarked },
    });
  }
}

function checkBlockR(ctx, site, member) {
  const rule = member ? ctx.rules.get('REALTOR-BLOCK-R') : ctx.rules.get('REALTOR-NON-MEMBER');
  const byPath = new Map(ctx.dist.files.map((f) => [f.file, f]));
  const dir = ctx.rules.get('REALTOR-BLOCK-R').params.official_upload_dir;
  let uploads = null;
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    if (!rulePagesInclude(rule, kind)) continue;
    blockRImages(page).forEach((b, i) => {
      const src = b.noImage ? null : (attr(b.element, 'src') ?? '');
      const loc = { ...pageLoc(page), ...locationOf(b.element) };
      if (!member) {
        ctx.report('REALTOR-NON-MEMBER', {
          message: `Page ${page.urlPath} shows the Block R logo${src ? ` (${src})` : ''}, but site.yaml says the client is not a REALTOR® member; only members in good standing may use the REALTOR® marks (REALTOR-NON-MEMBER).`,
          location: loc,
          key: `block-r|${i + 1}`,
          evidence: { mark: 'block-r', src, source: b.source, page_kind: kind },
        });
        return;
      }
      let problem;
      let file = null;
      if (b.noImage) problem = 'no-file';
      else {
        const r = distFileFor(src, page.urlPath, byPath);
        problem = r.problem;
        if (r.file) {
          file = r.file.file;
          uploads ??= officialUploads(site.root, dir);
          if (uploads.size === 0) problem = 'no-official-upload';
          else if (!uploads.has(sha256(r.file.readBytes({ maxBytes: MAX_LOGO_BYTES })))) problem = 'not-official';
        }
      }
      if (!problem) return;
      const why = {
        remote: 'it loads from another site, so the engine cannot confirm it is the official file',
        'no-file': 'it is not a file of the built site',
        'no-official-upload': `the client has not uploaded the official Block R file to ${dir}/`,
        'not-official': `it is not byte-for-byte one of the official files uploaded to ${dir}/ (altered, re-coloured or from elsewhere)`,
      }[problem];
      ctx.report('REALTOR-BLOCK-R', {
        message: `The Block R logo on ${page.urlPath}${src ? ` (${src})` : ''} is not the official file: ${why} (REALTOR-BLOCK-R).`,
        location: loc,
        key: `${src ?? 'mark'}|${i + 1}`,
        evidence: { problem, src, file, source: b.source, official_upload_dir: dir, page_kind: kind },
      });
    });
  }
}

function checkNonMemberText(ctx) {
  const rule = ctx.rules.get('REALTOR-NON-MEMBER');
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    if (!rulePagesInclude(rule, kind)) continue;
    const groups = new Map();
    for (const line of visibleText(page).split('\n')) {
      for (const o of termOccurrences(line)) {
        const k = o.written.toLowerCase();
        const g = groups.get(k);
        if (g) g.occurrences += 1;
        else groups.set(k, { written: o.written, line, index: o.index, occurrences: 1 });
      }
    }
    for (const [k, g] of groups) {
      ctx.report('REALTOR-NON-MEMBER', {
        message: `Page ${page.urlPath} uses the term "${g.written}", but site.yaml says the client is not a REALTOR® member; use "real estate agent" or "real estate professional" instead (REALTOR-NON-MEMBER).`,
        location: { ...pageLoc(page), excerpt: excerpt(g.line, g.index) },
        key: `term|${k}`,
        evidence: { mark: 'term', written: g.written, occurrences: g.occurrences, page_kind: kind },
      });
    }
  }
}

/** NAR 12-5: the firm name on every page; NAR 12-9: the firm name and every license state together on a page. */
function checkFirmDisplay(ctx, site, facts) {
  const idents = new Map();
  const ident = (page) => {
    if (!idents.has(page)) idents.set(page, pageIdentity(page, facts));
    return idents.get(page);
  };
  const hasFirm = (page) => (ident(page).parts.brokerage ?? []).length > 0;
  if (ctx.applies('NAR-12-5')) {
    const rule = ctx.rules.get('NAR-12-5');
    for (const page of ctx.dist.pages) {
      const kind = pageKind(page);
      if (!rulePagesInclude(rule, kind) || hasFirm(page)) continue;
      ctx.report('NAR-12-5', {
        message: `Page ${page.urlPath} (${kind}) does not show the firm's name (${facts.brokerage.join(' or ') || 'identity.brokerage.licensed_name'}); a REALTOR® shows the firm name clearly in every advertisement (NAR-12-5)${ident(page).marked ? '; the page marks identity, so only a marked brokerage part counts' : ''}.`,
        location: pageLoc(page),
        evidence: { page_kind: kind, expected: facts.brokerage, marked: ident(page).marked },
      });
    }
  }
  if (!ctx.applies('NAR-12-9')) return;
  const rule = ctx.rules.get('NAR-12-9');
  const codes = (site.config.identity?.license_states ?? []).filter((c) => typeof c === 'string');
  if (codes.length === 0) return;
  let best = null;
  for (const page of ctx.dist.pages) {
    if (!rulePagesInclude(rule, pageKind(page))) continue;
    const shown = pageLicenseStates(page, codes, rule.params.license_states_phrases);
    const missing = [...(hasFirm(page) ? [] : ['firm-name']), ...codes.filter((c) => !shown.states.includes(c)).map((c) => `state:${c}`)];
    if (missing.length === 0) return;
    if (!best || missing.length < best.missing.length) best = { page, missing };
  }
  const states = codes.map((c) => `${STATE_NAMES[c]} (${c})`).join(', ');
  ctx.report('NAR-12-9', {
    message: `No page of the site shows the firm's name together with the states of licensure (${states}); a REALTOR®'s website shows both, for example "Licensed in ${STATE_NAMES[codes[0]]}" next to the firm name (NAR-12-9).`,
    location: { root: 'dist' },
    evidence: { license_states: codes, closest_page: best?.page.urlPath ?? null, missing: best?.missing ?? ['firm-name', ...codes.map((c) => `state:${c}`)] },
  });
}

export const realtor = {
  id: REALTOR_PLUGIN_ID,
  title: 'REALTOR® marks and NAR Article 12 display',
  tags: ['compliance', 'realtor'],
  inputs: ['dist', 'site'],
  commands: ['check'],
  rules: [...REALTOR_RULES],
  paramsSchemas: PARAMS,
  run(ctx) {
    const site = ctx.site;
    const member = site?.config?.is_realtor_member;
    if (typeof member !== 'boolean') return;
    if (!member) {
      if (!ctx.applies('REALTOR-NON-MEMBER')) return;
      checkNonMemberText(ctx);
      checkBlockR(ctx, site, false);
      return;
    }
    const facts = identityFacts(site);
    checkMemberPages(ctx, site, facts);
    if (ctx.applies('REALTOR-BLOCK-R')) checkBlockR(ctx, site, true);
    checkFirmDisplay(ctx, site, facts);
  },
};
