// Split `---` YAML frontmatter from a Markdown body (plan 4, C17): strips a UTF-8 BOM, accepts CRLF.
import { parseYamlText } from './yaml.js';

const OPEN_RE = /^---[ \t]*\r?\n/;

/**
 * @param {string} text
 * @returns {{ hasFrontmatter: boolean, yamlText: string, body: string, yamlStartLine: number, bodyStartLine: number }}
 */
export function splitFrontmatter(text) {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const open = OPEN_RE.exec(src);
  if (!open) return { hasFrontmatter: false, yamlText: '', body: src, yamlStartLine: 0, bodyStartLine: 1 };
  const rest = src.slice(open[0].length);
  const close = /(^|\r?\n)---[ \t]*(\r?\n|$)/.exec(rest);
  if (!close) return { hasFrontmatter: false, yamlText: '', body: src, yamlStartLine: 0, bodyStartLine: 1 };
  const yamlText = rest.slice(0, close.index + (close[1] ? close[1].length : 0));
  const body = rest.slice(close.index + close[0].length);
  const yamlLines = yamlText === '' ? 0 : yamlText.split(/\r?\n/).length - (yamlText.endsWith('\n') ? 1 : 0);
  return { hasFrontmatter: true, yamlText, body, yamlStartLine: 2, bodyStartLine: 2 + yamlLines + 1 };
}

/**
 * Parse frontmatter YAML with line numbers relative to the whole file.
 * @param {string} text
 * @param {{ maxAliasCount?: number }} [opts] passed to parseYamlText
 */
export function parseFrontmatter(text, opts = {}) {
  const split = splitFrontmatter(text);
  if (!split.hasFrontmatter) return { ...split, yaml: null };
  const yaml = parseYamlText(split.yamlText, { ...opts, lineOffset: split.yamlStartLine - 1 });
  return { ...split, yaml };
}
