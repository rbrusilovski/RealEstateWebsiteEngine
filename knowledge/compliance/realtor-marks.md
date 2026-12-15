---
title: REALTOR® marks and NAR Code Article 12 identity rules
summary: "How the REALTOR® term and Block R logo may be used, why the linter checks case, adjacency, descriptors and the definition footnote, and the Article 12 rules on firm name and states of licensure."
sources:
  - title: "NAR, Membership Marks Manual (2021-12-23)"
    url: https://www.nar.realtor/sites/default/files/documents/2021-membership-marks-manual-2021-12-23.pdf
    evidence_label: P
    retrieved: 2026-12-15
  - title: "NAR, Code of Ethics Article 12"
    url: https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §4.3 (findings and engine requirements) and §8 (Identity and licensing), the Membership Marks Manual and the Article 12 page; confirm the mark rules, the 20 px minimum and half-width isolation space, and Standards of Practice 12-5 and 12-9."
rule_ids:
  - REALTOR-CASE
  - REALTOR-ADJACENT
  - REALTOR-DESCRIPTOR
  - REALTOR-FOOTNOTE
  - REALTOR-BLOCK-R
  - REALTOR-BLOCK-R-SIZE
  - REALTOR-NON-MEMBER
  - NAR-12-5
  - NAR-12-9
---
# REALTOR® marks and NAR Code Article 12 identity rules

Compliance checklist for review by your broker of record. Not legal advice.

## Article 12 in one paragraph

NAR Code of Ethics Article 12 asks for honest, truthful communications, a true picture in advertising
and professional status that is readily apparent ([P] NAR). Its Standards of Practice that a website
touches: 12-1 "free" claims ([NAR settlement](nar-settlement.md)), 12-4 no advertising without authority,
12-5 firm name, 12-7 "sold" claims and 12-8 keeping websites current ([MLS and IDX
display](mls-idx-display.md)), 12-9 firm name and states of licensure, 12-10 no deceptive framing,
manipulation, metatags, unattributed content or misleading images ([altered images](altered-images.md)),
12-11 data sharing disclosure ([privacy](privacy.md)), 12-12 no misleading URLs or domains, 12-13 only
designations legitimately held.

- `NAR-12-5`: a REALTOR®'s advertising shows the firm's name clearly (or via a link to the required
  disclosures).
- `NAR-12-9`: a firm's website shows the firm name and the state(s) where it is licensed; an agent's
  website shows the firm name and the agent's state(s) of licensure. The engine shows both on every
  REALTOR® client's site.

## The REALTOR® term

From NAR's Membership Marks Manual ([P]):

- `REALTOR-CASE`: REALTOR® is written in capital letters with the ® where possible, never all lower case
  in text. Domain names and e-mail addresses may use lower case and drop the ®.
- `REALTOR-ADJACENT`: the term sits next to the member's or the brokerage's name, set off with
  punctuation ("Sarah Rodriguez, REALTOR®"). It is not an occupational term: apply the "member test", and
  use "real estate agent" or "real estate professional" for the occupation.
- `REALTOR-DESCRIPTOR`: no descriptive words go with it ("Top Chicago REALTOR®", "my REALTOR®").
- `REALTOR-FOOTNOTE`: the definition ("member of the National Association of REALTORS®") appears at the
  bottom of the page where the term is first used; the engine inserts it.

Case, adjacency and descriptor findings are `confirm` flags for the broker to read; a missing footnote
is a blocker.

## The Block R logo

- `REALTOR-BLOCK-R`: only from the official file, unaltered, same color block and identifier. The
  engine allows the logo only when the client uploads the official file.
- `REALTOR-BLOCK-R-SIZE` (Phase 3 measure): at least 20 px, with isolation space of half the block's
  width on every side.

## Members only

`REALTOR-NON-MEMBER`: only members in good standing use the term or the logo. A client whose
`is_realtor_member` is false gets neither; the site says "real estate agent" or "real estate
professional" instead.
