// The largest Social Security benefit the formula gives, for the hint under a benefit that looks like a yearly amount (US)

import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { ssClaimFactor } from '../income/social-security.js';
import { currentYear } from '../tax-year.js';
import { figures } from '../tax/year-tables.js';
import { benefitFromAverage } from './ss-estimate.js';

// [{ key (without the partner), most (whole dollars a month), lead (the hint's first sentence, given `most` as text) }]. A career of 35 years at the
// wage base, claimed at 70. SSA's published maximum is lower: it is for somebody who starts this year, whose early years counted for less.
export function benefitLimits(s) {
  const ctx = newRunContext({ inputs: s, taxYear: currentYear }),
    most = Math.ceil(benefitFromAverage(ctx, figures(ctx).wageBase / 12) * ssClaimFactor(67 * 12, 70));
  return [{ key: 'ssMonthly', most, lead: (text) => `Even a full career at the top pay comes to about ${text} a month from Social Security, starting at 70.` }];
}
