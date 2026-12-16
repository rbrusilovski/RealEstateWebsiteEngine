// compliance.team-name (Phase 2 Step 3.2): the roadmap's team-name table against the state profiles in
// data/compliance/states/, and the plugin in intake validate, content validate and check --site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { z } from '@website-engine/schema';
import { loadEngineData } from '../src/data/load-data.js';
import {
  checkTeamName, teamNameProblems, teamNameRuleFor, surnameOf, words, TEAM_NAME_RULES, teamName,
} from '../src/checks/compliance/team-name.js';
import { defaultPlugins } from '../src/checks/index.js';
import { runCli } from '../../../test/helpers/run-cli.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';

const data = loadEngineData(REPO_ROOT, { now: new Date('2026-12-15T12:00:00Z') });
const CASES = parse(fs.readFileSync(fixture('compliance', 'team-name-cases.yaml'), 'utf8')).cases;

test('the case table is the roadmap table (seven cases)', () => {
  assert.deepEqual(CASES.map((c) => [c.state, c.name, c.ok]), [
    ['CA', 'Rivera Group', true], ['CA', 'Rivera Brokerage Team', false], ['TX', 'Rivera Associates', false],
    ['FL', 'Rivera Realty Team', false], ['NY', 'Rivera Group', false], ['NY', 'Rivera Team', true],
    ['WA', 'Rivera Realty', false],
  ]);
});

for (const c of CASES) {
  test(`team-name table: ${c.state} "${c.name}" is ${c.ok ? 'ok' : 'not allowed'} under ${c.rule}`, () => {
    const v = checkTeamName({ state: c.state, name: c.name, surnames: c.surnames, rules: data.rules });
    assert.equal(v.rule, c.rule, 'cites the state team-name rule');
    assert.equal(v.ok, c.ok, JSON.stringify(v.problems));
    if (c.ok) assert.deepEqual(v.problems, []);
    else {
      assert.ok(v.problems.length > 0);
      assert.equal(v.severity, 'blocker');
      assert.ok(v.fix && v.fix.length > 10, 'carries the rule fix');
    }
    // The rule comes from the state's own profile file.
    const rule = data.rules.get(c.rule);
    assert.equal(rule.file, `data/compliance/states/${c.state}.yaml`);
    assert.deepEqual(rule.applies_to.states, [c.state]);
  });
}

test('team-name problems name the reason for each failing table case', () => {
  const codes = (state, name, surnames) => checkTeamName({ state, name, surnames, rules: data.rules }).problems.map((p) => [p.code, p.term ?? null]);
  assert.deepEqual(codes('CA', 'Rivera Brokerage Team', ['Rivera']), [['banned-term', 'brokerage']]);
  assert.deepEqual(codes('TX', 'Rivera Associates', ['Rivera']), [['banned-term', 'associates'], ['missing-required-term', null]]);
  assert.deepEqual(codes('FL', 'Rivera Realty Team', ['Rivera']), [['banned-term', 'realty']]);
  assert.deepEqual(codes('NY', 'Rivera Group', ['Rivera']), [['banned-term', 'group'], ['missing-required-term', null]]);
  assert.deepEqual(codes('WA', 'Rivera Realty', ['Rivera']), [['banned-term', 'realty']]);
});

