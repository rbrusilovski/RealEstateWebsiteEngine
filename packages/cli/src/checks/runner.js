// Check runner (plan 6.4 algorithm; C2, C12, K8).
import path from 'node:path';
import { ENGINE_VERSION } from '@website-engine/schema';
import { loadEngineData, deepFreeze } from '../data/load-data.js';
import { engineStale } from '../data/stale.js';
import { loadDist } from '../dist/load-dist.js';
import { findingSink, loadSite } from '../site/load-site.js';
import { docsNamingMlsProfile, reportUnknownMlsProfiles } from '../site/mls-profile.js';
import { loadSuppressions, applySuppressions } from '../suppressions/apply.js';
import { applyAcknowledgments } from '../acknowledgments/apply.js';
import { makeFinding, finalizeFindings } from '../model/finding.js';
import { cappedAdder, OVERFLOW_KEY } from '../model/cap.js';
import { buildReport } from '../model/report.js';
import { EngineError } from '../util/errors.js';
import { CheckRegistry } from './registry.js';
import { appliesTo, producerProblem, staleDeferredMessage, needsConfirmation, confirmReason } from '../rules/registry.js';
import { getBrowser as defaultGetBrowser } from './browser-provider.js';
import { defaultPlugins } from './index.js';
import { stateSupport } from './compliance/state-support.js';

/** Select plugins by --only (ids or tags), release mode and command. */
export function selectPlugins(plugins, { only = [], release = false, command = 'check' }) {
  let list = plugins.filter((p) => (p.commands ?? ['check']).includes(command));
  if (only.length > 0) {
    list = list.filter((p) => only.includes(p.id) || p.tags.some((t) => only.includes(t)));
    if (list.length === 0) throw new EngineError(`--only ${only.join(',')} matches no check plugin`);
  }
  if (!release) list = list.filter((p) => !p.releaseOnly);
  return list;
}

/**
 * The run's scope for `applies_to` (Phase 2 Step 2.2): the loaded site's segment and license states
 * (`content/site/site.yaml`, authoritative after scaffolding), else the intake's in `intake validate`.
 * A site whose site.yaml did not validate, or a run with neither a site nor an intake, has an empty
 * scope, and every rule is then in scope (Phase 1 behaviour).
 * @param {{ site?: any, intake?: any }} inputs
 * @returns {Readonly<{ segment?: string, states?: string[] }>}
 */
export function runScope(inputs = {}) {
  const pick = (segment, states) => Object.freeze({
    ...(typeof segment === 'string' ? { segment } : {}),
    ...(Array.isArray(states) ? { states: Object.freeze([...states]) } : {}),
  });
  if (inputs.site) {
    const c = inputs.site.config;
    return c ? pick(c.segment, c.identity?.license_states) : pick();
  }
  if (inputs.intake?.data) return pick(inputs.intake.data.segment, inputs.intake.data.license_states);
  return pick();
}

const describeScope = (scope) => {
  const parts = [];
  if (scope.segment !== undefined) parts.push(`segment ${scope.segment}`);
  if (scope.states !== undefined) parts.push(`license states ${scope.states.join(', ') || '(none)'}`);
  return parts.join(', ');
};

/**
 * Run plugins over the given inputs and collect findings (no suppressions or acknowledgments).
 * @param {{ plugins: any[], rules: any, data: any, engine: object, inputs: { dist?: any, site?: any, intake?: any },
 *   options: { release: boolean, only: string[], now: Date, browser: boolean, command: string }, getBrowser?: Function }} p
 */
