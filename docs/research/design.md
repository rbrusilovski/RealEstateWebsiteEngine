> Copied from the project's process folder on 2026-12-15; the process copy is authoritative.
# Design research: UI/UX and front-end craft for small real estate websites

Prepared 2026-12-15 by the design research agent for the website creation engine.
Scope: what makes a small real estate business or solo-agent site look and work like the product
of a skilled designer rather than an AI template, and what the engine must encode (skills,
knowledge, tokens, templates, checker scripts) to get there.

**How to read this report**

- Each section has *Findings* (with inline sources), *Engine requirements* (MUST / SHOULD / MAY),
  and *Open questions*.
- **[unverified]** marks claims I could not confirm against a primary source in this session
  (from memory, from a secondary source, or an inference). Everything else was read at the cited URL
  on 2026-12-14/15, though some figures come from vendors and are flagged as such.
- Legal/compliance topics (Fair Housing advertising, license disclosures, MLS/IDX display rules,
  mortgage-calculator disclaimers) belong to the market research report. They are mentioned here only
  where they shape layout.
- Font licenses were checked against the npm registry `license` field of each `@fontsource/*`
  package on 2026-12-15 (all listed families report `OFL-1.1`). Re-check before shipping.
- Palette contrast ratios in section 2 were computed with an OKLCH→sRGB conversion script
  (WCAG 2.x relative-luminance formula), not eyeballed.

---

## Executive summary

