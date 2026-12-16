# website-engine

Real estate website engine: a Claude Code plugin that will hold skills, knowledge, rule data, an Astro
template and checkers for building non-generic, compliance-aware websites for small real estate
businesses.

## Status

Phase 2 (compliance rules data, compliance checks and the MCP server foundation) is complete, on top of
Phase 1 (foundation and contracts: shared Zod schemas, the rule-data format and loader, the `re-engine` CLI
with validators and a pluggable check runner, core HTML checks, suppressions and acknowledgments, exported
JSON Schemas, fixtures and the contracts in `docs/`).

Phase 2 added:

- Cited, versioned compliance rule data under `data/compliance/`: federal rules, state profiles for CA, TX,
  FL, NY and WA plus a federal-only profile for unsupported states, a strict default and an example MLS
  profile, the fair-housing term list, REALTOR® marks, NAR Article 12, SMS consent and Reg Z triggers and
  stated rates. Unverified and secondary items stay unverified (`info`, listed for the broker).
- Compliance checks in `check --site` (and, where they read content or intake, in `content validate` and
  `intake validate`): identity and license numbers, required links and license-type labels, team names per
  state, REALTOR® marks, "free" claims, Reg Z triggers and rates stated without an APR, fair-housing
  language, the EHO statement, SMS consent markup, IDX display, sold claims, altered images and listing or
  statistic staleness.
- The broker-review header on every compliance report, a "Rules to confirm" list built from the data for
  the site's states and segment, and `check --broker-checklist`.
- `knowledge/compliance/`: ten notes explaining every compliance rule with its sources.
- The engine's MCP server (`packages/mcp`, stdio, declared in `.mcp.json`; ADR-0005): one tool per CLI
  command (`data_validate`, `data_stale`, `intake_validate`, `brief_validate`, `content_validate`,
  `check`) and four read-only lookups (`compliance_requirements`, `team_name_check`, `fair_housing_lint`,
  `rule_info`), all over the same API as the CLI (`docs/contracts/mcp.md`).

Compliance output is a checklist for review by your broker of record, not legal advice. Quality rule data,
browser checks, the template, skills and the lead handler come in later phases (`docs/architecture.md`).

## Prerequisites

- Node.js `>=22.23.4` (`.nvmrc`); npm 10+.
- No network access is needed to test; every dependency is pinned in `package-lock.json`.

## Quick start

```bash
npm ci
npm test                      # node:test, no network
npm run test:coverage         # thresholds: lines 85, branches 75, functions 85
npm run schemas:check         # exported JSON Schemas are up to date
npm run acceptance            # Phase 1 then Phase 2 acceptance (scripts/acceptance/phase-1.sh, phase-2.sh)

node packages/cli/bin/re-engine.js --help
node packages/cli/bin/re-engine.js data validate
node packages/cli/bin/re-engine.js content validate test/fixtures/clients/harbor-solo-tx
node packages/cli/bin/re-engine.js check test/fixtures/html/minimal --site test/fixtures/clients/harbor-solo-tx
node packages/cli/bin/re-engine.js check test/fixtures/html/compliance/tx-good/dist \
  --site test/fixtures/clients/harbor-solo-tx --out-dir /tmp/re-out --broker-checklist
node packages/mcp/bin/re-engine-mcp.js   # the MCP server on stdio (Claude Code starts it from .mcp.json)
```

## Commands

| Command | Purpose |
|---|---|
| `re-engine data validate [paths...]` | Validate rule data and knowledge files (provenance, references) |
| `re-engine data stale [paths...] [--days N]` | List data older than N days (default 90) |
| `re-engine intake validate <file>` | Validate a client `intake.yaml` |
| `re-engine brief validate <file>` | Validate a direction `brief.yaml` |
| `re-engine content validate <site-dir>` | Validate a site's content files, references and images |
| `re-engine check <dist> [--site DIR] [--only LIST] [--release] [--no-browser] [--broker-checklist]` | Run checks on built HTML (core and, with `--site`, compliance); `--broker-checklist` (with `--site` and `--out-dir`) writes `broker-checklist.md` |
| `re-engine help [command]` | Show help (`--help`, `--version` also work) |

Every command except `help` takes `--format md|json` and `--out-dir DIR`. Exit codes: 0 pass, 1 open blockers (or
unacknowledged confirms), 2 usage or runtime error. Details: `docs/contracts/cli.md`.

## MCP server

Claude Code starts the engine's MCP server from `.mcp.json` (`node ${CLAUDE_PLUGIN_ROOT}/packages/mcp/bin/re-engine-mcp.js`,
stdio). Each tool is a thin adapter over `@website-engine/cli/api`: the six command tools return the CLI's JSON
reports, and only `check` writes files, only into the `out_dir` the caller names; the four lookup tools are read-only
and answer with rule ids, confidence, sources and the broker-review line. `help` is CLI-only. Run `npm ci` once
after installing the plugin; until then the server still lists its tools and each call asks for `npm ci`.
Details: `docs/contracts/mcp.md`.

## Layout

| Path | Contents |
|---|---|
| `.claude-plugin/` | plugin manifest |
| `.mcp.json` | declares the engine's MCP server for Claude Code (`docs/contracts/mcp.md`) |
| `packages/schema/` | `@website-engine/schema`: Zod schemas shared by the CLI and Astro sites |
| `packages/cli/` | `@website-engine/cli`: the `re-engine` CLI |
| `packages/mcp/` | `@website-engine/mcp`: the engine's MCP server (stdio; ADR-0005) |
| `data/` | rule data (`engine/core-rules.yaml`, `compliance/`) and generated data JSON Schemas |
| `knowledge/` | knowledge files (`compliance/`: one note per compliance topic) |
| `docs/` | architecture, contracts, ADRs, research |
| `scripts/` | JSON Schema export, acceptance scripts (`acceptance/phase-1.sh`, `acceptance/phase-2.sh`) |
| `test/` | repo tests, fixtures, helpers, no-network setup |

## Test and fixture policy

- Tests never use the network: `test/setup/no-network.js` makes non-loopback `fetch`, `http(s)`,
  `net`, `tls` and `dns` lookups throw; a `dns` resolve or reverse query is allowed only for a loopback
  name or address sent to loopback DNS servers.
- Fixture data is fictional: phone numbers 555-0100 to 555-0199, `.test` domains and emails, license
  numbers marked `fixture: true`. Real regulator URLs appear only in `sources[].url`.
  `test/repo/fixture-hygiene.test.js` enforces this.
- Dependencies are pinned exactly and listed in `DEPENDENCIES.md` (enforced by a test).

## Shared snapshot

The orchestrator's `process/sync.sh` (outside this repo) writes `engine/` (no `node_modules`, `.git` or
build output) and `engine.bundle` (`git bundle --all`) to the shared project folder. To restore a
working copy: `git clone engine.bundle website-engine`.
