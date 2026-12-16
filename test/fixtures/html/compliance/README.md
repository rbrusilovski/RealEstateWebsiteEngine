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

## Scope marks

The pages stand for the output of the engine's site template, so they carry the scope marks the template
emits (`docs/contracts/compliance-markup.md` § Scope marks; plan/phase2/stage7.md, A23), bad cases as well as
good ones, so each bad case fails on its target rule however the checks read scope:

- `data-re-ad` on every block holding a Regulation Z trigger term or rate statement, one mark per ad or example;
- `data-re-listing="<id>"` on every card or block naming a content listing's address, each inside a
  `data-re-listing-group` (the grid or section holding the cards, with any heading over them; a lone card gets
  its own group);
- `data-re-contact-area` (or a `data-re-identity="line"`) around every contact point on a Florida client's
  pages, with the brokerage part inside it;
- `data-re-consent-disclosure` around the disclosure text of every phone form that shows one;
- `data-re-altered` on the container (`<figure>`) holding each altered image, its label and its original link;
- a `data-re-identity="title"` part wherever a Texas or New York licensee's title is shown next to their name.

`test/repo/fixture-marks.test.js` keeps every folder so. The one exception is a folder whose name contains
`unmarked`: it holds a hand-built or partly marked page on purpose, to test what the checks do without marks.

## Scope cases (Stage 7, Wave B)

Each pair shows one family's reading with and without the marks (`docs/contracts/compliance-markup.md` § Scope
marks): a defect inside a mark is the rule itself, and a verdict that depends on unmarked scope is the rule's
`-UNMARKED` confirm twin, never a silent pass.

| Folder | Step | Site | Expected open blocker/confirm |
|---|---|---|---|
| `regz-unmarked-split` | 7.4 | `harbor-solo-tx` | `REGZ-TRIGGER-UNMARKED` (`regz-payment-no-terms` without its `data-re-ad` marks) |
| `sold-heading-unmarked` | 7.5 | `harbor-solo-tx` | `NAR-12-7-UNMARKED` (an unmarked "Recently sold" section over an active listing) |
| `sold-group-marked` | 7.5 | `harbor-solo-tx` | `NAR-12-7` (the same section as a `data-re-listing-group` around a marked card) |
| `fl-contact-unmarked` | 7.6 | `palmetto-team-fl` | `FL-IDENTITY-UNMARKED` (the brokerage only in the footer, no contact area) |
| `consent-disclosure-unmarked` | 7.7 | `harbor-solo-tx` | `CONSENT-SMS-DISCLOSURE-UNMARKED` (the disclosure beside the box, not marked) |
| `altered-ca-unmarked` | 7.7 | `./site` (cove-team-ca with a staged listing photo) | `CA-ALTERED-IMAGE-UNMARKED` (label and link in an unmarked `<figure>` caption) |
| `tx-title-unmarked` | 7.8 | `harbor-solo-tx` | `TX-LICENSE-TITLE-UNMARKED` ("Maren Okafor, Founder, Broker" in prose) |
| `tx-title-marked` | 7.8 | `harbor-solo-tx` | `TX-LICENSE-TITLE` ("Founder, Broker" in a marked `title` part) |

The review probes of rounds 2–4, each marked and unmarked, are in `test/fixtures/html/scope-probes/` and run by
`packages/cli/test/compliance-scope-regression.test.js` (Step 7.9).
