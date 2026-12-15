# Contract: content model and site layout

Source of truth: `packages/schema/src/` (Zod). Generated JSON Schemas (input shape only, without
cross-field rules): `packages/schema/json/*.schema.json`. `schema_version` is `1`.

## Site directory layout (`SITE_LAYOUT`, `packages/schema/src/layout.js`)

```
<site>/
  intake.yaml               intake schema (docs/contracts/intake-and-brief.md)
  brief.yaml                direction brief schema (same doc)
  suppressions.yaml         optional (docs/contracts/suppressions-and-acks.md)
  content/
    site/site.yaml          collection "site": exactly one entry, id "site"
    people/<id>.md          frontmatter = person; body = bio (optional)
    listings/<id>.md        frontmatter = listing; body = description in the client's words (optional)
    claims/<id>.yaml        claim
    reviews/<id>.yaml       review
    neighborhoods/<id>.md   frontmatter = neighborhood; body = the client's take (optional)
    posts/<id>.md           frontmatter = post; body required
    market-reports/<id>.md  frontmatter = market report; body required
  media/                    images, referenced relative to the content file (Astro image() convention),
                            e.g. ../../media/people/maren-okafor.png; media/realtor-marks/ holds the
                            official Block R file a REALTOR® member uploads (Phase 2 Step 4.2)
```

- `intake.yaml` is the onboarding record; after scaffolding, `content/site/site.yaml` is authoritative for
  builds and `check`. Phase 2 identity checks (team name, state identity elements) run on site content as
  well as on intake: `content validate` and `check --site` check `identity.team.name` against each license
  state's team-name rule (`compliance.team-name`, `docs/contracts/check-plugins.md`), and `check --site`
  checks the built pages against the brokerage identity, team and people's licenses in site content
  (`compliance.identity`, Step 3.4), including that each California licensee's license number in their
  people file has eight digits; Step 3.5 adds the state's required links (`compliance.required-links`; New
  York's homepage link goes to `identity.brokerage.website` when set) and license-type labels
  (`compliance.license-labels`: the people files' `role_title` and `licenses[].type`, and `site_url`).
  Step 4.1 adds the fair-housing copy linter (`compliance.fair-housing`): `content validate` flags terms of
  `data/compliance/fair-housing-terms.yaml` in every content entry's string values and Markdown body
  (`FH-*`, confirm, so the run exits 1 until the flag is acknowledged in `site.yaml`
  `compliance.acknowledged`), and `check` flags them in the built pages.
  Step 4.2 adds `compliance.realtor` (`check --site`): `is_realtor_member` decides whether the REALTOR® mark
  rules apply (member) or any use of the term or the Block R logo is reported (non-member); a member's
  official Block R file is uploaded to `media/realtor-marks/` in the client folder, and the built site's logo
  must be byte-for-byte that file; a member's site shows the firm name on every page and, on one page, the
  firm name with every `identity.license_states` state.
- Entry id = file name without extension; it must be lower-case words joined by hyphens.
- Every collection directory is optional except `site/`. A missing `content/site/site.yaml`, or a second
  file in `content/site/`, is `CONTENT-LAYOUT-SITE-MISSING` (blocker).
- Unknown files or directories under `content/`, nested directories inside a collection, wrong
  extensions and invalid ids are `CONTENT-LAYOUT` (warn; the file is not loaded).
- Site files are never read through a symbolic link or from a real path outside the site (J1-12):
  `content/` itself, every entry and directory under it, `intake.yaml` and `brief.yaml` that are
  symbolic links (or resolve outside the site) are `CONTENT-PATH-ESCAPE` (blocker, non-suppressible; the
  file is not read, because Astro would still build a skipped entry); such a `suppressions.yaml` stops
  `check` with exit 2. A path given as a command's own argument (`intake validate <file>`) is the
  operator's choice and may be a link. A linked entry still counts as present and a linked collection
  directory hides its ids, so references to them are not `CONTENT-REF` and a linked `content/site/` or
  `site.yaml` is not also `CONTENT-LAYOUT-SITE-MISSING` (J2-6: one root cause, one finding).
- Every text input (content, intake, brief, suppressions, data, knowledge) is capped at 5 MB and an
  oversize file is not parsed (J1-13): a content entry is `CONTENT-FILE-TOO-LARGE` (blocker,
  non-suppressible), intake and brief are `INTAKE-SCHEMA` / `BRIEF-SCHEMA`, data and knowledge files
  `DATA-SCHEMA`, and `suppressions.yaml` exits 2.
- Site documents (content entries, `intake.yaml`, `brief.yaml`, `suppressions.yaml`) may use no YAML
  aliases (J2-11): the first `*name` is that file's parse finding (`CONTENT-SCHEMA`, `INTAKE-SCHEMA`,
  `BRIEF-SCHEMA`; for `suppressions.yaml`, `check` exits 2). Engine data keeps its alias limit.
- Astro reads the same layout with `glob()` loaders (ADR-0004).

## Collections (required fields marked *)

