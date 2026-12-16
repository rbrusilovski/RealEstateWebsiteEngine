---
title: MLS, IDX display and the agent's own listings
summary: "Why IDX content needs the MLS disclaimer, icon, copyright notice and listing-firm attribution and must hide confidential fields and compensation offers; how the strict default MLS profile works; and the rules for sold claims, status labels, photo rights and keeping listings and statistics current."
sources:
  - title: "NNRMLS Rules and Regulations (effective 2025-08-20), IDX §12, VOW §13-14"
    url: https://members.nnrmls.com/wp-content/uploads/2025/09/NNRMLS_Rules_and_Regs-Current.pdf
    evidence_label: P
    retrieved: 2026-12-15
  - title: "NAR, Multiple listing options for sellers"
    url: https://www.nar.realtor/about-nar/policies/multiple-listing-options-for-sellers
    evidence_label: P
    retrieved: 2026-12-15
  - title: "Inman, 2025-12-17, NAR in 2025: staff shakeups, risk reduction and policy moves"
    url: https://www.inman.com/2025/12/17/nar-in-2025-staff-shakeups-risk-reduction-and-policy-moves/
    evidence_label: S
    retrieved: 2026-12-15
  - title: "Pinnacle Real Estate Academy, NAR's MLS policy overhaul (changes coming January 2026)"
    url: https://pinnaclerealestateacademy.com/nars-historic-mls-policy-overhaul-18-major-changes-coming-january-2026
    evidence_label: S
    retrieved: 2026-12-15
  - title: "NAR, Code of Ethics Article 12"
    url: https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12
    evidence_label: P
    retrieved: 2026-12-15
  - title: "22 TAC §535.155, Advertisements (Texas listing status)"
    url: https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-535-155
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §3.1-§3.3 (listings), §4.7 (IDX compensation), §8 (Listings, Content quality) and §10 items 5 and 6, the NNRMLS rules and the NAR pages above; confirm the IDX display items, the strict default values and the 10-day and 90-day staleness windows. Each client's own MLS rules still win."
rule_ids:
  - IDX-DISCLAIMER
  - IDX-MLS-ICON
  - IDX-LISTING-FIRM
  - IDX-COPYRIGHT
  - IDX-NO-CONFIDENTIAL
  - IDX-NO-COMPENSATION
  - MLS-LAST-UPDATED
  - MLS-NAR-2026-CHANGES
  - NAR-12-7
  - NAR-12-7-UNMARKED
  - LISTING-SOLD-ROLE
  - LISTING-SOLD-ROLE-UNMARKED
  - LISTING-STATUS-LABEL
  - LISTING-STATUS-LABEL-UNMARKED
  - LISTING-MLS-PHOTO-RIGHTS
  - LISTING-STATUS-STALE
  - TX-LISTING-STATUS-STALE
  - STAT-STALE
---
# MLS, IDX display and the agent's own listings

Compliance checklist for review by your broker of record. Not legal advice.

Listings are governed by the client's MLS, not by the engine. IDX (Internet Data Exchange) lets MLS
participants display each other's active listings on their own sites under MLS rules; VOW (Virtual
Office Website) is heavier and out of scope for v1. The NNRMLS rules (effective 2025-08-20, [P]) are used
as one concrete, current example; individual MLSs differ.

## MLS profiles

Each client names an MLS profile (`mls.profile` in `site.yaml`); absent means `strict-default`
(`data/compliance/mls/_strict-default.yaml`), which takes the strictest values the research found.
`mls/example-nnrmls.yaml` is an example profile, not a statement of any MLS's current rules. The IDX
rules below live once, in the strict default, and take their values from the client's profile.

## IDX display rules

- `IDX-DISCLAIMER`: every IDX block shows the MLS disclaimer: the profile's exact text, otherwise one with
  "deemed reliable but not guaranteed". Typical disclaimers also say IDX is for consumers' personal,
  non-commercial use and carry a source disclosure and scraping notice.
- `IDX-MLS-ICON`: the MLS icon and explanation on the first page showing listing content; the icon on
  thumbnails.
- `IDX-COPYRIGHT`: the exact MLS copyright notice on detail pages.
- `IDX-LISTING-FIRM`: the listing firm is identified in a reasonably prominent location, in type not
  smaller than the median type used for listing data (the size is a Phase 3 measure); detail pages show
  the listing participant's company name, e-mail or phone; the site owner's branding does not appear
  inside another firm's listing body.
