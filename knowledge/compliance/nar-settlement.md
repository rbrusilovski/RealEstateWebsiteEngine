---
title: NAR settlement effects on websites
summary: "What the NAR settlement (effective 2024-08-17) changed for websites: no other broker's compensation offer in IDX displays, no \"free to buyers\" copy, and written buyer agreements before touring."
sources:
  - title: "eSEOspace, NAR settlement website changes (summary of NAR FAQs)"
    url: https://eseospace.com/blog/nar-settlement-website-changes/
    evidence_label: S
    retrieved: 2026-12-15
  - title: "NNRMLS Rules and Regulations (effective 2025-08-20), §6.B, §6.C, §12.G"
    url: https://members.nnrmls.com/wp-content/uploads/2025/09/NNRMLS_Rules_and_Regs-Current.pdf
    evidence_label: P
    retrieved: 2026-12-15
  - title: "NAR, Code of Ethics Article 12, Standard of Practice 12-1"
    url: https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §4.7 (NAR settlement), §4.3 (12-1), §3.1 (IDX display rules) and §10 item 4, the NNRMLS sections and the Article 12 page; check whether NAR's own settlement FAQ can now be read, since the FAQ numbers come from a secondary summary."
rule_ids:
  - NAR-12-1
  - IDX-NO-COMPENSATION
---
# NAR settlement effects on websites

Compliance checklist for review by your broker of record. Not legal advice.

The settlement took effect on 2024-08-17, with final court approval on 2024-11-26. NAR's FAQ could not be
fetched; its points come from a secondary summary ([S]), and an MLS rule text (NNRMLS, [P]) confirms the
IDX prohibition.

## What changed

- Offers of compensation to buyer brokers may not be made in the MLS, and MLSs may not filter by
  compensation.
- IDX and VOW displays may not show other brokers' compensation offers; a listing broker may advertise
  potential compensation sharing for its own exclusive listings.
- Written buyer agreements are required before touring a home (including live virtual tours for a
  remote buyer); compensation must be objectively ascertainable, not open-ended. Open houses hosted for
  the seller don't require one.

## Rules

- `IDX-NO-COMPENSATION` (blocker): no IDX block shows another broker's offer of compensation to buyer
  brokers. The client's own compensation policy text appears only if the client opts in and the MLS
  allows it, outside IDX. See also [MLS and IDX display](mls-idx-display.md).
- `NAR-12-1` (confirm): copy does not call a buyer's or seller's services "free" ("free", "no cost to
  you", "seller pays") unless the brokerage receives no compensation from any source (Standard of
  Practice 12-1, [P]). After the settlement, buyer-broker compensation is negotiated with the buyer, so
  "our services are free to buyers" conflicts with 12-1. The linter flags it for the broker; it does not
  rewrite it.

## The buyer page

The engine provides a buyer page module explaining that a written agreement is signed before touring and
that compensation is negotiable, in wording the client and broker approve; that content is the
client's and broker's responsibility.
