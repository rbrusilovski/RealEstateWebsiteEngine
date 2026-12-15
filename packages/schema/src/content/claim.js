// `claims` collection (plan 5.4; N08, D03).
import { orTodo, slug, schemaVersion, fixtureFlag } from '../primitives.js';

export function createClaimSchema({ z, shared }) {
  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    kind: z.enum(['statistic', 'award', 'press', 'designation']),
    label: orTodo(z, z.string().min(1), 'a label'),
    value: z.union([z.number(), z.string().min(1)], { error: 'Expected a number or text value (or a TODO)' }),
    unit: z.string().min(1).optional(),
    source: shared.factSource,
    method_note: z.string().min(1).optional(),
    person: slug(z).optional(),
  });
}
