// Programmatic API (Phase 2 A8): one function per report-producing command, returning the report object
// and exit code. The CLI commands (`src/commands/*.js`) parse argv, call these and render; the MCP server
// (`packages/mcp`) calls them as `@website-engine/cli/api`. Nothing here prints, and only
// `writeReportFiles` and `writeBrokerChecklist` write files, into the directory their caller names
// (roadmap §1.8 write rule), through the no-follow helper in `io/write-file.js` (C13). The compliance lookups (Step 6.5: `requirementsFor`, `checkTeamName`,
// `lintFairHousing`, `ruleInfo`) read the engine's own data only and return plain answer objects.
import fs from 'node:fs';
import path from 'node:path';
import { engineRoot as findEngineRoot, toPosixRel } from './util/paths.js';
import { UsageError, EngineError } from './util/errors.js';
import { now as clockNow } from './util/clock.js';
import { loadCoreRules, loadData, loadEngineData, defaultDataPaths, discover } from './data/load-data.js';
import { staleItems, DEFAULT_STALE_DAYS } from './data/stale.js';
import { buildReport } from './model/report.js';
import { makeFinding, finalizeFindings } from './model/finding.js';
import { applyAcknowledgments, INTAKE_ACK_PATH, SITE_ACK_PATH } from './acknowledgments/apply.js';
import { findingSink, loadSite, loadSiteDoc, reportIssues } from './site/load-site.js';
import { documentTodos } from './site/todo.js';
import { docsNamingMlsProfile, reportUnknownMlsProfiles } from './site/mls-profile.js';
import { toPointer } from './util/pointer.js';
import { runCheckRun, runValidatePlugins, listsComplianceRule } from './checks/runner.js';
import { defaultPlugins } from './checks/index.js';
import { emitReport } from './reporters/emit.js';
import { writeFileNoFollow } from './io/write-file.js';
import { renderBrokerChecklist, BROKER_CHECKLIST_FILE } from './reporters/broker-checklist.js';
import { BROKER_REVIEW_LINE } from './model/report.js';
import { appliesTo, needsConfirmation, confirmReason } from './rules/registry.js';
import { checkTeamName as teamNameVerdict } from './checks/compliance/team-name.js';
import { lintFairHousing as fairHousingFlags } from './checks/compliance/fair-housing.js';
import { rulePagesInclude, PAGE_KIND_VALUES } from './checks/compliance/markup.js';
import { stateSupport } from './checks/compliance/state-support.js';
import { STATE_CODES, SEGMENTS } from '@website-engine/schema';

export { UsageError, EngineError } from './util/errors.js';
export { DEFAULT_STALE_DAYS } from './data/stale.js';

/**
 * Options every API function accepts.
 * @typedef {object} CommonOptions
 * @property {string} [engineRoot] absolute engine root (default: `RE_ENGINE_ROOT` from `env`, else the repo)
 * @property {Date} [now] the clock (default: `RE_ENGINE_NOW` from `env`, else the current time)
 * @property {Record<string, string|undefined>} [env] environment read for the defaults (default `process.env`)
 * @property {string} [cwd] absolute directory that finding file paths are shown relative to (default `process.cwd()`)
 * @property {any[]} [plugins] check plugins (default: the registered ones; tests replace them)
 * @property {Function} [getBrowser] browser provider (tests)
 */

/** @typedef {{ report: any, exitCode: 0|1|2 }} ApiResult */

const result = (report) => ({ report, exitCode: report.result.exit_code });

/** Engine root from the option (validated like RE_ENGINE_ROOT) or the environment. */
function resolveRoot(opts) {
  if (opts.engineRoot !== undefined) {
    requireAbsolute(opts.engineRoot, 'engineRoot');
    return findEngineRoot({ RE_ENGINE_ROOT: opts.engineRoot });
  }
  return findEngineRoot(opts.env ?? process.env);
}

/** The clock from the option or the environment. */
function resolveNow(opts) {
  if (opts.now !== undefined) {
    if (!(opts.now instanceof Date) || Number.isNaN(opts.now.getTime())) throw new UsageError('now must be a valid Date');
    return opts.now;
  }
  return clockNow(opts.env ?? process.env);
}

