// compliance.required-links (Phase 2 Step 3.5): the links and notices a state requires on built pages, with
// their exact labels where the state fixes them: the Texas Information About Brokerage Services and Consumer
// Protection Notice homepage links, the New York Housing and Anti-Discrimination Notice and the New York
// homepage link to the supervising broker's website. Labels, placement and targets live in the rule `params`
// (`data/compliance/states/*.yaml`); the marks and heuristics it reads are `docs/contracts/compliance-markup.md`
// § Required links (helpers in `markup.js`). Label sizes and "above the fold" are later-phase rules
// (`browser.prominence`, Phase 3), not checked here.
import path from 'node:path';
import { isTodo } from '@website-engine/schema';
import { pageKind, rulePagesInclude, requiredLinks } from './markup.js';

export const REQUIRED_LINKS_PLUGIN_ID = 'compliance.required-links';
export const REQUIRED_LINK_RULES = Object.freeze(['NY-BROKER-SITE-LINK', 'NY-HOUSING-NOTICE', 'TX-CPN-LINK', 'TX-IABS-LINK']);
/** Where a required link must be: on the homepage, or on at least one page the rule covers. */
export const LINK_PLACEMENTS = Object.freeze(['home', 'site']);
/**
 * What a required link must open: `any` (an http(s) address or a file of the built site) or
 * `brokerage-website` (the host of `identity.brokerage.website` in site.yaml; no website, no requirement).
 */
export const LINK_TARGETS = Object.freeze(['any', 'brokerage-website']);

const paramsSchema = (z) => z.strictObject({
  placement: z.enum(LINK_PLACEMENTS),
  labels: z.array(z.string().min(1)).min(1).optional(),
  label_contains: z.array(z.string().min(1)).min(1).optional(),
  target: z.enum(LINK_TARGETS),
  inline: z.boolean().optional(),
});

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const known = (v) => typeof v === 'string' && v.trim() !== '' && !isTodo(v);
const stateOf = (rule) => rule.applies_to?.states?.[0] ?? '';
const quoteList = (items) => items.map((l) => `"${l}"`).join(' or ');
const ruleList = (rules) => (Array.isArray(rules) ? rules : typeof rules?.all === 'function' ? rules.all() : []);

