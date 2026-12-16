// compliance.consent (Phase 2 Step 4.4): SMS consent markup on lead forms (niche report §4.5: TCPA, 10DLC).
// Rule data: `data/compliance/consent.yaml`. `check` reads every visible form of a built page that collects a
// phone number (a visible `input[type=tel]`, a field whose `autocomplete` starts with `tel`, or a field marked
// `data-re-contact="phone"`): the form needs its own texts-only consent checkbox (`CONSENT-SMS-SEPARATE`,
// never combined with terms or privacy acceptance), that box starts unchecked and is optional
// (`CONSENT-SMS-UNCHECKED`), and a disclosure next to it names the business, says consent is not a condition
// of purchase and links to the privacy policy and the SMS terms (`CONSENT-SMS-DISCLOSURE`). Marks and
// heuristics: docs/contracts/compliance-markup.md § Consent, EHO and REALTOR® marks. Scripts are not run: the
// markup as served is what a visitor sees first.
import path from 'node:path';
import { blockOf, elements, isHidden, isPageWide, lineText, locationOf, pageKind, rulePagesInclude } from './markup.js';
import { fold, phrasePattern } from './fair-housing.js';
import { identityFacts } from './identity.js';
import { targetProblem } from './required-links.js';

export const CONSENT_PLUGIN_ID = 'compliance.consent';
export const CONSENT_RULES = Object.freeze(['CONSENT-SMS-DISCLOSURE', 'CONSENT-SMS-SEPARATE', 'CONSENT-SMS-UNCHECKED']);
/** Confirm twin of each scope-dependent blocker (D-019), keyed by the base rule: declared in `rules` only, with no
 * paramsSchemas entry (a twin has no params; the producer reads the base rule's) and outside the rule lists `run`
 * loops over. */
export const CONSENT_TWINS = Object.freeze({ 'CONSENT-SMS-DISCLOSURE': 'CONSENT-SMS-DISCLOSURE-UNMARKED' });

const phrases = (z) => z.array(z.string().min(1)).min(1);
const PARAMS = {
  'CONSENT-SMS-UNCHECKED': (z) => z.strictObject({}),
  'CONSENT-SMS-SEPARATE': (z) => z.strictObject({ sms_words: phrases(z), terms_acceptance: phrases(z) }),
  'CONSENT-SMS-DISCLOSURE': (z) => z.strictObject({
    not_a_condition: phrases(z), privacy_link_labels: phrases(z), sms_terms_link_labels: phrases(z),
  }),
};

const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const hasAttr = (el, name) => !!el.attrs?.some((a) => a.name === name);
const lower = (v) => String(v ?? '').trim().toLowerCase();
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const known = (v) => typeof v === 'string' && v.trim() !== '' && !/^\s*TODO\b/i.test(v);

const compiled = new WeakMap();
/** Whole-word matcher for a phrase list (memoised per frozen params array). */
function matcher(list) {
  let res = compiled.get(list);
  if (!res) compiled.set(list, (res = list.map(phrasePattern)));
  return (text) => {
    const f = fold(text ?? '');
    return res.some((re) => {
      re.lastIndex = 0;
      return re.test(f);
    });
  };
}

const NOT_FIELDS = new Set(['hidden', 'submit', 'button', 'reset', 'image', 'checkbox', 'radio', 'file', 'range', 'color']);
const isField = (el) => (el.tagName === 'input' && !NOT_FIELDS.has(lower(attr(el, 'type'))))
  || el.tagName === 'select' || el.tagName === 'textarea';
const isCheckbox = (el) => el.tagName === 'input' && lower(attr(el, 'type')) === 'checkbox';
const visibleWithin = (node) => [...elements(node)].filter((el) => !isHidden(el));

/**
 * Whether a field collects a phone number: `input[type=tel]`, `autocomplete="tel..."`, or a field marked (or
 * inside an element marked) `data-re-contact="phone"`.
 */
