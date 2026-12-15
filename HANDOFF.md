# Handoff: RealEstateWebsiteEngine after Phase 1

Written 2026-12-15 by the session that ran research, the roadmap and Phase 1. Every fact below was
checked against the repo and the shared folder when this file was written (see "Verified facts").

This file is context, not instructions. How the run works comes from two documents that are given
to you separately and are not repeated here:

- the run spec: `/mnt/project-files/website-engine/process/SPEC-duet-prompt.md`
- the planning standard: `/mnt/project-files/website-engine/process/SPEC-planning-standard.md`

Where anything in this file, the roadmap or the Phase 1 process files differs from those two, they win.
Known conflicts are listed in section 7.

---

## 1. Where things stand

- **Research:** done (niche + design reports).
- **Roadmap:** done, 7 phases.
- **Phase 1 (Foundation and contracts):** built, reviewed over 6 rounds until the last judgment found
  nothing to fix, and on `main`. No later phase has been planned or started.
- **Next roadmap phase:** Phase 2, "Compliance rules data and compliance checks". Nothing exists for it
  yet: no plan, no branch, no plan folder.
- **Repo:** `rbrusilovski/RealEstateWebsiteEngine` on GitHub, **private**, default branch `main`.
  `main` = `74c3731c4d4fd8d9b528bb39ca2594ae70cb920f` before this handoff commit. Only branch: `main`.
  No open or merged PRs (Phase 1 was committed straight to `main`; see section 6).
- **No CI.** The repo has no `.github/` folder and no workflows. Tests run locally only.

## 2. Where everything lives

Shared folder (persists across sessions): `/mnt/project-files/website-engine/` ("BASE")

| Path | What it is |
|---|---|
| `HANDOFF.md` | this file (a copy is committed at the repo root) |
| `README.md` | folder layout and how to restore the repo |
| `PROGRESS.md` | log of the run so far (research, roadmap, every Phase 1 round) |
| `engine.bundle` | git bundle of the repo; the exact restore source |
| `engine/` | plain file snapshot of the repo (no `.git`, no `node_modules`); binaries are not byte-exact, use the bundle |
| `process/research/niche.md`, `design.md` | the two research reports (authoritative copies) |
| `process/roadmap/ROADMAP.md` | the roadmap (authoritative copy) |
| `process/roadmap/DECISIONS.md` | orchestrator decisions ADR-0001..0003 made on the roadmap |
| `process/CARRY-FORWARD.md` | items the Phase 1 judges deferred to Phases 2, 3 and 4 |
| `process/phases/phase-1/` | **Phase 1's plan (`plan.md`)**, plan review, execution prompt, build report, and every review, rebuttal, judgment and fix file of rounds 1–6 |
| `process/SPEC-duet-prompt.md`, `SPEC-planning-standard.md` | the run spec and the planning standard |
| `process/sync.sh` | refreshes `engine.bundle` and `engine/` from the working copy (see section 8) |
| `PROCESS.md`, `process/AGENT-RULES.md`, `process/prompts/ROLE-PROMPTS.md` | how Phase 1 was run (history; section 6) |

Phase 1's plan lives at `/mnt/project-files/website-engine/process/phases/phase-1/plan.md`, in the
shared folder, **not in the repo**. It is a single file with tasks T1–T14 in 7 waves; it predates the
planning standard and stays as it is.

The repo (`/home/user/website-engine` in the old session; not persistent) also carries copies of the
research and roadmap in `docs/research/` (the roadmap copy has a one-line header saying the process copy
is authoritative).

**Restoring the working copy in a new container:**
`git clone /mnt/project-files/website-engine/engine.bundle /home/user/website-engine`, then
`git remote set-url origin https://github.com/rbrusilovski/RealEstateWebsiteEngine.git`, then
`npm ci`. Or clone from GitHub after attaching the repo to the session with `add_repo` (this session
did that; a new session has to do it again before it can push).

## 3. What the research found (the parts later phases lean on)

Full reports: `process/research/niche.md` (~10,400 words) and `design.md` (~11,900 words). Both tag
sources [P] primary, [S] secondary, [UNVERIFIED].

### Niche (small US real estate businesses), executive summary in short

1. The site is mostly a **verification** stop, not a lead source: NAR 2025 Profile, 43% of buyers found
   their agent by referral, 6% through a website. A referred visitor must see "real, local, proven"
   within seconds.
