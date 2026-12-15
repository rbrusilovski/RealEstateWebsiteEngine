// `reviews` collection (plan 5.4; N10, D32).
import { isoDate, httpsUrl, slug, schemaVersion, fixtureFlag } from '../primitives.js';

export function createReviewSchema({ z }) {
  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    text: z.string().min(1),
    verbatim: z.literal(true, { error: 'verbatim must be true: reviews are quoted word for word (N10)' }),
    reviewer_display_name: z.string().min(1),
    platform: z.enum(['google', 'zillow', 'realtor_com', 'yelp', 'facebook', 'other']),
    platform_name: z.string().min(1).optional(),
    date: isoDate(z),
    url: httpsUrl(z),
    rating: z.int().min(1).max(5).optional(),
    person: slug(z).optional(),
  }).superRefine((v, ctx) => {
    if (v.platform === 'other' && !v.platform_name) {
      ctx.addIssue({ code: 'custom', path: ['platform_name'], message: 'platform_name is required when platform is other' });
    }
  });
}
