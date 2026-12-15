import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { getBrowser } from '../src/checks/browser-provider.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';

const browserPlugin = {
  id: 'fake.browser', title: 'Fake browser check', tags: ['fake'], inputs: ['dist'], needsBrowser: true, rules: ['FAKE-BROWSER'],
  run(ctx) { ctx.report('FAKE-BROWSER', { message: `ran with ${ctx.browser.name}` }); },
};

async function run(args, extra = {}) {
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([{ id: 'FAKE-BROWSER', check: 'fake.browser', severity: 'info' }]) });
  try {
    // J1-3: the core rules need their plugins registered; --only runs the fake browser plugin alone.
    const r = await main(['check', 'test/fixtures/html/minimal', '--format', 'json', '--only', 'fake.browser', ...args], {
      env: { RE_ENGINE_NOW: '2026-12-15', RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, browserPlugin], ...extra,
    });
    return { ...r, report: JSON.parse(r.stdout) };
  } finally { removeEngineRoot(root); }
}

test('--no-browser -> skipped + BROWSER-SKIPPED blocker, exit 1', async () => {
  const r = await run(['--no-browser']);
  assert.equal(r.exitCode, 1);
  assert.deepEqual(r.report.findings.map((f) => [f.rule, f.severity]), [['BROWSER-SKIPPED', 'blocker']]);
  assert.equal(r.report.checks[0].status, 'skipped');
  assert.equal(r.report.options.browser, false);
});

test('default (no runtime in Phase 1) -> BROWSER-UNAVAILABLE finding and error, exit 2', async () => {
  const r = await run([]);
  assert.equal(r.exitCode, 2);
  assert.deepEqual(r.report.findings.map((f) => f.rule), ['BROWSER-UNAVAILABLE']);
  assert.deepEqual(r.report.errors.map((e) => e.code), ['BROWSER-UNAVAILABLE']);
  assert.equal((await getBrowser()).available, false);
});

test('an injected browser provider lets the plugin run', async () => {
  const r = await run([], { getBrowser: async () => ({ available: true, browser: { name: 'fake-chromium' } }) });
  assert.equal(r.exitCode, 0);
  assert.equal(r.report.findings[0].message, 'ran with fake-chromium');
});
