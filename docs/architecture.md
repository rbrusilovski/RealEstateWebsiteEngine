# Architecture

This adapts sections 1.1 to 1.6 (and the MCP server of section 1.8) of `docs/research/roadmap.md` to the
layout that exists at the end of Phase 2. Items marked *(Phase N)* for a later phase do not exist yet;
nothing later is stubbed in code. Directories marked *(Phase 2)* were added in Phase 2.

## 1.1 Repo layout

```
website-engine/
  .claude-plugin/plugin.json      plugin manifest (validated by `claude plugin validate .`)
  .mcp.json                       declares the engine's MCP server (`website-engine`, stdio, started
                                  with `node ${CLAUDE_PLUGIN_ROOT}/packages/mcp/bin/re-engine-mcp.js`)
  data/
    engine/core-rules.yaml        metadata for every rule the CLI emits
    schema/                       generated JSON Schemas: data-file, rule, source, knowledge-frontmatter
    compliance/                   (Phase 2) compliance rule data: states/<CODE>.yaml for CA, TX, FL,
                                  NY, WA and states/_unsupported.yaml (federal-only profile);
                                  federal.yaml; fair-housing-terms.yaml (term list and FH-* rules);
                                  realtor-marks.yaml and nar-code.yaml (REALTOR® marks, NAR Art. 12,
                                  sold claims, listing status labels and staleness);
                                  reg-z-triggers.yaml (Reg Z mortgage ad trigger terms and
                                  rate statements);
                                  consent.yaml (SMS consent markup on lead forms);
                                  mls/_strict-default.yaml (strict default MLS profile and the IDX
                                  display rules) and mls/example-nnrmls.yaml (example profile)
    quality/                      (Phase 3) quality rule data
  knowledge/                      README and compliance/ (Phase 2: ten notes explaining every
                                  compliance rule, linked both ways by rule_ids and the rules'
                                  knowledge paths)
  packages/
    schema/                       @website-engine/schema: Zod factories for content, intake, brief,
                                  suppressions and data files; json/ holds exported JSON Schemas
    cli/                          @website-engine/cli: bin/re-engine.js, src/api.js (programmatic API,
                                  @website-engine/cli/api), src/{commands,checks,data,dist,
                                  site,suppressions,acknowledgments,reporters,model,rules,io,util},
                                  src/checks/compliance/ (Phase 2: one compliance.<area> plugin per
                                  file, markup.js helpers), src/reporters/broker-checklist.js,
                                  schema/report.schema.json
    mcp/                          (Phase 2) @website-engine/mcp: bin/re-engine-mcp.js, src/server.js
                                  (stdio MCP server, zero dependencies, ADR-0005), src/tools/ (tool
                                  registry: one tool per CLI command over @website-engine/cli/api, the
                                  read-only lookup tools in lookup.js, cli-only.js)
    lead-handler/                 (Phase 6)
  scripts/
    export-json-schemas.js        `npm run schemas:export` / `schemas:check`
    acceptance/phase-1.sh         Phase 1 acceptance commands (A1-A10)
    acceptance/phase-2.sh         Phase 2 acceptance checks (B1-B15, one or more per roadmap criterion);
                                  `npm run acceptance` runs both
  test/
    setup/no-network.js           blocks non-loopback network in every test run
    helpers/                      CLI runner, fixture copy, temporary engine roots, Ajv
    fixtures/                     clients/ (harbor-solo-tx and one client per Phase 2 state), compliance/
                                  (team-name case table), content-invalid/, data/, html/ (minimal, core/,
                                  compliance/), knowledge/, suppressions/, tools/
    repo/                         repo-level tests (manifest, schemas, hygiene, dependencies, docs)
  docs/                           architecture.md, contracts/, decisions/ (ADR-0001..0005), research/
  template/                       (Phase 4)
  skills/  examples/              (Phase 7)
  DEPENDENCIES.md  CHANGELOG.md  README.md  package.json (npm workspaces)
```

`npm test` (and `npm run test:coverage`) runs `packages/*/test/**/*.test.js` and `test/repo/**/*.test.js`
only, always with the `test/setup/no-network.js` hook; the workspace `test` scripts run their own
package's tests with the same hook. `test/browser`, `test/template` and `test/e2e` (later phases) are not
part of `npm test`: `test/browser` runs under `npm run test:browser`, `test/e2e` under `npm run test:e2e`, and
Phase 4 must wire `test/template` into one of the three DoD scripts (`test`, `test:browser`, `test:e2e`).

Client sites live outside the engine repo; the harbor fixture under `test/fixtures/clients/` mirrors the
site layout that `re-engine new` *(Phase 4)* will write.

## 1.2 Plugin manifest

`.claude-plugin/plugin.json` holds `name`, `version`, `description`, `author` and `keywords`; it passes
`claude plugin validate .` and `test/repo/plugin-manifest.test.js`. `.mcp.json` at the plugin root
declares the engine's MCP server; the manifest gains no key for it, and the validator checks the file
and lists the server it provides (`docs/contracts/mcp.md`). Skills (`skills/<name>/SKILL.md`,
`re-` prefix) arrive with their phases.

## 1.3 How the parts connect

