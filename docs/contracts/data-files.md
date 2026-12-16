# Contract: data files, rules and knowledge

Schemas: `packages/schema/src/data/*.js`. JSON Schemas: `data/schema/*.schema.json`. Loader:
`packages/cli/src/data/load-data.js`.

## Data file envelope

Every `data/**/*.yaml` except the engine's own `data/schema/` is a data file. A directory given to
`data validate` or `data stale` is walked for `.yaml`, `.yml` and `.md` files (README.md skipped); only the
engine's `data/schema/` is skipped, never another directory named `schema`. A symbolic link found in that
walk (to a `.yaml`, `.yml` or `.md` file, or to a directory) is never read or followed: it is a `DATA-SCHEMA`
blocker "Symbolic link; not read" located at the link, so a symlink in the engine's own data stops `check`
(exit 2) instead of silently dropping its rules. An explicit file argument that is a link is still read (the
operator's choice). A file that is not a regular file when it is read, or is larger than 5 MB, is a
`DATA-SCHEMA` blocker too and is not parsed. These three file-level findings carry their own `fix` (replace
the link with a regular file or pass the target explicitly; replace it with a regular file; split or shrink
the file below 5 MB), not the rule's field-level fix (J3-2). An explicit path that yields no such file (a reported link counts as one) exits 2 with "no data or knowledge files under <path>", so a command never passes on nothing:

```yaml
meta:
  id: core-rules            # kebab-case, unique across the loaded data
  title: Engine core rules
  kind: rules               # key of the kinds map (packages/schema/src/data/kinds.js)
  domain: engine            # engine | compliance | quality
  version: 1                # integer; bump on any rule change
  last_verified: 2026-12-15
  confidence: engine        # primary | secondary | unverified | engine
  sources: [ ... ]          # min 1
  verify_note: "..."        # at least 10 characters: how to re-verify this file
  fixture: true             # optional, test data only
rules: [ ... ]              # optional list of rules
```

Kinds are a static, frozen map (`DATA_KINDS`, C2). Phase 1 added `rules`, which allows only `meta` and
`rules`; Phase 2 adds `state-profile`, `mls-profile` and `term-list` (below). Later phases add a kind by
editing `kinds.js`. An unknown kind or an extra top-level key (including another kind's header) is
`DATA-SCHEMA`. Every kind may carry `rules`; the rule registry collects them from every loaded file
regardless of kind. In the loaded `DataSet` a file's header is a key of its `body` (`body.state`,
`body.mls`, `body.categories`), and `byKind('<kind>')` lists the files of one kind. Each kind has its own
generated JSON Schema (`data/schema/<kind>.schema.json`; `data-file.schema.json` is the `rules` kind).

### Kind `state-profile`

One file per supported state (`data/compliance/states/<CODE>.yaml`) plus the federal-only profile for
every other state (`states/_unsupported.yaml`, `meta.id: state-unsupported`).

```yaml
state:
  code: TX                  # a state or territory code, or "_unsupported"
  name: Texas
  regulator: Texas Real Estate Commission
  supported: true
  operator_warning: "..."   # optional; required (at least 10 characters) when supported is false
rules: [ ... ]              # optional
```

The engine ships `states/CA.yaml`, `TX.yaml`, `FL.yaml`, `NY.yaml` and `WA.yaml` (`meta.id` `state-ca` ...,
`supported: true`) and `states/_unsupported.yaml` (`code: _unsupported`, `supported: false`, no rules). Each
supported state's team-name rule (`<CODE>-TEAM-NAME`, `check: compliance.team-name`,
`applies_to.states: [<CODE>]`) carries its terms in `params`: `required_any` (list; at least one must
appear), `required_at_end` (boolean; it must be the last word), `banned` (list), `allowed` (list; permitted,
not required) and `surname_required` (boolean); `docs/contracts/check-plugins.md` § Compliance plugins says
how they are matched. Step 3.4 adds each state's identity rule (`<CODE>-IDENTITY`, `check:
compliance.identity`; params `placement` (`every-page`, `home` or `contact-points`) and `elements` (from
`brokerage`, `licensee`, `licensee-or-team`, `broker-contact`), with the page kinds in `applies_to.pages`),
California's `CA-LICENSE-NUMBER` (params `digits`) and `CA-TEAM-LICENSE` (params `digits`, `min_members`),
and the later-phase size and prominence rules `TX-BROKER-NAME-SIZE`, `FL-TEAM-NAME-SIZE`,
`CA-LICENSE-NUMBER-SIZE` and `CA-BROKER-PROMINENCE` (`check: browser.prominence`, `deferred: { phase: 3 }`,
their ratios in `params` for Phase 3). Step 3.5 adds, in `TX.yaml` and `NY.yaml` (version 3), the
required-link rules `TX-IABS-LINK`, `TX-CPN-LINK`, `NY-HOUSING-NOTICE` and `NY-BROKER-SITE-LINK` (`check:
compliance.required-links`; params `placement` (`home` or `site`), `target` (`any` or
`brokerage-website`), optional `labels` (exact labels, one of which a marked link must carry),
`label_contains` (text an unmarked link's label must contain) and `inline` (a marked element without a link
counts as the notice shown)), the license-label rules `TX-LICENSE-TITLE` and `NY-LICENSE-TYPE` (`check:
compliance.license-labels`; params `prohibited`, a list of `{ label, match: word | whole, license_types? }`
where `license_types` are people-file `licenses[].type` keys, and optional `check_site_url`), the
later-phase rules `TX-IABS-LINK-SIZE` and `TX-CPN-LINK-SIZE` (params `min_sizes`: `{ label, min_pt, min_px }`
per label) and `NY-HOUSING-NOTICE-PLACEMENT`, and the checklist-only rules `NY-LICENSE-TYPE-WORDING`,
`NY-REASONABLE-ACCOMMODATION-LINK` and `NY-SOP-POSTING` (plan A4). Step 4.1 adds to every supported state
profile the checklist-only `<CODE>-PROTECTED-CLASSES` (`engine.checklist`, `unverified`, `info`: the state's
own protected classes, which the research does not list; CA, FL, WA version 3, TX, NY version 4). Step 5.3
adds to `CA.yaml` (version 4) `CA-ALTERED-IMAGE` (`check: compliance.altered-images`, blocker, primary: the AB 723
bill page, B&P §10140.8 [P]; `applies_to.states: [CA]`, `pages: [all]`; params `label_phrases` ("virtually
staged", "digitally altered": the label next to an altered image) and `original_link_words` ("original",
"unaltered": the words that make an unmarked link the link to the original)) and the checklist-only
`CA-AB723-EFFECTIVE-DATE` (`engine.checklist`, `unverified`, `info`; the effective date comes from a secondary
source, plan A4). Step 5.4 adds to `TX.yaml` (version 5) `TX-LISTING-STATUS-STALE` (`check: compliance.staleness`,
warn, primary: 22 TAC §535.155(d)(14) [P]; `applies_to.states: [TX]`; `params.days: 10`, the calendar days after
a listing's `status_date` at which an active or pending listing warns). Rule ids are global, so the rule for every
other state is `LISTING-STATUS-STALE` in `nar-code.yaml` (decision D-012). Stage 7 Step 7.3 adds the confirm twins
(no params) `CA-ALTERED-IMAGE-UNMARKED` (CA version 6), `FL-IDENTITY-UNMARKED` (FL version 5),
`TX-LICENSE-TITLE-UNMARKED` (TX version 7) and `NY-LICENSE-TYPE-UNMARKED` (NY version 6).
`test/repo/compliance-provenance.test.js` checks every rule under `data/compliance/`.

### Kind `mls-profile`

One file per MLS (`data/compliance/mls/<name>.yaml`; `_strict-default.yaml` has `meta.id:
strict-default`). The header is the niche §3.2 field set plus `example` and `label`; every key is
required (use `null` where a value is not known), so an unknown key or a missing one is `DATA-SCHEMA`.
Sites and intakes select a profile by this `meta.id` in `mls.profile` (absent means `strict-default`;
an id with no loaded `mls-profile` file is `MLS-PROFILE-UNKNOWN`, `docs/contracts/content-model.md`):

```yaml
mls:
  listing_firm_attribution:
    required: true
    size_rule: "..."           # optional text
  mls_icon_url: https://...    # https URL or relative path, or null
  copyright_notice: "..."      # exact notice text, or null
  disclaimer_text: "..."       # exact disclaimer text, or null
  refresh_hours: 12            # integer >= 1
  last_updated_display: true
  sold_display_allowed: true
  sold_display_years: 3        # integer >= 0, or null
  confidential_fields: [showing_instructions]   # may be empty
  compensation_display: false
  avm_opt_out_supported: true
  comments_opt_out_supported: true
  example: false               # true for a profile that is one MLS's rules shown as an example
  label: "..."
