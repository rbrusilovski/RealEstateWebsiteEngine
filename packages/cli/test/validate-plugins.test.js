// C12: plugins registered for intake-validate / content-validate run through the same runner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';

async function withRoot(fn) {
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([
    { id: 'FAKE-INTAKE', check: 'fake.intake', severity: 'warn' },
    { id: 'FAKE-CONTENT', check: 'fake.content', severity: 'blocker' },
  ]) });
  try { return await fn({ RE_ENGINE_NOW: '2026-12-15', RE_ENGINE_ROOT: root }); } finally { removeEngineRoot(root); }
}

const intakePlugin = {
  id: 'fake.intake', title: 'Fake intake', tags: ['fake'], inputs: ['intake'], commands: ['intake-validate'], rules: ['FAKE-INTAKE'],
  run(ctx) { ctx.report('FAKE-INTAKE', { message: `intake for ${ctx.intake.data.display_name}`, location: { root: 'input', file: ctx.intake.file } }); },
};
const contentPlugin = {
  id: 'fake.content', title: 'Fake content', tags: ['fake'], inputs: ['site'], commands: ['content-validate', 'check'], rules: ['FAKE-CONTENT'],
  run(ctx) { ctx.report('FAKE-CONTENT', { message: `${ctx.site.entries.get('listings').length} listings`, location: { file: 'content/site/site.yaml' } }); },
};

test('intake validate runs plugins registered for intake-validate', async () => {
  await withRoot(async (env) => {
    const r = await main(['intake', 'validate', 'test/fixtures/clients/harbor-solo-tx/intake.yaml', '--format', 'json'], { env, cwd: REPO_ROOT, plugins: [...defaultPlugins, intakePlugin, contentPlugin] });
    assert.equal(r.exitCode, 0);
    const rep = JSON.parse(r.stdout);
    // Step 3.2: compliance.team-name (a default plugin) also runs in intake validate; Step 3.3 adds
    // compliance.state-support (harbor is TX, a supported state, so it reports nothing).
    assert.deepEqual(rep.checks.map((c) => c.id), ['compliance.team-name', 'compliance.state-support', 'fake.intake']);
    assert.deepEqual(rep.findings.map((f) => [f.rule, f.message]), [['FAKE-INTAKE', 'intake for Maren Okafor, Port Alder Homes']]);
  });
});

test('content validate runs plugins registered for content-validate', async () => {
  await withRoot(async (env) => {
    const r = await main(['content', 'validate', 'test/fixtures/clients/harbor-solo-tx', '--format', 'json'], { env, cwd: REPO_ROOT, plugins: [...defaultPlugins, intakePlugin, contentPlugin] });
    assert.equal(r.exitCode, 1);
    const rep = JSON.parse(r.stdout);
    // Step 5.4: compliance.staleness (content-validate) also reports harbor's stale listing and statistic (warns).
    assert.deepEqual(rep.findings.map((f) => [f.rule, f.message, f.location.root]), [
      ['FAKE-CONTENT', '2 listings', 'site'],
      ['STAT-STALE', 'Statistic homes-closed-2025 (source.as_of 2026-01-05) is 344 days old, more than 90 days; refresh it or take it off the site.', 'site'],
      ['TX-LISTING-STATUS-STALE', 'Listing 412-heron-way is active with status_date 2026-11-20, 25 days ago (10 or more days) (Texas, 22 TAC §535.155(d)(14)); confirm its status is still current.', 'site'],
    ]);
  });
});

test('no plugin registered for a validate command -> no checks section, engine data not loaded', async () => {
  // Step 3.2: the default plugins now include compliance.team-name (content-validate), so this case uses
  // plugins registered for check only.
  const checkOnly = defaultPlugins.filter((p) => !(p.commands ?? ['check']).some((c) => c !== 'check'));
  // Step 3.4: compliance.identity is registered for check only; Step 3.5: so are compliance.required-links and
  // compliance.license-labels; Step 4.2: so is compliance.realtor; Step 4.3: compliance.free-claims and compliance.reg-z;
  // Step 4.4: compliance.eho and compliance.consent; Step 5.1: compliance.idx; Step 5.2: compliance.listings;
  // Step 5.3: compliance.altered-images.
  assert.deepEqual(checkOnly.map((p) => p.id), ['core.html-basics', 'core.site-gates', 'compliance.identity', 'compliance.required-links', 'compliance.license-labels', 'compliance.realtor', 'compliance.free-claims', 'compliance.reg-z', 'compliance.eho', 'compliance.consent', 'compliance.idx', 'compliance.listings', 'compliance.altered-images']);
  const r = await main(['content', 'validate', 'test/fixtures/clients/harbor-solo-tx', '--format', 'json'], { env: { RE_ENGINE_NOW: '2026-12-15' }, cwd: REPO_ROOT, plugins: checkOnly });
  assert.deepEqual(JSON.parse(r.stdout).checks, []);
  const withDefaults = await main(['content', 'validate', 'test/fixtures/clients/harbor-solo-tx', '--format', 'json'], { env: { RE_ENGINE_NOW: '2026-12-15' }, cwd: REPO_ROOT });
  // Step 4.1: compliance.fair-housing also runs in content validate; Step 5.4: compliance.staleness too.
  assert.deepEqual(JSON.parse(withDefaults.stdout).checks.map((c) => c.id), ['compliance.team-name', 'compliance.fair-housing', 'compliance.staleness']);
});
