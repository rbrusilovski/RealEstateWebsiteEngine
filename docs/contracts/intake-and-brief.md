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
operator accepts; same entry shape as `site.yaml` `compliance.acknowledged`,
`docs/contracts/suppressions-and-acks.md`) and is consumed by `intake validate` from Phase 2 (Step 3.3),
which applies them to the run's confirm findings with the same matcher
and `ACK-UNUSED` behaviour as `check`: a matching open confirm finding becomes `acknowledged` and no
longer fails the run; an acknowledgment that matches nothing, or names an unknown or non-confirm rule, is
`ACK-UNUSED` (info) at `/acknowledgments/<n>`. An intake that fails its schema gets no acknowledgment
processing. `check --site` does not read them: it applies only `site.yaml` `compliance.acknowledged`,
because `site.yaml` is authoritative after scaffolding (Phase 4's `new` copies the intake's
acknowledgments into it).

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

Unsupported states and segments (Step 3.3, A11): `compliance.state-support` reports, for each license
state with no supported state profile (`data/compliance/states/*.yaml` with `state.supported: true`: CA,
TX, FL, NY, WA), `INTAKE-STATE-UNSUPPORTED` (confirm) and `STATE-MANUAL-REVIEW` (warn, quoting the
operator warning of `states/_unsupported.yaml`) at `/license_states/<n>`, and for a segment v1 does not
build (`property_manager`, `investor`, `mortgage`, `appraiser_inspector`; roadmap §4)
`INTAKE-SEGMENT-UNSUPPORTED` (confirm) at `/segment`. Both confirm rules are engine rules in
`data/engine/core-rules.yaml`. The intake is held (exit 1) until the operator acknowledges the confirm:

```yaml
acknowledgments:
  - rule: INTAKE-STATE-UNSUPPORTED
    by: Ricky
    role: operator
    date: 2026-12-15
    note: Oregon is unsupported; the operator accepts a manual build and review with federal-only defaults.
```

It then passes (exit 0) with the confirm `acknowledged`. `STATE-MANUAL-REVIEW` stays on every run for
that state (plugins run before acknowledgments are applied and cannot see them). `check --site` applies
the same gate from `site.yaml` (`identity.license_states`, `segment`), acknowledged in its
`compliance.acknowledged`.

`intake.yaml` is the onboarding record; after scaffolding, `content/site/site.yaml` is authoritative for
builds and `check`. Phase 2 identity checks (team name, state identity elements) run on site content as
well as on intake: the team-name check reads `team.name` here and `identity.team.name` in `site.yaml`. The
state identity elements (brokerage identity, license numbers; `compliance.identity`, Step 3.4) are checked
only by `check --site`, from `site.yaml` and the people files, since they are verified on built pages; so
are the required links and license-type labels (Step 3.5).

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