1. "AI slop" is the statistical mean of the training data: Inter or system fonts, indigo/purple
   gradients, centered hero + pill badge + two buttons, a three-card icon grid, `rounded-2xl
   shadow-lg` on everything, uniform section padding, fade-up-on-scroll, and vague aspirational
   copy. There is now a *second wave* of tells that appear when the first wave is banned: cream
   paper + terracotta accent (the Claude interface's own accent), near-black + one acid accent,
   tracked all-caps eyebrows, "01 / 02 / 03" numbering, and the "tasteful free font" set
   (Fraunces, Instrument Serif, Space Grotesk, Geist). Because this engine's generator *is* Claude,
   the second wave is the bigger risk.
2. The cure is not a different default but a **direction chosen from the client's own material**:
   brand attributes → one of a small set of art directions → tokens (type, color, space, radius,
   motion) → components. The engine should force a written direction brief before any page code.
3. For real estate specifically, what users value is well documented: photos (81% of buyers rate
   them "very useful"), detailed property information (77%), floor plans (57%), agent contact info
   (44%), virtual tours (38%), neighborhood information (34%); 70% of buyers used a mobile device in
   the search (NAR 2025 Profile). Most buyers find their agent by referral (43%), so the agent's site
   is usually a *verification* stop, not a discovery stop: credibility must land in seconds.
4. Recommended stack: **Astro, static output, plain CSS with design tokens (custom properties), no
   client JS by default, self-hosted fonts, Astro's image pipeline, deployed to a static host such as
   Cloudflare Pages/Workers static assets or Netlify**. Content lives in typed content collections
   (Markdown/JSON), optionally editable through a Git-based CMS.
5. Quality must be enforced twice: deterministic checks (lint the CSS/DOM for slop tells, axe-core,
   Lighthouse/CWV budgets, image and font audits) and a rubric-based visual review on screenshots at
   three widths, with evidence required for every score.

---

## 1. "AI slop" and generic-template tells

### Findings

**Why it happens.** LLMs fill unspecified design decisions with the most common pattern in their
training data, so unconstrained prompts yield an averaged, predictable site
([prg.sh](https://prg.sh/ramblings/Why-Your-AI-Keeps-Building-the-Same-Purple-Gradient-Website)).
That article traces the purple default to Tailwind UI demos using `bg-indigo-500`, copied across
thousands of tutorials (it cites an August 2025 apology by Adam Wathan **[unverified: I did not read
the apology itself]**). Tailwind v4's default palette is defined in OKLCH
([tailwindcss.com/docs/color](https://tailwindcss.com/docs/color)), but its *named* defaults
(indigo, slate, zinc) remain the house style of generated sites.

**First-wave tells** (consistent across
[avoid-ai-design](https://github.com/funboy322/avoid-ai-design),
[925studios](https://www.925studios.co/blog/ai-slop-web-design-guide),
[Rottoways](https://rottoways.com/blog/ai-generated-website-looks-generic),
[Capital and Compute](https://capitalandcompute.net/blog/fix-ai-slop-design/) and Impeccable's
anti-pattern catalog ([mintlify mirror](https://www.mintlify.com/pbakaus/impeccable/concepts/anti-patterns))):

- *Color*: purple/indigo→blue gradients, gradient-filled headline text (`background-clip:text`),
  blurred orbs/bokeh blobs, untouched shadcn/Tailwind palettes, neon accents on dark backgrounds,
  muted text below AA contrast, achromatic gray text on a colored background, pure `#000`/`#fff`.
- *Type*: Inter/Roboto/Arial/Open Sans/system stack everywhere; Inter 700 with tight tracking as
  display; a font declared in CSS but never loaded; monospace used as "tech" shorthand on non-code.
- *Layout*: pill badge + centered hero + subhead + two buttons; three equal feature cards
  (`grid-cols-3`) with icon-in-rounded-square; stock section order (hero, logos, features, stats,
  testimonials, CTA, four-column footer); "big number" hero metrics; faint grid backdrop; centered
  everything; identical card heights, padding and radius; cards nested in cards.
- *Components*: `rounded-2xl shadow-lg` everywhere; generic `0 4px 6px rgba(0,0,0,.1)` shadows;
  `backdrop-blur` glass without purpose; one-sided thick colored border on a rounded card
  ("side-tab"); checkmarks in tinted circles; pulsing status dots; every button primary; missing
  focus states.
- *Motion*: identical fade-and-slide-up on every section, bounce/elastic easing (`cubic-bezier` with
  y control points outside 0–1), count-up stats, typing headlines, every card lifting on hover,
  auto-scrolling logo rows, animation that ignores `prefers-reduced-motion`, animating layout
  properties (width/height/margin/padding).
- *Icons, copy, imagery*: Lucide icons by reflex, sparkle icons; buzzwords ("Elevate", "Seamless",
  "Unlock", "best-in-class", "cutting-edge"; Impeccable ships a ~30-phrase blocklist per
  [botmonster](https://botmonster.com/web-dev/impeccable-design-detector-rules-59-ai-design-tells/));
  "Not X. Y." aphoristic slogans; "Get Started →" CTAs; "Trusted by 10,000+"; invented metrics;
  DiceBear/placeholder avatars and five-star rows on unsourced testimonials; stock photos of people
  at laptops; plastic 3D blobs; hover states that do nothing; missing validation and error states.

**Second-wave tells** (what appears once the first wave is banned;
[avoid-ai-design](https://github.com/funboy322/avoid-ai-design),
[Capital and Compute](https://capitalandcompute.net/blog/fix-ai-slop-design/)): cream paper near
`#F4F1EA` + serif display + terracotta near `#D97757` (the Claude interface accent, so it signals the
tool, not the brand); near-black + one acid-green/vermilion accent; "broadsheet cosplay" hairlines and
zero radius; tracked all-caps eyebrow over every heading; `A · B · C` meta strings; an italic or
colored accent on one headline word; decorative `01 / 02 / 03` numbering; `→` on every link; fake
window dots; and the "tasteful free font" set — Space Grotesk, Geist, Instrument Serif, Fraunces.

**Real estate–specific generic tells** (my synthesis from reviewing the genre; treat as rubric items,
not research findings) **[unverified as a catalog]**:

- Headlines like "Find your dream home", "Unlock the door to…", "Your journey home starts here",
  "Where luxury meets lifestyle", "Welcome to [Name] Realty".
- Hero = drone shot of a generic skyline or a twilight pool with a big centered search box that does
  nothing (no IDX behind it) or leads to an iframe.
- Three cards: "Buy / Sell / Rent" (or "Buyers / Sellers / Investors") with house, key and dollar
  icons.
- Stock handshake, keys-in-palm, couple holding a SOLD sign, agent headshot replaced by a stock
  model.
- "Top 1% agent", "#1 in the region", "500+ happy families" with no source or date.
- Testimonials with first name + initial only, no link to the review source, five gold stars.
- Featured listings that are placeholder data ("123 Main St, $X,XXX,XXX"), or listings without status,
  date or brokerage attribution.
- Neighborhood pages with interchangeable adjectives ("vibrant community", "something for everyone")
  and no specific places, numbers or dates.
- Auto-rotating hero slider of 5 listing photos; a chat widget that pops up in 3 seconds.

**Detection is feasible for most tells.** Several open tools already detect tells deterministically:
avoid-ai-design's zero-dependency Node scanner ranks findings P0–P2, flags a file as a "template"
at six or more distinct tells, and exits with code 2 on P0/P1 to gate CI
([repo](https://github.com/funboy322/avoid-ai-design)); Impeccable splits checks into deterministic
CSS/DOM rules (gradient text, nested cards, bounce easing, layout-property animation, side-tab
borders, overused fonts) and LLM-judged ones (cards everywhere, centered everything, hero-metric
layout, information repetition) ([anti-patterns](https://www.mintlify.com/pbakaus/impeccable/concepts/anti-patterns)).
The engine should write its own checker rather than depend on these (licenses and maintenance not
reviewed), but they are good prior art.

**Caution against over-correction.** A slop list turned into hard bans just produces a new default
(the second wave is literally that). The better rule: every visual choice must be traceable to the
direction brief, and a tell is acceptable when the brief justifies it (e.g., a centered hero on a
single-property site; a serif on a heritage brokerage).

### Engine requirements

- MUST ship a slop checker (Node, no network) that scans built HTML + CSS and reports tells with IDs,
  severity, file/selector evidence, and exits non-zero on blocking findings. Start with the table in
  appendix (b).
- MUST ship a copy linter: blocklist of real-estate clichés and generic marketing phrases, unsourced
  superlatives ("#1", "top 1%", "award-winning" without an award named), and unsourced numbers.
- MUST require every testimonial, review count, rating and sales statistic to carry a source field
  (URL or "client-provided, dated YYYY-MM") in content data; the build fails if missing.
- MUST forbid placeholder content in production builds (lorem, `example.com`, "123 Main St",
  `$X,XXX`, DiceBear/pravatar/unsplash-random URLs, `TODO`).
- MUST allow per-site, per-rule suppressions only with a written justification that references the
  direction brief (e.g., `slop-ignore: L1 — single-property microsite, centered hero intended`).
- SHOULD treat the Claude-signature palette (cream ≈ `#F4F1EA` + terracotta ≈ `#D97757`) and the
  "tasteful free font" set as blocking unless the brief justifies them.
- SHOULD run an LLM/vision rubric pass for non-deterministic tells (section 12).

### Open questions

- How strict should the font blocklist be? Inter is a fine UI face; the tell is *Inter everywhere
  with no other decision*. Proposal: flag when the only loaded family is on the list.
- Should the checker run on source (Astro/CSS) or only on built output? Proposal: built output, which
  is framework-agnostic and sees what users see.

---

## 2. Setting a design direction

### Findings

**Professional process.** Designers translate a client's goals into adjectives before pixels.
Samantha Warren's Style Tiles method gathers stakeholder adjectives via surveys, metaphor questions
("what vehicle would the site be?") and semantic-differential pairs (modern ↔ traditional), pairs
each word with an example site, distills a short brand vision, then presents *several* tiles (fonts,
colors, textures, UI elements, no layout) — e.g., "clean", "strong", "friendly" — and iterates
([A List Apart](https://alistapart.com/article/style-tiles-and-how-they-work)). Refactoring UI's
advice is complementary: work in grayscale first, define systems (type sizes, spacing, shadows,
radii) up front and choose from them, de-emphasize secondary content deliberately
([notes on Refactoring UI](https://rjseymour66.github.io/webdev/refactoring-ui/) — secondary summary
of the book **[book not read directly]**). NN/g's credibility research adds that color and imagery
should fit the service's tone and that visible contact info, current content and external validation
build trust ([NN/g](https://www.nngroup.com/articles/trustworthy-design/)).

**Inputs that make a real estate site specific** (the material that should drive the direction):
the market (city/neighborhoods, housing stock: craftsman bungalows vs. glass towers vs. acreage),
price band, the agent's own photography and listing photography, brokerage brand constraints (many
agents must follow brokerage logo/color rules **[unverified; market report should confirm]**),
the agent's personality and story, and competitors to differ from.

**Direction brief (proposed artifact).** One page, written before code:
1. 3–5 brand attributes, each with its opposite ruled out ("established, not stuffy").
2. Audience and primary job of the site (verify credibility for referrals; capture seller leads;
   showcase listings; rank for neighborhood searches).
3. Chosen art direction (below) and the *one signature move* that makes this site recognizable.
4. Tokens: type pair, scale, palette roles, spacing scale, radius, shadow (often none), motion level.
5. Imagery plan: what real photos exist, what must be shot, crop ratios.
6. Explicit "not this" list (competitors' clichés, slop tells to avoid).

**Art directions for real estate.** Seven credible starting points. Each is a *family of decisions*,
not a template; the engine should vary layout within a direction. All fonts are on Google Fonts and
Fontsource under OFL-1.1 (npm `@fontsource/*` license field, checked 2026-12-15). Palette values are
starting anchors in OKLCH with sRGB hex; contrast ratios computed.

**A. Editorial / luxury.** For high-end listings, boutique brokerages.
- Type: display **Bodoni Moda** (high-contrast Didone with optical sizes — use only ≥32px; hairlines
  break at small sizes) + text/UI **Hanken Grotesk**. Alternative display: Cormorant Garamond (but it
  is common on luxury templates; use with care).
- Palette (cool stone, not cream): paper `oklch(97.5% .003 260)` #f5f7f9; ink `oklch(21% .006 260)`
  #17181b (16.5:1); muted `oklch(47% .008 260)` #585b5f (6.35:1); accent deep navy `oklch(32% .05
  255)` #21344c (11.8:1, also as dark section ground); brass `oklch(70% .08 85)` #b59b63 — **2.49:1
  on paper, so never text on paper**; use for hairlines/ornaments, or as text on the deep ground
  (6.9:1).
- Imagery: full-bleed, large, few; twilight and architectural detail shots; generous margins;
  photography does the color work.
- Layout: wide margins, asymmetric 12-column placements (text in columns 2–6, image 7–12), large
  type contrasts, long vertical rhythm with deliberate pauses; captions set small in the text face.
- Signature move ideas: a magazine-style listing "story" page; numbered-by-floor plan reveal.

**B. Warm local / neighborhood.** For community-rooted solo agents, family teams.
- Type: display **Young Serif** (heavy, friendly) + text **Commissioner** (humanist sans with width
  and flair axes). Alternative text: Source Serif 4 for long neighborhood guides.
- Palette: paper `oklch(97.5% .012 95)` #f9f7ee; ink deep green-black `oklch(27% .03 150)` #1c2b1f
  (13.9:1); muted #546256 (6.0:1); accent `oklch(50% .11 145)` #357339 (5.3:1 as text, and paper text
  on it passes 4.5:1).
- Imagery: the agent in real local places; storefronts, parks, porches; candid over posed; neighborhood
  photography by the agent or a local photographer.
- Layout: content-led, left-aligned, map and place lists, hand-drawn or photographic neighborhood
  markers rather than icon grids; varied section widths.
- Signature move ideas: a "my neighborhood" index of named places with the agent's notes.

**C. Modern minimal / architectural.** For new construction, condos, design-forward agents.
- Type: single family **Archivo** (variable width axis: condensed for display, normal for text) or
  **Schibsted Grotesk**; use tabular numerals for specs.
- Palette: near-white `oklch(98.5% .002 250)` #f9fafb; ink #13161a (17.3:1); muted #575b5f (6.5:1);
  one accent, e.g. brick `oklch(50% .13 30)` #a04034 (6.1:1). Accent ≤ ~5% of surface.
- Imagery: straight verticals, strong geometry, consistent white balance; plans and elevations as
  graphic elements.
- Layout: strict grid, visible structure (rules, aligned captions), large spec tables, zero or 2px
  radius, no shadows.

**D. Coastal / resort.** For beach towns, lake markets, second homes.
- Type: display **Spectral** (light/regular at large sizes) + text **Albert Sans**.
- Palette: sand-white `oklch(97.5% .01 90)` #f9f7ef; ink deep sea `oklch(28% .03 235)` #1a2b36
  (13.5:1); muted #4d616b (6.0:1); accent `oklch(47% .08 215)` #0b6677 (6.2:1); deep `#163a4a` for
  footer/feature bands. Avoid turquoise-to-blue gradients and wave dividers.
- Imagery: daylight, horizon lines, water-to-house relationships, seasonal life; avoid generic
  palm/beach stock.
- Layout: airy, horizontal bands, wide image strips, lighter type weights.

**E. Urban / industrial.** For loft districts, downtown condos, investor-focused agents.
- Type: display **Big Shoulders Display** (condensed, civic signage feel) + text **IBM Plex Sans**.
- Palette: concrete `oklch(95% .004 80)` #f0eeeb; ink #161311 (16.0:1); muted #585452 (6.4:1); safety
  orange `oklch(68% .15 60)` #da7e1e — **2.59:1 on paper**, so use as a fill with ink text on it
  (6.15:1) or on dark ground (5.8:1), never as body text on paper.
- Imagery: street-level, materials (brick, steel, concrete), transit, night; higher contrast grading.
- Layout: dense grids, strong horizontal rules, oversized condensed numerals for prices/addresses.

**F. Heritage / historic.** For established brokerages, historic districts, estates.
- Type: **Libre Caslon** (Display for headings, Text for body ≥18px) + UI/captions **Libre Franklin**
  (the classic Caslon + Franklin American pairing).
- Palette: parchment `oklch(96% .016 90)` #f6f2e6 (warm paper is justified here — so pair it with
  green, not terracotta); ink #271d17 (14.7:1); muted #62554e (6.4:1); accent forest `oklch(36% .07
  155)` #19482c (9.4:1); secondary brick #88392e (7.0:1) for small accents only.
- Imagery: architectural details, period features, archival photos with permission.
- Layout: centered axis allowed (justified by the genre), ornaments from the type family, rules,
  small caps (only if the font has real small caps; Butterick).

**G. Rural / land & ranch** (optional). For acreage, farms, mountain property.
- Type: display **Zilla Slab** or **Bitter** + text **Source Sans 3**.
- Palette: paper #f7f3e8; ink #2c2217 (14.1:1); muted #64594c (6.2:1); accent saddle
  `oklch(48% .09 60)` #825023 (6.1:1); deep pine #2c3721 (11.3:1 with paper text).
- Imagery: land, access roads, water, outbuildings, aerials with parcel lines; maps are primary
  content.

Note on the divider/line color in every palette: hairlines at ~1.35:1 against paper are fine for
decoration but **fail WCAG 1.4.11** when they are the only boundary of an input or control; use the
muted token (≥3:1) for form-field borders.

### Engine requirements

- MUST produce a written direction brief (schema above) and get it approved (by the operator or a
  review agent) before generating pages.
- MUST encode each art direction as a token set (CSS custom properties) + guidance doc, including the
  "never" list for that direction (e.g., brass never as text on paper).
- MUST derive at least one distinctive "signature move" per site from client material, not from the
  direction's example list alone.
- SHOULD offer 2–3 direction options (style tiles) rendered as a single comparison page before full
  build, mirroring the Style Tiles process.
- SHOULD include a brokerage-constraints input (required logo, colors, disclaimer placement) that
  overrides direction tokens.
- MAY add directions over time (e.g., desert/Southwest, mountain), each with computed contrast.

### Open questions

- Who approves the brief in the autonomous pipeline — the operator, or a rubric-scoring agent?
- How much variation within one direction is needed so two clients in the same town don't look alike?
  Proposal: per-site randomization of layout recipes within the direction + mandatory signature move.

---

## 3. Typography

### Findings

- **Size and measure.** Body text 15–25px on the web, line spacing 120–145% of size, line length
  45–90 characters; all-caps gets 5–12% letterspacing and should be under one line
  ([Practical Typography](https://practicaltypography.com/summary-of-key-rules.html)). Refactoring UI
  narrows measure to ~45–75 characters and notes longer lines need more leading and small text needs
  more leading than large ([notes](https://rjseymour66.github.io/webdev/refactoring-ui/)).
  WCAG 1.4.12 Text Spacing (AA) requires that content not break when users set line-height 1.5,
  paragraph spacing 2×, letter-spacing 0.12em and word-spacing 0.16em
  ([Understanding 1.4.12](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html)).
- **Scales.** Modular scales (e.g., 1.2 minor third, 1.25 major third, 1.333 perfect fourth) give
  consistent steps; Refactoring UI prefers hand-tuned scales because pure ratios produce awkward
  fractional sizes and too many steps. Practical approach: generate from a ratio, round, keep 6–8
  steps. Utopia generates fluid type and space scales that interpolate between a min and max viewport
  ([utopia.fyi](https://utopia.fyi/blog/clamp/)).
- **Fluid type and zoom.** `clamp()` with `vw` can fail WCAG 1.4.4 Resize Text because viewport units
  don't grow with browser zoom. Rule: keep max size ≤ 2.5× min size, express values in `rem`, and test
  at 500% zoom ([Smashing, 2023](https://smashingmagazine.com/2023/11/addressing-accessibility-concerns-fluid-type);
  see also [Adrian Roselli](https://adrianroselli.com/2019/12/responsive-type-and-zoom.html)).
  Example that fails: `clamp(16px, 5.33px + 3.33vw, 48px)` (3× ratio).
- **Pairing.** Pair by contrast of role, not by similarity: one display voice + one workhorse text
  face; or a single superfamily with width/optical axes. Two families is the ceiling; two weights per
  family usually suffice (Refactoring UI). Match x-heights roughly; avoid two faces from the same
  classification (two geometric sans) that look like a mistake **[design convention, unverified as
  research]**.
- **Real estate details.** Prices, beds/baths, square footage and dates should use lining, tabular
  numerals (`font-variant-numeric: lining-nums tabular-nums`) so columns align in cards and tables.
  Addresses should never wrap mid-number; use non-breaking spaces between number and street
  **[convention]**. Use `text-wrap: balance` on headings and `text-wrap: pretty` on paragraphs where
  supported **[browser support not re-verified]**.
- **Font loading** ([web.dev font best practices](https://web.dev/articles/font-best-practices)):
  self-hosting is not automatically faster but gives control (pair with a CDN and HTTP/2); if
  self-hosting, *you* must subset and serve WOFF2 (~30% smaller than WOFF; WOFF2 alone is fine);
  `unicode-range` scopes downloads; preload only the one or two most important files (preload ignores
  `unicode-range`); inlining `@font-face` in `<head>` fixes late discovery; `font-display: swap` shows
  text fastest but can shift, `optional` is best for performance with no swap; a mix (`swap` for brand
  display, `optional` for body) is reasonable; use `size-adjust` (and ascent/descent overrides) on a
  local fallback to cut CLS; variable fonts pay off only when several weights are used; the fastest
  font is one not requested. Check licenses before subsetting/self-hosting — OFL permits both.

### Engine requirements

- MUST define a type scale as tokens (`--step--1` … `--step-5`) using `clamp()` in `rem`, with
  max/min ≤ 2.5 for every step; the checker verifies the ratio.
- MUST cap body measure at ~65ch (range 45–75ch) via `max-inline-size` on text containers and set
  body line-height 1.5–1.6 (headings 1.05–1.25).
- MUST keep body text ≥ 16px (1rem) at all widths; minimum UI/caption text 14px; nothing below 12px.
- MUST use at most 2 font families and ≤ 4 font files on initial load; WOFF2 only; Latin subset by
  default (extend if the client's content needs Spanish/Vietnamese/etc. glyphs).
- MUST self-host fonts (Fontsource packages or generated subsets), declare `@font-face` early, preload
  at most 2 files, and provide a metric-matched fallback (`size-adjust`, `ascent-override`, etc.).
- MUST use tabular lining numerals for prices/specs and prevent address/price wrapping mid-value.
- MUST pass WCAG 1.4.12 (automated test: inject the text-spacing stylesheet and assert no clipped/
  overlapping text — e.g., Playwright + bounding-box overlap check).
- SHOULD include real italics/bolds from the family (no faux bold/italic: `font-synthesis: none`).
- MAY use variable fonts with optical-size axes where the direction relies on display/text contrast.

### Open questions

- Use Astro's fonts API vs. plain Fontsource CSS? Astro shipped an experimental fonts API in 2025
  **[unverified current status]**; plain `@font-face` with Fontsource files is the conservative choice.

---

## 4. Color

### Findings

- **OKLCH.** OKLCH lightness is perceptual, so equal-L colors look equally light, making palette steps
  and contrast predictable; relative color syntax (`oklch(from var(--accent) calc(l + .1) c h)`)
  derives hover/active states; it can express Display-P3. Caveats: some values are out of sRGB gamut
  and browsers may clip (shifting hue), so provide sRGB values and put P3 variants in `@media
  (color-gamut: p3)` ([Evil Martians](https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl)).
  The engine should compute and store the sRGB hex alongside each OKLCH token (as done in section 2).
- **Contrast (WCAG 2.2 AA).** Text 4.5:1; large text (≥24px regular or ≥18.66px bold) 3:1 (SC 1.4.3);
  UI component boundaries, states, focus indicators and meaningful graphics 3:1 against adjacent colors
  (SC 1.4.11) ([Understanding 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html),
  [1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)). Text over photos
  must meet the same ratios at every point of the image the text overlaps — use a solid or scrim panel,
  not hope. APCA (proposed for WCAG 3) is not a conformance requirement **[WCAG 3 status not
  re-verified]**; the engine should compute WCAG 2 ratios and may report APCA as advisory.
- **Palette structure.** Refactoring UI: 8–10 grays (no pure black, slightly warm or cool), a primary
  with 5–10 shades, a few accents; never rely on color alone for state
  ([notes](https://rjseymour66.github.io/webdev/refactoring-ui/)). The "60-30-10" proportion often
  quoted is a decorating heuristic, not research **[unverified provenance]**; for these sites a better
  rule is neutral foundation + one brand accent covering a small share of surface, used for action and
  emphasis.
- **Gradients.** The generic tell is decorative multi-stop hue gradients and gradient text. Legitimate
  uses: a dark-to-transparent scrim to make text readable over photography; a subtle tonal shift
  within one hue; map/heat data. Rottoways suggests a single low-opacity radial accent or a 4–6% noise
  texture as the restrained alternative
  ([Rottoways](https://rottoways.com/blog/ai-generated-website-looks-generic)).
- **Dark themes.** Dark-by-default with neon/glow is a tell (Impeccable). Dark *sections* (footer,
  luxury feature bands) are fine; a full dark mode doubles QA and is rarely needed for these sites.

### Engine requirements

- MUST express palettes as role tokens (`--color-paper`, `--color-ink`, `--color-ink-muted`,
  `--color-accent`, `--color-on-accent`, `--color-line`, `--color-field-border`, `--color-focus`,
  `--color-deep`, `--color-on-deep`) in OKLCH with sRGB fallback values; no raw hex in components.
- MUST ship a contrast checker that computes every declared text/background role pair and every
  rendered text node's contrast (axe covers rendered text; the token check catches unused-but-wrong
  pairs) and fails below AA.
- MUST verify text-over-image contrast with a scrim/panel requirement; automated heuristic: any text
  positioned over an `<img>`/background-image must have a background or overlay token, else flag.
- MUST ban gradient text and multi-hue decorative gradients unless the brief justifies them.
- MUST make the focus indicator ≥ 3:1 against adjacent colors on both paper and deep grounds.
- SHOULD tint neutrals toward the direction's hue (chroma 0.002–0.02) rather than pure gray.
- MAY offer P3-enhanced accents behind `@media (color-gamut: p3)`.

### Open questions

- Should brokerage-mandated brand colors that fail contrast be allowed as non-text accents only?
  Proposal: yes, automatically demote them to decorative use and pick an accessible text variant.

---

## 5. Layout and composition

### Findings

- **Systems first.** Define spacing, sizing and radius scales in advance; start with too much space,
  then remove; related items closer than unrelated ones (proximity); adjacent spacing steps differ by
  ≥ ~25% so choices are distinct ([Refactoring UI notes](https://rjseymour66.github.io/webdev/refactoring-ui/)).
  Uniform spacing (every section 96px, every card 24px padding) is itself a slop tell
  ([925studios](https://www.925studios.co/blog/ai-slop-web-design-guide); Impeccable "monotonous
  spacing").
- **Intrinsic layout.** Every Layout's primitives — Stack, Box, Center, Cluster, Sidebar, Switcher,
  Cover, Grid, Frame, Reel, Imposter, Icon, Container — build layouts that respond to available space
  rather than fixed breakpoints ([every-layout.dev](https://every-layout.dev/layouts)). The Frame
  (aspect-ratio box) and Reel (horizontal scroller) map directly to listing photos and listing rows.
  Container queries let a listing card adapt to its slot, not the viewport.
- **Hierarchy** comes from size, weight, color and space together; weight and color often do more than
  size; de-emphasize secondary info deliberately; avoid making every button primary
  (Refactoring UI; Impeccable "all primary buttons").
- **Asymmetry and rhythm.** The three-equal-cards grid is the canonical tell; alternatives are a
  60/40 split with one dominant item, alternating media sides, or content-shaped structures (lists,
  tables, maps) ([Rottoways](https://rottoways.com/blog/ai-generated-website-looks-generic)). Left-align
  most text; reserve centering for genuine moments.
- **Mobile-first.** 70% of buyers used a mobile device in their search
  ([NAR 2025 Profile](https://www.rirealtors.org/clientuploads/documents/NAR/Homebuyers_and_sellers_trend_2025.pdf));
  a 2022 benchmark of major portals found 56% of users used the mobile website
  ([MeasuringU](https://measuringu.com/real-estate-benchmark-2022/)). Exact mobile share for small
  agent sites is **[unverified]**; design and test at 360–390px first.
- **Sticky elements.** Use sticky headers only if their contents are needed often; keep them small;
  opaque, not translucent; consider hide-on-scroll-down/show-on-scroll-up with a ~300–400ms reveal
  ([NN/g](https://www.nngroup.com/articles/sticky-headers/)). WCAG 2.4.11 Focus Not Obscured (AA)
  requires a focused element not be entirely hidden by sticky headers/footers/banners
  ([What's new in 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)) — use
  `scroll-padding-top/bottom` equal to sticky bar heights.
- **Targets.** WCAG 2.5.8 (AA) requires 24×24 CSS px targets or equivalent spacing (W3C, above);
  NN/g suggests about 1cm×1cm on touch for sticky-header controls
  ([NN/g](https://www.nngroup.com/articles/sticky-headers/)). Use 44px as the house minimum for primary
  touch controls **[44px is a platform guideline, not WCAG AA]**.

### Engine requirements

- MUST provide a spacing scale token set (fluid, `rem`-based, ≥ 25% step difference) and forbid
  arbitrary spacing values in components (lint: no raw `px`/`rem` margins/paddings outside tokens).
- MUST provide intrinsic layout primitives (at least Stack, Cluster, Sidebar, Switcher, Grid, Frame,
  Reel, Center) as components/utilities.
- MUST vary section rhythm: the checker flags pages where ≥ 80% of top-level sections share identical
  vertical padding and identical internal structure.
- MUST flag three-or-four equal sibling cards with identical icon+heading+text structure on the home
  page unless justified.
- MUST design mobile-first and test at 360, 390, 768, 1024, 1440px; no horizontal scroll at 320px
  (WCAG 1.4.10 Reflow).
- MUST set `scroll-padding` for any sticky header/bar and test that focused elements are not obscured.
- MUST meet 24×24px minimum targets; SHOULD use 44px for primary touch targets (call, text, email,
  schedule).
- SHOULD use container queries for listing cards.

### Open questions

- Which layout "recipes" per page type (home, listing, neighborhood, about, valuation) should the
  engine ship, and how many variants each to avoid sameness? Proposal: 3–4 variants per page type per
  direction.

---

## 6. Real estate UX patterns

### Findings

**What users want and do.**
- NAR 2025 Profile of Home Buyers and Sellers: website features rated "very useful" — photos 81%,
  detailed property information 77%, floor plans 57%, agent contact information 44%, virtual tours
  38%, neighborhood information 34%; 46% of buyers' first step was looking online; 70% used
  mobile/tablet devices; 43% found their agent through a friend/neighbor/relative referral, 15% had used
  the agent before, only 6% found the agent through a website without a reference; what buyers most
  wanted from agents was help finding the right home (50%)
  ([NAR 2025 Profile, PDF copy](https://www.rirealtors.org/clientuploads/documents/NAR/Homebuyers_and_sellers_trend_2025.pdf)).
  *Implication*: for a solo agent, the site's main job is to confirm a referral's trust quickly
  (who, where, proof of local results, easy contact) and to show listings beautifully.
- MeasuringU's 2022 benchmark of five major portals (Zillow, Realtor.com, Redfin, Trulia,
  Apartments.com): the most common pain point was inaccurate/untrustworthy information; filters and
  sorting caused problems on all five sites (school districts, custom values, bedroom ranges); details
  buried below photos frustrated users; "properties well represented" and image quality were the
  largest drivers of overall UX score, and neighborhood information was the strongest driver of
  likelihood to recommend ([MeasuringU](https://measuringu.com/real-estate-benchmark-2022/)).

**Search results and maps.** Baymard's accommodations research (hotel/rental, the closest rigorously
studied analog) recommends a split view (list + interactive map side by side) on desktop: on sites with
list-only defaults, 65% of users didn't use the map; 75% of Expedia users who zoomed the map and returned
to the list saw unfiltered results; 95% engaged the map in Hilton's split view. Pitfalls: map overlays
hiding list-only features (sorting), vertical filter sidebars crowding the layout (prefer a horizontal
filter/sort bar), and ads ([Baymard](https://baymard.com/blog/accommodations-split-view)). Extrapolating
to real estate is reasonable but **[unverified for home search specifically]**. On mobile, a list
default with a persistent "Map" toggle that preserves filters and scroll position is the common pattern
**[convention]**.

**Galleries.** Baymard (ecommerce product pages): users often start with images; 94% of desktop sites
use thumbnails and Baymard recommends always using them, because dots/arrows hide what other images
exist; on mobile only 34% of sites use thumbnails, users swipe regardless (78% swiped through all images
in one case), swipe support is essential, and dots can be misread
([Baymard](https://baymard.com/blog/always-use-thumbnails-additional-images)). NN/g: users engage with
enlarged photos they choose to open; enlargements should be at least ~2× the original
([NN/g](https://www.nngroup.com/articles/photos-as-web-content/)).

**Carousels.** Auto-forwarding is risky; on mobile, skip auto-forwarding, keep ≤ ~5 frames, don't rely on
dots, keep controls inside the carousel and large; put important info elsewhere too
([NN/g](https://www.nngroup.com/articles/designing-effective-carousels/)). Auto-rotation needs a pause
control and must pause on hover/focus (WCAG 2.2.2) ([W3C WAI tutorial](https://w3.org/WAI/tutorials/carousels/animations/)).

**Forms.** Baymard: average checkout has 11.3 fields (2024) though ~8 suffice; cut fields to the minimum
and hide optional ones behind links ([Baymard](https://baymard.com/blog/checkout-flow-average-form-fields)).
NN/g: placeholders must not replace visible labels (memory load, error recovery, contrast, screen-reader
issues) ([NN/g](https://www.nngroup.com/articles/form-design-placeholders/)). Multi-step vs single-step:
evidence is thin and vendor-sourced; rule of thumb is single page for 2–5 fields, multi-step (3–5 steps)
for longer forms, with working back-button behavior ([Zuko](https://www.zuko.io/blog/single-page-or-multi-step-form)
— vendor; HubSpot "86% higher conversion" figure is secondhand **[unverified]**).

**Trust.** NN/g's four credibility factors: design quality (familiar labels, proofreading, no broken
links), upfront disclosure (contact info prominent), comprehensive/correct/current content (show the
people and process), and connection to the rest of the web — on-site testimonials are viewed with
skepticism, so link to external reviews ([NN/g](https://www.nngroup.com/articles/trustworthy-design/)).

**Pattern recommendations (synthesis)**

- *Listing card*: one photo (3:2 or 4:3, consistent sitewide), status chip (Active/Pending/Sold, text not
  color-only), price (tabular), beds · baths · sq ft, neighborhood/city, address; whole card is one link
  (heading link + pseudo-element stretch, not nested links); optional "Sold for" with date; brokerage
  attribution where MLS rules require (market report). No hover-only info.
- *Listing detail page*, mobile order: gallery (first image is LCP; count "1/32"; swipe; thumbnails or
  grid view; full-screen viewer), then price, address, status and key facts row **immediately below the
  first photo** (MeasuringU: details buried below photos frustrated users), primary CTA (schedule a
  showing / ask a question), description in the agent's words, facts table (year built, lot, HOA,
  taxes, parking, heating/cooling), floor plan (57% very useful), virtual tour/video (facade, not
  autoloaded iframe), location (static map image + address text + "Open in Maps" link; interactive map
  on demand), neighborhood summary linking to the guide, payment estimate (clearly labeled estimate with
  editable assumptions; disclosure from the market report), agent card with photo, phone, text, email,
  license info, then similar listings. Sticky bottom bar on mobile with "Call" / "Text" / "Schedule"
  (≤ 2–3 actions, opaque, scroll-padding).
- *Search/filter*: horizontal filter bar (price min/max with free entry, beds, baths, type, status,
  more), results count, sort, filters in the URL query so back/forward and sharing work, split view on
  desktop ≥ 1024px, list-first on mobile with a map toggle that preserves state; empty states that
  suggest relaxing filters. If listings come from an IDX vendor, the engine wraps the vendor's search
  rather than reinventing it (see section 10).
- *Neighborhood guide*: specific named places, photos taken there, commute/transit notes, school
  information with official source links (avoid steering language — market/legal report), market stats
  with source and date, listings in that area, agent's personal take. Neighborhood info is the strongest
  recommend-driver on portals (MeasuringU), and it is the content a small agent can do better than a
  portal.
- *Agent bio/about*: a real, recent, well-lit photo (NN/g: real people photos get attention; generic
  stock is ignored — [NN/g](https://www.nngroup.com/articles/photos-as-web-content/)); specifics
  (years in the area, neighborhoods, number of transactions with dates and source), license and brokerage
  info, how they work (process), external reviews linked; contact in every viewport.
- *Home valuation funnel*: one field to start (address, with autocomplete), then 2–3 short steps
  (property basics, timeline, contact). Be honest about the deliverable: a comparative market analysis
  prepared by the agent, not an "instant value" unless a real AVM is integrated. Show a sample of the
  report. Required fields: name + one contact method + address; phone optional unless the agent insists.
- *Contact / showing request*: prefill the listing; fields: name, email or phone (one required),
  preferred times (2–3 quick options), optional message. Visible labels, `autocomplete` tokens,
  inline errors, a real success state stating what happens next and when. Offer tap-to-call and
  tap-to-text alongside the form.
- *Trust signal placement*: near decisions — reviews summary + link near the hero and near forms;
  credentials in the footer and agent card; sold examples on the home and about pages.

### Engine requirements

- MUST ship templates/components for: listing card, listing detail, search results (list + map),
  neighborhood guide, agent about, valuation funnel, contact/showing form, sold/portfolio list,
  testimonials-with-sources, footer with license/brokerage/equal-housing slots (contents from the market
  report).
- MUST place price, status and key facts directly after the first gallery image on mobile listing pages.
- MUST provide gallery with swipe, keyboard, visible count, thumbnails/grid view, accessible full-screen
  dialog; no auto-advance.
- MUST keep lead forms ≤ 5 required fields (contact form ≤ 3 required), visible labels, `autocomplete`,
  inline errors, success state, and no CAPTCHA puzzle by default (use honeypot/time-trap; WCAG 3.3.8
  concerns apply to cognitive tests in auth, and puzzles hurt conversion **[conversion claim
  unverified]**).
- MUST put filter state in the URL; MUST preserve state when toggling list/map.
- MUST render maps as static image + text address + external maps link by default, interactive map only
  on user request (performance + accessibility).
- MUST require every review/testimonial to link to or cite its source.
- SHOULD offer a mobile sticky action bar on listing and agent pages.
- SHOULD implement the valuation funnel as progressive steps with back-button safety and saved inputs.
- MAY include a payment estimate component (inputs visible and editable; disclaimer from legal report).

### Open questions

- Which IDX vendors/RESO Web API sources will sites use, and how much of search can be native vs.
  vendor-embedded? (Market report.)
- Do agents want a valuation tool with a real AVM? That has cost and accuracy implications.

---

## 7. Imagery

### Findings

- **What users look at.** Users scrutinize task-relevant photos (products, real people) and ignore
  decorative filler and generic stock people ([NN/g](https://www.nngroup.com/articles/photos-as-web-content/)).
  On portals, image quality and "properties well represented" were the top UX drivers
  ([MeasuringU](https://measuringu.com/real-estate-benchmark-2022/)); photos are the most valued feature
  (81%, NAR).
- **Aspect ratios.** Listing photography is delivered landscape; 3:2 is the camera-native default
  recommended for MLS delivery, 4:3 from micro-four-thirds also used
  ([Photography for Real Estate](https://photographyforrealestate.net/aspect-ratio-for-mls-and-free-lightroom-preset/)).
  Exact MLS requirements vary by MLS **[unverified per MLS]**. Cards need one consistent ratio
  (`aspect-ratio: 3/2; object-fit: cover`); heroes may need art-directed crops (`<picture>` with
  different crops for portrait phones).
- **Formats and delivery** ([web.dev image performance](https://web.dev/learn/performance/image-performance)):
  `srcset` with width descriptors requires `sizes`; serve AVIF then WebP then JPEG via `<picture>`
  (AVIF can save >50% vs JPEG in some tests); `loading="lazy"` for below-the-fold; image CDNs negotiate
  formats (set `Vary: Accept`). For the LCP image: `fetchpriority="high"`, never `loading="lazy"`, limit
  high priority to 1–2 images ([Chrome guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/optimize-image-priority)).
  Always set `width`/`height` (or CSS `aspect-ratio`) to reserve space and avoid CLS **[CLS link from
  MDN/web.dev general guidance; the fetched page did not spell it out]**.
- **Alt text.** Listing photos are informative images: describe what the photo shows that matters to a
  buyer ("Kitchen with white oak cabinets, gas range and window over the sink"), not "beautiful kitchen"
  or a filename; purely decorative images get `alt=""`; the agent headshot: "[Name], [role]"
  ([W3C alt decision tree](https://www.w3.org/WAI/tutorials/images/decision-tree/) **[not fetched this
  session; long-standing WAI resource]**). With 30+ photos per listing, alt text must come from data
  (MLS room captions where available, or a human/AI-drafted caption reviewed for accuracy).
- **Direction.** Prefer the agent's real photography: the agent in their neighborhoods, real clients
  (with consent), real sold homes, local landmarks. Stock clichés to ban: handshake, keys in palm, SOLD
  sign couple, laptop-in-bright-office, generic skyline. AI-generated images must never depict a
  property, neighborhood or person as real (misrepresentation; virtual staging disclosure is a
  market/legal topic).
- **Grading.** One consistent white balance and contrast treatment across a site (e.g., slightly warm
  for neighborhood direction, neutral for architectural) makes mixed-source photos cohere **[craft
  convention]**.

### Engine requirements

- MUST generate responsive images at build (AVIF + WebP + JPEG fallback, widths e.g. 400/800/1200/1600/
  2400), with `sizes` computed per slot, `width`/`height`, `decoding="async"` on non-LCP images.
- MUST mark exactly one LCP candidate per page with `fetchpriority="high"` and no lazy loading; lazy-load
  everything below the fold. Checker verifies both.
- MUST enforce consistent card aspect ratio and `object-fit: cover`; support focal-point data per image so
  crops don't cut heads/rooflines.
- MUST require alt text for every content image (build fails on missing alt; flags alts that are
  filenames, "image", "photo of", or >150 chars).
- MUST ban stock-cliché sources and placeholder services in production builds; MUST forbid AI-generated
  imagery presented as real property/people.
- SHOULD set an image weight budget: LCP image ≤ ~200 KB at 390px wide and ≤ ~400 KB at 1440px
  **[engine proposal]**.
- SHOULD provide a photo brief template for agents (shot list for headshots, neighborhoods, process).

### Open questions

- Which image service: Astro's build-time Sharp pipeline (free, slower builds with hundreds of listing
  photos) vs. an image CDN (cost)? IDX-fed listing photos may be served by the vendor's CDN anyway.

---

## 8. Motion and interaction

### Findings

- Slop motion: same fade-up on every section, bounce easing, count-ups, typing headlines, cards lifting
  on hover, auto-scrolling logos, ignoring reduced-motion
  ([avoid-ai-design](https://github.com/funboy322/avoid-ai-design)). Capital and Compute: one
  orchestrated moment; otherwise animate in response to user action
  ([source](https://capitalandcompute.net/blog/fix-ai-slop-design/)).
- WCAG 2.2.2 requires pause/stop/hide for auto-starting motion lasting > 5 s alongside other content;
  2.3.1 forbids > 3 flashes/second; `prefers-reduced-motion` is broadly supported and can be combined
  with an in-page toggle ([web.dev](https://web.dev/learn/accessibility/motion?hl=en)). WCAG 2.3.3
  (AAA) covers motion from interactions **[cited from WCAG, not fetched]**.
- Animating layout properties (width/height/margin/padding) is flagged by Impeccable; animate `transform`
  and `opacity` ([anti-patterns](https://www.mintlify.com/pbakaus/impeccable/concepts/anti-patterns)).
- Meaningful micro-interactions for these sites: button press feedback, form field focus/validation,
  gallery transitions, filter result count updating, "saved" confirmation, map pin ↔ card highlight
  sync, sticky header reveal.

### Engine requirements

- MUST wrap all non-essential animation in `@media (prefers-reduced-motion: no-preference)`; reduced
  mode replaces movement with opacity or nothing.
- MUST NOT auto-play carousels, background video with sound, or count-up numbers; background video (if
  any) must be muted, short, have a visible pause control, a poster image, and be skipped under
  reduced motion and Save-Data **[Save-Data handling: engine proposal]**.
- MUST restrict transitions to `transform`, `opacity`, `color`, `background-color`, `box-shadow` (lint),
  with durations 120–400ms and standard easing; checker flags `cubic-bezier` y-values outside 0–1.
- MUST give every interactive element distinct hover, focus-visible, active and disabled states.
- SHOULD allow at most one "orchestrated" entrance moment per page (e.g., hero headline reveal).
- MAY use the View Transitions API for page-to-page continuity (progressive enhancement).

### Open questions

- Is a sitewide motion toggle worth building, or is OS-level `prefers-reduced-motion` enough for these
  sites? Proposal: OS-level only, plus pause controls where 2.2.2 applies.

---

## 9. Accessibility

### Findings

- WCAG 2.2 added nine criteria; the AA ones relevant here are 2.4.11 Focus Not Obscured (Minimum),
  2.5.7 Dragging Movements (single-pointer alternative — relevant to map panning and range sliders),
  2.5.8 Target Size (Minimum) 24×24px; Level A additions 3.2.6 Consistent Help (contact/help in the same
  relative place across pages) and 3.3.7 Redundant Entry (don't ask again for info already given in a
  multi-step flow); 3.3.8 Accessible Authentication (AA). 4.1.1 Parsing was removed
  ([W3C](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/)).
- Component essentials for these sites:
  - *Forms*: visible `<label>`s (not placeholders — [NN/g](https://www.nngroup.com/articles/form-design-placeholders/)),
    `autocomplete` tokens (1.3.5 Identify Input Purpose), required indicated in text, errors identified
    in text and associated with fields (3.3.1, 3.3.3), focus moved to an error summary on submit,
    field borders ≥ 3:1 (1.4.11).
  - *Focus*: visible focus on everything (2.4.7), not obscured by sticky bars (2.4.11), skip link,
    logical order.
  - *Structure*: one `h1`, ordered headings, landmarks, `lang` attribute, descriptive link text
    ("Schedule a showing at 412 Oak St", not "Learn more"), page titles.
  - *Galleries*: real `<button>`s with names ("Next photo, 4 of 32"), arrow-key support, full-screen
    viewer as a modal `<dialog>` with focus trapped and returned, Escape closes; swipe has button
    alternatives (2.5.7).
  - *Carousels*: avoid; if used, pause control, pause on hover/focus, `aria-hidden` on transitioning
    slides ([WAI](https://w3.org/WAI/tutorials/carousels/animations/)); APG carousel pattern
    ([APG](https://w3.org/WAI/ARIA/apg/patterns/carousel)).
  - *Maps*: Google Maps embeds have erratic focus order, controls without names, and are not usable by
    blind users ([Vision Australia](https://www.visionaustralia.org/services/digital-access/blog/embedded-youtube-and-google-maps));
    provide the address as text, a directions link, a `title` on any iframe, and list-based equivalents
    for map-only information (pins ↔ list).
  - *Video/virtual tours*: captions for video with speech; 3D tours are often not keyboard accessible
    **[unverified per vendor]** — always provide photos + floor plan as equivalents.
  - *PDFs* (seller guides): provide HTML versions.
- **Automated tools and their limits.** Deque reports axe found 57% of issues *by volume* across 2,000+
  audits (13,000+ pages, ~300k issues) — a vendor study using a volume metric; by success-criterion
  coverage, automation is commonly said to cover only 20–30%
  ([Deque](https://www.deque.com/blog/automated-testing-study-identifies-57-percent-of-digital-accessibility-issues)).
  Lighthouse's accessibility audit runs a subset of axe-core rules and its score is not a conformance
  claim; pa11y runs HTML_CodeSniffer and/or axe from the CLI **[both from tool docs, not re-read this
  session]**. Not automatable: alt-text quality, meaningful link text, focus order logic, keyboard
  operability of custom widgets, error message usefulness, reflow/zoom behavior (partially), motion.

### Engine requirements

- MUST target WCAG 2.2 AA and run axe-core (via Playwright, e.g. `@axe-core/playwright`) on every
  page template at mobile and desktop widths with zero violations of serious/critical impact allowed.
- MUST run scripted keyboard tests on interactive components (gallery, dialog, menu, filters, forms):
  tab order, focus visible, Escape, focus return.
- MUST run a 320px reflow check, a 200% text zoom check, and the 1.4.12 text-spacing check.
- MUST include a manual/AI rubric accessibility pass for what automation misses (alt quality, link text,
  error copy) — section 12.
- MUST use native elements (`button`, `a`, `dialog`, `details`, `input type=range` with numeric inputs as
  alternative) before ARIA.
- SHOULD keep contact/help (phone, contact link) in the same relative position on every page (3.2.6).
- SHOULD avoid embedding 3D tours/maps/IDX iframes inline without facades and text alternatives.

### Open questions

- Will sites need a published accessibility statement? (Legal report; ADA web litigation against small
  real estate sites is a known risk **[unverified]**.)

---

## 10. Performance and Core Web Vitals

### Findings

- **Thresholds** (75th percentile, mobile and desktop): LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1
  ([web.dev thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds);
  [Google Search docs](https://developers.google.com/search/docs/appearance/core-web-vitals)).
- **Framework field data.** A July 2026 analysis of HTTP Archive technology detection + CrUX (May 2026,
  ~490k mobile origins, all-three-good at p75): Astro 48.0% pass / 88.9% good INP; Next.js App Router
  31.1% / 67.5%; Next.js all 29.3%; Nuxt 24.9%; web-wide mobile pass ~42%
  ([PageSpeed Matters](https://www.pagespeedmatters.com/resources/data-studies/core-web-vitals-next-nuxt-astro)
  — secondary analysis; another article cites 66% vs 30% from a different cut,
  [buildmvpfast](https://www.buildmvpfast.com/blog/nextjs-vs-astro-vs-remix-framework-comparison-2026-cloudflare)
  **[figures disagree; directionally consistent]**). Correlation, not causation: Astro sites skew to
  content sites.
- **What hurts real estate sites** (synthesis; individual items well documented in general web perf):
  - *IDX iframes and heavy IDX JS*: iframe IDX keeps listings off your domain, so they don't help SEO,
    and styling control is limited ([Placester](https://placester.com/real-estate-marketing-academy/idx-explained-rets-vs-ftp-vs-iframe/));
    script-based IDX widgets add large JS bundles **[unverified per vendor; measure]**.
  - *Huge hero images and hero video*, often unresized MLS photos (multi-MB JPEGs).
  - *Carousels/sliders* loading every slide eagerly.
  - *Chat widgets, review widgets, map embeds, YouTube/Matterport embeds*: load on interaction via the
    facade pattern ([Lighthouse third-party facades](https://developer.chrome.com/docs/lighthouse/performance/third-party-facades)
    **[redirect target not fetched]**; [chat widget example](https://www.corewebvitals.io/pagespeed/chat-widget-perfect-core-web-vitals)).
  - *Tag soup*: multiple analytics/ad pixels; font bloat (5+ files).
- **Rendering matters for discovery.** Vercel/MERJ (Dec 2024) found none of the major AI crawlers
  (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, CCBot, etc.) render JavaScript; Gemini
  (via Googlebot) and AppleBot do. Critical content, meta and navigation should be in server-rendered/
  static HTML ([Vercel](https://vercel.com/blog/the-rise-of-the-ai-crawler?ref=t01.li)).

### Engine requirements

- MUST ship static HTML for all content pages; zero client JS by default; islands only for gallery,
  filters, map, forms enhancement.
- MUST enforce budgets in CI with Lighthouse CI or equivalent (lab, mobile emulation): LCP ≤ 2.0 s lab
  (margin under 2.5 s field), TBT ≤ 200 ms, CLS ≤ 0.05; JS ≤ 50 KB gzipped on content pages and ≤ 150 KB
  on search pages; total initial page weight ≤ 1 MB on home/listing pages **[budgets are engine
  proposals; tune after measuring]**.
- MUST use facades for chat, video, 3D tours, interactive maps and review widgets.
- MUST NOT embed IDX search via iframe on primary pages without a facade and a native, crawlable
  summary of featured listings; prefer vendor options that render listing pages on the agent's domain.
- MUST include `web-vitals` field measurement hook (optional analytics endpoint) so real p75 data can be
  checked post-launch.
- SHOULD preconnect only to origins used in the first second; SHOULD defer all analytics.

### Open questions

- What IDX/RESO integration path is realistic for a solo agent's budget, and does it allow static
  generation of listing pages (rebuild on feed change) vs. runtime rendering? (Market report + roadmap.)

---

## 11. Front-end stack recommendation

### Findings

| Criterion | **Astro** | Next.js | HTML + Tailwind | Eleventy | React + Vite SPA |
|---|---|---|---|---|---|
| Default output | Static HTML, zero JS unless an island opts in | React app; static export or SSR; ships React runtime | Static HTML | Static HTML | Client-rendered JS bundle |
| CWV in the field | Best of the frameworks measured (48% mobile pass) | 29–31% | Excellent if disciplined | Excellent (not in the dataset) | Typically weakest for content **[unverified]** |
| SEO / AI crawlers | Full HTML | Full HTML if SSG/SSR used correctly | Full HTML | Full HTML | Poor unless prerendered; AI crawlers don't run JS |
| Ease for an AI agent | High: components + Markdown/MDX + typed content collections; small API | Medium: App Router concepts (server/client components, caching) add failure modes | High for 1–5 pages, poor reuse at scale (copy-paste) | Medium: flexible templating, many choices | High (well known), but SEO fixes add complexity |
| Images | Built-in Sharp pipeline, AVIF/WebP, responsive | `next/image` (best with Vercel/runtime) | Manual tooling | Plugin (eleventy-img) | Manual |
| Hosting cost | Free static hosting (Cloudflare, Netlify, GitHub Pages) | Static export anywhere; SSR features favor Vercel | Free | Free | Free static |
| Client editability | Git CMS (Keystatic first-class, Decap, Tina) or engine-mediated edits | Headless CMS | Hard | Git CMS | Lovable-style editing if built there |
| Ecosystem risk | The Astro Technology Company joined Cloudflare on 2026-01-16; Astro "stays open-source and MIT-licensed" and keeps "a wide set of deployment targets, not just Cloudflare" ([astro.build](https://astro.build/blog/joining-cloudflare/)) | Vercel-led | None | Eleventy joined Font Awesome (Sept 2024); a rename to "Build Awesome" was announced Mar 2026 then the related campaign paused ([11ty](https://www.11ty.dev/blog/build-awesome/), [report](https://disassociated.com/font-awesome-cans-eleventy-renaming/)) | n/a |

Notes:
- **Lovable's stack changed.** New Lovable projects moved (May 13, 2026) from Vite + React Router to
  TanStack Start with per-route SSR/SSG/CSR on Cloudflare Workers, SSR on by default; older projects get
  prerendering for crawlers ([Lovable blog, June 2026](https://lovable.dev/blog/building-apps-using-tanstack-start)).
  So "Lovable = client-rendered SPA" is outdated for new projects, but it still ships a React runtime
  and is tied to Lovable's platform and credits.
- **Vercel Hobby is non-commercial**: "You shall only use the Services under a Hobby plan for your
  personal or non-commercial use" ([Vercel terms §4](https://vercel.com/terms)). Client business sites
  on Vercel need Pro ($20/user/month per [Vercel docs](https://vercel.com/docs/plans/hobby)).
  Cloudflare Pages free tier: 500 builds/month, 20,000 files/site, 25 MiB/asset, 100 custom domains per
  project; no bandwidth limit listed ([Cloudflare](https://developers.cloudflare.com/pages/platform/limits));
  confirm commercial-use terms **[unverified]**.
- **Git-based CMS for client edits**: Decap (MIT, free, oldest, slower development, needs OAuth/Git
  Gateway setup), TinaCMS (visual editing, TinaCloud free for 2 users then paid), Keystatic (MIT, first-class
  Astro integration, pre-1.0, GitHub accounts or Keystatic Cloud) ([comparison](https://gautamkhorana.com/blog/decap-vs-tinacms-vs-keystatic/)
  — secondary, dated mid-2026).
- **Tailwind** is fast for agents but its defaults *are* the slop vocabulary (indigo, slate,
  `rounded-2xl`, `shadow-lg`). Plain CSS with cascade layers + custom-property tokens keeps every value
  traceable to the direction brief and is easy to lint. If Tailwind is used, the default theme must be
  fully replaced with the site's tokens (v4 `@theme`) and default palette classes banned.

**Recommendation: Astro (static output) + plain CSS design tokens + minimal islands.**
Reasons: (1) static HTML by default fits brochure + listing sites and AI-crawler visibility; (2) best
measured CWV among frameworks and zero-JS default makes budgets easy to hold; (3) components + typed
content collections (Zod schemas) let the engine validate content — e.g., require `source` on
testimonials, `alt` on photos — at build time; (4) built-in image pipeline handles AVIF/WebP/`srcset`;
(5) free static hosting on commercial-friendly platforms; (6) agent-friendly: small surface area, HTML-
first `.astro` files are close to plain HTML; (7) islands allow Preact/vanilla for the few interactive
widgets. Use vanilla JS or Preact islands rather than React to keep bundles small **[proposal]**.
Hosting default: Cloudflare Pages / Workers static assets or Netlify; client editing: engine-mediated
edits first, Keystatic or Decap as an optional add-on.

### Engine requirements

- MUST standardize on Astro with `output: 'static'` for generated sites (pin major version), plain CSS
  with `@layer` (reset, tokens, base, layout, components, utilities) and custom-property tokens.
- MUST NOT use Tailwind default palette/radius/shadow classes; if Tailwind is ever allowed, the theme is
  generated from the site's tokens only.
- MUST model content as typed collections (site, agent, listings, neighborhoods, testimonials, posts)
  with schemas that enforce sources, alt text and required compliance fields.
- MUST deploy to a host whose terms allow commercial use on the chosen plan.
- SHOULD provide an optional Git-CMS config (Keystatic or Decap) generated from the same schemas.
- MAY support a "Lovable export" path later if the operator wants visual editing there (decision for the
  roadmap).

### Open questions

- Watch whether Astro's newest features become Cloudflare-specific (static output is unaffected today).
- For live IDX search, does any part need SSR/edge functions (e.g., vendor API proxy), or can it be an
  island calling the vendor's API client-side?

---

## 12. Craft review: critiquing a design

### Findings

- Useful lenses: Nielsen's 10 usability heuristics **[standard reference; not fetched]**; NN/g's
  credibility factors ([NN/g](https://www.nngroup.com/articles/trustworthy-design/)); Refactoring UI's
  hierarchy/spacing/color rules; Practical Typography rules; the slop catalogs above; Impeccable's
  holistic "AI slop test": would someone immediately assume AI made this?
  ([anti-patterns](https://www.mintlify.com/pbakaus/impeccable/concepts/anti-patterns)).
- Style Tiles' point that clients mix-and-match full comps ("Frankencomp") suggests reviewers should
  judge coherence against the brief, not personal taste ([ALA](https://alistapart.com/article/style-tiles-and-how-they-work)).
- AI reviewers need concrete anchors and evidence requirements or they drift to generic praise
  **[engine design assumption]**: require a screenshot region/selector and a quoted value for each
  finding; separate deterministic gates (pass/fail) from judgment scores (1–5).

**Review protocol (proposal).**
1. Run deterministic gates first (slop checker, axe, Lighthouse budgets, links, images, fonts). Any
   blocking failure → no rubric scoring until fixed.
2. Capture full-page screenshots at 390, 768 and 1440px for each template page, plus focus-state and
   reduced-motion captures of key components.
3. Reviewer reads the direction brief, then scores each rubric criterion 1–5 with: evidence (what,
   where), the anchor matched, and a concrete fix for any score ≤ 3.
4. Pass bar: no criterion < 3; mean ≥ 4.0; "Distinctiveness" and "Content specificity" ≥ 4.
5. Calibrate: keep a small set of reference sites (good and sloppy) with agreed scores; reviewers must
   reproduce those scores within ±1 before grading.

### Engine requirements

- MUST ship the rubric (appendix c) as machine-readable data (criteria, anchors, weights) plus a
  reviewer skill that outputs JSON (score, evidence, fix) per criterion.
- MUST run gates before rubric review and record both in the phase review report.
- MUST require evidence for every score; scores without evidence are invalid.
- SHOULD maintain a calibration set and check reviewer agreement.
- MAY add pairwise comparison ("which of these two hero sections is more specific to this client?") to
  reduce scale drift.

### Open questions

- Should the rubric be weighted by page type (listing pages weight usability; home weights brand)?

---

## Appendix (a): Consolidated requirements checklist

**Direction and content**
- [ ] MUST: written, approved direction brief (attributes, audience/job, art direction, signature move,
  tokens, imagery plan, "not this" list) before page code.
- [ ] MUST: tokens per direction (type, color roles in OKLCH + sRGB, spacing, radius, shadow, motion).
- [ ] MUST: no placeholder content; every testimonial/rating/statistic carries a source.
- [ ] MUST: copy linter (clichés, buzzwords, unsourced superlatives/numbers).
- [ ] SHOULD: 2–3 style-tile options before the full build; brokerage constraints input.

**Slop checker**
- [ ] MUST: deterministic checker over built HTML/CSS with IDs, severities, evidence; non-zero exit on
  blocking tells; justified suppressions only.
- [ ] MUST: block Claude-signature palette and "tasteful free font" set unless justified.
- [ ] SHOULD: AI/vision rubric pass for judgment tells.

**Typography**
- [ ] MUST: fluid `clamp()` scale in rem, max/min ≤ 2.5; body ≥ 16px; measure ≤ ~65ch; line-height
  1.5–1.6.
- [ ] MUST: ≤ 2 families, ≤ 4 WOFF2 files, self-hosted, subset, ≤ 2 preloads, metric-matched fallback.
- [ ] MUST: tabular lining numerals for prices/specs; no mid-value wrapping; 1.4.12 text-spacing test.

**Color**
- [ ] MUST: role tokens only; computed AA contrast for all role pairs and rendered text; 3:1 for UI
  boundaries and focus; field borders use muted token.
- [ ] MUST: scrim/panel for text over images; no gradient text or decorative multi-hue gradients.

**Layout**
- [ ] MUST: spacing scale tokens; no arbitrary spacing; intrinsic layout primitives.
- [ ] MUST: rhythm variation check; equal-card-grid flag; mobile-first testing at 320–1440px.
- [ ] MUST: 24×24 targets (44px for primary touch actions SHOULD); `scroll-padding` for sticky bars.

**Real estate patterns**
- [ ] MUST: component set (listing card/detail, search list+map, neighborhood, about, valuation,
  contact/showing, sold list, sourced testimonials, compliant footer slots).
- [ ] MUST: price/status/key facts right after first photo on mobile; accessible swipe gallery with
  count and thumbnails; no auto-advance.
- [ ] MUST: forms ≤ 5 required fields (contact ≤ 3), visible labels, autocomplete, inline errors,
  success state; filter state in URL; list/map state preserved; static-map-first.
- [ ] SHOULD: mobile sticky action bar; progressive valuation funnel.

**Imagery**
- [ ] MUST: AVIF/WebP/JPEG responsive sets with `sizes`, dimensions, one high-priority LCP image, lazy
  below fold; consistent card ratio with focal points.
- [ ] MUST: alt text on every content image with quality checks; no stock clichés; no AI imagery shown
  as real.

**Motion**
- [ ] MUST: reduced-motion wrapping; no autoplay carousels/count-ups; transform/opacity only; no
  bounce easing; full interaction states.

**Accessibility**
- [ ] MUST: WCAG 2.2 AA; axe (Playwright) zero serious/critical; keyboard scripts for widgets; reflow,
  zoom, text-spacing checks; native elements first; rubric pass for non-automatable items.

**Performance**
- [ ] MUST: static HTML, zero JS by default; Lighthouse CI budgets; facades for third parties; no
  iframe IDX on primary pages without facade + crawlable listing summary; field CWV hook.

**Stack and ops**
- [ ] MUST: Astro static + plain CSS tokens with `@layer`; typed content collections with validation;
  commercial-use-permitted hosting.
- [ ] SHOULD: optional Git-CMS config generated from schemas.

**Review**
- [ ] MUST: gates then rubric; screenshots at 390/768/1440; evidence-backed JSON scores; pass bar (no
  criterion < 3, mean ≥ 4, distinctiveness and specificity ≥ 4).
- [ ] SHOULD: calibration set and agreement checks.

---

## Appendix (b): Draft "slop tells" table

Detection: **A** = automated (regex over source/CSS, computed-style or DOM check on built pages);
**R** = rubric (human or AI vision review). Severity proposal: P0 blocks build, P1 blocks unless
justified, P2 warns.

| ID | Tell | Why it reads as generic | Detection | Craft alternative |
|---|---|---|---|---|
| C1 (P0) | Purple/indigo→blue gradient backgrounds | The most common AI/Tailwind-demo default; signals "no decision made" | A: CSS `linear/radial-gradient` with ≥2 stops whose hues fall in ~250–310° (OKLCH) on large elements | Solid ground from the direction palette; photography carries color |
| C2 (P0) | Gradient text | Pure decoration, hurts legibility and contrast checks | A: `background-clip:text` + transparent `color`/`-webkit-text-fill-color` | Solid ink; emphasis by size/weight |
| C3 (P1) | Default framework palette (Tailwind indigo/slate/zinc, shadcn defaults) | Recognizable as untouched defaults | A: class names `bg-indigo-*` etc.; computed colors matching default palette values within ΔE | Role tokens from the brief |
| C4 (P1) | Claude-signature cream + terracotta | Second-wave default; reads as the tool's own UI | A: paper within ΔE of `#F4F1EA` and accent within ΔE of `#D97757` | Paper and accent derived from the market (e.g., stone + navy; parchment + forest) |
| C5 (P1) | Near-black + single neon/acid accent | Second-wave "dark signal" default | A: page bg L < 20% and accent chroma > 0.18; R confirms | Light foundation or deep tonal ground with a muted accent |
| C6 (P2) | Decorative orbs, blobs, bokeh, faint grid backdrop | Filler texture with no meaning | A: large blurred `radial-gradient`/`filter:blur` elements with no content; repeating-line backgrounds | Real photography, local maps, type-led composition |
| C7 (P0) | Text contrast below AA | Common in muted gray copy and text on photos | A: axe `color-contrast`; token pair checker | Muted token ≥ 4.5:1; scrim panels on images |
| C8 (P2) | Achromatic gray text on a colored background | Muddy, low-craft look | A: text chroma ≈ 0 over bg chroma > 0.03 | Tint text toward the background hue or use on-color token |
| T1 (P1) | Single overused family (Inter/Roboto/Arial/Open Sans/system) for everything | Default, no voice | A: loaded/computed `font-family` set has one family on the list | Direction's display + text pair |
| T2 (P1) | "Tasteful free font" set as defaults (Fraunces, Instrument Serif, Space Grotesk, Geist) | Second-wave AI default | A: family name match; R decides if brief justifies | Pairings in section 2 chosen for the market |
| T3 (P1) | Declared font never loaded / faux bold-italic | Sloppy fallback rendering | A: compare `font-family` declarations vs network/`document.fonts`; `font-synthesis` | Load what you declare; `font-synthesis:none` |
| T4 (P2) | Monospace as "tech" shorthand on non-code text | Borrowed SaaS aesthetic | A: monospace on non-`code/pre/kbd` elements | Tabular numerals in the text face |
| T5 (P2) | Tracked all-caps eyebrow over every heading | Template chrome repeated regardless of content | A: count of uppercase+letter-spaced small labels preceding headings ≥ 3 per page | Use eyebrows only where they add info (e.g., listing status) |
| T6 (P2) | One accented (italic/colored) word in each headline | Second-wave mannerism | A: `<em>/<span>` with different color/style inside `h1/h2` on ≥ 2 headings | Let the sentence carry emphasis; vary scale instead |
| T7 (P1) | Fluid type ratio > 2.5 or body < 16px | Fails zoom (1.4.4) / readability | A: parse `clamp()` values; computed font-size at 390px | Token scale with checked ratios |
| T8 (P2) | Over-long or over-short measure | Hard to read | A: computed text container width / average char width > 85ch or < 35ch | `max-inline-size: 65ch` |
| L1 (P1) | Pill badge + centered hero + subhead + two buttons | The canonical AI hero | A: DOM pattern in first section (small rounded badge, centered h1, 2 adjacent buttons); R confirms | Left-aligned or asymmetric hero led by the client's best photo and a specific claim |
| L2 (P1) | Three/four equal cards with icon + heading + text | Canonical feature grid | A: ≥3 sibling elements with identical child structure (svg/icon, heading, p) and equal widths | Dominant + secondary split, list, table, or map-led section |
| L3 (P2) | Stock section order (hero, logos, features, stats, testimonials, CTA, 4-col footer) | Template skeleton | R (A can hint by section fingerprints) | Order sections by the site's job (verify → listings → proof → contact) |
| L4 (P2) | Uniform section padding and structure | Monotony; no rhythm | A: ≥ 80% top-level sections with identical vertical padding and same layout primitive | Varied rhythm from the spacing scale |
| L5 (P2) | Centered everything | Weak hierarchy, hard scanning | A: share of text blocks with `text-align:center` > 40%; R | Left-aligned text; centered only for moments |
| L6 (P2) | Big-number hero metrics ("500+ families") | Unsourced vanity stat layout | A: large numerals + small labels in hero; R checks sourcing | Specific, sourced proof (recent sales with dates) |
| K1 (P1) | `rounded-2xl` + soft shadow on everything; identical radius everywhere | SaaS card kit | A: same `border-radius` on > 80% of boxed elements and `box-shadow` ≈ `0 4px 6px rgba(0,0,0,.1)` | Radius/elevation by role (often zero shadow); rules and space instead of boxes |
| K2 (P1) | Cards nested in cards | Visual noise, no hierarchy | A: bordered/shadowed box inside another at any depth | Flatten; use spacing and dividers |
| K3 (P2) | Glassmorphism without purpose | Trend decoration; contrast risk | A: `backdrop-filter: blur` on more than one component type | Opaque surfaces |
| K4 (P2) | Side-tab borders (thick one-sided border on rounded card) | Lazy accent | A: `border-left` ≥ 3px colored + `border-radius` > 0 | Accent through type or a real status label |
| K5 (P2) | Icon in a rounded tinted square above each heading; checkmarks in tinted circles | Icon-kit filler | A: repeated `svg` inside rounded bg box preceding headings ≥ 3× | Remove icons or use meaningful, labeled pictograms sparingly |
| K6 (P2) | Default icon set by reflex (Lucide), sparkle icons, emoji as icons | Generic, often meaningless | A: lucide class/attribute markers; emoji code points in headings/buttons | Fewer icons; custom or direction-appropriate set; text labels |
| K7 (P1) | Every button primary; arrow on every CTA | No action hierarchy | A: count of primary-styled buttons per viewport > 1; `→` in > 50% of links/buttons | One primary per view; specific verbs |
| K8 (P0) | Missing focus styles | Inaccessible; sign of unreviewed UI | A: `outline:none` without `:focus-visible` replacement; axe | Visible 3:1 focus ring with offset |
| M1 (P1) | Fade/slide-up on every section | Same motion everywhere | A: same animation/transition class on ≥ 3 sections; IntersectionObserver reveal scripts | One orchestrated moment; animate on interaction |
| M2 (P1) | Bounce/elastic easing; count-up numbers; typing headlines | Gimmick motion | A: `cubic-bezier` y outside 0–1; count-up/typewriter script patterns | Standard easing, static numbers |
| M3 (P0) | Motion ignores `prefers-reduced-motion` | Accessibility failure | A: animations/transitions present without a reduced-motion rule | Wrap in `no-preference` media query |
| M4 (P1) | Auto-rotating hero slider / auto-scrolling logos | Users miss content; 2.2.2 risk; perf cost | A: carousel scripts with autoplay; CSS infinite marquee | Single strong hero image; static grid of logos (if any) |
| M5 (P2) | Animating layout properties | Jank, CLS | A: `transition`/`@keyframes` on width/height/margin/padding/top/left | transform/opacity |
| X1 (P1) | Buzzword/cliché copy ("dream home", "unlock", "elevate", "seamless", "where luxury meets…") | Says nothing specific | A: phrase blocklist (case-insensitive, stemmed) | Concrete claims: neighborhoods, numbers, process, voice of the agent |
| X2 (P1) | Generic CTAs ("Get Started", "Learn More", "Submit") | Doesn't say what happens | A: exact-match list on buttons/links | "Schedule a showing", "Get my home's value", "Text Dana" |
| X3 (P0) | Unsourced superlatives/stats ("#1", "Top 1%", "500+ happy families") | Fake-feeling, potentially misleading | A: regex for #1/top N%/N+ patterns without adjacent source attribute in data | Sourced, dated facts ("42 homes sold in Ballard since 2019, per NWMLS" — source required) |
| X4 (P0) | Fake/placeholder testimonials, avatars, five-star rows without source | Distrust; possibly deceptive | A: placeholder-avatar hosts; testimonial records missing `source`; star components without link | Real reviews quoted with name and linked source |
| X5 (P2) | "Not X. Y." aphorisms and repetitive headline/intro restatement | AI cadence | A: regex for `Not \w+\. \w+\.` ≥ 2 per site; R for repetition | Plain specific statements |
| X6 (P0) | Lorem/placeholder data ("123 Main St", `$X,XXX`, example.com, TODO) | Unfinished | A: regex blocklist on built HTML | Real content or omit the section |
| I1 (P1) | Stock clichés (handshake, keys in palm, SOLD-sign couple, laptop office, generic skyline) | Ignored by users; interchangeable | R (vision); A: known stock CDN hosts | Agent's own and commissioned local photography |
| I2 (P1) | Inconsistent image ratios/cropping in card grids | Messy, unprofessional | A: computed aspect ratios of sibling card images differ | Fixed `aspect-ratio` + focal points |
| I3 (P0) | Missing or junk alt text | Inaccessible; low care | A: missing alt; alt = filename/"image"/"photo" | Descriptive, factual alts from data |
| I4 (P0) | AI-generated images presented as real property/people | Misrepresentation | R + provenance field required in content data | Real photos; label virtual staging per legal guidance |
| R1 (P1) | Big centered search box that does nothing / leads to unstyled iframe | Bait; broken promise | A: search form without action/handler or pointing to iframe page; R | Real search (vendor-integrated) or a curated listings section |
| R2 (P1) | "Buy / Sell / Rent" three-icon cards | Real estate template cliché | A: L2 + keyword match | Paths written for this agent's actual clients (e.g., "Selling a house you've owned 20+ years") |
| R3 (P2) | Chat widget popping up on load | Intrusive, slows INP/LCP | A: third-party chat scripts loaded before interaction | Click-to-load facade; visible phone/text |
| R4 (P2) | Neighborhood page with interchangeable adjectives and no named places/data | Thin content, no local proof | A: low count of proper nouns/numbers per 100 words; R | Named places, sourced data with dates, agent's notes |

---

## Appendix (c): Draft design-review rubric

Scale: **1** = fails / generic, **3** = competent but unremarkable, **5** = what a skilled designer
would ship for this client. Every score needs evidence (screenshot region or selector + observed value)
and, for ≤ 3, a concrete fix. Pass bar: no criterion < 3, mean ≥ 4.0, criteria 1 and 2 ≥ 4.

| # | Criterion (weight) | 1 | 3 | 5 |
|---|---|---|---|---|
| 1 | **Distinctiveness / non-slop** (high) | Multiple first- or second-wave tells; could be any agent anywhere | Few tells; coherent but could belong to another agent in the same town | No tells unexplained; a clear signature move; recognizably this client |
| 2 | **Content specificity & honesty** (high) | Clichés, placeholders, unsourced claims or fake reviews | Mostly specific; some generic sections or weakly sourced stats | Named places, real numbers with sources and dates, agent's voice; every claim checkable |
| 3 | **Fit to direction brief** (high) | Choices contradict the brief or no brief | Tokens followed, but some components ignore the direction | Every type/color/space/image choice traceable to brief attributes |
| 4 | **Visual hierarchy** (high) | Everything same weight; multiple competing primaries; eye has no path | Clear h1 and primary action; secondary info not de-emphasized | Immediate read order on each page; one primary action per view; de-emphasis deliberate |
| 5 | **Typography** (medium) | Default font everywhere, poor measure/leading, faux styles, tiny text | Sound pairing and scale; minor issues (widows, inconsistent sizes) | Expressive, legible pairing; consistent scale; tabular figures; refined details (quotes, dashes, balance) |
| 6 | **Color & contrast** (medium) | Off-palette colors, contrast failures, decorative gradients | AA met; palette coherent but bland or accent overused | Restrained, intentional palette; accent used for action/meaning; AA everywhere incl. images and focus |
| 7 | **Layout, spacing & rhythm** (medium) | Uniform or arbitrary spacing, equal-card grids, cramped mobile | Consistent scale; little variation; some awkward breakpoints | Varied, purposeful rhythm; asymmetric where helpful; strong at 390 and 1440 alike |
| 8 | **Imagery** (high) | Stock clichés, inconsistent crops, low-res or AI images as real | Real photos but uneven quality/crops; some filler | Real, well-art-directed photography; consistent ratios and grading; images carry the story |
| 9 | **Real estate task support** (high) | Key facts buried, hard to contact, broken search/gallery | Core tasks work; friction in forms, gallery or map | Facts after first photo, effortless contact, great gallery, honest valuation flow, state-preserving search |
| 10 | **Trust & credibility** (high) | No license/brokerage info, fake proof, contact hidden | Contact visible; some proof; reviews not linked | Real person and track record, linked external reviews, consistent contact/help placement, current content |
| 11 | **Mobile experience** (high) | Desktop squeezed down; tiny targets; obscured focus/content | Works on mobile; some cramped areas or excess scrolling to key info | Designed mobile-first; thumb-friendly actions; sticky bar done right; fast |
| 12 | **Interaction & motion** (low) | Gimmick motion, missing states, ignores reduced motion | States present; motion generic but harmless | Few, meaningful transitions; complete states; reduced-motion respected |
| 13 | **Accessibility (beyond automated)** (high) | Keyboard traps, unlabeled controls, junk alt, vague links | Automated clean; some manual issues (alt quality, link text) | Keyboard-complete widgets, descriptive alts and links, helpful error messages |
| 14 | **Performance perception** (medium) | Visible layout shifts, slow hero, janky widgets | Meets budgets; some late-loading content | Instant-feeling; stable layout; third parties deferred |
| 15 | **Polish & consistency** (medium) | Typos, broken links, mismatched components | Minor inconsistencies across pages | Consistent components, copy and details across all pages; no errors |

---

## Sources consulted (primary unless noted)

- AI-slop catalogs: [avoid-ai-design](https://github.com/funboy322/avoid-ai-design);
  [925studios](https://www.925studios.co/blog/ai-slop-web-design-guide);
  [prg.sh](https://prg.sh/ramblings/Why-Your-AI-Keeps-Building-the-Same-Purple-Gradient-Website);
  [Rottoways](https://rottoways.com/blog/ai-generated-website-looks-generic);
  [Capital and Compute](https://capitalandcompute.net/blog/fix-ai-slop-design/);
  [Impeccable anti-patterns (mirror)](https://www.mintlify.com/pbakaus/impeccable/concepts/anti-patterns);
  [botmonster on Impeccable rules](https://botmonster.com/web-dev/impeccable-design-detector-rules-59-ai-design-tells/) (secondary).
- Direction/process: [Style Tiles, A List Apart](https://alistapart.com/article/style-tiles-and-how-they-work);
  [Refactoring UI notes](https://rjseymour66.github.io/webdev/refactoring-ui/) (secondary);
  [Every Layout](https://every-layout.dev/layouts).
- Typography: [Practical Typography](https://practicaltypography.com/summary-of-key-rules.html);
  [web.dev fonts](https://web.dev/articles/font-best-practices);
  [Smashing fluid type a11y](https://smashingmagazine.com/2023/11/addressing-accessibility-concerns-fluid-type);
  [Utopia](https://utopia.fyi/blog/clamp/); npm registry `@fontsource/*` license fields.
- Color: [Evil Martians OKLCH](https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl);
  [Tailwind colors](https://tailwindcss.com/docs/color); WCAG Understanding pages.
- Real estate UX: [NAR 2025 Profile (PDF copy)](https://www.rirealtors.org/clientuploads/documents/NAR/Homebuyers_and_sellers_trend_2025.pdf);
  [MeasuringU 2022](https://measuringu.com/real-estate-benchmark-2022/);
  [Baymard split view](https://baymard.com/blog/accommodations-split-view);
  [Baymard thumbnails](https://baymard.com/blog/always-use-thumbnails-additional-images);
  [Baymard form fields](https://baymard.com/blog/checkout-flow-average-form-fields);
  [NN/g placeholders](https://www.nngroup.com/articles/form-design-placeholders/);
  [NN/g trust](https://www.nngroup.com/articles/trustworthy-design/);
  [NN/g photos](https://www.nngroup.com/articles/photos-as-web-content/);
  [NN/g sticky headers](https://www.nngroup.com/articles/sticky-headers/);
  [NN/g carousels](https://www.nngroup.com/articles/designing-effective-carousels/);
  [Zuko](https://www.zuko.io/blog/single-page-or-multi-step-form) (vendor).
- Images/motion/a11y/perf: [web.dev images](https://web.dev/learn/performance/image-performance);
  [Chrome image priority](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/optimize-image-priority);
  [web.dev motion](https://web.dev/learn/accessibility/motion?hl=en);
  [WCAG 2.2 new](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/);
  [WAI carousels](https://w3.org/WAI/tutorials/carousels/animations/);
  [Vision Australia maps](https://www.visionaustralia.org/services/digital-access/blog/embedded-youtube-and-google-maps);
  [Deque 57%](https://www.deque.com/blog/automated-testing-study-identifies-57-percent-of-digital-accessibility-issues) (vendor);
  [CWV thresholds](https://web.dev/articles/defining-core-web-vitals-thresholds);
  [PageSpeed Matters CWV by framework](https://www.pagespeedmatters.com/resources/data-studies/core-web-vitals-next-nuxt-astro) (secondary);
  [Vercel AI crawlers](https://vercel.com/blog/the-rise-of-the-ai-crawler?ref=t01.li);
  [Placester IDX](https://placester.com/real-estate-marketing-academy/idx-explained-rets-vs-ftp-vs-iframe/).
- Stack/hosting: [Lovable TanStack Start](https://lovable.dev/blog/building-apps-using-tanstack-start);
  [Vercel terms](https://vercel.com/terms); [Vercel Hobby](https://vercel.com/docs/plans/hobby);
  [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits);
  [Git CMS comparison](https://gautamkhorana.com/blog/decap-vs-tinacms-vs-keystatic/) (secondary);
  [11ty Build Awesome](https://www.11ty.dev/blog/build-awesome/);
  [buildmvpfast on Astro/Cloudflare](https://www.buildmvpfast.com/blog/nextjs-vs-astro-vs-remix-framework-comparison-2026-cloudflare) (secondary).
