# Contract: compliance markup

Code: `packages/cli/src/checks/compliance/markup.js` (helpers), `packages/schema/src/data/rule.js`
(`PAGE_KINDS`). Tests: `packages/cli/test/compliance-markup.test.js`. Roadmap § 1.3 "Compliance markup
contract" (written in Phase 2, rendered by the template from Phase 4).

Built pages mark what compliance checks verify with `data-re-*` attributes, so a check finds the identity
line, a contact point or a required link without guessing. Every check also has a heuristic fallback for
pages that carry no marks (hand-built pages, sites not made from the template). Marks never weaken a check:
a mark tells a check where to look, it never exempts anything.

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
  more, never less (see each section).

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
expected values include the brokerage phone's usual spellings. No new mark was needed.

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

`compliance.license-labels` (Step 3.5) reads the identity line's `license-type` parts: each belongs to the
nearest marked `licensee` before it in the same line (else the first after it). It also reads, on every
page (fail closed), the title window after a licensee's full name, with the brokerage and team names taken
out: only when a separator follows the name (`,` `|` `/` `:` `(` `·` `–` `—`, or `-` before a space), and
then up to the end of the clause (`.`, `;`, a further `|`), the next person's name, the first lower-case
prose word ("with", "who", "helps", "and", "not", "her" ...), the `)` closing a `(` separator, a further `,` in
a `,` window once the first segment holds a word other than a designation such as REALTOR®, or 8 words. "and"
or "or" joins instead of ending the window when the words on both sides of it are capitalised ("Owner and
CEO") or the next word is the first word of one of the person's prohibited labels, case ignored ("sales agent
and broker"). A further `,` does not end a `,` window when the word after it is capitalised, a designation, or
the first word of one of the person's prohibited labels, case ignored, so a list of titles is read whole
("Maren Okafor, Founder, Broker", "Maren Okafor, Sales Agent, Owner"); any other word after it ends the window.
Prose after a name ("Maren Okafor helps owners ...", "Maren Okafor, sales agent, and her managing broker ...",
"Maren Okafor, sales agent, then the managing broker ...") is not a title (review C7, round 2 C8, round 3 C5).
No new mark was needed.

## Listing, IDX and image marks

| Mark | On | Read by |
|---|---|---|
| `data-re-listing="<listing id>"` | a listing card or block, tying the text inside it to one content listing | Steps 5.2, 5.4 |
| `data-re-sold-role` | the text stating the agent's role in a sold or closed listing ("Represented the buyer") | Step 5.2 |
| `data-re-idx="block"` | an IDX block (vendor embed, facade or featured summary) | Step 5.1 |
| `data-re-idx="disclaimer"`, `"mls-icon"`, `"listing-firm"`, `"copyright"`, `"last-updated"` | the parts of an IDX block, inside it | Step 5.1 |
| `data-re-altered` | an `<img>` (or its `<figure>`) showing an altered or virtually staged image | Step 5.3 |
| `data-re-altered-label` | the visible label saying the image is altered | Step 5.3 |
| `data-re-original-link` | the link to the unaltered original | Step 5.3 |

Heuristics: a listings page of a site with an IDX vendor (`listing_mode: idx_vendor`) is checked even without an IDX
mark (§ IDX blocks below);
"Sold" text is tied to a listing by the listing's address near it (§ Listing blocks and sold claims below); an image is altered when its `src`
matches a content image with `altered: true`. The altered label and original link must sit in the image's
nearest common block.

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

### Listing blocks and sold claims (Step 5.2, `compliance.listings`)

- **Listing blocks.** `listingBlocks(page, listings)` returns every visible `data-re-listing="<id>"` element (the
  id is the content listing's file name, `content/listings/<id>.md`), plus, outside those elements, one block for
  each place the page's visible text names a content listing's street address (`address.street`, its usual
  street-type spelling also counts: "Court"/"Ct", "Street"/"St" ...; whole words, case ignored; never for a
  listing with `display_address: false`). Such a block is the innermost element naming the address, grown block
  by block while the block stays narrower than the page (not page-wide, § Adjacency and block scope), names no
  other listing and holds no marked listing. Growth goes through grouping blocks: a card's `li` or `figure` takes
  in the card around it and a "Recently sold" `section` heading over it, while a grid of cards for several listings
  keeps one card per listing (review round 2, C4). Growth is bounded at the card (review round 3, C8): once the
  block is, or has taken in, a **card boundary** (`li`, `dd`, `article`, `section`, `aside`), it takes in a parent
  only when that parent is itself an `li` or `dd` (an item wrapping an `article` and a badge is one card), or
  when every visible child of the parent other than the one holding the block is heading-like (`h1`–`h6`,
  `hgroup`, or a `header`, which below the page is never a page landmark). Before the first card boundary growth
  is unchanged (through `figure` and generic `div`s). So an agent bio ("Maren has sold more than 200 homes") in a
  section, article or paragraph beside a listing's card is not read into the card's block. A listing block reads
  wide, toward a sold claim, where a Reg Z scope reads narrow; both fail closed (every mention counts, marked
  page or not). **Known limit** (review round 3, C6/C17): a sold heading or badge that sits directly in a
  page-wide block (`<main>`, or a lone container in it: `<main><div class="container"><h1>Recently sold</h1>`
  over one card, or a lone card that is the whole content of `main`), or over a grid naming several listings, is
  not read into the cards' blocks; a sold "ribbon" paragraph beside a card list (not a heading) is not either. Mark
  such cards with `data-re-listing` (Phase 5 renders the marks); a heading-scope design is a follow-up. A `listing` page with no
  `data-re-listing` mark whose text names exactly one listing is that listing's block as a whole. Text that
  names no listing ("has sold homes here since 2014") is not a listing claim.
- **Sold claim.** A block shows a listing as sold when its visible text holds one of `NAR-12-7`
  `params.sold_words` ("sold") or it holds a `data-re-sold-role` element.
- **Role** (`LISTING-SOLD-ROLE`). `data-re-sold-role` marks the text stating the client's role; with any such
  mark in a block, only the marks' text counts there, else the block's text. The text states a role when it
  holds one of `params.role_phrases` for it (listing: "listing agent", "represented the seller" ...; buyer:
  "buyer's agent", "represented the buyer" ...; both: "represented both", "buyer and seller" ...); naming both
  the listing and the buyer side states `both`. A closed listing shown as sold (or with its closed status label)
  needs exactly its content `client_role`; "Sold by [agent]" states no role.
- **Status label** (`LISTING-STATUS-LABEL`). A block of a `closed` or `pending` listing holds one of
  `params.status_labels` for that status in its visible text (closed: "sold", "closed"; pending: "pending",
  "under contract" ...). No mark: the label is read from the text.
- **Participation** (`NAR-12-7`). A sold claim in a block whose `data-re-listing` id is not a content listing (other
  than a block inside an IDX block, which shows another firm's listing), or whose listing's `status` is not
  `closed`, is reported; so is a sold claim for a listing with `prior_firm_name` whose block does not name that
  firm.

### Altered images (Step 5.3, `compliance.altered-images`)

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
- **Adjacent.** The image passes when a label and an original link that opens are each adjacent to it (their
  nearest common block is narrower than the page, § Adjacency and block scope); a caption in the image's
  `<figure>` is the usual place. Size and conspicuousness are Phase 3's.

## Consent, EHO and REALTOR® marks

| Mark | On | Read by |
|---|---|---|
| `data-re-consent="sms"` | the SMS consent checkbox of a lead form | Step 4.4, Phase 6 |
| `data-re-consent="terms"` | a terms or privacy acceptance control (never SMS consent) | Step 4.4, Phase 6 |
| `data-re-consent-disclosure` | the consent disclosure text next to the SMS box | Step 4.4, Phase 6 |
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
- **Disclosure** (`CONSENT-SMS-DISCLOSURE`): with any visible `data-re-consent-disclosure` element in the
  form, those elements are the disclosure of every SMS box in it. Otherwise the disclosure of a box is its
  label elements, its `aria-describedby` targets and its nearest block when that block is narrower than the
  form and the page (fail closed: a box placed directly in the `<form>` has only its label). The disclosure's
  visible text must name the business (with `--site`: a brokerage name, the team name, a person's full name
  or the site's display name), contain one of `params.not_a_condition`, and hold a link whose text contains
  one of `params.privacy_link_labels` and one whose text contains one of `params.sms_terms_link_labels`, each
  with a target that opens (as for required links: an http(s) address or a file of the built site).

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

## Adjacency and block scope

Block-level elements: `address`, `article`, `aside`, `blockquote`, `caption`, `details`, `dialog`, `dd`,
`div`, `dl`, `dt`, `fieldset`, `figcaption`, `figure`, `footer`, `form`, `h1`–`h6`, `header`, `hgroup`,
`li`, `main`, `nav`, `ol`, `p`, `pre`, `search`, `section`, `summary`, `table` and its row and cell
elements, `ul`, plus `body` and `html`.

**Page-wide blocks** (`isPageWide(el)`) are decided by structure, not by tag name alone (review round 1,
C6), so that a framework's root wrapper (`<div id="app">`, `<div id="__next">`, `<div class="page">`) never
makes the whole page one block. An element is page-wide when it is:

- `html`, `body` or `main` (`PAGE_WIDE_BLOCKS`), or has `role="main"`;
- an ancestor of a `main` element or of an element with `role="main"`;
- a **lone wrapper**: an element that holds the whole visible content of `<body>` or of a page-wide element
  (every other node beside it shows nothing: blank text, hidden elements, `script`, `style` ...) and is
  neither a grouping block (below) nor a `header`, `footer`, `nav` or landmark role. The test repeats from each
  element it adds, so a chain of them is page-wide: `<div id="app"><div class="page">` below `<body>`, and
  `<main><div class="container"><div class="row">` below `main` (review round 2, C5). A lone `section` or
  `article` in `main` stays narrower than the page. Below `<body>`, a **line block** is never a lone wrapper:
  `p`, `ul`, `ol`, `dl`, `dt`, `blockquote`, `pre`, `address`, `h1`–`h6`, `hgroup`, `caption`, `figcaption`,
  `summary` or a table row, cell or section (review round 3, C12), so a list that is the whole content of `main`
  or of a container in it stays narrower than the page and its line items share it as one Reg Z scope. A `div`
  or any other element, a custom element such as `<app-root>` included, still is one. A line block that holds the
  whole visible content of `<body>` itself stays page-wide (its items keep their own scopes, review round 1).

A page landmark (a `header`, `footer` or `nav`, or the ARIA roles `banner`, `contentinfo`, `navigation`) is not
page-wide itself (a page footer stays one block) and does not make anything page-wide: a card's own `header`, a
`blockquote`'s `footer` or a `header` inside an `li`, `figure` or `form` is part of its block (review round 2,
C7).

The **root wrapper chain** is the chain of lone wrappers from `<body>` down, stopping at a `main` or
`role="main"` element. On a page with no `main` and no `role="main"`, the wrappers on it may have small visible
siblings, which do not count: a skip link (an `<a>` to an in-page anchor, `href="#..."`,
or an element showing only such links), a `dialog` or an element with `role="dialog"` or `alertdialog`, a
cookie or announcement bar (`cookie` or `announcement` in its `id`, `class` or `aria-label`), or any node whose
visible text is at most a tenth of the body's. The wrapper must then hold more than half of the body's visible
text, and a `header`, `footer` or `nav` (or landmark role) beside it is never small (review round 2, C12). When
more than one child of `<body>` is not small (an off-canvas `nav`, a sidebar), the **page shell** is the wrapper:
the one child of `<body>` that has a `header` (or `role="banner"`) child and a `footer` (or
`role="contentinfo"`) child of its own, taken only when it is the only such child and holds more than half of the
body's visible text (review round 3, C7). The page-shell pick applies to the children of `<body>` only, and never
on a page with a `main`; a shell whose header or footer is not such an element, or with a sibling larger than
the shell, is not picked. Such a page has no main boundary otherwise: content beside the page landmarks is narrower than the page unless it
is a lone wrapper. Templates mark the main content with `<main>` (Phase 4). Page-wideness
is resolved once per page; `isPageWide` then answers in constant time.

`nearestCommonBlock(a, b)` is the nearest block-level element at or above the two nodes' lowest common
ancestor. Two things are **adjacent** (`adjacent(a, b)`) when that block is narrower than the page (not
page-wide). Identity "next to each contact point" and "same block" requirements (a Reg Z trigger and its
disclosures, an altered image and its label and original link) use this test; computed-distance and
prominence measures are Phase 3's. An SMS consent box's nearest block counts towards its disclosure only when
it is not page-wide (§ SMS consent).

**Grouping blocks** (`GROUPING_BLOCKS`): `article`, `aside`, `dd`, `details`, `dialog`, `fieldset`, `figure`,
`form`, `li`, `section`, `table`. `nearestGroupingBlock(node)` is the nearest one at or above a node that is
narrower than the page, or null.

**Reg Z block scope (Step 4.3, `compliance.reg-z`).** No mark: the check reads text. A trigger term's ad
scope (`adScope(block)`, `scopeBlock(node)` in `markup.js`) is, walking up from the block that holds its run of
text and stopping below the first page-wide block: the nearest grouping block, except that a list item (`li`,
`dd`, `dt`) that is a **line item** (it holds only inline content, a single `p`, or a single block that holds no
block-level element, such as `<span>Term</span><div>...</div>`) stands for its list (`ul`, `ol`, `dl`, through
any `div` between) when that list is narrower than the page (a list that is page-wide leaves an `li` or `dd` its
own scope), and a **card item** (it holds a heading, `figure`, `article` or an `img` that shows alt text, or two
or more blocks, or one block holding blocks) is its own scope, as the same card in an `article` is (review round
2, C6). A decorative image (`alt=""`, `role="presentation"` or `"none"`, or `aria-hidden="true"`), such as a
check-mark icon before each term, does not make a card; an `img` with no `alt` does (review round 3, C9). Cards
are not inferred from CSS classes. Whether an item is a line item is worked out once per item; with none, the nearest block
that is not a line, list or table part (a `div`, a `header` ...: not `p`, `h1`–`h6`, `pre`, `address`,
`blockquote`, `caption`, `figcaption`, `summary`, `hgroup`, `ul`, `ol`, `dl`, `dt` or a table row, cell or
section); with none, the run's own block. A trigger in text directly inside a page-wide block (`body`, `main`, a
root wrapper) has only its own run of text. Every required disclosure must appear in the scope's visible text.
Hidden text never discloses. Put a payment or rate example and its disclosures in one `section`, `article`,
`aside`, `figure` or `table`, in one list of line items (`ul`, `ol`, `dl`: its items are read together, so terms
listed as bullet points count), in one card item, or in one `div` with no grouping block between. A scope whose only trigger is a term of
repayment ("30-year fixed" in market commentary) gives the acknowledgeable `REGZ-TERM-MENTION` (confirm)
instead of the `REGZ-TRIGGER` blocker. A stated rate ("Rates from 6.25%") uses the same scope: a scope with a
rate, no trigger term and no APR in its visible text gives the acknowledgeable `REGZ-RATE-NO-APR` (confirm,
§1026.24(c)). Each scope gives at most one Reg Z finding, in the order `REGZ-TRIGGER`, `REGZ-TERM-MENTION`,
`REGZ-RATE-NO-APR`. Put a rate and its APR in one scope, as for a payment example.

## Helper API

`packages/cli/src/checks/compliance/markup.js` (pure functions over a `Page` from the dist loader, or
`pageFromHtml(html, { urlPath })` in tests): `pageKind`, `pageKindInfo`, `rulePagesInclude`,
`contactPoints`, `identityLines`, `requiredLinks`, `marked(page, name, value?)` (visible elements with
`data-re-<name>`), `visibleText`, `lineText`, `isHidden`, `blockOf`, `nearestCommonBlock`, `adjacent`,
`locationOf` (start-tag line and column for findings), `isPageWide`, `blocksBelowPage` (the blocks at or above
a node that are narrower than the page, nearest first), `nearestGroupingBlock`, `scopeBlock`, `hasVisibleContent`
(whether a node shows visible text or `alt` text). Constants:
`PAGE_KIND_VALUES`, `CONTACT_KINDS`, `IDENTITY_PARTS`, `BLOCK_ELEMENTS`, `PAGE_WIDE_BLOCKS`, `GROUPING_BLOCKS`. No rule logic lives here; plugins hold the rules.

## Which phase renders each mark

| Mark | Rendered by |
|---|---|
| `re-page-kind` meta, `data-re-contact`, `data-re-identity`, `data-re-required-link`, `data-re-eho`, `data-re-realtor-footnote`, `data-re-block-r` | Phase 4 (template core: layout, header, footer, contact blocks) |
| `data-re-listing`, `data-re-sold-role`, `data-re-idx`, `data-re-altered`, `data-re-altered-label`, `data-re-original-link` | Phase 5 (listings, proof and neighborhood components) |
| `data-re-consent`, `data-re-consent-disclosure`, `data-re-contact="form"` on lead forms, `legal` page kinds | Phase 6 (lead capture, consent and legal pages) |

Until then, Phase 2's compliance fixtures under `test/fixtures/html/compliance/` carry the marks (or rely on
the heuristics) by hand.
