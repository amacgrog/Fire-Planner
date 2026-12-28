// A rough Social Security benefit from today's pay (US): the benefit formula on a career at about that pay, offered by a button

import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { figures } from '../tax/year-tables.js';
import { currentYear } from '../tax-year.js';

// The part of self-employed pay that counts (42 U.S.C. 411(a)(12)).
export const SELF_COUNTED = 0.9235;

// The benefit rests on the best 35 years of pay, each counted up to the year's wage base and raised with average wages (42 U.S.C. 415(b));
// ten years of work are needed for one at all (414(a)). The estimate's one invention is the career: paid work from 22, at today's pay, or at the pay
// of the best earning years when somebody gives it. Work after them is counted to 70, the last age a claim gains from waiting.
export const CAREER_START = 22;
const COUNTED_YEARS = 35,
  LEAST_YEARS = 10,
  LAST_AGE = 70;

// The monthly benefit at full retirement age for an average indexed monthly pay (42 U.S.C. 415(a)(1)(A)): 90%, 32% and 15% between the bend
// points, down to the dime.
export function benefitFromAverage(ctx, monthlyPay) {
  const [first, second] = figures(ctx).bendPoints,
    x = 0.9 * Math.min(monthlyPay, first) + 0.32 * Math.max(0, Math.min(monthlyPay, second) - first) + 0.15 * Math.max(0, monthlyPay - second);
  return Math.floor(Math.round(x * 1000) / 100) / 10;
}

// The pay partner `p` has at `age`: the main job until the retirement age (none when that is reached; a past year counts at today's pay), and work
// entered as income streams, at the ages they are entered for.
function payAt(s, p, age) {
  let pay = s['retireAge' + p] > s['age' + p] && age < Math.floor(s['retireAge' + p]) ? s['income' + p] * (s['incomeKind' + p] === 'self' ? SELF_COUNTED : 1) : 0;
  for (const r of s.incomeSources)
    if ((s.singlePerson ? 'A' : r.owner) === p && (r.kind === 'wages' || r.kind === 'self') && r.startAge <= age && age <= r.endAge) pay += r.amount * (r.kind === 'self' ? SELF_COUNTED : 1);
  return pay;
}
// { monthly, from, to, after } for partner `p`, in today's dollars at full retirement age, to the nearest $50: from today's pay up to the retirement
// age, or from `best` = { pay (a year, today's dollars), to (the age those years ended) }, with the plan's own pay for the years after them (`after`:
// whether any of it is among the 35). Null without pay, when already collecting (the real amount is known then), for best
// years that end after the age now, and with less than ten years of work. Somebody who stops at 45 has 23 years, and 12 of zero.
export function ssEstimate(s, p, best = null) {
  const now = s['age' + p],
    to = Math.floor(best !== null ? best.to : s['retireAge' + p]);
  if (s['ssCollecting' + p] === true || !Number.isFinite(to)) return null;
  // Work that is over has an end the plan does not hold (a retirement age is never below the age now): only `best` can say it.
  if (best === null ? !(s['income' + p] > 0) || s['retireAge' + p] <= now : !(best.pay > 0) || best.to > now) return null;
  const ctx = newRunContext({ inputs: s, taxYear: currentYear }),
    { wageBase } = figures(ctx),
    main = s['income' + p] * (s['incomeKind' + p] === 'self' ? SELF_COUNTED : 1),
    career = [];
  for (let age = CAREER_START; age < to; age++) career.push({ pay: Math.min(best !== null ? best.pay : main, wageBase), later: false });
  if (best !== null)
    for (let age = Math.max(to, CAREER_START); age < LAST_AGE; age++) {
      const pay = Math.min(payAt(s, p, age), wageBase);
      if (pay > 0) career.push({ pay, later: true });
    }
  if (career.length < LEAST_YEARS) return null;
  // The sort is stable: a later year only takes the place of a best one when it pays more.
  const counted = career.sort((a, b) => b.pay - a.pay).slice(0, COUNTED_YEARS),
    average = Math.floor(counted.reduce((sum, y) => sum + y.pay, 0) / COUNTED_YEARS / 12),
    after = counted.some((y) => y.later);
  return { monthly: Math.round(benefitFromAverage(ctx, average) / 50) * 50, from: CAREER_START, to, after };
}
// What the button writes, for the setup's table: the amount with the basis it is in.
export function ssEstimateAnswer(s, p, best = null) {
  const e = ssEstimate(s, p, best);
  return e === null ? null : { amount: e.monthly, set: { ['ssMonthly' + p]: e.monthly, ['ssBenefitBasis' + p]: 'pia' }, needs: ['income' + p, 'age' + p, 'retireAge' + p] };
}
