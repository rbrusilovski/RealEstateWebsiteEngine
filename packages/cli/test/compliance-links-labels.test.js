// Phase 2 Step 3.5: compliance.required-links (TX notice links with their exact labels, the NY Housing and
// Anti-Discrimination Notice, the NY homepage link to the supervising broker's website) and
// compliance.license-labels (TX sales-agent titles, NY prohibited license-type labels); the label strings and
// sizes against the niche report; the Phase 3 size and placement rules and the NY checklist-only rules under
// "Rules to confirm". Pages are written to temp dist folders and checked in process against the base clients.
// Stage 7 Step 7.8: titles from title marks, the first segment and the page (D-020), with the confirm twins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import {
  requiredLinksPlugin, requiredLinkRequirements, targetProblem, hostOf, REQUIRED_LINK_RULES, LINK_PLACEMENTS, LINK_TARGETS,
} from '../src/checks/compliance/required-links.js';
import {
  licenseLabels, licenseLabelRequirements, labelMatches, firstSegment, LICENSE_LABEL_RULES, LICENSE_LABEL_TWINS, LABEL_MATCHES,
} from '../src/checks/compliance/license-labels.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const TX = fixture('clients/harbor-solo-tx');
const NY = fixture('clients/hudson-team-ny');
const IDS = new Set([...REQUIRED_LINK_RULES, ...LICENSE_LABEL_RULES, ...Object.values(LICENSE_LABEL_TWINS)]);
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

// Stage 7 Step 7.8 (D-020): a prohibited label in a marked licensee, license-type or title part, or forming the
// whole first segment after the licensee's name, is the rule; any other prohibited label on a page naming the
// licensee, outside the marked identity parts and the brokerage and team names, is the confirm twin.
const titleIds = (r) => r.findings.filter((f) => f.rule.includes('LICENSE')).map((f) => [f.rule, f.location.page, f.evidence.label, f.evidence.source, f.evidence.reading]).sort();

test('TX titles: a sales agent called broker, owner, president or CEO on a page, in role_title or in the domain', async () => {
  const links = `<footer><p>${link(IABS, 'https://n.test/i.pdf')} ${link(CPN, 'https://n.test/c.pdf')}</p></footer>`;
  const text = await checkPages({ 'index.html': `<p>Maren Okafor, Broker, with Tidewater Lane Realty LLC.</p>${links}`, 'about/index.html': '<p>Meet Maren Okafor - Owner and CEO.</p>' }, TX);
  assert.deepEqual(titleIds(text), [
    ['TX-LICENSE-TITLE', '/', 'broker', 'text', 'unmarked'],
    ['TX-LICENSE-TITLE-UNMARKED', '/about/', 'CEO', 'text', 'unmarked'], ['TX-LICENSE-TITLE-UNMARKED', '/about/', 'owner', 'text', 'unmarked'],
  ]);
  const first = text.findings.find((f) => f.location.page === '/');
  assert.match(first.message, /labels TX licensee Maren Okafor with "broker" \("Broker", the whole first segment after the name\), which TX does not allow for a sales_agent licensee \(TX-LICENSE-TITLE\)/);
  assert.deepEqual([first.severity, first.evidence.found, first.evidence.narrow, first.evidence.wide], ['blocker', 'Broker', { found: ['broker'] }, { found: ['broker'] }]);
  const twin = text.findings.find((f) => f.rule === 'TX-LICENSE-TITLE-UNMARKED');
  assert.equal(twin.severity, 'confirm');
  assert.deepEqual([twin.evidence.narrow, twin.evidence.wide], [{}, { found: [twin.evidence.label] }]);
  assert.match(twin.message, /names TX licensee Maren Okafor and shows "(owner|CEO)" \("(Owner|CEO)"\) outside the marked identity parts and the first segment after the name.*data-re-identity="title".*broker of record acknowledge it \(TX-LICENSE-TITLE-UNMARKED\)/);

  const markedPage = await checkPages({ 'index.html': `<p data-re-identity="line"><span data-re-identity="licensee">Maren Okafor</span>, <span data-re-identity="license-type">President</span>, <span data-re-identity="brokerage">Tidewater Lane Realty LLC</span></p>${links}` }, TX);
  assert.deepEqual(markedPage.findings.map((f) => [f.rule, f.evidence.label, f.evidence.source, f.evidence.part, f.evidence.reading, f.location.line > 0]), [['TX-LICENSE-TITLE', 'president', 'markup', 'license-type', 'marked', true]]);

  // Not titles: the brokerage's own name and a page that does not name the licensee; a label word in prose on a page
  // naming the licensee asks (D-018's known cost).
  const fine = await checkPages({ 'index.html': `<p>Maren Okafor, sales agent with Tidewater Lane Realty LLC.</p>${links}`, 'owner-financing/index.html': '<p>Owner financing explained.</p>' }, TX);
  assert.deepEqual(fine.ids, []);
  const prose = await checkPages({ 'index.html': `<p>Maren Okafor, sales agent with Tidewater Lane Realty LLC. Ask her broker anything.</p>${links}` }, TX);
  assert.deepEqual(titleIds(prose), [['TX-LICENSE-TITLE-UNMARKED', '/', 'broker', 'text', 'unmarked']]);
  assert.equal(prose.exit, 1);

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
    ], 'the brokerage name "Tidewater Brokers LLC" is taken out of the page text');
    assert.ok(r.findings.every((f) => f.location.line > 0));
    // A broker on the site: the sales-agent prohibitions no longer cover the domain or the page.
    editYaml(path.join(site, 'content/people/maren-okafor.md'), (doc) => { doc.setIn(['licenses', 0, 'type'], 'broker'); });
    const b = await checkPages({ 'index.html': `<p>Maren Okafor, Broker, with Tidewater Brokers LLC.</p>${links}` }, site);
    assert.deepEqual(b.ids, []);
  } finally { removeCopy(site); }
});

