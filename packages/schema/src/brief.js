// Direction brief schema: brief.yaml (plan 5.6; D06, D08, ADR-0002, ADR-0003).
import { z as defaultZ } from 'zod';
import { isoDate, kebab, cssCustomProperty, nonEmpty, schemaVersion, fixtureFlag } from './primitives.js';

export const DIRECTIONS = Object.freeze(['editorial', 'warm-local', 'modern-minimal', 'coastal', 'urban', 'heritage']);
export const SITE_JOBS = Object.freeze(['verify_referral', 'win_listings', 'capture_seller_leads', 'showcase_listings', 'neighborhood_search', 'recruit_agents']);

/** @param {{ z?: import('zod').z }} [deps] */
export function createBriefSchema({ z = defaultZ } = {}) {
  const direction = z.enum(DIRECTIONS);

  const approvedBy = z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('operator'),
      name: nonEmpty(z, 2),
      date: isoDate(z),
      note: z.string().optional(),
    }),
    z.strictObject({
      type: z.literal('agent-rubric'),
      agent: nonEmpty(z, 2),
      date: isoDate(z),
      rubric_version: z.string().min(1).optional(),
      mean_score: z.number().min(1).max(5).optional(),
      review_ref: z.string().min(1).optional(),
      note: z.string().optional(),
    }),
  ], { error: 'approved_by.type must be operator or agent-rubric (ADR-0002)' });

  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    client: z.string().min(1),
    attributes: z.array(z.strictObject({
      word: nonEmpty(z),
      not: nonEmpty(z),
      why: z.string().optional(),
    })).min(3, { error: 'A brief needs 3 to 5 attributes' }).max(5, { error: 'A brief needs 3 to 5 attributes' }),
    audience: z.strictObject({
      who: nonEmpty(z, 10),
      site_jobs: z.array(z.enum(SITE_JOBS)).min(1).max(3),
    }),
    direction: z.strictObject({ id: direction, rationale: nonEmpty(z, 20) }),
    signature_move: z.strictObject({
      description: nonEmpty(z, 20),
      source_material: nonEmpty(z, 10),
      source_ref: z.string().min(1).optional(),
    }),
    hero_recipe: kebab(z).optional(),
    tokens: z.strictObject({
      overrides: z.record(cssCustomProperty(z), z.string()).default({}),
    }).optional(),
    imagery: z.strictObject({
      existing: z.array(z.string().min(1)),
      to_shoot: z.array(z.string().min(1)),
      crop_ratios: z.array(z.string().regex(/^\d+:\d+$/, { error: 'Expected a ratio such as 4:3' })).optional(),
    }),
    not_this: z.array(z.string().min(1)).min(1),
    style_tiles: z.array(z.strictObject({ direction, notes: z.string().optional() })).max(3).optional(),
    approved_by: approvedBy.optional(),
  }).superRefine((v, ctx) => {
    const seen = new Set();
    v.attributes.forEach((a, i) => {
      const w = a.word.trim().toLowerCase();
      if (seen.has(w)) ctx.addIssue({ code: 'custom', path: ['attributes', i, 'word'], message: `Duplicate attribute word "${a.word}"` });
      seen.add(w);
    });
  });
}
