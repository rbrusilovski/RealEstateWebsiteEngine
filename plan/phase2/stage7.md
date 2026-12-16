# Stage 7: Explicit scope marks, confirm findings for unmarked pages (plan revision, D-017)

**End-user goal:** an agent that builds a site with the engine's template gets compliance verdicts whose scope
(which text is one financing ad, one listing card, one contact point's surroundings, one licensee's title) comes
only from explicit `data-re-*` marks the template emits: a correctly marked page passes, and a defect inside a
marked scope is a blocker every time, whatever wrappers or layout the page uses. An agent that checks a
hand-built or partly marked page gets an acknowledgeable `confirm` finding wherever a verdict would depend on
guessing the scope, and never a silent pass. The heuristic code that guessed scope from arbitrary HTML is gone.
**Validation:** `npm run acceptance` ends `ALL PASS` twice, and its new check runs
`packages/cli/test/compliance-scope-regression.test.js`: every round 2–4 review probe
(`process/phases/phase-2/round-4/probes/` in the project files, outside the repo at `/mnt/project-files/website-engine/process/`; copied into `test/fixtures/html/scope-probes/` by Step 7.9) gives its recorded
result marked (the correct legal result; the fail-open shapes of rounds 3–4 are blockers) and unmarked (a
finding, blocker or confirm, wherever the correct result has one; never exit 0 there); every good state fixture
with its scope marks stripped gives no blocker (only confirm findings beyond its usual warns; `tx-good` and
`fl-good` give at least one `-UNMARKED` twin). `git grep` finds none of the retired heuristic names under
`packages/`.
**Testing layer:** AUTONOMOUS
**Depends on:** Stages 1–6 (all `[x]`). Review round 4 was closed before charges for this redesign
(`process/phases/phase-2/round-4/report.md`); Ricky approved it (D-017).
**Design (Step 7.1 writes it into `docs/contracts/compliance-markup.md` as the spec the later steps build):**
- **Scope marks.** New: `data-re-ad` (a financing ad or example; value `financing`, any other or empty value
  read the same, fail closed), `data-re-listing-group` (an element holding listing cards; its own text outside
  the cards, such as a "Recently sold" heading or a ribbon, is read into every `data-re-listing` card inside it),
  `data-re-contact-area` (an element holding contact points and the identity shown next to them; a
  `data-re-identity="line"` element also counts as one), and the identity part `data-re-identity="title"` (a
  licensee's displayed title or role, "Founder, Team Lead"). Existing marks become scopes: `data-re-listing` (one
  listing card), `data-re-altered` on a container such as a `<figure>` (the image's scope: its label and
  original link must sit inside), `data-re-consent-disclosure` (already marks-only inside its form). The
  innermost visible mark around a thing is its scope; marks are trusted wherever they sit (A28). The template
  puts every `data-re-listing` card inside a `data-re-listing-group` (a lone card too).
- **Inside a mark** the rule runs as today with its own severity: a blocker stays a blocker, whatever lies
  outside the mark. One addition, never a removal (plan review): a `data-re-listing` card outside every
  `data-re-listing-group` is a partly marked page, so `NAR-12-7`'s forbidden neighbour (a sold word beside an
  active or pending listing) is also read over the page text outside the other marked cards, and reports
  `NAR-12-7-UNMARKED` when only that wider text has it (a "Recently sold" heading over an ungrouped card). A
  mention of another content listing inside a marked card is that listing's own unmarked unit (its run).
