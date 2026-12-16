import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../helpers/paths.js';
import { COMMANDS } from '../../packages/cli/src/commands/index.js';

const read = (...p) => fs.readFileSync(path.join(REPO_ROOT, ...p), 'utf8');
const exists = (...p) => fs.existsSync(path.join(REPO_ROOT, ...p));

test('ADR-0001 lists options (a)-(d) and is accepted', () => {
  const adr = read('docs', 'decisions', 'ADR-0001-browser-runtime.md');
  for (const opt of ['(a)', '(b)', '(c)', '(d)']) assert.ok(adr.includes(opt), `missing option ${opt}`);
  assert.match(adr, /^Status: Accepted/m);
});

test('ADR-0002..0005 exist with a status line', () => {
  const dir = path.join(REPO_ROOT, 'docs', 'decisions');
  const files = fs.readdirSync(dir);
  for (const n of ['0002', '0003', '0004', '0005']) {
    const f = files.find((x) => x.startsWith(`ADR-${n}-`) && x.endsWith('.md'));
    assert.ok(f, `ADR-${n} missing`);
    assert.match(fs.readFileSync(path.join(dir, f), 'utf8'), /^Status: /m);
  }
});

test('ADR-0005 (MCP server) lists options (a) and (b) and is accepted', () => {
  const adr = read('docs', 'decisions', 'ADR-0005-mcp-server.md');
  for (const opt of ['(a)', '(b)']) assert.ok(adr.includes(opt), `missing option ${opt}`);
  assert.match(adr, /^Status: Accepted/m);
  assert.match(adr, /^Supported protocol versions: `\d{4}-\d{2}-\d{2}`/m);
});

test('architecture.md has sections 1.1-1.6', () => {
  const arch = read('docs', 'architecture.md');
  for (let i = 1; i <= 6; i += 1) assert.match(arch, new RegExp(`^## 1\\.${i} `, 'm'), `missing 1.${i}`);
});

test('every contracts doc exists', () => {
  for (const f of ['content-model.md', 'intake-and-brief.md', 'data-files.md', 'findings-and-reports.md',
    'suppressions-and-acks.md', 'check-plugins.md', 'cli.md', 'mcp.md', 'compliance-markup.md']) {
    assert.ok(exists('docs', 'contracts', f), `docs/contracts/${f} missing`);
  }
});

