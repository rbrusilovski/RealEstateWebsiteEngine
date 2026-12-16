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
| `check` | `re-engine check <dist> [--site DIR] [--only LIST] [--release] [--no-browser] [--format md\|json] [--out-dir DIR] [--broker-checklist]` | 0 pass; 1 open blocker or unacknowledged confirm; 2 usage/runtime error, crashed check, browser unavailable, `--broker-checklist` without `--site` or `--out-dir` |
| `help` | `re-engine help [command]`, `re-engine --help`, `re-engine <command> --help`, `re-engine --version` | 0; unknown command or flag: message and usage on stderr, 2 |

Notes:

- `data validate` / `data stale` default paths are the engine's `data/` and `knowledge/`; a path may be a
  file or a directory. With default paths, rule producers and plugin-declared rules are cross-checked.
- `check --release` requires `--site`. `--only` takes plugin ids or tags, comma-separated.
- `check --release --only ...` is a usage error (exit 2, before any check runs): a release check always runs
  every check plugin, so release gates can never be skipped by a plugin selection.
- `--format` is `md` (default) or `json`; the report goes to stdout. `--out-dir` also writes `report.md`
  and `report.json`.
- `check --broker-checklist` (Phase 2 Step 6.1, plan A9) requires `--site` and `--out-dir` (otherwise a
  usage error, exit 2, before any check runs) and also writes `<out-dir>/broker-checklist.md`: the
  broker-review line ("Compliance checklist for review by your broker of record. Not legal advice."), the
  site (display name, URL, directory name), its license states and segment, the run's time, result and data
  versions, then every compliance rule that applies to the site's states and segment and is of severity
  `confirm` or unverified, secondary, checklist-only or later-phase, whether or not its plugin ran (sorted
  by id; each with description, why it is listed, severity, confidence, data file id, sources, verify note,
  its findings in this run and its `site.yaml` acknowledgments, and boxes for the broker), and a broker
  sign-off block. Before the rules, a section "Not checked by the engine" (review round 1, C2; roadmap
  Phase 2) names every license state with no supported state profile ("States with no engine profile: OR.
  Their own advertising rules ... were not checked and are not listed below; only federal and national
  rules are. Confirm them manually.") and an unsupported segment, each with the federal-only profile's
  operator warning (states), its rule (`INTAKE-STATE-UNSUPPORTED` / `INTAKE-SEGMENT-UNSUPPORTED`), the
  run's findings of that rule and their status (or that `compliance.state-support` did not run), its
  `site.yaml` acknowledgments and boxes for the broker; the sign-off then names them too. The states and
  segment come from `site.yaml` and the loaded state profiles whether or not `compliance.state-support`
  ran (plus any named by its findings); a site whose states and segment are all supported has no such
  section. The file holds no absolute path, so the CLI and the MCP `check` tool write the same file.
  The exit code is the check's own.
- Output files are written only inside the `--out-dir` directory (review round 1, C13; roadmap §1.8). Each
  of `report.md`, `report.json` and `broker-checklist.md` is checked with `lstat` first: if it exists and is
  not a regular file (a symlink, even a dangling one, a directory, a FIFO ...) the command exits 2 with
  `--out-dir <dir>: cannot write <path> (it is a symbolic link; ...)`, naming the path, and nothing is
  written through it (the link and its target stay as they were). `report.md` and `report.json` are both
  checked before either is written; `broker-checklist.md` is written after them. A regular file is replaced
  by writing a new temp file in the same directory (flag `wx`) and renaming it over the name, so a link
  planted after the check is replaced, not followed, and other hard links to the old file keep their
  content. The `--out-dir` directory itself may be a symlink (the caller's choice); it is created if
  missing. All writes go through `packages/cli/src/io/write-file.js` (`writeFileNoFollow`).
- A reader that closes stdout early (`re-engine check dist | head`) does not change the exit code: the
  CLI exits with the code it computed (0, 1 or 2) and prints no stack trace. Any other error writing the
  report to stdout exits 2 with one line on stderr.
- Not in Phase 1 (added by their phases, never stubbed): `new` (Phase 4), `screenshots` and
  `review validate` (Phase 3), `export-skills` (Phase 7); `check --broker-checklist` came in Phase 2
  (Step 6.1).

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
The API prints nothing; only `writeReportFiles` and `writeBrokerChecklist` write files, and only into the
directory their caller names.

| Function | Command | Own options |
|---|---|---|
| `dataValidate(opts)` | `data validate` | `paths?: string[]` (absent or empty: the engine `data/` and `knowledge/`, with the producer cross-check) |
| `dataStale(opts)` | `data stale` | `paths?: string[]`, `days?: number` (whole number ≥ 0, default `DEFAULT_STALE_DAYS` = 90) |
| `intakeValidate(opts)` | `intake validate` | `file: string` |
| `briefValidate(opts)` | `brief validate` | `file: string` |
| `contentValidate(opts)` | `content validate` | `siteDir: string` |
| `check(opts)` | `check` | `dist: string`, `site?: string \| null`, `only?: string[]`, `release?: boolean`, `browser?: boolean` (default `true`; `false` is `--no-browser`), `brokerChecklist?: boolean` (requires `site`; the result then also carries `brokerChecklist`, the Markdown of `broker-checklist.md`) |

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
`UsageError`; a directory or file that cannot be written, or a `report.md`/`report.json` that exists and
is not a regular file (a symlink is refused, never followed: C13), is an `EngineError`. The MCP `check` tool
uses it for its `out_dir` argument (Phase 2 Step 1.3).

`writeBrokerChecklist(text, outDir)` (Phase 2 Step 6.1) writes the `brokerChecklist` text of a `check`
result as `broker-checklist.md` into the absolute directory `outDir` (created if missing), exactly as
`--broker-checklist` does, and returns the absolute path. A relative `outDir` or a non-string text is a
`UsageError`; a directory or file that cannot be written, or a `broker-checklist.md` that exists and is
not a regular file (a symlink is refused, never followed: C13), is an `EngineError`.

Lookup functions (Phase 2 Step 6.5) answer compliance questions without a site and back the MCP lookup
tools (`docs/contracts/mcp.md` "Lookup tools"). They have no CLI command, read only the engine root's
`data/`, write nothing, and take `engineRoot?`, `now?`, `env?` and `cwd?` like the rest:

| Function | Own options | Resolves to |
|---|---|---|
| `requirementsFor(opts)` | `states: string[]` (two-letter codes, at least one), `segment?: string`, `pageKind?: string` | `{ disclaimer, query, state_support, requirements, data_versions }`: compliance rules that apply (rule registry `appliesTo`, plus the page kind when given; site-wide rules always), sorted by id |
| `checkTeamName(opts)` | `state: string`, `name: string`, `surnames?: string[]` | `{ disclaimer, ok, rule, problems, severity, fix, note, rules, data_versions }`, the `compliance/team-name.js` verdict; `ok: null` when the state has no team-name rule |
| `lintFairHousing(opts)` | `text: string` | `{ disclaimer, flags, note, rules, data_versions }`, the `compliance/fair-housing.js` matcher's flags with each rule's severity and confidence |
| `ruleInfo(opts)` | `id: string` | `{ disclaimer, rule, data_versions }`: the rule's summary, `params` and `deferred` |

`disclaimer` is the broker-review line (`BROKER_REVIEW_LINE`). Each rule in an answer is a summary with its
id, severity, confidence, sources, fix, knowledge paths and whether the broker of record must confirm it. A
bad option (not a US state code, an unknown segment or page kind, an empty team name, a non-string text, an
unknown rule id) is a `UsageError`.

Errors are thrown, never returned as a report, with the classes the API re-exports:

- `UsageError`: a path that is not absolute or is empty, a non-array `paths` or `only`, a bad `days` or
  `now`, `check` with `release` and no `site`, `release` with a non-empty `only`, or `brokerChecklist`
  that is not a boolean or has no `site`. The CLI turns it into
  exit 2 with the message and usage on stderr.
- `EngineError`: an input that does not exist or is of the wrong kind (same messages as the CLI), an
  explicit data path with no data or knowledge files, a bad engine root or `RE_ENGINE_NOW`, an `only` that
  matches no plugin, unloadable engine data. The CLI turns it into exit 2 with one line on stderr.
