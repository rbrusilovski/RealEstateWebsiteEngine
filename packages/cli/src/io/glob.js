// Tiny glob -> RegExp for suppression and acknowledgment targets (plan 6.5, C8).
// Tokens: `**` (any characters, including /), `*` (any characters except /), `?` (one character except /).
// Every other regex metacharacter is escaped.

export const MAX_GLOB_LENGTH = 256;

export class GlobError extends Error {}

/** @param {string} pattern */
export function globToRegExp(pattern) {
  if (typeof pattern !== 'string') throw new GlobError('glob pattern must be a string');
  if (pattern.length > MAX_GLOB_LENGTH) throw new GlobError(`glob pattern longer than ${MAX_GLOB_LENGTH} characters`);
  // Collapse repeated ** segments: **/**/** -> **, *** -> **
  let p = pattern.replace(/\*{3,}/g, '**');
  while (p.includes('**/**')) p = p.replace('**/**', '**');
  let re = '';
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i];
    if (c === '*') {
      if (p[i + 1] === '*') {
        if (p[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i += 1; }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[\\^$.|+()[\]{}\-/]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

/** True when `value` matches the glob `pattern`. */
export function matchGlob(pattern, value) {
  if (typeof value !== 'string') return false;
  return globToRegExp(pattern).test(value);
}
