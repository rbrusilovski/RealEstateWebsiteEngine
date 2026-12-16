---
title: How the engine handles compliance
summary: "What the compliance layer checks, where its rules live, what each severity and confidence means, how unsupported states are handled, and the Regulation Z mortgage-term and rate rules, which have no topic file of their own."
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
    locator: "§1026.24(c), (d), (f)(2)"
  - title: "CFPB, Official Interpretation of Regulation Z §1026.24"
    url: https://www.consumerfinance.gov/rules-policy/regulations/1026/Interp-24
    evidence_label: P
    retrieved: 2026-12-15
    locator: "comments 24(c)-1, 24(c)-2"
  - title: "CFPB, Official Interpretation of Regulation Z §1026.2"
    url: https://www.consumerfinance.gov/rules-policy/regulations/1026/interp-2/
    evidence_label: P
    retrieved: 2026-12-15
    locator: "comments 2(a)(2)-1.ii.E, 2(a)(2)-2"
  - title: "12 CFR §1014.3 (Regulation N), prohibited representations"
    url: https://www.law.cornell.edu/cfr/text/12/1014.3
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §4.10 (how a site generator should handle state variation), §4.9 (Regulation Z §1026.24(d)) and §8 (consolidated checklist), §1026.24(c) and (d) on the CFPB page and comments 24(c)-1, 2(a)(2)-1 and 2(a)(2)-2 in the official interpretations above; confirm the Reg Z trigger terms, the rate rule and the required disclosures still match."
rule_ids:
  - REGZ-TRIGGER
  - REGZ-TRIGGER-UNMARKED
  - REGZ-TERM-MENTION
  - REGZ-RATE-NO-APR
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

Which text belongs together (one financing ad, one listing card, a contact point and the identity next to it, an
altered image and its label, an SMS box and its disclosure, a licensee's title) comes only from the `data-re-*`
scope marks the engine's template emits (`docs/contracts/compliance-markup.md` § Scope marks). Inside a mark a
rule is judged on the mark's text alone. Outside every mark the engine reads the claim's own block of text and
the whole page: a problem under both readings is the rule itself, and a problem under only one, where the verdict
depends on a layout the page does not mark, is the rule's `-UNMARKED` confirm, which the broker of record
confirms and acknowledges. A hand-built page is never passed on a guess; a page built from the template carries
the marks and does not get these confirms.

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
payment, down-payment or finance-charge example unless all the required terms are in the same ad, also when a
rate is stated with it. An ad is the text inside one `data-re-ad` mark; for an example in text with no mark, the
engine blocks when a term is missing from the whole page and holds it as `REGZ-TRIGGER-UNMARKED` when the term
is only elsewhere on the page. A term of repayment stated alone is held as a confirm (below).

`REGZ-TRIGGER-UNMARKED` (confirm): which text makes up one ad comes from the `data-re-ad` mark the engine's
template puts around every financing ad or payment example (`docs/contracts/compliance-markup.md` § Scope
marks); inside a mark `REGZ-TRIGGER` applies as above. A trigger term in unmarked text is read two ways, its
own block and the whole page: a disclosure missing from the whole page is still `REGZ-TRIGGER`, but when the
trigger's block lacks a disclosure that the page states elsewhere, whether it belongs to the same ad depends
on a scope the page does not mark, so the engine reports this confirm instead of guessing. Mark the ad as the
template does, or have the broker of record confirm the disclosures go with it and acknowledge it in
`site.yaml` `compliance.acknowledged` with a `target` naming the page. Pages built from the template carry the
marks and do not get it.

`REGZ-TERM-MENTION`: a term of repayment stated alone ("30-year fixed", "360 monthly payments"), with no
down payment, payment amount or finance charge in the same ad (its mark, or its block of unmarked text), may be market commentary ("the 30-year
fixed averaged 6.5% this month") rather than an ad for credit. The engine holds it for the broker of
record (severity confirm): add the disclosures if the text advertises a loan, or acknowledge it in
`site.yaml` if it is commentary.

`REGZ-RATE-NO-APR`: an ad for credit that states a rate ("Rates from 6.25%", "6.25% interest rate", "5.99%
financing") must state it as an "annual percentage rate", using that term ("APR" is allowed), and say if it
may increase; a simple interest rate may appear only with, and no more conspicuously than, the APR (12 CFR
§1026.24(c), comments 24(c)-1 and 24(c)-2, [P]). A rate is not a §1026.24(d) trigger term, so a rate alone
does not call for the down payment or the terms of repayment. An adjustable, intro or discounted rate in a
dwelling-secured ad also needs each rate and how long it applies (§1026.24(f)(2)). Everyone who advertises
credit must comply, real estate agents and builders too, not only lenders (comment 2(a)(2)-2), but
market-research or educational material that does not solicit business is not an ad (comment
2(a)(2)-1.ii.E). The engine cannot tell the two apart from the text, so a rate with no trigger term and no
APR in its ad (its `data-re-ad` mark, or its block of unmarked text) is held for the broker of record (severity confirm, every page kind): state the APR next to
the rate ("6.25% interest rate, 6.41% APR") if the text advertises a loan, or acknowledge it in `site.yaml`
`compliance.acknowledged` if it is commentary. Give the acknowledgment a `target` naming the page: one without
a target covers every finding of the rule on the site, including a later real rate ad. Cap, vacancy, tax and
similar rates are not read as rates of finance charge when the word comes right before the rate, with only
spaces or hyphens between ("cap rates from 5.5%"; "No lender fees. Rates from 6.25%." is still a rate). A rate
stated with a trigger term gives that trigger's finding (`REGZ-TRIGGER` or `REGZ-TERM-MENTION`, which already
ask for the APR), one finding per ad.

Regulation N (12 CFR §1014.3, [P]) separately bars misrepresenting any mortgage rate, or using "fixed" for a
rate or payment that can change; it needs no check of its own here.

State NMLS-ID advertising rules vary and are not encoded.
