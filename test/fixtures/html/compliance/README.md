# Compliance HTML fixtures

Each folder here is one case for the compliance checks (roadmap Phase 2; plan/phase2/PLAN.md A12). One
test, `packages/cli/test/compliance-fixtures.test.js`, runs every folder: it calls
`re-engine check <folder>/dist --site <site> --format json` with the clock pinned to
`2026-12-15T12:00:00Z` and compares the exit code and the rule ids of the report with the folder's
`expect.yaml`. A folder without `expect.yaml` fails the test.

## Layout

```
test/fixtures/html/compliance/<name>/
  dist/          built pages, as a site build would write them (index.html, contact/index.html, ...)
  site/          optional: the client folder this case needs when no base client fits
                 (brief.yaml, content/site/site.yaml, content/people/*.md, media/...)
  expect.yaml    what `re-engine check` must report
```

`expect.yaml` keys (no others are allowed):

| Key | Required | Meaning |
|---|---|---|
| `site` | yes | The client to check against. A bare name (`harbor-solo-tx`) is a base client under `test/fixtures/clients/`; a value starting with `./` (`./site`) is a folder inside this fixture. |
| `exit` | yes | The exit code `re-engine check` must return: `0` pass, `1` open blocker or confirm finding, `2` error. |
| `rules` | yes | The exact set of rule ids of the **open** `blocker` and `confirm` findings (order and repeats ignored). `[]` for a good case. Suppressed and acknowledged findings are not open. |
| `warn` | no | The exact set of rule ids of the open `warn` findings. Leave it out when the case does not care about warnings. |

`info` findings (for example `CHECK-SKIPPED`) are never compared.

## Base clients

Good cases use a base client from `test/fixtures/clients/`: `harbor-solo-tx` (TX solo agent),
`cove-team-ca` (CA team "Rivera Group"), `palmetto-team-fl` (FL team), `hudson-team-ny` (NY team),
`cascade-solo-wa` (WA solo agent) and `willamette-solo-or` (OR, an unsupported state). A bad case that
needs different client data (for example a team name a state forbids) carries its own `site/` folder,
usually a copy of a base client with one change.

## Adding a case

1. Make the folder `test/fixtures/html/compliance/<state>-<what>/` (for example `tx-missing-iabs`).
2. Put the built pages under `dist/`. Start from the state's good case (`tx-good`, ...) and change only
   what the case is about, so a bad case fails on exactly the rule it targets.
3. If the case needs its own client data, copy the base client into `site/` and change it there. Every
   client document and every license in it keeps `fixture: true`
   (`test/repo/fixture-hygiene.test.js` enforces it, as under `clients/`).
4. Write `expect.yaml` with `site`, `exit`, `rules` and, when warnings matter, `warn`.
5. Run `node --test --import ./test/setup/no-network.js packages/cli/test/compliance-fixtures.test.js`.

Fixture rules (plan Conventions): made-up names and businesses, phone numbers in `555-0100`..`555-0199`,
`.test` domains for every URL and e-mail, images from `test/fixtures/tools/make-png.js`. Good cases are
kept passing by every later check step: a step that adds a check adds the markup or content each existing
case needs, and explains any change to an existing `expect.yaml` in its evidence.

Marks used on the pages (`data-re-*`, `<meta name="re-page-kind">`) are defined in
`docs/contracts/compliance-markup.md`.
