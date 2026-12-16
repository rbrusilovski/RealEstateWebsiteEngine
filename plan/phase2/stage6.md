# Stage 6: Broker checklist, knowledge, lookup tools and phase acceptance

**End-user goal:** an operator gets, with every compliance report, the "review by your broker of record"
header, a "Rules to confirm" list and a `broker-checklist.md` built from the client's state data; release
checks block only on stale data that applies to the client; an agent can ask the MCP server, in one call,
which requirements apply to a state, segment and page kind, whether a team name is allowed, what a
fair-housing lint of a sentence finds, and what a rule says and cites; and every rule is explained in
`knowledge/compliance/`.
**Validation:** `npm run acceptance` runs `scripts/acceptance/phase-1.sh` and `scripts/acceptance/phase-2.sh`
and both end `ALL PASS`; `phase-2.sh` maps one or more checks to every roadmap Phase 2 acceptance criterion
(data validate, provenance, goldens, team-name table, fair-housing guards, OR intake, altered CA/TX,
broker checklist, MCP stdio test, team-name tool parity, check-tool parity, registry cross-check, plugin
validate).
**Testing layer:** AUTONOMOUS
**Validation evidence (2026-12-15, after Step 6.6, commit 5b9116f):** PASS.
- Clean working tree on `phase-2` (`git status --porcelain` empty before and after). `npm run acceptance` exit 0:
  `phase-1.sh` (reinstalls with `npm ci`, then A1-A10) 36 `PASS`, 0 `FAIL`, `ALL PASS` (`# tests 766 # pass 765
  # fail 0`; coverage all files 99.72 / 94.09 / 98.98); `phase-2.sh` 46 `PASS`, 0 `FAIL`, `ALL PASS`. Output holds
  `ALL PASS` twice and no `FAIL`.
- `phase-2.sh` maps checks to every criterion the Validation names: data validate (B1), provenance and completeness
  (B2, `# tests 11 # pass 11`), goldens (B3: 24 fixture lines with exit code and exact rule ids, plus `B3:goldens`),
  team-name table (B4), fair-housing guards (B5, `B5:guards`), OR intake (B6a exit 1, B6b exit 0 with the
  `STATE-MANUAL-REVIEW` warn), altered CA/TX (B7a exit 1 `CA-ALTERED-IMAGE` blocker, B7b exit 0, B7c `ALTERED-IMAGE`
  warn), broker checklist (B8: 28 rules listed, all 20 TX/federal confirm and unverified ids computed from
  `data/compliance/**`, no other state's id), MCP stdio test (B9, `# tests 46 # pass 46`), team-name tool parity
  (B10, 7 of 7 rows), check-tool parity (B11, tx-good and ca-good), registry cross-check (B12), plugin validate
  (B13), plus `schemas:check` (B14) and `test:coverage` (B15, `# tests 766 # pass 765 # fail 0`, all files 99.72 /
  94.07 / 98.98). `test/repo/acceptance-script.test.js` checks that each of the 16 roadmap criterion phrases sits in
  a comment beside its B-check.
- `claude plugin validate .` exit 0: `√ Validation passed`, Provides `mcpServers: website-engine stdio node
  ["${CLAUDE_PLUGIN_ROOT}/packages/mcp/bin/re-engine-mcp.js"]`. Its plugin-directory notes do not change the verdict:
  LICENSE missing (`LICENSE_MISSING`, open question D-007 in `plan/FOLLOW-UPS.md`), no icon, no marketplace install
  line in the README, hosts not declared under `network.hosts`.
**Depends on:** Stage 1 (MCP server and tools), Stage 4 and Stage 5 (all compliance rules and checks).

## Step 6.1: Report header, Rules to confirm from data, `--broker-checklist`
- **Goal:** compliance reports carry the broker-review header, "Rules to confirm" lists every
  unverified, secondary, checklist-only and later-phase rule that applies to the site's state(s) and segment
  whether or not its plugin ran, and `check --broker-checklist` writes that list with every confirm rule to
  `<out-dir>/broker-checklist.md` (A9).
- **Deliverables:**
  - `packages/cli/src/model/report.js` and `reporters/markdown.js`: header line "Compliance checklist for
    review by your broker of record. Not legal advice." on every report that includes compliance findings or
    compliance rules to confirm, and an optional JSON key (e.g. `disclaimer`) keeping `report_version: 1`;
    regenerated `packages/cli/schema/report.schema.json`.
  - `rules_to_confirm` computed from the rule registry and the site (states, segment) via `appliesTo`,
    each entry with a `reason` (unverified, secondary, checklist-only, checked from Phase N).
  - `packages/cli/src/reporters/broker-checklist.js` and the `--broker-checklist` flag on `check`
    (requires `--site` and `--out-dir`, else usage error exit 2): the file lists the site, states, data
    versions, every applicable rule of severity `confirm` and every rule to confirm, each with id,
    description, sources, verify note and current acknowledgment status, and a sign-off block for the
    broker.
  - `packages/cli/test/broker-checklist.test.js` (golden for harbor TX and `cove-team-ca`), updated report
    and golden tests, and the MCP `check` tool's `broker_checklist` input (through `api.js`, so the
    tool-parity and cross-check tests keep passing).
  - `docs/contracts/cli.md`, `docs/contracts/findings-and-reports.md`, `CHANGELOG.md`.