2. Every site needs a **data-driven compliance layer**: brokerage identity, license numbers, team-name
   rules, state-mandated homepage links (TX IABS and Consumer Protection Notice; NY Fair Housing Notice
   and Standard Operating Procedures), fair housing statement, privacy policy, SMS consent. States
   conflict (e.g. "associates" allowed in a CA team name, banned in TX and NY), so rules are per state.
3. **Listings follow the client's MLS**, not the engine: IDX attribution, MLS disclaimer, refresh,
   no modification, no confidential fields, no compensation offers. Treat MLS rules as a per-MLS profile.
4. Agents without a feed can show **their own listings and closed sales**, kept current
   (TX: status required on anything advertised 10+ days after closing).
5. **Fair housing is the biggest AI-copy risk:** describe the property and services, never the people;
   no demographic "who lives here" content; link schools to objective sources.
6. **Lead forms:** separate, unchecked, texts-only SMS consent checkbox with disclosure, linked privacy
   policy and terms (10DLC campaigns get rejected otherwise).
7. **Speed and indexability:** server-rendered pages on the agent's own domain; iframe/subdomain IDX
   is the top complaint.
8. **Generic copy is the main slop signal;** mass-produced neighborhood pages risk Google's scaled
   content and doorway spam policies.
9. **California AB 723:** altered or virtually staged listing photos need an adjacent disclosure and
   access to the original.
10. **Portability is a market gap:** a client-owned static site is a differentiator.

First-wave states the roadmap encodes: CA, TX, FL, NY, WA (niche §9 has the per-state table).
Niche §10 lists 13 **unverified items** that must stay marked unverified in data (e.g. EHO logo
mandates, NY reasonable-accommodation citation, NAR settlement FAQ numbers, NAR Nov-2025 MLS policy
repeals, 10DLC exact wording, AB 723 effective date). Niche §8 is the consolidated requirements list
(N01–N61 in the roadmap).

### Design (UI/UX and front-end craft), executive summary in short

1. "AI slop" is the training-data mean (Inter, indigo gradients, centered hero with pill badge and two
   buttons, three-card icon grid, uniform padding, fade-up on scroll, vague copy), and there is a
   **second wave** that appears once the first is banned (cream paper with terracotta accent, near-black
   with one acid accent, tracked all-caps eyebrows, "01/02/03" numbering, Fraunces / Instrument Serif /
   Space Grotesk / Geist). Because the generator is Claude, the second wave is the bigger risk.
2. The cure is a **direction chosen from the client's own material**: brand attributes → one art
   direction → tokens → components, with a written direction brief before any page code.
3. What buyers value (NAR 2025): photos 81%, property detail 77%, floor plans 57%, agent contact 44%,
   virtual tours 38%, neighborhood info 34%; 70% searched on mobile.
4. **Stack:** Astro, static output, plain CSS with custom-property tokens (OKLCH with sRGB fallbacks),
   no client JS by default, self-hosted WOFF2 fonts, Astro image pipeline, static host (Cloudflare
   Pages or Netlify; Vercel Hobby forbids commercial use). Lovable moved to TanStack Start in May 2026
   and is not part of the engine.
5. Quality is enforced twice: deterministic checks (CSS/DOM slop lint, axe-core, Lighthouse/CWV
   budgets, image and font audits) and a **rubric review of screenshots at three widths**.

Reusable artifacts inside design.md: Appendix (a) requirements (D01–D58 in the roadmap); Appendix (b)
**slop-tells table, 49 rows** (IDs like C1, severity P0/P1/P2, detection A = automated or R = rubric);
Appendix (c) **15-criterion review rubric**, scale 1/3/5, pass bar: no criterion below 3, mean ≥ 4.0,
criteria 1 and 2 ≥ 4, evidence required for every score. §2 describes **seven art directions A–G**
with OFL font pairs; G (rural) is deferred to v2 (ADR-0003), so the roadmap builds six.

## 4. The roadmap in brief

`process/roadmap/ROADMAP.md` (1,013 lines). Sections: 0 conventions (requirement IDs, severities,
legal-data confidence policy, exit codes, fixture rules), 1 architecture (repo layout, plugin manifest,
how parts connect, content model, CLI, workflow), 2 phases, 3 traceability of every MUST to a phase,
4 deferred MUSTs, 5 risks R1–R12, 6 whole-engine definition of done, 7 decisions needed.

