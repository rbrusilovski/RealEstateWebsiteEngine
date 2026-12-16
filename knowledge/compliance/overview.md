---
title: How the engine handles compliance
summary: "What the compliance layer checks, where its rules live, what each severity and confidence means, how unsupported states are handled, and the Regulation Z mortgage-term rule, which has no topic file of its own."
sources:
  - title: "HUD, Advertising and marketing (Fair Housing Act)"
    url: https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing
    evidence_label: P
    retrieved: 2026-12-15
  - title: "NAR, Code of Ethics Article 12"
    url: https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12
    evidence_label: P
    retrieved: 2026-12-15
  - title: "CFPB, Regulation Z §1026.24 Advertising"
    url: https://www.consumerfinance.gov/rules-policy/regulations/1026/24/
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §4.10 (how a site generator should handle state variation), §4.9 (Regulation Z §1026.24(d)) and §8 (consolidated checklist), and the CFPB page above; confirm the Reg Z trigger terms and required disclosures still match."
rule_ids:
  - REGZ-TRIGGER
  - REGZ-TERM-MENTION
---
# How the engine handles compliance

Compliance checklist for review by your broker of record. Not legal advice.

Nothing here is legal advice. Every compliance answer the engine gives (a `check` report, the broker
checklist, an MCP lookup, these notes) is a checklist for the client's broker of record to confirm, never
a legal guarantee.

## Rules are data

Every requirement is one rule id in `data/compliance/`, with its sources (URL, evidence label, date
retrieved), a `last_verified` date and a `verify_note` saying where to re-read it. The same id appears in
the data, in the finding a check reports and in the `rule_ids` of the note here that explains it. The
files are:

- `federal.yaml`: Fair Housing Act advertising, the Equal Housing Opportunity statement, TCPA and
  CAN-SPAM, the NAR settlement's IDX compensation rule, altered images outside California.
- `states/CA.yaml`, `TX.yaml`, `FL.yaml`, `NY.yaml`, `WA.yaml`: each state's license advertising rules;
  `states/_unsupported.yaml`: the federal-only profile for every other state.
- `mls/_strict-default.yaml` and `mls/example-nnrmls.yaml`: MLS profiles and the IDX display rules.
- `fair-housing-terms.yaml`, `realtor-marks.yaml`, `nar-code.yaml`, `consent.yaml`, `reg-z-triggers.yaml`.

Topic notes: [fair housing](fair-housing.md), [state disclosures](state-disclosures.md),
[REALTOR® marks and Article 12](realtor-marks.md), [calls, texts and e-mail](tcpa-sms-consent.md),
[privacy](privacy.md), [NAR settlement](nar-settlement.md), [altered images](altered-images.md),
[MLS and IDX display](mls-idx-display.md), [paid-ad targeting](ad-targeting.md).

## Severity and confidence

The research labels each fact [P] (read on a primary source), [S] (secondary source) or [UNVERIFIED].
The engine maps that label to a rule's `confidence` and caps its severity:

- `primary` rules may block (`blocker`) a release.
- `secondary` rules are at most `confirm`: a finding fails `check` until the broker or operator
  acknowledges it in `site.yaml`.
- `unverified` rules are `info` and checklist-only: no check evaluates them; they are listed under
  "Rules to confirm" and in `broker-checklist.md` for the broker to confirm.

Some rules need a measurement Phase 2 cannot make (computed font sizes, prominence, "above the fold");
they name the later phase that checks them and are listed for the broker until then.

## What the checks look at

`re-engine check` reads the built HTML: presence and placement (every page, homepage, next to a contact
point), link labels, banned terms, image flags and form consent markup. `intake validate` and
`content validate` check team names and state support before anything is built. Every report lists the
rules to confirm, and `check --broker-checklist` writes them, with every rule of severity `confirm`, to a
file the broker signs off.

## Unsupported states

A client licensed only outside CA, TX, FL, NY and WA gets "manual review required": only federal and
national rules are checked, the site gets a generic federal-only footer, and the operator must
acknowledge the warning before the build continues. The broker then confirms the state's own
advertising rules (license disclosures, team names, required notices) before launch.

## Mortgage terms in ads (Regulation Z)

`REGZ-TRIGGER`: an ad for closed-end credit that states a trigger term (the amount or percentage of a
down payment, the number of payments or period of repayment, the amount of a payment, or the amount of a
finance charge) must also state the down payment, the terms of repayment and the "annual percentage
rate", using that term and noting whether it may increase (12 CFR §1026.24(d), [P]). The engine blocks a
mortgage payment or rate example unless all the required terms are supplied.

`REGZ-TERM-MENTION`: a term of repayment stated alone ("30-year fixed", "360 monthly payments"), with no
down payment, payment amount or finance charge in the same block, may be market commentary ("the 30-year
fixed averaged 6.5% this month") rather than an ad for credit. The engine holds it for the broker of
record (severity confirm): add the disclosures if the text advertises a loan, or acknowledge it in
`site.yaml` if it is commentary.

State NMLS-ID advertising rules vary and are not encoded.
