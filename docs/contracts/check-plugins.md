# Contract: check plugins and the runner

Code: `packages/cli/src/checks/` (`registry.js`, `runner.js`, `index.js`, `browser-provider.js`,
`core/*.js`). Typedefs: `packages/cli/src/types.js`.

## Plugin interface

```js
/** @typedef {Object} CheckPlugin
 * @property {string} id            area.name, unique, e.g. "core.html-basics", "compliance.identity"
 * @property {string} title
 * @property {string[]} tags        used by --only, e.g. ["core","html"]
 * @property {Array<'dist'|'site'|'intake'>} inputs   required inputs; a missing one skips the plugin
 * @property {string[]} rules       every rule id it may report; each must exist in data with check === id
 * @property {Array<'check'|'intake-validate'|'content-validate'>} [commands]   default ['check'] (C12)
 * @property {boolean} [needsBrowser=false]
 * @property {boolean} [releaseOnly=false]   runs only with --release
 * @property {Record<string, (z) => ZodType>} [paramsSchemas]   per rule id; validates rule.params at load
 * @property {(ctx: CheckContext) => (void|Promise<void>)} run
 */
```

`CheckContext` (frozen):

| Key | Value |
|---|---|
| `options` | `{ release, only, now, command }` |
| `dist` | `{ root, pages: Page[], files: DistFile[] }` or null. `Page = { file, urlPath, size, html, utf8, tree(), parseErrors() }` (parse5 tree with source locations, memoised). `DistFile = { file, ext, size, readText(), readBytes({ maxBytes }) }` for every regular file (C3). `readText()` is for text files (UTF-8) and has the loader's guarantees too: it throws an engine error naming the file when the file is no longer a regular file inside the dist root (for example a symbolic link swapped in after loading) or is larger than 5 MB (J2-13); binary files (images, fonts) are read with `readBytes()`, which returns a Buffer with the loader's guarantees (a regular file, never a symbolic link, real path inside the dist root) and throws an engine error naming the file when it is larger than `maxBytes` (default 50 MB) |
| `site` | `SiteModel` or null: `{ root, config, entries: Map<collection, Entry[]>, intake, intakeDoc, brief, briefDoc, suppressionsFile, issues }`; `Entry = { id, collection, file, abs, raw, data, valid, body, bodyStartLine, locate(path) }` |
| `intake` | `{ file, data, raw, locate(path) }` (intake-validate plugins; `locate` gives `{ line, column }` of a path in the intake, Step 3.3) or null |
| `rules` | rule registry: `get(id)`, `has(id)`, `all()`, `appliesTo(rule, { segment, states })` (honours `segments`, `states` and `exclude_states`) |
| `data` | the DataSet, deep-frozen (C2): `{ files: [{ path, root, meta, body }], byId(metaId), byKind(kind), rules, issues }`. Plugins read data only through it; any mutation throws |
| `engine` | `{ root, version, dataVersions, stale: { days, oldest, stale, items, oldestItem } }`, the engine-wide (unscoped) summary; `oldest` is the earliest date over every compliance file's `meta.last_verified` and each of its rules' effective `last_verified` (J3-3). `core.site-gates` computes `RELEASE-DATA-STALE` from a site-scoped summary instead (`engineStale(data, { now, applies })`, Step 6.2; data-files contract, Staleness) |
| `scope` | the run's `applies_to` scope, frozen: `{ segment?, states? }` from the loaded site's `site.yaml` (`segment`, `identity.license_states`), else from the intake in `intake validate`; empty with neither (or when `site.yaml` did not validate) |
| `applies(ruleId)` | whether the rule applies to `scope` (`rules.appliesTo`); a plugin calls it before reporting a scoped rule |
| `browser` | a browser handle for `needsBrowser` plugins when one is available (Phase 3) |
| `report(ruleId, { message, location?, fix?, evidence?, key? })` | records a finding built from the rule's metadata; severity always comes from the rule (K6) |

`location.root` defaults to `dist` for plugins with a `dist` input, else `site`. A plugin that can report
one rule more than once for the same (file, page, selector, field) passes a deterministic `key` (C23), so
ids differ and stay stable across runs. The key must not contain a line or column, or the id changes when
a line is added above: `core.html-basics` keys HTML-PARSE-ERROR by the parse5 code plus the ordinal of that
code on the page, and body TODOs are keyed by a hash of the trimmed line text plus its ordinal among
identical lines (J1-21).

Findings cap (J2-11, J3-1): `report()` keeps at most 100 findings of one rule per bucket, the bucket
being (rule, `location.root`, `location.file`, `location.page`), each `null` when absent: per rule per
file and page. Further reports into that bucket are not built; instead the report holds one overflow
finding of the same rule (so the same severity) with a fixed key (a stable id), located at the bucket
only (`root`, `file`, `page`; `line`, `column`, `field`, `selector`, `excerpt` null), whose message says
how many more were left out (`evidence: { left_out, limit }`). The cap is applied when the finding is
reported, so before suppressions and acknowledgments: a `file` or `page` target (or acknowledgment glob)
matches an overflow exactly when it matches every member of its bucket; a `selector` target never matches
an overflow, which stays open (fail closed; use a `file` or `page` target); and a suppression or
acknowledgment aimed only at a dropped finding matches nothing and gives `SUPPRESSION-UNUSED` (or
`ACK-UNUSED`). The site finding sink (content, intake and brief findings) and the data loader apply the
same cap. The report caps (1 000 findings per rule, 10 000 in total, then one `REPORT-TRUNCATED`
finding) act later, in `buildReport`, after suppressions and acknowledgments, and never change `summary`
or the exit code (see `findings-and-reports.md`).

## Registration

`checks/index.js` exports `defaultPlugins = [htmlBasics, siteGates, ...compliance]`: the core plugins, then
the compliance plugins (Phase 2) from `checks/compliance/index.js`, which exports an array. A later phase
adds one import and one spread per area:

```js
import compliance from './compliance/index.js';   // exports an array
export const defaultPlugins = Object.freeze([htmlBasics, siteGates, ...compliance]);
```

