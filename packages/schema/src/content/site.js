// `site` collection: content/site/site.yaml (plan 5.4, C11).
import {
  orTodo, httpsUrl, phone, stateCode, slug, schemaVersion, fixtureFlag, segment, profilePlatform,
} from '../primitives.js';

const LOCALE_RE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
export const AD_PIXELS_MESSAGE = 'Ad pixels are not allowed in v1 (N46)';

export function createSiteSchema({ z, shared, imageSchemas }) {
  const analytics = z.strictObject({
    provider: z.enum(['none', 'web-vitals']).default('none'),
    endpoint: httpsUrl(z).optional(),
    ad_pixels: z.literal(false, { error: AD_PIXELS_MESSAGE }).optional(),
  }, { error: (iss) => (iss.code === 'unrecognized_keys' ? AD_PIXELS_MESSAGE : undefined) })
    .superRefine((v, ctx) => {
      if (v.provider === 'web-vitals' && !v.endpoint) {
        ctx.addIssue({ code: 'custom', path: ['endpoint'], message: 'analytics.endpoint is required when provider is web-vitals' });
      }
    });

  const team = z.strictObject({
    name: orTodo(z, z.string().min(1), 'a team name'),
    registered: z.boolean(),
    registration_id: z.string().min(1).optional(),
    members: z.array(slug(z)).min(1),
  });

  const identity = z.strictObject({
    brokerage: shared.brokerage,
    team: team.optional(),
    license_states: z.array(stateCode(z)).min(1),
    primary_people: z.array(slug(z)).min(1),
  }).superRefine((v, ctx) => {
    const seen = new Set();
    v.license_states.forEach((s, i) => {
      if (seen.has(s)) ctx.addIssue({ code: 'custom', path: ['license_states', i], message: `Duplicate license state ${s}` });
      seen.add(s);
    });
  });

  const brokerageConstraints = z.strictObject({
    required_logo: imageSchemas.image.optional(),
    required_colors: z.array(z.strictObject({ name: z.string().min(1), value: z.string().min(1) })).optional(),
    disclaimer_placement: z.string().min(1).optional(),
    notes: z.string().min(1).optional(),
  });

  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    locale: z.string().regex(LOCALE_RE, { error: 'Expected a BCP 47 language tag such as en-US' }).default('en-US'),
    site_url: httpsUrl(z),
    segment: segment(z),
    display_name: orTodo(z, z.string().min(1), 'a display name'),
    identity,
    is_realtor_member: z.boolean(),
    mls: shared.mls,
    listing_mode: z.enum(['none', 'manual', 'idx_vendor']),
    texts_leads: z.boolean(),
    ccpa: shared.ccpa,
    nap: z.strictObject({
      name: orTodo(z, z.string().min(1), 'a business name'),
      address: shared.postalAddress,
      phone: orTodo(z, phone(z), 'a phone number'),
    }),
    contact: shared.contact,
    markets: z.array(shared.market).min(1),
    profiles: z.array(z.strictObject({ platform: profilePlatform(z), url: httpsUrl(z) })).default([]),
    brokerage_constraints: brokerageConstraints.optional(),
    analytics,
    compliance: z.strictObject({ acknowledged: z.array(shared.acknowledgment).default([]) }).optional(),
  }).superRefine((v, ctx) => {
    if (v.segment === 'team' && !v.identity.team) {
      ctx.addIssue({ code: 'custom', path: ['identity', 'team'], message: 'identity.team is required when segment is team' });
    }
    if (v.listing_mode === 'idx_vendor') {
      if (v.mls.names.length < 1) ctx.addIssue({ code: 'custom', path: ['mls', 'names'], message: 'listing_mode idx_vendor requires at least one MLS name' });
      if (!v.mls.idx_vendor) ctx.addIssue({ code: 'custom', path: ['mls', 'idx_vendor'], message: 'listing_mode idx_vendor requires mls.idx_vendor' });
    }
  });
}
