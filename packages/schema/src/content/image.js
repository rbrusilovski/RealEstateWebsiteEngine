// Image schemas (plan 5.4). `image` is Astro's image() helper when injected; otherwise `src` is a
// relative path string whose existence and containment the CLI checks.
import { orTodo, relativePath, relOrHttpsUrl } from '../primitives.js';

export const IMAGE_RIGHTS = Object.freeze(['owned', 'licensed', 'mls', 'permission']);
export const IMAGE_PROVENANCE = Object.freeze(['client', 'photographer', 'agent', 'mls', 'stock', 'illustration', 'ai_generated']);

/**
 * @param {{ z: import('zod').z, image?: () => import('zod').ZodType }} deps
 */
export function createImageSchemas({ z, image }) {
  const src = () => (typeof image === 'function' ? image() : relativePath(z));
  const pct = () => z.number().min(0).max(100);

  const shape = (overrides = {}) => ({
    src: src(),
    alt: orTodo(z, z.string().trim().min(1, { error: 'Alt text must not be empty (D36)' }).max(300), 'alt text'),
    rights: z.enum(IMAGE_RIGHTS),
    credit: z.string().min(1).optional(),
    provenance: z.enum(IMAGE_PROVENANCE),
    altered: z.boolean().default(false),
    original_url: relOrHttpsUrl(z).optional(),
    alteration_note: z.string().min(1).optional(),
    focal_point: z.strictObject({ x: pct(), y: pct() }).optional(),
    ...overrides,
  });

  const alteredNeedsOriginal = (v, ctx) => {
    if (v.altered === true && !v.original_url) {
      ctx.addIssue({ code: 'custom', path: ['original_url'], message: 'original_url is required when altered is true (N48, AB 723)' });
    }
  };

  const base = z.strictObject(shape()).superRefine(alteredNeedsOriginal);

  const headshot = z.strictObject(shape({
    credit: z.string().trim().min(1, { error: 'Headshots need a photo credit (N11)' }),
    provenance: z.enum(['client', 'photographer', 'agent', 'mls'], {
      error: 'Headshots must be real photos: provenance may not be stock, illustration or ai_generated (N11, D37)',
    }),
  })).superRefine(alteredNeedsOriginal);

  const listing = z.strictObject(shape({
    provenance: z.enum(['client', 'photographer', 'agent', 'mls'], {
      error: 'Listing photos must be real photos of the listed property: not stock, illustration or ai_generated (N58, niche §7.2, D37)',
    }),
  })).superRefine(alteredNeedsOriginal);

  const place = z.strictObject(shape({
    rights: z.enum(['owned', 'licensed'], { error: 'Neighborhood photos must be owned or licensed (N13, N28)' }),
    provenance: z.enum(['client', 'photographer', 'agent', 'mls'], {
      error: 'Neighborhood photos must be real local photos: not stock, illustration or ai_generated (N13, N28)',
    }),
  })).superRefine(alteredNeedsOriginal);

  return { image: base, headshotImage: headshot, listingImage: listing, placeImage: place };
}
