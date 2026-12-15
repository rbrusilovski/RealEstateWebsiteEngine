// Content schema factory (K5): Astro injects its own `z` and `image`; the CLI uses the defaults.
import { z as defaultZ } from 'zod';
import { createSharedSchemas } from './shared.js';
import { createImageSchemas } from './image.js';
import { createSiteSchema } from './site.js';
import { createPersonSchema } from './person.js';
import { createListingSchema } from './listing.js';
import { createClaimSchema } from './claim.js';
import { createReviewSchema } from './review.js';
import { createNeighborhoodSchema } from './neighborhood.js';
import { createPostSchema } from './post.js';
import { createMarketReportSchema } from './market-report.js';

/**
 * @param {{ z?: import('zod').z, image?: () => import('zod').ZodType }} [deps]
 */
export function createContentSchemas({ z = defaultZ, image } = {}) {
  const shared = createSharedSchemas(z);
  const imageSchemas = createImageSchemas({ z, image });
  const deps = { z, shared, imageSchemas };
  return {
    site: createSiteSchema(deps),
    person: createPersonSchema(deps),
    listing: createListingSchema(deps),
    claim: createClaimSchema(deps),
    review: createReviewSchema(deps),
    neighborhood: createNeighborhoodSchema(deps),
    post: createPostSchema(deps),
    marketReport: createMarketReportSchema(deps),
    imageSchemas,
    shared,
  };
}
