// Findings cap (J2-11): at most MAX_FINDINGS_PER_RULE_FILE findings of one rule per file, plus one
// overflow finding that says how many more were left out. Applied where findings are produced (a
// plugin's ctx.report() and the site finding sink), so before suppressions and acknowledgments.

export const MAX_FINDINGS_PER_RULE_FILE = 100;
/** Fixed fingerprint key of an overflow finding, so its id is stable. */
export const OVERFLOW_KEY = 'findings-cap-overflow';

export function overflowMessage(ruleId, file, count, limit = MAX_FINDINGS_PER_RULE_FILE) {
  return `${count} more ${ruleId} finding${count === 1 ? '' : 's'} in ${file ?? 'this input'} ${count === 1 ? 'was' : 'were'} left out (at most ${limit} findings of one rule per file are reported)`;
}

/**
 * A capped adder over `list`. `push(ruleId, location, build)` appends `build()` while the rule has at most
 * `limit` findings for `location.root` + `location.file`; after that it appends one overflow finding
 * (built once with `makeOverflow(ruleId, location, message)`) and only updates its count and message.
 * Dropped findings are never built.
 * @param {any[]} list
 * @param {(ruleId: string, location: { root: string, file: string|null, page: string|null }, message: string) => any} makeOverflow
 * @returns {(ruleId: string, location: object, build: () => any) => boolean} true when the finding was kept
 */
export function cappedAdder(list, makeOverflow, limit = MAX_FINDINGS_PER_RULE_FILE) {
  const counts = new Map();
  const overflow = new Map();
  return (ruleId, location, build) => {
    const loc = location ?? {};
    const k = JSON.stringify([ruleId, loc.root ?? null, loc.file ?? null]);
    const n = (counts.get(k) ?? 0) + 1;
    counts.set(k, n);
    if (n <= limit) {
      list.push(build());
      return true;
    }
    const dropped = n - limit;
    const message = overflowMessage(ruleId, loc.file ?? null, dropped, limit);
    const existing = overflow.get(k);
    if (existing) {
      existing.message = message;
      existing.evidence = { left_out: dropped, limit };
    } else {
      const f = makeOverflow(ruleId, { root: loc.root, file: loc.file ?? null, page: loc.page ?? null }, message);
      f.evidence = { left_out: dropped, limit };
      overflow.set(k, f);
      list.push(f);
    }
    return false;
  };
}
