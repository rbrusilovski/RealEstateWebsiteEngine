// Phase 2 Step 4.1: the fair-housing term list (data/compliance/fair-housing-terms.yaml) and the
// compliance.fair-housing linter: one positive per category, the guard phrases ("family room", "walk-in
// closet", "near the park" and each category's guards), built pages in `check` (acknowledgment in site.yaml),
// content files in `content validate` (fails until acknowledged), and the pure `lintFairHousing`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import {
  fairHousing, lintFairHousing, phrasePattern, termCategories, fairHousingRuleId,
  FAIR_HOUSING_RULES, FAIR_HOUSING_PLUGIN_ID, FAIR_HOUSING_TERM_LIST,
} from '../src/checks/compliance/fair-housing.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml, setBody } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const TX = fixture('clients/harbor-solo-tx');
const TERMS_FILE = path.join(REPO_ROOT, 'data/compliance/fair-housing-terms.yaml');
const DOC = parseYaml(fs.readFileSync(TERMS_FILE, 'utf8'));
const FH = new Set(FAIR_HOUSING_RULES);
const ids = (findings) => [...new Set(findings.map((f) => f.rule))].sort();

/** One sentence per category that a real ad might contain. */
const POSITIVES = {
  'familial-status': 'Quiet cul-de-sac, perfect for families with little ones.',
  occupants: 'A low-maintenance condo ideal for retirees.',
  religion: 'Two blocks from the synagogue.',
  'race-national-origin': 'A short walk to Chinatown and its markets.',
  disability: 'Able-bodied tenants only, the stairs are steep.',
  'sex-orientation-gender': 'Women only in the upstairs suite.',
  exclusivity: 'Tucked into a private community by the bay.',
  'safety-code-words': 'An up-and-coming block near the rail yard.',
  'source-of-income': 'No vouchers accepted at this property.',
  'demographics-ratings': 'Zoned for top-rated schools.',
};

/** Phrases an ordinary listing uses that must never be flagged (Stage 4 goal, plus a few more). */
const ORDINARY = [
  'family room', 'walk-in closet', 'near the park',
  'Spacious family room with a walk-in closet, near the park.',
  'Single-family home with a private patio and mature trees.',
  'Perfect for entertaining: the master bedroom opens onto the deck.',
  'Safety features include smoke detectors; the house is unsafe for nobody.',
  'Exclusively listed by our office; exclusive listing agreement on file.',
  'Single-story living a couple of blocks from Church Street.',
  'Maren Okafor helps Port Alder families buy and sell homes near the marsh.',
  'Equal Housing Opportunity. We do not discriminate because of race, color, religion, sex, handicap, familial status or national origin.',
];

const html = (body, kind) => `<!doctype html>\n<html lang="en-US">\n<head>\n<meta charset="utf-8">\n${kind ? `<meta name="re-page-kind" content="${kind}">\n` : ''}<title>Fixture</title>\n</head>\n<body>\n<h1>Fixture page</h1>\n${body}\n</body>\n</html>\n`;

