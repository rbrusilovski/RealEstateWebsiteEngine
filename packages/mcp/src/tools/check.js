// Check tool (Step 1.3): `check` mirrors `re-engine check <dist> [--site DIR] [--only LIST] [--release]
// [--no-browser] [--out-dir DIR]`. The handler only checks and maps its arguments, calls
// `@website-engine/cli/api` and wraps the report; the check plugins and rules live in packages/cli (A8).
// It writes no file unless the caller passes `out_dir`, and then only report.md and report.json there.
import {
  objectSchema, absolutePathSchema, rejectUnknown, absPath, bool, stringList, reportResult, runTool,
} from './validate.js';

const ARGS = ['dist', 'site', 'only', 'release', 'browser', 'out_dir'];

/** `check` → `re-engine check <dist>`. */
export const checkTool = {
  name: 'check',
  title: 'Check a built site',
  description: 'Run the check plugins over a built site (dist), optionally with its client site directory '
    + '(re-engine check). Returns the same JSON report as the CLI with --format json (also as '
    + 'structuredContent). report.result.exit_code is the CLI exit code: 0 nothing blocks, 1 an open blocker '
    + 'or unacknowledged confirm finding, 2 a usage or engine error such as a missing input, a crashed check '
    + 'or an unavailable browser (then isError is true). Paths must be absolute. Writes no files unless '
    + 'out_dir is given.',
  inputSchema: objectSchema({
    dist: absolutePathSchema('Absolute path of the built site directory (dist).'),
    site: absolutePathSchema('Absolute path of the client site directory (content, intake, brief, suppressions).'),
    only: {
      type: 'array',
      items: { type: 'string', minLength: 1 },
      minItems: 1,
      description: 'Check plugin ids or tags to run (not with release).',
    },
    release: { type: 'boolean', description: 'Also run release gates (requires site; cannot be combined with only). Default false.' },
    browser: { type: 'boolean', description: 'Run browser checks (default true); false is the CLI\'s --no-browser, and each skipped browser check reports BROWSER-SKIPPED.' },
    out_dir: absolutePathSchema('Absolute directory to also write report.md and report.json into (created if missing), as the CLI\'s --out-dir.'),
  }, ['dist']),
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  cliCommand: 'check',
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ARGS);
    const dist = absPath(args, 'dist', { required: true });
    const site = absPath(args, 'site') ?? null;
    const outDir = absPath(args, 'out_dir');
    const only = stringList(args, 'only') ?? [];
    const res = await api.check({
      dist,
      site,
      labels: { dist, site: site ?? undefined },
      only,
      release: bool(args, 'release', false),
      browser: bool(args, 'browser', true),
    });
    if (outDir === undefined) return reportResult(res);
    const written = api.writeReportFiles(res.report, outDir, { display: { target: dist, site } });
    return reportResult(res, [`Wrote ${written.join(' and ')}.`]);
  }),
};
