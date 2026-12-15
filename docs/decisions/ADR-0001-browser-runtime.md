# ADR-0001: Browser runtime for browser-based checks

Status: Accepted (2026-12-15, orchestrator decision recorded in the project's DECISIONS.md)

## Context

Accessibility (axe), computed-style prominence, reflow, text spacing, first-screen checks, keyboard
tests and screenshots all need a real Chromium (roadmap risk R1). On 2026-12-15 the sandbox agent proxy
refused Playwright's browser download hosts (`cdn.playwright.dev`, `playwright.download.prss.microsoft.com`),
no Playwright browser cache existed, and installs are allowed only from the npm and PyPI registries.
The roadmap never allows a browser check to pass silently.

## Options considered (roadmap R1)

- (a) Allow the Playwright browser download host.
- (b) Evaluate a Chromium build distributed through the npm registry.
- (c) Allow an OS package install.
- (d) Run browser gates only on the owner's own machine, with this sandbox running static checks and
  reporting `BROWSER-SKIPPED` as a blocker.

## Decision

Option (b), with a resolution order that also covers normal machines. The orchestrator verified on
2026-12-15 that `@sparticuz/chromium` (a widely used npm package that ships a headless Chromium inside
the npm tarball) together with `playwright-core@1.63.0` launches Chromium 158, evaluates computed styles
and takes screenshots in this sandbox.

From Phase 3 the browser harness resolves its executable in this order:

1. `RE_ENGINE_CHROMIUM` (explicit path to a Chromium executable),
2. a Playwright-managed Chromium, if installed (normal developer machines),
3. `@sparticuz/chromium`, as an optionalDependency.

Browser checks never pass silently. If no browser can launch, a selected browser check reports
`BROWSER-UNAVAILABLE` (a blocker) and the run exits 2; `--no-browser` turns each selected browser check
into a `BROWSER-SKIPPED` blocker (exit 1).

## Consequences

- Phase 1 ships only the provider seam (`packages/cli/src/checks/browser-provider.js`), which always
  answers "unavailable", plus the runner behaviour above, tested with a fake browser plugin. No browser
  package is installed in Phase 1; `RE_ENGINE_CHROMIUM` is documented and reserved.
- The `@sparticuz/chromium` build has almost no system fonts. Sites self-host their fonts, and tests
  must not depend on system fonts.
- Phase 3 adds `playwright-core` and `@sparticuz/chromium` (recorded in DEPENDENCIES.md then).
