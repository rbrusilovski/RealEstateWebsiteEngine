#!/usr/bin/env bash
# Phase 2 acceptance checks B1-B16 (plan/phase2/stage6.md Step 6.6; B16 Stage 7 Step 7.10). Checks B1-B15 each
# map to a roadmap Phase 2 acceptance criterion (docs/research/roadmap.md, "Phase 2: Compliance rules data and
# compliance checks", "Acceptance criteria", and section 1.8 "MCP server"), named in the comment above it; B16 is
# the review rounds 2-4 scope regression (Stage 7), not a roadmap criterion. Each check records its exit code
# and prints PASS <id> or FAIL <id> expected=<n> got=<n>. Exits 1 if any check failed.
# `npm run acceptance` runs phase-1.sh (which reinstalls node_modules with `npm ci`) and then this script.
set -u
cd "$(dirname "$0")/../.." || exit 2
export PATH=/opt/node22/bin:$PATH
# Pin the clock before the first CLI call (as phase-1.sh does; test/repo/acceptance-script.test.js), so the
# result does not depend on the day it runs: compliance data is dated 2026-12-15.
export RE_ENGINE_NOW=2026-12-15T12:00:00Z

CLI="node packages/cli/bin/re-engine.js"
TEST="node --test --import ./test/setup/no-network.js"
NODE_MOD="node --import ./test/setup/no-network.js --input-type=module"
CLIENTS=test/fixtures/clients
HARBOR=$CLIENTS/harbor-solo-tx
OREGON=$CLIENTS/willamette-solo-or
COMPLIANCE=test/fixtures/html/compliance
FAILED=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

expect() { # expect <id> <expected> <got>
  if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1 expected=$2 got=$3"; FAILED=1; fi
}

# phase-1.sh installs node_modules first; run alone, this script installs them only when they are missing.
if [ ! -d node_modules ]; then
  npm ci --no-audit --no-fund >"$TMP/ci.log" 2>&1 || { tail -n 30 "$TMP/ci.log"; echo "SOME FAILED"; exit 1; }
fi

# Roadmap: "`re-engine data validate` exits 0."
$CLI data validate >/dev/null 2>&1
rc=$?; expect B1 0 "$rc"

# Roadmap: "Provenance tests assert: every compliance rule has at least one source, `last_verified` and
# `verify_note`; no `blocker` has confidence other than `primary`; each [UNVERIFIED] item listed above is present
# with `confidence: unverified` and severity `info`." (provenance test; the completeness test holds the
# seven-item table, the roadmap data files, the TX inspector exclusion and the check-area map).
$TEST test/repo/compliance-provenance.test.js test/repo/compliance-completeness.test.js >"$TMP/b2.log" 2>&1
rc=$?; expect B2 0 "$rc"
grep -E '^# (tests|pass|fail) ' "$TMP/b2.log"