function resolveCwd(opts) {
  if (opts.cwd === undefined) return process.cwd();
  requireAbsolute(opts.cwd, 'cwd');
  return opts.cwd;
}

/** API paths are absolute: a front end resolves the user's path against its own working directory. */
function requireAbsolute(p, what) {
  if (typeof p !== 'string' || p === '') throw new UsageError(`${what} must be a non-empty path`);
  if (!path.isAbsolute(p)) throw new UsageError(`${what} must be an absolute path, got "${p}"`);
  return p;
}

/** Fail with an EngineError (exit 2) naming `label` when `abs` is missing or of the wrong kind. */
function requirePath(abs, label, what = 'file', kind = 'file') {
  if (!fs.existsSync(abs)) throw new EngineError(`${what} not found: ${label}`);
  // J1-19: the expected kind is checked here, so the error names the path instead of failing later.
  const st = fs.statSync(abs);
  if (kind === 'file' && !st.isFile()) throw new EngineError(`${what} is ${st.isDirectory() ? 'a directory' : 'not a regular file'}, expected a file: ${label}`);
  if (kind === 'directory' && !st.isDirectory()) throw new EngineError(`${what} is not a directory: ${label}`);
  return abs;
}

/** Report CONTENT-TODO-DRAFT (warn) for every TODO in a loaded document. */
function reportTodoDrafts(add, doc) {
  for (const t of documentTodos(doc)) {
    add('CONTENT-TODO-DRAFT', {
      message: t.inBody ? `TODO in the Markdown body: ${t.value}` : `${t.path.join('.')}: ${t.value}`,
      location: { file: doc.file, line: t.line, column: t.column, field: t.inBody ? null : toPointer(t.path) },
      key: t.inBody ? t.key : undefined, // J1-21: line-independent
    });
  }
}

/**
 * Step 2.5: MLS-PROFILE-UNKNOWN for documents naming an `mls.profile` that is not loaded engine data.
 * Engine data is loaded only when some document names a profile (an absent profile means
 * `strict-default`), so validate runs without one behave as in Phase 1; invalid engine data exits 2.
 */
function checkMlsProfiles(add, docs, run) {
  const naming = docsNamingMlsProfile(docs);
  if (naming.length === 0) return;
  reportUnknownMlsProfiles(add, naming, loadEngineData(run.root, { now: run.now, cwd: run.cwd }));
}

// ---------------------------------------------------------------------------------------------------------
// Data commands

/** Resolve inputs common to the data commands (order of checks as in Phase 1). */
function prepareDataRun(opts) {
  const root = resolveRoot(opts);
  const now = resolveNow(opts);
  const cwd = resolveCwd(opts);
  const given = opts.paths ?? [];
  if (!Array.isArray(given)) throw new UsageError('paths must be an array of absolute paths');
  for (const p of given) requireAbsolute(p, 'path');
  const labels = opts.labels ?? given;
  const isDefault = given.length === 0;
  const paths = isDefault ? defaultDataPaths(root) : given.slice();
  for (const [i, p] of paths.entries()) {
    if (!fs.existsSync(p)) throw new EngineError(`path not found: ${isDefault ? p : labels[i]}`);
  }
  const meta = loadCoreRules(root);
  // J1-20: an explicit path that holds nothing to validate is an error, never a clean pass.
  for (const [i, p] of paths.entries()) {
    if (!isDefault && discover([p], { engineRoot: root }).length === 0) {
      throw new EngineError(`no data or knowledge files under ${labels[i]} (expected .yaml, .yml or .md files)`);
    }
  }
  return { root, now, cwd, paths, isDefault, meta };
}

function loadForRun(run, { plugins } = {}) {
  return loadData(run.paths, {
    engineRoot: run.root,
    cwd: run.cwd,
    now: run.now,
    meta: run.meta,
    referenceRules: run.meta,
    crossCheck: run.isDefault && plugins ? { plugins } : undefined,
  });
}

