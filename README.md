# website-engine

Real estate website engine: a Claude Code plugin that will hold skills, knowledge, rule data, an Astro
template and checkers for building non-generic, compliance-aware websites for small real estate
businesses.

## Status

Phase 1 (foundation and contracts) is complete: shared Zod schemas, the rule-data format and loader, the
`re-engine` CLI with validators and a pluggable check runner, core HTML checks, suppressions and
acknowledgments, exported JSON Schemas, fixtures and the contracts in `docs/`. Compliance and quality
rule data, browser checks, the template, skills and the lead handler come in later phases
(`docs/architecture.md`).

## Prerequisites

- Node.js `>=22.23.4` (`.nvmrc`); npm 10+.
- No network access is needed to test; every dependency is pinned in `package-lock.json`.

## Quick start

```bash
npm ci
npm test                      # node:test, no network
npm run test:coverage         # thresholds: lines 85, branches 75, functions 85
npm run schemas:check         # exported JSON Schemas are up to date
npm run acceptance            # Phase 1 acceptance commands (scripts/acceptance/phase-1.sh)

node packages/cli/bin/re-engine.js --help
node packages/cli/bin/re-engine.js data validate
node packages/cli/bin/re-engine.js content validate test/fixtures/clients/harbor-solo-tx
node packages/cli/bin/re-engine.js check test/fixtures/html/minimal --site test/fixtures/clients/harbor-solo-tx
```

## Commands

| Command | Purpose |
|---|---|
| `re-engine data validate [paths...]` | Validate rule data and knowledge files (provenance, references) |
| `re-engine data stale [paths...] [--days N]` | List data older than N days (default 90) |
| `re-engine intake validate <file>` | Validate a client `intake.yaml` |
| `re-engine brief validate <file>` | Validate a direction `brief.yaml` |
| `re-engine content validate <site-dir>` | Validate a site's content files, references and images |
| `re-engine check <dist> [--site DIR] [--only LIST] [--release] [--no-browser]` | Run checks on built HTML |
| `re-engine help [command]` | Show help (`--help`, `--version` also work) |

Every command except `help` takes `--format md|json` and `--out-dir DIR`. Exit codes: 0 pass, 1 open blockers (or
unacknowledged confirms), 2 usage or runtime error. Details: `docs/contracts/cli.md`.

## Layout

| Path | Contents |
|---|---|
| `.claude-plugin/` | plugin manifest |
| `.mcp.json` | declares the engine's MCP server for Claude Code (`docs/contracts/mcp.md`) |
| `packages/schema/` | `@website-engine/schema`: Zod schemas shared by the CLI and Astro sites |
| `packages/cli/` | `@website-engine/cli`: the `re-engine` CLI |
| `packages/mcp/` | `@website-engine/mcp`: the engine's MCP server (stdio; ADR-0005) |
| `data/` | rule data (`engine/core-rules.yaml`) and generated data JSON Schemas |
| `knowledge/` | knowledge files (`compliance/`: one note per compliance topic) |
| `docs/` | architecture, contracts, ADRs, research |
| `scripts/` | JSON Schema export, acceptance script |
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