test('rule details: CA surname, TX ending, FL multi-word and dotted terms, plurals, unsupported state', () => {
  const v = (state, name, surnames = []) => checkTeamName({ state, name, surnames, rules: data.rules });
  // CA needs a member's surname.
  assert.deepEqual(v('CA', 'Coastline Group', ['Rivera']).problems.map((p) => p.code), ['missing-surname']);
  assert.deepEqual(v('CA', 'Coastline Group', []).problems.map((p) => p.code), ['missing-surname']);
  assert.equal(v('CA', 'Banerjee & Rivera Associates', ['Rivera', 'Banerjee']).ok, true);
  assert.deepEqual(v('CA', 'Rivera Brokers Group', ['Rivera']).problems.map((p) => p.term), ['broker'], 'plural of a banned word');
  // TX: team or group must be the last word.
  assert.deepEqual(v('TX', 'Team Rivera', ['Rivera']).problems.map((p) => p.code), ['required-term-not-at-end']);
  assert.equal(v('TX', 'The Rivera Team', ['Rivera']).ok, true);
  assert.equal(v('TX', 'Rivera Group', ['Rivera']).ok, true);
  // FL: phrases and dotted abbreviations; "team" or "group" is allowed, not required.
  assert.deepEqual(v('FL', 'Rivera Real Estate Group').problems.map((p) => p.term), ['real estate']);
  assert.deepEqual(v('FL', 'Rivera Team, Inc.').problems.map((p) => p.term), ['inc.']);
  assert.deepEqual(v('FL', 'Rivera Team LLP').problems.map((p) => p.term), ['llp'], 'LLP is not also reported as LP');
  assert.equal(v('FL', 'Rivera Collective').ok, true);
  assert.equal(v('FL', 'Realtyline Team').ok, true, 'a banned word inside a longer word is not flagged');
  // NY: "associate" also catches "Associates".
  assert.deepEqual(v('NY', 'Rivera Associates Team').problems.map((p) => p.term), ['associate']);
  // WA: entity and office terms.
  assert.deepEqual(v('WA', 'Solberg Homes LLC').problems.map((p) => p.term), ['llc']);
  assert.equal(v('WA', 'Solberg Homes').ok, true);
  // A state with no team-name rule: no verdict, the broker confirms.
  assert.deepEqual(v('OR', 'Rivera Realty'), { state: 'OR', name: 'Rivera Realty', ok: null, rule: null, severity: null, problems: [], fix: null });
  assert.equal(teamNameRuleFor('ca', data.rules.all()).id, 'CA-TEAM-NAME', 'lower-case state and a plain rule array');
});

test('helpers: words and surnames', () => {
  assert.deepEqual(words('Corp. & Real-Estate Équipe'), ['corp', 'real', 'estate', 'equipe']);
  assert.equal(surnameOf('Lucia Rivera'), 'Rivera');
  assert.equal(surnameOf('Theo Banerjee Jr.'), 'Banerjee');
  assert.equal(surnameOf('Ana Garcia-Lopez III'), 'Garcia-Lopez');
  assert.equal(surnameOf('TODO: the full licensed name'), null);
  assert.equal(surnameOf(''), null);
  assert.equal(surnameOf(undefined), null);
  assert.deepEqual(teamNameProblems(undefined, 'Anything'), []);
});

test('the plugin declares one team-name rule per supported state and validates their params', () => {
  assert.ok(defaultPlugins.includes(teamName));
  assert.deepEqual(teamName.commands, ['intake-validate', 'content-validate', 'check']);
  assert.deepEqual(TEAM_NAME_RULES.map((id) => data.rules.get(id).check), TEAM_NAME_RULES.map(() => 'compliance.team-name'));
  const schema = teamName.paramsSchemas['TX-TEAM-NAME'](z);
  for (const id of TEAM_NAME_RULES) assert.equal(teamName.paramsSchemas[id](z).safeParse(data.rules.get(id).params).success, true, id);
  assert.equal(schema.safeParse({ required_at_end: true, banned: ['x'] }).success, false, 'required_at_end needs required_any');
  assert.equal(schema.safeParse({ allowed: ['team'] }).success, false, 'a rule must require or ban something');
  assert.equal(schema.safeParse({ banned: ['x'], extra: 1 }).success, false, 'unknown keys are refused');
});

// ---------------------------------------------------------------------------------------------------------
// The plugin through the CLI

function withCopy(src, fn) {
  const dest = copyFixture(src, 're-team-name-');
  try { return fn(dest); } finally { removeCopy(dest); }
}

const rulesOf = (report) => report.findings.filter((f) => f.check === 'compliance.team-name').map((f) => f.rule);

test('intake validate: a CA intake with a banned team name exits 1 citing CA-TEAM-NAME at /team/name', () => {
  withCopy(fixture('clients', 'cove-team-ca'), (dir) => {
    const ok = runCli(['intake', 'validate', path.join(dir, 'intake.yaml'), '--format', 'json']);
    assert.equal(ok.code, 0, ok.stdout);
    assert.ok(ok.json().checks.some((c) => c.id === 'compliance.team-name' && c.status === 'ran'));
    editYaml(path.join(dir, 'intake.yaml'), (doc) => doc.setIn(['team', 'name'], 'Rivera Brokerage Team'));
    const r = runCli(['intake', 'validate', path.join(dir, 'intake.yaml'), '--format', 'json']);
    assert.equal(r.code, 1, r.stdout);
    const f = r.json().findings.find((x) => x.rule === 'CA-TEAM-NAME');
    assert.equal(f.severity, 'blocker');
    assert.equal(f.location.root, 'input');
    assert.equal(f.location.field, '/team/name');
    assert.match(f.message, /Rivera Brokerage Team.*CA-TEAM-NAME.*banned term "brokerage"/);
    assert.deepEqual(f.evidence, { state: 'CA', name: 'Rivera Brokerage Team', problems: [{ code: 'banned-term', term: 'brokerage' }] });
    assert.equal(f.non_suppressible, true);
  });
});

