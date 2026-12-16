// Phase 2 Step 6.2: every test file and acceptance script that passes `--release` pins the clock, since the
// repo's compliance data (last verified 2026-12-15) makes RELEASE-DATA-STALE fire 90 days later and a
// release result would then depend on the day the suite runs (FOLLOW-UPS, P1-R1-FIT-2).
//
// The audit, per file:
// - A JavaScript test file passes `--release` when it holds the argument literal '--release' (followed by
//   `,` or `]`, so a usage-error regex such as /--release requires --site/ does not count) or a
//   `release: true` option on a line that calls a check (`check(` or `'check', {`); pure option objects
//   (`buildReport`, `selectPlugins`) read no clock and do not count. Such a file must set `RE_ENGINE_NOW`
//   (`RE_ENGINE_NOW:` in an env object or `process.env.RE_ENGINE_NOW =`) or import `runCli`, whose pinned
//   default is `RE_ENGINE_NOW=2026-12-15T12:00:00.000Z`. In addition every in-process `main(...)` call
//   whose arguments hold '--release' passes an `env` option, since `main` otherwise reads `process.env`,
//   where the clock is not pinned.
// - A shell acceptance script passes `--release` when a command line holds the word `--release`; it must
//   `export RE_ENGINE_NOW=` before that line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../helpers/paths.js';

const SKIP_DIRS = new Set(['node_modules', 'fixtures', '.git']);
const SELF = 'test/repo/release-clock.test.js';

/** Every `*.test.js` under the given directories (fixtures and node_modules skipped), repo-relative. */
function testFiles(dirs) {
  const out = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(abs); } else if (e.name.endsWith('.test.js')) out.push(abs);
    }
  };
  for (const d of dirs) walk(path.join(REPO_ROOT, d));
  return out.map((f) => path.relative(REPO_ROOT, f).split(path.sep).join('/')).sort();
}

