// Default check plugins (plan 6.4). Later phases add one import and one spread per area, e.g.
//   import quality from './quality/index.js';   ...quality,
import { htmlBasics } from './core/html-basics.js';
import { siteGates } from './core/site-gates.js';
import compliance from './compliance/index.js';

/** @type {import('../types.js').CheckPlugin[]} */
export const defaultPlugins = Object.freeze([htmlBasics, siteGates, ...compliance]);
