# Contract: the engine's MCP server

Code: `packages/mcp` (`@website-engine/mcp`): `bin/re-engine-mcp.js`, `src/server.js` (transport and
dispatcher), `src/tools/` (`index.js` registry, `validate.js`, `check.js`, `lookup.js`, `cli-only.js`). Design and
protocol details: `docs/decisions/ADR-0005-mcp-server.md`. Roadmap § 1.8 (decision D-008).

The server gives agents the engine's functions as MCP tools, so one tool call returns the same JSON report
the `re-engine` CLI prints with `--format json`; four lookup tools (Phase 2 Step 6.5, "Lookup tools" below)
answer compliance questions without a site. Every tool is a thin adapter over the programmatic CLI
API (`@website-engine/cli/api`, `docs/contracts/cli.md` "Programmatic API"): a handler checks and maps its
arguments, calls the API and wraps the report. **`packages/mcp` holds no rules**; check plugins, rule data
and report building live in `packages/cli` and `data/`.

## Declaration and start-up

The plugin declares the server in `.mcp.json` at the plugin root:

```json
{ "mcpServers": { "website-engine": { "command": "node",
  "args": ["${CLAUDE_PLUGIN_ROOT}/packages/mcp/bin/re-engine-mcp.js"] } } }
```

Claude Code replaces `${CLAUDE_PLUGIN_ROOT}` with the installed plugin's directory and starts the server as
a child process (stdio) in the user's working directory; the server never depends on its working
directory. `.claude-plugin/plugin.json` gains no key for it (`test/repo/plugin-manifest.test.js`).
`claude plugin validate .` (2.1.347) checks `.mcp.json`: on a valid file it lists the server under
"Provides" (`mcpServers: website-engine stdio node [...]`); on an invalid one it prints `Validating mcp:
<path>/.mcp.json` followed by the errors and fails. `test/repo/mcp-plugin.test.js` proves the declaration
starts: it substitutes the variable, spawns the declared command from an unrelated directory and runs
`initialize`, `tools/list` and `data_validate`.

Risk R3: the bin and the tool definitions import only node built-ins, so without `node_modules` the
server still answers `initialize`, `ping` and `tools/list`; a tool call then returns `isError: true`
with "The engine's npm dependencies are not installed. Run `npm ci` in the plugin root (<path>), then
call the tool again." (ADR-0005).

## Protocol

Newline-delimited JSON-RPC 2.0 on stdin/stdout; stdout carries only JSON-RPC messages, logs go to stderr
with the prefix `[website-engine mcp]`. Methods: `initialize`, `notifications/initialized`, `ping`,
`tools/list`, `tools/call`. Supported protocol versions, negotiation and the JSON-RPC error codes
(-32700, -32600, -32601, -32602, -32603) are in ADR-0005. `initialize` answers
`serverInfo.name: "website-engine"` and `capabilities: { tools: { listChanged: false } }`.

## Tools

Every `tools/list` entry has `name` (unique snake_case), `title`, `description`, `inputSchema` (a closed
JSON Schema 2020-12 object: unknown arguments are refused) and `annotations`. Path arguments must be
absolute; a relative path is a tool error.

| Tool | CLI command | Arguments | Report `kind` |
|---|---|---|---|
| `data_validate` | `data validate` | `paths?: string[]` (absent: the engine `data/` and `knowledge/`, with the producer cross-check) | `data-validate` |
| `data_stale` | `data stale` | `paths?: string[]`, `days?: integer ≥ 0` | `data-stale` |
| `intake_validate` | `intake validate` | `file: string` (required) | `intake-validate` |
| `brief_validate` | `brief validate` | `file: string` (required) | `brief-validate` |
| `content_validate` | `content validate` | `site_dir: string` (required) | `content-validate` |
| `check` | `check` | `dist: string` (required), `site?: string`, `only?: string[]`, `release?: boolean`, `browser?: boolean` (default `true`; `false` is `--no-browser`), `out_dir?: string`, `broker_checklist?: boolean` (requires `site` and `out_dir`) | `check` |

The lookup tools (`compliance_requirements`, `team_name_check`, `fair_housing_lint`, `rule_info`) wrap no
command (`cliCommand: null`) and are listed under "Lookup tools". All tools except `check` are annotated
`readOnlyHint: true`. The engine root and the clock come from the
server's environment (`RE_ENGINE_ROOT`, `RE_ENGINE_NOW`), as for the CLI.

## Results

- **Report:** `content[0]` is the report as JSON text and `structuredContent` is the same object
  (`docs/contracts/findings-and-reports.md`, `report_version: 1`). `report.result.exit_code` is the CLI
  exit code: 0 nothing blocks, 1 an open blocker or unacknowledged confirm finding, 2 a usage or engine
  error carried in the report (such as a crashed check). Findings never make a JSON-RPC error.
- **`isError: true`** only when the CLI would exit 2: a bad argument (relative or missing path, wrong
  type, unknown argument), the API's `UsageError` or `EngineError` (same messages as the CLI), a report
  with exit code 2, missing dependencies (R3), or an unexpected failure (`Tool <name> failed: ...`; the
  stack goes to stderr). The text content names the problem.
- **JSON-RPC errors** only for protocol problems: `tools/call` without a string `name`, with non-object
  `arguments`, or naming an unknown tool is -32602.

## Lookup tools

