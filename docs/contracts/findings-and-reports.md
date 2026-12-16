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

Findings caps (J2-11, J3-1). Two bounds keep every report finite; neither can turn a failing run into a
passing one.

- *Bucket cap, when a finding is produced.* A bucket is one rule in one place: (rule, `location.root`,
  `location.file`, `location.page`), each `null` when absent, so the bucket is per rule per file and page.
  At most 100 findings of a bucket are built. The 101st adds one overflow finding of the same rule (so
  the same severity) with a fixed fingerprint key (a stable id), located at the bucket only (`root`,
  `file` and `page` of the bucket; `line`, `column`, `field`, `selector` and `excerpt` null), with
  `evidence: { left_out, limit }` and the message "N more RULE findings in <file, else page, else this
  input> were left out (at most 100 findings of one rule per file and page are reported)". Dropped
  findings are never built. The bucket cap is used by a plugin's `report()`, the site finding sink
  (content, intake and brief findings) and the data loader (data and knowledge findings); the other
  engine findings (`DIST-*`, `SUPPRESSION-*`, `ACK-*`, `DATA-STALE`) are bounded by the report caps
  below. Because the cap acts before suppressions and acknowledgments:
  - a `file` or `page` suppression target, or an acknowledgment glob, matches an overflow exactly when
    it matches every member of its bucket (they share file and page);
  - a `finding` target (or an acknowledgment by id) matches an overflow only by naming the overflow's
    own id;
  - a `selector` target never matches an overflow (its selector is null), so the overflow stays open:
    this fails closed; to cover a saturated bucket, use a `file` or `page` target;
  - a suppression (or acknowledgment) aimed only at a finding dropped by the bucket cap matches nothing
    and is `SUPPRESSION-UNUSED` (or `ACK-UNUSED`).
- *Report caps, when the report is built.* `buildReport` (every report-producing command) first
  finalizes the full finding list (sort and id suffixes), then computes `summary` and `result` over that
  full list, after acknowledgments and suppressions; only then does it cut `findings[]` to at most
  1 000 findings of one rule and 10 000 in total (bucket overflows count as findings). Findings are kept
  in this selection order: `open` before `suppressed` and `acknowledged`, then the sort order above; the
  kept findings are listed in sort order and their ids never change. When anything was cut, one finding
  of the core rule `REPORT-TRUNCATED` is added (severity `warn`, category `engine`, check
  `engine.runner`, `non_suppressible`, located at `root: engine`, fixed key): "N findings were left out
  of this report (at most 1 000 per rule and 10 000 in total); M of them are open blocker or confirm
  findings; the summary and exit code count every finding", with `evidence: { left_out,
  open_blocker_or_confirm, limit_per_rule, limit_total, by_rule, other_rules? }`; `by_rule` holds at most
  10 entries `{ rule, severity, left_out, open }` (rules with open blocker or confirm findings left out
  first, then by count) and `other_rules` sums the rest (`{ rules, left_out, open }`). It is counted in
  `summary.warn`; a suppression naming it is `SUPPRESSION-NOT-ALLOWED`. Since `summary` and `result`
  count every finding of the run, including those left out of `findings[]`, a truncated report has the
  same result and summary (apart from the truncation finding's own `warn`) as the same run uncut.

Only the `--format` written to stdout is rendered; both formats are rendered only with `--out-dir`. A
report too large to render is an engine error (exit 2) "report too large to render (N findings)", never
an internal error. A large number of findings never crashes the CLI.
If a document has too many schema errors to list, validation stops and the file gets one schema blocker at
its root naming its longest list (for `suppressions.yaml`, the usual malformed-file engine error naming the
file).

## Report JSON (`report_version: 1`)

Top-level keys: `report_version`, `kind` (`check`, `data-validate`, `data-stale`, `intake-validate`,
`brief-validate`, `content-validate`), `tool { name, version }`, `disclaimer?` (Phase 2 Step 6.1: the
string "Compliance checklist for review by your broker of record. Not legal advice.", present only on a
compliance report: one with a finding of category `compliance` or from a `compliance.*` producer (the
finding's `check`), whatever its status, one that lists a compliance-domain rule to confirm, or one in which
a `compliance.*` check plugin ran (`checks[]` status `ran` or `crashed`; review round 1, C3, roadmap "every
compliance output" and §1.8). So `intake validate` (`compliance.team-name`, `compliance.state-support`)
carries it on a clean pass and on an unsupported state or segment, whose findings are engine-category, and
`content validate` and `check` carry it whenever their compliance plugins run; `brief validate`,
`data validate` and `data stale` run no compliance plugin and do not), `generated_at`, `inputs { dist, site,
files }` (absolute paths), `options { release, only, browser, days }`, `result { status: pass|fail|error,
exit_code }`, `summary` (open findings per severity plus `suppressed` and `acknowledged` totals, counted
over every finding of the run, including findings the report caps left out of `findings[]`),
`checks[]` (`{ id, title, status: ran|skipped|crashed, reason, findings, duration_ms }`), `findings[]`,
`rules_to_confirm[]` (`{ id, description, confidence, verify_note, sources[], reason? }`; sorted by `id`).
In `check --site` (Phase 2 Step 6.1) it is computed from the rule data, not from which plugins ran: every
rule that applies to the site's license states and segment (`appliesTo`) and is `unverified` or
`secondary`, or checklist-only or later-phase whatever its confidence. In `check` without `--site` and in
the validate commands it lists the `unverified`/`secondary` rules of the plugins that ran that apply to the
run's scope (with no site or intake, every rule is in scope). Since Step 6.1 every entry carries `reason`:
`checklist-only` or `checked from Phase N` for a rule no plugin evaluates, else its confidence
(`unverified`, `secondary`); the key stays optional in the schema (`report_version: 1`). The Markdown line
shows the reason after the confidence,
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
printed as given on the command line, never absolute (C20). A report with `disclaimer` (Phase 2 Step 6.1)
starts with that line, then a blank line, then the title. Validate commands use the same reporter with
their kind in the title. `check --broker-checklist` also writes `broker-checklist.md`
(`packages/cli/src/reporters/broker-checklist.js`; contents in `docs/contracts/cli.md`). The
`INTAKE-STATE-UNSUPPORTED` / `INTAKE-SEGMENT-UNSUPPORTED` rules are engine-domain, so they are never in the
checklist's rule list; the checklist names an unsupported state or segment, with those rules' findings and
acknowledgments, in its own "Not checked by the engine" section (review round 1, C2).

stdout carries the report in `--format md` (default) or `json`. `--out-dir DIR` (created if missing)
also writes `report.md` and `report.json`. Usage errors go to stderr only, with no report.

## Exit codes

`exitCodeFor(report)`: `errors` not empty → 2; else any open `blocker` or open `confirm` → 1; else 0.
Usage errors (unknown command or flag, missing argument, `--release` without `--site`) and runtime
errors (missing path, invalid engine data, invalid plugin, malformed `suppressions.yaml`, `--only`
matching nothing) exit 2 before a report is produced. A crashed check or an unavailable browser produce a
report with `errors[]` and exit 2 (K8).