- **Test case:**
  - Setup: `npm ci`; clock pinned; temp out dirs.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/broker-checklist.test.js
    packages/cli/test/check-report-schema.test.js packages/mcp/test/tools.test.js`.
  - Expected: the TX checklist's rule-id set equals the set computed independently in the test from
    `data/compliance/**` for TX and segment `solo_agent` (no CA-only id present; every TX and federal
    confirm, unverified, checklist-only and deferred id present); the CA checklist likewise; the md report
    starts with the header line; the JSON report validates against its schema; `--broker-checklist`
    without `--out-dir` (or without `--site`) exits 2; the MCP `check` tool with `broker_checklist` and
    `out_dir` writes the same file.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Contracts and CHANGELOG updated; `npm run schemas:check` exits 0
  - [x] FOLLOW-UPS item "build the report's Rules to confirm section and --broker-checklist from the data
        for the site's state" marked done (step 6.1)
  - [x] No regressions: regression gate passes; Phase 1 goldens updated only for the header, with the
        diff in the evidence
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js packages/cli/test/broker-checklist.test.js packages/cli/test/check-report-schema.test.js packages/mcp/test/tools.test.js`: exit 0, `# tests 23 # pass 23 # fail 0`.
    TX (harbor-solo-tx, tx-good dist, solo_agent) and CA (cove-team-ca, ca-good dist, team) checklists each list 28 rules, equal to the sets computed in the test from `data/compliance/**` with its own scope filter; no CA-only id in TX; `--broker-checklist` without `--out-dir` / `--site` exits 2; the MCP `check` tool with `broker_checklist` + `out_dir` writes a byte-identical `broker-checklist.md` to the CLI's.
  - Gate: `npm test` exit 0 (`# tests 729 # pass 728 # fail 0 # skipped 1`); `npm run schemas:check` exit 0 (after `npm run schemas:export`: `report.schema.json` gains optional `disclaimer`); `node packages/cli/bin/re-engine.js data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`; `npm run test:coverage` exit 0 (all files 99.71 / 94.24 / 98.95; `broker-checklist.js` 100 / 97.14 / 100); `claude plugin validate .` exit 0, `Validation passed`, Provides `mcpServers: website-engine` (icon and README install-line notes are non-gating). No dependency added (no `npm audit` needed).
  - Files: `packages/cli/src/model/report.js` (`BROKER_REVIEW_LINE`, optional `disclaimer`, `compliance` hint), `reporters/markdown.js` (disclaimer first line), new `reporters/broker-checklist.js`, `checks/runner.js` (`runCheckRun`, `rulesToConfirmFor` from the registry with `appliesTo`, in-scope filter for plugin-listed rules, `reason` on every entry, `listsComplianceRule`), `rules/registry.js` (`needsConfirmation`, `confirmReason`), `api.js` (`check({ brokerChecklist })`, `writeBrokerChecklist`), `commands/check.js` (`--broker-checklist`, requires `--site` and `--out-dir`), `packages/mcp/src/tools/check.js` (`broker_checklist`), `packages/cli/schema/report.schema.json`; tests `packages/cli/test/broker-checklist.test.js` (new, goldens `golden/broker-checklist-harbor-tx.md`, `golden/broker-checklist-cove-team-ca.md`), `check-report-schema.test.js`, `packages/mcp/test/tools.test.js`; docs `docs/contracts/cli.md`, `findings-and-reports.md`, `check-plugins.md`, `mcp.md`, `docs/architecture.md` (§1.5 sentence), `CHANGELOG.md`, `plan/FOLLOW-UPS.md`.
  - Phase 1 tests updated only for the header: `packages/cli/test/check-out-dir.test.js` (two-h1 without `--site` lists the secondary `FH-SOURCE-OF-INCOME`, so report.md now starts `Compliance checklist for review by your broker of record. Not legal advice.\n\n# re-engine check report`) and `content-validate.test.js` (harbor's compliance warns STAT-STALE / TX-LISTING-STATUS-STALE, same header before the title). Phase 1 goldens `check-full.md` and `validate-pass.md` unchanged (no compliance content). Phase 2 tests updated for `reason` on every entry: `rules-deferred.test.js` and `compliance-links-labels.test.js` now select checklist-only / later-phase entries by reason value instead of by the key's presence (plugin rules give their confidence as reason). No `expect.yaml` changed.
- **Notes:**
  - Design choices: the checklist (and the `compliance` disclaimer trigger for rules to confirm) is limited to compliance-domain rules, so engine confirm rules (`INTAKE-STATE-UNSUPPORTED`, `INTAKE-SEGMENT-UNSUPPORTED`) are not on it; the md header is the report's first line (then a blank line and the title) so the report "starts with the header line"; `report.schema.json` keeps `reason` optional (`report_version: 1`) although every entry now has one. Without `--site` and in validate commands, `rules_to_confirm` stays plugin-based but is now filtered to the run's scope.
  - First run of the new test failed once on my own escaping of the "Why listed" text (engine text, now unescaped); fixed before the final runs.

## Step 6.2: Release staleness scoped to the site's rules
- **Goal:** `check --release` blocks with `RELEASE-DATA-STALE` only when compliance data that applies to
  the site's states and segment is older than 90 days, and every test that asserts a release result pins
  the clock.
- **Deliverables:**
  - `packages/cli/src/data/stale.js` and `packages/cli/src/checks/core/site-gates.js`: the release gate
    considers compliance rules that apply to the site (`appliesTo`) and the `meta` of files holding them;
    the finding names the oldest applicable item; core-rules text and version updated if the wording
    changes.
  - `packages/cli/test/check-release.test.js`: temporary engine roots where a stale CA-only rule does not
    block a TX release and a stale TX or federal rule does.
  - `test/repo/release-clock.test.js`: every test file and acceptance script that passes `--release`
    either uses `runCli` (pinned default) or sets `RE_ENGINE_NOW` explicitly.
  - `docs/contracts/data-files.md` "Staleness" section.
- **Test case:**
  - Setup: `npm ci`.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/check-release.test.js
    test/repo/release-clock.test.js`.
  - Expected: TX site with only a stale CA rule: no `RELEASE-DATA-STALE`; with a stale federal rule: one
    blocker naming it; the clock audit finds no unpinned release assertion.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] FOLLOW-UPS item "Scope the RELEASE-DATA-STALE gate ..." marked done (step 6.2)
  - [x] No regressions: regression gate passes; Phase 1 A6e still shows only FIXTURE-CONTENT
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js packages/cli/test/check-release.test.js test/repo/release-clock.test.js`: exit 0, `# tests 19 # pass 19 # fail 0`. At `RE_ENGINE_NOW=2027-03-10T12:00:00Z` (repo compliance data 85 days old) with one fixture file under `data/compliance/` in a temp engine root, harbor (TX, solo_agent) `check --release`: only a stale CA-only rule and file -> no `RELEASE-DATA-STALE` (blockers `[FIXTURE-CONTENT]`; `data stale` still lists the file); a stale federal rule -> exactly one `RELEASE-DATA-STALE` naming `rule FED-FIXTURE-STALE (data/compliance/fixture-scope.yaml)` at `/rules/0/last_verified`; a stale TX rule beside an older CA rule -> the finding names `TX-FIXTURE-STALE` (items 1), not the CA rule; a stale header counts when the file holds a TX rule; a stale team-segment rule does not block the solo_agent site. The clock audit finds no unpinned release run (4 known release test files and `phase-1.sh` recognised; self-test shows unpinned sources are flagged).
  - Gate: `npm test` exit 0 (`# tests 737 # pass 736 # fail 0 # skipped 1`); `npm run schemas:check` exit 0; `node packages/cli/bin/re-engine.js data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` exit 0, `PASS A6e`, `PASS A6e:blockers` (still only FIXTURE-CONTENT), `ALL PASS`; `npm run test:coverage` exit 0 (all files 99.71 / 94.28 / 98.95; `stale.js` 100 / 94.29 / 100, `site-gates.js` 100 / 92.50 / 100). No `.claude-plugin/`, `.mcp.json` or `packages/mcp` change (plugin validate not required). No dependency added.
  - Files: `packages/cli/src/data/stale.js` (`engineStale(dataSet, { now, days, applies })`: optional rule filter, files kept when they hold an applicable rule or no rules, original rule indexes in field pointers, `oldestItem`), `packages/cli/src/checks/core/site-gates.js` (gate computed with `appliesTo(rule, ctx.scope)`, finding names the oldest applicable stale item; evidence adds `oldest_kind`, `oldest_id`), `data/engine/core-rules.yaml` (`RELEASE-DATA-STALE` description and fix reworded; version 7 -> 8; rule count unchanged at 46), `packages/cli/test/check-release.test.js` (5 new tests), new `test/repo/release-clock.test.js`, `docs/contracts/data-files.md` (Staleness section), `docs/contracts/check-plugins.md` (`engine.stale` row), `CHANGELOG.md`, `plan/FOLLOW-UPS.md`.
  - Tests updated only for the core-rules bump or the finished scoping: `packages/cli/test/data-validate.test.js` (`data_versions['core-rules']` 7 -> 8), goldens `packages/cli/test/golden/broker-checklist-harbor-tx.md` and `broker-checklist-cove-team-ca.md` (data versions line `core-rules 7` -> `core-rules 8`, nothing else), Phase 1 `test/repo/docs.test.js` J2-2 (asserted the sentence "Per-site `applies_to` scoping of the gate follows in Phase 2", which this step replaces; it now asserts the new scoping sentences and that the old one is gone). No `expect.yaml` changed.
- **Notes:**
  - Design choices: compliance files with no rules (`mls/example-nnrmls.yaml`, `states/_unsupported.yaml`) still count for every site (their values are read by checks and not scoped by `applies_to`; conservative). `ctx.engine.stale` stays the engine-wide, unscoped summary (documented); only the gate is scoped. The message keeps Phase 1's "oldest last verified <date>" wording (J3-3 test) and appends the item (`rule <id>` or `file <meta.id>`) and its file.
  - First run: the J3-3 test failed on a reworded message ("... ; oldest rule X (...), last verified ..."); the message was changed to keep "oldest last verified <date>" rather than editing that Phase 1 test.

## Step 6.3: Compliance data completeness tests
- **Goal:** one repo test proves the compliance data covers every roadmap Phase 2 data item and keeps every
  listed unverified item unverified.
- **Deliverables:**
  - `test/repo/compliance-completeness.test.js`:
    - every roadmap file exists (`federal.yaml`, `states/{CA,TX,FL,NY,WA,_unsupported}.yaml`,
      `mls/_strict-default.yaml`, `mls/example-nnrmls.yaml`, `fair-housing-terms.yaml`,
      `realtor-marks.yaml`, `nar-code.yaml`, `consent.yaml`, `reg-z-triggers.yaml`) with
      `last_verified: 2026-12-15` on the file and on each rule;
    - `nar-code.yaml` holds 12-1, 12-5, 12-7, 12-9 and 12-11;
    - each of the seven roadmap-listed items (EHO website mandate, NY Reasonable Accommodation link and SOP,
      10DLC exact wording, AB 723 effective date, per-MLS "last updated", NAR January 2026 MLS changes,
      state protected-class lists) maps to named rule ids with `confidence: unverified` and `severity:
      info`, and each appears in `rules_to_confirm` for a site in its scope;
    - no rule cites 22 TAC 535.221 or mentions the TX inspector rule;
    - every check area the roadmap lists has a registered `compliance.*` plugin;
    - each state file's `state.code` matches its file name (`_unsupported` for `_unsupported.yaml`), its
      `meta.id` is `state-<code in lower case>` (`state-unsupported`), and `_unsupported.yaml` has
      `supported: false`.
  - Any data gap the test exposes is fixed in the owning data file (version bump) in this step.
- **Test case:**
  - Setup: `npm ci`.
  - Action: `node --test --import ./test/setup/no-network.js test/repo/compliance-completeness.test.js
    test/repo/compliance-provenance.test.js && node packages/cli/bin/re-engine.js data validate`.
  - Expected: all assertions hold; data validate exits 0.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] The seven-item map is written in the test as a table a reviewer can read
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js test/repo/compliance-completeness.test.js test/repo/compliance-provenance.test.js && node packages/cli/bin/re-engine.js data validate`: exit 0 (`# tests 11 # pass 11 # fail 0`; data validate `Result: PASS (exit 0)`).
    The new test asserts: the 14 roadmap files exist with `last_verified: 2026-12-15` on every compliance file and rule; `federal.yaml` holds EHO-STATEMENT, EHO-WEBSITE-MANDATE, TCPA-WRITTEN-CONSENT, CAN-SPAM-POSTAL-ADDRESS, IDX-NO-COMPENSATION and FHA-AD-TARGETING (term list `not_exhaustive: true` with `reviewed_by`; NNRMLS profile labelled an example); `nar-code.yaml` holds NAR-12-1/-5/-7/-9/-11; the seven-item table (comment table plus `UNVERIFIED_ITEMS`) maps EHO-WEBSITE-MANDATE, NY-REASONABLE-ACCOMMODATION-LINK + NY-SOP-POSTING, CONSENT-10DLC-WORDING, CA-AB723-EFFECTIVE-DATE, MLS-LAST-UPDATED, MLS-NAR-2026-CHANGES and the five `<ST>-PROTECTED-CLASSES` rules, all `unverified`/`info`, each listed in `rules_to_confirm` of `check --site` for an in-scope client (harbor TX, hudson NY, cove CA, palmetto FL, cascade WA) and CA/NY ones not for harbor; no compliance file cites 535.221 or mentions an inspector; 15 roadmap check areas map to registered `compliance.*` plugins (file under `checks/compliance/`, declared rule ids); state files' `state.code`, `meta.id` (`state-<code>`, `state-unsupported`), `supported` and own-state rule scoping.
    Mutation check (reverted): making `CONSENT-10DLC-WORDING` secondary and `consent.yaml` meta 2026-12-14 failed three tests.
  - Gate: `npm test` exit 0 (`# tests 745 # pass 744 # fail 0 # skipped 1`); `npm run schemas:check` exit 0; `node packages/cli/bin/re-engine.js data validate` exit 0; `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`. No `packages/*/src`, `.claude-plugin/`, `.mcp.json` or `packages/mcp` change (coverage and plugin validate not required). No dependency added.
  - Files: new `test/repo/compliance-completeness.test.js`; plan files. No data gap found, so no data file changed (no version bump).
- **Notes:**
  - Beyond the listed assertions, the test also checks the federal.yaml roadmap items, the term-list and example-profile labels, `state.supported: true` for the five supported states, and that each state file's rules start with its code and apply only to it (all already true).

## Step 6.4: Compliance knowledge files
- **Goal:** `knowledge/compliance/` explains every compliance rule in prose with its sources, so a rule id
  in a finding leads an agent to the reason behind it.
- **Deliverables:**
  - `knowledge/compliance/{overview, fair-housing, state-disclosures, realtor-marks, tcpa-sms-consent,
    privacy, nar-settlement, altered-images, mls-idx-display, ad-targeting}.md`, each with frontmatter
    (`title`, `summary`, `sources` with URL, P/S label and `retrieved`, `last_checked: 2026-12-15`,
    `confidence`, `verify_note`, `rule_ids`), the broker-review line, and content only from the niche
    report; `ad-targeting.md` covers protected-trait and proxy targeting (ZIP exclusions, lookalike
    audiences), the housing special ad category, and HUD's 2024 guidance withdrawn on 2025-09-17 while the
    Act still applies (N30); `privacy.md` covers CalOPPA, CCPA thresholds and 12-11 as Phase 6 context.
  - Rules' `knowledge:` fields filled with the matching file paths (data version bumps).
  - `test/repo/knowledge-compliance.test.js`: the ten files exist; every compliance rule id appears in at
    least one file's `rule_ids` and every rule's `knowledge` path lists it back; each file contains the
    broker-review line; no file presents the fair-housing list as approved or exhaustive.
  - `knowledge/README.md` updated with the compliance section.
- **Test case:**
  - Setup: `npm ci`.
  - Action: `node packages/cli/bin/re-engine.js data validate && node --test --import
    ./test/setup/no-network.js test/repo/knowledge-compliance.test.js`.
  - Expected: data validate exits 0 (frontmatter and `rule_ids` valid); every assertion holds.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `re-engine data stale` reports no knowledge file older than 90 days at the pinned clock
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node packages/cli/bin/re-engine.js data validate && node --test --import ./test/setup/no-network.js test/repo/knowledge-compliance.test.js`: exit 0 (data validate `Result: PASS (exit 0)` over `data/` and `knowledge/`; `# tests 7 # pass 7 # fail 0`).
    The test asserts: exactly the ten notes exist, each with `title`, `summary`, `sources` (https url, P/S label, `retrieved: 2026-12-15`), `last_checked: 2026-12-15`, `confidence`, `verify_note` and non-empty `rule_ids`; all 82 compliance rule ids are in some note's `rule_ids`, every rule's `knowledge` paths list it back and every note's ids name the note in their `knowledge` (both directions; `IDX-NO-COMPENSATION` has two notes); every note carries `BROKER_REVIEW_LINE` and names each of its rule ids in the body; no sentence calls a list, terms or words approved/exhaustive/complete/authoritative without a negation, and `fair-housing.md` says the list "is not exhaustive and is not an approved list"; `ad-targeting.md` covers ZIP-code exclusions, lookalike audiences, the housing special ad category, the 2025-09-17 withdrawal and "the Act remains enforceable" (N30); `privacy.md` covers CalOPPA, both CCPA thresholds, `NAR-12-11` and Phase 6; `data stale` at `RE_ENGINE_NOW=2026-12-15T12:00:00Z` reports no `knowledge/` item (at 2027-06-01 it reports all ten). Mutation check (reverted): moving `REGZ-TRIGGER` out of `overview.md`'s `rule_ids` failed two tests.
  - `RE_ENGINE_NOW=2026-12-15T12:00:00Z node packages/cli/bin/re-engine.js data stale`: `Result: PASS (exit 0)`, no finding.
  - Gate: `npm test` exit 0 (`# tests 752 # pass 751 # fail 0 # skipped 1`); `npm run schemas:check` exit 0 (`JSON Schemas up to date (19 files)`); `node packages/cli/bin/re-engine.js data validate` exit 0; `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`. No `packages/*/src`, `.claude-plugin/`, `.mcp.json` or `packages/mcp` change (coverage and plugin validate not required). No dependency added.
  - Files: new `knowledge/compliance/{overview, fair-housing, state-disclosures, realtor-marks, tcpa-sms-consent, privacy, nar-settlement, altered-images, mls-idx-display, ad-targeting}.md`; every rule in the 12 rule-holding compliance files gains `knowledge:` (versions bumped: consent 2, fair-housing-terms 2, federal 5, strict-default 2, nar-code 5, realtor-marks 2, reg-z-triggers 2, state-ca 5, state-fl 4, state-ny 5, state-tx 6, state-wa 4; `example-nnrmls` and `state-unsupported` hold no rules, unchanged); new `test/repo/knowledge-compliance.test.js`; `knowledge/README.md` (compliance section).
  - Files outside the deliverables (Conventions: temp engine roots, docs in sync, version records): `test/helpers/engine-root.js` and `packages/cli/test/data-validate.test.js` `tempEngine()` copy `knowledge/compliance/` too (the rules' `knowledge` paths must resolve in a temp root, else `DATA-UNKNOWN-REF`); `docs/contracts/data-files.md` (Knowledge files: the compliance notes and the two-way link), `docs/architecture.md` (§1.1 `knowledge/` line; §1.3 "(later) the knowledge text" -> `knowledge/compliance/`), `README.md` (layout row "none yet" -> `compliance/`), `CHANGELOG.md` (Step 6.4 entry with the versions).
  - Tests updated only for the version bumps: `compliance-altered.test.js` (state-ca, federal 4 -> 5), `compliance-eho-consent.test.js` (federal 4 -> 5, consent 1 -> 2), `compliance-free-regz.test.js` (nar-code 4 -> 5, reg-z-triggers 1 -> 2), `compliance-idx.test.js` (federal 4 -> 5), `compliance-listings.test.js` (nar-code 4 -> 5); goldens `golden/broker-checklist-harbor-tx.md` and `broker-checklist-cove-team-ca.md` (Data versions line only). No `expect.yaml` changed.
- **Notes:**
  - Mapping: one note per topic; `REGZ-TRIGGER` (Reg Z, niche §4.9) has no topic file among the ten, so `overview.md` explains it beside how the layer works; the five `<ST>-PROTECTED-CLASSES` rules sit in `fair-housing.md`, `TX-LISTING-STATUS-STALE` in `mls-idx-display.md`, `NAR-12-11` in `privacy.md`. Knowledge sources are URL sources only (no niche `ref`); each `verify_note` names the niche sections to re-read.
  - First full `npm test` failed 9 tests: two J2-5 tests (their own temp root lacked `knowledge/compliance/`, so the new `knowledge` paths were `DATA-UNKNOWN-REF`) and seven version or golden assertions; fixed as listed above.

## Step 6.5: MCP lookup tools
- **Goal:** the MCP server answers four read-only lookups over the same functions the checks use:
  requirements for a state, segment and page kind; a team-name verdict; a fair-housing lint of text; and a
  rule's metadata and sources.
- **Deliverables:**
  - `packages/cli/src/api.js` lookup functions (`requirementsFor({ states, segment, pageKind })`,
    `checkTeamName({ state, name, surnames })`, `lintFairHousing({ text })`, `ruleInfo({ id })`) built on
    the rule registry, `compliance/team-name.js` and `compliance/fair-housing.js` exports.
  - `packages/mcp/src/tools/lookup.js`: tools `compliance_requirements`, `team_name_check`,
    `fair_housing_lint`, `rule_info` (registry entries with `cliCommand: null`); every answer carries rule
    ids with confidence and sources and the broker-review header; no tool reads outside the engine root
    or writes files.
  - `packages/mcp/test/lookup.test.js`: over stdio, `team_name_check` returns, for every row of
    `test/fixtures/compliance/team-name-cases.yaml`, the same verdict and rule id as
    `compliance-team-name.test.js`; `compliance_requirements` for TX `solo_agent` `home` includes
    `TX-IABS-LINK` and `TX-CPN-LINK` and excludes CA rules; `fair_housing_lint` flags "perfect for empty
    nesters" with reason and alternative and not "family room"; `rule_info` returns sources for
    `CA-ALTERED-IMAGE`; plus one test that lists all tools and calls every one (validate and check tools
    included) and asserts none fails.
  - `docs/contracts/mcp.md` lookup section; the registry cross-check still passes.
- **Test case:**
  - Setup: `npm ci`; clock pinned in the spawned server.
  - Action: `node --test --import ./test/setup/no-network.js packages/mcp/test/lookup.test.js
    test/repo/mcp-registry.test.js test/repo/mcp-plugin.test.js && claude plugin validate .`.
  - Expected: every assertion above holds; the validator passes.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `packages/mcp/src` contains no rule data or rule logic (only argument mapping and result wrapping;
        checked by reading the diff and noted in the evidence)
  - [x] Split-line note: if moved to Phase 3 under A13, recorded in the decisions log and marked `[!]` (N/A: not moved)
  - [x] No regressions: regression gate passes, coverage thresholds met
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js packages/mcp/test/lookup.test.js test/repo/mcp-registry.test.js test/repo/mcp-plugin.test.js && claude plugin validate .`: exit 0 (`# tests 19 # pass 19 # fail 0`; validator `√ Validation passed`, Provides `mcpServers: website-engine stdio node ["${CLAUDE_PLUGIN_ROOT}/packages/mcp/bin/re-engine-mcp.js"]`; its plugin-directory notes (no LICENSE, no icon, README install line) are advisory and do not change the verdict).
    `lookup.test.js` (10 tests, server spawned with `RE_ENGINE_NOW=2026-12-15T12:00:00.000Z`): `team_name_check` gives the case table's `ok` and `rule` for all seven rows of `team-name-cases.yaml` (and `ok: null` with a manual-review note for OR); `compliance_requirements` TX `solo_agent` `home` includes `TX-IABS-LINK` and `TX-CPN-LINK`, no `CA-*` id, sorted; `fair_housing_lint` flags only "empty nesters" (`FH-OCCUPANTS`, reason, three alternatives) in "Perfect for empty nesters, with a big family room." and nothing in a "family room" sentence; `rule_info` returns `CA-ALTERED-IMAGE` with sources and its knowledge note; every answer's first key is `disclaimer` = `BROKER_REVIEW_LINE` and every rule named carries a schema confidence and non-empty sources; one test lists all ten tools and calls each (validate and check tools included) with valid arguments, none `isError`; in-process tests cover every argument-error branch and that the lookups leave `data/` and `knowledge/` unchanged. Mutation check (reverted): dropping the `surnames` mapping in `team_name_check` failed 2 tests.
  - Gate: `npm test` exit 0 (`# tests 762 # pass 761 # fail 0 # skipped 1`); `npm run schemas:check` exit 0; `node packages/cli/bin/re-engine.js data validate` exit 0; `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`; `npm run test:coverage` exit 0 (all files 99.72 % lines, 94.07 % branches, 98.98 % functions; `api.js` 100/93.36/100, `lookup.js` 100/100/100); `claude plugin validate .` passes (above).
  - Diff read: `packages/mcp/src/tools/lookup.js` only checks argument types, maps `page_kind` -> `pageKind`, calls `api.requirementsFor`, `api.checkTeamName`, `api.lintFairHousing` or `api.ruleInfo` through `runTool` and wraps the answer (`answerResult`); no rule id, term, state rule or verdict logic in `packages/mcp/src`. `tools/index.js` adds `...LOOKUP_TOOLS` to `TOOLS`. The lookups take no path argument and call no writer.
  - Files: `packages/cli/src/api.js` (lookup section: `requirementsFor`, `checkTeamName`, `lintFairHousing`, `ruleInfo` over `rules/registry.js` `appliesTo`/`needsConfirmation`/`confirmReason`, `compliance/team-name.js`, `compliance/fair-housing.js`, `compliance/markup.js` `rulePagesInclude`, `compliance/state-support.js`); new `packages/mcp/src/tools/lookup.js`, `packages/mcp/test/lookup.test.js`; `packages/mcp/src/tools/index.js`; `docs/contracts/mcp.md` ("Lookup tools", module list, write rule); `docs/contracts/cli.md` (Programmatic API lookup table); `CHANGELOG.md` (Step 6.5 entry).
  - Tests updated for the longer tool list: `packages/mcp/test/tools.test.js` (tools/list and R3 names, registry test checks only non-null `cliCommand`s against commands) and `packages/mcp/test/server.test.js` (tools/list names). `test/repo/mcp-registry.test.js` already allowed `cliCommand: null`, unchanged and passing.
- **Notes:**
  - First full `npm test` failed one test: `server.test.js` asserted the six tool names; updated to the ten. `phase-1.sh` A1 and A10 failed for the same reason and passed after.
  - The answers are lookup objects, not reports (no `report_version` or exit code); `isError` only for a bad argument (unknown state code, segment, page kind or rule id, wrong type, unknown argument).

## Step 6.6: Phase 2 acceptance script and docs
- **Goal:** `npm run acceptance` proves every roadmap Phase 2 acceptance criterion on a clean install, and
  the repo docs describe what Phase 2 delivered.
- **Deliverables:**
  - `scripts/acceptance/phase-2.sh` (same style as `phase-1.sh`: `RE_ENGINE_NOW` exported before the first
    CLI call, `PASS <id>`/`FAIL <id>` lines, `ALL PASS` or exit 1), with checks B1..Bn:
    `data validate` exit 0; provenance and completeness tests; compliance fixture goldens; team-name table;
    fair-housing guard tests; OR intake exit 1 then 0 with a warning; `altered-ca-no-original` exit 1 and
    `altered-tx-no-original` exit 0 with the warn; `--broker-checklist` file lists the TX confirm and
    unverified rules; MCP lookup and stdio tests; check-tool parity; registry cross-check;
    `claude plugin validate .` exit 0; `npm run schemas:check`; `npm run test:coverage`.
  - `package.json` `acceptance` script runs `bash scripts/acceptance/phase-1.sh && bash
    scripts/acceptance/phase-2.sh`; `test/repo/acceptance-script.test.js` extended to phase-2.sh.
  - `docs/architecture.md` (§1.1 layout with `data/compliance/`, `knowledge/compliance/`,
    `packages/mcp`, `.mcp.json`; §1.3 compliance and MCP flow; §1.5 `--broker-checklist`; §1.6 table),
    `README.md` (status Phase 2, MCP server, commands), `CHANGELOG.md` Phase 2 entry, `DEPENDENCIES.md`
    final check with `npm audit --omit=dev`.
  - `plan/FOLLOW-UPS.md`: every "For Phase 2" item marked done with its step, and any new item for a later
    phase added under that phase.
- **Test case:**
  - Setup: clean working tree on `phase-2`.
  - Action: `npm run acceptance`.
  - Expected: `phase-1.sh` prints `ALL PASS`, then `phase-2.sh` prints a `PASS` line for every B-check and
    `ALL PASS`.
  - Pass signal: `npm run acceptance` exits 0 and its output contains `ALL PASS` twice and no `FAIL`.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Each roadmap Phase 2 acceptance criterion is named in a comment beside its B-check
  - [x] Docs, CHANGELOG, DEPENDENCIES and FOLLOW-UPS updated; `test/repo/docs.test.js` passes
  - [x] No regressions: full regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `npm run acceptance`: exit 0. `phase-1.sh` (reinstalls with `npm ci`, then A1-A10): 36 `PASS`, 0 `FAIL`,
    `ALL PASS` (`# tests 766 # pass 765 # fail 0`; coverage all files 99.72 / 94.09 / 98.98). `phase-2.sh`: 46 `PASS`,
    0 `FAIL`, `ALL PASS`: B1 (data validate), B2 (provenance + completeness, 11/11), B3 one line per compliance
    fixture (24 folders: exit code and exact open blocker/confirm ids, and warn ids where `expect.yaml` lists
    them) plus `B3:goldens`, B4 (team-name table), B5 and `B5:guards` ("family room", "walk-in closet", "near the
    park" not flagged; "empty nesters" flagged with reason and alternatives through `api.lintFairHousing`), B6a
    (OR intake exit 1), B6b (acknowledged exit 0, `INTAKE-STATE-UNSUPPORTED` acknowledged, `STATE-MANUAL-REVIEW` warn
    open), B7a/b/c (`altered-ca-no-original` exit 1 with `CA-ALTERED-IMAGE` blocker, `altered-tx-no-original` exit 0
    with the `ALTERED-IMAGE` warn), B8 (`--broker-checklist` on tx-good/harbor: the file lists 28 rules, including all
    20 TX/federal rules of severity confirm or confidence unverified computed in the script from
    `data/compliance/**` with its own scope filter; header line present; no CA/FL/NY/WA id), B9 (MCP stdio tests
    server, tools, lookup and mcp-plugin, 46/46), B10 (`team_name_check` over a stdio client agrees with all 7 rows
    of `team-name-cases.yaml`), B11 (`check` tool on tx-good and ca-good deep-equals `re-engine check --format json`,
    `duration_ms` aside), B12 (registry cross-check), B13 (`claude plugin validate .` exit 0, `Validation passed`,
    Provides `mcpServers: website-engine`), B14 (`schemas:check`), B15 (`test:coverage`, all files 99.72 / 94.07 /
    98.98). Output contains `ALL PASS` twice and no `FAIL`.
  - Bite checks (reverted): an extra rule id in `altered-ca-no-original/expect.yaml` gives `FAIL B3:altered-ca-no-original`;
    flipping the first row of `team-name-cases.yaml` gives `FAIL B10:team-name-tool`; renaming the registry
    criterion in a `phase-2.sh` comment fails the criterion-comment test.
  - Gate: `npm test` exit 0 (`# tests 766 # pass 765 # fail 0 # skipped 1`); `npm run schemas:check` exit 0;
    `node packages/cli/bin/re-engine.js data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` `ALL PASS`
    (inside `npm run acceptance`); `test/repo/docs.test.js` 18/18; `test/repo/acceptance-script.test.js` 5/5 with
    `release-clock.test.js` 3/3. No `packages/*/src`, `.claude-plugin/`, `.mcp.json` or `packages/mcp` change
    (coverage and `claude plugin validate .` ran anyway inside both scripts). No dependency added.
  - Files: new `scripts/acceptance/phase-2.sh`; `package.json` (`acceptance` runs phase-1.sh then phase-2.sh);
    `test/repo/acceptance-script.test.js` (both scripts pin the clock; the `acceptance` script; B1-B15 present,
    unique ids, `ALL PASS`/exit 1 ending, node:test only through the no-network hook; each of 16 roadmap criterion
    phrases stands in the roadmap and in a `phase-2.sh` comment followed by a B-check); `docs/architecture.md`
    (end-of-Phase-2 intro, §1.1 `packages/mcp` with lookups, `src/checks/compliance/`, `broker-checklist.js`,
    `phase-2.sh`; §1.3 compliance plugins, Rules to confirm, broker checklist, lookup tools, compliance data paragraph;
    §1.5 commands and `--broker-checklist`; §1.6 table at the end of Phase 2); `README.md` (Phase 2 status, commands
    with `--broker-checklist`, MCP server section, acceptance line, layout); `CHANGELOG.md` (Phase 2 entry no longer
    "in progress"; Stage 1 and Steps 2.1-2.4, 6.3 and 6.6 entries); `DEPENDENCIES.md` (Phase 2 final check);
    `plan/FOLLOW-UPS.md` (all seven "For Phase 2" items were already marked done with their steps; new "For Phase 3"
    item `browser.prominence` and "For Phase 6" item `compliance.legal-pages`).
- **Notes:**
  - `npm audit --omit=dev` was not run in this step: it is a registry call and the dispatch allowed no network beyond
    what the tests do; `DEPENDENCIES.md` records `npm ls --omit=dev --all` instead and leaves the audit to the boss's
    phase-level checks. Phase 2 added no registry package.
  - Beyond the plan's list, B3 also checks each fixture directly from the script (24 PASS lines), and B10/B11 compare the
    MCP tools with the table and the CLI over a stdio client in the script, in addition to running the tests.
  - When run alone, `phase-2.sh` runs `npm ci` only if `node_modules` is missing; under `npm run acceptance`
    phase-1.sh has just reinstalled it.
