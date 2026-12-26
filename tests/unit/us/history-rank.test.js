// History rank (optimizer plan quality, Part 3, Task 4): per-start-year outcomes, stats and the two rankings.
// Every expected figure is hand-computed; the parity case compares two runs in one process.
import { it, afterAll, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 94;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const load = async () => (await world()).load('shared/core/analysis/history-rank.js');
const st = (survived, worst10, median, failedYears = 0) => ({ survived, n: 20, failedYears, worst10, median });

it('statsOf: a failed-path share above 10% zeroes the worst-10% figure', async () => {
  const { statsOf } = await load();
  const r = statsOf([0, 0, 5, 1, 9, 3, 7, 2, 8, 6], 8);
  c.expect(r.n).toBe(10);
  c.expect(r.survived).toBe(8);
  c.expect(r.worst10).toBe(0);
  c.expect(r.median).toBe(5);
});

it('statsOf: all survive, the 10% and 50% ranks of a sorted list', async () => {
  const { statsOf } = await load();
  const r = statsOf([15, 11, 19, 10, 14, 12, 18, 13, 17, 16], 10);
  c.expect(r.worst10).toBe(11);
  c.expect(r.median).toBe(15);
});

it('statsOf: one path, the empty list, and the input is not sorted in place', async () => {
  const { statsOf } = await load();
  c.expect(statsOf([42], 1)).toStrictEqual({ survived: 1, n: 1, failedYears: 0, worst10: 42, median: 42 });
  c.expect(statsOf([], 0)).toStrictEqual({ survived: 0, n: 0, failedYears: 0, worst10: 0, median: 0 });
  c.expect(statsOf([0, 5], 1, 7).failedYears).toBe(7);
  const a = [3, 1, 2];
  statsOf(a, 3);
  c.expect(a).toStrictEqual([3, 1, 2]);
});

it('outcomeOf: a depleted path is 0 and a negative end value is 0 (D26)', async () => {
  const { outcomeOf } = await load();
  c.expect(outcomeOf(500, false)).toBe(500);
  c.expect(outcomeOf(-500, false)).toBe(0);
  c.expect(outcomeOf(500, 80)).toBe(0);
  c.expect(Object.is(outcomeOf(-500, false), 0)).toBe(true);
});

it('historyBetter, material, histWorst: the 3% tolerance and the $1,000 floor', async () => {
  const { historyBetter } = await load();
  const inc = st(10, 100000, 50);
  c.expect(historyBetter('histWorst', st(10, 102999, 50), inc, true)).toBe(false);
  c.expect(historyBetter('histWorst', st(10, 103000, 50), inc, true)).toBe(true);
  const low = st(10, 10000, 50);
  c.expect(historyBetter('histWorst', st(10, 10999, 50), low, true)).toBe(false);
  c.expect(historyBetter('histWorst', st(10, 11000, 50), low, true)).toBe(true);
  // within tolerance on worst10, the next key (survived) decides
  c.expect(historyBetter('histWorst', st(11, 102000, 50), inc, true)).toBe(true);
  c.expect(historyBetter('histWorst', st(9, 102000, 50), inc, true)).toBe(false);
  // then median
  c.expect(historyBetter('histWorst', st(10, 100000, 52), inc, true)).toBe(true);
  c.expect(historyBetter('histWorst', st(10, 100000, 51), inc, true)).toBe(false);
  c.expect(historyBetter('histWorst', st(10, 100000, 50), inc, true)).toBe(false);
});

it('historyBetter, material, histSurvive: survived first, then worst10 by 3%', async () => {
  const { historyBetter } = await load();
  const inc = st(10, 100000, 50);
  c.expect(historyBetter('histSurvive', st(11, 1, 1), inc, true)).toBe(true);
  c.expect(historyBetter('histSurvive', st(9, 900000, 900), inc, true)).toBe(false);
  c.expect(historyBetter('histSurvive', st(10, 103000, 50), inc, true)).toBe(true);
  c.expect(historyBetter('histSurvive', st(10, 102999, 50), inc, true)).toBe(false);
  c.expect(historyBetter('histSurvive', st(10, 100000, 54), inc, true)).toBe(true);
  c.expect(historyBetter('histSurvive', st(10, 100000, 51), inc, true)).toBe(false);
});

it('historyBetter, fine tolerance: more than 0.1% of the incumbent', async () => {
  const { historyBetter } = await load();
  const inc = st(10, 1000000, 50);
  c.expect(historyBetter('histWorst', st(10, 1001000, 50), inc, false)).toBe(false);
  c.expect(historyBetter('histWorst', st(10, 1001001, 50), inc, false)).toBe(true);
  // the median's floor is $1: a rise of exactly 1 is not "more than"
  c.expect(historyBetter('histSurvive', st(10, 1000000, 51), inc, false)).toBe(false);
  c.expect(historyBetter('histSurvive', st(10, 1000000, 52), inc, false)).toBe(true);
});

it('historyBetter: loss boundaries fall through or end the comparison (D10)', async () => {
  const { historyBetter } = await load();
  const inc = st(10, 100000, 50);
  // material: inc - c = 3,000 = the tolerance is a loss, even with one more survivor
  c.expect(historyBetter('histWorst', st(11, 97000, 50), inc, true)).toBe(false);
  c.expect(historyBetter('histWorst', st(11, 97001, 50), inc, true)).toBe(true);
  // fine: inc - c = 1,000 = the tolerance falls through; 1,001 is a loss
  const fine = st(10, 1000000, 50);
  c.expect(historyBetter('histWorst', st(11, 999000, 50), fine, false)).toBe(true);
  c.expect(historyBetter('histWorst', st(11, 998999, 50), fine, false)).toBe(false);
});

it('historyBetter, histSurvive, material: failed years after survived, by max(1, 3%) of the incumbent', async () => {
  const { historyBetter } = await load();
  const inc = st(15, 1000, 50, 40);
  c.expect(historyBetter('histSurvive', st(15, 1000, 50, 38), inc, true)).toBe(true);
  c.expect(historyBetter('histSurvive', st(15, 1000, 50, 39), inc, true)).toBe(false);
  c.expect(historyBetter('histSurvive', st(15, 2000, 50, 39), inc, true)).toBe(true);
  c.expect(historyBetter('histSurvive', st(15, 5000, 50, 42), inc, true)).toBe(false);
  const few = st(15, 1000, 50, 10);
  c.expect(historyBetter('histSurvive', st(15, 1000, 50, 9), few, true)).toBe(true);
  c.expect(historyBetter('histSurvive', st(15, 1000, 50, 11), few, true)).toBe(false);
});

it('historyBetter, histSurvive, fine: any difference in failed years decides', async () => {
  const { historyBetter } = await load();
  const inc = st(15, 1000, 50, 40);
  c.expect(historyBetter('histSurvive', st(15, 1000, 50, 39), inc, false)).toBe(true);
  c.expect(historyBetter('histSurvive', st(15, 9000, 50, 41), inc, false)).toBe(false);
  c.expect(historyBetter('histSurvive', st(15, 5000, 50, 40), inc, false)).toBe(true);
  c.expect(historyBetter('histSurvive', st(15, 1000, 50, 40), inc, false)).toBe(false);
});

it('historyBetter, histWorst: failed years after worst10 and survived', async () => {
  const { historyBetter } = await load();
  const inc = st(15, 0, 0, 40);
  c.expect(historyBetter('histWorst', st(15, 0, 0, 30), inc, true)).toBe(true);
  c.expect(historyBetter('histWorst', st(16, 0, 0, 50), inc, true)).toBe(true);
  c.expect(historyBetter('histWorst', st(14, 0, 0, 5), inc, true)).toBe(false);
  const rich = st(15, 100000, 0, 40);
  c.expect(historyBetter('histWorst', st(15, 103000, 0, 60), rich, true)).toBe(true);
});

it('historyBetter: failed years both 0 fall through to worst10 and median (the old behaviour)', async () => {
  const { historyBetter } = await load();
  const inc = st(20, 100000, 50);
  c.expect(historyBetter('histSurvive', st(20, 103000, 50), inc, true)).toBe(true);
  c.expect(historyBetter('histSurvive', st(20, 100000, 50), inc, true)).toBe(false);
});

it('historyFloorOk: never worse than candidate 0 on the first key', async () => {
  const { historyFloorOk } = await load();
  const c0 = st(10, 100000, 50);
  c.expect(historyFloorOk('histWorst', st(10, 99999, 50), c0)).toBe(false);
  c.expect(historyFloorOk('histWorst', st(0, 100000, 0), c0)).toBe(true);
  c.expect(historyFloorOk('histSurvive', st(9, 900000, 50), c0)).toBe(false);
  c.expect(historyFloorOk('histSurvive', st(10, 0, 0), c0)).toBe(true);
});

it('deterministicOk: a null age is the latest', async () => {
  const { deterministicOk } = await load();
  c.expect(deterministicOk({ depletedAge: null, homeDrawAge: null }, { depletedAge: 85, homeDrawAge: 80 })).toBe(true);
  c.expect(deterministicOk({ depletedAge: 85, homeDrawAge: null }, { depletedAge: null, homeDrawAge: null })).toBe(false);
  c.expect(deterministicOk({ depletedAge: 85, homeDrawAge: 80 }, { depletedAge: 85, homeDrawAge: 80 })).toBe(true);
  c.expect(deterministicOk({ depletedAge: 85, homeDrawAge: 79 }, { depletedAge: 85, homeDrawAge: 80 })).toBe(false);
  c.expect(deterministicOk({ depletedAge: 86, homeDrawAge: null }, { depletedAge: 85, homeDrawAge: 80 })).toBe(true);
});

it('HISTORY_RANKINGS lists the two rankings', async () => {
  const { HISTORY_RANKINGS } = await load();
  c.expect(HISTORY_RANKINGS).toStrictEqual(['histSurvive', 'histWorst']);
  c.expect(Object.isFrozen(HISTORY_RANKINGS)).toBe(true);
});

// Runs the generator to its end; returns the steps and the result.
function drain(gen) {
  const steps = [];
  let r = gen.next();
  while (!r.done) {
    steps.push(r.value);
    r = gen.next();
  }
  return { steps, result: r.value };
}

it('historyOutcomeSteps: survived / n equals the historical view success rate, one step a start year', async () => {
  const w = await world();
  const { historyOutcomeSteps } = await w.load('shared/core/analysis/history-rank.js');
  const { storeContext } = await w.load('us/core/projection/store-context.js');
  const { runHistoricalCyclesWith } = await w.load('shared/core/projection/simulate.js');
  const { newRunContext } = await w.load('shared/core/projection/run-context.js');
  const { simulateHistoricalWith } = await w.load('shared/core/projection/runs.js');
  const { afterTaxEndValueUS } = await w.load('us/core/cliff-plan/solver.js');
  const { HIST } = await w.load('shared/core/projection/historical-data.js');
  await w.setState({ spending: 70000 });
  const sc = storeContext();
  const { steps, result } = drain(historyOutcomeSteps(sc, sc.inputs, sc.plan));
  const ref = runHistoricalCyclesWith(sc);
  c.expect(steps.every((x) => x.kind === 'step' && Object.keys(x).length === 1)).toBe(true);
  c.expect(steps.length).toBe(ref.cycles.length);
  c.expect(result.n).toBe(ref.cycles.length);
  c.expect(result.outcomes.length).toBe(result.n);
  c.expect(result.survived / result.n).toBe(ref.successRate);
  c.expect(result.outcomes.every((x) => x >= 0)).toBe(true);
  // The default household spending 70,000 has depleted cycles (at its own 60,000 it has none since V285), so this sum is not trivially 0.
  c.expect(result.survived < result.n).toBe(true);
  const failedOf = (cycles) =>
    cycles.reduce((t, cy) => (cy.depletedAge ? t + cy.rows.length - cy.rows.findIndex((r) => r.age === cy.depletedAge) : t), 0);
  c.expect(result.failedYears).toBe(failedOf(ref.cycles));
  // One surviving start year rebuilt by hand, under the store's plan and (when that is null) under a plan of the cliff-guard
  // household, so both the 'off' and the 'apply' branch run.
  const check = (ctx, inputs, plan) => {
    const { result: r } = drain(historyOutcomeSteps(ctx, inputs, plan));
    const i = r.outcomes.findIndex((x) => x > 0);
    c.expect(i >= 0).toBe(true);
    const pathCtx = newRunContext({
      inputs, taxYear: ctx.taxYear, taxFactors: [], plan, planMode: plan ? 'apply' : 'off', overrides: ctx.overrides, stats: ctx.stats, test: ctx.test,
    });
    const sim = simulateHistoricalWith(pathCtx, (y) => HIST[i + y]);
    c.expect(!sim.depletedAge).toBe(true);
    c.expect(r.outcomes[i]).toBe(Math.max(0, afterTaxEndValueUS(pathCtx, sim) / sim.rows.at(-1).endFactor));
  };
  check(sc, sc.inputs, sc.plan);
  let plan = sc.plan;
  if (plan === null) {
    await w.setState({ cliffGuardEnabled: true });
    plan = storeContext({ withPlan: true }).plan;
  }
  c.expect(plan === null).toBe(false);
  const sc2 = storeContext({ withPlan: true });
  check(sc2, sc2.inputs, plan);
});

// A renter drawing about 7% with rent and healthcare: many start years deplete at the default 2 reserve years, so failedYears is
// not trivially 0.
it('historyOutcomeSteps: failedYears sums the years from each depleted cycle first short year to the end', async () => {
  const w = await world();
  const { historyOutcomeSteps } = await w.load('shared/core/analysis/history-rank.js');
  const { storeContext } = await w.load('us/core/projection/store-context.js');
  const { runHistoricalCyclesWith } = await w.load('shared/core/projection/simulate.js');
  await w.setState({
    tenure: 'rent', singlePerson: true, children: [], ageA: 65, retireAgeA: 65, lifeExpectancyA: 95, ssMonthlyA: 0, acaEnabled: false, stateTax: 'tx',
    withdrawalTiming: 'end', spending: 60000, cash: 50000, cashReserve: 30000, taxable: 400000, trad401kA: 800000, tradIraA: 0, rothIraA: 0,
    roth401kA: 0, rothIraBasisA: 0, rothConvEnabled: false, cliffGuardEnabled: false,
  });
  const sc = storeContext();
  const { result } = drain(historyOutcomeSteps(sc, sc.inputs, sc.plan));
  const ref = runHistoricalCyclesWith(sc);
  c.expect(result.survived < result.n).toBe(true);
  const dep = ref.cycles.filter((cy) => cy.depletedAge);
  const sum = dep.reduce((t, cy) => t + cy.rows.length - cy.rows.findIndex((r) => r.age === cy.depletedAge), 0);
  c.expect(result.failedYears).toBe(sum);
  c.expect(result.failedYears > 0).toBe(true);
  // Rows run from 65 to 95 (31 rows) and A's age is the row age: a cycle first short at age a contributes 96 - a.
  if (dep.length > 0) {
    c.expect(dep[0].rows.length).toBe(31);
    c.expect(dep[0].rows.length - dep[0].rows.findIndex((r) => r.age === dep[0].depletedAge)).toBe(96 - dep[0].depletedAge);
  }
});

// historyDecidingKey: the key that decided and the candidate's side of it (hand-built stats; st(survived, worst10, median, failedYears)).
it('historyDecidingKey: which key decides, in both rankings, material and fine', async () => {
  const { historyDecidingKey: d, historyBetter } = await load();
  // histSurvive below 90% surviving (worst10 0 for both), equal survived; failedYears 101 vs 100 is within the margin (3), median higher
  c.expect(d('histSurvive', st(10, 0, 600000, 101), st(10, 0, 500000, 100), true)).toStrictEqual({ key: 'median', win: true });
  // histSurvive at 90% or more surviving, worst10 materially higher (1,000,000 vs 900,000), failedYears within the margin
  c.expect(d('histSurvive', st(19, 1000000, 500000, 101), st(19, 900000, 500000, 100), true)).toStrictEqual({ key: 'worst10', win: true });
  // histWorst, worst10 and survived tie, failedYears within the margin (51 vs 50, margin 2), median higher
  c.expect(d('histWorst', st(19, 900000, 600000, 51), st(19, 900000, 500000, 50), true)).toStrictEqual({ key: 'median', win: true });
  // failedYears decides: 40 vs 50 (margin 2) under histSurvive with equal survived, a lower median does not matter
  c.expect(d('histSurvive', st(19, 800000, 400000, 40), st(19, 900000, 500000, 50), true)).toStrictEqual({ key: 'failedYears', win: true });
  // failedYears decides against the candidate: 60 vs 50
  c.expect(d('histSurvive', st(19, 1000000, 600000, 60), st(19, 900000, 500000, 50), true)).toStrictEqual({ key: 'failedYears', win: false });
  // survived decides
  c.expect(d('histSurvive', st(18, 900000, 500000, 0), st(19, 900000, 500000, 0), true)).toStrictEqual({ key: 'survived', win: false });
  // histWorst: worst10 comes first, a lower one loses
  c.expect(d('histWorst', st(19, 800000, 900000, 0), st(19, 900000, 500000, 0), true)).toStrictEqual({ key: 'worst10', win: false });
  // all equal: null; and historyBetter agrees (no win)
  c.expect(d('histSurvive', st(19, 900000, 500000, 50), st(19, 900000, 500000, 50), true)).toBe(null);
  c.expect(historyBetter('histWorst', st(19, 900000, 500000, 50), st(19, 900000, 500000, 50), false)).toBe(false);
  // fine (material false): a one-year difference in failedYears decides at once, where the material rule would pass it
  c.expect(d('histSurvive', st(19, 900000, 500000, 99), st(19, 900000, 500000, 100), false)).toStrictEqual({ key: 'failedYears', win: true });
});
