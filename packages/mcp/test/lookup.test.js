// Step 6.5: the MCP lookup tools. Spawned tests speak the wire protocol through
// test/helpers/stdio-client.js with the clock pinned; in-process tests call the handlers directly for
// the argument-error branches. The lookups wrap the same functions the checks use: the team-name verdict
// over the shared case table, requirements filtered by the rule registry, the fair-housing matcher, and a
// rule's own metadata and sources.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { CONFIDENCES } from '@website-engine/schema';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { DEFAULT_NOW } from '../../../test/helpers/run-cli.js';
import { startServer } from './helpers/stdio-client.js';
import { TOOLS } from '../src/tools/index.js';
import { LOOKUP_TOOLS, answerResult } from '../src/tools/lookup.js';

const ENV = { RE_ENGINE_NOW: DEFAULT_NOW };
const INIT = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'lookup-test', version: '0.0.0' } };
const DISCLAIMER = 'Compliance checklist for review by your broker of record. Not legal advice.';
const CASES = parse(fs.readFileSync(fixture('compliance', 'team-name-cases.yaml'), 'utf8')).cases;
const HARBOR = fixture('clients', 'harbor-solo-tx');
const MINIMAL = fixture('html', 'minimal');

async function started() {
  const c = startServer({ env: ENV });
  const init = await c.request('initialize', INIT);
  assert.equal(init.result.serverInfo.name, 'website-engine');
  c.notify('notifications/initialized');
  return c;
}

/** Call a tool over stdio; assert it succeeded and return its structured answer. */
async function answerOver(c, name, args) {
  const { result } = await c.request('tools/call', { name, arguments: args });
  assert.equal(result.isError, undefined, `${name}: ${result.content?.[0]?.text}`);
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent, 'text and structuredContent agree');
  return result.structuredContent;
}

/** Every answer starts with the broker-review line and cites each rule with confidence and sources. */
function assertCited(a) {
  assert.equal(Object.keys(a)[0], 'disclaimer');
  assert.equal(a.disclaimer, DISCLAIMER);
  assert.ok(a.data_versions && typeof a.data_versions === 'object', 'carries the data versions');
  const rules = a.rules ?? a.requirements ?? (a.rule && typeof a.rule === 'object' ? [a.rule] : []);
  for (const r of rules) {
    assert.match(r.id, /^[A-Z0-9-]+$/);
    assert.ok(CONFIDENCES.includes(r.confidence), `${r.id} confidence ${r.confidence}`);
    assert.ok(Array.isArray(r.sources) && r.sources.length > 0, `${r.id} has sources`);
  }
}

// ---------------------------------------------------------------- spawned server (wire protocol)

test('stdio: team_name_check matches the team-name case table for every row', async () => {
  const c = await started();
  try {
    assert.equal(CASES.length, 7);
    for (const k of CASES) {
      const a = await answerOver(c, 'team_name_check', { state: k.state, name: k.name, surnames: k.surnames });
      assertCited(a);
      assert.equal(a.rule, k.rule, `${k.state} "${k.name}"`);
      assert.equal(a.ok, k.ok, `${k.state} "${k.name}": ${JSON.stringify(a.problems)}`);
      assert.deepEqual(a.rules.map((r) => r.id), [k.rule]);
      if (k.ok) assert.deepEqual(a.problems, []);
      else assert.ok(a.problems.length > 0 && a.fix.length > 10, 'names the problem and the rule fix');
    }
    // A state with no profile: no verdict, a manual-review note.
    const none = await answerOver(c, 'team_name_check', { state: 'OR', name: 'Rivera Team' });
    assertCited(none);
    assert.equal(none.ok, null);
    assert.deepEqual(none.rules, []);
    assert.match(none.note, /broker of record/);
  } finally {
    await c.close();
  }
});

