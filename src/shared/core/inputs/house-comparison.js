// What the housing goal compares the plan with, and what still has to be entered for it

import { isExampleValue } from './example-values.js';
import { isTracked, neededItems } from './setup-record.js';

// What renting or buying instead takes, the amount that cannot be 0 first.
const RENTING = ['rent'],
  BUYING = ['homeValue', 'propertyTax', 'homeInsurance', 'maintenance'];

// Whether the plan with `patch` rests on amounts somebody entered. A plan from before the setup record cannot say, so there a value that is
// still the old example's counts as not entered.
function entered(s, patch, keys) {
  if (!(s[keys[0]] > 0)) return false;
  return isTracked(s) ? neededItems({ ...s, ...patch }).length === 0 : !keys.some((key) => isExampleValue(s, key));
}

// Selling the home now: what is left after the loan joins the taxable account with no gain in it. No selling costs and no tax, as where the
// home pays for spending (takeHomeEquity).
function sold(s) {
  const proceeds = Math.max(0, s.homeValue - s.mortgage),
    taxable = s.taxable + proceeds;
  return { tenure: 'rent', taxable, basisRatio: taxable > 0 ? (s.taxable * s.basisRatio + proceeds * 100) / taxable : s.basisRatio };
}

// { variants: [{ key, patch }] worth measuring against the plan's own tenure, missing: 'rent' or 'buy' when the other side was not entered,
// else null }. A renter buys as Rent → Buy does (a price, a down payment, a loan), never by just owning, which would hand the home over.
export function houseVariants(s) {
  if (s.tenure === 'own') {
    const renting = entered(s, { tenure: 'rent' }, RENTING),
      variants = renting ? [{ key: 'rent', patch: sold(s) }] : [];
    if (s.mortgage > 0) variants.push({ key: 'payoff', patch: { extraPrincipal: s.extraPrincipal > 0 ? 0 : 500 } });
    return { variants, missing: renting ? null : 'rent' };
  }
  if (s.tenure === 'rentThenBuy') return { variants: [{ key: 'rent', patch: { tenure: 'rent' } }], missing: null };
  const patch = { tenure: 'rentThenBuy', buyAge: Math.max(s.ageA, s.buyAge) };
  return entered(s, patch, BUYING) ? { variants: [{ key: 'buy', patch }], missing: null } : { variants: [], missing: 'buy' };
}
