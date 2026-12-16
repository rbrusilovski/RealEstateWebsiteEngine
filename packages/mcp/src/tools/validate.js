// Validate tools (Step 1.3): `data_validate`, `data_stale`, `intake_validate`, `brief_validate` and
// `content_validate`, one per `re-engine` validate command. Each handler only checks and maps its
// arguments, calls `@website-engine/cli/api` and wraps the report; the rules live in packages/cli (A8).
//
// This module also holds the argument and result helpers the check tool shares. It imports only node
// built-ins: the CLI API is loaded lazily inside each call, so the server still lists its tools when
// the plugin's npm dependencies are not installed (risk R3, ADR-0005).
import path from 'node:path';

/** Load the programmatic CLI API (lazily; a missing install surfaces as ERR_MODULE_NOT_FOUND). */
export const loadApi = () => import('@website-engine/cli/api');

/** A bad tool argument: reported as a tool result with `isError: true`, never a JSON-RPC error. */
export class ToolArgumentError extends Error {}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** JSON Schema (2020-12) of an absolute path argument. */
export const absolutePathSchema = (description) => ({ type: 'string', minLength: 1, description });

/** An input schema: a closed object of the given properties. */
export function objectSchema(properties, required = []) {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
    additionalProperties: false,
  };
}

/** Refuse argument names the tool does not take. */
export function rejectUnknown(args, allowed) {
  if (!isPlainObject(args)) throw new ToolArgumentError('arguments must be an object');
  const unknown = Object.keys(args).filter((k) => !allowed.includes(k));
  if (unknown.length > 0) {
    throw new ToolArgumentError(`unknown argument${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')} (accepted: ${allowed.join(', ') || 'none'})`);
  }
}

function checkAbsolute(value, name) {
  if (typeof value !== 'string' || value === '') throw new ToolArgumentError(`${name} must be a non-empty absolute path`);
  if (!path.isAbsolute(value)) throw new ToolArgumentError(`${name} must be an absolute path, got "${value}" (relative paths are not accepted)`);
  return value;
}

/** An absolute path argument; `undefined` when optional and absent. */
export function absPath(args, name, { required = false } = {}) {
  if (args[name] === undefined || args[name] === null) {
    if (required) throw new ToolArgumentError(`missing required argument ${name} (an absolute path)`);
    return undefined;
  }
  return checkAbsolute(args[name], name);
}

/** An optional array of absolute paths (default `[]`). */
export function absPaths(args, name) {
  const v = args[name];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ToolArgumentError(`${name} must be an array of absolute paths`);
  return v.map((p, i) => checkAbsolute(p, `${name}[${i}]`));
}

/** An optional boolean argument. */
export function bool(args, name, fallback) {
  const v = args[name];
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'boolean') throw new ToolArgumentError(`${name} must be true or false`);
  return v;
}

/** An optional whole number (≥ 0); `undefined` when absent. */
export function wholeNumber(args, name) {
  const v = args[name];
  if (v === undefined || v === null) return undefined;
  if (!Number.isInteger(v) || v < 0) throw new ToolArgumentError(`${name} must be a whole number ≥ 0`);
  return v;
}

/** An optional non-empty array of non-empty strings; `undefined` when absent. */
export function stringList(args, name) {
  const v = args[name];
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v) || v.length === 0 || v.some((s) => typeof s !== 'string' || s.trim() === '')) {
    throw new ToolArgumentError(`${name} must be a non-empty array of non-empty strings`);
  }
  return v.map((s) => s.trim());
}

/** A plain text tool result with `isError: true`. */
export const errorResult = (message) => ({ content: [{ type: 'text', text: message }], isError: true });

/**
 * Wrap an API result: the report as JSON text plus `structuredContent` (the same JSON), and
 * `isError: true` only when the command's exit code is 2 (usage or engine error).
 */
export function reportResult({ report, exitCode }, extraText = []) {
  const text = JSON.stringify(report, null, 2);
  return {
    content: [{ type: 'text', text }, ...extraText.map((t) => ({ type: 'text', text: t }))],
    structuredContent: JSON.parse(text),
    ...(exitCode === 2 ? { isError: true } : {}),
  };
}

/**
 * Run a tool body: argument errors and the API's usage and engine errors (exit 2 in the CLI) become
 * `isError: true` results naming the problem; anything else (a missing install included) is left to the
 * server, which reports it.
 * @param {(api: any) => Promise<object>} body
 */