/**
 * `re-engine data validate`: validate engine data files and knowledge notes. With no `paths`, the engine's
 * `data/` and `knowledge/` are validated and rule producers are cross-checked against the plugins.
 * @param {CommonOptions & { paths?: string[], labels?: string[] }} [opts] `labels` name the paths in errors
 * @returns {Promise<ApiResult>}
 */
export async function dataValidate(opts = {}) {
  const run = prepareDataRun(opts);
  const plugins = opts.plugins ?? defaultPlugins;
  const ds = loadForRun(run, { plugins: plugins.map((p) => ({ id: p.id, rules: p.rules })) });
  return result(buildReport({
    kind: 'data-validate', now: run.now, inputs: { files: run.paths }, options: {},
    findings: ds.issues, dataVersions: ds.versions, rules: run.meta,
  }));
}

/**
 * `re-engine data stale`: rules, data files and knowledge notes not verified within `days` days.
 * @param {CommonOptions & { paths?: string[], labels?: string[], days?: number }} [opts]
 * @returns {Promise<ApiResult>}
 */
export async function dataStale(opts = {}) {
  const days = opts.days ?? DEFAULT_STALE_DAYS;
  if (!Number.isInteger(days) || days < 0) throw new UsageError(`days must be a whole number of days (got "${days}")`);
  const run = prepareDataRun(opts);
  const ds = loadForRun(run);
  // Knowledge notes with a valid date, as loaded (and size-capped) by loadData (CODE-19).
  const { knowledge } = ds;
  const roots = new Map([...ds.files.map((f) => [f.path, f.root]), ...knowledge.map((k) => [k.path, k.root])]);
  const rule = run.meta.get('DATA-STALE');
  const findings = ds.issues.slice();
  for (const it of staleItems(ds, knowledge, { now: run.now, days })) {
    const what = it.kind === 'rule' ? `rule ${it.id}` : it.kind === 'file' ? `data file ${it.id}` : 'knowledge note';
    findings.push(makeFinding(rule, {
      message: `${what} was last verified on ${it.date}, ${it.age} days ago (limit ${days})`,
      location: { root: roots.get(it.path) ?? 'engine', file: it.path, field: it.field },
      evidence: { date: it.date, age_days: it.age, limit_days: days },
      key: it.id ?? it.path,
    }));
  }
  return result(buildReport({
    kind: 'data-stale', now: run.now, inputs: { files: run.paths }, options: { days },
    findings, dataVersions: ds.versions, rules: run.meta,
  }));
}

// ---------------------------------------------------------------------------------------------------------
// Validate commands

/** Resolve engine root, clock and core rules, then the input path. */
function prepareValidate(opts, key, what, kind) {
  const root = resolveRoot(opts);
  const now = resolveNow(opts);
  const cwd = resolveCwd(opts);
  const rules = loadCoreRules(root);
  const abs = requireAbsolute(opts[key], key);
  requirePath(abs, opts.label ?? abs, what, kind);
  return { root, now, cwd, rules, abs };
}

/** `findings` already include the plugins' findings (acknowledgments are applied to both). */
function validateReport({ kind, now, rules, abs, findings, plugins }) {
  return result(buildReport({
    kind, now, inputs: { files: [abs] }, options: {}, findings,
    checks: plugins?.checks, errors: plugins?.errors, rulesToConfirm: plugins?.rulesToConfirm, rules,
    compliance: listsComplianceRule(plugins?.rulesToConfirm, plugins?.rules),
  }));
}

/**
 * Step 3.3: apply a validated document's acknowledgments to the run's confirm findings (final ids first,
 * as in `check`, so `RULE#h-2` can be targeted). `rules` is the full registry the plugins ran with; when
 * no plugin loaded engine data but the document acknowledges something, engine data is loaded here so an
 * acknowledgment of a compliance rule is judged against the real rule.
 * @returns {any[]} the findings, finalized, plus any ACK-UNUSED findings
 */
