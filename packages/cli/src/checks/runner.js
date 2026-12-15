// Check runner (plan 6.4 algorithm; C2, C12, K8).
import path from 'node:path';
import { ENGINE_VERSION } from '@website-engine/schema';
import { loadEngineData, deepFreeze } from '../data/load-data.js';
import { engineStale } from '../data/stale.js';
import { loadDist } from '../dist/load-dist.js';
import { loadSite } from '../site/load-site.js';
import { loadSuppressions, applySuppressions } from '../suppressions/apply.js';
import { applyAcknowledgments } from '../acknowledgments/apply.js';
import { makeFinding, finalizeFindings } from '../model/finding.js';
import { buildReport } from '../model/report.js';
import { EngineError } from '../util/errors.js';
import { CheckRegistry } from './registry.js';
import { ENGINE_PRODUCERS } from '../rules/registry.js';
import { getBrowser as defaultGetBrowser } from './browser-provider.js';
import { defaultPlugins } from './index.js';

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
      browser: undefined,
      report: null,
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
    ctx.report = (ruleId, f) => {
      if (!plugin.rules.includes(ruleId)) {
        crash ??= `reported undeclared rule ${ruleId}`;
        return;
      }
      const root = f.location?.root ?? (plugin.inputs.includes('dist') ? 'dist' : 'site');
      own.push(makeFinding(rules.get(ruleId), { ...f, location: { ...f.location, root }, check: plugin.id }));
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
    findings.push(...own);
    for (const id of plugin.rules) {
      const r = rules.get(id);
      if (r.confidence === 'unverified' || r.confidence === 'secondary') {
        rulesToConfirm.set(id, {
          id, description: r.description, confidence: r.confidence, verify_note: r.verify_note ?? null,
          sources: (r.sources ?? []).map((s) => ({ title: s.title, ...(s.url ? { url: s.url } : {}), ...(s.ref ? { ref: s.ref } : {}), evidence_label: s.evidence_label })),
        });
      }
    }
  }
  return { findings, checks, errors, rulesToConfirm: [...rulesToConfirm.values()].sort((a, b) => (a.id < b.id ? -1 : 1)) };
}

/**
 * Producer cross-check (J1-3, same rule as `data validate`): every rule's `check` must be an engine
 * producer or a registered plugin id, otherwise the rule would never be evaluated. Throws EngineError.
 */
export function checkProducers(rules, registry) {
  const ids = new Set(registry.all().map((p) => p.id));
  for (const r of rules.all()) {
    if (ENGINE_PRODUCERS.includes(r.check) || ids.has(r.check)) continue;
    throw new EngineError(`rule ${r.id} has check "${r.check}", which is neither an engine producer nor a registered check plugin; run re-engine data validate`);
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
export async function runChecks(opts, { plugins = defaultPlugins, getBrowser } = {}) {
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
    findings.push(...site.issues);
    supp = loadSuppressions(site.suppressionsFile, { realRoot: site.realRoot });
  }

  const selected = selectPlugins(registry.all(), { only, release, command: 'check' });
  const run = await runPlugins({
    plugins: selected, rules, data, engine,
    inputs: { dist, site },
    options: { release, only, now, browser, command: 'check' },
    getBrowser,
  });
  findings.push(...run.findings);

  if (site) {
    // J1-10: final ids (sort + duplicate suffixes) before matching, so `RULE#h-2` can be targeted and
    // `RULE#h` matches only the first of the duplicates.
    const final = finalizeFindings(findings);
    findings.length = 0;
    findings.push(...final);
    const makeSiteFinding = (ruleId, f) => makeFinding(rules.get(ruleId), { ...f, location: { root: 'site', ...f.location } });
    findings.push(...applyAcknowledgments(final, { entry: site.entries.get('site')[0], rules, makeSiteFinding }));
    findings.push(...applySuppressions(final, supp, { rules, brief: site.briefDoc?.raw ?? null, now, makeSiteFinding }));
  }

  return buildReport({
    kind: 'check',
    now,
    inputs: { dist: path.resolve(opts.dist), site: opts.site ? path.resolve(opts.site) : null, files: [] },
    options: { release, only, browser, days: null },
    checks: run.checks,
    findings,
    rulesToConfirm: run.rulesToConfirm,
    dataVersions: data.versions,
    errors: run.errors,
  });
}

/**
 * Run plugins registered for a validate command (C12). No suppressions or acknowledgments.
 * @returns {Promise<{ findings: any[], checks: any[], errors: any[], rulesToConfirm: any[] }>}
 */
export async function runValidatePlugins({ engineRoot, now, command, inputs, plugins = defaultPlugins, getBrowser }) {
  const empty = { findings: [], checks: [], errors: [], rulesToConfirm: [] };
  // Engine data is only loaded when some plugin is registered for this command.
  if (!plugins.some((p) => (p.commands ?? ['check']).includes(command))) return empty;
  const { data, rules, registry, engine } = prepareEngine({ engineRoot, now, plugins });
  const selected = selectPlugins(registry.all(), { command, release: false })
    .filter((p) => p.inputs.every((i) => inputs[i]));
  if (selected.length === 0) return empty;
  return runPlugins({ plugins: selected, rules, data, engine, inputs, options: { release: false, only: [], now, browser: true, command }, getBrowser });
}