test('intake validate: a CA intake whose team name has no member surname fails; a TODO team name is left to the TODO check', () => {
  withCopy(fixture('clients', 'cove-team-ca'), (dir) => {
    const file = path.join(dir, 'intake.yaml');
    editYaml(file, (doc) => doc.setIn(['team', 'name'], 'Coastline Group'));
    const r = runCli(['intake', 'validate', file, '--format', 'json']);
    assert.equal(r.code, 1);
    assert.deepEqual(r.json().findings.find((x) => x.rule === 'CA-TEAM-NAME').evidence.problems, [{ code: 'missing-surname' }]);
    editYaml(file, (doc) => doc.setIn(['team', 'name'], 'TODO: the registered team name'));
    const t = runCli(['intake', 'validate', file, '--format', 'json']);
    assert.deepEqual(rulesOf(t.json()), []);
  });
});

test('intake validate: a CA and TX team is checked against both states, and only failing states are reported', () => {
  withCopy(fixture('clients', 'cove-team-ca'), (dir) => {
    const file = path.join(dir, 'intake.yaml');
    editYaml(file, (doc) => {
      doc.setIn(['license_states'], doc.createNode(['CA', 'TX']));
      doc.setIn(['team', 'name'], 'Rivera Associates Group');
    });
    const r = runCli(['intake', 'validate', file, '--format', 'json']);
    assert.deepEqual(rulesOf(r.json()), ['TX-TEAM-NAME'], r.stdout);
    assert.equal(r.code, 1);
  });
});

test('content validate and check --site read site.yaml identity.team.name (fl-team-banned-word, wa-realty-brand)', () => {
  for (const [name, rule] of [['fl-team-banned-word', 'FL-TEAM-NAME'], ['wa-realty-brand', 'WA-TEAM-NAME']]) {
    const site = fixture('html', 'compliance', name, 'site');
    const cv = runCli(['content', 'validate', site, '--format', 'json']);
    assert.equal(cv.code, 1, `${name}: ${cv.stdout.slice(0, 1500)}`);
    assert.deepEqual(cv.json().findings.filter((f) => f.severity === 'blocker' || f.severity === 'confirm').map((f) => f.rule), [rule]);
    const f = cv.json().findings.find((x) => x.rule === rule);
    assert.equal(f.location.root, 'site');
    assert.equal(f.location.file, 'content/site/site.yaml');
    assert.equal(f.location.field, '/identity/team/name');
    assert.ok(Number.isInteger(f.location.line));
    const ck = runCli(['check', fixture('html', 'compliance', name, 'dist'), '--site', site, '--format', 'json']);
    assert.equal(ck.code, 1);
    assert.deepEqual(rulesOf(ck.json()), [rule]);
  }
});

test('good clients pass: every base client validates, and harbor (no team) and tx-good are unaffected', () => {
  for (const c of ['cove-team-ca', 'palmetto-team-fl', 'hudson-team-ny', 'cascade-solo-wa', 'willamette-solo-or', 'harbor-solo-tx']) {
    const i = runCli(['intake', 'validate', fixture('clients', c, 'intake.yaml'), '--format', 'json']);
    assert.deepEqual(rulesOf(i.json()), [], `${c} intake`);
    const s = runCli(['content', 'validate', fixture('clients', c), '--format', 'json']);
    assert.deepEqual(rulesOf(s.json()), [], `${c} content`);
  }
  const r = runCli(['check', fixture('html', 'compliance', 'tx-good', 'dist'), '--site', fixture('clients', 'harbor-solo-tx'), '--format', 'json']);
  assert.equal(r.code, 0);
  assert.equal(r.json().checks.find((c) => c.id === 'compliance.team-name').findings, 0);
});

test('check without --site runs the plugin with nothing to read: no finding', () => {
  const r = runCli(['check', fixture('html', 'compliance', 'tx-good', 'dist'), '--format', 'json']);
  assert.equal(r.code, 0);
  const entry = r.json().checks.find((c) => c.id === 'compliance.team-name');
  assert.equal(entry.status, 'ran');
  assert.equal(entry.findings, 0);
});
