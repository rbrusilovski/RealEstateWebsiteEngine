// Cross-entry references (plan 6.6 CONTENT-REF, C11).

/**
 * Reference fields per collection: path (with `*` for every array item) and target collection.
 * @type {Readonly<Record<string, ReadonlyArray<{ path: string[], target: string }>>>}
 */
export const REF_FIELDS = Object.freeze({
  site: [
    { path: ['identity', 'primary_people', '*'], target: 'people' },
    { path: ['identity', 'team', 'members', '*'], target: 'people' },
  ],
  listings: [
    { path: ['agent'], target: 'people' },
    { path: ['neighborhood'], target: 'neighborhoods' },
  ],
  claims: [{ path: ['person'], target: 'people' }],
  reviews: [{ path: ['person'], target: 'people' }],
  posts: [{ path: ['author'], target: 'people' }],
  'market-reports': [{ path: ['author'], target: 'people' }],
});

/** Expand a pattern path against a value: yields [concretePath, value] for every match. */
export function* resolvePattern(value, pattern, prefix = []) {
  if (pattern.length === 0) { yield [prefix, value]; return; }
  const [head, ...rest] = pattern;
  if (head === '*') {
    if (Array.isArray(value)) for (const [i, v] of value.entries()) yield* resolvePattern(v, rest, [...prefix, i]);
    return;
  }
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.hasOwn(value, head)) {
    yield* resolvePattern(value[head], rest, [...prefix, head]);
  }
}

/**
 * Broken references among loaded entries. Only string values are checked (others are schema issues).
 * References into an `opaque` collection (its directory is a symbolic link, so its ids are unknown) are
 * never reported (J2-6).
 * @param {Map<string, Array<{ id: string, raw: any }>>} entries
 * @param {{ opaque?: Set<string> }} [opts]
 * @returns {Array<{ entry: any, path: Array<string|number>, value: string, target: string }>}
 */
export function brokenRefs(entries, { opaque = new Set() } = {}) {
  const ids = new Map([...entries].map(([c, list]) => [c, new Set(list.map((e) => e.id))]));
  const out = [];
  for (const [collection, fields] of Object.entries(REF_FIELDS)) {
    for (const entry of entries.get(collection) ?? []) {
      for (const f of fields) {
        for (const [p, v] of resolvePattern(entry.raw, f.path)) {
          if (typeof v !== 'string' || opaque.has(f.target)) continue;
          if (!ids.get(f.target)?.has(v)) out.push({ entry, path: p, value: v, target: f.target });
        }
      }
    }
  }
  return out;
}
