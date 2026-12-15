# ADR-0004: One set of Zod schemas for the CLI and the Astro template

Status: Accepted (spike passed on 2026-12-15)

## Context

The content model (plan 5) must be enforced in two places: by the `re-engine` CLI (which uses the
`zod` copy pinned in `@website-engine/schema`) and by the Phase 4 Astro template at build time (which
must use Astro's own `astro/zod` and its `image()` helper). Two separately installed zod copies are
distinct module instances, so schemas built with one cannot be mixed into objects built with the other
(roadmap Phase 1 risk, R5).

## Decision

`@website-engine/schema` exports factories that take the zod instance and the image source as
arguments: `createContentSchemas({ z, image })`. Every schema is built from the injected `z`; the
package's own `zod` import is only the default used by the CLI. Astro calls:

```js
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { createContentSchemas } from '@website-engine/schema';

const listings = defineCollection({
  loader: glob({ pattern: '*.md', base: './content/listings' }),
  schema: ({ image }) => createContentSchemas({ z, image }).listing,
});
```

The site keeps the layout of `SITE_LAYOUT` (`content/<collection>/`, with `site` as a one-entry
collection read with `getEntry('site', 'site')`, media in `media/`).

## Evidence (spike, `/home/user/spikes/astro-schema`, outside this repo, not committed)

Environment: Node v22.23.5, `astro@7.5.1` (`npm install --save-exact astro@7.5.1`, 12 s),
`npm install /home/user/website-engine/packages/schema` (a symlinked file dependency). `npm ls` shows
`zod@4.6.7` under astro, and `require.resolve('zod')` from the schema package resolves to the repo's
`node_modules/zod` while the spike resolves `node_modules/zod`: two separate zod instances, which is
exactly the risk under test.

Content: a copy of `test/fixtures/clients/harbor-solo-tx/content/{site,people,listings}` and `media/`.
`src/content.config.mjs` defines `site`, `people` and `listings` as above.

| Step | Command / change | Result |
|---|---|---|
| Build | `npx astro build` | Exit 0, 1 page, 2.0 s wall time, no warnings in the log |
| Image metadata | page renders `<Image src={listing.data.images[0].src} alt=...>` | `<img src="/_astro/412-heron-way-1....webp" ... width="64" height="48">`; `src` is Astro image metadata (`src, width, height, format`) |
| Alt enforced | delete `alt` from the first image of `412-heron-way.md` | Exit 1, `InvalidContentEntryDataError`: `images.0.alt: Expected alt text or a "TODO: <what is missing>" value` |
| Refinement enforced | add `prior_firm_name` to the active listing | Exit 1, `InvalidContentEntryDataError`: `prior_firm_name: prior_firm_name is only for sales closed while at another firm` |
| Strict objects | add an unknown top-level key `surprise: 1` to `site.yaml` | Exit 1, `Unrecognized key: "surprise"` (Astro prints the empty root path as `****`) |
| Dates | probe collection with `z.any()` on `status_date` | Unquoted YAML dates reach the schema as `Date`; `isoDate`'s `z.preprocess` normalises them, so entries hold the string `2026-11-20` (same as the CLI) |
| Single-entry `site` | `glob({ pattern: 'site.yaml', base: './content/site' })` | Entry id `site`; `getEntry('site', 'site')` works |
| Astro-added fields | strict schemas on all three collections | Astro injects no keys into entry data; no `.passthrough()` needed |

## Consequences

- One schema definition serves both the CLI and the template; the CLI's `content validate` and the Astro
  build report the same messages.
- The schema package must keep building every schema from the injected `z` (covered by
  `packages/schema/test/factory.test.js`, which spies on the injected instance).
- Astro reports the issue path and message but not the YAML line; the CLI's `content validate` remains
  the place for line numbers.

## Fallback (not needed now)

If a later Astro version rejects the injected-zod factory: the CLI keeps validating with the package
zod (`re-engine content validate` runs before every build), and the template declares permissive
collection schemas and wraps the plain, already-validated data. No content format change would be
needed, so `schema_version` would stay 1; only the template wiring changes. If Astro starts adding keys
to entry data, the template wrapper applies `.passthrough()` on its side only.
