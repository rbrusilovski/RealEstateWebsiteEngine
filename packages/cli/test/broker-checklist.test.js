// Phase 2 Step 6.1: the broker-review header, "Rules to confirm" from the data for the site's states and
// segment, and `check --broker-checklist` (A9). The expected rule-id sets are computed here straight from
// data/compliance/** (YAML read with the `yaml` package, an own scope filter), not with the engine's code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse } from 'yaml';
import { main } from '../src/main.js';
import { check, writeBrokerChecklist, UsageError } from '../src/api.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { runCli } from '../../../test/helpers/run-cli.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const HEADER = 'Compliance checklist for review by your broker of record. Not legal advice.';
const GOLDEN = new URL('./golden/', import.meta.url);
const HARBOR = 'test/fixtures/clients/harbor-solo-tx';
const COVE = 'test/fixtures/clients/cove-team-ca';
const TX_DIST = 'test/fixtures/html/compliance/tx-good/dist';
const CA_DIST = 'test/fixtures/html/compliance/ca-good/dist';
const FH_DIST = 'test/fixtures/html/compliance/fh-violations/dist';

/** Every rule of every YAML file under data/compliance/, with the file it came from. */
function complianceRules() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.ya?ml$/.test(e.name)) for (const r of parse(fs.readFileSync(p, 'utf8')).rules ?? []) out.push({ ...r, file: path.relative(REPO_ROOT, p) });
    }
  };
  walk(path.join(REPO_ROOT, 'data', 'compliance'));
  return out;
}

/** Own scope filter: applies_to.states ('*' = all), exclude_states (out only when every state is excluded), segments. */
function inScope(r, { states, segment }) {
  const a = r.applies_to ?? {};
  if (a.segments && !a.segments.includes(segment)) return false;
  if (a.states && !a.states.includes('*') && !states.some((s) => a.states.includes(s))) return false;
  if (a.exclude_states && states.every((s) => a.exclude_states.includes(s))) return false;
  return true;
}

const toConfirm = (r) => ['unverified', 'secondary'].includes(r.confidence) || r.check === 'engine.checklist' || r.deferred !== undefined;
const onChecklist = (r) => r.severity === 'confirm' || toConfirm(r);
const ids = (rules) => rules.map((r) => r.id).sort();

/** Expected checklist ids and "Rules to confirm" ids for a scope. */
function expected(scope) {
  const all = complianceRules().filter((r) => inScope(r, scope));
  return { checklist: ids(all.filter(onChecklist)), confirm: ids(all.filter(toConfirm)) };
}