export async function runPlugins({ plugins, rules, data, engine, inputs, options, getBrowser = defaultGetBrowser }) {
  const findings = [];
  const checks = [];
  const errors = [];
  const runnerFinding = (ruleId, f) => findings.push(makeFinding(rules.get(ruleId), { ...f, location: { root: 'engine', ...f.location } }));
  const rulesToConfirm = new Map();
  const scope = runScope(inputs);
  const inScope = (ruleId) => {
    const r = rules.get(ruleId);
    return r ? appliesTo(r, scope) : false;
  };

  for (const plugin of plugins) {
    const started = process.hrtime.bigint();
    const entry = { id: plugin.id, title: plugin.title, status: 'ran', reason: null, findings: 0, duration_ms: 0 };
    checks.push(entry);
    const missing = plugin.inputs.filter((i) => !inputs[i]);
    if (missing.length > 0) {
      entry.status = 'skipped';
      entry.reason = `needs ${missing.map((m) => (m === 'site' ? '--site' : m)).join(', ')}`;
      runnerFinding('CHECK-SKIPPED', { message: `${plugin.id} skipped: ${entry.reason}`, key: plugin.id });
      continue;
    }
    const ctx = {
      options: { release: options.release, only: options.only, now: options.now, command: options.command },
      dist: inputs.dist ?? null,
      site: inputs.site ?? null,
      intake: inputs.intake ?? null,
      rules,
      data,
      engine,
      scope,
      browser: undefined,
      report: null,
      applies: inScope,
    };
    if (plugin.needsBrowser) {
      if (!options.browser) {
        entry.status = 'skipped';
        entry.reason = '--no-browser';
        runnerFinding('BROWSER-SKIPPED', { message: `${plugin.id} needs a browser and --no-browser was given; it did not run`, key: plugin.id });
        continue;
      }
      const b = await getBrowser();
      if (!b.available) {
        entry.status = 'skipped';
        entry.reason = `browser unavailable: ${b.reason}`;
        runnerFinding('BROWSER-UNAVAILABLE', { message: `${plugin.id} needs a browser: ${b.reason}`, key: plugin.id });
        errors.push({ code: 'BROWSER-UNAVAILABLE', message: `${plugin.id}: ${b.reason}` });
        continue;
      }
      ctx.browser = b.browser;
    }
    const own = [];
    let crash = null;
    // J2-11, J3-1: at most 100 findings of one rule per file and page, then one overflow finding (before suppressions).
    const add = cappedAdder(own, (ruleId, location, message) => makeFinding(rules.get(ruleId), { message, location, key: OVERFLOW_KEY, check: plugin.id }));
    ctx.report = (ruleId, f) => {
      if (!plugin.rules.includes(ruleId)) {
        crash ??= `reported undeclared rule ${ruleId}`;
        return;
      }
      // Step 2.2: a finding for a rule outside the run's scope is a plugin bug, never dropped silently;
      // plugins test ctx.applies(ruleId) first.
      if (!inScope(ruleId)) {
        crash ??= `reported rule ${ruleId}, which does not apply to this run (${describeScope(scope)}); check ctx.applies() first`;
        return;
      }
      const root = f.location?.root ?? (plugin.inputs.includes('dist') ? 'dist' : 'site');
      const location = { ...f.location, root };
      add(ruleId, location, () => makeFinding(rules.get(ruleId), { ...f, location, check: plugin.id }));
    };
    Object.freeze(ctx);
    try {
      await plugin.run(ctx);
    } catch (e) {
      crash = `threw ${e?.name ?? 'Error'}: ${e?.message ?? e}`;
    }
    entry.duration_ms = Number((process.hrtime.bigint() - started) / 1000000n);
    if (crash) {
      entry.status = 'crashed';
      entry.reason = crash;
      runnerFinding('CHECK-CRASHED', { message: `${plugin.id} ${crash}`, key: plugin.id });
      errors.push({ code: 'CHECK-CRASHED', message: `${plugin.id} ${crash}` });
    }
    entry.findings = own.length;
    for (const f of own) findings.push(f);
    // Step 6.1: only rules that apply to the run's scope (an empty scope keeps every rule).
    for (const id of plugin.rules) {
      const r = rules.get(id);
      if (needsConfirmation(r) && inScope(id)) rulesToConfirm.set(id, confirmEntry(r));
    }
  }
  return { findings, checks, errors, rulesToConfirm: sortById([...rulesToConfirm.values()]) };
}

const sortById = (list) => list.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/**
 * One `rules_to_confirm` entry, with its `reason` (Step 6.1: on every entry).
 * @param {any} r effective rule
 */
