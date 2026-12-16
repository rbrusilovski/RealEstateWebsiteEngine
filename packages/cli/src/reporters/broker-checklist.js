// Broker checklist (Phase 2 Step 6.1, A9): `re-engine check --site DIR --out-dir DIR --broker-checklist`
// writes `<out-dir>/broker-checklist.md`. It lists every compliance rule that applies to the site's license
// states and segment and needs the broker of record: rules of severity `confirm` and every unverified,
// secondary, checklist-only or later-phase rule, whether or not a check ran it. Deterministic; site-derived
// text is escaped like the Markdown report. Nothing in it depends on the paths as typed, so the CLI and the
// MCP `check` tool write the same file.
// Review round 1 (C2; roadmap Phase 2, "every confirm and unverified rule for the site's state"): a license
// state with no supported state profile, or a segment v1 does not support, gets a section before the rules
// saying that its own rules were not checked, with the run's INTAKE-STATE-UNSUPPORTED /
// INTAKE-SEGMENT-UNSUPPORTED findings and their acknowledgments (those rules are engine-domain, so the rule
// list below never shows them).
import path from 'node:path';
import { appliesTo, needsConfirmation, confirmReason } from '../rules/registry.js';
import { isSegmentSupported } from '../checks/compliance/state-support.js';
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

/** One site.yaml acknowledgment as a nested list line. */
function ackLine(a) {
  const target = a.target !== undefined ? ` for ${escapeText(a.target)}` : '';
  return `  - ${escapeText(a.by)} (${escapeText(a.role)}, ${escapeText(a.date)})${target}: ${escapeText(a.note)}`;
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

const STATE_RULE = 'INTAKE-STATE-UNSUPPORTED';
const SEGMENT_RULE = 'INTAKE-SEGMENT-UNSUPPORTED';
const FALLBACK_WARNING = 'Manual review required: the engine has no rules for this state, so only federal and national rules are checked.';

/**
 * License states and the segment the engine does not check, sorted: from the site's scope and the supported
 * states (whether or not `compliance.state-support` ran), plus any state or segment named by a finding of
 * the two rules (a site.yaml that did not validate has no scope).
 * @returns {Array<{ kind: 'state'|'segment', value: string, rule: string, findings: any[] }>}
 */
export function uncheckedScope(report, scope, support) {
  const supported = support?.supported ?? null;
  const items = new Map();
  const add = (kind, value) => {
    const k = `${kind}:${value}`;
    if (!items.has(k)) items.set(k, { kind, value, rule: kind === 'state' ? STATE_RULE : SEGMENT_RULE, findings: [] });
    return items.get(k);
  };
  if (supported && Array.isArray(scope.states)) for (const st of scope.states) if (!supported.includes(st)) add('state', st);
  if (typeof scope.segment === 'string' && !isSegmentSupported(scope.segment)) add('segment', scope.segment);
  for (const f of report.findings) {
    if (f.rule === STATE_RULE && typeof f.evidence?.state === 'string') add('state', f.evidence.state).findings.push(f);
    else if (f.rule === SEGMENT_RULE && typeof f.evidence?.segment === 'string') add('segment', f.evidence.segment).findings.push(f);
  }
  return [...items.values()].sort((a, b) => (a.kind !== b.kind ? (a.kind === 'state' ? -1 : 1) : a.value < b.value ? -1 : a.value > b.value ? 1 : 0));
}

/** "1 open" / "1 acknowledged" for an unchecked state or segment, or a note when the check did not run. */
function uncheckedStatus(item, report) {
  if (item.findings.length > 0) return findingStatus(item.findings, item.rule);
  const ran = (report.checks ?? []).some((c) => c.id === 'compliance.state-support' && c.status === 'ran');
  return ran ? 'none' : 'none (compliance.state-support did not run)';
}

/**
 * Render the broker checklist of a `check --site` run.
 * @param {{ report: any, rules: any, site: any, scope: { segment?: string, states?: string[] } }} run
 *   as returned by `runCheckRun` (the site model is required; `support` is `stateSupport(data)`, the
 *   supported states and the federal-only profile's operator warning)
 * @returns {string} Markdown
 */
export function renderBrokerChecklist({ report, rules, site, scope, support }) {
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

  const unchecked = uncheckedScope(report, scope, support);
  if (unchecked.length > 0) {
    const states = unchecked.filter((u) => u.kind === 'state').map((u) => escapeText(u.value));
    const segments = unchecked.filter((u) => u.kind === 'segment').map((u) => escapeText(u.value));
    out.push('', `## Not checked by the engine (${unchecked.length})`, '');
    if (states.length > 0) {
      out.push(`States with no engine profile: ${states.join(', ')}. Their own advertising rules (license `
        + 'disclosures, team names, required notices) were not checked and are not listed below; only federal '
        + 'and national rules are. Confirm them manually.');
    }
    if (segments.length > 0) {
      if (states.length > 0) out.push('');
      out.push(`Segment with no engine support: ${segments.join(', ')}. The engine has no page set or compliance `
        + 'rules for it, so the rules below may not cover it. Confirm its rules manually.');
    }
    for (const u of unchecked) {
      out.push('', `### ${u.kind === 'state' ? 'State' : 'Segment'} ${escapeText(u.value)}: not checked`, '');
      if (u.kind === 'state') out.push(`- Operator warning: ${escapeText(support?.warning ?? FALLBACK_WARNING)}`);
      out.push(`- Rule: \`${u.rule}\` (severity confirm; acknowledge it in site.yaml only after a manual review)`);
      out.push(`- Findings in this run: ${uncheckedStatus(u, report)}`);
      const mine = acks.filter((a) => a?.rule === u.rule);
      if (mine.length === 0) out.push('- Acknowledgments in site.yaml: none');
      else {
        out.push(`- Acknowledgments in site.yaml: ${plural(mine.length, 'entry', 'entries')}`);
        for (const a of mine) out.push(ackLine(a));
      }
      out.push(`- Broker: [ ] the ${u.kind}'s own rules confirmed manually  [ ] needs a change (note below)`);
      out.push('- Broker note:');
    }
  }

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
      for (const a of mine) out.push(ackLine(a));
    }
    out.push('- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)');
    out.push('- Broker note:');
  }

  out.push('', '## Broker sign-off', '');
  const notChecked = unchecked.length > 0 ? ` and the ${plural(unchecked.length, 'state or segment', 'states or segments')} the engine did not check` : '';
  out.push(`I am the broker of record for this site and reviewed the ${plural(list.length, 'rule')}${notChecked} above.`, '');
  out.push('- Broker of record (name):');
  out.push('- License number and state:');
  out.push('- Signature:');
  out.push('- Date:');
  return `${out.join('\n')}\n`;
}
