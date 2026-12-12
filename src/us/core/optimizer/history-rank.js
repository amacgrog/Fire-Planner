// The history rankings (optimizer plan quality, Part 3): a plan's outcome on every historical start year, the stats of those outcomes and the comparisons of two plans

import { HIST } from '../../../shared/core/projection/historical-data.js';
import { simulateHistoricalWith } from '../../../shared/core/projection/runs.js';
import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { afterTaxEndValueUS } from '../cliff-plan/solver.js';

// load-time: a frozen literal list; reads nothing.
// The two rankings a history search can order its candidates by.
export const HISTORY_RANKINGS = Object.freeze(['histSurvive', 'histWorst']);

// The projection length in years (copied from the store layer's simulate.js, which the engine may not import; history-search.js
// imports it from here).
export const projectionYearsOf = (s) =>
  s.singlePerson ? Math.max(0, s.lifeExpectancyA - s.ageA) : Math.max(0, s.lifeExpectancyA - s.ageA, s.lifeExpectancyB - s.ageB);

// One path's outcome: 0 when the path ran out (the historical view's test), else its end value, never below 0 (D26: a surviving
// path whose loans exceed its assets counts as nothing left, never below a depleted one).
export function outcomeOf(value, depleted) {
  return depleted ? 0 : Math.max(0, value);
}

// Runs `plan` (or no plan (planMode 'off') when null; pass the automatic plan explicitly to run it) on `inputs` over every historical start year with a full run of data. Yields
// { kind: 'step' } after each start year; returns { outcomes, survived, failedYears, n } (failedYears: the years from each depleted
// path's first short year to the plan's end, summed), each outcome the after-tax end value in the start
// year's dollars (divided by the last row's cumulative inflation factor).
export function* historyOutcomeSteps(ctx, inputs, plan) {
  const lastStart = HIST.length - 1 - projectionYearsOf(inputs);
  const outcomes = [];
  let survived = 0,
    failedYears = 0;
  for (let i = 0; i <= lastStart; i++) {
    // A fresh context per path: the year source records each year's tax-index factor in its own taxFactors array.
    const pathCtx = newRunContext({
      inputs, taxYear: ctx.taxYear, taxFactors: [], plan, planMode: plan ? 'apply' : 'off', overrides: ctx.overrides, stats: ctx.stats, test: ctx.test,
    });
    const sim = simulateHistoricalWith(pathCtx, (y) => HIST[i + y]);
    const depleted = !!sim.depletedAge;
    if (!depleted) survived++;
    else {
      // The years from the first short year to the plan's end, inclusive (row.age is A's age column, so this holds for a couple
      // and after a death).
      const at = sim.rows.findIndex((r) => r.age === sim.depletedAge);
      if (at < 0) throw new Error('history rank: depletedAge ' + sim.depletedAge + ' is not a row age');
      failedYears += sim.rows.length - at;
    }
    const last = sim.rows[sim.rows.length - 1];
    outcomes.push(outcomeOf(depleted ? 0 : afterTaxEndValueUS(pathCtx, sim) / last.cumFactor, depleted));
    yield { kind: 'step' };
  }
  return { outcomes, survived, failedYears, n: outcomes.length };
}

// The stats a ranking reads: how many paths survived, the failed years summed over the paths (0 when not given), the outcome at the
// 10% rank (0 when more than 10% ran out) and the median.
export function statsOf(outcomes, survived, failedYears = 0) {
  const n = outcomes.length;
  if (n === 0) return { survived: 0, n: 0, failedYears: 0, worst10: 0, median: 0 };
  const sorted = outcomes.slice().sort((a, b) => a - b);
  return {
    survived,
    n,
    failedYears,
    worst10: survived < 0.9 * n ? 0 : sorted[Math.floor(0.1 * (n - 1) + 0.5)],
    median: sorted[Math.floor(0.5 * (n - 1) + 0.5)],
  };
}

// The key order of each ranking; a key is a count (survived: compared exactly; failedYears: fewer is better, with a tolerance) or a
// dollar figure (compared with a tolerance).
export const keysOf = (ranking) => (ranking === 'histSurvive' ? ['survived', 'failedYears', 'worst10', 'median'] : ['worst10', 'survived', 'failedYears', 'median']);

// The tolerance of a dollar key against the incumbent's value: material (D10) a rise of at least max(floor, 3%); fine (D20)
// more than max(1, 0.1%).
function tolerance(key, incVal, material) {
  const a = Math.abs(incVal);
  if (material) return Math.max(key === 'worst10' ? 1000 : 1, 0.03 * a);
  return Math.max(1, 0.001 * a);
}

// The key that decides between candidate stats `c` and the incumbent's `inc` under `ranking` (D10), and whether the candidate wins on
// it: { key, win } for the first key where one side is ahead beyond its tolerance (material: by at least it, fine: by more than it),
// else null (every key ties).
export function historyDecidingKey(ranking, c, inc, material) {
  const keys = keysOf(ranking);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === 'survived') {
      if (c[k] !== inc[k]) return { key: k, win: c[k] > inc[k] };
      continue;
    }
    if (k === 'failedYears') {
      // Fewer is better (spec O3): material, by at least max(1, 3%) of the incumbent's; fine, any difference.
      const fewer = inc[k] - c[k],
        tol = Math.max(1, 0.03 * inc[k]);
      if (material ? fewer >= tol : fewer > 0) return { key: k, win: true };
      if (material ? -fewer >= tol : fewer < 0) return { key: k, win: false };
      continue;
    }
    const tol = tolerance(k, inc[k], material);
    const up = c[k] - inc[k],
      down = inc[k] - c[k];
    if (material ? up >= tol : up > tol) return { key: k, win: true };
    if (material ? down >= tol : down > tol) return { key: k, win: false };
  }
  return null;
}

// A strict win of candidate stats `c` over the incumbent's `inc` under `ranking` (D10): the deciding key's side, no win on a tie.
export function historyBetter(ranking, c, inc, material) {
  const d = historyDecidingKey(ranking, c, inc, material);
  return d !== null && d.win;
}

// The anti-goal floor (D11): a candidate is never worse than candidate 0 on the ranking's first key, compared exactly.
export function historyFloorOk(ranking, c, c0) {
  return ranking === 'histSurvive' ? c.survived >= c0.survived : c.worst10 >= c0.worst10;
}

// A history winner never runs out earlier, nor draws on the home earlier, than the reference (a null age is never).
const late = (x) => (x === null ? Infinity : x);
export function deterministicOk(m, ref) {
  return late(m.depletedAge) >= late(ref.depletedAge) && late(m.homeDrawAge) >= late(ref.homeDrawAge);
}
