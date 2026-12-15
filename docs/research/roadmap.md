> Copied from the project's process folder on 2026-12-15; the process copy is authoritative.
# Roadmap: real estate website creation engine

Prepared 2026-12-15 by the roadmap agent.

**Inputs:**
- process/research/niche.md (cited as N-IDs below)
- process/research/design.md (cited as D-IDs below)
- PROCESS.md and process/AGENT-RULES.md

**Engine working copy:** /home/user/website-engine (git, currently empty).

**Form of the engine (decided by the orchestrator):** a Claude Code plugin repo containing:
- skills
- knowledge
- data
- an Astro starter template with a real estate component library and several art directions
- the `re-engine` Node CLI of checkers
- tests, and fictional demo sites used as end-to-end tests

Nothing here is legal advice. Every compliance output the engine produces is a checklist for the client's broker of record (and attorney where needed) to confirm.

---

## 0. Conventions used in this roadmap

**Requirement IDs.** N01–N61 are MUST items from the niche report and D01–D58 are MUST items from the design report. Section 3 lists them with the heading each comes from.

**Finding severities** (what the CLI reports):
- `blocker`: fails `check`, exit 1.
- `confirm`: fails `check` until the operator records an acknowledgment (who, date, note) in the site's `compliance.acknowledged`.
- `warn`: reported only.
- `info`: reported only.
- Design report severities map as follows: P0 becomes blocker; P1 becomes blocker unless suppressed with a justification; P2 becomes warn.

**Legal-data confidence policy** (enforced by tests from Phase 2 on):
- `confidence: primary`: the rule was read on a primary source ([P] in the niche report). Only these rules may have severity `blocker`.
- `confidence: secondary`: [S] in the report. The highest allowed severity is `confirm`.
- `confidence: unverified`: [UNVERIFIED] in the report. Severity is `info` only, and the rule is always listed in the report's "Rules to confirm" section. These rules are never encoded as hard rules.
- Compliance findings cannot be suppressed. Only `confirm` findings can be acknowledged.

**Exit codes for `re-engine`:**
- 0: no blockers and no unacknowledged confirms.
- 1: blockers or unacknowledged confirms.
- 2: usage, config or runtime error, including a missing browser runtime when browser checks were requested.

**Every phase ends with:**
- *(Amended 2026-12-15, decision D-009 in `plan/DECISIONS-LOG.md`.)* From Phase 2 on, the review and merge process is the one in the run spec (`process/SPEC-duet-prompt.md`): a ✅ verdict (or a light-review pass) on the phase PR, then the PR merged into `main`. Phase 1 ended with judgment `VERDICT: CLEAN` under the earlier PROCESS.md loop.
- a PROGRESS.md entry
- the `engine/` snapshot and `engine.bundle` synced as README.md describes
- every dependency added listed in `DEPENDENCIES.md`

**No network in tests.** The test suite makes no outbound network calls. Browser checks block every non-local request and report it as a finding.

**Fixture data is fictional.** It uses:
- made-up names
- phone numbers 555-0100 to 555-0199
- `.test` domains (RFC 2606)
- the marker `fixture: true`

A dedicated rule (FIXTURE-CONTENT) makes `check --release` fail on any fixture content, so demo data can never pass a release check.

---

## 1. Architecture

### 1.1 Repo layout (target at end of Phase 7)

```
website-engine/
  .claude-plugin/plugin.json        plugin manifest
  .mcp.json                         declares the engine's MCP server for the plugin (section 1.8)
  skills/<skill-name>/SKILL.md      Agent Skills (+ references/ for skill-only files)
  knowledge/                        distilled reference docs (Markdown + provenance frontmatter)
    compliance/  design/  real-estate/  ops/
  data/
    compliance/                     federal.yaml, states/<ST>.yaml, mls/*.yaml,
                                    fair-housing-terms.yaml, realtor-marks.yaml, nar-code.yaml,
                                    consent.yaml, reg-z-triggers.yaml
    quality/                        slop-tells.yaml, copy-cliches.yaml, generic-ctas.yaml,
                                    placeholders.yaml, budgets.yaml, rubric.yaml, overlay-vendors.yaml
    schema/                         JSON Schemas for every data file + knowledge frontmatter
  packages/
    schema/                         content, intake, brief, suppression schemas (shared by CLI + template)
    cli/                            re-engine (bin), checks/, browser/, reporters/
    mcp/                            MCP server (stdio): callable tools over the same functions as the CLI (section 1.8)
    lead-handler/                   portable Fetch-API form handler + CRM adapters
  template/                         Astro starter (static output) + component library + directions
  examples/
    demo-site/                      fictional TX solo agent (end-to-end test)
    demo-team-ca/                   fictional CA team (end-to-end test)
  test/
    fixtures/                       clients/, html/, data/, reviews/, calibration/
    e2e/
  evals/                            optional `claude plugin eval` cases (not gating)
  docs/                             architecture.md, workflow.md, contracts/, decisions/ (ADRs)
  DEPENDENCIES.md  CHANGELOG.md  README.md  package.json (npm workspaces)
```

Client sites are not stored in the engine repo. `re-engine new` writes each one to its own directory, for example `/home/user/sites/<slug>`. Each is a client-owned git repo that builds on its own (N59).

### 1.2 Plugin manifest shape

`.claude-plugin/plugin.json`, minimal:

```json
{
  "name": "website-engine",
  "version": "0.1.0",
  "description": "Skills, knowledge, rule data, an Astro template and checkers for building non-generic, compliance-aware websites for small real estate businesses.",
  "author": { "name": "Ricky" }
}
```

- Skills are discovered from `skills/<name>/SKILL.md`.
- Frontmatter holds `name` (lowercase, hyphens, matches the folder name) and `description` (what the skill does and when to use it).
- Optional fields (`homepage`, `license`, `keywords`) are decided in Phase 1.
- The schema is checked with the installed CLI: `claude plugin validate .` (available in Claude Code 2.1.347 on this machine). Phase 1 must confirm the field set against that validator rather than against memory.
- Skill names use the `re-` prefix so they stay unique when exported as plain Agent Skills, which have no plugin namespace.

### 1.3 How the parts connect

```
intake.yaml ──(packages/schema)──> re-engine intake validate ──> data/compliance (team names, state support)
brief.yaml  ──(packages/schema)──> re-engine brief validate
            │
re-engine new <site> ── copies template/ + vendors packages/schema + snapshot of data/compliance
            │                                   (version-stamped) into the site
            ▼
site content files (YAML/Markdown) ──> Astro content collections (schemas from packages/schema)
            │                          components read compliance snapshot (required links, labels, sizes)
            ▼
npm run build ──> dist/ (static HTML/CSS, minimal islands)
            │
re-engine check dist --site <site> ──> checks: compliance (data/compliance) + quality (data/quality)
            │                          + browser harness (axe, computed styles, first screen)
            ▼                          ──> report.md, report.json, broker-checklist.md
re-engine screenshots ──> reviewer agent (skill re-qa-review + data/quality/rubric.yaml)
            ──> review.json ──> re-engine review validate (pass bar)
```

- **Skills** say which command to run at each step. They link to `knowledge/` for the reasons behind each rule and to `data/` for the rules themselves.
- **Knowledge files** are prose that explains a rule or practice and cites its sources.
- **Data files** are the machine rules that the template and CLI both read. The same rule ID appears in the data, the finding and the knowledge text.
- **Compliance markup contract** (`docs/contracts/compliance-markup.md`, written in Phase 2 and implemented in Phase 4):
  - marks contact points (`data-re-contact`), the identity line, the required links and the IDX blocks
  - lets checks locate what they verify without guessing
  - checks fall back to heuristics (tel:/mailto: links, forms) when the markup is absent

### 1.4 Content model (packages/schema; Phase 1)

