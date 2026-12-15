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
 * Engine staleness summary used by the check runner (`ctx.engine.stale`, RELEASE-DATA-STALE).
 * Only files of domain `compliance` (and so their rules) count (J1-2, J2-2): engine and quality data hold
 * engine reasoning and tunable proposals, not legal facts that drift. `data stale` still lists every domain.
 */
export function engineStale(dataSet, { now, days = DEFAULT_STALE_DAYS }) {
  const files = dataSet.files.filter((f) => f.meta.domain === 'compliance');
  const items = staleItems({ files }, [], { now, days });
  const dates = files.map((f) => f.meta.last_verified).sort();
  return { days, oldest: dates[0] ?? null, stale: items.length > 0, items };
}
