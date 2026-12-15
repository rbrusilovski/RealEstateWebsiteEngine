// JSDoc typedefs for the CLI's public contracts. No runtime code.

/**
 * @typedef {{ stdout: (s: string) => void, stderr: (s: string) => void }} Io
 *
 * @typedef {Object} Command
 * @property {string} name                       e.g. "data validate"
 * @property {string} summary                    one line for --help
 * @property {string} usage
 * @property {import('node:util').ParseArgsConfig['options']} options
 * @property {Array<[string, string]>} [optionHelp]
 * @property {{ min: number, max: number|null, names: string[] }} positionals
 * @property {(ctx: { positionals: string[], values: object, io: Io, env: object, cwd: string, commands: Command[] }) => Promise<number>} run
 *
 * @typedef {Object} Location
 * @property {'dist'|'site'|'engine'|'input'} root
 * @property {string|null} file   POSIX path relative to root
 * @property {string|null} page
 * @property {number|null} line
 * @property {number|null} column
 * @property {string|null} selector
 * @property {string|null} field
 * @property {string|null} excerpt
 *
 * @typedef {Object} Finding
 * @property {string} id            `RULE#<10 hex>` fingerprint (line/column excluded)
 * @property {string} rule
 * @property {'blocker'|'confirm'|'warn'|'info'} severity
 * @property {string} category
 * @property {string} check
 * @property {string} message
 * @property {string|null} fix
 * @property {Location} location
 * @property {object|null} evidence
 * @property {string} confidence
 * @property {Array<{ title: string, url?: string, ref?: string, evidence_label: 'P'|'S'|'E' }>} sources
 * @property {boolean} non_suppressible
 * @property {'open'|'suppressed'|'acknowledged'} status
 * @property {object|null} suppression
 * @property {object|null} acknowledgment
 *
 * @typedef {Object} Rule
 * @property {string} id
 * @property {string} description
 * @property {string} category
 * @property {string} check
 * @property {'blocker'|'confirm'|'warn'|'info'} severity
 * @property {string} confidence           effective (own or inherited from meta)
 * @property {any[]} sources               effective
 * @property {string} last_verified        effective
 * @property {string} verify_note          effective
 * @property {boolean} non_suppressible
 * @property {string} [fix]
 * @property {object} [applies_to]
 * @property {object} [params]
 * @property {string} file                 data file the rule came from
 * @property {string} domain
 *
 * @typedef {Object} RuleRegistry
 * @property {(id: string) => Rule|undefined} get
 * @property {(id: string) => boolean} has
 * @property {() => Rule[]} all
 * @property {(rule: Rule, ctx: { segment?: string, states?: string[] }) => boolean} appliesTo   segments, states and exclude_states (Step 2.2)
 *
 * @typedef {Object} DataFile
 * @property {string} path      POSIX path relative to the engine root (or input path)
 * @property {object} meta
 * @property {object} body      all top-level keys except meta
 * @property {'engine'|'input'} root
 *
 * @typedef {Object} DataSet
 * @property {DataFile[]} files
 * @property {(metaId: string) => DataFile|undefined} byId
 * @property {(kind: string) => DataFile[]} byKind
 * @property {RuleRegistry} rules
 * @property {Finding[]} issues
 *
 * @typedef {Object} Page
 * @property {string} file        POSIX path relative to dist
 * @property {string} urlPath     e.g. "/about/"
 * @property {number} size
 * @property {string} html     decoded text (lossy when not valid UTF-8)
 * @property {boolean} utf8    false when the bytes are not valid UTF-8
 * @property {() => any} tree     memoized parse5 document with source locations
 * @property {() => Array<{ code: string, line: number, col: number }>} parseErrors
 *
 * @typedef {Object} DistFile
 * @property {string} file
 * @property {string} ext
 * @property {number} size
 * @property {() => string} readText   UTF-8 text of a text file (oversize text files and symlinks are not listed)
 * @property {(opts?: { maxBytes?: number }) => Buffer} readBytes  exact bytes (contained, no symlinks; default cap 50 MB)
 *
 * @typedef {Object} Entry
 * @property {string} id
 * @property {string} collection
 * @property {string} file       POSIX path relative to the site root
 * @property {string} abs
 * @property {any} raw          parsed frontmatter or YAML (undefined when it did not parse)
 * @property {object|null} data validated data, null when the entry is invalid
 * @property {boolean} valid
 * @property {string|undefined} body       Markdown body (.md entries)
 * @property {number|undefined} bodyStartLine
 * @property {(path: PropertyKey[]) => { line: number|null, column: number|null }} locate
 *
 * @typedef {Object} SiteModel
 * @property {string} root
 * @property {object|null} config                site entry data
 * @property {Map<string, Entry[]>} entries
 * @property {object|null} intake               validated intake data (check runs only)
 * @property {object|null} intakeDoc            { file, raw, data, locate, issues }
 * @property {object|null} brief                validated brief data (check runs only)
 * @property {object|null} briefDoc             { file, raw, data, locate, issues }; brief_ref resolves against raw
 * @property {object|null} suppressions         reserved; the runner loads suppressions.yaml itself
 * @property {string|null} suppressionsFile
 * @property {Finding[]} issues
 *
 * @typedef {Object} CheckPlugin
 * @property {string} id
 * @property {string} title
 * @property {string[]} tags
 * @property {Array<'dist'|'site'|'intake'>} inputs
 * @property {string[]} rules
 * @property {Array<'check'|'intake-validate'|'content-validate'>} [commands]   default ['check'] (C12)
 * @property {boolean} [needsBrowser]
 * @property {boolean} [releaseOnly]
 * @property {Record<string, (z: any) => any>} [paramsSchemas]
 * @property {(ctx: CheckContext) => (void|Promise<void>)} run
 *
 * @typedef {Object} CheckContext
 * @property {{ release: boolean, only: string[], now: Date, command: string }} options
 * @property {{ root: string, pages: Page[], files: DistFile[] } | null} dist
 * @property {SiteModel|null} site
 * @property {object|null} intake
 * @property {RuleRegistry} rules
 * @property {DataSet} data            deep-frozen (C2)
 * @property {{ root: string, version: string, dataVersions: Record<string, number>, stale: object }} engine
 * @property {Readonly<{ segment?: string, states?: string[] }>} scope   the run's `applies_to` scope (site, else intake; empty = everything in scope)
 * @property {any} [browser]
 * @property {(ruleId: string, f: { message: string, location?: object, fix?: string, evidence?: object, key?: string }) => void} report
 * @property {(ruleId: string) => boolean} applies   whether the rule applies to `scope` (report only rules that do)
 */

export {};
