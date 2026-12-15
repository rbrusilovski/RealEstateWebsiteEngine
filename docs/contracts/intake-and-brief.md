# Contract: intake and direction brief

Schemas: `packages/schema/src/intake.js`, `packages/schema/src/brief.js`. JSON Schemas:
`packages/schema/json/intake.schema.json`, `packages/schema/json/brief.schema.json`.

## intake.yaml

Fields (* required): schema_version*, fixture, segment*, display_name*, brokerage* (licensed_name,
assumed_names, license_number, phone, address, website, supervising_broker), team (name, registered,
registration_id; required for the team segment), people* (id, full_name, display_name, is_licensed, licenses, role_title, contact; unique ids;
licensed people need a license), license_states*, is_realtor_member*, mls* (names, idx_vendor,
display_rules_received, profile), listing_mode*, texts_leads*, ccpa* (meets_thresholds,
sells_or_shares_personal_info), markets*, contact*, site_url, raw_material* (interview, headshots,
reviews, closed_deals, statistics, neighborhoods, photos: each `collected`, `requested` or
`not_applicable`), acknowledgments, operator, notes.

`intake.acknowledgments` is reserved for onboarding decisions (an unsupported state or segment the
operator accepts) and is consumed by `intake validate` from Phase 2; Phase 1 validates its shape and
otherwise ignores it. `site.yaml` `compliance.acknowledged` is for `check` findings.

Booleans may be `TODO: ...` during intake (the error message says `Expected a boolean or a "TODO: <what is
missing>" value`, C7).

`re-engine intake validate <file>`: schema issues are `INTAKE-SCHEMA` blockers with file:line; TODO
values are `CONTENT-TODO-DRAFT` warnings. `mls.profile` (optional, Phase 2) names the MLS profile the
client's listings follow, as in `site.yaml` (absent means `strict-default`); an id that is not the
`meta.id` of a loaded `mls-profile` data file is `MLS-PROFILE-UNKNOWN` (blocker) at `/mls/profile`
(`docs/contracts/content-model.md`, "MLS profile"). Phase 1 is schema only; Phase 2 adds the compliance plugins
(team names, state support) through the C12 plugin step (`docs/contracts/check-plugins.md`). From Step 3.2,
`compliance.team-name` checks `team.name` against the team-name rule of each license state (for example
`CA-TEAM-NAME`, blocker, at `/team/name`); a TODO team name is left to `CONTENT-TODO-DRAFT`.

`intake.yaml` is the onboarding record; after scaffolding, `content/site/site.yaml` is authoritative for
builds and `check`. Phase 2 identity checks (team name, state identity elements) run on site content as
well as on intake: the team-name check reads `team.name` here and `identity.team.name` in `site.yaml`.

## brief.yaml

Fields (* required): schema_version*, fixture, client*, attributes* (3 to 5 of `{ word, not, why? }`,
words unique case-insensitively), audience* (who, site_jobs 1 to 3), direction* (id: one of
`editorial`, `warm-local`, `modern-minimal`, `coastal`, `urban`, `heritage`; rationale),
signature_move* (description, source_material, source_ref), hero_recipe, tokens.overrides (CSS custom
property names), imagery* (existing, to_shoot, crop_ratios), not_this* (min 1), style_tiles (max 3),
approved_by.

Direction G (rural) is deferred (ADR-0003).

## Approval (ADR-0002)

`approved_by` is absent (draft) or one of:

```yaml
approved_by: { type: operator, name: Ricky, date: 2026-12-15 }
approved_by: { type: agent-rubric, agent: review-agent, date: 2026-12-15, rubric_version: "1", mean_score: 4.2 }
```

| Command | No approved_by | agent-rubric | operator |
|---|---|---|---|
| `brief validate` | `BRIEF-UNAPPROVED` warn | pass | pass |
| `check --site` | `BRIEF-UNAPPROVED-CHECK` blocker | pass | pass |
| `check --site --release` | `BRIEF-UNAPPROVED-CHECK` blocker | `BRIEF-NOT-HUMAN-APPROVED` warn | pass |

A missing `brief.yaml` is also `BRIEF-UNAPPROVED-CHECK` in `check`. Suppressions cite the brief through
`brief_ref` (`docs/contracts/suppressions-and-acks.md`).
