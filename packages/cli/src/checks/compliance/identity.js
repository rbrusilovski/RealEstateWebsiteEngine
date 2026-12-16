// compliance.identity (Phase 2 Step 3.4): the brokerage identity each supported state requires on built
// pages (every page, the homepage, or next to every contact point), California license numbers of each
// named licensee, and California team advertising naming a licensed member; plus the site content those
// rules depend on (people's California license numbers, a licensed team member). Rules and their
// placement live in `data/compliance/states/*.yaml` (rule `params`, `applies_to.pages`); the marks and
// heuristics it reads are `docs/contracts/compliance-markup.md` (helpers in `markup.js`). The scope of a contact
// point comes only from its contact area (`data-re-contact-area` or an identity line; Stage 7 Step 7.6, D-017);
// outside every contact area the two readings of § Scope marks decide (D-018). Prominence and size rules are
// later-phase rules (`browser.prominence`, Phase 3), not checked here.
import { isTodo } from '@website-engine/schema';
import { toPointer } from '../../util/pointer.js';
import {
  pageKind, rulePagesInclude, contactPoints, identityLines, marked, visibleText, locationOf, markScope, sameRun,
  scopeVerdict,
} from './markup.js';

export const IDENTITY_PLUGIN_ID = 'compliance.identity';
/** Rules that require identity elements at a placement (params `placement`, `elements`). */
export const IDENTITY_PRESENCE_RULES = Object.freeze(['CA-IDENTITY', 'FL-IDENTITY', 'NY-IDENTITY', 'TX-IDENTITY', 'WA-IDENTITY']);
/** Rules that require the license number of each named licensee of the rule's state (params `digits`). */
export const LICENSE_NUMBER_RULES = Object.freeze(['CA-LICENSE-NUMBER']);
/** Rules that require a page showing the team name to name a licensed member with their number. */
export const TEAM_LICENSE_RULES = Object.freeze(['CA-TEAM-LICENSE']);
export const IDENTITY_RULES = Object.freeze([...IDENTITY_PRESENCE_RULES, ...LICENSE_NUMBER_RULES, ...TEAM_LICENSE_RULES].sort());

/** Confirm twin of each scope-dependent blocker (D-019), keyed by the base rule: declared in `rules` only, with no
 * paramsSchemas entry (a twin has no params; the producer reads the base rule's) and outside the rule lists `run`
 * loops over. */
export const IDENTITY_TWINS = Object.freeze({ 'FL-IDENTITY': 'FL-IDENTITY-UNMARKED' });

/** Where a presence rule looks: every page its `applies_to.pages` covers, the homepage, or each contact point. */
export const PLACEMENTS = Object.freeze(['every-page', 'home', 'contact-points']);
/**
 * Identity elements a presence rule can require:
 * `brokerage` (the licensed name or a registered assumed name), `licensee` (a licensed person's full name),
 * `licensee-or-team` (that or the team name), `broker-contact` (the brokerage's phone or street address).
 */
export const IDENTITY_ELEMENTS = Object.freeze(['brokerage', 'licensee', 'licensee-or-team', 'broker-contact']);

const presenceParams = (z) => z.strictObject({
  placement: z.enum(PLACEMENTS),
  elements: z.array(z.enum(IDENTITY_ELEMENTS)).min(1),
});
const digits = (z) => z.number().int().min(4).max(16);
const licenseNumberParams = (z) => z.strictObject({ digits: digits(z) });
const teamLicenseParams = (z) => z.strictObject({ digits: digits(z), min_members: z.number().int().min(1) });

const ELEMENT_LABEL = {
  brokerage: 'the brokerage\'s licensed name',
  licensee: 'a licensee\'s name',
  'licensee-or-team': 'a licensee\'s or the team\'s name',
  'broker-contact': 'the brokerage\'s address or phone number',
};

