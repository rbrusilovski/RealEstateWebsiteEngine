import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { renderMarkdown, escapeText } from '../src/reporters/markdown.js';
import { collapseLineBreaks } from '../src/util/text.js';
import { renderJson } from '../src/reporters/json.js';
import { emitReport, checkFormat } from '../src/reporters/emit.js';
import { buildReport } from '../src/model/report.js';
import { makeFinding } from '../src/model/finding.js';
import { main } from '../src/main.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';
import { copyFixture, removeCopy } from '../../../test/helpers/fixture-copy.js';

const GOLDEN = new URL('./golden/', import.meta.url);
const now = new Date('2026-12-15T12:00:00.000Z');
// J2-12: link, image and emphasis syntax in suppression and acknowledgment text.
const MD_ATTACK = '[x](javascript:alert(1)) ![i](https://tracker.example/p.png) **b**';
const rule = (id, severity) => ({ id, severity, category: 'seo', check: 'core.html-basics', confidence: 'engine', non_suppressible: false, fix: 'Keep a single h1 that names the page.', sources: [] });

function sampleReport() {
  const blocker = makeFinding(rule('HTML-ONE-H1', 'blocker'), { message: 'Page has 2 <h1> elements; expected exactly 1.', location: { root: 'dist', file: 'about/index.html', page: '/about/', line: 12, column: 5, selector: 'h1', excerpt: '<h1>About <script>alert(1)</script>' }, evidence: { count: 2 } });
  const warn = makeFinding(rule('HTML-PARSE-ERROR', 'warn'), { message: 'Parse error duplicate-attribute | `code`\nnext line', location: { root: 'dist', file: 'index.html', page: '/', line: 3, column: 9 } });
  const confirm = { ...makeFinding(rule('FIX-CONFIRM', 'confirm'), { message: 'Confirm the disclosure', location: { root: 'dist', file: 'index.html' } }), status: 'acknowledged', acknowledgment: { by: `Op Name ${MD_ATTACK}`, role: 'broker', date: '2026-12-01', note: `Broker confirmed. ${MD_ATTACK}` } };
  const supp = { ...makeFinding(rule('HTML-ONE-H1', 'blocker'), { message: 'Second h1 on listing', location: { root: 'dist', file: 'listings/a/index.html', page: '/listings/a/' } }), status: 'suppressed', suppression: { justification: `Brief signature move repeats the street as a second heading. ${MD_ATTACK}`, brief_ref: 'signature_move', added_by: `Op Name ${MD_ATTACK}`, date: '2026-12-15', expires: null } };
  const info = makeFinding(rule('CHECK-SKIPPED', 'info'), { message: 'core.site-gates skipped: no --site', location: { root: 'input' } });
  const conf = makeFinding(rule('NEEDS-OK', 'confirm'), { message: 'Open confirm', location: { root: 'site', file: 'content/site/site.yaml', field: 'nap.phone', line: 4 } });
  return buildReport({
    kind: 'check', now, inputs: { dist: '/abs/dist', site: '/abs/site' }, options: { release: false },
    findings: [blocker, warn, confirm, supp, info, conf],
    checks: [{ id: 'core.html-basics', title: 'HTML basics', status: 'ran', reason: null, findings: 3, duration_ms: 1 }, { id: 'core.site-gates', title: 'Site gates', status: 'skipped', reason: 'needs --site', findings: 0, duration_ms: 0 }],
    rulesToConfirm: [{ id: 'NEEDS-OK', description: 'A secondary rule <b>', confidence: 'secondary', verify_note: 'Ask the broker.', sources: [] }],
    errors: [{ code: 'BROWSER-UNAVAILABLE', message: 'No browser runtime' }],
  });
}

function golden(name, actual) {
  const file = new URL(name, GOLDEN);
  if (process.env.UPDATE_GOLDEN === '1') fs.writeFileSync(file, actual);
  assert.equal(actual, fs.readFileSync(file, 'utf8'));
}

test('markdown golden: full check report', () => {
  golden('check-full.md', renderMarkdown(sampleReport(), { display: { target: 'test/fixtures/html/minimal', site: 'site-dir' } }));
});

