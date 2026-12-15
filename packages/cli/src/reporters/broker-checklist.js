// Broker checklist (Phase 2 Step 6.1, A9): `re-engine check --site DIR --out-dir DIR --broker-checklist`
// writes `<out-dir>/broker-checklist.md`. It lists every compliance rule that applies to the site's license
// states and segment and needs the broker of record: rules of severity `confirm` and every unverified,
// secondary, checklist-only or later-phase rule, whether or not a check ran it. Deterministic; site-derived
// text is escaped like the Markdown report. Nothing in it depends on the paths as typed, so the CLI and the
// MCP `check` tool write the same file.
import path from 'node:path';
import { appliesTo, needsConfirmation, confirmReason } from '../rules/registry.js';
import { BROKER_REVIEW_LINE } from '../model/report.js';
import { escapeText } from './markdown.js';

export const BROKER_CHECKLIST_FILE = 'broker-checklist.md';

/**
 * The checklist's rules: compliance-domain rules that apply to `scope` and are of severity `confirm` or
 * need confirmation (`needsConfirmation`), sorted by id.
 * @param {any} rules rule registry
 * @param {{ segment?: string, states?: string[] }} scope
 */
export function brokerChecklistRules(rules, scope) {
  return rules.all()
    .filter((r) => r.domain === 'compliance' && appliesTo(r, scope) && (r.severity === 'confirm' || needsConfirmation(r)))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Why a rule is on the checklist: `severity confirm` and/or its confirm reason. */
function whyListed(r) {
  const why = [];
  if (r.severity === 'confirm') why.push('severity confirm (a finding fails check until acknowledged in site.yaml)');
  if (needsConfirmation(r)) why.push(confirmReason(r));
  return why.join('; ');
}

const SAFE_URL = /^https?:\/\/[^\s<>]+$/;

function sourceLine(s) {
  const where = s.url ? (SAFE_URL.test(s.url) ? `<${s.url}>` : escapeText(s.url)) : s.ref ? escapeText(s.ref) : '';
  return `  - ${escapeText(s.title)} (${s.evidence_label})${where ? ` ${where}` : ''}`;
}

/** "2 open, 1 acknowledged" for the rule's findings in this run, or null when it has none. */
function findingStatus(findings, id) {
  const n = { open: 0, acknowledged: 0, suppressed: 0 };
  for (const f of findings) if (f.rule === id) n[f.status] += 1;
  const parts = Object.entries(n).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${k}`);
  return parts.length > 0 ? parts.join(', ') : null;
}

function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Render the broker checklist of a `check --site` run.
 * @param {{ report: any, rules: any, site: any, scope: { segment?: string, states?: string[] } }} run
 *   as returned by `runCheckRun` (the site model is required)
 * @returns {string} Markdown
 */
export function renderBrokerChecklist({ report, rules, site, scope }) {
  const config = site?.config ?? null;
  const siteDoc = site?.entries?.get('site')?.[0] ?? null;
  const acks = Array.isArray(siteDoc?.data?.compliance?.acknowledged) ? siteDoc.data.compliance.acknowledged : [];
  const list = brokerChecklistRules(rules, scope);
  const unknown = 'unknown (site.yaml did not validate; every rule is listed)';

  const out = ['# Broker checklist', '', BROKER_REVIEW_LINE, ''];
  const name = config?.display_name ? escapeText(config.display_name) : 'unknown';
  const url = config?.site_url ? ` · ${escapeText(config.site_url)}` : '';
  const dir = report.inputs.site ? ` · directory ${escapeText(path.basename(report.inputs.site))}` : '';
  out.push(`- Site: ${name}${url}${dir}`);
  out.push(`- License states: ${scope.states ? (scope.states.map(escapeText).join(', ') || '(none)') : unknown}`);
  out.push(`- Segment: ${scope.segment !== undefined ? escapeText(scope.segment) : unknown}`);
  out.push(`- Generated: ${report.generated_at} by re-engine ${escapeText(report.tool.version)}; check result ${report.result.status.toUpperCase()} (exit ${report.result.exit_code})`);
  const versions = Object.keys(report.data_versions).sort().map((k) => `${escapeText(k)} ${report.data_versions[k]}`);
  out.push(`- Data versions: ${versions.join(', ') || '(none)'}`);
  out.push('');
  out.push('Every compliance rule below applies to this site\'s license states and segment and needs the broker of '
    + 'record: rules of severity confirm, whose findings fail `re-engine check` until they are acknowledged in '
    + 'site.yaml, and every unverified, secondary, checklist-only or later-phase rule, whether or not a check '
    + 'ran it. Mark each rule, then sign at the end.');
  out.push('', `## Rules (${list.length})`);

  for (const r of list) {
    out.push('', `### \`${r.id}\``, '', escapeText(r.description), '');
    out.push(`- Why listed: ${whyListed(r)}`);
    out.push(`- Severity: ${r.severity} · Confidence: ${escapeText(r.confidence)} · Data: ${escapeText(r.dataId)}`);
    const sources = r.sources ?? [];
    if (sources.length === 0) out.push('- Sources: none');
    else {
      out.push('- Sources:');
      for (const s of sources) out.push(sourceLine(s));
    }
    out.push(`- Verify: ${r.verify_note ? escapeText(r.verify_note) : 'no note'}`);
    const status = findingStatus(report.findings, r.id);
    out.push(`- Findings in this run: ${status ?? 'none'}`);
    const mine = acks.filter((a) => a?.rule === r.id);
    if (mine.length === 0) out.push('- Acknowledgments in site.yaml: none');
    else {
      out.push(`- Acknowledgments in site.yaml: ${plural(mine.length, 'entry', 'entries')}`);
      for (const a of mine) {
        const target = a.target !== undefined ? ` for ${escapeText(a.target)}` : '';
        out.push(`  - ${escapeText(a.by)} (${escapeText(a.role)}, ${escapeText(a.date)})${target}: ${escapeText(a.note)}`);
      }
    }
    out.push('- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)');
    out.push('- Broker note:');
  }

  out.push('', '## Broker sign-off', '');
  out.push(`I am the broker of record for this site and reviewed the ${plural(list.length, 'rule')} above.`, '');
  out.push('- Broker of record (name):');
  out.push('- License number and state:');
  out.push('- Signature:');
  out.push('- Date:');
  return `${out.join('\n')}\n`;
}
