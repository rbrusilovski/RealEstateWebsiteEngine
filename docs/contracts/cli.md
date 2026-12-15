# Contract: the `re-engine` CLI

Binary: `packages/cli/bin/re-engine.js` (`node packages/cli/bin/re-engine.js ...`, or `re-engine` once
the workspace bin is linked). Node 22 (`>=22.23.4`). The command registry
(`packages/cli/src/commands/index.js`) is the single list; `--help` prints exactly these commands.

| Command | Synopsis | Exit codes |
|---|---|---|
| `data validate` | `re-engine data validate [paths...] [--format md\|json] [--out-dir DIR]` | 0 clean; 1 any blocker; 2 path missing or engine core rules unloadable |
| `data stale` | `re-engine data stale [paths...] [--days N] [--format ...] [--out-dir ...]` | 0 (DATA-STALE is a warning); 1 when files are invalid; 2 path missing or bad `--days` |
| `intake validate` | `re-engine intake validate <file> [--format ...] [--out-dir ...]` | 0 (TODOs warn); 1 INTAKE-SCHEMA; 2 file missing |
| `brief validate` | `re-engine brief validate <file> [--format ...] [--out-dir ...]` | 0 (unapproved and TODOs warn); 1 BRIEF-SCHEMA; 2 file missing |
| `content validate` | `re-engine content validate <site-dir> [--format ...] [--out-dir ...]` | 0 (drafts with TODOs); 1 on blockers (schema, layout-site-missing, refs, images, path escape); 2 directory missing |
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