const packageTestDirs = () => fs.readdirSync(path.join(REPO_ROOT, 'packages')).map((p) => `packages/${p}/test`);
const RELEASE_ARG = /(['"])--release\1\s*[,\]]/;
const RELEASE_OPTION = /release:\s*true/;
const CHECK_CALL = /check\(|['"]check['"],\s*\{/;
const PINS = /RE_ENGINE_NOW\s*:|process\.env\.RE_ENGINE_NOW\s*=/;
const RUN_CLI = /import\s*\{[^}]*\brunCli\b[^}]*\}\s*from\s*['"][^'"]*helpers\/run-cli\.js['"]/;

/** The text of each call `name(...)` in `src` (balanced parentheses; strings are not special-cased). */
function calls(src, name) {
  const out = [];
  const re = new RegExp(`(?<![\\w.])${name}\\(`, 'g');
  let m;
  while ((m = re.exec(src))) {
    let depth = 0;
    for (let i = m.index + name.length; i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')' && --depth === 0) { out.push(src.slice(m.index, i + 1)); break; }
    }
  }
  return out;
}

/**
 * Audit one JavaScript test source.
 * @returns {{ passesRelease: boolean, problems: string[] }}
 */
export function auditJs(src) {
  const lines = src.split('\n');
  const releaseLines = lines
    .map((l, i) => [l, i + 1])
    .filter(([l]) => RELEASE_ARG.test(l) || (RELEASE_OPTION.test(l) && CHECK_CALL.test(l)));
  const problems = [];
  if (releaseLines.length === 0) return { passesRelease: false, problems };
  if (!PINS.test(src) && !RUN_CLI.test(src)) {
    problems.push(`passes --release (line ${releaseLines.map(([, n]) => n).join(', ')}) but neither sets RE_ENGINE_NOW nor uses runCli`);
  }
  for (const c of calls(src, 'main')) {
    if (RELEASE_ARG.test(c) && !/\benv\b/.test(c)) problems.push(`main(...) with --release and no env option: ${c.replace(/\s+/g, ' ').slice(0, 120)}`);
  }
  return { passesRelease: true, problems };
}

/**
 * Audit one shell acceptance script.
 * @returns {{ passesRelease: boolean, problems: string[] }}
 */
export function auditSh(src) {
  const lines = src.split('\n');
  const exportAt = lines.findIndex((l) => /^\s*export\s+RE_ENGINE_NOW=\S/.test(l));
  const releaseAt = lines.map((l, i) => [l, i]).filter(([l]) => !/^\s*#/.test(l) && /(^|\s)--release(\s|$)/.test(l)).map(([, i]) => i);
  const problems = [];
  if (releaseAt.length === 0) return { passesRelease: false, problems };
  if (exportAt === -1 || exportAt > releaseAt[0]) problems.push(`passes --release (line ${releaseAt[0] + 1}) without exporting RE_ENGINE_NOW before it`);
  return { passesRelease: true, problems };
}

test('every test file that passes --release pins RE_ENGINE_NOW or uses runCli', () => {
  const files = testFiles([...packageTestDirs(), 'test']);
  assert.ok(files.length > 50, `found only ${files.length} test files`);
  assert.ok(files.includes(SELF));
  const passing = [];
  const problems = [];
  for (const f of files) {
    if (f === SELF) continue; // its self-test sources are unpinned on purpose
    const a = auditJs(fs.readFileSync(path.join(REPO_ROOT, f), 'utf8'));
    if (a.passesRelease) passing.push(f);
    for (const p of a.problems) problems.push(`${f}: ${p}`);
  }
  assert.deepEqual(problems, []);
  // The audit sees the files known to assert release results (so a broken pattern cannot pass vacuously).
  for (const f of ['packages/cli/test/check-release.test.js', 'packages/cli/test/report-caps.test.js', 'packages/cli/test/api.test.js', 'packages/mcp/test/tools.test.js']) {
    assert.ok(passing.includes(f), `${f} not recognised as passing --release`);
  }
});

test('every acceptance script that passes --release exports RE_ENGINE_NOW first', () => {
  const dir = path.join(REPO_ROOT, 'scripts', 'acceptance');
  const scripts = fs.readdirSync(dir).filter((n) => n.endsWith('.sh')).sort();
  assert.ok(scripts.includes('phase-1.sh'));
  const passing = [];
  const problems = [];
  for (const s of scripts) {
    const a = auditSh(fs.readFileSync(path.join(dir, s), 'utf8'));
    if (a.passesRelease) passing.push(s);
    for (const p of a.problems) problems.push(`scripts/acceptance/${s}: ${p}`);
  }
  assert.deepEqual(problems, []);
  assert.ok(passing.includes('phase-1.sh'), 'phase-1.sh (A6e) runs check --release');
});

test('the audit flags unpinned release runs (self-test)', () => {
  const unpinned = "import { main } from '../src/main.js';\nconst r = await main(['check', 'd', '--site', 's', '--release'], { cwd: X });\n";
  assert.equal(auditJs(unpinned).problems.length, 2, 'no RE_ENGINE_NOW and a main() call without env');
  const envNoClock = "const r = await main(['check', 'd', '--site', 's', '--release'], { env: E, cwd: X });\n";
  assert.equal(auditJs(envNoClock).problems.length, 1, 'env given but the file never pins RE_ENGINE_NOW');
  const pinned = "const E = { RE_ENGINE_NOW: '2026-12-15' };\nconst r = await main(['check', 'd', '--site', 's', '--release'], { env: E });\n";
  assert.deepEqual(auditJs(pinned), { passesRelease: true, problems: [] });
  const viaRunCli = "import { runCli } from '../../../test/helpers/run-cli.js';\nrunCli(['check', 'd', '--site', 's', '--release']);\n";
  assert.deepEqual(auditJs(viaRunCli), { passesRelease: true, problems: [] });
  const api = "await api.check({ dist, site, release: true });\n";
  assert.equal(auditJs(api).problems.length, 1);
  assert.equal(auditJs('assert.match(err, /--release requires --site/);\nbuildReport({ options: { release: true } });\n').passesRelease, false);
  assert.equal(auditSh('CLI=x\n$CLI check d --site s --release\nexport RE_ENGINE_NOW=2026-12-15\n').problems.length, 1);
  assert.deepEqual(auditSh('export RE_ENGINE_NOW=2026-12-15T12:00:00Z\n# --release below\n$CLI check d --site s --release --format json\n'), { passesRelease: true, problems: [] });
  assert.equal(auditSh('# check --release is not run here\n').passesRelease, false);
});
