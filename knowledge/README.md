# knowledge/

Knowledge files are Markdown with YAML frontmatter: `title`, `summary` (optional), `sources` (min 1),
`last_checked`, `confidence`, `verify_note`, `rule_ids` (optional, must exist in the loaded rules),
`fixture` (optional). This README is not validated.
See `docs/contracts/data-files.md`.

## compliance/

Phase 2 (Step 6.4) adds ten notes that explain every compliance rule in `data/compliance/` in prose, with
the rule's sources. Each note lists the rules it explains in `rule_ids`, and each rule names its note in
`knowledge`, so a rule id in a finding leads to the reason behind it (`test/repo/knowledge-compliance.test.js`
checks both directions). Every note carries the line "Compliance checklist for review by your broker of
record. Not legal advice." and takes its content only from `docs/research/niche.md`.

| Note | Explains |
|---|---|
| `compliance/overview.md` | how the compliance layer works (rules as data, severity and confidence, unsupported states) and the Regulation Z trigger rule |
| `compliance/fair-housing.md` | the fair-housing copy linter (`FH-*`), the Equal Housing Opportunity statement and the state protected-class checklist items |
| `compliance/state-disclosures.md` | CA, TX, FL, NY and WA license advertising rules: identity, license numbers and labels, team names, sizes, required links and notices |
| `compliance/realtor-marks.md` | REALTOR® term and Block R logo rules, NAR Standards of Practice 12-5 and 12-9 |
| `compliance/tcpa-sms-consent.md` | SMS consent markup on lead forms, TCPA written consent, 10DLC wording, CAN-SPAM |
| `compliance/privacy.md` | NAR 12-11, CalOPPA and CCPA thresholds (context for Phase 6's legal pages) |
| `compliance/nar-settlement.md` | the NAR settlement: no compensation offers in IDX, no "free" service claims (12-1) |
| `compliance/altered-images.md` | California AB 723 and NAR 12-10 altered-image labels and originals |
| `compliance/mls-idx-display.md` | MLS profiles, IDX display rules, sold claims, status labels, photo rights, listing and statistic staleness |
| `compliance/ad-targeting.md` | paid-ad targeting by protected traits or proxies and the housing special ad category (N30) |

The fair-housing term list these notes describe is not exhaustive and is not an approved list of words.
Knowledge notes go stale like data: `re-engine data stale` reports a note whose `last_checked` is older
than 90 days.
