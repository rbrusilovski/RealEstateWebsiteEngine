// Rule registry (plan 6.1/6.6): effective rule metadata (own fields, else the file's meta for
// non-compliance domains) for every rule collected from loaded data files (C2).
import { CHECKLIST_PRODUCER } from '@website-engine/schema';

export { CHECKLIST_PRODUCER };

/**
 * Engine components that emit findings without being check plugins, plus `engine.checklist` (Phase 2
 * Step 2.4), the producer of checklist-only rules, which nothing ever reports: such rules are listed under
 * "Rules to confirm" only.
 */
export const ENGINE_PRODUCERS = Object.freeze([
  'engine.dist', 'engine.runner', 'engine.content', 'engine.intake', 'engine.brief',
  'engine.data', 'engine.suppressions', 'engine.acknowledgments', CHECKLIST_PRODUCER,
]);

/**
 * Producer cross-check for one rule (J1-3; Phase 2 Step 2.4), shared by `data validate` and every run that
 * loads engine data. A rule's `check` must be an engine producer or a registered plugin id, except a
 * later-phase rule (`deferred`), whose producer must NOT be registered yet: once that phase registers it,
 * the `deferred` key is stale and must be removed.
 * @param {{ id: string, check: string, deferred?: { phase: number } }} rule
 * @param {Set<string>} pluginIds ids of the registered check plugins
 * @returns {null | 'unregistered' | 'stale-deferred'}
 */
export function producerProblem(rule, pluginIds) {
  const registered = ENGINE_PRODUCERS.includes(rule.check) || pluginIds.has(rule.check);
  if (rule.deferred) return registered ? 'stale-deferred' : null;
  return registered ? null : 'unregistered';
}

/** Message for a stale `deferred` rule (its producer is registered now). */
export function staleDeferredMessage(rule) {
  return `rule ${rule.id} is deferred to phase ${rule.deferred.phase}, but its producer "${rule.check}" is registered now; remove its deferred key`;
}

/**
 * Why a rule that no plugin evaluates is listed under "Rules to confirm" (Step 2.4): `checklist-only`,
 * `checked from Phase N` for a later-phase rule, otherwise null (an ordinary rule).
 * @param {{ check: string, deferred?: { phase: number } }} rule
 */
export function unevaluatedReason(rule) {
  if (rule.check === CHECKLIST_PRODUCER) return 'checklist-only';
  if (rule.deferred) return `checked from Phase ${rule.deferred.phase}`;
  return null;
}

/**
 * Whether a rule is listed under "Rules to confirm" (Step 6.1): its confidence is `unverified` or
 * `secondary`, or no plugin evaluates it (checklist-only or later-phase, Step 2.4), whatever its confidence.
 * @param {{ confidence?: string, check: string, deferred?: { phase: number } }} rule
 */
export function needsConfirmation(rule) {
  return rule.confidence === 'unverified' || rule.confidence === 'secondary' || unevaluatedReason(rule) !== null;
}

/**
 * Why a rule is listed under "Rules to confirm" (Step 6.1): `checklist-only` or `checked from Phase N`
 * (Step 2.4), else its confidence (`unverified`, `secondary`).
 * @param {{ confidence?: string, check: string, deferred?: { phase: number } }} rule
 */
export function confirmReason(rule) {
  return unevaluatedReason(rule) ?? rule.confidence;
}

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