| Phase | Goal (roadmap wording, shortened) |
|---|---|
| 1 | Repo skeleton and the contracts every later phase plugs into, all tested. **Done.** |
| 2 | Encode the niche report's compliance rules as cited data (federal, CA/TX/FL/NY/WA, MLS profiles, fair-housing terms, REALTOR® marks, consent, Reg Z triggers) and check built HTML, content and intake against them. |
| 3 | Deterministic quality gates (static checks, browser harness, review rubric) tested on hand-written good and bad HTML, before the template exists, so the template is built to pass them. |
| 4 | Astro static template whose design system and chrome pass every Phase 2–3 gate, with six art directions and no single look. |
| 5 | Real estate component library for listings, proof and local content, following the design UX patterns and MLS and honesty rules. |
| 6 | Honest, accessible lead forms with correct SMS/call consent, a portable server-side handler with consent records, and the legal and accessibility pages. |
| 7 | The skills agents follow (10 skills, `re-` prefix), completed knowledge, a portable skill export, and two fictional demo sites (TX solo, CA team) built through the workflow as end-to-end tests. |

Why this order: the foundation and contracts first so every later piece plugs into tested interfaces;
compliance early because every template and copy skill depends on it (the niche report's explicit
recommendation); quality gates before the template so the template is built to pass them; skills and
demos last because they exercise everything. The roadmap marks Phases 2 and 3 as heavy and gives split
lines in each (risk R8).

Risks worth knowing before planning: R1 browser runtime (resolved, ADR-0001), R2 skills that point at
shared files are not self-contained (Phase 7 export), R3 plugin install doesn't install npm deps, R4
legal drift (primary-only blockers, 90-day staleness), R6 six directions could become a house look,
R7 false positives in fair-housing and slop rules, R10 noisy lab performance in a sandbox, R11
fictional license numbers matching real ones, R12 Astro churn (pin 7.x, static only).

## 5. What Phase 1 delivered (the interfaces Phase 2+ builds on)

Contracts are documented in the repo's `docs/contracts/` (cli, content-model, data-files,
findings-and-reports, intake-and-brief, check-plugins, suppressions-and-acks) and `docs/architecture.md`.

- **Form:** npm workspaces root (`packages/*`), Node ≥ 22.23.4, ESM plain JS with JSDoc, no build step.
  `package.json` and packages are `UNLICENSED` and `private`.
- **Plugin manifest:** `.claude-plugin/plugin.json` (name `website-engine`, version 0.1.0, author
  "Ricky", keywords, no skills yet). `claude plugin validate .` passes offline.
- **`@website-engine/schema`** (`packages/schema`): Zod 4 factories for content, intake, brief,
  suppressions and data files, plus exported JSON Schemas (`npm run schemas:check` fails on drift).
  ADR-0004: factories take the zod instance and `image()` (`createContentSchemas({ z, image })`) so the
  Phase 4 Astro template can pass `astro/zod`. The CLI depends on it through a `file:` link.
- **`re-engine` CLI** (`packages/cli/bin/re-engine.js`): `data validate`, `data stale`,
  `intake validate`, `brief validate`, `content validate`, `check`, `help`. Exit codes 0 pass,
  1 blocker or unacknowledged confirm, 2 usage or runtime error. Env: `RE_ENGINE_NOW` pins the clock,
  `RE_ENGINE_ROOT` sets the engine root, `RE_ENGINE_CHROMIUM` reserved for Phase 3.
- **Findings and reports:** severities blocker / confirm / warn / info; Markdown and JSON reporters
  (`report_version: 1`, schema in `packages/cli/schema/report.schema.json`); report sections include
  "Rules to confirm". Finding caps (100 per rule per root/file/page bucket, 1,000 per rule, 10,000 per
  run, applied after suppressions) with a `REPORT-TRUNCATED` finding. `safeParseBounded` turns a Zod
  stack overflow on huge inputs into one non-suppressible root blocker.
- **Suppressions and acknowledgments:** `suppressions.yaml` at the site root needs a justification;
  `non_suppressible` rules stay blocking; compliance findings cannot be suppressed; confirm findings are
  acknowledged in `site.yaml` → `compliance.acknowledged[]` (who, date, note); unused ones are reported
  (`SUPPRESSION-UNUSED`, `ACK-UNUSED`). Suppression globs use a linear matcher.
- **Rules:** `data/engine/core-rules.yaml` (version 4) holds metadata for the 42 rules the CLI emits
  (HTML-*, DIST-*, CHECK-*, CONTENT-*, INTAKE-SCHEMA, BRIEF-*, FIXTURE-CONTENT, RELEASE-DATA-STALE,
  DATA-*, KNOWLEDGE-FRONTMATTER, SUPPRESSION-*, ACK-UNUSED, REPORT-TRUNCATED, BROWSER-SKIPPED,
  BROWSER-UNAVAILABLE). Every finding a check emits must have a registered producer.
