// compliance.license-labels (Phase 2 Step 3.5): license-type labels and titles a state forbids for its
// licensees, on built pages, in the people files' `role_title` and (where the rule says so) in the site's
// domain. The prohibited labels, how they match and which license types they concern are rule `params`
// (`data/compliance/states/*.yaml`); people's license types come from site content (`licenses[].type`).
// Marks and heuristics are `docs/contracts/compliance-markup.md` § Identity line (helpers in `markup.js`); titles
// on pages follow § Required links, last paragraph (Stage 7 Step 7.8, D-020): a prohibited label in a marked
// licensee, license-type or title part, or forming the whole first segment after the licensee's name, is the rule;
// any other on a page naming the licensee, outside the marked identity parts and the brokerage and team names, is
// its confirm twin (`scopeVerdict`, a forbidden neighbour: lenient = marked parts and first segment, strict = page).
import { isTodo } from '@website-engine/schema';
import { toPointer } from '../../util/pointer.js';
import { identityFacts } from './identity.js';
import { fold, phrasePattern } from './fair-housing.js';
import {
  pageKind, rulePagesInclude, identityLines, marked, locationOf, pageText, scopeVerdict, elements, isHidden, BLOCK_ELEMENTS,
} from './markup.js';

export const LICENSE_LABELS_PLUGIN_ID = 'compliance.license-labels';
export const LICENSE_LABEL_RULES = Object.freeze(['NY-LICENSE-TYPE', 'TX-LICENSE-TITLE']);
/** Confirm twin of each scope-dependent blocker (D-019), keyed by the base rule: declared in `rules` only, with no
 * paramsSchemas entry (a twin has no params; the producer reads the base rule's) and outside the rule lists `run`
 * loops over. */
export const LICENSE_LABEL_TWINS = Object.freeze(Object.fromEntries(LICENSE_LABEL_RULES.map((id) => [id, `${id}-UNMARKED`])));
/** How a prohibited label matches: `word` anywhere as whole words, `whole` as the entire label. */
export const LABEL_MATCHES = Object.freeze(['word', 'whole']);

const SNAKE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
const paramsSchema = (z) => z.strictObject({
  prohibited: z.array(z.strictObject({
    label: z.string().min(1),
    match: z.enum(LABEL_MATCHES),
    license_types: z.array(z.string().regex(SNAKE)).min(1).optional(),
  })).min(1),
  check_site_url: z.boolean().optional(),
});

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const known = (v) => typeof v === 'string' && v.trim() !== '' && !isTodo(v);
const stateOf = (rule) => rule.applies_to?.states?.[0] ?? '';
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const offset = (el) => el.sourceCodeLocation?.startOffset ?? 0;
const ruleList = (rules) => (Array.isArray(rules) ? rules : typeof rules?.all === 'function' ? rules.all() : []);

/** Segments of a label text: split on commas, semicolons, bars, slashes, middots and brackets. */
const segments = (text) => String(text ?? '').split(/[,;|/·()[\]\n]+/).map((s) => norm(s).replace(/^[\s.:-]+|[\s.:-]+$/g, '')).filter(Boolean);

/**
 * Whether a text uses a prohibited label: `word` matches the label's words as whole words anywhere (case
 * ignored, white space between words free, a plural "s" also matches); `whole` matches a segment of the
 * text (split on `,` `;` `|` `/` `·` and brackets) equal to the label.
 * @param {{ label: string, match: 'word'|'whole' }} entry
 * @param {string} text
 */
