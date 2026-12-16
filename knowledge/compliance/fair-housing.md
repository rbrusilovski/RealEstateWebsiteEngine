---
title: Fair housing in website copy
summary: "Why the fair-housing linter flags phrases about people rather than property, what each flag category means, why the Equal Housing Opportunity statement is a warning and not a blocker, and which state protected-class lists the broker must confirm."
sources:
  - title: "HUD, Advertising and marketing (Fair Housing Act)"
    url: https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing
    evidence_label: P
    retrieved: 2026-12-15
  - title: "NAR, Fair housing marketing: compliance and beyond (training deck)"
    url: https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf
    evidence_label: P
    retrieved: 2026-12-15
  - title: "NAR, Avoid fair housing violations in advertising"
    url: https://www.nar.realtor/links/avoid-fair-housing-violations-in-advertising
    evidence_label: P
    retrieved: 2026-12-15
  - title: "NAR, Background on June 2025 changes to the Code of Ethics (Article 10)"
    url: https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/2025-code-of-ethics-standards-of-practice/background-on-june-2025-changes
    evidence_label: P
    retrieved: 2026-12-15
  - title: "GMAR, Code of Ethics: duties to the public (Standard of Practice 10-1)"
    url: https://gmar.com/arbitration-ethics/code-ethics/duties-to-public
    evidence_label: P
    retrieved: 2026-12-15
  - title: "Florida Realtors, Fair Housing Act: words matter in advertisements"
    url: https://floridarealtors.org/news-media/news-articles/2020/05/fair-housing-act-words-matter-advertisements
    evidence_label: S
    retrieved: 2026-12-15
  - title: "Federal Register, 61 FR, 1996-04-01, removal of 24 CFR Part 109 (fair housing advertising guidelines)"
    url: https://www.govinfo.gov/content/pkg/FR-1996-04-01/html/96-7786.htm
    evidence_label: P
    retrieved: 2026-12-15
  - title: "24 CFR 110.10, fair housing poster at places of business"
    url: https://www.law.cornell.edu/cfr/text/24/110.10
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §4.1 (findings, engine requirements, open questions), §9 (Fair housing row) and §10 items 1, 2 and 12, and the HUD and NAR pages above; confirm the protected classes, the EHO position and that the term list still reflects the categories the sources name."
rule_ids:
  - FH-FAMILIAL-STATUS
  - FH-OCCUPANTS
  - FH-RELIGION
  - FH-RACE-NATIONAL-ORIGIN
  - FH-DISABILITY
  - FH-SEX-ORIENTATION-GENDER
  - FH-EXCLUSIVITY
  - FH-SAFETY-CODE-WORDS
  - FH-SOURCE-OF-INCOME
  - FH-DEMOGRAPHICS-RATINGS
  - EHO-STATEMENT
  - EHO-WEBSITE-MANDATE
  - CA-PROTECTED-CLASSES
  - TX-PROTECTED-CLASSES
  - FL-PROTECTED-CLASSES
  - NY-PROTECTED-CLASSES
  - WA-PROTECTED-CLASSES
---
# Fair housing in website copy

Compliance checklist for review by your broker of record. Not legal advice.

## The rule behind every flag

The Fair Housing Act makes it illegal to publish any ad indicating a preference, limitation or
discrimination based on race, color, religion, sex, disability, familial status or national origin. It
covers anyone placing ads in print or online, even for otherwise exempt properties ([P] HUD). Courts use
an "ordinary reader" test: there is no authoritative list of banned words, word lists sold as "HUD
approved" deserve caution, and meanings shift over time (NAR cites "exclusive neighborhood" and "master
bedroom") ([P] NAR training deck).

So the engine's term list (`data/compliance/fair-housing-terms.yaml`) is not exhaustive and is not an
approved list of safe or banned words. It holds examples of the categories the sources name, a human
reviews it, and a phrase it does not contain can still be a problem. A flag is a `confirm` finding: the
copy fails `check` until it is rewritten or the broker acknowledges it after reading it in context. The
linter flags; it never rejects copy on its own.

