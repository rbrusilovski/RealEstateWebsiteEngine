# re-engine check report
Target: test/fixtures/html/minimal · Site: site-dir · Mode: draft · Generated: 2026-12-15T12:00:00.000Z
Result: ERROR (exit 2) — 1 blocker, 1 unacknowledged confirm, 1 warn, 1 info, 1 suppressed, 1 acknowledged

## Blockers
- `HTML-ONE-H1` about/index.html:12:5 (page /about/, selector h1) — Page has 2 &lt;h1&gt; elements; expected exactly 1.
  Fix: Keep a single h1 that names the page. · id `HTML-ONE-H1#0145979da7`
  Excerpt: &lt;h1&gt;About &lt;script&gt;alert\(1\)&lt;/script&gt;

## Confirm (needs acknowledgment)
- `NEEDS-OK` content/site/site.yaml:4 (field nap.phone) — Open confirm
  Fix: Keep a single h1 that names the page. · id `NEEDS-OK#38c3e5e02e`

## Warnings
- `HTML-PARSE-ERROR` index.html:3:9 (page /) — Parse error duplicate-attribute &#124; &#96;code&#96; next line
  Fix: Keep a single h1 that names the page. · id `HTML-PARSE-ERROR#e67b9f0119`

## Info
- `CHECK-SKIPPED` (input) — core.site-gates skipped: no --site
  Fix: Keep a single h1 that names the page. · id `CHECK-SKIPPED#b092c3e59b`

## Acknowledged
- `FIX-CONFIRM` index.html — Confirm the disclosure
  Fix: Keep a single h1 that names the page. · id `FIX-CONFIRM#6feb897d8b`
  Acknowledged by Op Name \[x\]\(javascript:alert\(1\)\) \!\[i\]\(https://tracker.example/p.png\) \*\*b\*\* (broker, 2026-12-01): Broker confirmed. \[x\]\(javascript:alert\(1\)\) \!\[i\]\(https://tracker.example/p.png\) \*\*b\*\*

## Suppressed
- `HTML-ONE-H1` listings/a/index.html (page /listings/a/) — Second h1 on listing
  Fix: Keep a single h1 that names the page. · id `HTML-ONE-H1#8add051e93`
  Suppressed: Brief signature move repeats the street as a second heading. \[x\]\(javascript:alert\(1\)\) \!\[i\]\(https://tracker.example/p.png\) \*\*b\*\* (brief_ref signature\_move, by Op Name \[x\]\(javascript:alert\(1\)\) \!\[i\]\(https://tracker.example/p.png\) \*\*b\*\*, 2026-12-15)

## Rules to confirm
- `NEEDS-OK` (secondary) — A secondary rule &lt;b&gt; Verify: Ask the broker.

## Checks
| Check | Status | Findings | Note |
|---|---|---|---|
| core.html-basics | ran | 3 |  |
| core.site-gates | skipped | 0 | needs --site |

## Errors
- `BROWSER-UNAVAILABLE` No browser runtime
