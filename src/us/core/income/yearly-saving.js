// What one contribution slider puts away in a whole year at today's pay, in dollars (the setup shows it beside the percent)

import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { currentYear } from '../tax-year.js';
import { selfEmploymentTax } from '../tax/federal-tax.js';
import { retirementContributions } from './contributions.js';

function contributions(inputs) {
  return retirementContributions(newRunContext({ inputs, taxYear: currentYear }), {
    wageA: inputs.incomeA, wageB: inputs.singlePerson ? 0 : inputs.incomeB, age: inputs.ageA, ageB: inputs.ageB, singlePerson: !!inputs.singlePerson, limitFactor: 1,
  });
}
function total(inputs) {
  const { traditionalContrib, rothContrib } = contributions(inputs);
  return traditionalContrib + rothContrib;
}

// `key` at `pct`, with the rest of the plan as it is; a 401(k)'s figure includes the
// catch-up, whose share follows the 401(k)'s until the plan has its own.
// null for a self-employed partner, whose limit rests on the profit after self-employment tax.
export function yearlySaving(s, key, pct) {
  const p = key.slice(-1);
  if (s['incomeKind' + p] === 'self') return null;
  const catchup = 'catchupPct' + p,
    is401k = key.startsWith('k401Pct'),
    share = { ...s, [(is401k ? 'k401Mode' : 'iraMode') + p]: 'limit' },
    none = { ...share, [key]: 0, ...(is401k ? { [catchup]: 0 } : {}) },
    at = { ...share, [key]: pct, ...(is401k && s.setupRecord?.open.includes(catchup) ? { [catchup]: pct } : {}) };
  return total(at) - total(none);
}

// The same for a saving as the plan has it set now (`key`: its share-of-the-limit key), self-employed partners included: { asked, amount, most },
// before and after the limit, and the limit, which for a 401(k) from 50 has the whole catch-up in it. In-plan after-tax money and a Solo
// 401(k)'s profit sharing are left out: they fill the room the deferral leaves, so a difference of totals would miss that much of it.
export function savingNow(s, key) {
  const p = key.slice(-1),
    is401k = key.startsWith('k401Pct'),
    mode = (is401k ? 'k401Mode' : 'iraMode') + p,
    plain = { ...s, megaBackdoor: false, ...(is401k ? { ['iraMode' + p]: 'limit', ['iraPct' + p]: 0, ['profitSharingPct' + p]: 0 } : {}) },
    at = (share) => ({ ...plain, [mode]: 'limit', [key]: share, ...(is401k ? { ['catchupPct' + p]: share } : {}) }),
    none = totalWithSelf(at(0)),
    amount = totalWithSelf(plain) - none,
    asked = s[mode] === 'limit' ? amount : is401k ? (s['income' + p] * s['k401PayPct' + p]) / 100 : s['iraYearly' + p];
  return { asked, amount, most: totalWithSelf(at(100)) - none };
}
function totalWithSelf(inputs) {
  const ctx = newRunContext({ inputs, taxYear: currentYear }),
    single = !!inputs.singlePerson,
    pay = [inputs.incomeA, single ? 0 : inputs.incomeB],
    self = [inputs.incomeKindA === 'self' ? pay[0] : 0, inputs.incomeKindB === 'self' ? pay[1] : 0],
    half = self.map((se) => selfEmploymentTax(ctx, se, 0, 0, { tax: 0, half: 0, ne: 0 }).half);
  const { traditionalContrib, rothContrib } = retirementContributions(ctx, {
    wageA: pay[0] - self[0], wageB: pay[1] - self[1], age: inputs.ageA, ageB: inputs.ageB, singlePerson: single, limitFactor: 1,
    seA: self[0], seB: self[1], seMainA: self[0], seMainB: self[1], halfA: half[0], halfB: half[1],
  });
  return traditionalContrib + rothContrib;
}

// What partner `p`'s employer match adds in a whole year, within the plan's limits.
export const yearlyMatch = (s, p) => contributions(s)['match' + p];
