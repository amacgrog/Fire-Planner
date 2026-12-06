// Months PR 2, Task 4: windowDepositFraction, the share of the period's return a deposit over months lo..hi earns under the
// withdrawal timing fraction f (a window over the whole period gives f; "end" gives 0). Hand-computed literals.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 8;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

async function load() {
  const w = await world();
  return w.load('shared/core/income/year-share.js');
}

it('a window in a whole year: start from its first month, mid from its middle; the whole year gives f; end gives 0', async () => {
  const { windowDepositFraction } = await load();
  c.expect(windowDepositFraction(10, 12, 1, 1)).toBe(3 / 12);
  c.expect(windowDepositFraction(10, 12, 1, 0.5)).toBe(1.5 / 12);
  c.expect(windowDepositFraction(1, 4, 1, 0.5)).toBe(20 / 24);
  c.expect(windowDepositFraction(1, 12, 1, 0.5)).toBe(0.5);
  c.expect(windowDepositFraction(1, 12, 1, 1)).toBe(1);
  c.expect(windowDepositFraction(10, 12, 1, 0)).toBe(0);
});

it('a window in a stub: the period is the months from the start month', async () => {
  const { windowDepositFraction } = await load();
  c.expect(windowDepositFraction(7, 12, 7, 0.5)).toBe(0.5);
  c.expect(windowDepositFraction(11, 12, 7, 1)).toBe(2 / 6);
});
