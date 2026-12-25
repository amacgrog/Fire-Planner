// retirementRow: the row the results read "at retirement" from, whole and fractional retirement years (rows carry whole years).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const rows = [0, 1, 2, 3, 4, 5, 6].map((year) => ({ year, investable: 100 + year }));

it('retirementRow: the row of the year retirement falls in (floor), row 0 for a plan retiring now', async () => {
  const w = await world();
  const { retirementRow } = await w.load('shared/core/projection/retirement-row.js');
  expect(retirementRow(rows, 0)).toBe(rows[0]);
  expect(retirementRow(rows, 0.5)).toBe(rows[0]);
  expect(retirementRow(rows, 5)).toBe(rows[5]);
  expect(retirementRow(rows, 5.5)).toBe(rows[5]);
  expect(retirementRow(rows, 5.25)).toBe(rows[5]);
  // past the last row: row 0, as the old lookup's fallback
  expect(retirementRow(rows, 9)).toBe(rows[0]);
});

it('retirementDay: the last working year\'s end balances at the retirement year\'s prices; the first row, marked, with none before it', async () => {
  const w = await world();
  const { retirementDay } = await w.load('shared/core/projection/retirement-row.js');
  const full = [0, 1, 2].map((year) => ({ year, age: 60 + year, cumFactor: Math.pow(2, year), investable: 100 + year, total: 200 + year }));
  expect(retirementDay(full, 2)).toStrictEqual({ year: 2, age: 62, cumFactor: 4, investable: 101, total: 201, balanceYear: 2, endFactor: 4, firstYearEnd: false });
  expect(retirementDay(full, 2.5).investable).toBe(101);
  expect(retirementDay(full, 0)).toStrictEqual({ year: 0, age: 60, cumFactor: 1, investable: 100, total: 200, firstYearEnd: true });
});

it('nestEggAge: a year-end balance counts at the next birthday and the next year\'s prices', async () => {
  const w = await world();
  const { nestEggAge } = await w.load('shared/core/analysis/nest-egg.js');
  const at = { ageA: 60, inflation: 100 }; // prices double each year
  const run = [0, 1, 2].map((year) => ({ year, age: 60 + year, investable: 100 * Math.pow(3, year + 1) })); // 150, 225, 337.50 in today's dollars
  expect(nestEggAge(run, 90, 100, at)).toBe(60);
  expect(nestEggAge(run, 150, 100, at)).toBe(61);
  expect(nestEggAge(run, 151, 100, at)).toBe(62);
  expect(nestEggAge(run, 337.5, 100, at)).toBe(63);
  expect(nestEggAge(run, 338, 100, at)).toBe(null);
});