test('stdio: compliance_requirements for TX solo_agent home includes the TX links and no CA rule', async () => {
  const c = await started();
  try {
    const a = await answerOver(c, 'compliance_requirements', { states: ['TX'], segment: 'solo_agent', page_kind: 'home' });
    assertCited(a);
    const ids = a.requirements.map((r) => r.id);
    assert.ok(ids.includes('TX-IABS-LINK'), 'TX-IABS-LINK');
    assert.ok(ids.includes('TX-CPN-LINK'), 'TX-CPN-LINK');
    assert.ok(ids.includes('REGZ-RATE-NO-APR'), 'REGZ-RATE-NO-APR (every page kind; review round 3, C18)');
    assert.deepEqual(ids.filter((id) => id.startsWith('CA-')), []);
    assert.deepEqual(ids, [...ids].sort(), 'sorted by id');
    assert.deepEqual(a.state_support.supported, ['TX']);
    assert.deepEqual(a.state_support.unsupported, []);
    for (const r of a.requirements) assert.equal(r.domain, 'compliance');

    // An unsupported state is named with the manual-review warning.
    const or = await answerOver(c, 'compliance_requirements', { states: ['OR'] });
    assert.deepEqual(or.state_support.unsupported, ['OR']);
    assert.equal(typeof or.state_support.warning, 'string');
  } finally {
    await c.close();
  }
});

test('stdio: fair_housing_lint flags "perfect for empty nesters" with reason and alternatives, not "family room"', async () => {
  const c = await started();
  try {
    const a = await answerOver(c, 'fair_housing_lint', { text: 'Perfect for empty nesters, with a big family room.' });
    assertCited(a);
    assert.equal(a.flags.length, 1, JSON.stringify(a.flags));
    const [f] = a.flags;
    assert.equal(f.phrase.toLowerCase(), 'empty nesters');
    assert.equal(f.rule, 'FH-OCCUPANTS');
    assert.ok(f.reason.length > 20, 'gives the reason');
    assert.ok(f.alternatives.length > 0, 'gives alternatives');
    assert.equal(typeof f.confidence, 'string');
    assert.ok(!a.flags.some((x) => /family room/i.test(x.phrase)), 'family room is a room, not a preference');
    assert.match(a.note, /not exhaustive/);

    const clean = await answerOver(c, 'fair_housing_lint', { text: 'Three bedrooms and a big family room.' });
    assert.deepEqual(clean.flags, []);
    assert.deepEqual(clean.rules, []);
  } finally {
    await c.close();
  }
});

test('stdio: rule_info returns CA-ALTERED-IMAGE with its sources; an unknown id is a tool error', async () => {
  const c = await started();
  try {
    const a = await answerOver(c, 'rule_info', { id: 'CA-ALTERED-IMAGE' });
    assertCited(a);
    assert.equal(a.rule.id, 'CA-ALTERED-IMAGE');
    assert.ok(a.rule.sources.length > 0);
    for (const s of a.rule.sources) assert.ok(s.url || s.ref, 'each source has a url or ref');
    assert.ok(a.rule.knowledge.includes('knowledge/compliance/altered-images.md'));

    const { result } = await c.request('tools/call', { name: 'rule_info', arguments: { id: 'NO-SUCH-RULE' } });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /unknown rule id "NO-SUCH-RULE"/);
  } finally {
    await c.close();
  }
});

test('stdio: every listed tool, validate and check included, answers a valid call without failing', async () => {
  const ARGS = {
    data_validate: {},
    data_stale: { paths: [path.join(REPO_ROOT, 'data')] },
    intake_validate: { file: path.join(HARBOR, 'intake.yaml') },
    brief_validate: { file: path.join(HARBOR, 'brief.yaml') },
    content_validate: { site_dir: HARBOR },
    check: { dist: MINIMAL, site: HARBOR },
    compliance_requirements: { states: ['CA', 'TX'] },
    team_name_check: { state: 'CA', name: 'Rivera Group', surnames: ['Rivera'] },
    fair_housing_lint: { text: 'A sunny two-bedroom near the park.' },
    rule_info: { id: 'TX-IABS-LINK' },
  };
  const c = await started();
  try {
    const { result } = await c.request('tools/list');
    const names = result.tools.map((t) => t.name);
    assert.deepEqual([...names].sort(), Object.keys(ARGS).sort(), 'the test calls every listed tool');
    for (const name of names) {
      const { result: res } = await c.request('tools/call', { name, arguments: ARGS[name] });
      assert.notEqual(res.isError, true, `${name}: ${res.content?.[0]?.text}`);
      assert.ok(res.structuredContent, `${name} returns structured content`);
    }
  } finally {
    await c.close();
  }
});

