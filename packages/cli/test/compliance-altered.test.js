// Phase 2 Step 5.3: the altered-image check (compliance.altered-images; CA-ALTERED-IMAGE and the checklist-only
// CA-AB723-EFFECTIVE-DATE in states/CA.yaml, ALTERED-IMAGE in federal.yaml). An altered image without an adjacent
// label and a link to the original is a blocker for a California site and a warning elsewhere; a labelled and
// linked image passes in both; the AB 723 effective date is listed for California sites only. Stage 7 Step 7.7:
// "adjacent" comes from the data-re-altered container mark; an image in no container is judged with the run and
// the page (CA-ALTERED-IMAGE-UNMARKED, the confirm twin, where only the page has the label or link).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import {
  alteredImagesPlugin, alteredImages, alteredLabels, originalLinks, imageProblems, contentAlteredImages, fileStem,
  textWithoutAlt, imageScope, ALTERED_IMAGES_PLUGIN_ID, ALTERED_RULES, ALTERED_TWINS,
} from '../src/checks/compliance/altered-images.js';
import { pageFromHtml } from '../src/checks/compliance/markup.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const OURS = new Set([...Object.values(ALTERED_RULES), ...Object.values(ALTERED_TWINS)]);
const load = (f) => parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance', f), 'utf8'));
const CA = load('states/CA.yaml');
const FED = load('federal.yaml');
const rule = (doc, id) => doc.rules.find((r) => r.id === id);
const PARAMS = rule(CA, 'CA-ALTERED-IMAGE').params;

const CASES = {
  CA: { fixture: 'altered-ca-no-original', site: 'cove-team-ca', page: 'listings/14-tidepool-lane/index.html', img: '/media/listings/14-tidepool-lane-living-staged.png', rule: 'CA-ALTERED-IMAGE' },
  TX: { fixture: 'altered-tx-no-original', site: 'harbor-solo-tx', page: 'listings/412-heron-way/index.html', img: '/media/listings/412-heron-way-2-staged.png', rule: 'ALTERED-IMAGE' },
};
const FIGURE_RE = /<figure data-re-altered>[\s\S]*?<\/figure>/;
const original = (img) => img.replace('.png', '-original.png');
/** A figure for the case's image; `label` and `link` are inserted in its figcaption (empty strings drop them). */
const figure = (c, { label = '<span data-re-altered-label>Virtually staged.</span>', link = `<a data-re-original-link href="${original(c.img)}">See the original photo</a>` } = {}) => `<figure data-re-altered>\n<img src="${c.img}" alt="A staged room">\n<figcaption>${label} ${link}</figcaption>\n</figure>`;

/**
 * Check a copy of a case's dist with its listing page's figure replaced by `fig` (and `files` written; the
 * original image is always present), against a copy of its client after `editSite(siteDir)`.
 */