rules: [ ... ]                 # optional
```

The engine ships two profiles (Phase 2 Step 5.1): `_strict-default.yaml` (`strict-default`, `example: false`:
the strictest values from niche report §3.1-3.2, with `refresh_hours: 12`, `last_updated_display: true`,
`compensation_display: false`, `sold_display_allowed: false`, the three confidential fields and MLS-specific
wording left `null`) and `example-nnrmls.yaml` (`example-nnrmls`, `example: true`: the NNRMLS 2025 rules as one
MLS's example only; its `meta.title`, `mls.label` and `verify_note` say so). Rule ids are global
(`DATA-DUPLICATE-ID`), so the IDX rules live once, in the strict default (decision D-011), and every other
profile carries only its header. `compliance.idx` reads a site's values from its profile and takes the strict
default's value for any value a profile leaves `null`:

| Rule | Check | Severity, confidence | Params |
|---|---|---|---|
| `IDX-DISCLAIMER` | `compliance.idx` | blocker, primary (NNRMLS §12 [P]) | `reliability_phrases` (required in the disclaimer when the profile gives no `disclaimer_text`) |
| `IDX-MLS-ICON` | `compliance.idx` | blocker, primary | `icon_words` (an unmarked image's `alt` or file name word that makes it the icon) |
| `IDX-LISTING-FIRM` | `compliance.idx` | blocker, primary | `phrases` (unmarked attribution: "Listing courtesy of" ...) |
| `IDX-COPYRIGHT` | `compliance.idx` | blocker, primary | `markers` (required when the profile gives no `copyright_notice`: "©", "Copyright", "(c)") |
| `IDX-NO-CONFIDENTIAL` | `compliance.idx` | blocker, primary | `field_labels` (visible labels per confidential field name) |
| `MLS-LAST-UPDATED` | `engine.checklist` | info, unverified (per-MLS last-updated timestamp) | none |
| `MLS-NAR-2026-CHANGES` | `engine.checklist` | info, unverified (NAR January 2026 MLS changes, [S] only) | none |

### Kind `term-list`

Copy linter term lists (`data/compliance/fair-housing-terms.yaml`). A term list is never a complete list
of problem words:

```yaml
not_exhaustive: true                 # literal true; false or absent is DATA-SCHEMA
reviewed_by: "TODO: <who must review it>"   # or { name, date: YYYY-MM-DD } once a human has reviewed it
categories:                          # min 1; ids unique within the file
  - id: occupants                    # kebab-case
    label: Describing preferred occupants
    reason: "..."                    # at least 10 characters: why the terms are flagged
    alternatives: [describe the rooms]   # min 1: property-focused alternatives
    terms: [ideal for]               # min 1
    guards: [family room]            # phrases that contain a term but are not flagged; may be empty