function isPhoneField(el, form) {
  if (!isField(el)) return false;
  if (el.tagName === 'input' && lower(attr(el, 'type')) === 'tel') return true;
  if (lower(attr(el, 'autocomplete')).split(/\s+/).some((t) => t.startsWith('tel'))) return true;
  for (let n = el; n && n !== form.parentNode; n = n.parentNode) if (lower(attr(n, 'data-re-contact')) === 'phone') return true;
  return false;
}

/**
 * Visible forms of a page that collect a phone number, with their visible phone fields.
 * @param {any} page
 * @returns {Array<{ form: any, phoneFields: any[] }>}
 */
export function phoneForms(page) {
  const out = [];
  for (const form of [...elements(page.tree())].filter((el) => el.tagName === 'form' && !isHidden(el))) {
    const phoneFields = visibleWithin(form).filter((el) => isPhoneField(el, form));
    if (phoneFields.length > 0) out.push({ form, phoneFields });
  }
  return out;
}

/** Elements of the page by id. */
function idIndex(page) {
  const m = new Map();
  for (const el of elements(page.tree())) {
    const id = attr(el, 'id');
    if (id && !m.has(id)) m.set(id, el);
  }
  return m;
}

/** The elements that label a control: wrapping `<label>`s, `<label for>`, `aria-labelledby` targets. */
function labelElements(control, ids, allLabels) {
  const out = [];
  for (let n = control.parentNode; n && n.tagName; n = n.parentNode) if (n.tagName === 'label') out.push(n);
  const id = attr(control, 'id');
  if (id) for (const l of allLabels) if (attr(l, 'for') === id && !out.includes(l)) out.push(l);
  for (const ref of String(attr(control, 'aria-labelledby') ?? '').split(/\s+/).filter(Boolean)) {
    const el = ids.get(ref);
    if (el && !out.includes(el)) out.push(el);
  }
  return out.filter((el) => !isHidden(el));
}

/** A control's label text (label elements plus `aria-label`), on one line. */
function labelText(control, ids, allLabels) {
  return [...labelElements(control, ids, allLabels).map(lineText), attr(control, 'aria-label') ?? ''].filter(Boolean).join(' ');
}

/** The control a consent mark stands for: the checkbox itself, else the first visible checkbox inside, else the element. */
const controlOf = (el) => (isCheckbox(el) ? el : visibleWithin(el).find(isCheckbox) ?? el);

/**
 * The consent controls of one form: its SMS consent boxes and its terms or privacy acceptance controls.
 * With any `data-re-consent="sms"` mark in the form, only marked SMS boxes count; otherwise every visible
 * checkbox whose label names texts (`sms_words`) is one. Terms controls are the marked `terms` controls plus
 * every other visible checkbox whose label accepts the terms or privacy policy (`terms_acceptance`).
 * @param {any} form
 * @param {{ sms_words: string[], terms_acceptance: string[] }} params `CONSENT-SMS-SEPARATE` params
 * @param {{ ids: Map<string, any>, labels: any[] }} index
 */
export function consentControls(form, params, index) {
  const within = visibleWithin(form);
  const smsWords = matcher(params.sms_words);
  const accepts = matcher(params.terms_acceptance);
  const label = (c) => labelText(c, index.ids, index.labels);
  const marks = (v) => within.filter((el) => lower(attr(el, 'data-re-consent')) === v);
  const smsMarked = marks('sms').map(controlOf);
  const checkboxes = within.filter(isCheckbox);
  const sms = [...new Set(smsMarked.length > 0 ? smsMarked : checkboxes.filter((c) => smsWords(label(c))))];
  const termsMarked = marks('terms').map(controlOf);
  const terms = [...new Set([...termsMarked, ...checkboxes.filter((c) => !sms.includes(c) && accepts(label(c)))])];
  return {
    sms: sms.map((control) => ({ control, label: label(control), marked: smsMarked.includes(control) })),
    terms: terms.map((control) => ({ control, label: label(control), marked: termsMarked.includes(control) })),
  };
}

