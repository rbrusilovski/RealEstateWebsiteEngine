# data/

Rule data for the engine. Every `*.yaml` file under `data/` (except `data/schema/`) is a data file:
a `meta` envelope (id, title, kind, domain, version, last_verified, confidence, sources, verify_note)
plus kind-specific top-level keys and an optional `rules` list. Validate with `re-engine data validate`.

- `engine/core-rules.yaml`: metadata for every rule the CLI itself emits.
- `compliance/states/`: state compliance profiles (`CA`, `TX`, `FL`, `NY`, `WA`, and `_unsupported` for every
  other state) with their rules, such as each state's team-name and identity rules and the TX and NY required-link and
  license-label rules (Phase 2).
- `compliance/federal.yaml`: federal compliance rules (kind `rules`), starting with the checklist-only
  `FHA-AD-TARGETING` (Phase 2).
- `compliance/fair-housing-terms.yaml`: the fair-housing copy linter's term list (kind `term-list`; not
  exhaustive, never an approved list; a human reviews it) and its `FH-*` rules (Phase 2).
- `compliance/realtor-marks.yaml` and `compliance/nar-code.yaml`: the REALTOR® membership marks rules and NAR
  Code of Ethics Article 12 rules (kind `rules`; `REALTOR-*`, `NAR-12-*`) checked by `compliance.realtor` for
  REALTOR® members, and the non-member rule (Phase 2). `NAR-12-1` ("free" claims) is checked by
  `compliance.free-claims` on every site; `NAR-12-7` (sold claims) and the listing rules `LISTING-SOLD-ROLE`,
  `LISTING-STATUS-LABEL` and `LISTING-MLS-PHOTO-RIGHTS` by `compliance.listings` on every site;
  `LISTING-STATUS-STALE` (outside Texas; `states/TX.yaml` holds `TX-LISTING-STATUS-STALE`, decision D-012) and
  `STAT-STALE` by `compliance.staleness` on every site's content.
- `compliance/reg-z-triggers.yaml`: the Regulation Z mortgage-ad rules (kind `rules`) checked by
  `compliance.reg-z` (Phase 2): `REGZ-TRIGGER` (blocker: a payment, down-payment or finance-charge example
  without its disclosures), `REGZ-TERM-MENTION` (confirm: a term of repayment stated alone, which may be
  market commentary) and `REGZ-RATE-NO-APR` (confirm: a rate stated with no trigger term and no APR in its
  block, 12 CFR §1026.24(c); commentary is acknowledgeable).
- `compliance/consent.yaml`: the SMS consent markup rules `CONSENT-*` (kind `rules`) checked by
  `compliance.consent` on lead forms that collect a phone number, and the checklist-only 10DLC wording rule
  (Phase 2). `compliance/federal.yaml` also holds `EHO-STATEMENT` (checked by `compliance.eho`) and the
  checklist-only `EHO-WEBSITE-MANDATE`, `CAN-SPAM-POSTAL-ADDRESS` and `TCPA-WRITTEN-CONSENT`.
- `compliance/mls/`: MLS display-rules profiles (kind `mls-profile`): `_strict-default.yaml` (`meta.id:
  strict-default`, the strictest values, used when a site names no profile) holds the IDX display rules `IDX-*`
  checked by `compliance.idx` and the checklist-only `MLS-LAST-UPDATED` and `MLS-NAR-2026-CHANGES`;
  `example-nnrmls.yaml` is one MLS's 2025 rules as an example only and carries its header values only (rule ids
  are global, decision D-011). `compliance/federal.yaml` holds `IDX-NO-COMPENSATION` and `ALTERED-IMAGE`
  (altered listing images outside California; `states/CA.yaml` holds the California blocker
  `CA-ALTERED-IMAGE`), checked by `compliance.idx` and `compliance.altered-images` (Phase 2).
- `schema/`: generated JSON Schemas for data files (do not edit; run `npm run schemas:export`).

This README is not validated. See `docs/contracts/data-files.md`.

Phase 2 fills `compliance/`; a later phase adds `quality/` (Phase 3). Each new rule must name the check plugin that
reports it (`check`), and `re-engine data validate` cross-checks producers against registered plugins.
