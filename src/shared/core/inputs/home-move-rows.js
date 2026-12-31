// The stored home moves, cleaned on load: whole ages, the two choices, amounts at least 0, blanks kept as not entered

import { LIST_MAX } from './lists.js';
import { wholeAge } from './clamps.js';

  const amount = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.max(0, Number(v)));
  const between = (v, lo, hi, fallback) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? fallback : Math.min(hi, Math.max(lo, Number(v))));
  // `paid`: the planner asks what today's home cost (US). `term`: a mortgage's usual length there.
  export function normalizeHomeMoves(s, raw, { paid, term }) {
    if (paid) s.homePaid = amount(raw?.homePaid);
    s.homeMoves = (Array.isArray(raw?.homeMoves) ? raw.homeMoves.filter((x) => x && typeof x === 'object') : []).slice(0, LIST_MAX).map((x) => ({
      age: wholeAge(between(x.age, 18, 120, 65)),
      sellPrice: amount(x.sellPrice),
      sellCostPct: between(x.sellCostPct, 0, 100, 7),
      then: x.then === 'rent' ? 'rent' : 'buy',
      price: amount(x.price),
      priceBasis: x.priceBasis === 'budget' ? 'budget' : 'market',
      cash: x.cash === true,
      downPct: between(x.downPct, 0, 100, 20),
      rate: between(x.rate, 0, 30, s.mortgageRate),
      term: Math.round(between(x.term, 1, 40, term)),
      closingPct: between(x.closingPct, 0, 100, 3),
      propertyTax: amount(x.propertyTax),
      insurance: amount(x.insurance),
      maintenance: amount(x.maintenance),
      rent: amount(x.rent),
    }));
  }
