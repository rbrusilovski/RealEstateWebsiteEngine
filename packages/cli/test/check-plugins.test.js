import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { CheckRegistry, validatePlugin } from '../src/checks/registry.js';
import { selectPlugins } from '../src/checks/runner.js';
import { createRuleRegistry } from '../src/rules/registry.js';
import { REPO_ROOT } from '../../../test/helpers/paths.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';

const rules = createRuleRegistry([
  { id: 'FAKE-ONE', check: 'fake.one', severity: 'warn', params: { max: 3 } },
  { id: 'FAKE-TWO', check: 'fake.other', severity: 'warn' },
]);
const plugin = (extra = {}) => ({ id: 'fake.one', title: 'Fake', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-ONE'], run() {}, ...extra });

test('registry rejects duplicate ids, undeclared rules, mismatched check, bad params and bad shapes', () => {
  const reg = new CheckRegistry(rules);
  reg.register(plugin());
  assert.throws(() => reg.register(plugin()), /duplicate id/);
  const bad = [
    [plugin({ rules: ['NOPE-RULE'] }), /missing from the rule data/],
    [plugin({ rules: ['FAKE-TWO'] }), /that rule's check is fake\.other/],
    [plugin({ paramsSchemas: { 'FAKE-ONE': (z) => z.strictObject({ max: z.string() }) } }), /params of rule FAKE-ONE are invalid/],
    [plugin({ paramsSchemas: { 'FAKE-TWO': (z) => z.object({}) } }), /not in its rules/],
    [plugin({ id: 'Bad Id' }), /id must look like/],
    [plugin({ id: 'engine.thing' }), /id must look like/],
    [plugin({ run: 'no' }), /run must be a function/],
    [plugin({ inputs: ['dist', 'disk'] }), /inputs must be/],
    [plugin({ commands: ['deploy'] }), /commands must be/],
    [plugin({ rules: [] }), /rules must list/],
    [plugin({ title: '' }), /title is required/],
    [plugin({ tags: 'x' }), /tags must be an array/],
    [null, /not an object/],
  ];
  for (const [p, re] of bad) assert.throws(() => validatePlugin(p, rules), re);
  assert.doesNotThrow(() => validatePlugin(plugin({ paramsSchemas: { 'FAKE-ONE': (z) => z.strictObject({ max: z.int() }) } }), rules));
});

test('selectPlugins: --only by id and by tag, releaseOnly, commands', () => {
  const a = plugin({ id: 'a.one', tags: ['core', 'html'] });
  const b = plugin({ id: 'b.two', tags: ['release'], releaseOnly: true });
  const c = plugin({ id: 'c.three', tags: ['x'], commands: ['content-validate'] });
  assert.deepEqual(selectPlugins([a, b, c], {}).map((p) => p.id), ['a.one']);
  assert.deepEqual(selectPlugins([a, b, c], { release: true }).map((p) => p.id), ['a.one', 'b.two']);
  assert.deepEqual(selectPlugins([a, b, c], { only: ['html'] }).map((p) => p.id), ['a.one']);
  assert.deepEqual(selectPlugins([a, b, c], { only: ['b.two'], release: true }).map((p) => p.id), ['b.two']);
  assert.deepEqual(selectPlugins([a, b, c], { command: 'content-validate' }).map((p) => p.id), ['c.three']);
  assert.throws(() => selectPlugins([a], { only: ['zzz'] }), /matches no check plugin/);
});

test('--only by id and by tag through the CLI', async () => {
  const env = { RE_ENGINE_NOW: '2026-12-15' };
  const byTag = JSON.parse((await main(['check', 'test/fixtures/html/minimal', '--only', 'release', '--format', 'json'], { env, cwd: REPO_ROOT })).stdout);
  assert.deepEqual(byTag.checks.map((c) => c.id), ['core.site-gates']);
  const byId = JSON.parse((await main(['check', 'test/fixtures/html/minimal', '--only', 'core.html-basics,core.site-gates', '--format', 'json'], { env, cwd: REPO_ROOT })).stdout);
  assert.deepEqual(byId.checks.map((c) => c.id), ['core.html-basics', 'core.site-gates']);
});

test('fake plugins: undeclared rule -> CHECK-CRASHED exit 2; rules_to_confirm; ctx.data read-only (C2); keys (C23)', async () => {
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([
    { id: 'FAKE-KEYED', check: 'fake.keyed', severity: 'info', confidence: 'secondary' },
    { id: 'FAKE-UNVERIFIED', check: 'fake.keyed', severity: 'info', confidence: 'unverified' },
    { id: 'FAKE-SNEAKY', check: 'fake.sneaky', severity: 'info' },
  ]) });
  try {
    const seen = {};
    const sneaky = { id: 'fake.sneaky', title: 'Sneaky', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-SNEAKY'], run(ctx) { ctx.report('HTML-LANG', { message: 'not mine' }); } };
    const keyed = {
      id: 'fake.keyed', title: 'Keyed', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-KEYED', 'FAKE-UNVERIFIED'],
      run(ctx) {
        seen.core = ctx.data.byId('core-rules').meta.title;
        seen.kinds = ctx.data.byKind('rules').map((f) => f.meta.id).sort();
        assert.throws(() => { ctx.data.files[0].meta.title = 'x'; }, TypeError);
        assert.throws(() => { ctx.data.byId('fake-rules').body.rules.pop(); }, TypeError);
        assert.throws(() => { ctx.report = null; }, TypeError);
        ctx.report('FAKE-KEYED', { message: 'one', location: { file: 'index.html' }, key: 'a' });
        ctx.report('FAKE-KEYED', { message: 'two', location: { file: 'index.html' }, key: 'b' });
      },
    };
    // J1-3: every rule of the engine data needs a registered producer; --only picks the plugin under test.
    const opts = { env: { RE_ENGINE_NOW: '2026-12-15', RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, keyed, sneaky] };
    const args = ['check', 'test/fixtures/html/minimal', '--format', 'json', '--only', 'core.html-basics,fake.keyed'];
    const one = JSON.parse((await main(args, opts)).stdout);
    const two = JSON.parse((await main(args, opts)).stdout);
    assert.equal(seen.core, 'Engine core rules');
    // Step 4.1: temp engine roots copy data/compliance/, whose federal.yaml is a `rules` file; Step 4.2 adds
    // nar-code.yaml and realtor-marks.yaml, also `rules` files; Step 4.4 adds consent.yaml.
    assert.deepEqual(seen.kinds, ['consent', 'core-rules', 'fake-rules', 'federal', 'nar-code', 'realtor-marks', 'reg-z-triggers']);
    const ids1 = one.findings.filter((f) => f.rule === 'FAKE-KEYED').map((f) => f.id);
    const ids2 = two.findings.filter((f) => f.rule === 'FAKE-KEYED').map((f) => f.id);
    assert.equal(new Set(ids1).size, 2);
    assert.ok(ids1.every((id) => /^FAKE-KEYED#[0-9a-f]{10}$/.test(id)), 'different keys, no collision suffix');
    assert.deepEqual(ids1, ids2);
    assert.deepEqual(one.rules_to_confirm.map((r) => [r.id, r.confidence]), [['FAKE-KEYED', 'secondary'], ['FAKE-UNVERIFIED', 'unverified']]);

    const r = await main(['check', 'test/fixtures/html/minimal', '--format', 'json', '--only', 'fake.sneaky'], opts);
    assert.equal(r.exitCode, 2);
    const rep = JSON.parse(r.stdout);
    assert.ok(rep.findings.some((f) => f.rule === 'CHECK-CRASHED' && /undeclared rule HTML-LANG/.test(f.message)));
    assert.deepEqual(rep.rules_to_confirm, []);

    const dup = await main(['check', 'test/fixtures/html/minimal'], { ...opts, plugins: [keyed, keyed] });
    assert.equal(dup.exitCode, 2);
    assert.match(dup.stderr, /duplicate id/);
  } finally { removeEngineRoot(root); }
});

test('site plugin skipped without --site: status skipped + CHECK-SKIPPED', async () => {
  const r = JSON.parse((await main(['check', 'test/fixtures/html/minimal', '--format', 'json'], { env: { RE_ENGINE_NOW: '2026-12-15' }, cwd: REPO_ROOT })).stdout);
  assert.equal(r.checks.find((c) => c.id === 'core.site-gates').status, 'skipped');
  // Step 5.2: compliance.listings is skipped too, so pick the site-gates finding by its message.
  const [f] = r.findings.filter((x) => x.rule === 'CHECK-SKIPPED' && x.message.startsWith('core.site-gates'));
  assert.match(f.message, /core\.site-gates skipped: needs --site/);
  assert.equal(f.check, 'engine.runner');
});

test('default plugins are html-basics and site-gates, then the compliance plugins (Phase 2)', () => {
  assert.deepEqual(defaultPlugins.map((p) => p.id), ['core.html-basics', 'core.site-gates', 'compliance.team-name', 'compliance.state-support', 'compliance.identity', 'compliance.required-links', 'compliance.license-labels', 'compliance.fair-housing', 'compliance.realtor', 'compliance.free-claims', 'compliance.reg-z', 'compliance.eho', 'compliance.consent', 'compliance.idx', 'compliance.listings', 'compliance.altered-images', 'compliance.staleness']);
});

test('J1-3: check enforces the producer cross-check (rule with no registered producer -> exit 2)', async () => {
  const fs = await import('node:fs');
  const { fixture } = await import('../../../test/helpers/paths.js');
  const root = makeEngineRoot({ 'good-compliance-rules.yaml': fs.readFileSync(fixture('data/good-compliance-rules.yaml'), 'utf8') });
  try {
    const env = { RE_ENGINE_NOW: '2026-12-15T12:00:00Z', RE_ENGINE_ROOT: root };
    const bad = await main(['check', 'test/fixtures/html/minimal', '--format', 'json'], { env, cwd: REPO_ROOT });
    assert.equal(bad.exitCode, 2);
    assert.equal(bad.stdout, '');
    assert.match(bad.stderr, /rule FX-PRIMARY-BLOCKER has check "compliance\.fixture"/);
    assert.match(bad.stderr, /run re-engine data validate/);
    const fx = { id: 'compliance.fixture', title: 'Fixture compliance', tags: ['compliance'], inputs: ['dist'], rules: ['FX-PRIMARY-BLOCKER', 'FX-SECONDARY-CONFIRM', 'FX-UNVERIFIED-INFO'], run() {} };
    const good = await main(['check', 'test/fixtures/html/minimal', '--format', 'json'], { env, cwd: REPO_ROOT, plugins: [...defaultPlugins, fx] });
    assert.equal(good.exitCode, 0);
    // Step 4.1: compliance.fair-housing also ran; its FH-SOURCE-OF-INCOME is a secondary rule.
    assert.deepEqual(JSON.parse(good.stdout).rules_to_confirm.map((r) => r.id), ['FH-SOURCE-OF-INCOME', 'FX-SECONDARY-CONFIRM', 'FX-UNVERIFIED-INFO']);
  } finally { removeEngineRoot(root); }
});

// Phase 2 Step 2.2: a finding for a rule outside the run's scope is a plugin bug (CHECK-CRASHED, exit 2);
// ctx.applies() lets plugins test scope first; with neither a site nor an intake every rule is in scope.
test('scope: out-of-scope ctx.report() -> CHECK-CRASHED exit 2; ctx.applies() first reports only in-scope rules', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const root = makeEngineRoot({ 'scope/fake.yaml': fakeRulesYaml([
    { id: 'X-ALL-BUT-CA', check: 'fake.scope', severity: 'info', applies_to: { exclude_states: ['CA'] } },
    { id: 'X-CA-ONLY', check: 'fake.scope', severity: 'info', applies_to: { states: ['CA'] } },
    { id: 'X-INTAKE-ALL-BUT-CA', check: 'fake.scope-intake', severity: 'info', applies_to: { exclude_states: ['CA'] } },
    { id: 'X-INTAKE-CA-ONLY', check: 'fake.scope-intake', severity: 'info', applies_to: { states: ['CA'] } },
  ]) });
  const harbor = path.join(REPO_ROOT, 'test/fixtures/clients/harbor-solo-tx');
  const caCopy = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-harbor-ca-'));
  fs.cpSync(harbor, caCopy, { recursive: true });
  const siteYaml = path.join(caCopy, 'content/site/site.yaml');
  fs.writeFileSync(siteYaml, fs.readFileSync(siteYaml, 'utf8').replace('license_states: [TX]', 'license_states: [CA]'));
  let careful = false;
  const seen = [];
  const emit = (ids) => (ctx) => {
    seen.push(ctx.scope);
    for (const id of ids) if (!careful || ctx.applies(id)) ctx.report(id, { message: `${id} found`, key: id });
  };
  const scopePlugin = { id: 'fake.scope', title: 'Scope', tags: ['fake'], inputs: ['dist'], rules: ['X-ALL-BUT-CA', 'X-CA-ONLY'], run: emit(['X-ALL-BUT-CA', 'X-CA-ONLY']) };
  const intakePlugin = { id: 'fake.scope-intake', title: 'Scope intake', tags: ['fake'], inputs: ['intake'], commands: ['intake-validate'], rules: ['X-INTAKE-ALL-BUT-CA', 'X-INTAKE-CA-ONLY'], run: emit(['X-INTAKE-ALL-BUT-CA', 'X-INTAKE-CA-ONLY']) };
  const opts = { env: { RE_ENGINE_NOW: '2026-12-15T12:00:00Z', RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, scopePlugin, intakePlugin] };
  const check = async (site) => {
    const r = await main(['check', 'test/fixtures/html/minimal', ...(site ? ['--site', site] : []), '--format', 'json', '--only', 'fake.scope'], opts);
    const rep = JSON.parse(r.stdout);
    return { exit: r.exitCode, rep, entry: rep.checks.find((c) => c.id === 'fake.scope'), rules: rep.findings.filter((f) => f.rule.startsWith('X-')).map((f) => f.rule).sort() };
  };
  try {
    // TX site (harbor): X-CA-ONLY is out of scope.
    let r = await check(harbor);
    assert.equal(r.exit, 2);
    assert.equal(r.entry.status, 'crashed');
    assert.match(r.entry.reason, /reported rule X-CA-ONLY, which does not apply to this run \(segment solo_agent, license states TX\)/);
    assert.ok(r.rep.findings.some((f) => f.rule === 'CHECK-CRASHED' && /X-CA-ONLY/.test(f.message)));
    assert.ok(!r.rules.includes('X-CA-ONLY'), 'the out-of-scope finding is not recorded');
    assert.deepEqual(seen.at(-1), { segment: 'solo_agent', states: ['TX'] });
    careful = true;
    r = await check(harbor);
    assert.equal(r.exit, 0, JSON.stringify(r.rep.findings));
    assert.equal(r.entry.status, 'ran');
    assert.deepEqual(r.rules, ['X-ALL-BUT-CA']);

    // CA copy of harbor: X-ALL-BUT-CA is out of scope.
    careful = false;
    r = await check(caCopy);
    assert.equal(r.exit, 2);
    assert.match(r.entry.reason, /reported rule X-ALL-BUT-CA, which does not apply to this run \(segment solo_agent, license states CA\)/);
    careful = true;
    r = await check(caCopy);
    assert.equal(r.exit, 0, JSON.stringify(r.rep.findings));
    assert.deepEqual(r.rules, ['X-CA-ONLY']);

    // No site and no intake: every rule is in scope (Phase 1 behaviour).
    careful = false;
    r = await check(null);
    assert.equal(r.exit, 0);
    assert.equal(r.entry.status, 'ran');
    assert.deepEqual(r.rules, ['X-ALL-BUT-CA', 'X-CA-ONLY']);
    assert.deepEqual(seen.at(-1), {});

    // intake validate: the scope is the intake's (TX).
    const intake = async () => {
      const res = await main(['intake', 'validate', 'test/fixtures/clients/harbor-solo-tx/intake.yaml', '--format', 'json'], opts);
      const rep = JSON.parse(res.stdout);
      return { exit: res.exitCode, entry: rep.checks.find((c) => c.id === 'fake.scope-intake'), rules: rep.findings.filter((f) => f.rule.startsWith('X-')).map((f) => f.rule).sort() };
    };
    let i = await intake();
    assert.equal(i.exit, 2);
    assert.equal(i.entry.status, 'crashed');
    assert.match(i.entry.reason, /reported rule X-INTAKE-CA-ONLY, which does not apply to this run \(segment solo_agent, license states TX\)/);
    careful = true;
    i = await intake();
    assert.equal(i.exit, 0);
    assert.deepEqual(i.rules, ['X-INTAKE-ALL-BUT-CA']);
  } finally {
    removeEngineRoot(root);
    fs.rmSync(caCopy, { recursive: true, force: true });
  }
});

test('runScope: site config first, then intake, else empty; an invalid site.yaml gives an empty scope', async () => {
  const { runScope } = await import('../src/checks/runner.js');
  const site = { config: { segment: 'team', identity: { license_states: ['CA', 'TX'] } } };
  const intake = { data: { segment: 'solo_agent', license_states: ['NY'] } };
  assert.deepEqual(runScope({ site, intake }), { segment: 'team', states: ['CA', 'TX'] });
  assert.deepEqual(runScope({ site: { config: null }, intake }), {});
  assert.deepEqual(runScope({ intake }), { segment: 'solo_agent', states: ['NY'] });
  assert.deepEqual(runScope({}), {});
  assert.deepEqual(runScope(), {});
  assert.ok(Object.isFrozen(runScope({ site })) && Object.isFrozen(runScope({ site }).states));
});
