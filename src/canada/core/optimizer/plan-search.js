// The Canada plan search: a yearly draw order, income line and RRSP meltdown that leave the most after-tax estate, or do best in market history

import { afterTaxEstate } from '../analysis/estate.js';
import { lockedTotal } from '../accounts/locked-in.js';
import { rrspTotal } from '../accounts/partner-accounts.js';
import { balanceValueOf } from '../../../shared/core/format/display-value.js';
import { pricingContextFor } from '../../../shared/core/projection/run-source.js';
import { simulateWith } from '../../../shared/core/projection/runs.js';
import { deterministicOk, historyBetter, historyFloorOk, historyOutcomeSteps, projectionYearsOf, statsOf } from '../../../shared/core/analysis/history-rank.js';
import { lifetimeSpending } from '../../../shared/core/analysis/spend-floor.js';

  // Every run goes through `contextFor` (the caller's), which gives the context of a variant of the inputs; a plan is one more input
  // (inputs.drawPlan). The searches yield after every run, so the card can work in slices: { kind: 'step', phase, tried }.
  export const PLAN_RUNS = { quick: 2500, deep: 6000 };
  const late = (x) => (x === null || x === undefined ? Infinity : x);

  // One run of the inputs and what it is ranked on (the start-age search too, claim-search.js).
  export function measureInputs(contextFor, inputs) {
    const ctx = contextFor(inputs),
      sim = simulateWith(ctx);
    return { sim, depletedAge: sim.depletedAge || null, homeDrawAge: sim.homeDrawAge ?? null, spend: lifetimeSpending(inputs, sim), value: afterTaxEstate(pricingContextFor(ctx), sim) };
  }
  // One plan's run. `years` null: the settings alone.
  const measure = (contextFor, inputs, years) => ({ years, ...measureInputs(contextFor, { ...inputs, drawPlan: years === null ? null : { years } }) });
  // Whether `a` ranks above `b`: the money lasts longer, the home is drawn on later, then the guardrails rule (spend-floor.js): a plan that
  // spends less over life than `floor` (today's plan; null: no rule) ranks below every plan that does not. Then more after-tax estate and,
  // at the same estate, more spending. A dollar is a tie. Without guardrails every plan spends the same.
  export function planBeats(a, b, floor = null) {
    if (late(a.depletedAge) !== late(b.depletedAge)) return late(a.depletedAge) > late(b.depletedAge);
    if (late(a.homeDrawAge) !== late(b.homeDrawAge)) return late(a.homeDrawAge) > late(b.homeDrawAge);
    if (floor !== null) {
      const underA = a.spend < floor - 1;
      if (underA !== b.spend < floor - 1) return !underA;
    }
    if (Math.abs(a.value - b.value) > 1) return a.value > b.value;
    return a.spend > b.spend + 1;
  }
  // The gain of one run over another, in the last year's today's dollars.
  export function planGain(inputs, a, b) {
    return balanceValueOf('real', inputs.inflation, a.value - b.value, a.sim.rows[a.sim.rows.length - 1]);
  }

  // The choices a year can take. 'zero' reads the same in both orders. The 26% line only matters to a large RRSP.
  function choicesFor(inputs) {
    const lines = ['basic', 'age', 'b14', 'oas', 'b20'];
    if (rrspTotal(inputs) + lockedTotal(inputs) > 1000000) lines.push('b26');
    const draws = [{ order: 'taxable', line: 'zero' }];
    // (smooth withdrawals split by balance: no order to try)
    for (const order of inputs.smoothWithdrawals ? ['taxable'] : ['taxable', 'rrsp']) for (const line of ['none', ...lines]) draws.push({ order, line });
    return { draws, melts: ['none', ...lines].map((melt) => ({ melt })) };
  }
  // Partner A's ages the plan can name: from the year the first partner retires to the end.
  function planAges(inputs) {
    const first = inputs.singlePerson ? inputs.retireAgeA : Math.min(inputs.retireAgeA, inputs.ageA + inputs.retireAgeB - inputs.ageB),
      out = [];
    for (let a = Math.max(inputs.ageA, Math.floor(first)); a <= inputs.ageA + projectionYearsOf(inputs); a++) out.push(a);
    return out;
  }
  const withYears = (years, ages, patch) => {
    const out = { ...years };
    // (one key order, so equal choices read as equal)
    for (const a of ages) {
      const y = { ...out[a], ...patch };
      out[a] = {};
      for (const k of ['order', 'line', 'melt']) if (y[k] !== undefined) out[a][k] = y[k];
    }
    return out;
  };

  // searchPlanSteps(inputs, contextFor, { deep, budget }): the after-tax estate search. First one choice for every year (the draws, then
  // the meltdown up to 71 or for good, then the draws again); then runs of years, the longest first, each choice tried in turn and kept when it
  // beats the plan so far. `deep` goes down to single years and repeats until nothing helps, then checks the plan against market history.
  // Returns { status, winner: 'settings' | 'current' | 'search', years, base, now, best, gain, runs, budgetHit, deep }.
  export function* searchPlanSteps(inputs, contextFor, { deep = false, budget = deep ? PLAN_RUNS.deep : PLAN_RUNS.quick } = {}) {
    const ages = planAges(inputs),
      { draws, melts } = choicesFor(inputs),
      base = measure(contextFor, inputs, null),
      now = inputs.drawPlan ? measure(contextFor, inputs, inputs.drawPlan.years) : base;
    const floor = now.spend;
    let cur = planBeats(now, base, floor) ? now : base,
      runs = 2,
      budgetHit = false,
      changed = true;
    const tried = new Set();
    const attempt = function* (from, patch) {
      const years = withYears(cur.years || {}, from, patch),
        key = JSON.stringify(years);
      if (budgetHit || tried.has(key)) return;
      if (runs >= budget) {
        budgetHit = true;
        return;
      }
      tried.add(key);
      runs++;
      const m = measure(contextFor, inputs, years);
      if (planBeats(m, cur, floor)) {
        cur = m;
        changed = true;
      }
      yield { kind: 'step', phase: 'plan', tried: runs };
    };
    const early = ages.filter((a) => a < 71);
    for (let i = 0; i < 3 && changed; i++) {
      changed = false;
      for (const d of draws) yield* attempt(ages, d);
      for (const m of melts) {
        yield* attempt(ages, m);
        if (early.length > 0 && early.length < ages.length) yield* attempt(early, m);
      }
    }
    const lengths = deep ? [10, 5, 3, 2, 1] : [10, 5, 3],
      passes = deep ? 6 : 2;
    changed = true;
    for (let p = 0; p < passes && changed && !budgetHit; p++) {
      changed = false;
      for (const n of lengths) {
        for (let i = 0; i < ages.length; i += Math.ceil(n / 2)) {
          const run = ages.slice(i, i + n);
          for (const m of melts) yield* attempt(run, m);
          for (const d of draws) yield* attempt(run, d);
        }
      }
    }
    if (cur !== base && cur !== now) {
      const plain = yield* simplerSteps(inputs, contextFor, cur, now, runs, deep ? 0.002 : 0.01);
      cur = plain.m;
      runs = plain.runs;
    }
    const out = { status: 'ok', winner: cur === base ? 'settings' : cur === now ? 'current' : 'search', years: cur.years, base, now, best: cur, gain: planGain(inputs, cur, now), runs, budgetHit, deep: null };
    if (!deep || out.winner !== 'search') return out;
    const stats = { now: yield* historyStatsSteps(inputs, contextFor, now.years, runs), best: yield* historyStatsSteps(inputs, contextFor, cur.years, runs) };
    // The median and the worst 10% may be a little lower (0.1%), never the number of start years that last.
    const holds = (k) => stats.best[k] >= stats.now[k] - 0.001 * Math.abs(stats.now[k]);
    return { ...out, deep: { stats, holds: stats.now.n === 0 || (stats.best.survived >= stats.now.survived && holds('median') && holds('worst10')) } };
  }

  // The found plan with fewer changes from year to year: a stretch of years that does one thing takes its neighbour's choices instead
  // when the money lasts as long, no less is spent than today (than the found plan, when spending is what it gained) and the plan gives up
  // at most `give` of the estate it gained over today's.
  function* simplerSteps(inputs, contextFor, found, now, before, give) {
    const floor = found.value - give * Math.max(0, found.value - now.value),
      leastSpend = found.value > now.value + 1 ? Math.min(found.spend, now.spend) : found.spend;
    let m = found,
      runs = before;
    for (let changed = true; changed; ) {
      changed = false;
      const ages = Object.keys(m.years).map(Number),
        stretches = [];
      for (const a of ages) {
        const last = stretches[stretches.length - 1];
        if (last && JSON.stringify(m.years[last[0]]) === JSON.stringify(m.years[a])) last.push(a);
        else stretches.push([a]);
      }
      for (let i = 0; i < stretches.length && !changed; i++) {
        for (const j of [i - 1, i + 1]) {
          if (j < 0 || j >= stretches.length) continue;
          const years = { ...m.years };
          for (const a of stretches[i]) years[a] = years[stretches[j][0]];
          const x = measure(contextFor, inputs, years);
          runs++;
          yield { kind: 'step', phase: 'simplify', tried: runs };
          if (late(x.depletedAge) >= late(found.depletedAge) && late(x.homeDrawAge) >= late(found.homeDrawAge) && x.spend >= leastSpend - 1 && x.value >= floor) {
            m = x;
            changed = true;
            break;
          }
        }
      }
    }
    return { m, runs };
  }

  // One plan on every historical start year, as the stats the rankings read.
  function* historyStatsSteps(inputs, contextFor, years, tried) {
    const own = { ...inputs, drawPlan: years === null ? null : { years } },
      gen = historyOutcomeSteps(contextFor(own), own, null);
    for (let x = gen.next(); ; x = gen.next()) {
      if (x.done) return statsOf(x.value.outcomes, x.value.survived, x.value.failedYears);
      yield { kind: 'step', phase: 'history', tried };
    }
  }

  // load-time: a frozen literal list; reads nothing.
  // The reserve shapes a history goal tries: years of expenses in bonds, and the years over which they move to stocks (0: for life).
  const RESERVE_SHAPES = Object.freeze([[0, 0], [3, 0], [5, 0], [8, 0], [3, 5], [5, 5], [5, 10], [8, 10]]);

  // historySearchSteps(inputs, contextFor, { ranking }): the two market-history goals. Every choice of draw order and line for the whole
  // retirement, with and without the settings' meltdown, and the quick estate search's plan are run over every historical start year; then
  // the reserve shapes on the best of them. A change of settings must be materially better (history-rank.js), and no winner runs
  // out, or draws on the home, earlier than today's plan on the household's own assumptions.
  // Returns { status: 'ok' | 'noHistory' | 'scenario', winner, years, settings, changed, stats: { now, best }, ... }.
  export function* historySearchSteps(inputs, contextFor, { ranking }) {
    if (inputs.marketScenario) return { status: 'scenario' };
    const quick = yield* searchPlanSteps(inputs, contextFor, { budget: 400 }),
      nowYears = inputs.drawPlan ? inputs.drawPlan.years : null,
      nowStats = yield* historyStatsSteps(inputs, contextFor, nowYears, 1);
    if (nowStats.n === 0) return { status: 'noHistory' };
    let tried = 1,
      best = { years: nowYears, settings: {}, stats: nowStats, m: quick.now };
    const attempt = function* (years, settings) {
      const own = { ...inputs, ...settings },
        m = measure(contextFor, own, years);
      tried++;
      if (!deterministicOk(m, quick.now) || m.spend < quick.now.spend - 1) return;
      const stats = yield* historyStatsSteps(own, contextFor, years, tried);
      if (!historyFloorOk(ranking, stats, nowStats)) return;
      if (historyBetter(ranking, stats, best.stats, Object.keys(settings).length > 0)) best = { years, settings, stats, m };
    };
    const ages = planAges(inputs),
      { draws } = choicesFor(inputs);
    if (nowYears !== null) yield* attempt(null, {});
    if (quick.winner === 'search') yield* attempt(quick.years, {});
    for (const d of draws) {
      yield* attempt(withYears({}, ages, d), {});
      if (inputs.meltdownEnabled) yield* attempt(withYears({}, ages, { ...d, melt: 'none' }), {});
    }
    if (inputs.bondStart !== 'held') {
      const years = best.years;
      for (const [bondYears, bondGlideYears] of RESERVE_SHAPES)
        if (bondYears !== inputs.bondYears || bondGlideYears !== inputs.bondGlideYears) yield* attempt(years, { bondYears, bondGlideYears });
    }
    const changed = Object.keys(best.settings).filter((k) => best.settings[k] !== inputs[k]),
      same = best.years === nowYears && changed.length === 0;
    return { status: 'ok', ranking, winner: same ? (nowYears ? 'current' : 'settings') : best.years === null ? 'settings' : 'search', isNow: same, years: best.years, settings: best.settings, changed, stats: { now: nowStats, best: best.stats }, best: best.m, now: quick.now, gain: planGain(inputs, best.m, quick.now), tried };
  }
