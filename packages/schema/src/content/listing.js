// `listings` collection: content/listings/<id>.md frontmatter (plan 5.4, C11).
import { orTodo, isoDate, slug, schemaVersion, fixtureFlag } from '../primitives.js';

export const LISTING_STATUSES = Object.freeze(['active', 'pending', 'closed', 'off_market']);
export const CLIENT_ROLES = Object.freeze(['listing', 'buyer', 'both']);

export function createListingSchema({ z, shared, imageSchemas }) {
  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    address: shared.postalAddress,
    display_address: z.boolean().default(true),
    status: z.enum(LISTING_STATUSES),
    status_date: orTodo(z, isoDate(z), 'a status date (YYYY-MM-DD)'),
    client_role: z.enum(CLIENT_ROLES),
    prior_firm_name: z.string().trim().min(1).optional(),
    agent: slug(z),
    neighborhood: slug(z).optional(),
    seller_authorization: z.boolean(),
    photo_rights: z.enum(['owned', 'licensed', 'mls']),
    rights_note: z.string().trim().min(1).optional(),
    source: z.enum(['manual', 'idx_vendor']).default('manual'),
    price: z.strictObject({
      amount: orTodo(z, z.int().positive(), 'a positive whole-dollar amount'),
      currency: z.literal('USD').default('USD'),
      display: z.string().min(1).optional(),
    }).optional(),
    facts: z.strictObject({
      property_type: z.enum(['single_family', 'condo', 'townhouse', 'multi_family', 'land', 'manufactured', 'other']),
      beds: z.number().min(0).optional(),
      baths: z.number().min(0).optional(),
      sqft: z.int().positive().optional(),
      lot: z.string().min(1).optional(),
      year_built: z.int().min(1600).max(2100).optional(),
    }),
    images: z.array(imageSchemas.listingImage).default([]),
    mls_number: z.string().min(1).optional(),
  }).superRefine((v, ctx) => {
    const live = v.status === 'active' || v.status === 'pending';
    if (live) {
      if (v.client_role === 'buyer') {
        ctx.addIssue({ code: 'custom', path: ['client_role'], message: 'Active or pending listings must be your own listing: client_role listing or both (niche 3.1)' });
      }
      if (v.seller_authorization !== true) {
        ctx.addIssue({ code: 'custom', path: ['seller_authorization'], message: 'Active or pending listings need seller_authorization: true (N23)' });
      }
      if (!v.price) ctx.addIssue({ code: 'custom', path: ['price'], message: 'Active or pending listings need a price' });
      if (v.images.length < 1) ctx.addIssue({ code: 'custom', path: ['images'], message: 'Active or pending listings need at least one image' });
      if (v.prior_firm_name !== undefined) {
        ctx.addIssue({ code: 'custom', path: ['prior_firm_name'], message: 'prior_firm_name is only for sales closed while at another firm' });
      }
    }
    if (v.photo_rights === 'mls' && !v.rights_note) {
      ctx.addIssue({ code: 'custom', path: ['rights_note'], message: 'photo_rights mls requires rights_note (the client\'s statement of rights, N23)' });
    }
    v.images.forEach((img, i) => {
      if (img.rights === 'mls' && v.photo_rights !== 'mls') {
        ctx.addIssue({ code: 'custom', path: ['images', i, 'rights'], message: 'An image with rights mls needs the listing photo_rights: mls' });
      }
    });
  });
}
