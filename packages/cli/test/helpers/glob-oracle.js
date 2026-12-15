// Test-only oracle (J2-9): reference translation of a glob to a RegExp, used to cross-check compileGlob
// (J1-17). Never used for matching in production: a RegExp can backtrack exponentially.
import { normaliseGlob } from '../../src/io/glob.js';

/** @param {string} pattern */
export function globToRegExp(pattern) {
  const p = normaliseGlob(pattern);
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
  return new RegExp(`^${re}$`, 's');
}