export async function runTool(body) {
  const api = await loadApi(); // a missing module is left to the server: the `npm ci` message (R3)
  try {
    return await body(api);
  } catch (err) {
    if (err instanceof ToolArgumentError || err instanceof api.UsageError || err instanceof api.EngineError) {
      return errorResult(err.message);
    }
    throw err;
  }
}

const READ_ONLY = Object.freeze({ readOnlyHint: true, openWorldHint: false });

const EXIT_NOTE = 'Returns the same JSON report as the CLI with --format json (also as structuredContent). '
  + 'report.result.exit_code is the CLI exit code: 0 nothing blocks, 1 an open blocker or unacknowledged '
  + 'confirm finding, 2 a usage or engine error (then isError is true). Paths must be absolute.';

const PATHS_SCHEMA = {
  type: 'array',
  items: { type: 'string', minLength: 1 },
  description: 'Absolute paths of data files, knowledge notes or directories. Omit to use the engine\'s data/ and knowledge/.',
};

/** `data_validate` → `re-engine data validate [paths...]`. */
export const dataValidateTool = {
  name: 'data_validate',
  title: 'Validate engine data',
  description: `Validate engine data files and knowledge notes (re-engine data validate). With no paths, the engine's data/ and knowledge/ are validated and rule producers are cross-checked against the check plugins. ${EXIT_NOTE}`,
  inputSchema: objectSchema({ paths: PATHS_SCHEMA }),
  annotations: READ_ONLY,
  cliCommand: 'data validate',
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ['paths']);
    const paths = absPaths(args, 'paths');
    return reportResult(await api.dataValidate({ paths, labels: paths }));
  }),
};

/** `data_stale` → `re-engine data stale [paths...] [--days N]`. */
export const dataStaleTool = {
  name: 'data_stale',
  title: 'List stale engine data',
  description: `List rules, data files and knowledge notes not verified within days days (re-engine data stale). ${EXIT_NOTE}`,
  inputSchema: objectSchema({
    paths: PATHS_SCHEMA,
    days: { type: 'integer', minimum: 0, description: 'Age limit in days (default: the same as re-engine data stale).' },
  }),
  annotations: READ_ONLY,
  cliCommand: 'data stale',
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ['paths', 'days']);
    const paths = absPaths(args, 'paths');
    const days = wholeNumber(args, 'days');
    return reportResult(await api.dataStale({ paths, labels: paths, ...(days === undefined ? {} : { days }) }));
  }),
};

/** `intake_validate` → `re-engine intake validate <file>`. */
export const intakeValidateTool = {
  name: 'intake_validate',
  title: 'Validate a client intake',
  description: `Validate one client intake file: schema blockers, TODO warnings and the intake checks (re-engine intake validate). ${EXIT_NOTE}`,
  inputSchema: objectSchema({ file: absolutePathSchema('Absolute path of the intake YAML file.') }, ['file']),
  annotations: READ_ONLY,
  cliCommand: 'intake validate',
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ['file']);
    const file = absPath(args, 'file', { required: true });
    return reportResult(await api.intakeValidate({ file, label: file }));
  }),
};

/** `brief_validate` → `re-engine brief validate <file>`. */
export const briefValidateTool = {
  name: 'brief_validate',
  title: 'Validate a design brief',
  description: `Validate one design brief: schema blockers, BRIEF-UNAPPROVED and TODO warnings (re-engine brief validate). ${EXIT_NOTE}`,
  inputSchema: objectSchema({ file: absolutePathSchema('Absolute path of the brief YAML file.') }, ['file']),
  annotations: READ_ONLY,
  cliCommand: 'brief validate',
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ['file']);
    const file = absPath(args, 'file', { required: true });
    return reportResult(await api.briefValidate({ file, label: file }));
  }),
};

/** `content_validate` → `re-engine content validate <site-dir>`. */
export const contentValidateTool = {
  name: 'content_validate',
  title: 'Validate site content',
  description: `Validate a client site directory: schemas, layout, references, images, TODOs and the content checks (re-engine content validate). ${EXIT_NOTE}`,
  inputSchema: objectSchema({ site_dir: absolutePathSchema('Absolute path of the client site directory.') }, ['site_dir']),
  annotations: READ_ONLY,
  cliCommand: 'content validate',
  handler: (args) => runTool(async (api) => {
    rejectUnknown(args, ['site_dir']);
    const siteDir = absPath(args, 'site_dir', { required: true });
    return reportResult(await api.contentValidate({ siteDir, label: siteDir }));
  }),
};

export const VALIDATE_TOOLS = Object.freeze([
  dataValidateTool, dataStaleTool, intakeValidateTool, briefValidateTool, contentValidateTool,
]);
