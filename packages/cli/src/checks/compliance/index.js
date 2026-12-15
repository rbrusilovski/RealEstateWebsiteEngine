// Compliance check plugins (Phase 2), registered once in `checks/index.js`. Each later step adds its
// plugin here; `markup.js` holds shared helpers, not a plugin.
import { teamName } from './team-name.js';
import { stateSupportPlugin } from './state-support.js';
import { identity } from './identity.js';

/** @type {import('../../types.js').CheckPlugin[]} */
const compliance = [teamName, stateSupportPlugin, identity];

export default compliance;
