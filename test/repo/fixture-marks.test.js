// Fixture scope marks (Phase 2 Step 7.2; plan/phase2/stage7.md Design, A23): every compliance HTML fixture stands
// for the engine's template output, so it carries the scope marks the template will emit
// (docs/contracts/compliance-markup.md § Scope marks). Folders whose name contains `unmarked` are the exception:
// they hold hand-built pages on purpose. For every other folder this test proves, with the checks' own matchers:
//   - every Reg Z trigger term or rate statement sits inside a `data-re-ad`, also one whose words sit in different
//     blocks (the check's own units, `regZUnits`);
//   - every run naming a content listing's street address sits inside a `data-re-listing`, and every
//     `data-re-listing` sits inside a `data-re-listing-group`;
//   - every contact point on a Florida client's page sits inside a `data-re-contact-area` or an identity line
//     holding the brokerage part;
//   - every phone form whose visible text says consent is not a condition of purchase holds a
//     `data-re-consent-disclosure`;
//   - every altered image sits inside a container carrying `data-re-altered`.
// The mark attributes are read directly (the names `markScope` reads). `textRuns` comes from markup.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { FIXTURES, REPO_ROOT } from '../helpers/paths.js';
import { loadDist } from '../../packages/cli/src/dist/load-dist.js';
import { contactPoints, elements, isHidden, lineText, pageFromHtml, textRuns } from '../../packages/cli/src/checks/compliance/markup.js';
import { regZUnits } from '../../packages/cli/src/checks/compliance/reg-z.js';
import { countIn, siteListings } from '../../packages/cli/src/checks/compliance/listings.js';
import { phoneForms } from '../../packages/cli/src/checks/compliance/consent.js';
import { alteredImages, contentAlteredImages } from '../../packages/cli/src/checks/compliance/altered-images.js';
import { phrasesIn } from '../../packages/cli/src/checks/compliance/idx.js';

const COMPLIANCE = path.join(FIXTURES, 'html', 'compliance');
const ruleParams = (file, id) => parse(fs.readFileSync(path.join(REPO_ROOT, 'data', 'compliance', file), 'utf8'))
  .rules.find((r) => r.id === id).params;
const REGZ = ruleParams('reg-z-triggers.yaml', 'REGZ-TRIGGER');
const RATE = ruleParams('reg-z-triggers.yaml', 'REGZ-RATE-NO-APR');
const NOT_A_CONDITION = ruleParams('consent.yaml', 'CONSENT-SMS-DISCLOSURE').not_a_condition;

const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const hasAttr = (el, name) => !!el.attrs?.some((a) => a.name === name);
/** The nearest visible element at or above `node` (or strictly above it, `self` false) carrying the attribute. */
function markAbove(node, isMark, { self = true } = {}) {
  for (let n = self ? node : node?.parentNode; n && n.tagName; n = n.parentNode) if (isMark(n) && !isHidden(n)) return n;
  return null;
}
const has = (name) => (el) => hasAttr(el, `data-re-${name}`);
const contactArea = (el) => hasAttr(el, 'data-re-contact-area') || (attr(el, 'data-re-identity') ?? '').trim().toLowerCase() === 'line';
const where = (page, el) => `${page.urlPath} line ${el?.sourceCodeLocation?.startLine ?? '?'}`;

/** Content entries of a client folder (`content/<collection>/*.md` front matter), as the checks read them. */
function contentEntries(site) {
  const entries = new Map();
  const content = path.join(site, 'content');
  if (!fs.existsSync(content)) return entries;
  for (const dir of fs.readdirSync(content, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const list = [];
    for (const f of fs.readdirSync(path.join(content, dir.name)).filter((n) => n.endsWith('.md')).sort()) {
      const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(path.join(content, dir.name, f), 'utf8'));
      if (m) list.push({ id: f.replace(/\.md$/, ''), file: `content/${dir.name}/${f}`, data: parse(m[1]) });
    }
    entries.set(dir.name, list);
  }
  return entries;
}

/** One fixture folder: its pages, the client's listings, altered content images and licensed states. */
function loadFixture(name) {
  const dir = path.join(COMPLIANCE, name);
  const doc = parse(fs.readFileSync(path.join(dir, 'expect.yaml'), 'utf8'));
  const site = doc.site.startsWith('./') ? path.join(dir, doc.site) : path.join(FIXTURES, 'clients', doc.site);
  const config = parse(fs.readFileSync(path.join(site, 'content', 'site', 'site.yaml'), 'utf8'));
  const entries = contentEntries(site);
  return {
    pages: loadDist(path.join(dir, 'dist')).dist.pages,
    listings: siteListings({ entries }).listings.filter((l) => l.variants.length > 0),
    contentImages: contentAlteredImages({ entries }),
    states: config.identity?.license_states ?? [],
  };
}

