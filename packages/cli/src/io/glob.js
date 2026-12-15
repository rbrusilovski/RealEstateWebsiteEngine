// Tiny glob matcher for suppression and acknowledgment targets (plan 6.5, C8).
// Tokens: `**/` (zero or more whole directories), `**` (any characters, including /),
// `*` (any characters except /), `?` (one character except /). Every other character is literal.
//
// J1-17: matching never uses a RegExp. A compiled pattern is matched by dynamic programming over
// (token, position): at most (tokens + 1) × (value length + 1) steps, with no backtracking, so a
// pattern such as `*a*a*a…*b` cannot hang `check`.

export const MAX_GLOB_LENGTH = 256;

export class GlobError extends Error {}

// Validate and normalise a pattern: three or more stars -> two; repeated double-star directories collapse.
function normalise(pattern) {
  if (typeof pattern !== 'string') throw new GlobError('glob pattern must be a string');
  if (pattern.length > MAX_GLOB_LENGTH) throw new GlobError(`glob pattern longer than ${MAX_GLOB_LENGTH} characters`);
  let p = pattern.replace(/\*{3,}/g, '**');
  while (p.includes('**/**')) p = p.replace('**/**', '**');
  return p;
}

const LIT = 0;
const ONE = 1; // ?
const STAR = 2; // *
const ANY = 3; // ** (not followed by /)
const DIRS = 4; // ** followed by /

/** @param {string} p normalised pattern */
function tokenize(p) {
  const tokens = [];
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i];
    if (c === '*') {
      if (p[i + 1] === '*') {
        if (p[i + 2] === '/') { tokens.push({ t: DIRS }); i += 2; } else { tokens.push({ t: ANY }); i += 1; }
      } else {
        tokens.push({ t: STAR });
      }
    } else if (c === '?') {
      tokens.push({ t: ONE });
    } else {
      tokens.push({ t: LIT, c });
    }
  }
  return tokens;
}

/**
 * Compile a glob once; the returned function tests a value in O(tokens x length).
 * @param {string} pattern
 * @returns {(value: unknown) => boolean}
 */
export function compileGlob(pattern) {
  const tokens = tokenize(normalise(pattern));
  const T = tokens.length;
  return (value) => {
    if (typeof value !== 'string') return false;
    const V = value.length;
    // next[v]: tokens[t+1..] match value[v..]; cur[v]: tokens[t..] match value[v..].
    let next = new Uint8Array(V + 1);
    let cur = new Uint8Array(V + 1);
    next[V] = 1; // empty pattern matches only the empty rest
    for (let t = T - 1; t >= 0; t -= 1) {
      const tok = tokens[t];
      cur.fill(0);
      if (tok.t === LIT) {
        for (let v = 0; v < V; v += 1) cur[v] = value[v] === tok.c ? next[v + 1] : 0;
      } else if (tok.t === ONE) {
        for (let v = 0; v < V; v += 1) cur[v] = value[v] !== '/' ? next[v + 1] : 0;
      } else if (tok.t === STAR) {
        cur[V] = next[V];
        for (let v = V - 1; v >= 0; v -= 1) cur[v] = next[v] || (value[v] !== '/' && cur[v + 1]) ? 1 : 0;
      } else if (tok.t === ANY) {
        cur[V] = next[V];
        for (let v = V - 1; v >= 0; v -= 1) cur[v] = next[v] || cur[v + 1] ? 1 : 0;
      } else {
        // DIRS: match nothing, or any characters ending in '/'.
        let slashAhead = 0; // some k >= v with value[k] === '/' and next[k + 1]
        cur[V] = next[V];
        for (let v = V - 1; v >= 0; v -= 1) {
          if (value[v] === '/' && next[v + 1]) slashAhead = 1;
          cur[v] = next[v] || slashAhead ? 1 : 0;
        }
      }
      [next, cur] = [cur, next];
    }
    return next[0] === 1;
  };
}

/**
 * Reference translation of a glob to a RegExp. Not used for matching (J1-17: a RegExp can
 * backtrack exponentially); kept to document the semantics and to cross-check compileGlob in tests.
 * @param {string} pattern
 */
export function globToRegExp(pattern) {
  const p = normalise(pattern);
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

/** True when `value` matches the glob `pattern` (compiles on each call; prefer compileGlob in loops). */
export function matchGlob(pattern, value) {
  return compileGlob(pattern)(value);
}
