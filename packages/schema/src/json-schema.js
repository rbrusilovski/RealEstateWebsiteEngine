// JSON Schema export (plan 5.9). Built from the package zod and the path-string image source.
import { z as defaultZ } from 'zod';
import { createContentSchemas } from './content/index.js';
import { createIntakeSchema } from './intake.js';
import { createBriefSchema } from './brief.js';
import { createSuppressionsSchema } from './suppressions.js';
import { createDataSchemas } from './data/index.js';

export const JSON_SCHEMA_BASE = 'https://website-engine.invalid/schema/';
export const REFINEMENT_NOTE = 'Generated from the Zod schemas in @website-engine/schema. Cross-field rules (refinements) are enforced by the Zod schema and the re-engine CLI, not by this JSON Schema.';

/**
 * Convert one Zod schema to a draft 2020-12 JSON Schema with a stable `$id`.
 * @param {import('zod').ZodType} schema
 * @param {string} name file stem, e.g. "listing"
 * @param {{ z?: typeof defaultZ, title?: string }} [opts]
 */
/**
 * True when a key holding `field` must be present in the input. A key is optional only when Zod both
 * lets it be absent (`optin`) and accepts `undefined` for it. Zod's own emitter reads `optin` alone,
 * which marks a union with a preprocess branch (`orTodo(isoDate)`) optional although parsing rejects the
 * absent key (J1-5).
 * @param {import('zod').ZodType} field
 */
export function isRequiredKey(field) {
  return field._zod.optin === undefined || !field.safeParse(undefined).success;
}

/** toJSONSchema override: `required` of every object lists exactly the keys Zod requires. */
function requiredOverride({ zodSchema, jsonSchema }) {
  const def = zodSchema?._zod?.def;
  if (!def || def.type !== 'object' || !jsonSchema || jsonSchema.type !== 'object') return;
  const required = Object.keys(def.shape).filter((k) => isRequiredKey(def.shape[k]));
  if (required.length > 0) jsonSchema.required = required;
  else delete jsonSchema.required;
}

export function toJsonSchema(schema, name, { z = defaultZ, title } = {}) {
  const js = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any', target: 'draft-2020-12', override: requiredOverride });
  const { $schema, ...rest } = js;
  return {
    $schema,
    $id: `${JSON_SCHEMA_BASE}${name}.schema.json`,
    title: title ?? name,
    description: REFINEMENT_NOTE,
    ...rest,
  };
}

/**
 * Every exported schema, grouped by output location.
 * @param {{ z?: typeof defaultZ }} [deps]
 * @returns {{ content: Record<string, object>, data: Record<string, object> }}
 */
export function toJsonSchemas({ z = defaultZ } = {}) {
  const c = createContentSchemas({ z });
  const d = createDataSchemas({ z });
  const content = {
    site: c.site,
    person: c.person,
    listing: c.listing,
    claim: c.claim,
    review: c.review,
    neighborhood: c.neighborhood,
    post: c.post,
    'market-report': c.marketReport,
    intake: createIntakeSchema({ z }),
    brief: createBriefSchema({ z }),
    suppressions: createSuppressionsSchema({ z }).file,
  };
  const data = {
    'data-file': d.dataFile,
    'state-profile': d.byKind['state-profile'],
    'mls-profile': d.byKind['mls-profile'],
    'term-list': d.byKind['term-list'],
    rule: d.rule,
    source: d.source,
    'knowledge-frontmatter': d.knowledgeFrontmatter,
  };
  const conv = (m) => Object.fromEntries(Object.entries(m).map(([k, s]) => [k, toJsonSchema(s, k, { z })]));
  return { content: conv(content), data: conv(data) };
}
