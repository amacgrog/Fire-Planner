// Other assets (US, PR 7): the pure buy / sale year, value, carrying cost, death share and gain of an asset row, and the run's asset state

import { pct } from '../format/numbers.js';
import { planYearShare } from './year-share.js';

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
  // Months PR 1: `share` is year 0's share of a year (planYearShare(inputs, 0)): with a stub year 0 the growth from today to
  // year y's value runs over y - 1 + share years (stubYears), the price level `factor` is unchanged.
  export function assetValue(a, ageA, year, factor, share = 1) {
    const b = assetBuyYear(a, ageA);
    if (year < b || year > assetSaleYear(a, ageA)) return 0;
    const G = 1 + pct(a.growth),
      R = G * (1 - pct(a.depreciation));
    if (share !== 1) {
      const t = stubYears(year, share),
        tb = stubYears(b, share);
      if (a.owned) return a.price * factor * Math.pow(R, t);
      if (a.priceBasis === 'budget') return a.price * factor * Math.pow(R, t - tb);
      return a.price * factor * Math.pow(G, tb) * Math.pow(R, t - tb);
    }
    if (a.owned) return a.price * factor * Math.pow(R, year);
    if (a.priceBasis === 'budget') return a.price * factor * Math.pow(R, year - b);
    return a.price * factor * Math.pow(G, b) * Math.pow(R, year - b);
  }
  // The years of growth from today to the top of year y when year 0 lasts `share` of a year.
  function stubYears(y, share) {
    return y === 0 ? 0 : y - 1 + share;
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
  // The run's asset state (US year loop, PR 7): one object per run (null with no rows, every plan without assets), per-row arrays
  // of the buy and sale years, this year's value, the basis and this year's named-loan payoff, `held` (the values of the rows
  // held at the year's end) and the year's totals. Written only at the year top (assetYearTop, then the US listAmountsForYear), once
  // a year before the MAGI passes (so it needs no snapshot entry).
  export function newAssetRun(inputs) {
    const rows = inputs.otherAssets;
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const n = rows.length,
      run = {
        rows, n, buy: new Array(n), sale: new Array(n), value: new Array(n).fill(0), basis: new Array(n), payoff: new Array(n).fill(0), held: 0,
        // this year's totals, written by the US listAmountsForYear (assetAmountsForYear) once a year before the passes
        yearBuy: 0, yearCarry: 0, yearSale: 0, yearGain: 0, yearPayoff: 0, yearRest: 0, yearSales: null,
      };
    for (let i = 0; i < n; i++) {
      const a = rows[i];
      run.buy[i] = assetBuyYear(a, inputs.ageA);
      run.sale[i] = assetSaleYear(a, inputs.ageA);
      run.basis[i] = a.owned ? a.paid : 0; // an owned row's basis is what was paid (nominal, as entered)
    }
    return run;
  }
  // The year-top step: each row's value this year (with `factor` the run's price level), a bought row's basis set to its
  // purchase price in its buy year, the dead partner's share of a held row's basis reset to that share of the value in the
  // death year, and the payoff of the row's named loan when the loan ends this year (its sale year; `loans` are the run's
  // schedules). After the death year nothing is paid at the sale: the death year paid the balance (loanYearPayment).
  export function assetYearTop(ctx, run, year, factor, loans, deathYear, deceasedIsA, deceasedIsB) {
    const ageA = ctx.inputs.ageA,
      share0 = planYearShare(ctx.inputs, 0); // Months PR 1: a stub year 0 shortens the assets' growth (assetValue)
    let held = 0;
    for (let i = 0; i < run.n; i++) {
      const a = run.rows[i],
        v = assetValue(a, ageA, year, factor, share0);
      run.value[i] = v;
      if (!a.owned && year === run.buy[i]) run.basis[i] = v;
      if (year === deathYear && year >= run.buy[i] && year <= run.sale[i]) {
        const s = assetDeadShare(a, deceasedIsA, deceasedIsB);
        if (s > 0) run.basis[i] = (1 - s) * run.basis[i] + s * v;
      }
      const l = a.loan >= 0 ? loans[a.loan] : undefined;
      run.payoff[i] = l !== undefined && l.endYear === year && !(year > deathYear) ? l.payoff : 0;
      if (year < run.sale[i]) held += v;
    }
    run.held = held;
  }