rules: [ ... ]                       # optional
```

The engine ships one term list, `data/compliance/fair-housing-terms.yaml` (`meta.id: fair-housing-terms`,
Phase 2 Step 4.1): ten categories from niche report §4.1 (`familial-status`, `occupants`, `religion`,
`race-national-origin`, `disability`, `sex-orientation-gender`, `exclusivity`, `safety-code-words`,
`source-of-income`, `demographics-ratings`) and, in the same file, one rule per category, `FH-<CATEGORY>`
(the category id in upper case; `check: compliance.fair-housing`, `params: { category: <id> }`, severity
`confirm`, `applies_to.pages` every page kind except `legal`). Terms and guards match as whole words, case
and accents ignored, a space or hyphen inside a phrase matching any run of spaces or hyphens; there is no
automatic plural, so every form is listed. Protected-class names on their own ("race", "handicap",
"familial status") are not terms, because nondiscrimination statements list them. `reviewed_by` stays a
`TODO:` value until a human has reviewed the list (`plan/HUMAN_CHECKS.md` H1); nothing in the engine reads it.

### Federal rules

`data/compliance/federal.yaml` (kind `rules`, `meta.id: federal`, Phase 2) holds national rules that are not
a term list or a state profile. Step 4.1 starts it with `FHA-AD-TARGETING` (`engine.checklist`, primary,
`info`: paid housing ads must not target or exclude audiences by protected traits or proxies and should use
the platform's housing special ad category; HUD withdrew its 2024 guidance but the Act applies).

Step 4.4 (version 2) adds the Equal Housing Opportunity rule and three checklist-only rules:

| Rule | Check | Severity, confidence | Params |
|---|---|---|---|
| `EHO-STATEMENT` | `compliance.eho` | warn, primary (61 FR 1996, Part 109 removed [P]: recommended, not mandated on websites) | `statements`: visible text that counts as the statement ("Equal Housing Opportunity"; whole words, case ignored) |
| `EHO-WEBSITE-MANDATE` | `engine.checklist` | info, unverified (whether a priority state mandates it) | none |
| `CAN-SPAM-POSTAL-ADDRESS` | `engine.checklist` | info, primary (FTC [P]; Phase 6's newsletter templates) | none |
| `TCPA-WRITTEN-CONSENT` | `engine.checklist` | info, primary (47 CFR §64.1200(f)(9) [P]; Phase 6's lead handler) | none |

Step 5.1 (version 3) adds `IDX-NO-COMPENSATION` (`compliance.idx`, blocker, primary: NNRMLS §6.B, §6.C, §12.G
[P] and a summary of NAR's settlement FAQs [S]; `params.labels`: visible labels of a compensation offer in an
IDX block, "buyer agent compensation", "co-op compensation" ...).

Step 5.3 (version 4) adds `ALTERED-IMAGE` (`compliance.altered-images`, warn, primary: NAR SoP 12-10 [P];
`applies_to.exclude_states: [CA]`, `pages: [all]`; the same `label_phrases` and `original_link_words` as
`CA-ALTERED-IMAGE`, which is the California blocker).

### SMS consent

`data/compliance/consent.yaml` (kind `rules`, `meta.id: consent`, Phase 2 Step 4.4; sources: Twilio error
30925 [P], 47 CFR §64.1200 [P], Twilio's 10DLC Privacy Policy and Terms URL changelog [P]). The three markup
rules are checked by `compliance.consent` on every page kind (`applies_to.pages: [all]`); phrases are whole
words, case ignored, as in a term list.

| Rule | Severity | Params |
|---|---|---|
| `CONSENT-SMS-UNCHECKED` | blocker | none (the box has no `checked`, `required` or `aria-required="true"`) |
| `CONSENT-SMS-SEPARATE` | blocker | `sms_words` (label words that make an unmarked checkbox the SMS box: "text messages", "texts", "SMS" ...), `terms_acceptance` (label wording that accepts terms or privacy: "agree to the terms", "accept the privacy policy", "have read and agree" ...) |
| `CONSENT-SMS-DISCLOSURE` | blocker | `not_a_condition` ("not a condition of purchase" ...), `privacy_link_labels` ("privacy policy", "privacy notice"), `sms_terms_link_labels` ("sms terms", "text message terms" ...) |
| `CONSENT-SMS-DISCLOSURE-UNMARKED` | confirm (twin, version 3) | none: reads `CONSENT-SMS-DISCLOSURE`'s |
| `CONSENT-10DLC-WORDING` | info, unverified, `engine.checklist` | none (frequency, rates, STOP/HELP wording) |

### REALTOR® marks and NAR Code rules

`data/compliance/realtor-marks.yaml` (kind `rules`, `meta.id: realtor-marks`, Phase 2 Step 4.2; source: NAR
Membership Marks Manual [P]) and `data/compliance/nar-code.yaml` (kind `rules`, `meta.id: nar-code`; source:
NAR Code of Ethics Article 12 [P]) hold the rules of `compliance.realtor` (`docs/contracts/check-plugins.md`),
which reads `site.yaml` `is_realtor_member`. Every rule has `applies_to.pages: [all]` (NAR-12-11: `[legal]`).

| Rule | Severity | Params |
|---|---|---|
| `REALTOR-CASE` | confirm | `symbol` (`®`) |
| `REALTOR-ADJACENT` | confirm | `separators`: punctuation that sets the term off from the name (`,`, `|`, `–`, `—`, ` - `) |
| `REALTOR-DESCRIPTOR` | confirm | `not_descriptors`: articles and conjunctions that end a run of descriptive words |
| `REALTOR-FOOTNOTE` | blocker | `definition` (`member of the National Association of REALTORS®`) |
| `REALTOR-BLOCK-R` | blocker | `official_upload_dir` (`media/realtor-marks`, relative to the client folder) |
| `REALTOR-BLOCK-R-SIZE` | blocker | later-phase (`browser.prominence`, Phase 3): `min_px` 20, `isolation_ratio_of_block_width` 0.5 |
| `REALTOR-NON-MEMBER` | blocker | none |
| `NAR-12-5` | blocker | none |
| `NAR-12-9` | blocker | `license_states_phrases`: phrases that introduce the states on unmarked pages (`licensed in`, ...) |
| `NAR-12-11` | blocker | later-phase (`compliance.legal-pages`, Phase 6) |

Step 4.3 adds `NAR-12-1` to `nar-code.yaml` (version 2; check `compliance.free-claims`, every site; sources:
the Article 12 page [P] and a secondary summary of the NAR settlement FAQs [S]); Step 5.2 adds 12-7 (below).

| Rule | Severity | Params |
|---|---|---|
| `NAR-12-1` | confirm | `phrases` ("free", "no cost to you", "seller pays" ...) and `guards` ("toll-free", "feel free", "carefree", "free of", "freeway" ...): phrase lists as in a term list |

Step 5.2 adds `NAR-12-7` and three listing rules to `nar-code.yaml` (version 3; check `compliance.listings`, every
site; `applies_to.pages: [all]` except the photo rule, which concerns content; sources: the Article 12 page [P]
(SoP 12-7, 12-8, 12-10), 22 TAC §535.155(d)(14) [P], the NNRMLS rules [P] and the Carolwood footer [P] as niche
§2.4 cites it).

| Rule | Severity | Params |
|---|---|---|
| `NAR-12-7` | blocker | `sold_words` (`sold`): words that make a listing block a sold claim |
| `LISTING-SOLD-ROLE` | blocker | `role_phrases`: `listing`, `buyer`, `both` phrase lists stating the client's role |
| `LISTING-STATUS-LABEL` | blocker | `status_labels`: `closed` ("sold", "closed") and `pending` ("pending", "under contract" ...) |
| `NAR-12-7-UNMARKED`, `LISTING-SOLD-ROLE-UNMARKED`, `LISTING-STATUS-LABEL-UNMARKED` | confirm (twins, version 6) | none: each reads its base rule's |
| `LISTING-MLS-PHOTO-RIGHTS` | info (unverified: the per-MLS copyright claim is [UNVERIFIED]) | none |

Step 5.4 adds two staleness rules to `nar-code.yaml` (version 4; check `compliance.staleness`, which reads site
content, so no `applies_to.pages`; source: the Article 12 page [P], SoP 12-8 "keep websites current"; niche §2.4
and §3.2 give the engine defaults). `TX-LISTING-STATUS-STALE` in `states/TX.yaml` is the Texas form of the listing
rule (D-012).

| Rule | Severity | Params |
|---|---|---|
| `LISTING-STATUS-STALE` | warn (`applies_to.exclude_states: [TX]`) | `days` (10): an active or pending listing whose `status_date` is this many calendar days old or older warns |
| `STAT-STALE` | warn | `days` (90): a statistic claim (`source.as_of`) or market report (`data_as_of`) older than this many calendar days warns |

### Regulation Z trigger terms

`data/compliance/reg-z-triggers.yaml` (kind `rules`, `meta.id: reg-z-triggers`, Phase 2 Step 4.3; source:
CFPB, 12 CFR §1026.24(c) and (d) [P]) holds `REGZ-TRIGGER` (blocker, `applies_to.pages: [all]`, check
`compliance.reg-z`), `REGZ-RATE-NO-APR` (confirm, `applies_to.pages: [all]`, same check: a rate stated with no
trigger term and no APR in its scope, 12 CFR §1026.24(c), sources the CFPB §1026.24 page and official
interpretations, decision D-014; params `rate_statements`, phrase templates like those below ("rates from
#%", "#% fixed rate", "rate fixed at #%", "#% fixed for # years", "financing at #%" ...; since version 5 no bare
"#% fixed", "fixed at #%" or "#% financing", which match fee, commission and loan-to-value copy, review round 3
C10), and `rate_exclusions`, whole words that make a match directly after them a non-credit rate: `cap`,
`vacancy`, `tax`, `commission`, `rent`, `fee`, `fees`, `price`, `dues`, `escalation`, `increase`, `listing` ...,
each also matching its plural with a trailing "s" or "es"; since version 7 a word excludes a match only when
nothing but white space or hyphens (`-`, U+2010, U+2011) stands between them, never across `.` `!` `?` `,` `;`
`:`, an en or em dash or other punctuation, so "No lender fees. Rates from 6.25%." is a rate and
"vacancy-rates as low as 3%" is not; review round 4) and `REGZ-TERM-MENTION` (confirm, `applies_to.pages: [all]`, same check, no params: a scope
whose only trigger is a term of repayment, which may be market commentary; the broker of record can acknowledge
it), plus `REGZ-TRIGGER-UNMARKED` (confirm, since version 6, no params: the confirm twin of `REGZ-TRIGGER` for an
unmarked block whose missing disclosures the page states elsewhere, `compliance-markup.md` § Scope marks). The
params of `REGZ-TRIGGER`, which all four rules read (`REGZ-RATE-NO-APR` only its `disclosures`), are phrase templates (whole words, case-insensitive; `#` a number, `#%` a
percentage, `$#` a dollar amount):

