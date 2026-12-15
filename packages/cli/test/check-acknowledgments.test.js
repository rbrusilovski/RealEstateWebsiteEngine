import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { main } from '../src/main.js';
import { defaultPlugins } from '../src/checks/index.js';
import { ackTargetMatches } from '../src/acknowledgments/apply.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy, editYaml } from '../../../test/helpers/fixture-copy.js';
import { makeEngineRoot, removeEngineRoot, fakeRulesYaml } from '../../../test/helpers/engine-root.js';

const confirm = {
  id: 'fake.confirm', title: 'Fake confirm', tags: ['fake'], inputs: ['dist'], rules: ['FAKE-CONFIRM'],
  run(ctx) { for (const p of ctx.dist.pages) ctx.report('FAKE-CONFIRM', { message: `Confirm ${p.urlPath}`, location: { file: p.file, page: p.urlPath } }); },
};

async function runWithAcks(acks) {
  const root = makeEngineRoot({ 'fake.yaml': fakeRulesYaml([{ id: 'FAKE-CONFIRM', check: 'fake.confirm', severity: 'confirm' }]) });
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    if (acks) editYaml(path.join(site, 'content/site/site.yaml'), (d) => d.setIn(['compliance'], { acknowledged: acks }));
    const r = await main(['check', 'test/fixtures/html/minimal', '--site', site, '--format', 'json'], {
      env: { RE_ENGINE_NOW: '2026-12-15', RE_ENGINE_ROOT: root }, cwd: REPO_ROOT, plugins: [...defaultPlugins, confirm],
    });
    return { ...r, report: JSON.parse(r.stdout) };
  } finally { removeCopy(site); removeEngineRoot(root); }
}
const ack = (extra = {}) => ({ rule: 'FAKE-CONFIRM', by: 'Fixture Broker', role: 'broker', date: '2026-12-15', note: 'Reviewed with the broker of record.', ...extra });

test('unacknowledged confirm findings -> exit 1', async () => {
  const r = await runWithAcks(null);
  assert.equal(r.exitCode, 1);
  assert.equal(r.report.summary.confirm, 2);
});

test('acknowledged confirm findings -> exit 0, listed under Acknowledged', async () => {
  const r = await runWithAcks([ack()]);
  assert.equal(r.exitCode, 0);
  assert.equal(r.report.summary.acknowledged, 2);
  assert.deepEqual(r.report.findings.filter((f) => f.rule === 'FAKE-CONFIRM')[0].acknowledgment, { by: 'Fixture Broker', role: 'broker', date: '2026-12-15', note: 'Reviewed with the broker of record.' });
});

test('targeted acknowledgment clears only the matching page; ack on a blocker rule does nothing; ACK-UNUSED', async () => {
  const r = await runWithAcks([ack({ target: '/about/' }), ack({ rule: 'HTML-LANG' }), ack({ target: 'nowhere/**' })]);
  assert.equal(r.exitCode, 1);
  const conf = r.report.findings.filter((f) => f.rule === 'FAKE-CONFIRM');
  assert.deepEqual(conf.map((f) => `${f.location.page}:${f.status}`).sort(), ['/:open', '/about/:acknowledged']);
  const unused = r.report.findings.filter((f) => f.rule === 'ACK-UNUSED');
  assert.equal(unused.length, 2);
  assert.ok(unused.some((f) => /severity is blocker/.test(f.message)));
  assert.ok(unused.every((f) => f.location.file === 'content/site/site.yaml' && f.location.line > 1));
});

test('ackTargetMatches: id, file glob, page glob', () => {
  const f = { id: 'X-Y#1', location: { file: 'a/index.html', page: '/a/' } };
  assert.ok(ackTargetMatches(undefined, f));
  assert.ok(ackTargetMatches('X-Y#1', f));
  assert.ok(ackTargetMatches('a/*.html', f));
  assert.ok(ackTargetMatches('/a/', f));
  assert.ok(!ackTargetMatches('/b/', f));
});
