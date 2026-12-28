// A rough Social Security benefit from today's pay (US): the benefit formula on a career at about that pay, offered by a button

import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { figures } from '../tax/year-tables.js';
import { currentYear } from '../tax-year.js';

// The benefit rests on the best 35 years of pay, each counted up to the year's wage base and raised with average wages (42 U.S.C. 415(b));
// ten years of work are needed for one at all (414(a)). The estimate's one invention is the career: paid work from 22, at today's pay.
export const CAREER_START = 22;
const COUNTED_YEARS = 35,
  LEAST_YEARS = 10;

// The monthly benefit at full retirement age for an average indexed monthly pay (42 U.S.C. 415(a)(1)(A)): 90%, 32% and 15% between the bend
// points, down to the dime.
export function benefitFromAverage(ctx, monthlyPay) {
  const [first, second] = figures(ctx).bendPoints,
    x = 0.9 * Math.min(monthlyPay, first) + 0.32 * Math.max(0, Math.min(monthlyPay, second) - first) + 0.15 * Math.max(0, monthlyPay - second);
  return Math.floor(Math.round(x * 1000) / 100) / 10;
}

// { monthly, from, to } for partner `p`, from the plan's pay, or from `last` = { pay (a year, today's dollars), to (the age work stopped) } of
// somebody whose main job is over. In today's dollars at full retirement age, to the nearest $50; null without pay, for a stop after the age now, when already
// collecting (the real amount is known then), and with less than ten years of work. Somebody who stops at 45 has 23 years, and 12 of zero.
export function ssEstimate(s, p, last = null) {
  // Work that is over has an end the plan does not hold (a retirement age is never below the age now): only `last` can say it.
  if (last === null && s['retireAge' + p] <= s['age' + p]) return null;
  const pay = (last !== null ? last.pay : s['income' + p]) * (s['income' + p] > 0 && s['incomeKind' + p] === 'self' ? 0.9235 : 1),
    to = Math.floor(last !== null ? last.to : s['retireAge' + p]),
    years = Math.min(COUNTED_YEARS, to - CAREER_START);
  if (!(pay > 0) || !(years >= LEAST_YEARS) || (last !== null && last.to > s['age' + p]) || s['ssCollecting' + p] === true) return null;
  const ctx = newRunContext({ inputs: s, taxYear: currentYear }),
    average = Math.floor((Math.min(pay, figures(ctx).wageBase) * years) / COUNTED_YEARS / 12);
  return { monthly: Math.round(benefitFromAverage(ctx, average) / 50) * 50, from: CAREER_START, to };
}
// What the button writes, for the setup's table: the amount with the basis it is in.
export function ssEstimateAnswer(s, p, last = null) {
  const e = ssEstimate(s, p, last);
  return e === null ? null : { amount: e.monthly, set: { ['ssMonthly' + p]: e.monthly, ['ssBenefitBasis' + p]: 'pia' }, needs: last !== null ? ['age' + p] : ['income' + p, 'age' + p, 'retireAge' + p] };
}
