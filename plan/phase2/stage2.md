# Stage 2: Compliance data foundation

**End-user goal:** an engine maintainer (or an agent adding a state) can write state-profile, MLS-profile
and term-list files, scope a rule to some states (or every state but one) and to page kinds, record rules
that only the broker can confirm or that a later phase will check, and point a site at its MLS profile, and
`re-engine data validate` / `content validate` enforce all of it with the Phase 1 provenance policy.
**Validation:** a temporary engine root (`test/helpers/engine-root.js`) holding one file of each new kind,
a rule excluded from CA, a checklist-only rule and a later-phase rule passes `data validate` (exit 0);
`check --site` on harbor (TX) and on a temporary copy of harbor relicensed to CA (`license_states: [CA]`;
no CA client exists until Step 3.1) shows the excluded rule applying only to TX and both special rules
listed under "Rules to confirm"; bad variants of each fail with the documented rule ids.
**Testing layer:** AUTONOMOUS
**Depends on:** Roadmap Phase 1. Independent of Stage 1.

## Step 2.1: Data kinds for compliance files
- **Goal:** `DATA_KINDS` gains `state-profile`, `mls-profile` and `term-list`, each a `meta` envelope plus
  a kind-specific header and optional `rules`, validated with the same provenance policy as rule files.
- **Deliverables:**
  - `packages/schema/src/data/kinds.js` (and any helper under `packages/schema/src/data/`):
    - `state-profile`: `state` header with `code` (state code or `_unsupported`), `name`, `regulator`,
      `supported` (boolean), optional `operator_warning` (required when `supported: false`).
    - `mls-profile`: `mls` header with the niche §3.2 field set (`listing_firm_attribution`,
      `mls_icon_url`, `copyright_notice`, `disclaimer_text`, `refresh_hours`, `last_updated_display`,
      `sold_display_allowed`, `sold_display_years`, `confidential_fields`, `compensation_display`,
      `avm_opt_out_supported`, `comments_opt_out_supported`) plus `example` (boolean) and `label`.
    - `term-list`: `not_exhaustive: true` (literal), `reviewed_by` (`{ name, date }` or a `TODO:` value),
      `categories[]` of `{ id, label, reason, alternatives[] (min 1), terms[] (min 1), guards[] }`.
  - Policy in `packages/schema/src/data/policy.js`: a compliance-domain file's header facts are covered
    by its `meta` provenance, so a compliance-domain `meta` needs `url` sources with `retrieved` and a
    non-`engine` confidence (DATA-CONFIDENCE-INVALID / DATA-SOURCES-MISSING otherwise).
  - Regenerated `data/schema/*.schema.json` (`npm run schemas:export`).
  - `test/fixtures/data/good-*.yaml` and `bad-*.yaml` for each kind (e.g. `bad-term-list-exhaustive.yaml`,
    `bad-mls-profile-missing-field.yaml`, `bad-state-profile-unsupported-no-warning.yaml`), all
    `fixture: true`, plus tests in `packages/schema/test/data-schemas.test.js`.
  - `docs/contracts/data-files.md`: the three kinds and the header provenance rule.