/**
 * The disclosure of an SMS box: the form's visible `data-re-consent-disclosure` elements when it has any;
 * otherwise the box's label elements, its `aria-describedby` targets and its nearest block when that block is
 * narrower than the form and the page (fail closed: a box directly in the form has only its label).
 */
function disclosureElements(box, form, index) {
  const within = visibleWithin(form).filter((el) => hasAttr(el, 'data-re-consent-disclosure'));
  if (within.length > 0) return within;
  const out = labelElements(box, index.ids, index.labels);
  for (const ref of String(attr(box, 'aria-describedby') ?? '').split(/\s+/).filter(Boolean)) {
    const el = index.ids.get(ref);
    if (el && !isHidden(el) && !out.includes(el)) out.push(el);
  }
  const block = blockOf(box.parentNode ?? box);
  if (block && block !== form && !isPageWide(block) && !out.includes(block)) out.push(block);
  return out;
}

/** Business names a disclosure may name: brokerage names, team name, people's names, the site's display name. */
function businessNames(site) {
  const facts = identityFacts(site);
  if (!facts) return null;
  return [
    ...facts.brokerage,
    ...(facts.team ? [facts.team.name] : []),
    ...facts.people.map((p) => p.name).filter(Boolean),
    ...(known(site.config.display_name) ? [site.config.display_name] : []),
  ].map(norm).filter(Boolean);
}

/**
 * What a disclosure lacks: `business-not-named` (only when `names` is given), `condition-of-purchase`,
 * `privacy-link`, `sms-terms-link`. A link counts when its visible text contains one of the labels and its
 * target opens (an http(s) address or a file of the built site).
 * @param {any[]} els disclosure elements
 * @param {any} params `CONSENT-SMS-DISCLOSURE` params
 * @param {{ names: string[]|null, urlPath: string, files: Set<string> }} ctx
 * @returns {string[]}
 */
export function disclosureProblems(els, params, { names, urlPath, files }) {
  const text = els.map(lineText).join(' ');
  const problems = [];
  if (names && !names.some((n) => norm(text).includes(n))) problems.push('business-not-named');
  if (!matcher(params.not_a_condition)(text)) problems.push('condition-of-purchase');
  const links = els.flatMap((el) => (el.tagName === 'a' ? [el] : visibleWithin(el).filter((a) => a.tagName === 'a')));
  const hasLink = (labels) => {
    const m = matcher(labels);
    return links.some((a) => m(lineText(a)) && targetProblem(attr(a, 'href'), urlPath, files) === null);
  };
  if (!hasLink(params.privacy_link_labels)) problems.push('privacy-link');
  if (!hasLink(params.sms_terms_link_labels)) problems.push('sms-terms-link');
  return problems;
}