| Param | Meaning |
|---|---|
| `triggers.down_payment`, `triggers.term`, `triggers.payment`, `triggers.finance_charge` | the trigger terms of §1026.24(d)(1); the first three also show the down payment and the terms of repayment (a term and a payment) are disclosed |
| `disclosures.apr` | the APR stated with that term ("6.875% APR", "annual percentage rate of 6.875%") |
| `disclosures.rate_change` | whether the APR may increase ("may increase", "will not increase", "fixed rate", "adjustable" ...) |

## Source

`{ title, url?, ref?, evidence_label: P|S|E, retrieved?, locator? }`: a source needs a `url` or a `ref`;
a `url` needs `retrieved`. `ref` is a relative POSIX path inside the engine with no `..` segment and an
optional `#anchor` (e.g. `docs/research/niche.md#2.2`); `data validate` checks that its file exists
(`DATA-UNKNOWN-REF`). Evidence labels: P primary, S secondary, E engine reasoning.

## Rule

| Field | Notes |
|---|---|
| `id` | `UPPER-KEBAB`, unique across all loaded data |
| `title` | optional |
| `description` | at least 10 characters |
| `category` | compliance, quality, seo, a11y, content, data, engine |
| `check` | the check plugin id (e.g. `core.html-basics`), an engine producer (`engine.dist`, `engine.runner`, `engine.content`, `engine.intake`, `engine.brief`, `engine.data`, `engine.suppressions`, `engine.acknowledgments`), `engine.checklist` for a checklist-only rule, or, with `deferred`, the producer id a later phase will register (see Producers) |
| `applies_to` | optional `{ segments?, states? (codes or "*"), exclude_states? (codes, min 1), pages? (page kinds, `compliance-markup.md`) }`; absent = everywhere; a state may not be in both `states` and `exclude_states` (`DATA-SCHEMA`) |
| `params` | optional object, validated by the plugin's `paramsSchemas[ruleId]` |
| `severity` | blocker, confirm, warn, info (findings always copy it, K6) |
| `confidence`, `sources`, `last_verified`, `verify_note` | required on compliance rules; elsewhere inherited from `meta` when absent |
| `non_suppressible` | default false; compliance rules must be true |
| `deferred` | optional `{ phase, reason }` (Phase 2): the rule is evaluated by roadmap phase `phase` (an integer 3 to 7, else `DATA-SCHEMA`; the lower bound is the phase after the one being built) and `reason` (at least 10 characters) says why; see Producers |
| `fix` | default fix hint for findings |
| `knowledge` | optional list of engine-relative paths that must exist |

