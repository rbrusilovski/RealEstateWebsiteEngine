// Shared sub-schemas reused by site content and intake (plan 5.3).
import {
  orTodo, isoDate, httpsUrl, email, phone, stateCode, nonEmpty, ruleId, KEBAB_RE,
} from '../primitives.js';

/** MLS profile used when `mls.profile` is absent (`data/compliance/mls/_strict-default.yaml`). */
export const DEFAULT_MLS_PROFILE = 'strict-default';

const POSTAL_CODE_RE = /^\d{5}(-\d{4})?$/;
const SNAKE_RE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

/** @param {import('zod').z} z */
export function createSharedSchemas(z) {
  const T = (s, label) => orTodo(z, s, label);

  const postalAddress = z.strictObject({
    street: T(z.string().min(1), 'a street').optional(),
    unit: z.string().optional(),
    city: T(z.string().min(1), 'a city'),
    state: stateCode(z),
    postal_code: T(z.string().regex(POSTAL_CODE_RE, { error: 'Expected a ZIP code such as 77999' }), 'a ZIP code'),
    hide_street: z.boolean().default(false),
  });

  const brokerage = z.strictObject({
    licensed_name: T(z.string().min(1), 'the brokerage licensed name'),
    assumed_names: z.array(z.string().min(1)).default([]),
    license_number: T(z.string().min(1).max(32), 'a license number').optional(),
    phone: T(phone(z), 'a phone number'),
    address: postalAddress.optional(),
    website: httpsUrl(z).optional(),
    supervising_broker: z.strictObject({
      name: T(z.string().min(1), 'a name'),
      license_number: T(z.string().min(1).max(32), 'a license number').optional(),
    }).optional(),
  });

  const license = z.strictObject({
    state: stateCode(z),
    type: T(z.string().regex(SNAKE_RE, { error: 'Expected a snake_case license type such as sales_agent' }), 'a license type'),
    number: T(z.string().min(1).max(32), 'a license number'),
    expires: isoDate(z).optional(),
    fixture: z.boolean().optional(),
  });

  const contact = z.strictObject({
    phone: T(phone(z), 'a phone number'),
    sms: phone(z).optional(),
    email: T(email(z), 'an e-mail address'),
    booking_url: httpsUrl(z).optional(),
  });

  const market = z.strictObject({
    name: T(z.string().min(1), 'a market name'),
    kind: z.enum(['city', 'county', 'neighborhood', 'region']),
    state: stateCode(z),
  });

  const ccpa = z.strictObject({
    meets_thresholds: z.boolean(),
    sells_or_shares_personal_info: z.boolean(),
  });

  // Phase 2 Step 2.5: the `meta.id` of the mls-profile data file the site's listings follow (absent means
  // `strict-default`). The schema checks the id's shape; the CLI checks that the profile is loaded engine
  // data (MLS-PROFILE-UNKNOWN).
  const mlsProfile = z.string().max(64).regex(KEBAB_RE, {
    error: 'Expected an MLS profile id (the meta.id of an mls-profile data file) such as strict-default',
  });

  const mls = z.strictObject({
    names: z.array(T(z.string().min(1), 'an MLS name')).default([]),
    idx_vendor: z.string().min(1).optional(),
    profile: mlsProfile.optional(),
  });

  const acknowledgment = z.strictObject({
    rule: ruleId(z),
    target: z.string().min(1).max(256).optional(),
    by: nonEmpty(z, 2),
    role: z.enum(['operator', 'broker']),
    date: isoDate(z),
    note: nonEmpty(z, 10),
  });

  const factSource = z.strictObject({
    name: T(nonEmpty(z, 3), 'a source name'),
    url: httpsUrl(z).optional(),
    as_of: T(isoDate(z), 'an as-of date'),
  });

  return { postalAddress, brokerage, license, contact, market, ccpa, mls, mlsProfile, acknowledgment, factSource };
}