`CheckRegistry.register(plugin)` rejects (EngineError, exit 2): a bad or duplicate id (`engine.*` is
reserved), a missing `run`, unknown `inputs` or `commands`, an empty `rules` list, a rule missing from
the data, a rule whose `check` is not this plugin, `paramsSchemas` keys outside `rules`, and rule
`params` that fail their schema. `runChecks(opts, { plugins, getBrowser })` and `main(argv, { plugins,
getBrowser })` accept injected plugins and browser providers for tests.

## Runner (`check`)

1. Load all engine data (`data/**`); invalid data is exit 2. Compute staleness.
2. Load dist: `DIST-EMPTY` (blocker) without `.html` files; `DIST-SKIPPED-FILE` (warn) for symbolic links
   (never followed) and text files over 5 MB. Binary assets are listed, never skipped.
3. With `--site`: load the site (content, `intake.yaml`, `brief.yaml`); content, intake and brief
   problems become findings of the run. Load `suppressions.yaml` (file-level problems: exit 2).
4. Select plugins: `commands` includes `check`; `--only` (ids or tags; matching nothing is exit 2);
   `releaseOnly` plugins only with `--release`. `--only` together with `--release` is a usage error
   (exit 2): a release run always runs every plugin.
5. For each plugin, in order: a missing input → status `skipped` with a reason plus one `CHECK-SKIPPED`
   (info); `needsBrowser` with `--no-browser` → skipped plus `BROWSER-SKIPPED` (blocker); `needsBrowser`
   without a runtime → skipped plus `BROWSER-UNAVAILABLE` (blocker) and an `errors[]` entry (exit 2);
   otherwise run. A thrown error or a report of an undeclared rule → status `crashed`, `CHECK-CRASHED`
   (blocker) and an `errors[]` entry (exit 2).
6. Apply acknowledgments, then suppressions (`docs/contracts/suppressions-and-acks.md`).
7. Build the report; with `--site`, `rules_to_confirm` comes from the rule data (Phase 2 Step 6.1): every
   `unverified`/`secondary`, checklist-only and later-phase rule that applies to the site, whether or not
   its plugin ran; without `--site`, the in-scope `unverified`/`secondary` rules of plugins that ran. Each
   entry has a `reason` (`checklist-only`, `checked from Phase N`, `unverified`, `secondary`).

## Plugins in validate commands (C12)

`intake validate` and `content validate` run, through `runValidatePlugins`, every registered plugin whose
`commands` include `intake-validate` or `content-validate` and whose inputs are satisfied (`intake` is the
validated intake; `site` is the loaded site model). No suppressions apply there. From Phase 2 Step 3.3
acknowledgments do: `intake validate` applies the intake's `acknowledgments` to confirm findings (with
`ACK-UNUSED`, as `check`), and `content validate` applies `site.yaml` `compliance.acknowledged` (without
`ACK-UNUSED`, since only `check` sees every finding); see `docs/contracts/suppressions-and-acks.md`.
Engine data is loaded only when such a plugin is registered: Phase 1 shipped none; from Phase 2 Step 3.2
`compliance.team-name` is registered for both commands, so they always load engine data. Phase 2 uses this
for intake compliance checks (team names, state support).

## Core plugins (Phase 1)

- `core.html-basics` (inputs `dist`; tags core, html, seo, a11y): per page `HTML-PARSE` (not UTF-8,
  empty, or quirks/limited-quirks mode), `HTML-PARSE-ERROR` (other parse5 errors; doctype errors are not
  repeated for a quirks page), `HTML-LANG`, `HTML-ONE-H1`.
- `core.site-gates` (inputs `site`; tags core, release): `CONTENT-TODO` and `BRIEF-UNAPPROVED-CHECK`
  always; with `--release` also `FIXTURE-CONTENT`, `BRIEF-NOT-HUMAN-APPROVED`, `RELEASE-DATA-STALE`.

## Compliance plugins (Phase 2)

Code: `packages/cli/src/checks/compliance/` (one file per area; `markup.js` holds shared helpers, not a
plugin; `index.js` exports the array registered in `checks/index.js`). Rule data: `data/compliance/**`.

- `compliance.team-name` (`team-name.js`; inputs none, commands `intake-validate`, `content-validate`,
  `check`; tags compliance, team-name; rules `CA-TEAM-NAME`, `FL-TEAM-NAME`, `NY-TEAM-NAME`,
  `TX-TEAM-NAME`, `WA-TEAM-NAME`, one per state profile in `data/compliance/states/`, each scoped with
  `applies_to.states`). It reads `team.name` and every person's surname from the intake (`intake validate`)
  or `identity.team.name` and the team members' surnames (`identity.team.members`, else every person)
  from the site (`content validate`, `check --site`), and reports, for each license state whose rule
  applies (`ctx.applies`), the problems the rule's `params` find: `banned` terms present, none of
  `required_any` present (or, with `required_at_end`, not the last word), no team member's surname
  (`surname_required`); `allowed` only names terms the rule permits. Terms match whole words
  case-insensitively, ignoring punctuation (`Corp.`, `Real Estate`), and a plural "s" also matches
  (`associate` catches "Associates"). The finding is at `/team/name` (root `input`) or
  `/identity/team/name` in `content/site/site.yaml` (root `site`), with `evidence: { state, name,
  problems: [{ code, term? }] }`. No team, a TODO team name, a site.yaml that did not validate or `check`
  without `--site` (no input to read; the plugin has no required input so it can run in all three
  commands, and its status is then `ran` with no findings) reports nothing. `checkTeamName({ state, name,
  surnames, rules })` returns the same verdict without a run (`ok` true, false, or null when the state
  has no team-name rule), for the Step 6.5 lookup tool.
