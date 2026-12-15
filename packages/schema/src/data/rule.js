// One rule (plan 5.8).
import { ruleId, checkId, isoDate, nonEmpty, stateCode, segment } from '../primitives.js';
import { createSourceSchema, REF_RE } from './source.js';

export const RULE_CATEGORIES = Object.freeze(['compliance', 'quality', 'seo', 'a11y', 'content', 'data', 'engine']);
export const SEVERITIES = Object.freeze(['blocker', 'confirm', 'warn', 'info']);
export const CONFIDENCES = Object.freeze(['primary', 'secondary', 'unverified', 'engine']);
export const DOMAINS = Object.freeze(['engine', 'compliance', 'quality']);
// Page kinds for `applies_to.pages` (Phase 2 Step 2.3; docs/contracts/compliance-markup.md § Page kinds).
// `all` is the wildcard; every other value is a kind `pageKind(page)` can return.
export const PAGE_KINDS = Object.freeze(['all', 'home', 'contact', 'listing', 'listings-index', 'person', 'neighborhood', 'post', 'legal', 'other']);

/** @param {import('zod').z} z */
export function createRuleSchema(z, source = createSourceSchema(z)) {
  return z.strictObject({
    id: ruleId(z),
    title: z.string().min(1).optional(),
    description: nonEmpty(z, 10),
    category: z.enum(RULE_CATEGORIES),
    check: checkId(z),
    applies_to: z.strictObject({
      segments: z.array(segment(z)).optional(),
      states: z.array(z.union([stateCode(z), z.literal('*')], { error: 'Expected a state code or "*"' })).optional(),
      // Phase 2 Step 2.2: every state except these (a site is out of scope only when all its license
      // states are excluded). May not name a state that `states` names.
      exclude_states: z.array(stateCode(z)).min(1).optional(),
      pages: z.array(z.enum(PAGE_KINDS)).optional(),
    }).superRefine((a, ctx) => {
      if (!a.exclude_states || !a.states) return;
      a.exclude_states.forEach((s, i) => {
        if (a.states.includes(s)) {
          ctx.addIssue({ code: 'custom', path: ['exclude_states', i], message: `State ${s} is listed in both states and exclude_states` });
        }
      });
    }).optional(),
    params: z.record(z.string(), z.unknown()).optional(),
    severity: z.enum(SEVERITIES),
    confidence: z.enum(CONFIDENCES, { error: 'confidence must be primary, secondary, unverified or engine' }).optional(),
    sources: z.array(source).min(1, { error: 'sources must list at least one source' }).optional(),
    last_verified: isoDate(z).optional(),
    verify_note: nonEmpty(z, 10).optional(),
    non_suppressible: z.boolean().default(false),
    fix: z.string().min(1).optional(),
    knowledge: z.array(z.string().regex(REF_RE, { error: 'knowledge paths must be relative POSIX paths inside the engine' })).optional(),
  });
}
