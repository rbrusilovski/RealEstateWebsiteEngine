// Source entry for rules, data files and knowledge (plan 5.8, C4).
import { httpsUrl, isoDate, nonEmpty } from '../primitives.js';

/**
 * Repo-relative reference such as `docs/research/niche.md#2.2`: relative POSIX path, no `..`
 * segment, optional `#anchor` (C4). Existence is checked by `data validate`.
 */
export const REF_RE = /^(?!(?:[^#]*\/)?\.\.(?:[/#]|$))[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*(?:#\S*)?$/;
export const EVIDENCE_LABELS = Object.freeze(['P', 'S', 'E']);

/** Split a ref into its file part (anchor removed). */
export function refFile(ref) {
  const i = ref.indexOf('#');
  return i === -1 ? ref : ref.slice(0, i);
}

/** @param {import('zod').z} z */
export function createSourceSchema(z) {
  return z.strictObject({
    title: nonEmpty(z),
    url: httpsUrl(z).optional(),
    ref: z.string().max(256).regex(REF_RE, { error: 'ref must be a relative POSIX path inside the engine (no .., no leading /), optionally with #anchor' }).optional(),
    evidence_label: z.enum(EVIDENCE_LABELS, { error: 'evidence_label must be P (primary), S (secondary) or E (engine reasoning)' }),
    retrieved: isoDate(z).optional(),
    locator: z.string().min(1).optional(),
  }).superRefine((v, ctx) => {
    if (!v.url && !v.ref) ctx.addIssue({ code: 'custom', path: ['url'], message: 'A source needs a url or a ref' });
    if (v.url && !v.retrieved) ctx.addIssue({ code: 'custom', path: ['retrieved'], message: 'A source with a url needs retrieved (YYYY-MM-DD)' });
  });
}