const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const known = (v) => typeof v === 'string' && v.trim() !== '' && !isTodo(v);
const digitsOf = (s) => String(s ?? '').replace(/\D+/g, '');
/** Runs of digits in a text ("DRE #01999101" -> ["01999101"]). */
const digitRuns = (s) => String(s ?? '').match(/\d+/g) ?? [];
/** Phone-like digit groups in a text, digits only ("(409) 555-0100" -> "4095550100"). */
const phoneRuns = (s) => (String(s ?? '').match(/\+?\d[\d\s().-]{5,}\d/g) ?? []).map(digitsOf);
const last10 = (d) => d.slice(-10);

/**
 * Ways a US phone number is commonly written, for the unmarked-page heuristic (case and white space
 * are ignored there, punctuation is not).
 * @param {string} phone as written in site.yaml
 */
export function phoneVariants(phone) {
  const out = new Set([phone]);
  const d = last10(digitsOf(phone));
  if (d.length === 10) {
    const [a, b, c] = [d.slice(0, 3), d.slice(3, 6), d.slice(6)];
    for (const v of [`(${a}) ${b}-${c}`, `(${a})${b}-${c}`, `${a}-${b}-${c}`, `${a}.${b}.${c}`, `${a} ${b} ${c}`, `${a} ${b}-${c}`]) {
      out.add(v);
      out.add(`+1 ${v}`);
      out.add(`1-${v}`);
    }
    out.add(`+1-${a}-${b}-${c}`);
  }
  return [...out];
}

const ruleList = (rules) => (Array.isArray(rules) ? rules : typeof rules?.all === 'function' ? rules.all() : []);

/**
 * The identity facts a site's pages are checked against: brokerage names, the brokerage's phone and
 * street, the team, and the people (licensed name, licenses) from `site.yaml` and `content/people/`.
 * TODO values are left out (`CONTENT-TODO` reports them).
 * @param {any} site loaded SiteModel
 */
export function identityFacts(site) {
  const config = site?.config;
  if (!config) return null;
  const b = config.identity?.brokerage ?? {};
  const team = config.identity?.team ?? null;
  const people = (site.entries.get('people') ?? []).map((e) => {
    const d = e.data ?? e.raw ?? {};
    return {
      id: e.id,
      entry: e,
      name: known(d.full_name) ? d.full_name.trim() : null,
      licensed: d.is_licensed === true,
      licenses: Array.isArray(d.licenses) ? d.licenses : [],
    };
  });
  return {
    brokerage: [b.licensed_name, ...(b.assumed_names ?? [])].filter(known),
    phone: known(b.phone) ? b.phone : null,
    street: known(b.address?.street) ? b.address.street : null,
    team: team && known(team.name) ? { name: team.name.trim(), members: team.members ?? [] } : null,
    people,
    siteEntry: site.entries.get('site')?.[0] ?? null,
  };
}

/** A person's licenses in one state, with their index in the people file. */
const licensesIn = (person, state) => person.licenses.map((l, i) => ({ ...l, index: i })).filter((l) => l?.state === state);

/** Expected texts per identity part for the unmarked-page heuristic (`identityLines`). */
function expectedParts(facts) {
  return {
    brokerage: facts.brokerage,
    licensee: facts.people.filter((p) => p.licensed && p.name).map((p) => p.name),
    team: facts.team ? [facts.team.name] : [],
    'broker-phone': facts.phone ? phoneVariants(facts.phone) : [],
    'broker-address': facts.street ? [facts.street] : [],
  };
}

/** Whether a marked part's text names one of the expected values (any non-empty text when none is known). */
function partMatches(name, text, facts) {
  const t = norm(text);
  if (t === '') return false;
  const any = (values) => values.length === 0 || values.some((v) => t.includes(norm(v)));
  switch (name) {
    case 'brokerage': return any(facts.brokerage);
    case 'licensee': return any(facts.people.filter((p) => p.licensed && p.name).map((p) => p.name));
    case 'team': return any(facts.team ? [facts.team.name] : []);
    case 'broker-phone': {
      const runs = phoneRuns(text);
      return facts.phone ? runs.some((r) => r.length >= 10 && last10(r) === last10(digitsOf(facts.phone))) : runs.length > 0;
    }
    case 'broker-address': return any(facts.street ? [facts.street] : []);
    default: return true;
  }
}

