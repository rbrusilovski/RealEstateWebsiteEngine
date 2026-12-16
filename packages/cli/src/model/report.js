// Report model and exit codes (plan 6.3). The JSON Schema of the report is generated from `reportSchema`.
import { z, ENGINE_VERSION } from '@website-engine/schema';
import { findingSchema, finalizeFindings, makeFinding, compareFindings, MAX_EVIDENCE_BYTES } from './finding.js';
import { EngineError } from '../util/errors.js';

export const REPORT_VERSION = 1;
export const REPORT_KINDS = Object.freeze(['check', 'data-validate', 'data-stale', 'intake-validate', 'brief-validate', 'content-validate']);
export const CHECK_STATUSES = Object.freeze(['ran', 'skipped', 'crashed']);
/**
 * Phase 2 Step 6.1: the broker-review line carried by every compliance report (JSON `disclaimer`, the first
 * line of the Markdown report) and by the broker checklist: a report that includes a compliance finding, a
 * finding from a `compliance.*` producer or a compliance rule to confirm, or in which a `compliance.*` check
 * plugin ran (review round 1, C3).
 */
export const BROKER_REVIEW_LINE = 'Compliance checklist for review by your broker of record. Not legal advice.';

export const reportSchema = z.strictObject({
  report_version: z.literal(REPORT_VERSION),
  kind: z.enum(REPORT_KINDS),
  tool: z.strictObject({ name: z.literal('re-engine'), version: z.string() }),
  // Phase 2 Step 6.1 (optional, report_version 1): present only on a compliance report (isComplianceReport:
  // a compliance finding or producer, a compliance rule to confirm, or a compliance.* plugin that ran).
  disclaimer: z.literal(BROKER_REVIEW_LINE).optional(),
  generated_at: z.iso.datetime(),
  inputs: z.strictObject({
    dist: z.string().nullable(),
    site: z.string().nullable(),
    files: z.array(z.string()),
  }),
  options: z.strictObject({
    release: z.boolean(),
    only: z.array(z.string()),
    browser: z.boolean(),
    days: z.int().nullable(),
  }),
  result: z.strictObject({
    status: z.enum(['pass', 'fail', 'error']),
    exit_code: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  }),
  summary: z.strictObject({
    blocker: z.int().min(0),
    confirm: z.int().min(0),
    warn: z.int().min(0),
    info: z.int().min(0),
    suppressed: z.int().min(0),
    acknowledged: z.int().min(0),
  }),
  checks: z.array(z.strictObject({
    id: z.string(),
    title: z.string(),
    status: z.enum(CHECK_STATUSES),
    reason: z.string().nullable(),
    findings: z.int().min(0),
    duration_ms: z.number().min(0),
  })),
  findings: z.array(findingSchema),
  rules_to_confirm: z.array(z.strictObject({
    id: z.string(),
    description: z.string(),
    confidence: z.string(),
    verify_note: z.string().nullable(),
    sources: z.array(z.strictObject({
      title: z.string(), url: z.string().optional(), ref: z.string().optional(), evidence_label: z.enum(['P', 'S', 'E']),
    })),
    // Phase 2 Step 2.4 (optional, report_version 1): why the rule is listed: `checklist-only`,
    // `checked from Phase N` (rules no plugin evaluates), else its confidence, `unverified` or `secondary`
    // (Step 6.1).
    reason: z.string().min(1).optional(),
  })),
  data_versions: z.record(z.string(), z.int()),
  errors: z.array(z.strictObject({ code: z.string(), message: z.string() })),
});

/** Counts of open findings per severity plus suppressed and acknowledged totals. */
export function summarize(findings) {
  const s = { blocker: 0, confirm: 0, warn: 0, info: 0, suppressed: 0, acknowledged: 0 };
  for (const f of findings) {
    if (f.status === 'suppressed') s.suppressed += 1;
    else if (f.status === 'acknowledged') s.acknowledged += 1;
    else s[f.severity] += 1;
  }
  return s;
}

/** errors -> 2; open blocker or open confirm -> 1; else 0. */
export function exitCodeFor(report) {
  if (report.errors.length > 0) return 2;
  for (const f of report.findings) {
    if (f.status === 'open' && (f.severity === 'blocker' || f.severity === 'confirm')) return 1;
  }
  return 0;
}

