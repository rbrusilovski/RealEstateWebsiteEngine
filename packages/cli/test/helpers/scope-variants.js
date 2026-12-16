// Shared page variants and fixture runner for the scope tests (Phase 2 Step 7.2; plan/phase2/stage7.md). The
// end-to-end cases of compliance-page-wide.test.js moved into compliance-scope-{regz,listings,identity,altered}
// .test.js, one file per check family, so each Wave B step rewrites its own file; they share the wrapper
// variants (a root wrapper div, no main, container divs, a skip link or cookie bar, no landmarks) and
// `checkVariant` from here. Step 7.2 alone writes this file; Wave B steps import it and keep any new page builder
// in their own test file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../../src/main.js';
import { elements } from '../../src/checks/compliance/markup.js';
import { REPO_ROOT, fixture } from '../../../../test/helpers/paths.js';

export const ENV = { RE_ENGINE_NOW: '2026-12-15T12:00:00.000Z' };
/** The element of a parsed page with this `id`. */
export const byId = (page, id) => [...elements(page.tree())].find((e) => e.attrs?.some((a) => a.name === 'id' && a.value === id));
/** Sorted rule ids of a report's open blocker and confirm findings. */
export const openRules = (report) => [...new Set(report.findings
  .filter((f) => f.status === 'open' && (f.severity === 'blocker' || f.severity === 'confirm')).map((f) => f.rule))].sort();

// ---- page variants ------------------------------------------------------------------------------------

/** Wrap everything inside <body> in one `<div class="page">`, as a framework's root element does. */
export const wrap = (html) => html.replace(/<body>([\s\S]*)<\/body>/, '<body>\n<div class="page">$1</div>\n</body>');
/** Replace <main> with a plain div (a page with no main landmark). */
export const noMain = (html) => html.replace(/<main>/g, '<div class="content">').replace(/<\/main>/g, '</div>');
/** Wrap the content of <main> in `<div class="container">` (Tailwind, Bootstrap), or in a container and a row. */
export const container = (html) => html.replace(/<main>/g, '<main>\n<div class="container">').replace(/<\/main>/g, '</div>\n</main>');
export const containerRow = (html) => html.replace(/<main>/g, '<main>\n<div class="container"><div class="row">').replace(/<\/main>/g, '</div></div>\n</main>');
/** Put a body-level skip link or cookie bar before the page (review round 2, C12). */
export const skipLink = (html) => html.replace('<body>', '<body>\n<a href="#content">Skip to content</a>');
export const cookieBar = (html) => html.replace('<body>', '<body>\n<div class="cookie-bar"><p>This site uses cookies to remember your choices.</p><button>OK</button></div>');
/** Turn main, header, footer and nav into divs inside one `<div class="page">` (a layout with no landmarks). */
export const noLandmarks = (html) => wrap(html.replace(/<(main|header|footer|nav)>/g, '<div class="$1">').replace(/<\/(?:main|header|footer|nav)>/g, '</div>'));
export const VARIANTS = [
  ['as built', (h) => h],
  ['wrapper div', wrap],
  ['no main', noMain],
  ['wrapper div and no main', (h) => wrap(noMain(h))],
  ['container div in main', container],
  ['container and row divs in main', containerRow],
  ['skip link', skipLink],
  ['cookie bar', cookieBar],
  ['skip link and no landmarks', (h) => skipLink(noLandmarks(h))],
  ['cookie bar and no landmarks', (h) => cookieBar(noLandmarks(h))],
];

/**
 * Copy a fixture's dist, edit pages (relative path -> fn(html)), apply a variant to every HTML page, and run
 * `check --site <site> --format json` in process.
 */
export async function checkVariant(name, site, variant, edits = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 're-page-wide-'));
  try {
    fs.cpSync(fixture(`html/compliance/${name}/dist`), dir, { recursive: true });
    for (const [rel, edit] of Object.entries(edits)) {
      const file = path.join(dir, rel);
      fs.writeFileSync(file, edit(fs.readFileSync(file, 'utf8')));
    }
    for (const e of fs.readdirSync(dir, { recursive: true })) {
      const file = path.join(dir, e);
      if (file.endsWith('.html')) fs.writeFileSync(file, variant(fs.readFileSync(file, 'utf8')));
    }
    const r = await main(['check', dir, '--site', fixture(`clients/${site}`), '--format', 'json'], { env: ENV, cwd: REPO_ROOT });
    const report = JSON.parse(r.stdout);
    return { exit: r.exitCode, report, rules: openRules(report) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
