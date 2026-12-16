// compliance.altered-images (Phase 2 Step 5.3; scope from marks since Stage 7 Step 7.7): digitally altered listing
// images (niche report §4.8; N48). An altered or virtually staged image needs a visible label saying so ("Virtually
// staged" / "Digitally altered") and a link to the unaltered original, next to it. "Next to it" comes from the
// scope marks (docs/contracts/compliance-markup.md § Altered images and § Scope marks; D-017, D-018): inside the
// innermost visible container carrying `data-re-altered` (a `<figure>`), the label and the link must sit in that
// container; an image in no container mark is judged with the two readings, its run (`sameRun`) and the page, and
// a defect that depends on the reading is the confirm twin. Rules:
//   CA-ALTERED-IMAGE           (states/CA.yaml, blocker; AB 723, B&P §10140.8) for a site licensed in California.
//   CA-ALTERED-IMAGE-UNMARKED  (states/CA.yaml, confirm twin, D-019) outside every container mark, when the label
//                              or link is on the page but not in the image's run.
//   ALTERED-IMAGE              (federal.yaml, warn; NAR SoP 12-10) everywhere else (`exclude_states: [CA]`); it
//                              keeps its id outside the marks, with `evidence.reading: 'unmarked'`.
// A run in which the California rule is in scope reports only it (a CA+TX site gets the blocker, not both; a run
// without --site has every rule in scope, so the stricter California rule is reported, fail closed).
//
// Which images are altered: every visible `data-re-altered` image (the mark on an `<img>`, or the images inside a
// marked `<figure>` or other container; a marked element holding no image stands for the image itself), and, with
// --site, every visible `<img>` whose file matches a content image with `altered: true` (same file name; the
// extension and any build hash after the first "." are ignored).
import path from 'node:path';
import { toPointer } from '../../util/pointer.js';
import {
  elements, isHidden, lineText, locationOf, markScope, marked, pageKind, rulePagesInclude, sameRun, scopeVerdict,
} from './markup.js';
import { phrasesIn } from './idx.js';
import { targetProblem } from './required-links.js';

export const ALTERED_IMAGES_PLUGIN_ID = 'compliance.altered-images';
export const ALTERED_RULES = Object.freeze({ ca: 'CA-ALTERED-IMAGE', general: 'ALTERED-IMAGE' });
/** Confirm twin of each scope-dependent blocker (D-019; the ALTERED-IMAGE warn keeps its id), keyed by the base rule:
 * declared in `rules` only, with no paramsSchemas entry (a twin has no params; the producer reads the base rule's)
 * and outside the rule lists `run` loops over. */
export const ALTERED_TWINS = Object.freeze({ [ALTERED_RULES.ca]: `${ALTERED_RULES.ca}-UNMARKED` });

const phrases = (z) => z.array(z.string().min(1)).min(1);
const shape = (z) => z.strictObject({ label_phrases: phrases(z), original_link_words: phrases(z) });
const paramsSchemas = { [ALTERED_RULES.ca]: shape, [ALTERED_RULES.general]: shape };

const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const NEVER_TEXT = new Set(['script', 'style', 'template', 'noscript', 'iframe', 'object', 'head', 'title']);
const contains = (outer, inner) => {
  for (let n = inner; n; n = n.parentNode) if (n === outer) return true;
  return false;
};