function acknowledge(findings, { doc, path: ackPath, root, run, rules, reportUnused }) {
  const final = finalizeFindings(findings);
  let acks = doc?.data;
  for (const k of ackPath) acks = acks?.[k];
  if (!Array.isArray(acks) || acks.length === 0) return final;
  const registry = rules ?? loadEngineData(run.root, { now: run.now, cwd: run.cwd }).rules;
  const makeSiteFinding = (ruleId, f) => makeFinding(run.rules.get(ruleId), { ...f, location: { root, ...f.location } });
  const unused = applyAcknowledgments(final, { entry: doc, rules: registry, makeSiteFinding, path: ackPath, reportUnused });
  for (const f of unused) final.push(f);
  return final;
}

/**
 * `re-engine intake validate`: schema blockers and TODO warnings for one intake file, then the plugins
 * registered for `intake-validate` when the intake parsed and validated.
 * @param {CommonOptions & { file: string, label?: string }} opts `label` names the file in errors
 * @returns {Promise<ApiResult>}
 */
export async function intakeValidate(opts = {}) {
  const run = prepareValidate(opts, 'file', 'file', 'file');
  const { findings, add } = findingSink(run.rules, 'input');
  const doc = loadSiteDoc(run.abs, 'intake', toPosixRel(run.cwd, run.abs), { allowSymlink: true });
  if (doc.error) add('INTAKE-SCHEMA', { message: doc.error.message, location: { file: doc.file, line: doc.error.line, column: doc.error.column } });
  reportIssues(add, 'INTAKE-SCHEMA', doc.file, doc.locate, doc.issues);
  if (doc.raw !== undefined) reportTodoDrafts(add, doc);
  checkMlsProfiles(add, [doc], run);
  // C12: plugins registered for intake-validate run when the intake parsed and validated.
  // Step 3.3: `locate` lets a plugin point at a line of the intake.
  const intake = doc.data ? Object.freeze({ file: doc.file, data: doc.data, raw: doc.raw, locate: doc.locate }) : null;
  const extra = await runValidatePlugins({
    engineRoot: run.root, now: run.now, command: 'intake-validate', inputs: { intake },
    plugins: opts.plugins ?? defaultPlugins, getBrowser: opts.getBrowser,
  });
  // Step 3.3: intake.yaml `acknowledgments` mark matching confirm findings (same matcher and ACK-UNUSED as
  // `check`); an intake that did not validate has no acknowledgments to apply.
  const all = acknowledge(findings.concat(extra.findings), {
    doc: doc.data ? doc : null, path: INTAKE_ACK_PATH, root: 'input', run, rules: extra.rules, reportUnused: true,
  });
  return validateReport({ kind: 'intake-validate', ...run, findings: all, plugins: extra });
}

/**
 * `re-engine brief validate`: schema blockers, BRIEF-UNAPPROVED and TODO warnings for one brief.
 * @param {CommonOptions & { file: string, label?: string }} opts
 * @returns {Promise<ApiResult>}
 */
export async function briefValidate(opts = {}) {
  const run = prepareValidate(opts, 'file', 'file', 'file');
  const { findings, add } = findingSink(run.rules, 'input');
  const doc = loadSiteDoc(run.abs, 'brief', toPosixRel(run.cwd, run.abs), { allowSymlink: true });
  if (doc.error) add('BRIEF-SCHEMA', { message: doc.error.message, location: { file: doc.file, line: doc.error.line, column: doc.error.column } });
  reportIssues(add, 'BRIEF-SCHEMA', doc.file, doc.locate, doc.issues);
  const raw = doc.raw;
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.approved_by === undefined) {
    add('BRIEF-UNAPPROVED', { message: 'The brief has no approved_by; it is a draft until the operator or the rubric reviewer approves it', location: { file: doc.file, line: 1 } });
  }
  if (raw !== undefined) reportTodoDrafts(add, doc);
  return validateReport({ kind: 'brief-validate', ...run, findings });
}

/**
 * `re-engine content validate`: schemas, layout, references, images and TODOs of a site directory, then
 * the plugins registered for `content-validate`.
 * @param {CommonOptions & { siteDir: string, label?: string }} opts
 * @returns {Promise<ApiResult>}
 */