- **Outside every mark** (an unmarked page, or unmarked text on a page that marks other things) the check reads
  two fixed readings, no structure guessing (D-018): the **narrow reading** is the run (the content of one
  block-level element, not counting block-level elements nested in it; two elements share it when
  `blockOf(a) === blockOf(b)`), and the **wide reading** is the whole page. Each unit to judge starts at a
  *claim* in unmarked text (a trigger term, a contact point, a listing mention, an altered image, an SMS box, a
  licensee's name); the check asks whether the rule's *problem* holds under each reading. A problem is either a
  *missing requirement* (disclosures, the brokerage, a label, an original link, consent text: a wider scope
  can only fix it, so the narrow reading is the strict one) or a *forbidden neighbour* (a sold word beside an
  active listing, a prohibited label beside a licensee's name: a wider scope can only add it, so the wide reading
  is the strict one) or a *conditional requirement* (a neighbour that makes a requirement apply: a sold word or
  status label that makes a closed listing "shown as sold" and so needs its role statement and, with a
  `prior_firm_name`, that firm; the strict form takes the neighbour from the wide reading and the requirement
  from the narrow one). The caller computes the problem under the **strict** composition (missing requirement:
  narrow; forbidden neighbour: wide; conditional: neighbour wide and requirement narrow) and under the
  **lenient** one (the opposite choices), so strict holds whenever lenient does. `scopeVerdict({ strict,
  lenient })` gives: **pass** when the problem holds under neither; the **rule itself** when it holds under both
  (it cannot depend on scope); otherwise (strict only, or the row a correct caller never produces) the rule's
  **`-UNMARKED` twin**, a `confirm`. Every pass therefore holds under the strict composition, which is what
  "never silently pass" means here (D-018, amended by the plan review).
- **Twins** (D-019): each blocker whose finding can depend on scope gets a `confirm` twin `<ID>-UNMARKED` in its
  own data file (same `applies_to`, sources, `confidence: primary`, `non_suppressible: true`, no params; the
  producer reads the base rule's params): `REGZ-TRIGGER-UNMARKED`, `NAR-12-7-UNMARKED`,
  `LISTING-SOLD-ROLE-UNMARKED`, `LISTING-STATUS-LABEL-UNMARKED`, `FL-IDENTITY-UNMARKED`,
  `CA-ALTERED-IMAGE-UNMARKED`, `CONSENT-SMS-DISCLOSURE-UNMARKED`, `TX-LICENSE-TITLE-UNMARKED`,
  `NY-LICENSE-TYPE-UNMARKED`. Confirm and warn rules (`REGZ-TERM-MENTION`, `REGZ-RATE-NO-APR`, `ALTERED-IMAGE`)
  keep their own id. Every finding of these checks carries `evidence.reading`: `marked` or `unmarked`.
- **Titles** (D-020; TX and NY share the code): a prohibited label in a marked `licensee` (beyond the name),
  `license-type` or `title` part, or forming the whole first segment after the licensee's name ("Maren Okafor,
  Broker"; "Maren Okafor | Owner"), is the blocker (lenient reading: the marked parts and the first segment);
  any other prohibited label in the visible text of a page that names the licensee (strict reading: the whole
  page, as for every forbidden neighbour, so "<h3>Maren Okafor</h3><p>Broker</p>" is not missed), outside the
  brokerage and team names and outside the text of every marked identity part (each marked part, another
  licensee's `license-type` or `title` included, is judged by the marked rule for its owner), is the twin
  confirm. The title window and its word lists are removed.
- **Consent narrow reading** is the SMS box's run plus its label and `aria-describedby` text; **listing narrow
  reading** is the run naming the address; the listing-page special case (a `listing` page naming one listing is
  that listing's block) is removed (D-021).
**Parallel groups (D-013):**
- Wave A, side by side: Steps 7.1, 7.2, 7.3 (disjoint files; each step lists its files under Deliverables).
- Wave B, after every Wave A step is merged, side by side: Steps 7.4, 7.5, 7.6, 7.7, 7.8 (one plugin family
  each; disjoint files).
- Wave C, in order after every Wave B step is merged: Step 7.9, then Step 7.10.
- Shared files have one owner per wave: `CHANGELOG.md` only in 7.3 and 7.10 (other steps write their CHANGELOG
  line under Notes for 7.10); `docs/contracts/compliance-markup.md` and `docs/contracts/check-plugins.md` only in
  7.1 and 7.10; the broker-checklist goldens only in 7.3 and 7.4. A Wave B step that finds an existing fixture
  page still needs a mark adds it and names the file in its Evidence (the one expected overlap: attribute
  additions on separate lines, merged by git; on a conflict the boss keeps both additions and reruns both
  steps' tests). `packages/cli/test/helpers/scope-variants.js` is written only in 7.2; Wave B steps import it
  and keep any new page builder in their own test file.
- Plan files (`plan/phase2/stage7.md`, `plan/phase2/PLAN.md`) are written only by the boss, after each merge:
  a builder returns its Evidence, Notes and CHANGELOG line in its report instead of editing them, so parallel
  worktrees never touch the same plan lines.

## Step 7.1: Scope-marks contract and marks reader
- **Goal:** the compliance markup contract defines the scope marks, the narrow and wide readings, the verdict
  rule and the twins, and `markup.js` exports the reader functions every check will use, with no check changed
  yet.
- **Deliverables:**
  - `docs/contracts/compliance-markup.md`: new § "Scope marks" before § Adjacency (a table of the marks:
    attribute, values, what it scopes, which rules read it, which phase renders it), the readings and the
    verdict rule as in this stage's Design, and the twins table; § Identity line gains the `title` part; §
    Listing blocks, § Altered images, § SMS consent, § Adjacency and block scope (Reg Z scope) and the title
    paragraph of § Required links rewritten to the new reading; § Helper API lists the new helpers and drops the
    ones Step 7.9 removes; § Which phase renders each mark adds the new marks. A status line under § Scope marks
    says the checks follow it from Steps 7.4–7.8 (Step 7.10 removes the line) (A22).
  - `docs/contracts/check-plugins.md`: the twin convention (a twin is declared by the base rule's producer,
    carries no params, reads the base rule's params) with the nine twin ids under their producers, and
    `evidence.reading` (`marked` | `unmarked`; unmarked findings add `narrow` and `wide` summaries).
  - `packages/cli/src/checks/compliance/markup.js` (additions only; the page-wide code stays until Step 7.9):
    `SCOPE_MARKS` (frozen table: attribute, values, scopes, rules, rendered by), `IDENTITY_PARTS` gains
    `title`, `markScope(node, name)` (innermost visible element at or above `node` carrying `data-re-<name>`,
    else null; for `contact-area` also a `data-re-identity="line"` element), `textRuns(page)` (moved here from
    `reg-z.js` as a copy; `reg-z.js` keeps its own until Step 7.4 removes it), `runText(node)` (the text of
    `blockOf(node)` without nested blocks), `sameRun(a, b)` (`blockOf(a) === blockOf(b)`), `pageText(page)`
    (memoised visible text of the page), and the pure `scopeVerdict({ strict, lenient })` (the problem under the
    strict and the lenient composition of this stage's Design) returning `pass` (neither), `rule` (both) or
    `unmarked` (exactly one); its JSDoc names the composition per rule kind (missing requirement, forbidden
    neighbour, conditional requirement).
  - `packages/cli/test/compliance-markup.test.js`: unit tests for each new export, a test that the contract's
    § Scope marks table lists exactly the attributes in `SCOPE_MARKS`, and the full `scopeVerdict` truth table
    (all four rows, including the row a correct caller never produces, which gives `unmarked`).
  - Files touched: the four files above.
- **Test case:**
  - Setup: `npm ci` on `phase-2` at the Wave A base.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-markup.test.js`.
  - Expected: `markScope` returns the innermost visible mark and null for a hidden one or none; a
    `data-re-identity="line"` counts as a contact area; `runText` of a `<p>` inside a `<div>` holding a nested
    `<ul>` leaves out the list's text; `sameRun` is true for a `<span>` and an `<a>` in one `<p>` and false
    for two sibling `<p>`s; `scopeVerdict` returns `pass` when the problem holds under neither composition, `rule`
    when it holds under both and `unmarked` when it holds under exactly one; the contract table equals `SCOPE_MARKS`.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `docs/contracts/compliance-markup.md` and `docs/contracts/check-plugins.md` state the Design of this
        stage, including the nine twin ids and the status line
  - [x] No check plugin imports a new helper yet and no fixture result changes (`npm test` counts unchanged
        apart from the new unit tests)
  - [x] No regressions: regression gate passes, plus `npm run test:coverage`
  - [x] Committed on `phase-2`; CHANGELOG line recorded under Notes
- **Status:** [x]
- **Evidence:** Action on phase-2 after merge: exit 0, 28 tests, 28 pass. Branch commit b21c33e, merge e987db4. Files: docs/contracts/check-plugins.md, docs/contracts/compliance-markup.md, markup.js, compliance-markup.test.js. Wave A suite on phase-2 at bea248c: npm test exit 0 (938 tests, 937 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; phase-1.sh ALL PASS; phase-2.sh ALL PASS; test:coverage exit 0 (99.74 / 94.15 / 98.74); claude plugin validate . Validation passed.
- **Notes:** No failed attempts. scopeVerdict coerces truthy/falsy; markScope skips hidden marks; runText inserts a space where a nested block is cut out; SCOPE_MARKS adds `containerOnly` (data-re-altered) and `value` (title part). Rendered-by phases chosen: Phase 4 data-re-ad, data-re-contact-area, title; Phase 5 data-re-listing, data-re-listing-group, container data-re-altered; Phase 6 data-re-consent-disclosure. CHANGELOG (for 7.10): Compliance markup contract defines scope marks, the narrow and wide readings, scopeVerdict and the nine -UNMARKED confirm twins; markup.js exports SCOPE_MARKS, markScope, textRuns, runText, sameRun, pageText and scopeVerdict (D-017–D-021).

## Step 7.2: Fixtures and scope tests ready for the switch
- **Goal:** every compliance fixture page carries the scope marks the engine's template will emit (so good
  fixtures stay good and bad fixtures keep exactly their target rule ids once the checks read marks), a repo
  test keeps it so, and the end-to-end cases of `compliance-page-wide.test.js` sit in per-family files the
  Wave B steps own, with every result unchanged today.
- **Deliverables:**
  - Marks in `test/fixtures/html/compliance/*/dist/**` (every folder; no `expect.yaml` changes): `data-re-ad` on
    every block holding a Reg Z trigger term or rate statement (the payment example and the full example in
    `regz-payment-no-terms`, the rate and the rate-with-APR sections in `regz-rate-no-apr`, each its own mark);
    `data-re-listing` on every card or block naming a content listing's address, each inside a
    `data-re-listing-group` (the grid or section holding the cards, with any heading or ribbon over them, as the
    template will emit; a lone card gets its own group); `data-re-contact-area` (or an identity line) around every
    contact point on the FL client's pages (`fl-good`, `fl-team-banned-word`, `realtor-non-member`) with the
    brokerage part inside it; `data-re-consent-disclosure` around the disclosure text in every phone form that
    shows one (as the template will emit); `data-re-altered` on the container
    (`<figure>`) holding each altered image, its label and its original link; a `data-re-identity="title"` part
    wherever a TX or NY licensee's title text is shown next to their name. `test/fixtures/html/compliance/README.md`
    states that fixtures stand for template output and carry its marks, except folders whose name contains
    `unmarked`.
  - `test/repo/fixture-marks.test.js` (new): for every compliance fixture folder whose name does not contain
    `unmarked`, using the existing exports (`textRuns`, `lintRegZ`, `lintRate`, `siteListings`/`countIn`,
    `contactPoints`, `phoneForms`, `alteredImages`) and `markScope`'s attribute names read directly: every run
    with a trigger or rate sits inside a `data-re-ad`; every run naming a listing address sits inside a
    `data-re-listing`, and every `data-re-listing` inside a `data-re-listing-group`; every contact point on an
    FL client's page sits inside a `data-re-contact-area` or an identity line; every phone form whose visible text
    holds a `not_a_condition` phrase of `CONSENT-SMS-DISCLOSURE` (read from `data/compliance/consent.yaml`) holds
    a `data-re-consent-disclosure`; every altered image sits inside a container carrying `data-re-altered`.
    It imports `textRuns` from `reg-z.js` at this base (Step 7.4 moves the import to `markup.js`).
  - The end-to-end cases of `packages/cli/test/compliance-page-wide.test.js` (fixture runs: Reg Z, listing,
    FL identity, altered image) moved verbatim into new files `packages/cli/test/compliance-scope-regz.test.js`,
    `compliance-scope-listings.test.js`, `compliance-scope-identity.test.js`, `compliance-scope-altered.test.js`,
    with the shared wrapper `VARIANTS` and page builders in new `packages/cli/test/helpers/scope-variants.js`.
    The unit tests of code a Wave B step rewrites move too, so no Wave B step edits `compliance-page-wide.test.js`:
    the `adScope` test into `compliance-scope-regz.test.js` (Step 7.4 removes it with `adScope`) and the two
    listing-block growth tests into `compliance-scope-listings.test.js` (Step 7.5 rewrites them). What stays in
    `compliance-page-wide.test.js` until Step 7.9 deletes it tests only `markup.js` helpers (`isPageWide`,
    `scopeBlock`, `adjacent`, `blocksBelowPage`, `nearestGroupingBlock`) and imports nothing from `reg-z.js` or
    `listings.js`.
  - Files touched: `test/fixtures/html/compliance/*/dist/**`, `test/fixtures/html/compliance/README.md`,
    `test/repo/fixture-marks.test.js`, `packages/cli/test/compliance-page-wide.test.js`, the four new
    `packages/cli/test/compliance-scope-*.test.js`, `packages/cli/test/helpers/scope-variants.js`.
- **Test case:**
  - Setup: `npm ci` on `phase-2` at the Wave A base; note `npm test`'s `# tests` count before the change.
  - Action: `node --test --import ./test/setup/no-network.js test/repo/fixture-marks.test.js
    packages/cli/test/compliance-fixtures.test.js packages/cli/test/compliance-page-wide.test.js
    packages/cli/test/compliance-scope-*.test.js`.
  - Expected: the fixture-marks test finds no unmarked trigger, rate, listing mention, ungrouped listing card,
    FL contact point, phone form with disclosure text or altered image; every fixture keeps its `expect.yaml` result; the moved cases pass unchanged.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `git diff --stat` shows no `expect.yaml` change; `npm test`'s `# tests` equals the earlier count plus
        the fixture-marks tests (the moved cases counted once)
  - [x] `test/fixture-hygiene` and `phase-2.sh` B3 still pass
  - [x] No regressions: regression gate passes
  - [x] Committed on `phase-2`; CHANGELOG line recorded under Notes
- **Status:** [x]
- **Evidence:** Action (builder): exit 0, 149/149; boss re-run of the scope, fixture-marks and page-wide files on phase-2: 122/122 pass; full fixture results unchanged (B3 in phase-2.sh ALL PASS). Branch commit bec251b, merge 8de682b. Files: 13 fixture pages, fixture README, test/repo/fixture-marks.test.js (27 tests), compliance-scope-{regz,listings,identity,altered}.test.js, helpers/scope-variants.js, compliance-page-wide.test.js. No expect.yaml change. Wave A suite on phase-2 at bea248c: npm test exit 0 (938 tests, 937 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; phase-1.sh ALL PASS; phase-2.sh ALL PASS; test:coverage exit 0 (99.74 / 94.15 / 98.74); claude plugin validate . Validation passed.
- **Notes:** Builder compared all 25 fixtures' full reports before and after marking: identical. regz-payment-no-terms marks the two <p>s (moved tests edit the <section> by pattern); IDX groups sit on the card <ul> (compliance-idx.test.js matches the exact section tag). The scopeBlock line-item test moved to the regz file. No marks on altered-ca's listing page (no content listings). CHANGELOG (for 7.10): Compliance fixtures now carry the template's scope marks, kept so by test/repo/fixture-marks.test.js; page-wide end-to-end cases moved into per-family compliance-scope-*.test.js files.

## Step 7.3: `-UNMARKED` confirm twins in data, knowledge, declarations and goldens
- **Goal:** the nine twin rules exist in the compliance data with their producers declaring them, the knowledge
  base explains each, and the broker checklist, MCP lookups and data versions show them, before any check
  reports them.
- **Deliverables:**
  - Twin rules (`id`; own `title` and `description`; `category: compliance`; `check` the base rule's producer;
    severity `confirm`, `confidence: primary`, the base rule's `applies_to`, `sources`,
    `last_verified: 2026-12-15`, `non_suppressible: true`, no `params`, a `verify_note` naming D-017/D-018 and the
    base rule, a `fix` saying to mark the block as the template does or have the broker of record acknowledge it
    with a target naming the page, the base rule's `knowledge` path): `REGZ-TRIGGER-UNMARKED` in
    `data/compliance/reg-z-triggers.yaml`; `NAR-12-7-UNMARKED`, `LISTING-SOLD-ROLE-UNMARKED`,
    `LISTING-STATUS-LABEL-UNMARKED` in `nar-code.yaml`; `CONSENT-SMS-DISCLOSURE-UNMARKED` in `consent.yaml`;
    `CA-ALTERED-IMAGE-UNMARKED` in `states/CA.yaml`; `FL-IDENTITY-UNMARKED` in `states/FL.yaml`;
    `TX-LICENSE-TITLE-UNMARKED` in `states/TX.yaml`; `NY-LICENSE-TYPE-UNMARKED` in `states/NY.yaml`. Each file's
    `meta.version` goes up by 1 (reg-z-triggers 6, nar-code 6, consent 3, CA 6, FL 5, TX 7, NY 6).
  - Producer declarations: each twin added to the `rules` array of `packages/cli/src/checks/compliance/reg-z.js`,
    `listings.js`, `consent.js`, `altered-images.js`, `identity.js`, `license-labels.js` through a separate twin
    list appended to `rules` (no `paramsSchemas` entry, no reporting code yet), never into the rule-id constants
    the `run` code loops over (`IDENTITY_RULES`, `LICENSE_LABEL_RULES`, `CONSENT_RULES` and the like), so no
    check reads a twin's missing params before Wave B. The plugin-shape tests that list a producer's `rules` are
    updated: `compliance-identity.test.js` (`identity.rules`, and its `paramsSchemas` keys compared with the base
    rules), `compliance-free-regz.test.js` (reg-z plugin shape), `compliance-listings.test.js`,
    `compliance-eho-consent.test.js` (consent), `compliance-altered.test.js`, `compliance-links-labels.test.js`;
    where one of them compares `identityRequirements` or `licenseLabelRequirements` output, the twin rows are
    added.
  - Knowledge: each twin in the `rule_ids` frontmatter and explained in the body (`` `ID` ``) of the base rule's
    note (`knowledge/compliance/overview.md` for Reg Z, `mls-idx-display.md` for the three listing rules,
    `tcpa-sms-consent.md`, `altered-images.md`, `state-disclosures.md` for FL, TX and NY), saying when the engine reports it and
    that the template's marks avoid it.
  - Regenerated `packages/cli/test/golden/broker-checklist-harbor-tx.md` and `broker-checklist-cove-team-ca.md`
    (the diff is the twins and the data versions only, recorded in Evidence); `packages/mcp/test/lookup.test.js`
    asserts `rule_info` returns `REGZ-TRIGGER-UNMARKED` as a `confirm` citing §1026.24(d) and
    `compliance_requirements` for TX lists `TX-LICENSE-TITLE-UNMARKED`; `CHANGELOG.md` line for the twins.
  - Files touched: the seven data files, the six plugin files (rules arrays only), the five knowledge notes,
    the six plugin-shape tests named above, the two goldens, `lookup.test.js`, `CHANGELOG.md`.
- **Test case:**
  - Setup: `npm ci` on `phase-2` at the Wave A base.
  - Action: `node packages/cli/bin/re-engine.js data validate && node --test --import ./test/setup/no-network.js
    packages/cli/test/broker-checklist.test.js packages/mcp/test/lookup.test.js
    test/repo/knowledge-compliance.test.js test/repo/compliance-provenance.test.js
    test/repo/compliance-completeness.test.js packages/cli/test/compliance-identity.test.js
    packages/cli/test/compliance-free-regz.test.js packages/cli/test/compliance-listings.test.js
    packages/cli/test/compliance-eho-consent.test.js packages/cli/test/compliance-altered.test.js
    packages/cli/test/compliance-links-labels.test.js`.
  - Expected: data validate passes with the twins registered; the six plugins load with the twins declared; the TX checklist lists the six twins that apply in
    TX (Reg Z, the three listing twins, consent, TX title) and no CA, FL or NY twin, the CA checklist the six that
    apply in CA; each twin is in a note and explained; provenance and completeness hold (a confirm with
    `confidence: primary` is allowed by A3).
  - Pass signal: the command chain exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] No fixture result changes (no check reports a twin yet); `bash scripts/acceptance/phase-2.sh` ends
        `ALL PASS` (B8 counts computed from the data)
  - [x] Data versions bumped once each; knowledge notes and CHANGELOG updated
  - [x] No regressions: regression gate passes, plus `npm run test:coverage` (plugin source files changed)
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** Action (builder): exit 0, 139/139, data validate PASS; boss: full suite below (phase-2.sh B8 lists 36 rules incl. all 28 TX/federal confirm and unverified rules). Branch commit cf28099, merge bea248c. Files: 7 data files (versions reg-z-triggers 6, nar-code 6, consent 3, CA 6, FL 5, TX 7, NY 6), 5 knowledge notes, 6 plugins (twin maps appended to rules only), 6 shape tests, 2 broker-checklist goldens (Rules 30 to 36), lookup.test.js, CHANGELOG.md. Wave A suite on phase-2 at bea248c: npm test exit 0 (938 tests, 937 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; phase-1.sh ALL PASS; phase-2.sh ALL PASS; test:coverage exit 0 (99.74 / 94.15 / 98.74); claude plugin validate . Validation passed.
- **Notes:** No failed attempts beyond four data-version asserts updated. data validate does not check producer declarations. Primary confirm rules go to the broker checklist, not rules_to_confirm, so report outputs did not change. CHANGELOG written by the step itself.

## Step 7.4: Reg Z reads ad marks; two readings outside them; rate-exclusion fixes
- **Goal:** `compliance.reg-z` takes each ad scope only from `data-re-ad` marks, reads unmarked runs with the
  narrow and wide readings (reporting `REGZ-TRIGGER-UNMARKED` where they disagree), and its rate exclusions
  apply only across spaces or hyphens.
- **Deliverables:**
  - `packages/cli/src/checks/compliance/reg-z.js`: runs grouped by `markScope(run.block, 'ad')`; a marked scope
    gives today's findings (one per mark, `REGZ-TRIGGER` / `REGZ-TERM-MENTION` / `REGZ-RATE-NO-APR`, `evidence.reading:
    'marked'`); an unmarked run with triggers: disclosures complete in the run → pass; a term-only run →
    `REGZ-TERM-MENTION`; otherwise `REGZ-TRIGGER` when the page's visible text also lacks a disclosure the run
    lacks, else `REGZ-TRIGGER-UNMARKED` (through `scopeVerdict`); an unmarked rate run with no APR in it →
    `REGZ-RATE-NO-APR` with `apr_on_page` in evidence. The page's lint is computed once per page. `adScope`, its
    `scopeBlock` import and the local `textRuns` copy are removed (it imports `textRuns` from `markup.js`); the
    `adScope` unit test Step 7.2 moved into `compliance-scope-regz.test.js` is removed with it, and
    `test/repo/fixture-marks.test.js` imports `textRuns` from `markup.js` (the one import line changes).
  - `lintRate`: an excluded word counts only when it directly precedes the match with only white space, `-`
    (U+002D), `‐` (U+2010) or `‑` (U+2011) between, never across `.` `!` `?` `,` `;` `:`, an en or em dash or
    other punctuation (review round 4, R3-1/R2-4).
  - `data/compliance/reg-z-triggers.yaml`: `rate_exclusions` gain `escalation`, `increase`, `listing` (round 4,
    R2-5); the comment says how exclusions are read; `meta.version` 7. Regenerated broker-checklist goldens
    (version line only). `docs/contracts/data-files.md` (rate exclusion wording).
  - `packages/cli/test/compliance-free-regz.test.js` and `compliance-scope-regz.test.js`: marked scope cases
    (the `c9a`/`c9b`/`c9c`/`c12`/`c18a` shapes inside a `data-re-ad` pass; a payment-only mark beside a fully
    disclosed mark is `REGZ-TRIGGER` on the first only, whatever wrapper `VARIANTS` surround them); unmarked
    cases (the same shapes give `REGZ-TRIGGER-UNMARKED` or the confirm rules, a payment with no disclosure
    anywhere on the page gives `REGZ-TRIGGER`); the `lintRate` table: "No lender fees. Rates from 6.25%.",
    "Reduced price! Rates from 5.75%", "Low fees, rates as low as 5.99%.", "Zero origination fee: rates starting
    at 6%.", "Homes at every price. Mortgage rates from 6.1%.", "Low property taxes, rates from 6.25%." and
    "fees — rates from 6%" match; "cap rates from 5.5%", "Tax rates fixed at 2%", "commission rates from 2%",
    "vacancy-rates as low as 3%", "The rent escalation rate is fixed at 3% a year.", "Our listing rate is fixed
    at 1% of the price.", "Annual increase rate fixed at 3%." and the round-3 C10 table do not; the 8,000-run
    timing case (`c14` shape) under 2 s.
  - New fixture `test/fixtures/html/compliance/regz-unmarked-split/` (harbor; the `regz-payment-no-terms` page
    without its `data-re-ad` marks): exit 1, rules `[REGZ-TRIGGER-UNMARKED]`.
  - Files touched: `reg-z.js`, `reg-z-triggers.yaml`, `docs/contracts/data-files.md`, the two goldens,
    `compliance-free-regz.test.js`, `compliance-scope-regz.test.js`, `test/repo/fixture-marks.test.js` (import
    line only), the new fixture folder.
- **Test case:**
  - Setup: Wave A merged; `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-free-regz.test.js
    packages/cli/test/compliance-scope-regz.test.js packages/cli/test/compliance-fixtures.test.js
    packages/cli/test/broker-checklist.test.js test/repo/fixture-marks.test.js`.
  - Expected: as listed under Deliverables; `regz-payment-no-terms` still gives only `REGZ-TRIGGER`,
    `regz-rate-no-apr` only `REGZ-RATE-NO-APR`, `regz-unmarked-split` only `REGZ-TRIGGER-UNMARKED`.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `grep -n "adScope\|scopeBlock" packages/cli/src/checks/compliance/reg-z.js` prints nothing; one
        `textRuns` definition left in `packages/cli/src` (markup.js)
  - [x] `data-files.md` updated; reg-z-triggers version 7; CHANGELOG line recorded under Notes
  - [x] No regressions: regression gate passes, plus `npm run test:coverage`
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** Action (builder): exit 0, 145/145. Branch commits aef78af and fix 8e57dd5 (MCP lookup test pinned reg-z-triggers 6; plan-review gap: packages/mcp/test/lookup.test.js added to the step's files), merge 7f225df. Files: reg-z-triggers.yaml (v7), data-files.md, reg-z.js, compliance-free-regz.test.js, compliance-scope-regz.test.js, both goldens (version line), lookup.test.js, fixture-marks.test.js (import), new fixture regz-unmarked-split. Wave B suite on phase-2 at edfecc4: npm test exit 0 (992 tests, 991 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; phase-1.sh ALL PASS; phase-2.sh ALL PASS; test:coverage exit 0 (99.71 / 94.06 / 98.77); claude plugin validate . Validation passed.
- **Notes:** reg-z.js re-exports textRuns from markup.js (only one definition); Step 7.9/7.10 may drop the re-export. The c14 timing test measures CPU time (wall time failed under shared load). A data-re-ad on an inline element is not seen (gets the stricter unmarked reading). The scopeBlock line-item test calls scopeBlock directly until 7.9. CHANGELOG (for 7.10): compliance.reg-z takes each ad's scope only from data-re-ad marks; outside them it reads the run and the page, reporting REGZ-TRIGGER-UNMARKED where they disagree; rate exclusions apply only across spaces or hyphens and add escalation, increase and listing (reg-z-triggers v7).

## Step 7.5: Listing blocks from listing marks and groups; two readings outside them
- **Goal:** `compliance.listings` takes listing blocks only from `data-re-listing` marks (with their
  `data-re-listing-group` text), reads every unmarked address mention with the narrow and wide readings, and
  no longer grows blocks.
- **Deliverables:**
  - `packages/cli/src/checks/compliance/listings.js`: `listingBlocks` returns marked blocks (`source: 'markup'`,
    the text read being the card's text plus the text of each enclosing `data-re-listing-group` outside any card)
    and one unmarked unit per run naming a content listing's address outside every marked block, or naming
    inside a marked card a content listing other than that card's own (`source: 'run'`). Marked blocks keep
    today's rules and severities (`evidence.reading: 'marked'`); a marked card outside every
    `data-re-listing-group` also gets the Design's ungrouped-card reading (`NAR-12-7-UNMARKED` when a sold word
    beside its active or pending listing is only in the page text outside the other marked cards; its marked
    findings unchanged). Unmarked units use `scopeVerdict` per rule with the run as the narrow reading and the
    page's visible text as the wide one, composed as the Design says: `NAR-12-7` `status-not-closed` (a sold word
    beside an active or pending listing) is a forbidden neighbour; `LISTING-STATUS-LABEL` (a closed or pending
    listing without its label) is a missing requirement; `LISTING-SOLD-ROLE` and `NAR-12-7` `prior-firm-not-named`
    are conditional (the closed listing is shown as sold by a sold word, a `data-re-sold-role` text or its status
    label: strict takes that from the page and the role statement or prior firm from the run, lenient the
    reverse); `rule` reports the base rule, `unmarked` its twin. The growth loop, `CARD_BOUNDARIES`, `HEADING_LIKE`, `takesIn` and the `listing`-page whole-body case
    are removed; `listingProblems` takes the text to read as an argument.
  - `packages/cli/test/compliance-listings.test.js` and `compliance-scope-listings.test.js`: marked cases (a
    group "Recently sold" heading over an active card gives `NAR-12-7`, over a closed card with its role passes;
    a bio "has sold 200 homes" outside the group of a marked active card gives nothing, inside `<astro-island>` or
    any wrapper `VARIANTS`, and beside an ungrouped marked active card gives `NAR-12-7-UNMARKED`; a marked closed
    card under a "Sold" group heading needs no label of its own; "412 Heron Way — Sold" inside another listing's
    marked card, 412 being active, gives `NAR-12-7`); unmarked cases
    (the `c6a`/`c6b`/`c17`/`j_c2` sold-heading shapes give `NAR-12-7-UNMARKED`; the `c8a`/`c8b`/`r4_l1`–`r4_l5`
    bio shapes give `NAR-12-7-UNMARKED`, not `NAR-12-7`; "412 Heron Way — Sold" in one run for an active listing
    gives `NAR-12-7`; a closed listing named with no status label anywhere on the page gives
    `LISTING-STATUS-LABEL`; a closed listing's run with no sold word under a "Sold" heading elsewhere, its role
    statement in another run, gives `LISTING-SOLD-ROLE-UNMARKED`). The two listing-block growth tests Step 7.2
    moved into `compliance-scope-listings.test.js` are rewritten to the marked and run units.
  - New fixtures `test/fixtures/html/compliance/sold-heading-unmarked/` (harbor; "Recently sold" over an unmarked
    active card: exit 1, `[NAR-12-7-UNMARKED]`) and `sold-group-marked/` (the same with `data-re-listing-group`
    and `data-re-listing`: exit 1, `[NAR-12-7]`).
  - Files touched: `listings.js`, `compliance-listings.test.js`, `compliance-scope-listings.test.js`, the two
    new fixture folders.
- **Test case:**
  - Setup: Wave A merged; `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-listings.test.js
    packages/cli/test/compliance-scope-listings.test.js packages/cli/test/compliance-fixtures.test.js`.
  - Expected: as listed under Deliverables; `tx-good` passes; `sold-without-role` gives only
    `LISTING-SOLD-ROLE`.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `grep -n "takesIn\|CARD_BOUNDARIES\|HEADING_LIKE\|isPageWide" packages/cli/src/checks/compliance/listings.js`
        prints nothing
  - [x] CHANGELOG line recorded under Notes
  - [x] No regressions: regression gate passes, plus `npm run test:coverage`
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** Action (builder): exit 0, 89/89; tx-good passes, sold-without-role gives only LISTING-SOLD-ROLE. Branch commit 59ccad3, merge 451b939. Files: listings.js, compliance-listings.test.js, compliance-scope-listings.test.js, new fixtures sold-heading-unmarked ([NAR-12-7-UNMARKED]) and sold-group-marked ([NAR-12-7]). Wave B suite on phase-2 at edfecc4: npm test exit 0 (992 tests, 991 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; phase-1.sh ALL PASS; phase-2.sh ALL PASS; test:coverage exit 0 (99.71 / 94.06 / 98.77); claude plugin validate . Validation passed.
- **Notes:** Page-wide reading cached per page (2,000 mentions about 1.4 s). Card helper's <ul> in compliance-listings.test.js is now a group. Probe results match the seeds (c6a, c17: three twins; c6b, c6b2, c6c, j_c2, j_c4, c8 shapes, j_fp_*, r4_l1–r4_l5, r4_i1: NAR-12-7-UNMARKED). Known cost (D-018): any sold word on the page makes an unmarked active-listing mention a twin. CHANGELOG (for 7.10): compliance.listings takes listing blocks only from data-re-listing cards and their data-re-listing-group text, reads unmarked listing mentions run by run with the narrow and wide readings, flags ungrouped cards, and no longer grows blocks or reads a listing page whole (D-018, D-021).

## Step 7.6: FL identity next to contact points from contact areas; two readings outside them
- **Goal:** `compliance.identity`'s contact-points placement (`FL-IDENTITY`) takes each contact point's scope
  only from `data-re-contact-area` marks and identity lines, and reads unmarked contact points with the narrow
  and wide readings.
- **Deliverables:**
  - `packages/cli/src/checks/compliance/identity.js` (`checkContactPoints`): a contact point inside
    `markScope(cp.element, 'contact-area')` passes only when each required element lies inside that area, else
    `FL-IDENTITY` (`evidence.reading: 'marked'`); an unmarked contact point: narrow reading `sameRun(element,
    cp.element)`, wide reading the element anywhere on the page, through `scopeVerdict` (`FL-IDENTITY` when the
    page lacks the element, `FL-IDENTITY-UNMARKED` when it is only elsewhere). The `adjacent` import is removed.
  - `packages/cli/test/compliance-identity.test.js` and `compliance-scope-identity.test.js`: marked cases (an area
    holding the phone link and the brokerage part passes in every wrapper `VARIANTS` and in the `c7a`/`c7b`/
    `j_c7_sidebar` page-shell shapes; an area holding the phone link without the brokerage gives `FL-IDENTITY`,
    even when the brokerage sits just outside it); unmarked cases (the brokerage only in the footer gives
    `FL-IDENTITY-UNMARKED`; no brokerage on the page gives `FL-IDENTITY`; brokerage and phone in one `<p>`
    pass).
  - New fixture `test/fixtures/html/compliance/fl-contact-unmarked/` (palmetto; header phone link, brokerage in
    the footer only, no contact areas): exit 1, `[FL-IDENTITY-UNMARKED]`.
  - Files touched: `identity.js`, `compliance-identity.test.js`, `compliance-scope-identity.test.js`, the new
    fixture folder.
- **Test case:**
  - Setup: Wave A merged; `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-identity.test.js
    packages/cli/test/compliance-scope-identity.test.js packages/cli/test/compliance-fixtures.test.js`.
  - Expected: as listed under Deliverables; `fl-good`, `fl-team-banned-word` and `realtor-non-member` keep their
    results.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `grep -n "adjacent" packages/cli/src/checks/compliance/identity.js` prints nothing
  - [x] CHANGELOG line recorded under Notes
  - [x] No regressions: regression gate passes, plus `npm run test:coverage`
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** Action (builder): exit 0, 59/59; fl-good, fl-team-banned-word, realtor-non-member unchanged. Branch commit 9f31eb4, merge 94902b5. Files: identity.js, compliance-identity.test.js, compliance-scope-identity.test.js, new fixture fl-contact-unmarked ([FL-IDENTITY-UNMARKED]). Wave B suite on phase-2 at edfecc4: npm test exit 0 (992 tests, 991 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; phase-1.sh ALL PASS; phase-2.sh ALL PASS; test:coverage exit 0 (99.71 / 94.06 / 98.77); claude plugin validate . Validation passed.
- **Notes:** Builder's phase-1 runs failed only on the J2-11 timing test (findings-cap.test.js, 10 s budget) under load average 15–21; it passes in the boss's wave suite. c7a, c7b, j_c7_sidebar now expect FL-IDENTITY-UNMARKED unmarked, pass with a contact area, FL-IDENTITY with the brokerage outside the area. Two sibling <p>s now give the twin; brokerage text directly in <main> beside the link passes (main's own run). CHANGELOG (for 7.10): compliance.identity takes each contact point's FL-IDENTITY scope only from data-re-contact-area or identity-line marks; outside them it reads the run and the page, giving FL-IDENTITY-UNMARKED when the brokerage is only elsewhere. New fixture fl-contact-unmarked.

## Step 7.7: SMS consent disclosure and altered images from marks; two readings outside them
- **Goal:** `compliance.consent` and `compliance.altered-images` take their scope from marks
  (`data-re-consent-disclosure`; a `data-re-altered` container) and read the unmarked case with the narrow and
  wide readings, with no page-wide test left in either.
- **Deliverables:**
  - `packages/cli/src/checks/compliance/consent.js` (`disclosureElements` and the disclosure check): marked
    disclosures unchanged; otherwise the narrow reading is the SMS box's run plus its label and
    `aria-describedby` text, the wide reading the page; each disclosure part (business name, not-a-condition,
    privacy link, SMS terms link) is judged with `scopeVerdict`, one finding per box: `CONSENT-SMS-DISCLOSURE`
    when any part is missing from the page, else `CONSENT-SMS-DISCLOSURE-UNMARKED`. The `blockOf`/`isPageWide`
    nearest-block reading is removed.
  - `packages/cli/src/checks/compliance/altered-images.js` (`imageProblems`): an image inside a container
    carrying `data-re-altered` needs its label and an opening original link inside that container, else the
    base rule (`CA-ALTERED-IMAGE`, or `ALTERED-IMAGE` warn outside CA); an image marked on itself or matched from
    content: narrow `sameRun`, wide the page, through `scopeVerdict` (`CA-ALTERED-IMAGE-UNMARKED` in CA; the warn
    keeps its id with `evidence.reading`). The `adjacent` import is removed.
  - `packages/cli/test/compliance-eho-consent.test.js`, `compliance-altered.test.js`,
    `compliance-scope-altered.test.js`: marked and unmarked cases for each (a figure mark with label and link
    passes in every wrapper `VARIANTS`; a figure mark without the link gives `CA-ALTERED-IMAGE` even with a link
    elsewhere on the page; an unmarked figure with figcaption label and link gives `CA-ALTERED-IMAGE-UNMARKED`;
    an SMS box whose label carries the full disclosure passes; a disclosure paragraph beside the box in the form,
    unmarked, gives `CONSENT-SMS-DISCLOSURE-UNMARKED`; none on the page gives `CONSENT-SMS-DISCLOSURE`).
  - New fixtures `test/fixtures/html/compliance/consent-disclosure-unmarked/` (harbor: exit 1,
    `[CONSENT-SMS-DISCLOSURE-UNMARKED]`) and `altered-ca-unmarked/` (cove-team-ca, content-matched image with
    label and link in an unmarked figure: exit 1, `[CA-ALTERED-IMAGE-UNMARKED]`).
  - Files touched: `consent.js`, `altered-images.js`, the three test files, the two new fixture folders.
- **Test case:**
  - Setup: Wave A merged; `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-eho-consent.test.js
    packages/cli/test/compliance-altered.test.js packages/cli/test/compliance-scope-altered.test.js
    packages/cli/test/compliance-fixtures.test.js`.
  - Expected: as listed under Deliverables; `consent-prechecked`, `consent-bundled-with-terms`,
    `altered-ca-no-original` and `altered-tx-no-original` keep their results.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `grep -n "isPageWide\|adjacent" packages/cli/src/checks/compliance/consent.js
        packages/cli/src/checks/compliance/altered-images.js` prints nothing
  - [x] CHANGELOG line recorded under Notes
  - [x] No regressions: regression gate passes, plus `npm run test:coverage`
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** Action (builder): exit 0, 72/72. Branch commit 8089861, merge c033159. Files: consent.js, altered-images.js, compliance-altered.test.js, compliance-eho-consent.test.js, compliance-scope-altered.test.js, new fixtures consent-disclosure-unmarked and altered-ca-unmarked. Wave B suite on phase-2 at edfecc4: npm test exit 0 (992 tests, 991 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; phase-1.sh ALL PASS; phase-2.sh ALL PASS; test:coverage exit 0 (99.71 / 94.06 / 98.77); claude plugin validate . Validation passed.
- **Notes:** Plan said cove-team-ca for altered-ca-unmarked, which has no content images: the fixture uses site: ./site, a copy of cove-team-ca without intake.yaml plus a manual active listing with a staged photo. A disclosure in a <p> beside the box, a disclosure elsewhere in the form, and a captioned unmarked <figure> now give the twin. CHANGELOG (for 7.10): compliance.consent and compliance.altered-images take their scope from data-re-consent-disclosure and data-re-altered containers; outside them a part missing only from the narrow reading gives CONSENT-SMS-DISCLOSURE-UNMARKED or CA-ALTERED-IMAGE-UNMARKED (ALTERED-IMAGE keeps its id, read unmarked), with new fixtures consent-disclosure-unmarked and altered-ca-unmarked (D-017, D-018, A26).

## Step 7.8: License titles from title marks, the first segment and the page
- **Goal:** `compliance.license-labels` blocks a prohibited label only when it is in a marked licensee,
  license-type or title part or is the whole first segment after the licensee's name, reports any other
  prohibited label on a page naming the licensee (outside the marked identity parts and the brokerage and team
  names) as the twin confirm, and has no title window left.
- **Deliverables:**
  - `packages/cli/src/checks/compliance/license-labels.js`: `markedLabels` reads `license-type` and `title` parts
    (owner: the nearest marked `licensee` before, else the first after, in the line) and the `licensee` part's text
    beyond the name; `firstSegment(rest)` (after optional white space, one separator `,` `|` `/` `:` `(` `·` `–`
    `—` or `-` before a space, the text up to the next of those, `.`, `;`, `)` or the line end) is a hit when it
    equals a prohibited label, case ignored, a plural "s" allowed; the page rule (strict reading, Design): on a
    page whose visible text names the licensee (whole-word name match, round-1 C8 for this file), the page's
    visible text with the brokerage and team names and the text of every marked identity part (all parts:
    `licensee`, `license-type`, `title`, `brokerage`, `team`, `license-number`, `license-states`,
    `broker-address`, `broker-phone`, whoever owns them; marked parts are judged by `markedLabels` for their
    owner) taken out, where `labelMatches` finds a label with no blocker for that person and label on the page,
    gives `TX-LICENSE-TITLE-UNMARKED` / `NY-LICENSE-TYPE-UNMARKED` (one per person and label per page). `titleWindow`, `nextWord`, `WINDOW_END`,
    `PROSE_WORDS`, `TITLE_JOINERS`, `DESIGNATION`, `CAPITAL`, `WORD` and `TITLE_WINDOW_WORDS` are removed;
    `role_title` and site-URL checks unchanged.
  - `packages/cli/test/compliance-links-labels.test.js`: the round 2–4 title table rewritten to the new verdicts
    (", Broker" and "| Owner" blockers; ", Founder, Broker", ", Sales Agent, Owner", ", sales agent and broker",
    ", Founder, Team Lead, and Owner", ", Sales Agent, and Broker", ", Sales Agent | Broker", ", sales agent, and
    her managing broker …" twin confirms; the same titles inside a marked `title` part blockers; "Sponsoring
    Broker: Tidewater Lane Realty LLC" inside the marked `brokerage` part passes; "Sponsored by Tidewater Lane
    Realty LLC" passes; "Maren Okafor helps owners …" gives the twin (a label word on a page naming her, D-018's
    known cost); "<h3>Maren Okafor</h3><p>Broker</p>" gives the twin; a NY "Licensed Sales Agent" `license-type`
    part a blocker for its owner and no twin for the other licensee on the same line (`ny-wrong-license-type`'s
    shape), the same words in prose `NY-LICENSE-TYPE-UNMARKED`).
  - New fixtures `test/fixtures/html/compliance/tx-title-unmarked/` (harbor; "Maren Okafor, Founder, Broker" in
    prose: exit 1, `[TX-LICENSE-TITLE-UNMARKED]`) and `tx-title-marked/` (the title in a `title` part: exit 1,
    `[TX-LICENSE-TITLE]`).
  - Files touched: `license-labels.js`, `compliance-links-labels.test.js`, the two new fixture folders.
- **Test case:**
  - Setup: Wave A merged; `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-links-labels.test.js
    packages/cli/test/compliance-fixtures.test.js`.
  - Expected: as listed under Deliverables; `ny-wrong-license-type` keeps only `NY-LICENSE-TYPE`; `tx-good`,
    `ny-good` pass.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `grep -n "titleWindow\|TITLE_WINDOW_WORDS\|PROSE_WORDS" -r packages/` prints nothing
  - [x] CHANGELOG line recorded under Notes
  - [x] No regressions: regression gate passes, plus `npm run test:coverage`
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** Action (builder): exit 0, 45/45; grep for titleWindow|TITLE_WINDOW_WORDS|PROSE_WORDS in packages/ prints nothing. Branch commit f0e0680, merge edfecc4. Files: license-labels.js, compliance-links-labels.test.js, new fixtures tx-title-unmarked and tx-title-marked. Wave B suite on phase-2 at edfecc4: npm test exit 0 (992 tests, 991 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; phase-1.sh ALL PASS; phase-2.sh ALL PASS; test:coverage exit 0 (99.71 / 94.06 / 98.77); claude plugin validate . Validation passed.
- **Notes:** Fail-closed beyond the contract: a title or license-type part with no licensee in its line, or a licensee part naming no known person, stays in the twin's page text. On a shared NY page, Desmond Pike's first segment is his blocker and also gives Nora Albright the twin (D-020 known cost). phase-1.sh A1 reinstalls node_modules, so tests run beside it in the same worktree fail. CHANGELOG (for 7.10): compliance.license-labels blocks a prohibited title only in a marked licensee, license-type or title part or as the whole first segment after the name, and reports any other prohibited label on a page naming the licensee as TX-LICENSE-TITLE-UNMARKED / NY-LICENSE-TYPE-UNMARKED; the title window is removed (D-020).

## Step 7.9: Regression table over the review probes; page-wide heuristic retired
- **Goal:** one test runs every round 2–4 review probe marked and unmarked against recorded results and every
  good fixture with its scope marks stripped, and `markup.js` holds no page-wide or block-growth code.
- **Deliverables:**
  - `test/fixtures/html/scope-probes/`: `unmarked/<name>.html` (each file of
    `/mnt/project-files/website-engine/process/phases/phase-2/round-4/probes/` copied verbatim, `c14` included), `marked/<name>.html` (the same
    content with the marks the template would emit; where the probe's point is free prose that no mark can carry,
    such as `c5_5`, the marked file equals the unmarked one), and `table.yaml`: per probe the base fixture and site,
    `into: main | body`, the origin (round and finding), and the expected `exit` and exact open blocker/confirm
    ids for `marked` and `unmarked` (A24). Fixture hygiene covers the folder (`test/repo/fixture-hygiene.test.js`
    already scans `test/fixtures/**`; extended if it does not).
    Seed expectations (the builder confirms each against the rule text and records any difference in Notes, never
    loosening a marked blocker): title probes `c5_1`, `c5_2`, `c5_3`, `r4_t4`, `r4_t5` unmarked
    `TX-LICENSE-TITLE-UNMARKED`, marked (title part) `TX-LICENSE-TITLE`; `c5_4` ("…, Broker") `TX-LICENSE-TITLE`
    in both; `c5_5` (prose) the twin in both; `r4_t1`, `r4_t2` unmarked the twin, marked (sponsoring broker inside
    the brokerage part) exit 0; `r4_t3` recorded from TX's prohibited labels. Listing probes `c6a`, `c6b`,
    `c6b2`, `c6c`, `c17`, `j_c2`, `j_c4_cont_lone_section` unmarked `NAR-12-7-UNMARKED`, marked (group) `NAR-12-7`;
    `c8a`, `c8b`, `j_c8_article`, `j_c8_li`, `j_fp_*`, `r4_l1`–`r4_l5`, `r4_i1` unmarked `NAR-12-7-UNMARKED`,
    marked (each card inside its own group, the bio outside it) exit 0. Rows whose probe names harbor's closed
    listing (`c6a`'s 88 Pelican Court) also carry that listing's `LISTING-STATUS-LABEL-UNMARKED` and
    `LISTING-SOLD-ROLE-UNMARKED` unmarked (conditional composition); the builder records the exact ids. FL probes `c7a`, `c7b`, `j_c7_sidebar` (on palmetto) unmarked `FL-IDENTITY-UNMARKED`, marked
    area without the brokerage `FL-IDENTITY`. Reg Z probes `c9a`, `c9b`, `c9c`, `c12`, `r4_d1`, `r4_d2` unmarked
    `REGZ-TRIGGER-UNMARKED`, marked exit 0; `c14` `REGZ-TRIGGER` in both; `c18a` unmarked `REGZ-RATE-NO-APR`,
    marked exit 0; `r4_r1`–`r4_r3` `REGZ-RATE-NO-APR` in both (Step 7.4 fix); `r4_r4`, `r4_r5` exit 0 in both;
    `c10_1`–`c10_4` exit 0, `c10_5` `REGZ-RATE-NO-APR`; `r4_r6` `REGZ-TERM-MENTION`; `c11_*` current behaviour
    recorded with a note naming the open C11 phrase-coverage follow-up; `base` exit 0 in both.
  - `packages/cli/test/compliance-scope-regression.test.js`: (1) for each probe and each form, copy the base
    fixture's `dist`, put the probe in the homepage's `<main>` or `<body>`, run `check --site --format json`
    and compare with `table.yaml`; table invariants checked too: marked results equal the correct legal result
    (the fail-open shapes `c5_1`–`c5_4`, `r4_t4`, `r4_t5`, `c6a`, `c6b`, `c6b2`, `c6c`, `c17`, `j_c2`, `c7a`,
    `c7b`, `j_c7_sidebar`, `c14` have a blocker marked), and no unmarked row whose marked row has a finding is
    `exit: 0` unless the row notes a phrase-coverage gap that is not scope (the C11 phrasings, open follow-up);
    (2) for `tx-good`, `ca-good`, `fl-good`, `ny-good`, `wa-good`, a copy with every `data-re-ad`,
    `data-re-listing`, `data-re-listing-group`, `data-re-contact-area`, container `data-re-altered`,
    `data-re-consent-disclosure` and `title` part removed (the attribute list read from `SCOPE_MARKS`) has no
    open blocker (new findings are confirms, or the `ALTERED-IMAGE` warn outside CA), and `tx-good` and
    `fl-good` exit 1 with at least one `-UNMARKED` twin.
  - `packages/cli/src/checks/compliance/markup.js`: removed `PAGE_WIDE_BLOCKS`, `GROUPING_BLOCKS`, `LINE_BLOCKS`,
    the landmark sets, `isMainEl`, `SMALL_SHARE`, `DIALOG_ROLES`, `BAR_WORDS`, `textSize`, `isSkipLink`,
    `isSmallSibling`, `isPageShell`, `loneWrapper`, `pageWideSet`, `isPageWide`, `blocksBelowPage`,
    `nearestGroupingBlock`, `LIST_ITEMS`, `LISTS`, `CARD_PARTS`, `isDecorativeImg`, `isCardPart`, `holdsBlock`,
    `isLineItem`, `lineItemOf`, `scopeBlock`, `adjacent`, and `nearestCommonBlock` and `hasVisibleContent` if
    nothing else imports them; `packages/cli/test/compliance-page-wide.test.js` deleted (its end-to-end cases
    moved in Step 7.2 and rewritten in Wave B; its helper tests test removed code); removed helpers' tests dropped
    from `compliance-markup.test.js`.
  - Files touched: `test/fixtures/html/scope-probes/**`, `compliance-scope-regression.test.js`, `markup.js`,
    `compliance-markup.test.js`, `compliance-page-wide.test.js` (deleted), `test/repo/fixture-hygiene.test.js`
    (only if needed).
- **Test case:**
  - Setup: Wave B merged; `npm ci`; clock pinned.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-scope-regression.test.js
    packages/cli/test/compliance-markup.test.js`.
  - Expected: every probe row matches in both forms; every invariant holds; the stripped good fixtures behave as
    stated.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `git grep -n -E "isPageWide|pageWideSet|loneWrapper|isPageShell|isSmallSibling|scopeBlock|blocksBelowPage|nearestGroupingBlock|isLineItem|takesIn|CARD_BOUNDARIES|titleWindow|adScope|adjacent\(" -- packages/`
        prints nothing
  - [x] `table.yaml` has a row for every probe file and every row names its origin
  - [x] No dead code: each helper Step 7.1 added (`markScope`, `textRuns`, `runText`, `sameRun`, `pageText`,
        `scopeVerdict`) is imported by at least one check under `packages/cli/src/checks/compliance/` (a helper
        no check uses is removed with its tests and its contract line), and `SCOPE_MARKS` is read by the
        regression test's stripper and the contract-table test
  - [x] No regressions: regression gate passes, plus `npm run test:coverage` (thresholds hold after the removal)
  - [x] Committed on `phase-2`; CHANGELOG line recorded under Notes
- **Status:** [x]
- **Evidence:** Action (builder): exit 0, 153/153. Retired-names git grep over packages/ prints nothing (boss, exit 1 on phase-2). Branch commit 462e4ee, merge 0c68748. Files: markup.js, reg-z.js (textRuns re-export removed), compliance-free-regz.test.js, compliance-markup.test.js, compliance-page-wide.test.js (deleted), compliance-scope-regression.test.js, compliance-scope-regz.test.js (scopeBlock test removed), scope-probes/table.yaml and 116 probe pages (58 unmarked verbatim, 58 marked). Wave C suite on phase-2 at 0c68748: npm test exit 0 (1109 tests, 1108 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; phase-1.sh ALL PASS; phase-2.sh ALL PASS; test:coverage exit 0 (99.74 / 94.20 / 99.05); claude plugin validate . Validation passed.
- **Notes:** Three files outside Files touched were changed to remove leftovers the Wave B notes named (reg-z.js re-export, its test, the scopeBlock test); boss accepted (dead-code criterion). Probes run with check --only compliance (HTML-ONE-H1 on probes without h1 was set aside in every review round). r4_t3: REALTOR-FOOTNOTE in both forms (no TX prohibited label in the line). r4_i1: body mode drops tx-good's footer, so TX-IABS-LINK and TX-CPN-LINK appear in both forms; listing part matches the seed. c6a, c17 unmarked give three listing twins. r4_l2: the listing group wraps the card only; Phase 4 must keep agent-bio subtitles out of listing groups (a group's own text is read into every card). Stripped good fixtures: tx-good gives the CONSENT-SMS-DISCLOSURE, LISTING-SOLD-ROLE and LISTING-STATUS-LABEL twins; fl-good gives FL-IDENTITY-UNMARKED; ca, ny, wa exit 0 (no open blocker). For 7.10: comment at test/repo/fixture-marks.test.js:13 still says textRuns comes from reg-z.js. CHANGELOG (for 7.10): New compliance-scope-regression.test.js runs every round 2–4 review probe (test/fixtures/html/scope-probes/) marked and unmarked against table.yaml, and the good fixtures with their scope marks stripped; markup.js's page-wide, lone-wrapper, line-item, scopeBlock and adjacent code and compliance-page-wide.test.js are removed, and reg-z.js no longer re-exports textRuns (D-017, D-018).

## Step 7.10: Docs, knowledge, CHANGELOG, acceptance and follow-ups in sync
- **Goal:** every document, knowledge note, script and log describes the marks-based scope exactly as the code
  now behaves, and `npm run acceptance` proves it.
- **Deliverables:**
  - `docs/contracts/compliance-markup.md` (status line removed; each section checked against the code, every
    named helper exported and every exported helper named), `docs/contracts/check-plugins.md` (twins and
    `evidence.reading` as built), `docs/contracts/data-files.md` (one sentence on twins: no `params`, the
    producer reads the base rule's), `HANDOFF.md` lines that name removed helpers.
  - Knowledge body text that describes block scope, adjacency, listing blocks or the title window
    (`knowledge/compliance/overview.md` Reg Z scope, `state-disclosures.md` FL adjacency and TX/NY titles,
    `altered-images.md`, `mls-idx-display.md` for the listing rules and groups, `tcpa-sms-consent.md`) rewritten
    to marks and twins.
  - `CHANGELOG.md`: the lines recorded under Notes in Steps 7.1, 7.2 and 7.4–7.9.
  - `scripts/acceptance/phase-2.sh`: a check `B16:scope-regression` running
    `packages/cli/test/compliance-scope-regression.test.js` through `$TEST` (commented as review rounds 2–4
    regression, not a roadmap criterion); `test/fixtures/html/compliance/README.md` lists the Wave B fixtures;
    `test/repo/acceptance-script.test.js` unchanged or extended so it still passes.
  - `plan/FOLLOW-UPS.md`: each item marked "(planned: Step 7.x)" marked done with its step and commit, or left
    open with a note when the step did not close it; `plan/phase2/PLAN.md` status board matches this file.
  - Files touched: the files named above.
- **Test case:**
  - Setup: clean working tree on `phase-2` after Step 7.9.
  - Action: `npm run acceptance`.
  - Expected: `phase-1.sh` and `phase-2.sh` both print `ALL PASS`; `phase-2.sh` prints `PASS B16:scope-regression`
    and a `PASS B3:<name>` line for each new fixture.
  - Pass signal: `npm run acceptance` exits 0 and its output contains `ALL PASS` twice and no `FAIL`.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] `test/repo/docs.test.js`, `test/repo/knowledge-compliance.test.js` and `test/repo/fixture-marks.test.js`
        pass
  - [x] Every FOLLOW-UPS item marked "(planned: Step 7.x)" is either done with a reference or carries a note
  - [x] No regressions: full regression gate passes; `claude plugin validate .` exit 0
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:** Action (builder, s7/7.10 at 803a838): `npm run acceptance` exit 0, `ALL PASS` twice, no FAIL, `PASS B3:<name>` for every fixture including the eight Wave B ones, `PASS B16:scope-regression` (125/125). docs, knowledge-compliance, fixture-marks and acceptance-script tests 60/60. Merge 5ee97a6; follow-up comment fix 377aeb2 (fixture-marks header names markup.js as the textRuns source), merge fbe7288. Stage validation by the boss on phase-2 at fbe7288 (clean tree): `npm test` exit 0 (1110 tests, 1109 pass, 0 fail, 1 skipped); schemas:check exit 0; data validate exit 0; `npm run acceptance` run twice: exit 0 both times, each with `ALL PASS` twice, `PASS B16:scope-regression`, 33 `PASS B3:<fixture>` lines plus goldens, 0 FAIL, B13 `claude plugin validate .` Validation passed, B15 coverage 99.74 / 94.20 / 99.05; retired-names `git grep` over `packages/` prints nothing (exit 1).
- **Notes:** FOLLOW-UPS: C16, C6/C17, Fix 1–3, R2-1/2/3/5/6 and R3-1 marked done with step and commit; C8 stays open (license-label half done in 7.8, f0e0680; `identity.js` still matches names with `includes`); R1-1 is the PR description (rewritten for round 5). Some test comments still name the deleted `compliance-page-wide.test.js` as history (accepted). `claude plugin validate .` also lists a missing LICENSE as a plugin-directory note (D-007, UNLICENSED; verdict unchanged). CHANGELOG (7.10): docs and acceptance in sync; `phase-2.sh` gains `B16:scope-regression`.