/** Host of an absolute http(s) URL, lower-cased without a leading `www.`, or null. */
export function hostOf(url) {
  try {
    const u = new URL(String(url).trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/**
 * Whether a link target opens something: an http(s) (or protocol-relative) address, or a local path that a
 * file of the built site serves (`/x/` -> `x/index.html`; `/x` -> `x`, `x/index.html` or `x.html`).
 * @param {string|null} href
 * @param {string} urlPath the linking page's URL path
 * @param {Set<string>} files dist-relative file paths
 * @returns {null | 'target-missing' | 'target-scheme' | 'target-broken'} null when the target is fine
 */
export function targetProblem(href, urlPath, files) {
  const h = String(href ?? '').trim();
  if (h === '' || h.startsWith('#')) return 'target-missing';
  if (h.startsWith('//')) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(h);
  if (scheme) return ['http', 'https'].includes(scheme[1].toLowerCase()) && hostOf(h) ? null : 'target-scheme';
  let p = h.replace(/[?#].*$/, '');
  try { p = decodeURIComponent(p); } catch { /* keep the raw path */ }
  const base = (urlPath ?? '/').endsWith('/') ? urlPath : path.posix.dirname(urlPath);
  const abs = path.posix.normalize(p.startsWith('/') ? p : path.posix.join(base || '/', p));
  if (!abs.startsWith('/') || abs.split('/').includes('..')) return 'target-broken';
  const rel = abs.slice(1);
  const candidates = rel === '' || rel.endsWith('/') ? [`${rel}index.html`] : [rel, `${rel}/index.html`, `${rel}.html`];
  return candidates.some((c) => files.has(c)) ? null : 'target-broken';
}

const PROBLEM_TEXT = {
  label: 'its label is not one the rule accepts',
  'target-missing': 'it opens nothing (no address)',
  'target-scheme': 'its address is not a web page or file',
  'target-broken': 'it points to a file the built site does not have',
  'target-not-brokerage-website': 'it does not open the supervising broker\'s website',
};

/**
 * Judge one candidate link of a rule: the problems found (empty when it satisfies the rule).
 * @param {{ href: string|null, label: string, source: string }} link
 */
function linkProblems(link, rule, page, ctx) {
  const { labels, target, inline } = rule.params;
  const problems = [];
  if (link.source === 'markup' && labels && !labels.some((l) => norm(l) === norm(link.label))) problems.push('label');
  if (link.href === null) {
    if (!(inline && link.source === 'markup')) problems.push('target-missing');
    return problems;
  }
  if (target === 'brokerage-website') {
    if (hostOf(link.href) !== ctx.websiteHost) problems.push('target-not-brokerage-website');
  } else {
    const p = targetProblem(link.href, page.urlPath, ctx.files);
    if (p) problems.push(p);
  }
  return problems;
}

/** Candidates on a page: the rule's marks, else the visible links the params pick out. */
function candidates(page, rule, ctx) {
  const { labels, label_contains: contains, target } = rule.params;
  const found = requiredLinks(page, { rule: rule.id });
  if (found.some((l) => l.source === 'markup')) return found;
  return found.filter((l) => {
    if (labels) return labels.some((x) => norm(x) === norm(l.label));
    if (contains) return contains.some((x) => norm(l.label).includes(norm(x)));
    if (target === 'brokerage-website') return hostOf(l.href) === ctx.websiteHost;
    return false;
  });
}

const pageLoc = (page) => ({ root: 'dist', file: page.file, page: page.urlPath });

function what(rule) {
  const { labels, label_contains: contains, target } = rule.params;
  if (labels) return `a link labelled ${quoteList(labels)}`;
  if (contains) return `the ${contains[0]} (shown, or linked with a label naming it)`;
  if (target === 'brokerage-website') return 'a link to the supervising broker\'s website';
  return 'the required link';
}

function checkRule(ctx, rule, pages) {
  const state = stateOf(rule);
  const { placement } = rule.params;
  const covered = pages.filter((p) => rulePagesInclude(rule, pageKind(p)) && (placement !== 'home' || pageKind(p) === 'home'));
  const base = { state, placement, labels: rule.params.labels ?? rule.params.label_contains ?? [] };
  if (covered.length === 0) {
    ctx.report(rule.id, {
      message: placement === 'home'
        ? `No homepage was found, so ${what(rule)} could not be found on it (${rule.id}); mark the homepage with <meta name="re-page-kind" content="home"> or build index.html.`
        : `No page of the site shows ${what(rule)}, which ${state} requires (${rule.id}).`,
      location: { root: 'dist' },
      evidence: { ...base, problems: ['missing'] },
    });
    return;
  }
  const judged = covered.map((page) => ({
    page,
    links: candidates(page, rule, ctx).map((l) => ({ ...l, problems: linkProblems(l, rule, page, ctx) })),
  }));
  const okOn = (j) => j.links.some((l) => l.problems.length === 0);
  const anyOk = judged.some(okOn);
  const reportLink = (j, l, n) => ctx.report(rule.id, {
    message: `The ${l.source === 'markup' ? 'marked ' : ''}${state} required link "${l.label}"${l.href ? ` (${l.href})` : ''} on ${j.page.urlPath} does not satisfy ${rule.id}: ${l.problems.map((p) => PROBLEM_TEXT[p]).join('; ')}. ${state} requires ${what(rule)}${placement === 'home' ? ' on the homepage' : ''}.`,
    location: { ...pageLoc(j.page), line: l.line, column: l.column },
    key: `${j.page.urlPath}|${n}`,
    evidence: { ...base, page_kind: pageKind(j.page), href: l.href, label: l.label, source: l.source, problems: l.problems },
  });
  for (const j of judged) {
    const pageOk = placement === 'home' ? okOn(j) : anyOk;
    j.links.forEach((l, n) => {
      if (l.problems.length === 0) return;
      if (l.source === 'markup' || !pageOk) reportLink(j, l, n);
    });
  }
  if (placement === 'home') {
    for (const j of judged) {
      if (j.links.length > 0) continue;
      ctx.report(rule.id, {
        message: `The homepage ${j.page.urlPath} does not show ${what(rule)}, which ${state} requires on the homepage (${rule.id}).`,
        location: pageLoc(j.page),
        evidence: { ...base, page_kind: pageKind(j.page), problems: ['missing'] },
      });
    }
  } else if (judged.every((j) => j.links.length === 0)) {
    ctx.report(rule.id, {
      message: `No page of the site shows ${what(rule)}, which ${state} requires on the website (${rule.id}).`,
      location: { root: 'dist' },
      evidence: { ...base, problems: ['missing'] },
    });
  }
}

/**
 * The required-link rules that apply to a set of states (for the Step 6.5 lookup tool): rule id, state,
 * page kinds and params (placement, labels, target).
 * @param {string[]} states two-letter codes
 * @param {any} rules a rule registry or an array of rules
 */
export function requiredLinkRequirements(states, rules) {
  const codes = new Set((states ?? []).map((s) => String(s).toUpperCase()));
  return ruleList(rules)
    .filter((r) => r.check === REQUIRED_LINKS_PLUGIN_ID && (r.applies_to?.states ?? []).some((s) => codes.has(s)))
    .map((r) => ({ rule: r.id, state: stateOf(r), severity: r.severity, pages: r.applies_to?.pages ?? ['all'], params: r.params ?? {} }))
    .sort((a, b) => a.rule.localeCompare(b.rule));
}

export const requiredLinksPlugin = {
  id: REQUIRED_LINKS_PLUGIN_ID,
  title: 'Required links and notices on built pages',
  tags: ['compliance', 'required-links'],
  inputs: ['dist', 'site'],
  commands: ['check'],
  rules: [...REQUIRED_LINK_RULES],
  paramsSchemas: Object.fromEntries(REQUIRED_LINK_RULES.map((id) => [id, paramsSchema])),
  run(ctx) {
    if ((ctx.scope.states ?? []).length === 0 || !ctx.site?.config) return;
    const website = ctx.site.config.identity?.brokerage?.website;
    const local = {
      files: new Set(ctx.dist.files.map((f) => f.file.split(path.sep).join('/'))),
      websiteHost: known(website) ? hostOf(website) : null,
    };
    for (const id of REQUIRED_LINK_RULES) {
      if (!ctx.applies(id)) continue;
      const rule = ctx.rules.get(id);
      if (rule.params.target === 'brokerage-website' && !local.websiteHost) continue;
      checkRule({ report: ctx.report.bind(ctx), ...local }, rule, ctx.dist.pages);
    }
  },
};