# Roadmap: "Each state's good fixture exits 0. Each bad fixture exits 1 with the expected rule IDs (golden
# tests)." One line per fixture folder: the exit code and the exact open blocker/confirm (and warn, where
# expect.yaml lists them) rule ids of `re-engine check <fixture>/dist --site <site> --format json`.
for dir in "$COMPLIANCE"/*/; do
  name="$(basename "$dir")"
  site="$(sed -n 's/^site: *//p' "$dir/expect.yaml")"
  case "$site" in ./*) site="$dir${site#./}" ;; *) site="$CLIENTS/$site" ;; esac
  $CLI check "$dir/dist" --site "$site" --format json >"$TMP/fixture.json" 2>"$TMP/fixture.err"
  rc=$?
  $NODE_MOD -e '
import fs from "node:fs";
import { parse } from "yaml";
const [expectFile, reportFile, code] = process.argv.slice(1);
const want = parse(fs.readFileSync(expectFile, "utf8"));
const report = JSON.parse(fs.readFileSync(reportFile, "utf8"));
const open = (sev) => [...new Set(report.findings.filter((f) => f.status === "open" && sev.includes(f.severity)).map((f) => f.rule))].sort();
const problems = [];
if (Number(code) !== want.exit) problems.push(`exit ${code}, expected ${want.exit}`);
const got = open(["blocker", "confirm"]).join(","), exp = [...want.rules].sort().join(",");
if (got !== exp) problems.push(`blocker/confirm [${got}], expected [${exp}]`);
if (want.warn) {
  const gw = open(["warn"]).join(","), ew = [...want.warn].sort().join(",");
  if (gw !== ew) problems.push(`warn [${gw}], expected [${ew}]`);
}
if (problems.length) { console.log("  " + problems.join("; ")); process.exit(1); }
' "$dir/expect.yaml" "$TMP/fixture.json" "$rc"
  rc=$?; expect "B3:$name" 0 "$rc"
done
# The golden runner over the same folders (also checks that every folder has an expect.yaml).
$TEST packages/cli/test/compliance-fixtures.test.js >/dev/null 2>&1
rc=$?; expect B3:goldens 0 "$rc"

# Roadmap: "A team-name test table passes, with each case citing its data rule: CA "Rivera Group": ok;
# CA "Rivera Brokerage Team": fail; TX "Rivera Associates": fail; FL "Rivera Realty Team": fail;
# NY "Rivera Group": fail; NY "Rivera Team": ok; WA "Rivera Realty": fail."
$TEST packages/cli/test/compliance-team-name.test.js >/dev/null 2>&1
rc=$?; expect B4 0 "$rc"

# Roadmap: "The fair-housing linter flags at least one term per category, each with a reason and an
# alternative. False-positive guard tests pass: "family room", "walk-in closet" and "near the park" are not
# flagged." (the linter's tests, then the three guard phrases through the API the check and the MCP tool use).
$TEST packages/cli/test/compliance-fair-housing.test.js >/dev/null 2>&1
rc=$?; expect B5 0 "$rc"
$NODE_MOD -e '
import { lintFairHousing } from "./packages/cli/src/api.js";
let bad = 0;
for (const text of ["A bright family room.", "A walk-in closet in every bedroom.", "A quiet street near the park."]) {
  const r = await lintFairHousing({ text });
  if (r.flags.length) { console.log(`  flagged: ${text} -> ${r.flags.map((f) => f.rule).join(",")}`); bad = 1; }
}
const r = await lintFairHousing({ text: "Perfect for empty nesters." });
if (!r.flags.some((f) => f.reason && f.alternatives?.length)) { console.log("  \"empty nesters\" not flagged with a reason and alternatives"); bad = 1; }
process.exit(bad);
'
rc=$?; expect B5:guards 0 "$rc"

# Roadmap: "Intake for an unsupported state (fixture OR) exits 1 without acknowledgment, and 0 with a warning
# once acknowledged."
$CLI intake validate "$OREGON/intake.yaml" >/dev/null 2>&1
rc=$?; expect B6a:unacknowledged 1 "$rc"
$CLI intake validate "$OREGON/intake-acknowledged.yaml" --format json >"$TMP/or.json" 2>/dev/null
rc=$?; expect B6b:acknowledged 0 "$rc"
node -e '
const r = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
const has = (rule, sev, status) => r.findings.some((f) => f.rule === rule && f.severity === sev && f.status === status);
if (!has("INTAKE-STATE-UNSUPPORTED", "confirm", "acknowledged") || !has("STATE-MANUAL-REVIEW", "warn", "open")) {
  console.log("  findings: " + r.findings.map((f) => `${f.rule}:${f.severity}:${f.status}`).join(" ")); process.exit(1);
}
' "$TMP/or.json"
rc=$?; expect B6b:warning 0 "$rc"

# Roadmap: "An altered image without an original link: blocker in the CA fixture, warn in the TX fixture."
$CLI check "$COMPLIANCE/altered-ca-no-original/dist" --site "$CLIENTS/cove-team-ca" --format json >"$TMP/alt-ca.json" 2>/dev/null
rc=$?; expect B7a:ca-exit 1 "$rc"
$CLI check "$COMPLIANCE/altered-tx-no-original/dist" --site "$HARBOR" --format json >"$TMP/alt-tx.json" 2>/dev/null
rc=$?; expect B7b:tx-exit 0 "$rc"
node -e '
const fs = require("node:fs");
const open = (file, rule) => JSON.parse(fs.readFileSync(file, "utf8")).findings.filter((f) => f.rule === rule && f.status === "open").map((f) => f.severity);
const ca = open(process.argv[1], "CA-ALTERED-IMAGE"), tx = open(process.argv[2], "ALTERED-IMAGE");
const txCa = open(process.argv[2], "CA-ALTERED-IMAGE");
if (!ca.length || ca.some((s) => s !== "blocker") || !tx.length || tx.some((s) => s !== "warn") || txCa.length) {
  console.log(`  CA-ALTERED-IMAGE in CA: ${ca}; ALTERED-IMAGE in TX: ${tx}; CA-ALTERED-IMAGE in TX: ${txCa}`); process.exit(1);
}
' "$TMP/alt-ca.json" "$TMP/alt-tx.json"
rc=$?; expect B7c:severities 0 "$rc"

# Roadmap: "`--broker-checklist` writes a file that lists every confirm and unverified rule for the site's
# state." The expected ids are computed here from data/compliance/** (YAML read directly, own scope filter for
# TX and harbor's segment), not with the engine's code; no CA-only rule may appear.
$CLI check "$COMPLIANCE/tx-good/dist" --site "$HARBOR" --broker-checklist --out-dir "$TMP/broker" >/dev/null 2>&1
rc=$?; expect B8:exit 0 "$rc"
$NODE_MOD -e '
import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
const md = fs.readFileSync(process.argv[1], "utf8");
const listed = new Set([...md.matchAll(/^### `([A-Z0-9-]+)`$/gm)].map((m) => m[1]));
const rules = [];
const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) walk(p); else if (/\.ya?ml$/.test(e.name)) rules.push(...(parse(fs.readFileSync(p, "utf8")).rules ?? []));
} };
walk("data/compliance");
const site = parse(fs.readFileSync("test/fixtures/clients/harbor-solo-tx/content/site/site.yaml", "utf8"));
const states = ["TX"], segment = site.segment;
const inScope = (r) => { const a = r.applies_to ?? {};
  if (a.segments && !a.segments.includes(segment)) return false;
  if (a.states && !a.states.includes("*") && !states.some((s) => a.states.includes(s))) return false;
  if (a.exclude_states && states.every((s) => a.exclude_states.includes(s))) return false;
  return true; };
const want = rules.filter(inScope).filter((r) => r.severity === "confirm" || r.confidence === "unverified").map((r) => r.id);
const missing = want.filter((id) => !listed.has(id));
const foreign = [...listed].filter((id) => /^(CA|FL|NY|WA)-/.test(id));
const header = md.includes("Compliance checklist for review by your broker of record. Not legal advice.");
if (!segment || want.length === 0 || missing.length || foreign.length || !header) {
  console.log(`  segment ${segment}; expected ${want.length}; missing [${missing}]; other states [${foreign}]; header ${header}`); process.exit(1);
}
console.log(`  broker-checklist.md lists ${listed.size} rules, including all ${want.length} TX/federal confirm and unverified rules`);
' "$TMP/broker/broker-checklist.md"
rc=$?; expect B8:rules 0 "$rc"

# Roadmap section 1.8 and Phase 2: "MCP: a test starts the server over stdio, lists its tools and calls each
# one" (server, tools and lookup tests spawn packages/mcp over stdio; mcp-plugin starts the .mcp.json command).
$TEST packages/mcp/test/server.test.js packages/mcp/test/tools.test.js packages/mcp/test/lookup.test.js test/repo/mcp-plugin.test.js >"$TMP/b9.log" 2>&1
rc=$?; expect B9 0 "$rc"
grep -E '^# (tests|pass|fail) ' "$TMP/b9.log"

# Roadmap: "the team-name lookup tool returns the same verdicts as the team-name table above" and "the check
# tool returns a report equal to `re-engine check --format json` on the same fixture". A stdio client (the test
# helper, which shares no code with packages/mcp/src) calls team_name_check for every row of the case table and
# check on tx-good and ca-good, and compares with the table and the CLI's JSON reports.
$CLI check "$COMPLIANCE/tx-good/dist" --site "$HARBOR" --format json >"$TMP/cli-tx.json" 2>/dev/null
$CLI check "$COMPLIANCE/ca-good/dist" --site "$CLIENTS/cove-team-ca" --format json >"$TMP/cli-ca.json" 2>/dev/null
MCP_PARITY=$(cat <<'JS'
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { parse } from "yaml";
import { startServer } from "./packages/mcp/test/helpers/stdio-client.js";
const [tmp, part] = process.argv.slice(1);
const c = startServer({ env: { RE_ENGINE_NOW: process.env.RE_ENGINE_NOW } });
let bad = 0;
try {
  await c.request("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "phase-2.sh", version: "0" } });
  const call = async (name, args) => (await c.request("tools/call", { name, arguments: args })).result;
  if (part === "team") {
    const { cases } = parse(fs.readFileSync("test/fixtures/compliance/team-name-cases.yaml", "utf8"));
    for (const k of cases) {
      const r = await call("team_name_check", { state: k.state, name: k.name, surnames: k.surnames });
      const s = r.structuredContent;
      if (r.isError || s.ok !== k.ok || s.rule !== k.rule) { console.log(`  ${k.state} "${k.name}": tool ok=${s?.ok} rule=${s?.rule}, table ok=${k.ok} rule=${k.rule}`); bad = 1; }
    }
    if (!bad) console.log(`  team_name_check agrees with ${cases.length} table rows`);
  } else {
    const strip = (r) => { const x = structuredClone(r); for (const ch of x.checks ?? []) delete ch.duration_ms; return x; };
    for (const [fx, site, file] of [["tx-good", "clients/harbor-solo-tx", "cli-tx.json"], ["ca-good", "clients/cove-team-ca", "cli-ca.json"]]) {
      const r = await call("check", { dist: path.resolve("test/fixtures/html/compliance", fx, "dist"), site: path.resolve("test/fixtures", site) });
      try { assert.deepEqual(strip(r.structuredContent), strip(JSON.parse(fs.readFileSync(path.join(tmp, file), "utf8")))); }
      catch (e) { console.log(`  ${fx}: MCP check report differs from re-engine check --format json`); bad = 1; }
    }
  }
} finally { await c.close(); }
process.exit(bad);
JS
)
$NODE_MOD -e "$MCP_PARITY" "$TMP" team
rc=$?; expect B10:team-name-tool 0 "$rc"
$NODE_MOD -e "$MCP_PARITY" "$TMP" check
rc=$?; expect B11:check-tool 0 "$rc"

# Roadmap section 1.8 and Phase 2: "the registry cross-check passes" (every CLI command has an MCP tool or a
# CLI-only reason; every tool input schema compiles in Ajv strict mode).
$TEST test/repo/mcp-registry.test.js >/dev/null 2>&1
rc=$?; expect B12 0 "$rc"

# Roadmap section 1.8 and Phase 2: "`claude plugin validate .` still exits 0" (and it provides the
# website-engine MCP server declared in .mcp.json).
claude plugin validate . >"$TMP/plugin.log" 2>&1
rc=$?; expect B13:validate 0 "$rc"
grep -q 'Validation passed' "$TMP/plugin.log" && grep -q 'website-engine' "$TMP/plugin.log"
rc=$?; expect B13:mcp-server 0 "$rc"
grep -E 'Validation passed|mcpServers' "$TMP/plugin.log"

# Plan Step 6.6 (Conventions, regression gate): exported JSON Schemas, the report schema included, are current.
npm run --silent schemas:check >"$TMP/schemas.log" 2>&1
rc=$?; expect B14 0 "$rc"
tail -n 1 "$TMP/schemas.log"

# Plan Step 6.6 (Conventions): the whole suite with coverage thresholds (lines 85, branches 75, functions 85
# over packages/*/src/**, packages/mcp/src included) holds every Phase 2 test.
npm run --silent test:coverage >"$TMP/coverage.log" 2>&1
rc=$?; expect B15 0 "$rc"
grep -E '^# (tests|pass|fail) |all files' "$TMP/coverage.log"

# Review rounds 2-4 regression (plan Stage 7, D-017), not a roadmap acceptance criterion: every review probe in
# test/fixtures/html/scope-probes/ gives its recorded result marked and unmarked, and every good fixture with its
# scope marks stripped has no open blocker.
$TEST packages/cli/test/compliance-scope-regression.test.js >"$TMP/b16.log" 2>&1
rc=$?; expect B16:scope-regression 0 "$rc"
grep -E '^# (tests|pass|fail) ' "$TMP/b16.log"

if [ "$FAILED" = 0 ]; then echo "ALL PASS"; exit 0; fi
echo "SOME FAILED"; exit 1
