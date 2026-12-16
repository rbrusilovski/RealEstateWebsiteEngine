# Changelog

## 0.2.0 (unreleased) - Phase 2 compliance rules data, compliance checks and MCP server

Phase 2 (roadmap "Compliance rules data and compliance checks" and section 1.8 "MCP server") is complete:
`npm run acceptance` runs `scripts/acceptance/phase-1.sh` and the new `scripts/acceptance/phase-2.sh`, and both
end `ALL PASS`. No registry dependency was added in Phase 2.

- MCP server foundation (Steps 1.1-1.4): ADR-0005 chooses a zero-dependency stdio JSON-RPC server over the
  official SDK; new workspace `packages/mcp` (`bin/re-engine-mcp.js`, `src/server.js`, `src/tools/`); the
  programmatic API `@website-engine/cli/api` (`packages/cli/src/api.js`) that the CLI commands and the MCP
  tools share; tools `data_validate`, `data_stale`, `intake_validate`, `brief_validate`, `content_validate`
  and `check` returning the CLI's JSON reports (`check` writes only into the caller's `out_dir`); the
  plugin's `.mcp.json` declaring the `website-engine` server; the CLI/MCP registry cross-check
  (`test/repo/mcp-registry.test.js`; `help` is CLI-only with a reason); `docs/contracts/mcp.md`.
- Compliance data representation (Steps 2.1-2.4): data kinds `state-profile`, `mls-profile` and `term-list`
  (a small header around `rules`); `applies_to.exclude_states`, and a finding for a rule outside the run's
  scope is a plugin bug (`CHECK-CRASHED`); `docs/contracts/compliance-markup.md` with page kinds
  (`applies_to.pages`), the `data-re-*` marks and the markup helpers; checklist-only rules
  (`check: engine.checklist`, severity info) and later-phase rules (`deferred: { phase, reason }`, producers
  `browser.prominence` and `compliance.legal-pages`), listed under "Rules to confirm" with a `reason`.
- State compliance profiles `data/compliance/states/{CA,TX,FL,NY,WA}.yaml` and the federal-only
  `states/_unsupported.yaml`; the first compliance check plugin, `compliance.team-name`, checks the team
  name against each license state's team-name rule (`CA-TEAM-NAME` ... `WA-TEAM-NAME`, blockers) in
  `intake validate`, `content validate` and `check --site`.
- Optional `mls.profile` in `site.yaml` and `intake.yaml` (the `meta.id` of an `mls-profile` data file;
  absent means `strict-default`); an id with no loaded profile is the new core rule `MLS-PROFILE-UNKNOWN`
  (blocker) in `content validate`, `intake validate` and `check --site` (core-rules version 5).
