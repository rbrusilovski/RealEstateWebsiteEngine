// Phase 2 Step 3.5: compliance.required-links (TX notice links with their exact labels, the NY Housing and
// Anti-Discrimination Notice, the NY homepage link to the supervising broker's website) and
// compliance.license-labels (TX sales-agent titles, NY prohibited license-type labels); the label strings and
// sizes against the niche report; the Phase 3 size and placement rules and the NY checklist-only rules under
// "Rules to confirm". Pages are written to temp dist folders and checked in process against the base clients.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import {
  requiredLinksPlugin, requiredLinkRequirements, targetProblem, hostOf, REQUIRED_LINK_RULES, LINK_PLACEMENTS, LINK_TARGETS,
} from '../src/checks/compliance/required-links.js';
import {
  licenseLabels, licenseLabelRequirements, labelMatches, titleWindow, LICENSE_LABEL_RULES, LICENSE_LABEL_TWINS, LABEL_MATCHES, TITLE_WINDOW_WORDS,
} from '../src/checks/compliance/license-labels.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const TX = fixture('clients/harbor-solo-tx');
const NY = fixture('clients/hudson-team-ny');
const IDS = new Set([...REQUIRED_LINK_RULES, ...LICENSE_LABEL_RULES]);
const NICHE = fs.readFileSync(path.join(REPO_ROOT, 'docs/research/niche.md'), 'utf8');
const stateRules = (st) => parseYaml(fs.readFileSync(path.join(REPO_ROOT, `data/compliance/states/${st}.yaml`), 'utf8')).rules;
const rule = (st, id) => stateRules(st).find((r) => r.id === id);

const html = (body, kind) => `<!doctype html>\n<html lang="en-US">\n<head>\n<meta charset="utf-8">\n${kind ? `<meta name="re-page-kind" content="${kind}">\n` : ''}<title>Fixture</title>\n</head>\n<body>\n<h1>Fixture page</h1>\n${body}\n</body>\n</html>\n`;

/**
 * Check a temp dist against a site. `pages` maps a dist-relative file to a body fragment, [fragment, kind],
 * or, for a non-HTML file, { raw: content }.
 */
