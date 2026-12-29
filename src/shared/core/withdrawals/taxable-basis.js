// The brokerage cost basis when the balance moves under it: kept at cost after a fall, its share leaving with money that leaves

  // The basis is what was paid. A fall in the market is no loss until the sale (US: 26 U.S.C. 1012, 26 CFR 1.165-4; Canada: the
  // adjusted cost base, CRA guide T4037), so a balance can stand under its basis, and a recovery up to it is not a gain. The loss a
  // sale realizes is not used against other gains or income: a simplification. Every function takes one bucket (taxable or
  // bondTaxable) and returns a basis; none allocates.

  // Under water: the basis is above the balance by more than rounding (a bond bucket at cost can drift from its basis in the last bits).
  function underWater(balance, basis) {
    return basis - balance > balance * 1e-9;
  }
  // The basis after the market or a deposit moved the balance: unchanged, and none in an empty account.
  export function heldBasis(balance, basis) {
    return balance > 0 && underWater(balance, basis) ? basis : Math.min(balance, basis);
  }
  // The basis after missed growth (withdrawal timing, an up year) took the balance from `before` to `after`. An account under water
  // loses that share of its basis: the draw sold that many more shares. Otherwise the growth that never came is taken off the gain,
  // and only what the balance cannot hold off the basis (interest credited for the whole year on bonds sold halfway through it).
  export function basisAfterMissedGrowth(before, after, basis) {
    if (after < before && after > 0 && underWater(before, basis)) return (basis * after) / before;
    return after < before ? Math.min(after, basis) : heldBasis(after, basis);
  }
  // The part of the basis a sale of `taken` out of `pool` takes with it; `basisRatio` is the pool's basis share, held to 1 at a loss.
  export function basisOfSale(taken, pool, basis, basisRatio) {
    return underWater(pool, basis) ? (taken === pool ? basis : (taken * basis) / pool) : taken * basisRatio;
  }
