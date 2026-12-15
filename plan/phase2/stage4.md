# Stage 4: Copy and form compliance linters

**End-user goal:** an agent writing a client's copy and lead forms runs `re-engine check` (and
`content validate` for content files) and gets every fair-housing phrase, REALTOR® mark misuse, "free"
claim, Reg Z trigger without its terms, missing EHO statement and wrong SMS consent control flagged, each
with the reason and a property-focused or compliant alternative, while ordinary phrases such as "family
room", "walk-in closet" and "near the park" pass.
**Validation:** the compliance fixture runner passes with `fh-violations`, `regz-payment-no-terms`,
`consent-prechecked` and `consent-bundled-with-terms` exiting 1 with exactly their expected rule ids, the
REALTOR® and "free" fixtures doing the same, and every good fixture plus `html/minimal` still exiting 0;
`content validate` on a copy of harbor with a flagged neighborhood note exits 1 with the fair-housing rule;
the guard tests pass.
**Testing layer:** AUTONOMOUS (Step 4.1 queues H1, a human review of the term list's content; it is not a test and holds no step)
**Validation evidence (2026-12-15, after Step 4.4, commit b176bf8):** PASS.
- Fixtures, one `re-engine check <fixture>/dist --site <expect.yaml site> --format json` each (clock pinned
  `RE_ENGINE_NOW=2026-12-15T12:00:00Z`; open blocker/confirm ids): `fh-violations` exit 1 with exactly the ten
  `FH-*` ids (`FH-DEMOGRAPHICS-RATINGS`, `FH-DISABILITY`, `FH-EXCLUSIVITY`, `FH-FAMILIAL-STATUS`, `FH-OCCUPANTS`,
  `FH-RACE-NATIONAL-ORIGIN`, `FH-RELIGION`, `FH-SAFETY-CODE-WORDS`, `FH-SEX-ORIENTATION-GENDER`,
  `FH-SOURCE-OF-INCOME`); `regz-payment-no-terms` exit 1 `REGZ-TRIGGER`; `consent-prechecked` exit 1
  `CONSENT-SMS-UNCHECKED`; `consent-bundled-with-terms` exit 1 `CONSENT-SMS-SEPARATE`; `realtor-marks-misuse` exit 1
  `REALTOR-ADJACENT`, `REALTOR-BLOCK-R`, `REALTOR-CASE`, `REALTOR-DESCRIPTOR`, `REALTOR-FOOTNOTE`;
  `realtor-non-member` exit 1 `REALTOR-NON-MEMBER`; `free-to-buyers` exit 1 `NAR-12-1`. Good fixtures `ca-good`,
  `tx-good`, `fl-good`, `ny-good`, `wa-good` exit 0, no open blocker, confirm or warn; `re-engine check
  test/fixtures/html/minimal --site test/fixtures/clients/harbor-solo-tx` exit 0 (0 blocker, 0 confirm, 0 warn).
  Every fixture the Validation names exists; the Stage 3 bad fixtures still exit 1 with only their own ids
  (19 fixture folders in all).
- `content validate`: a copy of harbor made in a temporary directory (`mktemp -d`, removed afterwards; not in the
  repo) with its neighborhood note's `client_notes` starting "A safe neighborhood of raised cottages ..." exits 1
  with one open `FH-SAFETY-CODE-WORDS` confirm (`content/neighborhoods/salt-cedar-flats.md`, field `/client_notes`,
  phrase "safe neighborhood"); the unmodified harbor exits 0.
- Stage step tests and guard tests together: `node --test --import ./test/setup/no-network.js
  packages/cli/test/compliance-fixtures.test.js packages/cli/test/compliance-fair-housing.test.js
  packages/cli/test/compliance-realtor.test.js packages/cli/test/compliance-free-regz.test.js
  packages/cli/test/compliance-eho-consent.test.js test/repo/compliance-provenance.test.js` exit 0,
  `# tests 81 / # pass 81 / # fail 0` (guard cases pass: "guard phrases are never flagged", "check: guard phrases
  alone give no finding and exit 0 for the Texas client", "lintFreeClaims guards ...", "check: \"free
  consultation\" in a service line is flagged ...; the guards pass").
- `bash scripts/acceptance/phase-1.sh` exit 0: 36 `PASS` lines, 0 `FAIL`, last line `ALL PASS`.
**Depends on:** Stage 3 (fixture runner, state clients, compliance plugin index). Stage 2 for data kinds.

## Step 4.1: Fair-housing terms data and linter
- **Goal:** a versioned, explicitly non-exhaustive fair-housing term list drives a linter over built page
  text and site content files that flags (as `confirm`) each match with its category's reason and
  alternatives, and never flags the guard phrases.
- **Deliverables:**
  - `data/compliance/fair-housing-terms.yaml` (`kind: term-list`, `not_exhaustive: true`, `reviewed_by`
    pending as a `TODO:` value until a human reviews it): categories from niche §4.1 (familial status and
    ages; preferred occupants such as students, singles, couples, empty nesters, retirees; religion and
    religious landmarks; race, color, national origin and ethnic landmarks; disability; sex, sexual
    orientation and gender identity; exclusivity words applied to neighborhoods; safety code words
    ("safe", "crime-free", "good area", "up-and-coming"); source-of-income exclusions ("no Section 8");
    demographic composition and school or neighborhood ratings (N27)); one `FH-<CATEGORY>` rule per
    category (`confirm`, sources HUD advertising page and NAR guidance), guards per category.
  - `data/compliance/federal.yaml` (`kind: rules`) started with `FHA-AD-TARGETING` (`engine.checklist`,
    primary, info: paid housing ads must not target by protected traits or proxies and should use the
    platform's housing special ad category; HUD page and the withdrawn-guidance Federal Register notice;
    explained by Step 6.4's `ad-targeting.md`), and each state file gains `<ST>-PROTECTED-CLASSES` as an
    `engine.checklist` unverified `info` rule (the report gives no state lists) (A4).
  - `packages/cli/src/checks/compliance/fair-housing.js` (plugin `compliance.fair-housing`, commands
    `check` and `content-validate`; split into an HTML plugin and a content plugin if the runner's
    every-input-required rule needs it; word-boundary, case-insensitive matching on
    `visibleText` and content string fields and bodies; message names the phrase, `evidence` holds
    `{ category, reason, alternatives }`; exports a pure `lintFairHousing(text, data)` for Step 6.5).
  - Fixture `test/fixtures/html/compliance/fh-violations/` (at least one term per category) and
    `packages/cli/test/compliance-fair-housing.test.js` (one positive per category, guards "family room",
    "walk-in closet", "near the park" plus each category's guards, a content-file case).
  - Harbor content and every good fixture checked clean (edited only if a real flag appears, with the
    edit noted in the evidence).
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js
    packages/cli/test/compliance-fair-housing.test.js packages/cli/test/compliance-fixtures.test.js &&
    bash scripts/acceptance/phase-1.sh`.
  - Expected: every category yields at least one `FH-*` finding with non-empty `reason` and
    `alternatives`; guard phrases yield none; `fh-violations` exits 1 with exactly the `FH-*` ids it
    targets; acknowledging one finding in a copy's `site.yaml` turns it `acknowledged` in `check`, and a
    flagged phrase in a copy's content file fails `content validate` (exit 1) until acknowledged (exit 0,
    Step 3.3 behaviour); Phase 1 acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] The term list says `not_exhaustive: true` and nowhere calls itself approved; provenance test passes
  - [x] `plan/HUMAN_CHECKS.md` has entry H1 (Roadmap Phase 2, Step 4.1): Ricky, or the broker he names,
        reads `data/compliance/fair-housing-terms.yaml` against niche §4.1 and records `reviewed_by`
        (name, date) in place of the `TODO:` value; pass looks like a named reviewer and date with no
        term they asked to change left unchanged. Niche §4.1 requires a human review and no test can
        stand in for it. The entry does not hold this step: its test is autonomous and nothing in the
        build reads `reviewed_by`, so the step goes `[x]` once the other criteria hold, with "H1 queued"
        in its evidence
  - [x] No regressions: regression gate passes, coverage thresholds met
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action command (`node --test --import ./test/setup/no-network.js packages/cli/test/compliance-fair-housing.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`): exit 0; node:test
    `# tests 32 / # pass 32 / # fail 0` (17 fair-housing cases + 15 fixture cases, incl. `ok - compliance fixture
    fh-violations`); acceptance ends `ALL PASS` (`PASS A6a:minimal`, `PASS A6a:two-h1`, `PASS A6e`, ...).
    `fh-violations` exits 1 with exactly the ten `FH-*` ids; every category yields a finding whose evidence has a
    non-empty `reason` and `alternatives`; "family room", "walk-in closet", "near the park", every category's
    guards and other ordinary phrases ("master bedroom", "private patio", "single-family", "exclusive listing",
    "Church Street", the EHO statement) yield none; every term on its own is flagged by its own category; an
    acknowledgment in a harbor copy's `site.yaml` turns the `check --site` finding `acknowledged`; a flagged
    phrase in the copy's neighborhood file (field `/client_notes` and body line) makes `content validate` exit 1,
    and exit 0 once acknowledged (Step 3.3 behaviour).
  - Term list: `not_exhaustive: true`, `reviewed_by: "TODO: ..."`; the file says it is "NOT an approved word
    list" and the test checks no line calls it approved; `test/repo/compliance-provenance.test.js` passes (in
    `npm test`). H1 queued in `plan/HUMAN_CHECKS.md` (holds no step).
  - Regression gate: `npm test` exit 0 (612 tests, 611 pass, 0 fail, 1 skipped: the pre-existing root-only J1-19
    skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `re-engine data validate` exit 0
    (PASS, 0 findings); `bash scripts/acceptance/phase-1.sh` `ALL PASS`; `npm run test:coverage` exit 0 (all files
    99.68 lines / 95.17 branches / 99.10 functions; `fair-housing.js` 99.60 / 95.08 / 100). No `.claude-plugin/`,
    `.mcp.json` or `packages/mcp` change, so `claude plugin validate .` was not required. No dependency added.
  - Data: new `data/compliance/fair-housing-terms.yaml` (kind `term-list`, version 1; categories
    `familial-status`, `occupants`, `religion`, `race-national-origin`, `disability`, `sex-orientation-gender`,
    `exclusivity`, `safety-code-words`, `source-of-income`, `demographics-ratings`; rules `FH-<CATEGORY>`,
    confirm, `params.category`, `applies_to.pages` every kind but `legal`; primary with HUD/NAR [P] sources,
    `FH-SOURCE-OF-INCOME` secondary (Florida Realtors [S]), `FH-SEX-ORIENTATION-GENDER` cites NAR Article 10,
    `FH-DEMOGRAPHICS-RATINGS` SoP 10-1); new `data/compliance/federal.yaml` (`FHA-AD-TARGETING`,
    `engine.checklist`, primary, info; HUD page and the 2026-04-06 Federal Register notice); `<CODE>-PROTECTED-CLASSES`
    (`engine.checklist`, unverified, info; HUD page, plus Florida Realtors [S] for FL and the DOS guidance for NY)
    in each state profile, versions CA 2->3, FL 2->3, WA 2->3, TX 3->4, NY 3->4.
  - Files: `data/compliance/{fair-housing-terms,federal}.yaml`, `data/compliance/states/{CA,TX,FL,NY,WA}.yaml`;
    `packages/cli/src/checks/compliance/{fair-housing.js,index.js}`; `packages/cli/test/compliance-fair-housing.test.js`;
    `test/fixtures/html/compliance/fh-violations/` (tx-good pages plus a neighborhood page); `plan/HUMAN_CHECKS.md`.
    Docs (Conventions): `docs/contracts/{check-plugins,data-files,content-model}.md`, `docs/architecture.md`,
    `data/README.md`, `CHANGELOG.md`. Harbor content, every good fixture and `html/minimal` were already clean (no
    edit); no `expect.yaml` changed; no golden changed.
  - Existing tests updated only because the new plugin, rules and data files exist (none weakened):
    `check-plugins.test.js` (default plugin list; temp roots now hold `federal.yaml`, a second `rules` file;
    `FH-SOURCE-OF-INCOME` is a secondary rule of a plugin that ran, so it is in `rules_to_confirm`);
    `validate-plugins.test.js` (`content validate` runs `compliance.fair-housing` too); `data-validate.test.js`
    (cross-check list names the new producer; `byKind('rules')` is core-rules and federal, `byKind('term-list')`
    the term list); `rules-deferred.test.js` and `compliance-links-labels.test.js` (the TX site's "Rules to
    confirm" adds the checklist-only `FHA-AD-TARGETING` and `TX-PROTECTED-CLASSES`).
- **Notes:** Readings: (1) one plugin, not two: rules belong to one producer, and with `inputs: []` it runs in
  both commands (`check` lints built pages, with or without `--site`; `content validate` lints content files), so
  `check --site` does not lint content files a second time (one acknowledgment covers a flag in both). (2) Legal
  pages are left out through the rules' `applies_to.pages` (data, not code), because nondiscrimination notices and
  privacy policies list protected classes and words like "safe"; protected-class names alone are not terms for the
  same reason (the Step 4.4 EHO statement says "handicap"). (3) No automatic plural (a plural "s" would turn
  "blind" into "blinds"); every form is listed. (4) Content strings that are one token with `/`, `@` or `:`
  (addresses, paths, e-mails), TODO values and site.yaml's `compliance` record are not copy. (5) Terms are
  examples of the categories niche §4.1 names, not a list any source approves (the HUD 1995 memo is unverified
  and not used); H1 is the human review. `FHA-AD-TARGETING` names no `knowledge` path yet: Step 6.4 writes
  `ad-targeting.md` and can add it. One failed attempt: a matcher test expected the folded spelling of
  "LATÍNO"; folding kept the length, so the phrase is shown as written (test corrected; a ligature case covers
  the folded branch).

## Step 4.2: REALTOR® marks and NAR Article 12 linter
- **Goal:** `check --site` enforces the REALTOR® mark rules and NAR Article 12's firm-name and
  state-of-licensure display for member clients, and blocks the term for non-members.
- **Deliverables:**
  - `data/compliance/realtor-marks.yaml`: rules for case and ® (`REALTOR-CASE`), adjacency to a member or
    brokerage name (`REALTOR-ADJACENT`), no descriptors (`REALTOR-DESCRIPTOR`), definition footnote on the
    page of first use (`REALTOR-FOOTNOTE`), Block R only from an official upload with minimum size and
    isolation params (`REALTOR-BLOCK-R`; size and isolation as `deferred: { phase: 3 }`), member flag
    (`REALTOR-NON-MEMBER`); source: NAR Membership Marks Manual [P].
  - `data/compliance/nar-code.yaml`: `NAR-12-5` (firm name shown clearly), `NAR-12-9` (firm name and
    states of licensure on member sites), `NAR-12-11` (privacy statement on sharing or selling consumer
    data; producer is Phase 6's legal pages, so `deferred: { phase: 6 }`); 12-1 and 12-7 are added by
    Steps 4.3 and 5.2 with their checks.
  - `packages/cli/src/checks/compliance/realtor.js` (plugin `compliance.realtor`; reads
    `is_realtor_member`; Block R detection per the markup contract).
  - Fixtures `test/fixtures/html/compliance/{realtor-marks-misuse, realtor-non-member}/` and
    `packages/cli/test/compliance-realtor.test.js`; harbor (a member) and `html/minimal` kept compliant
    (state of licensure shown).
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-realtor.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`.
  - Expected: lowercase "realtor", a missing ®, "Top Chicago REALTOR®", a mark not next to a name, a
    missing footnote and a non-official Block R each yield their rule; a non-member using the term yields
    `REALTOR-NON-MEMBER`; email addresses and domains in lowercase are not flagged; the two fixtures exit 1
    with exactly their ids; good fixtures exit 0; Phase 1 acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `docs/contracts/compliance-markup.md` covers the footnote and Block R marks as implemented
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action command (`node --test --import ./test/setup/no-network.js packages/cli/test/compliance-realtor.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`): exit 0; node:test
    `# tests 32 / # pass 32 / # fail 0` (15 REALTOR cases + 17 fixture cases, incl. `ok - compliance fixture
    realtor-marks-misuse` and `ok - compliance fixture realtor-non-member`); acceptance ends `ALL PASS` (`PASS
    A6a:minimal`, `PASS A6a:two-h1`, `PASS A6e`, `PASS A6e:blockers`, ...). Lower-case "realtor", "Realtor®" and
    "REALTOR" without ® give `REALTOR-CASE`; "Top Chicago REALTOR®" and "my REALTOR®" give `REALTOR-DESCRIPTOR`;
    "a REALTOR®", "REALTOR® services" and "Maren Okafor REALTOR®" (no punctuation) give `REALTOR-ADJACENT`; a page
    using the term without the definition (or with it above the first use, or a marked footnote without it) gives
    `REALTOR-FOOTNOTE`; a Block R logo that is not byte-for-byte an upload in `media/realtor-marks/` (none
    uploaded, altered bytes, remote, missing file) gives `REALTOR-BLOCK-R`, and the official upload passes; a
    non-member's term or logo gives `REALTOR-NON-MEMBER`; a member page without the firm name gives `NAR-12-5`,
    a site with no page showing the firm name and every license state gives `NAR-12-9`. E-mail addresses,
    domains and URLs in lower case (`maren@realtor-okafor.test`, `okafor.realtor`, `Realtor.com`,
    `https://www.nar.realtor/...`) and "National Association of REALTORS®" are not flagged.
    `realtor-marks-misuse` exits 1 with exactly `REALTOR-ADJACENT`, `REALTOR-BLOCK-R`, `REALTOR-CASE`,
    `REALTOR-DESCRIPTOR`, `REALTOR-FOOTNOTE`; `realtor-non-member` with exactly `REALTOR-NON-MEMBER`; every good
    fixture and `html/minimal` exit 0.
  - Markup contract: `docs/contracts/compliance-markup.md` § "REALTOR® marks (Step 4.2)" documents the footnote
    mark (marked-only when present, definition text, after the first use), the Block R mark and heuristic (file
    name or alt text, official = byte-for-byte upload) and the `license-states` identity part used for NAR 12-9.
  - Regression gate: `npm test` exit 0 (629 tests, 628 pass, 0 fail, 1 skipped: the pre-existing root-only J1-19
    skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `re-engine data validate` exit 0
    (PASS, 0 findings); `bash scripts/acceptance/phase-1.sh` `ALL PASS`; `npm run test:coverage` exit 0 (all files
    99.69 lines / 94.55 branches / 99.06 functions; `realtor.js` 99.80 / 86.57 / 98.51). No `.claude-plugin/`,
    `.mcp.json` or `packages/mcp` change, so `claude plugin validate .` was not required. No dependency added.
  - Data: new `data/compliance/realtor-marks.yaml` (kind `rules`, version 1; `REALTOR-CASE`, `REALTOR-ADJACENT`,
    `REALTOR-DESCRIPTOR` confirm; `REALTOR-FOOTNOTE`, `REALTOR-BLOCK-R`, `REALTOR-NON-MEMBER` blocker;
    `REALTOR-BLOCK-R-SIZE` later-phase `browser.prominence` phase 3 with `min_px: 20`,
    `isolation_ratio_of_block_width: 0.5`) and `data/compliance/nar-code.yaml` (kind `rules`, version 1;
    `NAR-12-5`, `NAR-12-9` blocker; `NAR-12-11` later-phase `compliance.legal-pages` phase 6); all primary,
    sources the Membership Marks Manual and NAR's Article 12 page [P].
  - Files: `data/compliance/{realtor-marks,nar-code}.yaml`; `packages/cli/src/checks/compliance/{realtor.js,index.js}`;
    `packages/cli/test/compliance-realtor.test.js`; `test/fixtures/html/compliance/{realtor-marks-misuse,
    realtor-non-member}/` (good TX / FL page sets plus the misuses; logo PNG from `makePng(24, 24, [0, 80, 160])`,
    checked by the test). Docs (Conventions): `docs/contracts/{compliance-markup,check-plugins,data-files,
    content-model}.md`, `docs/architecture.md`, `data/README.md`, `CHANGELOG.md`.
  - Fixture upkeep (harbor, cove and cascade are members, so NAR-12-9 now needs the states of licensure): the
    homepage footer identity line of `ca-good`, `ca-team-no-license`, `fh-violations`, `tx-good`,
    `tx-missing-iabs`, `tx-wrong-label`, `wa-good` and `wa-realty-brand` gains `<span
    data-re-identity="license-states">Licensed in <State></span>`; `html/minimal/index.html` and
    `html/core/two-h1/index.html` (Phase 1 fixtures checked with harbor) gain "Licensed in Texas." No
    `expect.yaml` changed; no golden changed; harbor's content unchanged.
  - Existing tests updated only because the new plugin, data files and later-phase rules exist (none weakened):
    `check-exit-codes.test.js` (one more `CHECK-SKIPPED` without `--site`, for `compliance.realtor`);
    `check-plugins.test.js` (default plugin list; temp roots also hold `nar-code` and `realtor-marks`, `rules`
    files); `validate-plugins.test.js` (`compliance.realtor` is check-only); `data-validate.test.js` (cross-check
    list names the new producer; `byKind('rules')` adds the two files); `rules-deferred.test.js`,
    `compliance-identity.test.js` and `compliance-links-labels.test.js` ("Rules to confirm" adds
    `REALTOR-BLOCK-R-SIZE`, Phase 3, for every site and `NAR-12-11`, Phase 6; the TX and CA temp homepages say
    "Licensed in Texas/California." and the TX "other page" names the firm, because harbor and cove are members).
- **Notes:** Readings: (1) The copy rules (`REALTOR-CASE`, `-ADJACENT`, `-DESCRIPTOR`) are `confirm` (plan A5:
  copy linters flag); footnote, Block R, non-member and the NAR display rules block (primary). (2) "Footnote on the
  page where the term is first used": every page of a site can be the first a visitor reads, so each page that
  uses the term needs the definition after its first use. (3) "Official file" has no machine-readable source in
  the research (no official hashes), so the engine takes the file the client uploads to `media/realtor-marks/`
  (`params.official_upload_dir`) as the official one and requires the built logo to be that file byte-for-byte
  (unaltered). (4) NAR 12-5 is checked as the firm name on every page of a member's site (fail closed); SoP
  12-5's link-to-disclosures route is for small displays and is not offered. NAR 12-9 needs one page with the
  firm name and every `identity.license_states` state; a page that marks identity must mark the states
  (`license-states` part), matching the identity contract. (5) Uses inside domains, e-mails, URLs, association or
  board names, and Block R alt text are not uses of the term. (6) Later-phase `REALTOR-BLOCK-R-SIZE` and
  `NAR-12-11` have no state scope and `applies_to` cannot express membership, so "Rules to confirm" lists them for
  non-member sites too (harmless; a later step could filter by membership). One failed attempt: a test expected
  only `REALTOR-FOOTNOTE` for a page with a marked footnote lacking the definition; the unmarked definition on
  that page is then ordinary copy and its leading "REALTOR®" is correctly `REALTOR-ADJACENT` (test corrected).
  A first descriptor run took "Ask any" for "Ask any realtor"; it now keeps only the word before the term plus
  capitalised words ("Top Chicago").

## Step 4.3: "Free" linter and Reg Z trigger check
- **Goal:** `check --site` flags "free", "no cost to you" and "seller pays" claims about buyer or seller
  services (NAR 12-1 and the settlement), and blocks a mortgage ad that states a Reg Z trigger term without
  the required disclosures.
- **Deliverables:**
  - `data/compliance/nar-code.yaml` gains `NAR-12-1` (`confirm`, flag-not-reject (A5); phrase list and
    guards such as "toll-free", "feel free", "carefree", "free of", "freeway" in params); version bump.
  - `data/compliance/reg-z-triggers.yaml`: `REGZ-TRIGGER` (blocker, 12 CFR §1026.24(d) via CFPB [P]):
    trigger terms (down payment amount or percent, number of payments or term, payment amount, finance
    charge) and required disclosures (down payment, terms of repayment, "APR" and whether it may increase)
    in params.
  - `packages/cli/src/checks/compliance/free-claims.js` and `reg-z.js` (block-level scope: a trigger and
    its disclosures must sit in the same nearest common block, per the markup contract).
  - Fixtures `test/fixtures/html/compliance/{regz-payment-no-terms, free-to-buyers}/` and
    `packages/cli/test/compliance-free-regz.test.js` (a payment example with full terms passes; "free
    consultation" in a service line is flagged; guards pass).
  - Good fixtures and `html/minimal` stay clean.
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-free-regz.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`.
  - Expected: `regz-payment-no-terms` exits 1 with only `REGZ-TRIGGER`; `free-to-buyers` exits 1 with only
    `NAR-12-1`; the full-terms example and the guards give no finding; Phase 1 acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Split-line note: if this step is moved to Phase 3 under A13, the move is recorded in the decisions
        log and this step is marked `[!]` with the reason instead of being dropped
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action command (`node --test --import ./test/setup/no-network.js packages/cli/test/compliance-free-regz.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`): exit 0; node:test
    `# tests 33 / # pass 33 / # fail 0` (14 free/Reg Z cases + 19 fixture cases, incl. `ok - compliance fixture
    free-to-buyers` and `ok - compliance fixture regz-payment-no-terms`); acceptance ends `ALL PASS`.
    `regz-payment-no-terms` exits 1 with exactly `REGZ-TRIGGER` ("a payment of $1,850 a month" with no terms in
    its `section`; the sibling `section` with 10% down, 360 monthly payments of $2,388, "6.875% APR", fixed and
    "will not increase" gives no finding); `free-to-buyers` exits 1 with exactly `NAR-12-1` ("free
    consultation", "free to buyers", "the seller pays", "no cost to you"; the guards "feel free", "toll-free",
    "carefree", "freeway" give none). In the test: a payment example with full terms passes (also split over
    child blocks of one `article`); "Free consultation" in a buyer-services `li` is one `NAR-12-1` confirm
    (exit 1); a guard-only page exits 0; a trigger whose terms sit in a sibling block or a `hidden` element, or
    directly in `main`, is flagged; prices, rents, HOA dues, "5% down from last year" and "for 20 years" are not
    triggers; `tx-good`, `fl-good` and `html/minimal` give neither rule.
  - Regression gate: `npm test` exit 0 (645 tests, 644 pass, 0 fail, 1 skipped: the pre-existing root-only J1-19
    skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `re-engine data validate` exit 0
    (PASS, 0 findings); `bash scripts/acceptance/phase-1.sh` `ALL PASS`; `npm run test:coverage` exit 0 (all files
    99.70 lines / 94.50 branches / 99.11 functions; `free-claims.js` 100 / 93.75 / 100; `reg-z.js` 100 / 94.06 /
    100). No `.claude-plugin/`, `.mcp.json` or `packages/mcp` change, so `claude plugin validate .` was not
    required. No dependency added.
  - Data: `data/compliance/nar-code.yaml` version 2 gains `NAR-12-1` (confirm, primary; check
    `compliance.free-claims`; `params.phrases` and `params.guards`; sources NAR's Article 12 page [P] and the
    niche §4.7 settlement summary [S]); new `data/compliance/reg-z-triggers.yaml` (kind `rules`, version 1) with
    `REGZ-TRIGGER` (blocker, primary, CFPB §1026.24 [P]; `params.triggers.{down_payment, term, payment,
    finance_charge}` and `params.disclosures.{apr, rate_change}` as phrase templates).
  - Files: `packages/cli/src/checks/compliance/{free-claims.js,reg-z.js,index.js}`; `fair-housing.js` now exports
    `fold`, `spans` and `excerptAround` (reused, not duplicated); `markup.js` exports `PAGE_WIDE_BLOCKS`;
    `packages/cli/test/compliance-free-regz.test.js`; `test/fixtures/html/compliance/{free-to-buyers,
    regz-payment-no-terms}/` (the `tx-good` page set plus the copy). Docs (Conventions):
    `docs/contracts/{compliance-markup,check-plugins,data-files}.md` (Reg Z block scope, both plugins, the data
    tables), `docs/architecture.md`, `data/README.md`, `CHANGELOG.md`.
  - Existing tests updated only because the new plugins and data file exist (none weakened): `check-plugins.test.js`
    (default plugin list; temp roots also hold `reg-z-triggers`); `validate-plugins.test.js` (both are check-only);
    `data-validate.test.js` (cross-check names the two producers; `byKind('rules')` adds `reg-z-triggers`);
    `compliance-realtor.test.js` (its "no 12-1 yet" assertion now checks that 12-1 exists with its producer, and
    its all-[P]-NAR-sources loop skips `NAR-12-1`, whose own test checks its sources). No fixture `expect.yaml`
    and no golden changed: no existing fixture holds a claim or a trigger.
  - Split line: the step was done in Phase 2; nothing moved under A13.
- **Notes:** Readings: (1) `NAR-12-1` is a confirm copy flag (A5) and is linted on every site, not only for
  REALTOR® members: niche §4.7 makes "free to buyers" copy a settlement problem for any brokerage, and the
  engine cannot know whether the firm is paid from any source. It flags "free" anywhere in visible text rather
  than only next to a service word (flag-not-reject; guards keep the common harmless uses out). (2) Reg Z: the
  niche names the four trigger terms and three disclosures but not their wording on a page, so the params are
  phrase templates (the engine's reading, fail closed toward payment and rate examples: "payment of $1,850",
  "30-year fixed", "5% down payment", "finance charge of $..."); generic prices, rents, HOA dues and bare "% down"
  are not templates, to keep listing and market copy from blocking. "Terms of repayment" counts as disclosed when
  the block states both a term and a payment amount; "whether it may increase" when it says the rate is fixed or
  may increase. (3) Block scope follows the contract's adjacency: the widest block narrower than `html`, `body`
  or `main`; text directly in `main` is its own scope. (4) Both plugins need no `--site` (federal rule; copy
  lint), like `compliance.fair-housing`. A first test run expected exit 0 on bare temp pages; the TX homepage
  rules (identity, required links) then failed on them, so the tests now add their snippets to the `tx-good` or
  `fl-good` page set. Market commentary like "the 30-year fixed averaged 6.5%" on a blog post is a trigger under
  these templates and would need its disclosures or rewording; a later step could limit the rule to ad pages.

## Step 4.4: EHO statement and SMS consent markup checks
- **Goal:** `check --site` warns when the Equal Housing Opportunity statement is missing and blocks lead
  forms whose SMS consent box is pre-checked, bundled with terms acceptance or missing its disclosure.
- **Deliverables:**
  - `data/compliance/federal.yaml`: `EHO-STATEMENT` (warn: recommended, not federally mandated for
    websites per the 1996 Part 109 removal [P]); `EHO-WEBSITE-MANDATE` (`engine.checklist`, unverified,
    info: whether any priority state mandates it); `CAN-SPAM-POSTAL-ADDRESS` and `TCPA-WRITTEN-CONSENT`
    (`engine.checklist`, primary, info: newsletter mail needs a valid postal address, FTC [P]; telemarketing
    texts need prior express written consent, 47 CFR §64.1200(f)(9) [P]; Phase 6's forms and lead handler
    implement them); version bump.
  - `data/compliance/consent.yaml`: `CONSENT-SMS-UNCHECKED` (blocker, Twilio error 30925 [P]),
    `CONSENT-SMS-SEPARATE` (blocker: terms or privacy acceptance is not SMS consent [P]),
    `CONSENT-SMS-DISCLOSURE` (disclosure names the business and says consent is not a condition of
    purchase, with links to the privacy policy and SMS terms; severity per label),
    `CONSENT-10DLC-WORDING` (`engine.checklist`, unverified, info: frequency, rates, STOP/HELP wording).
  - `packages/cli/src/checks/compliance/eho.js` and `consent.js` (forms that collect a phone number per the
    markup contract, with `input[type=tel]` as the fallback).
  - Fixtures `test/fixtures/html/compliance/{consent-prechecked, consent-bundled-with-terms}/` (plus a good
    form inside one good fixture) and `packages/cli/test/compliance-eho-consent.test.js`.
  - Good fixtures and `html/minimal` carry the EHO statement.
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js
    packages/cli/test/compliance-eho-consent.test.js packages/cli/test/compliance-fixtures.test.js &&
    bash scripts/acceptance/phase-1.sh`.
  - Expected: `consent-prechecked` exits 1 with only `CONSENT-SMS-UNCHECKED`; `consent-bundled-with-terms`
    exits 1 with only `CONSENT-SMS-SEPARATE`; a page without the EHO statement gives an `EHO-STATEMENT`
    warn and exit 0; the good form passes; the four checklist-only rules appear in `rules_to_confirm`;
    Phase 1 acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `docs/contracts/compliance-markup.md` consent and EHO marks match the implementation
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action command (`node --test --import ./test/setup/no-network.js packages/cli/test/compliance-eho-consent.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`): exit 0; node:test
    `# tests 32 / # pass 32 / # fail 0` (11 EHO/consent cases + 21 fixture cases, incl. `ok - compliance fixture
    consent-bundled-with-terms` and `ok - compliance fixture consent-prechecked`); acceptance 36 `PASS` lines,
    0 `FAIL`, ends `ALL PASS`. `consent-prechecked` exits 1 with exactly `CONSENT-SMS-UNCHECKED`;
    `consent-bundled-with-terms` exits 1 with exactly `CONSENT-SMS-SEPARATE`; a tx-good copy whose contact page
    lacks the statement gives one open `EHO-STATEMENT` warn and exit 0 (with and without `--site`); the good form
    (tx-good contact page: marked, unchecked, texts-only box, disclosure naming Tidewater Lane Realty LLC, "not a
    condition of purchase", Privacy Policy and SMS Terms links to built pages, separate privacy box) gives no
    finding and exit 0; `CAN-SPAM-POSTAL-ADDRESS`, `CONSENT-10DLC-WORDING`, `EHO-WEBSITE-MANDATE` and
    `TCPA-WRITTEN-CONSENT` appear in `rules_to_confirm` with reason `checklist-only` for harbor. The test also
    covers required boxes, a phone form with no SMS box, a terms box asking for texts, a non-checkbox SMS
    control, each missing disclosure part (business only with `--site`), a broken SMS-terms link, unmarked forms
    (wrapping label, own block, `aria-describedby`, `aria-label`, a loose box with only its label), e-mail-only,
    hidden and `autocomplete="tel"` / `data-re-contact="phone"` forms, and two phone forms on one page.
  - Markup contract: `docs/contracts/compliance-markup.md` § "SMS consent (Step 4.4)" and § "Equal Housing
    Opportunity statement (Step 4.4)" document phone forms, labels, the SMS box and terms control (marked and
    heuristic), the separate/unchecked/disclosure readings and the EHO mark and text heuristic as implemented.
  - Regression gate: `npm test` exit 0 (658 tests, 657 pass, 0 fail, 1 skipped: the pre-existing root-only J1-19
    skip); `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `re-engine data validate` exit 0
    (PASS, 0 findings); `bash scripts/acceptance/phase-1.sh` `ALL PASS`; `npm run test:coverage` exit 0 (all files
    99.68 lines / 94.50 branches / 99.07 functions; `consent.js` 98.91 / 94.00 / 100; `eho.js` 100 / 93.55 /
    88.89). No `.claude-plugin/`, `.mcp.json` or `packages/mcp` change, so `claude plugin validate .` was not
    required. No dependency added.
  - Data: `data/compliance/federal.yaml` version 1 -> 2 gains `EHO-STATEMENT` (warn, primary, check
    `compliance.eho`, `params.statements`; 61 FR 1996 Part 109 removal [P]), `EHO-WEBSITE-MANDATE`
    (`engine.checklist`, unverified, info), `CAN-SPAM-POSTAL-ADDRESS` (`engine.checklist`, primary, info; FTC [P])
    and `TCPA-WRITTEN-CONSENT` (`engine.checklist`, primary, info; 47 CFR §64.1200(f)(9) [P]). New
    `data/compliance/consent.yaml` (kind `rules`, version 1): `CONSENT-SMS-UNCHECKED` (blocker, primary; Twilio
    30925 [P], §64.1200(f)(9) [P]), `CONSENT-SMS-SEPARATE` (blocker, primary; Twilio 30925 [P]; `sms_words`,
    `terms_acceptance`), `CONSENT-SMS-DISCLOSURE` (blocker, primary: every source [P]; `not_a_condition`,
    `privacy_link_labels`, `sms_terms_link_labels`), `CONSENT-10DLC-WORDING` (`engine.checklist`, unverified,
    info). `test/repo/compliance-provenance.test.js` passes (in `npm test`).
  - Files: `data/compliance/{federal,consent}.yaml`; `packages/cli/src/checks/compliance/{eho.js,consent.js,index.js}`
    (`consent.js` reuses `fold`/`phrasePattern` from `fair-housing.js`, `identityFacts` from `identity.js`,
    `targetProblem` from `required-links.js` and the `markup.js` helpers); `packages/cli/test/compliance-eho-consent.test.js`;
    `test/fixtures/html/compliance/{consent-prechecked,consent-bundled-with-terms}/` (the tx-good page set with the
    form changed). Docs (Conventions): `docs/contracts/{compliance-markup,check-plugins,data-files}.md`,
    `docs/architecture.md`, `data/README.md`, `CHANGELOG.md`.
  - Fixture upkeep: `tx-good` gains the good lead form on its contact page and the `privacy/` and `sms-terms/`
    legal pages it links (same header and footer as the contact page); its `expect.yaml` gains `warn: []` (reason:
    the good set now also proves it carries the EHO statement on every page) and a comment line. `html/minimal`
    (`index.html`, `about/index.html`) gains "Equal Housing Opportunity." in its footer (deliverable). Every other
    good and bad fixture already carried the statement and has no phone form, so none changed; no golden changed.
  - Existing tests updated only because the new plugins and data files exist (none weakened): `check-plugins.test.js`
    (default plugin list; temp roots also hold the `consent` `rules` file); `validate-plugins.test.js` (both are
    check-only); `data-validate.test.js` (cross-check names the two producers; `byKind('rules')` adds `consent`);
    `rules-deferred.test.js` and `compliance-links-labels.test.js` (the TX site's "Rules to confirm" adds the four
    checklist-only rules); `check-report-schema.test.js` (the acknowledged-run report's `FAKE-CONFIRM` entry is
    found by id, because `CAN-SPAM-POSTAL-ADDRESS` and `CONSENT-10DLC-WORDING` now sort before it; it still asserts
    the entry and its confidence).
- **Notes:** Readings: (1) `EHO-STATEMENT` is checked per page (every page kind), because the niche checklist puts
  the statement in the footer "default on"; a warn never changes the exit code. (2) A phone form with no SMS box
  is `CONSENT-SMS-SEPARATE` (`no-sms-box`): the niche engine requirement renders the box "on every lead form that
  collects a phone number" (fail closed), whatever `texts_leads` says. A `required` (or `aria-required`) SMS box is
  `CONSENT-SMS-UNCHECKED` (the box is "optional, unchecked"; §64.1200(f)(9) "not a condition of purchase"). (3)
  `CONSENT-SMS-DISCLOSURE` is a blocker because every element it checks has a [P] source (§64.1200(f)(9) for the
  seller and the condition sentence, Twilio's registration fields for the two links); frequency, rates and
  STOP/HELP wording stay `CONSENT-10DLC-WORDING` (unverified). The business name is checked only with `--site`
  (any brokerage name, the team, a person's full name or the display name). (4) Fields with `autocomplete="tel..."`
  also make a phone form (a small fail-closed addition to the contract's heuristic, documented there). (5) A box
  placed directly in the `<form>` has only its label as disclosure (fail closed), so text elsewhere in the form
  does not count. One failed attempt: the test expected only `terms-box-asks-for-texts` for a marked terms box
  whose label asks for texts; with no marked SMS box its label also makes it the SMS box, so it is bundled both
  ways and has no disclosure (test corrected to that fail-closed reading).
