// The main home's value follows each run's own inflation: the homeGrowth input is nominal growth at the plan's inflation, so a
// historical row, a Monte Carlo path or a market-scenario spell with another inflation moves the home by the same real growth, and a
// future purchase is priced at the path's price level. The standard run is unchanged.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 35;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const g = 3 / 100, p = 2.5 / 100;
const r10 = (1 + g) * (1 + 0.1) / (1 + p) - 1;
const HOUSE = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, taxable: 5000000, spending: 40000, tenure: 'own',
  homeValue: 500000, mortgage: 0, mortgagePrincipal: 0, homeGrowth: 3, inflation: 2.5, maintenance: 0, propertyTax: 0, homeInsurance: 0,
};
const BUY = { ...HOUSE, tenure: 'rentThenBuy', buyAge: 65, buyCash: true, homeValue: 400000 };
const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 62, years: 2, inflation: 10, bondReturn: 3, stockReturn: null } };

async function run(patch, rowFn) {
  const w = await world();
  await w.setState(patch);
  const e = await engine(w);
  return rowFn ? e.simulateHistoricalRaw(rowFn) : e.simulateRaw();
}
// Each row's equity is the last row's times one year of growth at the given rate.
function checkRates(rows, rates, start = 500000) {
  let h = start;
  rates.forEach((rate, y) => {
    h *= 1 + rate;
    c.expect(rows[y].homeEquity).toBe(h);
  });
}

it('the standard run grows the home at homeGrowth every year', async () => {
  checkRates((await run(HOUSE)).rows, [g, g, g, g, g, g]);
});
it("a path at the plan's inflation grows the home at homeGrowth", async () => {
  checkRates((await run(HOUSE, (y) => [2000 + y, 5, 2.5, 3, 3])).rows, [g, g, g, g, g, g]);
});
it('a 10% inflation path grows the home at the same real rate', async () => {
  checkRates((await run(HOUSE, (y) => [2000 + y, 5, 10, 3, 3])).rows, [r10, r10, r10, r10, r10, r10]);
});
it('a deflation year shrinks the home in real terms and in dollars', async () => {
  const rows = (await run(HOUSE, (y) => [2000 + y, 5, y === 1 ? -3 : 2.5, 3, 3])).rows;
  checkRates(rows, [g, (1 + g) * 0.97 / (1 + p) - 1, g]);
  c.expect(rows[1].homeEquity < rows[0].homeEquity).toBe(true);
});
it('a purchase on a 10% path is priced at that path\'s price level', async () => {
  const rows = (await run(BUY, (y) => [2000 + y, 5, 10, 3, 3])).rows;
  let F = 1;
  for (let i = 0; i < 5; i++) F *= 1 + 0.1;
  const price = 400000 * Math.pow(1 + g, 5) * (F / Math.pow(1 + p, 5));
  c.expect(rows[5].homeEquity).toBe(price * (1 + r10));
  c.expect(rows[5].housing).toBe(price);
  const std = (await run(BUY)).rows;
  c.expect(std[5].homeEquity).toBe(400000 * Math.pow(1 + g, 5) * (1 + g));
});
it('the retirement-year purchase does not look ahead at the path', async () => {
  const hist = await run({ ...BUY, buyCash: false, retireAgeA: 65 }, (y) => [2000 + y, 5, 10, 3, 3]);
  const std = await run({ ...BUY, buyCash: false, retireAgeA: 65 });
  c.expect(hist.retirementExpense).toBe(std.retirementExpense);
});
it('a market-scenario spell moves the owned home and a later purchase', async () => {
  const rows = (await run({ ...HOUSE, marketScenario: SPELL })).rows;
  checkRates(rows.slice(0, 4), [g, g, r10, r10]);
  const F5 = Math.pow(1 + p, 2) * (1 + 0.1) * (1 + 0.1) * (1 + p);
  const buy = (await run({ ...BUY, marketScenario: SPELL })).rows;
  c.expect(buy[5].homeEquity).toBe((400000 * Math.pow(1 + g, 5) * (F5 / Math.pow(1 + p, 5))) * (1 + g));
});
it('Stays in my budget: the purchase price grows with inflation only, and the ladder reads the same basis', async () => {
  const B = { ...BUY, buyPriceBasis: 'budget' };
  const std = (await run(B)).rows;
  c.expect(std[5].housing).toBe(400000 * Math.pow(1 + p, 5));
  c.expect(std[5].homeEquity).toBe(400000 * Math.pow(1 + p, 5) * (1 + g));
  let F = 1;
  for (let i = 0; i < 5; i++) F *= 1 + 0.1;
  const hist = (await run(B, (y) => [2000 + y, 5, 10, 3, 3])).rows;
  c.expect(hist[5].housing).toBe(400000 * Math.pow(1 + p, 5) * (F / Math.pow(1 + p, 5)));
  const budget = await run({ ...B, buyCash: false, retireAgeA: 65 });
  const market = await run({ ...BUY, buyCash: false, retireAgeA: 65 });
  c.expect(budget.retirementExpense < market.retirementExpense).toBe(true);
});
