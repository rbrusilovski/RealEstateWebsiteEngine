// Markdown reporter (plan 6.3, C20). Deterministic; input-derived text is escaped.
import { collapseLineBreaks } from '../util/text.js';

const TITLES = {
  check: 're-engine check report',
  'data-validate': 're-engine data validate report',
  'data-stale': 're-engine data stale report',
  'intake-validate': 're-engine intake validate report',
  'brief-validate': 're-engine brief validate report',
  'content-validate': 're-engine content validate report',
};

/**
 * Collapse line breaks, then escape Markdown syntax (\ [ ] ( ) ! * _ # ~, J1-22) with backslashes and
 * <, >, &, backticks and pipes as HTML entities (C20). Backslash escapes come first, so the `#` of an
 * entity is never escaped.
 */
export function escapeText(s) {
  return collapseLineBreaks(String(s ?? ''))
    .replace(/[\\[\]()!*_#~]/g, '\\$&')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`/g, '&#96;')
    .replace(/\|/g, '&#124;');
}

function where(f) {
  const l = f.location;
  let s = l.file ? escapeText(l.file) : `(${l.root})`;
  if (l.line) s += `:${l.line}${l.column ? `:${l.column}` : ''}`;
  const extra = [];
  if (l.page) extra.push(`page ${escapeText(l.page)}`);
  if (l.field) extra.push(`field ${escapeText(l.field)}`);
  if (l.selector) extra.push(`selector ${escapeText(l.selector)}`);
  return extra.length ? `${s} (${extra.join(', ')})` : s;
}

function findingLines(f) {
  const lines = [`- \`${f.rule}\` ${where(f)} — ${escapeText(f.message)}`];
  const tail = [];
  if (f.fix) tail.push(`Fix: ${escapeText(f.fix)}`);
  tail.push(`id \`${f.id}\``);
  lines.push(`  ${tail.join(' · ')}`);
  if (f.location.excerpt) lines.push(`  Excerpt: ${escapeText(f.location.excerpt)}`);
  if (f.status === 'suppressed' && f.suppression) {
    lines.push(`  Suppressed: ${escapeText(f.suppression.justification)} (brief_ref ${escapeText(f.suppression.brief_ref)}, by ${escapeText(f.suppression.added_by)}, ${escapeText(f.suppression.date)})`);
  }
  if (f.status === 'acknowledged' && f.acknowledgment) {
    const a = f.acknowledgment;
    lines.push(`  Acknowledged by ${escapeText(a.by)} (${escapeText(a.role)}, ${escapeText(a.date)}): ${escapeText(a.note)}`);
  }
  return lines;
}

/**
 * @param {object} report
 * @param {{ display?: { target?: string, site?: string|null }, headerLines?: string[] }} [opts]
 */
export function renderMarkdown(report, { display = {}, headerLines = [] } = {}) {
  // Step 6.1: a compliance report starts with the broker-review line.
  const out = report.disclaimer ? [escapeText(report.disclaimer), ''] : [];
  out.push(`# ${TITLES[report.kind] ?? 're-engine report'}`);
  for (const h of headerLines) out.push(escapeText(h));
  const target = display.target ?? report.inputs.files.join(', ');
  const parts = [`Target: ${target ? escapeText(target) : '(none)'}`];
  if (report.kind === 'check') {
    parts.push(`Site: ${escapeText(display.site ?? 'none')}`);
    parts.push(`Mode: ${report.options.release ? 'release' : 'draft'}`);
  }
  if (report.kind === 'data-stale' && report.options.days !== null) parts.push(`Days: ${report.options.days}`);
  parts.push(`Generated: ${report.generated_at}`);
  out.push(parts.join(' · '));
  const s = report.summary;
  const r = report.result;
  out.push(`Result: ${r.status.toUpperCase()} (exit ${r.exit_code}) — ${s.blocker} blocker, ${s.confirm} unacknowledged confirm, ${s.warn} warn, ${s.info} info, ${s.suppressed} suppressed, ${s.acknowledged} acknowledged`);

  const open = report.findings.filter((f) => f.status === 'open');
  const sections = [
    ['Blockers', open.filter((f) => f.severity === 'blocker')],
    ['Confirm (needs acknowledgment)', open.filter((f) => f.severity === 'confirm')],
    ['Warnings', open.filter((f) => f.severity === 'warn')],
    ['Info', open.filter((f) => f.severity === 'info')],
    ['Acknowledged', report.findings.filter((f) => f.status === 'acknowledged')],
    ['Suppressed', report.findings.filter((f) => f.status === 'suppressed')],
  ];
  for (const [title, list] of sections) {
    if (list.length === 0) continue;
    out.push('', `## ${title}`);
    for (const f of list) for (const line of findingLines(f)) out.push(line);
  }
  if (report.rules_to_confirm.length > 0) {
    out.push('', '## Rules to confirm');
    for (const r2 of report.rules_to_confirm) {
      out.push(`- \`${r2.id}\` (${escapeText(r2.confidence)}${r2.reason ? `; ${escapeText(r2.reason)}` : ''}) — ${escapeText(r2.description)}${r2.verify_note ? ` Verify: ${escapeText(r2.verify_note)}` : ''}`);
    }
  }
  if (report.checks.length > 0) {
    out.push('', '## Checks', '| Check | Status | Findings | Note |', '|---|---|---|---|');
    for (const c of report.checks) out.push(`| ${escapeText(c.id)} | ${c.status} | ${c.findings} | ${escapeText(c.reason ?? '')} |`);
  }
  if (report.errors.length > 0) {
    out.push('', '## Errors');
    for (const e of report.errors) out.push(`- \`${escapeText(e.code)}\` ${escapeText(e.message)}`);
  }
  return `${out.join('\n')}\n`;
}
