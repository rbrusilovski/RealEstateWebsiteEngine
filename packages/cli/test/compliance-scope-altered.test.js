// Altered-image scope cases (the compliance.altered-images family; Step 7.7 rewrites them to read data-re-altered containers).
// Moved verbatim from compliance-page-wide.test.js (Phase 2 Step 7.2; plan/phase2/stage7.md, A30) with its
// review-round notes, so the Wave B step that rewrites this family owns the file. Original header:
// Phase 2 review round 1, fix C6: page-wideness is structural, not by tag name alone. A root wrapper around the
// whole page (`<div class="page">`, `<div id="app">` ...) or a page with no <main> must not turn "same block"
// into "same page": the Reg Z trigger still needs its disclosures in its own section, a nav "Sold" link is not a
// sold claim for a listing named in the content, a brokerage name far from a contact point is not next to it,
// and an altered image's label or original link elsewhere on the page is not next to it
// (docs/contracts/compliance-markup.md § Adjacency and block scope).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkVariant, VARIANTS,
} from './helpers/scope-variants.js';

// ---- the C6 probes on fixture variants ----------------------------------------------------------------

for (const [label, variant] of VARIANTS) {
  test(`altered-ca-no-original (${label}): a label or original link elsewhere on the page is not next to the image`, async () => {
    const page = 'listings/14-tidepool-lane/index.html';
    const link = '<a href="https://cove.test/photos/14-tidepool-lane-living.png">View the original photo</a>';
    const linkInFooter = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [page]: (h) => h.replace('<p data-re-eho>', `<p>${link}</p>\n<p data-re-eho>`),
    });
    assert.deepEqual([linkInFooter.exit, linkInFooter.rules], [1, ['CA-ALTERED-IMAGE']]);
    assert.deepEqual(linkInFooter.report.findings.filter((f) => f.rule === 'CA-ALTERED-IMAGE').map((f) => f.evidence.problems), [['no-original-link']]);
    const labelInFooter = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [page]: (h) => h.replace('<figcaption data-re-altered-label>Virtually staged.</figcaption>', `<figcaption>${link}</figcaption>`)
        .replace('<p data-re-eho>', '<p data-re-altered-label>Virtually staged.</p>\n<p data-re-eho>'),
    });
    assert.deepEqual([labelInFooter.exit, labelInFooter.rules], [1, ['CA-ALTERED-IMAGE']]);
    assert.deepEqual(labelInFooter.report.findings.filter((f) => f.rule === 'CA-ALTERED-IMAGE').map((f) => f.evidence.problems), [['no-label']]);
    const both = await checkVariant('altered-ca-no-original', 'cove-team-ca', variant, {
      [page]: (h) => h.replace('Virtually staged.</figcaption>', `Virtually staged. ${link}</figcaption>`),
    });
    assert.deepEqual([both.exit, both.rules], [0, []], 'label and link in the figure pass');
  });
}
