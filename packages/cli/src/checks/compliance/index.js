// Compliance check plugins (Phase 2), registered once in `checks/index.js`. Each later step adds its
// plugin here; `markup.js` holds shared helpers, not a plugin.
import { teamName } from './team-name.js';
import { stateSupportPlugin } from './state-support.js';
import { identity } from './identity.js';
import { requiredLinksPlugin } from './required-links.js';
import { licenseLabels } from './license-labels.js';
import { fairHousing } from './fair-housing.js';
import { realtor } from './realtor.js';
import { freeClaims } from './free-claims.js';
import { regZ } from './reg-z.js';
import { eho } from './eho.js';
import { consent } from './consent.js';
import { idx } from './idx.js';
import { listingsPlugin } from './listings.js';
import { alteredImagesPlugin } from './altered-images.js';
import { stalenessPlugin } from './staleness.js';

/** @type {import('../../types.js').CheckPlugin[]} */
const compliance = [teamName, stateSupportPlugin, identity, requiredLinksPlugin, licenseLabels, fairHousing, realtor, freeClaims, regZ, eho, consent, idx, listingsPlugin, alteredImagesPlugin, stalenessPlugin];

export default compliance;
