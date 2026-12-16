# Contract: suppressions and acknowledgments

Code: `packages/cli/src/suppressions/apply.js`, `packages/cli/src/acknowledgments/apply.js`. Schema:
`packages/schema/src/suppressions.js`.

## suppressions.yaml (site root, optional)

```yaml
schema_version: 1
suppressions:
  - rule: HTML-ONE-H1
    target: { page: "/" }            # at least one of finding, page, file, selector
    justification: The tide-table schedule repeats the street name as a heading by design.
    brief_ref: signature_move        # path into brief.yaml: key(.key|[n])*
    added_by: Ricky
    date: 2026-12-15
    expires: 2027-06-30              # optional
```

- File-level problems (unparsable YAML, `suppressions` not a list, unknown top-level key) stop `check`
  with exit 2.
- Each entry is checked in order (plan 6.5). Problems 1-4 are `SUPPRESSION-INVALID` (blocker) and the
  entry is ignored, so the finding it targeted stays open:
  1. the entry fails its schema (missing or short justification, at least 40 characters and not a
     placeholder such as TODO, TBD, N/A or none; missing `brief_ref`; empty target; bad dates);
  2. the rule is unknown;
  3. `brief_ref` does not resolve in the site's brief, or the site has no valid brief. Resolution walks
     own properties only and array indices within length (C8), so `constructor` or `__proto__` never
     resolve;
  4. `expires` is before today. All date comparisons use UTC calendar days: "today" is the UTC date of
     "now" (`RE_ENGINE_NOW` or the clock).
  5. If the rule is `non_suppressible`, the entry yields `SUPPRESSION-NOT-ALLOWED` (warn) and matching
     findings stay open.
  6. Otherwise every matching open finding of that rule becomes `suppressed`. No match gives
     `SUPPRESSION-UNUSED` (info).
- Target matching: `finding` is an exact finding id; `page` and `file` are globs (`*`, `**`, `?`; every
  other character literal; at most 256 characters) over `location.page` and `location.file`; `selector`
  is exact. All given keys must match.
- Bucket overflows (`findings-and-reports.md`, Findings caps): a `file` or `page` target, or an
  acknowledgment glob, covers a bucket's overflow finding exactly when it covers every member of the
  bucket; a `finding` target, or an acknowledgment by id, covers it only by naming the overflow's own id;
  a `selector` target never does (the overflow stays open: fail closed). Cover a saturated bucket with a
  `file` or `page` target. A suppression or acknowledgment aimed only at a finding the bucket cap dropped
  matches nothing and is `SUPPRESSION-UNUSED` (or `ACK-UNUSED`).
- `confirm` findings are never suppressed; they are acknowledged.
- Duplicate ids (J2-10): when one rule reports the same location twice without a distinguishing `key`,
  the findings share a base id and later ones get suffixes (`findings-and-reports.md`). A `finding`
  target (here, or an acknowledgment `target`) of `RULE#h` matches only the first duplicate and
  `RULE#h-2` only the second. Suffixes follow report sort order, so they are not line-independent: an
  edit that reorders the duplicates moves the suffix to a different finding. To cover every duplicate,
  use a `file` or `page` target instead of a finding id.
- Every `SUPPRESSION-*` finding points at `suppressions.yaml` with a line (`location.root: site`).

Which rules can be suppressed: only rules with `non_suppressible: false`. Every compliance rule is
non-suppressible (policy), and so is every Phase 1 engine and gate rule except `HTML-ONE-H1` and
`HTML-PARSE-ERROR`.

## Acknowledgments (`site.yaml` → `compliance.acknowledged[]`, `intake.yaml` → `acknowledgments[]`)

```yaml
compliance:
  acknowledged:
    - rule: SOME-CONFIRM-RULE
      target: /contact/                # optional: finding id, or a glob over location.file / location.page
      by: Ricky
      role: operator                   # operator | broker
      date: 2026-12-15
      note: Checked the wording with the broker of record.
```

`intake.acknowledgments` is reserved for onboarding decisions (an unsupported state or segment the
operator accepts, `docs/contracts/intake-and-brief.md`) and is consumed by `intake validate` from Phase 2
(Step 3.3); it takes the same entries as `site.yaml` `compliance.acknowledged`.

Matching open `confirm` findings become `acknowledged` and no longer fail the run. An acknowledgment that
matches nothing, or names a rule that is unknown or whose severity is not `confirm`, gives `ACK-UNUSED`
(info, at the acknowledgment's line) and changes nothing. Acknowledgments are applied after the findings
have their final ids, so a `target` may name a suffixed duplicate (`RULE#h-2`).

Where each list applies (Phase 2 Step 3.3):

| Command | Acknowledgments applied | `ACK-UNUSED` |
|---|---|---|
| `check --site` | `site.yaml` `compliance.acknowledged` only (site.yaml is authoritative after scaffolding; Phase 4's `new` copies intake acknowledgments into it) | yes |
| `intake validate` | `intake.yaml` `acknowledgments` | yes (root `input`, `/acknowledgments/<n>`) |
| `content validate` | `site.yaml` `compliance.acknowledged` | no: only `check` sees every finding, so an acknowledgment aimed at a `check` finding is not unused here |
| `brief validate`, `check` without `--site` | none | no |

Suppressions apply only in `check --site`, never in the validate commands.
