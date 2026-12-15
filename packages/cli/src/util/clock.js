import { EngineError } from './errors.js';

const ISO_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

/**
 * Current time, honouring RE_ENGINE_NOW (ISO date or date-time) for deterministic tests.
 * @param {Record<string, string|undefined>} [env]
 */
export function now(env = process.env) {
  const v = env.RE_ENGINE_NOW;
  if (v === undefined || v === '') return new Date();
  if (!ISO_RE.test(v)) throw new EngineError(`RE_ENGINE_NOW must be an ISO date or date-time, got "${v}"`);
  const d = new Date(v.length === 10 ? `${v}T00:00:00Z` : v);
  if (Number.isNaN(d.getTime())) throw new EngineError(`RE_ENGINE_NOW is not a valid date: "${v}"`);
  return d;
}

/** `YYYY-MM-DD` (UTC) of a Date. */
export const isoDay = (d) => d.toISOString().slice(0, 10);

/** Whole days from `from` (YYYY-MM-DD) to `to` (Date). */
export function daysBetween(from, to) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${isoDay(to)}T00:00:00Z`);
  return Math.floor((b - a) / 86400000);
}