export function confirmEntry(r) {
  return {
    id: r.id, description: r.description, confidence: r.confidence, verify_note: r.verify_note ?? null,
    sources: (r.sources ?? []).map((s) => ({ title: s.title, ...(s.url ? { url: s.url } : {}), ...(s.ref ? { ref: s.ref } : {}), evidence_label: s.evidence_label })),
    reason: confirmReason(r),
  };
}

/**
 * "Rules to confirm" of a `check --site` run (Step 6.1, from the data, not from which plugins ran): every
 * rule of the registry that applies to the site's scope (`appliesTo`: license states, segment) and is
 * unverified, secondary, checklist-only or later-phase (Step 2.4), sorted by id.
 * @param {any} rules rule registry
 * @param {{ segment?: string, states?: string[] }} scope
 */
export function rulesToConfirmFor(rules, scope) {
  const out = [];
  for (const r of rules.all()) if (needsConfirmation(r) && appliesTo(r, scope)) out.push(confirmEntry(r));
  return sortById(out);
}

/** Step 6.1: whether any listed rule to confirm is a compliance-domain rule (the report then carries the broker-review line). */
export function listsComplianceRule(entries, rules) {
  return (entries ?? []).some((e) => rules?.get(e.id)?.domain === 'compliance');
}

/**
 * Producer cross-check (J1-3, same rule as `data validate`): every rule's `check` must be an engine
 * producer or a registered plugin id, otherwise the rule would never be evaluated; a later-phase
 * (`deferred`) rule's producer must not be registered yet (Step 2.4). Throws EngineError.
 */
export function checkProducers(rules, registry) {
  const ids = new Set(registry.all().map((p) => p.id));
  for (const r of rules.all()) {
    const problem = producerProblem(r, ids);
    if (problem === 'unregistered') {
      throw new EngineError(`rule ${r.id} has check "${r.check}", which is neither an engine producer nor a registered check plugin; run re-engine data validate`);
    }
    // Step 2.4: a later-phase rule whose producer is registered now is stale.
    if (problem === 'stale-deferred') throw new EngineError(`${staleDeferredMessage(r)}; run re-engine data validate`);
  }
}

/**
 * Load engine data and register plugins (exit 2 on invalid data, invalid plugins or a rule without
 * a producer).
 * @returns {{ data: any, rules: any, registry: CheckRegistry, engine: object }}
 */
export function prepareEngine({ engineRoot, now, plugins = defaultPlugins }) {
  const data = deepFreeze(loadEngineData(engineRoot, { now }));
  const registry = new CheckRegistry(data.rules);
  for (const p of plugins) registry.register(p);
  checkProducers(data.rules, registry);
  const engine = Object.freeze({ root: engineRoot, version: ENGINE_VERSION, dataVersions: data.versions, stale: engineStale(data, { now }) });
  return { data, rules: data.rules, registry, engine };
}

/**
 * The `check` run (plan 6.4 steps 1-8). Returns the report.
 * @param {{ engineRoot: string, now: Date, dist: string, site?: string|null, only?: string[], release?: boolean,
 *   browser?: boolean }} opts
 * @param {{ plugins?: any[], getBrowser?: Function }} [deps]
 */
export async function runChecks(opts, deps = {}) {
  return (await runCheckRun(opts, deps)).report;
}

/**
 * The `check` run with what a broker checklist needs (Step 6.1): the report, the rule registry, the loaded
 * site model (null without a site), the run's scope and the supported states with the federal-only
 * profile's operator warning (`stateSupport`, review round 1 C2).
 * @returns {Promise<{ report: any, rules: any, site: any, scope: Readonly<{ segment?: string, states?: string[] }>,
 *   support: { supported: string[], warning: string, profile: string|null } }>}
 */