- **Test case:**
  - Setup: `npm ci`.
  - Action: `node --test --import ./test/setup/no-network.js packages/schema/test/data-schemas.test.js
    packages/cli/test/data-validate.test.js` (the CLI test runs `re-engine data validate` on every
    `test/fixtures/data/good-*.yaml` and `bad-*.yaml` through `runCli`).
  - Expected: each good fixture exits 0, each new bad fixture exits 1 with `DATA-SCHEMA` or the provenance
    rule id the test names.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `npm run schemas:check` exits 0; `docs/contracts/data-files.md` updated
  - [x] Phase 1 acceptance A4b still passes for every bad fixture (old and new)
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** (2026-12-15, Node 22.23.5)
  - Action `node --test --import ./test/setup/no-network.js packages/schema/test/data-schemas.test.js
    packages/cli/test/data-validate.test.js` → exit 0, `# tests 49 # pass 49 # fail 0`. The new CLI test runs
    every `test/fixtures/data/good-*.yaml` (5, exit 0, no findings) and `bad-*.yaml` (17, exit 1) through
    `runCli` and requires each bad fixture to be listed with its rule id: `bad-state-profile-unsupported-no-warning`
    → DATA-SCHEMA (`/state/operator_warning`), `bad-mls-profile-missing-field` → DATA-SCHEMA (`/mls/refresh_hours`),
    `bad-term-list-exhaustive` → DATA-SCHEMA (`/not_exhaustive`), `bad-term-list-meta-ref-source` →
    DATA-SOURCES-MISSING (`/meta/sources/0`), `bad-mls-profile-engine-confidence` → DATA-CONFIDENCE-INVALID.
  - `npm run schemas:export` wrote `data/schema/{data-file,state-profile,mls-profile,term-list}.schema.json`;
    `npm run schemas:check` → exit 0, "JSON Schemas up to date (19 files)".
  - Regression gate: `npm test` exit 0 (482 tests, 481 pass, 0 fail, 1 skipped: the existing root-only J1-19
    test); `node packages/cli/bin/re-engine.js data validate` exit 0 ("Result: PASS (exit 0)");
    `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`, with `PASS A4b:` for all 17 bad fixtures (12 old,
    5 new); `npm run test:coverage` exit 0 (all files 99.62 lines / 96.92 branches / 98.71 functions;
    `kinds.js` 100/100/100, `policy.js` 100/97.81/100). No dependency added (no `npm audit` needed); no
    `.claude-plugin/`, `.mcp.json` or `packages/mcp` change (plugin validate not required).
  - Files: `packages/schema/src/data/kinds.js` (three kinds, `UNSUPPORTED_STATE_CODE`, `MLS_PROFILE_FIELDS`),
    `packages/schema/src/data/policy.js` (`checkMetaPolicy`: compliance meta sources need url + retrieved),
    `packages/schema/src/json-schema.js` (exports the three per-kind JSON Schemas),
    `data/schema/*.schema.json` (data-file regenerated; state-profile, mls-profile, term-list new),
    `test/fixtures/data/good-{state-profile,state-profile-unsupported,mls-profile,term-list}.yaml`,
    `test/fixtures/data/bad-{state-profile-unsupported-no-warning,mls-profile-missing-field,mls-profile-engine-confidence,term-list-exhaustive,term-list-meta-ref-source}.yaml`,
    `packages/schema/test/data-schemas.test.js`, `packages/schema/test/policy.test.js`,
    `packages/cli/test/data-validate.test.js`, `docs/contracts/data-files.md` (three kinds, policy item 7),
    `test/repo/json-schema-drift.test.js`.
  - Phase 1 tests updated (not weakened): `data-schemas.test.js` "parseDataFile ... rejects unknown kinds"
    used `term-list` as its unknown kind and asserted the kinds map is `['rules']`; it now uses `wordlist`
    and asserts the four kinds (term-list is a kind now). `test/repo/json-schema-drift.test.js` lists the three
    new generated schemas (drift count 16 → 19, J1-5 required-keys check covers them).
- **Notes:**
  - Header types chosen where the plan names only the field: `mls.listing_firm_attribution` is
    `{ required, size_rule? }`; `mls_icon_url`, `copyright_notice`, `disclaimer_text` and `sold_display_years`
    are nullable (every key stays required so a missing field is DATA-SCHEMA); `confidential_fields` may be
    empty; term-list category ids must be unique; `operator_warning` needs at least 10 characters.
  - Meta provenance rule applies to compliance files of every kind (rules files too), per the deliverable.

## Step 2.2: `applies_to` state exclusion and the out-of-scope finding policy
- **Goal:** a rule can apply to every state except listed ones, `rules.appliesTo` honours it, and the
  runner has a documented, tested answer for a plugin that reports a rule that does not apply to the site.
- **Deliverables:**
  - `packages/schema/src/data/rule.js`: `applies_to.exclude_states` (state codes; may not overlap
    `states`); regenerated JSON Schemas.
  - `packages/cli/src/rules/registry.js`: `appliesTo` handles `exclude_states` (a site licensed in an
    excluded state is out of scope for that rule only when every license state is excluded; documented).
  - `packages/cli/src/checks/runner.js`: `ctx.report()` of a rule that does not apply to the run's
    context (segment or states of the loaded site, or of the intake in `intake validate`) is treated as a
    plugin bug (`CHECK-CRASHED`, exit 2), never dropped silently; a helper `ctx.applies(ruleId)` lets
    plugins test scope first. With neither a site nor an intake, every rule is in scope (Phase 1
    behaviour).
  - `test/helpers/engine-root.js`: `makeEngineRoot` creates the parent directories of nested `extraData`
    names (e.g. `compliance/x.yaml`, `mls/test-mls.yaml`).
  - Tests in `packages/cli/test/rules-registry.test.js` and `packages/cli/test/check-plugins.test.js`.
  - `docs/contracts/data-files.md` and `docs/contracts/check-plugins.md` (replace the "advisory" and
    "Severity by state" paragraphs with the Phase 2 behaviour).
