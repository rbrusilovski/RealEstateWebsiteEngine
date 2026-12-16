# Roadmap Phase 2: Compliance rules data and compliance checks

## Goal
Encode the niche report's compliance rules as cited, versioned data under `data/compliance/`, check built
HTML, site content and intake against them with `re-engine`, explain them in `knowledge/compliance/`, write
the compliance markup contract, report every unconfirmed rule to the broker of record, and expose the same
functions to agents through the engine's MCP server (`packages/mcp`, declared in `.mcp.json`).
Maps to `docs/research/roadmap.md` (copy of `process/roadmap/ROADMAP.md`) § "Phase 2: Compliance rules data
and compliance checks", together with § 1.8 "MCP server" and the Phase 2 rows of § 3 "Traceability".

## Assumptions
Every item is a planner decision that the roadmap, research, decisions log or follow-ups do not settle.

- **A1 Rule values live in rule `params`.** Each checked requirement is one rule id whose `params` carry the
  state's or MLS's values (labels, sizes, terms), validated by the producing plugin's `paramsSchemas`. State,
  MLS and term files are new data kinds that wrap a small header around `rules`. Why: one rule id then
  appears in the data, the finding and the knowledge text (roadmap § 1.3), and the Phase 1 machinery
  (registry, policy, `paramsSchemas`) already enforces it.