test('README and cli.md list every CLI command from the registry', () => {
  const readme = read('README.md');
  const cli = read('docs', 'contracts', 'cli.md');
  for (const cmd of COMMANDS) {
    assert.ok(readme.includes(`re-engine ${cmd.name}`), `README missing ${cmd.name}`);
    assert.ok(cli.includes(`\`${cmd.name}\``), `cli.md missing ${cmd.name}`);
  }
  assert.match(readme, /^## Shared snapshot$/m);
});

test('package READMEs and MIGRATIONS.md exist', () => {
  for (const p of [['packages', 'schema', 'README.md'], ['packages', 'cli', 'README.md'],
    ['packages', 'schema', 'MIGRATIONS.md'], ['data', 'README.md'], ['knowledge', 'README.md']]) {
    assert.ok(exists(...p), `${p.join('/')} missing`);
  }
  assert.match(read('packages', 'schema', 'MIGRATIONS.md'), /^## v1 /m);
});

test('J1-4: contracts document producers, reserved fields and the authoritative site file', () => {
  const doc = (f) => read('docs', 'contracts', f).replace(/\s+/g, ' ');
  for (const f of ['data-files.md', 'check-plugins.md']) {
    assert.ok(doc(f).includes('Every rule needs a registered producer'), `${f}: producer statement missing`);
    assert.ok(doc(f).includes('builds the report\'s "Rules to confirm" section from the data') || doc(f).includes('builds "Rules to confirm" from data'), `${f}: Phase 2 rules-to-confirm statement missing`);
  }
  for (const f of ['suppressions-and-acks.md', 'intake-and-brief.md']) {
    assert.ok(doc(f).includes('`intake.acknowledgments` is reserved for onboarding decisions'), `${f}: intake.acknowledgments statement missing`);
    assert.ok(doc(f).includes('consumed by `intake validate` from Phase 2'), `${f}: Phase 2 consumer missing`);
  }
  // Phase 2 Step 2.2: the A14 paragraph now states the exclude_states split and the out-of-scope policy.
  assert.ok(doc('check-plugins.md').includes("A rule's severity never varies. A requirement whose severity differs by state is two rule ids"));
  assert.ok(doc('check-plugins.md').includes('`ctx.report()` of a rule that does not apply to the run\'s scope'));
  assert.ok(doc('check-plugins.md').includes('It is never dropped silently. Plugins call `ctx.applies(ruleId)` before reporting a scoped rule'));
  assert.ok(!doc('check-plugins.md').includes('defines two rule ids with `applies_to.states`'), 'old A14 claim still present');
  assert.ok(!doc('data-files.md').includes('`applies_to` is advisory in Phase 1'), 'Phase 1 advisory paragraph replaced in Step 2.2');
  assert.ok(doc('data-files.md').includes('`exclude_states` lists states it does not apply to'));
  assert.ok(doc('data-files.md').includes('rejects a finding for a rule outside the run\'s scope as a plugin bug (`CHECK-CRASHED`, exit 2'));
  // Phase 2 Step 2.3: page kinds are defined in compliance-markup.md (the "reserved" sentence is replaced).
  assert.ok(doc('data-files.md').includes('`applies_to.pages` lists page kinds'));
  assert.ok(!doc('data-files.md').includes('`applies_to.pages` is reserved until'), 'old reserved sentence still present');
  assert.ok(!doc('check-plugins.md').includes('reserved until the Phase 2 compliance-markup contract defines page kinds'), 'old reserved sentence still present');
  assert.ok(doc('check-plugins.md').includes('`rulePagesInclude(rule, pageKind(page))`'));
  for (const f of ['content-model.md', 'intake-and-brief.md']) {
    assert.ok(doc(f).includes('after scaffolding, `content/site/site.yaml` is authoritative for builds and `check`'), `${f}: authoritative statement missing`);
    assert.ok(doc(f).includes('Phase 2 identity checks (team name, state identity elements) run on site content as well as on intake'), `${f}: identity check statement missing`);
  }
});

test('J1-9: architecture phases, fixture dirs, README --format sentence and report_version policy', () => {
  const arch = read('docs', 'architecture.md');
  assert.match(arch, /lead-handler\/\s+\(Phase 6\)/);
  assert.match(arch, /quality\/\s+\(Phase 3\)/);
  assert.match(arch, /compliance\/\s+\(Phase 2\)/);
  assert.match(arch, /template\/\s+\(Phase 4\)/);
  assert.match(arch, /skills\/\s+examples\/\s+\(Phase 7\)/);
  assert.ok(!arch.includes('clients/ (minimal'), 'architecture.md lists a nonexistent clients/minimal');
  assert.match(read('data', 'README.md'), /`quality\/` \(Phase 3\)/);
  // README's --format sentence matches the commands that accept --format.
  const readme = read('README.md');
  const withFormat = COMMANDS.filter((c) => Object.hasOwn(c.options, 'format')).map((c) => c.name);
  const without = COMMANDS.filter((c) => !Object.hasOwn(c.options, 'format')).map((c) => c.name);
  assert.deepEqual(without, ['help']);
  assert.ok(withFormat.length === COMMANDS.length - 1);
  assert.ok(readme.includes('Every command except `help` takes `--format md|json` and `--out-dir DIR`.'));
  assert.ok(!readme.includes('All commands take `--format'));
  const intake = read('docs', 'contracts', 'intake-and-brief.md').replace(/\s+/g, ' ');
  assert.ok(intake.includes('brokerage* (licensed_name, assumed_names, license_number, phone, address, website, supervising_broker)'));
  const fr = read('docs', 'contracts', 'findings-and-reports.md').replace(/\s+/g, ' ');
  assert.ok(fr.includes('`report_version` policy: new optional keys and new `kind` values keep `report_version: 1`; removing or renaming keys'));
});

test('J2-2: only compliance-domain data can make a release stale', () => {
  const doc = read('docs', 'contracts', 'data-files.md').replace(/\s+/g, ' ');
  assert.ok(doc.includes('Only compliance-domain data can make a release stale'));
  // Phase 2 Step 6.2 did the per-site scoping that Phase 1 announced here.
  assert.ok(doc.includes('Only rules that apply to the site count: `applies_to` is matched against the site\'s license states and segment'));
  assert.ok(doc.includes('a stale CA-only rule or `states/CA.yaml` header does not block a TX site\'s release'));
  assert.ok(!doc.includes('scoping of the gate follows in Phase 2'), 'old "follows in Phase 2" sentence still present');
  assert.ok(!doc.includes('`compliance` and `quality` can make a release stale'), 'old quality-gate sentence still present');
});

test('J2-3: architecture.md says where test/browser, test/e2e and test/template run', () => {
  const arch = read('docs', 'architecture.md').replace(/\s+/g, ' ');
  assert.ok(arch.includes('`test/browser` runs under `npm run test:browser`, `test/e2e` under `npm run test:e2e`'));
  assert.ok(arch.includes('Phase 4 must wire `test/template` into one of the three DoD scripts (`test`, `test:browser`, `test:e2e`)'));
  assert.ok(!arch.includes('they get their own scripts'), 'old sentence still present');
});

test('J2-4: rule counts in architecture.md and the Phase 1 CHANGELOG entry match core-rules.yaml', async () => {
  const { parse } = await import('yaml');
  const n = parse(read('data', 'engine', 'core-rules.yaml')).rules.length;
  const counts = (text) => [...text.replace(/\s+/g, ' ').matchAll(/(\d+) (?:engine )?rules/g)].map((m) => Number(m[1]));
  const changelog = read('CHANGELOG.md');
  const phase1 = changelog.slice(changelog.indexOf('Phase 1'), (changelog.indexOf('\n## ', changelog.indexOf('Phase 1')) + 1 || changelog.length + 1) - 1);
  const inChangelog = counts(phase1);
  assert.ok(inChangelog.length > 0, 'CHANGELOG Phase 1 entry states no rule count');
  for (const c of [...inChangelog, ...counts(read('docs', 'architecture.md'))]) assert.equal(c, n);
});

test('J2-10: suppressions-and-acks.md explains duplicate-id suffixes', () => {
  const doc = read('docs', 'contracts', 'suppressions-and-acks.md').replace(/\s+/g, ' ');
  assert.ok(doc.includes('`RULE#h` matches only the first duplicate and `RULE#h-2` only the second'));
  assert.ok(doc.includes('Suffixes follow report sort order, so they are not line-independent'));
  assert.ok(doc.includes('To cover every duplicate, use a `file` or `page` target instead of a finding id'));
});

test('J4-2: both contracts state how targets match a bucket overflow, the finding-id case included', () => {
  const sa = read('docs', 'contracts', 'suppressions-and-acks.md').replace(/\s+/g, ' ');
  assert.ok(sa.includes("a `finding` target, or an acknowledgment by id, covers it only by naming the overflow's own id"));
  assert.ok(sa.includes('a `selector` target never does (the overflow stays open: fail closed)'));
  assert.ok(sa.includes('Cover a saturated bucket with a `file` or `page` target'));
  assert.ok(sa.includes('`SUPPRESSION-UNUSED` (or `ACK-UNUSED`)'));
  const fr = read('docs', 'contracts', 'findings-and-reports.md').replace(/\s+/g, ' ');
  assert.ok(fr.includes("a `finding` target (or an acknowledgment by id) matches an overflow only by naming the overflow's own id"));
});

test('J4-3: findings-and-reports.md and data-files.md state the too-many-schema-errors rule', () => {
  const s = 'If a document has too many schema errors to list, validation stops and the file gets one schema blocker at its root naming its longest list (for `suppressions.yaml`, the usual malformed-file engine error naming the file).';
  const fr = read('docs', 'contracts', 'findings-and-reports.md').replace(/\s+/g, ' ');
  assert.ok(fr.includes(s));
  assert.ok(fr.includes('A large number of findings never crashes the CLI.'));
  assert.ok(read('docs', 'contracts', 'data-files.md').replace(/\s+/g, ' ').includes(s));
});

test('Step 2.3: compliance-markup.md defines every page kind, the marks and the applies_to.pages use; architecture links it', async () => {
  const { PAGE_KINDS } = await import('../../packages/schema/src/index.js');
  const doc = read('docs', 'contracts', 'compliance-markup.md');
  const flat = doc.replace(/\s+/g, ' ');
  for (const k of PAGE_KINDS.filter((x) => x !== 'all')) assert.ok(doc.includes(`| \`${k}\` |`), `page kind ${k} missing from the table`);
  for (const m of ['data-re-contact', 'data-re-identity', 'data-re-required-link', 'data-re-idx', 'data-re-sold-role',
    'data-re-altered', 'data-re-original-link', 'data-re-consent', 'data-re-eho', 'data-re-realtor-footnote', 'data-re-block-r',
    '<meta name="re-page-kind"']) {
    assert.ok(doc.includes(m), `${m} missing`);
  }
  assert.ok(flat.includes('the check runner never filters findings by page'));
  assert.ok(flat.includes('`requirementsFor({ states, segment, pageKind })`'));
  assert.ok(flat.includes('## Which phase renders each mark'));
  assert.ok(read('docs', 'architecture.md').includes('`docs/contracts/compliance-markup.md`'));
});

test('Step 2.4: contracts document checklist-only and later-phase rules, the reserved producer ids and rules_to_confirm[].reason', () => {
  const doc = (f) => read('docs', 'contracts', f).replace(/\s+/g, ' ');
  for (const f of ['data-files.md', 'check-plugins.md']) {
    for (const s of ['engine.checklist', 'deferred: { phase, reason }', '`browser.prominence`', '`compliance.legal-pages`', '`checked from Phase N`']) {
      assert.ok(doc(f).includes(s), `${f}: ${s} missing`);
    }
  }
  assert.match(read('docs', 'contracts', 'data-files.md'), /^## Producers$/m);
  assert.ok(doc('data-files.md').includes('| `deferred` | optional `{ phase, reason }`'));
  assert.ok(doc('data-files.md').includes('A checklist-only rule (`check: engine.checklist`) has severity `info`'));
  assert.ok(doc('findings-and-reports.md').includes('`{ id, description, confidence, verify_note, sources[], reason? }`'));
  assert.ok(doc('findings-and-reports.md').includes('`checklist-only` or `checked from Phase N`'));
  assert.ok(!doc('check-plugins.md').includes('Phase 2 defines how rules whose producer arrives in a later phase'), 'old Phase 2 promise still present');
});

test('Step 2.5: content model and intake contracts document mls.profile and MLS-PROFILE-UNKNOWN', () => {
  const doc = (f) => read('docs', 'contracts', f).replace(/\s+/g, ' ');
  assert.match(read('docs', 'contracts', 'content-model.md'), /^## MLS profile \(`mls\.profile`, Phase 2\)$/m);
  for (const f of ['content-model.md', 'intake-and-brief.md']) {
    for (const s of ['`mls.profile`', '`strict-default`', '`MLS-PROFILE-UNKNOWN`', '`/mls/profile`']) assert.ok(doc(f).includes(s), `${f}: ${s} missing`);
  }
  assert.ok(doc('content-model.md').includes('mls* (names, idx_vendor, profile)'));
  assert.ok(doc('intake-and-brief.md').includes('mls* (names, idx_vendor, display_rules_received, profile)'));
  assert.ok(doc('data-files.md').includes('Sites and intakes select a profile by this `meta.id` in `mls.profile`'));
});
