# Stage 1: MCP server foundation (validate and check tools)

**End-user goal:** an agent using the plugin can call `intake_validate`, `brief_validate`,
`content_validate`, `data_validate` and `check` on the engine's MCP server and get, in one tool call, the
same JSON report and exit status the `re-engine` CLI produces, instead of shelling out and parsing text.
**Validation:** a test reads `.mcp.json`, starts the server exactly as Claude Code would (stdio, with
`${CLAUDE_PLUGIN_ROOT}` set to the repo), sends `initialize`, `tools/list` and one `tools/call` per tool
against the harbor fixture, and compares the `check` result to `re-engine check --format json` on the same
inputs; `claude plugin validate .` still exits 0 and the registry cross-check passes.
**Testing layer:** AUTONOMOUS
**Depends on:** Roadmap Phase 1 (merged on `main`). Independent of Stages 2–5.

## Step 1.1: ADR-0005 and the stdio server core
- **Goal:** the engine has an accepted ADR choosing how the MCP server is built and a `packages/mcp`
  workspace whose server answers `initialize`, `ping` and `tools/list` over stdio.
- **Deliverables:**
  - `docs/decisions/ADR-0005-mcp-server.md`: options (a) `@modelcontextprotocol/sdk` (1.32.2 on
    2026-12-15, 17 runtime dependencies) and (b) a minimal zero-dependency newline-delimited JSON-RPC 2.0
    stdio implementation; the decision, the protocol version(s) supported, error codes used, and how the
    client test stays independent of the server code; how risk R3 applies (the plugin's npm
    dependencies not installed): the server still answers `initialize` and `tools/list`, and a tool call
    returns `isError: true` telling the operator to run `npm ci` in the plugin root (tool handlers load
    the CLI API lazily); `Status: Accepted`.
  - `packages/mcp/package.json` (`@website-engine/mcp`, private, UNLICENSED, `type: module`, Node ≥ 22.23.4,
    `bin: { "re-engine-mcp": "bin/re-engine-mcp.js" }`, `file:` dependency on `@website-engine/cli`).
  - `packages/mcp/bin/re-engine-mcp.js` and `packages/mcp/src/server.js` (transport, dispatcher with
    `initialize`, `notifications/initialized`, `ping`, `tools/list`, `tools/call`; unknown method gives
    JSON-RPC error -32601; malformed JSON gives -32700; logs only to stderr, never to stdout).
  - `packages/mcp/test/server.test.js` and a test client `packages/mcp/test/helpers/stdio-client.js`
    (spawns the bin with the no-network hook in `NODE_OPTIONS`, writes requests, reads responses by id).
  - `DEPENDENCIES.md` and `package-lock.json` updated (workspace link; any registry package the ADR adds);
    `test/repo/dependencies-doc.test.js` adds `packages/mcp/package.json` to its `pkgFiles` list.
