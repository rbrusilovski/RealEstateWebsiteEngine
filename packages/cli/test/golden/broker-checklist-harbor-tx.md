# Broker checklist

Compliance checklist for review by your broker of record. Not legal advice.

- Site: Maren Okafor, Port Alder Homes · https://okafor-homes.test · directory harbor-solo-tx
- License states: TX
- Segment: solo\_agent
- Generated: 2026-12-15T12:00:00.000Z by re-engine 0.1.0; check result PASS (exit 0)
- Data versions: consent 3, core-rules 8, example-nnrmls 1, fair-housing-terms 2, federal 5, nar-code 6, realtor-marks 2, reg-z-triggers 6, state-ca 6, state-fl 5, state-ny 6, state-tx 7, state-unsupported 1, state-wa 4, strict-default 2

Every compliance rule below applies to this site's license states and segment and needs the broker of record: rules of severity confirm, whose findings fail `re-engine check` until they are acknowledged in site.yaml, and every unverified, secondary, checklist-only or later-phase rule, whether or not a check ran it. Mark each rule, then sign at the end.

## Rules (36)

### `CAN-SPAM-POSTAL-ADDRESS`

Commercial e-mail sent for the client \(a newsletter or listing alert\) carries a valid physical postal address, accurate headers, a non-deceptive subject, identifies itself as an ad, and offers a working opt-out honoured within 10 business days \(CAN-SPAM\). Phase 6's newsletter templates carry the postal address; until then the broker of record confirms it.

- Why listed: checklist-only
- Severity: info · Confidence: primary · Data: federal
- Sources:
  - FTC, CAN-SPAM Act: A Compliance Guide for Business (P) <https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business>
- Verify: Niche report §4.5: CAN-SPAM requires accurate headers, non-deceptive subjects, identifying ads, a valid physical postal address, a working opt-out \(at least 30 days after sending\), honouring opt-outs within 10 business days; up to $53,088 per violating email; engine requirement: "SHOULD include CAN-SPAM-ready footer data \(postal address\) for any newsletter template". Checklist-only: no Phase 2 check sees e-mail. Re-read the FTC guide.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `CONSENT-10DLC-WORDING`

The SMS consent disclosure and SMS terms commonly state the message frequency, "Msg &amp; data rates may apply", how to opt out \(STOP\) and get help \(HELP\), and that mobile numbers are not shared with third parties for marketing; the exact wording carriers require was not confirmed on a primary carrier document, so the broker of record confirms it \(unverified\).

- Why listed: checklist-only
- Severity: info · Confidence: unverified · Data: consent
- Sources:
  - Twilio, Error 30925 \(10DLC campaign rejected: opt-in\) (P) <https://www.twilio.com/docs/api/errors/30925>
- Verify: Niche report §4.5: "Commonly required wording \(message frequency, 'Msg &amp; data rates may apply,' STOP/HELP, no sharing of mobile numbers with third parties for marketing\) is widely cited by vendors but was not confirmed on a primary carrier document here \[UNVERIFIED exact wording\]"; §10 open question 8. Kept unverified and checklist-only \(plan A3, A4\). Ask the texting provider for its campaign requirements.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `CONSENT-SMS-DISCLOSURE-UNMARKED`

A form's SMS consent box has no data-re-consent-disclosure, and a part of its disclosure \(the business that will text, that consent is not a condition of purchase, the privacy policy link, the SMS terms link\) is missing from the box's own block, label and aria-describedby text but appears elsewhere on the page. Whether it is the disclosure next to the box \(47 CFR §64.1200\(f\)\(9\)\) depends on a scope the page does not mark, so the broker of record confirms it.

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: consent
- Sources:
  - 47 CFR §64.1200 Delivery restrictions \(TCPA rules\) (P) <https://www.law.cornell.edu/cfr/text/47/64.1200>
  - Twilio changelog, U.S. A2P 10DLC campaign registration: Privacy Policy and Terms URL fields (P) <https://www.twilio.com/en-us/changelog/-u-s--a2p-10dlc--campaign-registration---privacy-policy---terms->
- Verify: Scope fallback twin of CONSENT-SMS-DISCLOSURE \(D-017, D-018, D-019\): compliance.consent reports it, reading CONSENT-SMS-DISCLOSURE's params, once per SMS box when every disclosure part is on the page but some part is not in the box's block, label or aria-describedby text; a part missing from the whole page stays CONSENT-SMS-DISCLOSURE, and a marked disclosure is judged by CONSENT-SMS-DISCLOSURE alone. Re-read §64.1200\(f\)\(9\) and the Twilio changelog, as for CONSENT-SMS-DISCLOSURE.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `EHO-WEBSITE-MANDATE`