- **Test case:**
  - Setup: temporary engine root with rules `X-ALL-BUT-CA` (`exclude_states: [CA]`) and `X-CA-ONLY`
    (`states: [CA]`), and a fake plugin reporting each.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/rules-registry.test.js
    packages/cli/test/check-plugins.test.js`.
  - Expected: `appliesTo` returns true/false per a table covering TX, CA, CA+TX and no site; a fake plugin
    reporting `X-CA-ONLY` on a TX site gets status `crashed` with `CHECK-CRASHED` and exit 2; a plugin that
    checks `ctx.applies()` first reports nothing; a rule with a state in both lists fails `data validate`.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Contracts updated; `npm run schemas:check` exits 0
  - [x] FOLLOW-UPS item "Extend applies_to with a state exclusion ... decide whether ctx.report() drops or
        rejects" marked `(done in Phase 2, step 2.2)` for its first two parts
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** (2026-12-15, Node 22.23.5)
  - Action `node --test --import ./test/setup/no-network.js packages/cli/test/rules-registry.test.js
    packages/cli/test/check-plugins.test.js` → exit 0, `# tests 15 # pass 15 # fail 0`. New tests: the
    `appliesTo` table (X-ALL-BUT-CA, X-CA-ONLY, `["*"]`+exclude, segment+exclude over TX, CA, CA+TX, no site,
    empty states); `data validate` on a temp root accepts `exclude_states` and gives exactly
    DATA-SCHEMA at `/rules/0/applies_to/exclude_states/1` for CA in both lists (exit 1); a fake plugin
    reporting X-CA-ONLY on harbor (TX) → status `crashed`, CHECK-CRASHED "reported rule X-CA-ONLY, which does
    not apply to this run (segment solo_agent, license states TX)", exit 2, finding not recorded; with
    `ctx.applies()` first → status `ran`, only X-ALL-BUT-CA, exit 0; a temp CA copy of harbor mirrors it
    (X-ALL-BUT-CA crashes, X-CA-ONLY kept); no site → both reported, exit 0, scope `{}`; `intake validate`
    on harbor's intake uses the intake's scope (crash exit 2 / careful exit 0); `runScope` unit test.
  - `npm run schemas:export` regenerated `data/schema/{rule,data-file,state-profile,mls-profile,term-list}.schema.json`
    (each embeds the rule schema; +`exclude_states` only); `npm run schemas:check` → exit 0, "JSON Schemas up
    to date (19 files)".
  - Regression gate: `npm test` exit 0 (486 tests, 485 pass, 0 fail, 1 skipped: the existing root-only J1-19
    test); `node packages/cli/bin/re-engine.js data validate` exit 0 ("Result: PASS (exit 0)");
    `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`; `npm run test:coverage` exit 0 (all files
    99.62 lines / 96.88 branches / 98.73 functions; `rules/registry.js` 100/97.87/100, `checks/runner.js`
    100/95.97/100, `data/rule.js` 100/100/100). No dependency added; no `.claude-plugin/`, `.mcp.json` or
    `packages/mcp` change (plugin validate not required).
  - Files: `packages/schema/src/data/rule.js` (`applies_to.exclude_states`, no overlap with `states`),
    `packages/cli/src/rules/registry.js` (`appliesTo` handles `exclude_states`, documented),
    `packages/cli/src/checks/runner.js` (`runScope`, frozen `ctx.scope`, `ctx.applies()`, out-of-scope
    `ctx.report()` → CHECK-CRASHED), `test/helpers/engine-root.js` (nested `extraData` directories;
    `fakeRulesYaml` takes `applies_to`), `packages/cli/test/rules-registry.test.js`,
    `packages/cli/test/check-plugins.test.js`, `data/schema/*.schema.json` (regenerated),
    `docs/contracts/check-plugins.md` (context rows `scope`, `applies`; A14 section replaced),
    `docs/contracts/data-files.md` (`applies_to` row and scope paragraph), `plan/FOLLOW-UPS.md`.
    Outside the listed deliverables: `packages/cli/src/types.js` (CheckContext/RuleRegistry JSDoc for the new
    context keys) and `test/repo/docs.test.js` (see below).
  - Phase 1 test updated (not weakened): `test/repo/docs.test.js` asserted the Phase 1 sentences "A rule's
    severity never varies; Phase 2 extends `applies_to` …" and "`applies_to` is advisory in Phase 1", which
    the step replaces as its deliverable says; it now asserts the Phase 2 sentences (exclude_states split,
    out-of-scope CHECK-CRASHED, `ctx.applies`) and that the advisory sentence is gone. The `applies_to.pages`
    reservation assertion is unchanged (Step 2.3 defines page kinds).
- **Notes:**
  - Decisions where the plan names only the behaviour: `exclude_states` takes state codes only (no `"*"`) and
    needs at least one; a scope with an empty license-state list excludes nothing; `applies_to.pages` is not
    a scope filter (Step 2.3). The scope comes from the loaded site's `site.yaml` (`segment`,
    `identity.license_states`) when `--site` is given (an invalid `site.yaml` gives an empty scope), else from
    the intake in `intake validate`; `ctx.scope` exposes it to plugins. `ctx.applies()` of an unknown rule id
    returns false.
  - FOLLOW-UPS: the third part (page kinds) stays open for Step 2.3.