export async function runCheckRun(opts, { plugins = defaultPlugins, getBrowser } = {}) {
  const { engineRoot, now, release = false, only = [], browser = true } = opts;
  const { data, rules, registry, engine } = prepareEngine({ engineRoot, now, plugins });

  const findings = [];
  const { dist, skipped } = loadDist(opts.dist);
  if (dist.pages.length === 0) {
    findings.push(makeFinding(rules.get('DIST-EMPTY'), { message: 'No .html files under the dist directory', location: { root: 'dist' } }));
  }
  for (const s of skipped) {
    findings.push(makeFinding(rules.get('DIST-SKIPPED-FILE'), { message: `Skipped ${s.file}: ${s.reason}`, location: { root: 'dist', file: s.file } }));
  }

  let site = null;
  let supp = null;
  if (opts.site) {
    site = loadSite(opts.site, { rules, docs: true });
    for (const f of site.issues) findings.push(f);
    // Step 2.5: an mls.profile in site.yaml (or the site's intake.yaml) must be a loaded mls-profile id.
    const mls = findingSink(rules, 'site');
    reportUnknownMlsProfiles(mls.add, docsNamingMlsProfile([site.entries.get('site')[0], site.intakeDoc]), data);
    for (const f of mls.findings) findings.push(f);
    supp = loadSuppressions(site.suppressionsFile, { realRoot: site.realRoot });
  }

  const selected = selectPlugins(registry.all(), { only, release, command: 'check' });
  const run = await runPlugins({
    plugins: selected, rules, data, engine,
    inputs: { dist, site },
    options: { release, only, now, browser, command: 'check' },
    getBrowser,
  });
  for (const f of run.findings) findings.push(f);

  // Step 6.1: with --site, "Rules to confirm" comes from the data: every unverified, secondary,
  // checklist-only and later-phase rule that applies to the site's states and segment, whether or not its
  // plugin ran (without --site, the in-scope rules of the plugins that ran, as in Phase 1).
  const scope = runScope({ site });
  const rulesToConfirm = site ? rulesToConfirmFor(rules, scope) : run.rulesToConfirm;

  if (site) {
    // J1-10: final ids (sort + duplicate suffixes) before matching, so `RULE#h-2` can be targeted and
    // `RULE#h` matches only the first of the duplicates.
    // J2-11: never spread a finding list into a call (a large list overflows the stack).
    const final = finalizeFindings(findings);
    findings.length = 0;
    for (const f of final) findings.push(f);
    const makeSiteFinding = (ruleId, f) => makeFinding(rules.get(ruleId), { ...f, location: { root: 'site', ...f.location } });
    for (const f of applyAcknowledgments(final, { entry: site.entries.get('site')[0], rules, makeSiteFinding })) findings.push(f);
    for (const f of applySuppressions(final, supp, { rules, brief: site.briefDoc?.raw ?? null, now, makeSiteFinding })) findings.push(f);
  }

  const report = buildReport({
    kind: 'check',
    now,
    inputs: { dist: path.resolve(opts.dist), site: opts.site ? path.resolve(opts.site) : null, files: [] },
    options: { release, only, browser, days: null },
    checks: run.checks,
    findings,
    rulesToConfirm,
    dataVersions: data.versions,
    errors: run.errors,
    rules,
    compliance: listsComplianceRule(rulesToConfirm, rules),
  });
  return { report, rules, site, scope, support: stateSupport(data) };
}

/**
 * Run plugins registered for a validate command (C12). No suppressions; the caller applies acknowledgments
 * (Phase 2 Step 3.3). `rules` is the full rule registry when engine data was loaded, else null.
 * @returns {Promise<{ findings: any[], checks: any[], errors: any[], rulesToConfirm: any[], rules: any }>}
 */
export async function runValidatePlugins({ engineRoot, now, command, inputs, plugins = defaultPlugins, getBrowser }) {
  const empty = { findings: [], checks: [], errors: [], rulesToConfirm: [], rules: null };
  // Engine data is only loaded when some plugin is registered for this command.
  if (!plugins.some((p) => (p.commands ?? ['check']).includes(command))) return empty;
  const { data, rules, registry, engine } = prepareEngine({ engineRoot, now, plugins });
  const selected = selectPlugins(registry.all(), { command, release: false })
    .filter((p) => p.inputs.every((i) => inputs[i]));
  if (selected.length === 0) return { ...empty, rules };
  const run = await runPlugins({ plugins: selected, rules, data, engine, inputs, options: { release: false, only: [], now, browser: true, command }, getBrowser });
  return { ...run, rules };
}