- **A2 Rules land with their producer.** `data validate` and `check` refuse a rule whose `check` is not a
  registered producer (Phase 1, J1-3). So each check step adds its own rules to the data files, and
  Stage 2 defines two representations that need no running check: checklist-only rules (always `info`,
  listed for the broker, never emitted) and rules whose producer arrives in a later roadmap phase (e.g.
  Phase 3's computed-size prominence rules). Both are listed in "Rules to confirm" and the broker
  checklist, so nothing is silently unchecked.
- **A3 Severity follows the evidence label mechanically.** [P] → `confidence: primary` (may block),
  [S] → `secondary` (at most `confirm`), [UNVERIFIED] → `unverified` (`info`, checklist-only). Values come
  only from `docs/research/niche.md`; no step does new legal research. A fact a check needs that the report
  does not give (for example an exact NY notice link label) is made a configurable param or a checklist
  item, never invented.
- **A4 The seven roadmap-listed items are encoded as `unverified`/`info` even where the niche report labels
  them [S]** (NY Reasonable Accommodation link and SOP, AB 723 effective date, NAR January 2026 MLS changes).
  The roadmap's acceptance criterion requires `confidence: unverified` and `info` for every listed item;
  that is stricter than [S], so it is allowed by the policy.
- **A5 Copy linters flag, they never block.** Fair-housing and "free" flags are `confirm` findings: they
  fail `check` (exit 1) until the operator or broker acknowledges each one, which satisfies both "flags
  rather than auto-rejects" (roadmap risk) and "`fh-violations` exits 1" (golden test).
- **A6 Bad fixtures need exit 1, not a particular severity.** Where the evidence label allows only
  `confirm`, an unacknowledged confirm still exits 1. Each golden test records the rule ids and severities
  the building step chose under A3.
- **A7 MCP implementation choice is left to Step 1.1's ADR**, with the planner's lean recorded: a minimal
  zero-dependency stdio JSON-RPC server. `npm view @modelcontextprotocol/sdk` on 2026-12-15 shows 1.32.2
  with 17 runtime dependencies (express, hono, cors, jose, eventsource, express-rate-limit, ...), heavy for
  a plugin that already needs a first-run `npm ci` (roadmap R3). Either way the client test speaks the real
  wire protocol to a spawned server.
- **A8 One implementation, two front ends.** Step 1.2 adds a programmatic API (`packages/cli/src/api.js`,
  exported as `@website-engine/cli/api`) that returns report objects; CLI commands and MCP tools both call
  it. Lookup tools (Step 6.5) call functions exported next to the checks; `packages/mcp` holds no rules.
- **A9 `--broker-checklist` requires `--site` and `--out-dir`** and writes `<out-dir>/broker-checklist.md`
  (usage error, exit 2, otherwise). The roadmap does not say where the file goes; this keeps every write
  inside a directory the caller names (the same rule § 1.8 sets for MCP tools).
- **A10 Phase 1 acceptance stays true.** `scripts/acceptance/phase-1.sh` (A6a: `check html/minimal --site
  harbor-solo-tx` exits 0; A6e: the only release blocker is FIXTURE-CONTENT) would fail once TX compliance
  checks run. Steps that add checks update `test/fixtures/html/minimal/` and the harbor fixture so they are
  compliant (and acknowledge any confirm finding in harbor's `site.yaml`), instead of weakening a Phase 1
  test. Goldens whose plugin list changes are regenerated with the diff described in the step's evidence.
- **A11 Unsupported state and segment are engine rules.** `INTAKE-STATE-UNSUPPORTED` and
  `INTAKE-SEGMENT-UNSUPPORTED` (confirm, category engine) live in `data/engine/core-rules.yaml`, because
  compliance-domain rules need URL sources and they encode an engine policy, not a legal fact.
  `data/compliance/states/_unsupported.yaml` holds the federal-only profile and the operator warning text.
- **A12 Compliance HTML fixtures are folders** `test/fixtures/html/compliance/<name>/` holding `dist/`,
  an optional `site/` (when the case needs its own site data) and `expect.yaml` (`site`, `exit`, exact set
  of open blocker and confirm rule ids, optional warn ids). One golden runner checks them all. Base client
  fixtures per state live in `test/fixtures/clients/` beside `harbor-solo-tx` (TX).
- **A13 Split line (fallback only).** Everything is planned in Phase 2. If the phase runs over budget, the
  roadmap allows moving Steps 4.3's Reg Z half and 5.4 (staleness) and Step 6.5 (lookup tools) to Phase 3,
  recorded in the build report and accepted by the judge; the server, the validate and check tools and the
  cross-check test (Stage 1) never move.
- **A14 Six stages.** Within the 3–7 range: the MCP foundation is independent and the most novel (first,
  so it fails cheaply); the data representation is the dependency of everything else; the checks split by
  where they look (identity and onboarding, copy and forms, listings and IDX); reporting, knowledge, lookups
  and acceptance close the phase.

Stage 7 assumptions (A15–A33), each flagged: D-017 approves the switch to explicit marks; these settle what the approval leaves open.
- **A15 One stage of ten steps.** Past the planning standard's "about six steps" guideline; the coordinator
  asked for one stage file, and the steps run in three waves (A: 7.1–7.3; B: 7.4–7.8; C: 7.9, 7.10), so the
  stage's wall-clock length is about four steps. Splitting it would put the contract and twin data in one stage
  and the checks in another with the same dependency order.
- **A16 Mark names and values.** `data-re-ad` (value `financing`; any value or none read as an ad, fail closed),
  `data-re-listing-group`, `data-re-contact-area` (an identity line also counts), identity part `title`; existing
  `data-re-listing`, container `data-re-altered` and `data-re-consent-disclosure` become scopes. Names follow
  the existing `data-re-*` contract; Ricky's message names the kinds of block, not the attributes.
- **A17 The fallback is two fixed readings (D-018).** Narrow = the run (one block element's text without nested
  blocks); wide = the whole page. A unit passes only when its problem (a missing requirement or a forbidden
  neighbour) holds under neither reading; a problem under both is the rule itself; a problem under one is the
  confirm twin. This is the stage's definition of "never silently pass": every pass holds under the strict
  reading (narrow for a missing requirement, wide for a forbidden neighbour). Plan review: a conditional
  requirement (a neighbour that makes a requirement apply, as a sold word makes a closed listing need its role
  statement) is composed strict = neighbour on the page and requirement in the run, lenient = the reverse, and
  `scopeVerdict` takes `{ strict, lenient }`, so a role statement elsewhere on the page cannot pass a listing
  shown as sold.
- **A18 Unmarked text on a marked page is read like an unmarked page.** The approval asks for a conservative
  call; reading stray text with the same two readings (wide = the whole page, marks included) flags it unless it
  passes on its own, and needs no page-level "marked or not" switch.
- **A19 Twins only for blockers, named `<ID>-UNMARKED`, `non_suppressible: true` (D-019).** Confirm and warn
  rules already allow acknowledgment, so they keep their ids and carry `evidence.reading`. A twin is primary
  because the law it cites is; it is non-suppressible so a profile cannot silence the fallback, and it is
  acknowledgeable through `compliance.acknowledged` like any confirm.
- **A20 Title rule (D-020).** Blocker for a prohibited label in a marked licensee, license-type or title part or
  forming the whole first segment after the name; twin confirm for any other prohibited label on a page naming
  the licensee, outside the brokerage and team names and every marked identity part (plan review: the page, not
  the line, is the strict reading of a forbidden neighbour, so a title in the next block is flagged, and another
  licensee's marked part never gives a twin). NY-LICENSE-TYPE follows the same rule because it shares the code;
  its twin is added too.
- **A21 Listing groups and no listing-page whole-body case (D-021).** A heading over cards is read into the cards
  only through `data-re-listing-group`; a `listing` page with no marks is read run by run like any page. Plan
  review: the template puts every card in a group, and a card outside every group (a partly marked page) also
  gets `NAR-12-7-UNMARKED` when a sold word beside its active listing is only in the page text outside the other
  cards; a mention of another listing inside a card is read as that listing's own run.
- **A22 The contract is written ahead of the code (Step 7.1)** with a status line naming Steps 7.4–7.8, so the
  parallel Wave B steps build to one written spec; Step 7.10 removes the line and checks the contract against the
  code (Docs-in-sync convention, applied at stage end).
- **A23 Fixtures carry the marks the template will emit.** Bad fixtures are marked too, so each keeps its exact
  `expect.yaml`; unmarked behaviour gets its own `*-unmarked*` fixtures and the probe table. Phase 4's template
  must produce the same marks (FOLLOW-UPS).
- **A24 Review probes become committed fixtures.** `process/phases/phase-2/round-4/probes/` is copied into
  `test/fixtures/html/scope-probes/` (process files are not test inputs). Where a probe's point is free prose that
  no mark can carry, its marked form equals its unmarked form and expects the twin confirm.
- **A25 Phase 4 follow-up scope.** The template must emit the marks on every relevant component; the
  follow-up also names the Phase 5 (listing cards, altered images) and Phase 6 (consent forms) components built
  on the template, since `compliance-markup.md` already assigns those marks to those phases.
- **A26 Consent readings.** Narrow = the SMS box's run plus its `<label>` and `aria-describedby` text (where a
  disclosure belongs to a box); wide = the page. Marked `data-re-consent-disclosure` keeps its meaning.
- **A27 Narrow reading for elements.** Two elements share a run when `blockOf(a) === blockOf(b)`; no
  line-item, card-part or small-sibling rules (those are the retired heuristics).
- **A28 Marks are trusted wherever they sit.** A `data-re-ad` on `<main>` or `<body>` makes the whole page one
  ad; the check does not second-guess marks (the template is tested to place them, A25). Hidden marks are
  ignored as today.
- **A29 FL wide reading.** An unmarked contact point gives `FL-IDENTITY` only when the brokerage element is
  absent from the whole page; otherwise the twin. Lenient by design (D-018), recorded as a risk.
- **A30 `compliance-page-wide.test.js` is deleted with the code it tests.** Its end-to-end cases move first
  (Step 7.2) and are rewritten per family (Wave B); its helper unit tests test removed functions.
- **A31 The IDX body fallback is unchanged.** It reads the page body for IDX attribution when no `data-re-idx`
  block exists; it is not in the approved list and is not a scope guess between pieces of text.
- **A32 Shared files move to wave ends.** CHANGELOG and contract edits happen only in 7.1, 7.3 and 7.10 (goldens
  only in 7.3 and 7.4) so parallel steps share no files; each other step records its CHANGELOG line in Notes.
- **A33 Stage 7 plan files are the boss's (plan review).** In Stage 7 the boss, not the builder, writes a step's
  status, evidence, notes and board line after merging its worktree branch (the Conventions' "plan updates are
  committed with the step" becomes "with the merge"), because parallel builders editing `stage7.md` and the
  board's adjacent lines would conflict.

Traceability (roadmap Phase 2 item → step):

| Roadmap item | Step(s) |
|---|---|
| federal.yaml (FHA, EHO, TCPA/10DLC, CAN-SPAM, NAR settlement compensation) | 4.1, 4.4, 5.1 |
| states/CA, TX, FL, NY, WA.yaml; states/_unsupported.yaml | 3.2, 3.4, 3.5, 5.3, 5.4 |
| mls/_strict-default.yaml, mls/example-nnrmls.yaml | 5.1 |
| fair-housing-terms.yaml | 4.1 |
| realtor-marks.yaml, nar-code.yaml (12-1, 12-5, 12-7, 12-9, 12-11) | 4.2, 4.3, 5.2 |
| consent.yaml, reg-z-triggers.yaml | 4.4, 4.3 |
| [UNVERIFIED]/[S] items kept unverified; TX inspector rule not encoded | 3.5, 4.1, 4.4, 5.1, 5.3, 6.3 |
| Checks: identity, license numbers | 3.4 |
| Checks: required links, license-type labels | 3.5 |
| Checks: REALTOR® linter; "free" linter | 4.2; 4.3 |
| Checks: sold role; altered image; IDX/MLS display; staleness | 5.2; 5.3; 5.1; 5.4 |
| Checks: fair-housing linter; consent markup; Reg Z; EHO | 4.1; 4.4; 4.3; 4.4 |
| intake validate: team names per state; unsupported state/segment acknowledgment | 3.2; 3.3 |
| Report header, "Rules to confirm", `--broker-checklist` | 6.1 |
| docs/contracts/compliance-markup.md | 2.3 |
| knowledge/compliance/*.md (10 files, incl. ad-targeting N30) | 6.4 |
| MCP: packages/mcp, .mcp.json, ADR, validate and check tools, cross-check | 1.1–1.4 |
| MCP: lookup tools; all-tools stdio test | 6.5 |
| Fixture list (16 named + one good per state + OR intake) | 3.1, 3.3–3.5, 4.1–4.4, 5.1–5.3 |
| Acceptance criteria (all) | 6.6 (script), each owning step (tests) |
| Follow-ups "For Phase 2" (plan/FOLLOW-UPS.md, 7 items) | 6.2; 2.4 + 6.1; 3.3; 2.2 + 2.3; 2.5; 3.2 + 3.4; 2.6 |
| Roadmap "Satisfies" N-IDs | N09 5.2; N16 5.4; N21 5.1; N22 5.2; N23 5.2; N24 5.1; N25 5.1; N26 4.1; N27 4.1; N29 4.4; N30 6.4; N31 4.1; N32 3.2–3.5; N33 3.4; N34 3.2; N36 3.3–3.5; N37 4.2; N38 4.3; N43 4.4; N48 5.3; N49 4.3; N61 3.2 + 6.3 |
| Scope redesign (D-017): marks contract, marks reader, fallback, twins, titles, retirement, probe regression, Phase 4 follow-up | 7.1–7.10 |

## Stage table
| Stage | End-user goal | Testing layer | Steps | Depends on |
|---|---|---|---|---|
| 1 | An agent can validate intake, briefs, content and data and run `check` through the engine's MCP server in one tool call each, getting the same JSON report as the CLI | AUTONOMOUS | 4 | Roadmap Phase 1 |
| 2 | An engine maintainer can write state, MLS and term-list compliance data, scope rules by state and page kind, and record rules checked later or only by the broker, and `data validate` enforces it | AUTONOMOUS | 6 | Roadmap Phase 1 |
| 3 | An agent onboarding a CA, TX, FL, NY or WA client gets team-name verdicts and state-support gating from `intake validate`, and `check` flags missing identity, license numbers, required links and wrong license labels on built pages | AUTONOMOUS | 5 | Stage 2 |
| 4 | An agent's copy and lead forms are checked for fair-housing language, REALTOR® mark misuse, "free" claims, Reg Z triggers, the EHO statement and SMS consent markup, each flag with a reason and a fix | AUTONOMOUS | 4 | Stage 3 |
| 5 | An agent showing listings gets IDX display, sold-role, altered-image and staleness checks driven by the client's MLS profile and state | AUTONOMOUS | 4 | Stage 3 |
| 6 | An operator gets a broker checklist of every rule to confirm for the client's state, agents can look up requirements in one MCP call, and the knowledge base explains every rule | AUTONOMOUS | 6 | Stages 1, 4, 5 |
| 7 | An agent gets compliance scope from the template's explicit `data-re-*` marks (blockers inside marks) and acknowledgeable confirm findings, never a silent pass, wherever a page lacks them (D-017) | AUTONOMOUS | 10 | Stages 1–6 |

## Status board
- Step 1.1 [x] ADR-0005 and the stdio server core
- Step 1.2 [x] Programmatic CLI API shared by both front ends
- Step 1.3 [x] Validate and check MCP tools
- Step 1.4 [x] Plugin `.mcp.json`, CLI/MCP registry cross-check, MCP contract
- Step 2.1 [x] Data kinds for compliance files
- Step 2.2 [x] `applies_to` state exclusion and the out-of-scope finding policy
- Step 2.3 [x] Compliance markup contract, page kinds and markup helpers
- Step 2.4 [x] Checklist-only and later-phase rules
- Step 2.5 [x] `mls.profile` in site and intake
- Step 2.6 [x] Core-rules overflow fix lines
- Step 3.1 [x] Per-state client fixtures and the compliance fixture runner
- Step 3.2 [x] State profiles and team-name validation
- Step 3.3 [x] Unsupported state and segment acknowledgment in `intake validate`
- Step 3.4 [x] Identity and license-number checks
- Step 3.5 [x] Required links and license-type labels
- Step 4.1 [x] Fair-housing terms data and linter
- Step 4.2 [x] REALTOR® marks and NAR Article 12 linter
- Step 4.3 [x] "Free" linter and Reg Z trigger check
- Step 4.4 [x] EHO statement and SMS consent markup checks
- Step 5.1 [x] MLS profiles and IDX display check
- Step 5.2 [x] Sold-role and listing photo-rights checks
- Step 5.3 [x] Altered-image check
- Step 5.4 [x] Listing and statistic staleness check
- Step 6.1 [x] Report header, Rules to confirm from data, `--broker-checklist`
- Step 6.2 [x] Release staleness scoped to the site's rules
- Step 6.3 [x] Compliance data completeness tests
- Step 6.4 [x] Compliance knowledge files
- Step 6.5 [x] MCP lookup tools
- Step 6.6 [x] Phase 2 acceptance script and docs
- Step 7.1 [x] Scope-marks contract and marks reader
- Step 7.2 [x] Fixtures and scope tests ready for the switch
- Step 7.3 [x] `-UNMARKED` confirm twins in data, knowledge, declarations and goldens
- Step 7.4 [x] Reg Z reads ad marks; two readings outside them; rate-exclusion fixes
- Step 7.5 [x] Listing blocks from listing marks and groups; two readings outside them
- Step 7.6 [x] FL identity next to contact points from contact areas; two readings outside them
- Step 7.7 [x] SMS consent disclosure and altered images from marks; two readings outside them
- Step 7.8 [x] License titles from title marks, the first segment and the page
- Step 7.9 [x] Regression table over the review probes; page-wide heuristic retired
- Step 7.10 [~] Docs, knowledge, CHANGELOG, acceptance and follow-ups in sync

## Conventions
- **Repo and branch:** `/home/claude/realestatewebsiteengine`, branch `phase-2` (never `main`; the phase PR
  merges it). The roadmap's `/home/user/website-engine` path is historical. Node 22 (`node --version` ≥
  22.23.4; `export PATH=/opt/node22/bin:$PATH` if `node` is missing). npm workspaces `packages/*`; a new
  workspace (`packages/mcp`) is picked up by the existing globs.
- **Commands:**
  - Test: `npm test` (node:test over `packages/*/test/**/*.test.js` and `test/repo/**/*.test.js`, always
    with `test/setup/no-network.js`).
  - Coverage: `npm run test:coverage` (thresholds lines 85, branches 75, functions 85 over
    `packages/*/src/**`, which includes `packages/mcp/src/**`).
  - Schema drift: `npm run schemas:export` after a schema change, then `npm run schemas:check` (exit 0).
  - Data: `node packages/cli/bin/re-engine.js data validate` (exit 0 on the repo).
  - Plugin: `claude plugin validate .` (Claude Code 2.1.347; exit 0; directory warnings about README,
    LICENSE, icon and network hosts are non-gating).
  - Acceptance: `npm run acceptance` (Step 6.6 makes it run `scripts/acceptance/phase-1.sh` then
    `scripts/acceptance/phase-2.sh`).
  - Lint, build, typecheck: **none exist and this plan adds none.** The engine is plain ESM JavaScript
    with JSDoc and no build step (Phase 1 decision K1). Syntax is proven by the test suite importing every
    module.
- **Regression gate at the end of every step:** `npm test` exits 0, `npm run schemas:check` exits 0,
  `node packages/cli/bin/re-engine.js data validate` exits 0, and `bash scripts/acceptance/phase-1.sh`
  ends with `ALL PASS` (A10). Steps that touch `packages/*/src` also run `npm run test:coverage`. Steps that
  touch `.claude-plugin/`, `.mcp.json` or `packages/mcp` also run `claude plugin validate .`.
- **Commits:** at least one commit per step on `phase-2`, message `phase2 step <S>.<n>: <summary>`, blank
  line, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Fix commits for a step use
  `phase2 step <S>.<n> fix: <summary>`. Plan updates (status, evidence) are committed with the step. Never
  push from a step; the boss pushes.
- **One builder, one sitting:** each step is built by one coding agent without sub-agents. A step names
  every file it touches; it reads the contracts it extends before editing.
- **Dependencies:** npm registry only (other download hosts may be refused). Every new dependency is pinned
  exactly (`.npmrc` has `save-exact`), lockfile committed, installed with `npm ci`, and listed in
  `DEPENDENCIES.md` with version, workspace, kind, purpose, reason and licence in the same step
  (`test/repo/dependencies-doc.test.js` enforces it). Record `npm audit --omit=dev` in the step evidence.
- **Rule data:**
  - Compliance rules live under `data/compliance/` (domain `compliance`): own `sources` (each with `url`,
    `retrieved: 2026-12-15`, evidence label P or S as the niche report gives it), `last_verified:
    2026-12-15`, a `verify_note` saying where to re-read the rule, `confidence` mapped by A3, and
    `non_suppressible: true`.
  - Rule ids are UPPER-KEBAB: state rules start with the state code (`TX-IABS-LINK`), national ones with
    their area (`FH-`, `REALTOR-`, `NAR-12-1`, `IDX-`, `CONSENT-`, `REGZ-`, `EHO-`, `LISTING-`, `MLS-`).
  - `meta.id` must be kebab-case (`KEBAB_RE` in `packages/schema/src/primitives.js`; no underscore), so a
    file whose roadmap name starts with `_` keeps that file name but drops the underscore in its id:
    `mls/_strict-default.yaml` has `meta.id: strict-default`, `states/_unsupported.yaml` has
    `meta.id: state-unsupported`; state files use `state-ca`, `state-tx`, ...; `mls.profile` values are
    these meta ids (absent means `strict-default`).
  - Later-phase (`deferred`, Step 2.4) rules name the producer id that phase will register, the same id
    in every step: `browser.prominence` for Phase 3 computed-size and prominence rules (TX broker-name
    ratio, TX link-label sizes, FL team-name size, CA license-number size, CA broker-identity prominence,
    Block R size and isolation, NY "above the fold"), and `compliance.legal-pages` for Phase 6 legal-page
    rules (NAR 12-11). `docs/contracts/check-plugins.md` lists both so those phases register them.
  - Plugins are `compliance.<area>` in `packages/cli/src/checks/compliance/<area>.js`, tagged `compliance`
    and `<area>`, exported through `packages/cli/src/checks/compliance/index.js` and registered once in
    `packages/cli/src/checks/index.js`.
  - Version bumps: a step that changes a rule in a data file already committed on `phase-2` bumps that
    file's `meta.version` by 1 in the same commit; any change to `data/engine/core-rules.yaml` rules bumps
    its version (currently 4) and keeps the rule counts in `docs/architecture.md` and `CHANGELOG.md` in
    step with it (`test/repo/docs.test.js`, J2-4).
- **Docs in sync:** a change to a command, flag, finding, report key, data shape, markup attribute or tool
  updates the matching file in `docs/contracts/` (and `docs/architecture.md` where the layout changes) in
  the same step; new contracts docs are added to the list in `test/repo/docs.test.js`. Report shape changes
  keep `report_version: 1` (new optional keys only) and regenerate `packages/cli/schema/report.schema.json`.
- **Fixtures:** made-up names and businesses, phones `555-0100`..`555-0199` (any area code), `.test`
  domains, `fixture: true` on every client document and license, including site copies under
  `test/fixtures/html/compliance/*/site/` (`test/repo/fixture-hygiene.test.js`, extended in Step 3.1).
  Images come from `test/fixtures/tools/make-png.js`. Compliance HTML fixtures follow A12.
- **Fixture upkeep:** a step that adds a check keeps every existing compliance fixture's `expect.yaml`
  true, bad fixtures as well as good ones: each fixture gets the markup or content the new check needs,
  so a bad fixture still fails only on the rule it targets. Changing an existing `expect.yaml` needs a
  reason in the step's evidence.
- **Phase 1 tests:** a Phase 1 test whose expectation changes only because a new plugin now runs (an
  extra row in a checks table, an extra `CHECK-SKIPPED` info, a regenerated golden) is updated, never
  weakened or deleted; the step's evidence lists each such test and why it changed.
- **Temporary engine roots:** `test/helpers/engine-root.js` (`makeEngineRoot`) is the only way tests build
  an engine root. Once compliance plugins are registered, every root must hold the rules they declare
  (`validatePlugin` refuses a plugin whose declared rule is missing), so Step 3.2 makes it copy the repo's
  `data/compliance/` tree; Step 2.2 makes nested `extraData` names (`compliance/x.yaml`) create their
  directories.
- **Clock and network:** tests that assert release, staleness or date-dependent results pin
  `RE_ENGINE_NOW=2026-12-15T12:00:00Z` (the `runCli` helper's default). Child processes (CLI, MCP server)
  get the no-network hook through `NODE_OPTIONS=--import=<test/setup/no-network.js>`, as
  `test/helpers/run-cli.js` does. MCP code is also tested in-process (dispatcher called directly) so
  coverage does not depend on child-process collection.
- **Compliance wording:** every compliance report, broker checklist, knowledge file and compliance MCP
  answer carries "Compliance checklist for review by your broker of record. Not legal advice." (knowledge
  files may say "Nothing here is legal advice." in their body as well).

## Revision log
- 2026-12-15 — Plan written (step 4a, planner agent) — first version.
- 2026-12-15 — plan review (4b): Conventions gain kebab-case meta ids for `_`-prefixed files, fixed deferred producer ids, fixture upkeep, Phase 1 test updates and temporary engine roots — `meta.id` rejects `_strict-default`; plugins refuse to register in temp roots without compliance data; later steps would otherwise break earlier bad fixtures.
- 2026-12-15 — plan review (4b): traceability adds Step 3.4 to the site.yaml identity follow-up and an N-ID row — Step 3.4 closes that follow-up; the roadmap's "Satisfies" list had no row.
- 2026-12-15 — plan review (4b): Stage 2 validation uses a CA copy of harbor — no CA client exists until Step 3.1.
- 2026-12-15 — plan review (4b): Step 1.1 adds `packages/mcp/package.json` to the dependencies-doc test and records R3 behaviour in the ADR — the test lists package files explicitly, and roadmap §1.8 says R3 applies to the server.
- 2026-12-15 — plan review (4b): Step 1.2 keeps one pass signal — the second ("npm test unchanged") is a completion criterion.
- 2026-12-15 — plan review (4b): Steps 1.3, 1.4 and 6.5 let lookup tools carry `cliCommand: null` — lookup tools wrap no CLI command, and the cross-check maps commands to tools.
- 2026-12-15 — plan review (4b): Step 1.4 expects `.mcp.json` with an `mcpServers` object and the validator lines `Validating mcp:` and `Validation passed` — `claude plugin validate` 2.1.347 checks `.mcp.json` but prints no "Provides" list (tried on a temp copy).
- 2026-12-15 — plan review (4b): Step 2.2 applies the scope check to intake runs and creates nested temp-root directories; Step 2.3 states how `applies_to.pages` is used — validate runs have an intake, not a site; Steps 2.5 and later write `mls/` and `compliance/` files into temp roots.
- 2026-12-15 — plan review (4b): Step 2.4 adds the optional `reason` key to the report schema — `rules_to_confirm` entries are a strict object in `packages/cli/src/model/report.js`.
- 2026-12-15 — plan review (4b): Steps 2.5, 3.2, 5.1 and 6.3 use kebab-case meta ids (`strict-default`, `state-unsupported`) — see Conventions.
- 2026-12-15 — plan review (4b): Step 3.1 extends the fixture-hygiene test to compliance fixture site copies — the test only checks `clients/`.
- 2026-12-15 — plan review (4b): Step 3.2 makes temp engine roots copy `data/compliance/` — the first compliance plugin otherwise breaks every Phase 1 test that uses `RE_ENGINE_ROOT`.
- 2026-12-15 — plan review (4b): Step 3.3 reports `STATE-MANUAL-REVIEW` for every unsupported state, not "once acknowledged" — plugins run before acknowledgments are applied and cannot see them.
- 2026-12-15 — plan review (4b): Step 3.3 also makes `content validate` apply site.yaml acknowledgments (Step 4.1's test exercises it) — an acknowledged fair-housing flag in a content file would otherwise fail `content validate` forever; 3.3 already changes the same acknowledgment code for intake.
- 2026-12-15 — plan review (4b): Step 4.1 queues human check H1 (term-list review, non-holding) — niche §4.1 wants the list reviewed by a human, which no test can do; nothing in the build reads `reviewed_by`.
- 2026-12-15 — plan review (4b): Step 5.4 limits listing staleness to active and pending listings, names the statistic sources, and corrects the harbor expectation — harbor's active listing (2026-11-20) and statistic (as_of 2026-01-05) are stale at the pinned clock, so they give warns (exit stays 0), not "no stale item".
- 2026-12-15 — boss (4c), after Step 1.4: `claude plugin validate .` 2.1.347 prints no `Validating mcp:` line for a valid `.mcp.json`; it lists the server under "Provides:" (the line appears only when the file has errors). Pass signal ("Validation passed", exit 0) unchanged; Step 1.4 left as written (finished step); later checks use "Validation passed" plus the "mcpServers: website-engine" Provides line. The validator also notes "Hosts not declared … network.hosts" (plugin-directory advisory, not a failure).
- 2026-12-15 (boss, D-011): Step 5.1 deliverable changed. Rule ids are global (`DATA-DUPLICATE-ID`), so the IDX rules and the two MLS checklist rules live only in `_strict-default.yaml`; `example-nnrmls.yaml` carries its `mls` header values only, and `compliance.idx` takes values from the site's profile with strict-default fallback. Severity is the same under both profiles (conservative: the strict default's).
- 2026-12-15 (boss, D-012): Step 5.4 rule ids changed. Rule ids are global, so the TX listing-status rule is `TX-LISTING-STATUS-STALE` in `states/TX.yaml` (Step 5.3's CA pattern) and the general `LISTING-STATUS-STALE` warn sits in `nar-code.yaml` with `exclude_states: [TX]`. Harbor and `tx-good` give `TX-LISTING-STATUS-STALE`; Expected lines read accordingly. Severity unchanged (warn).
- 2026-12-15 (boss, review round 1): verdict 🔴 with a 7-item fix list (C6, C13, C1, C2, C3, C7, C14; `process/phases/phase-2/round-1/judgment.md`). Fixes run as review fixes (`phase2 fix(C<k>)` commits, tracked in `round-1/fixes.md`), not as new plan steps; finished steps are not edited. Upheld nits go to `plan/FOLLOW-UPS.md`.
- 2026-12-16 (issue research loop, D-014): round 2's research request (C1, pre-existing: a stated rate alone gave no Reg Z finding) was settled outside the plan steps by commit 4c2d0ba: new rule `REGZ-RATE-NO-APR` (confirm, all page kinds, 12 CFR §1026.24(c)) in `reg-z-triggers.yaml` version 4 and `compliance.reg-z`, new golden fixture `regz-rate-no-apr`. Steps unchanged (finished steps are not edited); N49's wording, the niche report and the roadmap: decided in D-014/D-015; wording questions queued.
- 2026-12-16 (boss, review round 3): verdict 🔴 with a 7-item fix list (C5, C8, C7, C9, C10, C2, C1; `process/phases/phase-2/round-3/judgment.md`), built as review fixes in three parallel groups plus the boss's logs. A3 reading for research-loop facts (D-015): a research-loop record whose sources carry `evidence_label: P` is the [P] trace for a fact the niche report does not quote; here that record is `process/phases/phase-2/round-2/research-regz-rate/findings.md`, and the CFPB §1026.24 page is the niche §4.9 [P] URL. Fix 5 moved `reg-z-triggers.yaml` to version 5. Fix 3's C12 part is read as in D-016. Steps unchanged.
- 2026-12-16 (planner, D-017): Stage 7 added (`plan/phase2/stage7.md`, Steps 7.1–7.10, status `[ ]`). Ricky approved switching Phase 2 scope detection to explicit `data-re-*` marks, with confirm findings for unmarked pages (his message of 2026-12-16 04:28Z, "Change the approach"), after four review rounds kept finding blockers in the heuristics that guessed scope from arbitrary HTML (`markup.js` page-wide and line-item code, listing-block growth, identity adjacency, consent and altered-image placement, the TX title window); round 4 was closed early (`process/phases/phase-2/round-4/report.md`). The stage also carries round 4's two Reg Z fixes (rate exclusions only across spaces or hyphens; `escalation`, `increase`, `listing` added) and the Phase 4 template follow-up. Assumptions A15–A32 and D-018–D-021 record the calls the approval leaves open. Stages 1–6 unchanged (finished steps are not edited); non-scope work (out-dir safety, data, MCP) kept as is.
- 2026-12-16 (plan review, Stage 7): checklist run on `stage7.md` (all ten steps have every part in order, observable pass signals and tickable criteria; board matches; Stages 1–6 untouched). Fixes: (1) the two-reading verdict let a conditional requirement pass silently (a closed listing shown as sold by a heading elsewhere, its role statement elsewhere: the problem held under neither reading), so `scopeVerdict` takes `{ strict, lenient }` and the Design defines the strict and lenient composition per rule kind, conditional included (Design, Steps 7.1 and 7.5; A17; D-018 amended). (2) The TX/NY title twin read only the licensee's line, so a title in the next block ("<h3>Maren Okafor</h3><p>Broker</p>") passed silently, and it kept other licensees' marked parts, so `ny-wrong-license-type` would get a false `NY-LICENSE-TYPE-UNMARKED` for Nora Albright; the twin now reads the page outside every marked identity part, "helps owners" becomes a twin, Step 7.8 renamed "… the first segment and the page" (Design, Step 7.8, board; A20; D-020 amended). (3) A marked card with no group plus an unmarked sold heading passed silently; the template now groups every card, fixtures follow, and an ungrouped card gets `NAR-12-7-UNMARKED` from the page text; another listing named inside a card is read as its own run (Design, Steps 7.2, 7.5, 7.9 seeds; A21; D-021 amended; FOLLOW-UPS Phase 4 item). (4) Wave B would have broken `compliance-page-wide.test.js` (it imports `adScope`, `textRuns` and `listingBlocks`, which 7.4 and 7.5 change, and no Wave B step owned it) and `test/repo/fixture-marks.test.js` (imports `textRuns` from `reg-z.js`): Step 7.2 moves the `adScope` and listing-growth unit tests into the per-family files, Step 7.4 owns the fixture-marks import change. (5) Step 7.3 declared twins in plugins whose shape tests deep-compare `rules` (reg-z, listings, consent, altered images, license labels) without listing those tests, and adding a twin to the constants `run` loops over would crash on its missing params: the six shape tests join 7.3's files and command, twins go in a separate list appended to `rules`, twin fields completed (`id`, `title`, `description`, `category`, `check`), coverage added to its gate. (6) Step 7.2's consent-mark deliverable and its fixture-marks assertion disagreed; both now say every phone form showing disclosure text carries `data-re-consent-disclosure`. (7) Stripped good fixtures: "exit 1 with confirm findings only" contradicted D-018 (a fully in-run page passes) and `tx-good`'s warns; now "no open blocker", with the two twin checks kept (header and Step 7.9). (8) No-dead-code criterion for the 7.1 helpers (Step 7.9); B16 runs through `$TEST`; `data-files.md` twin sentence and the listing note named in Step 7.10. (9) Plan files are the boss's in Stage 7 (A33): builders return evidence instead of editing `stage7.md`/`PLAN.md`; `helpers/scope-variants.js` is read-only in Wave B. Execution prompt: `process/phases/phase-2/execution-prompt-stage7.md`.
- 2026-12-16 (boss, Stage 7 Wave B): Step 7.4's Files touched lacked `packages/mcp/test/lookup.test.js`, which pins `reg-z-triggers` to version 6; fixed on the step branch (8e57dd5). Step 7.7's fixture `altered-ca-unmarked` uses its own `site/` copy of cove-team-ca with a content listing (cove-team-ca has no content images).
