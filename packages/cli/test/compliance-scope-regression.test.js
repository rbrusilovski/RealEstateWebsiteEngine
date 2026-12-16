// Scope regression over the review probes (Phase 2 Step 7.9; plan/phase2/stage7.md, PLAN.md A24; D-017-D-021).
// (1) Every round 2-5 review probe (test/fixtures/html/scope-probes/, copied from process/phases/phase-2/round-4/
// probes/; the round-5 Reg Z shapes, r5_*, from round-5/probes/ and the charges) is put into its base fixture's homepage, marked (the template's scope marks: the correct legal result,
// the fail-open shapes of rounds 3-4 a blocker) and unmarked (a finding, blocker or confirm, wherever the marked
// result has one; never a silent pass), and compared with table.yaml. (2) Every good state fixture with its scope
// marks stripped (the attributes read from SCOPE_MARKS) gives no blocker: its new findings are confirms (the
// `-UNMARKED` twins) or the ALTERED-IMAGE warn outside CA.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse as parseHtml, serialize } from 'parse5';
import { parse as parseYaml } from 'yaml';
import { main } from '../src/main.js';
import { SCOPE_MARKS, elements } from '../src/checks/compliance/markup.js';
import { REPO_ROOT, fixture } from '../../../test/helpers/paths.js';

const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
const PROBES = fixture('html', 'scope-probes');
const FORMS = ['marked', 'unmarked'];
const TABLE = parseYaml(fs.readFileSync(path.join(PROBES, 'table.yaml'), 'utf8')).probes;
const ROW_KEYS = new Set(['fixture', 'site', 'into', 'origin', 'marked', 'unmarked', 'gap', 'note']);
/** The fail-open shapes of review rounds 3-5: marked, each must give an open blocker (stage 7, Step 7.9; round 5, C7,
 * C11). */
const FAIL_OPEN = [
  'c5_1', 'c5_2', 'c5_3', 'c5_4', 'r4_t4', 'r4_t5', 'c6a', 'c6b', 'c6b2', 'c6c', 'c17', 'j_c2', 'c7a', 'c7b',
  'j_c7_sidebar', 'c14', 'r5_dl', 'r5_dl_payment', 'r5_estimate', 'r5_table', 'r5_strong', 'r5_stat', 'r5_dl_colon',
];

const probeNames = (form) => fs.readdirSync(path.join(PROBES, form)).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)).sort();
const ids = (xs) => [...new Set(xs)].sort();
const open = (report, severities = ['blocker', 'confirm']) => report.findings.filter((f) => f.status === 'open' && severities.includes(f.severity));

/**
 * Copy a compliance fixture's dist, edit it (fn(dir)), run `check --site <site> --format json` (plus `args`) in
 * process and return the exit code, the report and the sorted open blocker and confirm rule ids.
 */
