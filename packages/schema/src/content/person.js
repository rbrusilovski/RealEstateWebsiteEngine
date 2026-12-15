// `people` collection: content/people/<id>.md frontmatter (plan 5.4).
import { orTodo, httpsUrl, isoDate, phone, email, schemaVersion, fixtureFlag } from '../primitives.js';

export function createPersonSchema({ z, shared, imageSchemas }) {
  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    full_name: orTodo(z, z.string().min(1), 'the full licensed name'),
    display_name: z.string().min(1).optional(),
    role_title: z.string().min(1).optional(),
    is_licensed: z.boolean(),
    licenses: z.array(shared.license).default([]),
    headshot: orTodo(z, imageSchemas.headshotImage, 'a headshot image'),
    contact: z.strictObject({
      phone: orTodo(z, phone(z), 'a phone number').optional(),
      phone_label: z.enum(['cell', 'office', 'desk', 'direct']).optional(),
      email: email(z).optional(),
    }).optional(),
    languages: z.array(z.string().min(1)).optional(),
    designations: z.array(z.strictObject({
      name: z.string().min(1), issuer: z.string().min(1), url: httpsUrl(z).optional(),
    })).optional(),
    interview: z.array(z.strictObject({
      question: z.string().min(1), answer: z.string().min(1), date: isoDate(z).optional(),
    })).optional(),
    order: z.int().min(0).optional(),
  }).superRefine((v, ctx) => {
    if (v.is_licensed && v.licenses.length < 1) {
      ctx.addIssue({ code: 'custom', path: ['licenses'], message: 'A licensed person needs at least one license' });
    }
  });
}
