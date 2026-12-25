// The pure display conversion: nominal or real (inflation-deflated) dollars, with no store read

import { pct } from './numbers.js';

  export function displayValueOf(mode, inflation, n, yearIndex, factor) {
    return mode === 'real' ? n / (factor ?? Math.pow(1 + pct(inflation), yearIndex)) : n;
  }
  // The same for a year-END balance (accounts, home equity, debts, net worth, an estate) of projection row `row`: a flow is priced at
  // the year's own prices, a balance at the prices of the day it is held, which are the next year's start prices (owner, 2026-12-25).
  // A historical or scenario row carries its path's (`endFactor`); a retirement-day row says which year's start it stands at
  // (`balanceYear`, retirementDay).
  export function balanceValueOf(mode, inflation, n, row) {
    return mode === 'real' ? n / (row.endFactor ?? Math.pow(1 + pct(inflation), row.balanceYear ?? row.year + 1)) : n;
  }
