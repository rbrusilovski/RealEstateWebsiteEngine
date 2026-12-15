import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../helpers/paths.js';
import { COMMANDS } from '../../packages/cli/src/commands/index.js';

const read = (...p) => fs.readFileSync(path.join(REPO_ROOT, ...p), 'utf8');
const exists = (...p) => fs.existsSync(path.join(REPO_ROOT, ...p));

test('ADR-0001 lists options (a)-(d) and is accepted', () => {
  const adr = read('docs', 'decisions', 'ADR-0001-browser-runtime.md');
  for (const opt of ['(a)', '(b)', '(c)', '(d)']) assert.ok(adr.includes(opt), `missing option ${opt}`);
  assert.match(adr, /^Status: Accepted/m);
});

test('ADR-0002..0004 exist with a status line', () => {
  const dir = path.join(REPO_ROOT, 'docs', 'decisions');
  const files = fs.readdirSync(dir);
  for (const n of ['0002', '0003', '0004']) {
    const f = files.find((x) => x.startsWith(`ADR-${n}-`) && x.endsWith('.md'));
    assert.ok(f, `ADR-${n} missing`);
    assert.match(fs.readFileSync(path.join(dir, f), 'utf8'), /^Status: /m);
  }
});

test('architecture.md has sections 1.1-1.6', () => {
  const arch = read('docs', 'architecture.md');
  for (let i = 1; i <= 6; i += 1) assert.match(arch, new RegExp(`^## 1\\.${i} `, 'm'), `missing 1.${i}`);
});

test('every contracts doc exists', () => {
  for (const f of ['content-model.md', 'intake-and-brief.md', 'data-files.md', 'findings-and-reports.md',
    'suppressions-and-acks.md', 'check-plugins.md', 'cli.md']) {
    assert.ok(exists('docs', 'contracts', f), `docs/contracts/${f} missing`);
  }
});

test('README and cli.md list every CLI command from the registry', () => {
  const readme = read('README.md');
  const cli = read('docs', 'contracts', 'cli.md');
  for (const cmd of COMMANDS) {
    assert.ok(readme.includes(`re-engine ${cmd.name}`), `README missing ${cmd.name}`);
    assert.ok(cli.includes(`\`${cmd.name}\``), `cli.md missing ${cmd.name}`);
  }
  assert.match(readme, /^## Shared snapshot$/m);
});

test('package READMEs and MIGRATIONS.md exist', () => {
  for (const p of [['packages', 'schema', 'README.md'], ['packages', 'cli', 'README.md'],
    ['packages', 'schema', 'MIGRATIONS.md'], ['data', 'README.md'], ['knowledge', 'README.md']]) {
    assert.ok(exists(...p), `${p.join('/')} missing`);
  }
  assert.match(read('packages', 'schema', 'MIGRATIONS.md'), /^## v1 /m);
});
