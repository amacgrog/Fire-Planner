// Round chart ticks (niceTicks, logTicks, ageAxisTicks) and the one colour rule for a success-rate figure (successTone).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const CHARTS = 'shared/core/format/charts.js';

it('niceTicks picks a 1, 2, 2.5 or 5 x 10^n step inside the range', async () => {
  const w = await world();
  const { niceTicks } = await w.load(CHARTS);
  expect(niceTicks(0, 6_300_000, 5)).toStrictEqual([0, 2_000_000, 4_000_000, 6_000_000]);
  expect(niceTicks(0, 240_000, 5)).toStrictEqual([0, 50_000, 100_000, 150_000, 200_000]);
  expect(niceTicks(0, 1_100_000, 5)).toStrictEqual([0, 250_000, 500_000, 750_000, 1_000_000]);
  expect(niceTicks(-300_000, 300_000, 4)).toStrictEqual([-200_000, 0, 200_000]);
  expect(niceTicks(-55_000, 1_080_000, 5)).toStrictEqual([0, 250_000, 500_000, 750_000, 1_000_000]);
  expect(niceTicks(5, 5, 5)).toStrictEqual([5]);
  expect(Object.is(niceTicks(-10, 10, 4)[2], 0)).toBe(true);
});

it('niceTicks on an integer axis skips 2.5 and never steps under 1', async () => {
  const w = await world();
  const { niceTicks } = await w.load(CHARTS);
  expect(niceTicks(48, 105, 6, true)).toStrictEqual([50, 60, 70, 80, 90, 100]);
  expect(niceTicks(2026, 2083, 6, true)).toStrictEqual([2030, 2040, 2050, 2060, 2070, 2080]);
  expect(niceTicks(60, 75, 6, true)).toStrictEqual([60, 65, 70, 75]);
  expect(niceTicks(60, 62, 6, true)).toStrictEqual([60, 61, 62]);
});

it('logTicks gives the decades, with 2x and 5x when fewer than four fit', async () => {
  const w = await world();
  const { logTicks } = await w.load(CHARTS);
  expect(logTicks(500, 10_000_000)).toStrictEqual([1_000, 10_000, 100_000, 1_000_000, 10_000_000]);
  expect(logTicks(2_900, 5_800_000)).toStrictEqual([
    5_000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000, 1_000_000, 2_000_000, 5_000_000,
  ]);
});

it('ageAxisTicks rounds in the units the axis shows', async () => {
  const w = await world();
  const { ageAxisTicks } = await w.load(CHARTS);
  await w.setState({ ageA: 48, ageB: 46, singlePerson: false });
  expect(ageAxisTicks(48, 105)).toStrictEqual([50, 60, 70, 80, 90, 100].map((a) => ({ age: a, label: a })));
  const prefs = await w.load('shared/core/chart-prefs.js');
  prefs.assignChartXAxisMode('ageB');
  expect(ageAxisTicks(48, 105)).toStrictEqual([50, 60, 70, 80, 90, 100].map((b) => ({ age: b + 2, label: b })));
});

it('successTone puts every tile on the verdict line: all green, at or over it amber, under it red', async () => {
  const w = await world();
  const { successTone } = await w.load('shared/core/format/history-text.js');
  expect(successTone(1)).toBe('positive');
  expect(successTone(0.99)).toBe('warning');
  expect(successTone(0.87)).toBe('warning');
  expect(successTone(0.8)).toBe('warning');
  expect(successTone(0.79)).toBe('negative');
  expect(successTone(0)).toBe('negative');
});