Code: `packages/mcp/src/tools/lookup.js` over the `@website-engine/cli/api` lookups
(`docs/contracts/cli.md` "Programmatic API"). Each handler only checks and maps its arguments and wraps the
answer; the rule registry (`appliesTo`, `needsConfirmation`), the team-name verdict
(`compliance/team-name.js`) and the fair-housing matcher (`compliance/fair-housing.js`) are the same code the
checks run. The lookups take no path: they read only the engine root's `data/` (and the rule's
`knowledge:` paths as names) and **write nothing**. They are annotated `readOnlyHint: true`,
`idempotentHint: true`, `openWorldHint: false`.

| Tool | Arguments | Answer (besides `disclaimer` and `data_versions`) | API function |
|---|---|---|---|
| `compliance_requirements` | `states: string[]` (required, two-letter codes), `segment?: string`, `page_kind?: string` | `query`, `state_support` (`supported`, `unsupported`, `warning`), `requirements` (compliance rules that apply, sorted by id; a rule naming no page kind applies site-wide and is always listed) | `requirementsFor` |
| `team_name_check` | `state: string`, `name: string` (required), `surnames?: string[]` | `ok` (`true`, `false`, or `null` when the state has no team-name rule), `rule`, `problems`, `severity`, `fix`, `note`, `rules` | `checkTeamName` |
| `fair_housing_lint` | `text: string` (required) | `flags` (each: `rule`, `category`, `label`, `reason`, `alternatives`, `term`, `phrase`, `index`, `severity`, `confidence`), `note` (the term list is not exhaustive), `rules` | `lintFairHousing` |
| `rule_info` | `id: string` (required) | `rule` (the summary below plus `params` and `deferred`) | `ruleInfo` |

Every answer is one object, as JSON text in `content[0]` and as `structuredContent`. Its first key is
`disclaimer`, the broker-review line "Compliance checklist for review by your broker of record. Not legal
advice.", and it ends with `data_versions`. Every rule it names is a summary with `id`, `title`,
`description`, `domain`, `category`, `check`, `severity`, `confidence`, `applies_to`, `sources`,
`last_verified`, `verify_note`, `fix`, `knowledge`, `file`, `to_confirm` and `confirm_reason`. An answer is
not a report: it has no `report_version` or exit code. `isError: true` only for a bad argument (wrong type,
unknown argument, an unknown state code, segment, page kind or rule id), with the API's message; a lint
with flags or a team name that is not allowed is a normal answer.

## Write rule

Tools write no files unless the caller names a directory; the lookup tools never write. Only `check` writes, and only when given
`out_dir`: it writes `report.md` and `report.json` there (created if missing), exactly as
`re-engine check --out-dir` does (`writeReportFiles`), and adds a second text content item
`Wrote <path> and <path>.`. With `broker_checklist: true` (Phase 2 Step 6.1; requires `site` and
`out_dir`, otherwise a tool error) it also writes `broker-checklist.md` there (`writeBrokerChecklist`, the
same file as `re-engine check --broker-checklist`), and the text item reads
`Wrote <path>, <path> and <path>.`. Later tools follow the same rule: every write goes into a directory the
caller passes as an absolute path.

Writes never leave that directory (review round 1, C13): if `report.md`, `report.json` or
`broker-checklist.md` already exists in `out_dir` and is not a regular file (a symlink, even a dangling one,
or a directory), the call is an `isError` result naming the path (`cannot write <path> (it is a symbolic
link; ...)`, the API's `EngineError`), and the link and its target are left unchanged; a missing target is
not created. A regular file is replaced through a temp file renamed over it, never written through a link
(`writeFileNoFollow`, `docs/contracts/cli.md`). `out_dir` itself may be a symlink: that is the caller's
choice.

## CLI-only commands

`packages/mcp/src/tools/cli-only.js` lists the `re-engine` commands that have no tool, each with a
reason of at least 20 characters:

| Command | Reason |
|---|---|
| `help` | Prints the CLI usage text for people at a terminal; MCP clients discover tools, their inputs and descriptions through `tools/list` instead. |

## Registry cross-check

`test/repo/mcp-registry.test.js` fails when:

- a command in `packages/cli/src/commands/index.js` `COMMANDS` maps to no tool (`cliCommand`) and no
  CLI-only entry, or to more than one;
- a CLI-only entry names no command or has a reason shorter than 20 characters;
- a tool name is not unique snake_case, or a non-null `cliCommand` names no command;
- a tool's `inputSchema` does not compile in Ajv 2020-12 strict mode.

Tools with `cliCommand: null` (lookup tools that wrap no command, Phase 2 Step 6.5) are allowed.

## Adding a tool (later phases)

1. Add the command's function to `packages/cli/src/api.js` (or, for a lookup, export it next to the
   checks or data it reads); the logic lives there, never in `packages/mcp`.
2. Add a tool object to a module in `packages/mcp/src/tools/` with `name`, `title`, `description`,
   `inputSchema` (closed object; absolute paths), `annotations`, `cliCommand` (the command name, or
   `null`) and a `handler` that loads the API lazily (`runTool`), maps arguments and returns
   `reportResult(...)` or a tool error; export it through `tools/index.js` `TOOLS`.
3. A new CLI command gets a tool or a `cli-only.js` entry with its reason in the same change; the
   cross-check fails otherwise.
4. Document the tool in the table above and test it over stdio (`packages/mcp/test/helpers/stdio-client.js`)
   against the CLI's `--format json` output on the same inputs.
