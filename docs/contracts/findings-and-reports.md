# Contract: findings, reports and exit codes

Code: `packages/cli/src/model/finding.js`, `model/report.js`, `reporters/*.js`. JSON Schema of the
report: `packages/cli/schema/report.schema.json` (generated from `reportSchema`).

## Finding

```json
{
  "id": "HTML-ONE-H1#3f9a1c2b7e",
  "rule": "HTML-ONE-H1",
  "severity": "blocker",
  "category": "seo",
  "check": "core.html-basics",
  "message": "Page has 2 <h1> elements; expected exactly 1",
  "fix": "Keep a single h1 that names the page subject; demote the others to h2.",
  "location": { "root": "dist", "file": "index.html", "page": "/", "line": 9, "column": 1,
                "selector": "h1", "field": null, "excerpt": "<h1>Second heading</h1>" },
  "evidence": { "count": 2 },
  "confidence": "engine",
  "sources": [ { "title": "...", "ref": "docs/research/design.md", "evidence_label": "E" } ],
  "non_suppressible": false,
  "status": "open",
  "suppression": null,
  "acknowledgment": null
}
```

- `severity`, `category`, `confidence`, `non_suppressible`, `sources` (`{ title, url?, ref?,
  evidence_label }`, C14) and the default `fix` are copied from the rule (K6). A check cannot change a
  severity; state-dependent severities use separate rule ids.
- `location.root` is `dist`, `site`, `engine` or `input`; `file` is a POSIX path relative to that root;
  `line`/`column` are 1-based; `field` is a JSON Pointer (RFC 6901) into the document, e.g.
  `/images/0/alt`; `excerpt` is at most 80 characters. Every key is present (null when unknown).
- `message` is at most 500 characters (cut first, never inside a surrogate pair, then line breaks are
  collapsed in linear time); `evidence` at most 2 KB of JSON.
- `id` = `<rule>#` + the first 10 hex digits of sha256 over rule, root, file, page, selector, field and an
  optional check-supplied `key`. Line and column are excluded, so ids survive unrelated edits. A check
  that can report one rule more than once for the same location passes a deterministic, line-independent
  `key` (C23; see `check-plugins.md`).
  Remaining collisions within a run get `-2`, `-3` suffixes in sort order.
- `status`: `open`, `suppressed` (with `suppression: { justification, brief_ref, added_by, date,
  expires }`) or `acknowledged` (with `acknowledgment: { by, role, date, note }`). Suppressed and
  acknowledged findings stay in the report.

Findings are sorted by severity (blocker, confirm, warn, info), rule, file, line, column, id.

At most 100 findings of one rule per file are reported (J2-11; `location.root` plus `location.file`, for
check plugins and for content, intake and brief findings). After the 100th, one overflow finding of the
same rule, severity and file, with a fixed fingerprint key (so a stable id), says how many more were left
out (`evidence: { left_out, limit }`). The cap is applied before suppressions and acknowledgments, so a
suppression aimed at a dropped finding is `SUPPRESSION-UNUSED`. A large number of findings never crashes
the CLI.

## Report JSON (`report_version: 1`)

Top-level keys: `report_version`, `kind` (`check`, `data-validate`, `data-stale`, `intake-validate`,
`brief-validate`, `content-validate`), `tool { name, version }`, `generated_at`, `inputs { dist, site,
files }` (absolute paths), `options { release, only, browser, days }`, `result { status: pass|fail|error,
exit_code }`, `summary` (open findings per severity plus `suppressed` and `acknowledged` totals),
`checks[]` (`{ id, title, status: ran|skipped|crashed, reason, findings, duration_ms }`), `findings[]`,
`rules_to_confirm[]` (rules of plugins that ran whose confidence is `unverified` or `secondary`),
`data_versions` (`meta.id` -> `version`), `errors[]` (`{ code, message }`, causes of exit 2).

`report_version` policy: new optional keys and new `kind` values keep `report_version: 1`; removing or
renaming keys (or changing the meaning or type of an existing key) bumps it, with a note in
`CHANGELOG.md`. Consumers should ignore keys they do not know.

## Markdown

```
# re-engine check report
Target: <dist as given> · Site: <site as given or none> · Mode: draft|release · Generated: <iso>
Result: FAIL (exit 1) — 1 blocker, 0 unacknowledged confirm, 0 warn, 0 info, 0 suppressed, 0 acknowledged

## Blockers / ## Confirm (needs acknowledgment) / ## Warnings / ## Info
## Acknowledged / ## Suppressed / ## Rules to confirm / ## Checks (table) / ## Errors
```

Empty sections are omitted. Every input-derived string (messages, excerpts, values, location file, page,
field and selector) has newlines collapsed, the Markdown characters `\ [ ] ( ) ! * _ # ~` backslash-escaped
(J1-22) and `& < > \` |` written as HTML entities, so input can never form a link, image or emphasis; paths are
printed as given on the command line, never absolute (C20). `headerLines` lets Phase 2 add the
"Compliance checklist for review by your broker of record. Not legal advice." line. Validate commands
use the same reporter with their kind in the title.

stdout carries the report in `--format md` (default) or `json`. `--out-dir DIR` (created if missing)
also writes `report.md` and `report.json`. Usage errors go to stderr only, with no report.

## Exit codes

`exitCodeFor(report)`: `errors` not empty → 2; else any open `blocker` or open `confirm` → 1; else 0.
Usage errors (unknown command or flag, missing argument, `--release` without `--site`) and runtime
errors (missing path, invalid engine data, invalid plugin, malformed `suppressions.yaml`, `--only`
matching nothing) exit 2 before a report is produced. A crashed check or an unavailable browser produce a
report with `errors[]` and exit 2 (K8).
