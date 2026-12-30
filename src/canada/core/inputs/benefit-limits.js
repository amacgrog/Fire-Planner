// The largest CPP or QPP and OAS pensions, for the hint under a benefit that looks like a yearly amount (Canada)

import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { benefitRules } from '../benefits/benefit-rules.js';
import { cppStartAgeMax, cppStartFactor, oasAgeFactor, oasStartFactor, qppStartFactor } from '../income/cpp-oas.js';
import { figuresFor } from '../tax/year-tables.js';

// [{ key (without the partner), most (whole dollars a month), lead (the hint's first sentence, given `most` as text) }]. CPP and QPP: a third of the upper
// earnings ceiling, which a whole career under the enhancement (from about 2065) pays, at the last start age; the published maximum is lower until
// then. OAS: the full pension started at 70, from 75.
export function benefitLimits(s) {
  const age = cppStartAgeMax(s),
    quebec = s.province === 'qc',
    at65 = figuresFor(CURRENT_YEAR).yampe / 36;
  return [
    {
      key: 'cppMonthly',
      most: Math.ceil(at65 * (quebec ? qppStartFactor(age, 1) : cppStartFactor(age))),
      lead: (text) => `Even a full career at the top pay comes to about ${text} a month from the ${quebec ? 'QPP' : 'CPP'}, starting at ${age}.`,
    },
    {
      key: 'oasMonthly',
      most: Math.ceil(benefitRules(newRunContext({ inputs: s, taxYear: CURRENT_YEAR })).oas.recommendedMonthly * oasStartFactor(70) * oasAgeFactor(75)),
      lead: (text) => `OAS pays at most about ${text} a month, starting at 70 and past 75.`,
    },
  ];
}
