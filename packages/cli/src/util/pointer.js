// JSON Pointer (RFC 6901) for finding `location.field` values.

/** @param {ReadonlyArray<PropertyKey>} path */
export function toPointer(path) {
  if (!path || path.length === 0) return null;
  return path.map((k) => `/${String(k).replace(/~/g, '~0').replace(/\//g, '~1')}`).join('');
}
