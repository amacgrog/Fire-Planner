// The save migration of the bond reserve defaults (Step 6): a save reads the keys it lacks at their old values

import { oldBondKeysLacking, withOldBondDefaults } from '../../../shared/core/inputs/old-bond-defaults.js';

  // load-time: freezes a literal of constants; reads nothing a statement or another function writes.
  // The four bond reserve values before Step 6 (spec "What the build changes", the save migration): a save that lacks one of
  // these keys was made when its default was the value here, so it reads that value, not the current default.
  export const PRE_STEP6_BOND = Object.freeze({ bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 });
  export const bondKeysLacking = (raw) => oldBondKeysLacking(raw, PRE_STEP6_BOND);
  export const migrateSaveBondDefaults = (raw) => withOldBondDefaults(raw, PRE_STEP6_BOND);
