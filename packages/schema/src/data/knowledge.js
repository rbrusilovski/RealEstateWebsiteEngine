// Knowledge file frontmatter (plan 5.8).
import { isoDate, nonEmpty, ruleId } from '../primitives.js';
import { CONFIDENCES } from './rule.js';

/** @param {import('zod').z} z */
export function createKnowledgeSchema(z, source) {
  return z.strictObject({
    title: nonEmpty(z),
    summary: z.string().min(1).optional(),
    sources: z.array(source).min(1, { error: 'sources must list at least one source' }),
    last_checked: isoDate(z),
    confidence: z.enum(CONFIDENCES, { error: 'confidence must be primary, secondary, unverified or engine' }),
    verify_note: nonEmpty(z, 10),
    rule_ids: z.array(ruleId(z)).optional(),
    fixture: z.boolean().optional(),
  });
}
