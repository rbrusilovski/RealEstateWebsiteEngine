# Architecture

This adapts sections 1.1 to 1.6 of `docs/research/roadmap.md` to the layout that exists at the end of
Phase 1. Items marked *(Phase N)* do not exist yet; nothing later is stubbed in code.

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
                                  reg-z-triggers.yaml (Reg Z mortgage ad trigger terms);
                                  consent.yaml (SMS consent markup on lead forms);
                                  mls/_strict-default.yaml (strict default MLS profile and the IDX
                                  display rules) and mls/example-nnrmls.yaml (example profile)
    quality/                      (Phase 3) quality rule data
  knowledge/                      README and compliance/ (ten notes explaining every compliance rule,
                                  linked both ways by rule_ids and the rules' knowledge paths)
  packages/
    schema/                       @website-engine/schema: Zod factories for content, intake, brief,
                                  suppressions and data files; json/ holds exported JSON Schemas
    cli/                          @website-engine/cli: bin/re-engine.js, src/api.js (programmatic API,
                                  @website-engine/cli/api), src/{commands,checks,data,dist,
                                  site,suppressions,acknowledgments,reporters,model,rules,io,util},
                                  schema/report.schema.json
    mcp/                          @website-engine/mcp: bin/re-engine-mcp.js, src/server.js (stdio MCP
                                  server, zero dependencies, ADR-0005), src/tools/ (tool registry, one
                                  tool per CLI command over @website-engine/cli/api; cli-only.js)
    lead-handler/                 (Phase 6)
  scripts/
    export-json-schemas.js        `npm run schemas:export` / `schemas:check`
    acceptance/phase-1.sh         Phase 1 acceptance commands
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
intake.yaml ──(packages/schema)──> re-engine intake validate   [+ intake-validate plugins, Phase 2]
brief.yaml  ──(packages/schema)──> re-engine brief validate
site content (YAML/Markdown) ──> re-engine content validate     [+ content-validate plugins]
             └──> Astro content collections use the same Zod factories (ADR-0004; Phase 4 template)
dist/ ──> re-engine check dist --site <site>
           data/** loaded once (frozen DataSet) ─> rule registry ─> check plugins (core.*, Phase 2+ areas)
           ─> acknowledgments ─> suppressions ─> report.md / report.json (report.schema.json)

re-engine commands ─┐
                    ├─> packages/cli/src/api.js (@website-engine/cli/api) ─> the same reports
MCP tools ──────────┘   (agent ─ .mcp.json ─> packages/mcp server, stdio JSON-RPC ─> tools/call)
```

- One rule id appears in the rule data, the finding and the knowledge text (`knowledge/compliance/`).
- The CLI's own rules live in `data/engine/core-rules.yaml`; plugins may only report rules whose
  `check` names them.
- The MCP server (`packages/mcp`, declared in `.mcp.json`) holds no rules: each tool maps its arguments,
  calls the API and returns the CLI's JSON report. Every CLI command has a tool or a CLI-only reason
  (`test/repo/mcp-registry.test.js`); see `docs/contracts/mcp.md`.
- Built pages mark what compliance checks verify (`data-re-*` attributes, the `re-page-kind` meta) as the
  compliance markup contract says (`docs/contracts/compliance-markup.md`); checks find the marks with
  `packages/cli/src/checks/compliance/markup.js` and fall back to heuristics on unmarked pages. The
  template renders the marks from Phase 4.

## 1.4 Content model

Implemented in `packages/schema` (Phase 1). See `docs/contracts/content-model.md` for collections,
fields and the `TODO:` convention, `docs/contracts/intake-and-brief.md` for intake and brief, and
`docs/contracts/suppressions-and-acks.md` for suppressions and acknowledgments.

## 1.5 CLI shape

Phase 1 commands: `data validate`, `data stale`, `intake validate`, `brief validate`,
`content validate`, `check`, `help`. Flags, exit codes and environment variables are in
`docs/contracts/cli.md`, which also documents the programmatic API (`@website-engine/cli/api`) that the
commands and the MCP server share; findings and reports in `docs/contracts/findings-and-reports.md`; the plugin
interface in `docs/contracts/check-plugins.md`. Phase 2 adds `check --broker-checklist`. Later: browser
checks, `screenshots`, `review validate` *(Phase 3)*, `new` *(Phase 4)*, `export-skills` *(Phase 7)*.

## 1.6 End-to-end workflow

| Step | Phase 1 support |
|---|---|
| 1 Intake | `intake.yaml` schema and `intake validate`; team-name and state checks *(Phase 2)* |
| 2 Raw material | content collections with rights, sources and `TODO:` values |
| 3 Direction | `brief.yaml` schema and `brief validate`; approval recorded in the brief (ADR-0002) |
| 4 Scaffold | *(Phase 4)* `re-engine new` |
| 5 Content | `content validate` (schema, references, images, TODOs) |
| 6 Build | *(Phase 4)* template build; spike evidence in ADR-0004 |
| 7 Gates | `check` with core HTML checks, suppressions and acknowledgments |
| 8 Review | *(Phase 3)* screenshots and rubric review |
| 9 Release | `check --release`: fixture content, TODOs, human brief approval, stale data; broker checklist *(Phase 2)* |
| 10 Handoff | *(Phase 7)* |
