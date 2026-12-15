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
 * Whether a rule applies to a site context. Absent `applies_to` applies everywhere.
 * @param {{ applies_to?: { segments?: string[], states?: string[] } }} rule
 * @param {{ segment?: string, states?: string[] }} [ctx]
 */
export function appliesTo(rule, ctx = {}) {
  const a = rule.applies_to;
  if (!a) return true;
  if (a.segments && ctx.segment !== undefined && !a.segments.includes(ctx.segment)) return false;
  if (a.states && !a.states.includes('*') && ctx.states !== undefined) {
    if (!ctx.states.some((s) => a.states.includes(s))) return false;
  }
  return true;
}
