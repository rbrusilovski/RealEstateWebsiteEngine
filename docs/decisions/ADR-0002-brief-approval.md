# ADR-0002: Who approves the direction brief

Status: Accepted (2026-12-15, orchestrator decision recorded in the project's DECISIONS.md)

## Context

The direction brief (`brief.yaml`) fixes the site's attributes, direction and signature move before any
design work (D06, D08). Real client work needs a human decision; autonomous runs (demos, tests) have no
human in the loop.

## Decision

Both modes are supported through the brief's optional top-level `approved_by`, a discriminated union:

- `{ type: operator, name, date }`: a human operator approved the brief (the default for real client work);
- `{ type: agent-rubric, agent, date, score? }`: a review agent scored the brief against the rubric
  (demos and tests).

An absent `approved_by` means the brief is a draft.

## Consequences

- `re-engine brief validate` warns `BRIEF-UNAPPROVED` when `approved_by` is absent (exit 0).
- `re-engine check --site` blocks with `BRIEF-UNAPPROVED-CHECK` when the site has no brief or the brief is
  not approved.
- `re-engine check --release` warns `BRIEF-NOT-HUMAN-APPROVED` when `approved_by.type` is not `operator`.
  The fictional harbor fixture is agent-approved, so its release run shows this warning.