/** Every place on the fixture's pages that needs a scope mark and has none. */
export function missingMarks({ pages, listings, contentImages, states }) {
  const out = [];
  for (const page of pages) {
    // Reg Z: the check's own units (a mark read as one text; outside the marks each run, and each phrase whose
    // words sit in different unmarked blocks, review round 5 C11). Every unit outside a mark lacks one.
    for (const unit of regZUnits(page, REGZ, RATE)) {
      if (unit.kind === 'mark') continue;
      const phrases = [...unit.triggers, ...unit.rates].map((m) => `"${m.phrase}"`).join(', ');
      out.push(`${where(page, unit.run.block)}: Reg Z ${phrases} outside every data-re-ad${unit.kind === 'span' ? ' (split over blocks)' : ''}`);
    }
    for (const run of textRuns(page)) {
      for (const l of listings) {
        if (countIn(run.text, l.variants) > 0 && !markAbove(run.block, has('listing'))) {
          out.push(`${where(page, run.block)}: listing ${l.id} named outside every data-re-listing`);
        }
      }
    }
    const visible = [...elements(page.tree())].filter((el) => !isHidden(el));
    for (const card of visible.filter(has('listing'))) {
      if (!markAbove(card, has('listing-group'), { self: false })) out.push(`${where(page, card)}: data-re-listing="${attr(card, 'data-re-listing')}" outside every data-re-listing-group`);
    }
    if (states.includes('FL')) {
      for (const cp of contactPoints(page)) {
        const area = markAbove(cp.element, contactArea);
        if (!area) out.push(`${where(page, cp.element)}: ${cp.kind} contact point outside every data-re-contact-area and identity line`);
        else if (![...elements(area)].some((el) => attr(el, 'data-re-identity') === 'brokerage' && !isHidden(el))) {
          out.push(`${where(page, cp.element)}: ${cp.kind} contact point's contact area holds no data-re-identity="brokerage" part`);
        }
      }
    }
    for (const { form } of phoneForms(page)) {
      if (phrasesIn(lineText(form), NOT_A_CONDITION).length > 0 && ![...elements(form)].some((el) => has('consent-disclosure')(el) && !isHidden(el))) {
        out.push(`${where(page, form)}: phone form with disclosure text and no data-re-consent-disclosure`);
      }
    }
    for (const img of alteredImages(page, contentImages)) {
      if (!markAbove(img.element, has('altered'), { self: false })) out.push(`${where(page, img.element)}: altered image outside every container carrying data-re-altered`);
    }
  }
  return out;
}

const folders = fs.readdirSync(COMPLIANCE, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();

test('the fixture-marks test reads every marked compliance fixture folder', () => {
  assert.ok(folders.length >= 25, `${folders.length} folders`);
  assert.ok(folders.filter((f) => !f.includes('unmarked')).includes('tx-good'));
});

test('missingMarks finds each kind of unmarked scope on a page built for the test', () => {
  const page = (html) => pageFromHtml(html);
  const html = `<html><body><main>
<p>Own it for a payment of $1,850 a month.</p>
<dl><dt>Rates from</dt><dd>6.25%</dd></dl>
<ul><li data-re-listing="412-heron-way"><h3>412 Heron Way</h3></li></ul>
<p>Call <a href="tel:+12395550121">(239) 555-0121</a>.</p>
<p data-re-contact-area>Write to <a href="mailto:inez@delgado-team.test">inez@delgado-team.test</a>.</p>
<form><input type="tel" name="phone"><label><input type="checkbox"> Texts from us. Consent is not a condition of purchase.</label></form>
<img data-re-altered src="/media/a-staged.png" alt="Staged living room">
</main></body></html>`;
  const listings = siteListings({ entries: new Map([['listings', [{ id: '412-heron-way', data: { status: 'active', client_role: 'listing', address: { street: '412 Heron Way' } } }]]]) }).listings;
  const found = missingMarks({ pages: [page(html)], listings, contentImages: [], states: ['FL'] });
  for (const want of ['outside every data-re-ad', '"Rates from 6.25%" outside every data-re-ad (split over blocks)', 'outside every data-re-listing-group', 'contact point outside', 'holds no data-re-identity="brokerage" part', 'no data-re-consent-disclosure', 'altered image outside']) {
    assert.ok(found.some((f) => f.includes(want)), `${want}: ${found.join('; ')}`);
  }
  const marked = html.replace('<p>Own', '<p data-re-ad="financing">Own').replace('<dl>', '<dl data-re-ad="financing">').replace('<ul>', '<ul data-re-listing-group>')
    .replace('<p>Call', '<p data-re-identity="line"><span data-re-identity="brokerage">Coralline Key Realty LLC</span>. Call')
    .replace('<p data-re-contact-area>Write', '<p data-re-contact-area><span data-re-identity="brokerage">Coralline Key Realty LLC</span>. Write')
    .replace('<form>', '<form data-re-contact-area><p><span data-re-identity="brokerage">Coralline Key Realty LLC</span></p>').replace('<label><input', '<label data-re-consent-disclosure><input')
    .replace('<img data-re-altered', '<figure data-re-altered><img').replace('alt="Staged living room">', 'alt="Staged living room"></figure>');
  assert.deepEqual(missingMarks({ pages: [page(marked)], listings, contentImages: [], states: ['FL'] }), []);
});

for (const name of folders.filter((f) => !f.includes('unmarked'))) {
  test(`${name}: every scope on its pages carries the template's mark`, () => {
    assert.deepEqual(missingMarks(loadFixture(name)), []);
  });
}
