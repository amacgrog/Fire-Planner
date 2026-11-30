// homeGrowthForYear (the home's growth in a year whose inflation differs from the plan's) and the year sources' yearInflation field.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 9;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

it('at the plan\'s inflation the growth is the input itself, to the bit', async () => {
  const w = await world();
  const { homeGrowthForYear } = await w.load('shared/core/projection/year-factors.js');
  // the plain formula gives 0.9500000000000001 - 1 for this pair
  c.expect(homeGrowthForYear(-0.05, -0.01, -0.01)).toBe(-0.05);
  c.expect(homeGrowthForYear(0.03, 0.025, 0.025)).toBe(0.03);
});

it('a year whose inflation differs moves the real growth by the ratio of the two price levels', async () => {
  const w = await world();
  const { homeGrowthForYear } = await w.load('shared/core/projection/year-factors.js');
  c.expect(homeGrowthForYear(0.03, 0.1, 0.025)).toBe((1.03 * 1.1) / 1.025 - 1);
  const down = homeGrowthForYear(0.03, -0.03, 0.025);
  c.expect(down).toBe((1.03 * 0.97) / 1.025 - 1);
  c.expect(down < 0).toBe(true);
});

it('the standard source reports the plan\'s inflation every year', async () => {
  const w = await world();
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  const src = standardYearSource({ inflation: 2.5, returnRate: 7, bondReturn: 4 });
  c.expect(src.yearInputs(0).yearInflation).toBe(2.5 / 100);
  c.expect(src.yearInputs(30).yearInflation).toBe(2.5 / 100);
});

it('the historical source reports the path\'s inflation for the year', async () => {
  const w = await world();
  const { historicalYearSource } = await w.load('shared/core/projection/year-sources.js');
  const src = historicalYearSource({ inflation: 2.5 }, (y) => [2000 + y, 5, [10, -3][y], 3, 3], []);
  c.expect(src.yearInputs(0).yearInflation).toBe(0.1);
  src.endOfYear();
  c.expect(src.yearInputs(1).yearInflation).toBe(-0.03);
});