```
intake.yaml ──(packages/schema)──> re-engine intake validate   [+ compliance.team-name, state-support]
brief.yaml  ──(packages/schema)──> re-engine brief validate
site content (YAML/Markdown) ──> re-engine content validate     [+ content-validate plugins]
             └──> Astro content collections use the same Zod factories (ADR-0004; Phase 4 template)
dist/ ──> re-engine check dist --site <site>
           data/** loaded once (frozen DataSet) ─> rule registry ─> check plugins (core.*, compliance.*)
           ─> acknowledgments ─> suppressions ─> report.md / report.json (report.schema.json)
           with --site: "Rules to confirm" from data/compliance for the site's states and segment
           with --broker-checklist: <out-dir>/broker-checklist.md for the broker of record

re-engine commands ─┐
                    ├─> packages/cli/src/api.js (@website-engine/cli/api) ─> the same reports
MCP tools ──────────┘   (agent ─ .mcp.json ─> packages/mcp server, stdio JSON-RPC ─> tools/call)
MCP lookup tools ───────> api.js lookups (requirementsFor, checkTeamName, lintFairHousing, ruleInfo)
                          over the rule registry and the compliance check code; read-only
```

- One rule id appears in the rule data, the finding and the knowledge text (`knowledge/compliance/`).
- Compliance rules live under `data/compliance/` (federal, per-state profiles, MLS profiles, term lists,
  consent and Reg Z data), scoped by `applies_to` (states, `exclude_states`, segments, page kinds). Their
  severity follows their evidence (only `primary` rules may block); unverified, secondary, checklist-only
  and later-phase rules are listed under "Rules to confirm" and in the broker checklist, never dropped.
  Every compliance report and compliance MCP answer starts with "Compliance checklist for review by your
  broker of record. Not legal advice.".
- The CLI's own rules live in `data/engine/core-rules.yaml`; plugins may only report rules whose
  `check` names them.
- The MCP server (`packages/mcp`, declared in `.mcp.json`) holds no rules: each tool maps its arguments,
  calls the API and returns the CLI's JSON report; the lookup tools (`compliance_requirements`,
  `team_name_check`, `fair_housing_lint`, `rule_info`) answer from the same functions the checks use. Every CLI command has a tool or a CLI-only reason
  (`test/repo/mcp-registry.test.js`); see `docs/contracts/mcp.md`.
- Built pages mark what compliance checks verify (`data-re-*` attributes, the `re-page-kind` meta) as the
  compliance markup contract says (`docs/contracts/compliance-markup.md`); checks find the marks with
  `packages/cli/src/checks/compliance/markup.js`. Checks take scope (one ad, one listing card, a contact
  area, an altered image's container, a consent disclosure, a licensee's title) only from the scope marks
  (`docs/contracts/compliance-markup.md` § Scope marks); they never guess it from the page's structure.
  Outside the marks they read two fixed readings, the run and the whole page, and a verdict that depends on
  which reading applies is the rule's `-UNMARKED` confirm, never a silent pass (D-017, D-018). Finding
  contact points without marks (`tel:`/`mailto:` links, forms) is unchanged. The template must emit the
  marks from Phase 4, or its pages are held by those confirms.

## 1.4 Content model

Implemented in `packages/schema` (Phase 1). See `docs/contracts/content-model.md` for collections,
fields and the `TODO:` convention, `docs/contracts/intake-and-brief.md` for intake and brief, and
`docs/contracts/suppressions-and-acks.md` for suppressions and acknowledgments.

## 1.5 CLI shape

Commands: `data validate`, `data stale`, `intake validate`, `brief validate`, `content validate`,
`check`, `help`. Flags, exit codes and environment variables are in
`docs/contracts/cli.md`, which also documents the programmatic API (`@website-engine/cli/api`) that the
commands and the MCP server share; findings and reports in `docs/contracts/findings-and-reports.md`; the plugin
interface in `docs/contracts/check-plugins.md`. Phase 2 added the compliance plugins to `check`,
`intake validate` and `content validate`, and `check --broker-checklist` (requires `--site` and
`--out-dir`; writes `<out-dir>/broker-checklist.md`: any license state or segment the engine does not check,
then every applicable confirm rule and rule to confirm, with sources, verify notes, acknowledgment status and
a broker sign-off). Each command but `help` has an MCP
tool (`docs/contracts/mcp.md`). Later: browser
checks, `screenshots`, `review validate` *(Phase 3)*, `new` *(Phase 4)*, `export-skills` *(Phase 7)*.

## 1.6 End-to-end workflow

| Step | Support at the end of Phase 2 |
|---|---|
| 1 Intake | `intake.yaml` schema and `intake validate`, with team-name verdicts per state and the unsupported state or segment acknowledgment; MCP `team_name_check` and `compliance_requirements` |
| 2 Raw material | content collections with rights, sources and `TODO:` values |
| 3 Direction | `brief.yaml` schema and `brief validate`; approval recorded in the brief (ADR-0002) |
| 4 Scaffold | *(Phase 4)* `re-engine new` |
| 5 Content | `content validate` (schema, references, images, TODOs, fair-housing and staleness checks); MCP `fair_housing_lint` |
| 6 Build | *(Phase 4)* template build; spike evidence in ADR-0004 |
| 7 Gates | `check` with core HTML checks and the compliance checks (identity, license numbers, required links, license labels, REALTOR® marks, "free", Reg Z, fair housing, EHO, consent markup, IDX, sold role, altered images, staleness), suppressions and acknowledgments; "Rules to confirm" from the data |
| 8 Review | *(Phase 3)* screenshots and rubric review |
| 9 Release | `check --release`: fixture content, TODOs, human brief approval, stale compliance data that applies to the site; `check --broker-checklist` for the broker of record |
| 10 Handoff | *(Phase 7)* |
