# Follow-ups

Upheld nits, pre-existing issues and deferred ideas, by phase. Items carried from Phase 1's judgments came
from `process/CARRY-FORWARD.md` in the shared folder (decision D-010). Mark an item `(done in Phase N, <ref>)`
when it is handled; never delete one.

## For Phase 2 (from Phase 1 judgments)
- Scope the RELEASE-DATA-STALE gate to compliance rules that apply to the site (`applies_to` states/segments), not every loaded compliance file; and pin `RE_ENGINE_NOW` in every test and acceptance step that asserts `--release` results (also Phase 7 demo e2e tests), since compliance data dated 2026-12-15 goes stale after 90 days (from P1-R1-FIT-2; judge round 1)
- Define how rules whose producer arrives in a later phase (e.g. the computed-size/prominence rule ids that Phase 3's browser harness evaluates) and info-only unverified rules are represented in data while `data validate` and `check` still enforce a registered producer (J1-3) (done in Phase 2, step 2.4: checklist-only rules use `check: engine.checklist` with severity info, later-phase rules carry `deferred: { phase, reason }` and name the producer that phase registers, `check --site` lists both under `rules_to_confirm` with a `reason`; the next half stays open for step 6.1); build the report's "Rules to confirm" section and `--broker-checklist` from the data for the site's state, independent of which plugins ran (from P1-R1-FIT-3; judge round 1)
- `intake validate` applies `intake.acknowledgments` to confirm findings (same matcher and ACK-UNUSED behaviour as `check`), with a fake-plugin test and the unsupported-state fixture (OR) acceptance case; decide and document whether `check --site` also honours intake acknowledgments (from P1-R1-FIT-4; judge round 1)
- Extend `applies_to` with a state exclusion (or equivalent) so "blocker in CA, warn elsewhere" is expressible without listing every state; decide whether `ctx.report()` drops or rejects findings for rules that do not apply to the site (done in Phase 2, step 2.2: `applies_to.exclude_states`; out-of-scope reports are CHECK-CRASHED); define page kinds for `applies_to.pages` in the compliance-markup contract, including a listings index/search kind that Phase 3's JS budget needs (done in Phase 2, step 2.3: page kinds incl. `listings-index`, `legal` and `other` in `docs/contracts/compliance-markup.md`; plugins test `rulePagesInclude(rule, pageKind(page))`) (from P1-R1-FIT-5; judge round 1)
- Add optional `mls.profile` (id of an mls-profile data file; absent = `_strict-default`) to the site and intake schemas, validated against `ctx.data.byId()`, and document it in the content model (done in Phase 2, step 2.5: `mls.profile` is the kebab-case `meta.id` of an mls-profile file, absent means `strict-default`; an id with no loaded mls-profile file is `MLS-PROFILE-UNKNOWN` (blocker) at `/mls/profile` in `content validate`, `intake validate` and `check --site`; documented in `docs/contracts/content-model.md` and `intake-and-brief.md`) (from P1-R1-FIT-6; judge round 1)
- Run identity compliance checks (team name, state identity elements) on site content (`content/site/site.yaml`) as well as on intake, since `site.yaml` is authoritative after scaffolding (from P1-R1-FIT-7; judge round 1)
- In the next `core-rules` bump, reword the fix line of every rule that can carry `safeParseBounded`'s overflow issue ("Too many schema errors to list; validation stopped; the longest list is ..."): `CONTENT-SCHEMA`, `INTAKE-SCHEMA`, `BRIEF-SCHEMA` and `DATA-SCHEMA` (today "Correct the field named in the message."), e.g. "Correct the field named in the message; if validation stopped, find the list with very many invalid items.", and either reword `KNOWLEDGE-FRONTMATTER`'s fix for that case or route a knowledge-frontmatter overflow to `DATA-SCHEMA`; add a test that the md report for the overflow case (140 000 invalid `people[0].licenses` beside 200 000 valid `mls.names`) shows the new Fix line (from P1-R6-FIT-1; judge round 6)

## For Phase 3 (from Phase 1 judgments)
- With the asset checks, restrict `DistFile.readText()` to text extensions (throw or refuse on binary files) and have every binary consumer use `readBytes()` (from P1-R1-FIT-10; judge round 1)
- Reword `BROWSER-UNAVAILABLE`'s fix text once the browser harness exists (Phase 1 round 5 note).

## For Phase 4 (from Phase 1 judgments)
- Wire `test/template/**` into one of the Definition-of-done scripts (`npm test`, `npm run test:browser` or `npm run test:e2e`) so the whole-engine DoD command runs the offline template tests, and update `docs/architecture.md` and its docs test accordingly (from P1-R2-FIT-4; judge round 2)

## Open questions for Ricky (not blocking)
- License: everything is `UNLICENSED`; `plugin.json` has no `license` field (D-007).