- **Data files:** envelope plus rule meta-schema (id, applies_to, severity, confidence, sources with
  P/S evidence labels, last_verified, verify_note). Confidence policy is enforced: only `primary` may
  block, `secondary` tops out at `confirm`, `unverified` is `info` and listed under "Rules to confirm".
  `data stale` flags anything older than 90 days. `data/compliance/` and `data/quality/` don't exist yet.
- **Check plugins:** plugin interface, registry and runner (`packages/cli/src/checks/`); Phase 1 ships
  only core HTML checks (parses, `lang`, one h1). `checks/browser-provider.js` is a stub that reports no
  runtime; `BROWSER-UNAVAILABLE` is a blocker, so browser checks never pass silently.
- **Fixtures:** `test/fixtures/clients/harbor-solo-tx/` (fictional TX solo agent: intake, brief,
  content, `fixture: true`), invalid-content and bad-data fixtures, `test/fixtures/html/`. Fixture rules:
  made-up names, 555-0100..0199 phones, `.test` domains, `fixture: true`; `FIXTURE-CONTENT` blocks
  `check --release`.
- **Tests:** `npm test` (node:test, every run under `test/setup/no-network.js`, which blocks non-loopback
  network) and `npm run test:coverage` (thresholds lines 85, branches 75, functions 85).
  `npm run acceptance` runs `scripts/acceptance/phase-1.sh`.
- **Knowledge:** `knowledge/README.md` only; knowledge files start in Phase 2.
- **Dependencies:** runtime zod 4.6.7, yaml 2.9.1, parse5 8.1.1; dev ajv 8.20.0, ajv-formats 3.0.1;
  all listed in `DEPENDENCIES.md`. `npm audit --omit=dev` reported 0 vulnerabilities.

## 6. How Phase 1 was run (history, not a pattern to repeat)

Phase 1 ran before the run spec and planning standard existed. It differs from them in these ways:

- Built and fixed directly on `main`; no phase branch, no PR. Each round's fixes were separate commits
  (`phase1 fix(Jn-k): …`).
- The boss agent wrote the code itself, because agents started with the Agent tool here cannot start
  agents of their own (see section 8).
- Reviews used their own format, described in `PROCESS.md` and `process/prompts/ROLE-PROMPTS.md`:
  three reviewers (fit, code, security) with IDs like `P1-R3-FIT-2`, severities blocker/major/minor/nit,
  a rebuttal file, a judgment ending in a CLEAN or FIXES REQUIRED verdict, and a fix list. There were no
  C-numbered charges, no project brief, no light review and no 🔴/🟡/✅ verdict.
- No decisions log or follow-ups file in the run spec's sense. Closest equivalents:
  `process/roadmap/DECISIONS.md` (ADRs), `process/CARRY-FORWARD.md` (deferred items), `PROGRESS.md`.
- The plan was one file of tasks, not the planning standard's stage/step structure.