/**
 * The identity parts found on a page: with any `data-re-identity` mark, the marked parts whose text names
 * the expected value; otherwise the heuristic parts (`identityLines` with the site's values).
 * @returns {{ marked: boolean, parts: Record<string, any[]> }} part name -> elements
 */
export function pageIdentity(page, facts) {
  const isMarked = marked(page, 'identity').length > 0;
  const lines = identityLines(page, isMarked ? {} : expectedParts(facts));
  const parts = {};
  for (const line of lines) {
    for (const [name, list] of Object.entries(line.parts)) {
      for (const p of list) {
        if (isMarked && !partMatches(name, p.text, facts)) continue;
        (parts[name] ??= []).push(p.element);
      }
    }
  }
  return { marked: isMarked, parts };
}

const ELEMENT_PARTS = {
  brokerage: ['brokerage'],
  licensee: ['licensee'],
  'licensee-or-team': ['licensee', 'team'],
  'broker-contact': ['broker-phone', 'broker-address'],
};

/** Elements found for one required identity element. */
const elementsFor = (ident, element) => ELEMENT_PARTS[element].flatMap((p) => ident.parts[p] ?? []);

/** People of `state` (licensed there) named in a page's visible text or in a marked licensee part. */
function namedLicensees(page, people, state, text) {
  const t = norm(text);
  const marks = marked(page, 'identity', 'licensee').map((el) => norm(visibleText(el)));
  return people.filter((p) => p.name && licensesIn(p, state).length > 0
    && (t.includes(norm(p.name)) || marks.some((m) => m.includes(norm(p.name)))));
}

/**
 * Whether a page shows a licensee's license number: a marked `license-number` part (marked pages) or a run
 * of digits in the visible text (unmarked pages) equal to the expected number, or of `digits` length when
 * the number is unknown or not all digits.
 */
function showsNumber(page, ident, text, expected, nDigits) {
  const wanted = expected && /^\d+$/.test(expected) ? expected : null;
  const runs = ident.marked
    ? marked(page, 'identity', 'license-number').flatMap((el) => digitRuns(visibleText(el)))
    : digitRuns(text);
  return runs.some((r) => (wanted ? r === wanted : r.length === nDigits));
}

const pageLoc = (page) => ({ root: 'dist', file: page.file, page: page.urlPath });
const stateOf = (rule) => rule.applies_to?.states?.[0] ?? '';
const list = (items) => items.join(', ');

/** Presence rules: every-page and home placements. */
function checkPresence(ctx, rule, pages, facts, idents) {
  const { placement, elements } = rule.params;
  const state = stateOf(rule);
  if (placement === 'contact-points') return checkContactPoints(ctx, rule, pages, facts, idents);
  const covered = pages.filter((p) => rulePagesInclude(rule, pageKind(p)) && (placement !== 'home' || pageKind(p) === 'home'));
  if (placement === 'home' && covered.length === 0) {
    ctx.report(rule.id, {
      message: `No homepage was found, so the ${state} identity (${list(elements.map((e) => ELEMENT_LABEL[e]))}) could not be found on it (${rule.id}); mark the homepage with <meta name="re-page-kind" content="home"> or build index.html.`,
      location: { root: 'dist' },
      evidence: { state, placement, missing: [...elements] },
    });
    return;
  }
  for (const page of covered) {
    const ident = idents(page);
    const missing = elements.filter((e) => elementsFor(ident, e).length === 0);
    if (missing.length === 0) continue;
    ctx.report(rule.id, {
      message: `Page ${page.urlPath} (${pageKind(page)}) does not show ${list(missing.map((e) => ELEMENT_LABEL[e]))}, which ${state} requires ${placement === 'home' ? 'on the homepage' : 'on every page'} (${rule.id})${ident.marked ? '; the page marks identity, so only marked parts count' : ''}.`,
      location: pageLoc(page),
      evidence: { state, placement, page_kind: pageKind(page), missing, marked: ident.marked, expected: { brokerage: facts.brokerage } },
    });
  }
}

