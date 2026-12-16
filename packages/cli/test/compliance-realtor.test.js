// Phase 2 Step 4.2: the REALTOR® marks (data/compliance/realtor-marks.yaml) and NAR Article 12 display
// (data/compliance/nar-code.yaml) checked by compliance.realtor: the term's case and ®, its place next to a
// name, descriptors, the definition footnote, the Block R logo from an official upload, the firm name and
// states of licensure on a member's site, and no marks at all for a non-member. Domains and e-mail addresses
// in lower case are never flagged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import {
  realtor, lintRealtorLine, termOccurrences, inDomainOrEmail, statesNamed, pageLicenseStates, blockRImages,
  officialUploads, REALTOR_RULES, REALTOR_PLUGIN_ID, STATE_NAMES, SCAN_BACK_WORDS,
} from '../src/checks/compliance/realtor.js';
import { pageFromHtml } from '../src/checks/compliance/markup.js';
import { makePng } from '../../../test/fixtures/tools/make-png.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const TX = fixture('clients/harbor-solo-tx'); // a REALTOR® member, licensed in TX
const FL = fixture('clients/palmetto-team-fl'); // not a member
const OURS = new Set([...REALTOR_RULES, 'REALTOR-BLOCK-R-SIZE', 'NAR-12-11']);
const ids = (findings) => [...new Set(findings.map((f) => f.rule))].sort();
const load = (f) => parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance', f), 'utf8'));
const MARKS = load('realtor-marks.yaml');
const NAR = load('nar-code.yaml');
const PARAMS = Object.fromEntries(MARKS.rules.map((r) => [r.id, r.params]));
const LINT = {
  names: ['Maren Okafor', 'Tidewater Lane Realty LLC'],
  symbol: PARAMS['REALTOR-CASE'].symbol,
  separators: PARAMS['REALTOR-ADJACENT'].separators,
  notDescriptors: PARAMS['REALTOR-DESCRIPTOR'].not_descriptors,
};
const lint = (line) => lintRealtorLine(line, LINT).map((f) => f.rule).sort();
const LOGO = makePng(24, 24, [0, 80, 160]);

const FOOTER = '<footer><p>Tidewater Lane Realty LLC, 15 Front Street, Port Alder, TX 77999. Licensed in Texas.</p></footer>';
const FOOTNOTE = '<p>REALTOR® is a registered collective membership mark that identifies a real estate professional who is a member of the National Association of REALTORS®.</p>';
const html = (body, kind = 'other') => `<!doctype html>\n<html lang="en-US">\n<head>\n<meta charset="utf-8">\n<meta name="re-page-kind" content="${kind}">\n<title>Fixture</title>\n</head>\n<body>\n<h1>Fixture page</h1>\n${body}\n</body>\n</html>\n`;

