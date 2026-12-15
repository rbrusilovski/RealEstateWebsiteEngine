# Dependencies

Every dependency of the engine, pinned exactly (`save-exact`), lockfile committed, installed with `npm ci`.

| Package | Version | Workspace | Kind | Purpose | Why this one | Licence |
|---|---|---|---|---|---|---|
| `zod` | 4.6.7 | packages/schema | runtime | All schemas (content, intake, brief, suppressions, data). | Same version line as Astro 7.5.1's own zod; native `toJSONSchema`. | MIT |
| `yaml` | 2.9.1 | packages/cli | runtime | YAML parsing with line/column positions. | Node ranges + `LineCounter`; duplicate keys rejected; alias limit. | ISC |
| `parse5` | 8.1.1 | packages/cli | runtime | WHATWG HTML parsing for checks. | Spec-compliant, source locations, parse error codes, quirks mode. | MIT |
| `ajv` | 8.20.0 | root | dev | Tests only: validates reports and exported JSON Schemas (2020-12). | Independent JSON Schema validator. | MIT |
| `ajv-formats` | 3.0.1 | root | dev | Tests only: `date`, `uri`, `email` formats for Ajv strict mode. | Official Ajv formats plugin. | MIT |

Workspace links (not registry packages): `@website-engine/schema` is used by `packages/cli` through
`file:../schema`; `@website-engine/cli` is used by `packages/mcp` through `file:../cli`: since Step 1.3 the MCP tools
(`packages/mcp/src/tools/`) import `@website-engine/cli/api` lazily, inside each tool call, so the server
still starts and lists its tools before `npm ci` has run (risk R3).

The MCP server (`packages/mcp`) adds no registry package: it is a zero-dependency stdio JSON-RPC
implementation using only node built-ins (ADR-0005), so it starts even before `npm ci` has run.

Transitive runtime dependencies (from `npm ls --omit=dev`): `entities` 9.0.0 (via `parse5`). Nothing
else; `zod` and `yaml` have no dependencies.

`npm audit --omit=dev` on 2026-12-15: found 0 vulnerabilities.

Phase 2 final check (Step 6.6, 2026-12-15): Phase 2 added no registry package. `npm ls --omit=dev --all` shows
`parse5` 8.1.1 (with `entities` 9.0.0), `yaml` 2.9.1 and `zod` 4.6.7 under the three workspaces, which matches the
table above; the only new links are the workspace `@website-engine/mcp` and its `file:../cli` link. `npm audit
--omit=dev` (a registry call) was not rerun in this step; the boss runs it in the phase-level checks before the PR.

## Outside the repo

| Package | Version | Where | Purpose |
|---|---|---|---|
| `astro` | 7.5.1 | `/home/user/spikes/astro-schema` only (never committed) | T12 spike proving the shared Zod schemas work in Astro content collections (ADR-0004). Not a repo dependency; the template adds it in Phase 4. |
