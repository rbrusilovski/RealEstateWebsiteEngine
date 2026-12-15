// compliance.team-name (Phase 2 Step 3.2): a team name (intake `team.name`, site.yaml
// `identity.team.name`) against the team-name rule of each license state (`data/compliance/states/*.yaml`,
// rule params: required terms, banned terms, surname rule). Runs in `intake validate`, `content validate`
// and `check --site`. `checkTeamName` is the pure verdict the Step 6.5 lookup tool reuses.
import { isTodo } from '@website-engine/schema';
import { toPointer } from '../../util/pointer.js';

export const TEAM_NAME_PLUGIN_ID = 'compliance.team-name';
/** One team-name rule per supported state (rule ids are fixed: plugins declare their rules up front). */
export const TEAM_NAME_RULES = Object.freeze(['CA-TEAM-NAME', 'FL-TEAM-NAME', 'NY-TEAM-NAME', 'TX-TEAM-NAME', 'WA-TEAM-NAME']);

/** Rule params (validated at registration): terms are words or phrases, matched case-insensitively. */
function paramsSchema(z) {
  const terms = z.array(z.string().min(1)).min(1);
  return z.strictObject({
    // The name must contain at least one of these terms.
    required_any: terms.optional(),
    // ... as its last word(s) (TX: "end in team or group").
    required_at_end: z.boolean().optional(),
    // Terms the rule expressly allows but does not require (shown in messages only).
    allowed: terms.optional(),
    // The name must not contain any of these terms.
    banned: terms.optional(),
    // The name must include the surname of a team member (CA).
    surname_required: z.boolean().optional(),
  }).superRefine((p, ctx) => {
    if (p.required_at_end && !p.required_any) ctx.addIssue({ code: 'custom', path: ['required_at_end'], message: 'required_at_end needs required_any' });
    if (!p.required_any && !p.banned && !p.surname_required) ctx.addIssue({ code: 'custom', path: [], message: 'a team-name rule needs required_any, banned or surname_required' });
  });
}

/**
 * Words of a name or term: Unicode-folded, lower-cased, split on anything that is not a letter or digit
 * ("Corp." -> ["corp"], "Real Estate" -> ["real", "estate"], "Garcia-Lopez" -> ["garcia", "lopez"]).
 * @param {string} s
 * @returns {string[]}
 */
export function words(s) {
  return String(s).normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** `nameWord` matches `termWord`, allowing a plural "s" (a banned "associate" also catches "Associates"). */
const wordMatches = (nameWord, termWord) => nameWord === termWord || nameWord === `${termWord}s`;

/** Index of the first place the term's words appear consecutively in `nameWords`, or -1. */
function findTerm(nameWords, termWords) {
  if (termWords.length === 0) return -1;
  for (let i = 0; i + termWords.length <= nameWords.length; i += 1) {
    if (termWords.every((t, j) => wordMatches(nameWords[i + j], t))) return i;
  }
  return -1;
}

/** Whether `term` is the last word(s) of the name. */
function endsWithTerm(nameWords, termWords) {
  const i = nameWords.length - termWords.length;
  return termWords.length > 0 && i >= 0 && termWords.every((t, j) => wordMatches(nameWords[i + j], t));
}

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);

/**
 * Surname of a full name: the last word, after generational suffixes (Jr., III) are dropped; a hyphenated
 * surname keeps both parts. Null for an empty or TODO value.
 * @param {unknown} fullName
 * @returns {string|null}
 */
export function surnameOf(fullName) {
  if (typeof fullName !== 'string' || fullName.trim() === '' || isTodo(fullName)) return null;
  const parts = fullName.trim().split(/\s+/);
  while (parts.length > 1 && SUFFIXES.has(words(parts[parts.length - 1]).join(''))) parts.pop();
  const last = parts[parts.length - 1];
  return words(last).length > 0 ? last.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') : null;
}

const quote = (t) => `"${t}"`;
const orList = (list) => (list.length === 1 ? quote(list[0]) : `${list.slice(0, -1).map(quote).join(', ')} or ${quote(list[list.length - 1])}`);

/**
 * Problems of one name under one rule's params.
 * @param {object} params
 * @param {string} name
 * @param {string[]} surnames
 * @returns {Array<{ code: 'banned-term'|'missing-required-term'|'required-term-not-at-end'|'missing-surname', term?: string, message: string }>}
 */
