// Suppressions file schema: suppressions.yaml (plan 5.7; D05).
import { z as defaultZ } from 'zod';
import { isoDate, ruleId, nonEmpty, schemaVersion, fixtureFlag } from './primitives.js';

/** Path into brief.yaml: key(.key|[n])* */
export const BRIEF_REF_RE = /^[a-z_][a-z0-9_]*(\.[a-z_][a-z0-9_]*|\[\d+\])*$/;
const PLACEHOLDER_RE = /^\s*(?:todo|tbd|n\/a|none)\b/i;

/**
 * @param {{ z?: import('zod').z }} [deps]
 * @returns {{ file: import('zod').ZodType, entry: import('zod').ZodType }}
 */
export function createSuppressionsSchema({ z = defaultZ } = {}) {
  const file = z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    suppressions: z.array(z.record(z.string(), z.unknown()), { error: 'suppressions must be a list of entries' }),
  });

  const target = z.strictObject({
    finding: z.string().min(1).max(128).optional(),
    page: z.string().min(1).max(256).optional(),
    file: z.string().min(1).max(256).optional(),
    selector: z.string().min(1).max(256).optional(),
  }).refine((t) => Object.values(t).some((v) => v !== undefined), { error: 'target needs at least one of finding, page, file, selector' });

  const entry = z.strictObject({
    rule: ruleId(z),
    target,
    justification: nonEmpty(z, 40).refine((s) => !PLACEHOLDER_RE.test(s), {
      error: 'justification must explain the decision, not a placeholder (TODO, TBD, N/A, none)',
    }),
    brief_ref: z.string().regex(BRIEF_REF_RE, { error: 'brief_ref must be a path into brief.yaml such as signature_move or attributes[0].word' }),
    added_by: nonEmpty(z, 2),
    date: isoDate(z),
    expires: isoDate(z).optional(),
  });

  return { file, entry };
}