async function checkPages(pages, site) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-links-'));
  try {
    for (const [file, v] of Object.entries(pages)) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      if (v && typeof v === 'object' && 'raw' in v) { fs.writeFileSync(path.join(dir, file), v.raw); continue; }
      const [body, kind] = Array.isArray(v) ? v : [v, undefined];
      fs.writeFileSync(path.join(dir, file), html(body, kind));
    }
    const r = await main(['check', dir, '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    const findings = report.findings.filter((f) => IDS.has(f.rule));
    return { exit: r.exitCode, report, findings, ids: [...new Set(findings.map((f) => f.rule))].sort() };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Step 4.2: harbor is a REALTOR® member, so the homepage also shows the state of licensure (NAR-12-9).
const TX_ID = '<p>Maren Okafor, sales agent with Tidewater Lane Realty LLC. Licensed in Texas.</p>';
const IABS = 'Texas Real Estate Commission Information About Brokerage Services';
const CPN = 'Texas Real Estate Commission Consumer Protection Notice';
const link = (label, href, ruleId) => `<a${ruleId ? ` data-re-required-link="${ruleId}"` : ''} href="${href}">${label}</a>`;
const TX_FILES = { 'notices/iabs.pdf': { raw: 'fixture' }, 'notices/cpn.pdf': { raw: 'fixture' } };
const txHome = (links) => ({ 'index.html': `${TX_ID}<footer><p>${links}</p></footer>`, ...TX_FILES });
const GOOD_TX_LINKS = `${link(IABS, '/notices/iabs.pdf')} ${link(CPN, 'notices/cpn.pdf')}`;

const NY_ID = '<footer><p>Albright Team at Kestrel Falls Realty LLC, 31 Mill Street, Kestrel Falls, NY 12999, (518) 555-0130.</p>';
const NY_NOTICE = link('New York State Housing and Anti-Discrimination Notice', 'https://notices.albright-team.test/fhn.pdf');
const NY_BROKER = link('Kestrel Falls Realty LLC', 'https://kestrel-falls-realty.test/');
const nyPage = (extra = '') => `${NY_ID}<p>${extra}</p></footer>`;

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

test('plugin shapes: inputs dist and site, check only, one params schema per base rule, rules and twins declared in data', () => {
  // Step 7.3: license-labels also declares the two confirm twins, after its rules and with no params schema.
  for (const [p, id, rules, twins] of [
    [requiredLinksPlugin, 'compliance.required-links', ['NY-BROKER-SITE-LINK', 'NY-HOUSING-NOTICE', 'TX-CPN-LINK', 'TX-IABS-LINK'], []],
    [licenseLabels, 'compliance.license-labels', ['NY-LICENSE-TYPE', 'TX-LICENSE-TITLE'], ['NY-LICENSE-TYPE-UNMARKED', 'TX-LICENSE-TITLE-UNMARKED']],
  ]) {
    assert.equal(p.id, id);
    assert.deepEqual(p.inputs, ['dist', 'site']);
    assert.deepEqual(p.commands, ['check']);
    assert.deepEqual(p.tags, ['compliance', id.split('.')[1]]);
    assert.deepEqual(p.rules, [...rules, ...twins]);
    assert.deepEqual(Object.keys(p.paramsSchemas).sort(), rules);
    for (const t of twins) assertTwin(rule(t.slice(0, 2), t.replace(/-UNMARKED$/, '')), rule(t.slice(0, 2), t));
    for (const r of rules) {
      const data = rule(r.slice(0, 2), r);
      assert.equal(data.check, id, r);
      assert.equal(data.severity, 'blocker', r);
      assert.equal(data.confidence, 'primary', r);
    }
  }
  assert.deepEqual(LICENSE_LABEL_TWINS, { 'NY-LICENSE-TYPE': 'NY-LICENSE-TYPE-UNMARKED', 'TX-LICENSE-TITLE': 'TX-LICENSE-TITLE-UNMARKED' });
  assert.deepEqual(LINK_PLACEMENTS, ['home', 'site']);
  assert.deepEqual(LINK_TARGETS, ['any', 'brokerage-website']);
  assert.deepEqual(LABEL_MATCHES, ['word', 'whole']);
});

test('label strings and sizes match niche §4.2/§9 character for character', () => {
  const sizes = (id) => rule('TX', id).params.min_sizes;
  for (const [linkId, sizeId, section] of [['TX-IABS-LINK', 'TX-IABS-LINK-SIZE', '§531.20'], ['TX-CPN-LINK', 'TX-CPN-LINK-SIZE', '§531.18']]) {
    const labels = rule('TX', linkId).params.labels;
    assert.equal(labels.length, 2);
    assert.deepEqual(sizes(sizeId).map((s) => s.label), labels, 'the size rule covers the same two labels');
    for (const s of sizes(sizeId)) {
      // §4.2 (curly-free straight quotes) and §9 both give each label with its minimum size.
      const quoted = `"${s.label}" ≥${s.min_pt} pt`;
      const quoted42 = `"${s.label}" (≥${s.min_pt} pt)`;
      assert.ok(NICHE.includes(quoted42), `niche §4.2 has ${quoted42}`);
      assert.ok(NICHE.includes(quoted), `niche §9 has ${quoted}`);
      assert.equal(s.min_px, Math.round((s.min_pt * 4 / 3) * 100) / 100, `${s.min_pt} pt in CSS px`);
    }
    assert.deepEqual(sizes(sizeId).map((s) => [s.min_pt, s.min_px]), [[10, 13.33], [12, 16]]);
    assert.match(NICHE, new RegExp(`${section.replace('.', '\\.')}`));
  }
  assert.deepEqual(rule('TX', 'TX-IABS-LINK').params.labels, [IABS, 'TREC Information About Brokerage Services']);
  assert.deepEqual(rule('TX', 'TX-CPN-LINK').params.labels, [CPN, 'TREC Consumer Protection Notice']);

  const tx = rule('TX', 'TX-LICENSE-TITLE').params;
  assert.deepEqual(tx.prohibited.map((e) => [e.label, e.match, e.license_types]), [
    ['broker', 'word', ['sales_agent']], ['owner', 'word', ['sales_agent']], ['president', 'word', ['sales_agent']], ['CEO', 'word', ['sales_agent']],
  ]);
  assert.ok(NICHE.includes('Sales agents may not be called "broker"'));
  assert.ok(NICHE.includes('titles like owner/president/CEO implying a sales agent runs the brokerage are misleading, including in a URL'));
  assert.equal(tx.check_site_url, true);

  const ny = rule('NY', 'NY-LICENSE-TYPE').params;
  assert.deepEqual(ny.prohibited.map((e) => [e.label, e.match]), [['sales associate', 'word'], ['licensed sales agent', 'word'], ['broker', 'whole']]);
  assert.ok(NICHE.includes('"sales associate," "licensed sales agent," or plain "broker" for an associate are prohibited'));
  assert.deepEqual(rule('NY', 'NY-HOUSING-NOTICE').params.label_contains, ['Housing and Anti-Discrimination Notice']);
  assert.ok(NICHE.includes('The NYS Housing and Anti-Discrimination Notice must be prominently displayed'));
});

test('NY: notice placement is a Phase 3 confirm; Reasonable Accommodation, SOP and license-type wording are checklist-only', () => {
  const p = rule('NY', 'NY-HOUSING-NOTICE-PLACEMENT');
  assert.deepEqual([p.check, p.deferred.phase, p.severity, p.confidence, p.sources[0].evidence_label], ['browser.prominence', 3, 'confirm', 'secondary', 'S']);
  for (const id of ['NY-REASONABLE-ACCOMMODATION-LINK', 'NY-SOP-POSTING']) {
    const r = rule('NY', id);
    assert.deepEqual([r.check, r.severity, r.confidence, r.sources[0].evidence_label], ['engine.checklist', 'info', 'unverified', 'S'], id);
  }
  const w = rule('NY', 'NY-LICENSE-TYPE-WORDING');
  assert.deepEqual([w.check, w.severity], ['engine.checklist', 'info']);
  for (const id of ['TX-IABS-LINK-SIZE', 'TX-CPN-LINK-SIZE']) {
    const r = rule('TX', id);
    assert.deepEqual([r.check, r.deferred.phase, r.severity, r.applies_to.pages], ['browser.prominence', 3, 'blocker', ['home']], id);
  }
});

test('targetProblem: web addresses and files of the built site open; empty, fragment, other schemes and missing files do not', () => {
  const files = new Set(['index.html', 'notices/iabs.pdf', 'notices/cpn/index.html', 'about.html']);
  const cases = [
    ['https://www.trec.texas.gov/x.pdf', '/', null], ['http://a.test/', '/', null], ['//cdn.test/x.pdf', '/', null],
    ['/notices/iabs.pdf', '/', null], ['notices/iabs.pdf', '/', null], ['../notices/iabs.pdf', '/about/', null],
    ['iabs.pdf', '/notices/page.html', null], ['/notices/cpn/', '/', null], ['/notices/cpn', '/', null], ['/about', '/', null],
    ['/notices/iabs.pdf?v=2#p1', '/', null], ['/notices/%69abs.pdf', '/', null], ['/', '/x/', null],
    ['', '/', 'target-missing'], [null, '/', 'target-missing'], ['#iabs', '/', 'target-missing'],
    ['javascript:void(0)', '/', 'target-scheme'], ['mailto:a@b.test', '/', 'target-scheme'], ['https://', '/', 'target-scheme'],
    ['/notices/missing.pdf', '/', 'target-broken'], ['../../etc/passwd', '/', 'target-broken'], ['/%E0%A4%A', '/', 'target-broken'],
  ];
  for (const [href, from, want] of cases) assert.equal(targetProblem(href, from, files), want, `${href} from ${from}`);
  assert.equal(hostOf('https://WWW.Kestrel-Falls-Realty.test/about'), 'kestrel-falls-realty.test');
  assert.equal(hostOf('mailto:x@y.test'), null);
  assert.equal(hostOf('not a url'), null);
});

test('labelMatches: word labels match whole words (plural too), whole labels match a whole segment', () => {
  const w = (label) => ({ label, match: 'word' });
  assert.ok(labelMatches(w('broker'), 'Maren Okafor, Broker'));
  assert.ok(labelMatches(w('broker'), 'broker-associate'));
  assert.ok(labelMatches(w('broker'), 'one of our brokers'));
  assert.ok(!labelMatches(w('broker'), 'Tidewater brokerage'));
  assert.ok(labelMatches(w('CEO'), 'founder & ceo'));
  assert.ok(labelMatches(w('licensed sales agent'), 'Licensed   Sales Agent'));
  assert.ok(!labelMatches(w('sales associate'), 'sales and associate'));
  assert.ok(!labelMatches(w('owner'), 'TODO: role'));
  const whole = { label: 'broker', match: 'whole' };
  assert.ok(labelMatches(whole, 'Nora Albright, Broker.'));
  assert.ok(labelMatches(whole, 'Broker (team lead)'));
  assert.ok(!labelMatches(whole, 'Associate Real Estate Broker, team lead'));
  assert.ok(!labelMatches(whole, ''));
});

test('TX: the two notice links with their exact labels on the homepage pass, marked or not, long or TREC labels', async () => {
  assert.deepEqual((await checkPages(txHome(GOOD_TX_LINKS), TX)).ids, []);
  const trec = await checkPages(txHome(`${link('  TREC   information about brokerage services ', 'https://trec.test/iabs.pdf', 'TX-IABS-LINK')} <span data-re-required-link="TX-CPN-LINK">${link('TREC Consumer Protection Notice', '/notices/cpn.pdf')} (PDF)</span>`), TX);
  assert.deepEqual(trec.ids, [], 'case and white space are ignored; a marked container stands for its link');
  assert.equal(trec.exit, 0);
});

test('TX: a missing, wrongly labelled, hidden, off-homepage or broken link fails its rule only', async () => {
  const missing = await checkPages(txHome(link(CPN, '/notices/cpn.pdf')), TX);
  assert.equal(missing.exit, 1);
  assert.deepEqual(missing.findings.map((f) => [f.rule, f.severity, f.location.page, f.evidence.problems]), [['TX-IABS-LINK', 'blocker', '/', ['missing']]]);
  assert.match(missing.findings[0].message, /does not show a link labelled "Texas Real Estate Commission Information About Brokerage Services" or "TREC Information About Brokerage Services", which TX requires on the homepage \(TX-IABS-LINK\)/);

  // A marked link with another label fails, even with a correct unmarked link beside it.
  const wrong = await checkPages(txHome(`${link(IABS, '/notices/iabs.pdf')} ${link('Consumer Protection Notice', '/notices/cpn.pdf', 'TX-CPN-LINK')} ${link(CPN, '/notices/cpn.pdf')}`), TX);
  assert.deepEqual(wrong.findings.map((f) => [f.rule, f.evidence.label, f.evidence.source, f.evidence.problems]), [['TX-CPN-LINK', 'Consumer Protection Notice', 'markup', ['label']]]);
  assert.ok(wrong.findings[0].location.line > 0);

  // An unmarked near-miss label is not the link.
  const near = await checkPages(txHome(`${link(IABS, '/notices/iabs.pdf')} ${link('TREC Consumer Protection Notices', '/notices/cpn.pdf')}`), TX);
  assert.deepEqual(near.findings.map((f) => [f.rule, f.evidence.problems]), [['TX-CPN-LINK', ['missing']]]);

  const hidden = await checkPages(txHome(`${link(IABS, '/notices/iabs.pdf')} <span hidden>${link(CPN, '/notices/cpn.pdf')}</span>`), TX);
  assert.deepEqual(hidden.ids, ['TX-CPN-LINK']);

  const elsewhere = await checkPages({ 'index.html': TX_ID, 'about/index.html': `<p>${GOOD_TX_LINKS}</p>`, ...TX_FILES }, TX);
  assert.deepEqual(elsewhere.findings.map((f) => [f.rule, f.location.page]), [['TX-CPN-LINK', '/'], ['TX-IABS-LINK', '/']]);

  const targets = await checkPages(txHome(`${link(IABS, '/notices/gone.pdf', 'TX-IABS-LINK')} ${link(CPN, '#cpn')}`), TX);
  assert.deepEqual(targets.findings.map((f) => [f.rule, f.evidence.source, f.evidence.problems]), [
    ['TX-CPN-LINK', 'heuristic', ['target-missing']], ['TX-IABS-LINK', 'markup', ['target-broken']],
  ]);
  assert.match(targets.findings[1].message, /points to a file the built site does not have/);

  // A broken unmarked link is not reported when another link satisfies the rule on the page.
  const second = await checkPages(txHome(`${GOOD_TX_LINKS} ${link(CPN, 'mailto:x@okafor-homes.test')}`), TX);
  assert.deepEqual(second.ids, []);
  const scheme = await checkPages(txHome(`${link(IABS, '/notices/iabs.pdf')} ${link(CPN, 'mailto:x@okafor-homes.test')}`), TX);
  assert.deepEqual(scheme.findings.map((f) => f.evidence.problems), [['target-scheme']]);
});

test('TX: the meta decides the homepage; no homepage gives one finding per rule at the dist root', async () => {
  const meta = await checkPages({ 'start/index.html': [`${TX_ID}<p>${link(IABS, 'https://n.test/i.pdf')} ${link(CPN, 'https://n.test/c.pdf')}</p>`, 'home'], 'index.html': ['<p>Hello.</p>', 'other'] }, TX);
  assert.deepEqual(meta.ids, []);
  const none = await checkPages({ 'about/index.html': `${TX_ID}<p>${GOOD_TX_LINKS}</p>`, ...TX_FILES }, TX);
  assert.deepEqual(none.findings.map((f) => [f.rule, f.location.root, f.location.file]), [['TX-CPN-LINK', 'dist', null], ['TX-IABS-LINK', 'dist', null]]);
  assert.match(none.findings[0].message, /No homepage was found/);
});

test('NY: the notice on any page and the broker-site link on the homepage pass, marked, unmarked or shown inline', async () => {
  const ok = await checkPages({ 'index.html': nyPage(NY_BROKER), 'contact/index.html': nyPage(NY_NOTICE) }, NY);
  assert.deepEqual(ok.ids, []);
  assert.equal(ok.exit, 0);
  const inline = await checkPages({
    'index.html': nyPage(`<a data-re-required-link="NY-BROKER-SITE-LINK" href="https://www.kestrel-falls-realty.test/agents">Our broker</a>`),
    'fair-housing/index.html': nyPage('<section data-re-required-link="NY-HOUSING-NOTICE"><h2>Notice</h2><p>Full text of the notice.</p></section>'),
  }, NY);
  assert.deepEqual(inline.ids, [], 'a marked element without a link is the notice shown; the broker link may open any page of that host');
});

test('NY: a missing notice, a missing or wrong broker-site link, and no website (no requirement)', async () => {
  const none = await checkPages({ 'index.html': nyPage(NY_BROKER), 'search/index.html': [nyPage('<a href="/x/">Housing notice</a>'), 'listings-index'] }, NY);
  assert.deepEqual(none.findings.map((f) => [f.rule, f.location.root, f.evidence.problems]), [['NY-HOUSING-NOTICE', 'dist', ['missing']]]);
  assert.match(none.findings[0].message, /No page of the site shows the Housing and Anti-Discrimination Notice/);

  const broken = await checkPages({ 'index.html': nyPage(`${NY_BROKER} ${link('Housing and Anti-Discrimination Notice', '/notices/fhn.pdf')}`) }, NY);
  assert.deepEqual(broken.findings.map((f) => [f.rule, f.location.page, f.evidence.problems]), [['NY-HOUSING-NOTICE', '/', ['target-broken']]]);

  const noBroker = await checkPages({ 'index.html': nyPage(NY_NOTICE), 'about/index.html': nyPage(NY_BROKER) }, NY);
  assert.deepEqual(noBroker.findings.map((f) => [f.rule, f.location.page, f.evidence.problems]), [['NY-BROKER-SITE-LINK', '/', ['missing']]]);
  assert.match(noBroker.findings[0].message, /does not show a link to the supervising broker's website/);

  const other = await checkPages({ 'index.html': nyPage(`${NY_NOTICE} <a data-re-required-link="NY-BROKER-SITE-LINK" href="https://other-realty.test/">Our broker</a>`) }, NY);
  assert.deepEqual(other.findings.map((f) => [f.rule, f.evidence.problems]), [['NY-BROKER-SITE-LINK', ['target-not-brokerage-website']]]);

  const site = copyFixture(NY);
  try {
    editYaml(path.join(site, 'content/site/site.yaml'), (doc) => { doc.deleteIn(['identity', 'brokerage', 'website']); });
    const r = await checkPages({ 'index.html': nyPage(NY_NOTICE) }, site);
    assert.deepEqual(r.ids, []);
  } finally { removeCopy(site); }
});

test('TX titles: a sales agent called broker, owner, president or CEO on a page, in role_title or in the domain', async () => {
  const links = `<footer><p>${link(IABS, 'https://n.test/i.pdf')} ${link(CPN, 'https://n.test/c.pdf')}</p></footer>`;
  const text = await checkPages({ 'index.html': `<p>Maren Okafor, Broker, with Tidewater Lane Realty LLC.</p>${links}`, 'about/index.html': '<p>Meet Maren Okafor - Owner and CEO.</p>' }, TX);
  assert.deepEqual(text.findings.map((f) => [f.rule, f.location.page, f.evidence.label, f.evidence.source]).sort(), [
    ['TX-LICENSE-TITLE', '/', 'broker', 'text'], ['TX-LICENSE-TITLE', '/about/', 'CEO', 'text'], ['TX-LICENSE-TITLE', '/about/', 'owner', 'text'],
  ]);
  assert.match(text.findings.find((f) => f.location.page === '/').message, /labels TX licensee Maren Okafor with "broker" \(", Broker,"\), which TX does not allow for a sales_agent licensee \(TX-LICENSE-TITLE\)/);

  const markedPage = await checkPages({ 'index.html': `<p data-re-identity="line"><span data-re-identity="licensee">Maren Okafor</span>, <span data-re-identity="license-type">President</span>, <span data-re-identity="brokerage">Tidewater Lane Realty LLC</span></p>${links}` }, TX);
  assert.deepEqual(markedPage.findings.map((f) => [f.evidence.label, f.evidence.source, f.location.line > 0]), [['president', 'markup', true]]);

  // Not titles: the brokerage's own name, a sales agent working "with her broker" after the clause ends, another page's topic.
  const fine = await checkPages({ 'index.html': `<p>Maren Okafor, sales agent with Tidewater Lane Realty LLC. Ask her broker anything.</p>${links}`, 'owner-financing/index.html': '<p>Owner financing explained.</p>' }, TX);
  assert.deepEqual(fine.ids, []);

  const site = copyFixture(TX);
  try {
    editYaml(path.join(site, 'content/people/maren-okafor.md'), (doc) => { doc.set('role_title', 'Owner, sales agent'); });
    editYaml(path.join(site, 'content/site/site.yaml'), (doc) => {
      doc.set('site_url', 'https://okafor-ceo.test');
      doc.setIn(['identity', 'brokerage', 'licensed_name'], 'Tidewater Brokers LLC');
    });
    const r = await checkPages({ 'index.html': `<p>Maren Okafor, sales agent with Tidewater Brokers LLC.</p>${links}` }, site);
    assert.deepEqual(r.findings.map((f) => [f.location.root, f.location.field, f.evidence.label, f.evidence.source]), [
      ['site', '/role_title', 'owner', 'content'], ['site', '/site_url', 'CEO', 'site_url'],
    ]);
    assert.ok(r.findings.every((f) => f.location.line > 0));
    // A broker on the site: the sales-agent prohibitions no longer cover the domain.
    editYaml(path.join(site, 'content/people/maren-okafor.md'), (doc) => { doc.setIn(['licenses', 0, 'type'], 'broker'); });
    const b = await checkPages({ 'index.html': `<p>Maren Okafor, Broker, with Tidewater Brokers LLC.</p>${links}` }, site);
    assert.deepEqual(b.ids, []);
  } finally { removeCopy(site); }
});

test('titleWindow: a title follows the name after a separator, up to the clause end, the next name, prose or a word cap', () => {
  assert.equal(titleWindow(', Broker, with Tidewater.'), ', Broker, ');
  assert.equal(titleWindow(' | Owner'), ' | Owner');
  assert.equal(titleWindow(' - Owner and CEO.'), ' - Owner and CEO');
  assert.equal(titleWindow(' (Broker) at Tidewater'), ' (Broker) ');
  assert.equal(titleWindow(', sales associate, and Nora Albright, team lead.', ['Nora Albright']), ', sales associate, ');
  assert.equal(titleWindow(' | Sold homes | Owner'), ' | Sold homes ');
  // Not a title position: prose straight after the name, a possessive, a hyphenated surname, an empty window.
  assert.equal(titleWindow(' helps owners in Port Alder sell homes near the marsh, with support from her managing broker.'), null);
  assert.equal(titleWindow("'s broker"), null);
  assert.equal(titleWindow('-Smith, Broker'), null);
  assert.equal(titleWindow(', who reports to her broker.'), null);
  assert.equal(titleWindow(', .'), null);
  const long = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'Owner'].join(' ');
  assert.equal(TITLE_WINDOW_WORDS, 8);
  assert.equal(titleWindow(`, ${long}`).trim(), ', one two three four five six seven eight');
});

test('titleWindow (R2-C8): conjunctions, "not", possessives, a closing parenthesis and a second comma end the window', () => {
  const TITLE_WORDS = /\b(?:broker|owner|president|ceo)s?\b/i;
  const prose = [
    [', or her broker, can answer questions about your offer.', null],
    [' (sales agent) and her broker review every offer.', ' (sales agent) '],
    [', your agent, not the owner of the brokerage', null],
    [', sales agent, and her managing broker review every offer with you.', ', sales agent, '],
    [', sales agent, but the managing broker signs every contract.', ', sales agent, '],
    [', sales agent, then the managing broker signs every contract.', ', sales agent, '],
    [' (sales agent), with her broker on every call.', ' (sales agent), '],
  ];
  for (const [rest, want] of prose) {
    const win = titleWindow(rest);
    assert.equal(win, want, rest);
    assert.ok(!TITLE_WORDS.test(win ?? ''), rest);
  }
  // Titles still in the window: after one separator, joined by "/" or a dash, or capitalised titles joined by "and"/"or".
  assert.equal(titleWindow(', Broker'), ', Broker');
  assert.equal(titleWindow(' | Owner'), ' | Owner');
  assert.equal(titleWindow(', Broker/Owner'), ', Broker/Owner');
  assert.equal(titleWindow(', Broker – Owner'), ', Broker – Owner');
  // R3-C5: a designation (or any capitalised word) after a further comma keeps a title list going.
  assert.equal(titleWindow(', Broker, REALTOR®'), ', Broker, REALTOR®');
  assert.equal(titleWindow(', Founder and CEO'), ', Founder and CEO');
  assert.equal(titleWindow(' | President or CEO'), ' | President or CEO');
  // A comma segment of designations only does not close a `,` window: the title after it still counts.
  assert.equal(titleWindow(', REALTOR®, Broker Associate'), ', REALTOR®, Broker Associate');
  assert.equal(titleWindow(', ABR, CRS, Owner, with Tidewater.'), ', ABR, CRS, Owner, ');
  // The closing parenthesis ends a `(` window only; an unclosed one runs on.
  assert.equal(titleWindow(' (Broker), Owner'), ' (Broker), ');
  assert.equal(titleWindow(' (Broker Owner'), ' (Broker Owner');
});

test('titleWindow (R3-C5): a title list after commas, and "and"/"or" before a prohibited label, stay in the window', () => {
  const TX_LABELS = rule('TX', 'TX-LICENSE-TITLE').params.prohibited.filter((e) => e.license_types.includes('sales_agent')).map((e) => e.label);
  assert.deepEqual(TX_LABELS, ['broker', 'owner', 'president', 'CEO']);
  const kept = [
    [', Founder, Broker', /Broker$/],
    [', Sales Agent, Owner', /Owner$/],
    [', Team Lead, Broker', /Broker$/],
    [', sales agent and broker', /broker$/],
    [', REALTOR® and broker', /broker$/],
  ];
  for (const [rest, label] of kept) {
    const win = titleWindow(rest, [], TX_LABELS);
    assert.equal(win, rest, rest);
    assert.match(win, label, rest);
  }
  // A capitalised word or a designation after a further comma keeps the list going with no labels too.
  assert.equal(titleWindow(', Founder, Broker'), ', Founder, Broker');
  assert.equal(titleWindow(', Founder, Broker, with Tidewater.', [], TX_LABELS), ', Founder, Broker, ');
  // Without the labels, "and" before a lower-case word still ends the window.
  assert.equal(titleWindow(', sales agent and broker'), ', sales agent ');
  // The round-2 (R2-C8) prose cases keep their windows with the labels passed.
  const prose = [
    [', sales agent, and her managing broker review every offer with you.', ', sales agent, '],
    [', sales agent, then the managing broker signs every contract.', ', sales agent, '],
    [', sales agent, but the managing broker signs every contract.', ', sales agent, '],
    [', or her broker, can answer questions about your offer.', null],
    [' (sales agent) and her broker review every offer.', ' (sales agent) '],
    [' (sales agent), with her broker on every call.', ' (sales agent), '],
    [', your agent, not the owner of the brokerage', null],
    [', sales agent, and broker Nora Albright signs every contract.', ', sales agent, '],
  ];
  for (const [rest, want] of prose) assert.equal(titleWindow(rest, [], TX_LABELS), want, rest);
  // Unchanged: the closing parenthesis, the 8-word cap.
  assert.equal(titleWindow(' (Broker), Owner', [], TX_LABELS), ' (Broker), ');
  const long = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'Owner'].join(' ');
  assert.equal(titleWindow(`, ${long}`, [], TX_LABELS).trim(), ', one two three four five six seven eight');
});

test('TX titles (C7): prose after a sales agent\'s name is no title; a title after a separator still is', async () => {
  const site = copyFixture(fixture('html/compliance/tx-good'));
  const run = async (sentence) => {
    const file = path.join(site, 'dist/index.html');
    const html0 = fs.readFileSync(path.join(fixture('html/compliance/tx-good'), 'dist/index.html'), 'utf8');
    const from = '<p>Maren Okafor helps Port Alder families buy and sell homes near the marsh.</p>';
    assert.ok(html0.includes(from));
    fs.writeFileSync(file, html0.replace(from, `<p>${sentence}</p>`));
    const r = await main(['check', path.join(site, 'dist'), '--site', TX, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, titles: report.findings.filter((f) => f.rule === 'TX-LICENSE-TITLE').map((f) => [f.location.page, f.evidence.label, f.evidence.source]) };
  };
  try {
    const prose = await run('Maren Okafor helps owners in Port Alder sell homes near the marsh, with support from her managing broker.');
    assert.deepEqual([prose.exit, prose.titles], [0, []]);
    const comma = await run('Maren Okafor, Broker');
    assert.deepEqual([comma.exit, comma.titles], [1, [['/', 'broker', 'text']]]);
    const bar = await run('Maren Okafor | Owner');
    assert.deepEqual([bar.exit, bar.titles], [1, [['/', 'owner', 'text']]]);
    // R2-C8: a conjunction and a possessive end the window, so the sales agent's broker is no title.
    const conj = await run('Maren Okafor, sales agent, and her managing broker review every offer with you.');
    assert.deepEqual([conj.exit, conj.titles], [0, []]);
    const slash = await run('Maren Okafor, Broker/Owner');
    assert.deepEqual([slash.exit, slash.titles], [1, [['/', 'owner', 'text'], ['/', 'broker', 'text']]]);
    // R3-C5: a title list after commas, and "and" before a prohibited label, are still titles.
    const list = await run('Maren Okafor, Founder, Broker');
    assert.deepEqual([list.exit, list.titles], [1, [['/', 'broker', 'text']]]);
    const owner = await run('Maren Okafor, Sales Agent, Owner');
    assert.deepEqual([owner.exit, owner.titles], [1, [['/', 'owner', 'text']]]);
    const and = await run('Maren Okafor, sales agent and broker');
    assert.deepEqual([and.exit, and.titles], [1, [['/', 'broker', 'text']]]);
    const or = await run('Maren Okafor, or her broker, can answer questions about your offer.');
    assert.deepEqual([or.exit, or.titles], [0, []]);
  } finally { removeCopy(site); }
});

test('NY license types: prohibited labels flag, plain "broker" only for an associate broker', async () => {
  const base = `${NY_NOTICE} ${NY_BROKER}`;
  const line = (nora, desmond) => `<p data-re-identity="line"><span data-re-identity="brokerage">Kestrel Falls Realty LLC</span>, <span data-re-identity="broker-phone">(518) 555-0130</span>. <span data-re-identity="licensee">Nora Albright</span>, <span data-re-identity="license-type">${nora}</span>; <span data-re-identity="licensee">Desmond Pike</span>, <span data-re-identity="license-type">${desmond}</span>.</p>`;
  const good = await checkPages({ 'index.html': nyPage(base) + line('Associate Real Estate Broker', 'Licensed Real Estate Salesperson') }, NY);
  assert.deepEqual(good.ids, []);
  const bad = await checkPages({ 'index.html': nyPage(base) + line('Broker', 'Licensed Sales Agent') }, NY);
  assert.deepEqual(bad.findings.map((f) => [f.rule, f.evidence.person, f.evidence.label, f.evidence.source]), [
    ['NY-LICENSE-TYPE', 'nora-albright', 'broker', 'markup'], ['NY-LICENSE-TYPE', 'desmond-pike', 'licensed sales agent', 'markup'],
  ]);
  // Plain "broker" is prohibited for an associate; a salesperson's label is left to the broker's checklist.
  const salesperson = await checkPages({ 'index.html': nyPage(base) + line('Assoc. RE Broker', 'Broker') }, NY);
  assert.deepEqual(salesperson.ids, []);
  const text = await checkPages({ 'index.html': nyPage(base), 'about/index.html': nyPage('Desmond Pike, sales associate, and Nora Albright, team lead.') }, NY);
  assert.deepEqual(text.findings.map((f) => [f.evidence.person, f.evidence.source]), [['desmond-pike', 'text']]);

  const site = copyFixture(NY);
  try {
    editYaml(path.join(site, 'content/people/desmond-pike.md'), (doc) => { doc.set('role_title', 'Sales Associate'); });
    const r = await checkPages({ 'index.html': nyPage(base) }, site);
    assert.deepEqual(r.findings.map((f) => [f.location.field, f.evidence.label]), [['/role_title', 'sales associate']]);
  } finally { removeCopy(site); }
});

test('scope: NY checklist and placement rules are listed for NY sites only; a TX site gets no NY finding; skipped without --site', async () => {
  const listed = async (site) => {
    const out = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    // Step 6.1: every entry carries a reason; checklist-only and later-phase rules are the ones no plugin evaluates.
    return JSON.parse(out.stdout).rules_to_confirm.filter((e) => e.reason === 'checklist-only' || e.reason.startsWith('checked from')).map((e) => [e.id, e.reason]);
  };
  const ny = await listed(NY);
  for (const e of [['NY-HOUSING-NOTICE-PLACEMENT', 'checked from Phase 3'], ['NY-LICENSE-TYPE-WORDING', 'checklist-only'], ['NY-REASONABLE-ACCOMMODATION-LINK', 'checklist-only'], ['NY-SOP-POSTING', 'checklist-only']]) {
    assert.ok(ny.some((x) => x[0] === e[0] && x[1] === e[1]), e[0]);
  }
  const tx = await listed(TX);
  assert.ok(tx.every(([id]) => !id.startsWith('NY-')), 'no NY rule for a TX site');
  // Step 4.1 adds the federal FHA-AD-TARGETING and TX-PROTECTED-CLASSES checklist-only rules; Step 4.2 the
  // later-phase NAR-12-11 (Phase 6 legal pages) and REALTOR-BLOCK-R-SIZE (Phase 3); Step 4.4 the national
  // checklist-only CAN-SPAM-POSTAL-ADDRESS, CONSENT-10DLC-WORDING, EHO-WEBSITE-MANDATE and TCPA-WRITTEN-CONSENT;
  // Step 5.1 the national checklist-only MLS-LAST-UPDATED and MLS-NAR-2026-CHANGES.
  assert.deepEqual(tx.map(([id]) => id), ['CAN-SPAM-POSTAL-ADDRESS', 'CONSENT-10DLC-WORDING', 'EHO-WEBSITE-MANDATE', 'FHA-AD-TARGETING', 'MLS-LAST-UPDATED', 'MLS-NAR-2026-CHANGES', 'NAR-12-11', 'REALTOR-BLOCK-R-SIZE', 'TCPA-WRITTEN-CONSENT', 'TX-BROKER-NAME-SIZE', 'TX-CPN-LINK-SIZE', 'TX-IABS-LINK-SIZE', 'TX-PROTECTED-CLASSES']);

  const r = await checkPages({ 'index.html': '<p>Maren Okafor, Broker.</p>' }, TX);
  assert.ok(r.findings.every((f) => f.rule.startsWith('TX-')));

  const bare = JSON.parse((await main(['check', 'test/fixtures/html/minimal', '--format', 'json'], { env: ENV, cwd: REPO_ROOT })).stdout);
  for (const id of ['compliance.required-links', 'compliance.license-labels']) assert.equal(bare.checks.find((c) => c.id === id).status, 'skipped');
});

test('requirement lookups list each state\'s link and label rules with their params', () => {
  const rules = ['CA', 'TX', 'FL', 'NY', 'WA'].flatMap(stateRules);
  assert.deepEqual(requiredLinkRequirements(['tx'], rules).map((r) => [r.rule, r.pages, r.params.placement, r.params.target]), [
    ['TX-CPN-LINK', ['home'], 'home', 'any'], ['TX-IABS-LINK', ['home'], 'home', 'any'],
  ]);
  assert.deepEqual(requiredLinkRequirements(['NY'], rules).map((r) => [r.rule, r.params.placement, r.params.target]), [
    ['NY-BROKER-SITE-LINK', 'home', 'brokerage-website'], ['NY-HOUSING-NOTICE', 'site', 'any'],
  ]);
  assert.deepEqual(licenseLabelRequirements(['NY', 'TX'], rules).map((r) => [r.rule, r.severity]), [
    ['NY-LICENSE-TYPE', 'blocker'], ['NY-LICENSE-TYPE-UNMARKED', 'confirm'], ['TX-LICENSE-TITLE', 'blocker'], ['TX-LICENSE-TITLE-UNMARKED', 'confirm'],
  ]); // Step 7.3: the twins are listed with their base rules
  assert.deepEqual(requiredLinkRequirements(['CA', 'FL', 'WA', 'OR'], rules), []);
  assert.deepEqual(licenseLabelRequirements(null, { all: () => rules }), []);
});
