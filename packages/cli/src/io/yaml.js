// YAML parsing with positions (plan 4, C17). Any document error or warning is a parse error.
import fs from 'node:fs';
import { parseDocument, LineCounter, isMap, isSeq, isScalar } from 'yaml';

export const MAX_ALIAS_COUNT = 100;

/**
 * @typedef {{ message: string, code: string, line: number|null, column: number|null }} YamlError
 * @typedef {{ ok: boolean, value: any, errors: YamlError[], locate: (path: PropertyKey[]) => { line: number|null, column: number|null } }} YamlResult
 */

function posOf(err, lineCounter, lineOffset) {
  const off = Array.isArray(err.pos) ? err.pos[0] : undefined;
  if (typeof off !== 'number') return { line: null, column: null };
  const { line, col } = lineCounter.linePos(off);
  return { line: line + lineOffset, column: col };
}

/**
 * Parse YAML text. `lineOffset` shifts reported lines (frontmatter after the opening fence).
 * @param {string} text
 * @param {{ lineOffset?: number }} [opts]
 * @returns {YamlResult}
 */
export function parseYamlText(text, { lineOffset = 0 } = {}) {
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { lineCounter, uniqueKeys: true, prettyErrors: true });
  const errors = [...doc.errors, ...doc.warnings].map((e) => ({
    message: String(e.message).split('\n')[0],
    code: e.code ?? 'YAML_ERROR',
    ...posOf(e, lineCounter, lineOffset),
  }));

  const locate = (path) => {
    let node = doc.contents;
    let best = node?.range ? node.range[0] : 0;
    for (const seg of path) {
      if (isMap(node)) {
        const pair = node.items.find((p) => (isScalar(p.key) ? String(p.key.value) : String(p.key)) === String(seg));
        if (!pair) break;
        if (pair.key?.range) best = pair.key.range[0];
        node = pair.value;
        if (!isMap(node) && !isSeq(node) && node?.range) best = pair.key?.range ? pair.key.range[0] : node.range[0];
      } else if (isSeq(node)) {
        const item = node.items[Number(seg)];
        if (!item) break;
        if (item.range) best = item.range[0];
        node = item;
      } else {
        break;
      }
    }
    if (typeof best !== 'number') return { line: null, column: null };
    const { line, col } = lineCounter.linePos(best);
    return { line: line + lineOffset, column: col };
  };

  if (errors.length > 0) return { ok: false, value: undefined, errors, locate };
  try {
    const value = doc.toJS({ maxAliasCount: MAX_ALIAS_COUNT });
    return { ok: true, value, errors: [], locate };
  } catch (e) {
    return { ok: false, value: undefined, errors: [{ message: String(e.message).split('\n')[0], code: 'ALIAS_LIMIT', line: null, column: null }], locate };
  }
}

/** Read and parse a YAML file. */
export function parseYamlFile(file, opts) {
  return parseYamlText(fs.readFileSync(file, 'utf8'), opts);
}
