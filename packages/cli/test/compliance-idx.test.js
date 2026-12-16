// Phase 2 Step 5.1: MLS profiles (data/compliance/mls/) and the IDX display check (compliance.idx). The IDX
// rules are defined once, in _strict-default.yaml, and IDX-NO-COMPENSATION in federal.yaml (decision D-011);
// values come from the site's MLS profile with strict-default fallback. A complete IDX block passes under the
// strict default and the example profile; a profile's own disclaimer, copyright notice and icon file are
// required word for word; the MLS checklist rules are listed under "Rules to confirm" for an IDX site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { loadEngineData } from '../src/data/load-data.js';
import {
  idx, idxBlocks, blockProblems, mlsProfileValues, phrasesIn, holdsExact, IDX_PLUGIN_ID, IDX_RULES,
} from '../src/checks/compliance/idx.js';
import { pageFromHtml } from '../src/checks/compliance/markup.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';
import { makeEngineRoot, removeEngineRoot } from '../../../test/helpers/engine-root.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const OURS = new Set(Object.values(IDX_RULES));
const CHECKLIST = ['MLS-LAST-UPDATED', 'MLS-NAR-2026-CHANGES'];
const IDX_SITE = fixture('html/compliance/idx-no-disclaimer/site');
const IDX_DIST = fixture('html/compliance/idx-no-disclaimer/dist');
const load = (f) => parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance', f), 'utf8'));
const STRICT = load('mls/_strict-default.yaml');
const EXAMPLE = load('mls/example-nnrmls.yaml');
const FED = load('federal.yaml');
const rule = (doc, id) => doc.rules.find((r) => r.id === id);
const PARAMS = Object.fromEntries(Object.values(IDX_RULES).map((id) => [id, (rule(STRICT, id) ?? rule(FED, id)).params]));

const DISCLAIMER = '<p data-re-idx="disclaimer">Listing information is provided by Gulf Shore MLS (fictional) for consumers\' personal, non-commercial use. Information is deemed reliable but not guaranteed.</p>';
const COPYRIGHT = '<p data-re-idx="copyright">© 2026 Gulf Shore MLS (fictional). All rights reserved.</p>';
const ICON = '<img data-re-idx="mls-icon" src="/media/gulf-shore-mls-icon.png" alt="Gulf Shore MLS (fictional) icon">';
const card = (id, extra = '', firm = '<p data-re-idx="listing-firm">Listing courtesy of Sandpiper Coast Properties.</p>') => `<li data-re-listing="${id}"><h3>${id}</h3><p>$415,000</p>${extra}${firm}</li>`;
/** An IDX block; each part can be replaced (or dropped with ''). */
const block = ({ disclaimer = DISCLAIMER, copyright = COPYRIGHT, icon = ICON, cards = [card('a'), card('b')] } = {}) => `<section data-re-idx="block"><h2>Featured listings</h2><p>${icon} Listings from Gulf Shore MLS (fictional).</p><ul>${cards.join('')}</ul>${disclaimer}${copyright}</section>`;

const SEARCH = fs.readFileSync(path.join(IDX_DIST, 'search/index.html'), 'utf8');
const SECTION_START = SEARCH.indexOf('<section data-re-idx="block">');
const SECTION_END = SEARCH.indexOf('</section>') + '</section>'.length;
/** The fixture's search page with its IDX block replaced by `inner`. */
const searchPage = (inner) => SEARCH.slice(0, SECTION_START) + inner + SEARCH.slice(SECTION_END);

/**
 * Check a copy of idx-no-disclaimer's dist (with `search/index.html` replaced, plus `files`) against a copy of
 * its site, after `editSite(doc)` edits site.yaml. `root` is an engine root (default: the repo).
 */