export async function contentValidate(opts = {}) {
  const run = prepareValidate(opts, 'siteDir', 'site directory', 'directory');
  const site = loadSite(run.abs, { rules: run.rules });
  const { findings, add } = findingSink(run.rules, 'site');
  for (const list of site.entries.values()) for (const e of list) if (e.raw !== undefined) reportTodoDrafts(add, e);
  checkMlsProfiles(add, site.entries.get('site'), run);
  // C12: plugins registered for content-validate run with the loaded site model.
  const extra = await runValidatePlugins({
    engineRoot: run.root, now: run.now, command: 'content-validate', inputs: { site },
    plugins: opts.plugins ?? defaultPlugins, getBrowser: opts.getBrowser,
  });
  // Step 3.3: site.yaml `compliance.acknowledged` marks matching confirm findings, so a flag the broker
  // acknowledged stops failing `content validate`; ACK-UNUSED is left to `check`, which sees every finding.
  const all = acknowledge(site.issues.concat(findings, extra.findings), {
    doc: site.entries.get('site')?.[0] ?? null, path: SITE_ACK_PATH, root: 'site', run, rules: extra.rules, reportUnused: false,
  });
  return validateReport({ kind: 'content-validate', ...run, findings: all, plugins: extra });
}

// ---------------------------------------------------------------------------------------------------------
// check

/**
 * `re-engine check`: run the check plugins over a built site, optionally with its site directory.
 * With `brokerChecklist` (requires `site`; Step 6.1, A9) the result also carries `brokerChecklist`, the
 * Markdown of `broker-checklist.md`, which `writeBrokerChecklist` writes.
 * @param {CommonOptions & { dist: string, site?: string|null, only?: string[], release?: boolean,
 *   browser?: boolean, brokerChecklist?: boolean, labels?: { dist?: string, site?: string } }} opts
 *   `labels` name the paths in errors
 * @returns {Promise<ApiResult & { brokerChecklist?: string }>}
 */
export async function check(opts = {}) {
  const { release = false, browser = true, brokerChecklist = false } = opts;
  const only = opts.only ?? [];
  if (!Array.isArray(only)) throw new UsageError('only must be an array of plugin ids or tags');
  if (typeof brokerChecklist !== 'boolean') throw new UsageError('brokerChecklist must be true or false');
  if (brokerChecklist && !opts.site) throw new UsageError('--broker-checklist requires --site');
  if (release && !opts.site) throw new UsageError('--release requires --site');
  // J1-1: a release run is the full gate; selecting plugins would skip release gates silently.
  if (release && only.length > 0) throw new UsageError('--release and --only cannot be combined: a release check runs every check plugin');
  const dist = requireAbsolute(opts.dist, 'dist');
  const site = opts.site ? requireAbsolute(opts.site, 'site') : null;
  const labels = opts.labels ?? {};
  if (!fs.existsSync(dist) || !fs.statSync(dist).isDirectory()) throw new EngineError(`dist directory not found: ${labels.dist ?? dist}`);
  if (site && (!fs.existsSync(site) || !fs.statSync(site).isDirectory())) {
    throw new EngineError(`site directory not found: ${labels.site ?? site}`);
  }
  const now = resolveNow(opts);
  const run = await runCheckRun({
    engineRoot: resolveRoot(opts), now, dist, site, only, release, browser,
  }, { plugins: opts.plugins ?? defaultPlugins, getBrowser: opts.getBrowser });
  const res = result(run.report);
  if (brokerChecklist) res.brokerChecklist = renderBrokerChecklist(run);
  return res;
}

// ---------------------------------------------------------------------------------------------------------
// Report files

/**
 * Write `report.md` and `report.json` into `outDir` (created if missing), exactly as the CLI's
 * `--out-dir` does. A directory or file that cannot be written, or a `report.md`/`report.json` that is a
 * symlink, directory or other non-regular file, is an EngineError (exit 2); a link is never followed (C13).
 * @param {any} report a report returned by one of the functions above
 * @param {string} outDir absolute directory
 * @param {{ display?: { target?: string, site?: string|null } }} [opts] names shown in report.md's header
 * @returns {string[]} the absolute paths written
 */
export function writeReportFiles(report, outDir, { display } = {}) {
  requireAbsolute(outDir, 'outDir');
  emitReport(report, { format: 'json', outDir, cwd: outDir, display });
  return [path.join(outDir, 'report.md'), path.join(outDir, 'report.json')];
}

