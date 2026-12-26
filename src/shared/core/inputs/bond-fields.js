// The bond reserve's inputs: their guards on load, the rounding of a typed or MCP value, and the buy-over slider's readout

import { state } from '../store.js';
import { getBondYears, getBridgeYears } from '../projection/year-factors.js';

  // Bond reserve Step 4 (H14): the buy-over slider's readout; 0 is the reserve's length (the longer of the reserve and the bridge,
  // in whole years: the engine's default window). The render rewrites it with the run's effective bridge (`bridgeYearsEff`: a bridge
  // already over at retirement is none), so N matches the engine; typing uses the state's until that render.
  // A window longer than the whole years before retirement (`avail`, floor(retirementYear)) buys over those years only, and the
  // readout says so: "10 years (until you retire)". Under 'now' the engine caps it at lastBuy + 1; under 'retire' the window starts
  // at max(0, R - X), so it holds because the start clamps at year 0. The render passes the run's retirementYear (after the
  // death clamp); typing uses the state's ages until that render.
  const yearsText = (n) => `${n} year${n === 1 ? '' : 's'}`;
  const availFromState = () => Math.floor(state.singlePerson ? state.retireAgeA - state.ageA : Math.max(state.retireAgeA - state.ageA, state.retireAgeB - state.ageB));
  export const bondBuyYearsText = (v, bridgeYears = getBridgeYears(state), avail = availFromState()) => {
    const n = v > 0 ? v : Math.max(0, Math.ceil(getBondYears(state)), Math.ceil(bridgeYears));
    if (avail >= 1 && n > avail) return `${yearsText(avail)} (until you retire)`;
    return v > 0 ? yearsText(v) : `the reserve's length (${yearsText(n)})`;
  };
  // The buy window's length is whole years: an MCP value (mcpAccepts takes any number in 0-15) is rounded as normalizeState does.
  export const roundBondBuyYears = (s) => {
    s.bondBuyYears = Math.min(15, Math.max(0, Math.round(Number(s.bondBuyYears) || 0)));
  };
  // The bonds-owned-now sliders are whole percents 0-100: an MCP value (mcpAccepts takes any number in 0-100) is rounded and clamped
  // as normalizeState does.
  export const roundBondNowPct = (s, key) => {
    s[key] = Math.min(100, Math.max(0, Math.round(Number(s[key]) || 0)));
  };
  // The guards of normalizeState: whole numbers in range; a blank, null or non-number is the default (the country's `defaults`).
  export function normalizeBondFields(s, defaults) {
    // Bond reserve split PR 2: the retirement reserve's traditional share, a whole percent 0-100 (a blank, null or non-number is the default).
    s.bondTradPct = s.bondTradPct !== '' && s.bondTradPct !== null && Number.isFinite(Number(s.bondTradPct)) ? Math.min(100, Math.max(0, Math.round(Number(s.bondTradPct)))) : defaults.bondTradPct;
    // Bond reserve Step 2: the glide's length in whole years, 0 (off) to 15.
    s.bondGlideYears = s.bondGlideYears !== '' && s.bondGlideYears !== null && Number.isFinite(Number(s.bondGlideYears)) ? Math.min(15, Math.max(0, Math.round(Number(s.bondGlideYears)))) : defaults.bondGlideYears;
    // Bond reserve Step 3: the down-market threshold, whole percent drawdown 0 (off) to 50.
    s.bondDrawdownPct = s.bondDrawdownPct !== '' && s.bondDrawdownPct !== null && Number.isFinite(Number(s.bondDrawdownPct)) ? Math.min(50, Math.max(0, Math.round(Number(s.bondDrawdownPct)))) : defaults.bondDrawdownPct;
    // Bond reserve Step 5: the reserve's cap, whole percent 0 (off) to 50, and its sizing ('net' only when exactly that, else 'gross').
    s.bondCapPct = s.bondCapPct !== '' && s.bondCapPct !== null && Number.isFinite(Number(s.bondCapPct)) ? Math.min(50, Math.max(0, Math.round(Number(s.bondCapPct)))) : defaults.bondCapPct;
    // Bond reserve Step 4: the bonds owned now, whole percent of each account kind (0-100).
    s.bondNowTradPct = s.bondNowTradPct !== '' && s.bondNowTradPct !== null && Number.isFinite(Number(s.bondNowTradPct)) ? Math.min(100, Math.max(0, Math.round(Number(s.bondNowTradPct)))) : defaults.bondNowTradPct;
    s.bondNowRothPct = s.bondNowRothPct !== '' && s.bondNowRothPct !== null && Number.isFinite(Number(s.bondNowRothPct)) ? Math.min(100, Math.max(0, Math.round(Number(s.bondNowRothPct)))) : defaults.bondNowRothPct;
    s.bondNowTaxablePct = s.bondNowTaxablePct !== '' && s.bondNowTaxablePct !== null && Number.isFinite(Number(s.bondNowTaxablePct)) ? Math.min(100, Math.max(0, Math.round(Number(s.bondNowTaxablePct)))) : defaults.bondNowTaxablePct;
    // Step 4 (H14): the buy window's length in whole years, 0 (the reserve's length) to 15 (bondBuyStart is a FIELDS choice).
    s.bondBuyYears = s.bondBuyYears !== '' && s.bondBuyYears !== null && Number.isFinite(Number(s.bondBuyYears)) ? Math.min(15, Math.max(0, Math.round(Number(s.bondBuyYears)))) : defaults.bondBuyYears;
  }