async function checkAltered(c, { fig = null, html = null, files = {}, editSite = null, withSite = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-altered-'));
  const site = copyFixture(fixture('clients', c.site), 're-altered-site-');
  try {
    fs.cpSync(fixture('html/compliance', c.fixture, 'dist'), dir, { recursive: true });
    fs.copyFileSync(path.join(dir, c.img), path.join(dir, original(c.img)));
    const pagePath = path.join(dir, c.page);
    if (fig !== null) fs.writeFileSync(pagePath, fs.readFileSync(pagePath, 'utf8').replace(FIGURE_RE, fig));
    if (html !== null) fs.writeFileSync(pagePath, html(fs.readFileSync(pagePath, 'utf8')));
    for (const [f, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      if (content === null) fs.rmSync(path.join(dir, f), { force: true });
      else fs.writeFileSync(path.join(dir, f), content);
    }
    if (editSite) editSite(site);
    const r = await main(['check', dir, ...(withSite ? ['--site', site] : []), '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, findings: report.findings.filter((f) => OURS.has(f.rule)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    removeCopy(site);
  }
}
const summary = (findings) => findings.map((f) => [f.rule, f.severity, f.evidence.problems]);
const readings = (findings) => findings.map((f) => [f.rule, f.evidence.reading, f.evidence.narrow ?? null, f.evidence.wide ?? null]);

// ---- registration and data ----------------------------------------------------------------------------

/** Step 7.3 (D-019): a twin is its base rule's confirm copy: same producer, scope, sources and note; no params. */
function assertTwin(base, twin) {
  assert.ok(base && twin, `${base?.id}: twin missing`);
  assert.equal(twin.id, `${base.id}-UNMARKED`);
  assert.deepEqual([twin.category, twin.check, twin.severity, twin.confidence, twin.non_suppressible, twin.params, twin.last_verified], ['compliance', base.check, 'confirm', 'primary', true, undefined, '2026-12-15'], twin.id);
  assert.deepEqual([twin.applies_to, twin.sources, twin.knowledge], [base.applies_to, base.sources, base.knowledge], twin.id);
  assert.match(twin.verify_note, new RegExp(`^Scope fallback twin of ${base.id} \\(D-017, D-018, D-019`), twin.id);
  assert.match(twin.fix, /template/, twin.id);
  assert.match(twin.fix, /acknowledge.*target naming the page/, twin.id);
}

test('compliance.altered-images is registered for check with its two rules, the CA twin and no required input', () => {
  assert.ok(defaultPlugins.includes(alteredImagesPlugin));
  assert.deepEqual([alteredImagesPlugin.id, alteredImagesPlugin.inputs, alteredImagesPlugin.commands, alteredImagesPlugin.tags], [ALTERED_IMAGES_PLUGIN_ID, [], ['check'], ['compliance', 'altered-images']]);
  // Step 7.3: the CA-ALTERED-IMAGE-UNMARKED twin is declared with no params schema; the ALTERED-IMAGE warn has none.
  assert.deepEqual([...alteredImagesPlugin.rules].sort(), ['ALTERED-IMAGE', 'CA-ALTERED-IMAGE', 'CA-ALTERED-IMAGE-UNMARKED']);
  assert.deepEqual(Object.keys(alteredImagesPlugin.paramsSchemas).sort(), ['ALTERED-IMAGE', 'CA-ALTERED-IMAGE']);
  assert.deepEqual(ALTERED_TWINS, { 'CA-ALTERED-IMAGE': 'CA-ALTERED-IMAGE-UNMARKED' });
  assertTwin(rule(CA, 'CA-ALTERED-IMAGE'), rule(CA, 'CA-ALTERED-IMAGE-UNMARKED'));
});

test('data: CA-ALTERED-IMAGE blocks in CA (AB 723 [P]); the effective date is checklist-only; ALTERED-IMAGE warns elsewhere', () => {
  const ca = rule(CA, 'CA-ALTERED-IMAGE');
  assert.deepEqual([ca.check, ca.severity, ca.confidence, ca.applies_to.states, ca.non_suppressible], [ALTERED_IMAGES_PLUGIN_ID, 'blocker', 'primary', ['CA'], true]);
  assert.deepEqual([ca.sources[0].url, ca.sources[0].evidence_label], ['https://calmatters.digitaldemocracy.org/bills/ca_202520260ab723', 'P']);
  const date = rule(CA, 'CA-AB723-EFFECTIVE-DATE');
  assert.deepEqual([date.check, date.severity, date.confidence, date.applies_to.states], ['engine.checklist', 'info', 'unverified', ['CA']]);
  const gen = rule(FED, 'ALTERED-IMAGE');
  assert.deepEqual([gen.check, gen.severity, gen.confidence, gen.applies_to.exclude_states], [ALTERED_IMAGES_PLUGIN_ID, 'warn', 'primary', ['CA']]);
  assert.deepEqual(gen.params, ca.params, 'the same label and link everywhere (niche §4.8)');
  assert.deepEqual(ca.params.label_phrases, ['virtually staged', 'digitally altered']);
  // Step 6.4 adds knowledge paths to every rule (state-ca 5, federal 5).
  // CA 6 since Step 7.3 (CA-ALTERED-IMAGE-UNMARKED); CA 7 and federal 6 since review round 5 C1 (Stage 7 scope text).
  assert.deepEqual([CA.meta.version, FED.meta.version], [7, 6]);
});

// ---- fixtures and both states -------------------------------------------------------------------------

test('altered-ca-no-original exits 1 with only CA-ALTERED-IMAGE; altered-tx-no-original exits 0 with the warn', async () => {
  for (const [c, exit, want] of [[CASES.CA, 1, [['CA-ALTERED-IMAGE', 'blocker', ['no-original-link']]]], [CASES.TX, 0, [['ALTERED-IMAGE', 'warn', ['no-original-link']]]]]) {
    const r = await main(['check', fixture('html/compliance', c.fixture, 'dist'), '--site', fixture('clients', c.site), '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.equal(r.exitCode, exit, c.fixture);
    const f = JSON.parse(r.stdout).findings.filter((x) => OURS.has(x.rule));
    assert.deepEqual(summary(f), want, c.fixture);
    assert.deepEqual([f[0].location.page, f[0].evidence.src, f[0].evidence.image, f[0].evidence.reading], [`/${path.posix.dirname(c.page)}/`, c.img, 'markup', 'marked']);
  }
});

test('a labelled and linked altered image passes in both states', async () => {
  for (const c of Object.values(CASES)) {
    const r = await checkAltered(c, { fig: figure(c) });
    assert.equal(r.exit, 0, c.site);
    assert.deepEqual(r.findings, [], c.site);
  }
});

test('missing, unmarked, far-away and wordless labels; a link that opens nothing', async () => {
  const c = CASES.CA;
  const run = async (opts) => summary((await checkAltered(c, opts)).findings);
  assert.deepEqual(await run({ fig: figure(c, { label: '' }) }), [['CA-ALTERED-IMAGE', 'blocker', ['no-label']]]);
  assert.deepEqual(await run({ fig: figure(c, { label: '', link: '' }) }), [['CA-ALTERED-IMAGE', 'blocker', ['no-label', 'no-original-link']]]);
  assert.deepEqual(await run({ fig: figure(c, { label: 'Digitally altered photo.' }) }), [], 'an unmarked label in the figure');
  const wordless = await checkAltered(c, { fig: figure(c, { label: '<span data-re-altered-label>Staged.</span>' }) });
  assert.deepEqual(summary(wordless.findings), [['CA-ALTERED-IMAGE', 'blocker', ['no-label']]]);
  assert.equal(wordless.findings[0].evidence.marked_labels_without_phrase, 1);
  // A label in the footer is not next to the image (their nearest common block is the body).
  const far = await checkAltered(c, { fig: figure(c, { label: '' }), html: (s) => s.replace('<p data-re-eho>', '<p>Some photos are virtually staged.</p><p data-re-eho>') });
  assert.deepEqual(summary(far.findings), [['CA-ALTERED-IMAGE', 'blocker', ['no-label']]]);
  // The image's alt text is not a label.
  assert.deepEqual(await run({ fig: `<figure data-re-altered><img src="${c.img}" alt="Virtually staged living room"><figcaption><a href="${original(c.img)}">Original photo</a></figcaption></figure>` }), [['CA-ALTERED-IMAGE', 'blocker', ['no-label']]]);
  assert.deepEqual(await run({ fig: figure(c, { link: '<a data-re-original-link href="/media/listings/missing-original.png">See the original photo</a>' }) }), [['CA-ALTERED-IMAGE', 'blocker', ['no-original-link']]], 'a broken target');
  assert.deepEqual(await run({ fig: figure(c, { link: '<a href="https://photos.cove-team.test/14-tidepool-lane-unaltered.jpg">Unaltered photo</a>' }) }), [], 'an unmarked link to an http(s) original');
});

test('CA-AB723-EFFECTIVE-DATE is in rules_to_confirm for California sites only', async () => {
  const ca = await checkAltered(CASES.CA, { fig: figure(CASES.CA) });
  assert.ok(ca.report.rules_to_confirm.some((r) => r.id === 'CA-AB723-EFFECTIVE-DATE'));
  const tx = await checkAltered(CASES.TX, { fig: figure(CASES.TX) });
  assert.ok(!tx.report.rules_to_confirm.some((r) => r.id === 'CA-AB723-EFFECTIVE-DATE'));
});

test('a site licensed in CA and TX gets only the California blocker; without --site the stricter rule is reported', async () => {
  const both = await checkAltered(CASES.TX, { editSite: (s) => editYaml(path.join(s, 'content/site/site.yaml'), (d) => d.setIn(['identity', 'license_states'], ['TX', 'CA'])) });
  assert.deepEqual(summary(both.findings), [['CA-ALTERED-IMAGE', 'blocker', ['no-original-link']]]);
  const noSite = await checkAltered(CASES.TX, { withSite: false });
  assert.deepEqual(summary(noSite.findings), [['CA-ALTERED-IMAGE', 'blocker', ['no-original-link']]]);
});

// ---- content images -----------------------------------------------------------------------------------

test('an unmarked image is altered when its file matches a content image with altered: true', async () => {
  const c = CASES.TX;
  const ORIGINAL = 'https://photos.okafor-homes.test/412-heron-way-2-original.png';
  const altered = (s) => editYaml(path.join(s, 'content/listings/412-heron-way.md'), (d) => {
    d.setIn(['images', 1, 'altered'], true);
    d.setIn(['images', 1, 'original_url'], ORIGINAL);
    d.setIn(['images', 1, 'alteration_note'], 'Fixture: furniture added to the deck.');
  });
  const built = '/media/listings/412-heron-way-2.a1b2c3.webp';
  const files = { [built]: fs.readFileSync(fixture('clients/harbor-solo-tx/media/listings/412-heron-way-2.png')) };
  const bare = await checkAltered(c, { fig: `<figure><img src="${built}" alt="Back deck"></figure>`, files, editSite: altered });
  assert.deepEqual(bare.findings.map((f) => [f.rule, f.evidence.problems, f.evidence.image, f.evidence.content_file, f.evidence.content_field, f.evidence.original_url]),
    [['ALTERED-IMAGE', ['no-label', 'no-original-link'], 'content', 'content/listings/412-heron-way.md', '/images/1', ORIGINAL]]);
  assert.deepEqual(readings(bare.findings), [['ALTERED-IMAGE', 'unmarked', { missing: ['no-label', 'no-original-link'] }, { missing: ['no-label', 'no-original-link'] }]]);
  // A link to the content's original_url counts without the word "original"; label and link in the image's own
  // run (its <p>) pass.
  const ok = await checkAltered(c, { fig: `<p><img src="${built}" alt="Back deck"> Virtually staged. <a href="${ORIGINAL}">Before</a></p>`, files, editSite: altered });
  assert.deepEqual(ok.findings, []);
  // Step 7.7: a caption in an unmarked <figure> is not the image's run, so the warn keeps its id, read unmarked.
  const caption = await checkAltered(c, { fig: `<figure><img src="${built}" alt="Back deck"><figcaption>Virtually staged. <a href="${ORIGINAL}">Before</a></figcaption></figure>`, files, editSite: altered });
  assert.deepEqual(readings(caption.findings), [['ALTERED-IMAGE', 'unmarked', { missing: ['no-label', 'no-original-link'] }, { missing: [] }]]);
  assert.equal(caption.findings[0].severity, 'warn');
  assert.equal(caption.exit, 0);
  // The same page for a California site: the confirm twin; marking the figure as the template does passes.
  const toCa = (s) => { altered(s); editYaml(path.join(s, 'content/site/site.yaml'), (d) => d.setIn(['identity', 'license_states'], ['TX', 'CA'])); };
  const caCaption = await checkAltered(c, { fig: `<figure><img src="${built}" alt="Back deck"><figcaption>Virtually staged. <a href="${ORIGINAL}">Before</a></figcaption></figure>`, files, editSite: toCa });
  assert.deepEqual(summary(caCaption.findings), [['CA-ALTERED-IMAGE-UNMARKED', 'confirm', ['no-label', 'no-original-link']]]);
  assert.match(caCaption.findings[0].message, /no data-re-altered container/);
  const caMarked = await checkAltered(c, { fig: `<figure data-re-altered><img src="${built}" alt="Back deck"><figcaption>Virtually staged. <a href="${ORIGINAL}">Before</a></figcaption></figure>`, files, editSite: toCa });
  assert.deepEqual(caMarked.findings, []);
  const untouched = await checkAltered(c, { fig: `<figure><img src="${built}" alt="Back deck"></figure>`, files });
  assert.deepEqual(untouched.findings, [], 'not altered in content, not marked');
});

// ---- pure helpers -------------------------------------------------------------------------------------

test('fileStem, textWithoutAlt and contentAlteredImages', () => {
  assert.equal(fileStem('/media/a/412-Heron-Way-2.Ab12.webp?w=800#x'), '412-heron-way-2');
  assert.equal(fileStem('../../media/listings/412-heron-way-2.png'), '412-heron-way-2');
  assert.equal(fileStem(''), null);
  const fig = pageFromHtml('<body><figure><img src="a.png" alt="Virtually staged"><figcaption>Living <b>room</b><span hidden>secret</span></figcaption></figure></body>').tree().childNodes[0].childNodes[1].childNodes[0];
  assert.equal(textWithoutAlt(fig), 'Living room');
  const site = { entries: new Map([['listings', [
    { file: 'content/listings/x.md', data: { images: [{ src: '../../media/x-1.png', altered: false }, { src: '../../media/x-2.png', altered: true, original_url: 'https://o.test/x-2.png' }] } },
    { file: 'content/listings/bad.md', data: null },
  ]], ['people', [{ file: 'content/people/p.md', data: { headshot: { src: '../../media/p.png', altered: true, original_url: 'https://o.test/p.png' } } }]]]) };
  assert.deepEqual(contentAlteredImages(site).map((c) => [c.stem, c.file, c.field]), [['x-2', 'content/listings/x.md', '/images/1'], ['p', 'content/people/p.md', '/headshot']]);
  assert.deepEqual(contentAlteredImages(null), []);
});

test('alteredImages, alteredLabels, originalLinks and imageProblems over a page', () => {
  const page = pageFromHtml(`<body><main>
<figure data-re-altered><img src="/m/a.png" alt=""><img src="/m/b.png" alt="" hidden><figcaption><span data-re-altered-label>Virtually staged</span> <a data-re-original-link href="https://o.test/a.png">Original</a></figcaption></figure>
<div data-re-altered>(a staged image goes here)</div>
<p><img src="/m/c.webp" alt=""></p>
</main></body>`, { urlPath: '/listings/x/' });
  const imgs = alteredImages(page, [{ stem: 'c' }]);
  assert.deepEqual(imgs.map((i) => [i.element.tagName, i.source]), [['img', 'markup'], ['div', 'markup'], ['img', 'content']]);
  const { labels, marked } = alteredLabels(page, PARAMS.label_phrases);
  assert.deepEqual([labels.length, marked], [1, true]);
  const { links } = originalLinks(page, { words: PARAMS.original_link_words, files: new Set() });
  assert.deepEqual(links.map((l) => [l.href, l.opens]), [['https://o.test/a.png', true]]);
  assert.deepEqual(imgs.map((i) => imageProblems(i, labels, links)), [
    { reading: 'marked', verdict: 'pass', problems: [] },
    { reading: 'marked', verdict: 'rule', problems: ['no-label', 'no-original-link'] },
    { reading: 'unmarked', verdict: 'unmarked', problems: ['no-label', 'no-original-link'], narrow: { missing: ['no-label', 'no-original-link'] }, wide: { missing: [] } },
  ]);
  assert.deepEqual(imgs.map((i) => imageScope(i)?.tagName ?? null), ['figure', 'div', null]);
  const unmarked = pageFromHtml('<body><figure><img src="/m/a.png" alt="x"><figcaption>Digitally altered. <a href="#">Original</a> <a href="/m/a-original.png">Before</a></figcaption></figure></body>');
  assert.deepEqual(alteredLabels(unmarked, PARAMS.label_phrases).labels.map((l) => l.tagName), ['figcaption']);
  assert.deepEqual(originalLinks(unmarked, { words: PARAMS.original_link_words, original: 'https://o.test/a-original.png', files: new Set(['m/a-original.png']) }).links.map((l) => [l.href, l.opens]), [['#', false], ['/m/a-original.png', true]]);
});

test('Step 7.7: the container mark is the scope; an image in no container is judged with its run and the page', () => {
  const words = { words: PARAMS.original_link_words, files: new Set() };
  const judge = (body) => {
    const page = pageFromHtml(`<body><main>${body}</main><footer><p>Fictional.</p></footer></body>`, { urlPath: '/x/' });
    const [img] = alteredImages(page);
    return imageProblems(img, alteredLabels(page, PARAMS.label_phrases).labels, originalLinks(page, words).links);
  };
  const LINK = '<a href="https://o.test/a.png">Original photo</a>';
  // Inside the container mark only the container counts, however deep the image sits and whatever lies outside.
  assert.deepEqual(judge(`<figure data-re-altered><div><img src="/a.png" alt=""></div><figcaption>Virtually staged. ${LINK}</figcaption></figure>`).verdict, 'pass');
  assert.deepEqual(judge(`<figure data-re-altered><img src="/a.png" alt=""><figcaption>Virtually staged.</figcaption></figure><p>${LINK}</p>`),
    { reading: 'marked', verdict: 'rule', problems: ['no-original-link'] });
  // A mark on a large wrapper makes all of it one container (marks are trusted wherever they sit, A28).
  assert.equal(judge(`<div data-re-altered><p><img src="/a.png" alt=""></p><p>Virtually staged.</p><p>${LINK}</p></div>`).verdict, 'pass');
  // Marked on itself: the image's run decides the pass; only the page has them: the twin verdict; neither: the rule.
  assert.equal(judge(`<p><img data-re-altered src="/a.png" alt=""> Digitally altered. ${LINK}</p>`).verdict, 'pass');
  assert.deepEqual(judge(`<p><img data-re-altered src="/a.png" alt=""> Digitally altered.</p><p>${LINK}</p>`),
    { reading: 'unmarked', verdict: 'unmarked', problems: ['no-original-link'], narrow: { missing: ['no-original-link'] }, wide: { missing: [] } });
  assert.deepEqual(judge('<p><img data-re-altered src="/a.png" alt="Digitally altered"></p><p>Nothing here.</p>'),
    { reading: 'unmarked', verdict: 'rule', problems: ['no-label', 'no-original-link'], narrow: { missing: ['no-label', 'no-original-link'] }, wide: { missing: ['no-label', 'no-original-link'] } });
  // One part only on the page and the other nowhere: the rule (the missing part cannot depend on scope).
  assert.equal(judge(`<p><img data-re-altered src="/a.png" alt=""></p><p>Virtually staged.</p>`).verdict, 'rule');
});
