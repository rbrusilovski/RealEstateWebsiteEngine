// TODO detection (C7): every string value of entries, intake and brief, plus Markdown bodies.

/** A `TODO:` marker followed by text, anywhere in a string (not inside a longer word). */
export const TODO_TEXT_RE = /(?:^|[^A-Za-z0-9_])TODO:\s*\S/;

/**
 * Every string value under `value` that contains a TODO marker.
 * @returns {Array<{ path: Array<string|number>, value: string }>}
 */
export function findTodos(value, path = []) {
  const out = [];
  const visit = (v, p) => {
    if (typeof v === 'string') { if (TODO_TEXT_RE.test(v)) out.push({ path: p, value: v }); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => visit(x, [...p, i])); return; }
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      for (const [k, x] of Object.entries(v)) visit(x, [...p, k]);
    }
  };
  visit(value, path);
  return out;
}

/**
 * Lines of a Markdown body that contain a TODO marker.
 * @param {string} body
 * @param {number} startLine 1-based line number of the body's first line in the file
 * @returns {Array<{ line: number, text: string }>}
 */
export function findBodyTodos(body, startLine = 1) {
  const out = [];
  String(body ?? '').split(/\r?\n/).forEach((text, i) => {
    if (TODO_TEXT_RE.test(text)) out.push({ line: startLine + i, text: text.trim() });
  });
  return out;
}

/** TODOs of a loaded site document `{ raw, body?, bodyStartLine?, locate }`. */
export function documentTodos(doc) {
  const values = findTodos(doc.raw).map((t) => ({ ...t, ...doc.locate(t.path) }));
  const body = doc.body !== undefined ? findBodyTodos(doc.body, doc.bodyStartLine).map((t) => ({ path: [], value: t.text, line: t.line, column: null, inBody: true })) : [];
  return [...values, ...body];
}