- Fix lines of `CONTENT-SCHEMA`, `INTAKE-SCHEMA`, `BRIEF-SCHEMA`, `DATA-SCHEMA` and `KNOWLEDGE-FRONTMATTER`
  say what to do when validation stopped on too many schema errors ("if validation stopped, find the list
  with very many invalid items"); core-rules version 6.
- Unsupported states and segments (Step 3.3): the plugin `compliance.state-support` reports
  `INTAKE-STATE-UNSUPPORTED` (confirm) for a license state with no supported state profile, with
  `STATE-MANUAL-REVIEW` (warn) quoting the federal-only profile's operator warning, and
  `INTAKE-SEGMENT-UNSUPPORTED` (confirm) for the property_manager, investor, mortgage and
  appraiser_inspector segments, in `intake validate` and `check --site` (new core rules; core-rules
  version 7). `intake validate` applies `intake.yaml` `acknowledgments` to confirm findings (same matcher
  and `ACK-UNUSED` as `check`); `content validate` applies `site.yaml` `compliance.acknowledged` (no
  `ACK-UNUSED` there); `check --site` still applies only `site.yaml` acknowledgments.
- Identity and license numbers on built pages (Step 3.4): the plugin `compliance.identity` (`check --site`)
  reports `CA-IDENTITY`, `TX-IDENTITY`, `FL-IDENTITY`, `NY-IDENTITY` and `WA-IDENTITY` (the brokerage
  identity each state requires on every page, on the homepage or next to every contact point),
  `CA-LICENSE-NUMBER` (the eight-digit number of each named California licensee, on the page and in their
  people file) and `CA-TEAM-LICENSE` (a page showing a California team name names a licensed member), all
  blockers. The size and prominence rules `TX-BROKER-NAME-SIZE`, `FL-TEAM-NAME-SIZE`,
  `CA-LICENSE-NUMBER-SIZE` and `CA-BROKER-PROMINENCE` are later-phase rules (`browser.prominence`, Phase 3)
  listed under "Rules to confirm". State profiles version 2.
- Required links and license-type labels (Step 3.5): the plugin `compliance.required-links` (`check --site`)
  reports `TX-IABS-LINK` and `TX-CPN-LINK` (the two TREC notice links on the homepage, each with one of its
  two exact labels and a target that opens), `NY-HOUSING-NOTICE` (the Housing and Anti-Discrimination
  Notice shown or linked on the site) and `NY-BROKER-SITE-LINK` (the homepage links to the supervising
  broker's website when site.yaml names one); `compliance.license-labels` reports `TX-LICENSE-TITLE` (a
  Texas sales agent called broker, owner, president or CEO on a page, in `role_title` or in the site's
  domain) and `NY-LICENSE-TYPE` ("sales associate", "licensed sales agent", plain "broker" for an associate
  broker); all blockers. `TX-IABS-LINK-SIZE`, `TX-CPN-LINK-SIZE` (10 pt / 12 pt label sizes) and
  `NY-HOUSING-NOTICE-PLACEMENT` (above the fold, secondary, confirm) are later-phase rules
  (`browser.prominence`, Phase 3); `NY-LICENSE-TYPE-WORDING`, `NY-REASONABLE-ACCOMMODATION-LINK` and
  `NY-SOP-POSTING` are checklist-only. A `data-re-required-link` mark on a container now stands for the
  first visible link inside it (label and target). TX and NY profiles version 3.
- Fair-housing copy linter (Step 4.1): `data/compliance/fair-housing-terms.yaml` (kind `term-list`,
  `not_exhaustive: true`, `reviewed_by` a TODO until a human reviews it) lists ten categories from niche
  §4.1 with their reason, property-focused alternatives, terms and guard phrases; the plugin
  `compliance.fair-housing` flags each match as `FH-<CATEGORY>` (confirm, ten rules) in the visible text of
  built pages (`check`, every page kind but `legal`) and in content files' string fields and bodies
  (`content validate`), never the guard phrases ("family room", "walk-in closet", "near the park").
  `lintFairHousing(text, data)` is exported. New `data/compliance/federal.yaml` with the checklist-only
  `FHA-AD-TARGETING` (paid housing ads not targeted by protected traits or proxies); each state profile
  gains the checklist-only, unverified `<CODE>-PROTECTED-CLASSES` (CA, FL and WA version 3, TX and NY
  version 4).
- REALTOR® marks and NAR Article 12 (Step 4.2): new `data/compliance/realtor-marks.yaml` and
  `data/compliance/nar-code.yaml`; the plugin `compliance.realtor` (`check --site`) reads `site.yaml`
  `is_realtor_member`. For a member it reports `REALTOR-CASE` (lower case or no ®), `REALTOR-ADJACENT` (the term
  not set off next to a member's or the brokerage's name) and `REALTOR-DESCRIPTOR` ("Top Chicago REALTOR®"), all
  confirm; `REALTOR-FOOTNOTE` (no definition "member of the National Association of REALTORS®" after the term's
  first use on the page), `REALTOR-BLOCK-R` (a Block R logo that is not byte-for-byte a file the client uploaded
  to `media/realtor-marks/`), `NAR-12-5` (the firm name on every page) and `NAR-12-9` (the firm name with every
  license state on one page), blockers. For a non-member any use of the term or the logo is `REALTOR-NON-MEMBER`
  (blocker). Domains, e-mail addresses and association names ("National Association of REALTORS®") are not uses.
  `REALTOR-BLOCK-R-SIZE` (Phase 3) and `NAR-12-11` (Phase 6) are later-phase rules. New marks
  `data-re-realtor-footnote`, `data-re-block-r` and the `license-states` identity part are read as implemented.
- "Free" claims and Regulation Z (Step 4.3): `nar-code.yaml` version 2 gains `NAR-12-1` (confirm), which the new
  plugin `compliance.free-claims` reports for "free", "no cost to you", "seller pays" and similar phrases in the
  visible text of built pages on every site, never the guards ("toll-free", "feel free", "carefree", "free
  of", "freeway"). New `data/compliance/reg-z-triggers.yaml` with `REGZ-TRIGGER` (blocker, 12 CFR §1026.24(d)):
  the new plugin `compliance.reg-z` blocks a page whose down-payment, term, payment or finance-charge example
  lacks, in the same block, the down payment, the terms of repayment, the APR and whether it may increase.
  Prices, rents, HOA dues and market moves are not trigger terms. `markup.js` exports `PAGE_WIDE_BLOCKS`;
  `fair-housing.js` exports `fold`, `spans` and `excerptAround` for reuse.
- EHO statement and SMS consent (Step 4.4): `federal.yaml` version 2 gains `EHO-STATEMENT` (warn: recommended,
  not federally mandated on websites since Part 109 was removed in 1996), which the new plugin `compliance.eho`
  reports for each built page without the Equal Housing Opportunity statement, and the checklist-only
  `EHO-WEBSITE-MANDATE` (unverified), `CAN-SPAM-POSTAL-ADDRESS` and `TCPA-WRITTEN-CONSENT`. New
  `data/compliance/consent.yaml`: the new plugin `compliance.consent` blocks a form that collects a phone
  number when its SMS consent box is pre-checked or required (`CONSENT-SMS-UNCHECKED`), missing or combined with
  terms or privacy acceptance (`CONSENT-SMS-SEPARATE`), or lacks its disclosure naming the business, saying
  consent is not a condition of purchase and linking the privacy policy and SMS terms (`CONSENT-SMS-DISCLOSURE`);
  `CONSENT-10DLC-WORDING` is checklist-only (unverified). The marks `data-re-consent`,
  `data-re-consent-disclosure` and `data-re-eho` are read as implemented.
- MLS profiles and IDX display (Step 5.1): new `data/compliance/mls/_strict-default.yaml` (`strict-default`, the
  strictest IDX display values from niche report §3.1-3.2) and `mls/example-nnrmls.yaml` (one MLS's 2025 rules,
  an example only). The IDX rules are defined once, in the strict default (decision D-011): `IDX-DISCLAIMER`,
  `IDX-MLS-ICON`, `IDX-LISTING-FIRM`, `IDX-COPYRIGHT` and `IDX-NO-CONFIDENTIAL` (blockers) and the
  checklist-only `MLS-LAST-UPDATED` and `MLS-NAR-2026-CHANGES` (unverified); `federal.yaml` version 3 gains
  `IDX-NO-COMPENSATION` (blocker, NAR settlement). The new plugin `compliance.idx` checks every IDX block
  (`data-re-idx="block"`, or the page of an `idx_vendor` site's listings page) against the site's MLS profile,
  with the strict default's value for any value the profile leaves null: the disclaimer (the profile's text word
  for word, else a "deemed reliable but not guaranteed" statement), the MLS icon, the listing firm on every
  listing, the copyright notice, and no confidential field or compensation offer. The `data-re-idx` marks are
  read as implemented.
- Sold claims, status labels and MLS photos (Step 5.2): `nar-code.yaml` version 3 gains `NAR-12-7` (only a closed
  transaction the client took part in is called sold; a sale at a prior firm names that firm), `LISTING-SOLD-ROLE`
  (a sold listing states the client's role: listing side, buyer side or both), `LISTING-STATUS-LABEL` (a closed
  or pending listing shows its status), all blockers, and `LISTING-MLS-PHOTO-RIGHTS` (info, unverified: MLS photos
  for the broker to confirm). The new plugin `compliance.listings` (`check --site`) ties listing blocks
  (`data-re-listing`, or the text around a listing's street address) to `content/listings/` and reads the role
  from `data-re-sold-role`; both marks are read as implemented. The `tx-good` fixture gains a sold page with
  harbor's closed listing and its role; new fixture `sold-without-role`.
- Altered images (Step 5.3): `states/CA.yaml` version 4 gains `CA-ALTERED-IMAGE` (blocker, AB 723 / B&P §10140.8)
  and the checklist-only `CA-AB723-EFFECTIVE-DATE` (unverified); `federal.yaml` version 4 gains `ALTERED-IMAGE`
  (warn, NAR SoP 12-10, every state but California). The new plugin `compliance.altered-images` finds altered
  images (`data-re-altered`, or with `--site` an image whose file matches a content image with `altered: true`)
  and asks for an adjacent "Virtually staged" / "Digitally altered" label (`data-re-altered-label`) and a link to
  the unaltered original that opens (`data-re-original-link`); the three marks are read as implemented. New
  fixtures `altered-ca-no-original` (exit 1) and `altered-tx-no-original` (exit 0, warn).
- Staleness (Step 5.4): `states/TX.yaml` version 5 gains `TX-LISTING-STATUS-STALE` (warn, 22 TAC §535.155(d)(14));
  `nar-code.yaml` version 4 gains `LISTING-STATUS-STALE` (warn, SoP 12-8, every state but Texas; decision D-012)
  and `STAT-STALE` (warn, SoP 12-8, 90 days). The new plugin `compliance.staleness` (`check --site` and
  `content validate`) warns on an active or pending listing 10 or more days after its `status_date` and on a
  statistic claim or market report more than 90 days old (UTC calendar days, run clock). Harbor's active listing
  and 2025 statistic are stale at the pinned test clock: harbor now gives those two warns (exit 0), recorded in the
  `warn` lists of `tx-good`, `altered-tx-no-original` and `sold-without-role`.

- Broker review (Step 6.1): every report with a compliance finding or a compliance rule to confirm carries
  the optional JSON key `disclaimer` ("Compliance checklist for review by your broker of record. Not legal
  advice.") and starts its Markdown with that line (`report_version` stays 1; `report.schema.json`
  regenerated). In `check --site`, "Rules to confirm" comes from the rule data for the site's license states
  and segment (every unverified, secondary, checklist-only and later-phase rule, whether or not its plugin
  ran); elsewhere it keeps the in-scope rules of the plugins that ran. Every entry now carries `reason`
  (`unverified`, `secondary`, `checklist-only` or `checked from Phase N`). New `check --broker-checklist`
  (requires `--site` and `--out-dir`) writes `<out-dir>/broker-checklist.md`: the site, states, segment and
  data versions, every applicable compliance rule of severity `confirm` and every rule to confirm with its
  sources, verify note, findings and `site.yaml` acknowledgments, and a broker sign-off block. API:
  `check({ brokerChecklist })` and `writeBrokerChecklist`; MCP `check` tool: `broker_checklist`.
- Release staleness scoped to the site (Step 6.2): `check --release` reports `RELEASE-DATA-STALE` only for
  compliance data that applies to the site's license states and segment (`applies_to`): the rules that apply
  and the `meta` of the files holding them (and of compliance files that hold no rules), so a stale CA-only
  rule no longer blocks a TX release. The finding names the oldest applicable stale item (rule or file id,
  file and date; evidence `oldest_kind`, `oldest_id`). `RELEASE-DATA-STALE` description and fix reworded;
  core-rules version 8. New repo test `test/repo/release-clock.test.js`: every test file and acceptance
  script that passes `--release` pins `RE_ENGINE_NOW` (or uses `runCli`).
- Compliance data completeness (Step 6.3): `test/repo/compliance-completeness.test.js` checks every roadmap
  data file and its `last_verified`, NAR Article 12 coverage, the seven roadmap-listed unverified items (a
  readable table, each `unverified`/`info` and listed in "Rules to confirm" for an in-scope site), that the
  TX inspector rule (22 TAC 535.221) is not encoded, a registered `compliance.*` plugin for every roadmap check
  area and the state files' codes and ids. No data change was needed.
- Compliance knowledge (Step 6.4): ten notes under `knowledge/compliance/` (`overview`, `fair-housing`,
  `state-disclosures`, `realtor-marks`, `tcpa-sms-consent`, `privacy`, `nar-settlement`, `altered-images`,
  `mls-idx-display`, `ad-targeting`) explain every compliance rule in prose with its sources, each with
  frontmatter (`sources`, `last_checked`, `confidence`, `verify_note`, `rule_ids`) and the broker-review line.
  Every compliance rule now names its note in `knowledge`; data versions bumped: `consent` 2,
  `fair-housing-terms` 2, `federal` 5, `strict-default` 2, `nar-code` 5, `realtor-marks` 2, `reg-z-triggers` 2,
  `state-ca` 5, `state-fl` 4, `state-ny` 5, `state-tx` 6, `state-wa` 4. New repo test
  `test/repo/knowledge-compliance.test.js`; temporary test engine roots also copy `knowledge/compliance/`.
- MCP lookup tools (Step 6.5): `compliance_requirements`, `team_name_check`, `fair_housing_lint` and
  `rule_info` (`packages/mcp/src/tools/lookup.js`, `cliCommand: null`, read-only, write nothing) over new
  `@website-engine/cli/api` functions `requirementsFor`, `checkTeamName`, `lintFairHousing` and `ruleInfo`,
  built on the rule registry and the team-name and fair-housing check code. Every answer starts with the
  broker-review line and cites each rule with its confidence and sources. New test
  `packages/mcp/test/lookup.test.js`; `docs/contracts/mcp.md` "Lookup tools".
- Phase 2 acceptance (Step 6.6): `scripts/acceptance/phase-2.sh` (clock pinned, no network beyond the install
  phase-1.sh does) runs checks B1-B15, each beside the roadmap acceptance criterion it proves: data validate,
  provenance and completeness tests, every compliance fixture's exit code and rule ids (one line per fixture)
  and the golden runner, the team-name table, the fair-housing linter and its guard phrases, OR intake without
  and with acknowledgment, altered images (CA blocker, TX warn), `--broker-checklist` against rule ids computed
  from `data/compliance/**`, the MCP stdio tests, `team_name_check` against the team-name table and the `check`
  tool against `re-engine check --format json` over a stdio client, the registry cross-check,
  `claude plugin validate .`, `schemas:check` and `test:coverage`. `npm run acceptance` now runs phase-1.sh and
  then phase-2.sh; `test/repo/acceptance-script.test.js` covers both scripts and the criterion comments.
  `README.md` and `docs/architecture.md` describe the Phase 2 layout, the compliance and MCP flow and
  `--broker-checklist`.
- Review round 1, C6: page-wideness is structural (`isPageWide` in `markup.js`): besides `html`, `body` and
  `main`, any ancestor of `main` (or `role="main"`) or of a page landmark (`header`, `footer`, `nav` outside
  sectioning elements) and any wrapper holding the whole body content is page-wide, so a root `<div>` no longer
  makes the whole page one block for `adjacent` (identity, altered images), SMS consent disclosures, the Reg Z ad
  scope and listing blocks. The Reg Z ad scope is the nearest grouping block (`GROUPING_BLOCKS`: `section`,
  `article`, `aside`, `figure`, `li`, `table` ...) narrower than the page, not the widest block, and listing blocks
  grow no further than it. New test `packages/cli/test/compliance-page-wide.test.js`.
- Review round 1, C13: `report.md`, `report.json` and `broker-checklist.md` are written through one no-follow
  helper (`packages/cli/src/io/write-file.js`, used by `reporters/emit.js` and `api.js` `writeBrokerChecklist`,
  so by `--out-dir`, `--broker-checklist`, `writeReportFiles` and the MCP `check` tool's `out_dir`). A target
  that exists and is not a regular file (a symlink, a directory) is refused with exit 2 / `isError` naming the
  path, and the link's target is neither changed nor created; a regular file is replaced through a `wx` temp
  file renamed over it. `out_dir` itself may still be a symlink. New test
  `packages/cli/test/out-dir-no-follow.test.js` and C13 cases in `packages/mcp/test/tools.test.js`.
- Review round 1, C1: a term of repayment stated alone ("30-year fixed" in market commentary) now gives the new
  `REGZ-TERM-MENTION` (confirm), which the broker can acknowledge (`reg-z-triggers` 3). Payment, down-payment
  and finance-charge examples stay `REGZ-TRIGGER` blockers. Reg Z list items share their `ul`/`ol`/`dl` as one
  ad scope, unless the list is page-wide.
- Review round 1, C2: `check --broker-checklist` lists unsupported license states and segments under "Not
  checked by the engine", with their findings and acknowledgments.
- Review round 1, C3: reports where a compliance plugin ran, including `intake validate` and the MCP
  `intake_validate` tool, carry the broker-review `disclaimer`.
- Review round 1, C7: `TX-LICENSE-TITLE` reads only a title position after a licensee's name (a separator, then
  up to the end of the clause, the next name, a prose word or 8 words); prose after a name is no longer read as
  a title.
- Review round 1, C14: the REALTOR® copy linter runs in linear time on long comma-free lines (it scans back at
  most 12 words and finds separators once per line).
- Review round 2, C5 and C12: a lone wrapper below `<body>` or below any page-wide element (`main`,
  `role="main"` included) is page-wide, so `<main><div class="container"><div class="row">` no longer collapses
  the Reg Z scope or identity adjacency; on a page with no `main`, the root wrapper may sit beside a skip link,
  cookie or announcement bar, dialog or other small sibling. `isPageWide` is O(1) per call.
- Review round 2, C7: a `header`, `footer` or `nav` is a page landmark only when its parent is `<body>` or the root
  wrapper chain, so a card's own header or a testimonial's footer no longer makes its card page-wide (no false
  `REGZ-TRIGGER` on fully disclosed cards).
- Review round 2, C6: a list item stands for its list in the Reg Z scope only as a line item (inline content or a
  single `p`); a card item (heading, figure, img, article or two or more blocks) is its own scope, like an
  `article` card.
- Review round 2, C4: listing blocks grow through grouping blocks (`li`, `figure`, `section` ...), so a "Recently
  sold" section heading or a card's "Sold" badge is part of the listing's block and gives `NAR-12-7`; a
  multi-listing card grid still keeps one block per card.
- Review round 2, C8: the TX title window also ends at "and", "or", "but", "nor", "not" and possessives, at the
  `)` closing a `(` separator and at a second `,`, so "Maren Okafor, sales agent, and her managing broker review
  every offer" is no longer a `TX-LICENSE-TITLE` blocker; "Broker", "Owner", "Broker/Owner", "Owner and CEO" and
  "REALTOR®, Broker Associate" still are.
- Review round 2 research (Reg Z rates): a rate stated with no trigger term and no APR in its block ("Rates from
  6.25%", "6.25% interest rate", "5.99% financing") gives the new `REGZ-RATE-NO-APR` (confirm, all page kinds,
  12 CFR §1026.24(c); `reg-z-triggers` 4), which the broker can acknowledge as market commentary; cap, vacancy,
  tax and similar rates are not read as rates. A rate next to a trigger term keeps that trigger's finding, so no
  blocker changes (D-014). New golden fixture `regz-rate-no-apr`.
- Review round 3, C5: the TX title window again reads a list of titles after a further comma ("Maren Okafor,
  Founder, Broker", "…, Sales Agent, Owner") and joins "and"/"or" before a prohibited label ("…, sales agent and
  broker"), while round 2's prose cases ("…, sales agent, and her managing broker review…") stay clean.
- Review round 3, C8 (and C16): listing blocks stop growing at the card (`li`, `dd`, `article`, `section`,
  `aside`); past it they take in only an item around the card or a block whose other children are headings, so
  an agent bio's "sold" beside a listing card no longer gives `NAR-12-7`. The grid test proves one block per card.
- Review round 3, C7 and C12: on a page with no `main`, the one page shell (its own header and footer, more than
  half the text) beside an off-canvas nav or sidebar is the root wrapper again, so `FL-IDENTITY` no longer fails
  open; the no-op page-landmark rule is removed. A lone list, `p` or `blockquote` below `<body>` is no longer a
  page-wide wrapper (one directly under `<body>` still is, D-016).
- Review round 3, C9 and C14: a decorative icon (`alt=""`, `role="presentation"`/`"none"`, `aria-hidden`) or a
  single block holding no blocks no longer splits a list item from its list, so a fully disclosed terms list gives
  no `REGZ-TRIGGER`. `isLineItem` is cached per item (an 8,000-paragraph item: 24 s to about 30 ms).
- Review round 3, C10 (and C18): `REGZ-RATE-NO-APR` no longer fires on fee, commission, escalation or
  loan-to-value copy ("a 1.5% fixed fee", "commission is fixed at 2.5%", "100% financing"): the loose templates
  `#% fixed`, `fixed at #%` and `#% financing` are replaced by `rate (is) fixed at #%`, `rates fixed at #%` and
  `#% fixed for # years`; `rate_exclusions` gains fee, fees, price and dues and matches plurals;
  `reg-z-triggers` 5. New tests cover an APR stated elsewhere in the block and the MCP lookups.
- Review round 3, C2: D-015 records that N49 is met for a rate stated alone by the `REGZ-RATE-NO-APR` confirm,
  which holds the site until the broker acknowledges it; two wording questions are queued for the owner.
- Scope-fallback twins (Stage 7, Step 7.3; D-017, D-019): nine confirm rules `<ID>-UNMARKED`
  (`REGZ-TRIGGER-UNMARKED`, `NAR-12-7-UNMARKED`, `LISTING-SOLD-ROLE-UNMARKED`, `LISTING-STATUS-LABEL-UNMARKED`,
  `CONSENT-SMS-DISCLOSURE-UNMARKED`, `CA-ALTERED-IMAGE-UNMARKED`, `FL-IDENTITY-UNMARKED`,
  `TX-LICENSE-TITLE-UNMARKED`, `NY-LICENSE-TYPE-UNMARKED`; primary, non-suppressible, no params), each in its
  base rule's data file with the same scope and sources, declared by the base rule's producer, explained in its
  knowledge note and shown by the broker checklist and the MCP lookups; no check reports them yet. Data versions:
  reg-z-triggers 6, nar-code 6, consent 3, state-ca 6, state-fl 5, state-tx 7, state-ny 6.
- Scope marks contract (Stage 7, Step 7.1): the compliance markup contract defines scope marks, the narrow and
  wide readings, `scopeVerdict` and the nine `-UNMARKED` confirm twins; `markup.js` exports `SCOPE_MARKS`,
  `markScope`, `textRuns`, `runText`, `sameRun`, `pageText` and `scopeVerdict` (D-017–D-021).
- Fixtures with scope marks (Stage 7, Step 7.2): compliance fixtures now carry the template's scope marks, kept so
  by `test/repo/fixture-marks.test.js`; the page-wide end-to-end cases moved into per-family
  `packages/cli/test/compliance-scope-*.test.js` files.
- Reg Z scope (Stage 7, Step 7.4): `compliance.reg-z` takes each ad's scope only from `data-re-ad` marks; outside
  them it reads the run and the page, reporting `REGZ-TRIGGER-UNMARKED` where they disagree; rate exclusions apply
  only across spaces or hyphens and add escalation, increase and listing (reg-z-triggers 7). New fixture
  `regz-unmarked-split`.
- Listing scope (Stage 7, Step 7.5): `compliance.listings` takes listing blocks only from `data-re-listing` cards
  and their `data-re-listing-group` text, reads unmarked listing mentions run by run with the narrow and wide
  readings, flags ungrouped cards, and no longer grows blocks or reads a listing page whole (D-018, D-021). New
  fixtures `sold-heading-unmarked` and `sold-group-marked`.
- FL identity scope (Stage 7, Step 7.6): `compliance.identity` takes each contact point's `FL-IDENTITY` scope only
  from `data-re-contact-area` or identity-line marks; outside them it reads the run and the page, giving
  `FL-IDENTITY-UNMARKED` when the brokerage is only elsewhere. New fixture `fl-contact-unmarked`.
- Consent and altered-image scope (Stage 7, Step 7.7): `compliance.consent` and `compliance.altered-images` take
  their scope from `data-re-consent-disclosure` and `data-re-altered` containers; outside them a part missing only
  from the narrow reading gives `CONSENT-SMS-DISCLOSURE-UNMARKED` or `CA-ALTERED-IMAGE-UNMARKED` (`ALTERED-IMAGE`
  keeps its id, read unmarked), with new fixtures `consent-disclosure-unmarked` and `altered-ca-unmarked` (D-017,
  D-018, A26).
- License titles (Stage 7, Step 7.8): `compliance.license-labels` blocks a prohibited title only in a marked
  licensee, license-type or title part or as the whole first segment after the name, and reports any other
  prohibited label on a page naming the licensee as `TX-LICENSE-TITLE-UNMARKED` / `NY-LICENSE-TYPE-UNMARKED`; the
  title window is removed (D-020). New fixtures `tx-title-unmarked` and `tx-title-marked`.
- Scope regression table (Stage 7, Step 7.9): new `packages/cli/test/compliance-scope-regression.test.js` runs every
  round 2–4 review probe (`test/fixtures/html/scope-probes/`) marked and unmarked against `table.yaml`, and the good
  fixtures with their scope marks stripped; `markup.js`'s page-wide, lone-wrapper, line-item, `scopeBlock` and
  `adjacent` code and `compliance-page-wide.test.js` are removed, and `reg-z.js` no longer re-exports `textRuns`
  (D-017, D-018). The page-wide, wrapper, line-item and title-window entries above describe code Stage 7 retired.
- Docs and acceptance in sync (Stage 7, Step 7.10): the markup, check-plugin and data-file contracts and the
  knowledge notes describe the marks-based scope as built; `phase-2.sh` gains `B16:scope-regression` (review rounds
  2–4 regression, not a roadmap criterion), which runs the scope regression table.
- Review round 5 fixes, R5-C7, C11: Reg Z judges every `data-re-ad` mark from its own text, with its blocks joined
  and nested marks left to them, so a payment or rate split over a dt/dd, a table cell or stat tiles inside a mark
  is `REGZ-TRIGGER` / `REGZ-RATE-NO-APR`; outside the marks, a trigger or rate that no single block holds is a
  finding, never a silent pass; 13 round-5 rows join the scope probe table.
- Review round 5 fixes, R5-C8, C12: a rate-exclusion word ("No lender fees", "Reduced price") no longer hides a rate
  across a spaced hyphen or hyphen run, a `<br>`, or an inline element boundary; `textRuns` gives `<br>` as a line
  break and records inline element edges (`bounds`).
- Review round 5 fixes, R5-C9: FL-IDENTITY judges a contact point against every enclosing contact scope, from its
  innermost identity line up to and including the innermost `data-re-contact-area`.
- Review round 5 fixes, R5-C13: a person whose full name has no word parts (such as "-") matches nothing, and
  `check` (CLI and MCP) no longer hangs on it.
- Review round 5 fixes, R5-C14: a marked `title` or `license-type` part whose `licensee` part names none of the
  site's people stays in the text the `-UNMARKED` twin reads (fail closed).
- Review round 5 fixes, R5-C1, C10, C2, C3: rule text of `CA-ALTERED-IMAGE`, `ALTERED-IMAGE`, `FL-IDENTITY` and the
  Reg Z rules describes the Stage 7 scopes (state-ca 7, federal 6, state-fl 6, reg-z-triggers 8), with a repo test
  keeping "same block" wording out; `docs/architecture.md` states the scope-mark fallback (D-017, D-018); the
  template-marks follow-up is split across Phases 4, 5 and 6 and requires listing groups to hold only cards and
  their heading or ribbon.

## 0.1.0 (unreleased) - Phase 1 foundation

- Repo scaffold: npm workspaces, pinned dependencies (`DEPENDENCIES.md`), plugin manifest, node:test
  harness with a no-network guard and coverage thresholds.
- `@website-engine/schema`: Zod factories (injectable `z` and `image`) for site content (8
  collections), intake, brief, suppressions and rule data files; `TODO:` convention; schema version 1.
- Rule data format with provenance (`meta`, `sources`, evidence refs) and `data/engine/core-rules.yaml`
  (46 engine rules as of core-rules version 8: the 42 of this foundation, including `CONTENT-FILE-TOO-LARGE` from the round-1 fixes and `REPORT-TRUNCATED` from the round-3 fixes, plus `MLS-PROFILE-UNKNOWN`, `INTAKE-STATE-UNSUPPORTED`, `INTAKE-SEGMENT-UNSUPPORTED` and `STATE-MANUAL-REVIEW` from Phase 2).
- `re-engine` CLI: `data validate`, `data stale`, `intake validate`, `brief validate`,
  `content validate`, `check`, `help`; Markdown and JSON reports with stable finding ids.
- Check runner with a plugin registry, core HTML checks (`core.html-basics`), site and release gates
  (`core.site-gates`), suppressions and acknowledgments.
- Exported JSON Schemas (`packages/schema/json`, `data/schema`, `packages/cli/schema/report.schema.json`)
  with a drift check.
- Fixtures: harbor-solo-tx client, minimal and core HTML, invalid content, data and suppressions.
- Docs: architecture, contracts, ADR-0001..0004 (Astro spike evidence for shared Zod schemas).