const PROBLEM_TEXT = {
  'no-sms-box': 'it has no separate SMS consent checkbox',
  'sms-box-accepts-terms': 'its SMS consent box also accepts the terms or privacy policy',
  'terms-box-asks-for-texts': 'its terms or privacy acceptance also asks for consent to texts',
  'sms-control-not-checkbox': 'its marked SMS consent control is not a checkbox',
  'pre-checked': 'the SMS consent box is pre-checked',
  required: 'the SMS consent box is required to send the form',
  'business-not-named': 'the disclosure does not name the business that will text',
  'condition-of-purchase': 'the disclosure does not say consent is not a condition of purchase',
  'privacy-link': 'the disclosure has no working link to the privacy policy',
  'sms-terms-link': 'the disclosure has no working link to the SMS terms',
};
const listOf = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join('; ')}; and ${items.at(-1)}`);

/**
 * The consent problems of one phone form, per rule. Pure over the parsed page.
 * @returns {Record<string, string[]>} rule id -> problem codes (empty lists left out)
 */
export function formProblems(form, rules, index, disclosureCtx) {
  const sep = rules['CONSENT-SMS-SEPARATE'].params;
  const { sms, terms } = consentControls(form, sep, index);
  const out = { 'CONSENT-SMS-SEPARATE': [], 'CONSENT-SMS-UNCHECKED': [], 'CONSENT-SMS-DISCLOSURE': [] };
  const add = (rule, p) => { if (!out[rule].includes(p)) out[rule].push(p); };
  const smsWords = matcher(sep.sms_words);
  const accepts = matcher(sep.terms_acceptance);
  if (sms.length === 0) add('CONSENT-SMS-SEPARATE', 'no-sms-box');
  for (const t of terms) {
    if (sms.some((s) => s.control === t.control) || smsWords(t.label)) add('CONSENT-SMS-SEPARATE', 'terms-box-asks-for-texts');
  }
  for (const s of sms) {
    if (!isCheckbox(s.control)) add('CONSENT-SMS-SEPARATE', 'sms-control-not-checkbox');
    if (accepts(s.label)) add('CONSENT-SMS-SEPARATE', 'sms-box-accepts-terms');
    if (hasAttr(s.control, 'checked')) add('CONSENT-SMS-UNCHECKED', 'pre-checked');
    if (hasAttr(s.control, 'required') || lower(attr(s.control, 'aria-required')) === 'true') add('CONSENT-SMS-UNCHECKED', 'required');
    const els = disclosureElements(s.control, form, index);
    for (const p of disclosureProblems(els, rules['CONSENT-SMS-DISCLOSURE'].params, disclosureCtx)) add('CONSENT-SMS-DISCLOSURE', p);
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v.length > 0));
}

function checkPages(ctx) {
  const rules = Object.fromEntries(CONSENT_RULES.map((id) => [id, ctx.rules.get(id)]));
  const files = new Set(ctx.dist.files.map((f) => f.file.split(path.sep).join('/')));
  const names = ctx.site ? businessNames(ctx.site) : null;
  for (const page of ctx.dist.pages) {
    const kind = pageKind(page);
    if (!CONSENT_RULES.some((id) => ctx.applies(id) && rulePagesInclude(rules[id], kind))) continue;
    const forms = phoneForms(page);
    if (forms.length === 0) continue;
    const index = { ids: idIndex(page), labels: [...elements(page.tree())].filter((el) => el.tagName === 'label') };
    forms.forEach(({ form, phoneFields }, i) => {
      const problems = formProblems(form, rules, index, { names, urlPath: page.urlPath, files });
      for (const [id, codes] of Object.entries(problems)) {
        if (!ctx.applies(id) || !rulePagesInclude(rules[id], kind)) continue;
        const action = attr(form, 'action');
        ctx.report(id, {
          message: `The form${action ? ` (action ${action})` : ''} on ${page.urlPath} collects a phone number, but ${listOf(codes.map((c) => PROBLEM_TEXT[c]))} (${id}).`,
          location: { root: 'dist', file: page.file, page: page.urlPath, ...locationOf(form) },
          key: `form${i + 1}`,
          evidence: {
            problems: codes,
            form_index: i + 1,
            phone_fields: phoneFields.length,
            page_kind: kind,
            ...(id === 'CONSENT-SMS-DISCLOSURE' ? { business_checked: names !== null } : {}),
          },
        });
      }
    });
  }
}

export const consent = {
  id: CONSENT_PLUGIN_ID,
  title: 'SMS consent markup on lead forms (TCPA, 10DLC)',
  tags: ['compliance', 'consent'],
  // No required input: the markup rules are federal and need no site; with --site the disclosure must also
  // name the business (site.yaml identity and people).
  inputs: [],
  commands: ['check'],
  rules: [...CONSENT_RULES, ...Object.values(CONSENT_TWINS)],
  paramsSchemas: PARAMS,
  run(ctx) {
    if (ctx.dist && CONSENT_RULES.some((id) => ctx.applies(id))) checkPages(ctx);
  },
};