- `compliance.state-support` (`state-support.js`; inputs none, commands `intake-validate`, `check`; tags
  compliance, state-support; rules `INTAKE-STATE-UNSUPPORTED` and `INTAKE-SEGMENT-UNSUPPORTED` (confirm)
  and `STATE-MANUAL-REVIEW` (warn), engine rules in `data/engine/core-rules.yaml`, A11). It reads the
  license states and segment of the intake (`intake validate`; `/license_states/<n>`, `/segment`, root
  `input`) or of `site.yaml` (`check --site`; `/identity/license_states/<n>`, `/segment`, root `site`).
  A state is supported when a loaded `state-profile` file has that `state.code` and `supported: true`
  (CA, TX, FL, NY, WA); for every other state it reports `INTAKE-STATE-UNSUPPORTED` (`evidence: { state,
  supported_states }`) and `STATE-MANUAL-REVIEW`, whose message quotes the `operator_warning` of the
  `_unsupported` profile (`evidence: { state, profile }`). The warn is reported on every run for such a
  state, also once the confirm is acknowledged (plugins run before acknowledgments are applied). A
  segment in `UNSUPPORTED_SEGMENTS` (`property_manager`, `investor`, `mortgage`, `appraiser_inspector`;
  roadmap §4) gives `INTAKE-SEGMENT-UNSUPPORTED` (`evidence: { segment, unsupported_segments }`).
  `content validate` does not run it; `check` without `--site` reports nothing. `stateSupport(data)` and
  `isStateSupported(state, data)` give the same answer without a run.
- `compliance.identity` (`identity.js`; inputs `dist` and `site`, so it runs only in `check --site`; tags
  compliance, identity; rules `CA-IDENTITY`, `TX-IDENTITY`, `FL-IDENTITY`, `NY-IDENTITY`, `WA-IDENTITY`,
  `CA-LICENSE-NUMBER`, `CA-TEAM-LICENSE`, blockers in `data/compliance/states/*.yaml`, each scoped with
  `applies_to.states` and `applies_to.pages`, and `FL-IDENTITY-UNMARKED`, the confirm twin of `FL-IDENTITY`).
  Expected values come from site content: the brokerage's
  `licensed_name` and `assumed_names`, its `phone` and `address.street`, the team name and members, and
  each person's `full_name` and `licenses` (TODO values are left out). A page's identity parts are found as
  `compliance-markup.md` § Identity line says: on a page with any `data-re-identity` mark only marked parts
  count, and a marked part counts only when its text names an expected value (names and street: case and
  white space ignored; `broker-phone`: the same ten digits; any non-empty text when site content gives no
  value); on an unmarked page the heuristic looks for the expected values, the phone also in its usual
  spellings (`(409) 555-0100`, `409-555-0100`, `409.555.0100`, `+1 ...`). Presence rules (`<CODE>-IDENTITY`)
  carry `params.placement` and `params.elements` (`brokerage`; `licensee`, a licensed person's full name;
  `licensee-or-team`; `broker-contact`, the brokerage's phone or street address): `every-page` reports
  each page whose kind the rule covers and that lacks an element (one finding per page, `evidence: { state,
  placement, page_kind, missing, marked }`); `home` does the same for pages of kind `home`, and one finding
  at the dist root when the site has no homepage; `contact-points` judges each contact point (`contactPoints`)
  by its scope (Stage 7 Step 7.6; `compliance-markup.md` § Identity line, "Next to each contact point"): inside a
  contact area (`markScope(cp.element, 'contact-area')`: a `data-re-contact-area` or identity-line element) each
  required element must lie in that area, else the rule (`evidence.reading: 'marked'`); outside every contact
  area each element is a missing requirement judged by `scopeVerdict` over the contact point's run (`sameRun`) and
  the page: the rule when the page lacks it, `FL-IDENTITY-UNMARKED` (the rule's twin; a rule with no twin reports
  itself) when it is only elsewhere on the page (`evidence.reading: 'unmarked'`, with `narrow` and `wide`
  `{ missing }`). One finding per contact point, located at it with a key of its kind, value and ordinal;
  `evidence.missing` lists what the area (marked) or the run (unmarked) lacks. `CA-LICENSE-NUMBER`: on
  every page that names a person licensed in the rule's state (full name in the visible text or a marked
  `licensee` part, whether or not the page marks identity: fail closed), that person's license number must
  appear (marked pages: a marked `license-number` part; unmarked pages: a run of digits in the visible text;
  equal to the number in their people file, or of `params.digits` length when it is unknown), keyed by the
  person; and every such license number in the people files must have `params.digits` digits (finding at
  `/licenses/<n>/number` of the people file, root `site`). `CA-TEAM-LICENSE`: a page showing the team name
  (visible text or a marked `team` part) must name at least `params.min_members` team member licensed in
  the state (the number is `CA-LICENSE-NUMBER`'s, so one missing number gives one finding), and a team
  with no member holding a license number in the state is reported at `/identity/team/members` of
  `site.yaml`. A `site.yaml` that did not validate, or a run whose site has no license state, reports
  nothing. `identityFacts(site)`, `pageIdentity(page, facts)` and `identityRequirements(states, rules)` (the
  identity rules for a set of states, for the Step 6.5 lookup tool) are exported. Size and prominence
  (TX broker-name ratio, FL team-name size, CA license-number size, CA broker prominence) are later-phase
  rules of `browser.prominence`.
- `compliance.required-links` (`required-links.js`; inputs `dist` and `site`, so it runs only in `check
  --site`; tags compliance, required-links; rules `TX-IABS-LINK`, `TX-CPN-LINK`, `NY-HOUSING-NOTICE`,
  `NY-BROKER-SITE-LINK`, blockers in `data/compliance/states/{TX,NY}.yaml`). Candidates on a page are the
  rule's `data-re-required-link` marks, else the visible links the params pick out (`labels`: an exact
  label, case and white space ignored; `label_contains`: a label containing the text; `target:
  brokerage-website`: a link to that host); `compliance-markup.md` § Required links gives the keys and when
  a target opens. A candidate fails with `problems` from `label` (a marked link without an accepted label),
  `target-missing`, `target-scheme`, `target-broken` and `target-not-brokerage-website`; `inline: true` lets
  a marked element without a link count as the notice shown. `placement: home` (the TREC links, the broker
  link): the homepage (page kind `home`) needs a candidate with no problem, else each failing candidate is
  reported at its element (key page and ordinal) or, with none, one `missing` finding at the page; no
  homepage gives one finding at the dist root. `placement: site` (the NY notice): one good candidate on any
  page the rule covers is enough, else each failing candidate is reported, or one `missing` finding at the
  dist root. Marked candidates with a problem are always reported. `evidence: { state, placement, labels,
  page_kind, href, label, source, problems }`. `NY-BROKER-SITE-LINK` applies only when site.yaml has
  `identity.brokerage.website`. `targetProblem(href, urlPath, files)`, `hostOf(url)` and
  `requiredLinkRequirements(states, rules)` (for the Step 6.5 lookup tool) are exported. Label sizes
  (`TX-IABS-LINK-SIZE`, `TX-CPN-LINK-SIZE`) and the NY notice above the fold
  (`NY-HOUSING-NOTICE-PLACEMENT`) are later-phase rules of `browser.prominence`.
