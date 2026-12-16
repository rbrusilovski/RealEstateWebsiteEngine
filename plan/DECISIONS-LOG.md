# Decisions log

Every judgment call the orchestrator made instead of asking Ricky, plus one line per issue research loop.
Newest at the bottom. Format: `D-<n> — <date> — <phase> — <decision> — <reasoning>`.

Governing documents: the run spec (`process/SPEC-duet-prompt.md` in the project's shared folder) and the
planning standard (`process/SPEC-planning-standard.md`). The roadmap (`docs/research/roadmap.md`, copy of
the shared folder's `process/roadmap/ROADMAP.md`) governs scope.

## Entries

- **D-001 — 2026-12-15 — resume note.** A fresh orchestrator session started at 12:38 UTC. State found:
  `main` = `5a019f3` (Phase 1 plus HANDOFF.md); only branch `main`; no PRs ever opened; no `.github/`, no CI.
  Phase 1 finished under the earlier process (6 review rounds, `process/phases/phase-1/judgment-6.md` ends
  `VERDICT: CLEAN`). Re-checked here: `npm ci` clean, `npm test` 418 tests, 417 pass, 1 skipped, 0 fail.
  The run spec's resume section ("Phase 1, review round 3", a Phase 1 PR) describes an earlier moment and is
  out of date. Picking up at roadmap Phase 2, step 4a (planner). Phase 1 is not redone and gets no PR,
  because Ricky's 11:02 UTC message asked for Phase 1 to finish under the old process and the fresh session
  to start after it.
- **D-002 — 2026-12-15 — all phases — where plan files and logs live.** The planning standard puts
  `phase<N>/` folders and `HUMAN_CHECKS.md` "where Phase 1's plan lives" and also says to commit plan files
  on the phase branch. Phase 1's plan sits in the shared folder, outside git, so both can't hold. Choice:
  `plan/` at the repo root (`plan/phase<N>/`, `plan/HUMAN_CHECKS.md`), committed on each phase branch, so
  plans ship with their PR and reviewers see them. This decisions log and `plan/FOLLOW-UPS.md` live beside
  them. The shared folder's `engine/` snapshot (synced after each phase) mirrors them. Phase 1's plan stays
  where it is, untouched.
- **D-003 — 2026-12-15 — all phases — where review records live.** The run spec says to save each round
  "wherever earlier rounds saved theirs": the shared folder's `process/phases/phase-<N>/`. Phase 2+ rounds
  go to `process/phases/phase-<N>/round-<K>/` (brief, charges R1–R3, charge index, defense, rulings,
  verdict report), with issue-research reports in `process/phases/phase-<N>/research/`.
- **D-004 — 2026-12-15 — all phases — who plays the boss.** Agents started with the Agent tool here
  can't start agents of their own (verified in Phase 1, HANDOFF §8), so a boss agent can't spawn coding
  subagents. Conservative reading of the spec: this orchestrator session plays the boss role (splits the
  execution prompt into tasks, dispatches coding subagents, checks their output, re-dispatches, opens the
  PR, owns the defense, starts the issue research loop) and writes no code itself. All building and every
  review fix is done by coding subagents. Because this session keeps the whole run in one context, the
  boss's defense file is drafted by a helper agent under the boss's instructions (charges, plan, decisions
  and code paths given) and checked by the boss before the judge sees it; it is marked
  `Defense: boss (drafted by helper)`.
- **D-005 — 2026-12-15 — all phases — CI.** The repo has no CI. Adding GitHub Actions to a private repo
  spends Actions minutes, which edges toward a paid service, so none is added. Instead, at each review
  round the boss runs the full local suite (`npm ci`, `npm test`, coverage, schemas check, acceptance,
  `claude plugin validate .`) at the recorded head SHA and gives the output to reviewers as the CI status.
  "Can't judge yet" applies if that suite wasn't run at the reviewed SHA.
- **D-006 — 2026-12-15 — all phases — branch names and merge style.** No earlier PRs exist to copy.
  Branches are `phase-<N>`. PRs merge with a merge commit (keeps each step's and each fix's commit
  visible and nothing is rewritten). PRs are opened through `gh api` REST, the only GitHub route that works
  from this sandbox.
- **D-007 — 2026-12-15 — all phases — license.** Everything stays `UNLICENSED` and private, as Phase 1
  left it. Choosing a license is Ricky's call and nothing in the run needs one.
- **D-008 — 2026-12-15 — roadmap — MCP server gap.** The run spec says the engine combines a Claude Code
  plugin, an MCP server and a knowledge base, with the roadmap deciding the split. The roadmap had no MCP
  server. Added roadmap §1.8 (MCP server: a thin stdio adapter over the same functions as the CLI, with
  lookup, validate and check tools, a CLI/MCP registry cross-check, an ADR for SDK vs zero-dependency
  stdio), plus Phase 2 scope, deliverables, acceptance and split line, a rule that Phases 3–7 add a tool for
  each new command, a Phase 7 skills-lint line, §1.1 layout lines and a DoD item. Put in Phase 2 because the
  compliance lookups are the tools agents most need and the cross-check keeps later phases honest; the
  split line lets the lookup tools move to Phase 3 if Phase 2 runs over.
- **D-009 — 2026-12-15 — roadmap — process wording.** Roadmap §0 ("Every phase ends with judgment
  `VERDICT: CLEAN` (PROCESS.md loop)") and §6 item 1 described Phase 1's process. Amended to say Phases 2–7
  end with the run spec's ✅ (or light-review pass) and a merged PR. The other end-of-phase items
  (PROGRESS.md entry, snapshot and bundle sync, DEPENDENCIES.md) stay.
- **D-010 — 2026-12-15 — follow-ups seeded.** `process/CARRY-FORWARD.md` items from Phase 1's judgments
  copied into `plan/FOLLOW-UPS.md` under the phase that owns them; each Phase 2 planner must account for
  them.
- **D-011 — 2026-12-15 — IDX rules defined once.** Step 5.1's builder stopped: the plan put the same IDX rule ids in two MLS profiles, but rule ids are unique across all data (`DATA-DUPLICATE-ID`). Options were (A) rules in `_strict-default.yaml` only with per-profile header values, (B) per-MLS rule ids, (C) load only the selected profile's rules. Chose A: no loader or contract change, the plugin needs no edit per new MLS, and every profile gets the strict default's severity (the more conservative call). Plan revision logged in `plan/phase2/PLAN.md`.
- **D-012 — 2026-12-15 — TX listing-status rule gets its own id.** Step 5.4's builder stopped: the plan defined `LISTING-STATUS-STALE` in both `states/TX.yaml` and a general file (`DATA-DUPLICATE-ID`). Chose the state-prefixed pattern Step 5.3 used for CA (`TX-LISTING-STATUS-STALE` in TX.yaml, general rule with `exclude_states: [TX]`): it keeps the TX rule cited to TX law in the TX file and keeps the state-prefix convention; only expected rule ids change. Plan revision logged in `plan/phase2/PLAN.md`.
- **D-013 — 2026-12-16 — Ricky approved parallel execution of independent steps and review fixes.** Ricky's message (00:36 UTC, answering the coordinator's offer: "yes, implement this") replaces one-step-at-a-time execution. Independent board steps (no shared files, no dependency on another's output) run at the same time, each with its own coding subagent in a separate git worktree off the phase branch; each is merged back and its own test plus the full suite run on the merged result before `[x]`. Review fix lists are split into groups touching different files, one subagent per group at once; merge, full suite once, then the next round. Every gate stays. Dated amendment added at the top of the planning standard's Executing section (`process/SPEC-planning-standard.md`). First applied to the open round-1 fixes (items 3–7).
- **D-014 — 2026-12-16 — phase 2 — Reg Z rate statements are held for the broker, not blocked.** Issue research
  loop on the round-2 research request (C1, pre-existing; `process/phases/phase-2/round-2/research-regz-rate/`
  findings and implementer verdict "Valid"). 12 CFR §1026.24(c) requires a stated rate of finance charge in an
  ad to be stated as an APR; a rate is not a §1026.24(d) trigger, and comment 2(a)(2)-1.ii.E makes
  market-research or educational material that does not solicit business a non-ad, which the text alone cannot
  tell from an ad. Conservative call: new rule `REGZ-RATE-NO-APR`, severity `confirm` (acknowledgeable;
  `confidence: primary`), every page kind, one finding per block after `REGZ-TRIGGER` and `REGZ-TERM-MENTION`,
  so no existing blocker changes and market commentary is never an unacknowledgeable false positive; a confirm
  still fails `check` until the broker of record acknowledges it. A blocker, or a blocker narrowed by page kind
  or by offer wording, was rejected for now. The rule cites the CFPB primary sources directly; the niche report
  (§4.9 finding), N49's wording ("MUST block mortgage payment/rate examples") and the roadmap are left as they
  are; the wording questions are queued for Ricky (D-015).
- **D-015 — 2026-12-16 — phase 2 — N49 is met for a rate stated alone by a confirm that holds the site.** Review
  round 3 C2 (should-fix, upheld): D-014 left the N49 reading open. The call: N49's "MUST block … rate examples"
  is met for a rate stated alone by `REGZ-RATE-NO-APR`, a `confirm` that fails `check` (exit 1) until the broker
  of record acknowledges it (roadmap §0). A blocker is rejected because comment 2(a)(2)-1.ii.E makes rate
  commentary that does not solicit business a non-ad, which text cannot tell apart, and a blocker cannot be
  acknowledged. Severity and confidence unchanged. A3 reading for research-loop facts: a research-loop record
  whose sources carry `evidence_label: P` is the [P] trace for a fact the niche report does not quote (here
  `round-2/research-regz-rate/findings.md`; the CFPB §1026.24 page is the niche §4.9 [P] URL). `niche.md`, N49 and
  the roadmap are unchanged; two wording questions are queued under "Open questions for Ricky" in FOLLOW-UPS.md.
- **D-016 — 2026-12-16 — phase 2 — a lone list or paragraph that holds the whole body stays page-wide.** Round 3
  fix 3 (C12) said a lone line block is never a wrapper. Taken literally it breaks round-1 fix C1's assertion
  that `<body><ul><li>…</li></ul></body>` scopes each item on its own, and would make the whole list one Reg Z
  scope (looser). Conservative call: a lone `ul`/`ol`/`dl`/`p`/`blockquote` is not a wrapper anywhere below
  `<body>`, but one directly under `<body>` stays page-wide, so the judged shape (`c12`, a list inside main's
  container) is fixed and no existing test is weakened. Round 4 reviewers check this reading.