async function runOn(name, site, edit, args = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-scope-regression-'));
  try {
    fs.cpSync(fixture('html', 'compliance', name, 'dist'), dir, { recursive: true });
    edit(dir);
    const r = await main(['check', dir, '--site', fixture('clients', site), ...args, '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    assert.equal(r.stderr ?? '', '', `${name}: check wrote to stderr`);
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, rules: ids(open(report).map((f) => f.rule)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** The homepage's <main> or <body> content replaced by the probe (the review rounds' probe.sh). */
function putProbe(dir, into, probe) {
  const file = path.join(dir, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const re = into === 'main' ? /<main>[\s\S]*<\/main>/ : /<body>[\s\S]*<\/body>/;
  assert.match(html, re, `the homepage has a <${into}>`);
  fs.writeFileSync(file, html.replace(re, () => `<${into}>\n${probe}\n</${into}>`));
}

// ---- (1) the probe table ----------------------------------------------------------------------------------

test('table.yaml: one row per probe file, each naming its origin, base fixture and site; every probe has both forms', () => {
  const names = probeNames('unmarked');
  assert.equal(names.length, 71, 'the 58 round 2-4 probes and the 13 round-5 Reg Z shapes');
  assert.deepEqual(probeNames('marked'), names, 'a marked form for every probe');
  assert.deepEqual(Object.keys(TABLE).sort(), names, 'a table row for every probe and no other');
  for (const [name, row] of Object.entries(TABLE)) {
    for (const k of Object.keys(row)) assert.ok(ROW_KEYS.has(k), `${name}: unknown key ${k}`);
    assert.ok(typeof row.origin === 'string' && /^round [2-5]\b/.test(row.origin), `${name}: origin names the review round`);
    assert.ok(fs.existsSync(fixture('html', 'compliance', row.fixture, 'dist')), `${name}: fixture ${row.fixture}`);
    assert.ok(fs.existsSync(fixture('clients', row.site)), `${name}: site ${row.site}`);
    assert.ok(['main', 'body'].includes(row.into), `${name}: into is main or body`);
    for (const form of FORMS) {
      assert.ok([0, 1].includes(row[form]?.exit), `${name}: ${form} exit`);
      assert.ok(Array.isArray(row[form].rules), `${name}: ${form} rules`);
      assert.deepEqual(row[form].rules, ids(row[form].rules), `${name}: ${form} rules sorted and unique`);
      assert.equal(row[form].exit, row[form].rules.length > 0 ? 1 : 0, `${name}: ${form} exit matches its rules`);
    }
  }
});

test('table invariants: every fail-open shape has a finding marked; unmarked never passes where marked has a finding, except a phrase-coverage gap', () => {
  for (const name of FAIL_OPEN) {
    assert.ok(TABLE[name], name);
    assert.ok(TABLE[name].marked.rules.length > 0, `${name}: marked gives a finding`);
  }
  for (const [name, row] of Object.entries(TABLE)) {
    if (row.marked.rules.length === 0) continue;
    if (row.unmarked.exit === 0) assert.ok(typeof row.gap === 'string' && /phrase coverage/.test(row.gap), `${name}: unmarked exit 0 where marked has a finding`);
    // A marked blocker is never lowered: its id, or its -UNMARKED twin, is in the unmarked result.
    for (const id of row.marked.rules) {
      if (id.endsWith('-UNMARKED')) continue;
      const kept = row.unmarked.rules.includes(id) || row.unmarked.rules.includes(`${id}-UNMARKED`);
      assert.ok(kept, `${name}: ${id} marked has itself or its twin unmarked`);
    }
  }
  // The rows that differ only by a phrase-coverage gap give nothing in either form (C11 follow-up).
  for (const [name, row] of Object.entries(TABLE)) if (row.gap) assert.deepEqual([row.marked.exit, row.unmarked.exit], [0, 0], name);
});

test('marked forms differ from the unmarked ones only by markup: the same visible text', async () => {
  const { pageFromHtml, visibleText } = await import('../src/checks/compliance/markup.js');
  const text = (form, name) => visibleText(pageFromHtml(`<body>${fs.readFileSync(path.join(PROBES, form, `${name}.html`), 'utf8')}</body>`)).replace(/\s+/g, ' ');
  for (const name of probeNames('unmarked')) assert.equal(text('marked', name), text('unmarked', name), name);
});

for (const name of Object.keys(TABLE).sort()) {
  const row = TABLE[name];
  for (const form of FORMS) {
    test(`probe ${name} ${form} on ${row.fixture} (${row.into}): exit ${row[form].exit} [${row[form].rules.join(', ')}]`, async () => {
      const probe = fs.readFileSync(path.join(PROBES, form, `${name}.html`), 'utf8');
      const r = await runOn(row.fixture, row.site, (dir) => putProbe(dir, row.into, probe), ['--only', 'compliance']);
      assert.deepEqual({ exit: r.exit, rules: r.rules }, row[form], `${name} ${form}`);
      if (form === 'marked' && FAIL_OPEN.includes(name)) {
        assert.ok(open(r.report, ['blocker']).length > 0, `${name}: a fail-open shape gives a blocker marked`);
      }
      // Every finding of a scope check says which reading it came from (aside from the findings cap's summary and
      // evidence the report's size cap truncated, as c14's 190 KB scope text is).
      for (const f of open(r.report)) {
        if (f.evidence?.left_out !== undefined || f.evidence?.truncated) continue;
        if (/^(REGZ-|NAR-12-7|LISTING-SOLD-ROLE|LISTING-STATUS-LABEL|FL-IDENTITY|TX-LICENSE-TITLE)/.test(f.rule)) {
          assert.ok(['marked', 'unmarked'].includes(f.evidence?.reading), `${name} ${form}: ${f.rule} evidence.reading`);
        }
      }
    });
  }
}

// ---- (2) good fixtures with their scope marks stripped ----------------------------------------------------

/**
 * Remove every scope mark (`SCOPE_MARKS`) from an HTML page: the attribute, only with the mark's value where it
 * has one (the identity part `title`), and for a container-only mark (`data-re-altered`) not on the image itself.
 * @returns {{ html: string, removed: number }}
 */
function stripScopeMarks(html) {
  const doc = parseHtml(html);
  let removed = 0;
  for (const el of elements(doc)) {
    const before = el.attrs?.length ?? 0;
    el.attrs = (el.attrs ?? []).filter((a) => !SCOPE_MARKS.some((m) => a.name === m.attribute
      && (m.value === null || a.value.trim().toLowerCase() === m.value)
      && !(m.containerOnly && el.tagName === 'img')));
    removed += before - el.attrs.length;
  }
  return { html: serialize(doc), removed };
}

test('stripScopeMarks removes exactly the SCOPE_MARKS attributes', () => {
  const { html, removed } = stripScopeMarks('<!doctype html><html><body><section data-re-ad="financing"><p>Pay</p></section>'
    + '<div data-re-listing-group><article data-re-listing="a">A</article></div><p data-re-contact-area><a href="tel:+14095550100">Call</a></p>'
    + '<p data-re-identity="line"><span data-re-identity="licensee">Pat</span>, <span data-re-identity="title">Founder</span></p>'
    + '<figure data-re-altered><img data-re-altered src="x.png" alt="x"><figcaption data-re-altered-label>Staged</figcaption></figure>'
    + '<form><p data-re-consent-disclosure>Not a condition.</p></form></body></html>');
  assert.equal(removed, 7);
  for (const gone of ['data-re-ad', 'data-re-listing-group', 'data-re-listing=', 'data-re-contact-area', 'data-re-identity="title"', '<figure data-re-altered', 'data-re-consent-disclosure']) {
    assert.ok(!html.includes(gone), gone);
  }
  for (const kept of ['data-re-identity="line"', 'data-re-identity="licensee"', '<img data-re-altered', 'data-re-altered-label']) assert.ok(html.includes(kept), kept);
  assert.deepEqual(SCOPE_MARKS.map((m) => m.attribute).sort(), [
    'data-re-ad', 'data-re-altered', 'data-re-consent-disclosure', 'data-re-contact-area', 'data-re-identity', 'data-re-listing', 'data-re-listing-group',
  ]);
});

const GOOD = [['tx-good', true], ['ca-good', false], ['fl-good', true], ['ny-good', false], ['wa-good', false]];
for (const [name, twinExpected] of GOOD) {
  test(`${name} with its scope marks stripped: no blocker; new findings are confirms (or the ALTERED-IMAGE warn outside CA)${twinExpected ? '; exit 1 with an -UNMARKED twin' : ''}`, async () => {
    const exp = parseYaml(fs.readFileSync(fixture('html', 'compliance', name, 'expect.yaml'), 'utf8'));
    let removed = 0;
    const r = await runOn(name, exp.site, (dir) => {
      for (const e of fs.readdirSync(dir, { recursive: true })) {
        const file = path.join(dir, e);
        if (!file.endsWith('.html')) continue;
        const s = stripScopeMarks(fs.readFileSync(file, 'utf8'));
        removed += s.removed;
        fs.writeFileSync(file, s.html);
      }
    });
    assert.deepEqual(open(r.report, ['blocker']).map((f) => f.rule), [], `${name}: no open blocker`);
    const usual = new Set([...exp.rules, ...(exp.warn ?? [])]);
    const added = r.report.findings.filter((f) => f.status === 'open' && !usual.has(f.rule) && f.severity !== 'info');
    for (const f of added) {
      const ok = f.severity === 'confirm' || (f.rule === 'ALTERED-IMAGE' && f.severity === 'warn');
      assert.ok(ok, `${name}: new finding ${f.rule} is ${f.severity}`);
    }
    if (twinExpected) {
      assert.ok(removed > 0, `${name}: the fixture carries scope marks`);
      assert.equal(r.exit, 1, `${name}: exit 1`);
      assert.ok(r.rules.some((id) => id.endsWith('-UNMARKED')), `${name}: an -UNMARKED twin (${r.rules.join(', ')})`);
    }
  });
}