/**
 * Write a broker checklist (`check` with `brokerChecklist`) as `broker-checklist.md` into `outDir`
 * (created if missing), exactly as the CLI's `--broker-checklist` does (Step 6.1, A9). A directory or
 * file that cannot be written, or a `broker-checklist.md` that is a symlink, directory or other non-regular
 * file, is an EngineError (exit 2); a link is never followed (C13).
 * @param {string} text the `brokerChecklist` of a `check` result
 * @param {string} outDir absolute directory
 * @returns {string} the absolute path written
 */
export function writeBrokerChecklist(text, outDir) {
  requireAbsolute(outDir, 'outDir');
  if (typeof text !== 'string') throw new UsageError('the broker checklist text must be a string (check with brokerChecklist: true)');
  try {
    fs.mkdirSync(outDir, { recursive: true });
  } catch (e) {
    throw new EngineError(`--out-dir ${outDir}: cannot create the directory ${outDir} (${e?.code ?? e?.message})`);
  }
  // C13: never write through a symlink (or into a directory) at broker-checklist.md.
  return writeFileNoFollow(path.join(outDir, BROKER_CHECKLIST_FILE), text, { prefix: `--out-dir ${outDir}` });
}

// ---------------------------------------------------------------------------------------------------------
// Compliance lookups (Step 6.5, A8): read-only answers over the same rule registry and the same functions
// the checks use (`compliance.team-name`, `compliance.fair-housing`). They read only the engine's own data
// (no input path), write nothing, and every answer starts with the broker-review line.

/**
 * @typedef {object} RuleSummary
 * @property {string} id
 * @property {string|null} title
 * @property {string} description
 * @property {string} domain
 * @property {string} severity
 * @property {string|null} confidence
 * @property {Array<object>} sources
 * @property {boolean} to_confirm listed under "Rules to confirm" (unverified, secondary, checklist-only or later-phase)
 * @property {string|null} confirm_reason
 */

/** Engine data for a lookup (any invalid engine data is an EngineError, as for `check`). */
function lookupData(opts) {
  const root = resolveRoot(opts);
  return loadEngineData(root, { now: resolveNow(opts), cwd: resolveCwd(opts) });
}

/** One rule as a lookup answer shows it: id, what it requires, severity, confidence, sources and notes. */
function ruleSummary(r) {
  const confirm = needsConfirmation(r);
  return {
    id: r.id,
    title: r.title ?? null,
    description: r.description,
    domain: r.domain,
    category: r.category,
    check: r.check,
    severity: r.severity,
    confidence: r.confidence ?? null,
    applies_to: r.applies_to ?? null,
    sources: r.sources ?? [],
    last_verified: r.last_verified ?? null,
    verify_note: r.verify_note ?? null,
    fix: r.fix ?? null,
    knowledge: r.knowledge ?? [],
    file: r.file,
    to_confirm: confirm,
    confirm_reason: confirm ? confirmReason(r) : null,
  };
}

/** A lookup answer: the broker-review line first, then the answer's own keys and the data versions. */
const answer = (body, ds) => ({ disclaimer: BROKER_REVIEW_LINE, ...body, data_versions: ds.versions });

const isNonEmptyString = (v) => typeof v === 'string' && v.trim() !== '';

/** A two-letter state code (any case) from the US list, upper-cased. */
function stateCode(v, what) {
  if (!isNonEmptyString(v)) throw new UsageError(`${what} must be a two-letter state code`);
  const code = v.trim().toUpperCase();
  if (!STATE_CODES.includes(code)) throw new UsageError(`${what} "${v}" is not a US state code`);
  return code;
}

/**
 * Compliance requirements for a site: every compliance rule that applies to the license states and
 * segment (`appliesTo`, as `check --site` scopes them) and, with `pageKind`, to that kind of page (rules
 * that name no page kind are site-wide and always included). Rules sorted by id.
 * @param {CommonOptions & { states: string[], segment?: string, pageKind?: string }} opts
 */
