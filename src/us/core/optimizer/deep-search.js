// Search deeper (spec 2026-12-23-deep-search-design.md): Optimize's plan improved a few years at a time, offered only when market history does not object

import { pct } from '../../../shared/core/format/numbers.js';
import { drainSteps } from '../../../shared/core/analysis/spending-room.js';
import { HIST } from '../../../shared/core/projection/historical-data.js';
import { newRunContext } from '../../../shared/core/projection/run-context.js';
import { runSourceFor, pricingContextFor } from '../../../shared/core/projection/run-source.js';
import { makePlan, orderPhasesOf } from '../cliff-plan/plan-shape.js';
import { bracketCandidateBetter, greedyAccepts, refineTargets } from '../cliff-plan/solver.js';
import { conversionsInPlan, convExempt, lineFell, runProjection } from '../projection/run-projection.js';
import { projectionYearsOf, historyOutcomeSteps, statsOf } from './history-rank.js';
import { US_OBJECTIVES, gainInTodaysDollars } from './objectives.js';
import { optimizePlanSteps } from './plan-search.js';

// The polish's limits: a pass that changes nothing ends it earlier.
export const DEEP_PASSES = 4;
export const DEEP_RUNS = 2500;
// The polish's moves, in try order: a stay-under in one year ('i') and in two neighbouring years ('p'), a conversion target in one year
// ('c') and in a run of years ('b'), and the withdrawal order, with whose money first ('o').
const MOVES = 'ipcbo';
// load-time: a frozen literal list; reads nothing.
const RUN_TARGETS = Object.freeze(['none', 'b10', 'b12', 'b22', 'b24', null]);
// load-time: a frozen literal list; reads nothing.
const CONV_RUNS = Object.freeze([2, 3, 5, 8]);
// load-time: a frozen literal list; reads nothing.
const ORDER_RUNS = Object.freeze([1, 3, 6]);
// How far (as a share) a history figure may fall below Optimize's plan's.
const HISTORY_SLACK = 0.001;

// The history check: `deep` survives at least as many start years as `opt`, and neither its median nor its worst-10% result is lower by
// more than 0.1%. Both are statsOf results over the same start years; with none the check cannot pass.
export function historyHolds(deep, opt) {
  const holds = (k) => deep[k] >= opt[k] - HISTORY_SLACK * Math.abs(opt[k]);
  return deep.n > 0 && deep.survived >= opt.survived && holds('median') && holds('worst10');
}

// The spending a run pays for over life, in today's dollars (the guardrails' cuts are in it; tax, healthcare and housing are not).
export function lifetimeSpending(inputs, sim) {
  const infl = pct(inputs.inflation);
  return sim.rows.reduce((s, r) => s + r.baseSpend / Math.pow(1 + infl, r.year), 0);
}

// How many start years of the market data hold the whole plan (0: the history check cannot run, so nor can the deeper search).
export function fullStartsOf(inputs) {
  return Math.max(0, HIST.length - projectionYearsOf(inputs));
}

export function deepSearch(ctx, opts) {
  return drainSteps(deepSearchSteps(ctx, opts));
}