async function checkIdx({ search = searchPage(block()), files = {}, editSite = null, withSite = true, root = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-idx-'));
  const site = copyFixture(IDX_SITE, 're-idx-site-');
  try {
    fs.cpSync(IDX_DIST, dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'search/index.html'), search);
    for (const [f, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      if (content === null) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
      else fs.writeFileSync(path.join(dir, f), content);
    }
    if (editSite) editYaml(path.join(site, 'content/site/site.yaml'), editSite);
    const env = root ? { ...ENV, RE_ENGINE_ROOT: root } : ENV;
    const r = await main(['check', dir, ...(withSite ? ['--site', site] : []), '--format', 'json'], { env, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, findings: report.findings.filter((f) => OURS.has(f.rule)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    removeCopy(site);
  }
}
const ruleIds = (findings) => [...new Set(findings.map((f) => f.rule))].sort();
const useProfile = (id) => (d) => d.setIn(['mls', 'profile'], id);
const setMode = (mode) => (d) => d.setIn(['listing_mode'], mode);

/** A test MLS profile (from the good data fixture) with the given header values. */
function testProfile(id, values) {
  const doc = parseYaml(fs.readFileSync(fixture('data/good-mls-profile.yaml'), 'utf8'));
  doc.meta.id = id;
  Object.assign(doc.mls, values);
  return JSON.stringify(doc, null, 2);
}

// ---- data ---------------------------------------------------------------------------------------------

test('_strict-default.yaml defines the IDX rules and the MLS checklist rules once; example-nnrmls.yaml carries only its header', () => {
  assert.deepEqual([STRICT.meta.id, STRICT.meta.kind, STRICT.meta.domain, STRICT.mls.example], ['strict-default', 'mls-profile', 'compliance', false]);
  assert.deepEqual([STRICT.mls.compensation_display, STRICT.mls.refresh_hours, STRICT.mls.last_updated_display], [false, 12, true]);
  assert.deepEqual(STRICT.mls.confidential_fields, ['showing_instructions', 'security_info', 'listing_agreement_type']);
  assert.equal(STRICT.mls.listing_firm_attribution.required, true);
  assert.deepEqual(STRICT.rules.map((r) => r.id), ['IDX-DISCLAIMER', 'IDX-MLS-ICON', 'IDX-LISTING-FIRM', 'IDX-COPYRIGHT', 'IDX-NO-CONFIDENTIAL', ...CHECKLIST]);
  for (const id of ['IDX-DISCLAIMER', 'IDX-MLS-ICON', 'IDX-LISTING-FIRM', 'IDX-COPYRIGHT', 'IDX-NO-CONFIDENTIAL']) {
    const r = rule(STRICT, id);
    assert.deepEqual([r.check, r.severity, r.confidence, r.non_suppressible, r.sources[0].evidence_label], [IDX_PLUGIN_ID, 'blocker', 'primary', true, 'P'], id);
  }
  for (const id of CHECKLIST) {
    const r = rule(STRICT, id);
    assert.deepEqual([r.check, r.severity, r.confidence], ['engine.checklist', 'info', 'unverified'], `${id} (plan A4)`);
  }
  assert.equal(EXAMPLE.rules, undefined, 'D-011: rule ids are global, so the example profile holds no rules');
  assert.deepEqual([EXAMPLE.meta.id, EXAMPLE.mls.example], ['example-nnrmls', true]);
  for (const s of [EXAMPLE.meta.title, EXAMPLE.mls.label, EXAMPLE.meta.verify_note]) assert.match(s, /example only/i);
  assert.match(EXAMPLE.mls.label, /one MLS's 2025 rules/);
});

test('federal.yaml (version 3) gains IDX-NO-COMPENSATION (blocker; MLS rule text [P], NAR FAQ summary [S])', () => {
  assert.equal(FED.meta.version, 6, 'version 3 in Step 5.1; Step 5.3 adds ALTERED-IMAGE; Step 6.4 knowledge paths; review round 5 C1 the ALTERED-IMAGE fix text');
  const r = rule(FED, IDX_RULES.compensation);
  assert.deepEqual([r.check, r.severity, r.confidence, r.non_suppressible], [IDX_PLUGIN_ID, 'blocker', 'primary', true]);
  assert.deepEqual(r.sources.map((s) => s.evidence_label), ['P', 'S']);
});

test('the repo loads both profiles; mlsProfileValues overlays a profile on the strict default (null falls back)', () => {
  const data = loadEngineData(REPO_ROOT, { now: '2026-12-15' });
  assert.deepEqual(data.byKind('mls-profile').map((f) => f.meta.id).sort(), ['example-nnrmls', 'strict-default']);
  const strict = mlsProfileValues(data);
  assert.deepEqual([strict.id, strict.requested, strict.values.last_updated_display, strict.values.sold_display_allowed], ['strict-default', 'strict-default', true, false]);
  const ex = mlsProfileValues(data, 'example-nnrmls');
  assert.deepEqual([ex.id, ex.values.last_updated_display, ex.values.sold_display_years, ex.values.example], ['example-nnrmls', false, 3, true]);
  assert.equal(ex.values.disclaimer_text, null, 'the example leaves it null; the strict default is null too');
  const unknown = mlsProfileValues(data, 'nope');
  assert.deepEqual([unknown.id, unknown.requested, unknown.values.example], ['strict-default', 'nope', false]);
  // A profile's null value falls back to the strict default's; a non-null one wins.
  const fake = {
    byKind: () => [
      { meta: { id: 'strict-default' }, body: { mls: { disclaimer_text: 'Strict text.', mls_icon_url: null, refresh_hours: 12 } } },
      { meta: { id: 'x' }, body: { mls: { disclaimer_text: null, mls_icon_url: 'https://mls.example.test/i.png', refresh_hours: 24 } } },
    ],
  };
  assert.deepEqual(mlsProfileValues(fake, 'x').values, { disclaimer_text: 'Strict text.', mls_icon_url: 'https://mls.example.test/i.png', refresh_hours: 24 });
});

test('compliance.idx is registered for check with the six IDX rules and no required input', () => {
  assert.ok(defaultPlugins.includes(idx));
  assert.deepEqual([idx.id, idx.inputs, idx.commands, idx.tags], [IDX_PLUGIN_ID, [], ['check'], ['compliance', 'idx']]);
  assert.deepEqual([...idx.rules].sort(), ['IDX-COPYRIGHT', 'IDX-DISCLAIMER', 'IDX-LISTING-FIRM', 'IDX-MLS-ICON', 'IDX-NO-COMPENSATION', 'IDX-NO-CONFIDENTIAL']);
});

// ---- pure helpers -------------------------------------------------------------------------------------

test('phrasesIn matches whole words, case ignored; holdsExact ignores only white space', () => {
  assert.deepEqual(phrasesIn('Information DEEMED reliable but not   guaranteed.', ['deemed reliable but not guaranteed']), ['deemed reliable but not guaranteed']);
  assert.deepEqual(phrasesIn('Listed byway', ['listed by']), []);
  assert.ok(holdsExact('Data from\n  Fixture MLS.  Accurate as of today.', 'Data from Fixture MLS. Accurate as of today.'));
  assert.ok(!holdsExact('data from Fixture MLS. Accurate as of today.', 'Data from Fixture MLS. Accurate as of today.'), 'case is kept');
});

test('idxBlocks: marked blocks; the page body for IDX parts without a block or an idx_vendor listings page', () => {
  const marked = pageFromHtml(`<body>${block()}${block()}</body>`, { urlPath: '/' });
  assert.deepEqual(idxBlocks(marked).map((b) => b.source), ['markup', 'markup']);
  const parts = pageFromHtml(`<body>${DISCLAIMER}</body>`, { urlPath: '/' });
  assert.deepEqual(idxBlocks(parts).map((b) => [b.source, b.element.tagName]), [['parts', 'body']]);
  const search = pageFromHtml('<body><p>Search widget</p></body>', { urlPath: '/search/' });
  assert.deepEqual(idxBlocks(search), [], 'not an idx_vendor site');
  assert.deepEqual(idxBlocks(search, { idxVendor: true }).map((b) => b.source), ['page']);
  assert.deepEqual(idxBlocks(pageFromHtml('<body><p>About</p></body>', { urlPath: '/about/' }), { idxVendor: true }), [], 'only listings pages');
  const hidden = pageFromHtml(`<body><div hidden>${block()}</div></body>`, { urlPath: '/' });
  assert.deepEqual(idxBlocks(hidden), [], 'a hidden block is not displayed');
});

test('blockProblems: a complete block passes; each missing part or shown field is its rule', () => {
  const strict = { ...STRICT.mls };
  const problems = (html, values = strict) => {
    const page = pageFromHtml(`<body>${html}</body>`, { urlPath: '/search/' });
    return Object.keys(blockProblems(idxBlocks(page)[0].element, values, PARAMS)).sort();
  };
  assert.deepEqual(problems(block()), []);
  assert.deepEqual(problems(block({ disclaimer: '' })), ['IDX-DISCLAIMER']);
  assert.deepEqual(problems(block({ disclaimer: '<p data-re-idx="disclaimer">Listing data from Gulf Shore MLS.</p>' })), ['IDX-DISCLAIMER'], 'no reliability statement');
  assert.deepEqual(problems(block({ disclaimer: `<div hidden>${DISCLAIMER}</div>` })), ['IDX-DISCLAIMER'], 'hidden text does not count');
  assert.deepEqual(problems(block({ disclaimer: '<p>Information deemed reliable but not guaranteed.</p>' })), [], 'unmarked disclaimer in the block');
  assert.deepEqual(problems(block({ icon: '' })), ['IDX-MLS-ICON']);
  assert.deepEqual(problems(block({ icon: '<span data-re-idx="mls-icon">MLS</span>' })), ['IDX-MLS-ICON'], 'a marked icon needs an image');
  assert.deepEqual(problems(block({ icon: '<img src="/media/gulf-shore-mls-logo.png" alt="">' })), [], 'unmarked icon by file name');
  assert.deepEqual(problems(block({ icon: '<img src="/media/house.png" alt="A house">' })), ['IDX-MLS-ICON']);
  assert.deepEqual(problems(block({ cards: [card('a'), card('b', '', '')] })), ['IDX-LISTING-FIRM'], 'every listing card names its firm');
  assert.deepEqual(problems(block({ cards: [card('a', '', '<p>Listed by Inlet Row Brokerage.</p>')] })), [], 'unmarked attribution phrase');
  assert.deepEqual(problems(block({ cards: [card('a', '', '')] }), { ...strict, listing_firm_attribution: { required: false } }), [], 'attribution not required by the profile');
  assert.deepEqual(problems(block({ copyright: '' })), ['IDX-COPYRIGHT']);
  assert.deepEqual(problems(block({ copyright: '<p data-re-idx="copyright">Gulf Shore MLS (fictional).</p>' })), ['IDX-COPYRIGHT'], 'no copyright mark');
  assert.deepEqual(problems(block({ copyright: '<p>Copyright 2026 Gulf Shore MLS (fictional).</p>' })), []);
  assert.deepEqual(problems(block({ cards: [card('a', '<p>Showing instructions: call the listing office.</p>')] })), ['IDX-NO-CONFIDENTIAL']);
  assert.deepEqual(problems(block({ cards: [card('a', '<p>Lockbox on the side gate.</p>')] })), ['IDX-NO-CONFIDENTIAL']);
  assert.deepEqual(problems(block({ cards: [card('a', '<p>Showing instructions: call.</p>')] }), { ...strict, confidential_fields: [] }), [], 'the profile lists no confidential field');
  assert.deepEqual(problems(block({ cards: [card('a', '<p>Buyer\'s agent compensation: 2%</p>')] })), ['IDX-NO-COMPENSATION']);
  assert.deepEqual(problems(block({ cards: [card('a', '<p>Co-op compensation offered.</p>')] })), ['IDX-NO-COMPENSATION']);
});

// ---- check runs ---------------------------------------------------------------------------------------

test('a complete IDX block passes under the strict default and under the example profile', async () => {
  const strict = await checkIdx();
  assert.equal(strict.exit, 0, JSON.stringify(strict.report.findings.filter((f) => f.status === 'open')));
  assert.deepEqual(strict.findings, []);
  assert.equal(strict.report.checks.find((c) => c.id === IDX_PLUGIN_ID).status, 'ran');
  const example = await checkIdx({ editSite: useProfile('example-nnrmls') });
  assert.equal(example.exit, 0, JSON.stringify(example.report.findings.filter((f) => f.status === 'open')));
  assert.deepEqual(example.findings, []);
});

test('missing parts fail under both profiles with the same severity (rules defined once, D-011)', async () => {
  const search = searchPage(block({ disclaimer: '', copyright: '' }));
  for (const editSite of [null, useProfile('example-nnrmls')]) {
    const r = await checkIdx({ search, editSite });
    assert.equal(r.exit, 1);
    assert.deepEqual(r.findings.map((f) => [f.rule, f.severity]).sort(), [['IDX-COPYRIGHT', 'blocker'], ['IDX-DISCLAIMER', 'blocker']]);
    const f = r.findings.find((g) => g.rule === 'IDX-DISCLAIMER');
    assert.equal(f.evidence.profile, editSite ? 'example-nnrmls' : 'strict-default');
    assert.deepEqual([f.location.page, f.location.file, f.evidence.block, f.evidence.page_kind], ['/search/', 'search/index.html', 'markup', 'listings-index']);
    assert.ok(f.location.line > 1);
  }
});

test('the MLS checklist rules are listed under "Rules to confirm" for an IDX site', async () => {
  const r = await checkIdx();
  const listed = r.report.rules_to_confirm.filter((e) => CHECKLIST.includes(e.id)).map((e) => [e.id, e.confidence, e.reason]);
  assert.deepEqual(listed, [['MLS-LAST-UPDATED', 'unverified', 'checklist-only'], ['MLS-NAR-2026-CHANGES', 'unverified', 'checklist-only']]);
});

test('a profile-specific disclaimer, copyright notice and icon file are required word for word', async () => {
  const root = makeEngineRoot({
    'compliance/mls/test-mls.yaml': testProfile('test-mls', {
      disclaimer_text: 'Data from Fixture MLS is deemed accurate as of the last update shown.',
      copyright_notice: 'Copyright 2026 Fixture MLS. All rights reserved.',
      mls_icon_url: 'https://mls.example.test/fixture-mls.png',
    }),
  });
  try {
    const own = block({
      disclaimer: '<p data-re-idx="disclaimer">Data from Fixture MLS is deemed accurate\n as of the last update shown.</p>',
      copyright: '<p data-re-idx="copyright">Copyright 2026 Fixture MLS. All rights reserved.</p>',
      icon: '<img data-re-idx="mls-icon" src="https://mls.example.test/fixture-mls.png" alt="Fixture MLS">',
    });
    const ok = await checkIdx({ root, search: searchPage(own), editSite: useProfile('test-mls') });
    assert.equal(ok.exit, 0, JSON.stringify(ok.findings));
    // The strict default's generic block does not meet the profile's own text, notice or icon.
    const generic = await checkIdx({ root, editSite: useProfile('test-mls') });
    assert.equal(generic.exit, 1);
    assert.deepEqual(ruleIds(generic.findings), ['IDX-COPYRIGHT', 'IDX-DISCLAIMER', 'IDX-MLS-ICON']);
    const d = generic.findings.find((f) => f.rule === 'IDX-DISCLAIMER');
    assert.match(d.message, /does not show the disclaimer of MLS profile test-mls word for word/);
    assert.equal(d.evidence.profile_text, true);
    // One changed word is not the profile's text.
    const changed = await checkIdx({ root, search: searchPage(own.replace('deemed accurate', 'believed accurate')), editSite: useProfile('test-mls') });
    assert.deepEqual(ruleIds(changed.findings), ['IDX-DISCLAIMER']);
  } finally { removeEngineRoot(root); }
});

test('an unknown profile is MLS-PROFILE-UNKNOWN and the IDX check falls back to the strict default', async () => {
  const r = await checkIdx({ search: searchPage(block({ disclaimer: '' })), editSite: useProfile('nope') });
  assert.equal(r.exit, 1);
  assert.ok(r.report.findings.some((f) => f.rule === 'MLS-PROFILE-UNKNOWN'));
  const f = r.findings.find((g) => g.rule === 'IDX-DISCLAIMER');
  assert.deepEqual([f.evidence.profile, f.evidence.profile_requested], ['strict-default', 'nope']);
});

test('idx_vendor: an unmarked listings page is checked as IDX content; a manual site is not', async () => {
  const bare = SEARCH.slice(0, SECTION_START) + '<p>Search results load here.</p>' + SEARCH.slice(SECTION_END);
  const vendor = await checkIdx({ search: bare });
  assert.equal(vendor.exit, 1);
  assert.deepEqual(ruleIds(vendor.findings), ['IDX-COPYRIGHT', 'IDX-DISCLAIMER', 'IDX-LISTING-FIRM', 'IDX-MLS-ICON']);
  assert.ok(vendor.findings.every((f) => f.evidence.block === 'page' && f.location.page === '/search/'));
  assert.match(vendor.findings[0].message, /IDX content of an idx_vendor site/);
  const manual = await checkIdx({ search: bare, editSite: setMode('manual') });
  assert.deepEqual(manual.findings, []);
  // A marked block is checked whatever the listing mode, and without --site (strict default).
  const marked = searchPage(block({ icon: '' }));
  assert.deepEqual(ruleIds((await checkIdx({ search: marked, editSite: setMode('manual') })).findings), ['IDX-MLS-ICON']);
  const noSite = await checkIdx({ search: marked, withSite: false });
  assert.deepEqual(ruleIds(noSite.findings), ['IDX-MLS-ICON']);
  assert.equal(noSite.findings[0].evidence.profile, 'strict-default');
});

test('two blocks on one page give one finding each (keyed by block); confidential fields and compensation are blocked', async () => {
  const r = await checkIdx({
    search: searchPage(`${block({ disclaimer: '' })}${block({ disclaimer: '', cards: [card('c', '<p>Showing instructions: text the agent.</p><p>Buyer agent compensation: 2.5%</p>')] })}`),
  });
  assert.equal(r.exit, 1);
  const disc = r.findings.filter((f) => f.rule === 'IDX-DISCLAIMER');
  assert.equal(disc.length, 2);
  assert.notEqual(disc[0].id, disc[1].id);
  assert.deepEqual(disc.map((f) => f.evidence.block_index), [1, 2]);
  const conf = r.findings.find((f) => f.rule === 'IDX-NO-CONFIDENTIAL');
  assert.deepEqual(conf.evidence.fields, ['showing_instructions']);
  assert.match(r.findings.find((f) => f.rule === 'IDX-NO-COMPENSATION').message, /buyer agent compensation/);
});
