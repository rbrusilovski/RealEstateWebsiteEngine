// Temporary engine roots for tests that need extra (fake) rule data (RE_ENGINE_ROOT).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO_ROOT } from './paths.js';

const BASE_FILES = ['.claude-plugin/plugin.json', 'data/engine/core-rules.yaml', 'docs/research/niche.md', 'docs/research/design.md', 'docs/research/roadmap.md'];

/**
 * YAML text of a data file holding fake rules (domain quality, provenance inherited from meta).
 * @param {Array<{ id: string, check: string, severity: string, confidence?: string, params?: object }>} rules
 */
export function fakeRulesYaml(rules, { id = 'fake-rules' } = {}) {
  const lines = [
    'meta:', `  id: ${id}`, '  title: Fake rules for tests', '  kind: rules', '  domain: quality', '  version: 1',
    '  last_verified: 2026-12-15', '  confidence: engine', '  sources:', '    - title: Roadmap', '      ref: docs/research/roadmap.md',
    '      evidence_label: E', '  verify_note: Test-only rules; nothing to verify.', '  fixture: true', 'rules:',
  ];
  for (const r of rules) {
    lines.push(`  - id: ${r.id}`, `    description: Fake rule ${r.id} used by tests.`, '    category: quality', `    check: ${r.check}`, `    severity: ${r.severity}`);
    if (r.confidence) lines.push(`    confidence: ${r.confidence}`);
    if (r.params) lines.push(`    params: ${JSON.stringify(r.params)}`);
  }
  return `${lines.join('\n')}\n`;
}

/** Create a temp engine root (copy of the repo's plugin manifest, core rules and research files). */
export function makeEngineRoot(extraData = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-root-'));
  for (const rel of BASE_FILES) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.copyFileSync(path.join(REPO_ROOT, rel), path.join(root, rel));
  }
  for (const [name, text] of Object.entries(extraData)) fs.writeFileSync(path.join(root, 'data', name), text);
  return root;
}

export function removeEngineRoot(root) {
  fs.rmSync(root, { recursive: true, force: true });
}
