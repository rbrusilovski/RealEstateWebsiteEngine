// `market-reports` collection (plan 5.4; N15).
import { isoDate, slug, schemaVersion, fixtureFlag } from '../primitives.js';

export function createMarketReportSchema({ z, shared }) {
  return z.strictObject({
    schema_version: schemaVersion(z),
    fixture: fixtureFlag(z),
    title: z.string().min(1),
    date: isoDate(z),
    period: z.strictObject({ start: isoDate(z), end: isoDate(z) }).superRefine((v, ctx) => {
      if (v.start > v.end) ctx.addIssue({ code: 'custom', path: ['end'], message: 'period.end must not be before period.start' });
    }),
    data_as_of: isoDate(z),
    sources: z.array(shared.factSource).min(1, { error: 'A market report needs at least one source' }),
    author: slug(z),
    area: z.string().min(1).optional(),
  });
}