Whether any of the five priority states requires the Equal Housing Opportunity logo or statement on websites specifically; the research found none in the rules reviewed, so the broker of record confirms it \(unverified\). If a state requires it, the statement stops being optional for that client.

- Why listed: checklist-only
- Severity: info · Confidence: unverified · Data: federal
- Sources:
  - Federal Register, 61 FR, 1996-04-01, removal of 24 CFR Part 109 \(fair housing advertising guidelines\) (P) <https://www.govinfo.gov/content/pkg/FR-1996-04-01/html/96-7786.htm>
- Verify: Niche report §4.1 open questions: "Whether any of the five priority states requires the EHO logo/statement on websites specifically \(none found in rules reviewed\) \[UNVERIFIED\]"; §10 open question 2. Kept unverified and checklist-only \(plan A4\). Ask the broker of record or the state regulator.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-DEMOGRAPHICS-RATINGS`

Copy must not describe a neighborhood's demographic composition or rate schools or neighborhoods as good, bad or best \(NAR Standard of Practice 10-1; HUD advertising page\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: fair-housing-terms
- Sources:
  - GMAR, Code of Ethics: duties to the public \(Standard of Practice 10-1\) (P) <https://gmar.com/arbitration-ethics/code-ethics/duties-to-public>
  - NAR, Fair housing marketing: compliance and beyond \(training deck\) (P) <https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf>
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
- Verify: Niche report §4.1: SoP 10-1 \(no volunteering the racial, religious or ethnic composition of a neighborhood\) and the engine requirement "MUST NOT generate demographic composition content ... and MUST NOT rate schools or neighborhoods" \(N27\). Re-read SoP 10-1 and the NAR deck.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-DISABILITY`

