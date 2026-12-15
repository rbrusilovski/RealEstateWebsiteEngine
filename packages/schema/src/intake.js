// Intake questionnaire schema: intake.yaml (plan 5.5). Phase 1 `intake validate` is schema only.
import { z as defaultZ } from 'zod';
import { createSharedSchemas } from './content/shared.js';
import {
  orTodo, httpsUrl, phone, email, slug, stateCode, schemaVersion, fixtureFlag, segment,
} from './primitives.js';

export const RAW_MATERIAL_KEYS = Object.freeze(['interview', 'headshots', 'reviews', 'closed_deals', 'statistics', 'neighborhoods', 'photos']);

/** @param {{ z?: import('zod').z }} [deps] */
export function createIntakeSchema({ z = defaultZ } = {}) {
  const shared = createSharedSchemas(z);
  const B = (label) => orTodo(z, z.boolean(), label);
  const status = z.enum(['collected', 'requested', 'not_applicable']);

  const person = z.strictObject({
    id: slug(z),
    full_name: orTodo(z, z.string().min(1), 'the full licensed name'),
    display_name: z.string().min(1).optional(),
    is_licensed: z.boolean(),
    licenses: z.array(shared.license).default([]),
    role_title: z.string().min(1).optional(),
    contact: z.strictObject({
      phone: orTodo(z, phone(z), 'a phone number').optional(),
      email: orTodo(z, email(z), 'an e-mail address').optional(),
    }).optional(),
  });

  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    segment: segment(z),
    display_name: orTodo(z, z.string().min(1), 'a display name'),
    brokerage: shared.brokerage,
    team: z.strictObject({
      name: orTodo(z, z.string().min(1), 'a team name'),
      registered: B('a boolean'),
      registration_id: z.string().min(1).optional(),
    }).optional(),
    people: z.array(person).min(1),
    license_states: z.array(stateCode(z)).min(1),
    is_realtor_member: B('a boolean'),
    mls: z.strictObject({
      names: z.array(orTodo(z, z.string().min(1), 'an MLS name')),
      idx_vendor: orTodo(z, z.string().min(1), 'an IDX vendor name').optional(),
      display_rules_received: z.boolean().default(false),
      profile: shared.mlsProfile.optional(),
    }),
    listing_mode: z.enum(['none', 'manual', 'idx_vendor']),
    texts_leads: B('a boolean'),
    ccpa: z.strictObject({
      meets_thresholds: B('a boolean'),
      sells_or_shares_personal_info: B('a boolean'),
    }),
    markets: z.array(shared.market).min(1),
    contact: shared.contact,
    site_url: httpsUrl(z).optional(),
    raw_material: z.strictObject(Object.fromEntries(RAW_MATERIAL_KEYS.map((k) => [k, status]))),
    acknowledgments: z.array(shared.acknowledgment).default([]),
    operator: z.strictObject({ name: z.string().min(1) }).optional(),
    notes: z.string().optional(),
  }).superRefine((v, ctx) => {
    if (v.segment === 'team' && !v.team) {
      ctx.addIssue({ code: 'custom', path: ['team'], message: 'team is required when segment is team' });
    }
    const ids = new Set();
    v.people.forEach((p, i) => {
      if (ids.has(p.id)) ctx.addIssue({ code: 'custom', path: ['people', i, 'id'], message: `Duplicate person id ${p.id}` });
      ids.add(p.id);
      if (p.is_licensed && p.licenses.length < 1) {
        ctx.addIssue({ code: 'custom', path: ['people', i, 'licenses'], message: 'A licensed person needs at least one license' });
      }
    });
  });
}