// ---------------------------------------------------------------- registry and in-process handlers

const tool = (name) => TOOLS.find((t) => t.name === name);

test('lookup registry: four read-only tools with cliCommand null, each in TOOLS', () => {
  assert.deepEqual(LOOKUP_TOOLS.map((t) => t.name), ['compliance_requirements', 'team_name_check', 'fair_housing_lint', 'rule_info']);
  for (const t of LOOKUP_TOOLS) {
    assert.equal(t.cliCommand, null);
    assert.equal(tool(t.name), t);
    assert.equal(t.annotations.readOnlyHint, true);
    assert.equal(t.annotations.openWorldHint, false);
    assert.match(t.description, /broker of record/);
    assert.match(t.description, /writes nothing/);
    // A lookup takes no path argument: it reads only the engine's own data.
    for (const [k, v] of Object.entries(t.inputSchema.properties)) assert.doesNotMatch(`${k} ${v.description}`, /\bpath\b|\bdir\b|\bfile\b/i, `${t.name}.${k}`);
  }
});

test('answerResult: JSON text and the same structured content', () => {
  const r = answerResult({ disclaimer: DISCLAIMER, n: 1 });
  assert.deepEqual(JSON.parse(r.content[0].text), r.structuredContent);
  assert.equal(r.isError, undefined);
});

test('in-process: bad arguments are tool errors (isError), never thrown', async () => {
  process.env.RE_ENGINE_NOW ??= DEFAULT_NOW;
  const bad = [
    ['compliance_requirements', {}, /missing required argument states/],
    ['compliance_requirements', { states: 'TX' }, /states must be an array of strings/],
    ['compliance_requirements', { states: [] }, /states/],
    ['compliance_requirements', { states: ['Texas'] }, /two-letter|state/i],
    ['compliance_requirements', { states: ['TX'], segment: 3 }, /segment must be a string/],
    ['compliance_requirements', { states: ['TX'], segment: 'pirate' }, /segment/],
    ['compliance_requirements', { states: ['TX'], page_kind: 'basement' }, /page/i],
    ['compliance_requirements', { states: ['TX'], extra: 1 }, /extra/],
    ['team_name_check', { name: 'Rivera Team' }, /missing required argument state/],
    ['team_name_check', { state: 'CA', name: 'Rivera Team', surnames: [1] }, /surnames must be an array of strings/],
    ['team_name_check', { state: 'CA', name: '' }, /name must be a non-empty team name/],
    ['fair_housing_lint', {}, /missing required argument text/],
    ['fair_housing_lint', { text: 42 }, /text must be a string/],
    ['rule_info', { id: 'NOPE' }, /unknown rule id "NOPE"/],
    ['rule_info', [], /arguments must be an object/],
  ];
  for (const [name, args, re] of bad) {
    const res = await tool(name).handler(args);
    assert.equal(res.isError, true, `${name} ${JSON.stringify(args)}`);
    assert.match(res.content[0].text, re, `${name} ${JSON.stringify(args)}`);
  }
});

