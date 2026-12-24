// The guardrails rule: a cliff plan that spends less over life than no cliff plan ranks below every plan that does not, at the same ages

import { pct } from '../../../shared/core/format/numbers.js';

  // The spending a run pays for over life, in today's dollars (the guardrails' cuts are in it; tax, healthcare and housing are not).
  export function lifetimeSpending(inputs, sim) {
    const infl = pct(inputs.inflation);
    return sim.rows.reduce((s, r) => s + r.baseSpend / Math.pow(1 + infl, r.year), 0);
  }
  // The floor: the no-plan run's lifetime spending; null with guardrails off (every plan then spends the same, so nothing is marked).
  // `offRun` makes that run, only when it is needed.
  export function spendFloorOf(inputs, offRun) {
    return inputs.guardrailsEnabled ? lifetimeSpending(inputs, offRun()) : null;
  }
  // Whether a run spends less than the floor, by more than $1 over life.
  export function spendsUnder(inputs, sim, floor) {
    return floor !== null && lifetimeSpending(inputs, sim) < floor - 1;
  }
  // Between two measures with the same run-out and first-home-draw ages: 1 when `a` ranks above `b` by the rule, -1 when below, 0 when it
  // does not decide (both or neither carry `spendsLess`). A plan that lasts longer has already won on its ages.
  export function spendRank(a, b) {
    return (b.spendsLess ? 1 : 0) - (a.spendsLess ? 1 : 0);
  }