NAR's rules of thumb: describe the property, not the people; avoid code words for neighborhood
demographics; avoid racial, ethnic or religious landmarks; don't describe the ideal buyer; describe your
services, not the clients you want (promoting language fluency is fine) ([P] NAR).

## Flag categories

- `FH-FAMILIAL-STATUS`: who may or should live in a home by family status or age (children, adults
  only, seniors).
- `FH-OCCUPANTS`: the ideal buyer or tenant ("ideal for empty nesters", "perfect for students").
- `FH-RELIGION`: a religious preference, or religious landmarks used as selling points.
- `FH-RACE-NATIONAL-ORIGIN`: race, color or national origin, demographic code words, ethnic landmarks.
- `FH-DISABILITY`: excluding or describing people by disability ("no wheelchairs", "able-bodied").
- `FH-SEX-ORIENTATION-GENDER`: occupants by sex, sexual orientation or gender identity. Sex is a federal
  class; NAR Code Article 10 (current) also bars denying equal professional services based on sexual
  orientation or gender identity ([P] NAR). HUD withdrew its 2021 memo implementing Executive Order 13988
  (sexual orientation and gender identity enforcement), but many states and NAR's Code still protect
  those classes, so the engine keeps them.
- `FH-EXCLUSIVITY`: "exclusive", "private" or "restricted" applied to a neighborhood.
- `FH-SAFETY-CODE-WORDS`: "safe", "crime-free", "good area", "up-and-coming".
- `FH-SOURCE-OF-INCOME`: exclusions such as "No Section 8", which can violate local source-of-income
  protections. Florida Realtors is a secondary source ([S]), so this rule is `secondary` and its flag is
  a `confirm`, never a blocker.
- `FH-DEMOGRAPHICS-RATINGS`: a neighborhood's demographic composition, or schools and neighborhoods rated
  good, bad or best. Standard of Practice 10-1: REALTORS® shall not volunteer information about the
  racial, religious or ethnic composition of a neighborhood and shall not engage in activity that may
  result in panic selling ([P] via GMAR). This is the steering risk for neighborhood and school content.

Each flag gives its reason and property-focused alternatives. Neighborhood pages describe housing stock,
amenities, commute, parks and events; school sections list school names with links to official district
or state data and a neutral note that buyers should research schools themselves. Stock photos of people
as "typical residents" are not used; images show places and the real team.

## Equal Housing Opportunity statement

`EHO-STATEMENT` (warn): every page shows the Equal Housing Opportunity statement (text, or the logo with
that alt text), by default in the footer. HUD's advertising guidelines in 24 CFR Part 109 were removed in
1996 as nonbinding guidance ([P] Federal Register), so no federal regulation currently mandates the logo
or statement on a broker's website. The statement is near-universal on brokerage sites and recommended,
so a missing one is a warning, not a blocker. The fair housing poster must be displayed at brokers'
places of business (24 CFR 110.10, [P]); that is outside the website.

`EHO-WEBSITE-MANDATE` (unverified, info): whether any of CA, TX, FL, NY or WA requires the logo or
statement on websites specifically. None was found in the rules reviewed, so the broker confirms it. If
a state requires it, the statement stops being optional for that client.

## State protected classes

`CA-PROTECTED-CLASSES`, `TX-PROTECTED-CLASSES`, `FL-PROTECTED-CLASSES`, `NY-PROTECTED-CLASSES`,
`WA-PROTECTED-CLASSES` (unverified, info): states and cities may protect more classes than the Act's
seven (for example source of income, sexual orientation, gender identity). The research gives no state
lists for CA, TX, FL or WA; New York's Human Rights Law applies in New York. The broker confirms which
classes the site's copy and ads must respect. Local source-of-income protections also vary by city and
state, and rental ads would need a jurisdiction lookup the engine does not have.

## Not relied on

HUD's 1995 "Achtenberg memo" with word-by-word examples could not be retrieved; nothing here relies on it.