/** Whether `node` is `ancestor` or lies inside it. */
function within(ancestor, node) {
  for (let n = node; n; n = n.parentNode) if (n === ancestor) return true;
  return false;
}

/**
 * The contact scopes around a contact point (contract § Identity line, "Next to each contact point"): each
 * enclosing contact scope from the innermost (`markScope(node, 'contact-area')`, an identity line or a
 * `data-re-contact-area`) outwards, up to and including the innermost `data-re-contact-area`. Empty when the
 * point is in no contact area. With no `data-re-contact-area` around it, every enclosing identity line counts.
 * @param {any} node a parse5 node
 * @returns {any[]}
 */
function contactScopes(node) {
  const scopes = [];
  for (let area = markScope(node, 'contact-area'); area; area = markScope(area.parentNode, 'contact-area')) {
    scopes.push(area);
    if (area.attrs?.some((a) => a.name === 'data-re-contact-area')) break;
  }
  return scopes;
}

/**
 * Presence rules with the contact-points placement (contract § Identity line, "Next to each contact point").
 * A contact point inside a contact area is judged by its contact scopes alone (`contactScopes`: the innermost
 * identity line up to and including the innermost `data-re-contact-area`): each required element must lie inside
 * one of them, else the rule (`evidence.reading: 'marked'`). A contact point in no
 * contact area is a missing requirement judged with the two readings: narrow, the element shares the contact
 * point's run (`sameRun`); wide, the element is anywhere on the page; `scopeVerdict` gives the rule when the page
 * lacks an element and the rule's `-UNMARKED` twin when an element is only elsewhere (A29).
 */