- `IDX-NO-CONFIDENTIAL`: confidential fields (showing instructions, security information) and the
  listing agreement type are not shown.
- `IDX-NO-COMPENSATION`: no offer of compensation from listing brokers to buyer brokers is shown (see
  [NAR settlement](nar-settlement.md)).

Other display rules from the same source that the engine's data does not check yet: listings only from
MLSs where the participant has rights; seller opt-outs honoured; no expired or cancelled listings; sold
data up to 3 years if the MLS provides it; listings selected only on objective criteria; no modification
of other participants' content; refresh at least every 12 hours; AVMs and third-party comments disabled
when a seller requires it; a contact method for accuracy complaints.

## Checklist items for the client's MLS

- `MLS-LAST-UPDATED` (unverified, info): many MLSs require a visible "last updated" timestamp, but it was
  not found in the example MLS's rules. The strict default keeps it on (harmless and useful) and the
  broker confirms the MLS's own requirement and wording.
- `MLS-NAR-2026-CHANGES` (unverified, info): NAR repealed its "no commingling" rule in June 2025 and in
  November 2025 voted to let MLSs give access to non-REALTORS® ([S]). A secondary source reports changes
  effective January 2026 that remove national limits on IDX display rights and leave more to each MLS;
  the exact list was not confirmed on nar.realtor. The broker confirms how the client's MLS adopted them.

The Clear Cooperation Policy remains: a listing goes into the MLS within one business day of public
marketing. Since 2025-03-25 sellers may choose "office exclusive" or "delayed marketing" with a signed
seller certification ([P] NAR). An agent may not publicly market a listing on their own site before it is
in the MLS.

## The agent's own listings and sold showcase

Agents without a feed may advertise their own listings (with seller authority) and closed transactions
they took part in (Standards of Practice 12-4 and 12-7, [P]).

- `NAR-12-7` (blocker): only a broker who took part in the transaction as listing or cooperating broker
  may claim a property as "sold"; a sale the agent closed at a prior firm says so.
- `LISTING-SOLD-ROLE` (blocker): every sold property states the client's role (listing side, buyer side
  or both).
- `LISTING-STATUS-LABEL` (blocker): a closed or pending listing shows its current status, so it is not
  advertised as available (22 TAC §535.155(d)(14); Standard of Practice 12-8).
- `NAR-12-7-UNMARKED`, `LISTING-SOLD-ROLE-UNMARKED` and `LISTING-STATUS-LABEL-UNMARKED` (confirm): the
  engine's template puts each listing card in a `data-re-listing` mark inside a `data-re-listing-group` that
  also holds any heading or ribbon over the cards, and a marked card is judged by the three rules above on its
  own text plus its group's heading or ribbon (a "Recently sold" heading counts for every card in the group).
  A listing named in unmarked text, a listing page with no marks included, is read two ways, its own block and
  the whole page; a marked card outside every group also gets `NAR-12-7-UNMARKED` when a sold word near its
  active or pending listing is only in the page text around it. When only one reading has the problem (a
  "Recently sold" heading elsewhere on the page over an active listing, a status label or role statement
  elsewhere on the page but not in the listing's block, a closed listing shown as sold by a heading with its
  role stated only elsewhere), which listing the text speaks of depends on a scope the page does not mark, so
  the engine reports the twin confirm instead of the blocker; a problem under both readings is the blocker
  itself. So on such a page any sold word anywhere puts an unmarked active listing before the broker as a
  confirm. Mark the cards and group as the template does, or have the broker of record confirm the page and
  acknowledge it in `site.yaml` `compliance.acknowledged` with a `target` naming the page.
- `LISTING-MLS-PHOTO-RIGHTS` (unverified, info): a listing whose photos come from the MLS is listed for
  the broker. Most MLS rules claim copyright in the listing compilation and the terms differ per MLS;
  the safest default is the client's own photos and copy.

## Keeping it current

- `TX-LISTING-STATUS-STALE` (warn, Texas): in Texas, advertising a property 10 or more days after closing
  without its current status is misleading (22 TAC §535.155(d)(14), [P]); offering a listing more than 10
  days after the listing agreement ends is misleading too (§535.155(d)(15)).
- `LISTING-STATUS-STALE` (warn, every other state): an active or pending listing not updated 10 or more
  days after its status date may show a status that is no longer current; Standard of Practice 12-8 asks
  that websites be kept current.
- `STAT-STALE` (warn): a statistic or market report whose data is more than 90 days old is outdated
  content under the same standard.
