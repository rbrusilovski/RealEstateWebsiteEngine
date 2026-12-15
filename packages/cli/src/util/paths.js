import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EngineError } from './errors.js';

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

/** True when `dir` looks like the engine root (has .claude-plugin/plugin.json). */
export function isEngineRoot(dir) {
  return fs.existsSync(path.join(dir, '.claude-plugin', 'plugin.json'));
}

/**
 * Engine root: RE_ENGINE_ROOT when set (tests), else derived from this file's location.
 * @param {Record<string, string|undefined>} [env]
 */
export function engineRoot(env = process.env) {
  const root = env.RE_ENGINE_ROOT ? path.resolve(env.RE_ENGINE_ROOT) : DEFAULT_ROOT;
  if (!isEngineRoot(root)) {
    throw new EngineError(`Engine root ${root} has no .claude-plugin/plugin.json`);
  }
  return root;
}

/** True when `target` is `root` or inside it (both resolved; no realpath). */
export function isWithin(root, target) {
  const rel = path.relative(path.resolve(root), path.resolve(target));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/** POSIX-style relative path from root to target. */
export function toPosixRel(root, target) {
  return path.relative(root, target).split(path.sep).join('/');
}

/** Resolve a user-supplied path against cwd. */
export function resolveFrom(cwd, p) {
  return path.resolve(cwd, p);
}
