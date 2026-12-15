# Changelog

## 0.1.0 (unreleased) - Phase 1 foundation

- Repo scaffold: npm workspaces, pinned dependencies (`DEPENDENCIES.md`), plugin manifest, node:test
  harness with a no-network guard and coverage thresholds.
- `@website-engine/schema`: Zod factories (injectable `z` and `image`) for site content (8
  collections), intake, brief, suppressions and rule data files; `TODO:` convention; schema version 1.
- Rule data format with provenance (`meta`, `sources`, evidence refs) and `data/engine/core-rules.yaml`
  (42 engine rules, including `CONTENT-FILE-TOO-LARGE` from the round-1 fixes and `REPORT-TRUNCATED` from the round-3 fixes).
- `re-engine` CLI: `data validate`, `data stale`, `intake validate`, `brief validate`,
  `content validate`, `check`, `help`; Markdown and JSON reports with stable finding ids.
- Check runner with a plugin registry, core HTML checks (`core.html-basics`), site and release gates
  (`core.site-gates`), suppressions and acknowledgments.
- Exported JSON Schemas (`packages/schema/json`, `data/schema`, `packages/cli/schema/report.schema.json`)
  with a drift check.
- Fixtures: harbor-solo-tx client, minimal and core HTML, invalid content, data and suppressions.
- Docs: architecture, contracts, ADR-0001..0004 (Astro spike evidence for shared Zod schemas).
