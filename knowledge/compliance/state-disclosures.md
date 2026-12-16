---
title: State license advertising disclosures (CA, TX, FL, NY, WA)
summary: "What each supported state requires a licensee's website to show: brokerage identity and placement, license numbers and license-type labels, team-name terms, size and prominence rules, and required homepage links and notices."
sources:
  - title: "DRE RE 559, Licensee advertising guidelines"
    url: https://dre.ca.gov/files/pdf/forms/re559.pdf
    evidence_label: P
    retrieved: 2026-12-15
  - title: "DRE RE 27, Real estate advertising"
    url: https://www.dre.ca.gov/files/pdf/re27.pdf
    evidence_label: P
    retrieved: 2026-12-15
  - title: "22 TAC §535.155, Advertisements"
    url: https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-535-155
    evidence_label: P
    retrieved: 2026-12-15
  - title: "22 TAC §531.20, Information About Brokerage Services"
    url: https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-531-20
    evidence_label: P
    retrieved: 2026-12-15
  - title: "22 TAC §531.18, Consumer Information"
    url: https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-531-18
    evidence_label: P
    retrieved: 2026-12-15
  - title: "TREC, TREC's advertising rules: what you need to know"
    url: https://www.trec.texas.gov/article/trecs-advertising-rules-what-you-need-know
    evidence_label: P
    retrieved: 2026-12-15
  - title: "Fla. Admin. Code 61J2-10.025, Advertising"
    url: https://www.law.cornell.edu/regulations/florida/Fla-Admin-Code-Ann-R-61J2-10-025
    evidence_label: P
    retrieved: 2026-12-15
  - title: "Fla. Admin. Code 61J2-10.026, Team or group advertising"
    url: https://www.law.cornell.edu/regulations/florida/Fla-Admin-Code-Ann-R-61J2-10-026
    evidence_label: P
    retrieved: 2026-12-15
  - title: "19 NYCRR §175.25, Advertising"
    url: https://www.law.cornell.edu/regulations/new-york/19-NYCRR-175.25
    evidence_label: P
    retrieved: 2026-12-15
  - title: "NY Department of State, fair housing guidance for real estate license holders"
    url: https://dos.ny.gov/system/files/documents/2021/08/fair-housing-guidance-for-re-lic-holders.pdf
    evidence_label: P
    retrieved: 2026-12-15
  - title: "NYSAR, January 2025 legal update"
    url: https://www.nysar.com/wp-content/uploads/2025/01/2025_NYSAR_January_Legal_Update.pdf
    evidence_label: S
    retrieved: 2026-12-15
  - title: "WAC 308-124B-210, Advertising"
    url: https://lawfilesext.leg.wa.gov/law/WAC/WAC%20308%20%20TITLE/WAC%20308%20-124B%20CHAPTER/WAC%20308%20-124B-210.htm
    evidence_label: P
    retrieved: 2026-12-15
  - title: "Washington DOL, Real estate advertising guidelines"
    url: https://dol.wa.gov/sites/default/files/2023-03/real-estate-advertising-guidelines.pdf
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §4.2 (findings and engine requirements), §8 (Identity and licensing) and §9 (per-state disclosure table), §10 item 3, and each state's pages above; confirm every label, term list, size and placement."
rule_ids:
  - CA-TEAM-NAME
  - CA-IDENTITY
  - CA-LICENSE-NUMBER
  - CA-TEAM-LICENSE
  - CA-LICENSE-NUMBER-SIZE
  - CA-BROKER-PROMINENCE
  - TX-TEAM-NAME
  - TX-IDENTITY
  - TX-BROKER-NAME-SIZE
  - TX-IABS-LINK
  - TX-CPN-LINK
  - TX-IABS-LINK-SIZE
  - TX-CPN-LINK-SIZE
  - TX-LICENSE-TITLE
  - TX-LICENSE-TITLE-UNMARKED
  - FL-TEAM-NAME
  - FL-IDENTITY
  - FL-IDENTITY-UNMARKED
  - FL-TEAM-NAME-SIZE
  - NY-TEAM-NAME
  - NY-IDENTITY
  - NY-HOUSING-NOTICE
  - NY-HOUSING-NOTICE-PLACEMENT
  - NY-BROKER-SITE-LINK
  - NY-LICENSE-TYPE
  - NY-LICENSE-TYPE-UNMARKED
  - NY-LICENSE-TYPE-WORDING
  - NY-REASONABLE-ACCOMMODATION-LINK
  - NY-SOP-POSTING
  - WA-TEAM-NAME
  - WA-IDENTITY
