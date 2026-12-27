// Year factors: bond years, medical growth, home growth and tax index factor

import { clamp, pct } from '../format/numbers.js';

  const taxFactorByYear = [];
  // Healthcare and long-term-care costs grow faster than general
  // inflation. ctx.inputs.medicalInflation is the extra growth, in percentage
  // points above CPI, applied on top of the engine's own CPI factor to the
  // post-retirement healthcare premium, Medicare, LTC and pre-retirement
  // health premiums. It is a steady relative premium over CPI even inside the
  // historical backtest/Monte Carlo (where CPI itself follows the path).
  export function medicalGrowth(ctx, year) {
    return Math.pow(1 + pct(ctx.inputs.medicalInflation), year);
  }
  // The main home's growth in a year whose inflation is `yearInflation`: the input's growth is nominal at the plan's inflation, so a
  // year with another inflation moves it by the ratio of the two price levels. At the plan's inflation it is the input itself: the
  // plain formula moves the last bit in about 8% of pairs (measured), and the normal projection must stay exact.
  export function homeGrowthForYear(homeGrowth, yearInflation, planInflation) {
    return yearInflation === planInflation ? homeGrowth : ((1 + homeGrowth) * (1 + yearInflation)) / (1 + planInflation) - 1;
  }
  // The same for a yearly amount that grows at a typed nominal rate (rent, property tax, insurance, pay): the path's price level in
  // `year` over the plan's. The normal projection's factor is the plan's own power, so it gives exactly 1.
  export function priceRatioFor(factor, planInflation, year) {
    return factor / Math.pow(1 + planInflation, year);
  }
  export function getBondYears(inputs) {
    const v = Number(inputs.bondYears);
    return Number.isFinite(v) ? clamp(v, 0, 15) : 5;
  }
  // Whether the working-year bond rule (2026-12-27: no reserve bonds bought before retirement outside the buying window) changed this
  // plan's bucket-order runs, for the fingerprints of plans made before it: there is a reserve, somebody still works (a partner who dies
  // before their retirement age stops at the death, as the engines count it), and it is not a Build plan that buys from now, which
  // the engines gated already (their buyNow: a retirement in year 1 or later).
  export function workingYearBondsChanged(inputs) {
    if (!(getBondYears(inputs) > 0)) return false;
    const dies = !inputs.singlePerson && inputs.survivorEnabled ? inputs.survivorPartner : null,
      yearsLeft = (retireAge, age, who) => (dies === who ? Math.min(retireAge, inputs.survivorDeathAge) : retireAge) - age,
      a = yearsLeft(inputs.retireAgeA, inputs.ageA, 'A'),
      years = inputs.singlePerson ? a : Math.max(a, yearsLeft(inputs.retireAgeB, inputs.ageB, 'B'));
    return years > 0 && !(inputs.bondStart !== 'held' && inputs.bondBuyStart === 'now' && years >= 1);
  }
  // The bridge reserve's size in years of expenses (US): 0-15 like the bond years, 0 (off) when blank or not a number.
  export function getBridgeYears(inputs) {
    const v = Number(inputs.bridgeBondYears);
    return Number.isFinite(v) ? clamp(v, 0, 15) : 0;
  }
  // The retirement reserve's glide to stocks (bond reserve Step 2): whole years 0-15, 0 (off) when blank or not a number.
  export function getBondGlideYears(inputs) {
    const v = Number(inputs.bondGlideYears);
    return Number.isFinite(v) ? clamp(Math.round(v), 0, 15) : 0;
  }
  // The bucket strategy's down-market threshold (bond reserve Step 3): whole percent 0-50 of the real drawdown from the peak,
  // 0 (off: a year is down when its own stock return is below 0) when blank or not a number.
  export function getBondDrawdownPct(inputs) {
    const v = Number(inputs.bondDrawdownPct);
    return Number.isFinite(v) ? clamp(Math.round(v), 0, 50) : 0;
  }
  // The retirement reserve's cap (bond reserve Step 5): whole percent 0-50 of the investable portfolio at the start of the year,
  // 0 (off) when blank or not a number.
  export function getBondCapPct(inputs) {
    const v = Number(inputs.bondCapPct);
    return Number.isFinite(v) ? clamp(Math.round(v), 0, 50) : 0;
  }
  // The reserve's sizing (Step 5): 'net' (spending less Social Security / CPP and OAS, and pensions) or 'gross' (anything else).
  export const bondSizingNet = (inputs) => inputs.bondSizing === 'net';
  // Whether the bridge is already over in a year: every living partner is 59 and a half or more (a partner counts until
  // their death year). `year` is the year index (age = the input age + year); the survivor fields are run-projection's own.
  export function bridgeOverAt(inputs, { year, singlePerson, deceasedIsA, deceasedIsB, deathYear }) {
    if (singlePerson) return inputs.ageA + year >= 59.5;
    const aliveA = !(deceasedIsA && year >= deathYear),
      aliveB = !(deceasedIsB && year >= deathYear);
    return (!aliveA || inputs.ageA + year >= 59.5) && (!aliveB || inputs.ageB + year >= 59.5);
  }
  // load-time: starts the memo key at the global NaN; reads nothing else
  // US: Tax-parameter indexing. Brackets, deductions, FPL, IRMAA tiers and the
  // FICA wage base all index by this factor. In the deterministic projection
  // it is the steady ctx.inputs.inflation compounded by yearIndex; inside
  // simulateHistorical() (backtest and Monte Carlo) it is the path's own
  // cumulative CPI, so a 1970s-style inflation sequence raises the brackets
  // along with spending instead of leaving them on a 2.5% schedule.
  // Canada: Tax-parameter indexing. Brackets, credits, the OAS clawback threshold and
  // CPP contribution limits all index by this factor. In the deterministic
  // projection it is the steady ctx.inputs.inflation compounded by yearIndex;
  // inside simulateHistorical() (backtest and Monte Carlo) it is the path's
  // own cumulative CPI, so a 1970s-style inflation sequence raises the
  // brackets along with spending instead of leaving them on a 2.5% schedule.
  // The plan's own factor for a whole year index, remembered while ctx.inputs.inflation is the value it was computed
  // for (Math.pow was a visible share of a projection: every tax call asks for it). The key is the full input
  // (inflation, year index), so nothing is ever cleared and the value is the very double the pow returns.
  let taxFactorInflation = NaN;
  export function taxIndexFactor(ctx, yearIndex) {
    const hist = ctx.taxFactors;
    if (hist) {
      const f = hist[Math.floor(yearIndex)];
      if (f !== undefined) return f;
    }
    const inflation = ctx.inputs.inflation;
    if (yearIndex >= 0 && yearIndex < 256 && yearIndex === Math.floor(yearIndex)) {
      if (inflation !== taxFactorInflation) {
        taxFactorInflation = inflation;
        taxFactorByYear.length = 0;
      }
      let v = taxFactorByYear[yearIndex];
      if (v === undefined) v = taxFactorByYear[yearIndex] = Math.pow(1 + pct(inflation), yearIndex);
      return v;
    }
    return Math.pow(1 + pct(inflation), yearIndex);
  }