export function teamNameProblems(params, name, surnames = []) {
  const p = params ?? {};
  const nameWords = words(name);
  const problems = [];
  for (const term of p.banned ?? []) {
    if (findTerm(nameWords, words(term)) !== -1) problems.push({ code: 'banned-term', term, message: `contains the banned term ${quote(term)}` });
  }
  if (p.required_any) {
    const present = p.required_any.filter((t) => findTerm(nameWords, words(t)) !== -1);
    if (present.length === 0) {
      problems.push({ code: 'missing-required-term', message: `does not include ${orList(p.required_any)}` });
    } else if (p.required_at_end && !p.required_any.some((t) => endsWithTerm(nameWords, words(t)))) {
      problems.push({ code: 'required-term-not-at-end', message: `does not end in ${orList(p.required_any)}` });
    }
  }
  if (p.surname_required) {
    const known = surnames.filter((s) => typeof s === 'string' && words(s).length > 0);
    if (!known.some((s) => findTerm(nameWords, words(s)) !== -1)) {
      problems.push({
        code: 'missing-surname',
        message: known.length > 0
          ? `does not include a team member's surname (${known.map(quote).join(', ')})`
          : 'does not include a team member\'s surname (no team member surname is known)',
      });
    }
  }
  return problems;
}

const ruleList = (rules) => (Array.isArray(rules) ? rules : typeof rules?.all === 'function' ? rules.all() : []);

/**
 * The team-name rule of a state: the rule produced by this plugin whose `applies_to.states` names it.
 * @param {string} state two-letter code
 * @param {any} rules a rule registry or an array of rules
 */
export function teamNameRuleFor(state, rules) {
  const code = String(state ?? '').toUpperCase();
  return ruleList(rules).find((r) => r.check === TEAM_NAME_PLUGIN_ID && (r.applies_to?.states ?? []).includes(code)) ?? null;
}

/**
 * Verdict for one team name in one state, citing the state's rule.
 * `ok` is true (allowed), false (not allowed: `problems` say why) or null (no team-name rule for the state;
 * the broker confirms the name).
 * @param {{ state: string, name: string, surnames?: string[], rules: any }} input
 * @returns {{ state: string, name: string, ok: boolean|null, rule: string|null, severity: string|null,
 *   problems: ReturnType<typeof teamNameProblems>, fix: string|null }}
 */
export function checkTeamName({ state, name, surnames = [], rules }) {
  const code = String(state ?? '').toUpperCase();
  const rule = teamNameRuleFor(code, rules);
  if (!rule) return { state: code, name, ok: null, rule: null, severity: null, problems: [], fix: null };
  const problems = teamNameProblems(rule.params, name, surnames);
  return { state: code, name, ok: problems.length === 0, rule: rule.id, severity: rule.severity, problems, fix: rule.fix ?? null };
}

/** The team name and team members' surnames from a validated intake (all people: an intake has no team members list). */
function fromIntake(intake) {
  const d = intake.data;
  const name = d.team?.name;
  return {
    name,
    surnames: (d.people ?? []).map((p) => surnameOf(p.full_name)).filter(Boolean),
    location: { root: 'input', file: intake.file, field: '/team/name' },
  };
}

/** The team name and members' surnames from a loaded site (`site.yaml` is authoritative after scaffolding). */
function fromSite(site) {
  const entry = site.entries.get('site')?.[0];
  const team = site.config?.identity?.team;
  if (!entry || !team) return null;
  const people = site.entries.get('people') ?? [];
  const fullName = (e) => e.data?.full_name ?? e.raw?.full_name;
  const members = people.filter((e) => team.members.includes(e.id));
  const surnames = (members.length > 0 ? members : people).map((e) => surnameOf(fullName(e))).filter(Boolean);
  const path = ['identity', 'team', 'name'];
  return {
    name: team.name,
    surnames,
    location: { root: 'site', file: entry.file, ...entry.locate(path), field: toPointer(path) },
  };
}

export const teamName = {
  id: TEAM_NAME_PLUGIN_ID,
  title: 'Team names against state team-name rules',
  tags: ['compliance', 'team-name'],
  // No required input: in `intake validate` it reads the intake, in `content validate` and `check --site`
  // the site; `check` without --site gives it neither and it reports nothing.
  inputs: [],
  commands: ['intake-validate', 'content-validate', 'check'],
  rules: [...TEAM_NAME_RULES],
  paramsSchemas: Object.fromEntries(TEAM_NAME_RULES.map((id) => [id, paramsSchema])),
  run(ctx) {
    const states = ctx.scope.states ?? [];
    if (states.length === 0) return;
    const subject = ctx.intake ? fromIntake(ctx.intake) : ctx.site?.config ? fromSite(ctx.site) : null;
    if (!subject || typeof subject.name !== 'string' || subject.name.trim() === '' || isTodo(subject.name)) return;
    for (const id of TEAM_NAME_RULES) {
      if (!ctx.applies(id)) continue;
      const rule = ctx.rules.get(id);
      const state = rule.applies_to?.states?.[0] ?? '';
      const problems = teamNameProblems(rule.params, subject.name, subject.surnames);
      if (problems.length === 0) continue;
      ctx.report(id, {
        message: `Team name "${subject.name}" does not meet the ${state} team-name rule (${id}): it ${problems.map((p) => p.message).join('; it ')}`,
        location: subject.location,
        evidence: { state, name: subject.name, problems: problems.map(({ code, term }) => (term ? { code, term } : { code })) },
      });
    }
  },
};
