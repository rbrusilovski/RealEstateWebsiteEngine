// Provenance and confidence policy (plan 5.8, C10). Pure functions: no I/O.
import { SEVERITIES, CONFIDENCES, CHECKLIST_PRODUCER } from './rule.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isNonEmptyString = (v, min) => typeof v === 'string' && v.trim().length >= min;
const isDate = (v) => typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const isSource = (s) => s && typeof s === 'object' && isNonEmptyString(s.title, 1)
  && ['P', 'S', 'E'].includes(s.evidence_label) && (typeof s.url === 'string' || typeof s.ref === 'string');
const validSources = (v) => Array.isArray(v) && v.length > 0 && v.every(isSource);

function todayIso(now) {
  if (typeof now === 'string') return now.slice(0, 10);
  return (now instanceof Date ? now : new Date()).toISOString().slice(0, 10);
}

/**
 * Latest last_verified that is not "in the future": the UTC calendar date of `now` plus one day
 * (J1-11), so data stamped with a local date east of UTC never fails the policy.
 */
export function latestVerifiedIso(now) {
  const today = todayIso(now);
  const t = Date.parse(`${today}T00:00:00Z`);
  return Number.isNaN(t) ? today : new Date(t + 86400000).toISOString().slice(0, 10);
}

/**
 * Map a zod issue path (relative to a rule, meta or knowledge object) to the data rule id it
 * belongs to (C10): sources, last_verified (or last_checked), verify_note, confidence.
 * @param {PropertyKey[]} path
 * @param {string} [fallback]
 */
export function ruleIdForIssuePath(path, fallback = 'DATA-SCHEMA') {
  const keys = path.map(String);
  if (keys.includes('sources')) return 'DATA-SOURCES-MISSING';
  if (keys.includes('last_verified') || keys.includes('last_checked')) return 'DATA-LAST-VERIFIED-MISSING';
  if (keys.includes('verify_note')) return 'DATA-VERIFY-NOTE-MISSING';
  if (keys.includes('confidence')) return 'DATA-CONFIDENCE-INVALID';
  return fallback;
}

/**
 * Check one rule against the policy. `rule` and `meta` may be raw (unvalidated) objects; fields that
 * are absent or invalid are not used by later checks, so one root cause gives one finding (C10).
 * Presence/validity of values the rule schema already reports is not re-reported here, except the
 * compliance requirement that a rule carries its own provenance fields (policy item 1).
 * @param {object} rule
 * @param {object} meta
 * @param {{ now?: Date|string }} [opts]
 * @returns {Array<{ rule: string, path: string[], message: string }>}
 */
export function checkRulePolicy(rule, meta, { now } = {}) {
  const issues = [];
  const add = (id, path, message) => {
    const prev = issues.find((i) => i.rule === id);
    if (prev) prev.message += `; ${message}`;
    else issues.push({ rule: id, path, message });
  };
  if (!rule || typeof rule !== 'object') return issues;
  const compliance = meta?.domain === 'compliance';
  const own = (k) => Object.hasOwn(rule, k) && rule[k] !== undefined;

  // Effective values (compliance: own only; elsewhere: own, else meta), null when invalid.
  const pick = (k, valid) => {
    if (own(k)) return valid(rule[k]) ? rule[k] : null;
    if (compliance) return null;
    return meta && valid(meta[k]) ? meta[k] : null;
  };
  const confidence = pick('confidence', (v) => CONFIDENCES.includes(v));
  const sources = pick('sources', validSources);
  const lastVerified = pick('last_verified', isDate);
  const severity = SEVERITIES.includes(rule.severity) ? rule.severity : null;

  if (compliance) {
    // Item 1: own provenance fields (absent ones; invalid ones are reported by the schema).
    if (!own('sources')) add('DATA-SOURCES-MISSING', ['sources'], 'Compliance rules must list their own sources');
    if (!own('last_verified')) add('DATA-LAST-VERIFIED-MISSING', ['last_verified'], 'Compliance rules must carry their own last_verified date');
    if (!own('verify_note')) add('DATA-VERIFY-NOTE-MISSING', ['verify_note'], 'Compliance rules must carry their own verify_note');
    if (!own('confidence')) add('DATA-CONFIDENCE-INVALID', ['confidence'], 'Compliance rules must carry their own confidence');
    if (confidence === 'engine') add('DATA-CONFIDENCE-INVALID', ['confidence'], 'confidence engine is not allowed in the compliance domain');
    if (sources) {
      sources.forEach((s, i) => {
        if (!s.url || !s.retrieved) add('DATA-SOURCES-MISSING', ['sources', String(i)], `Compliance source ${i} needs a url and a retrieved date (a ref may be added, not substituted)`);
      });
      if (sources.some((s) => s.evidence_label === 'E')) add('DATA-SEVERITY-POLICY', ['sources'], 'Engine-reasoning (E) sources are not allowed in the compliance domain');
    }
    if (rule.non_suppressible !== true) add('DATA-SEVERITY-POLICY', ['non_suppressible'], 'Compliance rules must set non_suppressible: true');
  }

  const hasP = sources ? sources.some((s) => s.evidence_label === 'P') : null;
  let pReported = false;

  // Item 2: compliance severity vs confidence.
  if (compliance && severity && confidence && confidence !== 'engine') {
    if (severity === 'blocker') {
      if (confidence !== 'primary') add('DATA-SEVERITY-POLICY', ['severity'], `A compliance blocker needs confidence primary (got ${confidence})`);
      if (hasP === false) { add('DATA-SEVERITY-POLICY', ['sources'], 'A compliance blocker needs at least one P (primary) source'); pReported = true; }
    }
    if (confidence === 'secondary' && !['confirm', 'warn', 'info'].includes(severity)) {
      add('DATA-SEVERITY-POLICY', ['severity'], 'confidence secondary allows severity confirm, warn or info only');
    }
    if (confidence === 'unverified' && severity !== 'info') {
      add('DATA-SEVERITY-POLICY', ['severity'], 'confidence unverified allows severity info only');
    }
  }

  // Item 8 (Phase 2 Step 2.4): a checklist-only rule (check engine.checklist) is never evaluated, so it
  // cannot fail a run: severity info only.
  if (rule.check === CHECKLIST_PRODUCER && severity && severity !== 'info') {
    add('DATA-SEVERITY-POLICY', ['severity'], `A checklist-only rule (check ${CHECKLIST_PRODUCER}) must have severity info (got ${severity})`);
  }

  // Item 3: primary needs a P source (any domain).
  if (confidence === 'primary' && hasP === false && !pReported) {
    add('DATA-SEVERITY-POLICY', ['sources'], 'confidence primary needs at least one P (primary) source');
  }

  // Item 6 (J1-26): category compliance only in the compliance domain, where items 1 and 2 police it.
  if (rule.category === 'compliance' && meta && typeof meta === 'object' && meta.domain !== 'compliance') {
    add('DATA-SEVERITY-POLICY', ['category'], `A rule with category compliance must be in a compliance-domain file (this file's domain is ${meta.domain ?? 'missing'}); move it to a compliance file`);
  }

  // Item 5: last_verified not in the future.
  if (lastVerified && lastVerified > latestVerifiedIso(now)) {
    add('DATA-SEVERITY-POLICY', ['last_verified'], `last_verified ${lastVerified} is in the future`);
  }
  // Item 5 (J2-7): no source of the rule's own was retrieved in the future.
  for (const f of futureRetrieved(rule.sources, now)) add('DATA-SEVERITY-POLICY', f.path, f.message);
  return issues;
}