A confirm twin (`<ID>-UNMARKED`, Phase 2 Stage 7, D-019) has no `params` and no `paramsSchemas` entry: its
producer, the base rule's, reads the base rule's params (`check-plugins.md` § Confirm twins).

## Provenance and confidence policy (`packages/schema/src/data/policy.js`)

1. Compliance rules carry their own `sources`, `last_verified`, `verify_note` and `confidence` (no
   inheritance); confidence is not `engine`; no `E` sources; every source has `url` and `retrieved`;
   `non_suppressible: true`.
2. Compliance severity: `blocker` needs confidence `primary` and a `P` source; `secondary` allows
   confirm, warn or info; `unverified` allows info only.
3. Confidence `primary` (any domain) needs a `P` source.
4. Engine and quality rules may use confidence `engine` and may block.
5. `last_verified` is not in the future: it may be at most one day after the UTC calendar date of
   "now" (data stamped with a local date east of UTC still passes). The same bound applies to a knowledge
   note's `last_checked` and to every `sources[].retrieved` in rules, meta envelopes and knowledge
   frontmatter (`DATA-SEVERITY-POLICY` at the offending field; one finding per rule, meta or note).
6. A rule with `category: compliance` must be in a file of `domain: compliance` (`DATA-SEVERITY-POLICY`
   otherwise), so a misfiled legal rule can never escape items 1 and 2. The reverse is allowed: a
   compliance-domain rule with another category is still policed by its domain.
