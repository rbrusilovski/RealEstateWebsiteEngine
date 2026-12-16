---
title: Calls, texts and e-mail consent (TCPA, 10DLC, CAN-SPAM)
summary: "Why every lead form that collects a phone number needs a separate, unchecked, texts-only consent box with its disclosure, what TCPA prior express written consent means, what 10DLC wording is unconfirmed, and what CAN-SPAM asks of newsletters."
sources:
  - title: "47 CFR §64.1200 Delivery restrictions (TCPA rules)"
    url: https://www.law.cornell.edu/cfr/text/47/64.1200
    evidence_label: P
    retrieved: 2026-12-15
  - title: "Twilio, Error 30925 (10DLC campaign rejected: opt-in)"
    url: https://www.twilio.com/docs/api/errors/30925
    evidence_label: P
    retrieved: 2026-12-15
  - title: "Twilio changelog, U.S. A2P 10DLC campaign registration: Privacy Policy and Terms URL fields"
    url: https://www.twilio.com/en-us/changelog/-u-s--a2p-10dlc--campaign-registration---privacy-policy---terms-
    evidence_label: P
    retrieved: 2026-12-15
  - title: "Wiley, 11th Circuit vacates FCC's one-to-one TCPA consent rule"
    url: https://www.wiley.law/alert-UPDATE-11th-Circuit-Vacates-FCCs-One-to-One-TCPA-Consent-Rule
    evidence_label: S
    retrieved: 2026-12-15
  - title: "Inside Privacy, Maryland and Florida update their telemarketing laws"
    url: https://www.insideprivacy.com/advertising-marketing/tcpa/maryland-and-florida-update-their-telemarketing-laws/
    evidence_label: S
    retrieved: 2026-12-15
  - title: "FTC, CAN-SPAM Act: A Compliance Guide for Business"
    url: https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business
    evidence_label: P
    retrieved: 2026-12-15
last_checked: 2026-12-15
confidence: primary
verify_note: "Re-read niche report §4.5 (findings and engine requirements), §8 (Leads and consent) and §10 item 8, 47 CFR §64.1200, the Twilio pages and the FTC guide; confirm the consent box rules, the disclosure items and whether a primary carrier document now states the 10DLC wording."
rule_ids:
  - CONSENT-SMS-UNCHECKED
  - CONSENT-SMS-SEPARATE
  - CONSENT-SMS-DISCLOSURE
  - CONSENT-SMS-DISCLOSURE-UNMARKED
  - CONSENT-10DLC-WORDING
  - TCPA-WRITTEN-CONSENT
  - CAN-SPAM-POSTAL-ADDRESS
---
# Calls, texts and e-mail consent

Compliance checklist for review by your broker of record. Not legal advice.

## The SMS consent box on lead forms

Every lead form that collects a phone number renders an optional SMS/call consent checkbox. The check
reads the form markup described in `docs/contracts/compliance-markup.md`.

- `CONSENT-SMS-UNCHECKED`: the box starts unchecked and is not required to send the form. Carriers reject
  10DLC campaigns whose opt-in box is pre-checked ([P] Twilio error 30925), and TCPA consent may not be a
  condition of purchase ([P] 47 CFR §64.1200(f)(9)).
- `CONSENT-SMS-SEPARATE`: it is its own texts-only box. Agreeing to the terms of use or the privacy policy
  does not count as SMS consent ([P] Twilio), so the SMS box is never combined with terms or privacy
  acceptance.
- `CONSENT-SMS-DISCLOSURE`: next to the box, a disclosure names the business that will text, says
  consent is not a condition of purchase, and links to the privacy policy and the SMS terms. Since
  2026-02-18 Twilio's campaign registration has dedicated Privacy Policy URL and Terms URL fields ([P]).
- `CONSENT-SMS-DISCLOSURE-UNMARKED` (confirm): the engine's template marks the disclosure
  `data-re-consent-disclosure` inside the form, and a marked disclosure is judged by `CONSENT-SMS-DISCLOSURE`.
  Without the mark the engine reads the SMS box's own block with its label and `aria-describedby` text, and
  the whole page: a part missing from the whole page is still `CONSENT-SMS-DISCLOSURE`, but a part that is on
  the page and not with the box may or may not be the disclosure next to it, so the engine reports this
  confirm, once per box. Mark the disclosure as the template does, or have the broker of record confirm it and
  acknowledge it in `site.yaml` `compliance.acknowledged` with a `target` naming the page.
- `CONSENT-10DLC-WORDING` (unverified, info): the disclosure and SMS terms commonly state message
  frequency, "Msg & data rates may apply", STOP and HELP, and that mobile numbers are not shared with
  third parties for marketing. Vendors cite this widely, but it was not confirmed on a primary carrier
  document, so the broker confirms the exact wording.

The engine also generates a privacy policy and an SMS terms page suitable for 10DLC registration.

## TCPA prior express written consent

`TCPA-WRITTEN-CONSENT` (checklist; Phase 6's lead handler records the evidence): telemarketing calls and
texts using an autodialer or an artificial or prerecorded voice need a written agreement bearing the
person's signature (electronic signatures count) that clearly authorizes the seller to call or text a
specified number, with a clear and conspicuous disclosure that they are not required to sign as a
condition of purchase (47 CFR §64.1200(f)(9), [P]). Telephone solicitations only between 8 a.m. and
9 p.m. in the called party's local time (§64.1200(c)(1)); revocation by any reasonable means honoured
within 10 business days (§64.1200(a)(11)).

Consent evidence the lead handler stores: timestamp, page URL, form version, the exact disclosure text
shown, IP and user agent, checkbox state and phone number, with the consent flag passed to the CRM.

The FCC's "one-to-one consent" rule was vacated by the Eleventh Circuit on 2025-01-24 and will not take
effect ([S] law-firm alert); naming the specific business in the consent remains best practice.

State mini-TCPAs ([S]): Florida's FTSA (amended 2023-05-25) counts checking a box as a signature and
gives a 15-day cure after a "STOP" reply; Maryland's Stop the Spam Calls Act (effective 2024-01-01)
imposes Oklahoma-style consent requirements on automated marketing calls and texts.

## CAN-SPAM for newsletters

`CAN-SPAM-POSTAL-ADDRESS` (checklist; Phase 6's newsletter templates carry it): commercial e-mail has
accurate headers, a non-deceptive subject, identifies itself as an ad, carries a valid physical postal
address and a working opt-out (working for at least 30 days after sending), honours opt-outs within 10
business days, and stays the sender's responsibility. Penalties reach $53,088 per violating e-mail ([P]
FTC).
