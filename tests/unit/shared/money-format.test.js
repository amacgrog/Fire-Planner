// The money format: whole dollars in full at any size, and the short form beside it.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

it('writes amounts of $10 million and more in full', async () => {
  const w = await world();
  const { money, compact } = await w.load('shared/core/format/numbers.js');
  expect(money(9999999)).toBe('$9,999,999');
  expect(money(10000000)).toBe('$10,000,000');
  expect(money(10731204.4)).toBe('$10,731,204');
  expect(money(-11250000)).toBe('-$11,250,000');
  expect(money(1234567890)).toBe('$1,234,567,890');
  expect(money(undefined)).toBe('$0');
  expect(compact(10731204)).toBe('$10.7M');
});
