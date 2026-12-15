# Stage 5: Listings and IDX compliance

**End-user goal:** an agent showing a client's listings (manual or through an IDX vendor) runs
`re-engine check --site` and gets the IDX display rules of the client's MLS profile (or the strict default)
enforced, "sold" claims without the client's role blocked, altered photos without a label and original link
blocked in CA and warned elsewhere, and stale listing statuses and statistics warned.
**Validation:** the compliance fixture runner passes with `idx-no-disclaimer`, `idx-compensation-shown`,
`sold-without-role` and `altered-ca-no-original` exiting 1 with exactly their expected rule ids,
`altered-tx-no-original` exiting 0 with the altered-image warn, and every good fixture still exiting 0; the
staleness test passes at the 10-day and 90-day boundaries with a pinned clock; Phase 1 acceptance still
ends `ALL PASS`.
**Testing layer:** AUTONOMOUS
**Depends on:** Stage 3 (fixture runner, state profiles, compliance plugin index); Stage 2 (`mls-profile`
kind, `mls.profile`, state exclusion, checklist-only rules). Independent of Stage 4.

## Step 5.1: MLS profiles and IDX display check
- **Goal:** the strict default and an example MLS profile exist as data, and `check --site` verifies IDX
  blocks against the site's profile: disclaimer, MLS icon, listing-firm attribution, copyright notice, and
  no compensation or confidential fields.