test('firstSegment: one separator after the name, then the text up to the next separator, ".", ";", ")" or the line end', () => {
  const cases = [
    [', Broker', 'Broker'], [', Broker, with Tidewater.', 'Broker'], [' | Owner', 'Owner'], [' / CEO', 'CEO'], [': President.', 'President'],
    [' (Broker) at Tidewater', 'Broker'], [' · Owner', 'Owner'], [' – Owner', 'Owner'], [' — Owner', 'Owner'], [' - Owner and CEO.', 'Owner and CEO'],
    [', Founder, Broker', 'Founder'], [', Broker/Owner', 'Broker'], [', broker-associate', 'broker-associate'], [', Broker; Owner', 'Broker'],
    [', sales agent and broker', 'sales agent and broker'], [' |  Owners  ', 'Owners'], [', ', ''],
    // Not after a separator: prose, a possessive, a hyphenated surname, a dash with no space after it, nothing.
    [' helps owners in Port Alder.', null], ["'s broker", null], ['-Smith, Broker', null], [' -Broker', null], ['', null], [null, null],
  ];
  for (const [rest, want] of cases) assert.equal(firstSegment(rest), want, String(rest));
});

test('TX titles (rounds 2-4 table): the first segment and marked title parts block; any other label on a page naming the licensee asks', async () => {
  const PROSE = '<p>Maren Okafor helps Port Alder families buy and sell homes near the marsh.</p>';
  const tx = fixture('html/compliance/tx-good');
  const html0 = fs.readFileSync(path.join(tx, 'dist/index.html'), 'utf8');
  assert.ok(html0.includes(PROSE));
  const site = copyFixture(tx);
  const run = async (fragment) => {
    fs.writeFileSync(path.join(site, 'dist/index.html'), html0.replace(PROSE, fragment));
    const r = await main(['check', path.join(site, 'dist'), '--site', TX, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, titles: report.findings.filter((f) => f.rule.startsWith('TX-LICENSE-TITLE')).map((f) => [f.rule, f.evidence.label, f.evidence.reading]).sort() };
  };
  const B = 'TX-LICENSE-TITLE';
  const C = 'TX-LICENSE-TITLE-UNMARKED';
  const table = [
    // The whole first segment after the name: blockers.
    ['Maren Okafor, Broker', [[B, 'broker', 'unmarked']]],
    ['Maren Okafor | Owner', [[B, 'owner', 'unmarked']]],
    ['Maren Okafor, Broker/Owner', [[B, 'broker', 'unmarked'], [C, 'owner', 'unmarked']]],
    // Any other label on the page: twin confirms (title lists, joins, prose, D-018's known cost).
    ['Maren Okafor, Founder, Broker', [[C, 'broker', 'unmarked']]],
    ['Maren Okafor, Sales Agent, Owner', [[C, 'owner', 'unmarked']]],
    ['Maren Okafor, sales agent and broker', [[C, 'broker', 'unmarked']]],
    ['Maren Okafor, Founder, Team Lead, and Owner', [[C, 'owner', 'unmarked']]],
    ['Maren Okafor, Sales Agent, and Broker', [[C, 'broker', 'unmarked']]],
    ['Maren Okafor, Sales Agent | Broker', [[C, 'broker', 'unmarked']]],
    ['Maren Okafor, sales agent, and her managing broker review every offer with you.', [[C, 'broker', 'unmarked']]],
    ['Maren Okafor, or her broker, can answer questions about your offer.', [[C, 'broker', 'unmarked']]],
    ['Maren Okafor helps owners in Port Alder sell homes near the marsh, with support from her managing broker.', [[C, 'broker', 'unmarked'], [C, 'owner', 'unmarked']]],
  ];
  try {
    for (const [sentence, want] of table) {
      const r = await run(`<p>${sentence}</p>`);
      assert.deepEqual([r.exit, r.titles], [1, want], sentence);
    }
    // The usual agent-card layout: the title in the next block is still on the page naming the licensee.
    const card = await run('<h3>Maren Okafor</h3><p>Broker</p>');
    assert.deepEqual([card.exit, card.titles], [1, [[C, 'broker', 'unmarked']]]);
    // Image alt text is visible text; hidden text is not.
    const alt = await run('<h3>Maren Okafor</h3><p><img src="/m.png" alt="Owner"><br>Port Alder</p><p hidden>Broker</p>');
    assert.deepEqual([alt.exit, alt.titles], [1, [[C, 'owner', 'unmarked']]]);
    // The same titles inside a marked title part: blockers, read from the mark.
    for (const title of ['Broker', 'Owner', 'Founder, Broker', 'Sales Agent, Owner', 'sales agent and broker', 'Founder, Team Lead, and Owner', 'Sales Agent, and Broker', 'Sales Agent | Broker']) {
      const label = /owner/i.test(title) ? 'owner' : 'broker';
      const r = await run(`<p data-re-identity="line"><span data-re-identity="licensee">Maren Okafor</span>, <span data-re-identity="title">${title}</span></p>`);
      assert.deepEqual([r.exit, r.titles], [1, [[B, label, 'marked']]], title);
    }
    // A marked licensee part beyond the name is read the same.
    const inName = await run('<p data-re-identity="line"><span data-re-identity="licensee">Maren Okafor, Founder and CEO</span></p>');
    assert.deepEqual([inName.exit, inName.titles], [1, [[B, 'CEO', 'marked']]]);
    // A sponsoring broker's label inside the marked brokerage part, and "Sponsored by", pass.
    const sponsor = await run('<p data-re-identity="line"><span data-re-identity="licensee">Maren Okafor</span>, <span data-re-identity="license-type">sales agent</span>. <span data-re-identity="brokerage">Sponsoring Broker: Tidewater Lane Realty LLC</span></p>');
    assert.deepEqual([sponsor.exit, sponsor.titles], [0, []]);
    const by = await run('<p>Maren Okafor, sales agent. Sponsored by Tidewater Lane Realty LLC.</p>');
    assert.deepEqual([by.exit, by.titles], [0, []]);
    // A title part with no licensee in its line has no owner to judge it, so its text stays on the page (fail closed).
    const orphan = await run('<p>Maren Okafor <span data-re-identity="title">Broker</span></p>');
    assert.deepEqual([orphan.exit, orphan.titles], [1, [[C, 'broker', 'unmarked']]]);
    // R5-C14: a title or license-type part whose owner licensee part names no one the site knows ("Maren" alone) is
    // judged for no one, so its text stays on the page (fail closed): the twin, as for the same line unmarked.
    const unmarkedShort = await run('<h2>Maren Okafor</h2><p>Maren · Broker</p>');
    assert.deepEqual([unmarkedShort.exit, unmarkedShort.titles], [1, [[C, 'broker', 'unmarked']]]);
    for (const part of ['title', 'license-type']) {
      const unknown = await run(`<h2>Maren Okafor</h2><p data-re-identity="line"><span data-re-identity="licensee">Maren</span> · <span data-re-identity="${part}">Broker</span></p>`);
      assert.deepEqual([unknown.exit, unknown.titles], [1, [[C, 'broker', 'unmarked']]], part);
      const knownOwner = await run(`<h2>Maren Okafor</h2><p data-re-identity="line"><span data-re-identity="licensee">Maren Okafor</span> · <span data-re-identity="${part}">Broker</span></p>`);
      assert.deepEqual([knownOwner.exit, knownOwner.titles], [1, [[B, 'broker', 'marked']]], part);
    }
  } finally { removeCopy(site); }
});

test('NY license types: prohibited labels flag, plain "broker" only for an associate broker', async () => {
  const base = `${NY_NOTICE} ${NY_BROKER}`;
  const line = (nora, desmond) => `<p data-re-identity="line"><span data-re-identity="brokerage">Kestrel Falls Realty LLC</span>, <span data-re-identity="broker-phone">(518) 555-0130</span>. <span data-re-identity="licensee">Nora Albright</span>, <span data-re-identity="license-type">${nora}</span>; <span data-re-identity="licensee">Desmond Pike</span>, <span data-re-identity="license-type">${desmond}</span>.</p>`;
  const nyIds = (r) => r.findings.map((f) => [f.rule, f.evidence.person, f.evidence.label, f.evidence.source, f.evidence.reading]);
  const good = await checkPages({ 'index.html': nyPage(base) + line('Associate Real Estate Broker', 'Licensed Real Estate Salesperson') }, NY);
  assert.deepEqual(good.ids, []);
  const bad = await checkPages({ 'index.html': nyPage(base) + line('Broker', 'Licensed Sales Agent') }, NY);
  assert.deepEqual(nyIds(bad), [
    ['NY-LICENSE-TYPE', 'nora-albright', 'broker', 'markup', 'marked'], ['NY-LICENSE-TYPE', 'desmond-pike', 'licensed sales agent', 'markup', 'marked'],
  ]);
  // ny-wrong-license-type's shape: Desmond Pike's marked label is Desmond Pike's blocker and gives Nora Albright on the same
  // line no twin (each marked part is judged for its owner and taken out of the page text).
  const shared = await checkPages({ 'index.html': nyPage(base) + line('Associate Real Estate Broker', 'Licensed Sales Agent') }, NY);
  assert.deepEqual(nyIds(shared), [['NY-LICENSE-TYPE', 'desmond-pike', 'licensed sales agent', 'markup', 'marked']]);
  // Plain "broker" is prohibited for an associate; a salesperson's label is left to the broker's checklist.
  const salesperson = await checkPages({ 'index.html': nyPage(base) + line('Assoc. RE Broker', 'Broker') }, NY);
  assert.deepEqual(salesperson.ids, []);
  // In prose: the first segment after Desmond Pike's name is Desmond Pike's blocker; Nora Albright, named on the same page,
  // gets the twin for the label on the page (a forbidden neighbour on the page, D-020).
  const text = await checkPages({ 'index.html': nyPage(base), 'about/index.html': nyPage('Desmond Pike, sales associate, and Nora Albright, team lead.') }, NY);
  assert.deepEqual(nyIds(text), [
    ['NY-LICENSE-TYPE', 'desmond-pike', 'sales associate', 'text', 'unmarked'], ['NY-LICENSE-TYPE-UNMARKED', 'nora-albright', 'sales associate', 'text', 'unmarked'],
  ]);
  // The same words as a marked label in prose: the twin.
  const prose = await checkPages({ 'index.html': nyPage(base), 'about/index.html': nyPage('Desmond Pike works the upper valley as a Licensed Sales Agent.') }, NY);
  assert.deepEqual(nyIds(prose), [['NY-LICENSE-TYPE-UNMARKED', 'desmond-pike', 'licensed sales agent', 'text', 'unmarked']]);
  assert.equal(prose.findings[0].severity, 'confirm');
  assert.equal(prose.exit, 1);
  // A whole-label match on the page: plain "Broker" in the block under an associate broker's name.
  const card = await checkPages({ 'index.html': nyPage(base), 'about/index.html': nyPage('') + '<h3>Nora Albright</h3><p>Broker</p>' }, NY);
  assert.deepEqual(card.findings.map((f) => [f.rule, f.evidence.person, f.evidence.found]), [['NY-LICENSE-TYPE-UNMARKED', 'nora-albright', 'broker']]);

  const site = copyFixture(NY);
  try {
    editYaml(path.join(site, 'content/people/desmond-pike.md'), (doc) => { doc.set('role_title', 'Sales Associate'); });
    const r = await checkPages({ 'index.html': nyPage(base) }, site);
    assert.deepEqual(r.findings.map((f) => [f.location.field, f.evidence.label]), [['/role_title', 'sales associate']]);
  } finally { removeCopy(site); }
});

// R5-C13: a person whose full name folds to separators only has no word to match; the check must not hang on the
// empty match (firstSegments looped on it) and must report no title for that person. Each check runs in a child
// process with a time limit, so a regression fails this test instead of hanging the suite.
test('TX and NY titles: a full name with no word parts ("-", "–", "- -") names no one and cannot hang check', async () => {
  const BIN = path.join(REPO_ROOT, 'packages/cli/bin/re-engine.js');
  const spawnCheck = (dist, site) => new Promise((resolve) => {
    execFile(process.execPath, [BIN, 'check', dist, '--site', site, '--format', 'json'], {
      cwd: REPO_ROOT, env: { ...process.env, ...ENV }, encoding: 'utf8', timeout: 20_000, killSignal: 'SIGKILL', maxBuffer: 1 << 26,
    }, (error, stdout, stderr) => resolve({ error, stdout, stderr }));
  });
  const findingsOf = (r, what) => {
    assert.equal(r.error?.killed ?? false, false, `${what}: check did not finish within 20 s`);
    assert.ok([undefined, 1].includes(r.error?.code), `${what}: ${r.stderr}`);
    return JSON.parse(r.stdout).findings.filter((f) => IDS.has(f.rule));
  };
  const nyDist = fs.mkdtempSync(path.join(os.tmpdir(), 're-links-'));
  const copies = [];
  try {
    fs.mkdirSync(path.join(nyDist, 'about'));
    fs.writeFileSync(path.join(nyDist, 'index.html'), html(nyPage(`${NY_NOTICE} ${NY_BROKER}`)));
    fs.writeFileSync(path.join(nyDist, 'about/index.html'), html(nyPage('Desmond Pike - sales associate - Broker - and a team lead.')));
    // One name at a time, its TX and NY checks side by side (two child processes at most).
    for (const name of ['-', '–', '- -']) {
      const tx = copyFixture(TX);
      const ny = copyFixture(NY);
      copies.push(tx, ny);
      editYaml(path.join(tx, 'content/people/maren-okafor.md'), (doc) => { doc.set('full_name', name); });
      editYaml(path.join(ny, 'content/people/desmond-pike.md'), (doc) => { doc.set('full_name', name); });
      const [t, n] = await Promise.all([spawnCheck(fixture('html/compliance/tx-good/dist'), tx), spawnCheck(nyDist, ny)]);
      const own = (r, what, person) => findingsOf(r, what).filter((f) => f.evidence?.person === person && f.location?.root === 'dist');
      assert.deepEqual(own(t, `TX "${name}"`, 'maren-okafor'), [], `TX "${name}"`);
      assert.deepEqual(own(n, `NY "${name}"`, 'desmond-pike'), [], `NY "${name}"`);
    }
  } finally {
    for (const c of copies) removeCopy(c);
    fs.rmSync(nyDist, { recursive: true, force: true });
  }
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