test('J2-12: suppression and acknowledgment text is escaped (no live link, image or emphasis)', () => {
  const md = renderMarkdown(sampleReport(), { display: { target: 'dist', site: null } });
  const lines = md.split('\n').filter((l) => /^ {2}(Suppressed:|Acknowledged by )/.test(l));
  assert.equal(lines.length, 2);
  for (const l of lines) {
    assert.ok(l.includes('javascript:alert') && l.includes('tracker.example'), l);
    for (const bad of ['](', '![', '**']) assert.ok(!l.includes(bad), `unescaped ${bad} in: ${l}`);
  }
  // each field is escaped: justification, added_by (Suppressed); by, note (Acknowledged)
  const count = (l) => l.split('\\[x\\]\\(javascript:alert\\(1\\)\\)').length - 1;
  assert.equal(count(lines.find((l) => l.startsWith('  Suppressed:'))), 2);
  assert.equal(count(lines.find((l) => l.startsWith('  Acknowledged by'))), 2);
});

test('markdown golden: passing validate report', () => {
  const r = buildReport({ kind: 'content-validate', now, inputs: { files: ['/abs/site'] } });
  golden('validate-pass.md', renderMarkdown(r, { display: { target: 'test/fixtures/clients/harbor-solo-tx' } }));
});

test('markdown escapes input-derived text and never prints absolute inputs (C20)', () => {
  const md = renderMarkdown(sampleReport(), { display: { target: 'dist', site: null } });
  assert.doesNotMatch(md, /<script>/);
  assert.match(md, /&lt;script&gt;/);
  assert.match(md, /&#124; &#96;code&#96; next line/);
  assert.doesNotMatch(md, /\/abs\//);
  assert.match(md, /Site: none/);
  assert.equal(escapeText('a\r\n  b|c`d<e>&'), 'a b&#124;c&#96;d&lt;e&gt;&amp;');
  assert.equal(escapeText(null), '');
});

test('header lines and data-stale days', () => {
  const r = buildReport({ kind: 'data-stale', now, options: { days: 90 }, inputs: { files: ['/x'] } });
  const md = renderMarkdown(r, { headerLines: ['Compliance checklist <for> review'] });
  assert.match(md, /^# re-engine data stale report\nCompliance checklist &lt;for&gt; review\nTarget: \/x · Days: 90 · /);
  assert.match(renderMarkdown(buildReport({ kind: 'check', now }), {}), /Target: \(none\)/);
});

test('json reporter round-trips', () => {
  const r = sampleReport();
  const text = renderJson(r);
  assert.ok(text.endsWith('}\n'));
  assert.deepEqual(JSON.parse(text), r);
});

test('emitReport writes report.md and report.json to --out-dir', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-emit-'));
  try {
    const r = sampleReport();
    const out = emitReport(r, { format: 'json', outDir: 'nested/out', cwd: dir });
    assert.deepEqual(JSON.parse(out), r);
    assert.equal(fs.readFileSync(path.join(dir, 'nested/out/report.json'), 'utf8'), out);
    assert.match(fs.readFileSync(path.join(dir, 'nested/out/report.md'), 'utf8'), /^# re-engine check report/);
    assert.match(emitReport(r, {}), /^# re-engine check report/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(checkFormat('md'), 'md');
  assert.throws(() => checkFormat('html'), /--format must be md or json/);
});

/** True when `md` has an unescaped occurrence of the Markdown syntax we escape (J1-22). */
function unescapedSyntax(md) {
  const bad = [];
  if (/(^|[^\\])\[/m.test(md)) bad.push('[');
  for (const t of ['](', '![', '**']) if (md.includes(t)) bad.push(t);
  return bad;
}

test('J1-22: TODO values with a link, an image and emphasis render with no live Markdown syntax', async () => {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    const f = path.join(site, 'content/posts/winter-market-notes.md');
    const evil = 'TODO: see [click me](javascript:alert(1)) and ![x](https://tracker.example/p.png) **now** _really_ # ~~gone~~';
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('summary: Fewer listings, patient buyers, and why porches still sell houses.', `summary: "${evil}"`) + `\n${evil}\n`);
    const r = await main(['content', 'validate', site], { env: { RE_ENGINE_NOW: '2026-12-15T12:00:00Z' }, cwd: REPO_ROOT });
    assert.equal(r.exitCode, 0, r.stdout);
    const lines = r.stdout.split('\n').filter((l) => l.includes('click me'));
    assert.equal(lines.length, 2, r.stdout);
    assert.deepEqual(unescapedSyntax(lines.join('\n')), []);
    assert.ok(lines[0].includes('\\[click me\\]\\(javascript:alert\\(1\\)\\)'), lines[0]);
    assert.ok(lines[0].includes('\\*\\*now\\*\\*'));
  } finally { removeCopy(site); }
});

test('J1-22: a dist file named like a Markdown link is escaped in location file and page', async () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 're-engine-md-'));
  try {
    const name = '[click me](javascript:alert(1)).html';
    fs.writeFileSync(path.join(dist, name), '<!doctype html><html><head><meta charset="utf-8"><title>x</title></head><body><h1>x</h1></body></html>');
    const r = await main(['check', dist], { env: { RE_ENGINE_NOW: '2026-12-15T12:00:00Z' }, cwd: REPO_ROOT });
    assert.equal(r.exitCode, 1, r.stdout);
    const line = r.stdout.split('\n').find((l) => l.startsWith('- `HTML-LANG`'));
    assert.ok(line, r.stdout);
    assert.deepEqual(unescapedSyntax(line), []);
    assert.ok(line.includes('\\[click me\\]\\(javascript:alert\\(1\\)\\).html'), line);
    assert.match(line, /page \/\\\[click me\\\]/);
  } finally { fs.rmSync(dist, { recursive: true, force: true }); }
});

test('J1-22: escapeText escapes \\ [ ] ( ) ! * _ # ~ and keeps entities intact', () => {
  assert.equal(escapeText('\\ [ ] ( ) ! * _ # ~'), '\\\\ \\[ \\] \\( \\) \\! \\* \\_ \\# \\~');
  assert.equal(escapeText('`a|b` <c> & d'), '&#96;a&#124;b&#96; &lt;c&gt; &amp; d');
});

test('J1-28: a 1 MB run of spaces between two newlines goes through makeFinding and escapeText in linear time', () => {
  const text = `start\n${' '.repeat(1024 * 1024)}\nend`;
  const noBreak = `start${' '.repeat(1024 * 1024)}x\n`;
  for (const input of [text, noBreak]) {
    let t0 = performance.now();
    const f = makeFinding(rule('X-RULE', 'warn'), { message: input });
    const mf = performance.now() - t0;
    t0 = performance.now();
    const esc = escapeText(input);
    const et = performance.now() - t0;
    assert.ok(mf < 200, `makeFinding took ${mf} ms`);
    assert.ok(et < 200, `escapeText took ${et} ms`);
    assert.ok(f.message.length <= 500);
    assert.ok(!esc.includes('\n'));
  }
  assert.equal(escapeText(text), 'start end');
});

test('J1-28: collapseLineBreaks matches the old \\s*[\\r\\n]+\\s* replacement on generated cases', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const alphabet = ['a', 'b', ' ', '\t', '\n', '\r', ' ', ' '];
  for (let i = 0; i < 20000; i += 1) {
    const s = Array.from({ length: rnd(12) }, () => alphabet[rnd(alphabet.length)]).join('');
    assert.equal(collapseLineBreaks(s), s.replace(/\s*[\r\n]+\s*/g, ' '), JSON.stringify(s));
    assert.equal(collapseLineBreaks(s, /\n+/), s.replace(/\s*\n\s*/g, ' '), JSON.stringify(s));
  }
});

