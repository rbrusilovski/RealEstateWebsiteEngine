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
    assert.deepEqual(seen.kinds, ['core-rules', 'fake-rules']);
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
  const [f] = r.findings.filter((x) => x.rule === 'CHECK-SKIPPED');
  assert.match(f.message, /core\.site-gates skipped: needs --site/);
  assert.equal(f.check, 'engine.runner');
});

test('default plugins are html-basics and site-gates', () => {
  assert.deepEqual(defaultPlugins.map((p) => p.id), ['core.html-basics', 'core.site-gates']);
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
    assert.deepEqual(JSON.parse(good.stdout).rules_to_confirm.map((r) => r.id), ['FX-SECONDARY-CONFIRM', 'FX-UNVERIFIED-INFO']);
  } finally { removeEngineRoot(root); }
});
