// Staleness (plan 6.1 `data stale`, release gate RELEASE-DATA-STALE).
import { daysBetween } from '../util/clock.js';

export const DEFAULT_STALE_DAYS = 90;

/**
 * Items whose effective last_verified / last_checked is more than `days` before `now`.
 * @param {{ files: Array<{ path: string, meta: any, body: any }> }} dataSet
 * @param {Array<{ path: string, last_checked: string }>} knowledge
 * @returns {Array<{ kind: 'file'|'rule'|'knowledge', path: string, id: string|null, date: string, age: number, field: string }>}
 */
export function staleItems(dataSet, knowledge, { now, days = DEFAULT_STALE_DAYS }) {
  const out = [];
  for (const f of dataSet.files) {
    const fileAge = daysBetween(f.meta.last_verified, now);
    if (fileAge > days) out.push({ kind: 'file', path: f.path, id: f.meta.id, date: f.meta.last_verified, age: fileAge, field: '/meta/last_verified' });
    (f.body.rules ?? []).forEach((r, i) => {
      if (!r || typeof r.last_verified !== 'string') return;
      const age = daysBetween(r.last_verified, now);
      if (age > days) out.push({ kind: 'rule', path: f.path, id: r.id, date: r.last_verified, age, field: `/rules/${i}/last_verified` });
    });
  }
  for (const k of knowledge) {
    const age = daysBetween(k.last_checked, now);
    if (age > days) out.push({ kind: 'knowledge', path: k.path, id: null, date: k.last_checked, age, field: '/last_checked' });
  }
  return out;
}

/**
 * Engine staleness summary (`ctx.engine.stale`) and, with `applies`, the release gate's site-scoped summary
 * (RELEASE-DATA-STALE, Phase 2 Step 6.2).
 * Only files of domain `compliance` (and so their rules) count (J1-2, J2-2): engine and quality data hold
 * engine reasoning and tunable proposals, not legal facts that drift. `data stale` still lists every domain.
 * Step 6.2: `applies(rule)` keeps only the rules that apply to the site (`appliesTo` with the run's scope);
 * a file counts (its `meta.last_verified`) when it holds at least one applicable rule, or when it holds no
 * rules at all (MLS profile values, the federal-only profile: values the checks read, not scoped by
 * `applies_to`, so kept, the conservative choice). A file whose rules all apply elsewhere (a CA-only state
 * file for a TX site) is left out. Without `applies` every compliance rule counts (engine-wide summary).
 * `oldestItem` is the stale item with the earliest date (first in file order on a tie), which the release
 * finding names.
 * @param {{ files: Array<{ path: string, meta: any, body: any }> }} dataSet
 * @param {{ now: Date, days?: number, applies?: (rule: any) => boolean }} opts
 */
export function engineStale(dataSet, { now, days = DEFAULT_STALE_DAYS, applies = null }) {
  const items = [];
  // J3-3: the oldest date over every counted file's meta and each counted rule's effective date
  // (`last_verified ?? meta.last_verified`), so a rule older than its file is named.
  let oldest = null;
  const consider = (d) => { if (typeof d === 'string' && (oldest === null || d < oldest)) oldest = d; };
  for (const f of dataSet.files) {
    if (f.meta.domain !== 'compliance') continue;
    const rules = Array.isArray(f.body?.rules) ? f.body.rules : [];
    // Keep the original index, so a stale rule's field pointer is its place in the file.
    const kept = rules.map((r, i) => [r, i]).filter(([r]) => r && (applies === null || applies(r)));
    if (rules.length > 0 && kept.length === 0) continue;
    consider(f.meta.last_verified);
    const fileAge = daysBetween(f.meta.last_verified, now);
    if (fileAge > days) items.push({ kind: 'file', path: f.path, id: f.meta.id, date: f.meta.last_verified, age: fileAge, field: '/meta/last_verified' });
    for (const [r, i] of kept) {
      const own = typeof r.last_verified === 'string';
      consider(own ? r.last_verified : f.meta.last_verified);
      if (!own) continue;
      const age = daysBetween(r.last_verified, now);
      if (age > days) items.push({ kind: 'rule', path: f.path, id: r.id, date: r.last_verified, age, field: `/rules/${i}/last_verified` });
    }
  }
  let oldestItem = null;
  for (const it of items) if (oldestItem === null || it.date < oldestItem.date) oldestItem = it;
  return { days, oldest, stale: items.length > 0, items, oldestItem };
}
