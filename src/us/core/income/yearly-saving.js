// What one contribution slider puts away in a whole year at today's pay, in dollars (the setup shows it beside the percent)

import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { currentYear } from '../tax-year.js';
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
    none = { ...s, [key]: 0, ...(is401k ? { [catchup]: 0 } : {}) },
    at = { ...s, [key]: pct, ...(is401k && s.setupRecord?.open.includes(catchup) ? { [catchup]: pct } : {}) };
  return total(at) - total(none);
}

// What partner `p`'s employer match adds in a whole year, within the plan's limits.
export const yearlyMatch = (s, p) => contributions(s)['match' + p];
