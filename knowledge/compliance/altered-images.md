---
title: Digitally altered listing images (California AB 723, NAR 12-10)
summary: "Why a virtually staged or digitally altered listing image needs an adjacent label and a link to the unaltered original: a legal requirement (blocker) in California, a warning elsewhere under NAR's misleading-images standard."
sources:
  - title: "AB 723 (Ch. 497, Stats. 2025), adding Business and Professions Code §10140.8, bill page"
    url: https://calmatters.digitaldemocracy.org/bills/ca_202520260ab723
    evidence_label: P
    retrieved: 2026-12-15
  - title: "BuildMyListing, AB 723 compliance guide (effective date)"
    url: https://buildmylisting.com/ab-723-compliance-guide
    evidence_label: S
    retrieved: 2026-12-15
  - title: "NAR, Code of Ethics Article 12, Standard of Practice 12-10 (misleading images)"
    url: https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §4.8 (findings and engine requirements), §8 (Listings) and §10 item 9, the AB 723 bill page and the Article 12 page; confirm the definition of a digitally altered image and whether a primary source now states the effective date."
rule_ids:
  - ALTERED-IMAGE
  - CA-ALTERED-IMAGE
  - CA-ALTERED-IMAGE-UNMARKED
  - CA-AB723-EFFECTIVE-DATE
---
# Digitally altered listing images

Compliance checklist for review by your broker of record. Not legal advice.

## California: AB 723

AB 723 was chaptered on 2025-10-10 as Ch. 497, Stats. 2025, adding B&P §10140.8 ([P] bill page). A broker
or salesperson (or someone acting for them) who includes a digitally altered image in advertising for a
property sale must disclose the alteration reasonably conspicuously on or adjacent to the image, with
access (a link, URL or QR code) to the unaltered image. On websites they control, the unaltered versions
must be included or linked.

"Digitally altered" means adding, removing or changing elements: furniture, fixtures, flooring, walls,
paint, landscape, views, utility poles, neighboring properties and the like. Basic edits (lighting, white
balance, color correction, cropping, straightening, exposure) are not alterations.

- `CA-ALTERED-IMAGE` (blocker, California): an altered image carries a "Virtually staged / digitally altered"
  label and a link to the original next to it. The engine reads "next to it" from the `data-re-altered`
  container (such as the image's `<figure>`): the label and the link must be inside it, wherever else the page
  shows them.
- `CA-ALTERED-IMAGE-UNMARKED` (confirm, California): the engine's template puts each altered image, its label
  and its original link in one container (such as a `<figure>`) marked `data-re-altered`, judged by
  `CA-ALTERED-IMAGE`. For an altered image outside such a container the engine reads the image's own block and
  the whole page: a label or link missing from the whole page is still `CA-ALTERED-IMAGE`, but one that is
  elsewhere on the page and not in the image's block may not be adjacent to it, so the engine reports this
  confirm. A caption in an unmarked `<figure>` is such a case: it is not the image's own block. Use the
  container as the template does, or have the broker of record confirm the placement and acknowledge it in
  `site.yaml` `compliance.acknowledged` with a `target` naming the page.
- `CA-AB723-EFFECTIVE-DATE` (unverified, info): the date from which the rule applies is taken as
  2026-01-01, California's default for new statutes, from secondary sources ([S]); the bill page read
  does not state it, so the broker confirms it.

## Everywhere else: NAR 12-10

`ALTERED-IMAGE` (warn, every state except California): the same label and original link. NAR Standard of
Practice 12-10 bars misleading images nationally ([P]), so the engine applies the California pattern in
all states as best practice, and blocks only in California. It reads scope the same way and keeps its id
outside the container: a label or link that is only elsewhere on the page gives this warn, with
`evidence.reading: 'unmarked'` in the report.

## How the engine handles images

Every listing image carries an `altered` flag and an `original_url`. When `altered` is true, the site
renders the label and the link next to the image, inside one `<figure>` marked `data-re-altered`. The engine never AI-generates or alters property photos
itself.