/** Rule ids listed in a broker checklist (### `ID` headings). */
const checklistIds = (md) => [...md.matchAll(/^### `([A-Z0-9-]+)`$/gm)].map((m) => m[1]).sort();

function golden(name, actual) {
  const file = new URL(name, GOLDEN);
  if (process.env.UPDATE_GOLDEN === '1') fs.writeFileSync(file, actual);
  assert.equal(actual, fs.readFileSync(file, 'utf8'));
}

async function withOut(fn) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-broker-'));
  try { return await fn(out); } finally { fs.rmSync(out, { recursive: true, force: true }); }
}

/** `check <dist> --site <site> --broker-checklist --out-dir <tmp>`: exit code, checklist and report. */
async function brokerRun(dist, site, extra = []) {
  return withOut(async (out) => {
    const r = await main(['check', dist, '--site', site, '--out-dir', out, '--broker-checklist', '--format', 'json', ...extra], { env: ENV, cwd: REPO_ROOT });
    return {
      exitCode: r.exitCode,
      stderr: r.stderr,
      report: JSON.parse(r.stdout),
      md: fs.readFileSync(path.join(out, 'report.md'), 'utf8'),
      checklist: fs.readFileSync(path.join(out, 'broker-checklist.md'), 'utf8'),
      files: fs.readdirSync(out).sort(),
    };
  });
}

test('TX (harbor, solo_agent): the checklist lists exactly the TX and national rules to confirm, from the data', async () => {
  const want = expected({ states: ['TX'], segment: 'solo_agent' });
  const r = await brokerRun(TX_DIST, HARBOR);
  assert.equal(r.exitCode, 0, r.stderr);
  assert.deepEqual(r.files, ['broker-checklist.md', 'report.json', 'report.md']);
  assert.deepEqual(checklistIds(r.checklist), want.checklist);
  // Spot checks of the independent set: no CA-only id; TX, federal, checklist-only and deferred ids present.
  const all = complianceRules();
  const caOnly = all.filter((x) => x.applies_to?.states?.length === 1 && x.applies_to.states[0] === 'CA').map((x) => x.id);
  assert.ok(caOnly.length > 0);
  for (const id of caOnly) assert.ok(!checklistIds(r.checklist).includes(id), `${id} is CA-only`);
  for (const id of ['TX-PROTECTED-CLASSES', 'TX-BROKER-NAME-SIZE', 'FH-FAMILIAL-STATUS', 'FH-SOURCE-OF-INCOME', 'EHO-WEBSITE-MANDATE', 'NAR-12-11', 'MLS-LAST-UPDATED']) {
    assert.ok(checklistIds(r.checklist).includes(id), `${id} missing`);
  }
  const txOrFederal = all.filter((x) => (x.file.endsWith('states/TX.yaml') || x.file.endsWith('federal.yaml')) && onChecklist(x) && inScope(x, { states: ['TX'], segment: 'solo_agent' }));
  assert.ok(txOrFederal.length > 5);
  for (const x of txOrFederal) assert.ok(checklistIds(r.checklist).includes(x.id), `${x.id} missing`);
  // "Rules to confirm" in the report: the same data, without the confirm-only rules, each with a reason.
  assert.deepEqual(r.report.rules_to_confirm.map((e) => e.id), want.confirm);
  for (const e of r.report.rules_to_confirm) assert.match(e.reason, /^(unverified|secondary|checklist-only|checked from Phase \d+)$/, e.id);
  assert.equal(r.report.disclaimer, HEADER);
  assert.ok(r.md.startsWith(`${HEADER}\n\n# re-engine check report\n`));
  golden('broker-checklist-harbor-tx.md', r.checklist);
});

test('CA (cove-team-ca, team): the checklist lists exactly the CA and national rules to confirm, from the data', async () => {
  const want = expected({ states: ['CA'], segment: 'team' });
  const r = await brokerRun(CA_DIST, COVE);
  assert.equal(r.exitCode, 0, r.stderr);
  assert.deepEqual(checklistIds(r.checklist), want.checklist);
  for (const id of ['CA-AB723-EFFECTIVE-DATE', 'CA-LICENSE-NUMBER-SIZE', 'CA-BROKER-PROMINENCE']) assert.ok(checklistIds(r.checklist).includes(id), id);
  assert.ok(checklistIds(r.checklist).every((id) => !/^(TX|FL|NY|WA)-/.test(id)), 'no other state');
  assert.deepEqual(r.report.rules_to_confirm.map((e) => e.id), want.confirm);
  golden('broker-checklist-cove-team-ca.md', r.checklist);
});

test('the checklist has the header, the site, states, data versions, rule fields and the broker sign-off', async () => {
  const r = await brokerRun(TX_DIST, HARBOR);
  const md = r.checklist;
  assert.ok(md.startsWith(`# Broker checklist\n\n${HEADER}\n`));
  assert.match(md, /^- Site: Maren Okafor, Port Alder Homes · https:\/\/okafor-homes\.test · directory harbor-solo-tx$/m);
  assert.match(md, /^- License states: TX$/m);
  assert.match(md, /^- Segment: solo\\_agent$/m);
  assert.match(md, /^- Generated: 2026-12-15T12:00:00\.000Z by re-engine /m);
  for (const [k, v] of Object.entries(r.report.data_versions)) assert.ok(md.includes(`${k} ${v}`), k);
  // One rule in full: description, why, sources with labels and URL, verify note, status lines.
  const block = md.split('\n### ').find((b) => b.startsWith('`TX-PROTECTED-CLASSES`'));
  assert.ok(block);
  assert.match(block, /^- Why listed: checklist-only$/m);
  assert.match(block, /^- Severity: info · Confidence: unverified · Data: state-tx$/m);
  assert.match(block, /^ {2}- .+ \((P|S)\)( <https:\/\/\S+>)?$/m);
  assert.match(block, /^- Verify: /m);
  assert.match(block, /^- Findings in this run: none$/m);
  assert.match(block, /^- Acknowledgments in site.yaml: none$/m);
  assert.match(md, /\n## Broker sign-off\n\nI am the broker of record for this site and reviewed the \d+ rules above\.\n\n- Broker of record \(name\):\n- License number and state:\n- Signature:\n- Date:\n$/);
  // No absolute path (the file is the same whichever front end wrote it).
  assert.ok(!md.includes(REPO_ROOT));
});

test('acknowledgment status: open confirm findings, and an acknowledgment in site.yaml with its finding', async () => {
  const open = await brokerRun(FH_DIST, HARBOR);
  assert.equal(open.exitCode, 1);
  const fam = (md) => md.split('\n### ').find((b) => b.startsWith('`FH-FAMILIAL-STATUS`'));
  assert.match(fam(open.checklist), /^- Why listed: severity confirm \(a finding fails check until acknowledged in site\.yaml\)$/m);
  assert.match(fam(open.checklist), /^- Findings in this run: 1 open$/m);
  assert.match(open.checklist, /check result FAIL \(exit 1\)/);

  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    editYaml(path.join(site, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], { acknowledged: [{ rule: 'FH-FAMILIAL-STATUS', by: 'Fixture Broker [x](javascript:alert(1))', role: 'broker', date: '2026-12-15', note: 'Reviewed with the client.' }] }));
    const ack = await brokerRun(FH_DIST, site);
    const block = fam(ack.checklist);
    assert.match(block, /^- Findings in this run: 1 acknowledged$/m);
    assert.match(block, /^- Acknowledgments in site.yaml: 1 entry$/m);
    assert.match(block, /^ {2}- Fixture Broker \\\[x\\\]\\\(javascript:alert\\\(1\\\)\\\) \(broker, 2026-12-15\): Reviewed with the client\.$/m);
    assert.ok(!ack.checklist.includes('](javascript'), 'acknowledgment text is escaped');
  } finally { removeCopy(site); }
});