## Step 2.3: Compliance markup contract, page kinds and markup helpers
- **Goal:** `docs/contracts/compliance-markup.md` defines how pages mark what compliance checks verify and
  how a page's kind is known, and a tested helper module finds those marks (with heuristic fallbacks) in a
  parsed page.
- **Deliverables:**
  - `docs/contracts/compliance-markup.md`: attributes for contact points (`data-re-contact`), the identity
    line and its parts (brokerage, team, licensee name, license number and type, states of licensure),
    required links (`data-re-required-link="<rule id>"`), IDX blocks and their parts (disclaimer, MLS icon,
    listing firm, copyright), sold-role labels, altered-image labels and original links, consent controls,
    the EHO statement, the REALTOR® footnote and Block R image; page kind via
    `<meta name="re-page-kind" content="...">` with URL-path heuristics when absent; heuristic fallbacks
    (`tel:`/`mailto:` links and forms as contact points); which roadmap phase renders each (Phase 4–6).
  - `packages/schema/src/data/rule.js` `PAGE_KINDS` extended with `listings-index` (search and listing
    index pages, which Phase 3's JS budget needs) and any other kind the contract defines (e.g. `legal`);
    regenerated JSON Schemas. The contract states how `applies_to.pages` is used: a plugin tests
    `pageKind(page)` against it before reporting on a page, the runner does not filter by page, and the
    Step 6.5 requirements lookup filters by it.
  - `packages/cli/src/checks/compliance/markup.js`: `pageKind(page)`, `contactPoints(page)`,
    `identityLines(page)`, `requiredLinks(page)`, `visibleText(page)` (text nodes outside script, style,
    template and hidden elements, plus `alt` text), `nearestCommonBlock(a, b)` for adjacency.
  - `packages/cli/test/compliance-markup.test.js` over inline HTML strings.
  - `test/repo/docs.test.js` lists `compliance-markup.md`; `docs/architecture.md` §1.3 links it.
- **Test case:**
  - Setup: inline HTML snippets with and without markup for each helper.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-markup.test.js`.
  - Expected: each helper returns the marked elements when markup is present and the heuristic result
    when absent (e.g. a `tel:` link becomes a contact point; `/listings/` becomes `listings-index`);
    hidden and script text is excluded from `visibleText`.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Contract written; docs test passes; `npm run schemas:check` exits 0
  - [x] FOLLOW-UPS item on `applies_to.pages` page kinds marked done (step 2.3)
  - [x] No regressions: regression gate passes, coverage thresholds met
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-markup.test.js`:
    exit 0, `# tests 18 # pass 18 # fail 0` (meta vs path page kinds incl. `/listings/` -> `listings-index`,
    unknown meta -> heuristic; `tel:`/`mailto:`/`sms:` links and contact forms as heuristic contact points,
    search forms excluded, links inside a mark not double-counted; marked and heuristic identity lines;
    marked and label-matched required links; script/style/template/noscript/iframe/hidden text excluded
    from `visibleText`, `alt` text included; `nearestCommonBlock`/`adjacent`).
  - Regression gate: `npm test` exit 0 (`# tests 505 # pass 504 # fail 0 # skipped 1`, the skip is the
    pre-existing J1-19 root-readable case); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19
    files)"); `node packages/cli/bin/re-engine.js data validate` exit 0 (PASS); `bash
    scripts/acceptance/phase-1.sh` ends `ALL PASS`; `npm run test:coverage` exit 0 (all files lines 99.65,
    branches 96.78, functions 98.70; `markup.js` 100 / 95.85 / 98.51). `claude plugin validate .` not
    required (no `.claude-plugin/`, `.mcp.json` or `packages/mcp` change).
  - Files: `docs/contracts/compliance-markup.md` (new), `packages/cli/src/checks/compliance/markup.js`
    (new), `packages/cli/test/compliance-markup.test.js` (new), `packages/schema/src/data/rule.js`
    (`PAGE_KINDS` + `listings-index`, `legal`, `other`), `data/schema/{rule,data-file,state-profile,
    mls-profile,term-list}.schema.json` (regenerated: the `pages` enum), `docs/architecture.md` §1.3 links
    the contract, `docs/contracts/data-files.md` and `check-plugins.md` (the "`applies_to.pages` is
    reserved" sentences replaced by the page-kind use), `test/repo/docs.test.js` (contract listed; new
    Step 2.3 test; the Step 2.2 assertion on the "reserved" sentence replaced by assertions on the new
    sentence, because Step 2.3 removes that sentence by design), `plan/FOLLOW-UPS.md` (page-kinds part
    marked done), `plan/phase2/PLAN.md` (board).
- **Notes:**
  - `pageKind` returns `other` for pages no heuristic covers (e.g. `/about/`), so every page has one kind;
    `other` is also a valid `applies_to.pages` value. Extra exported helpers beyond the listed six
    (`pageKindInfo`, `rulePagesInclude`, `marked`, `isHidden`, `lineText`, `blockOf`, `adjacent`,
    `locationOf`, `pageFromHtml`) are documented in the contract's Helper API section for Steps 3.4–5.3.
  - Contact points are the union of marks and heuristics (fail closed); identity lines and required links
    use marks when the page has them for that purpose, else heuristics (contract § Identity line, §
    Required links).

## Step 2.4: Checklist-only and later-phase rules
- **Goal:** data can hold rules that no Phase 2 check evaluates, either because only the broker can
  confirm them (checklist-only) or because a later roadmap phase's check evaluates them, and neither kind
  is ever silently unchecked.
- **Deliverables:**
  - Rule schema and policy (`packages/schema/src/data/rule.js`, `policy.js`): checklist-only rules use the
    engine producer `engine.checklist` and must have severity `info`; later-phase rules carry
    `deferred: { phase: <3..7>, reason }` and name the producer id that phase will register.
  - `packages/cli/src/rules/registry.js` (`ENGINE_PRODUCERS` gains `engine.checklist`),
    `packages/cli/src/checks/runner.js` and `packages/cli/src/commands/data-validate.js`: the producer
    cross-check accepts a `deferred` rule whose producer is unregistered and rejects one whose producer is
    registered (stale `deferred`) or whose phase is ≤ 2; nothing ever reports `engine.checklist` rules.
  - Report: checklist-only and deferred rules that apply to the site appear in `rules_to_confirm` with a
    `reason` (`checklist-only` or `checked from Phase N`), even though no plugin "ran" them (without
    `--site`, Phase 1 behaviour is unchanged). `packages/cli/src/model/report.js` adds `reason` as an
    optional key of a `rules_to_confirm` entry (the entry is a strict object today), keeping
    `report_version: 1`; `packages/cli/schema/report.schema.json` regenerated; the markdown reporter shows
    the reason.
  - Tests: `packages/cli/test/rules-deferred.test.js` (temporary engine roots).
  - `docs/contracts/data-files.md` and `docs/contracts/check-plugins.md` "Producers" sections (listing the
    deferred producer ids `browser.prominence` and `compliance.legal-pages` from PLAN.md Conventions), and
    `docs/contracts/findings-and-reports.md` (`rules_to_confirm[].reason`).
- **Test case:**
  - Setup: temporary engine root with a compliance file holding `T-CHECKLIST` (`check: engine.checklist`,
    `info`, unverified) and `T-DEFERRED` (`check: browser.prominence`, `deferred: { phase: 3, ... }`,
    primary blocker), plus bad variants (checklist-only `warn`; deferred phase 2; deferred rule whose
    producer is registered).
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/rules-deferred.test.js`.
  - Expected: `data validate` exits 0 on the good root and 1 on each bad variant with the named rule id;
    `check --site` exits 0 and its JSON `rules_to_confirm` contains both ids with their reasons; the JSON
    report validates against `packages/cli/schema/report.schema.json`; no finding carries either id.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Contracts updated; `npm run schemas:check` exits 0
  - [x] FOLLOW-UPS item "Define how rules whose producer arrives in a later phase ..." marked done for its
        representation half (step 2.4); the "Rules to confirm from the site's state" half stays for 6.1
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js packages/cli/test/rules-deferred.test.js`:
    exit 0, `# tests 3 # pass 3 # fail 0`. Good root (`T-CHECKLIST` engine.checklist/info/unverified,
    `T-CHECKLIST-CA` same scoped to CA, `T-DEFERRED` browser.prominence/primary blocker/`deferred: { phase: 3 }`):
    `data validate` exit 0 with no finding; `check --site harbor-solo-tx` exit 0, JSON validates against
    `packages/cli/schema/report.schema.json`, `rules_to_confirm` has `T-CHECKLIST` (`checklist-only`) and
    `T-DEFERRED` (`checked from Phase 3`), not `T-CHECKLIST-CA`; the CA copy of harbor also lists
    `T-CHECKLIST-CA`; no finding carries a `T-` id; Markdown shows `(unverified; checklist-only)` and
    `(primary; checked from Phase 3)`; without `--site` neither is listed. Bad variants: checklist-only warn
    -> `DATA-SEVERITY-POLICY`; deferred phase 2 -> `DATA-SCHEMA`; deferred rule whose producer
    (`fake.registered`) is registered -> `DATA-UNKNOWN-REF` at the `deferred` key with a "Remove the
    deferred key" fix; deferred `engine.checklist` rule -> `DATA-UNKNOWN-REF`; each `data validate` exit 1
    and `check --site` exit 2 with the named message.
  - Regression gate: `npm test` exit 0 (`# tests 509 # pass 508 # fail 0 # skipped 1`, the skip is the
    pre-existing J1-19 root-readable case); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19
    files)"); `node packages/cli/bin/re-engine.js data validate` exit 0 (PASS); `bash
    scripts/acceptance/phase-1.sh` ends `ALL PASS`; `npm run test:coverage` exit 0 (all files lines 99.65,
    branches 96.74, functions 98.72; `rules/registry.js` 100/97.87/100, `runner.js` 100/94.07/100,
    `load-data.js` 100/95.09/100). `claude plugin validate .` not required (no `.claude-plugin/`,
    `.mcp.json` or `packages/mcp` change).
  - Files: `packages/schema/src/data/rule.js` (`deferred` key, `CHECKLIST_PRODUCER`,
    `DEFERRED_MIN_PHASE`/`MAX`), `packages/schema/src/data/policy.js` (policy item 8: checklist-only is
    info), `packages/schema/src/index.js` (exports), `packages/cli/src/rules/registry.js`
    (`ENGINE_PRODUCERS` + `engine.checklist`, `producerProblem`, `staleDeferredMessage`,
    `unevaluatedReason`), `packages/cli/src/checks/runner.js` (`checkProducers` uses `producerProblem`;
    `confirmEntry`, `unevaluatedRulesToConfirm`; `check --site` merges them into `rules_to_confirm`),
    `packages/cli/src/data/load-data.js` (data validate's cross-check), `packages/cli/src/commands/data-validate.js`
    (help sentence), `packages/cli/src/model/report.js` (optional `reason`), `packages/cli/src/reporters/markdown.js`,
    `packages/cli/schema/report.schema.json` and `data/schema/{rule,data-file,state-profile,mls-profile,term-list}.schema.json`
    (regenerated), `packages/cli/test/rules-deferred.test.js` (new), `docs/contracts/data-files.md`
    (rule table `check`/`deferred` rows, policy item 8, new `## Producers` and `## Scope (applies_to)`
    headings), `docs/contracts/check-plugins.md` (Producers section with the reserved producer table; run
    step 7), `docs/contracts/findings-and-reports.md` (`rules_to_confirm[]` shape and `reason`),
    `test/repo/docs.test.js` (new Step 2.4 test), `plan/FOLLOW-UPS.md`, `plan/phase2/PLAN.md` (board).