- `compliance.license-labels` (`license-labels.js`; inputs `dist` and `site`; tags compliance,
  license-labels; rules `TX-LICENSE-TITLE`, `NY-LICENSE-TYPE`, blockers, and their confirm twins
  `TX-LICENSE-TITLE-UNMARKED`, `NY-LICENSE-TYPE-UNMARKED`). For each person licensed in the
  rule's state (people files' `licenses[].state` and `type`), the `params.prohibited` entries that concern
  them (no `license_types`, or one of their types) are matched (`labelMatches`: `word`, whole words
  anywhere, case ignored, plural "s" too; `whole`, a segment of the text split on `,` `;` `|` `/` `·` and
  brackets equal to the label) against their `role_title` (finding at `/role_title` of the people file,
  root `site`), against the words of `site_url`'s host with `check_site_url` when every such person is of a
  covered type (finding at `/site_url`), and on every page the rule covers as `compliance-markup.md` § Required
  links, last paragraph, says (Stage 7 Step 7.8, D-020): a label in a marked `licensee` part beyond the name or in
  a `license-type` or `title` part the person owns (`evidence.reading: 'marked'`, located at the part), or forming
  the whole first segment after the person's name (`firstSegment(rest)`; `evidence.reading: 'unmarked'`, located
  at the page), is the rule; any other on a page naming the person (whole-word full name, `phrasePattern`), in the
  page's visible text outside the brokerage and team names and every marked identity part with an owner, is the
  twin (`evidence.reading: 'unmarked'`, located at the page): `scopeVerdict` with lenient = the marked parts and
  the first segment, strict = lenient or the page. One page finding per page, person and label, keyed
  `<page>|<person>|<label>`, `evidence: { state, person, license_types, label, match, found, source, reading }`
  (`source` `markup` with `part`, or `text`; text findings add `narrow` and `wide` `{ found }`; the `role_title`
  and `site_url` findings carry `source` `content` or `site_url` and no `reading`). The title window is removed.
  TX: a `sales_agent` is not called broker, owner, president or CEO; NY: "sales associate" and "licensed sales
  agent" for anyone, plain "broker" for an associate broker (`associate_real_estate_broker`,
  `associate_broker`). Whether a NY label states the right type is the
  checklist-only `NY-LICENSE-TYPE-WORDING`. `labelMatches(entry, text)` and `firstSegment(rest)` are pure;
  `licenseLabelRequirements(states, rules)` is exported for the Step 6.5 lookup tool.
