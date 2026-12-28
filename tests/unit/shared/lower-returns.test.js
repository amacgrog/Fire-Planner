// lowerReturnSteps: the success rates of the Historical and Monte Carlo views with every year's stock return some points lower.
import { expect, it } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const PLAN = { singlePerson: true, ageA: 65, retireAgeA: 65, lifeExpectancyA: 90, spending: 75000, taxable: 900000, tenure: 'rent', rent: 0 };
const finish = (steps) => {
  let r = steps.next(), n = 0;
  for (; !r.done; n++) r = steps.next();
  return { rates: r.value, n };
};
async function setup(patch = {}) {
  const w = await world();
  await w.setState({ ...PLAN, ...patch });
  const sim = await w.load('shared/core/projection/simulate.js');
  const { HIST } = await w.load('shared/core/projection/historical-data.js');
  const e = await engine(w);
  const ctx = await w.ctx({ withPlan: true });
  return { w, sim, HIST, e, ctx };
}

it('with nothing taken off, both rates are the views\' own (the same starting years and the same random paths)', async () => {
  const { sim, ctx } = await setup();
  expect(finish(sim.lowerReturnSteps(ctx, null, [0])).rates).toStrictEqual([sim.runHistoricalCyclesWith(ctx).successRate]);
  expect(finish(sim.lowerReturnSteps(ctx, 40, [0])).rates).toStrictEqual([sim.monteCarloSummaryWith(ctx, 40).successRate]);
});

it('past starting years: each cut equals a run on the record with that many points off the stock return only', async () => {
  const { sim, HIST, e, ctx } = await setup();
  const { rates, n } = finish(sim.lowerReturnSteps(ctx));
  expect(n).toBe(98 - 25);
  const byHand = [1, 2, 3].map((cut) => {
    let ok = 0;
    for (let i = 0; i < n; i++)
      if (!e.simulateHistoricalRaw((y) => { const r = [...HIST[i + y]]; r[1] -= cut; return r; }).depletedAge) ok++;
    return ok / n;
  });
  expect(rates).toStrictEqual(byHand);
  expect(new Set(rates).size).toBeGreaterThan(1);
});

it('the rates never rise as the return falls, and the record is not written to', async () => {
  const { sim, HIST, ctx } = await setup();
  const before = JSON.stringify(HIST);
  const all = finish(sim.lowerReturnSteps(ctx, 60, [0, 1, 2, 3])).rates;
  for (let i = 1; i < all.length; i++) expect(all[i]).toBeLessThanOrEqual(all[i - 1]);
  expect(all[3]).toBeLessThan(all[0]);
  expect(JSON.stringify(HIST)).toBe(before);
});

it('a plan longer than the record has no rates from past starting years', async () => {
  const { sim, ctx } = await setup({ ageA: 5, lifeExpectancyA: 110 });
  expect(sim.runHistoricalCyclesWith(ctx).successRate).toBe(null);
  expect(finish(sim.lowerReturnSteps(ctx)).rates).toBe(null);
});