- **Notes:**
  - The data-validate cross-check lives in `packages/cli/src/data/load-data.js` (called by `api.dataValidate`),
    not in `commands/data-validate.js`, which only got its help sentence; both front ends share
    `producerProblem` from `rules/registry.js`.
  - Rule ids for the bad variants (existing core rules, so `core-rules.yaml` is unchanged): checklist-only
    non-info -> `DATA-SEVERITY-POLICY` (policy item 8); `deferred.phase` outside 3..7 -> `DATA-SCHEMA` (the
    schema bound, `DEFERRED_MIN_PHASE = 3`, is raised by a later phase); stale deferred -> `DATA-UNKNOWN-REF`
    (the producer cross-check id) with its own fix line. A `deferred` rule whose `check` is an engine
    producer (e.g. `engine.checklist`) is stale too, since engine producers are always registered.
  - "Nothing reports `engine.checklist` rules" holds structurally (plugins may declare only rules whose
    `check` is their own id, plugin ids never start with `engine.`, and no engine component reports
    data-defined rules); the test asserts no finding carries either id. No runtime guard was added.
  - Checklist-only and deferred rules are listed only by `check --site` (not by the validate commands);
    Step 6.1 extends "Rules to confirm" to the site's state data independently of which plugins ran.

## Step 2.5: `mls.profile` in site and intake
- **Goal:** a site and an intake can name the MLS profile their listings follow, and validation fails when
  the named profile is not loaded engine data.
