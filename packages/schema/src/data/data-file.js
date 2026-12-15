// Data file envelope and per-kind file schemas (plan 5.8, C2).
import { kebab, isoDate, nonEmpty, safeParseBounded } from '../primitives.js';
import { DATA_KINDS, DATA_KIND_NAMES } from './kinds.js';
import { CONFIDENCES, DOMAINS } from './rule.js';

/** @param {import('zod').z} z */
export function createMetaSchema(z, source) {
  return z.strictObject({
    id: kebab(z),
    title: nonEmpty(z),
    kind: z.enum(DATA_KIND_NAMES, { error: `meta.kind must be one of: ${DATA_KIND_NAMES.join(', ')}` }),
    domain: z.enum(DOMAINS),
    version: z.int().min(1),
    last_verified: isoDate(z),
    confidence: z.enum(CONFIDENCES, { error: 'confidence must be primary, secondary, unverified or engine' }),
    sources: z.array(source).min(1, { error: 'sources must list at least one source' }),
    verify_note: nonEmpty(z, 10),
    fixture: z.boolean().optional(),
  });
}

/**
 * Build one file schema per kind plus a dispatcher.
 * @returns {{ meta: any, byKind: Record<string, any>, dataFile: any, parseDataFile: (v: unknown) => any }}
 */
export function createDataFileSchemas(z, { source, rule }) {
  const meta = createMetaSchema(z, source);
  const byKind = Object.fromEntries(Object.entries(DATA_KINDS).map(([name, kind]) => [
    name,
    z.strictObject({ meta, rules: z.array(rule).optional(), ...kind.shape(z) }),
  ]));
  const dataFile = byKind.rules;
  function parseDataFile(value) {
    const kind = value && typeof value === 'object' ? value.meta?.kind : undefined;
    const schema = Object.hasOwn(byKind, kind ?? '') ? byKind[kind] : dataFile;
    return safeParseBounded(schema, value);
  }
  return { meta, byKind, dataFile, parseDataFile };
}
