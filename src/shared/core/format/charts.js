// Chart formatting helpers: display values, x-axis labels, hues and chart groups

import { balanceValueOf, displayValueOf } from './display-value.js';
import { mode, state } from '../store.js';
import { chartXAxisMode, chartView } from '../chart-prefs.js';
import { CURRENT_YEAR } from '../inputs/current-year.js';

  export function displayValue(n, yearIndex, factor) {
    return displayValueOf(mode, state.inflation, n, yearIndex, factor);
  }
  // A year-end balance of row `row`: priced at the end of its year (balanceValueOf).
  export function balanceValue(n, row) {
    return balanceValueOf(mode, state.inflation, n, row);
  }
  // Converts an internal chart `age` (always Partner A's age — every row
  // from simulate()/simulateHistorical() carries one) to whatever the
  // person picked for the x-axis via chartXAxisMode. All three are a
  // simple affine transform of the same age value, so this is the only
  // place that needs to know about chartXAxisMode; x(age)/y(value) pixel
  // mapping and the mousemove age lookup stay entirely in Partner-A-age
  // space and are untouched by this setting.
  export function xAxisLabel(age) {
    if (chartXAxisMode === 'ageB' && !state.singlePerson)
      return Math.round(age - state.ageA + state.ageB);
    if (chartXAxisMode === 'year') return CURRENT_YEAR + Math.round(age - state.ageA);
    return Math.round(age);
  }
  // Round tick values for a linear axis: the multiples, inside [min, max], of the smallest step of 1, 2, 2.5 or 5 x 10^n that
  // gives at most `target` intervals over the range (integer: no 2.5, for ages and years). A gridline then reads $2M, not $2.3M.
  export function niceTicks(min, max, target, integer = false) {
    const span = max - min;
    if (!(span > 0)) return [min];
    const raw = span / target,
      mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = (integer ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).map((m) => Math.max(integer ? 1 : 0, m * mag)).find((s) => s >= raw);
    const out = [];
    for (let k = Math.ceil(min / step - 1e-9); k * step <= max + step * 1e-9; k++) out.push(k * step === 0 ? 0 : k * step);
    return out;
  }
  // Tick values for a log axis over [lo, hi]: the powers of ten inside it, with the 2x and 5x of each decade added when fewer
  // than four powers fit.
  export function logTicks(lo, hi) {
    const out = [];
    const mults = Math.floor(Math.log10(hi) + 1e-9) - Math.ceil(Math.log10(lo) - 1e-9) + 1 < 4 ? [1, 2, 5] : [1];
    for (let e = Math.floor(Math.log10(lo)); Math.pow(10, e) <= hi; e++)
      for (const m of mults) {
        const v = m * Math.pow(10, e);
        if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) out.push(v);
      }
    return out;
  }
  // The x-axis ticks of an age-scaled chart as { age, label }: round values in the units the axis shows (Partner A's age,
  // Partner B's age or the calendar year), mapped back to Partner A's age for the pixel position.
  export function ageAxisTicks(startAge, endAge, target = 6) {
    const lo = xAxisLabel(startAge),
      shift = lo - startAge;
    return niceTicks(lo, lo + (endAge - startAge), target, true).map((label) => ({ age: label - shift, label }));
  }
  export const cagrColors = [
    '#b91c1c',
    '#dc2626',
    '#ea580c',
    '#d97706',
    '#65a30d',
    '#16a34a',
    '#0d9488',
    '#0e7490',
  ];
  // Which top-level chart "view" a given chartView value belongs to — the
  // primary Projection/Historical/Monte Carlo toggle (item 9) groups the
  // three projection sub-views (3yr/1yr/cagr) under one button, and
  // lastProjectionView remembers which sub-view to restore when clicking
  // back into "Projection" from Historical/Monte Carlo.
  export const CHART_GROUPS = { '3yr': 'projection', '1yr': 'projection', cagr: 'projection', hist: 'hist', mc: 'mc', cashflow: 'cashflow' };
  export function chartHoverEnabled() {
    return ['3yr', '1yr', 'cagr', 'hist'].includes(chartView);
  }
  // The cash-flow chart's fixed key -> color map (light, dark), checked with the dataviz validator:
  // lightness band, chroma floor, adjacent-pair CVD separation and normal-vision floor pass for the
  // money-in stack and the money-out set in both themes, validated as one 14-colour list (the out set uses
  // hues the in stack does not); shortfall is the only red, tax is rust. Spending is a deliberate neutral slate
  // (the validator's chroma floor flags it by design).
  // The dark theme's card (#31475c) is a mid blue, so its colours are lighter than the validator's dark band; each is 3:1 or more
  // on that card, and the worst neighbouring pair is no closer than before.
  // The light aqua, yellow and magenta fall under 3:1 on the surface, so every item is also named in
  // the legend and the tooltip, and the segments are separated by gaps.
  export const CASH_FLOW_COLORS = {
    income: { light: '#2a78d6', dark: '#6aa9f4' },
    lifetime: { light: '#eb6834', dark: '#f0814f' },
    rmd: { light: '#1baf7a', dark: '#35c08c' },
    traditional: { light: '#7e57c2', dark: '#b39be6' },
    roth: { light: '#008300', dark: '#7fbf3f' },
    taxable: { light: '#e87ba4', dark: '#f08fb5' },
    cash: { light: '#eda100', dark: '#eab02e' },
    home: { light: '#0891b2', dark: '#3fbcdc' },
    shortfall: { light: '#dc2626', dark: '#f4777a' },
    tax: { light: '#a8541f', dark: '#d98a55' },
    spending: { light: '#5f6f86', dark: '#a3b4c8' },
    contributions: { light: '#8f9a00', dark: '#bcc64a' },
    cashTopUp: { light: '#b0307a', dark: '#ec75ab' },
    reinvested: { light: '#4a4fd0', dark: '#9a9ef5' },
  };
  // The cash-flow chart's spending bands: an even run of the spending slate, dark to light from the axis, so Spending still
  // reads as one block; the 1 px gaps between segments and the legend name each band. Every shade differs from every
  // CASH_FLOW_COLORS value in its theme (spending included), so a pixel count of a swatch's color finds only its own segments.
  export const SPENDING_BAND_COLORS = {
    housing: { light: '#2f3a4a', dark: '#62778f' },
    healthcare: { light: '#48576c', dark: '#7c91a9' },
    loans: { light: '#62728a', dark: '#97aac0' },
    everyday: { light: '#8090a5', dark: '#b4c3d4' },
    other: { light: '#a3afc0', dark: '#d2dce7' },
  };
  export const SPENDING_BAND_LABELS = {
    housing: 'Housing',
    healthcare: 'Healthcare',
    loans: 'Loans',
    everyday: 'Everyday spending',
    other: 'Other expenses',
  };
  // load-time: reads only CASH_FLOW_COLORS, a literal declared above in this file
  // The cash-flow diagram's group hues (light, dark): the bar chart's colors where the bar chart has the same thing (income,
  // lifetime income, tax, spending, contributions, shortfall), else a hue the group's column does not use. Items take their
  // group's hue in alternating shades, except the accounts, which keep their CASH_FLOW_COLORS (the two charts agree).
  export const SANKEY_GROUP_COLORS = {
    earned: CASH_FLOW_COLORS.income,
    other: { light: '#2b98ab', dark: '#5cc3d4' },
    retirement: CASH_FLOW_COLORS.lifetime,
    savings: { light: '#6b7280', dark: '#b8c0cb' },
    shortfall: CASH_FLOW_COLORS.shortfall,
    taxes: CASH_FLOW_COLORS.tax,
    essentials: { light: '#7e57c2', dark: '#b39be6' },
    everyday: CASH_FLOW_COLORS.spending,
    extra: { light: '#d0457f', dark: '#f08fb5' },
    saved: CASH_FLOW_COLORS.contributions,
    hub: { light: '#8a8f98', dark: '#aab3bf' },
  };
