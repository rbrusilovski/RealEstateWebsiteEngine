// compliance.staleness (Phase 2 Step 5.4): listing status and statistic staleness (niche report §2.4, §3.1-3.2;
// N16). Runs on `check --site` and `content validate`, over the site's valid content entries. Rules:
//   TX-LISTING-STATUS-STALE (states/TX.yaml, warn; 22 TAC §535.155(d)(14)) for a site licensed in Texas.
//   LISTING-STATUS-STALE    (nar-code.yaml, warn; SoP 12-8) everywhere else (`exclude_states: [TX]`).
//       An active or pending listing whose status_date is `days` (10) or more calendar days before the run's
//       date. Closed and off-market are final statuses and never warn; a TODO status_date is CONTENT-TODO's.
//   STAT-STALE              (nar-code.yaml, warn; SoP 12-8) a claim of kind statistic (source.as_of) or a market
//       report (data_as_of) more than `days` (90) calendar days old.
// A run in which the Texas rule is in scope reports only it (a TX+CA site gets one finding per listing). Dates are
// compared as UTC calendar days with the run's clock (`ctx.options.now`, RE_ENGINE_NOW in tests).

export const STALENESS_PLUGIN_ID = 'compliance.staleness';
export const STALENESS_RULES = Object.freeze({ tx: 'TX-LISTING-STATUS-STALE', listing: 'LISTING-STATUS-STALE', stat: 'STAT-STALE' });
/** Listing statuses that can go stale; `closed` and `off_market` are final. */
export const STALE_LISTING_STATUSES = Object.freeze(['active', 'pending']);

const days = (z) => z.strictObject({ days: z.int().positive() });
const paramsSchemas = { [STALENESS_RULES.tx]: days, [STALENESS_RULES.listing]: days, [STALENESS_RULES.stat]: days };

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/**
 * Whole UTC calendar days from an ISO date (`YYYY-MM-DD`) to `now`; negative for a future date; null when `date`
 * is not an ISO date (a TODO value). Pure.
 * @param {unknown} date
 * @param {Date} now
 * @returns {number|null}
 */
export function daysSince(date, now) {
  const m = typeof date === 'string' ? ISO_DATE_RE.exec(date) : null;
  if (!m) return null;
  const then = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((today - then) / DAY_MS);
}

/** True when a listing of `status` last dated `age` days ago is stale under a `limit`-day rule. Pure. */
export const listingStale = (status, age, limit) => STALE_LISTING_STATUSES.includes(status) && age !== null && age >= limit;
/** True when data `age` days old is past a `limit`-day rule. Pure. */
export const statStale = (age, limit) => age !== null && age > limit;

/**
 * Dated items of a site: `{ kind: 'listing'|'statistic'|'market-report', entry, id, date, path, status? }` for every
 * valid listing, claim of kind statistic and market report.
 * @param {any} site loaded SiteModel
 */
export function datedItems(site) {
  const out = [];
  const valid = (c) => (site?.entries?.get(c) ?? []).filter((e) => e.valid && e.data);
  for (const e of valid('listings')) out.push({ kind: 'listing', entry: e, id: e.id, date: e.data.status_date, path: ['status_date'], status: e.data.status });
  for (const e of valid('claims')) {
    if (e.data.kind === 'statistic') out.push({ kind: 'statistic', entry: e, id: e.id, date: e.data.source?.as_of, path: ['source', 'as_of'] });
  }
  for (const e of valid('market-reports')) out.push({ kind: 'market-report', entry: e, id: e.id, date: e.data.data_as_of, path: ['data_as_of'] });
  return out;
}

const field = (p) => `/${p.join('/')}`;

function report(ctx, ruleId, item, age, limit, message) {
  const { entry } = item;
  ctx.report(ruleId, {
    message,
    location: { root: 'site', file: entry.file, ...entry.locate(item.path), field: field(item.path) },
    key: `${item.kind}|${item.id}`,
    evidence: { item: item.kind, id: item.id, date: item.date, age_days: age, limit_days: limit, ...(item.status ? { status: item.status } : {}) },
  });
}

export const stalenessPlugin = {
  id: STALENESS_PLUGIN_ID,
  title: 'Listing status and statistic staleness',
  tags: ['compliance', 'staleness'],
  inputs: ['site'],
  commands: ['check', 'content-validate'],
  rules: Object.values(STALENESS_RULES),
  paramsSchemas,
  run(ctx) {
    const listingRule = ctx.applies(STALENESS_RULES.tx) ? STALENESS_RULES.tx : ctx.applies(STALENESS_RULES.listing) ? STALENESS_RULES.listing : null;
    const statRule = ctx.applies(STALENESS_RULES.stat) ? STALENESS_RULES.stat : null;
    const now = ctx.options.now;
    for (const item of datedItems(ctx.site)) {
      const age = daysSince(item.date, now);
      if (item.kind === 'listing') {
        if (!listingRule) continue;
        const limit = ctx.rules.get(listingRule).params.days;
        if (!listingStale(item.status, age, limit)) continue;
        const tx = listingRule === STALENESS_RULES.tx ? ' (Texas, 22 TAC §535.155(d)(14))' : '';
        report(ctx, listingRule, item, age, limit, `Listing ${item.id} is ${item.status} with status_date ${item.date}, ${age} days ago (${limit} or more days)${tx}; confirm its status is still current.`);
      } else if (statRule) {
        const limit = ctx.rules.get(statRule).params.days;
        if (!statStale(age, limit)) continue;
        const what = item.kind === 'statistic' ? `Statistic ${item.id} (source.as_of ${item.date})` : `Market report ${item.id} (data_as_of ${item.date})`;
        report(ctx, statRule, item, age, limit, `${what} is ${age} days old, more than ${limit} days; refresh it or take it off the site.`);
      }
    }
  },
};