| Collection | Required fields |
|---|---|
| site | segment (7-value enum, N01); identity (brokerage licensed name, assumed names, team name, license state(s)); per-person license type and numbers; is_realtor_member; MLS name(s); listing_mode; texting leads (yes/no); CCPA declaration; NAP; brokerage constraints; analytics settings (pixels not allowed in v1) |
| people | headshot with rights and credit (N11, N58); license fields; bio material |
| listings | status, status_date, client_role, seller_authorization, photo_rights, source (N22, N23); images with alt, rights, altered, original_url, focal point, provenance (N48, D35–D37) |
| claims/stats | value, source, as_of, url (N08, D03) |
| reviews | verbatim text, reviewer display name, platform, date, link (N10) |
| neighborhoods | client notes, owned or licensed photo, sourced dated facts, school links to official sources only (N13, N27) |
| market reports and posts | date, source (N15) |
| brief | 3–5 attributes with ruled-out opposites, audience/job, direction, signature move with the client-material it came from, token overrides, imagery plan, "not this" list, approval (D06, D08) |
| suppressions | rule ID, target, justification that references the brief (D05) |

Missing facts are entered as `TODO:` values. Those are allowed in drafts and are blockers in `check` (N57, D04).

### 1.5 CLI shape (`re-engine`)

| Command | Purpose |
|---|---|
| `data validate` | Check provenance in data and knowledge files |
| `data stale` | Warn when `last_verified` is more than 90 days old |
| `intake validate <file>` | Validate client intake |
| `brief validate <file>` | Validate direction brief |
| `content validate <site>` | Validate content files |
| `new <dir> --intake --brief` | Scaffold a client site |
| `check <dist> --site <dir> [--only] [--format md\|json] [--release] [--broker-checklist] [--no-browser]` | Run checks; `--no-browser` downgrades browser checks to an explicit `BROWSER-SKIPPED` blocker, never a silent pass |
| `screenshots <dist> --out` | Capture screenshots |
| `review validate <review.json>` | Validate a rubric review |
| `export-skills <out>` | Export self-contained portable skills |

### 1.6 End-to-end agent workflow (what `skills/re-site-workflow` encodes)

1. **Intake** (re-client-intake). Capture these in `intake.yaml`:
   - segment
   - license state(s), license types and numbers
   - brokerage and team names
   - REALTOR® membership
   - MLS and IDX vendor
   - whether they text leads
   - CCPA status

   Then run `re-engine intake validate`. It blocks on team-name violations, and on unsupported states or segments unless the operator acknowledges them (N34, N36).
2. **Raw material** (re-client-intake and re-copywriting). Collect:
   - interview answers in the client's words
   - photos with rights
   - reviews with links
   - closed deals with the client's role
   - statistics with sources
   - neighborhoods they actually work

   Anything missing becomes a TODO (N54, N57).
3. **Direction** (re-design-direction). Write `brief.yaml` with attributes, art direction and a signature move taken from the client's material. Optionally show 2–3 style tiles. Record approval by the operator or a review agent, then run `re-engine brief validate` (D06–D08).
4. **Scaffold.** `re-engine new` creates a standalone site repo.
5. **Content and copy** (re-copywriting, re-listings, re-local-seo). Fill the content files, then run `re-engine content validate`.
6. **Build.** Run `npm run build` in the site.
7. **Gates.** Run `re-engine check`. Fix and rebuild until there are 0 blockers. Route `confirm` items to the operator and broker.
8. **Review** (re-qa-review). Run `re-engine screenshots`. A reviewer agent scores the rubric with evidence. `re-engine review validate` applies the pass bar: no criterion below 3, mean at least 4.0, criteria 1 and 2 at least 4. Repeat the fix loop as needed (D56–D58).
9. **Release check.** `re-engine check --release` requires:
   - no fixture content and no TODOs
   - every confirm acknowledged
   - rule data not stale

   It then writes `broker-checklist.md` for the broker's sign-off.
10. **Handoff** (re-handoff). The repo goes to the client with deploy notes for a host whose terms allow commercial use. The operator deploys; agents never deploy.

### 1.7 Dependency policy

- **Allowed:** widely used npm packages only, chosen by the phase planner and recorded in DEPENDENCIES.md with their purpose.
- **Candidates to evaluate, not mandated:**
  - `yaml` for the data files
  - `zod`, unless Astro's bundled zod covers it
  - an HTML parser and a CSS parser (for example `parse5` or `cheerio`, and `postcss`)
  - `culori` for OKLCH conversion
  - `playwright` and `@axe-core/playwright` (4.14.1 on npm)
  - `astro` (pin 7.x; 7.5.1 on npm on 2026-12-15)
  - `@fontsource/*` (OFL fonts)
  - `web-vitals`
- **Test runner:** node:test, with no extra framework.

### 1.8 MCP server (added 2026-12-15, decision D-008)

The run spec says the engine combines three forms and that the roadmap decides how the work splits between them. The roadmap as first written had no MCP server; this section adds it.

