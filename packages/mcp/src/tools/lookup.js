// Lookup tools (Phase 2 Step 6.5): `compliance_requirements`, `team_name_check`, `fair_housing_lint` and
// `rule_info`. They wrap no `re-engine` command (`cliCommand: null`). Each handler only checks and maps its
// arguments, calls the matching `@website-engine/cli/api` lookup (`requirementsFor`, `checkTeamName`,
// `lintFairHousing`, `ruleInfo`) and wraps the answer; the rules, the term list and the team-name logic live
// in packages/cli and data/ (A8). The lookups take no path, read only the engine's own data and write
// nothing. Every answer starts with the broker-review line (`disclaimer`).
import {
  objectSchema, rejectUnknown, runTool, ToolArgumentError,
} from './validate.js';

const READ_ONLY = Object.freeze({ readOnlyHint: true, idempotentHint: true, openWorldHint: false });

const ANSWER_NOTE = 'Returns a JSON answer (also as structuredContent) that starts with "disclaimer": '
  + '"Compliance checklist for review by your broker of record. Not legal advice." and cites each rule with '
  + 'its id, severity, confidence and sources. Reads only the engine\'s own rule data; writes nothing.';

/** The answer as JSON text plus the same object as `structuredContent`. */
export function answerResult(body) {
  const text = JSON.stringify(body, null, 2);
  return { content: [{ type: 'text', text }], structuredContent: JSON.parse(text) };
}

/** A required string argument (the API checks what it must hold). */
function str(args, name) {
  const v = args[name];
  if (v === undefined || v === null) throw new ToolArgumentError(`missing required argument ${name}`);
  if (typeof v !== 'string') throw new ToolArgumentError(`${name} must be a string`);
  return v;
}

/** An optional string argument; `undefined` when absent. */
function optStr(args, name) {
  return args[name] === undefined || args[name] === null ? undefined : str(args, name);
}

/** An optional array of strings (may be empty); `undefined` when absent. */
function strings(args, name, { required = false } = {}) {
  const v = args[name];
  if (v === undefined || v === null) {
    if (required) throw new ToolArgumentError(`missing required argument ${name}`);
    return undefined;
  }
  if (!Array.isArray(v) || v.some((s) => typeof s !== 'string')) throw new ToolArgumentError(`${name} must be an array of strings`);
  return v;
}

/** `compliance_requirements` → `requirementsFor({ states, segment, pageKind })`. */
export const complianceRequirementsTool = {
  name: 'compliance_requirements',
  title: 'Compliance requirements for a site',
  description: 'List the compliance rules that apply to a client licensed in the given states, optionally in '
    + 'one segment and on one kind of page (rules that name no page kind apply site-wide and are always '
    + 'listed): what each requires, its severity, confidence, sources, fix, knowledge note and whether the '
    + `broker of record must confirm it. States with no supported profile are named with the manual-review warning. ${ANSWER_NOTE}`,
  inputSchema: objectSchema({
    states: {
      type: 'array',
      items: { type: 'string', minLength: 1 },
      minItems: 1,
      description: 'License states as two-letter codes (for example ["TX"]).',
    },
    segment: { type: 'string', minLength: 1, description: 'The client segment (for example solo_agent, team, brokerage).' },
    page_kind: { type: 'string', minLength: 1, description: 'A page kind (home, contact, listing, listings-index, person, neighborhood, post, legal, other).' },
  }, ['states']),
  annotations: READ_ONLY,
  cliCommand: null,
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ['states', 'segment', 'page_kind']);
    return answerResult(await api.requirementsFor({
      states: strings(args, 'states', { required: true }),
      segment: optStr(args, 'segment'),
      pageKind: optStr(args, 'page_kind'),
    }));
  }),
};

/** `team_name_check` → `checkTeamName({ state, name, surnames })`. */
export const teamNameCheckTool = {
  name: 'team_name_check',
  title: 'Check a team name against a state\'s rule',
  description: 'Whether a team name is allowed in one state, with the state\'s team-name rule: ok true '
    + '(allowed), false (problems say why, with the rule\'s fix) or null (no rule for that state: the broker '
    + `of record confirms the name). The same verdict as the engine's team-name check. ${ANSWER_NOTE}`,
  inputSchema: objectSchema({
    state: { type: 'string', minLength: 1, description: 'The license state as a two-letter code.' },
    name: { type: 'string', minLength: 1, description: 'The team name.' },
    surnames: {
      type: 'array',
      items: { type: 'string' },
      description: 'Team members\' surnames (California requires one in the team name).',
    },
  }, ['state', 'name']),
  annotations: READ_ONLY,
  cliCommand: null,
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ['state', 'name', 'surnames']);
    return answerResult(await api.checkTeamName({
      state: str(args, 'state'),
      name: str(args, 'name'),
      surnames: strings(args, 'surnames') ?? [],
    }));
  }),
};

/** `fair_housing_lint` → `lintFairHousing({ text })`. */
export const fairHousingLintTool = {
  name: 'fair_housing_lint',
  title: 'Fair-housing lint of a text',
  description: 'Flag phrases in a text that the fair-housing term list matches, each with its rule, the '
    + 'reason and property-focused alternatives (the engine\'s fair-housing check, on any text). The term '
    + `list is not exhaustive: no flag does not mean the text is compliant. ${ANSWER_NOTE}`,
  inputSchema: objectSchema({
    text: { type: 'string', description: 'The copy to lint.' },
  }, ['text']),
  annotations: READ_ONLY,
  cliCommand: null,
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ['text']);
    return answerResult(await api.lintFairHousing({ text: str(args, 'text') }));
  }),
};

/** `rule_info` → `ruleInfo({ id })`. */
export const ruleInfoTool = {
  name: 'rule_info',
  title: 'What a rule says and cites',
  description: 'One rule by id (as a finding names it): its description, severity, confidence, scope, '
    + `params, sources, verify note, fix and knowledge notes. ${ANSWER_NOTE}`,
  inputSchema: objectSchema({
    id: { type: 'string', minLength: 1, description: 'The rule id, for example CA-ALTERED-IMAGE.' },
  }, ['id']),
  annotations: READ_ONLY,
  cliCommand: null,
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ['id']);
    return answerResult(await api.ruleInfo({ id: str(args, 'id') }));
  }),
};

export const LOOKUP_TOOLS = Object.freeze([
  complianceRequirementsTool, teamNameCheckTool, fairHousingLintTool, ruleInfoTool,
]);
