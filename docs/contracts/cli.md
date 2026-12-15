# Contract: the `re-engine` CLI

Binary: `packages/cli/bin/re-engine.js` (`node packages/cli/bin/re-engine.js ...`, or `re-engine` once
the workspace bin is linked). Node 22 (`>=22.23.4`). The command registry
(`packages/cli/src/commands/index.js`) is the single list; `--help` prints exactly these commands.

| Command | Synopsis | Exit codes |
|---|---|---|
| `data validate` | `re-engine data validate [paths...] [--format md\|json] [--out-dir DIR]` | 0 clean; 1 any blocker; 2 path missing or engine core rules unloadable |
| `data stale` | `re-engine data stale [paths...] [--days N] [--format ...] [--out-dir ...]` | 0 (DATA-STALE is a warning); 1 when files are invalid; 2 path missing or bad `--days` |
| `intake validate` | `re-engine intake validate <file> [--format ...] [--out-dir ...]` | 0 (TODOs warn; acknowledged confirm findings pass); 1 INTAKE-SCHEMA, MLS-PROFILE-UNKNOWN, a compliance blocker (team name) or an unacknowledged confirm (INTAKE-STATE-UNSUPPORTED, INTAKE-SEGMENT-UNSUPPORTED; acknowledged in the intake's `acknowledgments`); 2 file missing, or engine data invalid |
| `brief validate` | `re-engine brief validate <file> [--format ...] [--out-dir ...]` | 0 (unapproved and TODOs warn); 1 BRIEF-SCHEMA; 2 file missing |
| `content validate` | `re-engine content validate <site-dir> [--format ...] [--out-dir ...]` | 0 (drafts with TODOs; confirm findings acknowledged in `site.yaml` pass); 1 on blockers (schema, layout-site-missing, refs, images, path escape, unknown `mls.profile`, compliance blockers) or an unacknowledged confirm; 2 directory missing, or engine data invalid |
| `check` | `re-engine check <dist> [--site DIR] [--only LIST] [--release] [--no-browser] [--format md\|json] [--out-dir DIR]` | 0 pass; 1 open blocker or unacknowledged confirm; 2 usage/runtime error, crashed check, browser unavailable |
| `help` | `re-engine help [command]`, `re-engine --help`, `re-engine <command> --help`, `re-engine --version` | 0; unknown command or flag: message and usage on stderr, 2 |

Notes:

- `data validate` / `data stale` default paths are the engine's `data/` and `knowledge/`; a path may be a
  file or a directory. With default paths, rule producers and plugin-declared rules are cross-checked.
- `check --release` requires `--site`. `--only` takes plugin ids or tags, comma-separated.
- `check --release --only ...` is a usage error (exit 2, before any check runs): a release check always runs
  every check plugin, so release gates can never be skipped by a plugin selection.
- `--format` is `md` (default) or `json`; the report goes to stdout. `--out-dir` also writes `report.md`
  and `report.json`.
- A reader that closes stdout early (`re-engine check dist | head`) does not change the exit code: the
  CLI exits with the code it computed (0, 1 or 2) and prints no stack trace. Any other error writing the
  report to stdout exits 2 with one line on stderr.
- Not in Phase 1 (added by their phases, never stubbed): `new` (Phase 4), `screenshots` and
  `review validate` (Phase 3), `export-skills` (Phase 7), `check --broker-checklist` (Phase 2).

Environment variables:

| Variable | Use |
|---|---|
| `RE_ENGINE_NOW` | ISO date or date-time used as "now" (tests, reproducible reports). A date-time without `Z` or an offset is read as UTC; a date whose calendar part does not exist (e.g. `2026-02-30`) or any other malformed value exits 2 with a message naming the variable |
| `RE_ENGINE_ROOT` | engine root override (must contain `.claude-plugin/plugin.json`); tests use temporary roots with extra rule data |
| `RE_ENGINE_CHROMIUM` | reserved for Phase 3: explicit Chromium path (ADR-0001) |

Rule ids emitted by the Phase 1 CLI are all defined in `data/engine/core-rules.yaml`; their meaning is in
`docs/contracts/data-files.md`, `findings-and-reports.md`, `suppressions-and-acks.md` and
`check-plugins.md`.

## Programmatic API

`packages/cli/src/api.js`, exported as `@website-engine/cli/api` (`packages/cli/package.json` `exports`),
is the one implementation behind every report-producing command (Phase 2, A8). Each CLI command parses
argv, checks `--format`, calls the matching function and renders the returned report (stdout, `--out-dir`);
the MCP server (`packages/mcp`, `docs/contracts/mcp.md` from Phase 2 Step 1.4) calls the same functions.
The API prints nothing; only `writeReportFiles` writes files, and only into the directory its caller names.

| Function | Command | Own options |
|---|---|---|
| `dataValidate(opts)` | `data validate` | `paths?: string[]` (absent or empty: the engine `data/` and `knowledge/`, with the producer cross-check) |
| `dataStale(opts)` | `data stale` | `paths?: string[]`, `days?: number` (whole number ≥ 0, default `DEFAULT_STALE_DAYS` = 90) |
| `intakeValidate(opts)` | `intake validate` | `file: string` |
| `briefValidate(opts)` | `brief validate` | `file: string` |
| `contentValidate(opts)` | `content validate` | `siteDir: string` |
| `check(opts)` | `check` | `dist: string`, `site?: string \| null`, `only?: string[]`, `release?: boolean`, `browser?: boolean` (default `true`; `false` is `--no-browser`) |

Options every function takes: `engineRoot?` (absolute; validated like `RE_ENGINE_ROOT`; default from
`env`), `now?` (a `Date`; default `RE_ENGINE_NOW` from `env`, else the current time), `env?` (default
`process.env`), `cwd?` (absolute; finding file paths of inputs are shown relative to it; default
`process.cwd()`), and test hooks `plugins?` and `getBrowser?`. Optional `label` (single-path functions),
`labels: string[]` (data functions) or `labels: { dist, site }` (`check`) name the inputs in error messages
in place of the absolute path; the CLI passes the paths as the user typed them.

Every function is `async` and resolves to `{ report, exitCode }`: `report` is the object the JSON reporter
prints with `--format json` (`docs/contracts/findings-and-reports.md`, `report_version: 1`) and `exitCode`
equals `report.result.exit_code` (0 or 1; 2 when the report carries `errors`, such as a crashed check).

`writeReportFiles(report, outDir, { display? })` writes `report.md` and `report.json` into the absolute
directory `outDir` (created if missing), exactly as `--out-dir` does, and returns the two absolute paths;
`display` (`{ target?, site? }`) names the inputs in `report.md`'s header. A relative `outDir` is a
`UsageError`; a directory or file that cannot be written is an `EngineError`. The MCP `check` tool uses it
for its `out_dir` argument (Phase 2 Step 1.3).

Errors are thrown, never returned as a report, with the classes the API re-exports:

- `UsageError`: a path that is not absolute or is empty, a non-array `paths` or `only`, a bad `days` or
  `now`, `check` with `release` and no `site`, or `release` with a non-empty `only`. The CLI turns it into
  exit 2 with the message and usage on stderr.
- `EngineError`: an input that does not exist or is of the wrong kind (same messages as the CLI), an
  explicit data path with no data or knowledge files, a bad engine root or `RE_ENGINE_NOW`, an `only` that
  matches no plugin, unloadable engine data. The CLI turns it into exit 2 with one line on stderr.
