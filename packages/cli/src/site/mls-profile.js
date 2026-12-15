// `mls.profile` in site.yaml and intake.yaml (Phase 2 Step 2.5): the named profile must be the `meta.id` of
// a loaded `mls-profile` data file, else MLS-PROFILE-UNKNOWN (blocker) at `/mls/profile`. An absent
// profile means `strict-default` (DEFAULT_MLS_PROFILE) and is not checked here.
import { DEFAULT_MLS_PROFILE } from '@website-engine/schema';
import { toPointer } from '../util/pointer.js';

export { DEFAULT_MLS_PROFILE };

export const MLS_PROFILE_KIND = 'mls-profile';
const FIELD = ['mls', 'profile'];

/**
 * The MLS profile id a validated site config or intake follows (absent means `strict-default`).
 * @param {any} data validated site.yaml or intake.yaml data
 * @returns {string}
 */
export function mlsProfileId(data) {
  return data?.mls?.profile ?? DEFAULT_MLS_PROFILE;
}

/**
 * Documents (validated site.yaml or intake.yaml) that name an `mls.profile`.
 * @param {Array<{ file: string, data: any, locate: Function } | null | undefined>} docs
 */
export function docsNamingMlsProfile(docs) {
  return docs.filter((d) => d && typeof d.data?.mls?.profile === 'string');
}

/**
 * Report MLS-PROFILE-UNKNOWN for every document whose `mls.profile` is not a loaded mls-profile meta id.
 * @param {(ruleId: string, f: object) => void} add finding sink (`findingSink(...).add`)
 * @param {Array<{ file: string, data: any, locate: Function }>} docs documents from `docsNamingMlsProfile`
 * @param {{ byKind: (kind: string) => Array<{ meta: { id: string } }> }} data loaded engine data
 */
export function reportUnknownMlsProfiles(add, docs, data) {
  const known = new Set(data.byKind(MLS_PROFILE_KIND).map((f) => f.meta.id));
  for (const d of docs) {
    const id = d.data.mls.profile;
    if (known.has(id)) continue;
    const { line, column } = d.locate(FIELD);
    const list = known.size > 0 ? [...known].sort().join(', ') : 'none';
    add('MLS-PROFILE-UNKNOWN', {
      message: `mls.profile: no mls-profile data file has meta.id "${id}" (loaded profiles: ${list})`,
      location: { file: d.file, line, column, field: toPointer(FIELD) },
      key: id,
    });
  }
}