- **Test case:**
  - Setup: `npm ci` at the repo root.
  - Action: `node --test --import ./test/setup/no-network.js packages/mcp/test/server.test.js`.
  - Expected: the spawned server returns a result for `initialize` naming `serverInfo.name`
    `website-engine` and a `protocolVersion` the ADR lists; `tools/list` returns `{ tools: [] }` or the
    tools present; `ping` returns `{}`; an unknown method returns error code -32601; a malformed line
    returns -32700 and the server keeps serving; stdout carries only JSON-RPC messages; in-process
    dispatcher tests cover the same cases.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] ADR-0005 exists with options, decision and `Status: Accepted`; `test/repo/docs.test.js` checks
        ADR-0002..0005 have a status line
  - [x] `DEPENDENCIES.md` lists every new package (or states that none was added) and
        `test/repo/dependencies-doc.test.js` passes; `npm audit --omit=dev` recorded
  - [x] No regressions: the regression gate in PLAN.md Conventions passes
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js packages/mcp/test/server.test.js`: exit 0,
    `# tests 21 # pass 21 # fail 0`. Spawned server: `initialize` → `serverInfo.name` `website-engine`,
    `protocolVersion` `2025-06-18` echoed (unsupported `1999-01-01` → `2025-11-25`, the newest the ADR
    lists); `tools/list` → `{ tools: [] }`; `ping` → `{}`; unknown method → -32601; malformed line →
    -32700 with id null, then `ping` still answered; every stdout line a JSON-RPC 2.0 response (6 lines
    for 5 requests + 1 parse error; the `notifications/initialized` got none); exit 0 on stdin end. R3:
    a copy of `packages/mcp` in an empty temp dir (no `node_modules`) answers `initialize` and
    `tools/list`; in-process, a handler importing a missing package returns `isError: true` with the
    `npm ci` hint. In-process dispatcher and `runStdio` tests cover the same cases plus -32600/-32602/-32603.
  - Regression gate: `npm test` exit 0 (`# tests 440 # pass 439 # fail 0 # skipped 1`, the skip is the
    existing root-only J1-19 test); `npm run schemas:check` exit 0 ("JSON Schemas up to date (16 files)");
    `re-engine data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`, no
    FAIL; `npm run test:coverage` exit 0 (all files 99.58 lines / 96.44 branches / 98.54 functions;
    `server.js` 100 / 95.35 / 100); `claude plugin validate .` exit 0 ("Validation passed").
  - `npm audit --omit=dev`: found 0 vulnerabilities. No registry package added; `npm install` changed
    the lockfile only by the `packages/mcp` workspace link; `npm ci` clean.
  - Real client: Claude Code 2.1.347 `claude mcp list` (temp `HOME`, server added at local scope) →
    `website-engine: ... √ Connected`; wire log in ADR-0005 (`server/discover` probe → -32601, then
    `initialize` 2025-11-25, `tools/list`).
  - Files: `docs/decisions/ADR-0005-mcp-server.md`, `packages/mcp/{package.json,bin/re-engine-mcp.js,
    src/server.js,test/server.test.js,test/helpers/stdio-client.js}`, `package-lock.json`,
    `DEPENDENCIES.md`, `test/repo/dependencies-doc.test.js` (adds `packages/mcp/package.json`),
    `test/repo/docs.test.js` (ADR-0002..0005 status lines; ADR-0005 options, Accepted, versions line);
    Conventions "docs in sync": `docs/architecture.md` (layout: `packages/mcp`, ADR-0001..0005),
    `README.md` (layout row).
- **Notes:**
  - Claude Code 2.1.347 speaks MCP revision 2026-07-28 first (`server/discover`) and falls back to the
    2025 `initialize` handshake on -32601; recorded in ADR-0005 with a follow-up trigger. No failed attempts.

## Step 1.2: Programmatic CLI API shared by both front ends
- **Goal:** every report-producing `re-engine` command has a function that returns its report object and
  exit code, and the CLI commands call those functions, so the CLI and the MCP server share one
  implementation.
- **Deliverables:**
  - `packages/cli/src/api.js`: `dataValidate`, `dataStale`, `intakeValidate`, `briefValidate`,
    `contentValidate`, `check`, each taking an options object (absolute paths, `now`, flags) and returning
    `{ report, exitCode }`; usage and engine errors are thrown as the existing `UsageError`/`EngineError`.
  - `packages/cli/src/commands/*.js` refactored to parse argv, call `api.js` and render; no behaviour change.
  - `packages/cli/package.json` `exports` adds `"./api": "./src/api.js"`.
  - `packages/cli/test/api.test.js`.
  - `docs/contracts/cli.md`: a "Programmatic API" section.
