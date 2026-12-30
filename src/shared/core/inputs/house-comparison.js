// What the housing goal compares the plan with, and what still has to be entered for it

import { isExampleValue } from './example-values.js';
import { isTracked, neededItems } from './setup-record.js';

// What renting or buying instead takes, the amount that cannot be 0 first.
const RENTING = ['rent'],
  BUYING = ['homeValue', 'buyAge', 'propertyTax', 'homeInsurance', 'maintenance'];

// null when the plan with `patch` rests on amounts somebody entered, else `side`, or side + 'Example': a plan from before the setup record cannot
// say what was entered, so there a value that is still the old example's has to be changed or confirmed.
function missingFor(s, patch, keys, side) {
  if (!(s[keys[0]] > 0)) return side;
  if (isTracked(s)) return neededItems({ ...s, ...patch }).length === 0 ? null : side;
  return keys.some((key) => isExampleValue(s, key)) ? side + 'Example' : null;
}

// The planned home moves belong to the home owned now (or before), so the other side of the comparison has none.
const withoutMoves = (s) => (s.homeMoves !== undefined && s.homeMoves.length > 0 ? { homeMoves: [] } : {});

// Selling the home now: what is left after the loan joins the taxable account with no gain in it. No selling costs and no tax, as where the
// home pays for spending (takeHomeEquity).
function sold(s) {
  const proceeds = Math.max(0, s.homeValue - s.mortgage),
    taxable = s.taxable + proceeds;
  return { tenure: 'rent', ...withoutMoves(s), taxable, basisRatio: taxable > 0 ? (s.taxable * s.basisRatio + proceeds * 100) / taxable : s.basisRatio };
}

// { variants: [{ key, patch }] worth measuring against the plan's own tenure, missing: 'rent' or 'buy' when the other side was not entered
// ('rentExample', 'buyExample': still the old example's), else null }. A renter buys as Rent → Buy does (a price, a down payment, a loan), never by just owning, which would hand the home over.
export function houseVariants(s) {
  if (s.tenure === 'own') {
    const missing = missingFor(s, { tenure: 'rent' }, RENTING, 'rent'),
      variants = missing === null ? [{ key: 'rent', patch: sold(s) }] : [];
    if (s.mortgage > 0) variants.push({ key: 'payoff', patch: { extraPrincipal: s.extraPrincipal > 0 ? 0 : 500 } });
    return { variants, missing };
  }
  if (s.tenure === 'rentThenBuy') return { variants: [{ key: 'rent', patch: { tenure: 'rent' } }], missing: null };
  const patch = { tenure: 'rentThenBuy', buyAge: Math.max(s.ageA, s.buyAge), ...withoutMoves(s) };
  const missing = missingFor(s, patch, BUYING, 'buy');
  return { variants: missing === null ? [{ key: 'buy', patch }] : [], missing };
}

// Why a Rent → Buy run says nothing about buying, else null: 'never' when it ends before the purchase, 'short' when the savings do not cover the
// purchase year, because the run then takes the rest out of the home it has just bought.
export function purchaseProblem(rows, s) {
  const row = rows.find((r) => r.age === Math.max(s.ageA, s.buyAge));
  if (row === undefined) return 'never';
  return row.homeWithdrawn > 1 || row.shortfall > 1 ? 'short' : null;
}
