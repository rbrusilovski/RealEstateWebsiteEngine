// Text normalisation shared by findings and reporters.

/**
 * Replace every run of line breaks, together with the white space around it, by one space. Linear
 * time (J1-28): the text is split on line-break runs and each piece is trimmed, instead of a
 * `\s*[\r\n]+\s*` pattern, which rescans a long run of spaces from every start position. Pieces that
 * are only white space merge into the surrounding break, as with that pattern.
 * @param {string} s
 * @param {RegExp} [breaks] pattern (not global) for one run of line breaks
 * @returns {string}
 */
export function collapseLineBreaks(s, breaks = /[\r\n]+/) {
  const parts = s.split(breaks);
  if (parts.length === 1) return s;
  const last = parts.length - 1;
  const kept = [];
  parts.forEach((part, i) => {
    if (i === 0) kept.push(part.trimEnd());
    else if (i === last) kept.push(part.trimStart());
    else if (part.trim() !== '') kept.push(part.trim());
  });
  return kept.join(' ');
}
