# Follow-ups

Upheld nits, pre-existing issues and deferred ideas, by phase. Items carried from Phase 1's judgments came
from `process/CARRY-FORWARD.md` in the shared folder (decision D-010). Mark an item `(done in Phase N, <ref>)`
when it is handled; never delete one.

## For Phase 2 (from Phase 1 judgments)
- Scope the RELEASE-DATA-STALE gate to compliance rules that apply to the site (`applies_to` states/segments), not every loaded compliance file; and pin `RE_ENGINE_NOW` in every test and acceptance step that asserts `--release` results (also Phase 7 demo e2e tests), since compliance data dated 2026-12-15 goes stale after 90 days (done in Phase 2, step 6.2: `core.site-gates` computes `RELEASE-DATA-STALE` from the compliance rules that apply to the site's license states and segment (`appliesTo`) and the meta of the files holding them (rule-less compliance files kept), naming the oldest applicable stale item; `test/repo/release-clock.test.js` checks that every test file and acceptance script passing `--release` pins `RE_ENGINE_NOW` or uses `runCli`, which covers the Phase 7 demo e2e tests under `test/` once they exist; documented in `docs/contracts/data-files.md`, Staleness) (from P1-R1-FIT-2; judge round 1)
- Define how rules whose producer arrives in a later phase (e.g. the computed-size/prominence rule ids that Phase 3's browser harness evaluates) and info-only unverified rules are represented in data while `data validate` and `check` still enforce a registered producer (J1-3) (done in Phase 2, step 2.4: checklist-only rules use `check: engine.checklist` with severity info, later-phase rules carry `deferred: { phase, reason }` and name the producer that phase registers, `check --site` lists both under `rules_to_confirm` with a `reason`; the next half stays open for step 6.1); build the report's "Rules to confirm" section and `--broker-checklist` from the data for the site's state, independent of which plugins ran (done in Phase 2, step 6.1: `check --site` computes `rules_to_confirm` from the rule registry and the site's license states and segment via `appliesTo`, each entry with a `reason`; `check --site DIR --out-dir DIR --broker-checklist` writes `broker-checklist.md` with every applicable confirm rule and rule to confirm, their acknowledgment status and a broker sign-off; the MCP `check` tool takes `broker_checklist`) (from P1-R1-FIT-3; judge round 1)
- `intake validate` applies `intake.acknowledgments` to confirm findings (same matcher and ACK-UNUSED behaviour as `check`), with a fake-plugin test and the unsupported-state fixture (OR) acceptance case; decide and document whether `check --site` also honours intake acknowledgments (done in Phase 2, step 3.3: `intake validate` applies them with the `check` matcher and `ACK-UNUSED`; `content validate` applies `site.yaml` `compliance.acknowledged` without `ACK-UNUSED`; `check --site` applies only `site.yaml` acknowledgments, documented in `docs/contracts/suppressions-and-acks.md` and `intake-and-brief.md`; the OR cases and a fake-plugin matcher test are in `packages/cli/test/intake-validate.test.js`) (from P1-R1-FIT-4; judge round 1)
- Extend `applies_to` with a state exclusion (or equivalent) so "blocker in CA, warn elsewhere" is expressible without listing every state; decide whether `ctx.report()` drops or rejects findings for rules that do not apply to the site (done in Phase 2, step 2.2: `applies_to.exclude_states`; out-of-scope reports are CHECK-CRASHED); define page kinds for `applies_to.pages` in the compliance-markup contract, including a listings index/search kind that Phase 3's JS budget needs (done in Phase 2, step 2.3: page kinds incl. `listings-index`, `legal` and `other` in `docs/contracts/compliance-markup.md`; plugins test `rulePagesInclude(rule, pageKind(page))`) (from P1-R1-FIT-5; judge round 1)
- Add optional `mls.profile` (id of an mls-profile data file; absent = `_strict-default`) to the site and intake schemas, validated against `ctx.data.byId()`, and document it in the content model (done in Phase 2, step 2.5: `mls.profile` is the kebab-case `meta.id` of an mls-profile file, absent means `strict-default`; an id with no loaded mls-profile file is `MLS-PROFILE-UNKNOWN` (blocker) at `/mls/profile` in `content validate`, `intake validate` and `check --site`; documented in `docs/contracts/content-model.md` and `intake-and-brief.md`) (from P1-R1-FIT-6; judge round 1)
- Run identity compliance checks (team name, state identity elements) on site content (`content/site/site.yaml`) as well as on intake, since `site.yaml` is authoritative after scaffolding (done in Phase 2, step 3.2, for team names: `compliance.team-name` reads `identity.team.name` in `content validate` and `check --site` and `team.name` in `intake validate`; fully done in Phase 2, step 3.4, for the state identity elements: `compliance.identity` checks built pages in `check --site` against the brokerage identity, team and people's licenses in `site.yaml` and the people files, and reports a California license number in a people file that is not eight digits and a California team with no licensed member; `intake validate` does not run it, since the identity elements are verified on built pages) (from P1-R1-FIT-7; judge round 1)
- In the next `core-rules` bump, reword the fix line of every rule that can carry `safeParseBounded`'s overflow issue ("Too many schema errors to list; validation stopped; the longest list is ..."): `CONTENT-SCHEMA`, `INTAKE-SCHEMA`, `BRIEF-SCHEMA` and `DATA-SCHEMA` (today "Correct the field named in the message."), e.g. "Correct the field named in the message; if validation stopped, find the list with very many invalid items.", and either reword `KNOWLEDGE-FRONTMATTER`'s fix for that case or route a knowledge-frontmatter overflow to `DATA-SCHEMA`; add a test that the md report for the overflow case (140 000 invalid `people[0].licenses` beside 200 000 valid `mls.names`) shows the new Fix line (done in Phase 2, step 2.6: the four schema rules' fix reads "Correct the field named in the message; if validation stopped, find the list with very many invalid items."; `KNOWLEDGE-FRONTMATTER`'s fix was reworded the same way rather than routing its overflow to `DATA-SCHEMA`; core-rules version 6; `packages/cli/test/schema-bounded.test.js` checks the md Fix line) (from P1-R6-FIT-1; judge round 6)

## For Phase 3 (from Phase 1 judgments)
- With the asset checks, restrict `DistFile.readText()` to text extensions (throw or refuse on binary files) and have every binary consumer use `readBytes()` (from P1-R1-FIT-10; judge round 1)
- Reword `BROWSER-UNAVAILABLE`'s fix text once the browser harness exists (Phase 1 round 5 note).

## For Phase 4 (from Phase 1 judgments)
- Wire `test/template/**` into one of the Definition-of-done scripts (`npm test`, `npm run test:browser` or `npm run test:e2e`) so the whole-engine DoD command runs the offline template tests, and update `docs/architecture.md` and its docs test accordingly (from P1-R2-FIT-4; judge round 2)

## For Phase 3 (from Phase 2)
- Register the check producer `browser.prominence` that the Phase 2 later-phase rules name (`deferred`, phase 3:
  TX broker-name ratio and IABS/CPN link-label sizes, FL team-name size, CA license-number size and broker-identity
  prominence, Block R size and isolation, NY housing-notice placement "above the fold"), reading their `params`
  from `data/compliance/`, so those rules leave "Rules to confirm" and are checked on computed styles
  (`docs/contracts/check-plugins.md`, reserved producer ids) (from Phase 2 Steps 2.4, 3.4, 3.5, 4.2; step 6.6)
- (round 3 C3) a `deferred` `browser.prominence` rule for §1026.24(c)/(f) prominence and proximity: a rate no more conspicuous than the APR (comment 24(f)-2).

## For Phase 4 (from Phase 2)
- [ ] The Astro template emits the Phase 4 compliance scope marks of `docs/contracts/compliance-markup.md`
  § Scope marks on every relevant component: `data-re-ad` on every financing block or payment/rate example
  (Phase 5 components with one included, as the contract's § Which phase renders each mark says),
  `data-re-contact-area` (or an identity line) around every contact point with the identity shown next to it, and
  `data-re-identity` parts including `title` wherever a licensee's title is shown. Template tests prove it: each
  component's rendered output carries its marks, and a built example site gives no `-UNMARKED` finding under
  `re-engine check --site`. Without the marks every template page gets confirm findings (D-017, D-018; Phase 2
  Stage 7). The listing, group, sold-role and altered-container marks are Phase 5's and the consent-disclosure
  mark Phase 6's (below; review round 5 C4 split this item by phase)
- [ ] (review round 5 C3) Listing groups and section prose: a `data-re-listing-group` holds the cards and only a
  heading or ribbon about them. Section prose about the agent (a bio, or a "has sold more than 200 homes"
  subtitle) stays outside every group, since a group's own text is read into every card in it (probe `r4_l2` in
  `test/fixtures/html/scope-probes/table.yaml`; with that subtitle inside the group an active card gives a
  `NAR-12-7` blocker, marked). The template's section and header components put a section's subtitle outside the
  group they wrap around its cards. A template test renders a listings section with an agent subtitle and asserts
  no `NAR-12-7` (with a fixture card until Phase 5's ListingCard exists; Phase 5 reruns it with its own card)

## For Phase 5 (from Phase 2)
- [ ] (review round 5 C4) The Phase 5 listing and image components emit their compliance scope marks of
  `docs/contracts/compliance-markup.md` § Scope marks: `data-re-listing` on every listing card or block,
  `data-re-listing-group` around every card grid or section (holding the cards and only a heading or ribbon about
  them, as the Phase 4 C3 item above says; a lone card gets its own group), `data-re-sold-role` on every sold
  item's role statement, and `data-re-altered` on the container (such as the `<figure>`) of every altered image,
  with its label and original link inside it. Template tests prove it: each component's rendered output carries
  its marks, the Phase 5 fixture build gives no `-UNMARKED` finding under `re-engine check --site`, and the broken
  variants (for example a sold item without its role) give the base rule ids (`NAR-12-7`, `LISTING-SOLD-ROLE`,
  `LISTING-STATUS-LABEL`, `CA-ALTERED-IMAGE`), not the twins (D-017, D-018; Phase 2 Stage 7)

## For Phase 6 (from Phase 2)
- Register the check producer `compliance.legal-pages` for the later-phase rule `NAR-12-11` (privacy statement on
  the site's legal pages), with the CalOPPA and CCPA context in `knowledge/compliance/privacy.md` (from Phase 2
  Steps 2.4 and 6.4; step 6.6)
- [ ] (review round 5 C4) The Phase 6 consent forms emit `data-re-consent-disclosure` around the SMS consent
  disclosure of every SMS box (`docs/contracts/compliance-markup.md` § Scope marks). Template tests prove it: the
  Phase 6 fixture build gives no `CONSENT-SMS-DISCLOSURE-UNMARKED`, and the broken consent variants give
  `CONSENT-SMS-DISCLOSURE` (D-017, D-018; Phase 2 Stage 7)

## From Phase 2 review round 1 (upheld nits; judgment in process/phases/phase-2/round-1/judgment.md)

- [ ] C4 (For Phase 7): the four lookup tools (`compliance_requirements`, `team_name_check`, `fair_housing_lint`, `rule_info`) are MCP-only; Phase 7 either adds `re-engine lookup …` or records how exported plain skills cover them.
- [ ] C5: replace the stale `DEPENDENCIES.md` Phase 2 audit paragraph with the audit result (0 vulnerabilities at f627982); phrase README/CHANGELOG as "Phase 2 adds …" rather than "is complete".
- [ ] C5 (For Phase 3): MCP protocol 2026-07-28 `server/discover` support (Claude Code probes it first and falls back; ADR-0005).
- [ ] C8: whole-word `phrasePattern` matching for licensee names in `identity.js` and `license-labels.js`. (license-labels half done in Phase 2 Step 7.8, commit f0e0680, merge edfecc4: `namesPerson` matches names whole-word through `phrasePattern`; identity half still open: `identity.js` still finds licensee names with `includes`)
- [ ] C9: use the schema's `isTodo` in `realtor.js`, `consent.js`, `listings.js`.
- [ ] C10: in `realtor.js`, compare the logo file size with `MAX_LOGO_BYTES` before reading; report `not-official` instead of crashing.
- [ ] C11: make the `listings.js` `PATTERNS` cache per run.
- [ ] C15: cap the MCP stdio line buffer (answer `-32700`, drop to the next newline) with a `runStdio` test.
- [ ] Boss (For Phase 3): `test/repo/test-globs.test.js` does not cover the `packages/mcp` workspace; `claude plugin validate` advises declaring `network.hosts` (plugin-directory advisory).

## From Phase 2 review round 2 (upheld nits and pre-existing; judgment in process/phases/phase-2/round-2/judgment.md)

- [x] C1 (wording): `knowledge/compliance/overview.md` Reg Z paragraph: a payment, down payment or finance charge example blocks; a term stated alone is held as confirm (`REGZ-TERM-MENTION`, all page kinds). (done in Phase 2, research loop commit 4c2d0ba, D-014: the `REGZ-TRIGGER` paragraph now says the engine blocks a payment, down-payment or finance-charge example unless all required terms are in the same block, also with a rate, and that a term of repayment stated alone is held as a confirm)
- [x] C1 (pre-existing): a stated rate alone ("Rates from 6.25%") gives no Reg Z finding; research request in round 2 (see DECISIONS-LOG). (done in Phase 2, research loop commit 4c2d0ba, D-014: new rule `REGZ-RATE-NO-APR` in `reg-z-triggers.yaml` version 4, confirm on every page kind (12 CFR §1026.24(c)), for a rate with no trigger term and no APR in its block; golden fixture `regz-rate-no-apr`; the niche report, N49 wording and roadmap: decided in D-014/D-015; wording questions queued)
- [ ] C3: `broker-checklist.js` imports `STATE_SUPPORT_RULES` / `STATE_SUPPORT_PLUGIN_ID` and an exported fallback warning from `state-support.js`; state and segment support obtained one way; `runner.js` stays generic.
- [ ] C9 (C14 duplicate): check `report.md`, `report.json` and `broker-checklist.md` with `assertWritableTarget` before any write (CLI and MCP `check`); drop the `broker-checklist.md` exemption in the C13 test.
- [ ] C10: broker checklist "Not checked" text says "only federal, national and the supported states' rules are" when a supported license state exists.
- [ ] C11: bound `endsWithNameIn`'s backward skip and cache it per separator; compute whitespace-token bounds once per line for `tokenAround` (pre-existing part); qualify the "linear time" claims in CHANGELOG and `realtor.js`; timing tests for a ~200 KB `realtor-` token and a dot run before a comma.
- [x] C13: make `isPageWide` O(1) per call (cache root or page-wide flag per element). (done in Phase 2, aa93db8)
- [ ] C15: test the no-follow helper's race path (mock `fs.renameSync`), temp-file cleanup after a failed rename and the non-regular `kindOf` branch.
- [x] C16 (pre-existing): bound `titleWindow` to a prefix of `rest` (~200 chars) and pass an offset instead of slicing per occurrence. (done in Phase 2 Step 7.8, commit f0e0680, merge edfecc4: `titleWindow` is removed; a grep for it over `packages/` prints nothing)

## From Phase 2 review round 3 (upheld nits and pre-existing; judgment in process/phases/phase-2/round-3/judgment.md)

- [x] C6/C17 (nit, pre-existing): a sold heading over a grid naming several listings, or directly in a page-wide block (also `<main><div class="container"><h1>Recently sold</h1>` with one card, and a lone card that is main's whole content), is not read into the cards' blocks. Such a heading should count for every card under it, but it needs an outline/heading-scope design that does not make a hero `h1` with "sold" a non-suppressible blocker (one option: a separate confirm-level rule for heading-derived sold claims). Probes `c6a`, `c6b`, `c6b2`, `c6c`, `c17`, `j_c2`, guard `j_fp_cont_divcard` (round-3 review files). Related: in `c6a` the closed card gets a false `LISTING-STATUS-LABEL`. (done in Phase 2 Step 7.5, commit 59ccad3, merge 451b939: a `data-re-listing-group` heading counts for every card in it, and an unmarked sold heading gives the `-UNMARKED` twins; Step 7.9, commit 462e4ee, merge 0c68748, puts the probes in `test/fixtures/html/scope-probes/table.yaml`: `c6a` marked gives `NAR-12-7` alone, with no `LISTING-STATUS-LABEL`, and unmarked the three listing twins; `c6b`, `c6b2`, `c6c`, `j_c2` and the `j_fp_*` guards give their recorded results)
- [x] Fix 2 out of scope: a sold "ribbon" paragraph beside a card list (not a heading), and bio "sold" text in a shared plain-`div` wrapper with no card element (false `NAR-12-7`). (done in Phase 2 Step 7.5, commit 59ccad3, merge 451b939: a ribbon paragraph inside a `data-re-listing-group` counts for its cards, and unmarked text is read run by run, so a bio gives at most a confirm twin, never `NAR-12-7`; the round 3 C8 bio probes are in `scope-probes/table.yaml`, Step 7.9, commit 462e4ee)
- [ ] C11 (nit): add `rates: #%`, `rate: #%`, `rates at #%`, `rate at #%`, `interest rates at #%`, `arm(s) at #%`, guarded by `rate_exclusions` ("tax rate: 1.1%", "vacancy rate: 3%"), with a phrasing table test.
- [ ] C15 (nit): bound `NUM`'s group repetition (`\d{1,3}(?:,\d{3}){1,5}(?:\.\d+)?`) or add `(?<!\d,)` before a placeholder; timing test with a 200 KB `1,111,…` run through `lintRegZ` and `lintRate`, each under 1 s.
- [x] Fix 1 out of scope (pre-existing): ", Sales Agent | Broker" ends the title window at the bar, so a title after a bar inside a comma window is not read. (done in Phase 2 Step 7.8, commit f0e0680, merge edfecc4: the title window is removed; ", Sales Agent | Broker" gives `TX-LICENSE-TITLE-UNMARKED`, and inside a marked `title` part `TX-LICENSE-TITLE`, in `compliance-links-labels.test.js`)
- [x] Fix 3 out of scope: a no-main page shell whose header or footer is not a landmark element, or with a sibling larger than the shell; also a shell nested in one body child (`<body><div id="app">shell + off-canvas nav</div>`). (done in Phase 2 Steps 7.6, commit 9f31eb4, merge 94902b5, and 7.9, commit 462e4ee, merge 0c68748: the page-shell heuristics are retired; the round 3 C7 shell probes in `scope-probes/table.yaml` give `FL-IDENTITY` marked and `FL-IDENTITY-UNMARKED` unmarked)
- [ ] Fix 5 out of scope (legal reading): whether "100% financing" / "no money down" copy is a §1026.24(d) down-payment trigger for `REGZ-TRIGGER`.
- [ ] `knowledge/compliance/overview.md` gives "5.99% financing" as a rate-statement example; after fix 5 the engine flags "financing at 5.99%" but not that word order. Reword the example or add the template back with a guard.

### From the Reg Z research loop (D-014; round 3 C3)
- [ ] §1026.24(f)(3) payment disclosures (each payment; taxes-and-insurance statement).
- [ ] §1026.24(i)(1) "fixed" in variable-rate ads.
- [ ] `disclosures.rate_change` accepting "adjustable"/"variable" without a may-increase statement.
- [ ] Require a page `target` on Reg Z confirm acknowledgments.

## From Phase 2 review round 4 (closed early for the redesign; report in process/phases/phase-2/round-4/report.md)

- [x] R2-1 (C8 residual, custom-element wrapper), R2-2 (C5 residual, serial comma), R2-3 (sponsoring or
  supervising broker read as a TX title), R2-6 (section header subtitle): superseded by the scope redesign (D-017);
  each probe is covered marked and unmarked (done in Phase 2 Step 7.9, commit 462e4ee, merge 0c68748: each probe
  is a row of `test/fixtures/html/scope-probes/table.yaml`, run by `compliance-scope-regression.test.js` and by
  `phase-2.sh` `B16:scope-regression` from Step 7.10; title shapes Step 7.8, commit f0e0680; listing shapes
  Step 7.5, commit 59ccad3).
- [x] R3-1 = R2-4: a `rate_exclusions` word counts only across spaces or hyphens, never across sentence
  punctuation (done in Phase 2 Step 7.4, commits aef78af and fix 8e57dd5, merge 7f225df: `reg-z-triggers.yaml`
  version 7).
- [x] R2-5: add `escalation`, `increase`, `listing` to `rate_exclusions` (done in Phase 2 Step 7.4, commits
  aef78af and fix 8e57dd5, merge 7f225df: `reg-z-triggers.yaml` version 7).
- [x] R1-1: PR description lists D-016 and the C6/C17 limit (to be handled by the boss's rewrite of the PR description;
  not a plan step). (done in the round-5 PR description, head 03fbd0f)

## From Phase 2 review round 5 (upheld nits and moved items; judgment in process/phases/phase-2/round-5/judgment.md)

- [x] C4 (nit): split the template-marks follow-up by phase: `data-re-ad`, contact areas and identity parts stay
  under Phase 4; "For Phase 5 (from Phase 2)" holds the listing, group, sold-role and altered-container marks with
  a "no `-UNMARKED` on the Phase 5 fixture build" test; "For Phase 6 (from Phase 2)" holds
  `data-re-consent-disclosure`. (done in Phase 2 review round 5 fixes: the three sections above)
- [ ] C5 (nit): one exported visible-text-outside helper in `markup.js`, built on `NEVER_TEXT`/`altOf`, used by
  `listings.js` `readText` and `license-labels.js` `textOutside`; delete the two local `NO_TEXT` copies.
- [ ] C6 (nit): tick R1-1 above and append a superseded note to D-016 in `plan/DECISIONS-LOG.md` (D-017/D-018;
  Step 7.9 removed the page-wide code). (R1-1 half done in Phase 2 review round 5 fixes; the D-016 note is the
  boss's)
- [ ] C15 (nit): in `compliance-scope-regression.test.js`, assert `removed > 0` for every `GOOD` entry or drop the
  mark-less fixtures (`ca-good`, `ny-good`, `wa-good`); add a good page variant with a marked financing example, a
  marked title part and a marked altered figure so stripping exercises them; remove the unreachable `gap`
  exemption.
- [ ] From C2 (nit): one README "Phase 2 added" bullet on the scope marks and the nine `-UNMARKED` twins.

## Open questions for Ricky (not blocking)
- License: everything is `UNLICENSED`; `plugin.json` has no `license` field (D-007).
- [ ] Niche report §4.9: should it gain a §1026.24(c) [P] finding (a stated rate must be stated as an APR)? (D-015, round 3 C2)
- [ ] N49: should a stated rate be a blocker on any page kind, instead of the confirm `REGZ-RATE-NO-APR` that holds the site until the broker acknowledges it? (D-015, round 3 C2)
