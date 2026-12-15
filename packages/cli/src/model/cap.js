// Findings caps.
// Bucket cap (J2-11, J3-1), at production time: at most MAX_FINDINGS_PER_BUCKET findings of one rule per
// bucket = (rule, location.root, location.file, location.page), plus one overflow finding that says how
// many more were left out. Used by a plugin's ctx.report(), the site finding sink and the data loader, so
// before suppressions and acknowledgments. The report caps (per rule and in total) act later, at report
// time, in buildReport (model/report.js).

export const MAX_FINDINGS_PER_BUCKET = 100;
/** Fixed fingerprint key of an overflow finding, so its id is stable. */
export const OVERFLOW_KEY = 'findings-cap-overflow';

/**
 * Overflow message. `where` is the bucket's file, else its page, else "this input".
 * @param {string} ruleId
 * @param {string|null} where
 */
export function overflowMessage(ruleId, where, count, limit = MAX_FINDINGS_PER_BUCKET) {
  return `${count} more ${ruleId} finding${count === 1 ? '' : 's'} in ${where ?? 'this input'} ${count === 1 ? 'was' : 'were'} left out (at most ${limit} findings of one rule per file and page are reported)`;
}

/**
 * A capped adder over `list`. `push(ruleId, location, build)` appends `build()` while the bucket
 * (rule, root, file, page) has at most `limit` findings; after that it appends one overflow finding
 * (built once with `makeOverflow(ruleId, location, message)`, located at the bucket only: root, file,
 * page) and only updates its count and message. Dropped findings are never built.
 * @param {any[]} list
 * @param {(ruleId: string, location: { root: string, file: string|null, page: string|null }, message: string) => any} makeOverflow
 * @returns {(ruleId: string, location: object, build: () => any) => boolean} true when the finding was kept
 */
export function cappedAdder(list, makeOverflow, limit = MAX_FINDINGS_PER_BUCKET) {
  const counts = new Map();
  const overflow = new Map();
  return (ruleId, location, build) => {
    const loc = location ?? {};
    const root = loc.root ?? null;
    const file = loc.file === undefined || loc.file === '' ? null : loc.file;
    const page = loc.page === undefined || loc.page === '' ? null : loc.page;
    const k = JSON.stringify([ruleId, root, file, page]);
    const n = (counts.get(k) ?? 0) + 1;
    counts.set(k, n);
    if (n <= limit) {
      list.push(build());
      return true;
    }
    const dropped = n - limit;
    const message = overflowMessage(ruleId, file ?? page, dropped, limit);
    const existing = overflow.get(k);
    if (existing) {
      existing.message = message;
      existing.evidence = { left_out: dropped, limit };
    } else {
      const f = makeOverflow(ruleId, {
        root: root ?? undefined, file, page, line: null, column: null, field: null, selector: null, excerpt: null,
      }, message);
      f.evidence = { left_out: dropped, limit };
      overflow.set(k, f);
      list.push(f);
    }
    return false;
  };
}