7. A compliance-domain file's header facts (a state profile's `state`, an MLS profile's `mls`, a term
   list's `categories`) carry no sources of their own: its `meta` provenance covers them. So a
   compliance-domain `meta` needs a confidence other than `engine` (`DATA-CONFIDENCE-INVALID`) and every
   `meta.sources` entry needs a `url` and `retrieved` (`DATA-SOURCES-MISSING`, one finding per meta; a
   `ref` may be added, not substituted). This applies to compliance files of every kind.
8. A checklist-only rule (`check: engine.checklist`) has severity `info` (`DATA-SEVERITY-POLICY`
   otherwise), in every domain: nothing evaluates it, so it can never fail a run.

All date comparisons use UTC calendar days: "today" is the UTC date of "now" (`RE_ENGINE_NOW` or the
clock), and ages (`data stale`, `RELEASE-DATA-STALE`) count whole UTC days.

One root cause gives one finding (C10): a missing or invalid `sources`, `last_verified`, `verify_note` or
`confidence` maps to `DATA-SOURCES-MISSING`, `DATA-LAST-VERIFIED-MISSING`, `DATA-VERIFY-NOTE-MISSING` or
`DATA-CONFIDENCE-INVALID` (also for policy item 1), and checks depending on that field are skipped for
that rule. Other violations are `DATA-SEVERITY-POLICY`; YAML problems (syntax, duplicate keys, unknown
tags, multiple documents, alias bombs) are `DATA-YAML-PARSE` (first error only). Every YAML input (data,
knowledge, site content, intake, brief, suppressions) is parsed as YAML 1.2 with the core schema only: YAML 1.1
tags such as `!!timestamp`, `!!binary` or `!!set`, and a `%YAML` directive naming any version other than 1.2,
are parse errors with their position (J1-27); in site files they are `CONTENT-SCHEMA` (or `INTAKE-SCHEMA` /
`BRIEF-SCHEMA`); duplicates of a rule id
or `meta.id` are `DATA-DUPLICATE-ID`; an unknown key, wherever it sits (even under `applies_to` or a
source, and in knowledge frontmatter), is `DATA-SCHEMA`, never one of the provenance ids above (J2-8);
everything else is `DATA-SCHEMA`. If a document has too many schema errors to list, validation stops and the file gets one schema blocker at
its root naming its longest list (for `suppressions.yaml`, the usual malformed-file engine error naming the
file).

