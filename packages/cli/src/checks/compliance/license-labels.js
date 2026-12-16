// compliance.license-labels (Phase 2 Step 3.5): license-type labels and titles a state forbids for its
// licensees, on built pages, in the people files' `role_title` and (where the rule says so) in the site's
// domain. The prohibited labels, how they match and which license types they concern are rule `params`
// (`data/compliance/states/*.yaml`); people's license types come from site content (`licenses[].type`).
// Marks and heuristics are `docs/contracts/compliance-markup.md` § Identity line (helpers in `markup.js`).
import { isTodo } from '@website-engine/schema';
import { toPointer } from '../../util/pointer.js';
import { identityFacts } from './identity.js';
import { pageKind, rulePagesInclude, identityLines, marked, visibleText, locationOf } from './markup.js';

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

/**
 * Label texts attached to a person on a page, from marks: each `license-type` part of an identity line
 * belongs to the nearest marked `licensee` before it in that line (else the first one after it).
 * @returns {Array<{ text: string, element: any }>}
 */
function markedLabels(page, person) {
  if (marked(page, 'identity').length === 0) return [];
  const out = [];
  for (const line of identityLines(page)) {
    const people = (line.parts.licensee ?? []).slice().sort((a, b) => offset(a.element) - offset(b.element));
    if (people.length === 0) continue;
    for (const t of line.parts['license-type'] ?? []) {
      const before = people.filter((p) => offset(p.element) < offset(t.element));
      const owner = before.length > 0 ? before[before.length - 1] : people[0];
      if (norm(owner.text).includes(norm(person.name))) out.push({ text: t.text, element: t.element });
    }
  }
  return out;
}

/** A title position: right after the name, a separator (`,` `|` `/` `:` `(` `·` `–` `—`, or `-` before a space). */
const TITLE_SEPARATOR = /^\s*(?:[,|/:(·–—]|-(?=\s))/u;
/** Where a title window ends: the end of the clause (`.` `;`), a further bar, or the end of the line. */
const WINDOW_END = /[.;|\n]/;
/**
 * Lower-case words that start prose rather than continue a title ("…, sales agent with …", "…, who helps …",
 * "…, sales agent, and her managing broker …", "…, your agent, not the owner …").
 */
const PROSE_WORDS = new Set([
  'with', 'at', 'for', 'in', 'of', 'from', 'to', 'by', 'on', 'near', 'about', 'across', 'since', 'serving',
  'who', 'whom', 'whose', 'which', 'that', 'where', 'when',
  'and', 'or', 'but', 'nor', 'not',
  'her', 'his', 'their', 'our', 'your',
  'is', 'was', 'are', 'has', 'have', 'had', 'will', 'can', 'helps', 'help', 'works', 'work', 'sells', 'sell',
]);
/**
 * Of `PROSE_WORDS`, the ones that join two capitalised title words ("Owner and CEO"), or a title and a
 * prohibited label ("sales agent and broker"), instead of ending the window.
 */
const TITLE_JOINERS = new Set(['and', 'or']);
/** A designation word (REALTOR®, ABR, CRS): a comma segment of only these does not yet close a `,` window. */
const DESIGNATION = /^\p{Lu}{2,}$/u;
const CAPITAL = /^\p{Lu}/u;
const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’&-]*/gu;
/** The most words a title window holds after its separator. */
export const TITLE_WINDOW_WORDS = 8;

/** The first word of `text` at or after `from` ('' when none). */
function nextWord(text, from) {
  const word = new RegExp(WORD.source, WORD.flags);
  word.lastIndex = from;
  return word.exec(text)?.[0] ?? '';
}

/**
 * The title window after a licensee's name, or null when the name is not in a title position: the text
 * must start with a separator (`TITLE_SEPARATOR`), and the window runs from there to the first of the end
 * of the clause (`.`, `;`, a further `|`), the next person's name, the first lower-case prose word
 * (`PROSE_WORDS`: prepositions, relative words, conjunctions and "not", possessives, a few verbs; "and" or
 * "or" is a joiner instead, and does not end it, between two capitalised words, as in "Owner and CEO", or
 * before the first word of one of `labels`, as in "sales agent and broker"), the first word after the `)`
 * that closes a `(` separator, the first word after a second `,` once the first comma segment holds a word
 * other than a designation (a `,` separator; "REALTOR®", "ABR" alone do not close it) unless that word is
 * capitalised, a designation or the first word of one of `labels` (a title list such as "Founder, Broker"
 * goes on), or `TITLE_WINDOW_WORDS` words. "Maren Okafor, Broker, with …" gives ", Broker, "; "Maren
 * Okafor, Founder, Broker" gives ", Founder, Broker"; "Maren Okafor, sales agent, and her managing broker …"
 * gives ", sales agent, "; "Maren Okafor (sales agent) and her broker …" gives " (sales agent) "; "Maren
 * Okafor, or her broker, …" and "Maren Okafor helps owners …" give null.
 * @param {string} rest the line after the name (brokerage and team names already taken out)
 * @param {string[]} others the other people's names
 * @param {string[]} labels the person's prohibited label texts (their first words, case ignored, keep a
 *   title list or an "and"/"or" join going)
 */