function checkContactPoints(ctx, rule, pages, facts, idents) {
  const { elements } = rule.params;
  const state = stateOf(rule);
  const twin = IDENTITY_TWINS[rule.id] ?? rule.id;
  for (const page of pages) {
    if (!rulePagesInclude(rule, pageKind(page))) continue;
    const points = contactPoints(page);
    if (points.length === 0) continue;
    const ident = idents(page);
    const seen = new Map();
    for (const cp of points) {
      const base = `${cp.kind}|${cp.value}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      const labels = (missing) => list(missing.map((e) => ELEMENT_LABEL[e]));
      const common = {
        location: { ...pageLoc(page), ...locationOf(cp.element) },
        key: `${base}|${n}`,
      };
      const evidence = (missing, extra) => ({
        state, placement: 'contact-points', contact: { kind: cp.kind, value: cp.value, source: cp.source }, missing, marked: ident.marked, ...extra,
      });
      const scopes = contactScopes(cp.element);
      if (scopes.length > 0) {
        const missing = elements.filter((e) => !elementsFor(ident, e).some((el) => scopes.some((area) => within(area, el))));
        if (missing.length === 0) continue;
        ctx.report(rule.id, {
          ...common,
          message: `The ${cp.kind} contact point "${cp.value}" on ${page.urlPath} sits in a contact area that does not hold ${labels(missing)}, which ${state} requires next to every point of contact (${rule.id}); put it inside the same data-re-contact-area or identity line.`,
          evidence: evidence(missing, { reading: 'marked' }),
        });
        continue;
      }
      const narrow = elements.filter((e) => !elementsFor(ident, e).some((el) => sameRun(el, cp.element)));
      const wide = elements.filter((e) => elementsFor(ident, e).length === 0);
      const verdict = scopeVerdict({ strict: narrow.length > 0, lenient: wide.length > 0 });
      if (verdict === 'pass') continue;
      const readings = { reading: 'unmarked', narrow: narrow.length > 0 ? { missing: narrow } : {}, wide: wide.length > 0 ? { missing: wide } : {} };
      if (verdict === 'rule') {
        ctx.report(rule.id, {
          ...common,
          message: `The ${cp.kind} contact point "${cp.value}" on ${page.urlPath} does not have ${labels(narrow)} in the same block, and the page does not show ${labels(wide)} anywhere, which ${state} requires next to every point of contact (${rule.id}).`,
          evidence: evidence(narrow, readings),
        });
        continue;
      }
      ctx.report(twin, {
        ...common,
        message: `The ${cp.kind} contact point "${cp.value}" on ${page.urlPath} does not have ${labels(narrow)} in the same block; the page shows it elsewhere, and with no data-re-contact-area mark around the contact point the engine cannot tell whether it is next to it, which ${state} requires next to every point of contact (${twin}). Put the contact point and the identity in one data-re-contact-area as the template does, or have the broker of record confirm the placement.`,
        evidence: evidence(narrow, readings),
      });
    }
  }
}

/** License number of each named licensee of the rule's state, on each page that names them. */
function checkLicenseNumbers(ctx, rule, pages, facts, idents) {
  const state = stateOf(rule);
  const nDigits = rule.params.digits;
  for (const page of pages) {
    if (!rulePagesInclude(rule, pageKind(page))) continue;
    const text = visibleText(page);
    const named = namedLicensees(page, facts.people, state, text);
    if (named.length === 0) continue;
    const ident = idents(page);
    for (const person of named) {
      const numbers = licensesIn(person, state).map((l) => l.number).filter(known);
      const ok = numbers.length > 0
        ? numbers.some((n) => showsNumber(page, ident, text, n.trim(), nDigits))
        : showsNumber(page, ident, text, null, nDigits);
      if (ok) continue;
      ctx.report(rule.id, {
        message: `Page ${page.urlPath} names ${state} licensee ${person.name} but does not show their ${nDigits}-digit license number${numbers.length > 0 ? ` (${numbers.join(' or ')})` : ''} (${rule.id})${ident.marked ? '; the page marks identity, so only a marked license-number part counts' : ''}.`,
        location: pageLoc(page),
        key: person.id,
        evidence: { state, person: person.id, name: person.name, license_numbers: numbers, marked: ident.marked },
      });
    }
  }
}

/** Pages showing the team name name at least one team member licensed in the rule's state (their number is CA-LICENSE-NUMBER's). */
function checkTeamLicense(ctx, rule, pages, facts, idents) {
  if (!facts.team) return;
  const state = stateOf(rule);
  const members = facts.people.filter((p) => facts.team.members.includes(p.id));
  for (const page of pages) {
    if (!rulePagesInclude(rule, pageKind(page))) continue;
    const text = visibleText(page);
    const ident = idents(page);
    const showsTeam = norm(text).includes(norm(facts.team.name)) || (ident.parts.team ?? []).length > 0;
    if (!showsTeam) continue;
    const named = namedLicensees(page, members, state, text);
    if (named.length >= rule.params.min_members) continue;
    ctx.report(rule.id, {
      message: `Page ${page.urlPath} shows the team name "${facts.team.name}" but names no team member licensed in ${state}; ${state} team advertising shows the name and license number of at least ${rule.params.min_members} member (${rule.id}).`,
      location: pageLoc(page),
      evidence: { state, team: facts.team.name, members: members.map((m) => m.id) },
    });
  }
}

/** Site content the rules depend on: license numbers of the state's licensees, and a licensed team member. */
function checkSiteContent(ctx, facts) {
  for (const id of LICENSE_NUMBER_RULES) {
    if (!ctx.applies(id)) continue;
    const rule = ctx.rules.get(id);
    const state = stateOf(rule);
    const re = new RegExp(`^\\d{${rule.params.digits}}$`);
    for (const person of facts.people) {
      for (const lic of licensesIn(person, state)) {
        if (!known(lic.number) || re.test(lic.number.trim())) continue;
        const path = ['licenses', lic.index, 'number'];
        ctx.report(id, {
          message: `${person.name ?? person.id}'s ${state} license number "${lic.number}" is not ${rule.params.digits} digits (${id}).`,
          location: { root: 'site', file: person.entry.file, ...person.entry.locate(path), field: toPointer(path) },
          evidence: { state, person: person.id, number: lic.number },
        });
      }
    }
  }
  if (!facts.team || !facts.siteEntry) return;
  for (const id of TEAM_LICENSE_RULES) {
    if (!ctx.applies(id)) continue;
    const state = stateOf(ctx.rules.get(id));
    const members = facts.people.filter((p) => facts.team.members.includes(p.id));
    if (members.some((m) => licensesIn(m, state).some((l) => known(l.number)))) continue;
    const path = ['identity', 'team', 'members'];
    ctx.report(id, {
      message: `No member of the team "${facts.team.name}" has a ${state} license number in their people file, so no page can name a licensed member with their number (${id}).`,
      location: { root: 'site', file: facts.siteEntry.file, ...facts.siteEntry.locate(path), field: toPointer(path) },
      evidence: { state, team: facts.team.name, members: [...facts.team.members] },
    });
  }
}