- **Deliverables:**
  - `packages/schema/src/content/shared.js` (`mls.profile`, optional kebab-case meta id; absent means
    `strict-default`, the id of `data/compliance/mls/_strict-default.yaml`)
    and `packages/schema/src/intake.js` (same field); regenerated `packages/schema/json/*.schema.json`.
  - Validation in `content validate`, `intake validate` and `check --site`: an unknown profile id (not a
    `meta.id` of a loaded `mls-profile` file) is a new core rule `MLS-PROFILE-UNKNOWN` (blocker, engine) in
    `data/engine/core-rules.yaml` (version bump).
  - Tests: `packages/schema/test/site.test.js`, `packages/schema/test/intake.test.js`,
    `packages/cli/test/content-validate.test.js` with a temporary engine root holding one MLS profile.
  - `docs/contracts/content-model.md` and `docs/contracts/intake-and-brief.md`; architecture rule counts.
- **Test case:**
  - Setup: temporary engine root containing `compliance/mls/test-mls.yaml` (`kind: mls-profile`,
    `meta.id: test-mls`; meta ids are kebab-case, so the strict default's id is `strict-default`, see
    PLAN.md Conventions); copies of harbor with `mls.profile: test-mls` and `mls.profile: nope`.
  - Action: `node --test --import ./test/setup/no-network.js packages/schema/test/site.test.js
    packages/schema/test/intake.test.js packages/cli/test/content-validate.test.js`.
  - Expected: `test-mls` validates (exit 0); `nope` gives `MLS-PROFILE-UNKNOWN` at `/mls/profile` (exit 1)
    in content validate, intake validate and check; an absent profile is valid.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `npm run schemas:check` exits 0; contracts and rule counts updated (`test/repo/docs.test.js` passes)
  - [x] FOLLOW-UPS item "Add optional mls.profile" marked done (step 2.5)
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js packages/schema/test/site.test.js
    packages/schema/test/intake.test.js packages/cli/test/content-validate.test.js`: exit 0, `# tests 45 # pass 45
    # fail 0`. Temp engine root with `compliance/mls/test-mls.yaml` (the good mls-profile fixture, `meta.id:
    test-mls`): harbor copy with `mls.profile: test-mls` in site.yaml and intake.yaml -> content validate,
    intake validate and `check html/minimal --site` exit 0 with no MLS finding; absent profile exit 0;
    `mls.profile: nope` -> exit 1 in all three with `MLS-PROFILE-UNKNOWN` (blocker) at `/mls/profile`
    (content validate: root site, `content/site/site.yaml`; intake validate: root input; check: site.yaml
    and the site's intake.yaml), message `no mls-profile data file has meta.id "nope" (loaded profiles:
    test-mls)`, Markdown shows the rule and its fix. A non-profile meta id (`core-rules`) is unknown; a root
    with no profile says `loaded profiles: none`; schema rejects `_strict-default`, `Test-MLS`, `test_mls`, the empty string,
    65 chars, numbers (`CONTENT-SCHEMA`/`INTAKE-SCHEMA` at `mls.profile`).
  - Regression gate: `npm test` exit 0 (`# tests 517 # pass 516 # fail 0 # skipped 1`, the pre-existing J1-19
    skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `node
    packages/cli/bin/re-engine.js data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` ends `ALL
    PASS`; `npm run test:coverage` exit 0 (all files lines 99.66, branches 96.77, functions 98.73;
    `site/mls-profile.js` 100/100/100, `api.js` 100/100/100, `runner.js` 100/94.16/100). `claude plugin
    validate .` not required (no `.claude-plugin/`, `.mcp.json` or `packages/mcp` change).
  - Files: `packages/schema/src/content/shared.js` (`mlsProfile`, `mls.profile`, `DEFAULT_MLS_PROFILE`),
    `packages/schema/src/intake.js`, `packages/schema/src/index.js` (export), `packages/schema/json/{site,intake}.schema.json`
    (regenerated), `packages/cli/src/site/mls-profile.js` (new), `packages/cli/src/api.js` (content and intake
    validate), `packages/cli/src/checks/runner.js` (check --site), `data/engine/core-rules.yaml`
    (`MLS-PROFILE-UNKNOWN`, version 4 -> 5), `CHANGELOG.md` (Phase 2 section; Phase 1 entry count 42 -> 43),
    `docs/contracts/{content-model,intake-and-brief,data-files,cli}.md`, `test/repo/docs.test.js` (Step 2.5
    test), `packages/schema/test/{site,intake}.test.js`, `packages/cli/test/content-validate.test.js`,
    `plan/FOLLOW-UPS.md`, `plan/phase2/PLAN.md`.
  - Phase 1 tests updated (not weakened): `packages/cli/test/rules-registry.test.js` (the exact core rule id
    list gains `MLS-PROFILE-UNKNOWN`, blocker, non-suppressible); `packages/cli/test/data-validate.test.js`
    (`--out-dir` test reads `data_versions['core-rules']` 5 instead of 4 after the bump).
