// What one contribution slider puts away in a whole year at today's pay, in dollars (the setup shows it beside the percent)

import { RRSP_LAST_AGE } from '../accounts/partner-accounts.js';
import { CURRENT_YEAR } from '../../../shared/core/inputs/current-year.js';
import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { retirementContributions } from './year-stages.js';

// `key` at `pct`, with the rest of the plan as it is. The employer match comes out of the RRSP room first, as in the projection.
export function yearlySaving(s, key, pct) {
  return contributed({ ...s, ['rrspMode' + key.slice(-1)]: 'limit', [key]: pct }, key);
}
function contributed(s, key) {
  const wageA = s.incomeA,
    wageB = s.singlePerson ? 0 : s.incomeB;
  const c = retirementContributions(newRunContext({ inputs: s, taxYear: CURRENT_YEAR }), {
    wageA, wageB, year: 0, limitFactor: 1, futureBuy: { buyYear: 0 }, fhsaUsedA: 0, fhsaUsedB: 0,
    room: { rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0 }, matchA: (wageA * s.matchA) / 100, matchB: (wageB * s.matchB) / 100, age: s.ageA, ageB: s.ageB,
  });
  return c[key.replace('Pct', 'Contrib')];
}

// The RRSP saving as the plan has it set now: { asked, amount, most }, before and after the room, and the room itself (this year's own, without
// the catch-up from unused room).
export function savingNow(s, key) {
  const p = key.slice(-1),
    plain = { ...s, ['rrspCatchUp' + p]: 0 },
    amount = contributed(plain, key);
  return {
    asked: s['rrspMode' + p] === 'pay' ? (s['income' + p] * s['rrspPayPct' + p]) / 100 : amount,
    amount,
    most: yearlySaving(plain, key, 100),
  };
}

// What partner `p`'s employer match adds in a whole year, as the projection adds it: nothing once an RRSP takes no more.
export const yearlyMatch = (s, p) => (s['age' + p] <= RRSP_LAST_AGE ? (s['income' + p] * s['match' + p]) / 100 : 0);
