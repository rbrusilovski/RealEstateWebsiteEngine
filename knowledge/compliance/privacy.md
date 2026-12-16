---
title: Privacy policy and tracking (CalOPPA, CCPA, NAR 12-11)
summary: "Why every site needs a privacy policy that says whether lead data is shared or sold (NAR Standard of Practice 12-11, checked from Phase 6), what CalOPPA requires of it, and when the CCPA module matters."
sources:
  - title: "NAR, Code of Ethics Article 12, Standard of Practice 12-11"
    url: https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12
    evidence_label: P
    retrieved: 2026-12-15
  - title: "Cal. Bus. & Prof. Code §22575 (CalOPPA)"
    url: https://law.justia.com/codes/california/code-bpc/division-8/chapter-22/section-22575/
    evidence_label: P
    retrieved: 2026-12-15
  - title: "CPPA, CCPA monetary thresholds (CPI adjustment)"
    url: https://www.cppa.ca.gov/regulations/cpi_adjustment.html
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §4.6 (privacy and tracking), §4.3 (12-11), §8 (Privacy and accessibility) and §10 item 7, and the three pages above; confirm the CalOPPA items, the CCPA revenue thresholds and the non-revenue criteria wording."
rule_ids:
  - NAR-12-11
---
# Privacy policy and tracking

Compliance checklist for review by your broker of record. Not legal advice.

This note is context for Phase 6, which generates the legal pages. In Phase 2 its one rule is listed for
the broker, not checked.

## NAR Standard of Practice 12-11

`NAR-12-11` (checked from Phase 6 by `compliance.legal-pages`): a REALTOR® who collects consumer
information online discloses whether that information will be shared with or sold to others ([P] NAR).
The site's privacy policy carries that statement.

## CalOPPA

Any operator of a commercial website collecting personal information from California consumers must
conspicuously post a privacy policy listing the categories collected and the third parties they are
shared with, any review or correction process, how changes are notified, its effective date, how the site
responds to Do Not Track signals, and whether third parties collect activity across sites (Cal. B&P
§22575, [P]). There is no size threshold, so it applies to virtually every agent site that collects leads
from Californians. The engine generates a CalOPPA-covering privacy policy for every site, in all states.

## CCPA/CPRA

The CCPA applies to businesses over the revenue threshold ($26,625,000 for 2025–2026; $28,488,750 from
2027-01-01) or meeting other criteria ([P] CPPA). The other criteria (for example buying, selling or
sharing personal information of 100,000 or more consumers, or deriving 50% or more of revenue from
selling or sharing it) were not re-read on the primary page, so their wording is unverified. Most solo
agents fall below; large teams and brokerages, and anyone selling or sharing lead data, need review. The
engine's CCPA module (notice at collection, "Do Not Sell or Share" link, Global Privacy Control handling)
activates when the client declares they meet a threshold or use ad pixels.

## Tracking

Analytics default to privacy-preserving (cookieless or first-party) with no third-party ad pixels. Adding
pixels is an explicit opt-in that triggers a consent banner and a privacy-policy update.