test('in-process: optional arguments may be null or absent', async () => {
  process.env.RE_ENGINE_NOW ??= DEFAULT_NOW;
  const a = (await tool('compliance_requirements').handler({ states: ['WA'], segment: null, page_kind: null })).structuredContent;
  assert.ok(a.requirements.some((r) => r.id.startsWith('WA-')));
  const t = (await tool('team_name_check').handler({ state: 'NY', name: 'Rivera Team', surnames: null })).structuredContent;
  assert.equal(t.ok, true);
});

test('in-process: rule_info returns REGZ-RATE-NO-APR as a confirm with its rate_statements param', async () => {
  process.env.RE_ENGINE_NOW ??= DEFAULT_NOW;
  const a = (await tool('rule_info').handler({ id: 'REGZ-RATE-NO-APR' })).structuredContent;
  assertCited(a);
  assert.equal(a.rule.id, 'REGZ-RATE-NO-APR');
  assert.equal(a.rule.severity, 'confirm');
  assert.ok(Array.isArray(a.rule.params.rate_statements) && a.rule.params.rate_statements.includes('rates from #%'), 'rate_statements param');
});

// Step 7.3 (D-019): the -UNMARKED confirm twins are rules like any other, so the lookups show them before any check
// reports them.
test('in-process: rule_info returns REGZ-TRIGGER-UNMARKED as a confirm citing §1026.24(d), with no params', async () => {
  process.env.RE_ENGINE_NOW ??= DEFAULT_NOW;
  const a = (await tool('rule_info').handler({ id: 'REGZ-TRIGGER-UNMARKED' })).structuredContent;
  assertCited(a);
  assert.equal(a.rule.id, 'REGZ-TRIGGER-UNMARKED');
  assert.deepEqual([a.rule.severity, a.rule.confidence, a.rule.check, a.rule.params], ['confirm', 'primary', 'compliance.reg-z', null]);
  assert.ok(a.rule.sources.some((s) => s.locator === '§1026.24(d)' && /consumerfinance\.gov/.test(s.url)), JSON.stringify(a.rule.sources));
  assert.ok(a.rule.knowledge.includes('knowledge/compliance/overview.md'));
  assert.equal(a.data_versions['reg-z-triggers'], 6);
});

test('in-process: compliance_requirements for TX lists TX-LICENSE-TITLE-UNMARKED and the national twins, and no CA, FL or NY twin', async () => {
  process.env.RE_ENGINE_NOW ??= DEFAULT_NOW;
  const a = (await tool('compliance_requirements').handler({ states: ['TX'] })).structuredContent;
  assertCited(a);
  const twins = a.requirements.filter((r) => r.id.endsWith('-UNMARKED'));
  assert.deepEqual(twins.map((r) => r.id), [
    'CONSENT-SMS-DISCLOSURE-UNMARKED', 'LISTING-SOLD-ROLE-UNMARKED', 'LISTING-STATUS-LABEL-UNMARKED', 'NAR-12-7-UNMARKED',
    'REGZ-TRIGGER-UNMARKED', 'TX-LICENSE-TITLE-UNMARKED',
  ]);
  for (const r of twins) assert.deepEqual([r.severity, r.confidence], ['confirm', 'primary'], r.id);
});

test('lookups write nothing: the repo tree is unchanged after every lookup call', async () => {
  process.env.RE_ENGINE_NOW ??= DEFAULT_NOW;
  const snapshot = () => ['data', 'knowledge'].flatMap((d) => fs.readdirSync(path.join(REPO_ROOT, d), { recursive: true })
    .map((f) => { const p = path.join(REPO_ROOT, d, f); const s = fs.statSync(p); return `${p}:${s.size}:${s.mtimeMs}`; })).sort();
  const before = snapshot();
  await tool('compliance_requirements').handler({ states: ['CA', 'FL', 'NY'] });
  await tool('team_name_check').handler({ state: 'FL', name: 'Rivera Realty Team' });
  await tool('fair_housing_lint').handler({ text: 'Ideal for students.' });
  await tool('rule_info').handler({ id: 'FH-OCCUPANTS' });
  assert.deepEqual(snapshot(), before);
});
