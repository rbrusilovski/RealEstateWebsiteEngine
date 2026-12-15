// Finding model (plan 6.2, C14, C23).
import { createHash } from 'node:crypto';
import { collapseLineBreaks } from '../util/text.js';
import { z, SEVERITIES, CONFIDENCES, RULE_CATEGORIES } from '@website-engine/schema';

export { SEVERITIES };
export const SEVERITY_RANK = Object.freeze({ blocker: 0, confirm: 1, warn: 2, info: 3 });
export const STATUSES = Object.freeze(['open', 'suppressed', 'acknowledged']);
export const LOCATION_ROOTS = Object.freeze(['dist', 'site', 'engine', 'input']);
export const MAX_MESSAGE = 500;
export const MAX_EXCERPT = 80;
export const MAX_EVIDENCE_BYTES = 2048;

const nullable = (s) => s.nullable();

export const findingSourceSchema = z.strictObject({
  title: z.string(),
  url: z.string().optional(),
  ref: z.string().optional(),
  evidence_label: z.enum(['P', 'S', 'E']),
});

export const locationSchema = z.strictObject({
  root: z.enum(LOCATION_ROOTS),
  file: nullable(z.string()),
  page: nullable(z.string()),
  line: nullable(z.int().min(1)),
  column: nullable(z.int().min(1)),
  selector: nullable(z.string()),
  field: nullable(z.string()),
  excerpt: nullable(z.string()),
});

export const findingSchema = z.strictObject({
  id: z.string().regex(/^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*#[0-9a-f]{10}(?:-\d+)?$/),
  rule: z.string(),
  severity: z.enum(SEVERITIES),
  category: z.enum(RULE_CATEGORIES),
  check: z.string(),
  message: z.string().max(MAX_MESSAGE),
  fix: nullable(z.string()),
  location: locationSchema,
  evidence: nullable(z.record(z.string(), z.unknown())),
  confidence: z.enum(CONFIDENCES),
  sources: z.array(findingSourceSchema),
  non_suppressible: z.boolean(),
  status: z.enum(STATUSES),
  suppression: nullable(z.strictObject({
    justification: z.string(),
    brief_ref: z.string(),
    added_by: z.string(),
    date: z.string(),
    expires: nullable(z.string()),
  })),
  acknowledgment: nullable(z.strictObject({
    by: z.string(),
    role: z.string(),
    date: z.string(),
    note: z.string(),
  })),
});

/**
 * Cut `s` to at most `n` UTF-16 code units, ending in "…" when cut. The cut never splits a surrogate
 * pair (J1-25): a high surrogate left at the end is dropped too.
 */
export function truncate(s, n) {
  if (s.length <= n) return s;
  let end = n - 1;
  const last = s.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return `${s.slice(0, end)}…`;
}

/** Normalise a location: every key present, null when unknown. */
export function normalizeLocation(loc = {}) {
  const pick = (k) => (loc[k] === undefined || loc[k] === '' ? null : loc[k]);
  const num = (k) => (Number.isInteger(loc[k]) && loc[k] >= 1 ? loc[k] : null);
  const excerpt = pick('excerpt');
  return {
    root: LOCATION_ROOTS.includes(loc.root) ? loc.root : 'input',
    file: pick('file'),
    page: pick('page'),
    line: num('line'),
    column: num('column'),
    selector: pick('selector'),
    field: pick('field'),
    excerpt: excerpt === null ? null : truncate(String(excerpt).replace(/\s+/g, ' ').trim(), MAX_EXCERPT),
  };
}

/**
 * Stable fingerprint: first 10 hex of sha256 over rule, root, file, page, selector, field and an
 * optional check-supplied key. Line and column are excluded so ids survive unrelated edits.
 */
export function fingerprint(ruleId, location, key) {
  const parts = [ruleId, location.root, location.file, location.page, location.selector, location.field, key ?? null];
  const hash = createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 10);
  return `${ruleId}#${hash}`;
}

function sanitizeEvidence(evidence) {
  if (evidence === undefined || evidence === null) return null;
  if (typeof evidence !== 'object' || Array.isArray(evidence)) return { value: evidence };
  const json = JSON.stringify(evidence);
  if (Buffer.byteLength(json, 'utf8') > MAX_EVIDENCE_BYTES) return { truncated: true, bytes: Buffer.byteLength(json, 'utf8') };
  return JSON.parse(json);
}

function toFindingSource(s) {
  const out = { title: s.title };
  if (s.url) out.url = s.url;
  if (s.ref) out.ref = s.ref;
  out.evidence_label = s.evidence_label;
  return out;
}

/**
 * Build a finding from rule metadata (severity etc. always copied from the rule, K6).
 * @param {{ id: string, severity: string, category: string, check: string, confidence: string, sources?: any[], non_suppressible: boolean, fix?: string }} rule
 * @param {{ message: string, location?: object, fix?: string|null, evidence?: object, key?: string, check?: string }} f
 */
export function makeFinding(rule, f) {
  const location = normalizeLocation(f.location);
  return {
    id: fingerprint(rule.id, location, f.key),
    rule: rule.id,
    severity: rule.severity,
    category: rule.category,
    check: f.check ?? rule.check,
    // J1-28: truncate first, then collapse line breaks in linear time.
    message: collapseLineBreaks(truncate(String(f.message), MAX_MESSAGE), /\n+/),
    fix: f.fix ?? rule.fix ?? null,
    location,
    evidence: sanitizeEvidence(f.evidence),
    confidence: rule.confidence,
    sources: (rule.sources ?? []).map(toFindingSource),
    non_suppressible: Boolean(rule.non_suppressible),
    status: 'open',
    suppression: null,
    acknowledgment: null,
  };
}

const cmpStr = (a, b) => {
  const x = a ?? '';
  const y = b ?? '';
  return x < y ? -1 : x > y ? 1 : 0;
};
const cmpNum = (a, b) => (a ?? 0) - (b ?? 0);

/** Sort order (plan 4): severity rank, rule, file, line, column, id. */
export function compareFindings(a, b) {
  return (SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
    || cmpStr(a.rule, b.rule)
    || cmpStr(a.location.file, b.location.file)
    || cmpNum(a.location.line, b.location.line)
    || cmpNum(a.location.column, b.location.column)
    || cmpStr(a.id, b.id);
}

/**
 * Sort findings and disambiguate colliding ids with -2, -3 suffixes (deterministic). Idempotent: an id
 * that is already unique (including one suffixed by an earlier call) is kept (J1-10).
 */
export function finalizeFindings(findings) {
  const sorted = findings.slice().sort(compareFindings);
  const used = new Set();
  const next = new Map();
  for (const f of sorted) {
    if (!used.has(f.id)) { used.add(f.id); continue; }
    const base = f.id.replace(/-\d+$/, '');
    let n = next.get(base) ?? 1;
    let id;
    do { n += 1; id = `${base}-${n}`; } while (used.has(id));
    next.set(base, n);
    f.id = id;
    used.add(id);
  }
  return sorted;
}
