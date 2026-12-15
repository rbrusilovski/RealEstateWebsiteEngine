// Acknowledgments (plan 6.5): site.compliance.acknowledged[] marks matching confirm findings.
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

/**
 * Apply acknowledgments in place; returns ACK-UNUSED findings.
 * @param {any[]} findings
 * @param {{ entry: any, rules: any, makeSiteFinding: (ruleId: string, f: object) => any }} ctx  entry = the loaded site entry
 */
export function applyAcknowledgments(findings, { entry, rules, makeSiteFinding }) {
  const out = [];
  const acks = entry?.data?.compliance?.acknowledged ?? [];
  acks.forEach((ack, i) => {
    const p = ['compliance', 'acknowledged', i];
    const { line, column } = entry.locate(p);
    const location = { file: entry.file, line, column, field: toPointer(p) };
    const rule = rules.get(ack.rule);
    if (!rule || rule.severity !== 'confirm') {
      out.push(makeSiteFinding('ACK-UNUSED', {
        message: `Acknowledgment ${i + 1} for ${ack.rule} has no effect: ${rule ? `the rule's severity is ${rule.severity}; only confirm findings can be acknowledged` : 'the rule is unknown'}`,
        location, key: `ack:${i}`,
      }));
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
    if (matched === 0) {
      out.push(makeSiteFinding('ACK-UNUSED', { message: `Acknowledgment ${i + 1} for ${ack.rule} matched no confirm finding`, location, key: `ack:${i}` }));
    }
  });
  return out;
}