- **Plugin (skills, commands, subagents):** the process. What to do, in what order, which gate comes next, what needs the operator or broker.
- **Knowledge base (`knowledge/` and `data/`):** the reasons (prose with sources) and the machine rules.
- **MCP server (`packages/mcp`, stdio, declared in the plugin's `.mcp.json`):** callable tools, so an agent gets a structured answer in one call instead of shelling out to `re-engine` and parsing a report.

Rules for the MCP server:
- Every tool is a thin adapter over the same functions the `re-engine` commands use: one implementation, two front ends. The server holds no rules or logic of its own.
- Tool families:
  - lookup tools: read-only queries over the data, for example the requirements that apply to a state, segment and page kind; whether a team name is allowed in a state; a fair-housing lint of a piece of text; a rule's metadata and sources
  - validate tools mirroring `intake validate`, `brief validate`, `content validate` and `data validate`
  - a check tool mirroring `check`, returning the JSON report
  - later phases add a tool for each command they add
- Tools return the CLI's JSON report shapes and rule IDs with confidence. Compliance answers carry the same header as the report ("Compliance checklist for review by your broker of record. Not legal advice.").
- Tools make no network calls. A tool that wraps a command that writes files writes only inside a directory the caller names.
- A registry cross-check test asserts that every CLI command has an MCP tool or is listed as CLI-only with a reason, and that every tool's input schema is valid.
- The Phase 2 planner chooses between the official MCP SDK (`@modelcontextprotocol/sdk`) and a minimal zero-dependency stdio implementation, records the choice as an ADR, and proves it with a real stdio client test (initialize, list tools, call tools). Risk R3 (first-run `npm ci`) applies to the server as it does to the CLI.

---

## 2. Phases

### Phase 1: Foundation and contracts

**Goal:** a repo skeleton and the contracts every later phase plugs into, all tested.

**In scope:**
- npm workspaces root (Node 22 in `engines`); `npm test` runs node:test across workspaces.
- `.claude-plugin/plugin.json` (no skills yet; skills come in Phase 7).
- `packages/schema`: the content, intake, brief and suppression schemas from section 1.4.
  - Schema version field.
  - A factory that accepts Astro's `image()` helper, so Astro and the CLI share one definition.
  - JSON Schema export.
- `data/schema/`:
  - a meta-schema for rule files (id, description, applies_to, check, params, severity, confidence, sources[{url, title, evidence_label P/S, retrieved}], last_verified, verify_note)
  - a frontmatter schema for knowledge files (title, sources, last_checked, confidence, verify_note)
- `packages/cli`:
  - command registry, finding model, Markdown and JSON reporters, exit codes, suppressions loader (justification required; `non_suppressible` honoured), check-plugin interface
  - commands: `data validate`, `content validate`, `intake validate` (schema only for now), `brief validate`, and `check` running one sample check (HTML parses, `lang` present, one h1)
- Fixtures:
  - `test/fixtures/clients/harbor-solo-tx/`: fictional TX solo agent with intake, brief, content and `fixture: true`
  - invalid content fixtures
  - bad data fixtures
  - `test/fixtures/html/minimal/`
- Docs: README.md, docs/architecture.md (sections 1.1–1.6 of this roadmap), DEPENDENCIES.md.
- `docs/decisions/ADR-0001-browser-runtime.md`: records how browser checks will get a Chromium (see Risk R1). Phase 1 writes it; the orchestrator or Ricky supplies the decision.

**Out of scope:** real rules, the template, real checks.

**Deliverables:**
- `/home/user/website-engine/{package.json, .claude-plugin/plugin.json, packages/schema/**, packages/cli/**, data/schema/**, test/fixtures/**, docs/**, DEPENDENCIES.md}`

**Depends on:** nothing.

**Acceptance criteria:**
- `npm ci && npm test` exits 0 from the repo root.
- `claude plugin validate .` exits 0.
- `node packages/cli/bin/re-engine.js --help` lists every command above.
- `re-engine data validate` exits 0 on the repo, and 1 on each `test/fixtures/data/bad-*.yaml` (missing sources, missing last_verified, missing verify_note, bad confidence value). A test exists for each case.
- `re-engine content validate test/fixtures/clients/harbor-solo-tx` exits 0. Schema tests reject each of these:
  - a review without source or link
  - a statistic without source or as_of
  - an image without alt
  - a closed listing without status_date or client_role
  - `altered: true` without original_url
  - a person without a headshot
  - a neighborhood without client notes or an owned photo
  - a segment outside the 7-value enum
  - ad pixels set in analytics
- `re-engine check` tests:
  - exit codes 0, 1 and 2 are each produced
  - JSON report validates against its schema
  - a suppression without justification is rejected
  - a `non_suppressible` finding stays blocking when suppressed
- ADR-0001 exists with options and the decision or a pending marker. If it is pending, Phase 3 cannot start.

**Satisfies:** N01 (enum), N08/N09/N10/N15/N22/N23/N48 (schema halves), N57 (TODO convention), N59 (content files plus validator), N61, D03, D05, D54 (schema half).

**Risks:**
- Sharing Zod schemas between Astro and the CLI can mismatch zod instances. A spike in this phase settles it; the fallback is the CLI validating with the same package while Astro wraps it.
- Schemas designed before the template exists may need changes. `schema_version` plus migration notes cover this.

### Phase 2: Compliance rules data and compliance checks

**Goal:** encode the niche report's compliance rules as cited data, and check built HTML, content and intake against them.

**In scope:**

Data files under `data/compliance/`, all with `last_verified: 2026-12-15`:
- `federal.yaml`: FHA advertising, EHO statement (recommended), TCPA/10DLC elements, CAN-SPAM postal address, NAR settlement compensation display.
- `states/CA.yaml`, `TX.yaml`, `FL.yaml`, `NY.yaml`, `WA.yaml`, with the fields from niche §4.2:
  - identity fields, placement (every page, homepage, adjacent to contact), license-number rules, size and prominence ratios
  - required homepage links with exact labels and minimum sizes (TX IABS/CPN: 10 pt = 13.33 px, 12 pt = 16 px)
  - team-name allowed and banned terms, title restrictions, license-type vocabulary
- `states/_unsupported.yaml`: federal-only defaults with the operator warning.
- `mls/_strict-default.yaml` (the strictest values from niche §3.2) and `mls/example-nnrmls.yaml` (labelled as one MLS's 2025 rules, an example only).
- `fair-housing-terms.yaml`: categories, reason, suggested alternative, `not_exhaustive: true`, human reviewer field.
- `realtor-marks.yaml`, `nar-code.yaml` (12-1, 12-5, 12-7, 12-9, 12-11), `consent.yaml`, `reg-z-triggers.yaml`.

Items the niche report marks [UNVERIFIED] or [S] keep that status:
- EHO website mandate
- NY Reasonable Accommodation link and SOP mechanics
- 10DLC exact wording
- AB 723 effective date
- per-MLS "last updated" rule
- NAR January 2026 MLS changes
- state protected-class lists

The TX inspector rule (22 TAC 535.221) is not encoded.

Checks under `packages/cli/src/checks/compliance/`:
- identity: brokerage name on every page where the state requires it, and next to each contact point
- license numbers (CA eight-digit number for each named licensee)
- required links and their labels
- license-type labels
- REALTOR® linter: case, ®, adjacency, no descriptors, definition footnote, Block R only from an official upload, member flag
- "free" linter (12-1 / settlement)
- sold-role check
- fair-housing linter on HTML text and content files, with reason and alternative for each flag
- consent markup check
- altered-image check (blocker in CA, warn elsewhere)
- IDX/MLS display check: disclaimer, icon, attribution, copyright notice, no compensation or confidential fields
- staleness check: listing status 10+ days after status_date, statistics older than 90 days
- Reg Z trigger check
- EHO statement presence

Other work:
- `re-engine intake validate` adds team-name validation per state and the unsupported state or segment acknowledgment.
- Report header reads: "Compliance checklist for review by your broker of record. Not legal advice." The report also has a "Rules to confirm" section, and `--broker-checklist` output.
- `docs/contracts/compliance-markup.md`.
- `knowledge/compliance/{overview, fair-housing, state-disclosures, realtor-marks, tcpa-sms-consent, privacy, nar-settlement, altered-images, mls-idx-display, ad-targeting}.md`, each with sources, `last_checked` and a verify note. `ad-targeting.md` covers protected-trait and proxy targeting and the housing special ad category (N30).
- MCP server foundation (section 1.8, added 2026-12-15, D-008): `packages/mcp` and the plugin's `.mcp.json`; compliance lookup tools over `data/compliance`; validate tools for the existing validate commands; a check tool; the CLI/MCP registry cross-check test; an ADR recording the SDK choice.

**Out of scope:** computed-style size checks (Phase 3 browser harness, reading this data); rendering components (Phase 4).

**Deliverables:**
- `data/compliance/**`
- `packages/cli/src/checks/compliance/**`
- `knowledge/compliance/**`
- `docs/contracts/compliance-markup.md`
- `packages/mcp/**`, `.mcp.json` (section 1.8)
- `test/fixtures/html/compliance/**`: at least these, plus one good fixture per state:
  - tx-good, tx-missing-iabs, tx-wrong-label
  - ny-good, ny-missing-identity-on-search-page
  - ca-team-no-license, fl-team-banned-word, wa-realty-brand
  - fh-violations, consent-prechecked, consent-bundled-with-terms
  - idx-no-disclaimer, idx-compensation-shown
  - sold-without-role, altered-ca-no-original
  - regz-payment-no-terms

**Depends on:** Phase 1.

**Acceptance criteria:**
- `re-engine data validate` exits 0.
- Provenance tests assert:
  - every compliance rule has at least one source, `last_verified` and `verify_note`
  - no `blocker` has confidence other than `primary`
  - each [UNVERIFIED] item listed above is present with `confidence: unverified` and severity `info`
- Each state's good fixture exits 0. Each bad fixture exits 1 with the expected rule IDs (golden tests).
- A team-name test table passes, with each case citing its data rule:
  - CA "Rivera Group": ok
  - CA "Rivera Brokerage Team": fail
  - TX "Rivera Associates": fail
  - FL "Rivera Realty Team": fail
  - NY "Rivera Group": fail
  - NY "Rivera Team": ok
  - WA "Rivera Realty": fail
- The fair-housing linter flags at least one term per category, each with a reason and an alternative. False-positive guard tests pass: "family room", "walk-in closet" and "near the park" are not flagged.
- Intake for an unsupported state (fixture OR) exits 1 without acknowledgment, and 0 with a warning once acknowledged.
- An altered image without an original link: blocker in the CA fixture, warn in the TX fixture.
- `--broker-checklist` writes a file that lists every confirm and unverified rule for the site's state.
- MCP (section 1.8): a test starts the server over stdio, lists its tools and calls each one; the team-name lookup tool returns the same verdicts as the team-name table above; the check tool returns a report equal to `re-engine check --format json` on the same fixture; the registry cross-check passes; `claude plugin validate .` still exits 0.

**Satisfies:** N09 (check), N16, N21, N22 (check), N23, N24, N25 (check), N26, N27 (linter), N29 (data and check), N30, N31, N32, N33 (check), N34, N36, N37 (linter), N38, N43 (markup check), N48 (check), N49, N61.

**Risks:**
- Legal accuracy. Mitigations: primary-only blockers, verify notes, and quarterly `data stale`.
- False positives in the fair-housing linter. It flags rather than auto-rejects, and guard tests are required.

**Split line:** if over budget, the staleness and Reg Z checks move to Phase 3, recorded in the build report. The MCP lookup tools beyond the validate and check tools may move to Phase 3 on the same terms; the server, the check tool and the cross-check test stay in Phase 2.

**MCP tools in later phases (added 2026-12-15, D-008):** every phase from 3 to 7 that adds a `re-engine` command adds its MCP tool (or lists the command as CLI-only with a reason) in the same phase; the registry cross-check test from Phase 2 enforces this.

### Phase 3: Quality gates (static checks, browser harness, review rubric)

**Goal:** deterministic quality gates from the design report and the niche report's failure patterns, all tested against hand-written good and bad HTML. This happens before the template exists, so the template is built to pass them.

**In scope:**

Data files under `data/quality/`:
- `slop-tells.yaml`: design appendix (b) IDs C1–R4, each with detection type A or R, severity, and the craft alternative.
- `copy-cliches.yaml`: niche §7.2 plus design X1.
- `generic-ctas.yaml`.
- `placeholders.yaml`: lorem, example.com, "123 Main St", `$X,XXX`, TODO, placeholder image hosts.
- `budgets.yaml`, with values labelled as engine proposals to tune:
  - JS ≤ 50 KB gzipped on content pages, ≤ 150 KB on search pages
  - page weight ≤ 1 MB
  - LCP image ≤ 200 KB at 390 px, ≤ 400 KB at 1440 px
  - ≤ 2 font families, ≤ 4 font files
  - lab LCP ≤ 2.0 s, TBT ≤ 200 ms, CLS ≤ 0.05
- `overlay-vendors.yaml`.
- `rubric.yaml`: the 15 criteria, anchors, weights and pass bar from design appendix (c), plus a JSON Schema for review output.

Static checks:
- slop checks over built CSS and HTML (every automated tell in appendix b)
- copy linter: clichés, generic CTAs, unsourced superlatives and numbers (text matched against the site's claims data), placeholders
- SEO: title, meta description, canonical, one h1, lang, sitemap, robots; JSON-LD parses and has required properties per type; NAP consistency across visible text, JSON-LD and config; `aggregateRating` on own pages flagged as warn; broken internal links
- neighborhood near-duplicate check (shingle similarity threshold in data) and specificity (R4)
- assets: image formats, `srcset`/`sizes`, dimensions, `loading`, exactly one `fetchpriority=high`, alt quality, stock-photo and placeholder hosts; font count, format, preload count, fallback metrics; JS and page weight per page
- overlay and third-party script detection
- secret-pattern scan of `dist/` (N06)

Browser harness (`packages/cli/src/browser/`), using the runtime chosen in ADR-0001:
- Serves `dist` on 127.0.0.1 and blocks and logs every non-local request.
- Viewports 320, 360, 390, 768, 1024 and 1440.
- axe with WCAG 2.0/2.1/2.2 A and AA tags; zero serious or critical violations allowed.
- Reflow at 320 px (no horizontal scroll), 200% zoom, and the 1.4.12 text-spacing overlap test.
- Computed-style checks:
  - body ≥ 16 px; caption and UI text minimums; clamp ratio ≤ 2.5 sampled across viewports
  - contrast of role-token pairs, and focus-ring contrast on paper and deep grounds
  - text over images must have a scrim or panel
  - target sizes
  - compliance prominence from Phase 2 data: TX broker name ≥ 50% of the largest agent or team contact text; FL team name ≤ brokerage name; CA license number ≥ the smallest type; TX link label minimum sizes
- First-screen check at 390×844: name, brokerage, market, a visible `tel:` link that nothing covers, exactly one primary action, no hero carousel or autoplay video.
- Lab performance (CDP throttling, median of 3 runs).
- Commands: `re-engine screenshots` (390, 768 and 1440 full-page captures plus focus-state captures) and `re-engine review validate` (an evidence field on every score; a fix for every score of 3 or below; pass bar computed).

Knowledge files: `knowledge/design/{slop-tells, review-rubric, accessibility, performance}.md`.

**Out of scope:** the template; AI or vision scoring itself (Phase 7 skill).

**Deliverables:**
- `data/quality/**`
- `packages/cli/src/checks/{slop,copy,seo,assets,thirdparty}/**`
- `packages/cli/src/browser/**`
- `knowledge/design/{slop-tells,review-rubric,accessibility,performance}.md`
- `test/fixtures/html/quality/**`: slop-heavy, second-wave, clean-reference, copy-cliches, seo-broken, assets-bad, a11y-bad, first-screen-bad, tx-prominence-bad, neighborhood-duplicates
- `test/fixtures/reviews/**`

**Depends on:** Phases 1–2 and the ADR-0001 decision.

**Acceptance criteria:**
- `npm test` exits 0. Every automated slop tell has at least one positive and one negative fixture test; a test counts this against `slop-tells.yaml`.
- `re-engine check test/fixtures/html/quality/slop-heavy` exits 1 and includes the expected IDs; `clean-reference` exits 0.
- `npm run test:browser` exits 0 on the chosen runtime.
- If the runtime is missing, `check` exits 2 with `BROWSER-UNAVAILABLE`, and `--no-browser` yields a `BROWSER-SKIPPED` blocker. Both have tests; skipped checks never pass silently.
- Network-block test: a fixture that loads a third-party script produces a THIRDPARTY finding, and no outbound request leaves the browser.
- `tx-prominence-bad` fails on the computed-size rule IDs from Phase 2 data.
- `re-engine review validate test/fixtures/reviews/missing-evidence.json` exits 1, `low-distinctiveness.json` exits 1, and `valid-pass.json` exits 0.

**Satisfies:**
- Design: D01, D02, D04, D05, D09–D11 and D13–D14 (check halves), D12 (audit), D16–D18, D19 (check), D22, D23, D25, D33–D37 (checks), D38–D40 (checks), D41 (focus K8), D42, D44, D48, D50 (check), D53, D56 (data), D58.
- Niche: N06 (secret scan), N08 (check), N11 (check), N13 (similarity check), N14, N17 (check), N18, N19, N35 (computed sizes), N40 (automated part), N41, N53, N56, N57 (placeholders), N58 (stock hosts).

**Risks:**
- R1, the browser runtime.
- Checkers tuned on fixtures may misfire on real template output; Phase 4 must pass every gate, which exposes that.
- Lab performance is noisy (median of 3; warn-level threshold drift recorded).

**Split line:** lab performance and `screenshots` may move to Phase 7.

### Phase 4: Starter template core and design system

**Goal:** an Astro static template whose design system and site chrome pass every Phase 2–3 gate, with distinct art directions and no single look.

**In scope:**

Template setup:
- `template/`: Astro 7.x pinned, `output: 'static'`; content collections from `packages/schema`.
- CSS `@layer` order: reset, tokens, base, layout, components, utilities.
- `tokens/base.css`: fluid rem-based spacing scale with steps at least 25% apart; type scale `--step--1`…`--step-5` with clamp ratio ≤ 2.5; radius; motion durations and easing.

Art directions:
- `template/src/styles/directions/{editorial, warm-local, modern-minimal, coastal, urban, heritage}.css`: directions A–F from design §2.
  - Role tokens in OKLCH with sRGB fallbacks.
  - Each direction's "never" list (for example, brass never used as text on paper).
- Direction G (rural) is optional.
- `knowledge/design/directions/<id>.md`, one per direction: type pair, palette with computed contrast, imagery, layout, never list, signature-move ideas.

Fonts:
- Fontsource OFL packages per direction.
- Latin subset, WOFF2, ≤ 4 files, ≤ 2 preloads.
- Metric-matched fallback `@font-face` (`size-adjust` and overrides).
- `font-synthesis: none`.

Components:
- Layout primitives: Stack, Cluster, Sidebar, Switcher, Grid, Frame, Reel, Center, Box.
- Compliance: ComplianceFooter, IdentityLine (placed at every contact point), RequiredLinks (read from the vendored state data), EHOStatement, RealtorMark plus the definition footnote, BlockRLogo (official upload only; minimum size and isolation space enforced), LicenseLine.
- Site:
  - Header: optional sticky, opaque, with `scroll-padding`.
  - SkipLink.
  - ContactActions: tel, sms, email, book; ≥ 44 px targets; same position on every page.
  - Hero recipes: at least 3 (photo-led asymmetric, split, text-led index), chosen in the brief.
  - ProofBlock: sourced, dated claims.
  - AreaEntryPoints.

Pages: home (the exemplar homepage contract from niche §6.3), about/[person], team, 404.

SEO and images:
- Head: title, meta, canonical, OG.
- Site-level JSON-LD: RealEstateAgent or Organization, Person with `worksFor`, BreadcrumbList.
- Sitemap and robots.
- Picture wrapper: AVIF, WebP and JPEG at widths 400–2400, `sizes` per slot, dimensions, focal point; one LCP image per page.

Optional pieces:
- Analytics: none by default. An optional `web-vitals` hook to a configured endpoint (D51). The schema already rejects pixels.
- SHOULD: brokerage-constraint token overrides that demote failing brand colors to decorative use.
- SHOULD: a dev-only `/_tiles` route that renders 2–3 candidate directions from the brief.

Scaffolding:
- `re-engine new`: copies the template and vendors `packages/schema` plus a version-stamped `data/compliance` snapshot into the site.
- `check` warns when a site's rule snapshot is older than the engine's.

Template source lint (test): no raw hex colors and no raw px or rem spacing in components; transitions only on allowed properties.

**Out of scope:** listing, neighborhood and form components (Phases 5–6).

**Deliverables:**
- `template/**`
- `knowledge/design/directions/*.md`
- `packages/cli/src/commands/new.js`
- `test/template/**`
- fixture variants `test/fixtures/clients/{harbor-solo-tx, ny-variant, ca-team-variant}`

**Depends on:** Phases 1–3.

**Acceptance criteria:**
- `npm run build -w template`, using the fixture client, exits 0 and outputs only static files.
- A direction matrix test builds the fixture with each of the 6 directions. `re-engine check` exits 0 for each: no blockers, and confirms acknowledged in the fixture.
- Distinctness test: across the 6 builds, the display font family and the paper and accent token values differ pairwise. Screenshots are saved as test artifacts.
- Token tests pass:
  - every text role pair ≥ 4.5:1
  - UI, focus and field-border pairs ≥ 3:1 on paper and deep grounds
  - every clamp step ≤ 2.5
- Zero client JS on home and about pages when the web-vitals hook is off (test).
- TX fixture: IABS and CPN links on the homepage pass the label and size checks.
- ny-variant: identity present on every page.
- ca-team-variant: each named licensee's license number is shown.
- A site scaffolded with `re-engine new` into a temp directory outside the repo builds with the engine directory unreachable (portability test).

**Satisfies:**
- Design: D06 (brief consumed), D07, D09–D13, D15, D19–D21, D24, D33, D34, D38, D41, D46, D47, D51, D52, D53, D54.
- Niche: N02, N11 (render), N12 (site-level), N17, N18, N29 (render), N33 (render), N35 (tokens), N37 (render), N46 (no pixels), N52, N59.

**Risks:**
- Astro 7 specifics. Pin the version, and record changes in an ADR.
- Six directions plus a few recipes could become a recognizable "engine look". The rubric's distinctiveness criterion and the brief's required signature move counter this.

**Split line:** `/_tiles` and the brokerage override move to Phase 7.

### Phase 5: Listings, proof and neighborhood components

**Goal:** the real estate component library for listings and local content, following the design report's UX patterns and the niche report's MLS and honesty rules.

**In scope:**

Listing components:
- ListingCard: status as text, tabular price, beds/baths/sq ft, the whole card as one stretched link, attribution slot, consistent aspect ratio with focal point.
- Listing detail page, in this mobile order:
  1. gallery
  2. price, status and key facts directly under the first photo
  3. CTA slot
  4. description in the agent's words
  5. facts table
  6. floor plan
  7. video or tour behind a facade
  8. location: address text, a static map image if the client supplies one, and an "Open in Maps" link
  9. neighborhood link
  10. agent card
  11. similar listings
  12. last-updated timestamp
- Gallery island:
  - swipe plus button alternatives, visible count, thumbnails or grid view
  - full-screen `<dialog>` with focus trap and focus return, Escape to close
  - arrow keys; no auto-advance
- Listings index (manual mode): filters stored in the URL, back/forward support, full list without JS.
- Sold/portfolio list: role labels and the prior-firm caveat.
- Altered-image label plus link to the original.
- Listing modes:
  - `none`
  - `manual`
  - `idx_vendor`: IdxEmbed facade that loads the vendor script on interaction, a crawlable featured summary, the MLS disclaimer, icon and attribution from the MLS profile, compensation and confidential fields never rendered, and an operator warning that third-party embeds may not meet WCAG AA

Content and proof:
- Reviews: verbatim, with name, platform, date and link; no `aggregateRating` on own pages.
- Neighborhood guide:
  - named places, client notes, sourced and dated facts
  - schools listed only as links to official sources with a neutral note
  - listings in the area and the agent's take
  - no demographic fields exist in the schema or component
- Market report page (dated, cited) and posts (Article JSON-LD).
- Facade component for video, chat, tours, interactive maps and review widgets.
- Mobile sticky action bar with at most 3 actions, opaque, with `scroll-padding`.
- RealEstateListing JSON-LD for the client's own listings.
- Fixture content extended with:
  - 6 listings (active, pending and closed, including one prior-firm sale)
  - a CA variant with an altered image
  - 3 neighborhoods
  - 5 reviews
  - an `idx_vendor` variant

**Out of scope:**
- the RESO `api` mode
- interactive map and split list+map view (deferred, section 4)
- forms (Phase 6)

**Deliverables:**
- `template/src/components/{listings,gallery,proof,neighborhood,facade}/**`
- `template/src/pages/{listings,sold,neighborhoods,market,posts}/**`
- `knowledge/real-estate/{ux-patterns,listings-idx}.md`
- `test/browser/{gallery,listings,sticky-bar}.test.js`
- fixture content

**Depends on:** Phases 1–4.

**Acceptance criteria:**
- Fixture build plus `re-engine check` exits 0.
- These broken content variants fail at build or check with their expected IDs:
  - closed listing without status
  - sold item without role
  - review without link
  - near-duplicate neighborhoods
  - altered image without original (CA)
  - IDX content without disclaimer
- Keyboard tests pass for the gallery (arrows, Escape, focus return, dialog trap), filters and sticky bar.
- Mobile-order test at 390 px: price, status and facts directly follow the first image.
- URL filter test: back and forward restore filters.
- No-JS test: the listings index renders every listing.
- Gzipped JS ≤ 50 KB on the listing detail page and ≤ 150 KB on the listings index.
- Compensation fields present in the IDX fixture data never appear in `dist`.

**Satisfies:**
- Design: D26 (listing, sold, neighborhood, testimonials), D27, D28, D30 (list half), D31, D32, D35, D36, D39, D43, D49, D50.
- Niche: N05, N09, N10, N12 (listing/article), N13, N15, N16 (timestamps), N20, N22–N25, N27, N48 (render), N60.

**Risks:** gallery accessibility complexity; small fixture inventories may hide filter edge cases.

**Split line:** the market report and posts move to Phase 6.

### Phase 6: Lead capture, consent and legal pages

**Goal:** honest, accessible lead forms with correct SMS/call consent, a portable server-side handler with consent records, and the site's legal and accessibility pages.

**In scope:**

Forms:
- contact (≤ 3 required fields)
- seller consultation / valuation: address first, then 2–3 steps, framed as a CMA or broker price opinion request with a sample-report slot; back-button safe and saves inputs; no automated valuation
- buyer consultation
- showing request: listing prefilled, buyer-agreement note in the client's approved wording
- newsletter / market-report sign-up, with the CAN-SPAM postal address

Every form has:
- ≤ 5 required fields
- visible labels and `autocomplete` tokens
- inline errors, plus focus moved to an error summary on submit
- a success page that says what happens next
- honeypot and time-trap spam protection; no CAPTCHA
- a working POST without JS, with JS as an enhancement only

ConsentCheckbox:
- optional and unchecked, separate from any terms acceptance
- disclosure built from `consent.yaml` elements: business name, purpose, not a condition of purchase, frequency, rates, STOP/HELP
- links to the privacy policy and SMS terms
- a hash of the disclosure version

`packages/lead-handler`, a Fetch-API handler:
- validates input; honeypot and time-trap
- writes a server-side consent record: timestamp, page URL, form ID and version, disclosure text and hash, checkbox state, phone, IP, user agent
- delivery adapters:
  - generic JSON webhook with an HMAC signature
  - Follow Up Boss: `POST /v1/events`, bare-domain source, consent flag
  - email formatter: plain text, easy to parse; the transport plugs in at deploy time
- secrets come from env only
- host shims generated in the site for Cloudflare Pages Functions and Netlify Functions; never deployed

Legal pages, each a draft for broker or attorney review:
- privacy policy: CalOPPA items, Do Not Track response, third parties, NAR 12-11 sharing/selling statement, effective date
- SMS terms, ready for 10DLC registration, with wording marked "operator to confirm"
- accessibility statement with a contact method
- buyer page module (written agreement before touring; compensation negotiable; client-approved wording required)
- seller page
- fair housing statement
- NY notices: links or pages from client-supplied documents, as the state data specifies

Checks extended:
- form rules: field counts, labels, autocomplete, no CAPTCHA, consent markup
- legal pages present and linked from the footer
- privacy policy has the required sections (structure only, not legal sufficiency)

**Out of scope:** real email or SMS sending, a CRM account, deployment, CCPA module, pixels and consent banner (deferred).

**Deliverables:**
- `template/src/components/forms/**`
- `template/src/pages/{contact,home-value,buy,sell,privacy,sms-terms,accessibility,fair-housing,thanks}/**`
- `packages/lead-handler/**`
- `knowledge/real-estate/lead-capture.md`
- `test/browser/forms.test.js`
- `packages/lead-handler/test/**`

**Depends on:** Phases 1–5.

**Acceptance criteria:**
- Handler tests (mocked fetch, no network):
  - a valid lead produces a webhook payload matching the snapshot, with a valid HMAC
  - the Follow Up Boss adapter calls `/v1/events` with the expected event type and source
  - a missing secret returns 500 and the secret never appears in the response
  - a honeypot hit returns 200 and the lead is dropped
  - every consent record field is present
  - an absent checkbox records `consent: false`
- A test asserts that no env secret value appears anywhere in `dist`.
- Browser form tests pass: keyboard use, error-summary focus, success page, and submission without JS.
- Fixture `check` exits 0.
- These bad fixtures fail with their IDs:
  - pre-checked consent
  - consent bundled with terms
  - 6 required fields
  - CAPTCHA puzzle
  - "free to buyers" copy
  - instant valuation copy
  - missing privacy link

**Satisfies:**
- Design: D26 (forms, valuation), D29.
- Niche: N03, N04, N06, N07, N19, N38 (copy), N39, N40 (forms), N42, N43, N44, N45, N47; SHOULD-level CRM adapters.

**Risks:**
- Legal page drafts could be read as legal advice. They are labelled as drafts in the page source, in the report and in the broker checklist.
- Consent records last only as long as the CRM or webhook stores them (no database in v1). When delivery fails, the handler returns an error and the form offers call or text instead.
- Email transport needs a provider account at deploy time, which the operator chooses.

### Phase 7: Skills, workflow, knowledge completion and end-to-end demos

**Goal:** the skills agents follow, completed knowledge, a portable skill export, and two fictional demo sites built through the workflow as end-to-end tests.

**In scope:**

Skills. Each `skills/<name>/SKILL.md` has `name` and `description` frontmatter, is concise, and links to knowledge, data and exact CLI commands:
- `re-site-workflow`: orchestration, gate order, stop conditions, what needs the operator or broker
- `re-client-intake`: questionnaire, interview questions, raw-material checklist, photo brief, segment and state support, acknowledgments
- `re-design-direction`: attributes, direction choice, signature move taken from client material, style tiles, brief approval
- `re-site-build`: scaffold, content files, recipes; never edit compliance components to get past a check
- `re-copywriting`: client voice, specifics, no invented facts (TODO instead), fair housing, REALTOR® and "free" rules
- `re-listings`: listing modes; MLS profile intake (paste the MLS's IDX display rules); manual listings; IDX vendor guidance (prefer vendors that render on the client's domain); photo rights; altered images
- `re-compliance`: run and interpret checks, acknowledgments, broker checklist; never claim legal compliance
- `re-local-seo`: JSON-LD, NAP, a GBP setup checklist as output, neighborhood-page policy
- `re-qa-review`: gates, then screenshots, then rubric JSON with evidence, validation and the fix loop; includes the manual accessibility checklist
- `re-handoff`: client ownership, deploy notes for a commercial-use host (the operator deploys), client editing, Lovable porting notes only (no Lovable use)

Knowledge completion:
- `knowledge/real-estate/{segments, exemplars, copy-voice, local-seo}.md`
- `knowledge/design/{direction-process, typography, color, layout, imagery, motion}.md`
- `knowledge/ops/{hosting, client-editing, porting-lovable}.md`

`re-engine export-skills <out>`: writes self-contained skills with referenced knowledge and data copied in and paths rewritten.

Demo sites:
- `examples/demo-site`: fictional TX solo agent, warm-local direction, built from the Phase 1 fixture through the workflow.
- `examples/demo-team-ca`: fictional CA team, editorial direction; home, team and 3 listings.

Tests and supporting material:
- `test/e2e`: builds both demos and runs `check`, `screenshots` and `review validate` on a committed review file produced by an agent run.
- SHOULD: `test/fixtures/calibration/{good,sloppy}` with agreed rubric scores.
- SHOULD: `evals/` cases for `claude plugin eval` (not gating).
- `docs/workflow.md`, README quick start, CHANGELOG.

**Out of scope:** real client data; deploys.

**Deliverables:**
- `skills/**`
- `knowledge/**` (completion)
- `packages/cli/src/commands/export-skills.js`
- `examples/**`
- `test/e2e/**`
- `docs/workflow.md`

**Depends on:** Phases 1–6.

**Acceptance criteria:**
- `claude plugin validate .` exits 0.
- Skills lint test passes:
  - `name` matches the folder and is lowercase with hyphens, ≤ 64 characters
  - `description` ≤ 1024 characters
  - every referenced path exists
  - every `re-engine <cmd>` mentioned in a skill exists in the CLI registry
  - every MCP tool a skill names exists in the MCP server's registry (added 2026-12-15, D-008); skills name the MCP tool where one exists and the CLI command as the fallback, and exported plain skills keep the CLI form
- `npm test && npm run test:e2e` exits 0.
- `re-engine check` exits 0 for both demos.
- `re-engine check --release` exits 1 for both demos, solely on FIXTURE-CONTENT (test asserts the only blocker IDs).
- The export test writes skills to a temp directory; none has a dangling reference, and every exported SKILL.md still passes the skills lint.
- A recorded workflow dry run (evidence in the build report): a fresh agent session follows `re-site-workflow` on a new fictional brief and produces a site with `check` exit 0 and a passing review JSON.

**Satisfies:**
- Design: D06 and D08 (process), D45, D56 (reviewer skill), D57, D55 (documentation only; see section 4).
- Niche: N28, N30, N40 (manual checklist), N54, N55, N57 (process), the N01 operator flow; SHOULD-level GBP checklist.

**Risks:**
- Skills drifting from the CLI; the registry cross-check catches this.
- The dry run is not deterministic, so it is recorded as evidence rather than gated.

---

## 3. Traceability (MUST requirements to phases)

### Niche report (process/research/niche.md)

| ID | Requirement (heading) | Phase(s) |
|---|---|---|
| N01 | Segment model, 7 segments (§1.2) | 1 (enum); 4–6 (solo, team, brokerage); others deferred (section 4) |
| N02 | Homepage verifies a referral: name, face, brokerage, market, proof, phone (§1.2) | 4, check 3 |
| N03 | Form types: contact, seller/valuation, buyer, showing, newsletter (§2.1) | 6 |
| N04 | No automated valuation by default; CMA/BPO framing (§2.1) | 6, linter 2/3 |
| N05 | No forced registration (§2.1) | 5 (no gating; static) |
| N06 | Server-side lead delivery; no CRM keys in the browser (§2.1, §5.2) | 6, secret scan 3 |
| N07 | Showing request carries the buyer-agreement note (§2.1) | 6 |
| N08 | Statistics and awards carry source and as_of; unsourced numbers flagged (§2.2) | 1, 3 |
| N09 | Sold role labels; no "Sold by" without a role (§2.2) | 1, 2, 5 |
| N10 | Reviews verbatim with source (§2.2) | 1, 3, 5 |
| N11 | Real headshot and team photos (§2.2, §7.2) | 1, 3, 4 |
| N12 | JSON-LD types (§2.3) | 4, 5, check 3 |
| N13 | Neighborhood pages need client input; near-duplicates blocked (§2.3) | 1, 3, 5 |
| N14 | NAP identical everywhere (§2.3) | 3 |
| N15 | Date every report, statistic and post (§2.4) | 1, 5 |
| N16 | Staleness checker (§2.4) | 2 |
| N17 | First mobile screen elements (§2.5) | 4, 3 |
| N18 | No hero carousel; no autoplay above the fold on mobile (§2.5) | 3, 4 |
| N19 | Consent or cookie UI never covers primary actions (§2.5) | 3, 6 |
| N20 | Listing modes none / manual / idx_vendor (§3.2) | 5 (`api` deferred) |
| N21 | Per-MLS profile with strict defaults (§3.2) | 2 |
| N22 | Manual listing fields; closed listing without status blocked (§3.2) | 1, 2 |
| N23 | No MLS photos or remarks without rights (§3.2) | 1, 2 |
| N24 | No compensation display (§3.2, §4.7) | 2, 5 |
| N25 | IDX disclaimer and MLS icon (§3.2) | 2, 5 |
| N26 | Fair-housing linter with reasons and alternatives (§4.1) | 2 |
| N27 | No demographic content; no school or neighborhood ratings (§4.1) | 2, 5, 7 |
| N28 | No stock people presented as residents (§4.1) | 1, 3, 7 |
| N29 | EHO statement on by default; state can require it (§4.1) | 2, 4 |
| N30 | Ad-targeting guidance (§4.1) | 2 (knowledge) |
| N31 | Fair-housing word list is versioned data, never "approved" (§4.1) | 2 |
| N32 | State rules as versioned data with citations (§4.2) | 2 |
| N33 | Compliance footer and identity line near contact points and on every page (§4.2) | 2, 4 |
| N34 | Team-name check at onboarding; build refused (§4.2) | 2 |
| N35 | Relative sizing in tokens plus computed-style check (§4.2) | 2 (data), 3, 4 |
| N36 | Publish refused on missing state element; unsupported states need acknowledgment (§4.2, §4.10) | 1, 2 |
| N37 | REALTOR® rules: 12-9, marks linter, footnote, Block R, member flag (§4.3) | 2, 4 |
| N38 | "Free" flagged; no "free to buyers" copy (§4.3, §4.7) | 2, 6 |
| N39 | Privacy statement on sharing or selling data (12-11) (§4.3) | 6 |
| N40 | WCAG 2.2 AA, automated plus manual checklist (§4.4) | 3, 5, 6, 7 |
| N41 | No accessibility overlays (§4.4) | 3 |
| N42 | Accessibility statement page (§4.4) | 6 |
| N43 | Unchecked, separate SMS consent box with disclosure (§4.5) | 2, 6 |
| N44 | Consent records kept server-side (§4.5) | 6 |
| N45 | CalOPPA privacy policy and SMS terms page (§4.5, §4.6) | 6 |
| N46 | Privacy-preserving analytics; pixels opt-in (§4.6) | 1, 4 (pixels prohibited); opt-in path deferred |
| N47 | Buyer page module (§4.7) | 6 |
| N48 | Altered images labelled with original link; blocking in CA; engine never alters photos (§4.8) | 1, 2, 5, 7 |
| N49 | Reg Z trigger block (§4.9) | 2 |
| N50 | Rental all-in pricing (§4.9) | Deferred |
| N51 | Wholesaler state disclosures (§4.9) | Deferred |
| N52 | Exemplar homepage contract (§6.3) | 4 |
| N53 | Slop and failure-pattern check before publish (§6.3) | 3 |
| N54 | Collect raw material and interview before writing (§7.2) | 1 (schema), 7 |
| N55 | Client voice, concrete copy (§7.2) | 7 |
| N56 | Generic-phrase linter (§7.2) | 3 |
| N57 | No invented facts; TODO blocks publish (§7.2) | 1, 3, 7 |
| N58 | Image rights recorded; stock flagged (§7.2) | 1, 3 |
| N59 | Portable client-owned static output; editable content files (§5.2) | 1, 4 |
| N60 | IDX embed isolated (§5.2) | 5 |
| N61 | Every rule file has citations and last_verified (§8) | 1, 2 |

### Design report (process/research/design.md)

| ID | Requirement (section) | Phase(s) |
|---|---|---|
| D01 | Slop checker (§1) | 3 |
| D02 | Copy linter (§1) | 3 |
| D03 | Source fields; build fails without them (§1) | 1 |
| D04 | No placeholders (§1) | 3 |
| D05 | Justified suppressions (§1) | 1, 3 |
| D06 | Approved direction brief before pages (§2) | 1, 4, 7 |
| D07 | Direction token sets plus never lists (§2) | 4 |
| D08 | Signature move from client material (§2) | 1, 7 |
| D09 | clamp() scale in rem, ratio ≤ 2.5, checked (§3) | 3, 4 |
| D10 | Measure and line-height (§3) | 3, 4 |
| D11 | Minimum text sizes (§3) | 3, 4 |
| D12 | Font limits, self-hosting, preloads, fallback (§3) | 3, 4 |
| D13 | Tabular numerals; no mid-value wraps (§3) | 4, 5 |
| D14 | 1.4.12 text-spacing test (§3) | 3 |
| D15 | Role tokens in OKLCH plus sRGB; no raw hex (§4) | 4 |
| D16 | Contrast checker for tokens and rendered text (§4) | 3 |
| D17 | Scrim for text over images (§4) | 3 |
| D18 | No gradient text or multi-hue gradients (§4) | 3 |
| D19 | Focus ≥ 3:1 (§4) | 3, 4 |
| D20 | Spacing tokens; no arbitrary spacing (§5) | 4 |
| D21 | Layout primitives (§5) | 4 |
| D22 | Rhythm and equal-card checks (§5) | 3 |
| D23 | Viewport tests; no horizontal scroll at 320 (§5) | 3 |
| D24 | scroll-padding; focus not obscured (§5) | 4, 5 |
| D25 | 24×24 targets (§5) | 3 |
| D26 | Real estate component set (§6) | 5, 6 (map split view deferred) |
| D27 | Facts directly after the first photo on mobile (§6) | 5 |
| D28 | Accessible gallery (§6) | 5 |
| D29 | Form rules (§6) | 6 |
| D30 | Filter state in URL; list/map state kept (§6) | 5 (map half deferred) |
| D31 | Static map first (§6) | 5 |
| D32 | Reviews cite their source (§6) | 5 |
| D33 | Responsive images (§7) | 3, 4 |
| D34 | One LCP priority image; lazy below the fold (§7) | 3, 4 |
| D35 | Card ratio and focal points (§7) | 5 |
| D36 | Alt text required, with quality checks (§7) | 1, 3 |
| D37 | No stock clichés, placeholder hosts or AI images shown as real (§7) | 1, 3 |
| D38 | Reduced motion (§8) | 3, 4 |
| D39 | No autoplay or count-ups; video rules (§8) | 3, 5 |
| D40 | Transition and easing limits (§8) | 3, 4 |
| D41 | Full interaction states (§8) | 3, 4 |
| D42 | axe with zero serious or critical at mobile and desktop (§9) | 3 (and every later phase) |
| D43 | Keyboard scripts for widgets (§9) | 5, 6 |
| D44 | Reflow, zoom and text-spacing checks (§9) | 3 |
| D45 | Rubric accessibility pass (§9) | 3 (data), 7 |
| D46 | Native elements first (§9) | 4–6 |
| D47 | Static HTML; zero JS by default (§10) | 3, 4 |
| D48 | Performance budgets in CI (§10) | 3 |
| D49 | Facades for third parties (§10) | 5 |
| D50 | No iframe IDX on primary pages without facade and summary (§10) | 3, 5 |
| D51 | web-vitals hook (§10) | 4 |
| D52 | Astro static pinned; plain CSS with @layer (§11) | 4 |
| D53 | No Tailwind defaults (§11) | 3, 4 |
| D54 | Typed collections enforcing sources, alt and compliance fields (§11) | 1, 4 |
| D55 | Host with commercial-use terms (§11) | 7 (documentation only; see section 4) |
| D56 | Machine-readable rubric plus reviewer skill (§12) | 3, 7 |
| D57 | Gates before rubric, both recorded (§12) | 7 |
| D58 | Evidence for every score (§12) | 3 |

---

## 4. Deliberately deferred or partly covered MUSTs

| Item | What v1 does | Reason |
|---|---|---|
| N01: property_manager, investor, mortgage, appraiser_inspector page sets | Enum accepted; intake marks the segment unsupported in v1, and check blocks until the operator acknowledges a manual build and review | Separate compliance areas: Reg Z and state NMLS ad rules, state wholesaling laws, rental fee laws. The research gives the investor module "off by default" and treats appraisers and mortgage as low priority or open questions |
| N50: rental all-in pricing (CA SB 478; FTC fees rule for short-term rentals) | Not built | Belongs with the property-manager segment; the sources are secondary ([S]) |
| N51: wholesaler disclosures | Not built | Investor module, off by default |
| N46: pixel opt-in path with consent banner; CCPA module (SHOULD) | Pixels are prohibited by the schema in v1. That is stricter than the MUST, so the MUST is met by prohibition | The opt-in path is only needed once a client wants ad pixels |
| N20: `api` (RESO Web API) mode (SHOULD) | Not built | Needs an MLS licence and credentials, and paid feeds |
| D26/D30/D31: interactive map and desktop split list+map view | List with URL filters, static-map image and "Open in Maps" link | Manual inventories are small and IDX vendors supply map search. Map tiles raise usage-policy questions |
| D55: commercial-use hosting | Documented in `re-handoff` and `knowledge/ops/hosting.md`; the operator confirms terms (Cloudflare commercial terms are [unverified] in the design report) | No deploys allowed for agents |
| SHOULDs: Spanish copy variants, Git-based CMS config, extra CRM adapters, calibration agreement statistics | Not built | Outside v1 scope; listed for a v2 roadmap |

---

## 5. Risks (including views on the chosen form)

- **R1 (blocking): no browser runtime here.** On 2026-12-15:
  - the agent proxy refused `cdn.playwright.dev` and `playwright.download.prss.microsoft.com`
  - `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers` does not exist
  - only `chromedriver` and the `playwright` library are installed globally
  - AGENT-RULES allows installs only from npm and PyPI

  axe, computed-style prominence, reflow, text spacing, first-screen checks, keyboard tests and screenshots all need a real Chromium. Options for Ricky or the orchestrator:
  - (a) allow the Playwright browser download host
  - (b) evaluate a Chromium build distributed through the npm registry
  - (c) allow an OS package install
  - (d) run browser gates only on Ricky's own machine, with this sandbox running static checks and reporting `BROWSER-SKIPPED` as a blocker

  This must be decided (ADR-0001) before Phase 3. The roadmap never allows browser checks to pass silently.
- **R2: Agent Skills portability.** Skills that point at shared `knowledge/` and `data/` files are not self-contained plain skills. Fix: `re-engine export-skills` (Phase 7) copies references in. Plugin use keeps one shared source.
- **R3: Plugin install footprint.** Installing the plugin does not install npm dependencies. Skills must include a first-run `npm ci` in the engine directory. Astro, sharp and Playwright are heavy. Publishing the CLI to npm would avoid this but is not allowed, since nothing may be public.
- **R4: Legal accuracy and drift.** Mitigations:
  - primary-only blockers
  - secondary rules become `confirm`, unverified become `info`
  - verify notes on every rule
  - `data stale` at 90 days (quarterly re-verification, as the niche report suggests)
  - a broker checklist on every release
- **R5:** Sharing Zod schemas with Astro (Phase 1 spike).
- **R6:** A new house look. Six directions plus a few recipes could themselves become a recognizable default. Counters: the required signature move, the distinctiveness rubric score of at least 4, and per-site recipe choice.
- **R7:** False positives in the fair-housing and slop rules. Counters: warn versus block tiers, guard tests, and justified suppressions for design rules only.
- **R8:** Phases 2 and 3 are heavy. Split lines are given in each phase. Moving work across a split line needs the judge's acceptance in that phase's review.
- **R9:** Consent records depend on the CRM or webhook; there is no database. Delivery fails loudly and the form offers call or text instead.
- **R10:** Lab performance is noisy in a sandbox (median of 3; threshold drift recorded).
- **R11:** Fictional license numbers could match real ones. Counters: the `fixture: true` marker, the FIXTURE-CONTENT release blocker, 555-01xx phone numbers and `.test` domains.
- **R12:** Astro platform churn (Astro joined Cloudflare on 2026-01-16). Counters: pin 7.x, static output only.
- **Overall view of the chosen form:** no strong objection. Plugin plus template plus CLI is the right shape. R1 is the only item that can stop work.

---

## 6. Definition of done (whole engine)

1. All 7 phases are merged into `main` after the run spec's review loop (Phase 1: `VERDICT: CLEAN` under the earlier loop; Phases 2 to 7: ✅ or a light-review pass), logged in PROGRESS.md, with the `engine/` snapshot and `engine.bundle` synced. (Amended 2026-12-15, D-009.)
2. From a fresh clone, all of these exit 0, with no network calls made by any test:
   - `npm ci && npm test && npm run test:browser && npm run test:e2e`
   - `claude plugin validate .`
   - `re-engine data validate`
3. Both demo sites pass `re-engine check`, and fail `--release` only on FIXTURE-CONTENT. Each has a review JSON that passes `review validate`.
4. Every MUST in section 3 is implemented and tested, or listed in section 4 with its reason.
5. Every data and knowledge file:
   - has sources, `last_verified` or `last_checked`, confidence and a verify note
   - keeps every [UNVERIFIED] item from the research marked as unverified
   - has no rule that blocks on a non-primary source
6. Client sites scaffolded by `re-engine new` build on their own, without the engine repo (portability test).
7. All 10 skills pass the skills lint. `export-skills` output is self-contained. A recorded workflow dry run produced a passing site.
8. The MCP server starts over stdio from the plugin's `.mcp.json`; its client test passes; every `re-engine` command has an MCP tool or a CLI-only reason (section 1.8, added 2026-12-15, D-008).
9. DEPENDENCIES.md lists every dependency. There are no paid services, accounts, public repos or deploys. Lovable is not used.

---

## 7. Decisions needed from the orchestrator or Ricky

1. **The browser runtime (R1).** Needed before Phase 3.
2. **Who approves direction briefs in autonomous runs:** the operator, or a review agent scoring against the rubric. This is an open question in the design report; the roadmap supports both through the brief's `approved_by` field.
3. **Optional direction G (rural):** include in Phase 4 or leave for v2.

(End of roadmap)