/**
 * Sources whose `retrieved` date is after `latestVerifiedIso(now)` (J2-7). Raw input: entries that are not
 * objects or carry no valid date are skipped (the schema reports those).
 * @returns {Array<{ path: string[], message: string }>}
 */
export function futureRetrieved(sources, now) {
  if (!Array.isArray(sources)) return [];
  const latest = latestVerifiedIso(now);
  const out = [];
  sources.forEach((s, i) => {
    if (s && typeof s === 'object' && isDate(s.retrieved) && s.retrieved > latest) {
      out.push({ path: ['sources', String(i), 'retrieved'], message: `sources[${i}].retrieved ${s.retrieved} is in the future` });
    }
  });
  return out;
}

/** Push a policy issue, merging into an earlier issue of the same rule id (C10: one finding per scope). */
function addMerged(issues, rule, path, message) {
  const prev = issues.find((i) => i.rule === rule);
  if (prev) prev.message += `; ${message}`;
  else issues.push({ rule, path, message });
}

/**
 * Policy on (raw) knowledge frontmatter (J2-7): `last_checked` and every `sources[].retrieved` not in the
 * future. One DATA-SEVERITY-POLICY issue per note (C10).
 * @param {object} fm
 * @param {{ now?: Date|string }} [opts]
 * @returns {Array<{ rule: string, path: string[], message: string }>}
 */
export function checkKnowledgePolicy(fm, { now } = {}) {
  const issues = [];
  if (!fm || typeof fm !== 'object') return issues;
  if (isDate(fm.last_checked) && fm.last_checked > latestVerifiedIso(now)) {
    addMerged(issues, 'DATA-SEVERITY-POLICY', ['last_checked'], `last_checked ${fm.last_checked} is in the future`);
  }
  for (const f of futureRetrieved(fm.sources, now)) addMerged(issues, 'DATA-SEVERITY-POLICY', f.path, f.message);
  return issues;
}

/**
 * File-level policy on a (raw) meta envelope: primary needs a P source, no future last_verified,
 * and in the compliance domain no `engine` confidence and only `url` sources with `retrieved`. A
 * compliance file's header facts (a state profile's regulator, an MLS profile's display values, a term
 * list's categories) carry no sources of their own: the `meta` provenance covers them, so it must be
 * as checkable as a compliance rule's.
 */
export function checkMetaPolicy(meta, { now } = {}) {
  const issues = [];
  if (!meta || typeof meta !== 'object') return issues;
  if (meta.domain === 'compliance' && meta.confidence === 'engine') {
    issues.push({ rule: 'DATA-CONFIDENCE-INVALID', path: ['confidence'], message: 'confidence engine is not allowed in the compliance domain' });
  }
  if (meta.domain === 'compliance' && validSources(meta.sources)) {
    meta.sources.forEach((s, i) => {
      if (!s.url || !s.retrieved) {
        addMerged(issues, 'DATA-SOURCES-MISSING', ['sources', String(i)], `Compliance source ${i} needs a url and a retrieved date: the meta provenance covers the file's header facts (a ref may be added, not substituted)`);
      }
    });
  }
  if (meta.confidence === 'primary' && validSources(meta.sources) && !meta.sources.some((s) => s.evidence_label === 'P')) {
    addMerged(issues, 'DATA-SEVERITY-POLICY', ['sources'], 'confidence primary needs at least one P (primary) source');
  }
  if (isDate(meta.last_verified) && meta.last_verified > latestVerifiedIso(now)) {
    addMerged(issues, 'DATA-SEVERITY-POLICY', ['last_verified'], `last_verified ${meta.last_verified} is in the future`);
  }
  for (const f of futureRetrieved(meta.sources, now)) addMerged(issues, 'DATA-SEVERITY-POLICY', f.path, f.message);
  return issues;
}
