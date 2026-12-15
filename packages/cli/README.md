# @website-engine/cli

The `re-engine` command-line tool: validators for rule data, intake, brief and site content, and the
`check` runner for built HTML.

```bash
node packages/cli/bin/re-engine.js --help
```

- Commands, flags, exit codes and environment variables: `docs/contracts/cli.md`.
- Findings and reports (`schema/report.schema.json`): `docs/contracts/findings-and-reports.md`.
- Check plugins and the runner: `docs/contracts/check-plugins.md`.
- Suppressions and acknowledgments: `docs/contracts/suppressions-and-acks.md`.

`main(argv, { plugins, getBrowser })` (exported from `src/main.js`) runs the CLI in-process with
injected plugins and a browser provider, for tests.
