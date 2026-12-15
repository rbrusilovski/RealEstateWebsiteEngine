// `posts` collection (plan 5.4; N15).
import { isoDate, slug, schemaVersion, fixtureFlag } from '../primitives.js';

export function createPostSchema({ z, shared, imageSchemas }) {
  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    title: z.string().min(1),
    date: isoDate(z),
    updated: isoDate(z).optional(),
    author: slug(z),
    summary: z.string().min(1).optional(),
    sources: z.array(shared.factSource).default([]),
    images: z.array(imageSchemas.image).default([]),
    draft: z.boolean().default(false),
  });
}
