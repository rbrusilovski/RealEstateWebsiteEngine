// J1-2: the acceptance script pins the clock before its first CLI call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../helpers/paths.js';

test('phase-1.sh exports RE_ENGINE_NOW before the first $CLI use', () => {
  const lines = fs.readFileSync(path.join(REPO_ROOT, 'scripts/acceptance/phase-1.sh'), 'utf8').split('\n');
  const pin = lines.findIndex((l) => /^export RE_ENGINE_NOW=2026-12-15T12:00:00Z\s*$/.test(l));
  const firstCli = lines.findIndex((l) => /^\s*[^#]*\$CLI\b/.test(l));
  assert.ok(pin >= 0, 'export RE_ENGINE_NOW=2026-12-15T12:00:00Z is missing');
  assert.ok(firstCli >= 0, 'no $CLI use found');
  assert.ok(pin < firstCli, `RE_ENGINE_NOW is set on line ${pin + 1}, after the first $CLI use on line ${firstCli + 1}`);
});
