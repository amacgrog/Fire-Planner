// What one contribution slider puts away in a whole year at today's pay, in dollars (the setup shows it beside the percent)

import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { currentYear } from '../tax-year.js';
import { retirementContributions } from './contributions.js';

function total(inputs) {
  const { traditionalContrib, rothContrib } = retirementContributions(newRunContext({ inputs, taxYear: currentYear }), {
    wageA: inputs.incomeA, wageB: inputs.singlePerson ? 0 : inputs.incomeB, age: inputs.ageA, ageB: inputs.ageB, singlePerson: !!inputs.singlePerson, limitFactor: 1,
  });
  return traditionalContrib + rothContrib;
}

// `key` at `pct`, with the rest of the plan as it is; a 401(k) share sets the catch-up share too, as the setup's answer does.
// null for a self-employed partner, whose limit rests on the profit after self-employment tax.
export function yearlySaving(s, key, pct) {
  const p = key.slice(-1);
  if (s['incomeKind' + p] === 'self') return null;
  const at = (v) => ({ ...s, [key]: v, ...(key.startsWith('k401Pct') ? { ['catchupPct' + p]: v } : {}) });
  return total(at(pct)) - total(at(0));
}