test('J1-28: the claim-label repro ("TODO: confirm" + 200 000 spaces + "x") runs content validate in under 5 s', async () => {
  const site = copyFixture(fixture('clients/harbor-solo-tx'));
  try {
    const f = path.join(site, 'content/claims/homes-closed-2025.yaml');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('label: Homes closed in 2025', `label: "TODO: confirm${' '.repeat(200000)}x"`));
    const t0 = performance.now();
    const r = await main(['content', 'validate', site, '--format', 'json'], { env: { RE_ENGINE_NOW: '2026-12-15T12:00:00Z' }, cwd: REPO_ROOT });
    const ms = performance.now() - t0;
    assert.ok(ms < 5000, `took ${ms} ms`);
    assert.equal(r.exitCode, 0, r.stdout);
    const todo = JSON.parse(r.stdout).findings.find((x) => x.rule === 'CONTENT-TODO-DRAFT' && x.location.file === 'content/claims/homes-closed-2025.yaml');
    assert.ok(todo && todo.message.length <= 500);
    const md = await main(['content', 'validate', site], { env: { RE_ENGINE_NOW: '2026-12-15T12:00:00Z' }, cwd: REPO_ROOT });
    assert.ok(performance.now() - t0 < 5000);
    assert.equal(md.exitCode, 0);
  } finally { removeCopy(site); }
});
