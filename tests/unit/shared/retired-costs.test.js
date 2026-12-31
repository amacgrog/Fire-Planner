// The retired year's costs (core/analysis/retired-costs.js): which year is read, and what is counted, today's dollars.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 26;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const BASE = {
  singlePerson: true, ageA: 50, retireAgeA: 52, lifeExpectancyA: 90, spending: 40050, healthcare: 0, medicalInflation: 0,
  inflation: 0, tenure: 'rent', rent: 1000, rentGrowth: 0, maintenance: 0, propertyTax: 0, homeInsurance: 0, ltcEnabled: false,
  bondYears: 0, loans: [], spendingTiers: [], extraExpenses: [], lumpExpenses: [], taxable: 3000000,
};
async function costs(patch, lists = {}) {
  const w = await world();
  const { DYN } = await w.load(`${w.country}/core/inputs/dyn.js`);
  const rows = Object.fromEntries(Object.entries(lists).map(([key, row]) => [key, [{ ...DYN[key].fresh(), ...row }]]));
  await w.setState({ ...BASE, ...patch, ...rows });
  const { retiredCosts } = await w.load('shared/core/analysis/retired-costs.js');
  const { state } = await w.load('shared/core/store.js');
  const sim = (await engine(w)).simulateRaw(state.retireAgeA, state.retireAgeB);
  return retiredCosts(state, sim.rows);
}

it('spending and rent in the first retired year', async () => {
  const r = await costs({});
  c.expect(r.row.year).toBe(2);
  c.expect(r.everyday).toBe(40050);
  c.expect(r.home).toBe(12000);
  c.expect(r.total).toBe(52050);
  c.expect(r.oneTime).toBe(false);
});
it("a later year's prices come back to today's dollars", async () => {
  const r = await costs({ inflation: 3, rentGrowth: 3 });
  c.expect(r.everyday).toBe(40050);
  c.expect(r.home).toBe(12000);
});
it('nothing on top of the spending: no line', async () => {
  c.expect(await costs({ rent: 0 })).toBe(null);
});
it('an extra expense and a one-time one', async () => {
  const r = await costs({}, { extraExpenses: { amount: 6000, startAge: 50, endAge: 80 }, lumpExpenses: { amount: 9000, age: 52 } });
  c.expect(r.other).toBe(6000);
  c.expect(r.total).toBe(58050);
  c.expect(r.oneTime).toBe(true);
});
it('retired already, part-way through the year: the first whole year', async () => {
  const whole = await costs({ retireAgeA: 50 });
  c.expect(whole.row.year).toBe(0);
  c.expect(whole.total).toBe(52050);
  const part = await costs({ retireAgeA: 50, planStartMonth: 7 });
  c.expect(part.row.year).toBe(1);
  c.expect(part.total).toBe(52050);
});
it('a part-year retirement age: the first year that is all retired', async () => {
  c.expect((await costs({ retireAgeA: 52.5 })).row.year).toBe(3);
});
it("a home bought that year: the year after, without the down payment", async () => {
  const r = await costs({ tenure: 'rentThenBuy', buyAge: 52, homeValue: 300000, homeGrowth: 0, buyCash: true, maintenance: 5000 });
  c.expect(r.row.year).toBe(3);
  c.expect(r.home).toBe(5000);
});
it('a couple: the later retirement, and none once a partner has died', async () => {
  const couple = { singlePerson: false, ageB: 48, retireAgeB: 53, lifeExpectancyB: 90 };
  const both = await costs(couple);
  c.expect(both.row.year).toBe(5);
  c.expect(both.total).toBe(52050);
  const dies = (age) => costs({ ...couple, survivorEnabled: true, survivorPartner: 'B', survivorDeathAge: age });
  c.expect((await dies(60)).row.year).toBe(5);
  c.expect(await dies(53)).toBe(null);
  c.expect(await dies(50)).toBe(null);
});
it('the parts add up to the year, less its one-time costs', async () => {
  const r = await costs({}, { loans: { balance: 24000, rate: 0, term: 10 }, extraExpenses: { amount: 1200, startAge: 50, endAge: 80 } });
  c.expect(r.loans > 0).toBe(true);
  c.expect(Math.abs(r.total - (r.row.expenses - r.row.lumpExpense)) <= 150).toBe(true);
  c.expect(r.total).toBe(r.everyday + r.home + r.health + r.loans + r.other);
});
