// The Retirement bonds tip's opening sentence: the bond settings a new US plan starts with

import { defaults } from '../../core/inputs/defaults.js';

  // The Retirement bonds tip opens with what a new plan starts with, built from `defaults` so a later default change updates it.
  export function insertBondDefaultsTip() {
    const tip = document.querySelector('label[for="bondYears"] .info-tip');
    if (!tip) throw new Error('bond-buy-buttons: the Retirement bonds tip is missing');
    tip.dataset.tip = `New plans start with ${defaults.bondYears} years of expenses in bonds, moved to stocks over ${defaults.bondGlideYears} years after retirement, spent first when stocks are ${defaults.bondDrawdownPct}% below their peak and capped at ${defaults.bondCapPct}% of savings: it held up across market history, other countries' markets and simulations. It is a general starting point, not fitted to your plan. ` + tip.dataset.tip;
  }
