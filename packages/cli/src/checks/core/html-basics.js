// core.html-basics (plan 6.7): HTML-PARSE, HTML-PARSE-ERROR, HTML-LANG, HTML-ONE-H1.

/** Depth-first element walk over a parse5 tree (document structure only: no <template> content). */
function* elements(node) {
  for (const child of node.childNodes ?? []) {
    if (child.tagName) yield child;
    // J1-16: <template> content (child.content) is inert, not document structure; it is not walked.
    yield* elements(child);
  }
}

const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const startOf = (el) => el.sourceCodeLocation?.startTag ?? el.sourceCodeLocation ?? null;

/** Source text of an element's start tag, for excerpts. */
function excerptOf(page, el) {
  const loc = el.sourceCodeLocation;
  if (!loc) return null;
  return page.html.slice(loc.startOffset, Math.min(loc.endOffset, loc.startOffset + 120));
}

/** Parse error codes that only restate a quirks-mode doctype (reported once as HTML-PARSE). */
const DOCTYPE_CODE = /doctype/;

export const htmlBasics = {
  id: 'core.html-basics',
  title: 'HTML basics',
  tags: ['core', 'html', 'seo', 'a11y'],
  inputs: ['dist'],
  rules: ['HTML-PARSE', 'HTML-PARSE-ERROR', 'HTML-LANG', 'HTML-ONE-H1'],
  run(ctx) {
    for (const page of ctx.dist.pages) {
      const base = { root: 'dist', file: page.file, page: page.urlPath };
      if (!page.utf8) {
        ctx.report('HTML-PARSE', { message: 'File is not valid UTF-8', location: { ...base, line: 1 } });
        continue;
      }
      if (page.html.trim() === '') {
        ctx.report('HTML-PARSE', { message: 'File is empty', location: { ...base, line: 1 } });
        continue;
      }
      const doc = page.tree();
      const quirks = doc.mode === 'quirks' || doc.mode === 'limited-quirks';
      if (quirks) {
        ctx.report('HTML-PARSE', {
          message: `Page parses in ${doc.mode} mode (missing or legacy doctype)`,
          location: { ...base, line: 1, column: 1, selector: 'html' },
          evidence: { mode: doc.mode },
        });
      }
      const ordinals = new Map();
      for (const e of page.parseErrors()) {
        if (quirks && DOCTYPE_CODE.test(e.code)) continue;
        // J1-21: the key is the parse5 code plus its ordinal on the page, so ids survive edits above.
        const n = (ordinals.get(e.code) ?? 0) + 1;
        ordinals.set(e.code, n);
        ctx.report('HTML-PARSE-ERROR', {
          message: `HTML parse error ${e.code} at line ${e.line}, column ${e.col}`,
          location: { ...base, line: e.line, column: e.col },
          evidence: { code: e.code, line: e.line, col: e.col },
          key: `${e.code}:${n}`,
        });
      }
      const all = [...elements(doc)];
      const html = all.find((el) => el.tagName === 'html');
      const lang = html ? attr(html, 'lang') : undefined;
      if (!lang || !lang.trim()) {
        const s = html ? startOf(html) : null;
        ctx.report('HTML-LANG', {
          message: lang === undefined ? 'The <html> element has no lang attribute' : 'The <html> element has an empty lang attribute',
          location: { ...base, line: s?.startLine ?? 1, column: s?.startCol ?? null, selector: 'html', excerpt: html ? excerptOf(page, html) : null },
        });
      }
      const h1s = all.filter((el) => el.tagName === 'h1');
      if (h1s.length !== 1) {
        const el = h1s[1] ?? null;
        const s = el ? startOf(el) : null;
        ctx.report('HTML-ONE-H1', {
          message: h1s.length === 0 ? 'Page has no <h1> element; expected exactly 1' : `Page has ${h1s.length} <h1> elements; expected exactly 1`,
          location: { ...base, line: s?.startLine ?? null, column: s?.startCol ?? null, selector: 'h1', excerpt: el ? excerptOf(page, el) : null },
          evidence: { count: h1s.length },
        });
      }
    }
  },
};
