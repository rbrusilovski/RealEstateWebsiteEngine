#!/usr/bin/env bash
# Phase 1 acceptance commands A1-A10 (execution prompt section 7). Each step records its exit code and
# prints PASS <id> or FAIL <id> expected=<n> got=<n>. Exits 1 if any step failed.
set -u
cd "$(dirname "$0")/../.." || exit 2
export PATH=/opt/node22/bin:$PATH
# J1-2: pin the clock so the acceptance result does not depend on the day it runs.
export RE_ENGINE_NOW=2026-12-15T12:00:00Z

CLI="node packages/cli/bin/re-engine.js"
TEST="node --test --import ./test/setup/no-network.js"
HARBOR=test/fixtures/clients/harbor-solo-tx
FAILED=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

expect() { # expect <id> <expected> <got>
  if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1 expected=$2 got=$3"; FAILED=1; fi
}

rm -rf node_modules && npm ci --no-audit --no-fund >"$TMP/ci.log" 2>&1 && npm test >"$TMP/test.log" 2>&1
rc=$?; expect A1 0 "$rc"
[ "$rc" = 0 ] || tail -n 30 "$TMP/ci.log" "$TMP/test.log"
grep -E '^# (tests|pass|fail) ' "$TMP/test.log"

claude plugin validate . >"$TMP/plugin.log" 2>&1
rc=$?; expect A2 0 "$rc"
tail -n 3 "$TMP/plugin.log"

$CLI --help >"$TMP/help.txt" 2>&1
rc=$?
for c in 'data validate' 'data stale' 'intake validate' 'brief validate' 'content validate' 'check' 'help'; do
  grep -q -- "$c" "$TMP/help.txt" || { echo "  --help is missing: $c"; rc=99; }
done
expect A3 0 "$rc"

$CLI data validate >/dev/null 2>&1
rc=$?; expect A4a 0 "$rc"

for f in test/fixtures/data/bad-*.yaml; do
  $CLI data validate "$f" >/dev/null 2>&1
  rc=$?; expect "A4b:$(basename "$f")" 1 "$rc"
done

$CLI content validate "$HARBOR" >/dev/null 2>&1
rc=$?; expect A5a 0 "$rc"

$TEST packages/schema/test/content-rejections.test.js >/dev/null 2>&1
rc=$?; expect A5b 0 "$rc"

$CLI intake validate "$HARBOR/intake.yaml" >/dev/null 2>&1
rc=$?; expect A5c:intake 0 "$rc"
$CLI brief validate "$HARBOR/brief.yaml" >/dev/null 2>&1
rc=$?; expect A5c:brief 0 "$rc"

$CLI check test/fixtures/html/minimal --site "$HARBOR" >/dev/null 2>&1
rc=$?; expect A6a:minimal 0 "$rc"
$CLI check test/fixtures/html/core/two-h1 >/dev/null 2>&1
rc=$?; expect A6a:two-h1 1 "$rc"
$CLI check test/fixtures/html/does-not-exist >/dev/null 2>&1
rc=$?; expect A6a:missing 2 "$rc"

$TEST packages/cli/test/check-report-schema.test.js >/dev/null 2>&1
rc=$?; expect A6b 0 "$rc"

$TEST packages/cli/test/check-suppressions.test.js >/dev/null 2>&1
rc=$?; expect A6c/d 0 "$rc"

$CLI check test/fixtures/html/minimal --site "$HARBOR" --release --format json >"$TMP/release.json" 2>/dev/null
rc=$?; expect A6e 1 "$rc"
node -e '
const r = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
const ids = [...new Set(r.findings.filter((f) => f.status === "open" && f.severity === "blocker").map((f) => f.rule))];
if (ids.join(",") !== "FIXTURE-CONTENT") { console.log("  open blockers: " + ids.join(",")); process.exit(1); }
' "$TMP/release.json"
rc=$?; expect A6e:blockers 0 "$rc"

grep -q 'Status: Accepted' docs/decisions/ADR-0001-browser-runtime.md
rc=$?; expect A7 0 "$rc"

$TEST test/repo/dependencies-doc.test.js >/dev/null 2>&1
rc=$?; expect A8 0 "$rc"

npm run --silent schemas:check >"$TMP/schemas.log" 2>&1
rc=$?; expect A9 0 "$rc"
tail -n 1 "$TMP/schemas.log"

npm run --silent test:coverage >"$TMP/coverage.log" 2>&1
rc=$?; expect A10 0 "$rc"
grep -E '^# (tests|pass|fail) |all files' "$TMP/coverage.log"

if [ "$FAILED" = 0 ]; then echo "ALL PASS"; exit 0; fi
echo "SOME FAILED"; exit 1
