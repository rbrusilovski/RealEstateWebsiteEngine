// Acknowledgments (plan 6.5; Phase 2 Step 3.3): site.yaml compliance.acknowledged[] (check, content validate)
// and intake.yaml acknowledgments[] (intake validate) mark matching confirm findings.
import { compileGlob } from '../io/glob.js';
import { toPointer } from '../util/pointer.js';

/**
 * Target matching: exact finding id, or a glob over location.file / location.page (C8).
 * `glob` is the target compiled once per acknowledgment (J1-17).
 */
export function ackTargetMatches(target, f, glob = target === undefined ? null : compileGlob(target)) {
  if (target === undefined) return true;
  if (target === f.id) return true;
  if (f.location.file !== null && glob(f.location.file)) return true;
  if (f.location.page !== null && glob(f.location.page)) return true;
  return false;
}

/** Where a document keeps its acknowledgments: site.yaml (`check`, `content validate`) and intake.yaml (`intake validate`). */
export const SITE_ACK_PATH = Object.freeze(['compliance', 'acknowledged']);
export const INTAKE_ACK_PATH = Object.freeze(['acknowledgments']);

/**
 * Apply acknowledgments in place; returns ACK-UNUSED findings.
 * The acknowledgment list is read at `path` in the document's data: `compliance.acknowledged` in site.yaml
 * (`check`, `content validate`), `acknowledgments` in intake.yaml (`intake validate`, Phase 2 Step 3.3).
 * With `reportUnused: false` (`content validate`, which sees only part of the findings), unmatched or
 * non-confirm acknowledgments are ignored instead of giving ACK-UNUSED.
 * @param {any[]} findings
 * @param {{ entry: any, rules: any, makeSiteFinding: (ruleId: string, f: object) => any,
 *   path?: ReadonlyArray<string>, reportUnused?: boolean }} ctx  entry = the loaded document (site.yaml or intake.yaml)
 */
export function applyAcknowledgments(findings, { entry, rules, makeSiteFinding, path = SITE_ACK_PATH, reportUnused = true }) {
  const out = [];
  let acks = entry?.data;
  for (const k of path) acks = acks?.[k];
  if (!Array.isArray(acks)) return out;
  acks.forEach((ack, i) => {
    const unused = (message) => {
      if (!reportUnused) return;
      const p = [...path, i];
      const { line, column } = entry.locate(p);
      out.push(makeSiteFinding('ACK-UNUSED', { message, location: { file: entry.file, line, column, field: toPointer(p) }, key: `ack:${i}` }));
    };
    const rule = rules.get(ack.rule);
    if (!rule || rule.severity !== 'confirm') {
      unused(`Acknowledgment ${i + 1} for ${ack.rule} has no effect: ${rule ? `the rule's severity is ${rule.severity}; only confirm findings can be acknowledged` : 'the rule is unknown'}`);
      return;
    }
    let matched = 0;
    const glob = ack.target === undefined ? null : compileGlob(ack.target);
    for (const f of findings) {
      if (f.status !== 'open' || f.severity !== 'confirm' || f.rule !== ack.rule || !ackTargetMatches(ack.target, f, glob)) continue;
      f.status = 'acknowledged';
      f.acknowledgment = { by: ack.by, role: ack.role, date: ack.date, note: ack.note };
      matched += 1;
    }
    if (matched === 0) unused(`Acknowledgment ${i + 1} for ${ack.rule} matched no confirm finding`);
  });
  return out;
}
