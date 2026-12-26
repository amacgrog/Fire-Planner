// US IRA income limits: the traditional deduction phase-out (IRC 219(g)) and the Roth contribution phase-out (IRC 408A(c)(3))

import { filingKey, filingRow } from '../tax/federal-rules.js';

// 2026 ranges (IR-2025-111), before the limit factor. `covered`: the partner is an active participant in a workplace
// plan; `spouseCovered`: only the spouse is (joint return only).
export const IRA_PHASEOUT = {
  covered: { mfj: [129000, 149000], single: [81000, 91000] },
  spouseCovered: { mfj: [242000, 252000] },
};

// The deductible part of a `limit` contribution at `magi`: the full limit at or under `lower`, 0 at or over `upper`, in
// between the limit less the pro-rata reduction rounded down to $10, with a $200 floor (219(g)(2)(A)-(C)).
export function iraDeductionLimit(limit, magi, lower, upper) {
  if (magi <= lower) return limit;
  if (magi >= upper) return 0;
  return Math.min(limit, Math.max(200, limit - Math.floor((limit * (magi - lower)) / (upper - lower) / 10) * 10));
}

// The [lower, upper] range that applies, or null when the deduction is not limited. A two-return year files as single.
export function iraRange(filing, covered, spouseCovered, twoReturns, f) {
  const key = twoReturns ? 'single' : filingKey(filing, 'ira');
  let r = null;
  if (covered) r = IRA_PHASEOUT.covered[key];
  else if (filingRow(filing).joint && !twoReturns && spouseCovered) r = IRA_PHASEOUT.spouseCovered.mfj;
  return r === null ? null : [r[0] * f, r[1] * f];
}

// The Roth IRA contribution's income limit (IRC 408A(c)(3)), 2026 (Notice 2025-67): `start` is where the phase-out begins,
// `width` its statutory length ($15,000, or $10,000 on a joint return). Only the start is indexed; the width never is. The
// reduction and its rounding are 219(g)(2)(B)-(C)'s, so iraDeductionLimit gives the reduced limit.
export const ROTH_IRA_PHASEOUT = {
  mfj: { start: 242000, width: 10000 },
  single: { start: 153000, width: 15000 },
};

// The [lower, upper] range of a Roth IRA contribution; every filer has one. A two-return year files as single.
export function rothIraRange(filing, twoReturns, f) {
  const r = ROTH_IRA_PHASEOUT[twoReturns ? 'single' : filingKey(filing, 'ira')],
    lower = r.start * f;
  return [lower, lower + r.width];
}
