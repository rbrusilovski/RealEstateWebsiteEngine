// Report model and exit codes (plan 6.3). The JSON Schema of the report is generated from `reportSchema`.
import { z, ENGINE_VERSION } from '@website-engine/schema';
import { findingSchema, finalizeFindings } from './finding.js';

export const REPORT_VERSION = 1;
export const REPORT_KINDS = Object.freeze(['check', 'data-validate', 'data-stale', 'intake-validate', 'brief-validate', 'content-validate']);
export const CHECK_STATUSES = Object.freeze(['ran', 'skipped', 'crashed']);

export const reportSchema = z.strictObject({
  report_version: z.literal(REPORT_VERSION),
  kind: z.enum(REPORT_KINDS),
  tool: z.strictObject({ name: z.literal('re-engine'), version: z.string() }),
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
  const open = report.findings.filter((f) => f.status === 'open');
  if (open.some((f) => f.severity === 'blocker' || f.severity === 'confirm')) return 1;
  return 0;
}

/**
 * @param {{ kind: string, now: Date, inputs?: object, options?: object, checks?: any[], findings?: any[], rulesToConfirm?: any[], dataVersions?: Record<string, number>, errors?: any[] }} p
 */
export function buildReport(p) {
  const findings = finalizeFindings(p.findings ?? []);
  const report = {
    report_version: REPORT_VERSION,
    kind: p.kind,
    tool: { name: 're-engine', version: ENGINE_VERSION },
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
  const code = exitCodeFor(report);
  report.result = { status: code === 0 ? 'pass' : code === 1 ? 'fail' : 'error', exit_code: code };
  return report;
}
