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
