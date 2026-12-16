// Altered-image scope cases (the compliance.altered-images family). Moved from compliance-page-wide.test.js in
// Phase 2 Step 7.2 and rewritten in Step 7.7 (plan/phase2/stage7.md; D-017, D-018; A28):
// "next to the image" comes only from the data-re-altered container mark (docs/contracts/compliance-markup.md
// § Altered images, § Scope marks), never from the page's wrappers or layout. Inside a figure mark the label and
// the original link must be in the figure, in every wrapper variant (review round 1, C6: a root wrapper or a page
// with no <main> must not make "elsewhere on the page" count as next to the image). An image in no container
// mark is judged with its run and the page: both elsewhere on the page gives the CA-ALTERED-IMAGE-UNMARKED
// confirm, never a silent pass; both in the image's own run passes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkVariant, VARIANTS,
} from './helpers/scope-variants.js';

const PAGE = 'listings/14-tidepool-lane/index.html';
const LINK = '<a href="https://cove.test/photos/14-tidepool-lane-living.png">View the original photo</a>';
const FIGCAPTION = '<figcaption data-re-altered-label>Virtually staged.</figcaption>';
const ofRule = (r, id) => r.report.findings.filter((f) => f.rule === id);

for (const [label, variant] of VARIANTS) {
  test(`altered-ca-no-original (${label}): a figure mark with label and link passes; one without the link is CA-ALTERED-IMAGE even with a link elsewhere`, async () => {
    const linkInFooter = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [PAGE]: (h) => h.replace('<p data-re-eho>', `<p>${LINK}</p>\n<p data-re-eho>`),
    });
    assert.deepEqual([linkInFooter.exit, linkInFooter.rules], [1, ['CA-ALTERED-IMAGE']]);
    assert.deepEqual(ofRule(linkInFooter, 'CA-ALTERED-IMAGE').map((f) => [f.evidence.problems, f.evidence.reading]), [[['no-original-link'], 'marked']]);
    const labelInFooter = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [PAGE]: (h) => h.replace(FIGCAPTION, `<figcaption>${LINK}</figcaption>`)
        .replace('<p data-re-eho>', '<p data-re-altered-label>Virtually staged.</p>\n<p data-re-eho>'),
    });
    assert.deepEqual([labelInFooter.exit, labelInFooter.rules], [1, ['CA-ALTERED-IMAGE']]);
    assert.deepEqual(ofRule(labelInFooter, 'CA-ALTERED-IMAGE').map((f) => [f.evidence.problems, f.evidence.reading]), [[['no-label'], 'marked']]);
    const both = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [PAGE]: (h) => h.replace('Virtually staged.</figcaption>', `Virtually staged. ${LINK}</figcaption>`),
    });
    assert.deepEqual([both.exit, both.rules], [0, []], 'label and link in the figure pass');
  });

  test(`altered-ca-no-original (${label}): an image in no container mark is read with its run and the page`, async () => {
    // The mark moved from the figure onto the image: the figcaption is not the image's run, so the label and link
    // in it are only on the page (the twin confirm, never a silent pass).
    const unmarkedFigure = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [PAGE]: (h) => h.replace('<figure data-re-altered>\n<img ', '<figure>\n<img data-re-altered ')
        .replace('Virtually staged.</figcaption>', `Virtually staged. ${LINK}</figcaption>`),
    });
    assert.deepEqual([unmarkedFigure.exit, unmarkedFigure.rules], [1, ['CA-ALTERED-IMAGE-UNMARKED']]);
    const [twin] = ofRule(unmarkedFigure, 'CA-ALTERED-IMAGE-UNMARKED');
    assert.deepEqual([twin.severity, twin.evidence.reading, twin.evidence.narrow, twin.evidence.wide],
      ['confirm', 'unmarked', { missing: ['no-label', 'no-original-link'] }, { missing: [] }]);
    // No link anywhere on the page: the base rule, read unmarked.
    const noLink = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [PAGE]: (h) => h.replace('<figure data-re-altered>\n<img ', '<figure>\n<img data-re-altered '),
    });
    assert.deepEqual([noLink.exit, noLink.rules], [1, ['CA-ALTERED-IMAGE']]);
    assert.deepEqual(ofRule(noLink, 'CA-ALTERED-IMAGE').map((f) => [f.evidence.problems, f.evidence.reading, f.evidence.wide]),
      [[['no-label', 'no-original-link'], 'unmarked', { missing: ['no-original-link'] }]]);
    // Label and link in the image's own run (one <p>), the image marked on itself, pass without a container mark.
    const inRun = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [PAGE]: (h) => h.replace(/<figure data-re-altered>\n<img ([^>]*)>\n<figcaption data-re-altered-label>Virtually staged\.<\/figcaption>\n<\/figure>/,
        `<p><img data-re-altered $1> Virtually staged. ${LINK}</p>`),
    });
    assert.deepEqual([inRun.exit, inRun.rules], [0, []]);
    assert.ok(!inRun.report.findings.some((f) => f.rule.includes('ALTERED')));
  });
}
