// Phase 2 Step 4.4: the Equal Housing Opportunity statement (EHO-STATEMENT in data/compliance/federal.yaml,
// compliance.eho) and the SMS consent markup on lead forms (CONSENT-* in data/compliance/consent.yaml,
// compliance.consent). A page without the statement gives a warn (exit 0); a phone form whose SMS box is
// pre-checked, bundled with terms acceptance or missing its disclosure is blocked; the good form passes; the
// four checklist-only rules are listed under "Rules to confirm". Stage 7 Step 7.7: the disclosure is the form's
// data-re-consent-disclosure marks; without them it is read with the box's run, label and aria-describedby text
// and with the page, and a disclosure only elsewhere on the page gives CONSENT-SMS-DISCLOSURE-UNMARKED.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { eho, ehoStatement, hasEhoStatement, EHO_PLUGIN_ID, EHO_RULE } from '../src/checks/compliance/eho.js';
import {
  consent, consentControls, phoneForms, CONSENT_PLUGIN_ID, CONSENT_RULES, CONSENT_TWINS,
} from '../src/checks/compliance/consent.js';
import { pageFromHtml } from '../src/checks/compliance/markup.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const TX = fixture('clients/harbor-solo-tx');
const OURS = new Set([EHO_RULE, ...CONSENT_RULES, ...Object.values(CONSENT_TWINS)]);
const CHECKLIST = ['CAN-SPAM-POSTAL-ADDRESS', 'CONSENT-10DLC-WORDING', 'EHO-WEBSITE-MANDATE', 'TCPA-WRITTEN-CONSENT'];
const load = (f) => parseYaml(fs.readFileSync(path.join(REPO_ROOT, 'data/compliance', f), 'utf8'));
const FED = load('federal.yaml');
const CONSENT = load('consent.yaml');
const rule = (doc, id) => doc.rules.find((r) => r.id === id);
const EHO_PARAMS = rule(FED, EHO_RULE).params;
const SEPARATE = rule(CONSENT, 'CONSENT-SMS-SEPARATE').params;

const GOOD_CONTACT = fs.readFileSync(fixture('html/compliance/tx-good/dist/contact/index.html'), 'utf8');
const FORM_START = GOOD_CONTACT.indexOf('<form');
const FORM_END = GOOD_CONTACT.indexOf('</form>') + '</form>'.length;
const GOOD_FORM = GOOD_CONTACT.slice(FORM_START, FORM_END);
const DISCLOSURE = 'By checking this box, you agree to receive text messages from Tidewater Lane Realty LLC about your home search. Consent is not a condition of purchase. See our <a href="/privacy/">Privacy Policy</a> and <a href="/sms-terms/">SMS Terms</a>.';

/**
 * Check a copy of the tx-good page set (which passes on its own) with the contact page's form replaced by
 * `form` (or the whole contact page edited by `edit`), in process.
 */
