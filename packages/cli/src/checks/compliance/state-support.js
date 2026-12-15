// compliance.state-support (Phase 2 Step 3.3): holds an intake or site licensed in a state with no
// supported state profile (`data/compliance/states/*.yaml`, `state.supported: true`), or in a segment that
// v1 does not support, until the operator acknowledges a manual build and review (A11; niche report §4.2
// engine requirements and §4.10; roadmap §4, N01). Runs in `intake validate` (the intake) and
// `check --site` (site.yaml). The rules are engine rules in `data/engine/core-rules.yaml`.
import { toPointer } from '../../util/pointer.js';

export const STATE_SUPPORT_PLUGIN_ID = 'compliance.state-support';
export const STATE_SUPPORT_RULES = Object.freeze(['INTAKE-STATE-UNSUPPORTED', 'INTAKE-SEGMENT-UNSUPPORTED', 'STATE-MANUAL-REVIEW']);
/** Segments the schema accepts but v1 builds no page set or rules for (roadmap §4, N01). */
export const UNSUPPORTED_SEGMENTS = Object.freeze(['property_manager', 'investor', 'mortgage', 'appraiser_inspector']);

const STATE_PROFILE_KIND = 'state-profile';
const UNSUPPORTED_PROFILE_CODE = '_unsupported';
/** Used only when no federal-only profile is loaded (a custom engine root without it). */
const FALLBACK_WARNING = 'Manual review required: the engine has no rules for this state, so only federal and national rules are checked.';

/**
 * Supported state codes and the operator warning of the federal-only profile, from loaded engine data.
 * @param {{ byKind: (kind: string) => Array<{ meta: { id: string }, body: any }> }} data
 * @returns {{ supported: string[], warning: string, profile: string|null }}
 */
export function stateSupport(data) {
  const profiles = data.byKind(STATE_PROFILE_KIND);
  const supported = [...new Set(profiles.filter((f) => f.body?.state?.supported === true).map((f) => f.body.state.code))].sort();
  const unsupported = profiles.find((f) => f.body?.state?.code === UNSUPPORTED_PROFILE_CODE);
  return {
    supported,
    warning: unsupported?.body?.state?.operator_warning ?? FALLBACK_WARNING,
    profile: unsupported?.meta?.id ?? null,
  };
}

/**
 * Whether a state code has a supported state profile.
 * @param {string} state two-letter code
 * @param {{ byKind: Function }} data loaded engine data
 */
export function isStateSupported(state, data) {
  return stateSupport(data).supported.includes(String(state ?? '').toUpperCase());
}

/** Whether v1 supports a segment. */
export const isSegmentSupported = (segment) => !UNSUPPORTED_SEGMENTS.includes(segment);

/** License states, segment and where they are, from the intake (`intake validate`) or site.yaml (`check --site`). */
function subjectOf(ctx) {
  if (ctx.intake) {
    const { data, file, locate } = ctx.intake;
    const at = (p) => ({ root: 'input', file, ...(locate ? locate(p) : {}), field: toPointer(p) });
    return { states: data.license_states ?? [], segment: data.segment, statesPath: ['license_states'], segmentPath: ['segment'], at };
  }
  const entry = ctx.site?.entries.get('site')?.[0];
  const config = ctx.site?.config;
  if (!entry || !config) return null;
  const at = (p) => ({ root: 'site', file: entry.file, ...entry.locate(p), field: toPointer(p) });
  return { states: config.identity?.license_states ?? [], segment: config.segment, statesPath: ['identity', 'license_states'], segmentPath: ['segment'], at };
}

export const stateSupportPlugin = {
  id: STATE_SUPPORT_PLUGIN_ID,
  title: 'Unsupported license states and segments need an operator acknowledgment',
  tags: ['compliance', 'state-support'],
  // No required input: the intake in `intake validate`, the site in `check --site`; `check` without
  // --site gives it neither and it reports nothing.
  inputs: [],
  commands: ['intake-validate', 'check'],
  rules: [...STATE_SUPPORT_RULES],
  run(ctx) {
    const subject = subjectOf(ctx);
    if (!subject) return;
    const { supported, warning, profile } = stateSupport(ctx.data);
    subject.states.forEach((state, i) => {
      if (supported.includes(state)) return;
      const location = subject.at([...subject.statesPath, i]);
      if (ctx.applies('INTAKE-STATE-UNSUPPORTED')) {
        ctx.report('INTAKE-STATE-UNSUPPORTED', {
          message: `License state ${state} has no supported state compliance profile (supported: ${supported.join(', ') || 'none'}); only federal and national rules are checked. The operator must acknowledge a manual build and review.`,
          location, key: state,
          evidence: { state, supported_states: supported },
        });
      }
      if (ctx.applies('STATE-MANUAL-REVIEW')) {
        ctx.report('STATE-MANUAL-REVIEW', {
          message: `${state}: ${warning}`,
          location, key: state,
          evidence: { state, profile },
        });
      }
    });
    if (typeof subject.segment === 'string' && !isSegmentSupported(subject.segment) && ctx.applies('INTAKE-SEGMENT-UNSUPPORTED')) {
      ctx.report('INTAKE-SEGMENT-UNSUPPORTED', {
        message: `Segment ${subject.segment} is unsupported in v1 (the engine builds solo_agent, team and brokerage sites); the operator must acknowledge a manual build and review.`,
        location: subject.at(subject.segmentPath),
        evidence: { segment: subject.segment, unsupported_segments: [...UNSUPPORTED_SEGMENTS] },
      });
    }
  },
};