- **Test case:**
  - Setup: `npm ci`; harbor fixture `test/fixtures/clients/harbor-solo-tx`, `test/fixtures/html/minimal`,
    `RE_ENGINE_NOW=2026-12-15T12:00:00Z`.
  - Action: `node --test --import ./test/setup/no-network.js packages/cli/test/api.test.js`.
  - Expected: for each of the six commands, the API's report deep-equals the JSON the CLI prints with
    `--format json` for the same inputs (after removing `checks[].duration_ms`), and the API exit code
    equals the CLI exit code, on one passing and one failing input each.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] The existing CLI tests pass with no change to their files (`git diff --stat packages/cli/test`
        shows only `api.test.js` added)
  - [x] `docs/contracts/cli.md` documents the API and its error behaviour
  - [x] No regressions: regression gate passes, including the Phase 1 goldens untouched
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - Action `node --test --import ./test/setup/no-network.js packages/cli/test/api.test.js`: exit 0,
    `# tests 10 # pass 10 # fail 0`. For each of the six commands the API report deep-equals the
    child-process CLI's `--format json` stdout (after removing `checks[].duration_ms`) with equal exit
    codes, on a passing input (repo data defaults; harbor intake, brief, site; `check html/minimal --site
    harbor`) exit 0 and a failing one (`test/fixtures/data/bad-duplicate-id.yaml` for both data commands;
    malformed-YAML copies of harbor's intake and brief; harbor copy without `content/site`;
    `check html/core/no-h1`) exit 1; plus `--only`/`--no-browser`, explicit `now`/`engineRoot`, and every
    `UsageError`/`EngineError` path (CLI exit 2 for the same inputs).
  - `git diff --cached --stat packages/cli/test`: only `packages/cli/test/api.test.js | 174 +` (no existing
    test file changed); no golden file in the diff.
  - Regression gate: `npm test` exit 0 (`# tests 450 # pass 449 # fail 0`, 1 skipped = the existing
    root-only J1-19 test); `npm run schemas:check` exit 0 ("JSON Schemas up to date (16 files)");
    `re-engine data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`, no
    FAIL; `npm run test:coverage` exit 0 (all files 99.59 lines / 96.57 branches / 98.58 functions;
    `api.js` 100 / 99.26 / 100). `claude plugin validate .` not required (no `.claude-plugin/`, `.mcp.json`
    or `packages/mcp` change). No dependency added.
  - Files: `packages/cli/src/api.js` (new: `dataValidate`, `dataStale`, `intakeValidate`, `briefValidate`,
    `contentValidate`, `check` returning `{ report, exitCode }`; re-exports `UsageError`, `EngineError`,
    `DEFAULT_STALE_DAYS`); `packages/cli/src/commands/{common,data-validate,data-stale,intake-validate,
    brief-validate,content-validate,check}.js` (parse argv, check `--format`, call the API, render);
    `packages/cli/src/commands/{validate-shared,data-shared}.js` removed (their logic moved into `api.js`);
    `packages/cli/package.json` (`exports["./api"]`); `packages/cli/test/api.test.js`;
    `docs/contracts/cli.md` ("Programmatic API" section); Conventions "docs in sync":
    `docs/architecture.md` (layout row names `src/api.js`; §1.5 points to the API section).
- **Notes:**
  - API paths must be absolute (`UsageError` otherwise); optional `label`/`labels` keep the CLI's error
    messages naming the path as typed, so CLI behaviour is unchanged. The CLI keeps its argv-level checks
    (`--format`, `--days` text, `--only` parsing and the `--release` combinations) before calling the API;
    the API repeats the `--release` checks so MCP callers get the same usage errors.
  - First run of the action: 1 failure in my own new test (it used `--only html.basics`; the plugin id is
    `core.html-basics`); fixed the test, no code change.

## Step 1.3: Validate and check MCP tools
- **Goal:** the server exposes `data_validate`, `data_stale`, `intake_validate`, `brief_validate`,
  `content_validate` and `check` tools that call `@website-engine/cli/api` and return the CLI's JSON report.
- **Deliverables:**
  - `packages/mcp/src/tools/index.js` (tool registry: `name`, `description`, `inputSchema` (JSON Schema
    2020-12 object), `cliCommand` (the CLI command name, or `null` for a lookup tool that wraps no
    command, Step 6.5), `handler`) and `packages/mcp/src/tools/cli-only.js` (CLI commands with
    no tool and the reason; `help` at least).
  - `packages/mcp/src/tools/validate.js` and `packages/mcp/src/tools/check.js`: inputs are absolute paths
    (relative paths rejected with a tool error); results carry the report as JSON text content plus
    `structuredContent`, `isError: true` only for usage/engine errors (exit 2); `check` adds no file
    writes unless the caller passes `out_dir`.
  - `packages/mcp/test/tools.test.js`.
  - `DEPENDENCIES.md` note for the new `@website-engine/cli` workspace link.