test('Rules to confirm come from the data whether or not the plugins ran (--only)', async () => {
  const want = expected({ states: ['TX'], segment: 'solo_agent' });
  const r = await main(['check', TX_DIST, '--site', HARBOR, '--only', 'core.html-basics', '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  const rep = JSON.parse(r.stdout);
  assert.deepEqual(rep.checks.map((c) => c.id), ['core.html-basics']);
  assert.deepEqual(rep.rules_to_confirm.map((e) => e.id), want.confirm);
  assert.equal(rep.disclaimer, HEADER);
});

test('a report with no compliance finding and no compliance rule to confirm has no header', async () => {
  const r = await main(['brief', 'validate', `${HARBOR}/brief.yaml`, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
  assert.equal(JSON.parse(r.stdout).disclaimer, undefined);
  const md = await main(['brief', 'validate', `${HARBOR}/brief.yaml`], { env: ENV, cwd: REPO_ROOT });
  assert.ok(md.stdout.startsWith('# re-engine brief validate report\n'));
});

test('--broker-checklist without --out-dir or without --site is a usage error (exit 2), nothing written', async () => {
  const noOut = runCli(['check', TX_DIST, '--site', HARBOR, '--broker-checklist']);
  assert.equal(noOut.code, 2);
  assert.match(noOut.stderr, /--broker-checklist requires --out-dir/);
  assert.equal(noOut.stdout, '');
  await withOut(async (out) => {
    const noSite = runCli(['check', TX_DIST, '--out-dir', out, '--broker-checklist']);
    assert.equal(noSite.code, 2);
    assert.match(noSite.stderr, /--broker-checklist requires --site/);
    assert.deepEqual(fs.readdirSync(out), []);
  });
});

test('API: check({ brokerChecklist }) needs a site; writeBrokerChecklist writes broker-checklist.md only', async () => {
  const dist = path.join(REPO_ROOT, TX_DIST);
  await assert.rejects(check({ dist, brokerChecklist: true, env: ENV }), (e) => e instanceof UsageError && /requires --site/.test(e.message));
  await assert.rejects(check({ dist, brokerChecklist: 'yes', env: ENV }), UsageError);
  const plain = await check({ dist, site: path.join(REPO_ROOT, HARBOR), env: ENV });
  assert.equal(plain.brokerChecklist, undefined);
  const res = await check({ dist, site: path.join(REPO_ROOT, HARBOR), env: ENV, brokerChecklist: true });
  assert.ok(res.brokerChecklist.startsWith('# Broker checklist\n'));
  await withOut(async (out) => {
    const dir = path.join(out, 'nested');
    const file = writeBrokerChecklist(res.brokerChecklist, dir);
    assert.equal(file, path.join(dir, 'broker-checklist.md'));
    assert.deepEqual(fs.readdirSync(dir), ['broker-checklist.md']);
    assert.equal(fs.readFileSync(file, 'utf8'), res.brokerChecklist);
    assert.throws(() => writeBrokerChecklist(res.brokerChecklist, 'relative'), UsageError);
    assert.throws(() => writeBrokerChecklist(undefined, dir), UsageError);
    fs.writeFileSync(path.join(out, 'a-file'), 'x');
    assert.throws(() => writeBrokerChecklist(res.brokerChecklist, path.join(out, 'a-file', 'sub')), /cannot create the directory/);
    fs.mkdirSync(path.join(out, 'ro', 'broker-checklist.md'), { recursive: true });
    assert.throws(() => writeBrokerChecklist(res.brokerChecklist, path.join(out, 'ro')), /cannot write/);
  });
});

test('renderBrokerChecklist: unknown scope, sources without URL, unsafe URL, no sources or note, targeted acknowledgments', async () => {
  const { renderBrokerChecklist, brokerChecklistRules } = await import('../src/reporters/broker-checklist.js');
  const { createRuleRegistry } = await import('../src/rules/registry.js');
  const rule = (id, extra) => ({ id, domain: 'compliance', dataId: 'fake', check: 'compliance.fake', severity: 'confirm', confidence: 'primary', description: `${id} text`, ...extra });
  const rules = createRuleRegistry([
    rule('Z-REF', { sources: [{ title: 'Book', ref: 'p. 3', evidence_label: 'S' }, { title: 'Bare', evidence_label: 'E' }], verify_note: 'Read it.' }),
    rule('A-UNSAFE', { sources: [{ title: 'Odd', url: 'javascript:alert(1)', evidence_label: 'P' }] }),
    rule('M-NONE', { severity: 'info', confidence: 'secondary', sources: [] }),
    rule('ENGINE-CONFIRM', { domain: 'engine' }),
    rule('INFO-PRIMARY', { severity: 'info' }),
  ]);
  assert.deepEqual(brokerChecklistRules(rules, {}).map((r) => r.id), ['A-UNSAFE', 'M-NONE', 'Z-REF']);
  const acks = [{ rule: 'Z-REF', target: 'about/*', by: 'B', role: 'broker', date: '2026-12-01', note: 'n1' }, { rule: 'Z-REF', by: 'C', role: 'operator', date: '2026-12-02', note: 'n2' }];
  const report = {
    inputs: { site: null }, generated_at: '2026-12-15T12:00:00.000Z', tool: { version: '0.0.0' },
    result: { status: 'error', exit_code: 2 }, data_versions: {},
    findings: [{ rule: 'Z-REF', status: 'suppressed' }, { rule: 'Z-REF', status: 'open' }],
  };
  const site = { config: null, entries: new Map([['site', [{ data: { compliance: { acknowledged: acks } } }]]]) };
  const md = renderBrokerChecklist({ report, rules, site, scope: {} });
  assert.match(md, /^- Site: unknown$/m);
  assert.match(md, /^- License states: unknown \(site\.yaml did not validate; every rule is listed\)$/m);
  assert.match(md, /^- Segment: unknown /m);
  assert.match(md, /^- Data versions: \(none\)$/m);
  assert.match(md, /check result ERROR \(exit 2\)/);
  assert.match(md, /^ {2}- Book \(S\) p\. 3$/m);
  assert.match(md, /^ {2}- Bare \(E\)$/m);
  assert.match(md, /^ {2}- Odd \(P\) javascript:alert\\\(1\\\)$/m);
  assert.match(md, /^- Sources: none$/m);
  assert.match(md, /^- Verify: no note$/m);
  assert.match(md, /^- Why listed: secondary$/m);
  assert.match(md, /^- Findings in this run: 1 open, 1 suppressed$/m);
  assert.match(md, /^- Acknowledgments in site.yaml: 2 entries\n {2}- B \(broker, 2026-12-01\) for about\/\\\*: n1\n {2}- C \(operator, 2026-12-02\): n2$/m);
  assert.match(md, /reviewed the 3 rules above/);
  const one = renderBrokerChecklist({ report: { ...report, findings: [] }, rules: createRuleRegistry([rule('ONLY', { sources: [] })]), site: null, scope: { states: [], segment: 'team' } });
  assert.match(one, /^- License states: \(none\)$/m);
  assert.match(one, /reviewed the 1 rule above/);
});

// Review round 1, C2: an unsupported license state (or segment) is named on the checklist as not checked.
const WILLAMETTE = 'test/fixtures/clients/willamette-solo-or';
const MINIMAL_DIST = 'test/fixtures/html/minimal';
const NOT_CHECKED = /^## Not checked by the engine/m;
const stateBlock = (md, st) => md.split('\n### ').find((b) => b.startsWith(`State ${st}: not checked`));

test('C2: the willamette-solo-or (OR) checklist names OR as a state whose own rules were not checked', async () => {
  const r = await brokerRun(MINIMAL_DIST, WILLAMETTE);
  assert.equal(r.exitCode, 1, r.stderr);
  const md = r.checklist;
  assert.match(md, /^## Not checked by the engine \(1\)$/m);
  assert.match(md, /^States with no engine profile: OR\. Their own advertising rules \(license disclosures, team names, required notices\) were not checked and are not listed below; only federal and national rules are\. Confirm them manually\.$/m);
  // The section comes before the rule list, and the rule list itself is unchanged (federal and national rules only).
  assert.ok(md.indexOf('## Not checked by the engine') < md.indexOf('\n## Rules ('));
  assert.deepEqual(checklistIds(md), expected({ states: ['OR'], segment: 'solo_agent' }).checklist);
  const block = stateBlock(md, 'OR');
  assert.ok(block, 'State OR block');
  assert.match(block, /^- Operator warning: Manual review required: the engine has no rules for this state/m);
  assert.match(block, /^- Rule: `INTAKE-STATE-UNSUPPORTED` /m);
  assert.match(block, /^- Findings in this run: 1 open$/m);
  assert.match(block, /^- Acknowledgments in site.yaml: none$/m);
  assert.match(block, /^- Broker: \[ \] the state's own rules confirmed manually {2}\[ \] needs a change \(note below\)$/m);
  assert.doesNotMatch(md, /^### Segment /m);
  assert.match(md, /reviewed the \d+ rules and the 1 state or segment the engine did not check above\.\n/);
});

test('C2: an acknowledged unsupported state shows the acknowledgment; the section stays when the check did not run', async () => {
  const site = copyFixture(fixture('clients/willamette-solo-or'));
  try {
    editYaml(path.join(site, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], { acknowledged: [{ rule: 'INTAKE-STATE-UNSUPPORTED', by: 'Fixture Operator', role: 'operator', date: '2026-12-15', note: 'Manual build and review.' }] }));
    const ack = await brokerRun(MINIMAL_DIST, site);
    const block = stateBlock(ack.checklist, 'OR');
    assert.match(block, /^- Findings in this run: 1 acknowledged$/m);
    assert.match(block, /^- Acknowledgments in site.yaml: 1 entry\n {2}- Fixture Operator \(operator, 2026-12-15\): Manual build and review\.$/m);
  } finally { removeCopy(site); }
  const only = await brokerRun(MINIMAL_DIST, WILLAMETTE, ['--only', 'core.html-basics']);
  assert.match(only.checklist, /^States with no engine profile: OR\./m);
  assert.match(stateBlock(only.checklist, 'OR'), /^- Findings in this run: none \(compliance\.state-support did not run\)$/m);
});

test('C2: a supported-state site\'s checklist has no "Not checked by the engine" section', async () => {
  for (const [dist, site] of [[TX_DIST, HARBOR], [CA_DIST, COVE]]) {
    const r = await brokerRun(dist, site);
    assert.doesNotMatch(r.checklist, NOT_CHECKED, site);
    assert.match(r.checklist, /reviewed the \d+ rules above\.\n/, site);
  }
});

test('C2: renderBrokerChecklist names an unsupported segment, and a state known only from a finding', async () => {
  const { renderBrokerChecklist, uncheckedScope } = await import('../src/reporters/broker-checklist.js');
  const { createRuleRegistry } = await import('../src/rules/registry.js');
  const rules = createRuleRegistry([]);
  const base = {
    inputs: { site: null }, generated_at: '2026-12-15T12:00:00.000Z', tool: { version: '0.0.0' },
    result: { status: 'fail', exit_code: 1 }, data_versions: {}, checks: [{ id: 'compliance.state-support', status: 'ran' }],
  };
  const support = { supported: ['TX'], warning: 'Warn [x](y)', profile: 'state-unsupported' };
  const seg = renderBrokerChecklist({ report: { ...base, findings: [{ rule: 'INTAKE-SEGMENT-UNSUPPORTED', status: 'open', evidence: { segment: 'investor' } }] }, rules, site: null, scope: { states: ['TX'], segment: 'investor' }, support });
  assert.match(seg, /^## Not checked by the engine \(1\)$/m);
  assert.match(seg, /^Segment with no engine support: investor\. /m);
  assert.doesNotMatch(seg, /^States with no engine profile/m);
  assert.match(seg, /^### Segment investor: not checked\n\n- Rule: `INTAKE-SEGMENT-UNSUPPORTED` .*\n- Findings in this run: 1 open$/m);
  assert.match(seg, /^- Broker: \[ \] the segment's own rules confirmed manually/m);
  // No scope (site.yaml did not validate): the state comes from the finding; the warning is escaped.
  const report = { ...base, findings: [{ rule: 'INTAKE-STATE-UNSUPPORTED', status: 'open', evidence: { state: 'ID' } }] };
  const md = renderBrokerChecklist({ report, rules, site: null, scope: {}, support });
  assert.match(md, /^States with no engine profile: ID\./m);
  assert.match(md, /^- Operator warning: Warn \\\[x\\\]\\\(y\\\)$/m);
  assert.deepEqual(uncheckedScope(report, { states: ['TX', 'OR', 'AK'], segment: 'property_manager' }, support).map((u) => `${u.kind}:${u.value}`),
    ['state:AK', 'state:ID', 'state:OR', 'segment:property_manager']);
  assert.deepEqual(uncheckedScope({ findings: [] }, { states: ['TX'], segment: 'team' }, support), []);
  const none = renderBrokerChecklist({ report: { ...base, checks: [], findings: [] }, rules, site: null, scope: { states: ['OR'], segment: 'team' }, support });
  assert.match(none, /^- Findings in this run: none \(compliance\.state-support did not run\)$/m);
});
