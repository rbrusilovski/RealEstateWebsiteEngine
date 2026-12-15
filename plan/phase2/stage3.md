# Stage 3: State identity data and onboarding checks

**End-user goal:** an agent onboarding a client licensed in CA, TX, FL, NY or WA runs
`re-engine intake validate` and learns at once whether the team name is allowed there (with the rule that
decides it), an unsupported state such as OR is held until the operator acknowledges it, and
`re-engine check` on the built site flags a missing brokerage identity, a missing CA license number, a
missing or wrongly labelled TX notice link, a missing NY notice and a wrong license title.
**Validation:** the compliance fixture runner (Step 3.1) passes for every fixture added in this stage:
`ca-good`, `tx-good`, `fl-good`, `ny-good`, `wa-good` exit 0 against their state clients; `tx-missing-iabs`,
`tx-wrong-label`, `ny-missing-identity-on-search-page`, `ca-team-no-license`, `fl-team-banned-word` and
`wa-realty-brand` exit 1 with exactly their expected rule ids; the team-name table passes; the OR intake
exits 1, then 0 with a warning once acknowledged; `bash scripts/acceptance/phase-1.sh` still ends
`ALL PASS`.
**Testing layer:** AUTONOMOUS
**Validation evidence (2026-12-15, after Step 3.5, commit 519aabf):** PASS.
- Fixtures, one `re-engine check <fixture>/dist --site <expect.yaml site> --format json` each (clock pinned
  `RE_ENGINE_NOW=2026-12-15T12:00:00Z`; open blocker/confirm ids): `ca-good`, `tx-good`, `fl-good`, `ny-good`,
  `wa-good` exit 0, none; `tx-missing-iabs` exit 1 `TX-IABS-LINK`; `tx-wrong-label` exit 1 `TX-CPN-LINK`;
  `ny-missing-identity-on-search-page` exit 1 `NY-IDENTITY`; `ca-team-no-license` exit 1 `CA-TEAM-LICENSE`;
  `fl-team-banned-word` exit 1 `FL-TEAM-NAME`; `wa-realty-brand` exit 1 `WA-TEAM-NAME`. Every fixture the
  Validation names exists (plus Step 3.5's `ny-wrong-license-type`, exit 1 `NY-LICENSE-TYPE`).
- OR intake: `re-engine intake validate test/fixtures/clients/willamette-solo-or/intake.yaml --format json`
  exit 1 (open `INTAKE-STATE-UNSUPPORTED` confirm, open `STATE-MANUAL-REVIEW`
  warn); `intake-acknowledged.yaml` exit 0 (confirm `acknowledged`, `STATE-MANUAL-REVIEW` warn open).
- Stage step tests together: `node --test --import ./test/setup/no-network.js
  packages/cli/test/compliance-fixtures.test.js packages/cli/test/compliance-team-name.test.js
  packages/cli/test/intake-validate.test.js packages/cli/test/compliance-identity.test.js
  packages/cli/test/compliance-links-labels.test.js test/repo/compliance-provenance.test.js` exit 0,
  `# tests 76 / # pass 76 / # fail 0` (the runner covers all 14 fixture folders; the team-name table's seven
  cases pass).
- `bash scripts/acceptance/phase-1.sh` exit 0: 36 `PASS` lines, 0 `FAIL`, last line `ALL PASS`.
**Depends on:** Stage 2 (data kinds, state exclusion, markup contract and helpers, checklist-only and
deferred rules, `mls.profile`).

## Step 3.1: Per-state client fixtures and the compliance fixture runner
- **Goal:** fictional base clients exist for CA, FL, NY, WA and OR beside `harbor-solo-tx`, and one test
  runs every compliance HTML fixture against its site and compares exit code and rule ids to its
  `expect.yaml`.
- **Deliverables:**
  - `test/fixtures/clients/{cove-team-ca, palmetto-team-fl, hudson-team-ny, cascade-solo-wa,
    willamette-solo-or}/`: `intake.yaml`, `brief.yaml` (approved by `operator`), `content/site/site.yaml`,
    `content/people/*.md` with headshots under `media/` (from `test/fixtures/tools/make-png.js`). The CA
    team includes a member surnamed Rivera so the roadmap's team-name cases are realistic; all names,
    brokerages, phones (555-0100..0199), domains (`.test`) and license numbers are made up;
    `fixture: true` everywhere.
  - `test/fixtures/html/compliance/README.md`: the fixture folder layout (`dist/`, optional `site/`,
    `expect.yaml` with `site`, `exit`, `rules` = exact set of open blocker and confirm ids, optional `warn`).
  - `test/fixtures/html/compliance/tx-good/` (a compliant TX page set against `harbor-solo-tx`, kept
    compliant by every later step).
  - `test/repo/fixture-hygiene.test.js` extended so every client document under
    `test/fixtures/html/compliance/*/site/` must carry `fixture: true` (and its licenses too), as under
    `clients/`.
  - `packages/cli/test/compliance-fixtures.test.js`: for each fixture folder, runs
    `re-engine check <dist> --site <site> --format json` through `runCli` (clock pinned) and asserts the
    exit code and the rule-id sets; fails if a folder lacks `expect.yaml`.
- **Test case:**
  - Setup: `npm ci`.
  - Action: `for c in cove-team-ca palmetto-team-fl hudson-team-ny cascade-solo-wa willamette-solo-or; do
    node packages/cli/bin/re-engine.js content validate test/fixtures/clients/$c >/dev/null || exit 1;
    done && node --test --import ./test/setup/no-network.js packages/cli/test/compliance-fixtures.test.js
    test/repo/fixture-hygiene.test.js`.
  - Expected: each client's content validates (exit 0); the runner passes with `tx-good` (exit 0, no
    rules); the hygiene test accepts every new file and fails on a site copy without `fixture: true` (a
    case in the test proves it).
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `test/fixtures/html/compliance/README.md` documents the layout and how to add a case
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action command (5 x `content validate` + `node --test ... compliance-fixtures.test.js fixture-hygiene.test.js`):
    exit 0; `# tests 10 / # pass 10 / # fail 0`. Each new client also passes `intake validate` and
    `brief validate` (exit 0; the OR state gate arrives in Step 3.3).
  - Runner: `tx-good` exits 0 with no open blocker/confirm ids against `harbor-solo-tx`; a unit case proves a
    folder without `expect.yaml` (or with an unknown key, missing `rules`, or a missing `./site`) fails.
    Manual probe: a temporary folder with a wrong `exit` and an unflagged `site/site.yaml` failed both tests
    (`not ok ... exit code`, `... needs fixture: true`), then was removed.
  - Hygiene: client-document flag check now covers `html/compliance/*/site/**`; a temp-dir case asserts a site
    copy without `fixture: true` (and an unflagged license) is reported. PNG byte test covers every client.
  - Regression gate: `npm test` exit 0 (524 tests, 523 pass, 0 fail, 1 skipped: the pre-existing
    root-only J1-19 skip); `npm run schemas:check` exit 0; `re-engine data validate` exit 0;
    `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`. No `packages/*/src`, `.claude-plugin/`,
    `.mcp.json` or `packages/mcp` change, so coverage and plugin validate were not required.
  - Files: `test/fixtures/clients/{cove-team-ca, palmetto-team-fl, hudson-team-ny, cascade-solo-wa,
    willamette-solo-or}/` (intake, brief approved by `operator`, site.yaml, people, headshots; CA team
    "Rivera Group" with Lucia Rivera), `test/fixtures/html/compliance/{README.md, tx-good/}`,
    `packages/cli/test/compliance-fixtures.test.js`, `test/repo/fixture-hygiene.test.js`; outside the list:
    `test/fixtures/tools/make-png.js` (new `CLIENT_IMAGES` so the headshots are regenerated by the tool;
    harbor's `FIXTURE_IMAGES` and bytes unchanged). No Phase 1 test or golden changed.
- **Notes:** `expect.yaml` `site`: a bare name is a base client under `test/fixtures/clients/`, a `./` value is a
  folder inside the fixture. `tx-good` already carries the markup later TX steps read (page-kind metas,
  identity lines, the two TREC links with their exact long labels under `data-re-required-link`, EHO mark);
  link targets are local placeholder paths, to be adjusted by Step 3.5 if its params need other targets.

## Step 3.2: State profiles and team-name validation
- **Goal:** state profile files for the five states and the unsupported default exist, and a team-name
  check runs in `intake validate`, `content validate` and `check --site`, citing the state's rule for every
  verdict.
- **Deliverables:**
  - `data/compliance/states/{CA,TX,FL,NY,WA}.yaml` (`kind: state-profile`, `supported: true`) each with a
    team-name rule whose `params` carry the state's required terms, banned terms and surname rule, from
    niche §4.2 and §9 (CA: surname + team/group/associates, no broker/brokerage, B&P 10159.6–10159.7 via
    DRE RE 559/RE 27; TX: no brokerage/company/associates, ends in team or group, 22 TAC §535.155 and the
    TREC article; FL: team or group, the 61J2-10.026 banned list; NY: must include "team", no
    associate/realty/group, 19 NYCRR §175.25(e); WA: no entity or office terms, WAC 308-124B-210).
  - `data/compliance/states/_unsupported.yaml` (`meta.id: state-unsupported`, `state.code: _unsupported`,
    `supported: false`, federal-only profile, operator warning text from niche §4.2/§4.10). State files'
    meta ids are `state-ca`, `state-tx`, `state-fl`, `state-ny`, `state-wa`.
  - `test/helpers/engine-root.js`: `makeEngineRoot` copies the repo's whole `data/compliance/` tree into
    every temporary root (before `extraData`), so the registered compliance plugins find the rules they
    declare; Phase 1 tests that use `RE_ENGINE_ROOT` keep passing.
  - `packages/cli/src/checks/compliance/team-name.js` (plugin `compliance.team-name`, commands
    `intake-validate`, `content-validate`, `check`; reads `intake.team.name` or `site.identity.team.name`
    and the people's surnames; exports a pure `checkTeamName({ state, name, surnames, rules })` for the
    Step 6.5 lookup tool) and `compliance/index.js` registered in `checks/index.js`.
  - `test/fixtures/compliance/team-name-cases.yaml` (the roadmap table: CA "Rivera Group" ok, CA "Rivera
    Brokerage Team" fail, TX "Rivera Associates" fail, FL "Rivera Realty Team" fail, NY "Rivera Group"
    fail, NY "Rivera Team" ok, WA "Rivera Realty" fail; each with the expected rule id) and
    `packages/cli/test/compliance-team-name.test.js`; fixtures `test/fixtures/html/compliance/
    fl-team-banned-word/` and `wa-realty-brand/` (own `site/` with the bad name).
  - `test/repo/compliance-provenance.test.js`: for every rule under `data/compliance/**`: at least one
    source with `url` and `retrieved`, `last_verified`, `verify_note`, `non_suppressible: true`, no
    `blocker` unless `confidence: primary`, `unverified` only with `info`, every [S]-only source rule at
    most `confirm`.
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-team-name.test.js
    test/repo/compliance-provenance.test.js packages/cli/test/compliance-fixtures.test.js`.
  - Expected: all seven table cases give the expected verdict and each failing case names its state's
    team-name rule id; `fl-team-banned-word` and `wa-realty-brand` exit 1 with only that state's team-name
    rule; provenance holds for every compliance rule; `tx-good` and the Phase 1 harbor checks still pass.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `re-engine data validate` exits 0 on the repo; every value traces to a niche-report sentence named in
        the rule's `verify_note`
  - [x] FOLLOW-UPS item "Run identity compliance checks ... on site content" marked done for team names
  - [x] No regressions: regression gate passes (harbor has no team, so Phase 1 acceptance is unaffected)
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action command (`node --test ... compliance-team-name.test.js compliance-provenance.test.js
    compliance-fixtures.test.js`): exit 0, `# tests 26 / # pass 26 / # fail 0`. All seven table cases give the
    expected verdict citing `CA-/TX-/FL-/NY-/WA-TEAM-NAME`; `fl-team-banned-word` and `wa-realty-brand` exit 1
    with only `FL-TEAM-NAME` / `WA-TEAM-NAME`; `tx-good` exits 0; provenance holds for all five compliance rules
    (plus a unit case per kind of gap). The CLI cases cover intake (root `input`, `/team/name`), content validate
    and check --site (`/identity/team/name` with a line), a CA+TX intake (only `TX-TEAM-NAME`), a TODO team name
    (no finding) and every base client (no team-name finding).
  - Regression gate: `npm test` exit 0 (547 tests, 546 pass, 0 fail, 1 skipped: the pre-existing root-only
    J1-19 skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `re-engine data validate`
    exit 0 (PASS, 0 findings); `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`; `npm run test:coverage`
    exit 0 (all files 99.67 lines / 96.33 branches / 98.80 functions; `team-name.js` 100 / 87.37 / 100). No
    `.claude-plugin/`, `.mcp.json` or `packages/mcp` change, so `claude plugin validate .` was not required.
  - Data: `data/compliance/states/{CA,TX,FL,NY,WA}.yaml` (`state-ca` ... `state-wa`, `supported: true`, meta
    confidence primary, one blocker team-name rule each with [P] sources from niche §4.2/§9 and a `verify_note`
    quoting the §4.2 sentence) and `states/_unsupported.yaml` (`state-unsupported`, `_unsupported`, `supported:
    false`, no rules, operator warning from §4.2 engine requirements and §4.10). FL keeps "team"/"group" as
    `allowed` (the report says "may use"), not required.
  - Files: the data files above; `packages/cli/src/checks/compliance/{team-name.js,index.js}`,
    `packages/cli/src/checks/index.js`; `test/fixtures/compliance/team-name-cases.yaml`,
    `packages/cli/test/compliance-team-name.test.js`, `test/repo/compliance-provenance.test.js`,
    `test/fixtures/html/compliance/{fl-team-banned-word,wa-realty-brand}/` (dist, site copy, expect.yaml);
    `test/helpers/engine-root.js`. Docs (Conventions): `docs/contracts/{check-plugins,data-files,
    intake-and-brief,content-model}.md`, `docs/architecture.md`, `data/README.md`, `CHANGELOG.md`;
    `plan/FOLLOW-UPS.md`.
  - Existing tests updated only because the new plugin and its data now exist (none weakened):
    `check-plugins.test.js` (default plugin list adds `compliance.team-name`); `validate-plugins.test.js`
    (intake validate's checks list adds it; the "no validate plugin" case now passes the check-only plugins
    and also asserts the default list runs it); `content-validate.test.js` Step 2.5 case (runs with the Phase 1
    plugins to show "engine data loaded only when a profile is named", and asserts that a registered validate
    plugin now always loads it); `data-validate.test.js` (cross-check list names the new producer; its own
    `tempEngine` copies `data/compliance/` like `makeEngineRoot`; the symlinked-directory case links
    `data/compliance/linked` instead of replacing `data/compliance`); `check-release.test.js` (J1-2 at 2030:
    the repo's compliance data is rightly stale, so it asserts every stale item is under `data/compliance/` and
    none is engine data; J1-2/J3-3/J2-2 at 2027-03-10 instead of 2027-06-01, so the fixture data dated
    2026-12-01 is stale and the copied repo data dated 2026-12-15 is not; J2-2's fake quality file re-dated to
    2026-12-01). No `expect.yaml` or golden changed.
- **Notes:** `compliance.team-name` has no required input (`inputs: []`) so one plugin can run in all three
  commands (an `intake` input would skip it in content validate and check, a `site` input in intake validate);
  in `check` without `--site` it is listed as `ran` with no findings. Terms match whole words with a plural
  "s" (so NY's banned "associate" catches "Associates"); "Realtyline" is not flagged. Surnames: last word of
  `full_name` after Jr./Sr./II-V; site runs use `identity.team.members`, intake runs every person (an intake
  has no members list). One failed attempt: after the docs edits, `test/repo/docs.test.js` J1-9 failed on
  the reworded `compliance/ (Phase 2)` and `quality/ (Phase 3)` lines; the wording was restored.
## Step 3.3: Unsupported state and segment acknowledgment in `intake validate`
- **Goal:** `intake validate` holds an intake for an unsupported state or v1-unsupported segment until the
  operator acknowledges it in `intake.acknowledgments`, then passes with a warning; `check --site` applies
  the same gate through `site.yaml` acknowledgments.
- **Deliverables:**
  - `data/engine/core-rules.yaml`: `INTAKE-STATE-UNSUPPORTED` and `INTAKE-SEGMENT-UNSUPPORTED` (confirm,
    engine; segments property_manager, investor, mortgage, appraiser_inspector per roadmap §4) and
    `STATE-MANUAL-REVIEW` (warn, reported for every intake or site licensed in an unsupported state,
    beside the confirm, quoting `_unsupported.yaml`'s operator warning; plugins run before
    acknowledgments are applied and cannot see them, so the warn stays after the confirm is
    acknowledged); version bump.
  - `packages/cli/src/checks/compliance/state-support.js` (commands `intake-validate`, `check`).
  - `intake validate` applies `intake.acknowledgments` to confirm findings with the same matcher and
    `ACK-UNUSED` behaviour as `check` (`packages/cli/src/commands/intake-validate.js` and
    `packages/cli/src/acknowledgments/apply.js`); `content validate` likewise applies the site's
    `site.yaml` `compliance.acknowledged` to confirm findings, so a flag the broker acknowledged (e.g. a
    Step 4.1 fair-housing flag in a content file) stops failing it (`ACK-UNUSED` is reported only by
    `check` for site.yaml, since only `check` sees every finding); `check --site` applies only `site.yaml`
    acknowledgments (site.yaml is authoritative after scaffolding; Phase 4's `new` copies intake
    acknowledgments into it), stated in the contract.
  - `test/fixtures/clients/willamette-solo-or/intake-acknowledged.yaml` (copy with the acknowledgment) and
    tests in `packages/cli/test/intake-validate.test.js` (including a fake-plugin test of the matcher).
  - `docs/contracts/intake-and-brief.md`, `docs/contracts/suppressions-and-acks.md`; architecture counts.
- **Test case:**
  - Setup: `npm ci`.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/intake-validate.test.js`
    (its new cases run `re-engine intake validate --format json` on both OR intakes through `runCli`).
  - Expected: `willamette-solo-or/intake.yaml` exits 1 with an open `INTAKE-STATE-UNSUPPORTED` confirm;
    `intake-acknowledged.yaml` exits 0, the finding is `acknowledged` and a `STATE-MANUAL-REVIEW` warn is
    present; an investor-segment intake behaves the same with `INTAKE-SEGMENT-UNSUPPORTED`; an
    acknowledgment for a rule that did not fire gives `ACK-UNUSED`; a fake content-validate plugin's
    confirm finding fails `content validate` (exit 1) until a copy's site.yaml acknowledges it (exit 0).
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Contracts updated (intake validate applies intake acknowledgments, content validate and check
        apply site.yaml acknowledgments; `check-plugins.md` "Plugins in validate commands" no longer
        says none apply)
  - [x] FOLLOW-UPS item "intake validate applies intake.acknowledgments" marked done (step 3.3)
  - [x] No regressions: regression gate passes; Phase 1 A5c (harbor intake exits 0) still passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action command (`node --test --import ./test/setup/no-network.js packages/cli/test/intake-validate.test.js`):
    exit 0, `# tests 13 / # pass 13 / # fail 0` (4 Phase 1 cases + 9 new). Through `runCli`:
    `willamette-solo-or/intake.yaml` exits 1 with one open `INTAKE-STATE-UNSUPPORTED` confirm at
    `/license_states/0` (with line) and a `STATE-MANUAL-REVIEW` warn whose message is "OR: " + the
    `_unsupported.yaml` operator warning; `intake-acknowledged.yaml` exits 0 with the confirm `acknowledged`
    (acknowledgment by/role/date/note copied) and the warn still open; a harbor copy with segment `investor`
    exits 1 with `INTAKE-SEGMENT-UNSUPPORTED` at `/segment`, 0 once acknowledged (property_manager, mortgage,
    appraiser_inspector also held, brokerage not); acknowledgments for a rule that did not fire, a warn rule and
    an unknown rule each give `ACK-UNUSED` (info) at `/acknowledgments/<n>` with a line. Fake plugins: an
    intake-validate confirm plugin shows the matcher (finding-id target acknowledges one of two findings, a
    `**/intake.yaml` glob both, a `**/brief.yaml` glob gives `ACK-UNUSED`); a content-validate confirm plugin
    fails `content validate` (exit 1) until a copy's `site.yaml` acknowledges it (exit 0, no `ACK-UNUSED` for a
    second, unmatched acknowledgment). `check html/minimal --site` on an OR copy exits 1 with the open confirm
    even when its intake.yaml acknowledges it, and 0 once `site.yaml` `compliance.acknowledged` does (warn
    stays). A schema-invalid intake gets no acknowledgment processing.
  - Regression gate: `npm test` exit 0 (556 tests, 555 pass, 0 fail, 1 skipped: the pre-existing root-only
    J1-19 skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `re-engine data
    validate` exit 0 (PASS, 0 findings); `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS` (incl.
    `PASS A5c:intake`, `PASS A6a:minimal`, `PASS A6e`); `npm run test:coverage` exit 0 (all files 99.68 lines /
    96.21 branches / 98.82 functions; `state-support.js` 100 / 87.50 / 100). No `.claude-plugin/`, `.mcp.json`
    or `packages/mcp` change, so `claude plugin validate .` was not required. No dependency added.
  - Data: `data/engine/core-rules.yaml` version 6 -> 7, 43 -> 46 rules: `INTAKE-STATE-UNSUPPORTED`,
    `INTAKE-SEGMENT-UNSUPPORTED` (confirm, category engine, check `compliance.state-support`, E refs to
    niche §4.2/§4.10 and roadmap §4) and `STATE-MANUAL-REVIEW` (warn); `ACK-UNUSED`'s description now names
    intake.yaml too.
  - Files: `packages/cli/src/checks/compliance/{state-support.js,index.js}`,
    `packages/cli/src/acknowledgments/apply.js` (ack list path and `reportUnused` options),
    `packages/cli/src/api.js` (intake validate applies intake acknowledgments, content validate applies
    site.yaml ones, both after final ids; intake passed to plugins gains `locate`),
    `packages/cli/src/checks/runner.js` (`runValidatePlugins` returns the rule registry);
    `test/fixtures/clients/willamette-solo-or/intake-acknowledged.yaml`; `packages/cli/test/intake-validate.test.js`.
    Docs (Conventions): `docs/contracts/{intake-and-brief,suppressions-and-acks,check-plugins,cli}.md`
    (`check-plugins.md` "Plugins in validate commands" now says acknowledgments apply), `CHANGELOG.md` (entry and
    the J2-4 rule count, 46 rules as of version 7); `plan/FOLLOW-UPS.md`. `docs/architecture.md` states no rule
    count, so nothing there changed (the count `test/repo/docs.test.js` J2-4 checks is in `CHANGELOG.md`).
  - Existing tests updated only because the new plugin and rules now exist (none weakened):
    `rules-registry.test.js` (plan rule table adds the three rules), `data-validate.test.js` (core-rules version
    7 in the `--out-dir` case; the cross-check list names `compliance.state-support`), `check-plugins.test.js`
    (default plugin list), `validate-plugins.test.js` (intake validate's checks list adds
    `compliance.state-support`). No `expect.yaml` or golden changed; the Phase 1 docs test J1-4 is unchanged
    (both contracts keep its sentence, now saying Step 3.3).
- **Notes:** The plugin runs in `intake validate` and `check` (not `content validate`, as the deliverable
  lists); with no required input it is `ran` with no findings in `check` without `--site`. Supported states
  come from the loaded `state-profile` files (`supported: true`), not a hard-coded list; a root without the
  `_unsupported` profile falls back to a fixed warning. When no plugin loaded engine data but a document has
  acknowledgments, the API loads engine data so an acknowledgment of a compliance rule is judged against the
  real rule. Two failed attempts: the first fake-plugin tests registered only one fake plugin while the temp
  root held both fake rules (exit 2: rule without a producer), fixed by registering both; rewording the
  intake-acknowledgments paragraph broke Phase 1 docs test J1-4, fixed by keeping its sentence in both
  contracts rather than changing the test.

## Step 3.4: Identity and license-number checks
- **Goal:** `check --site` verifies the brokerage identity on every page or homepage as the state
  requires and next to each contact point, and the CA eight-digit license number of each named licensee;
  prominence ratios are recorded as Phase 3 rules.
- **Deliverables:**
  - Identity rules added to `data/compliance/states/*.yaml` (CA responsible broker identity and
    `CA-LICENSE-NUMBER` eight digits for each named licensee; CA team ads name and license number of at
    least one member; TX broker name; FL brokerage name adjacent to contact points; NY broker name plus
    address or phone on every page including search pages; WA firm name on every viewable page), with
    placement params (every page, home, adjacent to contact) and page kinds; prominence rules (TX broker
    name ≥ 50% of largest agent or team contact text; FL team name not larger than brokerage; CA license
    number ≥ smallest type; CA broker identity as prominent as team name or DBA) as `deferred: { phase: 3 }`.
  - `packages/cli/src/checks/compliance/identity.js` (plugin `compliance.identity`, inputs `dist`,
    `site`; uses `markup.js`; also checks `site.yaml` identity fields the state requires).
  - Fixtures `test/fixtures/html/compliance/{ca-good, fl-good, ny-good, wa-good,
    ny-missing-identity-on-search-page, ca-team-no-license}/`; `tx-good` gains whatever markup the check
    needs.
  - `test/fixtures/html/minimal/` (and harbor content if needed) made compliant for TX so Phase 1 A6a and
    A6e still hold; `packages/cli/test/golden/*.md` regenerated if the plugin list changed.
  - `packages/cli/test/compliance-identity.test.js` (unit cases per state, including adjacency failures).
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-identity.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`.
  - Expected: the five good fixtures exit 0; `ny-missing-identity-on-search-page` exits 1 with only the NY
    every-page identity rule; `ca-team-no-license` exits 1 with only the CA team license-number rule;
    deferred prominence rules appear in `rules_to_confirm`; Phase 1 acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `docs/contracts/compliance-markup.md` updated if the check needed a mark it did not yet define (no new
        mark was needed; a paragraph now says how the identity check reads the existing marks)
  - [x] FOLLOW-UPS item on identity checks on `site.yaml` marked fully done (step 3.4)
  - [x] No regressions: regression gate passes; any golden change is listed in the evidence with the reason
        (no golden changed)
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action command (`node --test --import ./test/setup/no-network.js packages/cli/test/compliance-identity.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`): exit 0; node:test
    `# tests 25 / # pass 25 / # fail 0`; acceptance ends `ALL PASS`. Fixtures: `ca-good`, `tx-good`, `fl-good`,
    `ny-good`, `wa-good` exit 0 with no open blocker/confirm; `ny-missing-identity-on-search-page` exits 1 with
    only `NY-IDENTITY` (page `/search/`, kind listings-index, missing broker address or phone);
    `ca-team-no-license` exits 1 with only `CA-TEAM-LICENSE`; `fl-team-banned-word` and `wa-realty-brand` still
    fail only on their team-name rules. Deferred rules in `rules_to_confirm` ("checked from Phase 3"): TX
    `TX-BROKER-NAME-SIZE`; CA `CA-BROKER-PROMINENCE`, `CA-LICENSE-NUMBER-SIZE`; FL `FL-TEAM-NAME-SIZE`; none for
    NY or WA (asserted in the unit test). Unit cases per state: TX homepage only (meta decides the homepage; no
    homepage gives one finding at the dist root); NY search and legal pages, a marked wrong broker phone; WA
    missing licensee; FL adjacency failures (phone in main with the brokerage only in the footer, both directly
    in main, a contact form without the brokerage; a search form is not a contact point; two identical contact
    points get distinct ids); CA missing broker, a named licensee without number, a marked page whose number is
    unmarked, team page with no member; site content (7-digit CA number at `/licenses/0/number`, team with no
    CA licensee at `/identity/team/members`); scope (TX site gets no other state's finding; invalid site.yaml
    gives none); skipped without `--site`.
  - Regression gate: `npm test` exit 0 (576 tests, 575 pass, 0 fail, 1 skipped: the pre-existing root-only
    J1-19 skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `re-engine data validate`
    exit 0 (PASS, 0 findings); `bash scripts/acceptance/phase-1.sh` `ALL PASS` (A6a minimal with harbor exits 0:
    `html/minimal` already names the broker and Maren Okafor on its homepage, so it needed no change);
    `npm run test:coverage` exit 0 (all files 99.70 lines / 95.55 branches / 98.95 functions; `identity.js`
    100 / 86.45 / 100). No `.claude-plugin/`, `.mcp.json` or `packages/mcp` change, so `claude plugin validate .`
    was not required. No dependency added.
  - Data (each state file `meta.version` 1 -> 2): `CA-IDENTITY` (every page: brokerage + licensee or team),
    `CA-LICENSE-NUMBER` (`digits: 8`), `CA-TEAM-LICENSE` (`digits: 8`, `min_members: 1`), `TX-IDENTITY`
    (homepage: brokerage + licensee or team), `FL-IDENTITY` (brokerage adjacent to every contact point),
    `NY-IDENTITY` (every page incl. search: brokerage + address or phone), `WA-IDENTITY` (every page: firm name +
    broker's licensed name), all blocker/primary with [P] sources and a `verify_note` quoting niche §4.2/§9;
    deferred (`browser.prominence`, phase 3): `TX-BROKER-NAME-SIZE` (`min_ratio_to_largest_contact: 0.5`),
    `FL-TEAM-NAME-SIZE` (`max_ratio_to_brokerage: 1`), `CA-LICENSE-NUMBER-SIZE`, `CA-BROKER-PROMINENCE`.
  - Files: `data/compliance/states/{CA,TX,FL,NY,WA}.yaml`; `packages/cli/src/checks/compliance/{identity.js,index.js}`;
    `packages/cli/test/compliance-identity.test.js`; `test/fixtures/html/compliance/{ca-good,fl-good,ny-good,
    wa-good,ny-missing-identity-on-search-page,ca-team-no-license}/`. Docs (Conventions):
    `docs/contracts/{check-plugins,compliance-markup,data-files,content-model,intake-and-brief}.md`,
    `data/README.md`, `CHANGELOG.md`; `plan/FOLLOW-UPS.md`. Core-rules unchanged (no engine rule added), so no
    rule-count change in `CHANGELOG.md`/`docs/architecture.md`.
  - Outside the deliverables: `test/fixtures/html/core/two-h1/index.html` gained one line naming Maren Okafor and
    Tidewater Lane Realty LLC (A10: `check-suppressions.test.js` checks this Phase 1 fixture against harbor and
    expects exit 0 once HTML-ONE-H1 is suppressed; without the line `TX-IDENTITY` fails its homepage). The
    HTML-ONE-H1 findings and the acceptance A6a two-h1 case are unchanged.
  - Existing tests updated only because the new plugin and its data now exist (none weakened):
    `check-plugins.test.js` (default plugin list adds `compliance.identity`); `check-exit-codes.test.js`
    (`check html/minimal` without `--site` now has a second `CHECK-SKIPPED`, for `compliance.identity`; the test
    also asserts which plugins were skipped); `validate-plugins.test.js` (the check-only plugin list adds
    `compliance.identity`); `data-validate.test.js` (cross-check list names the new producer);
    `rules-deferred.test.js` (the repo's own `TX-BROKER-NAME-SIZE` is now listed with "checked from Phase 3" for
    harbor; the "plugin rules carry no reason" assertion still covers every other entry). No `expect.yaml` or
    golden changed.
- **Notes:** Readings recorded in the rules' `verify_note`s: TX identity is checked on the homepage only (niche
  §9: "no explicit every-page rule found"); CA identity on every page is the engine's reading of "first point of
  contact" plus the §4.2 site-wide footer requirement; WA also requires the broker's licensed name (DOL guidance
  "firm's and the broker's licensed names"); FL's "all ads include the brokerage name" is checked at contact
  points only (pages without a contact point are not checked). Site-level checks cover only what the site schema
  does not already force (brokerage name and phone are required fields; TODOs are `CONTENT-TODO`'s): CA license
  numbers of eight digits and a CA team with a licensed member. To keep one root cause one finding,
  `CA-TEAM-LICENSE` fires on a page only when no licensed member is named there; a named member without a number
  is `CA-LICENSE-NUMBER`'s. Failed attempts: the first full `npm test` run failed 7 tests, the five listed above
  plus the two `check-suppressions.test.js` cases fixed by the two-h1 line; the first unit-test run failed two
  cases whose pages had no `<h1>` (HTML-ONE-H1 made the exit 1), fixed in the test's page helper.

## Step 3.5: Required links and license-type labels
- **Goal:** `check --site` verifies each state's required homepage links and notices with their exact
  labels, and flags license-type labels and titles the state forbids.
- **Deliverables:**
  - Rules in `data/compliance/states/TX.yaml` (`TX-IABS-LINK`, `TX-CPN-LINK`: one of the two exact labels
    each, readily noticeable on the homepage; label minimum sizes 10 pt = 13.33 px and 12 pt = 16 px as
    `deferred: { phase: 3 }` params; sales agent not called broker, no owner/president/CEO titles implying
    control) and `NY.yaml` (Housing and Anti-Discrimination Notice on the website, homepage link to the
    supervising broker's website when it has one, exact license-type labels and the prohibited ones;
    "above the fold" [S] as a deferred Phase 3 confirm; Reasonable Accommodation link and SOP posting as
    `engine.checklist` unverified `info` (A4)).
  - `packages/cli/src/checks/compliance/required-links.js` and `license-labels.js` (license-type
    vocabulary from rule params; people's license types from site content).
  - Fixtures `test/fixtures/html/compliance/{tx-missing-iabs, tx-wrong-label}/` (and a NY wrong-title case
    if the step finds no other test covers it); good fixtures and `html/minimal` updated to stay compliant.
  - `packages/cli/test/compliance-links-labels.test.js`.
  - `docs/contracts/compliance-markup.md` (required-link keys per rule) if changed.
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js
    packages/cli/test/compliance-links-labels.test.js packages/cli/test/compliance-fixtures.test.js &&
    bash scripts/acceptance/phase-1.sh`.
  - Expected: `tx-missing-iabs` exits 1 with only `TX-IABS-LINK`; `tx-wrong-label` exits 1 with only the
    label rule it breaks; the five good fixtures still exit 0; the NY checklist-only rules are listed in
    `rules_to_confirm` for NY sites and absent for TX sites; Phase 1 acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Label strings and sizes match niche §4.2/§9 character for character (asserted in the unit test)
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action command (`node --test --import ./test/setup/no-network.js packages/cli/test/compliance-links-labels.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`): exit 0; node:test
    `# tests 28 / # pass 28 / # fail 0` (14 unit cases + 14 fixture cases); acceptance ends `ALL PASS` (incl.
    `PASS A6a:minimal`, `PASS A6a:two-h1`, `PASS A6e`). Fixtures: `tx-missing-iabs` exits 1 with only
    `TX-IABS-LINK` (homepage, `missing`); `tx-wrong-label` exits 1 with only `TX-CPN-LINK` (marked link
    labelled "Consumer Protection Notice", `label`); new `ny-wrong-license-type` exits 1 with only
    `NY-LICENSE-TYPE` ("Licensed Sales Agent"); `ca-good`, `tx-good`, `fl-good`, `ny-good`, `wa-good` exit 0;
    `ny-missing-identity-on-search-page`, `ca-team-no-license`, `fl-team-banned-word`, `wa-realty-brand` still
    fail only on their own rules. NY checklist-only rules (`NY-LICENSE-TYPE-WORDING`,
    `NY-REASONABLE-ACCOMMODATION-LINK`, `NY-SOP-POSTING`) and the Phase 3 `NY-HOUSING-NOTICE-PLACEMENT` are in
    `rules_to_confirm` for the NY client and absent for TX (TX lists `TX-BROKER-NAME-SIZE`, `TX-CPN-LINK-SIZE`,
    `TX-IABS-LINK-SIZE`). The unit test reads `docs/research/niche.md` and asserts each TX label appears as
    `"<label>" (≥N pt)` (§4.2) and `"<label>" ≥N pt` (§9) with N = the size rule's `min_pt` (10, 12),
    `min_px` = N x 4/3 (13.33, 16), the TX title sentence and the NY prohibited-label sentence verbatim.
  - Regression gate: `npm test` exit 0 (594 tests, 593 pass, 0 fail, 1 skipped: the pre-existing root-only
    J1-19 skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `re-engine data validate`
    exit 0 (PASS, 0 findings); `bash scripts/acceptance/phase-1.sh` `ALL PASS`; `npm run test:coverage` exit 0
    (all files 99.68 lines / 95.16 branches / 99.05 functions; `required-links.js` 99.05 / 91.72 / 100,
    `license-labels.js` 100 / 89.68 / 100). No `.claude-plugin/`, `.mcp.json` or `packages/mcp` change, so
    `claude plugin validate .` was not required. No dependency added.
  - Data (`TX.yaml`, `NY.yaml` `meta.version` 2 -> 3; meta sources gain 22 TAC §531.20/§531.18 and the DOS
    guidance): `TX-IABS-LINK`, `TX-CPN-LINK` (blocker/primary, homepage, the two exact labels each, target must
    open), `TX-LICENSE-TITLE` (blocker; `sales_agent` not called broker/owner/president/CEO, also in the domain),
    deferred `TX-IABS-LINK-SIZE`, `TX-CPN-LINK-SIZE` (`browser.prominence`, phase 3; `min_sizes` 10 pt = 13.33 px,
    12 pt = 16 px); `NY-HOUSING-NOTICE` (blocker, on the site, shown or linked), `NY-BROKER-SITE-LINK` (blocker,
    homepage, to `identity.brokerage.website` when set), `NY-LICENSE-TYPE` (blocker; "sales associate",
    "licensed sales agent", plain "broker" for an associate broker), deferred `NY-HOUSING-NOTICE-PLACEMENT`
    (confirm/secondary [S], above the fold), checklist-only `NY-REASONABLE-ACCOMMODATION-LINK`, `NY-SOP-POSTING`
    (info/unverified [S], A4) and `NY-LICENSE-TYPE-WORDING` (info/primary).
  - Files: `data/compliance/states/{TX,NY}.yaml`; `packages/cli/src/checks/compliance/{required-links.js,
    license-labels.js,index.js,markup.js}`; `packages/cli/test/compliance-links-labels.test.js`;
    `test/fixtures/html/compliance/{tx-missing-iabs,tx-wrong-label,ny-wrong-license-type}/`; good fixtures:
    `tx-good/dist/notices/*.pdf` (the TREC links now open real files of the built site),
    `ny-good` and `ny-missing-identity-on-search-page` (marked notice link on every page, the notice file, the
    broker-site link marked). Docs (Conventions): `docs/contracts/{compliance-markup,check-plugins,data-files,
    content-model,intake-and-brief}.md`, `data/README.md`, `CHANGELOG.md`. No `expect.yaml` changed.
  - Outside the deliverables (A10): `test/fixtures/html/minimal/index.html` and `test/fixtures/html/core/two-h1/
    index.html` gained the two TREC links (unmarked, exact labels) and a `notices/` folder with the two files,
    because Phase 1 A6a and `check-suppressions.test.js` check them against harbor and expect exit 0;
    `packages/cli/test/compliance-markup.test.js` gained a case for the container-mark change below.
  - Existing tests updated only because the new plugins and rules exist (none weakened):
    `check-plugins.test.js` (default plugin list); `check-exit-codes.test.js` (two more `CHECK-SKIPPED` without
    `--site`, named); `validate-plugins.test.js` (check-only plugin list); `data-validate.test.js` (cross-check
    list names both producers); `rules-deferred.test.js` (the repo's TX later-phase rules now include the two
    link-label sizes); `compliance-identity.test.js` (Step 3.4 test: its TX homepage fragment gains the two TREC
    links with https targets so its exit-0 cases stay about identity; TX deferred list adds the two sizes, NY's
    adds `NY-HOUSING-NOTICE-PLACEMENT`). No golden changed.
- **Notes:** Readings: the niche report gives no exact NY link labels or accepted license-type wording (A3), so
  `NY-HOUSING-NOTICE` is found by its mark or a link whose label contains "Housing and Anti-Discrimination
  Notice", and the accuracy of a stated NY license type is the checklist-only `NY-LICENSE-TYPE-WORDING` (an
  addition to the deliverable list, so the requirement is not silently unchecked); `NY-LICENSE-TYPE` checks
  only the prohibited labels. "Prominently displayed on websites" [P] is checked as present on some page; the
  [S] homepage/above-the-fold reading is the Phase 3 confirm. The NY broker link uses
  `identity.brokerage.website` (the supervising broker's firm site). TX associated-broker wording ("should") is
  not checked. "Including in a URL" is checked on the `site_url` host only when every TX licensee on the site is
  a sales agent; page paths are not (topic pages such as `/owner-financing/` would be false hits). Label
  comparison ignores case and white space. `markup.js` `requiredLinks` now takes a container mark's label and
  target from its first visible `<a href>` (contract updated). The PDFs are text placeholders. One failed
  attempt: the first full `npm test` run failed 24 tests (Phase 1 fixtures without the TREC links, then 7 list
  assertions), fixed as listed above; the first unit-test run failed on finding order (sorted in the test).