export function titleWindow(rest, others = [], labels = []) {
  const sep = TITLE_SEPARATOR.exec(rest);
  if (!sep) return null;
  const from = sep[0].length;
  const kind = sep[0].trim();
  let end = rest.length;
  const stop = rest.slice(from).search(WINDOW_END);
  if (stop !== -1) end = from + stop;
  const lower = rest.toLowerCase();
  for (const other of others) {
    const j = lower.indexOf(other.toLowerCase(), from);
    if (j !== -1 && j < end) end = j;
  }
  const close = kind === '(' ? rest.indexOf(')', from) : -1;
  const firsts = new Set(labels.map((l) => norm(l).split(' ')[0]).filter(Boolean));
  const isLabelStart = (w) => firsts.has(w.toLowerCase());
  const goesOn = (w) => CAPITAL.test(w) || DESIGNATION.test(w) || isLabelStart(w); // after a further `,`
  const word = new RegExp(WORD.source, WORD.flags);
  word.lastIndex = from;
  let count = 0;
  let titled = false; // a `,` window's first segment holds a word other than a designation
  let last = from;
  let prev = '';
  for (let m = word.exec(rest); m && m.index < end; m = word.exec(rest)) {
    const closed = (close !== -1 && m.index > close)
      || (kind === ',' && titled && rest.slice(last, m.index).includes(',') && !goesOn(m[0]));
    const next = TITLE_JOINERS.has(m[0]) ? nextWord(rest, m.index + m[0].length) : '';
    const joiner = TITLE_JOINERS.has(m[0]) && ((CAPITAL.test(prev) && CAPITAL.test(next)) || isLabelStart(next));
    const prose = PROSE_WORDS.has(m[0]) && !joiner;
    if (closed || prose || count === TITLE_WINDOW_WORDS) { end = m.index; break; }
    if (!DESIGNATION.test(m[0])) titled = true;
    last = m.index + m[0].length;
    prev = m[0];
    count += 1;
  }
  const text = rest.slice(0, end);
  return text.slice(from).trim() ? text : null;
}

/**
 * Label texts attached to a person in a page's visible text (every page, marked or not: fail closed): on
 * each line naming them in a title position, the title window after their name (`titleWindow`), with the
 * brokerage and team names taken out first (so "Okafor Brokers LLC" is no title). Prose that merely
 * follows the name ("Maren Okafor helps owners …") is no label. `labels` are the person's prohibited label
 * texts, passed on to `titleWindow`.
 */
function textLabels(text, person, names, orgs, labels) {
  const out = [];
  const others = names.filter((other) => norm(other) !== norm(person.name));
  for (let line of text.split('\n')) {
    for (const o of orgs) line = line.replace(new RegExp(escape(o), 'giu'), ' ');
    const lower = line.toLowerCase();
    const name = person.name.toLowerCase();
    for (let i = lower.indexOf(name); i !== -1; i = lower.indexOf(name, i + name.length)) {
      const win = titleWindow(line.slice(i + name.length), others, labels);
      if (win) out.push({ text: win, element: null });
    }
  }
  return out;
}

const pageLoc = (page) => ({ root: 'dist', file: page.file, page: page.urlPath });
const describe = (e) => `"${e.label}"${e.match === 'whole' ? ' as the whole label' : ''}`;

function checkRule(ctx, rule, pages, facts) {
  const state = stateOf(rule);
  const { prohibited, check_site_url: checkUrl } = rule.params;
  const people = facts.people.filter((p) => p.name && typesIn(p, state).length > 0)
    .map((p) => ({ ...p, types: typesIn(p, state), entries: entriesFor(prohibited, typesIn(p, state)) }));
  const names = facts.people.map((p) => p.name).filter(Boolean);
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

  for (const page of pages) {
    if (!rulePagesInclude(rule, pageKind(page))) continue;
    const text = visibleText(page);
    for (const person of people) {
      if (person.entries.length === 0) continue;
      const labels = [...markedLabels(page, person), ...textLabels(text, person, names, orgs, person.entries.map((e) => e.label))];
      for (const e of person.entries) {
        const hit = labels.find((l) => labelMatches(e, l.text));
        if (!hit) continue;
        ctx.report(rule.id, {
          message: `Page ${page.urlPath} labels ${state} licensee ${person.name} with ${describe(e)} ("${hit.text.trim()}"), which ${state} does not allow for a ${person.types.join(' or ')} licensee (${rule.id}).`,
          location: { ...pageLoc(page), ...(hit.element ? locationOf(hit.element) : {}) },
          key: `${page.urlPath}|${person.id}|${e.label}`,
          evidence: { state, person: person.id, license_types: person.types, label: e.label, match: e.match, found: hit.text.trim(), source: hit.element ? 'markup' : 'text' },
        });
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
