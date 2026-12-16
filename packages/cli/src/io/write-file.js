// No-follow file writes into a directory the caller names (review round 1, C13; roadmap §1.8: a tool "writes
// only inside a directory the caller names"). Every file the CLI or the MCP server writes goes through here:
// `report.md` / `report.json` (`reporters/emit.js`) and `broker-checklist.md` (`api.js`).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EngineError } from '../util/errors.js';

/** What a non-regular directory entry is, for the error message. */
function kindOf(st) {
  if (st.isSymbolicLink()) return 'a symbolic link';
  if (st.isDirectory()) return 'a directory';
  return 'not a regular file';
}

/**
 * Refuse a target that exists and is not a regular file (a symlink, a directory, a FIFO, ...). The symlink
 * itself is never followed (`lstat`). A missing target is fine.
 * @param {string} file absolute target path
 * @param {string} [prefix] message prefix naming the caller's option, e.g. `--out-dir out`
 * @throws {EngineError} exit 2, naming the path
 */
export function assertWritableTarget(file, prefix = '') {
  let st;
  try {
    st = fs.lstatSync(file);
  } catch (e) {
    if (e?.code === 'ENOENT') return;
    throw new EngineError(`${prefix ? `${prefix}: ` : ''}cannot write ${file} (${e?.code ?? e?.message})`);
  }
  if (!st.isFile()) {
    throw new EngineError(`${prefix ? `${prefix}: ` : ''}cannot write ${file} (it is ${kindOf(st)}; only a regular file is replaced, a link is never followed)`);
  }
}

/**
 * Write `text` to `file` without following a symlink at `file`: refuse a target that is not a regular file,
 * then write a new temp file (flag `wx`, so it never opens an existing entry) in the same directory and
 * `rename` it over the target. `rename` replaces the directory entry and never writes through a link, so a
 * symlink planted after the check is replaced, not followed, and the other names of a hard-linked target keep
 * their content. The directory itself may be a symlink (the caller's choice).
 * @param {string} file absolute target path
 * @param {string} text
 * @param {{ prefix?: string }} [opts] message prefix naming the caller's option
 * @returns {string} the path written
 */
export function writeFileNoFollow(file, text, { prefix = '' } = {}) {
  assertWritableTarget(file, prefix);
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmp, text, { flag: 'wx' });
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* best effort */ }
    throw new EngineError(`${prefix ? `${prefix}: ` : ''}cannot write ${file} (${e?.code ?? e?.message})`);
  }
  return file;
}
