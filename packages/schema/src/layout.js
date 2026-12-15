// Site directory layout (contract: docs/contracts/content-model.md).

/**
 * @typedef {{ dir: string, ext: '.yaml'|'.md', cardinality: 'one'|'many', body: 'none'|'optional'|'required', schemaKey: string }} CollectionLayout
 */

/** @type {Readonly<Record<string, Readonly<CollectionLayout>>>} */
export const SITE_LAYOUT = Object.freeze({
  site: Object.freeze({ dir: 'content/site', ext: '.yaml', cardinality: 'one', body: 'none', schemaKey: 'site' }),
  people: Object.freeze({ dir: 'content/people', ext: '.md', cardinality: 'many', body: 'optional', schemaKey: 'person' }),
  listings: Object.freeze({ dir: 'content/listings', ext: '.md', cardinality: 'many', body: 'optional', schemaKey: 'listing' }),
  claims: Object.freeze({ dir: 'content/claims', ext: '.yaml', cardinality: 'many', body: 'none', schemaKey: 'claim' }),
  reviews: Object.freeze({ dir: 'content/reviews', ext: '.yaml', cardinality: 'many', body: 'none', schemaKey: 'review' }),
  neighborhoods: Object.freeze({ dir: 'content/neighborhoods', ext: '.md', cardinality: 'many', body: 'optional', schemaKey: 'neighborhood' }),
  posts: Object.freeze({ dir: 'content/posts', ext: '.md', cardinality: 'many', body: 'required', schemaKey: 'post' }),
  'market-reports': Object.freeze({ dir: 'content/market-reports', ext: '.md', cardinality: 'many', body: 'required', schemaKey: 'marketReport' }),
});

/** Collection names in layout order. */
export const COLLECTIONS = Object.freeze(Object.keys(SITE_LAYOUT));

/** Top-level site files. */
export const SITE_FILES = Object.freeze({
  intake: 'intake.yaml',
  brief: 'brief.yaml',
  suppressions: 'suppressions.yaml',
  content: 'content',
  media: 'media',
});

/** The single entry id of the `site` collection. */
export const SITE_ENTRY_ID = 'site';