// Report caps (J3-1): at report time, after acknowledgments and suppressions. Summary and exit code are
// computed over every finding of the run first, so a cut never changes them.
export const MAX_REPORT_FINDINGS_PER_RULE = 1000;
export const MAX_REPORT_FINDINGS = 10000;
export const TRUNCATED_RULE = 'REPORT-TRUNCATED';
export const TRUNCATED_KEY = 'report-truncated';
const MAX_BY_RULE = 10;

const isOpenBlockerOrConfirm = (f) => f.status === 'open' && (f.severity === 'blocker' || f.severity === 'confirm');

/** `1000` -> `1 000` (the report's thousands separator in messages). */
export function groupDigits(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * Cut a finalized (sorted) finding list to at most `perRule` findings of one rule and `total` in all.
 * Selection order: open before suppressed/acknowledged, then compareFindings; the kept findings keep the
 * input (compareFindings) order. Returns `{ kept, left }` (left in input order).
 */
export function cutFindings(findings, { perRule = MAX_REPORT_FINDINGS_PER_RULE, total = MAX_REPORT_FINDINGS } = {}) {
  const byRule = new Map();
  for (const f of findings) byRule.set(f.rule, (byRule.get(f.rule) ?? 0) + 1);
  let needed = findings.length > total;
  for (const n of byRule.values()) if (n > perRule) needed = true;
  if (!needed) return { kept: findings, left: [] };
  // Selection order: a stable partition of the (already compareFindings-sorted) list, open first.
  const order = [];
  for (const f of findings) if (f.status === 'open') order.push(f);
  for (const f of findings) if (f.status !== 'open') order.push(f);
  const keep = new Set();
  const perCount = new Map();
  for (const f of order) {
    if (keep.size >= total) break;
    const n = perCount.get(f.rule) ?? 0;
    if (n >= perRule) continue;
    perCount.set(f.rule, n + 1);
    keep.add(f);
  }
  const kept = [];
  const left = [];
  for (const f of findings) (keep.has(f) ? kept : left).push(f);
  return { kept, left };
}

/** Evidence of the truncation finding; `by_rule` at most 10 entries, the rest in `other_rules`. */
export function truncationEvidence(left, { perRule, total }) {
  const stats = new Map();
  let openBC = 0;
  for (const f of left) {
    let s = stats.get(f.rule);
    if (!s) { s = { rule: f.rule, severity: f.severity, left_out: 0, open: 0, openBC: 0 }; stats.set(f.rule, s); }
    s.left_out += 1;
    if (f.status === 'open') s.open += 1;
    if (isOpenBlockerOrConfirm(f)) { s.openBC += 1; openBC += 1; }
  }
  const sorted = [...stats.values()].sort((a, b) => ((b.openBC > 0) - (a.openBC > 0))
    || (b.left_out - a.left_out) || (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0));
  const entry = (s) => ({ rule: s.rule, severity: s.severity, left_out: s.left_out, open: s.open });
  const build = (n) => {
    const rest = sorted.slice(n);
    const ev = {
      left_out: left.length,
      open_blocker_or_confirm: openBC,
      limit_per_rule: perRule,
      limit_total: total,
      by_rule: sorted.slice(0, n).map(entry),
    };
    if (rest.length > 0) {
      ev.other_rules = { rules: rest.length, left_out: rest.reduce((a, s) => a + s.left_out, 0), open: rest.reduce((a, s) => a + s.open, 0) };
    }
    return ev;
  };
  // Stay under MAX_EVIDENCE_BYTES (long rule ids): move entries into other_rules until it fits.
  let n = Math.min(MAX_BY_RULE, sorted.length);
  let ev = build(n);
  while (n > 0 && Buffer.byteLength(JSON.stringify(ev), 'utf8') > MAX_EVIDENCE_BYTES) { n -= 1; ev = build(n); }
  return ev;
}

const COMPLIANCE_PREFIX = 'compliance.';

/**
 * Step 6.1: whether a report carries the broker-review line. Review round 1 (C3; roadmap "every compliance
 * output", §1.8 "Compliance answers carry the same header"): also when a `compliance.*` check plugin ran
 * (`checks[]`, status `ran` or `crashed`) or a finding comes from a `compliance.*` producer, so a clean
 * team-name pass or an unsupported-state result (engine-category findings) carries it too.
 * @param {any[]} findings
 * @param {boolean|undefined} compliance the run lists a compliance rule to confirm
 * @param {any[]} checks the report's `checks[]`
 */
export function isComplianceReport(findings, compliance, checks = []) {
  if (compliance === true) return true;
  for (const f of findings) if (f.category === 'compliance' || String(f.check ?? '').startsWith(COMPLIANCE_PREFIX)) return true;
  return checks.some((c) => String(c?.id ?? '').startsWith(COMPLIANCE_PREFIX) && c.status !== 'skipped');
}

/**
 * @param {{ kind: string, now: Date, inputs?: object, options?: object, checks?: any[], findings?: any[], rulesToConfirm?: any[],
 *   dataVersions?: Record<string, number>, errors?: any[], rules?: { get(id: string): any },
 *   limits?: { perRule?: number, total?: number }, compliance?: boolean }} p
 *   `rules` holds REPORT-TRUNCATED (the engine core rules); it is needed only when the report is cut.
 *   `compliance` (Step 6.1): the run lists a compliance rule to confirm; with it, with any finding of
 *   category `compliance` or from a `compliance.*` producer, or with a `compliance.*` check that ran or
 *   crashed in `checks` (review round 1, C3), the report carries `disclaimer`.
 */
export function buildReport(p) {
  const findings = finalizeFindings(p.findings ?? []);
  const report = {
    report_version: REPORT_VERSION,
    kind: p.kind,
    tool: { name: 're-engine', version: ENGINE_VERSION },
    ...(isComplianceReport(findings, p.compliance, p.checks ?? []) ? { disclaimer: BROKER_REVIEW_LINE } : {}),
    generated_at: p.now.toISOString(),
    inputs: { dist: null, site: null, files: [], ...p.inputs },
    options: { release: false, only: [], browser: false, days: null, ...p.options },
    result: { status: 'pass', exit_code: 0 },
    summary: summarize(findings),
    checks: p.checks ?? [],
    findings,
    rules_to_confirm: p.rulesToConfirm ?? [],
    data_versions: p.dataVersions ?? {},
    errors: p.errors ?? [],
  };
  // Summary and exit code over every finding of the run, before any cut (J3-1).
  const code = exitCodeFor(report);
  report.result = { status: code === 0 ? 'pass' : code === 1 ? 'fail' : 'error', exit_code: code };

  const perRule = p.limits?.perRule ?? MAX_REPORT_FINDINGS_PER_RULE;
  const total = p.limits?.total ?? MAX_REPORT_FINDINGS;
  const { kept, left } = cutFindings(findings, { perRule, total });
  if (left.length > 0) {
    const rule = p.rules?.get(TRUNCATED_RULE);
    if (!rule) throw new EngineError(`rule ${TRUNCATED_RULE} is missing from the engine core rules`);
    const evidence = truncationEvidence(left, { perRule, total });
    const t = makeFinding(rule, {
      message: `${groupDigits(left.length)} finding${left.length === 1 ? ' was' : 's were'} left out of this report (at most ${groupDigits(perRule)} per rule and ${groupDigits(total)} in total); ${groupDigits(evidence.open_blocker_or_confirm)} of them ${evidence.open_blocker_or_confirm === 1 ? 'is an open blocker or confirm finding' : 'are open blocker or confirm findings'}; the summary and exit code count every finding`,
      location: { root: 'engine' },
      evidence,
      key: TRUNCATED_KEY,
    });
    // After the cut, in compareFindings order with the kept findings; counted in summary.warn (or its severity).
    const out = [];
    let placed = false;
    for (const f of kept) {
      if (!placed && compareFindings(t, f) < 0) { out.push(t); placed = true; }
      out.push(f);
    }
    if (!placed) out.push(t);
    report.findings = out;
    if (t.status === 'open') report.summary[t.severity] += 1;
  }
  return report;
}
