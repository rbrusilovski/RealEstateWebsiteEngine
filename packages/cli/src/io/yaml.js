// YAML parsing with positions (plan 4, C17). Any document error or warning is a parse error.
import { parseDocument, LineCounter, isMap, isSeq, isScalar, isAlias, visit } from 'yaml';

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

/** Site documents (content, intake, brief, suppressions) allow no YAML aliases at all (J2-11). */
export const SITE_YAML = Object.freeze({ maxAliasCount: 0 });

/**
 * Parse YAML text. `lineOffset` shifts reported lines (frontmatter after the opening fence).
 * `maxAliasCount: 0` refuses every alias (`*name`) with a parse error at the first one (J2-11).
 * @param {string} text
 * @param {{ lineOffset?: number, maxAliasCount?: number }} [opts]
 * @returns {YamlResult}
 */
export function parseYamlText(text, { lineOffset = 0, maxAliasCount = MAX_ALIAS_COUNT } = {}) {
  const lineCounter = new LineCounter();
  // J1-27: YAML 1.2 core schema only; no YAML 1.1 types (timestamp, binary, set, omap, yes/no booleans).
  // An explicit tag the core schema does not know (`!!timestamp`, `!!binary`, `!!set`, …) is a
  // TAG_RESOLVE_FAILED warning, which is a parse error here.
  const doc = parseDocument(text, { lineCounter, uniqueKeys: true, prettyErrors: true, version: '1.2', schema: 'core', resolveKnownTags: false });
  const errors = [...doc.errors, ...doc.warnings].map((e) => ({
    message: String(e.message).split('\n')[0],
    code: e.code ?? 'YAML_ERROR',
    ...posOf(e, lineCounter, lineOffset),
  }));
  const directive = doc.directives?.yaml;
  if (directive?.explicit && directive.version !== '1.2' && !errors.some((e) => e.code === 'BAD_DIRECTIVE')) {
    const at = /^%YAML\b/m.exec(text);
    const pos = at ? lineCounter.linePos(at.index) : null;
    errors.unshift({
      message: `%YAML ${directive.version} directive: only YAML 1.2 is accepted`,
      code: 'YAML_VERSION',
      line: pos ? pos.line + lineOffset : null,
      column: pos ? pos.col : null,
    });
  }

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

  if (errors.length === 0 && maxAliasCount === 0) {
    let alias = null;
    visit(doc, { Alias: (_k, node) => { alias = node; return visit.BREAK; } });
    if (alias && isAlias(alias)) {
      const off = Array.isArray(alias.range) ? alias.range[0] : null;
      const pos = typeof off === 'number' ? lineCounter.linePos(off) : null;
      errors.push({
        message: `YAML alias *${alias.source} is not allowed in this file (anchors and aliases are not supported in site files)`,
        code: 'ALIAS_DISALLOWED',
        line: pos ? pos.line + lineOffset : null,
        column: pos ? pos.col : null,
      });
    }
  }
  if (errors.length > 0) return { ok: false, value: undefined, errors, locate };
  try {
    const value = doc.toJS({ maxAliasCount });
    return { ok: true, value, errors: [], locate };
  } catch (e) {
    return { ok: false, value: undefined, errors: [{ message: String(e.message).split('\n')[0], code: 'ALIAS_LIMIT', line: null, column: null }], locate };
  }
}
