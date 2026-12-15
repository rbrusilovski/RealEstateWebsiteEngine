// Rule registry (plan 6.1/6.6): effective rule metadata (own fields, else the file's meta for
// non-compliance domains) for every rule collected from loaded data files (C2).

/** Engine components that emit findings without being check plugins. */
export const ENGINE_PRODUCERS = Object.freeze([
  'engine.dist', 'engine.runner', 'engine.content', 'engine.intake', 'engine.brief',
  'engine.data', 'engine.suppressions', 'engine.acknowledgments',
]);

const INHERITED = ['confidence', 'sources', 'last_verified', 'verify_note'];

/** Effective rule: own provenance fields, else the meta's (never for compliance). */
export function effectiveRule(rule, meta, file) {
  const out = { ...rule, file, dataId: meta.id, domain: meta.domain };
  for (const k of INHERITED) {
    if (out[k] === undefined && meta.domain !== 'compliance') out[k] = meta[k];
  }
  return out;
}

/**
 * @param {Array<object>} rules effective rules (first occurrence wins on duplicate ids)
 * @returns {import('../types.js').RuleRegistry}
 */
export function createRuleRegistry(rules) {
  const byId = new Map();
  for (const r of rules) if (!byId.has(r.id)) byId.set(r.id, Object.freeze(r));
  const list = Object.freeze([...byId.values()]);
  return Object.freeze({
    get: (id) => byId.get(id),
    has: (id) => byId.has(id),
    all: () => list,
    appliesTo,
  });
}

/**
 * Whether a rule applies to a run's scope (the loaded site's, or the intake's in `intake validate`).
 * Absent `applies_to` applies everywhere, and an unknown part of the scope (no segment, no states)
 * filters nothing, so with neither a site nor an intake every rule is in scope (Phase 1 behaviour).
 * - `segments`: the scope's segment must be listed.
 * - `states`: at least one license state must be listed (`"*"` lists every state).
 * - `exclude_states` (Phase 2): the rule applies to every state except these; a scope is out of scope
 *   only when every one of its license states is excluded (a CA+TX site keeps a rule that excludes CA,
 *   because the rule still applies to its TX licence).
 * `applies_to.pages` is not a scope filter; checks use it per page (compliance-markup contract).
 * @param {{ applies_to?: { segments?: string[], states?: string[], exclude_states?: string[] } }} rule
 * @param {{ segment?: string, states?: string[] }} [ctx]
 */
export function appliesTo(rule, ctx = {}) {
  const a = rule.applies_to;
  if (!a) return true;
  if (a.segments && ctx.segment !== undefined && !a.segments.includes(ctx.segment)) return false;
  if (a.states && !a.states.includes('*') && ctx.states !== undefined) {
    if (!ctx.states.some((s) => a.states.includes(s))) return false;
  }
  if (a.exclude_states && ctx.states !== undefined && ctx.states.length > 0) {
    if (ctx.states.every((s) => a.exclude_states.includes(s))) return false;
  }
  return true;
}
