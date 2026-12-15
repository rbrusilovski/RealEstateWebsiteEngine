// Shared plumbing for the intake / brief / content validate commands.
import fs from 'node:fs';
import path from 'node:path';
import { engineRoot as findEngineRoot } from '../util/paths.js';
import { EngineError } from '../util/errors.js';
import { now as clockNow } from '../util/clock.js';
import { loadCoreRules } from '../data/load-data.js';
import { checkFormat, emitReport } from '../reporters/emit.js';
import { buildReport } from '../model/report.js';
import { documentTodos } from '../site/todo.js';
import { toPointer } from '../util/pointer.js';

/** Resolve engine root, clock and core rules; check --format. */
export function prepareValidate({ values, env }) {
  checkFormat(values.format);
  const root = findEngineRoot(env);
  const now = clockNow(env);
  return { root, now, rules: loadCoreRules(root) };
}

/** Resolve a user path, failing with exit 2 when it does not exist. */
export function requirePath(cwd, p, what = 'file', kind = 'file') {
  const abs = path.resolve(cwd, p);
  if (!fs.existsSync(abs)) throw new EngineError(`${what} not found: ${p}`);
  // J1-19: the expected kind is checked here, so the error names the path instead of failing later.
  const st = fs.statSync(abs);
  if (kind === 'file' && !st.isFile()) throw new EngineError(`${what} is ${st.isDirectory() ? 'a directory' : 'not a regular file'}, expected a file: ${p}`);
  if (kind === 'directory' && !st.isDirectory()) throw new EngineError(`${what} is not a directory: ${p}`);
  return abs;
}

/** Report CONTENT-TODO-DRAFT (warn) for every TODO in a loaded document. */
export function reportTodoDrafts(add, doc) {
  for (const t of documentTodos(doc)) {
    add('CONTENT-TODO-DRAFT', {
      message: t.inBody ? `TODO in the Markdown body: ${t.value}` : `${t.path.join('.')}: ${t.value}`,
      location: { file: doc.file, line: t.line, column: t.column, field: t.inBody ? null : toPointer(t.path) },
      key: t.inBody ? t.key : undefined, // J1-21: line-independent
    });
  }
}

/** Build, render and emit a validate report; returns the exit code. */
export function finishValidate({ kind, now, files, findings, values, io, cwd, display, plugins, rules }) {
  const report = buildReport({
    kind, now, inputs: { files }, options: {}, findings: findings.concat(plugins?.findings ?? []),
    checks: plugins?.checks, errors: plugins?.errors, rulesToConfirm: plugins?.rulesToConfirm, rules,
  });
  io.stdout(emitReport(report, { format: values.format, outDir: values['out-dir'], cwd, display: { target: display } }));
  return report.result.exit_code;
}
