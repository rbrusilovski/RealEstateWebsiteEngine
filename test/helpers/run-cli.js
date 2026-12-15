import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { CLI_BIN, NO_NETWORK, REPO_ROOT } from './paths.js';

export const DEFAULT_NOW = '2026-12-15T12:00:00.000Z';

/**
 * Run the re-engine CLI in a child process with the no-network hook and a pinned clock.
 * @param {string[]} args
 * @param {{ env?: Record<string,string|undefined>, cwd?: string, input?: string }} [opts]
 * @returns {{ code: number, stdout: string, stderr: string, json: () => any }}
 */
export function runCli(args, opts = {}) {
  const env = { ...process.env, RE_ENGINE_NOW: DEFAULT_NOW, ...opts.env };
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k];
  const hook = `--import=${pathToFileURL(NO_NETWORK).href}`;
  env.NODE_OPTIONS = [env.NODE_OPTIONS, hook].filter(Boolean).join(' ');
  const r = spawnSync(process.execPath, [CLI_BIN, ...args], {
    cwd: opts.cwd ?? REPO_ROOT, env, encoding: 'utf8', input: opts.input, maxBuffer: 32 * 1024 * 1024,
  });
  return {
    code: r.status,
    stdout: r.stdout,
    stderr: r.stderr,
    json() { return JSON.parse(r.stdout); },
  };
}