- **Deliverables:**
  - `data/compliance/mls/_strict-default.yaml` (`kind: mls-profile`, `meta.id: strict-default`, `example: false`, the strictest
    values from niche §3.1–3.2: `compensation_display: false`, `refresh_hours: 12`,
    `last_updated_display: true`, confidential fields, disclaimer and attribution requirements) and
    `data/compliance/mls/example-nnrmls.yaml` (`meta.id: example-nnrmls`, `example: true`, `label` saying it is one MLS's 2025 rules
    and an example only), each with IDX rules (`IDX-DISCLAIMER`, `IDX-MLS-ICON`, `IDX-LISTING-FIRM`,
    `IDX-COPYRIGHT`, `IDX-NO-CONFIDENTIAL`) whose severity follows A3; `MLS-LAST-UPDATED` and
    `MLS-NAR-2026-CHANGES` as `engine.checklist` unverified info (A4).
  - `data/compliance/federal.yaml`: `IDX-NO-COMPENSATION` (NAR settlement: no display of other brokers'
    compensation offers; MLS rule text [P] and NAR FAQ summary [S]); version bump.
  - `packages/cli/src/checks/compliance/idx.js` (plugin `compliance.idx`; runs when any page has an IDX
    block per the markup contract or `listing_mode` is `idx_vendor`; profile from `site.mls.profile`, else
    `strict-default`).
  - Fixtures `test/fixtures/html/compliance/{idx-no-disclaimer, idx-compensation-shown}/` (own `site/`
    with `listing_mode: idx_vendor`) and `packages/cli/test/compliance-idx.test.js` (strict default vs
    example profile; a profile-specific disclaimer text is required verbatim when the profile gives one).
  - `docs/contracts/compliance-markup.md` IDX marks as implemented.
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-idx.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`.
  - Expected: `idx-no-disclaimer` exits 1 with only `IDX-DISCLAIMER`; `idx-compensation-shown` exits 1 with
    only `IDX-NO-COMPENSATION`; a complete IDX block passes under both profiles; the checklist rules are in
    `rules_to_confirm` for an IDX site; Phase 1 acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] The example profile is labelled as an example in `meta.title`, `mls.label` and its `verify_note`
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** built to the D-011 resolution (rules defined once in `_strict-default.yaml`).
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-idx.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh` → combined exit 0
    (`# tests 37`, `# pass 37`, `# fail 0`; acceptance ends `ALL PASS`). `idx-no-disclaimer` exits 1 with only
    `IDX-DISCLAIMER`; `idx-compensation-shown` exits 1 with only `IDX-NO-COMPENSATION`; every other fixture
    unchanged (23/23 fixture tests pass). `compliance-idx.test.js` (14 tests): a complete IDX block passes under
    `strict-default` and `example-nnrmls` (exit 0); missing parts give the same blocker severity under both;
    a test profile's own disclaimer, copyright notice and icon URL are required word for word (one changed
    word fails); `MLS-LAST-UPDATED` and `MLS-NAR-2026-CHANGES` are in `rules_to_confirm` (checklist-only) for
    the IDX site; an unknown profile is `MLS-PROFILE-UNKNOWN` and is checked as `strict-default`; an
    `idx_vendor` listings page with no mark is read as one block, a `manual` site's is not.
  - Regression gate: `npm test` exit 0 (`# tests 674`, `# pass 673`, `# fail 0`, `# skipped 1`; was 658 before);
    `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `node packages/cli/bin/re-engine.js
    data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` `ALL PASS`; `npm run test:coverage`
    exit 0 (all files 99.69 lines / 94.36 branches / 99.12 functions; `idx.js` 100 / 89.71 / 100). No
    `.claude-plugin/`, `.mcp.json` or `packages/mcp` change, so `claude plugin validate .` was not needed. No
    dependency added.
  - Files: new `data/compliance/mls/_strict-default.yaml` (5 IDX rules, blockers, NNRMLS [P]; 2 checklist
    rules, unverified/info), `data/compliance/mls/example-nnrmls.yaml` (header only), `IDX-NO-COMPENSATION` in
    `data/compliance/federal.yaml` (version 2 → 3), `packages/cli/src/checks/compliance/idx.js` (registered in
    `compliance/index.js`), `packages/cli/test/compliance-idx.test.js`, fixtures
    `test/fixtures/html/compliance/{idx-no-disclaimer,idx-compensation-shown}/` (tx-good pages plus
    `search/index.html`; `site/` = harbor-solo-tx with `listing_mode: idx_vendor`, `mls.idx_vendor`).
    Docs: `docs/contracts/compliance-markup.md` (§ IDX blocks, marks implemented), `check-plugins.md`,
    `data-files.md`, `docs/architecture.md`, `data/README.md`, `CHANGELOG.md`.
  - Existing tests updated (expectations changed only because a plugin, rules or profiles were added; none
    weakened): `check-plugins.test.js` and `validate-plugins.test.js` (plugin lists gain `compliance.idx`),
    `data-validate.test.js` (cross-check list gains `compliance.idx`), `rules-deferred.test.js` and
    `compliance-links-labels.test.js` (national checklist rules gain `MLS-LAST-UPDATED`,
    `MLS-NAR-2026-CHANGES`), `compliance-eho-consent.test.js` (federal.yaml version 3), and the Step 2.5
    "loaded profiles" tests in `content-validate.test.js`: temporary roots copy `data/compliance/`, so the real
    profiles now load (message lists `example-nnrmls, strict-default, test-mls`; a bare root lists
    `example-nnrmls, strict-default` and accepts `example-nnrmls`); the "loaded profiles: none" wording, which
    no engine root can reach any more, is asserted on `reportUnknownMlsProfiles` with data holding no profile.
    No existing `expect.yaml` changed.
- **Notes:** 2026-12-15 builder stopped before writing code (dispatch rule: a plan instruction that
  contradicts the code). The deliverable puts the same five rule ids (`IDX-DISCLAIMER`, `IDX-MLS-ICON`,
  `IDX-LISTING-FIRM`, `IDX-COPYRIGHT`, `IDX-NO-CONFIDENTIAL`) in both `_strict-default.yaml` and
  `example-nnrmls.yaml`, but rule ids are unique across all loaded data (`packages/cli/src/data/load-data.js`,
  `DATA-DUPLICATE-ID`; the registry keeps only the first). Probe: two mls-profile copies of
  `test/fixtures/data/good-mls-profile.yaml` (ids strict-default, example-nnrmls) each holding an
  `IDX-DISCLAIMER` rule, `RE_ENGINE_ROOT=<tmp> node packages/cli/bin/re-engine.js data validate` exits 1:
  "DATA-DUPLICATE-ID data/compliance/mls/strict-default.yaml:35:5 (field /rules/0/id) — rule id
  IDX-DISCLAIMER is defined more than once (first in data/compliance/mls/example-nnrmls.yaml)". Needs a
  plan decision on where the IDX rules live before the step can be built.
  2026-12-15 boss resolution (D-011, revision log): the five IDX rules, `MLS-LAST-UPDATED` and
  `MLS-NAR-2026-CHANGES` are defined once, in `_strict-default.yaml`. Every profile, including
  `example-nnrmls.yaml`, carries only its `mls` header values (disclaimer text, icon, copyright, confidential
  fields, refresh hours, compensation display); `compliance.idx` reads the rules from the registry and the
  values from the site's profile (falling back to strict-default values for any value a profile omits).
  Rule severity is therefore the same under both profiles. Update the Step 2.5 "loaded profiles" test
  expectations as needed when real profiles load. Status reset to [ ] for rebuild.
  2026-12-15 rebuild: one failed attempt in the new unit test (a test profile with `mls_icon_url:
  /media/fixture-mls.png` failed `relOrHttpsUrl`, which takes a relative path without a leading slash, so the
  run exited 2); the test now uses an https URL. Choices: a profile value left `null` falls back to the strict
  default's (the example's disclaimer, notice and icon are null because the report quotes none); with no
  profile text the disclaimer must hold "deemed reliable but not guaranteed" and the notice a copyright mark;
  `IDX-NO-COMPENSATION` ignores `compensation_display` (that field concerns the client's own listings, never
  IDX content); `data-re-idx="last-updated"` and `refresh_hours` are not checked (checklist-only
  `MLS-LAST-UPDATED`; refresh is not visible in built pages); the strict default sets
  `sold_display_allowed: false` (strictest; no check reads it in this step).

## Step 5.2: Sold-role and listing photo-rights checks
- **Goal:** `check --site` blocks "sold" claims on pages that do not state the client's role in that
  sale and closed or pending listings shown without their status label (N09, N22), and routes listings
  that use MLS photos to the broker for confirmation of rights (N23).
- **Deliverables:**
  - `data/compliance/nar-code.yaml` gains `NAR-12-7` ("sold" claims only by participating brokers [P]) and
    a sold-role rule (`LISTING-SOLD-ROLE`: a closed listing shown as sold must show its role label: listing
    side, buyer side or both) and `LISTING-STATUS-LABEL` (a closed or pending listing page shows its
    status; niche §3.2 and TX §535.155(d)(14)); version bump.
  - A photo-rights rule (`LISTING-MLS-PHOTO-RIGHTS`) for listings with `photo_rights: mls`: severity per
    A3 (the per-MLS copyright claim is [UNVERIFIED], so `info` unless a [P] basis is found in the report),
    in `data/compliance/federal.yaml` or `nar-code.yaml` as the step decides.
  - `packages/cli/src/checks/compliance/listings.js` (plugin `compliance.listings`; matches sold marks
    and "Sold" text on pages to listings by the markup contract, falling back to text near a listing
    address; reads `client_role` and `status` from site content).
  - Fixture `test/fixtures/html/compliance/sold-without-role/` and
    `packages/cli/test/compliance-listings.test.js` (role shown passes; "Sold by" without role fails;
    harbor's own closed listings render with roles in `tx-good`).
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-listings.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`.
  - Expected: `sold-without-role` exits 1 with only `LISTING-SOLD-ROLE` (plus `NAR-12-7` if the fixture's
    claim also breaks it, as `expect.yaml` records); an MLS-photo listing yields the photo-rights finding at
    its severity; good fixtures exit 0; Phase 1 acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Markup contract's sold-role mark matches the implementation
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-listings.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh` → combined exit 0
    (`# tests 39`, `# pass 39`, `# fail 0`; acceptance ends `ALL PASS`). `sold-without-role` exits 1 with only
    `LISTING-SOLD-ROLE` (no-role, client_role buyer, at the `data-re-listing` block); `tx-good` (now with
    `sold/index.html`: harbor's closed 88 Pelican Court, "Sold", `data-re-sold-role` "represented the buyer")
    exits 0; every other fixture unchanged (24/24 fixture tests). `compliance-listings.test.js` (15 tests): role
    shown passes (marked or in block text); "Sold by Maren Okafor", an empty role mark and a wrong role fail;
    `client_role: both` needs both sides; unmarked pages tie "Sold" to a listing by its street address
    ("88 Pelican Ct." included) and a generic "has sold homes" is no claim; a `listing` page naming one listing
    is one block; closed and pending listings without their label fail, "Closed" / "Under contract" pass;
    `NAR-12-7` for a listing not in content, an active listing called sold, and a prior-firm sale not naming the
    firm (an IDX block's other-firm listing is exempt); an MLS-photo listing gives `LISTING-MLS-PHOTO-RIGHTS`
    (info, at `content/listings/88-pelican-ct.md` `/photo_rights`) and still exits 0; skipped without `--site`.
  - Regression gate: `npm test` exit 0 (`# tests 690`, `# pass 689`, `# fail 0`, `# skipped 1`; was 674);
    `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `node packages/cli/bin/re-engine.js
    data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` `ALL PASS`; `npm run test:coverage` exit 0
    (all files 99.70 lines / 94.26 branches / 98.97 functions; `listings.js` 100 / 90.91 / 95.65). No
    `.claude-plugin/`, `.mcp.json` or `packages/mcp` change; no dependency added.
  - Files: `data/compliance/nar-code.yaml` (version 2 → 3: `NAR-12-7`, `LISTING-SOLD-ROLE`,
    `LISTING-STATUS-LABEL` blockers, primary [P]; `LISTING-MLS-PHOTO-RIGHTS` info, unverified; meta sources add
    TREC §535.155 and NNRMLS), new `packages/cli/src/checks/compliance/listings.js` (registered in
    `compliance/index.js`), `packages/cli/test/compliance-listings.test.js`, new fixture
    `test/fixtures/html/compliance/sold-without-role/` (tx-good dist, sold card without role), `tx-good` gains
    `dist/sold/index.html` and an `expect.yaml` comment (expectation unchanged). Docs:
    `docs/contracts/compliance-markup.md` (§ Listing blocks and sold claims), `check-plugins.md`, `data-files.md`,
    `docs/architecture.md`, `data/README.md`, `CHANGELOG.md`.
  - Existing tests updated (only because a plugin and rules were added; none weakened): `check-exit-codes.test.js`
    (minimal without `--site` gains the `compliance.listings` CHECK-SKIPPED), `check-plugins.test.js` (plugin list;
    the skipped-plugin test picks the site-gates finding by message, since findings sort by id),
    `validate-plugins.test.js` and `data-validate.test.js` (plugin lists), `compliance-free-regz.test.js`
    (nar-code version 3), `compliance-realtor.test.js` (12-7 now exists with `compliance.listings`; its
    "every nar-code rule cites only nar.realtor" loop skips the listing rules, which also cite TREC and MLS rules).
- **Notes:** Choices: all four rules apply to every site, member or not (niche §2.4, §3.1-3.2 state them as engine
  requirements for all clients; the nar-code header says so). `LISTING-MLS-PHOTO-RIGHTS` is in `nar-code.yaml`,
  info/unverified (A3: the per-MLS copyright claim is [UNVERIFIED]; SoP 12-10 is general), and as an unverified
  rule it is listed under "Rules to confirm" for every site. A sale at a prior firm without the firm named is
  `NAR-12-7` (the current firm did not participate); a "sold" claim on a listing whose status is not closed is
  `NAR-12-7` too. Role is required when a closed listing's block shows "sold", a role mark or a closed label; a
  closed listing mentioned with none of these gives only `LISTING-STATUS-LABEL`. The MLS profile's
  `sold_display_allowed` is not read (it is about IDX display of MLS sold data, not the client's own closed
  sales). No new mark was needed. One failed attempt during build: the first heuristic also made a block from
  the `<ul>` around a marked card (address text inside marked blocks was counted); fixed by counting only
  mentions outside marked blocks.

## Step 5.3: Altered-image check
- **Goal:** an altered listing image without an adjacent "virtually staged / digitally altered" label and
  a link to the original is a blocker for a CA site and a warning for any other state.
- **Deliverables:**
  - `data/compliance/states/CA.yaml`: `CA-ALTERED-IMAGE` (blocker, AB 723 / B&P §10140.8 bill page [P]) and
    `CA-AB723-EFFECTIVE-DATE` (`engine.checklist`, unverified, info (A4)); version bump.
  - `data/compliance/federal.yaml`: `ALTERED-IMAGE` (warn, NAR 12-10 misleading images [P]) with
    `applies_to.exclude_states: [CA]`; version bump.
  - `packages/cli/src/checks/compliance/altered-images.js` (plugin `compliance.altered-images`; an image is
    altered when marked per the markup contract or when its `src` matches a content image with
    `altered: true`; label and original link must sit in the image's nearest common block).
  - Fixtures `test/fixtures/html/compliance/{altered-ca-no-original, altered-tx-no-original}/` and
    `packages/cli/test/compliance-altered.test.js`.
- **Test case:**
  - Setup: `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-altered.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh`.
  - Expected: `altered-ca-no-original` exits 1 with only `CA-ALTERED-IMAGE`; `altered-tx-no-original`
    exits 0 with an `ALTERED-IMAGE` warn (in `expect.yaml` `warn`); a labelled and linked altered image
    passes in both states; `CA-AB723-EFFECTIVE-DATE` is in `rules_to_confirm` for CA sites only; Phase 1
    acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-altered.test.js
    packages/cli/test/compliance-fixtures.test.js && bash scripts/acceptance/phase-1.sh` → combined exit 0
    (`# tests 36`, `# pass 36`, `# fail 0`; acceptance ends `ALL PASS`). `altered-ca-no-original` exits 1 with
    only `CA-ALTERED-IMAGE` (no-original-link); `altered-tx-no-original` exits 0 with `warn: [ALTERED-IMAGE]`;
    every other fixture unchanged (26/26 fixture tests). `compliance-altered.test.js` (10 tests): a labelled and
    linked altered image passes for the CA and the TX client; a missing label, a mark without the words, a label
    only in the footer (not adjacent), alt text alone, and a link to a missing file each fail; an unmarked
    "Digitally altered" caption and an unmarked http(s) "Unaltered photo" link pass; `CA-AB723-EFFECTIVE-DATE` is
    in `rules_to_confirm` for the CA site and not the TX site; a CA+TX site gets only the CA blocker; without
    `--site` the CA rule is reported (fail closed); an unmarked built image (`412-heron-way-2.a1b2c3.webp`) is
    altered when harbor's content image is `altered: true`, and a link to its `original_url` counts.
  - Regression gate: `npm test` exit 0 (`# tests 702`, `# pass 701`, `# fail 0`, `# skipped 1`; was 690);
    `npm run schemas:check` exit 0 ("JSON Schemas up to date (19 files)"); `node packages/cli/bin/re-engine.js
    data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` `ALL PASS`; `npm run test:coverage` exit 0
    (all files 99.70 lines / 94.12 branches / 98.92 functions; `altered-images.js` 100 / 88.62 / 97.50). No
    `.claude-plugin/`, `.mcp.json` or `packages/mcp` change; no dependency added.
  - Files: `data/compliance/states/CA.yaml` (version 3 → 4: `CA-ALTERED-IMAGE` blocker, AB 723 bill page [P];
    `CA-AB723-EFFECTIVE-DATE` checklist-only, unverified, [S] source), `data/compliance/federal.yaml` (version 3
    → 4: `ALTERED-IMAGE` warn, SoP 12-10 [P], `exclude_states: [CA]`), new
    `packages/cli/src/checks/compliance/altered-images.js` (registered in `compliance/index.js`),
    `packages/cli/test/compliance-altered.test.js`, fixtures `test/fixtures/html/compliance/{altered-ca-no-original,
    altered-tx-no-original}/` (ca-good and tx-good dists plus one listing page with a marked, labelled altered image
    and no original link; images from `make-png.js`'s `makePng`). Docs: `docs/contracts/compliance-markup.md`
    (§ Altered images), `check-plugins.md`, `data-files.md`, `data/README.md`, `CHANGELOG.md`.
  - Existing tests updated (only because a plugin and rules were added; none weakened): `check-plugins.test.js`,
    `validate-plugins.test.js`, `data-validate.test.js` (plugin lists gain `compliance.altered-images`),
    `compliance-eho-consent.test.js` and `compliance-idx.test.js` (federal.yaml version 4). No existing
    `expect.yaml` changed.
- **Notes:** Choices: one rule per run, the CA blocker when it is in scope, so a CA+TX site is not reported twice;
  a run without `--site` has every rule in scope and so reports the CA rule (fail closed). The plugin needs no
  input (marks work without `--site`, like `compliance.idx`); content images are matched by file stem because
  builds rename files. The label words are niche §4.8's "Virtually staged / digitally altered"; the words that
  identify an unmarked original link ("original", "unaltered") are a detection heuristic, not a legal value.
  No failed attempts beyond one test expectation (`rules_to_confirm` entries are keyed `id`, not `rule`).

## Step 5.4: Listing and statistic staleness check
- **Goal:** `check --site` and `content validate` warn when an active or pending listing's status has
  not been updated 10 or more days after its `status_date` and when a statistic or market report is more
  than 90 days old.
- **Deliverables:**
  - Rules: `LISTING-STATUS-STALE` (warn; TX §535.155(d)(14) [P] for TX in `states/TX.yaml`, and a general
    warn for other states per niche §3.2 "SHOULD warn", placed by the step with `exclude_states: [TX]`)
    and `STAT-STALE` (warn, 90 days, niche §2.4 N16; engine or compliance domain as the step records, with
    `params.days: 90`).
  - `packages/cli/src/checks/compliance/staleness.js` (plugin `compliance.staleness`; commands `check` and
    `content-validate`; inputs `site`; dates compared in UTC calendar days with `ctx.options.now`).
    Listing staleness applies to `status: active` and `pending` only: `closed` and `off-market` are final
    statuses, and the warn asks the operator to re-confirm a status that may have changed (TX
    §535.155(d)(14): a property advertised 10+ days after closing without its current status). Statistic
    staleness reads claims of `kind: statistic` (`source.as_of`) and market reports (`data_as_of`).
  - `packages/cli/test/compliance-staleness.test.js` with `RE_ENGINE_NOW` pinned and listings at 9, 10 and
    11 days, claims and market reports at 89, 90 and 91 days.
  - Harbor at the pinned clock: its active listing `412-heron-way` (`status_date` 2026-11-20, 25 days)
    and its statistic `homes-closed-2025` (`as_of` 2026-01-05) are stale, so `check --site` on harbor
    gives one `LISTING-STATUS-STALE` and one `STAT-STALE` warn and still exits 0 (Phase 1 A6a). The
    fixture is not edited to hide them; goldens and `tx-good`'s `expect.yaml` `warn` list record them.
- **Test case:**
  - Setup: `npm ci`; temporary copies of harbor with dated entries; `RE_ENGINE_NOW=2026-12-15T12:00:00Z`.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-staleness.test.js
    && bash scripts/acceptance/phase-1.sh`.
  - Expected: no finding at 9 days; `LISTING-STATUS-STALE` at 10 and 11 days for active and pending
    listings and none for a closed listing at 11 days; no `STAT-STALE` at 89 or 90 days; `STAT-STALE` at
    91 days; both are warnings (exit 0); harbor gives exactly the two warns named above; Phase 1
    acceptance prints `ALL PASS`.
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [ ] Test passes (pass signal observed)
  - [ ] Split-line note: if moved to Phase 3 under A13, recorded in the decisions log and marked `[!]` with
        the reason
  - [ ] No regressions: regression gate passes
  - [ ] Committed on `phase-2`
- **Status:** [ ]
- **Evidence:**
- **Notes:** 2026-12-15 builder stopped before writing code (dispatch rule: a plan instruction that
  contradicts the code). The Rules deliverable puts `LISTING-STATUS-STALE` in `states/TX.yaml` (TX
  §535.155(d)(14) [P]) and a general warn for other states with `exclude_states: [TX]`; read as one rule id in
  two files, the loader refuses it (rule ids are global, as D-011 found for the IDX rules). Probe on the repo
  (temporary append of one well-formed `LISTING-STATUS-STALE` rule, reverted with `git checkout`): appended to
  `states/TX.yaml` only, `node packages/cli/bin/re-engine.js data validate` exits 0 (PASS); appended to both
  `states/TX.yaml` and `nar-code.yaml`, it exits 1: "DATA-DUPLICATE-ID data/compliance/states/TX.yaml:283:5
  (field /rules/9/id) — rule id LISTING-STATUS-STALE is defined more than once (first in
  data/compliance/nar-code.yaml)". Every other reading breaks something else the plan states:
  (A) one `LISTING-STATUS-STALE` for every state in `nar-code.yaml` beside `LISTING-STATUS-LABEL` (which already
  cites §535.155(d)(14) for all states, Step 5.2), sources §535.155(d)(14) [P] and SoP 12-8 [P], no
  `exclude_states`: every Expected result holds unchanged, but the rule is not in `TX.yaml`;
  (B) the Step 5.3 pattern (`CA-ALTERED-IMAGE` + `ALTERED-IMAGE` with `exclude_states: [CA]`):
  `TX-LISTING-STATUS-STALE` in `TX.yaml` plus a general `LISTING-STATUS-STALE` with `exclude_states: [TX]`:
  follows the state-code convention and the plan's file layout, but harbor (TX) then gives
  `TX-LISTING-STATUS-STALE`, not the `LISTING-STATUS-STALE` the Expected line and the harbor deliverable name;
  (C) `LISTING-STATUS-STALE` in `TX.yaml` plus the general warn under a new id (e.g. `LISTING-STATUS-STALE-GENERAL`)
  with `exclude_states: [TX]`: keeps the Expected ids but a `TX.yaml` rule then lacks the `TX-` prefix the
  Conventions require. Both rules are warn under every option, so severity does not differ. Builder's lean: (B)
  (matches Step 5.3 and the traceability row listing 5.4 under the state files), with the Expected lines revised
  to `TX-LISTING-STATUS-STALE` for harbor; (A) if the Expected ids must stay. `STAT-STALE`, the plugin, the
  tests and the fixture upkeep are not affected and can be built as written once the rule ids are settled.
  Stage 5 validation not run (it needs this step's staleness test).
  2026-12-15 boss resolution (D-012, revision log): option (B). `TX-LISTING-STATUS-STALE` (warn, TX
  §535.155(d)(14) [P]) lives in `states/TX.yaml`; the general `LISTING-STATUS-STALE` (warn) lives with the
  other listing rules in `nar-code.yaml` with `applies_to.exclude_states: [TX]`. Read every Expected and
  harbor line in this step as: a TX site (harbor, `tx-good`) gives `TX-LISTING-STATUS-STALE`; the 9/10/11-day
  test cases assert the general id for a non-TX client and the TX id for a TX client (cover both). Status
  reset to [ ] for rebuild.
