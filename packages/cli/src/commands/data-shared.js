// Shared plumbing for `data validate` and `data stale`.
import fs from 'node:fs';
import path from 'node:path';
import { engineRoot as findEngineRoot } from '../util/paths.js';
import { EngineError, UsageError } from '../util/errors.js';
import { now as clockNow } from '../util/clock.js';
import { loadCoreRules, loadData, defaultDataPaths, discover } from '../data/load-data.js';
import { checkFormat } from '../reporters/emit.js';

/**
 * Resolve inputs common to the data commands.
 * @returns {{ root: string, now: Date, paths: string[], display: string, isDefault: boolean, meta: any }}
 */
export function prepareDataRun({ positionals, values, env, cwd }) {
  checkFormat(values.format);
  const root = findEngineRoot(env);
  const now = clockNow(env);
  const isDefault = positionals.length === 0;
  const paths = isDefault ? defaultDataPaths(root) : positionals.map((p) => path.resolve(cwd, p));
  for (const [i, p] of paths.entries()) {
    if (!fs.existsSync(p)) throw new EngineError(`path not found: ${isDefault ? p : positionals[i]}`);
  }
  const meta = loadCoreRules(root, { now });
  // J1-20: an explicit path that holds nothing to validate is an error, never a clean pass.
  for (const [i, p] of paths.entries()) {
    if (!isDefault && discover([p], { engineRoot: root }).length === 0) {
      throw new EngineError(`no data or knowledge files under ${positionals[i]} (expected .yaml, .yml or .md files)`);
    }
  }
  const display = isDefault ? 'data, knowledge (engine defaults)' : positionals.join(', ');
  return { root, now, paths, display, isDefault, meta };
}

/** Load the data set for the given run. */
export function loadForRun(run, { cwd, plugins } = {}) {
  return loadData(run.paths, {
    engineRoot: run.root,
    cwd,
    now: run.now,
    meta: run.meta,
    referenceRules: run.meta,
    crossCheck: run.isDefault && plugins ? { plugins } : undefined,
  });
}

/** Parse --days. */
export function parseDays(v) {
  if (v === undefined) return undefined;
  if (!/^\d+$/.test(v)) throw new UsageError(`--days must be a whole number of days (got "${v}")`);
  return Number(v);
}