- `compliance.fair-housing` (`fair-housing.js`; inputs none, commands `check` and `content-validate`; tags
  compliance, fair-housing; rules `FH-FAMILIAL-STATUS`, `FH-OCCUPANTS`, `FH-RELIGION`,
  `FH-RACE-NATIONAL-ORIGIN`, `FH-DISABILITY`, `FH-SEX-ORIENTATION-GENDER`, `FH-EXCLUSIVITY`,
  `FH-SAFETY-CODE-WORDS`, `FH-SOURCE-OF-INCOME`, `FH-DEMOGRAPHICS-RATINGS`, all `confirm`: it flags, it never
  rejects (plan A5)). It reads the term list `fair-housing-terms` (kind `term-list`, `data-files.md`); each rule's
  `params.category` names its category, and a rule naming a category the list lacks crashes the plugin
  (`CHECK-CRASHED`). A term matches as whole words, case and accents ignored, spaces and hyphens
  interchangeable; a match inside one of its category's guards ("family room", "walk-in closet", "near the
  park") is dropped, and a shorter term inside a longer match of the same category is one flag. `check` (with
  or without `--site`) lints each built page's visible text (`compliance-markup.md`) when its page kind is in
  the rule's `applies_to.pages` (every kind but `legal`, where nondiscrimination notices list the protected
  classes): one finding per page, rule and term, located at the page with an excerpt of the first line, keyed
  by category and term. `content validate` lints every content entry's string values (not TODO values, not
  one-token addresses, paths or e-mails, not site.yaml's `compliance` record; finding at the field, root
  `site`) and each Markdown body (finding at the first line of the term in the body). The message names the
  phrase and the category's reason; `evidence: { category, label, reason, alternatives, term, phrase,
  occurrences }` (plus `page_kind` in `check`). `check --site` applies `site.yaml` acknowledgments, and
  `content validate` applies them too (Step 3.3), so an acknowledged flag stops failing both. Content files
  are linted by `content validate`, built pages by `check`. `lintFairHousing(text, data, { categories? })` is
  the pure matcher (a term-list body, a categories array or a DataSet), for the Step 6.5 lookup tool.
- `compliance.realtor` (`realtor.js`; inputs `dist` and `site`, so it runs only in `check --site`; tags
  compliance, realtor; rules `REALTOR-CASE`, `REALTOR-ADJACENT`, `REALTOR-DESCRIPTOR` (confirm: copy flags, plan
  A5), `REALTOR-FOOTNOTE`, `REALTOR-BLOCK-R`, `REALTOR-NON-MEMBER`, `NAR-12-5`, `NAR-12-9` (blockers), in
  `data/compliance/realtor-marks.yaml` and `nar-code.yaml`). It reads `site.yaml` `is_realtor_member`; a
  `site.yaml` that did not validate reports nothing. A **use** of the term is a whole-word "realtor" or
  "realtors" in any case in a page's visible text, except inside a domain, e-mail address or URL
  ("realtor.com", "maren@realtor-okafor.test"), at the end of an association's or board's name ("National
  Association of REALTORS®"), or in a Block R image's `alt` text. **Members:** on each line, the term must be
  in capital letters followed by `params.symbol` (`REALTOR-CASE`, `evidence.problem` `case` or `symbol`); the
  text before it must end with a member's or the brokerage's name (people's `full_name` and `display_name`,
  the brokerage's licensed and assumed names; case ignored) and one of `params.separators`
  (`REALTOR-ADJACENT`, problem `no-name`, or `no-punctuation` for "Maren Okafor REALTOR®", a name with no
  punctuation ending within `SCAN_BACK_WORDS` = 12 words of the term, so a line lints in linear time); and no word may
  sit between the punctuation and the term other than an article or conjunction from
  `params.not_descriptors` (`REALTOR-DESCRIPTOR`, `evidence.descriptor`: the word before the term plus the
  capitalised words before it, at most three: "Top Chicago"). Lines of the definition footnote are exempt
  from adjacency and descriptors. Each page with a use outside the footnote needs the definition
  (`params.definition`, compared with case and ® ignored) on a line after the first use (`REALTOR-FOOTNOTE`,
  problem `missing` or `above-first-use`; a page with a `data-re-realtor-footnote` mark counts only marked
  footnotes). Each Block R image (`blockRImages`, `compliance-markup.md`) must load a file of the built site
  that is byte-for-byte one of the regular files in `<site>/<params.official_upload_dir>` (no symbolic links,
  real path inside the site, at most 5 MB): `REALTOR-BLOCK-R` with problem `remote`, `no-file`,
  `no-official-upload` or `not-official`. `NAR-12-5`: every page shows the firm name (`pageIdentity` brokerage
  parts, as `compliance.identity` finds them; one finding per page). `NAR-12-9`: at least one page shows the
  firm name and every `identity.license_states` state (code or name; `pageLicenseStates`: marked
  `license-states` parts on a page that marks identity, else the clause after one of
  `params.license_states_phrases` up to `.`, `;` or `|`); otherwise one finding at the dist root with
  `evidence: { license_states, closest_page, missing }`. **Non-members:** every use of the term (one finding
  per page and spelling, `evidence.mark: term`) and every Block R image (`evidence.mark: block-r`) is
  `REALTOR-NON-MEMBER`. Findings are located at the page with an excerpt (Block R: the image's position).
  `lintRealtorLine(line, { names, symbol, separators, notDescriptors })`, `termOccurrences(line)`,
  `statesNamed(text, codes)`, `pageLicenseStates(page, codes, phrases)`, `blockRImages(page)` and
  `officialUploads(siteRoot, dir)` are exported. Block R size and isolation (`REALTOR-BLOCK-R-SIZE`) are a
  later-phase rule of `browser.prominence`; the 12-11 privacy statement (`NAR-12-11`) of `compliance.legal-pages`.
- `compliance.free-claims` (`free-claims.js`, Step 4.3; no required input, command `check`; tags compliance,
  nar; rule `NAR-12-1` in `data/compliance/nar-code.yaml`, confirm: a copy linter flags, plan A5). It lints
  the visible text of every built page whose kind the rule covers, on every site (members and non-members:
  the NAR settlement makes "free to buyers" copy a problem for any brokerage, niche §4.7) and without
  `--site`. A claim is a match of one of `params.phrases` ("free", "no cost to you", "seller pays" ...;
  whole words, case and accents folded, a space or hyphen matching any run of them, as `phrasePattern`) not
  inside one of `params.guards` ("toll-free", "feel free", "carefree", "free of", "freeway" ...); a shorter
  phrase inside a longer match is one claim ("no cost to you", "free of charge"). One finding per page and
  phrase, located at the page with an excerpt of the first line, keyed by the phrase; `evidence: { term,
  phrase, occurrences, page_kind }`. `lintFreeClaims(text, params)` is the pure matcher.
- `compliance.reg-z` (`reg-z.js`, Step 4.3; no required input, command `check`; tags compliance, reg-z; rules
  `REGZ-TRIGGER`, blocker, `REGZ-TERM-MENTION`, confirm, and `REGZ-RATE-NO-APR`, confirm, in
  `data/compliance/reg-z-triggers.yaml`; the first two read the params of `REGZ-TRIGGER`, the third has its own
  `rate_statements` and `rate_exclusions` and reads the APR and rate-change templates of `REGZ-TRIGGER`; and
  `REGZ-TRIGGER-UNMARKED`, the confirm twin of `REGZ-TRIGGER`). It reads each page's runs of visible text
  (`textRuns(page)`: text inside one block with no block between, image `alt` text included, hidden elements
  skipped). A run matches trigger templates (`lintRegZ(text, params)`, the pure matcher: `params.triggers`
  `down_payment`, `term`, `payment`, `finance_charge`; `templatePattern`: `#` a number, `#%` a percentage, `$#` a
  dollar amount) and rate templates (`lintRate(text, params)` over the `REGZ-RATE-NO-APR` params: a
  `rate_statements` template, "Rates from 6.25%", "6.25% interest rate", "financing at 5.99%", "rate fixed at
  6.5%"; "fixed" is tied to "rate" or a term and bare "#% fixed", "fixed at #%" and "#% financing" are not
  templates, so fee, commission and escalation copy does not match; less a match whose whole word directly before
  it, as written or with a trailing "s" or "es" removed, is in `rate_exclusions` ("cap rates from 5.5%", "property
  taxes"), with only white space or hyphens (`-`, U+2010, U+2011) between, never other punctuation, so "No lender
  fees. Rates from 6.25%." is a rate; overlapping matches count once). Scope comes only from `data-re-ad` marks
  (Stage 7 Step 7.4; `compliance-markup.md` § Adjacency and block scope, Reg Z scope): runs with a trigger or
  rate are grouped by their innermost visible mark (`markScope(run.block, 'ad')`), and a run in no mark is its own
  unit. A **marked** ad's visible text must state the down payment (a `down_payment` template), the terms of
  repayment (a `term` and a `payment` template), the APR (`params.disclosures.apr`, "6.875% APR", "annual
  percentage rate of ...") and whether it may increase (`params.disclosures.rate_change`); one finding per mark
  with a missing disclosure: `REGZ-TERM-MENTION` when every trigger in the mark is a `term` (no down payment,
  payment or finance charge; e.g. "the 30-year fixed averaged 6.5% this month", which the broker of record can
  acknowledge as market commentary), else `REGZ-TRIGGER`; a mark with a rate, no trigger term and no APR gives
  `REGZ-RATE-NO-APR` (12 CFR §1026.24(c)); `evidence.scope` is the mark's tag name and `evidence.reading`
  `marked`. An **unmarked** run with triggers passes when the run states every disclosure; a term-only run gives
  `REGZ-TERM-MENTION`; otherwise `scopeVerdict` (a missing requirement: strict = missing from the run, lenient =
  missing from the page's visible text, `pageText`, linted once per page) gives `REGZ-TRIGGER` when the page also
  lacks a disclosure the run lacks, else `REGZ-TRIGGER-UNMARKED`. An unmarked run with a rate, no trigger term and
  no APR in it gives `REGZ-RATE-NO-APR` with `apr_on_page`. Unmarked findings carry `scope: null`,
  `evidence.reading: 'unmarked'` and `narrow` and `wide` `{ missing }`. Findings are located at the mark's (or the
  run's block's) start tag with an excerpt of the first phrase's run, keyed by the folded first phrase and its
  ordinal; `evidence: { triggers: [{ kind, phrase }], missing, scope, reading, page_kind }` (`missing` from
  `down_payment`, `repayment_terms`, `apr`, `rate_change`, read in the mark or the run) or, for
  `REGZ-RATE-NO-APR`, `{ rates: [phrase], missing, scope, reading, page_kind }` (`missing` is `apr`, plus
  `rate_change` when no rate-change template is there). At most one Reg Z finding per mark or run: a trigger
  term's finding already lists `apr` when it is missing.
- `compliance.eho` (`eho.js`, Step 4.4; no required input, command `check`; tags compliance, eho; rule
  `EHO-STATEMENT` in `data/compliance/federal.yaml`, warn). Every built page whose kind the rule covers
  shows the Equal Housing Opportunity statement: a visible `data-re-eho` element holding one of
  `params.statements` or a logo (`<img>`, `<svg>` or image input), or the statement anywhere in the page's
  visible text (logo `alt` text included). One warn per page without it, located at the page (at the first
  `data-re-eho` element when the page has one); `evidence: { page_kind, marked }`. `hasEhoStatement(text,
  params)` and `ehoStatement(page, params)` are exported.
- `compliance.consent` (`consent.js`, Step 4.4; no required input, command `check`; tags compliance,
  consent; rules `CONSENT-SMS-DISCLOSURE`, `CONSENT-SMS-SEPARATE`, `CONSENT-SMS-UNCHECKED` in
  `data/compliance/consent.yaml`, blockers, and `CONSENT-SMS-DISCLOSURE-UNMARKED`, the confirm twin of
  `CONSENT-SMS-DISCLOSURE`). It reads every visible `<form>` that collects a phone number (`phoneForms(page)`) and
  its consent controls (`consentControls(form, params, index)`; markup contract § Consent, EHO and REALTOR® marks).
  `CONSENT-SMS-SEPARATE` and `CONSENT-SMS-UNCHECKED`: per form and rule, one finding listing its problems, located
  at the form's start tag, keyed `form<n>` (the form's place among the page's phone forms); `evidence: { problems,
  form_index, phone_fields, page_kind }`. The disclosure (Stage 7 Step 7.7; markup contract § SMS consent): per SMS
  box, `disclosureReadings(box, form, index, page)` gives the form's `data-re-consent-disclosure` elements (marked),
  else the narrow reading (the box's run, its label elements and `aria-describedby` targets) and the wide one (the
  page); `disclosureVerdict(readings, params, ctx)` gives `CONSENT-SMS-DISCLOSURE` for a part missing from the
  marks or from the page, `CONSENT-SMS-DISCLOSURE-UNMARKED` for a part missing only from the narrow reading
  (`scopeVerdict`, a missing requirement). One finding per box, located at the form, keyed `form<n>` (`form<n>-box<k>`
  from the second box on); `evidence: { problems, reading, narrow?, wide?, form_index, phone_fields,
  page_kind, box_index, business_checked }` (`problems` from the marks, else the narrow reading; `narrow` and
  `wide` `{ missing }` when unmarked). Problems:
  `CONSENT-SMS-SEPARATE`: `no-sms-box`, `sms-box-accepts-terms`, `terms-box-asks-for-texts`,
  `sms-control-not-checkbox`; `CONSENT-SMS-UNCHECKED`: `pre-checked`, `required`; `CONSENT-SMS-DISCLOSURE`:
  `business-not-named` (with `--site` only: the disclosure names none of the brokerage names, the team, a
  person's name or the site's display name), `condition-of-purchase`, `privacy-link`, `sms-terms-link` (a
  link counts when its text contains one of the labels and its target opens, as `targetProblem` in
  `required-links.js`; `disclosureProblems(disclosure, params, ctx)` is the pure checker). Scripts are not run.
- `compliance.idx` (`idx.js`, Step 5.1; no required input, command `check`; tags compliance, idx; rules
  `IDX-DISCLAIMER`, `IDX-MLS-ICON`, `IDX-LISTING-FIRM`, `IDX-COPYRIGHT`, `IDX-NO-CONFIDENTIAL` in
  `data/compliance/mls/_strict-default.yaml` and `IDX-NO-COMPENSATION` in `data/compliance/federal.yaml`, all
  blockers). The rules are defined once (decision D-011) and read from the registry; the values come from the
  site's MLS profile (`site.mls.profile`, absent or unknown means `strict-default`) with the strict default's
  value for each value the profile leaves null (`mlsProfileValues(data, id)`), so severity is the same under
  every profile. Without `--site` the strict default applies and only marked blocks are read. It reads every IDX
  block (`idxBlocks(page, { idxVendor })`: `data-re-idx="block"` elements, else the page body on a page with
  IDX parts, or on a `listings-index` or `listing` page of an `idx_vendor` site) as the markup contract
  § IDX blocks says. One finding per block and rule, located at the block's start tag (at the page for a page
  read as a block), keyed `block<n>` (the block's place on the page); `evidence` holds the rule's problem
  (`marked`, `profile_text`, `profile_icon`, `listings`, `missing`, `missing_listing_ids`, `fields`, `labels`)
  plus `profile`, `profile_requested`, `block` (`markup`, `parts` or `page`), `block_index` and `page_kind`.
  `blockProblems(block, values, params)` is the pure checker.
- `compliance.listings` (`listings.js`, Step 5.2; inputs `dist` and `site`, command `check`; tags compliance,
  listings; rules `NAR-12-7`, `LISTING-SOLD-ROLE`, `LISTING-STATUS-LABEL` (blockers) and
  `LISTING-MLS-PHOTO-RIGHTS` (info, unverified) in `data/compliance/nar-code.yaml`, and the confirm twins
  `NAR-12-7-UNMARKED`, `LISTING-SOLD-ROLE-UNMARKED`, `LISTING-STATUS-LABEL-UNMARKED`; every site, member or not).
  It reads the site's valid listings (`siteListings(site)`: `status`, `client_role`, `prior_firm_name`,
  `photo_rights`, image `rights`, street address) and every page's listing blocks (`listingBlocks(page,
  listings)`, markup contract § Listing blocks and sold claims; Stage 7 Step 7.5): marked cards (`block:
  'markup'`, the card's text plus its `data-re-listing-group` text) give the rules as `listingProblems` finds them
  (`evidence.reading: 'marked'`), and a card outside every group also `NAR-12-7-UNMARKED` when only the page text
  outside the other cards holds a sold word beside its active or pending listing; unmarked units (`block: 'run'`,
  a run naming a content listing's address) give, per rule, `scopeVerdict` over `readingFacts` of the run and of
  the page (`unmarkedProblems(d, narrow, wide)`): the rule or its twin, `evidence.reading: 'unmarked'` with
  `narrow` and `wide` (`found` sold words or labels, `missing` requirements). Per unit and rule, one finding located at the card's or the run's
  block's start tag, keyed `<listing id>#<n>` (the unit's place among that listing's units on the page);
  `evidence: { problem, listing, block, reading, page_kind, ... }` with
  problems `not-in-content`, `status-not-closed`, `prior-firm-not-named` (`NAR-12-7`), `no-role`, `wrong-role`
  (`LISTING-SOLD-ROLE`, with `client_role`, `roles_named`, `marked`) and `no-status-label` (`LISTING-STATUS-LABEL`,
  with `status`). `LISTING-MLS-PHOTO-RIGHTS`: one info finding per listing with `photo_rights: mls` or an image
  with `rights: mls`, located at the listing file's `/photo_rights`, keyed by the listing id, for the broker to
  confirm the MLS's terms. `listingProblems(text, listing, params, { inIdx, known, roleTexts })` is the pure checker
  of a marked card. The MLS
  profile's `sold_display_allowed` is not read: it governs IDX display of MLS sold data, not the client's own
  closed transactions.
- `compliance.altered-images` (`altered-images.js`, Step 5.3; no required input, command `check`; tags compliance,
  altered-images; rules `CA-ALTERED-IMAGE` (blocker, `states/CA.yaml`) and `ALTERED-IMAGE` (warn,
  `federal.yaml`, `exclude_states: [CA]`), and `CA-ALTERED-IMAGE-UNMARKED`, the confirm twin of
  `CA-ALTERED-IMAGE`). One rule per run: `CA-ALTERED-IMAGE` when it is in scope (a site
  licensed in California, or a run without `--site`, where every rule is in scope: fail closed), else
  `ALTERED-IMAGE`. It reads every page's altered images, labels and original links as the markup contract
  § Altered images says (`alteredImages`, `alteredLabels`, `originalLinks`; content images with `altered: true`
  only with `--site`, `contentAlteredImages(site)`). Each image needs a label (`no-label`) and an original link
  that opens (`no-original-link`) in its scope (Stage 7 Step 7.7): inside its `data-re-altered` container
  (`imageScope(image)`) the container alone counts, else the rule (`evidence.reading: 'marked'`); outside every
  container each is a missing requirement judged by `scopeVerdict` over the image's run (`sameRun`) and the page:
  the rule when the page lacks it, else `CA-ALTERED-IMAGE-UNMARKED` in California and `ALTERED-IMAGE` (keeping its
  id) elsewhere, `evidence.reading: 'unmarked'` with `narrow` and `wide` `{ missing }`. One finding per image,
  located at the image's start tag, keyed `img<n>` (its place among the page's altered images); `evidence: {
  problems, reading, narrow?, wide?, src, image (markup or content), content_file, content_field, original_url,
  labels_marked, marked_labels_without_phrase, links_marked, page_kind }` (`problems` from the container, else the
  narrow reading). `imageProblems(image, labels, links)` is the pure checker.
- `compliance.staleness` (`staleness.js`, Step 5.4; input `site`, commands `check` and `content-validate`; tags
  compliance, staleness; rules `TX-LISTING-STATUS-STALE` (warn, `states/TX.yaml`), `LISTING-STATUS-STALE` (warn,
  `nar-code.yaml`, `exclude_states: [TX]`; decision D-012) and `STAT-STALE` (warn, `nar-code.yaml`)). It reads the
  site's valid content entries (`datedItems(site)`), not the built pages. Listing rule: `TX-LISTING-STATUS-STALE`
  when it is in scope (a site licensed in Texas), else `LISTING-STATUS-STALE`; one finding per listing whose
  `status` is `active` or `pending` (`closed` and `off_market` are final) and whose `status_date` is `params.days`
  (10) or more UTC calendar days before the run's clock (`ctx.options.now`). `STAT-STALE`: one finding per claim of
  `kind: statistic` (`source.as_of`) and per market report (`data_as_of`) more than `params.days` (90) days old.
  A `TODO` date or a future date gives nothing. Findings are located at the date field (`root: site`, file, line,
  `field`), keyed `<item>|<id>`, `evidence: { item (listing, statistic or market-report), id, date, age_days,
  limit_days, status (listings) }`. `daysSince(date, now)`, `listingStale(status, age, limit)` and
  `statStale(age, limit)` are pure.

## Producers

Every rule needs a registered producer: a rule's `check` is either an engine producer (`engine.*`) or
the id of a registered plugin. `check` and the validate commands that run plugins refuse engine data
with a rule whose producer is not registered (exit 2, "run re-engine data validate"), so no rule is
silently never evaluated (J1-3). Two exceptions keep that promise (Phase 2; `data-files.md` § Producers):

- **`engine.checklist`** is the engine producer of checklist-only rules (severity `info`; only the broker
  of record can confirm them). Nothing ever reports such a rule: a plugin may declare only rules whose
  `check` is its own id, and plugin ids never start with `engine.`.
- **Later-phase producers.** A rule with `deferred: { phase, reason }` names the producer id that roadmap
  phase will register, and the cross-check accepts it only while that id is unregistered. Registering the
  producer makes the `deferred` key stale: `check` stops with exit 2 and `data validate` reports
  `DATA-UNKNOWN-REF`, so the phase that registers it removes `deferred` from its rules in the same step.
  Reserved producer ids, the same in every step:

  | Producer id | Registered by | Evaluates |
  |---|---|---|
  | `browser.prominence` | Phase 3 (browser harness) | computed-size and prominence rules: TX broker-name ratio, TX link-label sizes, FL team-name size, CA license-number size, CA broker-identity prominence, Block R size and isolation, NY "above the fold" |
  | `compliance.legal-pages` | Phase 6 (legal pages) | legal-page rules (NAR 12-11) |

`check --site` lists the checklist-only and later-phase rules that apply to the site under "Rules to
confirm" with a `reason` (`checklist-only`, `checked from Phase N`), although no plugin ran them; Phase 2
(Step 6.1) also builds "Rules to confirm" from data for the site's state independently of which plugins
ran.

## Confirm twins (`-UNMARKED`) and `evidence.reading` (Phase 2 Stage 7)

Scope comes only from the scope marks of `compliance-markup.md` § Scope marks; outside them a check judges a
claim with two fixed readings and `scopeVerdict` (D-017, D-018). Where the verdict depends on the reading, a
blocker is reported as its **confirm twin** `<ID>-UNMARKED` (D-019), never as a silent pass:

- **Declared by the base rule's producer.** A twin's `check` is the base rule's producer, which lists the twin
  in its `rules` through a separate twin map appended to them (`REGZ_TWINS`, `LISTING_TWINS`, `IDENTITY_TWINS`,
  `CONSENT_TWINS`, `ALTERED_TWINS`, `LICENSE_LABEL_TWINS`; never in the rule lists its `run` loops over) and
  reports it where `scopeVerdict` answers `unmarked`; the base rule is reported where it answers `rule`.
- **No params.** A twin carries no `params` and has no `paramsSchemas` entry; its producer reads the base rule's
  params when it judges the claim. Severity `confirm`, `confidence: primary`, `non_suppressible: true`, the base
  rule's `applies_to` and `sources`; it is acknowledged through `compliance.acknowledged` like any confirm.
- **Confirm and warn rules keep their id** (`REGZ-TERM-MENTION`, `REGZ-RATE-NO-APR`, `ALTERED-IMAGE`): they
  already allow acknowledgment, so outside the marks they are reported under their own id with
  `evidence.reading: 'unmarked'`.

The nine twins, under their producers:

| Producer | Base rule (blocker) | Twin (confirm) |
|---|---|---|
| `compliance.reg-z` | `REGZ-TRIGGER` | `REGZ-TRIGGER-UNMARKED` |
| `compliance.listings` | `NAR-12-7` | `NAR-12-7-UNMARKED` |
| `compliance.listings` | `LISTING-SOLD-ROLE` | `LISTING-SOLD-ROLE-UNMARKED` |
| `compliance.listings` | `LISTING-STATUS-LABEL` | `LISTING-STATUS-LABEL-UNMARKED` |
| `compliance.identity` | `FL-IDENTITY` | `FL-IDENTITY-UNMARKED` |
| `compliance.altered-images` | `CA-ALTERED-IMAGE` | `CA-ALTERED-IMAGE-UNMARKED` |
| `compliance.consent` | `CONSENT-SMS-DISCLOSURE` | `CONSENT-SMS-DISCLOSURE-UNMARKED` |
| `compliance.license-labels` | `TX-LICENSE-TITLE` | `TX-LICENSE-TITLE-UNMARKED` |
| `compliance.license-labels` | `NY-LICENSE-TYPE` | `NY-LICENSE-TYPE-UNMARKED` |

**`evidence.reading`.** Every finding these six producers report on a built page for a scope-dependent rule (the
nine base rules, their twins and the three confirm and warn rules above) carries `evidence.reading`: `marked`
when the claim sat inside a scope mark and the mark alone was judged, `unmarked` when it did not (findings on
content or site fields, such as a `role_title` or `site_url` label, carry none). An `unmarked` finding also
carries `evidence.narrow` and `evidence.wide`, short summaries of the rule's problem under each reading (for a
missing requirement, what is missing there, such as `{ missing: ['apr'] }`; for a forbidden neighbour, what was
found there, such as `{ found: ['sold'] }`; an empty object, or an empty `missing` list for consent and altered
images, when the problem does not hold under that reading). A TX or NY first segment is read from text, so its
blocker carries `unmarked` with the label found under both readings. Report shape is
unchanged (`report_version: 1`; `evidence` is free-form per rule).

