# Dependencies

Every dependency of the engine, pinned exactly (`save-exact`), lockfile committed, installed with `npm ci`.

| Package | Version | Workspace | Kind | Purpose | Why this one | Licence |
|---|---|---|---|---|---|---|
| `zod` | 4.6.7 | packages/schema | runtime | All schemas (content, intake, brief, suppressions, data). | Same version line as Astro 7.5.1's own zod; native `toJSONSchema`. | MIT |
| `yaml` | 2.9.1 | packages/cli | runtime | YAML parsing with line/column positions. | Node ranges + `LineCounter`; duplicate keys rejected; alias limit. | ISC |
| `parse5` | 8.1.1 | packages/cli | runtime | WHATWG HTML parsing for checks. | Spec-compliant, source locations, parse error codes, quirks mode. | MIT |
| `ajv` | 8.20.0 | root | dev | Tests only: validates reports and exported JSON Schemas (2020-12). | Independent JSON Schema validator. | MIT |
| `ajv-formats` | 3.0.1 | root | dev | Tests only: `date`, `uri`, `email` formats for Ajv strict mode. | Official Ajv formats plugin. | MIT |
