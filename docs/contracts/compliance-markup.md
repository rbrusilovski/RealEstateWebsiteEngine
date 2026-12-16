# Contract: compliance markup

Code: `packages/cli/src/checks/compliance/markup.js` (helpers), `packages/schema/src/data/rule.js`
(`PAGE_KINDS`). Tests: `packages/cli/test/compliance-markup.test.js`. Roadmap § 1.3 "Compliance markup
contract" (written in Phase 2, rendered by the template from Phase 4).

Built pages mark what compliance checks verify with `data-re-*` attributes, so a check finds the identity
line, a contact point or a required link without guessing. Scope (which text one rule judges together:
one financing ad, one listing card, one contact point's surroundings, one licensee's title) comes only from
the scope marks (§ Scope marks); outside them a check reads two fixed readings and reports an acknowledgeable
`confirm` wherever its verdict would depend on the scope, never a silent pass (D-017, D-018). Marks that find
a thing (a contact point, a required link, an identity part) keep a heuristic fallback for pages that carry no
marks (hand-built pages, sites not made from the template). Marks never weaken a check: a mark tells a check
where to look, it never exempts anything.

This file defines the marks and how checks read them. It states no legal requirement: which element a
state or rule requires, with which label and where, lives in the rule data (`data/compliance/**`, rule
`params`) and is explained in `knowledge/compliance/`.

## General rules

- **Attributes.** All marks are `data-re-<name>` attributes (values lower-case kebab, except rule ids,
  which are UPPER-KEBAB as in the data). The page kind is a `<meta>` element (below).
- **Visibility.** A marked or heuristic element counts only when it is visible by markup alone: neither it
  nor an ancestor has the `hidden` attribute or an inline `style` with `display:none` or
  `visibility:hidden`, it is not an `<input type="hidden">`, and it does not sit inside `script`, `style`,
  `template`, `noscript`, `iframe`, `object`, `head` or `title`. Stylesheet rules (for example a
  `.visually-hidden` class) are not evaluated by the static checks; Phase 3's browser harness computes
  styles, sizes and prominence.
- **Visible text** (`visibleText`) is the text of a page's `<body>` (or of one element) outside the
  elements above, plus the `alt` text of `<img>` and `<input type="image">`. Block-level elements and `<br>`
  start new lines; white space inside a line collapses to one space. Text checks (fair-housing, "free",
  REALTOR®, Reg Z) read this text.
- **Fail closed.** Where markup and heuristics could disagree, the contract picks the reading that reports
  more, never less (see each section). Outside every scope mark, every pass holds under the strict reading
  (§ Scope marks).

## Page kinds

A page declares its kind in its `<head>`:

```html
<meta name="re-page-kind" content="listings-index">
```

| Kind | Pages | URL-path heuristic when the meta is absent (lower-cased path, first match wins) |
|---|---|---|
| `home` | the homepage | `/`, `/index.html` |
| `contact` | contact page | `/contact/`, `/contact-us/` (also `.html`) |
| `legal` | privacy policy, SMS terms, accessibility, fair housing, notices and other legal pages | `/privacy/`, `/privacy-policy/`, `/terms/`, `/terms-of-use/`, `/terms-of-service/`, `/sms-terms/`, `/accessibility/`, `/fair-housing/`, `/legal/`, `/notices/`, `/disclosures/` and pages below them |
| `listings-index` | listing search, listing index and sold-listing index pages (the IDX search page included) | `/listings/`, `/properties/`, `/homes-for-sale/`, `/search/`, `/idx/`, `/sold/` (the index itself) |
| `listing` | one listing | a page below `/listings/`, `/properties/`, `/homes-for-sale/` or `/sold/` |
| `person` | one agent or team member | a page below `/people/`, `/agents/` or `/team/` |
| `neighborhood` | one neighborhood or area guide | a page below `/neighborhoods/`, `/areas/` or `/communities/` |
| `post` | a blog post or market report | a page below `/posts/`, `/blog/`, `/news/` or `/market-reports/` |
| `other` | any other page (about, thanks, home-value, buy, sell, collection indexes not listed above) | everything else |

The meta wins when its `content` (trimmed, case ignored) is one of these kinds; an absent, empty or
unknown value (including `all`) falls back to the path heuristic. Every page has exactly one kind.
`pageKind(page)` returns it; `pageKindInfo(page)` also says whether it came from `meta`, `path` or
`default`. Phase 4's template emits the meta on every page, so the heuristic serves only unmarked sites.

**`applies_to.pages`** in rule data takes these kinds plus `all` (absent, empty or `all` = every page). It
is not a scope filter: the check runner never filters findings by page. A plugin that reports a rule on a
page first tests the page's kind against the rule (`rulePagesInclude(rule, pageKind(page))`) and skips
pages the rule does not cover. The requirements lookup (`requirementsFor({ states, segment, pageKind })`,
Phase 2 Step 6.5) filters rules by the same test.

## Contact points

`data-re-contact="<kind>"` marks each place a consumer can reach the licensee: kinds `phone`, `email`,
`sms`, `form`, `address`, `chat`. Put it on the link, form or container that holds the contact detail. A
mark with no value or an unknown value still counts: its kind comes from its `href` scheme, `form` for a
`<form>`, else `other`.