/** Check temp pages (file -> [body, kind]) against a site, in process. */
async function checkPages(pages, site, args = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-fh-'));
  try {
    for (const [file, [body, kind]] of Object.entries(pages)) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), html(body, kind));
    }
    const r = await main(['check', dir, ...(site ? ['--site', site] : []), ...args, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, findings: report.findings.filter((f) => FH.has(f.rule)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function contentValidate(site) {
  const r = await main(['content', 'validate', site, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  const report = JSON.parse(r.stdout);
  return { exit: r.exitCode, report, findings: report.findings.filter((f) => FH.has(f.rule)) };
}

const ack = (extra) => ({ by: 'Fixture Broker', role: 'broker', date: '2026-12-15', note: 'Read in context with the broker of record.', ...extra });

// ---- data ---------------------------------------------------------------------------------------------

test('the term list is a non-exhaustive term-list that does not call itself approved', () => {
  assert.equal(DOC.meta.id, FAIR_HOUSING_TERM_LIST);
  assert.equal(DOC.meta.kind, 'term-list');
  assert.equal(DOC.not_exhaustive, true);
  assert.match(DOC.reviewed_by, /^TODO: /, 'reviewed_by stays a TODO until a human reviews the list (H1)');
  const text = fs.readFileSync(TERMS_FILE, 'utf8');
  for (const line of text.split('\n').filter((l) => /approved/i.test(l))) {
    assert.match(line, /\bNOT an approved\b|never presented as|not .*approved/i, `the list must not call itself approved: ${line}`);
  }
});

test('every category has one FH-<CATEGORY> confirm rule produced by the plugin, and every rule a category', () => {
  const catIds = DOC.categories.map((c) => c.id).sort();
  assert.deepEqual(catIds, Object.keys(POSITIVES).sort(), 'categories from niche §4.1 and N27');
  assert.deepEqual(DOC.rules.map((r) => r.id).sort(), [...FAIR_HOUSING_RULES].sort());
  for (const r of DOC.rules) {
    assert.equal(r.id, fairHousingRuleId(r.params.category));
    assert.equal(r.check, FAIR_HOUSING_PLUGIN_ID);
    assert.equal(r.severity, 'confirm', `${r.id} flags, never blocks (plan A5)`);
    assert.ok(!(r.applies_to.pages ?? []).includes('legal'), `${r.id} skips legal pages, which list the protected classes`);
    assert.ok(r.sources.length >= 1);
  }
  for (const c of DOC.categories) {
    assert.ok(c.reason.length >= 10 && c.alternatives.length >= 1 && c.terms.length >= 1, c.id);
  }
});

test('federal.yaml starts with FHA-AD-TARGETING and each state has a checklist-only protected-classes rule', () => {
  const fed = parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance/federal.yaml'), 'utf8'));
  const t = fed.rules.find((r) => r.id === 'FHA-AD-TARGETING');
  assert.deepEqual([t.check, t.severity, t.confidence], ['engine.checklist', 'info', 'primary']);
  assert.ok(t.sources.some((s) => s.url.includes('govinfo.gov/content/pkg/FR-2026-04-06')));
  assert.ok(t.sources.some((s) => s.url.includes('hud.gov')));
  for (const st of ['CA', 'TX', 'FL', 'NY', 'WA']) {
    const doc = parseYaml(fs.readFileSync(path.join(REPO_ROOT, `data/compliance/states/${st}.yaml`), 'utf8'));
    const r = doc.rules.find((x) => x.id === `${st}-PROTECTED-CLASSES`);
    assert.ok(r, st);
    assert.deepEqual([r.check, r.severity, r.confidence, r.applies_to.states], ['engine.checklist', 'info', 'unverified', [st]]);
  }
});

// ---- the pure matcher ---------------------------------------------------------------------------------

test('one positive per category, each with a non-empty reason and alternatives', () => {
  for (const [cat, sentence] of Object.entries(POSITIVES)) {
    const hits = lintFairHousing(sentence, DOC).filter((m) => m.category === cat);
    assert.ok(hits.length >= 1, `${cat}: ${sentence}`);
    for (const h of hits) {
      assert.equal(h.rule, fairHousingRuleId(cat));
      assert.ok(h.reason.length >= 10 && h.alternatives.length >= 1 && h.alternatives.every((a) => a.length > 0));
    }
  }
});

test('every term on its own is flagged by its category', () => {
  for (const c of DOC.categories) {
    for (const term of c.terms) {
      const hits = lintFairHousing(`Listing copy: ${term}.`, DOC).filter((m) => m.category === c.id);
      assert.ok(hits.length >= 1, `${c.id}: "${term}"`);
    }
  }
});

test('guard phrases are never flagged: the ordinary phrases and every category guard', () => {
  for (const p of ORDINARY) assert.deepEqual(lintFairHousing(p, DOC), [], p);
  for (const c of DOC.categories) {
    for (const g of c.guards) assert.deepEqual(lintFairHousing(`We offer ${g} here.`, DOC), [], `${c.id} guard "${g}"`);
  }
});

test('matching is whole-word, case- and accent-insensitive; spaces and hyphens are interchangeable', () => {
  const at = (t) => lintFairHousing(t, DOC).map((m) => `${m.rule}:${m.phrase}`);
  assert.deepEqual(at('CRIME FREE streets'), ['FH-SAFETY-CODE-WORDS:CRIME FREE']);
  assert.deepEqual(at('Up and coming'), ['FH-SAFETY-CODE-WORDS:Up and coming']);
  assert.deepEqual(at('No Section-8'), ['FH-SOURCE-OF-INCOME:No Section-8']);
  assert.deepEqual(at('LATÍNO'), ['FH-RACE-NATIONAL-ORIGIN:LATÍNO'], 'accents folded; the phrase as written');
  assert.deepEqual(at('\ufb01ne Latino'), ['FH-RACE-NATIONAL-ORIGIN:latino'], 'the folded phrase when folding changes the length');
  assert.deepEqual(at('safety, unsafe, safes'), [], 'no partial words, no automatic plural');
  // The longer term of one category wins over a shorter term inside it.
  assert.deepEqual(at('A safe neighborhood'), ['FH-SAFETY-CODE-WORDS:safe neighborhood']);
  // A guard only covers terms inside it; the same word elsewhere is still flagged.
  assert.deepEqual(at('Safe room downstairs; a safe street'), ['FH-SAFETY-CODE-WORDS:safe']);
  // Two categories can flag one sentence.
  assert.deepEqual(at('Good schools, perfect for students').sort(), ['FH-DEMOGRAPHICS-RATINGS:Good schools', 'FH-OCCUPANTS:perfect for students']);
  assert.deepEqual(lintFairHousing('', DOC), []);
  assert.deepEqual(lintFairHousing(null, DOC), []);
  assert.equal(phrasePattern('crime-free').source.includes('[\\s\\-'), true);
});

test('phrasePattern: a phrase with no word parts (only separators or white space) matches nothing, not the empty string (R5-C13)', () => {
  for (const phrase of ['-', '–', '- -', ' — ', '', '   ']) {
    const re = phrasePattern(phrase);
    assert.equal(re.flags, 'gu', JSON.stringify(phrase));
    assert.deepEqual([...'Maren Okafor - Broker'.matchAll(re)], [], JSON.stringify(phrase));
    assert.equal(''.search(re), -1, JSON.stringify(phrase));
    assert.equal('a - b'.replace(re, '|'), 'a - b', JSON.stringify(phrase));
  }
  assert.deepEqual([...'no - section 8'.matchAll(phrasePattern('Section-8'))].map((m) => m[0]), ['section 8']);
});

test('lintFairHousing takes a term-list body, a categories array or a DataSet, and can limit categories', () => {
  const s = 'Great schools; no kids.';
  const viaBody = lintFairHousing(s, DOC);
  assert.deepEqual(lintFairHousing(s, DOC.categories), viaBody);
  assert.deepEqual(lintFairHousing(s, { byId: (id) => (id === FAIR_HOUSING_TERM_LIST ? { body: DOC } : null) }), viaBody);
  assert.deepEqual(lintFairHousing(s, DOC, { categories: ['familial-status'] }).map((m) => m.rule), ['FH-FAMILIAL-STATUS']);
  assert.throws(() => termCategories({ byId: () => null }), /fair-housing-terms" is not loaded/);
  assert.throws(() => termCategories(undefined), /not loaded/);
});

// ---- the plugin ---------------------------------------------------------------------------------------

test('compliance.fair-housing: registered once, no required input, check and content-validate', () => {
  assert.equal(defaultPlugins.filter((p) => p.id === FAIR_HOUSING_PLUGIN_ID).length, 1);
  assert.deepEqual(fairHousing.inputs, []);
  assert.deepEqual(fairHousing.commands, ['check', 'content-validate']);
  assert.deepEqual(fairHousing.tags, ['compliance', 'fair-housing']);
  assert.deepEqual(Object.keys(fairHousing.paramsSchemas).sort(), [...FAIR_HOUSING_RULES].sort());
});

test('check flags each category on a built page, naming the phrase, with category, reason and alternatives', async () => {
  const body = Object.values(POSITIVES).map((s) => `<p>${s}</p>`).join('\n');
  const r = await checkPages({ 'index.html': [body, 'home'] });
  assert.equal(r.exit, 1);
  assert.deepEqual(ids(r.findings), [...FAIR_HOUSING_RULES].sort());
  for (const f of r.findings) {
    assert.equal(f.severity, 'confirm');
    assert.equal(f.status, 'open');
    assert.match(f.message, new RegExp(`^"${f.evidence.phrase.replace(/[-]/g, '\\-')}" on / `));
    assert.ok(f.evidence.category && f.evidence.reason.length >= 10 && f.evidence.alternatives.length >= 1);
    assert.equal(f.location.page, '/');
    assert.ok(f.location.excerpt.length > 0);
  }
});

test('check: one finding per page and term (with the count), stable ids, legal pages and hidden text skipped', async () => {
  const pages = {
    'index.html': ['<p>No kids. No kids.</p><p>no kids</p><p hidden>Great schools</p><script>var x = "great schools";</script>', 'home'],
    'privacy/index.html': ['<p>We keep your data safe.</p>', 'legal'],
    'about/index.html': ['<p>Family room, walk-in closet, near the park.</p>', undefined],
  };
  const a = await checkPages(pages);
  assert.equal(a.findings.length, 1);
  assert.equal(a.findings[0].rule, 'FH-FAMILIAL-STATUS');
  assert.equal(a.findings[0].evidence.occurrences, 3);
  const b = await checkPages(pages);
  assert.equal(b.findings[0].id, a.findings[0].id);
});

test('check: guard phrases alone give no finding and exit 0 for the Texas client', async () => {
  const good = fs.readFileSync(fixture('html/compliance/tx-good/dist/index.html'), 'utf8')
    .replace('</main>', `<p>${ORDINARY.join(' ')}</p></main>`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-fh-good-'));
  try {
    fs.cpSync(fixture('html/compliance/tx-good/dist'), dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), good);
    const r = await main(['check', dir, '--site', TX, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    assert.deepEqual(report.findings.filter((f) => FH.has(f.rule)), []);
    assert.equal(r.exitCode, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('check --site: an acknowledgment in site.yaml turns a fair-housing finding acknowledged', async () => {
  const site = copyFixture(TX);
  try {
    const body = '<p>Maren Okafor, sales agent with Tidewater Lane Realty LLC.</p><p>Close to great schools.</p>';
    const before = await checkPages({ 'about/index.html': [body, 'other'] }, site);
    assert.deepEqual(ids(before.findings), ['FH-DEMOGRAPHICS-RATINGS']);
    assert.equal(before.findings[0].status, 'open');
    editYaml(path.join(site, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], {
      acknowledged: [ack({ rule: 'FH-DEMOGRAPHICS-RATINGS', target: '/about/' })],
    }));
    const after = await checkPages({ 'about/index.html': [body, 'other'] }, site);
    assert.equal(after.findings[0].status, 'acknowledged');
    assert.equal(after.report.summary.acknowledged, 1);
    assert.ok(!after.report.findings.some((f) => f.rule === 'ACK-UNUSED'));
  } finally {
    removeCopy(site);
  }
});

test('content validate: a flagged phrase in a content file fails (exit 1) until acknowledged (exit 0)', async () => {
  const site = copyFixture(TX);
  try {
    const clean = await contentValidate(site);
    assert.deepEqual(clean.findings, [], 'harbor content is clean');
    assert.equal(clean.exit, 0);
    const nb = path.join(site, 'content/neighborhoods/salt-cedar-flats.md');
    editYaml(nb, (d) => d.setIn(['client_notes'], 'Raised cottages on quiet streets in a safe neighborhood, a short walk to the marsh boardwalk.'));
    setBody(nb, 'The flats are where Maren grew up.\nPerfect for empty nesters, near the park, with a family room in most cottages.\n');
    const r = await contentValidate(site);
    assert.equal(r.exit, 1);
    assert.deepEqual(ids(r.findings), ['FH-OCCUPANTS', 'FH-SAFETY-CODE-WORDS']);
    const field = r.findings.find((f) => f.rule === 'FH-SAFETY-CODE-WORDS');
    assert.deepEqual([field.location.root, field.location.file, field.location.field], ['site', 'content/neighborhoods/salt-cedar-flats.md', '/client_notes']);
    assert.ok(field.location.line >= 1);
    assert.equal(field.evidence.phrase, 'safe neighborhood');
    const body = r.findings.find((f) => f.rule === 'FH-OCCUPANTS');
    assert.equal(body.location.field, null);
    assert.equal(body.evidence.phrase, 'empty nesters');
    const lines = fs.readFileSync(nb, 'utf8').split('\n');
    assert.match(lines[body.location.line - 1], /Perfect for empty nesters/);
    editYaml(path.join(site, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], {
      acknowledged: [ack({ rule: 'FH-OCCUPANTS' }), ack({ rule: 'FH-SAFETY-CODE-WORDS', target: 'content/neighborhoods/*.md' })],
    }));
    const acked = await contentValidate(site);
    assert.equal(acked.exit, 0);
    assert.deepEqual(acked.findings.map((f) => f.status), ['acknowledged', 'acknowledged']);
  } finally {
    removeCopy(site);
  }
});

test('content validate: addresses, e-mails, TODO values and the site.yaml compliance record are not copy', async () => {
  const site = copyFixture(TX);
  try {
    editYaml(path.join(site, 'content/site/site.yaml'), (d) => {
      d.setIn(['contact', 'email'], 'safe@okafor-homes.test');
      d.setIn(['compliance'], { acknowledged: [ack({ rule: 'FH-SAFETY-CODE-WORDS', note: 'The broker read "safe neighborhood" in context.' })] });
    });
    editYaml(path.join(site, 'content/neighborhoods/salt-cedar-flats.md'), (d) => {
      d.setIn(['schools', 0, 'url'], 'https://pa-isd.test/great-schools');
      d.setIn(['places', 1, 'note'], 'TODO: confirm whether the safe harbor marina is open');
    });
    const r = await contentValidate(site);
    assert.deepEqual(r.findings, []);
  } finally {
    removeCopy(site);
  }
});

test('the plugin crashes (CHECK-CRASHED) when a rule names a category the term list lacks, and is quiet without input', async () => {
  const rule = { params: { category: 'nope' } };
  const ctx = (extra) => ({
    options: { command: 'check' }, dist: { pages: [] }, site: null, data: DOC,
    rules: { get: () => rule }, applies: () => true, report: () => assert.fail('no report'), ...extra,
  });
  assert.throws(() => fairHousing.run(ctx()), /FH-DEMOGRAPHICS-RATINGS names category "nope"/);
  fairHousing.run(ctx({ dist: null }));
  fairHousing.run(ctx({ options: { command: 'content-validate' }, dist: null, site: null }));
});

test('check without --site still lints the built pages', async () => {
  const r = await checkPages({ 'index.html': ['<p>Adults only.</p>', 'home'] });
  assert.deepEqual(ids(r.findings), ['FH-FAMILIAL-STATUS']);
  assert.equal(r.exit, 1);
});
