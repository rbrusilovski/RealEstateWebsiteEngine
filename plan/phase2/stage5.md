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
  - [ ] Test passes (pass signal observed)
  - [ ] The example profile is labelled as an example in `meta.title`, `mls.label` and its `verify_note`
  - [ ] No regressions: regression gate passes
  - [ ] Committed on `phase-2`
- **Status:** [ ]
- **Evidence:**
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
  - [ ] Test passes (pass signal observed)
  - [ ] Markup contract's sold-role mark matches the implementation
  - [ ] No regressions: regression gate passes
  - [ ] Committed on `phase-2`
- **Status:** [ ]
- **Evidence:**
- **Notes:**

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
  - [ ] Test passes (pass signal observed)
  - [ ] No regressions: regression gate passes
  - [ ] Committed on `phase-2`
- **Status:** [ ]
- **Evidence:**
- **Notes:**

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
- **Notes:**
