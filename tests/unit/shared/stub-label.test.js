// yearLabel: a row's calendar-year label, with the months a stub year 0 covers (Months PR 1).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

async function load() {
  const w = await world();
  return w.load('shared/core/format/stub-label.js');
}

it('a stub year names its months, an en dash between two', async () => {
  const { yearLabel } = await load();
  expect(yearLabel(2026, { year: 0, share: 2 / 12 }, 11)).toBe('2026 (Nov–Dec)');
  expect(yearLabel(2026, { year: 0, share: 1 / 12 }, 12)).toBe('2026 (Dec)');
  expect(yearLabel(2026, { year: 0, share: 11 / 12 }, 2)).toBe('2026 (Feb–Dec)');
});

it('a whole year is the year alone', async () => {
  const { yearLabel } = await load();
  expect(yearLabel(2027, { year: 1 }, 11)).toBe('2027');
  expect(yearLabel(2026, { year: 0 }, undefined)).toBe('2026');
});
