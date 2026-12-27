// US IRA income limits: the traditional deduction phase-out (IRC 219(g)) and the Roth contribution phase-out (IRC 408A(c)(3))

import { filingKey, filingRow } from '../tax/federal-rules.js';
import { figures } from '../tax/year-tables.js';

// The deductible part of a `limit` contribution at `magi`: the full limit at or under `lower`, 0 at or over `upper`, in
// between the limit less the pro-rata reduction rounded down to $10, with a $200 floor (219(g)(2)(A)-(C)).
export function iraDeductionLimit(limit, magi, lower, upper) {
  if (magi <= lower) return limit;
  if (magi >= upper) return 0;
  return Math.min(limit, Math.max(200, limit - Math.floor((limit * (magi - lower)) / (upper - lower) / 10) * 10));
}

// The [lower, upper] range that applies, or null when the deduction is not limited. The ranges are in year-tables.js,
// before the limit factor `f`: iraCovered when the partner is an active participant in a workplace plan, iraSpouseCovered when only the
// spouse is (joint return only). A two-return year files as single.
export function iraRange(ctx, filing, covered, spouseCovered, twoReturns, f) {
  const key = twoReturns ? 'single' : filingKey(filing, 'ira');
  let r = null;
  if (covered) r = figures(ctx).iraCovered[key];
  else if (filingRow(filing).joint && !twoReturns && spouseCovered) r = figures(ctx).iraSpouseCovered;
  return r === null ? null : [r[0] * f, r[1] * f];
}

// The Roth IRA contribution's income limit (IRC 408A(c)(3)): the phase-out begins at `rothIraStart` (year-tables.js)
// and runs over its statutory length ($15,000, or $10,000 on a joint return). Only the start is indexed; the width never is. The
// reduction and its rounding are 219(g)(2)(B)-(C)'s, so iraDeductionLimit gives the reduced limit.
const ROTH_IRA_WIDTH = { mfj: 10000, single: 15000 };

// The [lower, upper] range of a Roth IRA contribution; every filer has one. A two-return year files as single.
export function rothIraRange(ctx, filing, twoReturns, f) {
  const key = twoReturns ? 'single' : filingKey(filing, 'ira'),
    lower = figures(ctx).rothIraStart[key] * f;
  return [lower, lower + ROTH_IRA_WIDTH[key]];
}