/**
 * The identity rules that apply to a set of states (for the Step 6.5 lookup tool): rule id, state,
 * placement, elements and page kinds.
 * @param {string[]} states two-letter codes
 * @param {any} rules a rule registry or an array of rules
 */
export function identityRequirements(states, rules) {
  const codes = new Set((states ?? []).map((s) => String(s).toUpperCase()));
  return ruleList(rules)
    .filter((r) => r.check === IDENTITY_PLUGIN_ID && (r.applies_to?.states ?? []).some((s) => codes.has(s)))
    .map((r) => ({ rule: r.id, state: stateOf(r), severity: r.severity, pages: r.applies_to?.pages ?? ['all'], params: r.params ?? {} }))
    .sort((a, b) => a.rule.localeCompare(b.rule));
}

export const identity = {
  id: IDENTITY_PLUGIN_ID,
  title: 'Brokerage identity and license numbers on built pages',
  tags: ['compliance', 'identity'],
  inputs: ['dist', 'site'],
  commands: ['check'],
  rules: [...IDENTITY_RULES, ...Object.values(IDENTITY_TWINS)],
  paramsSchemas: {
    ...Object.fromEntries(IDENTITY_PRESENCE_RULES.map((id) => [id, presenceParams])),
    ...Object.fromEntries(LICENSE_NUMBER_RULES.map((id) => [id, licenseNumberParams])),
    ...Object.fromEntries(TEAM_LICENSE_RULES.map((id) => [id, teamLicenseParams])),
  },
  run(ctx) {
    if ((ctx.scope.states ?? []).length === 0) return;
    const facts = identityFacts(ctx.site);
    if (!facts) return;
    const pages = ctx.dist.pages;
    const cache = new Map();
    const idents = (page) => {
      if (!cache.has(page)) cache.set(page, pageIdentity(page, facts));
      return cache.get(page);
    };
    checkSiteContent(ctx, facts);
    for (const id of IDENTITY_RULES) {
      if (!ctx.applies(id)) continue;
      const rule = ctx.rules.get(id);
      if (IDENTITY_PRESENCE_RULES.includes(id)) checkPresence(ctx, rule, pages, facts, idents);
      else if (LICENSE_NUMBER_RULES.includes(id)) checkLicenseNumbers(ctx, rule, pages, facts, idents);
      else checkTeamLicense(ctx, rule, pages, facts, idents);
    }
  },
};