async function checkContact({ form = GOOD_FORM, edit = (s) => s, files = {}, withSite = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-eho-consent-'));
  try {
    fs.cpSync(fixture('html/compliance/tx-good/dist'), dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'contact/index.html'), edit(GOOD_CONTACT.slice(0, FORM_START) + form + GOOD_CONTACT.slice(FORM_END)));
    for (const [f, content] of Object.entries(files)) {
      if (content === null) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
      else fs.writeFileSync(path.join(dir, f), content);
    }
    const r = await main(['check', dir, ...(withSite ? ['--site', TX] : []), '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, findings: report.findings.filter((f) => OURS.has(f.rule)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const problemsOf = (findings) => findings.map((f) => [f.rule, f.severity, f.evidence.problems]).sort((a, b) => a[0].localeCompare(b[0]));
const form = (inner) => `<form data-re-contact="form" action="/thanks/" method="post">\n<p><label>Phone <input type="tel" name="phone"></label></p>\n${inner}\n<button type="submit">Send</button>\n</form>`;

// ---- data ---------------------------------------------------------------------------------------------

test('federal.yaml (version 2) gains EHO-STATEMENT (warn) and three checklist-only rules; consent.yaml holds the CONSENT-* rules', () => {
  // Step 5.1 adds IDX-NO-COMPENSATION and bumps the file to version 3; Step 5.3 adds ALTERED-IMAGE (version 4);
  // Step 6.4 adds knowledge paths (version 5); review round 5 C1 rewords the ALTERED-IMAGE fix (version 6).
  assert.equal(FED.meta.version, 6);
  const e = rule(FED, EHO_RULE);
  assert.deepEqual([e.check, e.severity, e.confidence, e.non_suppressible], [EHO_PLUGIN_ID, 'warn', 'primary', true], 'recommended, not mandated (Part 109 removed in 1996)');
  assert.equal(e.sources[0].url, 'https://www.govinfo.gov/content/pkg/FR-1996-04-01/html/96-7786.htm');
  assert.equal(e.sources[0].evidence_label, 'P');
  assert.deepEqual(e.params.statements, ['Equal Housing Opportunity']);
  for (const [id, confidence, url] of [
    ['EHO-WEBSITE-MANDATE', 'unverified', 'https://www.govinfo.gov/content/pkg/FR-1996-04-01/html/96-7786.htm'],
    ['CAN-SPAM-POSTAL-ADDRESS', 'primary', 'https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business'],
    ['TCPA-WRITTEN-CONSENT', 'primary', 'https://www.law.cornell.edu/cfr/text/47/64.1200'],
  ]) {
    const r = rule(FED, id);
    assert.deepEqual([r.check, r.severity, r.confidence, r.sources[0].url, r.sources[0].evidence_label], ['engine.checklist', 'info', confidence, url, 'P'], id);
  }
  assert.deepEqual([CONSENT.meta.id, CONSENT.meta.kind, CONSENT.meta.version], ['consent', 'rules', 3]); // version 2 since Step 6.4 (knowledge paths), 3 since Step 7.3 (twin)
  for (const id of CONSENT_RULES) {
    const r = rule(CONSENT, id);
    assert.deepEqual([r.check, r.severity, r.confidence, r.non_suppressible], [CONSENT_PLUGIN_ID, 'blocker', 'primary', true], id);
    assert.ok(r.sources.every((s) => s.evidence_label === 'P' && s.url), id);
  }
  assert.equal(rule(CONSENT, 'CONSENT-SMS-UNCHECKED').sources[0].url, 'https://www.twilio.com/docs/api/errors/30925');
  assert.equal(rule(CONSENT, 'CONSENT-SMS-SEPARATE').sources[0].url, 'https://www.twilio.com/docs/api/errors/30925');
  const w = rule(CONSENT, 'CONSENT-10DLC-WORDING');
  assert.deepEqual([w.check, w.severity, w.confidence], ['engine.checklist', 'info', 'unverified']);
});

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

test('both plugins are registered for check only, need no input, and own their rules', () => {
  const ids = defaultPlugins.map((p) => p.id);
  assert.ok(ids.includes(EHO_PLUGIN_ID) && ids.includes(CONSENT_PLUGIN_ID));
  assert.deepEqual([eho.inputs, eho.commands, eho.rules], [[], ['check'], [EHO_RULE]]);
  // Step 7.3: the CONSENT-SMS-DISCLOSURE-UNMARKED twin is declared after the rules run loops over, with no params schema.
  assert.deepEqual([consent.inputs, consent.commands, consent.rules], [[], ['check'], ['CONSENT-SMS-DISCLOSURE', 'CONSENT-SMS-SEPARATE', 'CONSENT-SMS-UNCHECKED', 'CONSENT-SMS-DISCLOSURE-UNMARKED']]);
  for (const id of CONSENT_RULES) assert.equal(typeof consent.paramsSchemas[id], 'function');
  assert.deepEqual(Object.keys(consent.paramsSchemas).sort(), [...CONSENT_RULES]);
  assert.deepEqual(CONSENT_TWINS, { 'CONSENT-SMS-DISCLOSURE': 'CONSENT-SMS-DISCLOSURE-UNMARKED' });
  assertTwin(rule(CONSENT, 'CONSENT-SMS-DISCLOSURE'), rule(CONSENT, 'CONSENT-SMS-DISCLOSURE-UNMARKED'));
});

// ---- EHO statement ------------------------------------------------------------------------------------

test('the EHO statement is found in text, logo alt text or a marked logo; a marked empty element is not one', () => {
  assert.equal(hasEhoStatement('Equal Housing Opportunity.', EHO_PARAMS), true);
  assert.equal(hasEhoStatement('EQUAL HOUSING OPPORTUNITY', EHO_PARAMS), true);
  assert.equal(hasEhoStatement('Equal-Housing Opportunity', EHO_PARAMS), true);
  assert.equal(hasEhoStatement('Equal housing for all', EHO_PARAMS), false);
  assert.equal(hasEhoStatement('', EHO_PARAMS), false);
  const page = (body) => pageFromHtml(`<!doctype html><html><body>${body}</body></html>`);
  assert.deepEqual(ehoStatement(page('<footer><p data-re-eho>Equal Housing Opportunity</p></footer>'), EHO_PARAMS).source, 'markup');
  assert.deepEqual(ehoStatement(page('<footer><p>We are an Equal Housing Opportunity broker.</p></footer>'), EHO_PARAMS).source, 'text');
  assert.deepEqual(ehoStatement(page('<footer><img src="/eho.png" alt="Equal Housing Opportunity"></footer>'), EHO_PARAMS).source, 'text');
  assert.deepEqual(ehoStatement(page('<footer><span data-re-eho><img src="/eho.png" alt=""></span></footer>'), EHO_PARAMS).source, 'markup');
  assert.equal(ehoStatement(page('<footer><img data-re-eho src="/eho.png"></footer>'), EHO_PARAMS).found, true);
  assert.equal(ehoStatement(page('<footer><p data-re-eho></p></footer>'), EHO_PARAMS).found, false);
  assert.equal(ehoStatement(page('<footer><p hidden>Equal Housing Opportunity</p></footer>'), EHO_PARAMS).found, false, 'hidden text is not a statement');
  assert.equal(ehoStatement(page('<footer><p data-re-eho style="display:none"><img src="/eho.png"></p></footer>'), EHO_PARAMS).found, false);
});

test('a page without the EHO statement gives an EHO-STATEMENT warn and exit 0, with or without --site', async () => {
  const strip = (s) => s.replace('<p data-re-eho>Equal Housing Opportunity.</p>\n', '');
  for (const withSite of [true, false]) {
    const r = await checkContact({ edit: strip, withSite });
    assert.equal(r.exit, 0, JSON.stringify(r.findings));
    assert.deepEqual(r.findings.map((f) => [f.rule, f.severity, f.status, f.location.page]), [[EHO_RULE, 'warn', 'open', '/contact/']]);
    assert.match(r.findings[0].message, /Equal Housing Opportunity statement/);
    // Step 5.4: with --site, harbor's stale listing and statistic add two compliance.staleness warns.
    assert.equal(r.report.summary.warn, withSite ? 3 : 1);
  }
  // An empty marked element is reported with the mark's location; a marked logo image passes.
  const empty = await checkContact({ edit: (s) => s.replace('<p data-re-eho>Equal Housing Opportunity.</p>', '<p data-re-eho></p>') });
  assert.deepEqual(empty.findings.map((f) => [f.rule, f.evidence.marked, typeof f.location.line]), [[EHO_RULE, 1, 'number']]);
  const logo = await checkContact({ edit: (s) => s.replace('<p data-re-eho>Equal Housing Opportunity.</p>', '<p data-re-eho><img src="/eho.png" alt="Equal Housing Opportunity logo"></p>') });
  assert.deepEqual(logo.findings, []);
});

// ---- SMS consent ----------------------------------------------------------------------------------------

test('the good lead form (separate, unchecked, texts-only box with its disclosure) passes; the checklist rules are listed', async () => {
  const r = await checkContact();
  assert.equal(r.exit, 0, JSON.stringify(r.findings));
  assert.deepEqual(r.findings, []);
  const listed = r.report.rules_to_confirm.filter((e) => CHECKLIST.includes(e.id));
  assert.deepEqual(listed.map((e) => [e.id, e.reason]), CHECKLIST.map((id) => [id, 'checklist-only']));
  assert.deepEqual(listed.map((e) => e.confidence), ['primary', 'unverified', 'unverified', 'primary']);
  // Without --site the checklist-only rules are not listed (Phase 1 behaviour) and the form still passes.
  const bare = await checkContact({ withSite: false });
  assert.deepEqual(bare.findings, []);
  assert.ok(bare.report.rules_to_confirm.every((e) => !CHECKLIST.includes(e.id)));
});

test('a pre-checked or required SMS box is CONSENT-SMS-UNCHECKED only', async () => {
  const pre = await checkContact({ form: GOOD_FORM.replace('data-re-consent="sms">', 'data-re-consent="sms" checked>') });
  assert.equal(pre.exit, 1);
  assert.deepEqual(problemsOf(pre.findings), [['CONSENT-SMS-UNCHECKED', 'blocker', ['pre-checked']]]);
  assert.match(pre.findings[0].message, /pre-checked/);
  const req = await checkContact({ form: GOOD_FORM.replace('data-re-consent="sms">', 'data-re-consent="sms" required checked>') });
  assert.deepEqual(problemsOf(req.findings), [['CONSENT-SMS-UNCHECKED', 'blocker', ['pre-checked', 'required']]]);
  const aria = await checkContact({ form: GOOD_FORM.replace('data-re-consent="sms">', 'data-re-consent="sms" aria-required="true">') });
  assert.deepEqual(problemsOf(aria.findings), [['CONSENT-SMS-UNCHECKED', 'blocker', ['required']]]);
});

test('SMS consent bundled with terms or privacy acceptance, or no SMS box at all, is CONSENT-SMS-SEPARATE', async () => {
  // One unmarked box that accepts the terms and consents to texts (the consent-bundled-with-terms case).
  const bundled = await checkContact({ form: form(`<p><label><input type="checkbox" name="agree"> I agree to the Terms of Use and to receive text messages from Tidewater Lane Realty LLC. Consent is not a condition of purchase. See our <a href="/privacy/">Privacy Policy</a> and <a href="/sms-terms/">SMS Terms</a>.</label></p>`) });
  assert.equal(bundled.exit, 1);
  assert.deepEqual(problemsOf(bundled.findings), [['CONSENT-SMS-SEPARATE', 'blocker', ['sms-box-accepts-terms']]]);
  // A marked terms box that asks for texts, with no marked SMS box: its label makes it the SMS box as well
  // (fail closed), so it is bundled both ways and its label is no disclosure.
  const termsTexts = await checkContact({ form: form(`<p><label><input type="checkbox" data-re-consent="terms"> I accept the Privacy Policy and agree to receive texts.</label></p>`) });
  assert.deepEqual(problemsOf(termsTexts.findings), [
    ['CONSENT-SMS-DISCLOSURE', 'blocker', ['business-not-named', 'condition-of-purchase', 'privacy-link', 'sms-terms-link']],
    ['CONSENT-SMS-SEPARATE', 'blocker', ['terms-box-asks-for-texts', 'sms-box-accepts-terms']],
  ]);
  // A marked terms box with no SMS wording and no SMS box: only the missing box.
  const termsOnly = await checkContact({ form: form(`<p><label><input type="checkbox" data-re-consent="terms"> I accept the Privacy Policy.</label></p>`) });
  assert.deepEqual(problemsOf(termsOnly.findings), [['CONSENT-SMS-SEPARATE', 'blocker', ['no-sms-box']]]);
  // A phone form with no consent box at all.
  const none = await checkContact({ form: form('') });
  assert.deepEqual(problemsOf(none.findings), [['CONSENT-SMS-SEPARATE', 'blocker', ['no-sms-box']]]);
  assert.match(none.findings[0].message, /no separate SMS consent checkbox/);
  // With SMS boxes marked, an unmarked checkbox that accepts terms and mentions texts is a terms box asking for texts.
  const extra = await checkContact({ form: GOOD_FORM.replace('<button type="submit">', '<p><label><input type="checkbox" name="t"> I agree to the terms and to texts.</label></p>\n<button type="submit">') });
  assert.deepEqual(problemsOf(extra.findings), [['CONSENT-SMS-SEPARATE', 'blocker', ['terms-box-asks-for-texts']]]);
  // A marked SMS control that is not a checkbox.
  const radio = await checkContact({ form: form(`<p data-re-consent="sms">Texts? <select name="sms"><option>yes</option></select></p><p data-re-consent-disclosure>${DISCLOSURE}</p>`) });
  assert.deepEqual(problemsOf(radio.findings), [['CONSENT-SMS-SEPARATE', 'blocker', ['sms-control-not-checkbox']]]);
});

test('a disclosure without the business, the condition-of-purchase sentence or a working link is CONSENT-SMS-DISCLOSURE', async () => {
  const bare = await checkContact({ form: form('<p><input type="checkbox" id="sms" data-re-consent="sms"><label for="sms">Text me.</label></p>') });
  assert.deepEqual(problemsOf(bare.findings), [['CONSENT-SMS-DISCLOSURE', 'blocker', ['business-not-named', 'condition-of-purchase', 'privacy-link', 'sms-terms-link']]]);
  assert.equal(bare.findings[0].evidence.business_checked, true);
  // Without --site the business name is not checked.
  const noSite = await checkContact({ form: form('<p><input type="checkbox" id="sms" data-re-consent="sms"><label for="sms">Text me.</label></p>'), withSite: false });
  assert.deepEqual(problemsOf(noSite.findings), [['CONSENT-SMS-DISCLOSURE', 'blocker', ['condition-of-purchase', 'privacy-link', 'sms-terms-link']]]);
  assert.equal(noSite.findings[0].evidence.business_checked, false);
  // A link to a page the built site does not have does not count.
  const broken = await checkContact({ files: { 'sms-terms': null } });
  assert.deepEqual(problemsOf(broken.findings), [['CONSENT-SMS-DISCLOSURE', 'blocker', ['sms-terms-link']]]);
  // Another business named; no condition sentence.
  const other = await checkContact({ form: GOOD_FORM.replace('from Tidewater Lane Realty LLC', 'from our partners').replace('Consent is not a condition of purchase.', '') });
  assert.deepEqual(problemsOf(other.findings), [['CONSENT-SMS-DISCLOSURE', 'blocker', ['business-not-named', 'condition-of-purchase']]]);
  // An absolute https link counts; the agent's own name counts as the business.
  const abs = await checkContact({ form: GOOD_FORM.replace('href="/sms-terms/"', 'href="https://okafor-homes.test/sms-terms/"').replace('from Tidewater Lane Realty LLC', 'from Maren Okafor') });
  assert.deepEqual(abs.findings, []);
});

test('unmarked forms: the box is found by its label; the disclosure is read with the box\'s run, label and aria-describedby text, and the page', async () => {
  const reading = (r) => r.findings.map((f) => [f.rule, f.severity, f.evidence.reading, f.evidence.narrow, f.evidence.wide]);
  const ALL = ['business-not-named', 'condition-of-purchase', 'privacy-link', 'sms-terms-link'];
  // An SMS box whose label carries the whole disclosure passes.
  const wrapped = await checkContact({ form: form(`<p><label><input type="checkbox" name="sms"> ${DISCLOSURE}</label></p>`) });
  assert.deepEqual(wrapped.findings, []);
  // The disclosure in the box's own run (the same <p>, outside its label) passes.
  const run = await checkContact({ form: form(`<p><input type="checkbox" id="s"><label for="s">Send me texts.</label> ${DISCLOSURE}</p>`) });
  assert.deepEqual(run.findings, []);
  // aria-describedby points at the disclosure elsewhere in the form.
  const described = await checkContact({ form: form(`<input type="checkbox" id="s" aria-describedby="d"><label for="s">SMS updates</label>\n<p id="d">${DISCLOSURE}</p>`) });
  assert.deepEqual(described.findings, []);
  // aria-label names the box; the disclosure beside it in its own run.
  const aria = await checkContact({ form: form(`<div><input type="checkbox" aria-label="Text me"> ${DISCLOSURE}</div>`) });
  assert.deepEqual(aria.findings, []);
  // A disclosure paragraph beside the box in the form, unmarked: on the page but not in the box's run (its <div>
  // without the nested <p>), so the twin confirm (exit 1), never a silent pass; no block around the box is guessed.
  const beside = await checkContact({ form: form(`<div><input type="checkbox" id="s"><label for="s">Send me texts.</label><p>${DISCLOSURE}</p></div>`) });
  assert.equal(beside.exit, 1);
  assert.deepEqual(reading(beside), [['CONSENT-SMS-DISCLOSURE-UNMARKED', 'confirm', 'unmarked', { missing: ALL }, { missing: [] }]]);
  assert.deepEqual([beside.findings[0].evidence.problems, beside.findings[0].evidence.box_index], [ALL, 1]);
  assert.match(beside.findings[0].message, /no data-re-consent-disclosure/);
  // A box directly in the form with the disclosure in a sibling paragraph: the same.
  const loose = await checkContact({ form: form(`<input type="checkbox" id="s"><label for="s">Send me texts.</label>\n<p>${DISCLOSURE}</p>`) });
  assert.deepEqual(reading(loose), [['CONSENT-SMS-DISCLOSURE-UNMARKED', 'confirm', 'unmarked', { missing: ALL }, { missing: [] }]]);
  // Only the SMS terms link is away from the box (in the footer): the twin names that part alone.
  const footerLink = await checkContact({
    form: form(`<p><input type="checkbox" id="s"><label for="s">Send me texts.</label> ${DISCLOSURE.replace(' and <a href="/sms-terms/">SMS Terms</a>', '')}</p>`),
    edit: (h) => h.replace('<p data-re-eho>', '<p><a href="/sms-terms/">SMS Terms</a></p>\n<p data-re-eho>'),
  });
  assert.deepEqual(reading(footerLink), [['CONSENT-SMS-DISCLOSURE-UNMARKED', 'confirm', 'unmarked', { missing: ['sms-terms-link'] }, { missing: [] }]]);
  // No disclosure on the page at all: the base rule, read unmarked.
  const none = await checkContact({ form: form('<p><input type="checkbox" id="s"><label for="s">Send me texts.</label></p>') });
  assert.deepEqual(reading(none), [['CONSENT-SMS-DISCLOSURE', 'blocker', 'unmarked', { missing: ALL }, { missing: ['condition-of-purchase', 'privacy-link', 'sms-terms-link'] }]]);
  // A part missing from the page while the others are only beside the box: the base rule (it cannot depend on scope).
  const partly = await checkContact({ form: form(`<div><input type="checkbox" id="s"><label for="s">Send me texts.</label><p>${DISCLOSURE.replace('Consent is not a condition of purchase. ', '')}</p></div>`) });
  assert.deepEqual(reading(partly), [['CONSENT-SMS-DISCLOSURE', 'blocker', 'unmarked', { missing: ALL }, { missing: ['condition-of-purchase'] }]]);
  // Hidden disclosure text is in neither reading.
  const hidden = await checkContact({ form: form(`<div><input type="checkbox" id="s"><label for="s">Send me texts.</label><p hidden>${DISCLOSURE}</p></div>`) });
  assert.deepEqual(hidden.findings.map((f) => f.rule), ['CONSENT-SMS-DISCLOSURE']);
  // Two unmarked SMS boxes in one form: one finding per box (the first passes).
  const two = await checkContact({ form: form(`<p><label><input type="checkbox" name="a"> ${DISCLOSURE}</label></p>\n<div><input type="checkbox" id="b"><label for="b">Texts about open houses</label><p>${DISCLOSURE}</p></div>`) });
  assert.deepEqual(two.findings.map((f) => [f.rule, f.evidence.box_index]), [['CONSENT-SMS-DISCLOSURE-UNMARKED', 2]]);
  assert.match(two.findings[0].message, /SMS box 2/);
});

test('a marked disclosure is judged alone: a missing part is CONSENT-SMS-DISCLOSURE read marked, whatever lies outside', async () => {
  // The marked disclosure lacks the SMS terms link; the page holds one beside the box: still the base rule.
  const f = await checkContact({ form: GOOD_FORM.replace(' and <a href="/sms-terms/">SMS Terms</a>', '').replace('<label for="sms-consent">Text me about this request.</label>', '<label for="sms-consent">Text me about this request. <a href="/sms-terms/">SMS Terms</a></label>') });
  assert.deepEqual(f.findings.map((x) => [x.rule, x.evidence.problems, x.evidence.reading, 'narrow' in x.evidence]), [['CONSENT-SMS-DISCLOSURE', ['sms-terms-link'], 'marked', false]]);
});

test('only visible forms that collect a phone number are checked', async () => {
  // E-mail-only form: not a phone form.
  const email = await checkContact({ form: '<form action="/thanks/"><label>Email <input type="email" name="email"></label><button>Send</button></form>' });
  assert.deepEqual(email.findings, []);
  // A hidden form, and a hidden tel input, are not checked.
  const hidden = await checkContact({ form: '<form hidden action="/thanks/"><input type="tel" name="phone"></form>' });
  assert.deepEqual(hidden.findings, []);
  const hiddenField = await checkContact({ form: '<form action="/thanks/"><input type="tel" name="phone" style="display:none"><input type="email" name="e"></form>' });
  assert.deepEqual(hiddenField.findings, []);
  // autocomplete="tel" and a data-re-contact="phone" field make a phone form.
  const auto = await checkContact({ form: '<form action="/thanks/"><input type="text" name="p" autocomplete="section-x tel-national"></form>' });
  assert.deepEqual(problemsOf(auto.findings), [['CONSENT-SMS-SEPARATE', 'blocker', ['no-sms-box']]]);
  const markedField = await checkContact({ form: '<form action="/thanks/"><span data-re-contact="phone"><input type="text" name="p"></span></form>' });
  assert.deepEqual(problemsOf(markedField.findings), [['CONSENT-SMS-SEPARATE', 'blocker', ['no-sms-box']]]);
  // Two phone forms on one page give one finding each.
  const two = await checkContact({ form: `${form('')}\n${form('')}` });
  assert.deepEqual(two.findings.map((f) => [f.rule, f.evidence.form_index]), [['CONSENT-SMS-SEPARATE', 1], ['CONSENT-SMS-SEPARATE', 2]]);
});

test('phoneForms and consentControls read the markup as the contract says', () => {
  const page = pageFromHtml(`<!doctype html><html><body>
<form id="a"><input type="tel"><input type="checkbox" id="x" data-re-consent="sms"><label for="x">Texts</label><input type="checkbox" data-re-consent="terms"></form>
<form id="b"><input type="email"><input type="checkbox"></form>
<form id="c"><input type="tel"><label><input type="checkbox"> Text me</label><label><input type="checkbox"> I have read and agree to the policy</label><input type="checkbox"></form>
</body></html>`);
  const forms = phoneForms(page);
  assert.deepEqual(forms.map((f) => [f.form.attrs.find((a) => a.name === 'id').value, f.phoneFields.length]), [['a', 1], ['c', 1]]);
  const index = { ids: new Map(), labels: [] };
  const a = consentControls(forms[0].form, SEPARATE, index);
  assert.deepEqual([a.sms.length, a.sms[0].marked, a.terms.length, a.terms[0].marked], [1, true, 1, true]);
  const labels = [...forms[1].form.childNodes].filter((n) => n.tagName === 'label');
  const c = consentControls(forms[1].form, SEPARATE, { ids: new Map(), labels });
  assert.deepEqual([c.sms.length, c.sms[0].label, c.terms.length, c.terms[0].marked], [1, 'Text me', 1, false]);
});
