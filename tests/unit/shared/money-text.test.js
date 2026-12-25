// Dollar text typed or pasted in a money box (src/shared/core/format/money-text.js).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

it('reads commas, cents, k / m / b and copied formats', async () => {
  const w = await world();
  const { parseMoney } = await w.load('shared/core/format/money-text.js');
  for (const [text, value] of [
    ['$120,000', 120000], ['120000', 120000], ['$120,000.00', 120000], ['$4,500.50', 4500.5], ['4500.5', 4500.5], ['$1,234.567', 1234.57],
    ['120k', 120000], ['120K', 120000], ['$120 k', 120000], ['1.5m', 1500000], ['1.234M', 1234000], ['2 million', 2000000], ['2bn', 2000000000],
    ['120 thousand', 120000], ['1.200.000', 1200000], ['1.200,50', 1200.5], ['1 200,50 $', 1200.5], ['1200,50', 1200.5], ['1 200 000', 1200000],
    ['$120,000 USD', 120000], ['$1,50', 150], ['$1.', 1], ['.5', 0.5], ['', 0], ['$', 0], ['abc', 0], ['0', 0],
  ]) expect.soft(parseMoney(text), text).toBe(value);
});

it('writes cents only when there are some, and reads its own text back', async () => {
  const w = await world();
  const { moneyText, parseMoney } = await w.load('shared/core/format/money-text.js');
  expect(moneyText(1850000)).toBe('$1,850,000');
  expect(moneyText(4500.5)).toBe('$4,500.50');
  expect(moneyText(0)).toBe('$0');
  for (const v of [0, 0.01, 7, 999.99, 1234567.8]) expect(parseMoney(moneyText(v))).toBe(v);
});
