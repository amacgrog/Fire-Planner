// The line under the employer match: what the percent comes to in dollars, and a warning when it reads like a share of the contribution

import { moneyText } from './money-text.js';

// Few employers add more than this share of pay; "50% up to 6%" typed as 50 is far past it.
const UNUSUAL_MATCH_PCT = 15;

// `yearly` is the match in dollars a year, `matchPct` the percent entered.
export function matchText(matchPct, yearly) {
  if (!(matchPct > 0 && yearly >= 1)) return { text: '', warn: false };
  const amount = `About ${moneyText(yearly < 1000 ? Math.round(yearly) : Math.round(yearly / 100) * 100)} a year at today's pay.`;
  if (matchPct <= UNUSUAL_MATCH_PCT) return { text: amount, warn: false };
  return { text: `${amount} That is a lot for an employer: enter a share of the pay, not of what is put in. For half of what is put in, up to 6% of pay, enter 3.`, warn: true };
}