Copy must not exclude or describe people by disability \("no wheelchairs", "able-bodied"\) \(Fair Housing Act, HUD advertising page\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: fair-housing-terms
- Sources:
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
  - NAR, Fair housing marketing: compliance and beyond \(training deck\) (P) <https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf>
- Verify: Niche report §4.1: disability is a Fair Housing Act class; engine requirements: flag disability terms like "no wheelchairs", "able-bodied". Re-read the HUD advertising page.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-EXCLUSIVITY`

Copy must not call a neighborhood "exclusive", "private" or "restricted" in a way that signals some people are unwelcome \(NAR fair-housing advertising guidance\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: fair-housing-terms
- Sources:
  - NAR, Fair housing marketing: compliance and beyond \(training deck\) (P) <https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf>
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
- Verify: Niche report §4.1: NAR cites "exclusive neighborhood" as a phrase whose meaning shifts; engine requirements: flag "exclusive"/"private"/"restricted" applied to neighborhoods. Re-read the NAR deck.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-FAMILIAL-STATUS`

Copy must not indicate a preference, limitation or discrimination based on familial status or age \(children, adults only, seniors\) \(Fair Housing Act, HUD advertising page\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: fair-housing-terms
- Sources:
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
  - NAR, Fair housing marketing: compliance and beyond \(training deck\) (P) <https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf>
- Verify: Niche report §4.1: the Act forbids any ad indicating a preference based on "familial status"; engine requirements: flag "families/children/adults-only". Re-read the HUD advertising page and the NAR deck.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-OCCUPANTS`

Copy must describe the property, not the ideal buyer or tenant \("ideal for empty nesters", "perfect for students"\) \(NAR fair-housing advertising guidance\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: fair-housing-terms
- Sources:
  - NAR, Fair housing marketing: compliance and beyond \(training deck\) (P) <https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf>
  - NAR, Avoid fair housing violations in advertising (P) <https://www.nar.realtor/links/avoid-fair-housing-violations-in-advertising>
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
- Verify: Niche report §4.1: NAR rules of thumb, "don't describe the ideal buyer \(ideal for empty nesters, perfect for students\)"; engine requirements: flag students, singles, couples, empty nesters, retirees. Re-read the NAR deck and the NAR advertising page.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-RACE-NATIONAL-ORIGIN`

Copy must not indicate a preference based on race, color or national origin, use demographic code words or ethnic landmarks as selling points \(Fair Housing Act; NAR guidance\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: fair-housing-terms
- Sources:
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
  - NAR, Fair housing marketing: compliance and beyond \(training deck\) (P) <https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf>
  - NAR, Avoid fair housing violations in advertising (P) <https://www.nar.realtor/links/avoid-fair-housing-violations-in-advertising>
- Verify: Niche report §4.1: race, color and national origin are Fair Housing Act classes; NAR advises avoiding code words for neighborhood demographics and ethnic landmarks; language fluency is fine to promote. Re-read the HUD advertising page and the NAR pages.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-RELIGION`

Copy must not indicate a religious preference or use religious landmarks as selling points \(Fair Housing Act; NAR guidance\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: fair-housing-terms
- Sources:
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
  - NAR, Fair housing marketing: compliance and beyond \(training deck\) (P) <https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf>
  - NAR, Avoid fair housing violations in advertising (P) <https://www.nar.realtor/links/avoid-fair-housing-violations-in-advertising>
- Verify: Niche report §4.1: religion is a Fair Housing Act class; NAR advises "avoid racial, ethnic or religious landmarks". Re-read the HUD advertising page and the NAR pages.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-SAFETY-CODE-WORDS`

Copy must not use neighborhood code words such as "safe", "crime-free", "good area" or "up-and-coming" \(NAR fair-housing advertising guidance\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: fair-housing-terms
- Sources:
  - NAR, Fair housing marketing: compliance and beyond \(training deck\) (P) <https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf>
  - NAR, Avoid fair housing violations in advertising (P) <https://www.nar.realtor/links/avoid-fair-housing-violations-in-advertising>
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
- Verify: Niche report §4.1: NAR advises avoiding code words for neighborhood demographics; engine requirements list "safe"/"crime-free"/"good area"/"up-and-coming". Re-read the NAR pages.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-SEX-ORIENTATION-GENDER`

Copy must not limit or describe occupants by sex, sexual orientation or gender identity \(Fair Housing Act for sex; NAR Code Article 10 and state law for sexual orientation and gender identity\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: fair-housing-terms
- Sources:
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
  - NAR, Background on June 2025 changes to the Code of Ethics \(Article 10\) (P) <https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/2025-code-of-ethics-standards-of-practice/background-on-june-2025-changes>
- Verify: Niche report §4.1: sex is a Fair Housing Act class; NAR Code Article 10 \(June 2025\) covers sexual orientation and gender identity; HUD withdrew its 2021 EO 13988 memo, but many states and NAR still protect those classes, so the engine keeps them. Re-read the HUD page and NAR Article 10.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FH-SOURCE-OF-INCOME`

Copy must not exclude people by source of income \("No Section 8"\), which can violate state and local source-of-income protections \(Florida Realtors; secondary source\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml); secondary
- Severity: confirm · Confidence: secondary · Data: fair-housing-terms
- Sources:
  - Florida Realtors, Fair Housing Act: words matter in advertisements (S) <https://floridarealtors.org/news-media/news-articles/2020/05/fair-housing-act-words-matter-advertisements>
- Verify: Niche report §4.1: Florida Realtors adds that phrases like "No Section 8" can violate local source-of-income protections \[S\]; local coverage varies and is unverified \(§4.1 open questions\). Re-read the Florida Realtors article and ask the broker about local rules.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `FHA-AD-TARGETING`

Paid housing ads must not target or exclude audiences by protected traits or proxies for them \(ZIP-code exclusions, lookalike audiences built from skewed lists\), and ad helpers use the platform's housing special ad category where offered. HUD withdrew its 2024 digital-advertising guidance effective 2025-09-17, but the Fair Housing Act still applies to targeted ads.

- Why listed: checklist-only
- Severity: info · Confidence: primary · Data: federal
- Sources:
  - HUD, Advertising and marketing \(Fair Housing Act\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
  - Federal Register, 2026-04-06, HUD withdrawal of FHEO guidance documents \(incl. the 2024 digital-platform advertising guidance\) (P) <https://www.govinfo.gov/content/pkg/FR-2026-04-06/html/2026-06624.htm>
- Verify: Niche report §4.1: HUD's 2024 digital-platform advertising guidance \(targeting by protected traits or proxies such as ZIP code, lookalikes, algorithmic delivery\) was withdrawn effective 2025-09-17; "the Act remains enforceable"; engine requirement: ad guidance says housing ads must not target by protected traits or proxies and paid-ad helpers use the housing special ad category. Checklist-only: no check sees ad targeting. Re-read the Federal Register notice and the HUD page.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `LISTING-MLS-PHOTO-RIGHTS`

A listing whose photos come from the MLS \(photo\_rights: mls\) is listed for the broker to confirm that the client may use them: most MLS rules claim copyright in the listing compilation, and the terms differ per MLS.

- Why listed: unverified
- Severity: info · Confidence: unverified · Data: nar-code
- Sources:
  - NNRMLS Rules and Regulations \(effective 2025-08-20\), one MLS's rules on listing content (P) <https://members.nnrmls.com/wp-content/uploads/2025/09/NNRMLS_Rules_and_Regs-Current.pdf>
  - NAR, Code of Ethics Article 12, Standard of Practice 12-10 \(content without attribution or permission\) (P) <https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12>
- Verify: Niche report §3.1: "Using MLS photos or remarks on a no-feed site is a copyright/MLS-licence question; most MLS rules claim the compilation copyright \[UNVERIFIED per MLS\]. Safest default: use the client's own photos and own copy"; §3.2: "MUST NOT copy MLS photos/remarks into manual listings unless the client asserts they have rights" \(the listing schema already requires rights\_note with photo\_rights mls\). The per-MLS copyright claim is unverified, so the rule is info \(plan A3\): one finding per listing for the broker to confirm. Re-read the client's MLS rules on photo use.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `LISTING-SOLD-ROLE-UNMARKED`

A closed listing named outside every data-re-listing card is shown as sold by a sold word or status label elsewhere on the page with no role statement in its own block, or is shown as sold in its own block with the role statement only elsewhere on the page. Whether the sold property states the client's role \(listing side, buyer side or both; NAR Standard of Practice 12-7\) depends on a scope the page does not mark, so the broker of record confirms it.

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: nar-code
- Sources:
  - NAR, Code of Ethics Article 12, Standard of Practice 12-7 (P) <https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12>
- Verify: Scope fallback twin of LISTING-SOLD-ROLE \(D-017, D-018, D-019\): compliance.listings reports it, reading LISTING-SOLD-ROLE's params, for an unmarked closed-listing mention when the conditional reading disagrees \(strict: the listing shown as sold anywhere on the page and the role missing from its block; lenient: shown as sold in its block and the role missing from the page\); both readings stay LISTING-SOLD-ROLE, and a marked card is judged by LISTING-SOLD-ROLE alone. Re-read SoP 12-7 and niche §2.4, as for LISTING-SOLD-ROLE.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `LISTING-STATUS-LABEL-UNMARKED`

A closed or pending listing is named outside every data-re-listing card without its status label \(sold or closed; pending or under contract\) in its own block, and a label appears elsewhere on the page. Whether the listing shows its current status \(22 TAC §535.155\(d\)\(14\); NAR Standard of Practice 12-8\) depends on a scope the page does not mark, so the broker of record confirms it.

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: nar-code
- Sources:
  - 22 TAC §535.155\(d\)\(14\), Texas Real Estate Commission advertising rules (P) <https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-535-155>
  - NAR, Code of Ethics Article 12, Standard of Practice 12-8 (P) <https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12>
- Verify: Scope fallback twin of LISTING-STATUS-LABEL \(D-017, D-018, D-019\): compliance.listings reports it, reading LISTING-STATUS-LABEL's params, for an unmarked mention of a closed or pending listing whose block lacks the label when the page has one; no label anywhere on the page stays LISTING-STATUS-LABEL, and a marked card is judged by LISTING-STATUS-LABEL alone \(its group's text included\). Re-read §535.155\(d\)\(14\) and SoP 12-8, as for LISTING-STATUS-LABEL.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `MLS-LAST-UPDATED`

Whether the client's MLS requires IDX displays to show a "last updated" timestamp, and in what form. Many MLSs require one, but the requirement was not found in the example MLS's rules; the strict default keeps it on.

- Why listed: checklist-only
- Severity: info · Confidence: unverified · Data: strict-default
- Sources:
  - NNRMLS Rules and Regulations \(effective 2025-08-20\), IDX §12 (P) <https://members.nnrmls.com/wp-content/uploads/2025/09/NNRMLS_Rules_and_Regs-Current.pdf>
- Verify: Niche report §3.1: "A 'last updated' timestamp requirement was not found in this MLS's rules; many MLSs require one \[UNVERIFIED for any specific MLS\]. Keep it as a configurable rule that defaults ON"; §10 item 6: per-MLS last-updated timestamp varies and must be read from each client's MLS. Kept unverified/info \(roadmap Phase 2, plan A4\). Read the client's MLS rules.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `MLS-NAR-2026-CHANGES`

NAR's November 2025 MLS policy changes, effective January 2026, remove national limits on IDX display rights and leave more to each MLS; how the client's MLS adopted them is not known.

- Why listed: checklist-only
- Severity: info · Confidence: unverified · Data: strict-default
- Sources:
  - Inman, 2025-12-17, NAR in 2025: staff shakeups, risk reduction and policy moves (S) <https://www.inman.com/2025/12/17/nar-in-2025-staff-shakeups-risk-reduction-and-policy-moves/>
  - Pinnacle Real Estate Academy, NAR's MLS policy overhaul \(changes coming January 2026\) (S) <https://pinnaclerealestateacademy.com/nars-historic-mls-policy-overhaul-18-major-changes-coming-january-2026>
- Verify: Niche report §3.1 "2025 changes to NAR MLS policy" \(secondary sources only; exact list \[UNVERIFIED\] on nar.realtor\) and §3.3 / §10 item 5: how the January 2026 changes are adopted locally is unverified. Kept unverified/info \(roadmap Phase 2, plan A4\). Read nar.realtor and the client's MLS rules.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `NAR-12-1`

Copy must not call a buyer's or seller's real estate services free \("free", "no cost to you", "seller pays"\) unless the brokerage receives no compensation from any source \(NAR Code of Ethics, Standard of Practice 12-1; after the NAR settlement, buyer-broker compensation is negotiated with the buyer\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: nar-code
- Sources:
  - NAR, Code of Ethics Article 12, Standard of Practice 12-1 (P) <https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12>
  - eSEOspace, NAR settlement website changes \(summary of NAR FAQs\) (S) <https://eseospace.com/blog/nar-settlement-website-changes/>
- Verify: Niche report §4.3: "12-1: don't call services 'free' unless receiving no compensation from any source"; engine requirement: "MUST flag 'free' in relation to buyer or seller services \(12-1\)". §4.7 \[S\]: "linter flags 'free,' 'no cost to you,' 'seller pays' in service descriptions" and "MUST NOT generate 'our services are free to buyers'". A copy linter: it flags, it never rejects \(plan A5\), so the severity is confirm. The engine cannot know whether the firm is paid from any source, so every claim is flagged for the client to confirm. Re-read SoP 12-1 and the NAR settlement FAQs.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `NAR-12-11`

A REALTOR® who collects consumer information online discloses whether that information will be shared with or sold to others \(NAR Code of Ethics, Standard of Practice 12-11\).

- Why listed: checked from Phase 6
- Severity: blocker · Confidence: primary · Data: nar-code
- Sources:
  - NAR, Code of Ethics Article 12, Standard of Practice 12-11 (P) <https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12>
- Verify: Niche report §4.3: "12-11: disclose if consumer data collected online will be shared or sold"; engine requirement: "MUST include a privacy policy statement on whether lead data is shared or sold \(12-11\)" \(also §9 checklist, CalOPPA privacy policy row\). Applies to REALTOR® members. Re-read SoP 12-11.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `NAR-12-7-UNMARKED`

A sold word appears on a page that names an active or pending listing outside every data-re-listing card, or beside a marked card that sits in no data-re-listing-group, and only the wider page text holds it; or a closed listing sold at a prior firm is shown as sold and that firm is named elsewhere on the page but not in the listing's own block. Whether the page claims that listing as sold without the participation NAR Standard of Practice 12-7 requires depends on a scope the page does not mark, so the broker of record confirms it.

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: nar-code
- Sources:
  - NAR, Code of Ethics Article 12, Standard of Practice 12-7 (P) <https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12>
  - Carolwood Estates website footer \(sold-attribution caveat for sales closed before agents joined the firm\) (P) <https://carolwoodre.com>
- Verify: Scope fallback twin of NAR-12-7 \(D-017, D-018, D-019\): compliance.listings reports it, reading NAR-12-7's params, for an unmarked listing mention \(and an ungrouped marked card\) whose problem holds under the page reading but not under its own block's; a sold word in the listing's own block, or a prior firm named nowhere on the page, stays NAR-12-7, and a marked card in a data-re-listing-group is judged by NAR-12-7 alone. Re-read SoP 12-7, as for NAR-12-7.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `REALTOR-ADJACENT`

The term REALTOR® sits next to the member's or the brokerage's name, set off with punctuation \("Sarah Rodriguez, REALTOR®"\), and is not used as an occupational term \(NAR Membership Marks Manual\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: realtor-marks
- Sources:
  - NAR, Membership Marks Manual \(2021-12-23\) (P) <https://www.nar.realtor/sites/default/files/documents/2021-membership-marks-manual-2021-12-23.pdf>
- Verify: Niche report §4.3, REALTOR® marks: "must sit next to the member's or brokerage's name with punctuation \('Sarah Rodriguez, REALTOR®'\); not an occupational term \(use the 'member test'\)"; engine requirement: "MUST use 'real estate agent/professional' for occupational wording". The separators are the engine's reading of "with punctuation". Re-read the Membership Marks Manual.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `REALTOR-BLOCK-R-SIZE`

The Block R logo is at least 20 px and keeps clear isolation space of half the block's width on every side \(NAR Membership Marks Manual\).

- Why listed: checked from Phase 3
- Severity: blocker · Confidence: primary · Data: realtor-marks
- Sources:
  - NAR, Membership Marks Manual \(2021-12-23\) (P) <https://www.nar.realtor/sites/default/files/documents/2021-membership-marks-manual-2021-12-23.pdf>
- Verify: Niche report §4.3, REALTOR® marks: Block R "isolation space half the block width, minimum 20 px"; engine requirement: "MUST enforce min size and isolation". Re-read the Membership Marks Manual.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `REALTOR-CASE`

The term REALTOR® \(and REALTORS®\) is written in capital letters with the registration symbol where possible, never in lower case in text; domain names and e-mail addresses may use lower case without the ® \(NAR Membership Marks Manual\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: realtor-marks
- Sources:
  - NAR, Membership Marks Manual \(2021-12-23\) (P) <https://www.nar.realtor/sites/default/files/documents/2021-membership-marks-manual-2021-12-23.pdf>
- Verify: Niche report §4.3, REALTOR® marks: "uppercase with ® where possible \(never all lowercase in text\)"; "domains/emails may use lowercase and drop the ®, with the mark only next to the name, @, or extension". A text linter flags \(confirm, plan A5\). Re-read the Membership Marks Manual.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `REALTOR-DESCRIPTOR`

No descriptive words go with the term REALTOR® \("Top Chicago REALTOR®", "my REALTOR®"\) \(NAR Membership Marks Manual\).

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: realtor-marks
- Sources:
  - NAR, Membership Marks Manual \(2021-12-23\) (P) <https://www.nar.realtor/sites/default/files/documents/2021-membership-marks-manual-2021-12-23.pdf>
- Verify: Niche report §4.3, REALTOR® marks: "no descriptive words \('Top Chicago REALTOR®,' 'my REALTOR®'\)"; engine requirement: "MUST include a REALTOR®-term linter: uppercase + ®, adjacent to a name, no descriptors". Re-read the Membership Marks Manual.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `REGZ-RATE-NO-APR`

An ad for credit that states a rate of finance charge must state it as an "annual percentage rate", using that term \("APR" is allowed\), and say if it may increase; a simple interest rate may appear only with, and no more conspicuously than, the APR \(12 CFR §1026.24\(c\)\). With more than one rate \(adjustable, intro or discounted rate\), a dwelling-secured ad also gives each rate and how long it applies \(§1026.24\(f\)\(2\)\). Everyone who advertises credit must comply, not only lenders \(comment 2\(a\)\(2\)-2\); market-research or educational material that does not solicit business is not an ad \(comment 2\(a\)\(2\)-1.ii.E\), so the broker of record decides which and acknowledges commentary. A rate stated with a down payment, term, payment or finance charge is REGZ-TRIGGER or REGZ-TERM-MENTION instead.

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: reg-z-triggers
- Sources:
  - CFPB, Regulation Z §1026.24\(c\) Advertisement of rate of finance charge (P) <https://www.consumerfinance.gov/rules-policy/regulations/1026/24/>
  - CFPB, Official Interpretation of Regulation Z §1026.24 (P) <https://www.consumerfinance.gov/rules-policy/regulations/1026/Interp-24>
  - CFPB, Official Interpretation of Regulation Z §1026.2 (P) <https://www.consumerfinance.gov/rules-policy/regulations/1026/interp-2/>
- Verify: §1026.24\(c\): "If an advertisement states a rate of finance charge, it shall state the rate as an "annual percentage rate," using that term." Comment 2\(a\)\(2\)-1.ii lists as not advertisements "E. Market-research or educational materials that do not solicit business." A stated rate is not a §1026.24\(d\)\(1\) trigger term. Found by the round-2 issue research loop \(process/phases/phase-2/round-2/research-regz-rate/\), not by the niche report, whose engine requirement N49 names "payment/rate examples"; severity confirm because the text alone cannot tell an ad from commentary \(D-014\). The phrase templates and exclusions are the engine's reading. Re-read §1026.24\(c\), \(f\)\(2\) and comments 24\(c\)-1, 2\(a\)\(2\)-1 and 2\(a\)\(2\)-2 on the CFPB pages.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `REGZ-TERM-MENTION`

Text that states a period of repayment or number of payments \("30-year fixed", "360 monthly payments"\) with no down payment, payment amount or finance charge in the same block: in an ad for closed-end credit it is a trigger term that needs the down payment, the terms of repayment and the "annual percentage rate" and whether it may increase \(12 CFR §1026.24\(d\)\); in market commentary \("the 30-year fixed averaged 6.5% this month"\) it is not an ad for credit. The broker of record decides which and acknowledges commentary.

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: reg-z-triggers
- Sources:
  - CFPB, Regulation Z §1026.24\(d\) Advertisement of terms that require additional disclosures (P) <https://www.consumerfinance.gov/rules-policy/regulations/1026/24/>
- Verify: Niche report §4.9: "stating a down payment, number of payments/term, payment amount, or finance charge triggers disclosure" and "MUST block mortgage payment/rate examples unless all Reg Z required terms are supplied". The block stays on REGZ-TRIGGER for payment, down-payment and finance-charge examples; a term stated alone is held for the broker because market commentary is not an ad for credit \(engine reading, review round 1 C1\). Re-read §1026.24\(d\)\(1\) on the CFPB page.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `REGZ-TRIGGER-UNMARKED`

Text outside every data-re-ad mark states a down payment, a payment amount or a finance charge \(12 CFR §1026.24\(d\)\(1\)\) without the down payment, the terms of repayment or the "annual percentage rate" and whether it may increase \(§1026.24\(d\)\(2\)\) in its own block, and the rest of the page states them. Whether those disclosures belong to the same ad depends on a scope the page does not mark, so the broker of record confirms it.

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: reg-z-triggers
- Sources:
  - CFPB, Regulation Z §1026.24\(d\) Advertisement of terms that require additional disclosures (P) <https://www.consumerfinance.gov/rules-policy/regulations/1026/24/>
- Verify: Scope fallback twin of REGZ-TRIGGER \(D-017, D-018, D-019\): compliance.reg-z reports it, reading REGZ-TRIGGER's params, when an unmarked block states a trigger term without a disclosure that the page's visible text elsewhere supplies; a disclosure missing from the whole page stays REGZ-TRIGGER, and a trigger inside a data-re-ad mark is judged by REGZ-TRIGGER alone. Re-read §1026.24\(d\)\(1\) and \(d\)\(2\) on the CFPB page, as for REGZ-TRIGGER.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `TCPA-WRITTEN-CONSENT`

Telemarketing calls and texts sent with an autodialer or a prerecorded voice need the person's prior express written consent: a signed \(electronic signatures count\) written agreement that clearly authorizes the seller to call or text a specified number, with a clear and conspicuous disclosure that they are not required to agree as a condition of purchase; calls only between 8 a.m. and 9 p.m. local time; revocation by any reasonable means honoured within 10 business days. Phase 6's lead handler records the consent evidence; until then the broker of record confirms it.

- Why listed: checklist-only
- Severity: info · Confidence: primary · Data: federal
- Sources:
  - 47 CFR §64.1200 Delivery restrictions \(TCPA rules\) (P) <https://www.law.cornell.edu/cfr/text/47/64.1200>
- Verify: Niche report §4.5: TCPA prior express written consent \(47 CFR §64.1200\(f\)\(9\)\): a written agreement bearing the person's signature that clearly authorizes the seller to deliver such calls to a specified number, with a clear and conspicuous disclosure that they are not required to sign as a condition of purchase; telephone solicitations only 8 a.m. to 9 p.m. \(§64.1200\(c\)\(1\)\); revocation honoured within 10 business days \(§64.1200\(a\)\(11\)\); engine requirement: "MUST record consent evidence server-side". Checklist-only until Phase 6's lead handler; the form markup is checked by the CONSENT-\* rules \(consent.yaml\). Re-read §64.1200.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `TX-BROKER-NAME-SIZE`

A Texas broker's name is at least half the size of the largest contact information for any agent or team in the advertisement \(for a logo, the broker's name inside it\) \(22 TAC §535.155\(a\)\(2\)\).

- Why listed: checked from Phase 3
- Severity: blocker · Confidence: primary · Data: state-tx
- Sources:
  - 22 TAC §535.155, Advertisements \(broker name size\) (P) <https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-535-155>
- Verify: Niche report §4.2, Texas bullet: "broker's name at least half the size of the largest contact information for any agent/team \(for a logo, the broker's name inside it\)" \(also §9, Brokerage name row, Texas column, and §4.2 engine requirements: "TX broker name ≥ 50% of largest agent/team contact text"\). Re-read 22 TAC §535.155.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `TX-CPN-LINK-SIZE`

The Consumer Protection Notice link label is at least 10 point when it reads "Texas Real Estate Commission Consumer Protection Notice" and at least 12 point when it reads "TREC Consumer Protection Notice" \(22 TAC §531.18\).

- Why listed: checked from Phase 3
- Severity: blocker · Confidence: primary · Data: state-tx
- Sources:
  - 22 TAC §531.18, Consumer Information \(label size\) (P) <https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-531-18>
- Verify: Niche report §4.2, Texas bullet: "'Texas Real Estate Commission Consumer Protection Notice' \(≥10 pt\) or 'TREC Consumer Protection Notice' \(≥12 pt\)" \(also §9, Texas column\). CSS pixels are points x 4/3 \(10 pt = 13.33 px, 12 pt = 16 px\). Re-read 22 TAC §531.18.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `TX-IABS-LINK-SIZE`

The Information About Brokerage Services link label is at least 10 point when it reads "Texas Real Estate Commission Information About Brokerage Services" and at least 12 point when it reads "TREC Information About Brokerage Services" \(22 TAC §531.20\).

- Why listed: checked from Phase 3
- Severity: blocker · Confidence: primary · Data: state-tx
- Sources:
  - 22 TAC §531.20, Information About Brokerage Services \(label size\) (P) <https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-531-20>
- Verify: Niche report §4.2, Texas bullet: "'Texas Real Estate Commission Information About Brokerage Services' \(≥10 pt\) or 'TREC Information About Brokerage Services' \(≥12 pt\)" \(also §9, Texas column\). CSS pixels are points x 4/3 \(10 pt = 13.33 px, 12 pt = 16 px\). Re-read 22 TAC §531.20.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `TX-LICENSE-TITLE-UNMARKED`

A prohibited title \("broker", or a title such as owner, president or CEO\) appears on a page that names a Texas sales agent, but not in the agent's marked identity parts, not as the first segment after the agent's name and not in the brokerage or team name. It may be the sales agent's title \(22 TAC §535.155; TREC advertising article\) or describe someone or something else; that depends on a scope the page does not mark, so the broker of record confirms it.

- Why listed: severity confirm (a finding fails check until acknowledged in site.yaml)
- Severity: confirm · Confidence: primary · Data: state-tx
- Sources:
  - 22 TAC §535.155, Advertisements (P) <https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-535-155>
  - TREC, TREC's advertising rules: what you need to know \(titles\) (P) <https://www.trec.texas.gov/article/trecs-advertising-rules-what-you-need-know>
- Verify: Scope fallback twin of TX-LICENSE-TITLE \(D-017, D-018, D-019, D-020\): compliance.license-labels reports it, reading TX-LICENSE-TITLE's params, once per person and label per page for a prohibited label in the visible text of a page naming the sales agent, outside every marked identity part and the brokerage and team names, when no TX-LICENSE-TITLE is reported for that person and label there; a label in the agent's marked licensee, license-type or title part, or forming the whole first segment after the name, stays TX-LICENSE-TITLE. Re-read 22 TAC §535.155 and the TREC article, as for TX-LICENSE-TITLE.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

### `TX-PROTECTED-CLASSES`

Texas and its cities may protect more classes than the Fair Housing Act's seven \(for example source of income, sexual orientation, gender identity\); the research gives no Texas list, so the broker of record confirms which classes the site's copy and ads must respect \(unverified\).

- Why listed: checklist-only
- Severity: info · Confidence: unverified · Data: state-tx
- Sources:
  - HUD, Advertising and marketing \(Fair Housing Act; the federal protected classes\) (P) <https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing>
- Verify: Niche report §9, Fair housing row, Texas column: "+ TX \[UNVERIFIED\]"; §4.1 open questions: local source-of-income protected classes vary by city and state \[UNVERIFIED coverage\]. Kept unverified and checklist-only \(plan A4\). Ask the broker of record or counsel for the state and local protected classes.
- Findings in this run: none
- Acknowledgments in site.yaml: none
- Broker: [ ] confirmed as it stands  [ ] needs a change (note below)
- Broker note:

## Broker sign-off

I am the broker of record for this site and reviewed the 36 rules above.

- Broker of record (name):
- License number and state:
- Signature:
- Date:
