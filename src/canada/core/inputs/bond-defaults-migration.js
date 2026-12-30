// The save migration of Canada's bond reserve defaults (V196): a save reads the keys it lacks at their old values

import { withOldBondDefaults } from '../../../shared/core/inputs/old-bond-defaults.js';

  // load-time: freezes a literal of constants; reads nothing a statement or another function writes.
  // The defaults before V196. A save that lacks one of these keys was worked out at the value here, so it keeps it (an unreadable bondYears too, which read as 5).
  export const OLD_BOND_DEFAULTS_CA = Object.freeze({ bondYears: 5, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 });
  export const migrateSaveBondDefaults = (raw) => withOldBondDefaults(raw, OLD_BOND_DEFAULTS_CA, true);
