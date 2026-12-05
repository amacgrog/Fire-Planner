// Other assets (US, PR 7): the pure buy / sale year, value, carrying cost, death share and gain of an asset row

import { pct } from '../format/numbers.js';

  // The year (0 = this year) an asset is held from: an owned one from year 0, a bought one at its buy age (a past age buys this year).
  export function assetBuyYear(a, ageA) {
    return a.owned ? 0 : Math.max(0, Math.round(a.buyAge - ageA));
  }
  // The year an asset is sold, after its buy year (an owned asset is never sold in year 0); Infinity for a kept one.
  export function assetSaleYear(a, ageA) {
    if (a.sell === 'keep' || typeof a.sell !== 'number' || !Number.isFinite(a.sell)) return Infinity;
    return Math.max(assetBuyYear(a, ageA) + 1, Math.round(a.sell - ageA));
  }
  // The asset's value in `year`, with `factor` the run's price level at that year: 0 before the buy year and after the sale year.
  // G is the yearly growth, R growth net of depreciation. The buy year's value is the purchase price, the sale year's the sale value.
  export function assetValue(a, ageA, year, factor) {
    const b = assetBuyYear(a, ageA);
    if (year < b || year > assetSaleYear(a, ageA)) return 0;
    const G = 1 + pct(a.growth),
      R = G * (1 - pct(a.depreciation));
    if (a.owned) return a.price * factor * Math.pow(R, year);
    if (a.priceBasis === 'budget') return a.price * factor * Math.pow(R, year - b);
    return a.price * factor * Math.pow(G, b) * Math.pow(R, year - b);
  }
  // The yearly carrying cost in today's dollars scaled by the price level, from the buy year through the year before the sale.
  export function assetCarry(a, ageA, year, factor) {
    return year >= assetBuyYear(a, ageA) && year < assetSaleYear(a, ageA) ? a.carry * factor : 0;
  }
  // The share of the row that was the dead partner's: all of it for their own, half of a joint one, none of the other's.
  export function assetDeadShare(a, deceasedIsA, deceasedIsB) {
    if (a.owner === 'joint') return deceasedIsA || deceasedIsB ? 0.5 : 0;
    return (a.owner === 'A' && deceasedIsA) || (a.owner === 'B' && deceasedIsB) ? 1 : 0;
  }
  // The taxable gain of a sale: a property's value over its basis (never below 0); a vehicle has none.
  export function assetGain(a, value, basis) {
    return a.type === 'property' ? Math.max(0, value - basis) : 0;
  }