| Collection | Fields | Cross-field rules (enforced by Zod and the CLI) |
|---|---|---|
| site | schema_version*, fixture, locale, site_url*, segment* (7 values), display_name*, identity* (brokerage, team, license_states, primary_people), is_realtor_member*, mls* (names, idx_vendor, profile), listing_mode*, texts_leads*, ccpa*, nap*, contact*, markets*, profiles (default []), brokerage_constraints, analytics*, compliance.acknowledged | team segment needs identity.team; idx_vendor needs MLS names and vendor; no duplicate license states; analytics `ad_pixels` may only be `false` and unknown analytics keys (such as a pixel id) are rejected (N46); web-vitals needs an endpoint |
| people | schema_version*, fixture, full_name*, display_name, role_title, is_licensed*, licenses, headshot* (or TODO), contact, languages, designations, interview, order | licensed person needs a license; headshot needs credit and real-photo provenance |
| listings | schema_version*, fixture, address*, display_address, status*, status_date, client_role* (`listing`, `buyer`, `both`), prior_firm_name, agent* (person id), neighborhood (neighborhood id), seller_authorization*, photo_rights*, rights_note, source, price, facts*, images, mls_number | closed/sold need status_date; active/pending must be the agent's own listing, need seller_authorization true, a price and an image, and may not set prior_firm_name; photo_rights mls needs rights_note |
| claims | schema_version*, fixture, kind*, label*, value*, unit, source* (name, as_of, url), method_note, person | statistics need a source with as_of (N08) |
| reviews | schema_version*, fixture, text*, verbatim*, reviewer_display_name*, platform*, platform_name, date*, url*, rating, person | platform other needs platform_name (N10) |
| neighborhoods | schema_version*, fixture, name*, kind*, client_notes*, photos* (min 1, owned or licensed), places, facts, schools | client_notes at least 40 characters in the client's words; facts carry a source with as_of; schools are links (https) to official sources; no demographic or rating fields exist (N13, N27) |
| posts | schema_version*, fixture, title*, date*, updated, author* (person id), summary, sources, images, draft | body required |
| market-reports | schema_version*, fixture, title*, date*, period*, data_as_of*, sources* (min 1), author*, area | period.end not before period.start; body required |

Images (`createImageSchemas`): `src`, `alt` (required, non-empty, or TODO), `rights`, `credit`,
`provenance`, `altered` (default false), `original_url` (required when altered, N48), `alteration_note`,
`focal_point`. Variants: headshot (credit required; no stock, illustration or AI provenance), listing
(no stock, illustration or AI provenance: a stock photo is not the client's listing, N58, niche §7.2),
place (owned or licensed rights; no stock, illustration or AI provenance).

References checked by `content validate` and `check --site` (`CONTENT-REF`): listing `agent` and
`neighborhood`, post and market-report `author`, claim and review `person`, site
`identity.primary_people[]` and `identity.team.members[]`.

## MLS profile (`mls.profile`, Phase 2)

`site.yaml` `mls.profile` (optional) names the MLS profile the site's listings follow: the kebab-case
`meta.id` of an `mls-profile` data file under `data/compliance/mls/` (`docs/contracts/data-files.md`).
Absent means `strict-default`, the id of `data/compliance/mls/_strict-default.yaml` (exported as
`DEFAULT_MLS_PROFILE` by `@website-engine/schema`). The schema checks the id's shape (`CONTENT-SCHEMA`);
`content validate`, `intake validate` (for `intake.yaml` `mls.profile`) and `check --site` (for
`site.yaml` and the site's `intake.yaml`) report a named id that is not the `meta.id` of a loaded
`mls-profile` file as `MLS-PROFILE-UNKNOWN` (blocker, non-suppressible) at `/mls/profile`. The validate
commands load engine data only when a profile is named, so invalid engine data then exits 2 as in `check`.

Local paths (`src`, and `original_url` when it is not a URL) are checked in this order (C9): lexical
containment in the site root (`CONTENT-PATH-ESCAPE`), existence (`CONTENT-IMAGE-MISSING`), then real-path
containment so a symbolic link cannot point outside the site (`CONTENT-PATH-ESCAPE`).

## TODO convention (N57, D04)

Unknown facts are written as strings starting `TODO:` followed by what is missing. Fields marked as
"T" fields in the schema accept a TODO in place of their value (`orTodo`); enums and booleans in site
content must be decided (intake booleans may be TODO). TODO detection scans every string value of every
entry, of `intake.yaml` and `brief.yaml`, and every line of Markdown bodies (C7):

- `content validate`, `intake validate`, `brief validate`: `CONTENT-TODO-DRAFT` (warn, exit 0);
- `check --site`: `CONTENT-TODO` (blocker).

## Markdown bodies

Bodies are Markdown written in the client's words. They may contain no raw HTML that the template renders:
Phase 4 must disable or sanitise raw HTML when rendering bodies (C22).

## Fixture data (R11)

`fixture: true` marks test data on documents and licenses. `check --release` reports every document that
carries one as `FIXTURE-CONTENT` (blocker).

## schema_version policy

See `packages/schema/MIGRATIONS.md`: adding an optional field or an enum value does not bump
`schema_version`; removing, renaming or making a field required does, with a migration note.