export function labelMatches(entry, text) {
  if (!known(text)) return false;
  if (entry.match === 'whole') return segments(text).includes(norm(entry.label));
  const words = norm(entry.label).split(' ').map(escape).join('\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${words}s?(?![\\p{L}\\p{N}])`, 'iu').test(text);
}

/** A person's license types in a state. */
const typesIn = (person, state) => person.licenses.filter((l) => l?.state === state).map((l) => l.type).filter(Boolean);

/** The prohibited entries that concern a person: no `license_types`, or one of the person's types there. */
const entriesFor = (prohibited, types) => prohibited.filter((e) => !e.license_types || e.license_types.some((t) => types.includes(t)));

/** Whether a text names a person: their full name as whole words (case and accents ignored; round-1 C8). */
const namesPerson = (text, name) => fold(text ?? '').search(phrasePattern(name)) !== -1;

/** A marked `licensee` part's text beyond the person's name (every whole-word occurrence of the name taken out). */
const beyondName = (text, name) => fold(text ?? '').replace(phrasePattern(name), ' ');

/** Identity parts whose text a person can own as a label: judged by `markedLabels` for their owner, never by the page rule. */
const LABEL_PARTS = new Set(['licensee', 'license-type', 'title']);

/**
 * The marked identity parts of a page (contract § Required links, last paragraph; D-020): `owned` lists the label
 * texts each person owns (a `license-type` or `title` part belongs to the nearest marked `licensee` before it in
 * its identity line, else the first one after it; a `licensee` part naming the person gives its text beyond the
 * name), and `out` the elements whose text the page rule takes out: every marked part other than `licensee`,
 * `license-type` and `title`, every `licensee` part naming one of the site's people, and every `license-type` or
 * `title` part whose owner names one of them. A `licensee` part naming no one the site knows, a `license-type` or
 * `title` part owned by such a part, and one with no `licensee` in its line have no person to judge them, so their
 * text stays in the page rule's text (fail closed, R5-C14).
 * @param {any} page
 * @param {Array<{ name: string }>} people every person of the site with a name
 * @returns {{ owned: Array<{ person: any, part: string, text: string, element: any }>, out: Set<any> }}
 */
function markedLabels(page, people) {
  const owned = [];
  const out = new Set();
  if (marked(page, 'identity').length === 0) return { owned, out };
  for (const line of identityLines(page)) {
    for (const [name, parts] of Object.entries(line.parts)) {
      if (!LABEL_PARTS.has(name)) for (const p of parts) out.add(p.element);
    }
    const licensees = (line.parts.licensee ?? []).slice().sort((a, b) => offset(a.element) - offset(b.element));
    for (const l of licensees) {
      for (const person of people.filter((p) => namesPerson(l.text, p.name))) {
        out.add(l.element);
        owned.push({ person, part: 'licensee', text: beyondName(l.text, person.name), element: l.element });
      }
    }
    if (licensees.length === 0) continue;
    for (const part of ['license-type', 'title']) {
      for (const t of line.parts[part] ?? []) {
        const before = licensees.filter((p) => offset(p.element) < offset(t.element));
        const owner = before.length > 0 ? before[before.length - 1] : licensees[0];
        // Taken out of the page text only when its owner names one of the site's people, who then judge it; an owner
        // naming no one leaves the text on the page, like the unknown licensee part itself (fail closed, R5-C14).
        for (const person of people.filter((p) => namesPerson(owner.text, p.name))) {
          out.add(t.element);
          owned.push({ person, part, text: t.text, element: t.element });
        }
      }
    }
  }
  return { owned, out };
}

/** The separators a title follows (`,` `|` `/` `:` `(` `·` `–` `—`, or `-` before a space). */
const SEPARATOR = /^\s*(?:[,|/:(·–—]|-(?=\s))/u;
/** Where a first segment ends: the next separator, `.`, `;`, `)` or the end of the line. */
const SEGMENT_END = /[,|/:(·–—.;)]|-(?=\s)/u;

/**
 * The first segment after a licensee's name (contract § Required links, D-020): after optional white space, one
 * separator (`,` `|` `/` `:` `(` `·` `–` `—`, or `-` before a space), the text up to the next of those, `.`, `;`,
 * `)` or the line end, trimmed; null when `rest` does not start with a separator. ", Broker, with …" gives
 * "Broker"; " | Owner" gives "Owner"; ", Founder, Broker" gives "Founder"; " helps owners …" gives null.
 * @param {string} rest the line after the name
 * @returns {string|null}
 */
export function firstSegment(rest) {
  const sep = SEPARATOR.exec(String(rest ?? ''));
  if (!sep) return null;
  const tail = rest.slice(sep[0].length);
  const stop = tail.search(SEGMENT_END);
  return (stop === -1 ? tail : tail.slice(0, stop)).replace(/\s+/g, ' ').trim();
}

/** Whether a segment is exactly a prohibited label (case ignored, a plural "s" allowed). */
const segmentIs = (entry, segment) => {
  const s = norm(segment);
  const l = norm(entry.label);
  return s !== '' && (s === l || s === `${l}s`);
};

/**
 * The first segments after each whole-word occurrence of a person's name in a page's visible text, one line at a
 * time (every page, marked or not).
 * @returns {string[]}
 */
function firstSegments(text, person) {
  const out = [];
  const re = phrasePattern(person.name);
  for (const line of text.split('\n')) {
    const folded = fold(line);
    const src = folded.length === line.length ? line : folded;
    // matchAll steps past a zero-length match, so no name pattern can stall here (R5-C13).
    for (const m of folded.matchAll(re)) {
      const seg = firstSegment(src.slice(m.index + m[0].length));
      if (seg) out.push(seg);
    }
  }
  return out;
}

/** Elements that never render text (as in the contract's visibility rule). */
const NO_TEXT = new Set(['script', 'style', 'template', 'noscript', 'iframe', 'head', 'title', 'object']);
const attrOf = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const altText = (el) => ((el.tagName === 'img' || (el.tagName === 'input' && String(attrOf(el, 'type') ?? '').toLowerCase() === 'image')) ? (attrOf(el, 'alt') ?? '') : '');

/**
 * A page's visible text (as `visibleText`) with the text of the elements in `skip` taken out: each skipped element
 * stands as a line break.
 */
function textOutside(page, skip) {
  const body = [...elements(page.tree())].find((e) => e.tagName === 'body');
  if (!body || isHidden(body)) return '';
  const walk = (node) => {
    if (node.nodeName === '#text') return node.value;
    if (!node.tagName) return (node.childNodes ?? []).map(walk).join('');
    if (skip.has(node)) return '\n';
    if (NO_TEXT.has(node.tagName) || isHidden(node)) return '';
    const alt = altText(node);
    let s = alt ? ` ${alt} ` : '';
    for (const c of node.childNodes ?? []) s += walk(c);
    if (BLOCK_ELEMENTS.has(node.tagName)) return `\n${s}\n`;
    return node.tagName === 'br' ? '\n' : s;
  };
  return walk(body).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

/** The text a prohibited label matched in `text` (the label itself for a `whole` match). */
function matchedText(entry, text) {
  if (entry.match === 'whole') return entry.label;
  const words = norm(entry.label).split(' ').map(escape).join('\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${words}s?(?![\\p{L}\\p{N}])`, 'iu').exec(text)?.[0] ?? entry.label;
}

const pageLoc = (page) => ({ root: 'dist', file: page.file, page: page.urlPath });
const describe = (e) => `"${e.label}"${e.match === 'whole' ? ' as the whole label' : ''}`;

function checkRule(ctx, rule, pages, facts) {
  const state = stateOf(rule);
  const { prohibited, check_site_url: checkUrl } = rule.params;
  const people = facts.people.filter((p) => p.name && typesIn(p, state).length > 0)
    .map((p) => ({ ...p, types: typesIn(p, state), entries: entriesFor(prohibited, typesIn(p, state)) }));
  const orgs = [...facts.brokerage, ...(facts.team ? [facts.team.name] : [])].sort((a, b) => b.length - a.length);

  for (const person of people) {
    const title = person.entry.data?.role_title ?? person.entry.raw?.role_title;
    for (const e of person.entries) {
      if (!labelMatches(e, title)) continue;
      const p = ['role_title'];
      ctx.report(rule.id, {
        message: `${person.name}'s role title "${title}" uses ${describe(e)}, which ${state} does not allow for a ${person.types.join(' or ')} licensee (${rule.id}).`,
        location: { root: 'site', file: person.entry.file, ...person.entry.locate(p), field: toPointer(p) },
        key: `content|${person.id}|${e.label}`,
        evidence: { state, person: person.id, license_types: person.types, label: e.label, match: e.match, found: title, source: 'content' },
      });
    }
  }

  const named = facts.people.filter((p) => p.name);
  const twin = LICENSE_LABEL_TWINS[rule.id];
  for (const page of pages) {
    if (!rulePagesInclude(rule, pageKind(page))) continue;
    const text = pageText(page);
    const here = people.filter((p) => p.entries.length > 0 && namesPerson(text, p.name));
    const { owned, out } = markedLabels(page, named);
    let rest = null; // the page rule's text: computed once per page, when a person is judged on it
    for (const person of people) {
      if (person.entries.length === 0) continue;
      const marks = owned.filter((o) => o.person.id === person.id);
      const firsts = here.includes(person) ? firstSegments(text, person) : [];
      if (marks.length === 0 && !here.includes(person)) continue;
      for (const e of person.entries) {
        const mark = marks.find((o) => labelMatches(e, o.text));
        const seg = mark ? null : firsts.find((sg) => segmentIs(e, sg));
        const lenient = !!(mark || seg);
        let onPage = false;
        if (!lenient && here.includes(person)) {
          rest ??= orgs.reduce((t, o) => t.replace(new RegExp(escape(o), 'giu'), ' '), textOutside(page, out));
          onPage = labelMatches(e, rest);
        }
        const verdict = scopeVerdict({ strict: lenient || onPage, lenient });
        if (verdict === 'pass') continue;
        const base = { state, person: person.id, license_types: person.types, label: e.label, match: e.match };
        const key = `${page.urlPath}|${person.id}|${e.label}`;
        if (verdict === 'rule' && mark) {
          ctx.report(rule.id, {
            message: `Page ${page.urlPath} labels ${state} licensee ${person.name} with ${describe(e)} ("${mark.text.trim()}", in a marked ${mark.part} part), which ${state} does not allow for a ${person.types.join(' or ')} licensee (${rule.id}).`,
            location: { ...pageLoc(page), ...locationOf(mark.element) },
            key,
            evidence: { ...base, found: mark.text.trim(), source: 'markup', part: mark.part, reading: 'marked' },
          });
        } else if (verdict === 'rule') {
          ctx.report(rule.id, {
            message: `Page ${page.urlPath} labels ${state} licensee ${person.name} with ${describe(e)} ("${seg}", the whole first segment after the name), which ${state} does not allow for a ${person.types.join(' or ')} licensee (${rule.id}).`,
            location: pageLoc(page),
            key,
            evidence: { ...base, found: seg, source: 'text', reading: 'unmarked', narrow: { found: [e.label] }, wide: { found: [e.label] } },
          });
        } else {
          const found = matchedText(e, rest);
          ctx.report(twin, {
            message: `Page ${page.urlPath} names ${state} licensee ${person.name} and shows ${describe(e)} ("${found}") outside the marked identity parts and the first segment after the name, so whether it is that licensee's title depends on the page's layout; ${state} does not allow it for a ${person.types.join(' or ')} licensee (${rule.id}). Mark the title with data-re-identity="title" as the template does, or have your broker of record acknowledge it (${twin}).`,
            location: pageLoc(page),
            key,
            evidence: { ...base, found, source: 'text', reading: 'unmarked', narrow: {}, wide: { found: [e.label] } },
          });
        }
      }
    }
  }

  const url = ctx.site.config.site_url;
  if (!checkUrl || people.length === 0 || !facts.siteEntry || !known(url)) return;
  let host = '';
  try { host = new URL(url).hostname; } catch { return; }
  const words = host.replace(/[.-]+/g, ' ');
  for (const e of prohibited) {
    if (!people.every((p) => p.entries.includes(e)) || !labelMatches(e, words)) continue;
    const p = ['site_url'];
    ctx.report(rule.id, {
      message: `The site's address ${url} uses ${describe(e)}, which ${state} does not allow for its ${[...new Set(people.flatMap((x) => x.types))].join(' or ')} licensees, also in a URL (${rule.id}).`,
      location: { root: 'site', file: facts.siteEntry.file, ...facts.siteEntry.locate(p), field: toPointer(p) },
      key: `site_url|${e.label}`,
      evidence: { state, label: e.label, match: e.match, found: host, source: 'site_url' },
    });
  }
}

/**
 * The license-label rules that apply to a set of states (for the Step 6.5 lookup tool): rule id, state,
 * page kinds and the prohibited labels.
 * @param {string[]} states two-letter codes
 * @param {any} rules a rule registry or an array of rules
 */
export function licenseLabelRequirements(states, rules) {
  const codes = new Set((states ?? []).map((s) => String(s).toUpperCase()));
  return ruleList(rules)
    .filter((r) => r.check === LICENSE_LABELS_PLUGIN_ID && (r.applies_to?.states ?? []).some((s) => codes.has(s)))
    .map((r) => ({ rule: r.id, state: stateOf(r), severity: r.severity, pages: r.applies_to?.pages ?? ['all'], params: r.params ?? {} }))
    .sort((a, b) => a.rule.localeCompare(b.rule));
}

export const licenseLabels = {
  id: LICENSE_LABELS_PLUGIN_ID,
  title: 'License-type labels and titles on built pages and in people content',
  tags: ['compliance', 'license-labels'],
  inputs: ['dist', 'site'],
  commands: ['check'],
  rules: [...LICENSE_LABEL_RULES, ...Object.values(LICENSE_LABEL_TWINS)],
  paramsSchemas: Object.fromEntries(LICENSE_LABEL_RULES.map((id) => [id, paramsSchema])),
  run(ctx) {
    if ((ctx.scope.states ?? []).length === 0) return;
    const facts = identityFacts(ctx.site);
    if (!facts) return;
    for (const id of LICENSE_LABEL_RULES) {
      if (!ctx.applies(id)) continue;
      checkRule(ctx, ctx.rules.get(id), ctx.dist.pages, facts);
    }
  },
};
