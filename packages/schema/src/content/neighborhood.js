// `neighborhoods` collection (plan 5.4; N13, N27). No demographic or rating fields exist.
import { orTodo, httpsUrl, schemaVersion, fixtureFlag } from '../primitives.js';

export function createNeighborhoodSchema({ z, shared, imageSchemas }) {
  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    name: orTodo(z, z.string().min(1), 'a name'),
    kind: z.enum(['neighborhood', 'city', 'subdivision', 'area']),
    client_notes: orTodo(z, z.string().trim().min(40, { error: 'client_notes needs at least 40 characters in the client\'s words (N13)' }), 'the client\'s notes (40+ characters)'),
    photos: z.array(imageSchemas.placeImage).min(1, { error: 'At least one owned or licensed local photo is required (N13)' }),
    places: z.array(z.strictObject({ name: z.string().min(1), note: z.string().min(1).optional() })).optional(),
    facts: z.array(z.strictObject({ text: z.string().min(1), source: shared.factSource })).default([]),
    schools: z.array(z.strictObject({ name: z.string().min(1), url: httpsUrl(z) })).default([]),
  });
}
