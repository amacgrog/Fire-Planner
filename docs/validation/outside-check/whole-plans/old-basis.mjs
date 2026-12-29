// The cost-basis rule of the engine before V334 (US) and V186 (Canada), as patches for a temporary copy of src/ (loadEngine): the basis is held to
// the market value after a fall and never comes back. For basis-loss.mjs and the switch `oldBasis` of ours.mjs.
const F = 'shared/core/withdrawals/taxable-basis.js';
export const OLD_BASIS = [
  [F, 'return balance > 0 && underWater(balance, basis) ? basis : Math.min(balance, basis);', 'return Math.min(balance, basis);'],
  [F, 'if (after < before && after > 0 && underWater(before, basis)) return (basis * after) / before;', ''],
  [F, 'return underWater(pool, basis) ? (taken === pool ? basis : (taken * basis) / pool) : taken * basisRatio;', 'return taken * basisRatio;'],
];