// deepSearchSteps(ctx, { levers, moves, passes, budget }): Optimize's end-value search (optimizePlanSteps, its steps passed through),
// the polish of its winner, and the history check. After Optimize it yields { kind: 'optimized', result } once, then
// { kind: 'step', phase: 'polish', tried } after each trial and { kind: 'step', phase: 'history', done, of } after each start year.
// The return value is optimizePlan's result with `deep`: { runs, passes, budgetHit, outcome, history }, `outcome` 'better' (the polished
// plan is offered: `plan`, `mult`, `measure`, `gain`, `winner` 'search' and `report` null are its own), 'history' (found, but the history
// check refused it) or 'none', and `history` the two plans' stats when the check ran ({ deep, opt }), else null. Without a plan, under a market
// scenario or with no full run of start years it is Optimize's result: the check could not run. `moves`, `passes` and `budget` are for tests.
//
// A trial is one `apply` run of the current plan with one change, accepted by greedyAccepts. It is refused when a year does not follow what
// the plan names for it (a line target that fell back, an unmet stay-under) unless Optimize's plan names the same there and misses it
// too, and when the household spends less over life than under Optimize's plan (with guardrails a plan can win by triggering a spending
// cut; owner, 2026-12-24). A refused or beaten trial stays so for the rest of the polish (the current plan only gets better), so it is
// not run twice.
export function* deepSearchSteps(ctx, { levers, moves = MOVES, passes = DEEP_PASSES, budget = DEEP_RUNS } = {}) {
  const inputs = { ...ctx.inputs, storedPlan: null },
    result = yield* optimizePlanSteps(ctx, { objective: 'endValue', levers });
  yield { kind: 'optimized', result };
  const deep = { runs: 0, passes: 0, budgetHit: false, outcome: 'none', history: null },
    starts = fullStartsOf(inputs);
  if (result.plan === null || inputs.marketScenario || starts < 1) return { ...result, deep };

  const ctxOver = (planMode, plan) => newRunContext({ inputs, taxYear: ctx.taxYear, taxFactors: null, plan, planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test }),
    priceCtx = pricingContextFor(ctxOver('off', null)),
    runOn = (plan) => {
      const run = runSourceFor(ctxOver('apply', plan));
      return runProjection(run.ctx, { mode: run.mode, source: run.source, retireAgeA: inputs.retireAgeA, retireAgeB: inputs.retireAgeB });
    },
    measureOn = (plan) => {
      const sim = runOn(plan),
        value = US_OBJECTIVES.endValue.value(priceCtx, sim);
      return { plan, sim, rows: new Map(sim.rows.map((r) => [r.age, r])), depletedAge: sim.depletedAge, homeDrawAge: sim.homeDrawAge, score: value, value };
    };

  // The start: Optimize's plan. One made for another bracket setting runs at the setting, its targets unread; the same plan, named so.
  const from = inputs.rothConvBracket,
    p0 = result.plan,
    start = measureOn(p0.bracketFrom === from ? p0 : makePlan({ ...p0, bracket: from, bracketFrom: from, conv: null })),
    spend0 = lifetimeSpending(inputs, start.sim);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const met = (m, age) => m.rows.has(age) && m.rows.get(age).cliffChoice !== undefined;
  const unmetBefore = (age, intent) => same(start.plan.intents[age], intent) && !met(start, age);
  const fellBefore = (age, target) => start.plan.conv !== null && same(start.plan.conv[age], target) && lineFell({ [age]: target }, start.sim);
  const followed = (m) => {
    if (m.plan.conv !== null && lineFell(m.plan.conv, m.sim, fellBefore)) return false;
    for (const k of Object.keys(m.plan.intents)) if (!met(m, Number(k)) && !unmetBefore(Number(k), m.plan.intents[k])) return false;
    return true;
  };

  let cur = start,
    changed = true;
  const tried = new Set([JSON.stringify(start.plan)]);
  const attempt = function* (plan) {
    const key = JSON.stringify(plan);
    if (deep.budgetHit || tried.has(key)) return;
    if (deep.runs >= budget) {
      deep.budgetHit = true;
      return;
    }
    tried.add(key);
    deep.runs++;
    const m = measureOn(plan);
    if (greedyAccepts(m, cur) && followed(m) && !(lifetimeSpending(inputs, m.sim) < spend0)) {
      cur = m;
      changed = true;
    }
    yield { kind: 'step', phase: 'polish', tried: deep.runs };
  };

  // A copy of an age map with `value` at `ages` (null: removed); null when it is then empty.
  const mapWith = (map, ages, value) => {
    const out = { ...map };
    for (const a of ages) {
      if (value === null) delete out[a];
      else out[a] = value;
    }
    return Object.keys(out).length ? out : null;
  };
  const withUnder = (ages, line) => {
    const intents = mapWith(cur.plan.intents, ages, line === null ? null : { kind: 'under', line, ret: 'H' });
    return makePlan({ ...cur.plan, intents: intents || {}, family: intents ? 'all' : 'none' });
  };
  const withConv = (ages, target) => makePlan({ ...cur.plan, conv: mapWith(cur.plan.conv, ages, target) });
  const withOrder = (ages, value) => {
    const orders = mapWith(cur.plan.orders, ages, value);
    return makePlan({ ...cur.plan, orders, orderPhases: orderPhasesOf(ctx, orders) });
  };
  const at = (map, age) => (map !== null && map[age] !== undefined ? map[age] : null);

  const ages = [];
  for (let a = inputs.ageA; a <= inputs.ageA + projectionYearsOf(inputs); a++) ages.push(a);
  const convAges = conversionsInPlan(inputs) ? ages.filter((a) => a >= inputs.rothConvStartAge && a <= inputs.rothConvEndAge && !convExempt(ctx, a)) : [];
  // The lines a stay-under can name in a year: the ACA 400% line while someone can be on the marketplace, IRMAA tiers 1 and 2 from 63
  // (Medicare reads the income of two years before).
  const linesAt = (a) => {
    const b = inputs.singlePerson ? a : a - inputs.ageA + inputs.ageB,
      out = [];
    if (inputs.acaEnabled && Math.min(a, b) < 65) out.push('aca400');
    if (Math.max(a, b) >= 63) out.push('irmaa1', 'irmaa2');
    return out;
  };
  // Whether the current run's year can be drawn traditional-first (the engine reorders a year that sells stock and converts nothing), or
  // one partner's traditional money first (two returns, traditional money drawn beyond the required part, no conversion).
  const plain = (a) => cur.rows.has(a) && !(cur.rows.get(a).conversionAmount > 0);
  const orderable = (a) => plain(a) && (cur.rows.get(a).taxableWithdrawn > 0 || cur.rows.get(a).rothWithdrawn > 0 || cur.rows.get(a).drawOrder !== undefined);
  const splittable = (a) => plain(a) && cur.rows.get(a).magiA !== undefined && cur.rows.get(a).traditionalWithdrawn - cur.rows.get(a).rmd > 0;

  while (changed && deep.passes < passes && !deep.budgetHit) {
    changed = false;
    deep.passes++;
    if (moves.includes('i'))
      for (const a of ages) {
        if (cur.plan.intents[a]) yield* attempt(withUnder([a], null));
        for (const line of linesAt(a)) yield* attempt(withUnder([a], line));
      }
    if (moves.includes('p'))
      for (const a of ages) {
        const one = cur.plan.intents[a],
          two = cur.plan.intents[a + 1];
        if (one && two) yield* attempt(withUnder([a, a + 1], null));
        else if (!one && !two && ages.includes(a + 1) && linesAt(a).length) yield* attempt(withUnder([a, a + 1], linesAt(a)[0]));
      }
    if (moves.includes('c'))
      for (const a of convAges) {
        const conv = cur.plan.conv || {},
          lines = Object.values(conv).filter((t) => typeof t === 'object');
        for (const t of refineTargets(conv[a], cur.plan.bracket, lines)) yield* attempt(withConv([a], t));
      }
    if (moves.includes('b'))
      for (const n of CONV_RUNS) for (let i = 0; i + n <= convAges.length; i++) for (const t of RUN_TARGETS) yield* attempt(withConv(convAges.slice(i, i + n), t));
    if (moves.includes('o'))
      for (const n of ORDER_RUNS)
        for (let i = 0; i + n <= ages.length; i += n === 1 ? 1 : 2) {
          const run = ages.slice(i, i + n);
          if (run.some((a) => at(cur.plan.orders, a) === null && orderable(a))) yield* attempt(withOrder(run, 'traditional'));
          if (run.some((a) => at(cur.plan.orders, a) !== null)) yield* attempt(withOrder(run, null));
          if (n > 1) continue;
          for (const who of ['A', 'B', null])
            if (at(cur.plan.splits, run[0]) !== who && (who === null || splittable(run[0]))) yield* attempt(makePlan({ ...cur.plan, splits: mapWith(cur.plan.splits, run, who) }));
        }
  }

  // The orders and splits no year followed leave the plan together (a market path could follow what this run skipped); it is the same
  // plan only when the run is the same, else the polish is dropped.
  const keep = (map, field) => {
    if (map === null) return null;
    const out = {};
    for (const k of Object.keys(map)) if (cur.rows.has(Number(k)) && cur.rows.get(Number(k))[field] === map[k]) out[k] = map[k];
    return Object.keys(out).length ? out : null;
  };
  if (cur !== start) {
    const orders = keep(cur.plan.orders, 'drawOrder'),
      splits = keep(cur.plan.splits, 'drawSplit');
    if (!same(orders, cur.plan.orders) || !same(splits, cur.plan.splits)) {
      const m = measureOn(makePlan({ ...cur.plan, orders, orderPhases: orderPhasesOf(ctx, orders), splits }));
      deep.runs++;
      cur = same(m.sim.rows, cur.sim.rows) && m.score === cur.score ? m : start;
    }
  }
  if (cur === start || !bracketCandidateBetter(cur, start)) return { ...result, deep };

  let done = 0;
  const historyOf = function* (plan) {
    const gen = historyOutcomeSteps(ctx, inputs, plan);
    for (let x = gen.next(); ; x = gen.next()) {
      if (x.done) return statsOf(x.value.outcomes, x.value.survived, x.value.failedYears);
      yield { kind: 'step', phase: 'history', done: ++done, of: 2 * starts };
    }
  };
  deep.history = { opt: yield* historyOf(start.plan), deep: yield* historyOf(cur.plan) };
  if (!historyHolds(deep.history.deep, deep.history.opt)) return { ...result, deep: { ...deep, outcome: 'history' } };

  // The gain is against what runs today: the applied plan when it is in use, else the automatic plan.
  const today = result.current && result.current.inUse ? result.current.plan : result.base.plan;
  return {
    ...result,
    plan: cur.plan,
    mult: cur.plan.mult,
    measure: { depletedAge: cur.depletedAge, homeDrawAge: cur.homeDrawAge, score: cur.score, value: cur.value, cost: US_OBJECTIVES.lifetimeCost.value(priceCtx, cur.sim) },
    gain: gainInTodaysDollars(US_OBJECTIVES.endValue, priceCtx, cur.sim, runOn(today)),
    winner: 'search',
    report: null,
    deep: { ...deep, outcome: 'better' },
  };
}
