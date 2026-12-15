# ADR-0003: Optional direction G (rural) deferred

Status: Accepted (2026-12-15, orchestrator decision recorded in the project's DECISIONS.md)

## Context

The design research proposes six visual directions plus an optional seventh, a rural direction ("G").

## Decision

Direction G is deferred to v2. Phase 4 builds six directions.

## Consequences

The brief schema's `direction.id` enum lists exactly six directions (`DIRECTIONS` in
`packages/schema/src/brief.js`). Adding G later is an added enum value, which does not bump
`schema_version` (see `packages/schema/MIGRATIONS.md`).
