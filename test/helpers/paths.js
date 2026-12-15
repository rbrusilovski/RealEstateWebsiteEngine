import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const NO_NETWORK = path.join(REPO_ROOT, 'test', 'setup', 'no-network.js');
export const CLI_BIN = path.join(REPO_ROOT, 'packages', 'cli', 'bin', 're-engine.js');
export const FIXTURES = path.join(REPO_ROOT, 'test', 'fixtures');
export const fixture = (...p) => path.join(FIXTURES, ...p);