/** Lower-cased file name of an image or link address up to its first ".", query and fragment dropped; null when none. */
export function fileStem(src) {
  const name = String(src ?? '').trim().split(/[?#]/)[0].split('/').pop() ?? '';
  const stem = name.split('.')[0].toLowerCase();
  return stem === '' ? null : stem;
}

/**
 * Visible text of an element without image `alt` text (an image's description is not a label shown next to it).
 * @param {any} node
 */
export function textWithoutAlt(node) {
  let s = '';
  const walk = (n) => {
    for (const c of n.childNodes ?? []) {
      if (c.nodeName === '#text') s += c.value;
      else if (c.tagName && !NEVER_TEXT.has(c.tagName) && !isHidden(c)) {
        s += ' ';
        walk(c);
        s += ' ';
      }
    }
  };
  if (node.tagName && isHidden(node)) return '';
  walk(node);
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Content images marked `altered: true` in the site's valid entries (any collection): `{ stem, src, original_url,
 * file, field }`.
 * @param {any} site loaded SiteModel (or null)
 */
export function contentAlteredImages(site) {
  const out = [];
  const walk = (v, p, entry) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...p, i], entry));
    else if (v && typeof v === 'object') {
      if (typeof v.src === 'string' && v.altered === true && fileStem(v.src)) {
        out.push({ stem: fileStem(v.src), src: v.src, original_url: v.original_url ?? null, file: entry.file, field: toPointer(p) });
      }
      for (const [k, x] of Object.entries(v)) if (x && typeof x === 'object') walk(x, [...p, k], entry);
    }
  };
  for (const list of site?.entries?.values() ?? []) for (const entry of list) if (entry.data) walk(entry.data, [], entry);
  return out;
}

const isImage = (el) => el.tagName === 'img' || el.tagName === 'svg' || (el.tagName === 'input' && (attr(el, 'type') ?? '').toLowerCase() === 'image');

/**
 * Altered images on a page: `{ element, source, content }`, source `markup` (a `data-re-altered` mark) or
 * `content` (an unmarked `<img>` matching a content image with `altered: true`); `content` is that content image
 * (also for a marked image whose file matches one), else null.
 * @param {any} page
 * @param {Array<{ stem: string }>} [contentImages]
 */
export function alteredImages(page, contentImages = []) {
  const byStem = new Map(contentImages.map((c) => [c.stem, c]));
  const match = (el) => (el.tagName === 'img' ? byStem.get(fileStem(attr(el, 'src'))) ?? null : null);
  const out = [];
  const seen = new Set();
  for (const mark of marked(page, 'altered')) {
    const imgs = isImage(mark) ? [mark] : [...elements(mark)].filter((e) => isImage(e) && !isHidden(e));
    for (const el of imgs.length > 0 ? imgs : [mark]) {
      if (seen.has(el)) continue;
      seen.add(el);
      out.push({ element: el, source: 'markup', content: match(el) });
    }
  }
  if (byStem.size > 0) {
    for (const el of elements(page.tree())) {
      if (el.tagName !== 'img' || seen.has(el) || isHidden(el)) continue;
      const c = match(el);
      if (c) {
        seen.add(el);
        out.push({ element: el, source: 'content', content: c });
      }
    }
  }
  return out.sort((a, b) => (a.element.sourceCodeLocation?.startOffset ?? 0) - (b.element.sourceCodeLocation?.startOffset ?? 0));
}

/**
 * Altered-image labels on a page. With any visible `data-re-altered-label` mark, only marks count (a mark whose
 * text holds none of the phrases is returned under `unlabelled`); otherwise the innermost visible elements whose
 * text (image `alt` text excluded) holds a phrase.
 * @returns {{ labels: any[], unlabelled: any[], marked: boolean }}
 */
export function alteredLabels(page, labelPhrases) {
  const marks = marked(page, 'altered-label');
  const holds = (el) => phrasesIn(textWithoutAlt(el), labelPhrases).length > 0;
  if (marks.length > 0) return { labels: marks.filter(holds), unlabelled: marks.filter((m) => !holds(m)), marked: true };
  const body = [...elements(page.tree())].find((e) => e.tagName === 'body');
  if (!body) return { labels: [], unlabelled: [], marked: false };
  const holders = [...elements(body)].filter((el) => !NEVER_TEXT.has(el.tagName) && !isHidden(el) && holds(el));
  return { labels: holders.filter((el) => !holders.some((h) => h !== el && contains(el, h))), unlabelled: [], marked: false };
}

/**
 * Candidate links to the original of one image: with any visible `data-re-original-link` mark on the page, the
 * marks (the `<a href>` itself or the first visible one inside; a mark with none has no target); otherwise the
 * visible `<a href>` whose text holds one of `words` or whose address is the content image's `original_url` (same
 * file). Each with `opens` (as required links: an http(s) address or a file of the built site).
 */
export function originalLinks(page, { words, original = null, files }) {
  const marks = marked(page, 'original-link');
  const link = (el) => (el.tagName === 'a' && attr(el, 'href') !== undefined ? el : [...elements(el)].find((e) => e.tagName === 'a' && attr(e, 'href') !== undefined && !isHidden(e)) ?? null);
  const judge = (element, a) => ({ element, href: a ? attr(a, 'href') : null, opens: !!a && targetProblem(attr(a, 'href'), page.urlPath, files) === null });
  if (marks.length > 0) return { marked: true, links: marks.map((m) => judge(m, link(m))) };
  const stem = original ? fileStem(original) : null;
  const anchors = [...elements(page.tree())].filter((e) => e.tagName === 'a' && attr(e, 'href') !== undefined && !isHidden(e));
  return {
    marked: false,
    links: anchors.filter((a) => phrasesIn(lineText(a), words).length > 0 || (stem && fileStem(attr(a, 'href')) === stem)).map((a) => judge(a, a)),
  };
}

/**
 * The scope of one altered image (contract § Altered images): the innermost visible container above it carrying
 * `data-re-altered` (never the `<img>` itself), or, for a marked element holding no image, that element; null
 * when the image sits in no container mark (marked on itself, or matched from content).
 * @param {{ element: any }} image
 * @returns {any|null}
 */
export function imageScope(image) {
  const el = image.element;
  return isImage(el) ? markScope(el.parentNode, 'altered') : markScope(el, 'altered');
}

/**
 * The verdict for one altered image. Pure. Each of the label and the original link (one that opens) is a
 * requirement (`no-label`, `no-original-link` when missing). Inside a container mark (`imageScope`) only the
 * container counts: `reading: 'marked'`, verdict `rule` when anything is missing there, else `pass`. Outside
 * every container mark each is a missing requirement judged with the two readings (§ Scope marks): narrow, it
 * shares the image's run (`sameRun`); wide, it is anywhere on the page; the verdict is `scopeVerdict`'s. `problems`
 * is what is missing from the reading that decides (the container, else the narrow reading).
 * @returns {{ reading: 'marked'|'unmarked', verdict: 'pass'|'rule'|'unmarked', problems: string[],
 *   narrow?: { missing: string[] }, wide?: { missing: string[] } }}
 */
export function imageProblems(image, labels, links) {
  const missing = (near) => [
    ...(labels.some((l) => near(l)) ? [] : ['no-label']),
    ...(links.some((l) => l.opens && near(l.element)) ? [] : ['no-original-link']),
  ];
  const container = imageScope(image);
  if (container) {
    const problems = missing((n) => contains(container, n));
    return { reading: 'marked', verdict: problems.length > 0 ? 'rule' : 'pass', problems };
  }
  const narrow = missing((n) => sameRun(image.element, n));
  const wide = missing(() => true);
  const verdict = scopeVerdict({ strict: narrow.length > 0, lenient: wide.length > 0 });
  return { reading: 'unmarked', verdict, problems: narrow, narrow: { missing: narrow }, wide: { missing: wide } };
}

const PROBLEM_TEXT = {
  'no-label': 'no "Virtually staged" or "Digitally altered" label next to it',
  'no-original-link': 'no link to the unaltered original next to it',
};
const PART_TEXT = { 'no-label': 'its "Virtually staged" or "Digitally altered" label', 'no-original-link': 'its link to the unaltered original' };

function checkPages(ctx) {
  const ruleId = ctx.applies(ALTERED_RULES.ca) ? ALTERED_RULES.ca : ctx.applies(ALTERED_RULES.general) ? ALTERED_RULES.general : null;
  if (!ruleId) return;
  const rule = ctx.rules.get(ruleId);
  const contentImages = contentAlteredImages(ctx.site);
  const files = new Set(ctx.dist.files.map((f) => f.file.split(path.sep).join('/')));
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    if (!rulePagesInclude(rule, kind)) continue;
    const images = alteredImages(page, contentImages);
    if (images.length === 0) continue;
    const { labels, unlabelled, marked: labelsMarked } = alteredLabels(page, rule.params.label_phrases);
    images.forEach((image, i) => {
      const { links, marked: linksMarked } = originalLinks(page, { words: rule.params.original_link_words, original: image.content?.original_url, files });
      const result = imageProblems(image, labels, links);
      if (result.verdict === 'pass') return;
      const { problems, reading } = result;
      const id = ruleId === ALTERED_RULES.ca && result.verdict === 'unmarked' ? ALTERED_TWINS[ALTERED_RULES.ca] : ruleId;
      const src = attr(image.element, 'src') ?? null;
      const state = ruleId === ALTERED_RULES.ca ? ' (California, AB 723)' : '';
      const message = reading === 'marked' || result.verdict === 'rule'
        ? `The altered image ${src ? `${src} ` : ''}on ${page.urlPath} has ${problems.map((p) => PROBLEM_TEXT[p]).join(' and ')}${state}.`
        : `The altered image ${src ? `${src} ` : ''}on ${page.urlPath} sits in no data-re-altered container, and ${problems.map((p) => PART_TEXT[p]).join(' and ')} ${problems.length > 1 ? 'are' : 'is'} on the page but not in its own block of text${state}: mark the image's figure as the template does, or have the broker of record confirm ${problems.length > 1 ? 'they sit' : 'it sits'} next to the image.`;
      ctx.report(id, {
        message,
        location: { root: 'dist', file: page.file, page: page.urlPath, ...locationOf(image.element) },
        key: `img${i + 1}`,
        evidence: {
          problems,
          reading,
          ...(reading === 'unmarked' ? { narrow: result.narrow, wide: result.wide } : {}),
          src,
          image: image.source,
          content_file: image.content?.file ?? null,
          content_field: image.content?.field ?? null,
          original_url: image.content?.original_url ?? null,
          labels_marked: labelsMarked,
          marked_labels_without_phrase: unlabelled.length,
          links_marked: linksMarked,
          page_kind: kind,
        },
      });
    });
  }
}

export const alteredImagesPlugin = {
  id: ALTERED_IMAGES_PLUGIN_ID,
  title: 'Altered listing images: label and link to the original',
  tags: ['compliance', 'altered-images'],
  // No required input: marked images are checked with or without --site; with --site, content images with
  // `altered: true` are found by file and the site's states choose the rule.
  inputs: [],
  commands: ['check'],
  rules: [...Object.values(ALTERED_RULES), ...Object.values(ALTERED_TWINS)],
  paramsSchemas,
  run(ctx) {
    if (ctx.dist) checkPages(ctx);
  },
};
