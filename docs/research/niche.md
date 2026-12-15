> Copied from the project's process folder on 2026-12-15; the process copy is authoritative.
# Niche research: websites for small US real estate businesses

**Prepared for:** the website creation engine (skills, knowledge, templates, checkers)
**As of:** 2026-12-15. Laws, MLS rules and vendor prices change; every rule below carries its source so the engine's knowledge base can be re-verified.
**Scope:** market segments, the jobs a site must do, listings data, compliance, tech landscape, exemplars, copy. Visual/UI design is covered separately by the design research agent.

**Evidence labels used throughout**
- **[P]** = read on a primary source (statute, regulation, regulator, NAR, MLS rule text, standards body, vendor's own docs).
- **[S]** = secondary source (law-firm alert, trade press, vendor blog, comparison site). Treat as likely but re-check before encoding as a hard rule.
- **[UNVERIFIED]** = could not confirm; do not encode as a rule without checking.

Nothing here is legal advice. The engine must present compliance output as "checklist to confirm with your broker of record," never as a legal guarantee.

---

## 0. Executive summary (the ten things that matter most)

1. **The site is mostly a verification tool, not a cold-lead machine.** In NAR's 2025 Profile, 43% of buyers found their agent by personal referral and 15% had used the agent before; only 6% found the agent "through a website." For sellers, 66% used a referred or previously used agent and only 4% found the agent via a website ([P] NAR 2025 Profile, https://www.rirealtors.org/clientuploads/documents/NAR/Homebuyers_and_sellers_trend_2025.pdf). The site must make a referred visitor think "yes, this person is real, local, proven" within seconds.
2. **Every generated site needs a compliance layer driven by data, not prose:** brokerage identity, license numbers, team-name checks, state-mandated homepage links (TX IABS/CPN, NY Fair Housing Notice/SOP), fair housing statement, privacy policy, SMS consent. State rules conflict with each other (e.g., "associates" is allowed in a CA team name but banned in TX and NY), so they must be per-state config.
3. **Listings are governed by the client's MLS, not by the engine.** IDX display rules (listing-firm attribution, MLS icon/disclaimer, 12-hour refresh, no modification, no confidential fields, no offers of compensation) come from MLS rules that are now even more local after NAR's late-2025 policy changes. The engine must treat "MLS rules" as a per-MLS profile.
4. **Agents without a feed can still have a credible listings section,** limited to their own listings and their own closed sales, with status kept current (TX: anything advertised 10+ days after closing must show its status).
5. **Fair housing is the biggest content risk for AI-written copy:** describe the property and the services, never the people; no demographic "who lives here" content; school content should link to objective sources rather than rank or characterize.
6. **Lead forms must collect SMS/call consent correctly:** a separate, unchecked, texts-only checkbox with clear disclosure, linked privacy policy and terms; carriers reject 10DLC campaigns otherwise.
7. **Speed and indexability beat vendor bloat:** iframe/subdomain IDX is the most common technical complaint; server-rendered pages on the agent's own domain are the target.
8. **Generic copy is the main "slop" signal:** specific numbers, named neighborhoods, real closed deals, real reviews with source, a real voice. Mass-produced neighborhood pages risk Google's "scaled content abuse" and "doorway" spam policies.
9. **California altered-photo law (AB 723):** virtually staged or AI-altered listing images need an on/adjacent disclosure plus access to the unaltered original.
10. **Ownership and portability are a market gap:** incumbent vendors lock clients into 6–12 month terms, keep the site/domain, claim broad content licences. A portable, client-owned static site is a real differentiator.

---

## 1. Market segments

### 1.1 Findings

**Size and economics of the core customer.** The typical REALTOR® completed 9 transaction sides in 2025 and had median gross income of $59,200; teams typically completed 31 sides ([P] NAR economists' blog on the 2026 Member Profile, https://www.nar.realtor/news/economists-outlook/the-feature-sheet-2026-member-profile). Members with 2 years or less earned a median $8,000. This sets the budget ceiling: a solo agent's website spend competes with MLS dues, brokerage fees and lead purchases, so per-site cost must be low and the result must last without constant paid maintenance.

**How clients find agents.** Buyers: 43% referral from friend/neighbor/relative, 15% used before, 7% referred by another agent, 6% found via a website. 46% of buyers' first step was looking online for properties; 52% found the home they bought on the internet. Most useful website features rated "very useful": photos 81%, detailed property info 77%, floor plans 57%, virtual tours 38%. Sellers: 37% referral, 29% used before, 4% via website; the most important factor in choosing an agent was reputation (35%) then trustworthiness/honesty (22%) ([P] NAR 2025 Profile of Home Buyers and Sellers, https://www.rirealtors.org/clientuploads/documents/NAR/Homebuyers_and_sellers_trend_2025.pdf; summary at https://virginiarealtors.org/2025/12/08/key-takeaways-from-nars-2025-profile-of-home-buyers-and-sellers/). Median buyer age was 59 (first-time buyers 40), and first-time buyers were a record-low 21% of purchases (same sources). Copy and UI must work for older readers (legibility, plain language, phone call as a first-class action).

**Segment needs.** (Synthesis from the sources in sections 2–5; segment-specific legal items cited where they appear.)

| Segment | Primary job of the site | Must-have sections | Distinct compliance/tech issues |
|---|---|---|---|
| Solo agent | Verify a referral; win listing appointments; capture valuation requests | Bio with real photo, reviews with source, sold history, neighborhood expertise, home value request, contact/booking | Brokerage identity must sit with the agent's name (all states); license number where required (CA); REALTOR® mark rules |
| Small team | Same, plus show depth and route leads to the right member | Team roster with each member's license info, specialties, combined results | Team-name rules differ by state (CA, TX, FL, NY); broker name size/prominence relative to team name |
| Boutique / independent brokerage | Brand authority, listings, agent recruiting, central compliance pages | Office listings, agent directory with individual pages, "join us"/recruiting, market reports, compliance hub | Brokerage hosts the disclosures agents link to (TX IABS, NY SOP/FHN); IDX participant responsibilities; per-agent sub-sites |
| Property manager | Win owners (management contracts); serve tenants | Owner services, fees explained, rental analysis request, available rentals, apply/pay/maintenance links to the PM software portal | Fair housing in rental ads (familial status, disability, local source-of-income laws), screening criteria, fee transparency (CA SB 478 all-in price, effective 2024-07-01, [S] https://www.tenantcloud.com/laws/california/fee-transparency-laws); short-term rental managers fall under the FTC fees rule (section 4.9) |
| Investor / wholesaler | "We buy houses" seller leads; buyer (investor) list | Offer process explained, honest comparison vs. listing with an agent, contact | Many states now regulate wholesaling: license for public marketing (e.g., KY, NE, ND, OK, SC), required seller disclosures/cancellation rights (e.g., AZ, GA, IN, IA, MD, OR, PA, TN, TX, WI) ([S] AARP/Econsult legislative guide, 2026, https://econsultsolutions.com/wp-content/uploads/2026/04/AARP-legislative-guide-to-residential-real-estate-wholesaling-022026.pdf). Heavy TCPA exposure because the segment texts and calls cold |
| Mortgage-adjacent solo (loan officer) | Pre-approval leads, agent referral partners | Loan programs, calculators, apply link | NMLS ID in ads in many states (e.g., TX 7 TAC §56.203 requires company and originator name and NMLS ID in ads, [P] https://www.law.cornell.edu/regulations/texas/7-Tex-Admin-Code-SS-56-203); Reg Z trigger terms (section 4.9); CA DRE requires NMLS number on first-contact materials for MLOs ([P] DRE RE 27, https://www.dre.ca.gov/files/pdf/re27.pdf) |
| Appraisers / inspectors (brief) | Order/booking intake, credibility | Service area, fees, sample report, booking | State license numbers; TX inspectors have their own TREC advertising rule (22 TAC §535.221, seen in search results, text not read: [UNVERIFIED] content). Low priority for v1 |

### 1.2 Engine requirements
- MUST model the client as one of: `solo_agent`, `team`, `brokerage`, `property_manager`, `investor`, `mortgage`, `appraiser_inspector`, with segment-specific page sets and compliance modules.
- MUST treat "verify a referred visitor" as the primary homepage job for agent segments: name, face, brokerage, market, proof, phone visible on first screen.
- SHOULD include a phone/tap-to-call action and a booking action at equal weight with forms (older median audience).
- SHOULD ship a separate investor/wholesaler module that is OFF by default and requires the client to declare their state's wholesaling status (licensed or not, disclosures used).
- MAY support property-manager tenant portals only as outbound links to the PM software (AppFolio, Buildium, etc.); the engine should not handle rent payments.

### 1.3 Open questions
- Exact share of agents with personal websites (NAR Member Profile tables not read in full) [UNVERIFIED].
- Whether v1 should include mortgage at all; its rules (state NMLS ad rules, Reg Z, Equal Housing Lender usage) are a separate compliance domain.

---

## 2. Jobs the site must do

### 2.1 Lead capture
**Findings**
- Lead types that recur across exemplar sites: home search, "what's my home worth" valuation request, seller consultation, buyer consultation, showing request on a listing, general contact, newsletter/market report sign-up, and for luxury/boutique firms off-market requests ([S] exemplar reviews at https://www.routeless.io/blog/best-real-estate-agent-websites and https://wpresidence.net/real-estate-agent-website-examples/; [P] observed on https://pathpost.com).
- Forced registration (gating listing search behind sign-up) is a long-running debate; vendors such as Showcase IDX market "zero registration locks" and expose it as a setting ([P] vendor docs https://support.showcaseidx.com/hc/en-us/articles/360000446126 ; https://showcaseidx.com/course/success-with-zero-registration-locks/). Real Geeks markets "verified leads," signalling that fake data from forced sign-ups is a known problem ([S] https://www.realgeeks.com/blog/geek-verified-leads-the-new-way-to-ensure-real-estate-lead-quality).
- Showing requests now intersect with the NAR settlement: an agent must have a written buyer agreement before touring a home with a buyer, including live virtual tours (section 4.7).
- Valuation claims are regulated: TREC treats an ad's statement of value as misleading unless based on a disclosed, readily available appraisal or given under its BPO/CMA rule (22 TAC §535.155(d)(11), [P] https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-535-155). An instant automated number on a "home value" page is therefore a compliance risk in TX at least; a request-a-CMA form is safer.
- Lead routing: Follow Up Boss expects website leads via `POST https://api.followupboss.com/v1/events` (not `/people`, which skips automations and can create duplicates); event types include Registration, Inquiry, Saved Property, Viewed Property, Property Search; send `source` as the bare domain; keep the API key out of the browser ([P] https://docs.followupboss.com/docs/lead-provider-integration-guide).

**Engine requirements**
- MUST provide form types: contact, seller consultation / valuation request, buyer consultation, showing request (listing-bound), newsletter/market-report sign-up.
- MUST NOT show an automated dollar valuation by default; the valuation form MUST be framed as a request for a broker price opinion/CMA. MAY allow an AVM only if the client's state and MLS allow it, with a disclaimer.
- MUST NOT gate listing search or market content behind registration by default. MAY offer "save search / alerts" opt-in registration.
- MUST deliver leads server-side (serverless function or form backend), never exposing CRM keys in client JS.
- SHOULD ship CRM adapters: Follow Up Boss events API, generic webhook (JSON), and email (plain-text, parse-friendly) as a fallback; MAY add others (Lofty, BoldTrail, kvCORE email parsing) later.
- MUST include, on showing-request forms, a short neutral note that the agent will discuss a written buyer agreement before touring (no legal advice; configurable text).

### 2.2 Trust building
**Findings**
- Reputation (35%) and honesty (22%) dominate seller choice ([P] NAR 2025 Profile, above). Strong sites show specific, verifiable proof: sales volume and transaction counts, review counts with platform links, awards with context ([P] https://pathpost.com shows "Over $1.8 BILLION" lifetime volume, 4,000+ transactions, 1,650+ five-star reviews with links to Google/Zillow/Realtor.com profiles).
- A credibility trap: claims without context ("Your home sold guaranteed" with no terms, unexplained dollar figures) read as hype ([S] https://www.routeless.io/blog/best-real-estate-agent-websites).
- Sold claims are regulated by NAR Code SoP 12-7: only brokers who participated as listing or cooperating broker may claim to have "sold" a property ([P] https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12). Carolwood's footer shows a careful pattern: it discloses that some sold listings were closed by agents before they joined the firm, so the firm was not broker of record ([P] https://carolwoodre.com).
- Reviews in structured data: Google says LocalBusiness/Organization pages that control reviews about themselves are ineligible for star review rich results, and marked-up reviews must be visible on the page ([P] https://developers.google.com/search/docs/advanced/structured-data/review-snippet).

**Engine requirements**
- MUST make every statistic and award a structured field with `source`, `as_of`, and optional `url`; the checker MUST flag numeric claims lacking a source or date.
- MUST label each sold property with the client's role (listing side / buyer side / both / agent-of-record-at-prior-firm) and MUST NOT render "Sold by [agent]" without a role.
- MUST store reviews with reviewer display name (as published), platform, date and link; MUST NOT invent or paraphrase reviews; SHOULD prefer linking to Google/Zillow profiles.
- SHOULD NOT emit `aggregateRating`/`review` markup on the agent's own LocalBusiness pages expecting stars (ineligible); MAY include it only if the content is visible, accepting no rich result.
- MUST support a real headshot and team photos (no stock people representing the agent).

### 2.3 Local SEO
**Findings**
- Google Business Profile: real estate agents are "individual practitioners." An agent in a public-facing role may have their own profile; if the agent is the only public-facing practitioner at a branded office, share one profile named "[brand]: [practitioner]"; with several agents at one office, the office has its own profile and each agent's profile uses only their name. Service-area businesses should hide their address; virtual offices are ineligible; business names must not include extra keywords ([P] https://support.google.com/business/answer/3038177?hl=en).
- schema.org `RealEstateAgent` is a `LocalBusiness` (both Organization and Place); useful properties: `areaServed`, `address`, `telephone`, `sameAs`, `priceRange`, `knowsAbout` ([P] https://schema.org/RealEstateAgent). `RealEstateListing` is a `WebPage` subtype in schema.org's "new" area with `datePosted` and `leaseLength` ([P] https://schema.org/RealEstateListing). Google's search gallery lists no real estate listing rich result; supported types relevant here are LocalBusiness, Organization, Breadcrumb, Article, Event, Video, Profile page, Review snippet, Vacation rental ([P] https://developers.google.com/search/docs/guides/search-gallery). So listing markup is for machine understanding, not a guaranteed visual result.
- Google spam policies explicitly name "multiple domain names or pages targeted at specific regions or cities that funnel users to one page" as doorway abuse, and "using generative AI tools ... to generate many pages without adding value" as scaled content abuse ([P] https://developers.google.com/search/docs/essentials/spam-policies). This directly constrains auto-generated neighborhood pages.

**Engine requirements**
- MUST emit JSON-LD: `RealEstateAgent` (or `Organization` for a brokerage) with `name`, `url`, `telephone`, `areaServed`, `address` (omit street for service-area agents who hide it), `sameAs` (GBP, Zillow, Realtor.com, LinkedIn, etc.), `parentOrganization` = brokerage; `Person` for agents with `worksFor`; `BreadcrumbList`; `Article` for posts; `RealEstateListing` + `SingleFamilyResidence`/`Apartment`/`House` with `offers` for own listings MAY be emitted.
- MUST generate a neighborhood/community page only when the client supplies real local input (at minimum: their own notes, a photo they own or licensed, and local facts with sources); the checker MUST block publishing neighborhood pages that are templated near-duplicates (similarity threshold) or lack client-specific content.
- SHOULD output a GBP setup checklist (name format, categories, service area, hide address if no office, link to site) rather than touching GBP via API.
- MUST keep NAP (name, address, phone) identical across site, schema and GBP checklist.

### 2.4 Content
**Findings**
- Strong sites put live market intelligence on the homepage and run lifestyle/community guides ([S] https://wpresidence.net/real-estate-agent-website-examples/ re carlinwright.com, gingermartin.com, livingtelluride.com; [P] https://livingtelluride.com has area cards for Telluride, Mountain Village and several counties).
- NAR SoP 12-8: website information is a public representation; REALTORS® must use reasonable efforts to keep it current and fix outdated content promptly ([P] https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12). CA DRE likewise says licensees should update or remove advertising that is no longer accurate ([P] https://www.dre.ca.gov/files/pdf/re27.pdf, p.6).

**Engine requirements**
- MUST date every market report, statistic and post; SHOULD show "as of" dates on market numbers.
- MUST include a staleness checker: flag listings, stats or posts past a configurable age (default 90 days for market data; listing status any time a sold/expired date passes).
- SHOULD provide a market-report template that cites its data source (MLS stats with permission, or public sources).

### 2.5 Conversion patterns that work vs. complaints
**Findings**
- Works: a clear statement of market and method in the headline; two primary actions (search, talk); visible tap-to-call on mobile; buyer/seller/valuation paths separated; proof near the actions ([S] https://www.routeless.io/blog/best-real-estate-agent-websites).
- Fails (same source, review of 15 live sites): no tap-to-call on the phone's first screen (about half the sites), cookie notices or sign-in prompts covering the main buttons, no primary action in the hero, missing agent/team/license identity on the first screen, unexplained claims, photo-only heroes. Other sources add: carousels, autoplay video on mobile, iframe IDX on a third-party domain, slow pages (one example: a 4.8 MB hero image and 4–6 s render on a mid-tier phone), generic copy like "I will work tirelessly," leads sitting unread in an inbox ([S] https://theagentcentric.com/blog/top-real-estate-website-mistakes/; https://wpresidence.net/real-estate-agent-website-examples/).

**Engine requirements**
- MUST render, on the first mobile screen: agent/team name, brokerage name, market, a tap-to-call link, and one primary action.
- MUST NOT use carousels for the hero or autoplay video above the fold on mobile.
- MUST keep consent/cookie UI from covering primary actions (bottom bar, compact).
- SHOULD set performance budgets (e.g., LCP under 2.5 s on a mid-tier phone, hero image under ~200 KB) and check them in CI.

---

## 3. Listings

### 3.1 Findings

**Data access models.**
- **IDX** (Internet Data Exchange): lets MLS participants display each other's active listings on their own sites under MLS rules ([P] NNRMLS Rules §12, effective 2025-08-20, https://members.nnrmls.com/wp-content/uploads/2025/09/NNRMLS_Rules_and_Regs-Current.pdf; NAR's Policy Statement 7.58 page exists at https://www.nar.realtor/handbook-on-multiple-listing-policy/advertising-print-and-electronic-section-1-internet-data-exchange-idx-policy-policy-statement-7-58 but its body did not load for this research).
- **VOW** (Virtual Office Website): a participant's site through which it provides brokerage services to consumers with whom it has first established a broker-consumer relationship; requires registration (name, valid email with confirmation, unique username/password), affirmative Terms of Use acceptance, password expiry/reconfirmation, a privacy policy, and anti-scraping security ([P] NNRMLS §13–14 as above). Heavier than IDX; out of scope for v1.
- **RESO Web API**: the standard transport (OData V4, OAuth) with Data Dictionary field names; RESO does not supply data; brokers/vendors accept the MLS's licence and get credentials from the MLS or its vendor ([P] https://reso.org/reso-web-api/). Distribution platforms include MLS Grid, Bridge (Zillow/ShowingTime), Trestle (CoreLogic/Cotality), Spark (FBS). Examples: Stellar MLS delivers IDX through MLS Grid or Bridge with a three-party agreement and demo; VOW/back-office $450/office/year capped at $7,500 ([P] https://www.stellarmls.com/data-delivery). Miami MLS IDX feeds for agents/brokers are now free (one feed, own site); Trestle $30/month own data or $100/month MLS-wide for brokers ([P] https://www.miamirealtors.com/mls/webapi/pricing/). Spark API is about $50/month per MLS per a secondary source ([S] https://buildwithcurbside.com/guides/how-much-does-idx-cost).

**How small agents actually get listings onto their sites** (mostly via a vendor):
- IDX Broker (Core $60, Engage $99, Elite $149/month; setup fee not published), Showcase IDX ($94.95/month for 2 users, $124.95 for 5; MLS pass-through $0–33/month; WordPress, no iframes/subdomains per the vendor), iHomefinder (Essentials $169/month; Maximizer $399/month), Realtyna ($99–449/month per MLS feed) ([S] prices checked Nov 2026 by https://buildwithcurbside.com/guides/how-much-does-idx-cost and https://stackloupe.com/best/real-estate-websites). Entry tiers often use iframes or vendor subdomains, so listing pages build SEO value for the vendor's domain instead of the agent's; top tiers render on the agent's domain (same sources; also [S] https://theagentcentric.com/blog/top-real-estate-website-mistakes/).
- All-in-one platforms (Real Geeks, Sierra, Lofty, BoldTrail) bundle IDX with their CRM (section 5).

**Typical IDX display rules** (NNRMLS 2025 rules used as a concrete, current example [P]; individual MLSs differ):
- Listings shown only from MLSs where the participant has rights; seller opt-outs honoured (no listing or no address on the internet); expired/cancelled listings may not be displayed; sold data up to 3 years if the MLS provides it.
- Select listings only on objective criteria (location, price, type).
- No modification of other participants' content; added data must be clearly separated and sourced.
- Confidential fields (showing instructions, security info) and listing agreement type may not be shown.
- Refresh at least every 12 hours.
- Identify the listing firm in a reasonably prominent location, in type not smaller than the median type used for listing data; detailed pages show listing participant's company name, email or phone, the MLS icon and the exact MLS copyright notice; the website owner's branding may not appear inside the other firm's listing body.
- MLS icon and explanation on the first page showing listing content; icon on thumbnails.
- No display of offers of compensation from listing brokers to buyer brokers, except advertising potential compensation sharing on the participant's own exclusive listings.
- Disclaimers: "deemed reliable but not guaranteed"; IDX for consumers' personal, non-commercial use; source disclosure; scraping notice.
- Sellers may require AVMs and third-party comments to be disabled for their listing.
- A contact method for accuracy complaints and prompt correction.
- A "last updated" timestamp requirement was not found in this MLS's rules; many MLSs require one [UNVERIFIED for any specific MLS]. Keep it as a configurable rule that defaults ON (harmless and useful).

**2025 changes to NAR MLS policy (affects how local the rules are).**
- NAR repealed its "no commingling" rule in June 2025 and in November 2025 voted to let MLSs give access to non-REALTORS® ([S] Inman, https://www.inman.com/2025/12/17/nar-in-2025-staff-shakeups-risk-reduction-and-policy-moves/). A secondary source reports November 2025 changes effective January 2026 that remove national provisions limiting IDX display rights to REALTOR® members and leave more to each MLS ([S] https://pinnaclerealestateacademy.com/nars-historic-mls-policy-overhaul-18-major-changes-coming-january-2026; exact list [UNVERIFIED] on nar.realtor).
- Clear Cooperation Policy remains: list in the MLS within one business day of public marketing. Since 2025-03-25 (MLS implementation by 2025-09-30) sellers may choose "office exclusive" (filed, not shared, not publicly marketed) or "delayed marketing" (kept out of IDX and syndication for a period the MLS sets) with a signed seller certification ([P] https://www.nar.realtor/about-nar/policies/multiple-listing-options-for-sellers). Website implication: an agent may not "publicly market" a listing on their own site before it is in the MLS, and delayed-marketing listings may appear on the agent's own site before IDX shows them elsewhere, per seller choice and local rules.

**Agents with no feed.**
- Allowed to advertise: their own listings (with seller authority) and closed transactions they participated in. NAR SoP 12-4: may not advertise property without authority; 12-7: only participating brokers may claim "sold" ([P] Article 12 page above).
- Advertising another broker's exclusive listing without permission and without naming the listing broker is misleading in TX unless the listing broker waived disclosure in writing; advertising a property 10+ days after closing without its current status is misleading; offering a listing more than 10 days after the listing agreement ends is misleading ([P] 22 TAC §535.155(d)(13)–(15), https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-535-155).
- CA's AB 723 applies to altered photos on any listing advertising (section 4.8).
- Using MLS photos or remarks on a no-feed site is a copyright/MLS-licence question; most MLS rules claim the compilation copyright [UNVERIFIED per MLS]. Safest default: use the client's own photos and own copy.

### 3.2 Engine requirements
- MUST support three listing modes: `none`, `manual` (client-entered own listings and sold showcase), `idx_vendor` (embed or plugin), and SHOULD design a fourth, `api` (RESO Web API via a licensed feed, server-rendered), for a later phase.
- MUST keep a per-MLS rules profile (YAML) with fields: `listing_firm_attribution` (required, size rule), `mls_icon_url`, `copyright_notice`, `disclaimer_text`, `refresh_hours`, `last_updated_display`, `sold_display_allowed` and years, `confidential_fields`, `compensation_display` (default false), `avm_opt_out_supported`, `comments_opt_out_supported`. Unknown MLSs MUST default to the strictest values above.
- In `manual` mode, every listing MUST have `status` (active, pending, closed, off-market), `status_date`, `client_role`, `seller_authorization` boolean, and `photo_rights` (owned, licensed, MLS) fields; the checker MUST block publishing a closed listing with no status label, and SHOULD warn 10 days after `status_date` changes.
- MUST NOT copy MLS photos/remarks into manual listings unless the client asserts they have rights.
- MUST NOT display offers of compensation for other brokers' listings; MAY display the client's own compensation policy text only if the client opts in and their MLS allows it.
- SHOULD prefer vendors that render on the client's own domain (no iframe/subdomain) when recommending an IDX vendor.
- MUST show the IDX disclaimer block and MLS icon whenever any IDX content renders.

### 3.3 Open questions
- Whether each target MLS requires a visible "last updated" timestamp and the exact wording of disclaimers: must be read from each MLS's own rules; the engine should collect the MLS name at onboarding and prompt the client to paste their MLS's IDX display rules.
- How NAR's January 2026 MLS policy changes are being adopted locally [UNVERIFIED].

---

## 4. Compliance

### 4.1 Fair Housing Act advertising

**Findings**
- The Fair Housing Act makes it illegal to publish any ad indicating a preference, limitation or discrimination based on race, color, religion, sex, disability, familial status or national origin; it covers anyone placing ads in print or online, even for otherwise exempt properties ([P] HUD, https://hud.gov/program_offices/fair_housing_equal_opp/advertising_and_marketing). Courts use an "ordinary reader" test; there is no authoritative list of banned words, and "HUD approved" word lists should be treated with caution; meanings shift over time (NAR cites "exclusive neighborhood" and "master bedroom" as shifting) ([P] NAR training deck, https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf).
- NAR's rules of thumb: describe the property, not the people; avoid code words for neighborhood demographics; avoid racial, ethnic or religious landmarks; don't describe the ideal buyer ("ideal for empty nesters," "perfect for students"); describe your services, not the clients you want (language fluency is fine to promote) ([P] https://d7.nar.realtor/sites/default/files/documents/fair-housing-marketing-compliance-and-beyond.pdf; https://www.nar.realtor/links/avoid-fair-housing-violations-in-advertising).
- Florida Realtors adds that phrases like "No Section 8" can violate local source-of-income protections ([S] https://floridarealtors.org/news-media/news-articles/2020/05/fair-housing-act-words-matter-advertisements).
- NAR Code Article 10 (current): REALTORS® may not deny equal professional services based on race, color, religion, sex, disability, familial status, national origin, sexual orientation, or gender identity ([P] https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/2025-code-of-ethics-standards-of-practice/background-on-june-2025-changes). SoP 10-1: REALTORS® shall not volunteer information regarding the racial, religious or ethnic composition of any neighborhood and shall not engage in activity that may result in panic selling ([P] quoted via https://gmar.com/arbitration-ethics/code-ethics/duties-to-public). This is the "steering" risk for neighborhood and school content.
- HUD's 2024 guidance on advertising through digital platforms (audience targeting by protected traits or proxies like ZIP code, lookalike audiences, algorithmic delivery) was **withdrawn effective 2025-09-17** along with seven other FHEO documents; HUD's notice says the Act remains enforceable and complainants may still sue ([P] Federal Register, 2026-04-06, https://www.govinfo.gov/content/pkg/FR-2026-04-06/html/2026-06624.htm). The underlying statute still applies to targeted ads; the guidance is a useful risk map even though withdrawn ([P] text at https://www.naacpldf.org/wp-content/uploads/FHEO_Guidance_on_Advertising_through_Digital_Platforms-4-29-24.pdf).
- HUD also withdrew its 2021 memo implementing Executive Order 13988 (sexual orientation/gender identity enforcement) (same Federal Register notice). Many states and NAR's Code still protect those classes, so the engine must keep them in its checks.
- Equal Housing Opportunity logo/statement: HUD's former advertising guidelines in 24 CFR Part 109 were removed in 1996 as "nonbinding guidance," with HUD saying it would provide such guidance through handbooks instead ([P] 61 FR, 1996-04-01, https://www.govinfo.gov/content/pkg/FR-1996-04-01/html/96-7786.htm). So no federal regulation currently mandates the logo on a broker's website [conclusion from those sources; confirm against any state rule]. The fair housing **poster** must be displayed at brokers' places of business (24 CFR 110.10, [P] https://www.law.cornell.edu/cfr/text/24/110.10). The logo/statement is near-universal on brokerage sites and recommended (e.g., [P] footer statements on https://carolwoodre.com and https://livingtelluride.com).
- The 1995 HUD "Achtenberg memo" with word-by-word examples could not be retrieved from hud.gov during this research; its contents are therefore not relied on here [UNVERIFIED].

**Engine requirements**
- MUST include a fair-housing copy linter run on all generated and client-supplied text: flags (not auto-rejects) words/phrases describing people or preferred occupants (families/children/adults-only, students, singles, couples, empty nesters, retirees, religious or ethnic descriptors, nationality, disability terms like "no wheelchairs," "able-bodied"), religious or ethnic landmarks used as selling points, "exclusive"/"private"/"restricted" applied to neighborhoods, "safe"/"crime-free"/"good area"/"up-and-coming", source-of-income exclusions ("no Section 8"). Every flag MUST explain the reason and suggest property-focused alternatives.
- MUST NOT generate demographic composition content (race, religion, ethnicity, household type, age mix) for any neighborhood page, and MUST NOT rate schools or neighborhoods as "good/bad/best." Neighborhood pages SHOULD describe housing stock, amenities, commute, parks, events; school sections SHOULD list school names with links to the official district/state data and a neutral note that buyers should research schools themselves.
- MUST NOT use stock photos of people representing "typical residents"; images SHOULD show places and the real team.
- SHOULD include an Equal Housing Opportunity statement (text) and MAY include the logo in the footer by default; MUST allow the state module to require it.
- MUST include in its ad/marketing guidance (not the site itself) that housing ads must not target audiences by protected traits or proxies (ZIP-code exclusions, lookalikes built from skewed lists); paid-ad helpers MUST use platforms' housing special ad category where offered.
- The linter's word list MUST be data (versioned file), reviewed by a human, never presented as an exhaustive "approved" list.

**Open questions**
- Whether any of the five priority states requires the EHO logo/statement on websites specifically (none found in rules reviewed) [UNVERIFIED].
- Local source-of-income protected classes vary by city/state; the engine needs a jurisdiction lookup for rental ads [UNVERIFIED coverage].

### 4.2 State license advertising disclosures

**Findings (detailed in the table in section 10)**
- **California** ([P] DRE RE 559, https://dre.ca.gov/files/pdf/forms/re559.pdf; DRE RE 27, https://www.dre.ca.gov/files/pdf/re27.pdf): websites owned/controlled by the licensee are "first point of contact" materials (B&P 10140.6(b), Reg. 2773). Required: licensee's name, the responsible broker's identity, and the eight-digit license number of each licensee named (broker number optional); license number font no smaller than the smallest type in the material. Team ads: team name conspicuous, plus name and license number of at least one member; responsible broker identity as prominent as the team name; team name must include a member's surname with "team," "group," or "associates" and cannot include "broker"/"brokerage." Salesperson-owned DBA: broker identity equally prominent.
- **Texas** ([P] 22 TAC §535.155, https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-535-155; 22 TAC §531.20, https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-531-20; 22 TAC §531.18, https://www.law.cornell.edu/regulations/texas/22-Tex-Admin-Code-SS-531-18; TREC article, https://www.trec.texas.gov/article/trecs-advertising-rules-what-you-need-know): ad must name the license holder or team placing it; broker's name at least half the size of the largest contact information for any agent/team (for a logo, the broker's name inside it); homepage link in a readily noticeable place labelled "Texas Real Estate Commission Information About Brokerage Services" (≥10 pt) or "TREC Information About Brokerage Services" (≥12 pt); same for "Texas Real Estate Commission Consumer Protection Notice" (≥10 pt) or "TREC Consumer Protection Notice" (≥12 pt). Team names must not imply an independent brokerage ("brokerage," "company," "associates"); TREC's article says team names must end in "team" or "group" and be registered before use. Sales agents may not be called "broker"; associated brokers should use "associated broker"/"broker associate"; titles like owner/president/CEO implying a sales agent runs the brokerage are misleading, including in a URL.
- **Florida** ([P] Fla. Admin. Code 61J2-10.025, https://www.law.cornell.edu/regulations/florida/Fla-Admin-Code-Ann-R-61J2-10-025; 61J2-10.026, https://www.law.cornell.edu/regulations/florida/Fla-Admin-Code-Ann-R-61J2-10-026): all ads must include the licensed name of the brokerage firm, done so reasonable persons know they deal with a licensee; on internet ads, the brokerage name must be adjacent to or immediately above or below the point of contact information; a licensee's name must use at least the last name as registered. Team names may use "team" or "group," must not be in larger print than the brokerage name, and may not include Agency, Associates, Brokerage, Brokers, Company, Corporation, Corp., Inc., LLC, LP, LLP, Partnership, Properties, Property, Real Estate, Realty, or similar. No license-number requirement appears in the rule text reviewed.
- **New York** ([P] 19 NYCRR §175.25, https://www.law.cornell.edu/regulations/new-york/19-NYCRR-175.25; [P] DOS guidance, https://dos.ny.gov/system/files/documents/2021/08/fair-housing-guidance-for-re-lic-holders.pdf; [S] NYSAR legal update, https://www.nysar.com/wp-content/uploads/2025/01/2025_NYSAR_January_Legal_Update.pdf): websites are advertising. Agent/team websites need the supervising broker's authorization and remain under supervision; **every page**, including search-result pages, must include the required information; the homepage must link to the supervising broker's website (if it has one). Required: broker/brokerage name plus full address or telephone; the correct license type (abbreviations OK; "sales associate," "licensed sales agent," or plain "broker" for an associate are prohibited); full licensed name if a nickname is used; non-brokerage phone numbers labelled (cell, desk, etc.). Team names must include "team"; "associate," "realty," "group" are prohibited; team ads naming unlicensed people must say who is licensed. The NYS Housing and Anti-Discrimination Notice must be prominently displayed on licensees' websites (19 NYCRR §175.29 per DOS); NYSAR says the homepage link should be "above the fold." NYSAR also reports a homepage link to the Reasonable Accommodation/Modification notice and posting of Standardized Operating Procedures (RPL §442-H) on public websites, including agents' and teams' sites; DOS consent orders cited fines of $500–$6,000 for missing website disclosures.
- **Washington** ([P] WAC 308-124B-210, https://lawfilesext.leg.wa.gov/law/WAC/WAC%20308%20%20TITLE/WAC%20308%20-124B%20CHAPTER/WAC%20308%20-124B-210.htm; [P] DOL guidelines, https://dol.wa.gov/sites/default/files/2023-03/real-estate-advertising-guidelines.pdf): all advertising, including web pages, must include the firm name or licensed assumed name; brokers using another name/title/brand must display the firm's licensed name clearly and conspicuously with it, must not use terms suggesting a separate entity ("Inc.," "LLC," "firm," "company") or a firm/office ("realty," "realtors," "real estate"), and need advance written approval from the designated broker. DOL guidance: every viewable page should include the firm's and the broker's licensed names; social media disclosures no more than one click away. No license-number requirement found.

**Engine requirements**
- MUST hold state rules as versioned data (`states/<ST>.yaml`) with: required identity fields, per-element size/prominence rules, placement (every page vs. homepage), required homepage links (label text, minimum font size, target URL supplied by client or regulator), team-name allowed/banned terms, title restrictions, license-type label vocabulary, and source citations + `last_verified` date.
- MUST render a site-wide compliance footer AND a compact identity line near every contact point (FL adjacency rule) and on every page (NY, WA).
- MUST check team names against the state's banned/required terms at onboarding and refuse to build until resolved.
- MUST enforce relative sizing in CSS tokens (e.g., TX broker name ≥ 50% of largest agent/team contact text; FL team name ≤ brokerage name; CA license number ≥ smallest type) and verify with a checker that reads computed styles.
- MUST refuse to publish if a required state element is missing, and MUST treat unsupported states as "manual review required" with a generic federal-only footer plus a prominent warning to the operator.

### 4.3 NAR Code of Ethics (Article 12) and REALTOR® marks

**Findings** ([P] https://www.nar.realtor/about-nar/governing-documents/code-of-ethics/the-code-of-ethics-article-12)
- Article 12: honest, truthful communications; a true picture in advertising; professional status readily apparent.
- 12-1: don't call services "free" unless receiving no compensation from any source. 12-4: no advertising without authority. 12-5: firm name shown clearly in ads (or via a link to required disclosures). 12-7: "sold" claims only by participating brokers. 12-8: keep websites current. 12-9: firm websites show the firm name and state(s) of licensure; agent websites show the firm name and the agent's state(s) of licensure. 12-10: no deceptive framing, misleading content manipulation, deceptive metatags/keywords, content without attribution/permission, or misleading images. 12-11: disclose if consumer data collected online will be shared or sold. 12-12: no misleading URLs/domains. 12-13: only designations legitimately held.
- REALTOR® marks ([P] Membership Marks Manual, https://www.nar.realtor/sites/default/files/documents/2021-membership-marks-manual-2021-12-23.pdf): uppercase with ® where possible (never all lowercase in text); must sit next to the member's or brokerage's name with punctuation ("Sarah Rodriguez, REALTOR®"); not an occupational term (use the "member test"); no descriptive words ("Top Chicago REALTOR®," "my REALTOR®"); the definition ("member of the National Association of REALTORS®") at the bottom of the page where the term is first used; domains/emails may use lowercase and drop the ®, with the mark only next to the name, @, or extension; the Block R logo only from official files, unaltered, same color block and identifier, isolation space half the block width, minimum 20 px. Use only while a member in good standing.

**Engine requirements**
- MUST show, for REALTOR® clients, the firm name and state(s) of licensure on every site (12-9).
- MUST include a REALTOR®-term linter: uppercase + ®, adjacent to a name, no descriptors, auto-insert the definition footnote on the first page of use; MUST use "real estate agent/professional" for occupational wording.
- MUST NOT allow the Block R logo unless the client uploads the official file; MUST enforce min size and isolation.
- MUST flag "free" in relation to buyer or seller services (12-1).
- MUST include a privacy policy statement on whether lead data is shared or sold (12-11).
- MUST prevent non-REALTOR® clients from using the term/logo (`is_realtor_member` flag).

### 4.4 Accessibility (ADA) risk

**Findings**
- More than 5,000 digital accessibility lawsuits were filed in 2025; e-commerce was ~70%; "Real Estate Agencies and Properties" was under 1%; nearly 2,000 cases were in New York and California state courts combined ([S] UsableNet, https://blog.usablenet.com/ada-web-lawsuit-trends-2026). Counts differ by tracker (Seyfarth 3,117 federal website suits; EcomBack 3,948); about a quarter of suits targeted sites with accessibility overlay widgets installed ([S] summary at https://www.flarebuilt.com/blog/real-estate-website-ada-compliance). No court decision was found on site-owner vs. IDX-vendor liability for inaccessible embedded IDX search (same source).
- DOJ adopted WCAG 2.1 AA as the standard for state and local government sites (Title II rule, 2024) ([P] https://www.ada.gov/resources/2024-03-08-web-rule/); it does not bind private businesses but is the de facto target. DOJ withdrew 11 Title III technical-assistance documents on 2025-03-19; those did not specifically address websites and the ADA itself is unchanged ([S] https://www.accessibility.com/blog/the-dojs-withdrawal-of-11-ada-guidance-documents-what-it-means-for-website-and-mobile-accessibility).

**Engine requirements**
- MUST target WCAG 2.2 AA (superset of 2.1 AA) for all generated pages, with automated checks (axe-core or equivalent) in CI and a manual checklist (keyboard, focus, alt text for every listing photo, form labels/errors, contrast, captions for video).
- MUST NOT install accessibility overlay widgets.
- MUST generate an accessibility statement page with a contact method.
- SHOULD warn when a third-party embed (IDX iframe, chat widget, scheduler) is added that it may not meet AA and the client bears the risk.

### 4.5 Calls, texts and email consent (TCPA, state mini-TCPAs, 10DLC, CAN-SPAM)

**Findings**
- TCPA "prior express written consent" (needed for telemarketing calls/texts using an autodialer or artificial/prerecorded voice): a written agreement bearing the signature of the person (electronic signatures valid under federal law count) that clearly authorizes the seller to deliver such calls to a specified number, with a clear and conspicuous disclosure that they authorize it and are not required to sign as a condition of purchase ([P] 47 CFR §64.1200(f)(9), https://www.law.cornell.edu/cfr/text/47/64.1200). Telephone solicitations only between 8 a.m. and 9 p.m. called party's local time (§64.1200(c)(1)); revocation by any reasonable means honoured within 10 business days (§64.1200(a)(11)).
- The FCC "one-to-one consent" rule was vacated by the Eleventh Circuit on 2025-01-24 (*Insurance Marketing Coalition v. FCC*) and will not take effect ([P-ish law firm] https://www.wiley.law/alert-UPDATE-11th-Circuit-Vacates-FCCs-One-to-One-TCPA-Consent-Rule). Naming the specific business in the consent remains best practice.
- State mini-TCPAs: Florida's FTSA (amended 2023-05-25) counts checking a box as a signature and gives a 15-day cure after a "STOP" reply; Maryland's Stop the Spam Calls Act (effective 2024-01-01) imposes Oklahoma-style consent requirements on automated marketing calls/texts ([S] https://www.insideprivacy.com/advertising-marketing/tcpa/maryland-and-florida-update-their-telemarketing-laws/).
- 10DLC (carrier registration for business texting): campaigns are rejected if the SMS opt-in box is pre-checked; agreeing to Terms/Privacy does not count as SMS consent; a separate texts-only checkbox next to wording about what the texts are is recommended ([P] Twilio error 30925, https://www.twilio.com/docs/api/errors/30925). Since 2026-02-18 Twilio's registration has dedicated Privacy Policy URL and Terms URL fields ([P] https://www.twilio.com/en-us/changelog/-u-s--a2p-10dlc--campaign-registration---privacy-policy---terms-). Commonly required wording (message frequency, "Msg & data rates may apply," STOP/HELP, no sharing of mobile numbers with third parties for marketing) is widely cited by vendors but was not confirmed on a primary carrier document here [UNVERIFIED exact wording].
- CAN-SPAM: accurate headers, non-deceptive subjects, identify ads, valid physical postal address, working opt-out (≥30 days after send), honour opt-outs within 10 business days, responsibility stays with the sender; up to $53,088 per violating email ([P] FTC, https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business).

**Engine requirements**
- MUST render on every lead form that collects a phone number: an optional, **unchecked** SMS/call consent checkbox, separate from any terms/privacy acceptance, with configurable disclosure naming the business, purpose, that consent is not a condition of purchase, frequency, rates, STOP/HELP, and links to privacy policy and SMS terms.
- MUST record consent evidence server-side: timestamp, page URL, form version, exact disclosure text shown, IP/user agent, checkbox state, phone number; pass consent flag to the CRM.
- MUST generate a Privacy Policy and SMS Terms page suitable for 10DLC registration (stating mobile info is not shared with third parties for marketing; operator to confirm).
- MUST NOT submit the consent checkbox pre-checked or make it required for contacting by email/form.
- SHOULD include CAN-SPAM-ready footer data (postal address) for any newsletter template.

### 4.6 Privacy and tracking

**Findings**
- CalOPPA (Cal. B&P §22575): any operator of a commercial website collecting personal information from California consumers must conspicuously post a privacy policy listing categories collected and third parties shared with, any review/correction process, how changes are notified, effective date, how the site responds to Do Not Track signals, and whether third parties collect activity across sites ([P] https://law.justia.com/codes/california/code-bpc/division-8/chapter-22/section-22575/). No size threshold, so it applies to virtually every agent site that collects leads from Californians.
- CCPA/CPRA applies to businesses over the revenue threshold ($26,625,000 for 2025–2026; $28,488,750 from 2027-01-01) or meeting other criteria ([P] CPPA, https://www.cppa.ca.gov/regulations/cpi_adjustment.html). Other criteria (e.g., buying/selling/sharing personal information of 100,000+ consumers or deriving 50%+ of revenue from selling/sharing) were not re-read on the primary page [UNVERIFIED wording here]. Most solo agents fall below; large teams and brokerages, and anyone "selling/sharing" lead data, need review.
- NAR SoP 12-11 requires disclosure if online consumer data will be shared or sold (section 4.3).

**Engine requirements**
- MUST generate a privacy policy covering CalOPPA items for every site (default on in all states).
- MUST default to privacy-preserving analytics (cookieless or first-party) and no third-party ad pixels; adding pixels MUST be an explicit opt-in that triggers a consent banner and privacy-policy update.
- SHOULD include a CCPA module (notice at collection, "Do Not Sell or Share" link, Global Privacy Control handling) that activates when the client declares they meet thresholds or use ad pixels.

### 4.7 NAR settlement (effective 2024-08-17) and website effects

**Findings** ([S] summary of NAR FAQs at https://eseospace.com/blog/nar-settlement-website-changes/; NAR FAQ PDF could not be fetched; [P] MLS rule example at https://members.nnrmls.com/wp-content/uploads/2025/09/NNRMLS_Rules_and_Regs-Current.pdf §6.B, §6.C, §12.G)
- Offers of compensation to buyer brokers may not be made in the MLS; MLSs may not filter by compensation; IDX/VOW displays may not show other brokers' compensation offers; a listing broker may advertise potential compensation sharing for its own exclusive listings.
- Written buyer agreements are required before touring a home (including live virtual tours for a remote buyer); compensation must be objectively ascertainable, not open-ended. Open houses hosted for the seller don't require one.
- "Free" claims on buyer services conflict with SoP 12-1 unless no compensation from any source.
- Final court approval 2024-11-26 (same secondary source).

**Engine requirements**
- MUST NOT generate "our services are free to buyers" or similar copy; linter flags "free," "no cost to you," "seller pays" in service descriptions.
- MUST provide a buyer page module explaining, in client-approved wording, that a written agreement is signed before touring and that compensation is negotiable [content is the client's/broker's responsibility].
- MUST exclude compensation fields from any IDX display (section 3).

### 4.8 Digitally altered listing images (California AB 723)

**Findings** ([P] bill page, chaptered 2025-10-10 as Ch. 497, Stats. 2025, adding B&P §10140.8, https://calmatters.digitaldemocracy.org/bills/ca_202520260ab723): a broker or salesperson (or someone acting for them) who includes a digitally altered image in advertising for a property sale must disclose the alteration reasonably conspicuously on or adjacent to the image, with access (link/URL/QR) to the unaltered image; on websites they control, the unaltered versions must be included or linked. "Digitally altered" means adding, removing or changing elements (furniture, fixtures, flooring, walls, paint, landscape, views, utility poles, neighboring properties, etc.); basic edits (lighting, white balance, color correction, cropping, straightening, exposure) are excluded. Effective date: California's default of 2026-01-01 per secondary sources [S] (https://buildmylisting.com/ab-723-compliance-guide); not stated on the page read. NAR SoP 12-10 also bars misleading images nationally.

**Engine requirements**
- MUST carry an `altered` flag and `original_url` on every listing image; when `altered=true`, MUST render an adjacent "Virtually staged / digitally altered" label and a link to the original; MUST apply this in all states (best practice) and enforce it as blocking in CA.
- MUST NOT AI-generate or alter property photos itself.

### 4.9 Segment-specific extras

**Findings**
- Mortgage ads (Reg Z §1026.24(d)): stating a down payment, number of payments/term, payment amount, or finance charge triggers disclosure of down payment, full repayment terms, and APR (using that term, noting if it can increase) ([P] https://www.consumerfinance.gov/rules-policy/regulations/1026/24/). State NMLS-ID ad rules vary (TX example in 1.1).
- FTC Rule on Unfair or Deceptive Fees (effective 2025-05-12) covers live-event tickets and short-term lodging: the total price including all mandatory fees must be shown upfront and more prominently ([S] https://techcrunch.com/2025/05/05/ftc-bans-hidden-fees-for-live-events-and-short-term-rentals-effective-may-12/). Relevant to vacation-rental managers only.
- California SB 478 (all-in pricing, effective 2024-07-01) applies to rental ads per secondary source [S] (https://www.tenantcloud.com/laws/california/fee-transparency-laws).
- Wholesaling state laws (section 1.1 table).

**Engine requirements**
- MUST block mortgage payment/rate examples unless all Reg Z required terms are supplied.
- MUST, for rental listings, show rent plus all mandatory recurring fees as the headline price where a jurisdiction requires all-in pricing (CA; short-term rentals nationally).
- MUST, for investor/wholesaler sites, require the client to choose a state profile and display any state-required solicitation disclosure (e.g., Indiana's "This solicitation is not from a licensed real estate professional," quoted in [S] AARP guide above).

### 4.10 How a site generator should handle state variation
- Rules as data: `federal.yaml`, `states/<ST>.yaml`, `mls/<MLS>.yaml`, each with citations, `last_verified`, and a `confidence` (primary/secondary).
- Onboarding questionnaire captures: license state(s), license type and numbers for each person shown, brokerage legal/licensed name, assumed names, team name and registration, REALTOR® membership, MLS name(s), IDX vendor, whether they text leads, whether they meet CCPA thresholds, segment.
- A compliance checker (CLI) runs against built HTML: presence, placement (every page/homepage/adjacent to contact), computed font sizes and relative prominence, link labels, banned terms, image flags, form consent markup. Output: pass/fail plus a human checklist for the broker of record to sign off.
- Unsupported states: build allowed only with an explicit operator acknowledgment and federal-only defaults; output a "rules to confirm" list.

---

## 5. Tech landscape and pricing

### 5.1 Findings
List prices as compiled by comparison sites in late 2026 ([S] https://stackloupe.com/best/real-estate-websites and https://buildwithcurbside.com/guides/how-much-does-idx-cost; verify on vendor pages before quoting to clients):

| Platform | Price (monthly) | Setup | Contract / lock-in notes |
|---|---|---|---|
| Placester | $59 site + $25 MLS feed | optional $100–$700 | month to month; broad content licence |
| IDX Broker | $60 / $99 / $149 | unpublished | month to month; lead export only on mid tier |
| Showcase IDX | $94.95 (2 users), $124.95 (5) | none | monthly; WordPress plugin |
| iHomefinder | $169 (Essentials) to $399 (Maximizer) | n/a | 1 or 12 months, auto-renew |
| Realtyna | $99–$449 per MLS feed | ~$425 integration | developer-oriented |
| AgentFire | $165–$215 | $800–$6,500 | vendor keeps the site; can't move host |
| Agent Image | $199.99 hosting + quoted design | unpublished | 12-month term; cancellation fee; site/domain held until paid |
| Real Estate Webmasters | $350–$499 | n/a | 12-month auto-renew |
| Real Geeks | $399 (2 users) | $500 | 6/12-month term; broad data licence incl. AI training |
| Sierra Interactive | $359.95 prepaid / $424.95 monthly (1 user) | $500 (waived prepaid) | 12-month term |
| Luxury Presence | quote only | quote | 12-month term |
| Lofty, BoldTrail (formerly kvCORE), BoomTown | quote only | — | typically brokerage-level deals |

Squarespace/Wix sites typically add IDX through a vendor widget or iframe; WordPress sites use plugins such as Showcase IDX, iHomefinder, Realtyna or IDX Broker. Entry IDX tiers commonly use iframes or vendor subdomains (SEO value accrues to the vendor) ([S] curbside guide above).

**Where small businesses are underserved** (synthesis): (1) lock-in and ownership (12-month terms, vendor keeps site/domain, broad content/data licences); (2) sameness: thousands of sites on the same themes; (3) performance and accessibility of embedded IDX; (4) compliance left to the agent (TX/NY homepage links, team names, CA license numbers often missing, e.g., Path & Post's captured homepage showed no license numbers or EHO logo, [P] https://pathpost.com); (5) CRMs bundled whether wanted or not; (6) price: $165–$425/month is high relative to a $59k median income.

**Hosting expectations:** fast, HTTPS, custom domain, form backend, uptime, easy edits for listings/sold/reviews/blog. A static site on a CDN with serverless form handling meets this at very low cost (engineering judgement, not sourced).

### 5.2 Engine requirements
- MUST output a portable, client-owned codebase (static-first, e.g., Astro/Next static export) deployable to any static host; no vendor lock-in.
- MUST keep listing/sold/review/team data in simple content files (Markdown/YAML/JSON) editable without code, with a schema validator.
- MUST integrate with existing IDX vendors as an optional embed, isolating their scripts from the rest of the page's performance where possible.
- SHOULD support CRM delivery via Follow Up Boss API, generic webhook, and email.
- MAY later add a RESO Web API adapter (server-rendered listing pages on the client's domain) for clients with an approved feed licence.

### 5.3 Open questions
- Current list prices for Lofty, BoldTrail, Luxury Presence (quote-only) [UNVERIFIED].
- Whether Showcase IDX's "no iframe/subdomain" claim holds on all plans [S, vendor claim].

---

## 6. What great looks like

### 6.1 Exemplars (agent, team and small-brokerage sites cited by multiple roundups; three were read directly)
Formal awards are thin for this niche: the WebAward "Best Real Estate Website" winners for 2024–2026 were Carlson Partners (2024), Compass (2025) and Select Living (2026), mostly not small practitioners ([P] https://www.webaward.org/category/Real_Estate/best-real_estate-websites.html). The list below comes from design roundups and direct inspection.

| # | Site | Type / market | What makes it work |
|---|---|---|---|
| 1 | pathpost.com (Path & Post) | Boutique brokerage, North Atlanta | Headline "You need a trusted guide"; Search/Buy/Sell up front; ~18 named communities + 9 counties + niche searches (horse farms, active adult); hard proof with numbers and review-platform links; buying-before-selling and off-market request paths ([P] read directly) |
| 2 | carolwoodre.com (Carolwood Estates) | Independent brokerage, Beverly Hills | Exclusives and a deep "Sold" archive as proof; careful disclosures (DRE number, EHO, sold-attribution caveat, altered-photo note, SMS consent) ([P] read directly) |
| 3 | livingtelluride.com (Raible team) | Two-person team, Telluride | Site doubles as a destination guide; area cards per town/county; named principals with 50+ years local experience; brokerage affiliation and fair housing statement in footer ([P] read directly) |
| 4 | jesse carlson (jessecarlson.com) | Solo, Twin Cities | Headline describes how he works, then names his market; booking + search CTAs ([S] routeless) |
| 5 | soflohomesgroup.com | Team, Broward/Miami-Dade | License number and service counties beside contact buttons; working tap-to-call ([S] routeless) |
| 6 | carlinwright.com | Solo, NYC | Live market-intelligence block on homepage; restrained monochrome; credentials consolidated ([S] wpresidence) |
| 7 | gingermartin.com | Solo/team, Napa Valley | One strong still image + sales stat; Lifestyle section with community guides ([S] wpresidence) |
| 8 | kumarawilcoxon.com | Solo, Austin | IDX pre-filtered to the client's actual market segment; support staff page; press logos ([S] wpresidence) |
| 9 | yanceyrealty.com | Small brokerage, Charlotte | Market line above headline; separate buyer/seller/value/agent paths on mobile ([S] routeless) |
| 10 | oasisgroupfl.com | Team, Sarasota | "How can we help" split into buyer/seller paths; area guides with embedded search; new listings to email ([S] wpresidence) |

Common traits: one named market; a human face and name; specific, sourced proof; few, clear paths (search, sell/value, talk); area content written by someone who lives there; compliance information visible but quiet.

### 6.2 Failure patterns (consolidated from sections 2.5 and sources)
No mobile tap-to-call; overlays covering actions; hero with no action; missing identity/brokerage/license on first screen; unsourced superlatives; carousels and autoplay video; iframe IDX on another domain; stale listings and "sold" items without status; boilerplate copy; fake "off-market" sections; listings outside the agent's real market; leads not followed up; missing state homepage links (TX IABS/CPN, NY FHN/SOP).

### 6.3 Engine requirements
- MUST include an "exemplar-derived" homepage contract: identity line, market, primary actions, proof block with sources, area entry points, contact.
- MUST run a "slop check" (section 7) and a "failure-pattern check" (the list above) before publish.
- SHOULD let the client restrict IDX/default searches to their real market and price band.

---

## 7. Content, copy and photos

### 7.1 Findings
- Specific, verifiable numbers outperform general claims; inflated numbers and vague claims are listed as anti-patterns ([S] https://wpresidence.net/real-estate-agent-website-examples/). Generic lines like "I will work tirelessly" are a named mistake; recommended: distinct voice, specific local detail, clear opinions ([S] https://theagentcentric.com/blog/top-real-estate-website-mistakes/).
- Buyers rate photos (81%) and detailed property information (77%) as the most useful website features ([P] NAR 2025 Profile).
- Exemplar headlines describe method or promise plus market ("Real estate made simple, thorough, and refreshingly human" + Twin Cities; "You need a trusted guide" + North Atlanta communities) ([S] routeless; [P] pathpost.com).
- Guarantees and big numbers need terms and context ([S] routeless).
- Fair housing constraints (4.1) and NAR "free"/"sold" rules (4.3, 4.7) shape copy.

### 7.2 Engine requirements
- MUST collect raw material before writing: the agent's own words (interview questions: why this market, how you work, a deal you're proud of, what you tell first-time sellers), real numbers with sources, real reviews, real closed deals, neighborhoods they actually work, photos they own.
- MUST write in the client's voice (first person for solo agents, "we" for teams), short sentences, concrete nouns, named places, numbers with dates.
- MUST run a generic-phrase linter (data file) flagging stock real-estate clichés ("dream home," "seamless experience," "work tirelessly," "second to none," "your trusted partner," "unparalleled," "nestled," "boasts," "look no further," "luxury living at its finest," "top-producing" without data, etc.) and require a specific rewrite.
- MUST NOT invent facts (sales figures, years, awards, reviews, school names, statistics). Missing facts become visible TODO placeholders that block publish.
- MUST require a professional headshot (or flag its absence) and SHOULD require at least one place photo per area page that the client owns or has licensed; MUST record image credit/rights.
- MUST flag stock photography of people and of generic houses used as if they were the client's listings.
- SHOULD support at least English and Spanish copy variants (a common local need) [market need inferred, not sourced].

---

## 8. Consolidated requirements checklist

**Identity and licensing**
- [ ] MUST: brokerage licensed name on every page and adjacent to every contact point (FL adjacency; NY/WA every page; NAR 12-5/12-9).
- [ ] MUST: state(s) of licensure on firm and agent sites for REALTOR® members (NAR 12-9).
- [ ] MUST: per-state license-number display (CA eight-digit number for each named licensee; font ≥ smallest type).
- [ ] MUST: per-state prominence rules (TX broker name ≥ half the largest agent/team contact text; CA broker identity as prominent as team name/DBA; FL team name not larger than brokerage name).
- [ ] MUST: team-name validator per state (CA surname + team/group/associates, no "broker"; TX/FL/NY banned words; WA no entity/office terms).
- [ ] MUST: license-type labels per state (NY exact titles; TX "sales agent"/"broker associate").
- [ ] MUST: state homepage links (TX IABS + CPN with exact labels and minimum font sizes; NY Fair Housing Notice above the fold, Reasonable Accommodation notice, SOP; NY link to supervising broker's site).
- [ ] MUST: REALTOR® mark linter and definition footnote; logo only from official file.

**Fair housing**
- [ ] MUST: fair-housing linter on all copy; property-not-people rule; no demographic or school-quality characterizations; no "ideal buyer" language.
- [ ] MUST: EHO statement in footer (default on); poster requirement noted for physical offices (outside site scope).
- [ ] MUST: no people-stock imagery as "residents"; paid-ad guidance excludes protected-trait/proxy targeting.

**Listings**
- [ ] MUST: listing modes none/manual/idx_vendor; per-MLS rule profile with strict defaults.
- [ ] MUST: IDX attribution, MLS icon, disclaimer, copyright notice, 12-hour refresh, no modification, no confidential fields, no compensation display.
- [ ] MUST: manual listings carry status, status date, client role, seller authorization, photo rights; sold claims only with participating role.
- [ ] MUST: altered-image label + original link (blocking in CA).
- [ ] SHOULD: "last updated" timestamp on listing pages (default on).

**Leads and consent**
- [ ] MUST: unchecked, separate SMS/call consent with full disclosure and links; consent evidence stored.
- [ ] MUST: server-side lead delivery; CRM keys never in the browser; Follow Up Boss events API + webhook + email.
- [ ] MUST: no automated valuation by default; valuation = request for CMA/BPO.
- [ ] MUST: no forced registration by default.
- [ ] MUST: showing-request form notes buyer-agreement-before-touring (client wording).

**Privacy and accessibility**
- [ ] MUST: CalOPPA-complete privacy policy on every site; data sharing/selling disclosure (NAR 12-11).
- [ ] MUST: privacy-preserving analytics by default; pixels opt-in with consent banner; CCPA module when thresholds met.
- [ ] MUST: WCAG 2.2 AA target, automated + manual checks; no overlays; accessibility statement.
- [ ] MUST: SMS Terms page for 10DLC registration.

**SEO**
- [ ] MUST: JSON-LD RealEstateAgent/Organization/Person/Breadcrumb/Article; consistent NAP; GBP checklist.
- [ ] MUST: block templated near-duplicate neighborhood pages; require client-specific local content.
- [ ] SHOULD NOT: expect review stars from self-hosted reviews.

**Content quality**
- [ ] MUST: no invented facts; sourced and dated numbers; reviews only verbatim with source.
- [ ] MUST: generic-phrase linter; client-voice interview step.
- [ ] MUST: first mobile screen shows name, brokerage, market, tap-to-call, one primary action.
- [ ] MUST: no hero carousel or above-the-fold mobile autoplay; performance budget checks.
- [ ] MUST: staleness checker for listings, stats and posts.
- [ ] MUST: no "free to buyers" copy.

**Platform**
- [ ] MUST: client-owned, portable static output; content in editable files; no lock-in.
- [ ] MUST: refuse publish on missing required state elements; unsupported states need operator acknowledgment.
- [ ] MUST: every rule file carries citations and `last_verified`.

---

## 9. Per-state disclosure data

| Item | Federal / national (all states) | California (DRE) | Texas (TREC) | Florida (FREC) | New York (DOS) | Washington (DOL) |
|---|---|---|---|---|---|---|
| Brokerage name required on site | NAR 12-5/12-9 for REALTORS® | Yes: responsible broker's identity (B&P 10140.6(b), 10015.4; Reg 2773) | Yes; broker name ≥ ½ size of largest agent/team contact info (§535.155(a)(2)) | Yes: licensed brokerage firm name in all ads (61J2-10.025(1)) | Yes: broker/brokerage name + full address or phone (§175.25(c)(1)–(2)) | Yes: firm name or licensed assumed name (WAC 308-124B-210(1)) |
| Placement | — | All first-point-of-contact materials incl. licensee-controlled websites | Readily noticeable location; no explicit every-page rule found | Internet ads: adjacent to or immediately above/below point-of-contact info (61J2-10.025(3)(a)) | Every page of agent/team website incl. search results (§175.25(d)(3)(ii)) | DOL guidance: every viewable page should show firm and broker licensed names |
| Agent license number | Not federal | Required: 8-digit number of each named licensee; broker number optional; font ≥ smallest type | Not required by §535.155 text reviewed | Not required by rule text reviewed | Not required; license **type** must be stated accurately | Not addressed in guidance reviewed |
| Agent name rules | NAR 12-13 designations only if held | Licensee's name shown | Sales agent not called "broker"; associated broker titles; no owner/CEO titles implying control | At least last name as registered (61J2-10.025(2)) | Licensed name; nickname only with full name shown; label non-brokerage phone types | Licensed name |
| Team-name rules | — | Surname + "team"/"group"/"associates"; no "broker"/"brokerage"; broker identity as prominent as team name; ≥1 member name + license # (B&P 10159.6–10159.7) | No terms implying independent brokerage ("brokerage," "company," "associates"); TREC says end in "team"/"group"; register before use | "Team"/"group" allowed; banned list (Agency, Associates, Brokerage, Company, Inc., LLC, Properties, Real Estate, Realty, etc.); team name not larger than brokerage name (61J2-10.026) | Must include "team"; "associate," "realty," "group" prohibited; state who is licensed (§175.25(e)) | No entity terms (Inc., LLC, firm, company) or office terms (realty, realtors, real estate) in unlicensed names/brands; designated broker written approval |
| Required homepage links/notices | — | — | IABS link: "Texas Real Estate Commission Information About Brokerage Services" ≥10 pt or "TREC Information About Brokerage Services" ≥12 pt (§531.20); CPN link: "Texas Real Estate Commission Consumer Protection Notice" ≥10 pt or "TREC Consumer Protection Notice" ≥12 pt (§531.18) | None found | Housing and Anti-Discrimination Notice prominently on websites (§175.29 per DOS; NYSAR: homepage, above the fold); Reasonable Accommodation notice link [S]; SOP posted (RPL §442-H) [S]; homepage link to supervising broker's site (§175.25(d)(3)(ii)) | None found |
| Fair housing | FHA §804(c) applies to all ads; HUD poster at places of business (24 CFR 110); EHO logo not federally mandated for web (Part 109 removed 1996), recommended | + CA protected classes [state list UNVERIFIED here] | + TX [UNVERIFIED] | + FL; local source-of-income rules [S] | + NY Human Rights Law; FHN required | + WA [UNVERIFIED] |
| Other website items | TCPA consent; CAN-SPAM; ADA risk; NAR settlement (no compensation in IDX); REALTOR® marks | CalOPPA privacy policy; CCPA if thresholds; AB 723 altered images (B&P 10140.8); SB 478 all-in rental pricing [S]; MLO NMLS on first-contact materials | Value claims need disclosed appraisal or §535.17 basis; no advertising others' listings without permission; status required 10+ days after closing | FTSA mini-TCPA for texting [S] | Supervising broker authorizes and supervises agent sites; DOS fines $500–$6,000 cited [S] | Social media disclosure ≤ one click away |
| Primary sources | HUD; 47 CFR 64.1200; FTC CAN-SPAM; NAR | dre.ca.gov RE 559, RE 27 | 22 TAC 535.155, 531.18, 531.20 | Fla. Admin. Code 61J2-10.025/.026 | 19 NYCRR 175.25; DOS FH guidance | WAC 308-124B-210; DOL guidelines |

---

## 10. Unverified items and open questions (consolidated)

1. HUD 1995 "Achtenberg" advertising memo: not retrieved; no word-level rules here rely on it.
2. Whether any priority state mandates the EHO logo/statement on websites.
3. NY Reasonable Accommodation notice citation (9 NYCRR 466) and exact SOP website mechanics: secondary sources only.
4. NAR settlement FAQ numbers (53–55) on website compensation display: secondary summary only; MLS rule text (NNRMLS) confirms the IDX prohibition.
5. NAR's November 2025 MLS policy repeals (effective January 2026): secondary sources only.
6. Per-MLS "last updated" timestamp and exact disclaimer wording: varies; must be read from each client's MLS.
7. CCPA non-revenue applicability criteria wording: not re-read on primary page.
8. 10DLC exact required consent/privacy wording: carrier primary documents not read; Twilio confirms unchecked opt-in and privacy/terms URL fields.
9. AB 723 effective date (2026-01-01 assumed from CA default and secondary sources).
10. Vendor prices: from comparison sites (late 2026), not each vendor's page; quote-only vendors unknown.
11. Exemplar sites 4–10: judged from secondary roundups, not inspected directly.
12. Share of agents with personal websites; state protected-class lists for CA/TX/FL/WA.
13. TX inspector advertising rule (22 TAC 535.221) content.

**Recommendation to the roadmap agent:** build the compliance layer (state/MLS rule files + checker) as its own early phase, because every template and copy skill depends on it; ship CA, TX, FL, NY, WA first with a documented process for adding states and a `last_verified` review cadence (suggest quarterly).