export async function requirementsFor(opts = {}) {
  const { segment, pageKind } = opts;
  if (!Array.isArray(opts.states) || opts.states.length === 0) throw new UsageError('states must be a non-empty array of two-letter state codes');
  const states = [...new Set(opts.states.map((s, i) => stateCode(s, `states[${i}]`)))];
  if (segment !== undefined && segment !== null && !SEGMENTS.includes(segment)) {
    throw new UsageError(`segment "${segment}" is not one of ${SEGMENTS.join(', ')}`);
  }
  if (pageKind !== undefined && pageKind !== null && !PAGE_KIND_VALUES.includes(pageKind)) {
    throw new UsageError(`pageKind "${pageKind}" is not one of ${PAGE_KIND_VALUES.join(', ')}`);
  }
  const ds = lookupData(opts);
  const scope = { states, ...(segment ? { segment } : {}) };
  const rules = ds.rules.all()
    .filter((r) => r.domain === 'compliance' && appliesTo(r, scope) && (!pageKind || rulePagesInclude(r, pageKind)))
    .sort((a, b) => a.id.localeCompare(b.id));
  const support = stateSupport(ds);
  const unsupported = states.filter((s) => !support.supported.includes(s));
  return answer({
    query: { states, segment: segment ?? null, page_kind: pageKind ?? null },
    state_support: {
      supported: states.filter((s) => support.supported.includes(s)),
      unsupported,
      warning: unsupported.length > 0 ? support.warning : null,
    },
    requirements: rules.map(ruleSummary),
  }, ds);
}

/**
 * Team-name verdict for one state (the `compliance.team-name` check's own function): `ok` true (allowed),
 * false (`problems` say why) or null (no team-name rule for the state: the broker confirms the name).
 * @param {CommonOptions & { state: string, name: string, surnames?: string[] }} opts
 */
export async function checkTeamName(opts = {}) {
  const state = stateCode(opts.state, 'state');
  if (!isNonEmptyString(opts.name)) throw new UsageError('name must be a non-empty team name');
  const surnames = opts.surnames ?? [];
  if (!Array.isArray(surnames) || surnames.some((x) => typeof x !== 'string')) throw new UsageError('surnames must be an array of strings');
  const ds = lookupData(opts);
  const v = teamNameVerdict({ state, name: opts.name, surnames, rules: ds.rules });
  const rule = v.rule ? ds.rules.get(v.rule) : null;
  return answer({
    ...v,
    note: rule ? null : `No team-name rule for ${state}: the engine has no supported profile for this state, so the broker of record confirms the team name (manual review).`,
    rules: rule ? [ruleSummary(rule)] : [],
  }, ds);
}

/**
 * Fair-housing flags in a text (the `compliance.fair-housing` check's own matcher over the term list),
 * each with its rule, reason and alternatives. The term list is not exhaustive: no flag is not a pass.
 * @param {CommonOptions & { text: string }} opts
 */
export async function lintFairHousing(opts = {}) {
  if (typeof opts.text !== 'string') throw new UsageError('text must be a string');
  const ds = lookupData(opts);
  const flags = fairHousingFlags(opts.text, ds).map((f) => {
    const r = ds.rules.get(f.rule);
    return { ...f, severity: r?.severity ?? null, confidence: r?.confidence ?? null };
  });
  const ids = [...new Set(flags.map((f) => f.rule))];
  return answer({
    flags,
    note: 'The fair-housing term list is not exhaustive and is not an approved word list: text with no flag can still state a preference, and each flag is for your broker of record to read in context.',
    rules: ids.map((id) => ds.rules.get(id)).filter(Boolean).map(ruleSummary),
  }, ds);
}

/**
 * One rule's metadata, sources, params and knowledge notes, from the loaded engine data.
 * @param {CommonOptions & { id: string }} opts
 */
export async function ruleInfo(opts = {}) {
  if (!isNonEmptyString(opts.id)) throw new UsageError('id must be a rule id');
  const id = opts.id.trim();
  const ds = lookupData(opts);
  const r = ds.rules.get(id);
  if (!r) throw new UsageError(`unknown rule id "${id}"`);
  return answer({ rule: { ...ruleSummary(r), params: r.params ?? null, deferred: r.deferred ?? null } }, ds);
}
