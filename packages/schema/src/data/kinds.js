// Static map of data file kinds (C2). Later phases add a kind by editing this file; every kind keeps
// the `meta` envelope and may carry `rules`. `shape(z)` returns the kind-specific top-level keys.
// Header facts of a compliance-domain file are covered by its `meta` provenance (policy.js,
// checkMetaPolicy); the headers themselves carry no sources.
import { kebab, isoDate, nonEmpty, stateCode, relOrHttpsUrl, todo } from '../primitives.js';

/** `state.code` of the federal-only profile used for states the engine does not support. */
export const UNSUPPORTED_STATE_CODE = '_unsupported';

/** Keys every `mls` header must carry: the niche §3.2 field set plus `example` and `label`. */
export const MLS_PROFILE_FIELDS = Object.freeze([
  'listing_firm_attribution', 'mls_icon_url', 'copyright_notice', 'disclaimer_text', 'refresh_hours',
  'last_updated_display', 'sold_display_allowed', 'sold_display_years', 'confidential_fields',
  'compensation_display', 'avm_opt_out_supported', 'comments_opt_out_supported', 'example', 'label',
]);

/** @param {import('zod').z} z */
function stateHeader(z) {
  return z.strictObject({
    code: z.union([stateCode(z), z.literal(UNSUPPORTED_STATE_CODE)], {
      error: `Expected a US state or territory code such as TX, or "${UNSUPPORTED_STATE_CODE}"`,
    }),
    name: nonEmpty(z),
    regulator: nonEmpty(z),
    supported: z.boolean(),
    operator_warning: nonEmpty(z, 10).optional(),
  }).superRefine((v, ctx) => {
    if (v.supported === false && v.operator_warning === undefined) {
      ctx.addIssue({ code: 'custom', path: ['operator_warning'], message: 'operator_warning is required when supported is false' });
    }
  });
}

/** @param {import('zod').z} z */
function mlsHeader(z) {
  return z.strictObject({
    listing_firm_attribution: z.strictObject({
      required: z.boolean(),
      size_rule: nonEmpty(z).optional(),
    }),
    mls_icon_url: relOrHttpsUrl(z).nullable(),
    copyright_notice: nonEmpty(z).nullable(),
    disclaimer_text: nonEmpty(z).nullable(),
    refresh_hours: z.int().min(1),
    last_updated_display: z.boolean(),
    sold_display_allowed: z.boolean(),
    sold_display_years: z.int().min(0).nullable(),
    confidential_fields: z.array(nonEmpty(z)),
    compensation_display: z.boolean(),
    avm_opt_out_supported: z.boolean(),
    comments_opt_out_supported: z.boolean(),
    example: z.boolean(),
    label: nonEmpty(z),
  });
}

/** @param {import('zod').z} z */
function termListShape(z) {
  const category = z.strictObject({
    id: kebab(z),
    label: nonEmpty(z),
    reason: nonEmpty(z, 10),
    alternatives: z.array(nonEmpty(z)).min(1, { error: 'alternatives must list at least one property-focused alternative' }),
    terms: z.array(nonEmpty(z)).min(1, { error: 'terms must list at least one term' }),
    guards: z.array(nonEmpty(z)),
  });
  return {
    not_exhaustive: z.literal(true, { error: 'not_exhaustive must be true: a term list is never a complete list of problem words' }),
    reviewed_by: z.union([z.strictObject({ name: nonEmpty(z), date: isoDate(z) }), todo(z)], {
      error: 'reviewed_by must be { name, date } or a "TODO: <what is missing>" value',
    }),
    categories: z.array(category).min(1, { error: 'categories must list at least one category' }).superRefine((list, ctx) => {
      const seen = new Set();
      list.forEach((c, i) => {
        if (seen.has(c.id)) ctx.addIssue({ code: 'custom', path: [i, 'id'], message: `category id "${c.id}" is used more than once` });
        seen.add(c.id);
      });
    }),
  };
}

export const DATA_KINDS = Object.freeze({
  rules: Object.freeze({
    title: 'Rule list',
    description: 'A file whose only body is `rules`.',
    shape: () => ({}),
  }),
  'state-profile': Object.freeze({
    title: 'State compliance profile',
    description: 'A `state` header (code or "_unsupported", name, regulator, supported, operator_warning) plus optional `rules`.',
    shape: (z) => ({ state: stateHeader(z) }),
  }),
  'mls-profile': Object.freeze({
    title: 'MLS display-rules profile',
    description: 'An `mls` header with the niche §3.2 IDX display fields, `example` and `label`, plus optional `rules`.',
    shape: (z) => ({ mls: mlsHeader(z) }),
  }),
  'term-list': Object.freeze({
    title: 'Copy term list',
    description: '`not_exhaustive: true`, `reviewed_by` and `categories` of flagged terms (reason, alternatives, guards), plus optional `rules`.',
    shape: termListShape,
  }),
});

export const DATA_KIND_NAMES = Object.freeze(Object.keys(DATA_KINDS));