Heuristic (always on, so markup never hides a contact point): every visible `<a>` whose `href` starts with
`tel:` (phone), `mailto:` (email) or `sms:` (sms), and every visible contact `<form>` (one holding an
`email` or `tel` input or a `<textarea>`, not `role="search"` and not inside a `<search>` element), unless
a marked contact point contains it. `contactPoints(page)` returns marked and heuristic points in document
order with `kind`, `value` (the `href`, the form's `action`, else the text), `source` and position.

## Identity line

`data-re-identity` marks the brokerage identity and its parts:

| Value | Marks |
|---|---|
| `line` | one identity line (a container holding parts) |
| `brokerage` | the brokerage's licensed name or registered assumed name |
| `team` | the team name |
| `licensee` | a licensee's name |
| `license-number` | a license number |
| `license-type` | a license-type label (e.g. the state's term for a sales agent) |
| `license-states` | the states of licensure |
| `broker-address` | the broker's address |
| `broker-phone` | the broker's phone number |
| `title` | a licensee's displayed title or role ("Founder, Team Lead"); a scope mark (§ Scope marks), read by `compliance.license-labels` (§ Required links, last paragraph) |

`identityLines(page, expected)` returns lines with their parts. With any `data-re-identity` mark on a page,
only marks count on that page: each `line` holds the marked parts inside it (the innermost line owns a
part), and a marked part outside every line is a line of its own. A page with no identity mark uses the
heuristic: for each expected value the check passes (brokerage, team and licensee names, license numbers,
from `site.yaml` and people content; case and white space ignored), the innermost visible elements whose
text holds it are parts, and their nearest block is the line. A page that marks identity must mark all of
it; unmarked mentions on a marked page do not count.

How `compliance.identity` (Step 3.4) reads these: a marked part satisfies a requirement only when its text
names the expected value from site content (a marked `brokerage` naming another firm does not count;
`broker-phone` compares the ten digits, so any spelling works), and a `license-number` part is compared
digit for digit. A licensee counts as **named** on a page when their full name is in the page's visible
text or in a marked `licensee` part, marked page or not (fail closed: a mention always triggers the
license-number requirement, while only marks can meet it on a marked page). On unmarked pages the
expected values include the brokerage phone's usual spellings.

**Next to each contact point** (`FL-IDENTITY`, placement `contact-points`; Stage 7 Step 7.6, review round 5
C9). A contact point inside a contact area (`markScope(cp.element, 'contact-area')`: a visible
`data-re-contact-area` element or `data-re-identity="line"` element around it) is judged against every enclosing
contact scope, from the innermost identity line up to and including the innermost `data-re-contact-area`; with
no `data-re-contact-area` around it, every enclosing identity line. It passes only when each required element
lies inside one of them, else `FL-IDENTITY` (`evidence.reading: 'marked'`), wherever else on the page the
element sits. So a per-agent identity line holding the phone, inside a contact area whose brokerage line sits
just above it, passes; a brokerage outside the innermost `data-re-contact-area` (just above it, or in an outer
contact area) does not count. A contact
point in no contact area is judged with the two readings of § Scope marks, as a missing requirement: narrow,
the element shares the contact point's run (`sameRun(element, cp.element)`); wide, the element is anywhere on
the page. `FL-IDENTITY` when the page lacks the element, `FL-IDENTITY-UNMARKED` when it is only elsewhere
(lenient by design, A29).

## Required links

`data-re-required-link="<RULE-ID>"` marks the link a rule requires (e.g. `TX-IABS-LINK`), on the `<a>`
itself or on a container holding it. A mark on a container stands for the first visible `<a href>` inside
it: the label is that link's visible text (with image `alt` text) and the target its `href`, so other text
in the container (" (PDF)") is not part of the label. A container with no link has no target and its own
text as label (a notice shown on the page, for rules that allow it). Exact labels, targets and placement
come from the rule's `params`.

`requiredLinks(page, { rule, labels })` returns the marks for `rule`. When none is marked for that rule, the
heuristic returns the visible `<a href>` links whose label equals one of `labels` (case and white space
ignored), so an unmarked page still passes with the exact label. A marked link with the wrong label is
reported by the check, never replaced by a heuristic match.

Required-link keys (Step 3.5, `compliance.required-links`; the rule data gives labels and placement):

| Mark value | Where | Label | Target | Unmarked pages |
|---|---|---|---|---|
| `TX-IABS-LINK` | homepage | exactly "Texas Real Estate Commission Information About Brokerage Services" or "TREC Information About Brokerage Services" | opens (below) | a visible link with one of the labels |
| `TX-CPN-LINK` | homepage | exactly "Texas Real Estate Commission Consumer Protection Notice" or "TREC Consumer Protection Notice" | opens | a visible link with one of the labels |
| `NY-HOUSING-NOTICE` | any page | any (the mark identifies it); a marked element with no link is the notice shown inline | opens, or none when shown inline | a visible link whose label contains "Housing and Anti-Discrimination Notice" |
| `NY-BROKER-SITE-LINK` | homepage, when `identity.brokerage.website` is set | any | a page on that website's host (`www.` ignored) | a visible link to that host |

Labels are compared with case and white space ignored. A target **opens** when it is an `http(s)` or
protocol-relative address, or a path (absolute or relative to the page, query and fragment dropped) that a
file of the built site serves (`/x/` -> `x/index.html`; `/x` -> `x`, `x/index.html` or `x.html`); an empty
or fragment-only `href`, another scheme (`mailto:`, `javascript:`) or a missing file does not. When marks
exist for a rule on a page, only they count, and every marked link with a wrong label or target is
reported; an unmarked candidate with a bad target is reported only when no candidate on that page (for
`NY-HOUSING-NOTICE`: on the site) satisfies the rule. Label sizes and "above the fold" are Phase 3's.

`compliance.license-labels` (Step 3.5; titles as of Stage 7 Step 7.8, D-020) reads the identity line's
`license-type` and `title` parts: each belongs to the nearest marked `licensee` before it in the same line
(else the first after it). For each person licensed in the rule's state and each prohibited label that concerns
them (`labelMatches`, the rule's `params.prohibited`):

- **Blocker** (`TX-LICENSE-TITLE`, `NY-LICENSE-TYPE`; the lenient reading of a forbidden neighbour): the label is
  in a marked `licensee` part beyond the name, in a `license-type` or `title` part the person owns, or it is the
  whole **first segment** after the person's full name in the visible text: after optional white space, one
  separator (`,` `|` `/` `:` `(` `·` `–` `—`, or `-` before a space), the text up to the next of those, `.`, `;`,
  `)` or the line end, equal to the label (case ignored, a plural "s" allowed): "Maren Okafor, Broker", "Maren
  Okafor | Owner". The same titles inside a marked `title` part are blockers whatever their place. A marked part
  gives `evidence.reading: 'marked'`, located at the part; a first segment `evidence.reading: 'unmarked'` (it is
  read from text, and holds under both readings), located at the page.
- **Twin confirm** (`TX-LICENSE-TITLE-UNMARKED`, `NY-LICENSE-TYPE-UNMARKED`; the strict reading, the whole page,
  as for every forbidden neighbour): on a page whose visible text names the person (whole-word full name), the
  label anywhere in the page's visible text once the brokerage and team names and the text of every marked
  identity part are taken out (every part: `licensee`, `license-type`, `title`, `brokerage`, `team`,
  `license-number`, `license-states`, `broker-address`, `broker-phone`, whoever owns it; each marked part is
  judged by the blocker rule for its owner, so another licensee's marked `license-type` on a shared line gives
  no twin), when the page has no blocker for that person and label; one per person and label per page, located at
  the page, `evidence.reading: 'unmarked'`. Fail closed: a `license-type` or `title` part with no marked
  `licensee` in its line, and a `licensee` part naming none of the site's people, have no owner to judge them, so
  their text stays in the page text the twin reads. So does a `license-type` or `title` part whose owning
  `licensee` part names none of them ("Maren · Broker" marked, with licensee part "Maren"): a marked `license-type`
  or `title` part is taken out only when its owner names one of the site's people. So "Maren Okafor, Founder, Broker" in prose and
  "<h3>Maren Okafor</h3><p>Broker</p>" ask; "Sponsoring Broker: Tidewater Lane Realty LLC" inside the marked
  `brokerage` part and "Sponsored by Tidewater Lane Realty LLC" pass. Known cost (D-018, D-020): a label word in prose on such a page ("Maren Okafor helps owners ...") is a
  confirm.

A sponsoring broker's label is placed inside the `brokerage` part. The title window and its word lists are
removed. The `role_title` and site-URL checks are unchanged (`check-plugins.md`).

## Listing, IDX and image marks

| Mark | On | Read by |
|---|---|---|
| `data-re-listing="<listing id>"` | a listing card or block, tying the text inside it to one content listing; a scope mark (§ Scope marks) | Steps 5.2, 5.4, 7.5 |
| `data-re-listing-group` | an element holding listing cards (a grid or section with its heading or ribbon; a lone card gets its own); a scope mark | Step 7.5 |
| `data-re-sold-role` | the text stating the agent's role in a sold or closed listing ("Represented the buyer") | Step 5.2 |
| `data-re-idx="block"` | an IDX block (vendor embed, facade or featured summary) | Step 5.1 |
| `data-re-idx="disclaimer"`, `"mls-icon"`, `"listing-firm"`, `"copyright"`, `"last-updated"` | the parts of an IDX block, inside it | Step 5.1 |
| `data-re-altered` | an `<img>` showing an altered or virtually staged image, or a container such as its `<figure>`; on a container, a scope mark: the image's label and original link sit inside it | Steps 5.3, 7.7 |
| `data-re-altered-label` | the visible label saying the image is altered | Step 5.3 |
| `data-re-original-link` | the link to the unaltered original | Step 5.3 |

Heuristics: a listings page of a site with an IDX vendor (`listing_mode: idx_vendor`) is checked even without an IDX
mark (§ IDX blocks below); a listing named in unmarked text is read run by run with the two readings of § Scope
marks (§ Listing blocks and sold claims below); an image is altered when its `src` matches a content image with
`altered: true`. The altered label and original link must sit inside the image's container mark, else they are
judged with the two readings (§ Altered images below).

### IDX blocks (Step 5.1, `compliance.idx`)

- **Blocks.** Every visible `data-re-idx="block"` element is one IDX block; its parts are the visible
  `data-re-idx` elements inside it (a part outside every block counts for no block). A page with IDX parts but
  no block mark, and, for a site with `listing_mode: idx_vendor`, a `listings-index` or `listing` page with no
  block mark, is read as one block: its `<body>` (fail closed). `idxBlocks(page, { idxVendor })` returns them.
- **Values** come from the site's MLS profile (`mls.profile`, absent means `strict-default`; an unknown id is
  checked as `strict-default`), with the strict default's value for any value the profile leaves null
  (`mlsProfileValues(data, id)`).
- **Disclaimer** (`IDX-DISCLAIMER`): the text of the block's `disclaimer` parts (with none, the block's visible
  text) holds the profile's `disclaimer_text` word for word (white space runs ignored; case and punctuation
  kept). With no profile text it holds one of `params.reliability_phrases` ("deemed reliable but not
  guaranteed"; whole words, case ignored).
- **MLS icon** (`IDX-MLS-ICON`): a `mls-icon` part that is, or holds, a visible `<img>`, `<svg>` or image input;
  with no such mark, a visible image in the block whose `alt` text or file name holds one of
  `params.icon_words` ("MLS"). When the profile names `mls_icon_url`, the image's `src` must be exactly that.
- **Listing firm** (`IDX-LISTING-FIRM`, when the profile's `listing_firm_attribution.required` is true): every
  `data-re-listing` card inside the block (with none, the block itself) holds a `listing-firm` part with text,
  or, with no such mark in it, one of `params.phrases` ("Listing courtesy of", "Listed by" ...). The type-size
  rule is Phase 3's.
- **Copyright** (`IDX-COPYRIGHT`): the `copyright` parts' text (with none, the block's) holds the profile's
  `copyright_notice` word for word, or with no profile text one of `params.markers` ("©", "Copyright", "(c)").
- **Confidential fields** (`IDX-NO-CONFIDENTIAL`): the block's visible text holds no label of a field in the
  profile's `confidential_fields` (`params.field_labels`, else the field name with spaces: "showing
  instructions", "lockbox", "listing agreement type" ...).
- **Compensation** (`IDX-NO-COMPENSATION`, federal): the block's visible text holds none of `params.labels`
  ("buyer agent compensation", "co-op compensation" ...), whatever the profile's `compensation_display` (that
  field is about the client's own listings, never IDX content).
- `data-re-idx="last-updated"` is not checked: whether the MLS requires it is the checklist-only
  `MLS-LAST-UPDATED`. Refresh frequency (`refresh_hours`) cannot be seen in built pages.

### Listing blocks and sold claims (Step 5.2, `compliance.listings`; scope as of Stage 7 Step 7.5)

- **Listing blocks.** `listingBlocks(page, listings)` returns two kinds of unit:
  - **Marked blocks** (`source: 'markup'`): every visible `data-re-listing="<id>"` element (the id is the content
    listing's file name, `content/listings/<id>.md`). The text a marked block reads is the card's visible text
    plus the visible text of each enclosing `data-re-listing-group` outside every card in that group (a "Recently
    sold" heading, a ribbon), so a group's heading counts for every card inside it (D-021). The template puts
    every card inside a group, a lone card too.
  - **Unmarked units** (`source: 'run'`): one per run (§ Adjacency and block scope) that names a content
    listing's street address (`address.street`, its usual street-type spelling also counts: "Court"/"Ct",
    "Street"/"St" ...; whole words, case ignored; never for a listing with `display_address: false`) outside every
    marked block, and one per run inside a marked card that names a content listing other than that card's own
    (that listing's own unmarked unit). The narrow reading is the run naming the address (`runText`), the wide
    reading the page's visible text (`pageText`).
  No block grows, and a `listing` page with no marks is read run by run like any page (the listing-page
  whole-body case is removed, D-021). Text that names no listing ("has sold homes here since 2014") is not a
  listing claim.
- **Sold claim.** The text read shows a listing as sold when it holds one of `NAR-12-7` `params.sold_words`
  ("sold") or a `data-re-sold-role` element.
- **Role** (`LISTING-SOLD-ROLE`). `data-re-sold-role` marks the text stating the client's role; with any such
  mark in the text read, only the marks' text counts there, else the text read. The text states a role when it
  holds one of `params.role_phrases` for it (listing: "listing agent", "represented the seller" ...; buyer:
  "buyer's agent", "represented the buyer" ...; both: "represented both", "buyer and seller" ...); naming both
  the listing and the buyer side states `both`. A closed listing shown as sold (or with its closed status label)
  needs exactly its content `client_role`; "Sold by [agent]" states no role.
- **Status label** (`LISTING-STATUS-LABEL`). The text read for a `closed` or `pending` listing holds one of
  `params.status_labels` for that status (closed: "sold", "closed"; pending: "pending", "under contract" ...).
  No mark: the label is read from the text.
- **Participation** (`NAR-12-7`). A sold claim in a marked block whose `data-re-listing` id is not a content
  listing (`not-in-content`; other than a block inside an IDX block, which shows another firm's listing), or
  beside a listing whose `status` is not `closed` (`status-not-closed`), is reported; so is a sold claim for a
  listing with `prior_firm_name` whose text read does not name that firm (`prior-firm-not-named`).
- **Marked blocks** give these rules with their own severity and `evidence.reading: 'marked'`, whatever lies
  outside the block (a bio "has sold 200 homes" outside the group of a marked active card gives nothing). One
  addition, never a removal: a marked card outside every `data-re-listing-group` (a partly marked page) is also
  read for `NAR-12-7`'s forbidden neighbour over the page's visible text outside the other marked cards, and
  gives `NAR-12-7-UNMARKED` when only that wider text holds a sold word beside its active or pending listing;
  its marked findings are unchanged.
- **Unmarked units** go through `scopeVerdict` per rule, composed as § Scope marks says: `NAR-12-7`
  `status-not-closed` (a sold word beside an active or pending listing) is a forbidden neighbour;
  `LISTING-STATUS-LABEL` is a missing requirement; `LISTING-SOLD-ROLE` and `NAR-12-7` `prior-firm-not-named` are
  conditional requirements (the closed listing is shown as sold by a sold word, a `data-re-sold-role` text or
  its status label: strict takes that from the page and the role statement or prior firm from the run, lenient
  the reverse). `rule` reports the base rule, `unmarked` its twin (`NAR-12-7-UNMARKED`,
  `LISTING-SOLD-ROLE-UNMARKED`, `LISTING-STATUS-LABEL-UNMARKED`), each with `evidence.reading: 'unmarked'`.
  So "412 Heron Way — Sold" in one run for an active listing is `NAR-12-7`, and a "Recently sold" heading over
  an unmarked active card is `NAR-12-7-UNMARKED`.

### Altered images (Step 5.3, `compliance.altered-images`; scope as of Stage 7 Step 7.7)

- **Altered images.** `alteredImages(page, contentImages)` returns every visible image marked `data-re-altered`
  (the mark on an `<img>`, or the visible images inside a marked `<figure>` or other container; a marked element
  holding no image stands for the image) and, with `--site`, every visible unmarked `<img>` whose file matches a
  content image with `altered: true` (any collection; same file name, with the extension and anything after the
  first "." ignored, so a build's `412-heron-way-2.a1b2.webp` matches `412-heron-way-2.png`).
- **Label.** With any visible `data-re-altered-label` mark on a page, only marks count there, and a mark counts
  only when its text holds one of the rule's `params.label_phrases` ("virtually staged", "digitally altered";
  whole words, case ignored). With none, the innermost visible elements whose text holds a phrase are labels.
  Image `alt` text is never a label (`textWithoutAlt`).
- **Original link.** With any visible `data-re-original-link` mark on a page, only marks count: the marked `<a
  href>`, or the first visible one inside the mark (a mark with none has no target). With none, a visible `<a
  href>` counts when its text holds one of `params.original_link_words` ("original", "unaltered") or its address
  names the same file as the content image's `original_url`. The target must open, as for required links (an
  http(s) address, or a file of the built site).
- **Scope.** An image inside a visible container carrying `data-re-altered` (`markScope`; the innermost such
  container, never the `<img>` itself) needs a label and an original link that opens inside that container,
  else the base rule (`CA-ALTERED-IMAGE` in California, the `ALTERED-IMAGE` warn elsewhere), `evidence.reading:
  'marked'`, even with a label or link elsewhere on the page. A marked element holding no image is its own
  container. An image marked on itself or matched from content, in no container mark, is judged with the two
  readings of § Scope marks, each of the label and the link a missing requirement: narrow, it shares the image's
  run (`sameRun`); wide, it is anywhere on the page. `rule` reports the base rule; `unmarked` reports
  `CA-ALTERED-IMAGE-UNMARKED` in California, while the `ALTERED-IMAGE` warn keeps its id with
  `evidence.reading: 'unmarked'`. A caption in an unmarked `<figure>` is not the image's run, so the template
  marks the `<figure>`. Size and conspicuousness are Phase 3's.

## Consent, EHO and REALTOR® marks

| Mark | On | Read by |
|---|---|---|
| `data-re-consent="sms"` | the SMS consent checkbox of a lead form | Step 4.4, Phase 6 |
| `data-re-consent="terms"` | a terms or privacy acceptance control (never SMS consent) | Step 4.4, Phase 6 |
| `data-re-consent-disclosure` | the consent disclosure text next to the SMS box; a scope mark (§ Scope marks) | Steps 4.4, 7.7, Phase 6 |
| `data-re-eho` | the Equal Housing Opportunity statement or logo | Step 4.4 |
| `data-re-realtor-footnote` | the REALTOR® definition footnote | Step 4.2 |
| `data-re-block-r` | the Block R logo `<img>`, or a container holding it | Step 4.2 |

Heuristics: a form that collects a phone number is one with a `data-re-contact="phone"` field or an
`input[type=tel]`; without a `data-re-eho` mark the statement is found in visible text (logo `alt` text
included). The owning steps record any further detail here as they implement it.

### SMS consent (Step 4.4, `compliance.consent`)

- **Phone forms.** `phoneForms(page)` returns every visible `<form>` holding a visible field (an `input`
  other than hidden, button, checkbox, radio, file, range or color; a `select`; a `textarea`) that is an
  `input[type=tel]`, has an `autocomplete` token starting with `tel` (`tel`, `tel-national` ...), or is marked
  `data-re-contact="phone"` (on the field or a container inside the form holding it). Forms with no such
  field, hidden forms and fields outside a `<form>` are not checked.
- **Label** of a control: the text of its wrapping `<label>`s, of `<label for="<its id>">` and of its
  `aria-labelledby` targets, plus its `aria-label` (visible text only).
- **SMS box.** `data-re-consent="sms"` on the checkbox, or on a container (the first visible checkbox inside
  it stands for the mark; a container with none is the control itself, reported as not a checkbox). With any
  `sms` mark in a form, only marked boxes count in that form; otherwise every visible checkbox whose label
  holds one of `CONSENT-SMS-SEPARATE` `params.sms_words` ("text messages", "texts", "SMS" ...) is an SMS box.
- **Terms control.** `data-re-consent="terms"` (same reading), plus every visible checkbox that is not an SMS
  box and whose label holds one of `params.terms_acceptance` ("agree to the terms", "accept the privacy
  policy", "have read and agree" ...).
- **Separate** (`CONSENT-SMS-SEPARATE`): a phone form needs an SMS box (fail closed: none is a problem); an
  SMS box whose label accepts terms, or a terms control whose label names texts (or that is also an SMS
  box), is bundled. A `data-re-consent="terms"` box whose label asks for texts is therefore read as both.
- **Unchecked** (`CONSENT-SMS-UNCHECKED`): the SMS box has no `checked` attribute and is not `required` (nor
  `aria-required="true"`). The markup as served counts; scripts are not run.
- **Disclosure** (`CONSENT-SMS-DISCLOSURE`; scope as of Stage 7 Step 7.7). The disclosure has four parts: it
  names the business (with `--site`: a brokerage name, the team name, a person's full name or the site's
  display name), contains one of `params.not_a_condition`, and holds a link whose text contains one of
  `params.privacy_link_labels` and one whose text contains one of `params.sms_terms_link_labels`, each with a
  target that opens (as for required links: an http(s) address or a file of the built site). With any visible
  `data-re-consent-disclosure` element in the form, those elements are the disclosure of every SMS box in it
  (the marked reading): a missing part is `CONSENT-SMS-DISCLOSURE`, `evidence.reading: 'marked'`. Otherwise each
  part is judged with the two readings of § Scope marks as a missing requirement: narrow, the SMS box's run
  (`runText`, and the links in it) plus its label elements and its `aria-describedby` targets (A26); wide, the
  page. One finding per box: `CONSENT-SMS-DISCLOSURE` when a part is missing from the page, else
  `CONSENT-SMS-DISCLOSURE-UNMARKED` when a part is missing from the narrow reading, `evidence.reading:
  'unmarked'`. An SMS box whose label carries the whole disclosure passes; the nearest-block reading is removed.

### Equal Housing Opportunity statement (Step 4.4, `compliance.eho`)

A page shows the statement when a visible `data-re-eho` element holds the statement text
(`EHO-STATEMENT` `params.statements`, "Equal Housing Opportunity"; whole words, case ignored) or a logo
(an `<img>`, `<svg>` or image input, itself or inside it, with or without `alt` text), or when the page's
visible text holds the statement anywhere (an unmarked logo counts through its `alt` text). An empty
`data-re-eho` element is not a statement. Every page kind is covered (the footer carries it).

### REALTOR® marks (Step 4.2, `compliance.realtor`)

- **Footnote.** `data-re-realtor-footnote` marks the element holding the REALTOR® definition. With any such
  mark on a page, only marked footnotes count there, and their visible text must contain the rule's
  definition (`REALTOR-FOOTNOTE` `params.definition`, "member of the National Association of REALTORS®"; case
  and ® ignored). A page with no mark uses the heuristic: any line of visible text containing the definition.
  The footnote must come after the term's first use on the page (in visible-text line order); its lines are
  exempt from the adjacency and descriptor rules, not from the case rule.
- **Block R.** `blockRImages(page)` returns every visible `<img>` marked `data-re-block-r` (on the image, or
  the images inside a marked container; a marked element with no image counts as a logo with no file), plus
  (fail closed, always on) every unmarked visible `<img>` whose file name looks like the logo (`block-r`,
  `blockr`, `block_r`, `realtor-logo`, `realtor-mark`, `realtor-block`) or whose `alt` says "Block R" or
  "REALTOR® logo/mark/block". A logo counts as official only when its `src` is a file of the built site that is
  byte-for-byte one of the files the client uploaded to the rule's `official_upload_dir` (`media/realtor-marks/`
  in the client folder). The `alt` text of a Block R image is not a use of the term. Size and isolation space
  are Phase 3's (`REALTOR-BLOCK-R-SIZE`).
- **States of licensure** (NAR 12-9) use the identity part `data-re-identity="license-states"` (§ Identity
  line): on a page that marks identity only marked parts count; an unmarked page states them in a clause after
  "Licensed in", "State of licensure" or "States of licensure" (the rule's params), up to `.`, `;` or `|`. A
  state counts when its two-letter code (upper case) or its name appears there. An address ("TX 77999") is not
  a statement of licensure.

## Scope marks

Scope marks tell a check which text belongs together. Scope comes only from them (D-017): the check never
guesses it from the page's structure. `SCOPE_MARKS` in `markup.js` holds this table.

| Mark | Values | Scopes | Rules judged inside it | Rendered by |
|---|---|---|---|---|
| `data-re-ad` | `financing`; any other or empty value is read the same (fail closed) | one financing ad or payment/rate example and its disclosures | `REGZ-TRIGGER`, `REGZ-TERM-MENTION`, `REGZ-RATE-NO-APR` | Phase 4 (every template component with a financing or payment/rate example, Phase 5 components included) |
| `data-re-listing-group` | none | an element holding listing cards; its own text outside the cards (a "Recently sold" heading, a ribbon) is read into every `data-re-listing` card inside it | `NAR-12-7`, `LISTING-SOLD-ROLE`, `LISTING-STATUS-LABEL` | Phase 5 (card grids and sections; a lone card gets its own group) |
| `data-re-listing` | the content listing id | one listing card or block | `NAR-12-7`, `LISTING-SOLD-ROLE`, `LISTING-STATUS-LABEL`, `IDX-LISTING-FIRM` | Phase 5 (listing cards) |
| `data-re-contact-area` | none | contact points and the identity shown next to them; a `data-re-identity="line"` element also counts as one, and an identity line inside a contact area widens to it (§ Identity line, "Next to each contact point") | `FL-IDENTITY` | Phase 4 (header, footer and contact blocks) |
| `data-re-identity="title"` | `title` (an identity part, § Identity line) | a licensee's displayed title or role ("Founder, Team Lead") | `TX-LICENSE-TITLE`, `NY-LICENSE-TYPE` | Phase 4 (people and identity components) |
| `data-re-altered` | none | on a container such as a `<figure>` (not on the `<img>` itself): the altered image, its label and its original link | `CA-ALTERED-IMAGE`, `ALTERED-IMAGE` | Phase 5 (altered images) |
| `data-re-consent-disclosure` | none | the SMS consent disclosure of every SMS box in its form | `CONSENT-SMS-DISCLOSURE` | Phase 6 (consent forms) |

The scope of a thing is the **innermost visible mark** around it (`markScope(node, name)`; for `contact-area`
an identity line counts too). One exception: a contact point's scope runs from its innermost identity line up to
and including the innermost `data-re-contact-area` around it, and a required element anywhere in that span counts
(§ Identity line, "Next to each contact point"). Marks are trusted wherever they sit (A28): a `data-re-ad` on `<main>` or `<body>`
makes the whole page one ad, and the check does not second-guess a mark; the template is tested to place them
(Phase 4). Hidden marks are ignored, as every mark is (§ General rules).

**Inside a mark** the rule runs on the mark's text with its own severity: a blocker stays a blocker, whatever
lies outside the mark, and every finding carries `evidence.reading: 'marked'`. One addition, never a removal: a
`data-re-listing` card outside every `data-re-listing-group` is a partly marked page, so `NAR-12-7`'s forbidden
neighbour (a sold word beside an active or pending listing) is also read over the page's visible text outside
the other marked cards, and gives `NAR-12-7-UNMARKED` when only that wider text has it (a "Recently sold"
heading over an ungrouped card). A mention of another content listing inside a marked card is that listing's
own unmarked unit (its run).

**Outside every mark** (an unmarked page, or unmarked text on a page that marks other things, A18) the check
reads two fixed readings and guesses no structure (D-018):

- the **narrow reading** is the run: the content of one block-level element, not counting block-level elements
  nested in it (`runText(node)`; two elements share it when `sameRun(a, b)`, that is `blockOf(a) ===
  blockOf(b)`; § Adjacency and block scope). SMS consent adds the box's label and `aria-describedby` text (A26);
- the **wide reading** is the whole page (`pageText(page)`, its visible text, marks included).

Each unit to judge starts at a **claim** in unmarked text: a trigger term or rate statement, a contact point, a
listing mention, an altered image, an SMS box, a licensee's name. The check asks whether the rule's **problem**
holds under each reading. A problem is one of three kinds:

| Kind | Examples | Strict composition | Lenient composition |
|---|---|---|---|
| **missing requirement** (a wider scope can only fix it) | Reg Z disclosures, the FL brokerage, a status label, a CA label or original link, consent text | the requirement is missing from the narrow reading | the requirement is missing from the wide reading |
| **forbidden neighbour** (a wider scope can only add it) | a sold word beside an active listing, a prohibited label beside a licensee's name | the neighbour is in the wide reading | the neighbour is in the narrow reading |
| **conditional requirement** (a neighbour makes a requirement apply) | a sold word or status label makes a closed listing "shown as sold", so it needs its role statement and, with a `prior_firm_name`, that firm | the neighbour is in the wide reading and the requirement is missing from the narrow one | the neighbour is in the narrow reading and the requirement is missing from the wide one |

So strict holds whenever lenient does. The caller computes the problem under both compositions and
`scopeVerdict({ strict, lenient })` decides:

| `strict` | `lenient` | Verdict | Reported |
|---|---|---|---|
| false | false | `pass` | nothing |
| true | true | `rule` | the rule itself (the problem cannot depend on scope) |
| true | false | `unmarked` | the rule's `-UNMARKED` twin (a `confirm`); a confirm or warn rule keeps its id |
| false | true | `unmarked` | as above (a correct caller never produces this row) |

Every pass therefore holds under the strict composition: this is what "never silently pass" means (D-018, as
amended by the plan review).

**Twins** (D-019). Each blocker whose finding can depend on scope has a `confirm` twin `<ID>-UNMARKED` in its own
data file: same `applies_to` and `sources`, `confidence: primary`, `non_suppressible: true`, no `params` (its
producer reads the base rule's params; `check-plugins.md` § Confirm twins). A twin is acknowledged through
`compliance.acknowledged` like any confirm; marking the block as the template does avoids it.

| Base rule (blocker) | Twin (confirm) | Producer | Data file | Problem kind | Narrow reading |
|---|---|---|---|---|---|
| `REGZ-TRIGGER` | `REGZ-TRIGGER-UNMARKED` | `compliance.reg-z` | `reg-z-triggers.yaml` | missing requirement | the trigger's run |
| `NAR-12-7` | `NAR-12-7-UNMARKED` | `compliance.listings` | `nar-code.yaml` | forbidden neighbour (`status-not-closed`); conditional (`prior-firm-not-named`) | the run naming the address |
| `LISTING-SOLD-ROLE` | `LISTING-SOLD-ROLE-UNMARKED` | `compliance.listings` | `nar-code.yaml` | conditional requirement | the run naming the address |
| `LISTING-STATUS-LABEL` | `LISTING-STATUS-LABEL-UNMARKED` | `compliance.listings` | `nar-code.yaml` | missing requirement | the run naming the address |
| `FL-IDENTITY` | `FL-IDENTITY-UNMARKED` | `compliance.identity` | `states/FL.yaml` | missing requirement | the contact point's run |
| `CA-ALTERED-IMAGE` | `CA-ALTERED-IMAGE-UNMARKED` | `compliance.altered-images` | `states/CA.yaml` | missing requirement | the image's run |
| `CONSENT-SMS-DISCLOSURE` | `CONSENT-SMS-DISCLOSURE-UNMARKED` | `compliance.consent` | `consent.yaml` | missing requirement | the box's run, label and `aria-describedby` text |
| `TX-LICENSE-TITLE` | `TX-LICENSE-TITLE-UNMARKED` | `compliance.license-labels` | `states/TX.yaml` | forbidden neighbour | lenient: the marked parts and the first segment; strict: the page |
| `NY-LICENSE-TYPE` | `NY-LICENSE-TYPE-UNMARKED` | `compliance.license-labels` | `states/NY.yaml` | forbidden neighbour | as for TX (the code is shared) |

Confirm and warn rules (`REGZ-TERM-MENTION`, `REGZ-RATE-NO-APR`, `ALTERED-IMAGE`) keep their own id outside the
marks. Every finding of these checks carries `evidence.reading`: `marked` or `unmarked` (`check-plugins.md`).

## Adjacency and block scope

Block-level elements: `address`, `article`, `aside`, `blockquote`, `caption`, `details`, `dialog`, `dd`,
`div`, `dl`, `dt`, `fieldset`, `figcaption`, `figure`, `footer`, `form`, `h1`–`h6`, `header`, `hgroup`,
`li`, `main`, `nav`, `ol`, `p`, `pre`, `search`, `section`, `summary`, `table` and its row and cell
elements, `ul`, plus `body` and `html`.

**Runs.** A run is the visible text inside one block-level element with no block-level element between, image
`alt` text included, hidden elements skipped (`textRuns(page)`; a block holding a nested block gives one run
before it and one after it). In a run's text a `<br>` is a line break (`\n`), never joining white space, and the
run's `bounds` give the offsets where an inline element (or an image's alt text) starts or ends. `runText(node)` is the text of `blockOf(node)` (the nearest block-level element at
or above the node) without the text of the blocks nested in it; two nodes share a run when `sameRun(a, b)`
(`blockOf(a) === blockOf(b)`). The run is the narrow reading of § Scope marks and the page's visible text
(`pageText(page)`) the wide one. No structure is guessed (A27): there is no page-wide, root-wrapper, line-item,
card-part, small-sibling or page-shell test, and "adjacent" means only "inside the same scope mark" or, outside
the marks, the two readings. A requirement that something sit next to a thing (the FL identity next to a contact
point, an altered image's label and original link, an SMS box's disclosure, a Reg Z trigger's disclosures) is met
inside the thing's scope mark, else judged with the two readings. Computed distance and prominence are Phase
3's.

**Reg Z scope (Step 4.3, `compliance.reg-z`; scope as of Stage 7 Step 7.4 and review round 5).** Runs are
grouped by their innermost visible `data-re-ad` mark at or above the run's block (`markScope(run.block, 'ad')`), so
the mark belongs on a block-level element (or above one): a mark on an inline element inside a block is not seen,
and its runs get the unmarked reading (the stricter one). A marked scope is one ad, read as a whole: its runs,
joined by line breaks and without the runs of a nested mark (they belong to the inner mark), are one text, and
every `data-re-ad` mark holding text is judged from it, so a trigger or rate whose label and amount sit in
different blocks of the mark (a `<dt>` and its `<dd>`, a table header and its cell, stat tiles) is found (C7,
C11). That text must state the down payment, the terms of repayment, the APR and whether it may increase (the
disclosures of `REGZ-TRIGGER`'s params), in any block of the mark; one finding per mark with a missing disclosure:
`REGZ-TERM-MENTION` when every trigger in it is a term of repayment ("30-year fixed" in market commentary), else
`REGZ-TRIGGER`; a mark with a rate, no trigger term and no APR gives `REGZ-RATE-NO-APR` (confirm, §1026.24(c)); at
most one Reg Z finding per mark, in the order `REGZ-TRIGGER`, `REGZ-TERM-MENTION`, `REGZ-RATE-NO-APR`, each with
`evidence.reading: 'marked'`, whatever lies outside the mark (a payment-only mark beside a fully disclosed mark is
`REGZ-TRIGGER` on the first only). An unmarked run with a trigger: every disclosure in the run passes; a run
whose triggers are all terms gives `REGZ-TERM-MENTION`; otherwise, a missing requirement, `REGZ-TRIGGER` when the
page's visible text also lacks a disclosure the run lacks, else `REGZ-TRIGGER-UNMARKED` (through `scopeVerdict`).
An unmarked run stating a rate with no trigger term and no APR in it gives `REGZ-RATE-NO-APR` (a confirm keeps its
id), with `apr_on_page` in its evidence. The text outside every mark is also read as one (its runs joined by line
breaks): a trigger or rate that no single unmarked run holds (its words sit in different blocks) is a claim whose
narrow reading is the phrase alone, so it never passes: `REGZ-TERM-MENTION` when it is only terms, else
`REGZ-TRIGGER` when the page lacks a disclosure and `REGZ-TRIGGER-UNMARKED` when the page states them all; a rate
gives `REGZ-RATE-NO-APR`; one finding per stretch of runs such phrases span, located at its first run's block.
Unmarked findings carry `evidence.reading: 'unmarked'`. Hidden text never discloses. Put a payment or rate example
and its disclosures inside one `data-re-ad` mark, as the template does.

**Rate exclusions** (`REGZ-RATE-NO-APR` params `rate_exclusions`: "cap rates", "tax rates" ...). The excluded word
counts only when it stands directly before the rate statement, joined to it by plain horizontal white space or by
one hyphen with no space around it ("vacancy-rates"), and in the same element: a line break (`<br>`), a spaced
hyphen or hyphen run (" - ", " -- "), any other punctuation, or the start or end of an inline element between the
two (`textRuns` `bounds`; "`<strong>`No lender fees`</strong>` Rates from 5.99%") ends the word's phrase, and the
rate is judged (review round 4, R3-1; round 5, C8, C12).

## Helper API

`packages/cli/src/checks/compliance/markup.js` (pure functions over a `Page` from the dist loader, or
`pageFromHtml(html, { urlPath })` in tests): `pageKind`, `pageKindInfo`, `rulePagesInclude`,
`contactPoints`, `identityLines`, `requiredLinks`, `marked(page, name, value?)` (visible elements with
`data-re-<name>`), `elements(node)` (every element below a node, depth first, hidden ones included; no
`<template>` content), `visibleText`, `lineText`, `isHidden`, `blockOf`, `locationOf` (start-tag line and column
for findings), and the scope helpers (§ Scope marks): `markScope(node, name)` (the innermost visible element at or
above a node carrying `data-re-<name>`, else null; for `contact-area` also a `data-re-identity="line"` element),
`textRuns(page)` (the page's runs, `{ block, text, bounds }`: a `<br>` is `\n` in `text`, `bounds` the offsets of
inline element edges), `runText(node)` (the narrow reading: the text of
`blockOf(node)` without nested blocks), `sameRun(a, b)` (`blockOf(a) === blockOf(b)`), `pageText(page)` (the
wide reading: the page's visible text, memoised) and `scopeVerdict({ strict, lenient })` (`pass`, `rule` or
`unmarked`). Constants: `PAGE_KIND_VALUES`, `CONTACT_KINDS`, `IDENTITY_PARTS`, `BLOCK_ELEMENTS`, `SCOPE_MARKS`
(the § Scope marks table: `name`, `attribute`, `value`, `mark`, `values`, `scopes`, `rules`, `renderedBy`,
`containerOnly`). No rule logic lives here; plugins hold the rules.

## Which phase renders each mark

| Mark | Rendered by |
|---|---|
| `re-page-kind` meta, `data-re-contact`, `data-re-identity` (the `title` part included), `data-re-contact-area`, `data-re-ad`, `data-re-required-link`, `data-re-eho`, `data-re-realtor-footnote`, `data-re-block-r` | Phase 4 (template core: layout, header, footer, contact blocks; `data-re-ad` on every component with a financing or payment/rate example, Phase 5 components included) |
| `data-re-listing`, `data-re-listing-group`, `data-re-sold-role`, `data-re-idx`, `data-re-altered` (on the image's container), `data-re-altered-label`, `data-re-original-link` | Phase 5 (listings, proof and neighborhood components) |
| `data-re-consent`, `data-re-consent-disclosure`, `data-re-contact="form"` on lead forms, `legal` page kinds | Phase 6 (lead capture, consent and legal pages) |

Until then, Phase 2's compliance fixtures under `test/fixtures/html/compliance/` carry the marks the template will
emit by hand, scope marks included (folders whose name contains `unmarked` leave them out); the template must emit
the same marks (plan FOLLOW-UPS, Phases 4 to 6).