---
# State license advertising disclosures

Compliance checklist for review by your broker of record. Not legal advice.

State rules conflict ("associates" is allowed in a California team name but banned in Texas and New
York), so each state is its own data file (`data/compliance/states/<ST>.yaml`). Team names are checked
at onboarding (`intake validate`) and again on `site.yaml`; the build is refused until a banned team name
is resolved. Size and prominence rules need computed styles, which Phase 3's browser harness measures;
until then they are listed for the broker to confirm.

## California (DRE)

A website owned or controlled by the licensee is "first point of contact" material (B&P 10140.6(b),
Reg. 2773) ([P] DRE RE 559, RE 27).

- `CA-IDENTITY`: every page shows the responsible broker's identity and the licensee's name or team name
  (B&P 10140.6(b), 10015.4; Reg. 2773).
- `CA-LICENSE-NUMBER`: wherever a licensee is named, the page shows that licensee's eight-digit license
  number; the broker's number is optional.
- `CA-LICENSE-NUMBER-SIZE` (Phase 3 measure): the license number is in a font no smaller than the
  smallest type used in the material.
- `CA-TEAM-NAME`: a team name includes a team member's surname with "team", "group" or "associates" and
  does not include "broker" or "brokerage" (B&P 10159.6–10159.7).
- `CA-TEAM-LICENSE`: a page showing the team name also shows the name and license number of at least one
  team member.
- `CA-BROKER-PROMINENCE` (Phase 3 measure): on a team or salesperson-DBA site the responsible broker's
  identity is at least as prominent as the team name or DBA.

## Texas (TREC)

- `TX-IDENTITY`: the ad names the license holder or team placing it and the broker's name, in a readily
  noticeable place; no explicit every-page rule was found (22 TAC §535.155).
- `TX-BROKER-NAME-SIZE` (Phase 3 measure): the broker's name is at least half the size of the largest
  contact information for any agent or team; for a logo, the broker's name is inside it
  (§535.155(a)(2)).
- `TX-IABS-LINK` and `TX-IABS-LINK-SIZE`: a homepage link in a readily noticeable place labelled exactly
  "Texas Real Estate Commission Information About Brokerage Services" (at least 10 pt) or "TREC
  Information About Brokerage Services" (at least 12 pt) (22 TAC §531.20).
- `TX-CPN-LINK` and `TX-CPN-LINK-SIZE`: the same for "Texas Real Estate Commission Consumer Protection
  Notice" (at least 10 pt) or "TREC Consumer Protection Notice" (at least 12 pt) (22 TAC §531.18). The
  label sizes are Phase 3 measures; the label text is checked now.
- `TX-TEAM-NAME`: a team name must not imply an independent brokerage ("brokerage", "company",
  "associates"); TREC's article says team names end in "team" or "group" and are registered before use.
- `TX-LICENSE-TITLE`: a sales agent is not called "broker"; associated brokers use "associated broker"
  or "broker associate"; titles such as owner, president or CEO that imply a sales agent runs the
  brokerage are misleading, including in a URL.
