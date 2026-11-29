// Withdrawal timing against a monthly engine (spec "Validation"): one account at a fixed annual return r, a fixed nominal yearly
// draw W taken in twelve equal parts, compounding monthly at i = (1 + r)^(1/12) - 1. The planner's year rule at fraction f is
// B(1 + r) - W - W r f (the year's growth, the draw, the growth the draw missed). Its mid-year rule (f = 1/2) lands within 0.05% of
// the average of drawing at each month's start and each month's end over 30 years, at W = 4% of the opening balance (measured:
// -0.035% at r = 5.4%, -0.043% at 8%; the tolerance assumes a fixed W and widens with the draw rate, to about -0.07% at 5%).
// Pure arithmetic: no engine, so no Node-version drift.
import { it, expect, afterAll } from 'vitest';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 8;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const YEARS = 30, B0 = 1000000;
function monthly(r, W, atStart) {
  const i = Math.pow(1 + r, 1 / 12) - 1;
  let b = B0;
  for (let m = 0; m < YEARS * 12; m++) b = atStart ? (b - W / 12) * (1 + i) : b * (1 + i) - W / 12;
  return b;
}
function yearly(r, W, f) {
  let b = B0;
  for (let y = 0; y < YEARS; y++) b = b * (1 + r) - W - W * r * f;
  return b;
}

for (const r of [0.054, 0.08]) {
  it(`at r = ${r}: mid within 0.05% of the monthly engine; start below mid below end`, () => {
    const W = 0.04 * B0;
    const ref = (monthly(r, W, true) + monthly(r, W, false)) / 2;
    const mid = yearly(r, W, 0.5);
    c.expect(Math.abs(mid - ref) / ref <= 0.0005).toBe(true);
    // The old rule (f = 0, every draw on December 31) is further from the monthly engine than mid.
    c.expect(Math.abs(yearly(r, W, 0) - ref) > Math.abs(mid - ref)).toBe(true);
    c.expect(yearly(r, W, 1) < mid).toBe(true);
    c.expect(mid < yearly(r, W, 0)).toBe(true);
  });
}
