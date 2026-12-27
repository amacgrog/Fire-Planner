// What one contribution slider puts away in a whole year at today's pay, in dollars (the setup shows it beside the percent)

import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { retirementContributions } from './year-stages.js';

// `key` at `pct`, with the rest of the plan as it is. The employer match comes out of the RRSP room first, as in the projection.
export function yearlySaving(s, key, pct) {
  const inputs = { ...s, [key]: pct },
    wageA = s.incomeA,
    wageB = s.singlePerson ? 0 : s.incomeB;
  const c = retirementContributions(newRunContext({ inputs, taxYear: CURRENT_YEAR }), {
    wageA, wageB, year: 0, limitFactor: 1, futureBuy: { buyYear: 0 }, fhsaUsedA: 0, fhsaUsedB: 0,
    room: { rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0 }, matchA: (wageA * s.matchA) / 100, matchB: (wageB * s.matchB) / 100, age: s.ageA, ageB: s.ageB,
  });
  return c[key.replace('Pct', 'Contrib')];
}
