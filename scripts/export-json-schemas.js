#!/usr/bin/env node
// Write (or with --check, compare) the generated JSON Schemas (plan 5.9).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toJsonSchemas, toJsonSchema } from '@website-engine/schema';
import { reportSchema } from '../packages/cli/src/model/report.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** @returns {Map<string, string>} repo-relative path -> file text */
export function generate() {
  const { content, data } = toJsonSchemas();
  const out = new Map();
  const text = (o) => `${JSON.stringify(o, null, 2)}\n`;
  for (const [name, s] of Object.entries(content)) out.set(`packages/schema/json/${name}.schema.json`, text(s));
  for (const [name, s] of Object.entries(data)) out.set(`data/schema/${name}.schema.json`, text(s));
  out.set('packages/cli/schema/report.schema.json', text(toJsonSchema(reportSchema, 'report', { title: 're-engine report' })));
  return out;
}

function main(argv) {
  const check = argv.includes('--check');
  const files = generate();
  const drift = [];
  for (const [rel, body] of files) {
    const abs = path.join(ROOT, rel);
    const current = fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
    if (current === body) continue;
    if (check) drift.push(rel);
    else {
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, body);
      process.stdout.write(`wrote ${rel}\n`);
    }
  }
  // Stale generated files that no longer correspond to a schema.
  for (const dir of ['packages/schema/json', 'data/schema']) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) continue;
    for (const f of fs.readdirSync(abs)) {
      const rel = `${dir}/${f}`;
      if (f.endsWith('.schema.json') && !files.has(rel)) drift.push(`${rel} (not generated any more)`);
    }
  }
  if (check) {
    if (drift.length) {
      process.stderr.write(`JSON Schemas are out of date; run npm run schemas:export\n${drift.map((d) => `  ${d}\n`).join('')}`);
      return 1;
    }
    process.stdout.write(`JSON Schemas up to date (${files.size} files)\n`);
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main(process.argv.slice(2));
}