Round results (tests pass/skipped at the end of each round's fixes):
build bf95d2a, 296 pass → R1 44 findings, 29 fixes, 778c58f, 358/1 → R2 14 fixes, a543397, 384/1 →
R3 4 fixes (unified finding caps), 55bef6f, 404/1 → R4 4 fixes (bounded schema validation),
e0c69ed, 416/1 → R5 1 fix, 74c3731, 417/1 → R6 one nit deferred, verdict CLEAN.
Lesson: reviewers keep finding smaller items each round, so rounds can run long on a phase of this size.

## 7. Known conflicts and gaps (facts for the next session to weigh)

1. **No MCP server in the roadmap.** The run spec says the engine combines a plugin, an MCP server and
   a knowledge base, and that the roadmap decides how the work splits between them. The roadmap (written
   before the run spec) plans a plugin with skills, knowledge, data, an Astro template and the
   `re-engine` CLI, and never mentions an MCP server. Nothing in Phase 1 depends on one either way.
2. **Process text inside the roadmap.** Roadmap §0 ("Every phase ends with: judgment `VERDICT: CLEAN`
   (PROCESS.md loop) … PROGRESS.md entry … `engine/` snapshot and `engine.bundle` synced") and §6 item 1
   describe the Phase 1 process. The run spec and planning standard govern process from Phase 2 on;
   the roadmap governs scope.
3. **The run spec's resume section is out of date.** It describes the run as "on Phase 1, review round
   3" with a Phase 1 PR. Actual state is section 1 above: Phase 1 finished and on `main`, no PR exists.
4. **Conventions of earlier rounds.** The run spec asks to keep earlier conventions for file locations,
   naming and branch names. Phase 1 used no branches; its process files sit in the shared folder under
   `process/`, not in the repo.
5. **Plan location.** The planning standard puts `phase<N>/` folders and `HUMAN_CHECKS.md` where
   Phase 1's plan lives, and also says plan files are committed on the phase branch. Phase 1's plan lives
   in the shared folder (`process/phases/phase-1/plan.md`), which is not in git.
6. **Carried-forward items** (`process/CARRY-FORWARD.md`), all from Phase 1 judgments:
   - Phase 2: scope `RELEASE-DATA-STALE` to rules that apply to the site and pin `RE_ENGINE_NOW` in
     release tests (data dated 2026-12-15 goes stale after 90 days); represent rules whose producer
     comes in a later phase, and build "Rules to confirm" and `--broker-checklist` from the site's state
     data; `intake validate` applies intake acknowledgments; a state exclusion in `applies_to` and page
     kinds for `applies_to.pages`; optional `mls.profile` in site and intake schemas; identity checks on
     `content/site/site.yaml` as well as intake; reword the fix line of CONTENT-/INTAKE-/BRIEF-/
     DATA-SCHEMA and KNOWLEDGE-FRONTMATTER for the overflow case, with a report test.
   - Phase 3: `DistFile.readText()` refuses binary files; binary consumers use `readBytes()`. Also
     (round 5 note) reword `BROWSER-UNAVAILABLE`'s fix text once the harness exists.
   - Phase 4: wire `test/template/**` into a definition-of-done script and update the architecture doc.
7. **Open questions nobody has answered:** the license (everything is `UNLICENSED`; the manifest has
   no `license` field); `plugin.json` author is "Ricky".

## 8. Environment facts and gotchas

- **Agents can't nest.** Agents started with the Agent tool in this environment do not get the Agent
  tool themselves. In Phase 1 that meant a boss agent could not start coding subagents. Agents of the
  Plan type are read-only: the roadmap agent couldn't write its file, so its output was extracted from
  the tool result.
- **Browser (ADR-0001):** Playwright's browser download hosts are refused by the proxy; the npm registry
  works. Verified on 2026-12-15: `@sparticuz/chromium` with `playwright-core@1.63.0` launches Chromium
  158.0.8127.0, reads computed styles and takes screenshots. Decided order: `RE_ENGINE_CHROMIUM` →
  Playwright-managed Chromium → `@sparticuz/chromium` (optionalDependency); never pass silently. That
  build has almost no system fonts, so tests must not rely on them. The probe lived in
  `/home/user/browser-probe` and is not persistent. Neither package is in the repo yet.
- **ADR-0002:** brief `approved_by` supports `operator` (default for client work) and `agent-rubric`
  (autonomous runs, demos); `check --release` warns when a client brief wasn't human-approved.
- **GitHub from this sandbox:** only `gh api` (REST) works; `gh pr`, `gh issue` and GraphQL are refused.
  PR creation and merging through REST were not exercised in Phase 1. The repo must be attached to the
  session (`add_repo`) before pushing; this session pushed with plain `git push origin main`.
- **Shared folder:** slow for many small files and not byte-exact for binaries (5 PNGs came back
  altered), so the bundle is the restore source. Never run `npm install` inside `/mnt/project-files`.
  `process/sync.sh` uses a tar pipeline (no `rsync` here) and excludes `node_modules`, `.git`, `dist`
  build outputs (anchored so `packages/cli/src/dist` source is kept), `.astro`, caches and tarballs.
- **Session restarts:** the old session's workers were restarted twice; progress survived because every
  step was written to the shared folder first.
- **Test runtime** is about 30–45 s; the suite also passes with a shifted clock and an unusual TZ.
- **Commit identity used so far:** author `Claude <noreply@anthropic.com>` with a `Co-Authored-By`
  trailer.
- **Limits set by Ricky at the start of the task (still standing):** keep the repo private; no public
  deploys, accounts, paid services or Lovable credits.

## 9. Verified facts (checked 2026-12-15 while writing this file)

- `git ls-remote origin main` → `74c3731c4d4fd8d9b528bb39ca2594ae70cb920f` (before this commit).
- `npm test` → tests 418, pass 417, fail 0, skipped 1 (the skipped test needs a non-root user to check
  file-permission errors).
- `process/phases/phase-1/judgment-6.md` ends with `VERDICT: CLEAN`.
- `re-engine --help` lists exactly the seven commands in section 5.
- `data/engine/core-rules.yaml`: version 4, 42 rule ids.
- No `.github/` directory; branches: `main` only.