With default paths, `data validate` also checks that every rule's `check` is an engine producer or a
registered check plugin (for a `deferred` rule: that it is not registered yet; see Producers), and that
every rule a plugin declares exists (`DATA-UNKNOWN-REF`).

Data and knowledge findings use the same bucket cap as check findings (J3-1): at most 100 findings of
one rule per file, then one overflow finding located at the file that says how many more were left out
(so a note with thousands of unknown `rule_ids` gives 100 `DATA-UNKNOWN-REF` findings and one overflow).
The report caps of `findings-and-reports.md` apply to `data validate` and `data stale` reports too.

## Producers

Every rule needs a registered producer: `check` and the validate commands that run plugins enforce the
same producer cross-check when they load engine data, and stop with exit 2 (naming the rule and its
`check`, and pointing to `re-engine data validate`) when a rule's producer is not registered (J1-3).
Two kinds of rule are evaluated by no Phase 2 check, and neither is ever silently unchecked (Phase 2):

- **Checklist-only rules** (only the broker of record can confirm them): `check: engine.checklist`, an
  engine producer that never reports anything, and severity `info` (policy item 8). They are typically
  `confidence: unverified`.
- **Later-phase rules** (a later roadmap phase's check evaluates them): `deferred: { phase, reason }`, with
  `check` naming the producer id that phase will register. Fixed ids: `browser.prominence` (Phase 3:
  computed-size and prominence rules, e.g. the TX broker-name ratio, TX link-label sizes, FL team-name
  size, CA license-number size, CA broker-identity prominence, Block R size and isolation, NY "above the
  fold") and `compliance.legal-pages` (Phase 6: legal-page rules, e.g. NAR 12-11). The cross-check accepts
  a `deferred` rule only while its producer is unregistered; once that producer (or any engine producer)
  is registered the `deferred` key is stale: `data validate` reports `DATA-UNKNOWN-REF` at the `deferred`
  key (fix: remove it) and `check` stops with exit 2. A `phase` of 2 or less is `DATA-SCHEMA`.

No finding ever carries either kind's rule id: plugins report only rules whose `check` is their own id
(and plugin ids never start with `engine.`), and a later-phase producer is unregistered by definition.
`check --site` lists every checklist-only and later-phase rule that applies to the site (`applies_to`
against the site's segment and license states) under "Rules to confirm", whatever its confidence, with a
`reason` of `checklist-only` or `checked from Phase N` (`findings-and-reports.md`). Without `--site`, and in
the validate commands, they are not listed. Phase 2 (Step 6.1) also builds the report's "Rules to confirm"
section from the data for the site's state independently of which plugins ran, and the `--broker-checklist`
from it.

## Scope (`applies_to`)

`applies_to` scopes a rule (Phase 2): `segments` and `states` (`"*"` = every state) list where it applies,
and `exclude_states` lists states it does not apply to, so "every state except CA" needs no list of the
other states. A run's scope is the loaded site's segment and license states (`content/site/site.yaml`),
else the intake's in `intake validate`; a site licensed in several states is out of scope for an
`exclude_states` rule only when every one of its license states is excluded. With neither a site nor an
intake every rule is in scope. The check runner rejects a finding for a rule outside the run's scope as a
plugin bug (`CHECK-CRASHED`, exit 2; see `check-plugins.md`). `applies_to.pages` lists page kinds
(`all`, `home`, `contact`, `listing`, `listings-index`, `person`, `neighborhood`, `post`, `legal`, `other`)
defined in `compliance-markup.md`; it is not a scope filter: plugins test a page's kind against it before
reporting on that page, and the runner does not filter by page.

## Knowledge files

Every `knowledge/**/*.md` except `README.md`: Markdown with YAML frontmatter `title`, `summary?`,
`sources` (min 1), `last_checked`, `confidence`, `verify_note`, `rule_ids?` (must exist in the loaded
rules), `fixture?`. A file without frontmatter is `KNOWLEDGE-FRONTMATTER`; missing fields map to the
`DATA-*-MISSING` ids above (`last_checked` maps to `DATA-LAST-VERIFIED-MISSING`).

`knowledge/compliance/` (Phase 2 Step 6.4) holds ten notes that explain the compliance rules: every
compliance rule names its note(s) in `knowledge`, and each note lists those rules in `rule_ids`
(`test/repo/knowledge-compliance.test.js` checks both directions, the broker-review line and that no note
presents the fair-housing term list as approved or exhaustive).

## Staleness

`re-engine data stale [--days N]` (default 90) reports `DATA-STALE` (warn) for each file, rule (own
`last_verified`) and knowledge note older than N days, in every domain.

`check --release` (which requires `--site`) blocks with `RELEASE-DATA-STALE` when compliance data that
applies to the site is older than 90 days (Phase 2 Step 6.2):

- Only compliance-domain data can make a release stale: files of other domains (`engine`, `quality`, ...)
  and their rules are left out of that gate, because they hold engine reasoning or tunable proposals rather
  than legal facts that drift.
- Only rules that apply to the site count: `applies_to` is matched against the site's license states and
  segment (`identity.license_states` and `segment` in `content/site/site.yaml`), the same `appliesTo`
  scope as findings and "Rules to confirm". A rule counts when its own `last_verified` is older than 90
  days.
- A file's `meta.last_verified` counts when the file holds at least one rule that applies to the site, or
  when it holds no rules at all (MLS profile values, the federal-only profile `states/_unsupported.yaml`:
  values the checks read that `applies_to` does not scope, so they are kept). A file whose rules all apply
  elsewhere is left out: a stale CA-only rule or `states/CA.yaml` header does not block a TX site's release,
  while a stale TX or federal rule does.
- A site whose `site.yaml` did not validate has an empty scope, and every compliance rule counts.
- The finding names the oldest applicable stale item (a rule id or a file's `meta.id`, its file and date; on
  a tie the first in file order); its location is that item's file and `last_verified` field, and its
  evidence holds `oldest`, `oldest_kind` (`rule` or `file`), `oldest_id`, `items` and `limit_days`.
  `re-engine data stale` lists every stale item, scoped or not.
- Tests and acceptance scripts that assert a `--release` result pin the clock (`RE_ENGINE_NOW`, or the
  `runCli` helper's pinned default), since the repo's compliance data (2026-12-15) goes stale after 90 days;
  `test/repo/release-clock.test.js` enforces it.

## Engine core rules

`data/engine/core-rules.yaml` defines every rule the Phase 1 CLI emits (domain engine,
`last_verified: 2026-12-15`, `E` refs to `docs/research/*.md`, plus `P` sources for HTML-LANG (WCAG 2.2
SC 3.1.1) and HTML-PARSE (WHATWG doctype and quirks mode)). Invalid core rules make every command that
needs them exit 2.
