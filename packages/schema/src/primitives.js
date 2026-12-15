// Primitive schema factories. Every factory takes the zod instance `z` so Astro can inject its own.
// This module must stay self-contained (no node: imports, no packages other than zod): see C18.

/** A TODO value: `TODO: <what is missing>`. */
export const TODO_RE = /^TODO:\s*\S/;
export const TODO_MESSAGE = "TODO values must start with 'TODO:' and say what is missing";

/** True when `v` is a string TODO value (leading/trailing whitespace ignored). */
export function isTodo(v) {
  return typeof v === 'string' && TODO_RE.test(v.trim());
}

export const STATE_CODES = Object.freeze([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY',
  'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND',
  'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
  'DC', 'PR', 'GU', 'VI', 'AS', 'MP',
]);

/** Business segments (N01). */
export const SEGMENTS = Object.freeze([
  'solo_agent', 'team', 'brokerage', 'property_manager', 'investor', 'mortgage', 'appraiser_inspector',
]);

/** Profile platforms for `site.profiles` (C11). */
export const PROFILE_PLATFORMS = Object.freeze([
  'google_business', 'zillow', 'realtor_com', 'linkedin', 'facebook', 'instagram', 'youtube', 'other',
]);

export const PHONE_RE = /^(\+1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}$/;
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const RULE_ID_RE = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*$/;
export const CHECK_ID_RE = /^[a-z][a-z0-9]*(?:\.[a-z0-9][a-z0-9-]*)+$/;
export const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const CSS_CUSTOM_PROPERTY_RE = /^--[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Relative POSIX path: no leading slash, no backslash, no colon (so no scheme or drive letter). */
export const RELATIVE_PATH_RE = /^[^/\\:][^\\:]*$/;

export const todo = (z) => z.string().regex(TODO_RE, { error: TODO_MESSAGE });

/**
 * A client fact that may still be unknown in drafts (N57): the schema `s` or a TODO value.
 * The union carries one message for every failure (C7):
 * `Expected <label> or a "TODO: <what is missing>" value`.
 */
export function orTodo(z, s, label = 'a value') {
  const message = `Expected ${label} or a "TODO: <what is missing>" value`;
  return z.union([s, z.string().regex(TODO_RE, { error: message })], { error: message });
}

/** ISO calendar date `YYYY-MM-DD`; a `Date` (Astro frontmatter) is normalised to that string (C5). */
export const isoDate = (z) => z.preprocess(
  (v) => (v instanceof Date && !Number.isNaN(v.getTime()) ? v.toISOString().slice(0, 10) : v),
  z.iso.date({ error: 'Expected a date as YYYY-MM-DD' }),
);

export const httpsUrl = (z) => z.url({ protocol: /^https$/, error: 'Expected an https:// URL' });

export const relativePath = (z) => z.string().max(512).regex(RELATIVE_PATH_RE, {
  error: 'Expected a relative POSIX path (no leading /, no backslash, no colon)',
});

export const relOrHttpsUrl = (z) => z.union([httpsUrl(z), relativePath(z)], {
  error: 'Expected an https:// URL or a relative path',
});

export const email = (z) => z.email({ error: 'Expected an e-mail address' });

/** Normalise a NANP phone string to E.164 `+1NXXNXXXXXX`. */
export function normalizePhone(s) {
  const digits = String(s).replace(/\D/g, '');
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  return `+1${ten}`;
}

export const phone = (z) => z.string()
  .regex(PHONE_RE, { error: 'Expected a US phone number such as (409) 555-0142' })
  .transform(normalizePhone);

export const stateCode = (z) => z.enum(STATE_CODES, { error: 'Expected a US state or territory code such as TX' });
export const segment = (z) => z.enum(SEGMENTS);
export const profilePlatform = (z) => z.enum(PROFILE_PLATFORMS);
export const slug = (z) => z.string().max(80).regex(SLUG_RE, { error: 'Expected a lowercase slug such as maren-okafor' });
export const ruleId = (z) => z.string().max(64).regex(RULE_ID_RE, { error: 'Expected a rule id such as HTML-ONE-H1' });
export const checkId = (z) => z.string().max(64).regex(CHECK_ID_RE, { error: 'Expected a check id such as core.html-basics' });
export const kebab = (z) => z.string().regex(KEBAB_RE, { error: 'Expected a kebab-case name' });
export const cssCustomProperty = (z) => z.string().regex(CSS_CUSTOM_PROPERTY_RE, { error: 'Expected a CSS custom property such as --color-accent' });
export const nonEmpty = (z, min = 1) => z.string().trim().min(min, { error: `Expected at least ${min} characters` });
export const schemaVersion = (z) => z.literal(1, { error: 'schema_version must be 1' });
export const fixtureFlag = (z) => z.boolean().optional();

/** Strict object (unknown keys are errors), C26. */
export const strict = (z, shape) => z.strictObject(shape);

function isTypeMismatch(branchIssues) {
  return branchIssues.length === 1 && branchIssues[0].code === 'invalid_type' && branchIssues[0].path.length === 0;
}

/**
 * Flatten zod issues for reporting: an `invalid_union` issue where exactly one branch matched the
 * input's type (e.g. an object given to `orTodo(image)`) is replaced by that branch's issues, with
 * paths prefixed, so operators see `headshot.alt` rather than a generic union error. An
 * `unrecognized_keys` issue becomes one issue per key with the key appended to its path (J1-15).
 * @param {Array<{code: string, path: PropertyKey[], message: string, errors?: any[][]}>} issues
 */
export function flattenIssues(issues) {
  const out = [];
  for (const issue of issues) {
    if (issue.code === 'invalid_union' && Array.isArray(issue.errors)) {
      const candidates = issue.errors.filter((b) => b.length > 0 && !isTypeMismatch(b));
      if (candidates.length === 1) {
        const nested = candidates[0].map((i) => ({ ...i, path: [...issue.path, ...i.path] }));
        for (const i of flattenIssues(nested)) out.push(i);
        continue;
      }
    }
    if (issue.code === 'unrecognized_keys' && Array.isArray(issue.keys) && issue.keys.length > 0) {
      // J1-15: one issue per unknown key, located at the key itself.
      const custom = !/^Unrecognized keys?\b/.test(String(issue.message));
      for (const key of issue.keys) {
        out.push({ ...issue, keys: [key], path: [...issue.path, key], message: custom ? issue.message : `Unrecognized key: "${key}"` });
      }
      continue;
    }
    out.push(issue);
  }
  return out;
}

/** Dotted path of an issue (`images.0.alt`); empty string for the root. */
export function issuePath(issue) {
  return issue.path.map(String).join('.');
}

/** V8's message for a call stack overflow (the engine runs only on Node). */
const STACK_OVERFLOW_RE = /Maximum call stack size exceeded/;
/** Node budget for `longestList`: it only builds a hint, so it gives up rather than run long. */
const LONGEST_LIST_NODE_LIMIT = 5_000_000;

/**
 * The longest array in a plain (YAML or JSON) value, found by an iterative walk that visits at most
 * 5 000 000 nodes and each object once, so it ends on shared or cyclic references. It never throws.
 * @returns {{ path: string, length: number } | null} `path` is dotted (`people.0.licenses`), '' for the root.
 */
export function longestList(value) {
  let best = null;
  try {
    const seen = new Set();
    const stack = [[value, '']];
    let nodes = 0;
    while (stack.length > 0 && nodes < LONGEST_LIST_NODE_LIMIT) {
      const [v, p] = stack.pop();
      nodes += 1;
      if (v === null || typeof v !== 'object' || seen.has(v)) continue;
      seen.add(v);
      const child = (k) => (p === '' ? String(k) : `${p}.${k}`);
      if (Array.isArray(v)) {
        if (best === null || v.length > best.length) best = { path: p, length: v.length };
        for (let i = v.length - 1; i >= 0; i -= 1) stack.push([v[i], child(i)]);
      } else {
        const keys = Object.keys(v);
        for (let i = keys.length - 1; i >= 0; i -= 1) stack.push([v[keys[i]], child(keys[i])]);
      }
    }
  } catch {
    // A hint only: keep what was found so far.
  }
  return best;
}

/**
 * Bounded `safeParse` of `value` by `schema` (J4-3). zod 4 spreads the issues of one array element into a
 * function call, so a document with too many errors under one element overflows V8's stack. That one
 * case, a `RangeError` whose message is V8's stack-overflow text, becomes a failure with exactly one
 * issue at the document root naming the longest list as a lead, not as the cause (J5-1: another list with
 * very many invalid items may be the one that overflowed); it is never a success. Every other error, any
 * other `RangeError` included, is rethrown unchanged and stays an engine error.
 */
export function safeParseBounded(schema, value) {
  try {
    return schema.safeParse(value);
  } catch (e) {
    if (!(e instanceof RangeError && STACK_OVERFLOW_RE.test(e.message))) throw e;
    const where = longestList(value);
    const hint = where ? `; the longest list is ${where.path || '(root)'} with ${where.length} items (a list with very many invalid items causes this; it may be another list)` : '';
    return { success: false, error: { issues: [{ code: 'custom', path: [], message: `Too many schema errors to list; validation stopped${hint}` }] } };
  }
}
