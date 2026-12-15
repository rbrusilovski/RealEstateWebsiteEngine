# Human checks

One queue of every check waiting on Ricky, across all roadmap phases (planning standard, "Testing layers").

## H1 (Roadmap Phase 2, Step 4.1): fair-housing term list review

- **Status:** queued (2026-12-15). Holds no step: Step 4.1's test is autonomous and nothing in the build
  reads `reviewed_by`.
- **Who:** Ricky, or the broker of record he names.
- **What:** read `data/compliance/fair-housing-terms.yaml` (ten categories: terms, guard phrases, reasons and
  alternatives) against `docs/research/niche.md` §4.1, change any term, guard, reason or alternative that is
  wrong or missing, and replace the `reviewed_by` TODO value with `{ name: <reviewer>, date: YYYY-MM-DD }`
  (bump `meta.version` if a term changes). Niche §4.1 requires that the linter's word list is reviewed by a
  human and never presented as an approved list; no test can stand in for that review.
- **Pass looks like:** `reviewed_by` names a reviewer and a date, and no term the reviewer asked to change is
  left unchanged (`node packages/cli/bin/re-engine.js data validate` still exits 0).