/** Check temp pages (file -> body or [body, kind]) against a site, in process; extra files are raw bytes. */
async function checkPages(pages, site, { files = {}, args = [] } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-realtor-'));
  try {
    for (const [file, v] of Object.entries(pages)) {
      const [body, kind] = Array.isArray(v) ? v : [v];
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), html(body, kind));
    }
    for (const [file, bytes] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), bytes);
    }
    const r = await main(['check', dir, ...(site ? ['--site', site] : []), ...args, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, findings: report.findings.filter((f) => OURS.has(f.rule)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** A home page with the firm name and license state, plus the given page. */
const withHome = (file, body, kind) => ({ 'index.html': [`<p>Homes in Port Alder.</p>${FOOTER}`, 'home'], [file]: [body, kind] });

// ---- data ---------------------------------------------------------------------------------------------

test('realtor-marks.yaml and nar-code.yaml hold the Step 4.2 rules with their producer, severity and sources', () => {
  assert.deepEqual([MARKS.meta.id, MARKS.meta.kind, NAR.meta.id, NAR.meta.kind], ['realtor-marks', 'rules', 'nar-code', 'rules']);
  const all = [...MARKS.rules, ...NAR.rules];
  const byId = Object.fromEntries(all.map((r) => [r.id, r]));
  for (const id of REALTOR_RULES) assert.equal(byId[id].check, REALTOR_PLUGIN_ID, id);
  for (const id of ['REALTOR-CASE', 'REALTOR-ADJACENT', 'REALTOR-DESCRIPTOR']) assert.equal(byId[id].severity, 'confirm', `${id} flags (plan A5)`);
  for (const id of ['REALTOR-FOOTNOTE', 'REALTOR-BLOCK-R', 'REALTOR-NON-MEMBER', 'NAR-12-5', 'NAR-12-9']) assert.equal(byId[id].severity, 'blocker', id);
  assert.deepEqual([byId['REALTOR-BLOCK-R-SIZE'].check, byId['REALTOR-BLOCK-R-SIZE'].deferred.phase], ['browser.prominence', 3]);
  assert.deepEqual(byId['REALTOR-BLOCK-R-SIZE'].params, { min_px: 20, isolation_ratio_of_block_width: 0.5 });
  assert.deepEqual([byId['NAR-12-11'].check, byId['NAR-12-11'].deferred.phase], ['compliance.legal-pages', 6]);
  // Step 4.3's NAR-12-1 (compliance.free-claims) also cites a secondary settlement summary; its own test
  // (compliance-free-regz.test.js) checks it.
  // Step 5.2's rules (compliance.listings) cite TREC and MLS rules too; compliance-listings.test.js checks them.
  for (const r of all.filter((x) => x.id !== 'NAR-12-1' && x.check !== 'compliance.listings')) {
    assert.equal(r.confidence, 'primary', r.id);
    assert.ok(r.sources.every((s) => s.evidence_label === 'P' && s.url.startsWith('https://www.nar.realtor/')), r.id);
    assert.equal(r.non_suppressible, true, r.id);
  }
  assert.equal(byId['NAR-12-7'].check, 'compliance.listings', '12-7 came with Step 5.2');
  assert.equal(byId['NAR-12-1'].check, 'compliance.free-claims', '12-1 came with Step 4.3');
  assert.ok(defaultPlugins.includes(realtor));
});

// ---- the pure linter -------------------------------------------------------------------------------------

test('correct uses give no finding', () => {
  for (const line of [
    'Maren Okafor, REALTOR®',
    'Maren Okafor, REALTOR®, sales agent with Tidewater Lane Realty LLC.',
    'Tidewater Lane Realty LLC, REALTORS®',
    'Maren Okafor | REALTOR®',
    'A member of the National Association of REALTORS® since 2014.',
    'Maren Okafor, sales agent and REALTOR®',
  ]) assert.deepEqual(lint(line), [], line);
});

test('each misuse yields its rule', () => {
  assert.deepEqual(lint('Maren Okafor, realtor'), ['REALTOR-CASE']);
  assert.deepEqual(lint('Maren Okafor, Realtor®'), ['REALTOR-CASE']);
  assert.deepEqual(lint('Maren Okafor, REALTOR'), ['REALTOR-CASE']);
  assert.deepEqual(lint('Maren Okafor, Top Chicago REALTOR®'), ['REALTOR-DESCRIPTOR']);
  assert.deepEqual(lint('Top Chicago REALTOR®'), ['REALTOR-ADJACENT', 'REALTOR-DESCRIPTOR']);
  assert.deepEqual(lint('Call my REALTOR® today'), ['REALTOR-ADJACENT', 'REALTOR-DESCRIPTOR']);
  assert.deepEqual(lint('Find a REALTOR® who knows the marsh.'), ['REALTOR-ADJACENT']);
  assert.deepEqual(lint('REALTOR® services'), ['REALTOR-ADJACENT']);
  const noPunct = lintRealtorLine('Meet Maren Okafor REALTOR®', LINT);
  assert.deepEqual(noPunct.map((f) => [f.rule, f.problem]), [['REALTOR-ADJACENT', 'no-punctuation']]);
  const desc = lintRealtorLine('Maren Okafor, Top Port Alder REALTOR®', LINT).find((f) => f.rule === 'REALTOR-DESCRIPTOR');
  assert.equal(desc.descriptor, 'Top Port Alder');
  assert.equal(lintRealtorLine('Ask any realtor', LINT).find((f) => f.rule === 'REALTOR-DESCRIPTOR').descriptor, 'any');
});

test('C14: a long comma-free line lints in linear time; a name counts within SCAN_BACK_WORDS words of the term', () => {
  // About 200 KB, no commas, several occurrences: well under a second (the quadratic scan-back took minutes).
  const filler = Array.from({ length: 7000 }, (_, i) => `home${i % 89}`).join(' ');
  const line = Array.from({ length: 5 }, () => `${filler} REALTOR®`).join(' ');
  assert.ok(line.length > 200_000, `${line.length} bytes`);
  const t0 = process.hrtime.bigint();
  const found = lintRealtorLine(line, LINT);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(ms < 1000, `lintRealtorLine took ${ms} ms`);
  assert.equal(found.length, 10);
  assert.deepEqual(ids(found), ['REALTOR-ADJACENT', 'REALTOR-DESCRIPTOR']);
  assert.equal(found.filter((f) => f.rule === 'REALTOR-ADJACENT' && f.problem === 'no-name').length, 5);
  // The same occurrences each give the same findings as on a short line.
  assert.deepEqual(lint('home3 home4 REALTOR®'), ['REALTOR-ADJACENT', 'REALTOR-DESCRIPTOR']);

  // A name typed without punctuation up to SCAN_BACK_WORDS words before the term is found; one further is not.
  assert.equal(SCAN_BACK_WORDS, 12);
  const words = (n) => Array.from({ length: n }, () => 'x').join(' ');
  const near = lintRealtorLine(`Maren Okafor ${words(SCAN_BACK_WORDS)} REALTOR®`, LINT);
  assert.deepEqual(near.filter((f) => f.rule === 'REALTOR-ADJACENT').map((f) => f.problem), ['no-punctuation']);
  const far = lintRealtorLine(`Maren Okafor ${words(SCAN_BACK_WORDS + 1)} REALTOR®`, LINT);
  assert.deepEqual(far.filter((f) => f.rule === 'REALTOR-ADJACENT').map((f) => f.problem), ['no-name']);
  // The name before the last separator is read as before, however long the gap after it.
  assert.deepEqual(lint(`Maren Okafor, ${words(40)} REALTOR®`), ['REALTOR-DESCRIPTOR']);
  assert.deepEqual(lint(`${words(40)} Maren Okafor, REALTOR®`), []);
});

test('e-mail addresses, domains and URLs in lower case are not flagged', () => {
  for (const line of [
    'Write to maren@realtor-okafor.test today.',
    'Visit okafor.realtor for the tide calendar.',
    'Read her reviews on Realtor.com.',
    'See https://www.nar.realtor/about-nar for the Code.',
    '(realtor-okafor.test)',
  ]) {
    assert.deepEqual(termOccurrences(line), [], line);
    assert.deepEqual(lint(line), [], line);
  }
  assert.equal(inDomainOrEmail('a REALTOR®.', 2, 9), false, 'sentence punctuation is not a domain');
  assert.equal(termOccurrences('REALTOR®/broker')[0].symbol, true);
});

test('statesNamed and pageLicenseStates find states by code or name', () => {
  assert.deepEqual(statesNamed('Licensed in Texas and NM', ['TX', 'NM', 'OK']), ['TX', 'NM']);
  assert.deepEqual(statesNamed('licensed in new  york', ['NY']), ['NY']);
  assert.deepEqual(statesNamed('Texan homes in Txland', ['TX']), []);
  assert.equal(Object.keys(STATE_NAMES).length, 56);
  const phrases = ['licensed in', 'states of licensure'];
  const unmarked = pageFromHtml('<body><p>Firm. Licensed in Texas. Port Alder, TX 77999</p></body>');
  assert.deepEqual(pageLicenseStates(unmarked, ['TX', 'OK'], phrases), { marked: false, states: ['TX'] });
  const addressOnly = pageFromHtml('<body><p>15 Front Street, Port Alder, TX 77999</p></body>');
  assert.deepEqual(pageLicenseStates(addressOnly, ['TX'], phrases).states, [], 'an address is not a statement of licensure');
  const markedPage = pageFromHtml('<body><p data-re-identity="line"><span data-re-identity="brokerage">X</span></p><p>Licensed in Texas.</p></body>');
  assert.deepEqual(pageLicenseStates(markedPage, ['TX'], phrases), { marked: true, states: [] }, 'a page that marks identity must mark the states');
  const markedStates = pageFromHtml('<body><p data-re-identity="line"><span data-re-identity="license-states">States of licensure: TX, OK</span></p></body>');
  assert.deepEqual(pageLicenseStates(markedStates, ['TX', 'OK'], phrases).states, ['TX', 'OK']);
});

test('blockRImages: marked images, marked containers, and look-alike file names or alt text', () => {
  const page = pageFromHtml(`<body>
<img data-re-block-r src="/a.png" alt="x">
<figure data-re-block-r><img src="/b.png" alt="y"></figure>
<img src="/img/block-r.svg" alt="logo">
<img src="/c.png" alt="REALTOR® logo">
<img src="/headshot.png" alt="Maren Okafor, REALTOR®">
<img src="/hidden-block-r.png" hidden alt="Block R">
<span data-re-block-r>R</span>
</body>`);
  const found = blockRImages(page).map((b) => [b.element.attrs.find((a) => a.name === 'src')?.value ?? b.element.tagName, b.source]);
  assert.deepEqual(found, [['/a.png', 'markup'], ['/b.png', 'markup'], ['/img/block-r.svg', 'heuristic'], ['/c.png', 'heuristic'], ['span', 'markup']]);
});

// ---- check: member pages -------------------------------------------------------------------------------

test('a member page with correct marks and the footnote at the bottom passes', async () => {
  const r = await checkPages(withHome('about/index.html', `<p>Maren Okafor, REALTOR®, sells homes by the marsh.</p>${FOOTER}${FOOTNOTE}`), TX);
  assert.deepEqual(r.findings.filter((f) => f.status === 'open'), []);
});

test('a member page missing the footnote, or with it above the first use, yields REALTOR-FOOTNOTE', async () => {
  const missing = await checkPages(withHome('about/index.html', `<p>Maren Okafor, REALTOR®.</p>${FOOTER}`), TX);
  assert.deepEqual(ids(missing.findings), ['REALTOR-FOOTNOTE']);
  assert.equal(missing.findings[0].evidence.problem, 'missing');
  assert.equal(missing.findings[0].location.page, '/about/');
  const above = await checkPages(withHome('about/index.html', `${FOOTNOTE}<p>Maren Okafor, REALTOR®.</p>${FOOTER}`), TX);
  assert.deepEqual(above.findings.map((f) => [f.rule, f.evidence.problem]), [['REALTOR-FOOTNOTE', 'above-first-use']]);
  // A page that marks a footnote counts only marked footnotes, and the mark must hold the definition.
  const wrongMark = await checkPages(withHome('about/index.html', `<p>Maren Okafor, REALTOR®.</p>${FOOTER}<p data-re-realtor-footnote>REALTOR® is a mark.</p>${FOOTNOTE}`), TX);
  // (The unmarked definition is then ordinary copy, so its leading "REALTOR®" is not next to a name.)
  assert.deepEqual(ids(wrongMark.findings), ['REALTOR-ADJACENT', 'REALTOR-FOOTNOTE']);
  assert.deepEqual(wrongMark.findings.filter((f) => f.rule === 'REALTOR-FOOTNOTE').map((f) => [f.evidence.problem, f.evidence.marked]), [['missing', true]]);
  const goodMark = await checkPages(withHome('about/index.html', `<p>Maren Okafor, REALTOR®.</p>${FOOTER}${FOOTNOTE.replace('<p>', '<p data-re-realtor-footnote>')}`), TX);
  assert.deepEqual(goodMark.findings, []);
});

test('the run reports each misuse with its message and evidence, and the term only in an e-mail is no use', async () => {
  const r = await checkPages(withHome('about/index.html', `<p>Maren Okafor, Top Chicago REALTOR®.</p>
<p>Ask any realtor.</p><p>Maren Okafor, REALTOR, at your service.</p><p>Find a REALTOR® today.</p>${FOOTER}${FOOTNOTE}`), TX);
  assert.deepEqual(ids(r.findings), ['REALTOR-ADJACENT', 'REALTOR-CASE', 'REALTOR-DESCRIPTOR']);
  const desc = r.findings.find((f) => f.rule === 'REALTOR-DESCRIPTOR' && f.evidence.descriptor === 'Top Chicago');
  assert.match(desc.message, /"Top Chicago REALTOR®"/);
  assert.equal(desc.severity, 'confirm');
  assert.equal(desc.location.excerpt, 'Maren Okafor, Top Chicago REALTOR®.');
  assert.ok(r.findings.some((f) => f.rule === 'REALTOR-CASE' && f.evidence.problem === 'symbol'));
  assert.ok(r.findings.some((f) => f.rule === 'REALTOR-CASE' && f.evidence.problem === 'case' && f.evidence.written === 'realtor'));
  assert.equal(new Set(r.findings.map((f) => f.id)).size, r.findings.length, 'finding ids are distinct');
  const mail = await checkPages(withHome('about/index.html', `<p>Write to maren@realtor-okafor.test.</p>${FOOTER}`), TX);
  assert.deepEqual(mail.findings, [], 'no term use, so no footnote is needed either');
});

test('a Block R logo passes only when it is byte-for-byte an official upload of the client', async () => {
  const site = copyFixture(TX, 're-realtor-site-');
  try {
    const page = withHome('about/index.html', `<p><img data-re-block-r src="/images/block-r.png" alt="Block R"></p>${FOOTER}`);
    const none = await checkPages(page, site, { files: { 'images/block-r.png': LOGO } });
    assert.deepEqual(none.findings.map((f) => [f.rule, f.evidence.problem]), [['REALTOR-BLOCK-R', 'no-official-upload']]);
    fs.mkdirSync(path.join(site, 'media/realtor-marks'), { recursive: true });
    fs.writeFileSync(path.join(site, 'media/realtor-marks/block-r.png'), LOGO);
    assert.equal(officialUploads(site, 'media/realtor-marks').size, 1);
    const ok = await checkPages(page, site, { files: { 'images/block-r.png': LOGO } });
    assert.deepEqual(ok.findings, []);
    const altered = await checkPages(page, site, { files: { 'images/block-r.png': makePng(24, 24, [0, 80, 161]) } });
    assert.deepEqual(altered.findings.map((f) => [f.rule, f.evidence.problem]), [['REALTOR-BLOCK-R', 'not-official']]);
    const missing = await checkPages(page, site);
    assert.deepEqual(missing.findings.map((f) => f.evidence.problem), ['no-file']);
    const remote = await checkPages(withHome('about/index.html', `<img data-re-block-r src="https://cdn.example.test/block-r.png" alt="">${FOOTER}`), site);
    assert.deepEqual(remote.findings.map((f) => f.evidence.problem), ['remote']);
    const heuristic = await checkPages(withHome('about/index.html', `<img src="../img/block-r.png" alt="">${FOOTER}`), site, { files: { 'img/block-r.png': LOGO } });
    assert.deepEqual(heuristic.findings, [], 'an unmarked look-alike that is the official file passes');
    // A symbolic link in the upload folder is never read.
    fs.rmSync(path.join(site, 'media/realtor-marks/block-r.png'));
    const outside = path.join(os.tmpdir(), `re-realtor-logo-${process.pid}.png`);
    fs.writeFileSync(outside, LOGO);
    try {
      fs.symlinkSync(outside, path.join(site, 'media/realtor-marks/block-r.png'));
      assert.equal(officialUploads(site, 'media/realtor-marks').size, 0);
    } finally {
      fs.rmSync(outside, { force: true });
    }
    assert.equal(officialUploads(site, '../outside').size, 0);
    assert.equal(officialUploads(null, 'media').size, 0);
  } finally {
    removeCopy(site);
  }
});

test('NAR-12-5: a member page without the firm name is reported', async () => {
  const r = await checkPages(withHome('about/index.html', '<p>Maren grew up by the marsh.</p>'), TX);
  assert.deepEqual(r.findings.map((f) => [f.rule, f.location.page]), [['NAR-12-5', '/about/']]);
  assert.deepEqual(r.findings[0].evidence.expected, ['Tidewater Lane Realty LLC']);
});

test('NAR-12-9: the firm name with every license state on one page; marked pages need the license-states mark', async () => {
  const none = await checkPages({ 'index.html': ['<p>Tidewater Lane Realty LLC, Port Alder, TX 77999.</p>', 'home'] }, TX);
  assert.deepEqual(none.findings.map((f) => [f.rule, f.location.root]), [['NAR-12-9', 'dist']]);
  assert.deepEqual(none.findings[0].evidence.missing, ['state:TX']);
  const marked = await checkPages({ 'index.html': ['<p data-re-identity="line"><span data-re-identity="brokerage">Tidewater Lane Realty LLC</span>.</p><p>Licensed in Texas.</p>', 'home'] }, TX);
  assert.deepEqual(ids(marked.findings), ['NAR-12-9']);
  const markedOk = await checkPages({ 'index.html': ['<p data-re-identity="line"><span data-re-identity="brokerage">Tidewater Lane Realty LLC</span>, <span data-re-identity="license-states">licensed in TX</span>.</p>', 'home'] }, TX);
  assert.deepEqual(markedOk.findings, []);
  // Two license states: both must be named.
  const site = copyFixture(TX, 're-realtor-states-');
  try {
    editYaml(path.join(site, 'content/site/site.yaml'), (d) => { d.setIn(['identity', 'license_states'], ['TX', 'OK']); });
    const one = await checkPages({ 'index.html': [FOOTER, 'home'] }, site);
    assert.deepEqual(one.findings.filter((f) => f.rule === 'NAR-12-9').map((f) => f.evidence.missing), [['state:OK']]);
    const both = await checkPages({ 'index.html': [FOOTER.replace('Licensed in Texas.', 'Licensed in Texas and Oklahoma.'), 'home'] }, site);
    assert.deepEqual(both.findings.filter((f) => f.rule.startsWith('NAR-')), []);
  } finally {
    removeCopy(site);
  }
});

// ---- check: non-members and runs without the site --------------------------------------------------------

test('a non-member may use neither the term nor the Block R logo; the association name and domains are fine', async () => {
  const fine = await checkPages({ 'index.html': ['<p>Coralline Key Realty LLC. Listings also appear on Realtor.com; the National Association of REALTORS® sets MLS policy.</p>', 'home'] }, FL);
  assert.deepEqual(fine.findings, []);
  const bad = await checkPages({
    'index.html': ['<p>Inez Delgado, REALTOR®, and the realtors of the Delgado Team.</p><img src="/block-r.png" alt="">', 'home'],
  }, FL, { files: { 'block-r.png': LOGO } });
  assert.deepEqual(ids(bad.findings), ['REALTOR-NON-MEMBER']);
  assert.deepEqual(bad.findings.map((f) => f.evidence.mark).sort(), ['block-r', 'term', 'term']);
  assert.ok(bad.findings.every((f) => f.severity === 'blocker'));
});

test('without --site the plugin is skipped; a site.yaml that does not validate reports nothing', async () => {
  const r = await checkPages({ 'index.html': ['<p>Top Chicago realtor</p>', 'home'] }, null);
  assert.deepEqual(r.findings, []);
  assert.equal(r.report.checks.find((c) => c.id === REALTOR_PLUGIN_ID).status, 'skipped');
  const site = copyFixture(TX, 're-realtor-bad-');
  try {
    editYaml(path.join(site, 'content/site/site.yaml'), (d) => { d.setIn(['is_realtor_member'], 'yes'); });
    const bad = await checkPages({ 'index.html': ['<p>Top Chicago realtor</p>', 'home'] }, site);
    assert.deepEqual(bad.findings, []);
  } finally {
    removeCopy(site);
  }
});

test('the fixtures\' Block R PNGs are regenerated by tools/make-png.js', () => {
  for (const f of ['realtor-marks-misuse', 'realtor-non-member']) {
    assert.deepEqual(fs.readFileSync(fixture('html/compliance', f, 'dist/images/block-r.png')), LOGO, f);
  }
});
