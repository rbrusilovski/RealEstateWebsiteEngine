# Schema migrations

`SCHEMA_VERSION` (`src/version.js`) versions the content, intake, brief and suppressions schemas. Sites
record the version they were built against (vendored copy, Phase 4).

## Policy

- Adding an optional field or a new enum value does **not** bump `SCHEMA_VERSION`. Note it in
  `CHANGELOG.md`.
- Removing a field, renaming a field, narrowing a type or enum, changing the site layout
  (`src/layout.js`), or making a field required **does** bump `SCHEMA_VERSION`, with an entry below.
- After any schema change run `npm run schemas:export` and commit the regenerated JSON Schemas;
  `npm run schemas:check` fails on drift.

## How to add an entry

```
## v<N> (<date>, engine <version>)
- Change: what changed, with field paths.
- Why: the reason or decision id.
- Migrate: the exact edits an existing site needs (or the script that makes them).
```

## v1 (2026-12-15, engine 0.1.0)

- Initial schema: site, people, listings, claims, reviews, neighborhoods, posts, market-reports;
  intake; brief; suppressions. Layout `<site>/content/<collection>/`, media in `<site>/media/`.
- Migrate: nothing (first version).