- **Test case:**
  - Setup: `npm ci`; `RE_ENGINE_NOW=2026-12-15T12:00:00Z` in the spawned server's environment.
  - Action: `node --test --import ./test/setup/no-network.js packages/mcp/test/tools.test.js`.
  - Expected: `tools/list` lists the six tools; each tool called over stdio on the harbor fixture returns a
    report whose `kind` matches its command; `check` on `test/fixtures/html/minimal` with `site` =
    harbor returns a report deep-equal (after removing `checks[].duration_ms`) to the stdout of
    `re-engine check test/fixtures/html/minimal --site test/fixtures/clients/harbor-solo-tx --format json`
    with the same clock; a relative path and a missing directory each return `isError: true` naming the
    problem.
  - Pass signal: the test command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Tools contain no rule logic (each handler only maps arguments, calls the API and wraps the result)
  - [x] No regressions: regression gate passes, coverage thresholds met
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - `npm ci` exit 0. Action `node --test --import ./test/setup/no-network.js packages/mcp/test/tools.test.js`
    (no `RE_ENGINE_NOW` in the shell; the test pins it for the spawned server and the CLI): exit 0,
    `# tests 12 # pass 12 # fail 0`. Covers: `tools/list` lists the six tools; each tool over stdio on the
    harbor fixture returns its `kind` and a report deep-equal (minus `checks[].duration_ms`) to the CLI's
    `--format json` stdout with the same exit code, `check` on `html/minimal` + harbor included; a relative
    path and missing `dist`/site directories give `isError: true` naming the problem; `check` writes nothing
    without `out_dir` (empty temp cwd) and only `report.md`/`report.json` into `out_dir`; R3 copy without
    `node_modules` lists the tools and a call answers the `npm ci` text; a static test asserts the tool
    files import only `node:path`, each other and (lazily) `@website-engine/cli/api`.
  - Regression gate: `npm test` exit 0 (`# tests 462 # pass 461 # fail 0`, 1 pre-existing root skip);
    `npm run schemas:check` exit 0; `node packages/cli/bin/re-engine.js data validate` exit 0 (PASS);
    `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`; `npm run test:coverage` exit 0, all files
    lines 99.61 / branches 96.84 / functions 98.68, `packages/mcp/src/tools/*.js` 100/100/100;
    `claude plugin validate .` exit 0, `√ Validation passed`; `npm audit --omit=dev`: found 0 vulnerabilities.
    Tool input schemas also compiled in Ajv 2020-12 strict mode (manual check ahead of Step 1.4).
  - Files: `packages/mcp/src/tools/{index,validate,check,cli-only}.js`, `packages/mcp/bin/re-engine-mcp.js`
    (registers `TOOLS`), `packages/mcp/test/tools.test.js`, `DEPENDENCIES.md` (workspace-link note);
    outside the list: `packages/cli/src/api.js` (adds `writeReportFiles`, the CLI's `--out-dir` writer, so
    the tool's `out_dir` reuses it instead of re-implementing rendering), `docs/contracts/cli.md` (documents
    it; Conventions "docs in sync"), `packages/mcp/test/server.test.js` (Step 1.1 spawned test expected
    `tools/list` = `{ tools: [] }`; now asserts the six names, as its plan line allowed "or the tools present").
- **Notes:** Shared argument and result helpers live in `validate.js` (no extra module). Tools: inputs
  `data_validate {paths?}`, `data_stale {paths?, days?}`, `intake_validate {file}`, `brief_validate {file}`,
  `content_validate {site_dir}`, `check {dist, site?, only?, release?, browser?, out_dir?}`; unknown
  arguments are refused. `help` is the only CLI-only command.

## Step 1.4: Plugin `.mcp.json`, CLI/MCP registry cross-check, MCP contract
- **Goal:** the plugin declares the server, Claude Code's validator accepts it, and a repo test fails
  whenever a CLI command has neither an MCP tool nor a CLI-only reason or a tool's input schema is invalid.
- **Deliverables:**
  - `.mcp.json` at the repo root: `{ "mcpServers": { "website-engine": { "command": "node",
    "args": ["${CLAUDE_PLUGIN_ROOT}/packages/mcp/bin/re-engine-mcp.js"] } } }`.
  - `test/repo/mcp-registry.test.js`: every entry of `packages/cli/src/commands/index.js` `COMMANDS` maps
    to exactly one tool (`cliCommand`) or one `cli-only.js` entry with a reason of at least 20 characters;
    every tool `inputSchema` compiles in Ajv 2020-12 strict mode; tool names are unique snake_case; a
    tool's non-null `cliCommand` names a command in `COMMANDS` (tools with `cliCommand: null` are allowed).
  - `test/repo/mcp-plugin.test.js`: parses `.mcp.json`, substitutes `${CLAUDE_PLUGIN_ROOT}` with the repo
    root, spawns that command with the no-network hook, and runs `initialize`, `tools/list` and one
    `tools/call` (`data_validate` on the repo).
  - `docs/contracts/mcp.md` (tools, inputs, results, errors, write rule, CLI-only list, how later phases
    add a tool) and `docs/architecture.md` (§1.1 `packages/mcp`, `.mcp.json`; §1.3 diagram), with
    `test/repo/docs.test.js` listing `mcp.md`.
- **Test case:**
  - Setup: `npm ci`.
  - Action: `node --test --import ./test/setup/no-network.js test/repo/mcp-registry.test.js
    test/repo/mcp-plugin.test.js && claude plugin validate .`.
  - Expected: both tests pass; the validator prints a `Validating mcp:` line naming `.mcp.json`, no
    `mcpServers` error, and `Validation passed` (version 2.1.347 checks `.mcp.json` but does not list
    the servers it provides, so the spawn test above is what proves the declaration starts).
  - Pass signal: the combined command exits 0.