## Severity by state and out-of-scope findings (A14, Phase 2)

A rule's severity never varies. A requirement whose severity differs by state is two rule ids: one scoped
to the stricter states with `applies_to.states`, the other to every other state with
`applies_to.exclude_states` (e.g. altered images: a blocker id with `states: [CA]` and a warning id with
`exclude_states: [CA]`). A site licensed in several states is out of scope for an `exclude_states` rule
only when every one of its license states is excluded.

The runner enforces scope. `ctx.report()` of a rule that does not apply to the run's scope (`ctx.scope`:
the loaded site's segment and license states, or the intake's in `intake validate`) is a plugin bug: the
finding is not recorded, the plugin's status is `crashed` with a `CHECK-CRASHED` finding naming the rule
and the scope, and the run exits 2. It is never dropped silently. Plugins call `ctx.applies(ruleId)` before
reporting a scoped rule. With neither a site nor an intake (or a `site.yaml` that did not validate) the
scope is empty and every rule is in scope, as in Phase 1. `applies_to.pages` is not a scope filter: a
plugin that reports a rule on a page tests `rulePagesInclude(rule, pageKind(page))` first and skips pages
the rule does not cover; page kinds and the helpers that find marked elements
(`packages/cli/src/checks/compliance/markup.js`) are in `compliance-markup.md`.

## Browser provider

`browser-provider.js` answers `{ available: false, reason }` in Phase 1. Phase 3 implements ADR-0001's
order: `RE_ENGINE_CHROMIUM`, a Playwright-managed Chromium, `@sparticuz/chromium`.
