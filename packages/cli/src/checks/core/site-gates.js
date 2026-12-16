// core.site-gates (plan 6.7): CONTENT-TODO and BRIEF-UNAPPROVED-CHECK always; FIXTURE-CONTENT,
// BRIEF-NOT-HUMAN-APPROVED and RELEASE-DATA-STALE only with --release (RELEASE-DATA-STALE scoped to the
// site's compliance rules, Phase 2 Step 6.2).
import { documentTodos } from '../../site/todo.js';
import { siteDocuments } from '../../site/load-site.js';
import { toPointer } from '../../util/pointer.js';
import { engineStale } from '../../data/stale.js';
import { appliesTo } from '../../rules/registry.js';

/** Paths of every `fixture: true` flag in a document (top level, licenses, anywhere). */
export function fixtureFlags(value, p = [], out = []) {
  // J2-11: one shared output list, never a spread of a sub-result into push().
  if (Array.isArray(value)) value.forEach((v, i) => fixtureFlags(v, [...p, i], out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'fixture' && v === true) out.push([...p, k]);
      else fixtureFlags(v, [...p, k], out);
    }
  }
  return out;
}

export const siteGates = {
  id: 'core.site-gates',
  title: 'Site release gates',
  tags: ['core', 'release'],
  inputs: ['site'],
  rules: ['CONTENT-TODO', 'BRIEF-UNAPPROVED-CHECK', 'FIXTURE-CONTENT', 'BRIEF-NOT-HUMAN-APPROVED', 'RELEASE-DATA-STALE'],
  run(ctx) {
    const { site } = ctx;
    const docs = siteDocuments(site);
    for (const doc of docs) {
      for (const t of documentTodos(doc)) {
        ctx.report('CONTENT-TODO', {
          message: t.inBody ? `TODO in the Markdown body: ${t.value}` : `${t.path.join('.')}: ${t.value}`,
          location: { root: 'site', file: doc.file, line: t.line, column: t.column, field: t.inBody ? null : toPointer(t.path) },
          key: t.inBody ? t.key : undefined, // J1-21: line-independent
        });
      }
    }

    const brief = site.briefDoc;
    const approved = brief && brief.raw && typeof brief.raw === 'object' ? brief.raw.approved_by : undefined;
    if (!brief) {
      ctx.report('BRIEF-UNAPPROVED-CHECK', { message: 'The site has no brief.yaml; a site needs an approved direction brief', location: { root: 'site', file: 'brief.yaml' } });
    } else if (!approved || typeof approved !== 'object') {
      ctx.report('BRIEF-UNAPPROVED-CHECK', { message: 'brief.yaml has no approved_by; the direction brief is not approved', location: { root: 'site', file: brief.file, line: 1 } });
    }

    if (!ctx.options.release) return;

    for (const doc of docs) {
      const flags = fixtureFlags(doc.raw);
      if (flags.length === 0) continue;
      const { line, column } = doc.locate(flags[0]);
      ctx.report('FIXTURE-CONTENT', {
        message: `${doc.file} is fixture (test) data: ${flags.length} fixture: true flag${flags.length > 1 ? 's' : ''}`,
        location: { root: 'site', file: doc.file, line, column, field: toPointer(flags[0]) },
        evidence: { flags: flags.length },
      });
    }

    if (approved && typeof approved === 'object' && approved.type !== 'operator') {
      ctx.report('BRIEF-NOT-HUMAN-APPROVED', {
        message: `The brief was approved by ${approved.type ?? 'an unknown approver'}${approved.agent ? ` (${approved.agent})` : ''}, not by the operator`,
        location: { root: 'site', file: brief.file, ...brief.locate(['approved_by']), field: '/approved_by' },
      });
    }

    // Phase 2 Step 6.2: only compliance data that applies to the site (its license states and segment,
    // `appliesTo` with the run's scope) gates the release; a stale CA-only rule does not block a TX site.
    // An empty scope (site.yaml did not validate) keeps every rule, the conservative choice.
    const stale = engineStale(ctx.data, { now: ctx.options.now, applies: (r) => appliesTo(r, ctx.scope) });
    if (stale.stale) {
      const o = stale.oldestItem;
      const what = o.kind === 'rule' ? `rule ${o.id}` : `file ${o.id}`;
      ctx.report('RELEASE-DATA-STALE', {
        message: `Compliance data that applies to this site is older than ${stale.days} days: ${stale.items.length} item${stale.items.length > 1 ? 's' : ''}, oldest last verified ${o.date}: ${what} (${o.path}); run re-engine data stale`,
        location: { root: 'engine', file: o.path, field: o.field },
        evidence: { oldest: o.date, oldest_kind: o.kind, oldest_id: o.id, items: stale.items.length, limit_days: stale.days },
      });
    }
  },
};