- `TX-LICENSE-TITLE-UNMARKED` (confirm): the engine's template shows each licensee's title in a marked `title`
  identity part next to their name, and a prohibited label in the sales agent's marked parts, or forming the
  whole first segment after the name ("Maren Okafor, Broker"), is `TX-LICENSE-TITLE`. Any other prohibited
  label on a page that names the sales agent, outside the marked identity parts and the brokerage and team
  names, may be the agent's title or describe someone or something else, so the engine reports this confirm. A
  marked title or license-type part that belongs to no licensee, or a licensee part naming no person on the
  site, is not trusted as marked: its text stays in the page text this confirm reads. Mark titles as the
  template does (a sponsoring broker's label goes inside the brokerage part), or have the broker of record
  confirm the page and acknowledge it in `site.yaml` `compliance.acknowledged` with a `target` naming the
  page.

Texas listing-status rules (`TX-LISTING-STATUS-STALE`) are in [MLS and IDX display](mls-idx-display.md).

## Florida (FREC)

- `FL-IDENTITY`: every ad includes the licensed name of the brokerage firm, so reasonable persons know
  they deal with a licensee; on internet ads it is adjacent to or immediately above or below each point
  of contact information (61J2-10.025(1), (3)(a)). A licensee's name uses at least the last name as
  registered. No license-number requirement appears in the rule text reviewed.
- `FL-IDENTITY-UNMARKED` (confirm): the engine's template wraps each contact point and the brokerage name in a
  `data-re-contact-area` (or an identity line), judged by `FL-IDENTITY`. For a contact point outside every
  contact area the engine reads the contact point's own block and the whole page: a brokerage name missing
  from the whole page is still `FL-IDENTITY`, but one shown elsewhere on the page and not in the contact
  point's block may not be adjacent to it, so the engine reports this confirm. Use contact areas as the
  template does, or have the broker of record confirm the placement and acknowledge it in `site.yaml`
  `compliance.acknowledged` with a `target` naming the page.
- `FL-TEAM-NAME`: a team name may use "team" or "group" and may not include Agency, Associates,
  Brokerage, Brokers, Company, Corporation, Corp., Inc., LLC, LP, LLP, Partnership, Properties, Property,
  Real Estate, Realty or similar terms (61J2-10.026).
- `FL-TEAM-NAME-SIZE` (Phase 3 measure): the team name is not in larger print than the brokerage name.

## New York (DOS)

Websites are advertising. Agent and team websites need the supervising broker's authorization and stay
under supervision.

- `NY-IDENTITY`: every page, including search-result pages, shows the broker or brokerage name with the
  full address or telephone number (19 NYCRR §175.25(c)(1)–(2), (d)(3)(ii)).
- `NY-BROKER-SITE-LINK`: the homepage links to the supervising broker's website, if it has one
  (§175.25(d)(3)(ii)).
- `NY-LICENSE-TYPE`: the license type is stated accurately; "sales associate", "licensed sales agent"
  and plain "broker" for an associate broker are prohibited (abbreviations are fine).
- `NY-LICENSE-TYPE-UNMARKED` (confirm): read like `TX-LICENSE-TITLE-UNMARKED`. A prohibited label in the
  licensee's marked `license-type` or `title` part, or forming the first segment after the name, is
  `NY-LICENSE-TYPE`; another prohibited label on a page naming the licensee, outside every marked identity
  part (another licensee's included) and the brokerage and team names, is this confirm. Mark license types as
  the template does, or have the broker of record confirm the page and acknowledge it in `site.yaml`
  `compliance.acknowledged` with a `target` naming the page.
- `NY-LICENSE-TYPE-WORDING` (checklist): each licensee's correct license type is stated, with the full
  licensed name when a nickname is used, and non-brokerage phone numbers are labelled (cell, desk). The
  engine checks only the prohibited labels.
- `NY-TEAM-NAME`: a team name includes "team" and may not include "associate", "realty" or "group"; team
  ads naming unlicensed people say who is licensed (§175.25(e)).
- `NY-HOUSING-NOTICE`: the NYS Housing and Anti-Discrimination Notice is prominently displayed on the
  licensee's website (19 NYCRR §175.29, per DOS guidance, [P]).
- `NY-HOUSING-NOTICE-PLACEMENT` (secondary, Phase 3 measure): NYSAR says the homepage link should be
  "above the fold" ([S]), so this is at most a `confirm`.
- `NY-REASONABLE-ACCOMMODATION-LINK` and `NY-SOP-POSTING` (unverified, info): NYSAR reports a homepage
  link to the Reasonable Accommodation/Modification notice and posting of Standardized Operating
  Procedures (RPL §442-H) on public websites, including agents' and teams' sites. The notice's citation
  (9 NYCRR 466) and the exact SOP website mechanics come from secondary sources only, so the broker
  confirms both. DOS consent orders cited fines of $500–$6,000 for missing website disclosures ([S]).

## Washington (DOL)

- `WA-IDENTITY`: all advertising, including web pages, includes the firm name or licensed assumed name
  (WAC 308-124B-210(1)); DOL guidance says every viewable page should include the firm's and the
  broker's licensed names, and social media disclosures should be no more than one click away. No
  license-number requirement was found.
- `WA-TEAM-NAME`: a broker using another name, title or brand displays the firm's licensed name clearly
  and conspicuously with it, does not use terms suggesting a separate entity ("Inc.", "LLC", "firm",
  "company") or a firm or office ("realty", "realtors", "real estate"), and needs advance written
  approval from the designated broker.

## Other states

A state without a file gets the federal-only profile and "manual review required"; see
[overview](overview.md).