- **Completion criteria:**
  - [x] Test passes (pass signal observed)
  - [x] Cross-check proven to bite: the test file includes a case that feeds a fake command list with an
        unmapped command and asserts the check reports it
  - [x] `docs/contracts/mcp.md` and `docs/architecture.md` updated; docs test passes
  - [x] No regressions: regression gate passes, `test/repo/plugin-manifest.test.js` still passes (no
        `plugin.json` key added)
  - [x] Committed on `phase-2`
- **Status:** [x]
- **Evidence:**
  - `npm ci` exit 0. Action `node --test --import ./test/setup/no-network.js test/repo/mcp-registry.test.js
    test/repo/mcp-plugin.test.js && claude plugin validate .`: exit 0; tests `# tests 9 # pass 9 # fail 0`;
    validator: `Provides: > mcpServers: website-engine stdio node
    ["${CLAUDE_PLUGIN_ROOT}/packages/mcp/bin/re-engine-mcp.js"]`, no `mcpServers` error, `√ Validation passed`
    (see Notes on the `Validating mcp:` line).
  - Cross-check bites: `mcp-registry.test.js` runs a pure `crossCheck()` on the real registries (no problem)
    and on fake lists: an added command `review validate` with no tool gives exactly `command "review
    validate" has no MCP tool and no CLI-only reason`; also a command mapped twice, a reason under 20
    characters, a CLI-only entry naming no command, a non-snake_case name, a duplicate name, an unknown and a
    non-string `cliCommand`, and a schema Ajv 2020-12 strict refuses (`notAKeyword`); `cliCommand: null`
    tools are accepted. `mcp-plugin.test.js` spawns `node` + the substituted arg from an unrelated temp cwd
    with `CLAUDE_PLUGIN_ROOT` set, `initialize` → `website-engine` 2025-11-25, `tools/list` has the six
    tools, `data_validate {}` → kind `data-validate`, exit_code 0, not `isError`; server exits 0; stdout
    only JSON-RPC. Bite check by hand: pointing `.mcp.json` at `packages/mcpx/bin` → `# pass 0 # fail 2`
    (file restored).
  - Regression gate: `npm test` exit 0 (`# tests 471 # pass 470 # fail 0 # skipped 1`, the pre-existing
    root-only J1-19 skip; `plugin-manifest.test.js` passes, no `plugin.json` key added; `docs.test.js`
    passes with `mcp.md` listed); `npm run schemas:check` exit 0 ("JSON Schemas up to date (16 files)");
    `re-engine data validate` exit 0 (PASS); `bash scripts/acceptance/phase-1.sh` exit 0, `ALL PASS`, 0
    FAIL; `claude plugin validate .` exit 0. No `packages/*/src` change (coverage not required; the
    acceptance run's coverage line reads all files 99.61 / 96.84 / 98.68). No dependency added;
    `npm audit --omit=dev`: found 0 vulnerabilities.
  - Files: `.mcp.json`, `test/repo/mcp-registry.test.js`, `test/repo/mcp-plugin.test.js`,
    `docs/contracts/mcp.md`, `docs/architecture.md` (§1.1 `.mcp.json` and `packages/mcp/src/tools/`; §1.2
    `.mcp.json` sentence; §1.3 diagram of CLI and MCP over the API, plus a bullet), `test/repo/docs.test.js`
    (lists `mcp.md`); Conventions "docs in sync": `README.md` (layout row for `.mcp.json`).
- **Notes:**
  - Validator output differs from this step's Expected text: Claude Code 2.1.347 `claude plugin validate .`
    on the valid `.mcp.json` prints no `Validating mcp:` line; it lists the server under `Provides:`
    (`mcpServers: website-engine stdio node [...]`; `--json` gives `provides.mcpServers[0]` with name, type
    `stdio`, target `node`, args). The `Validating mcp: <dir>/.mcp.json` header appears only when the file
    has problems: on a temp copy with `{"mcpServers":{"x":{"args":5}}}` it printed `Validating mcp:
    /tmp/.../.mcp.json`, two `mcpServers.x.*` errors ("The plugin loader drops this server at load") and
    `× Validation failed`. So the validator does check `.mcp.json`; the pass signal (exit 0) is unaffected.
    The plan review note (4b) and the execution prompt §6 comment expecting `Validating mcp:` on a passing
    run are inaccurate; left for the boss to revise. No failed attempts.