- **Notes:**
  - `MLS-PROFILE-UNKNOWN` uses producer `engine.content` (category engine), like `CONTENT-REF`; it is reported
    by the engine, not by a plugin, so it needs no registration.
  - Known profiles are the `meta.id`s of loaded files with `meta.kind: mls-profile` (`data.byKind`), not any
    `byId` hit, so a rules file's id never counts as a profile.
  - `content validate` and `intake validate` load engine data only when a document names a profile, so runs
    without one keep Phase 1 behaviour; with one, invalid engine data exits 2 as in `check`. The repo has no
    mls-profile file until Step 5.1, so any named profile is unknown on the repo root today; absent (the
    `strict-default` meaning) is always valid.
  - `architecture.md` states no rule count (only the CHANGELOG Phase 1 entry does), so only the CHANGELOG
    count changed; `docs/contracts/cli.md` exit-code rows were updated for the two validate commands.

## Step 2.6: Core-rules overflow fix lines
- **Goal:** the fix line of every rule that can carry the "too many schema errors" overflow tells the
  operator what to do in that case, proven by a Markdown report test.
- **Deliverables:**
  - `data/engine/core-rules.yaml`: `CONTENT-SCHEMA`, `INTAKE-SCHEMA`, `BRIEF-SCHEMA` and `DATA-SCHEMA`
    fix lines reworded (e.g. "Correct the field named in the message; if validation stopped, find the list
    with very many invalid items."); `KNOWLEDGE-FRONTMATTER` reworded or its overflow routed to
    `DATA-SCHEMA` (the step records which); version bump.
  - `packages/cli/test/schema-bounded.test.js` (or a new `report-overflow-fix.test.js`): the md report for
    an intake with 140 000 invalid `people[0].licenses` beside 200 000 valid `mls.names` shows the new Fix
    line.
  - `CHANGELOG.md` entry; goldens updated only where the fix text appears.
- **Test case:**
  - Setup: generated oversized intake in a temp directory.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/schema-bounded.test.js`.
  - Expected: the Markdown report contains the reworded `Fix:` line for `INTAKE-SCHEMA`, and the knowledge
    case behaves as the step chose.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Core-rules version bumped; CHANGELOG and architecture counts in step (`test/repo/docs.test.js`)
  - [x] FOLLOW-UPS item "reword the fix line ... overflow" marked done (step 2.6)
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js packages/cli/test/schema-bounded.test.js`: exit 0,
    `# tests 6 # pass 6 # fail 0`. The md report of `intake validate` for the harbor intake with 140 000 invalid
    `people[0].licenses` beside 200 000 valid `mls.names` has exactly one `INTAKE-SCHEMA` line ("Too many schema
    errors to list; validation stopped ...") followed by `Fix: Correct the field named in the message; if
    validation stopped, find the list with very many invalid items.`; the loaded core rules give that fix for
    `CONTENT-SCHEMA`, `INTAKE-SCHEMA`, `BRIEF-SCHEMA` and `DATA-SCHEMA`; the knowledge case (step's choice:
    reword) shows `KNOWLEDGE-FRONTMATTER`'s new fix in the md report of `data validate
    test/fixtures/knowledge/bad-no-frontmatter.md`, and a root-level frontmatter issue still maps to
    `KNOWLEDGE-FRONTMATTER`.
  - Regression gate: `npm test` exit 0 (`# tests 519 # pass 518 # fail 0 # skipped 1`, the pre-existing J1-19
    skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `node
    packages/cli/bin/re-engine.js data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` ends `ALL
    PASS` (its coverage step: all files 99.66/96.77/98.73). No `packages/*/src` change, so `npm run
    test:coverage` is not required by the gate; no plugin files changed, so no `claude plugin validate .`.
  - Files: `data/engine/core-rules.yaml` (five fix lines, version 5 -> 6; still 43 rules),
    `packages/cli/test/schema-bounded.test.js` (two Step 2.6 tests), `CHANGELOG.md` (Phase 2 entry; Phase 1
    entry's count sentence names version 6, count 43 unchanged), `plan/FOLLOW-UPS.md`, `plan/phase2/PLAN.md`.
  - Phase 1 test updated (not weakened): `packages/cli/test/data-validate.test.js` (`--out-dir` test reads
    `data_versions['core-rules']` 6 after the bump). No golden contains a fix text, so none changed.
- **Notes:**
  - Knowledge case: `KNOWLEDGE-FRONTMATTER`'s fix was reworded ("Add frontmatter with title, sources,
    last_checked, confidence and verify_note, or correct the field named in the message; if validation stopped,
    find the list with very many invalid items.") instead of routing its overflow to `DATA-SCHEMA`: routing
    would change `packages/schema/src/primitives.js` and `packages/cli/src/data/load-data.js`, outside the
    step's deliverables. The knowledge frontmatter schema has no list nested inside a list element, so the
    overflow cannot occur there today (a note with 140 000 invalid `sources` gives capped
    `DATA-SOURCES-MISSING` findings, tried by hand); the reworded fix covers it if the schema ever gains one.
  - `docs/architecture.md` states no rule count; the rule count did not change (43).
