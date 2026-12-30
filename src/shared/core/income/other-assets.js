// Other assets (PR 7): the pure buy / sale year, value, carrying cost, death share and gain of an asset row, and the run's asset state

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
  // Months PR 3: the month (1..12) a bought asset is bought in its buy year: buyMonth when the row is not owned and it is an integer 2..12, else 1.
  export function assetBuyMonth(a) {
    return !a.owned && Number.isInteger(a.buyMonth) && a.buyMonth >= 2 && a.buyMonth <= 12 ? a.buyMonth : 1;
  }
  // Months PR 3: the month (1..12) an asset is sold in its sale year: sellMonth when the row sells at an age and it is an integer 2..12, else 1.
  export function assetSellMonth(a) {
    return typeof a.sell === 'number' && Number.isInteger(a.sellMonth) && a.sellMonth >= 2 && a.sellMonth <= 12 ? a.sellMonth : 1;
  }
  // The yearly carrying cost in today's dollars scaled by the price level, from the buy month through the month before the sale month.
  // The sale year is at least 1 (`assetSaleYear`'s max), so `from` never applies to it. Months PR 3: the buy year carries the months from the buy month on (over the period's months from `from`, the plan start month in
  // a stub year 0, else 1) and the sale year the months before the sale month; with no month it is a whole year as before.
  export function assetCarry(a, ageA, year, factor, from = 1) {
    const buy = assetBuyYear(a, ageA),
      sale = assetSaleYear(a, ageA);
    if (year < buy || year > sale) return 0;
    if (year === buy) {
      const b = assetBuyMonth(a);
      if (b > from) return (a.carry * factor * (13 - b)) / (13 - from);
    }
    if (year === sale) {
      const s = assetSellMonth(a);
      return s > 1 ? (a.carry * factor * (s - 1)) / 12 : 0;
    }
    return a.carry * factor;
  }
  // A property's buying costs and selling costs as a share of its price (0 for a vehicle, an owned row's purchase and a row without them).
  export const assetBuyCost = (a) => (a.type === 'property' && !a.owned ? pct(a.buyCostPct) : 0);
  export const assetSellCost = (a) => (a.type === 'property' ? pct(a.sellCostPct) : 0);
  // The share of the row that was the dead partner's: all of it for their own, half of a joint one, none of the other's.
  export function assetDeadShare(a, deceasedIsA, deceasedIsB) {
    if (a.owner === 'joint') return deceasedIsA || deceasedIsB ? 0.5 : 0;
    return (a.owner === 'A' && deceasedIsA) || (a.owner === 'B' && deceasedIsB) ? 1 : 0;
  }
  // The taxable gain of a sale: a property's value over its basis (never below 0); a vehicle has none.
  export function assetGain(a, value, basis) {
    return a.type === 'property' ? Math.max(0, value - basis) : 0;
  }
  // The run's asset state (PR 7): one object per run (null with no rows, every plan without assets), per-row arrays
  // of the buy and sale years, this year's value, the basis and this year's named-loan payoff, `held` (the values of the rows
  // held at the year's end) and the year's totals. Written only at the year top (assetYearTop, then listAmountsForYear), once
  // a year before the MAGI passes (so it needs no snapshot entry).
  export function newAssetRun(inputs) {
    const rows = inputs.otherAssets;
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const n = rows.length,
      run = {
        rows, n, buy: new Array(n), sale: new Array(n), value: new Array(n).fill(0), basis: new Array(n), payoff: new Array(n).fill(0), held: 0, lastYear: 0,
        // this year's totals, written by listAmountsForYear (assetAmountsForYear) once a year before the passes
        yearBuy: 0, yearCarry: 0, yearSale: 0, yearGain: 0, yearPayoff: 0, yearRest: 0, yearSales: null,
        yearCosts: 0, // the buying and selling costs: inside yearBuy, and off the sale's proceeds
        // Months PR 3: the whole year's carry (from month 1, before a stub share): a stub year 0's whole-year carry from month 1, before the share; else equal to yearCarry
        yearCarryFull: 0,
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
  // purchase price and buying costs in its buy year, the dead partner's share of a held row's basis reset to that share of the value in the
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
      if (!a.owned && year === run.buy[i]) run.basis[i] = v * (1 + assetBuyCost(a));
      if (year === deathYear && year >= run.buy[i] && year <= run.sale[i]) {
        const s = assetDeadShare(a, deceasedIsA, deceasedIsB);
        if (s > 0) run.basis[i] = (1 - s) * run.basis[i] + s * v;
      }
      const l = a.loan >= 0 ? loans[a.loan] : undefined;
      run.payoff[i] = l !== undefined && l.endYear === year && !(year > deathYear) ? l.payoff : 0;
      if (year < run.sale[i]) held += v;
    }
    run.held = held;
    run.lastYear = year;
  }
  // The unrealized taxable gains of the rows held at the run's end (after its last year): what a deemed sale then would realize.
  export function heldAssetGains(run) {
    let sum = 0;
    for (let i = 0; i < run.n; i++) if (run.value[i] > 0 && run.sale[i] > run.lastYear) sum += assetGain(run.rows[i], run.value[i], run.basis[i]);
    return sum;
  }
