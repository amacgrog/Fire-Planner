// The US objective registry: the after-tax end value and lifetime tax + healthcare, their breakdown and gain

import { balanceValueOf } from '../../../shared/core/format/display-value.js';
import { pct } from '../../../shared/core/format/numbers.js';
import { afterTaxEndValueUS, endTaxUS } from '../cliff-plan/solver.js';
import { rowCost, rowTax } from '../projection/row-cost.js';

// The registry scores standard (deterministic) runs only: a row that carries cumFactor (a historical or scenario row) divides by it, else by the
// inflation input's pow, and Monte Carlo rates are reported, never used to choose (spec section 3).
// endValue is the nominal after-tax end value (ranked with the cliff plan's $1 tolerance); lifetimeCost is the real
// (today's dollars, undiscounted) sum of tax + healthcare. score is higher-is-better for both.
export const US_OBJECTIVES = {
  endValue: {
    id: 'endValue',
    label: 'After-tax end value',
    sense: 'max',
    value: (ctx, sim) => afterTaxEndValueUS(ctx, sim),
    score: (ctx, sim) => afterTaxEndValueUS(ctx, sim),
  },
  lifetimeCost: {
    id: 'lifetimeCost',
    label: 'Lifetime tax + healthcare',
    sense: 'min',
    value: (ctx, sim) => realCost(ctx, sim),
    score: (ctx, sim) => -realCost(ctx, sim),
  },
};

export const DEFAULT_OBJECTIVE_ID = 'endValue';

export function objectiveById(id) {
  if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(US_OBJECTIVES, id)) throw new Error('unknown objective: ' + id);
  return US_OBJECTIVES[id];
}

// The same expression and order as computeCliffPlan's measure: one deflated term per row, added from 0.
function realCost(ctx, sim) {
  const infl = pct(ctx.inputs.inflation);
  return sim.rows.reduce((s, r) => s + rowCost(r) / (r.cumFactor ?? Math.pow(1 + infl, r.year)), 0);
}

// The breakdown, in today's dollars: each row sum deflated per row; the end figures at the last row's year-end prices.
export function objectiveBreakdown(ctx, sim) {
  const infl = pct(ctx.inputs.inflation);
  const rows = sim.rows;
  let lifetimeTax = 0, healthcare = 0, rmds = 0;
  for (const r of rows) {
    const f = r.cumFactor ?? Math.pow(1 + infl, r.year);
    lifetimeTax += rowTax(r) / f;
    healthcare += (r.taxSettled !== undefined ? r.healthcareSettled : r.healthcare) / f;
    rmds += r.rmd / f;
  }
  const atEnd = (n) => (rows.length ? balanceValueOf('real', ctx.inputs.inflation, n, rows[rows.length - 1]) : n);
  return {
    lifetimeCost: realCost(ctx, sim),
    lifetimeTax,
    healthcare,
    rmds,
    endTax: atEnd(endTaxUS(ctx, sim)),
    endValue: atEnd(afterTaxEndValueUS(ctx, sim)),
    depletedAge: sim.depletedAge,
  };
}

// How much better the winner is than the base, in today's dollars (spec section 4). One context prices both runs.
export function gainInTodaysDollars(objective, ctx, winnerSim, baseSim) {
  if (objective.sense === 'max') {
    const rows = winnerSim.rows;
    return balanceValueOf('real', ctx.inputs.inflation, objective.value(ctx, winnerSim) - objective.value(ctx, baseSim), rows[rows.length - 1]);
  }
  return objective.value(ctx, baseSim) - objective.value(ctx, winnerSim);
}

// The optimizer cards' gate (today's dollars): a gain of more than $1 is a suggestion worth applying.
export function applyGateOpen(gain) {
  return gain > 1;
}

// The optimizers' guardrail against the current plan (selected): a run doesn't deplete when the current plan doesn't, and
// doesn't deplete earlier when it does (null = never depletes).
export function notWorseThan(selectedDepletedAge, depletedAge) {
  return selectedDepletedAge ? !depletedAge || depletedAge >= selectedDepletedAge : !depletedAge;
}
