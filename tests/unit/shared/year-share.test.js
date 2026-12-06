// The year-share helpers: the plan start month, year 0's share of a year, the stub-year return and the weeks left to claim.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

async function load() {
  const w = await world();
  return w.load('shared/core/income/year-share.js');
}

it('planStartMonthOf: the month only when an integer 2..12', async () => {
  const { planStartMonthOf } = await load();
  expect(planStartMonthOf({})).toBe(0);
  expect(planStartMonthOf({ planStartMonth: 0 })).toBe(0);
  expect(planStartMonthOf({ planStartMonth: 1 })).toBe(0);
  expect(planStartMonthOf({ planStartMonth: 13 })).toBe(0);
  expect(planStartMonthOf({ planStartMonth: 2.5 })).toBe(0);
  expect(planStartMonthOf({ planStartMonth: '11' })).toBe(0);
  expect(planStartMonthOf({ planStartMonth: 2 })).toBe(2);
  expect(planStartMonthOf({ planStartMonth: 11 })).toBe(11);
});

it('planYearShare: (13 - m) / 12 in year 0 only', async () => {
  const { planYearShare } = await load();
  expect(planYearShare({}, 0)).toBe(1);
  expect(planYearShare({ planStartMonth: 11 }, 0)).toBe(2 / 12);
  expect(planYearShare({ planStartMonth: 11 }, 1)).toBe(1);
  expect(planYearShare({ planStartMonth: 12 }, 0)).toBe(1 / 12);
  expect(planYearShare({ planStartMonth: 0 }, 0)).toBe(1);
});

it('stubReturn: r itself at share 1, else the compounded fraction', async () => {
  const { stubReturn } = await load();
  expect(stubReturn(0.07, 1)).toBe(0.07);
  expect(stubReturn(-0.4375, 0.5)).toBe(-0.25);
});

it('uiWeeksAfterStart: weeks left after the months before the start', async () => {
  const { uiWeeksAfterStart } = await load();
  expect(uiWeeksAfterStart(26, 7)).toBe(0);
  expect(uiWeeksAfterStart(52, 4)).toBe(39);
  expect(uiWeeksAfterStart(Math.min(52, 60), 4)).toBe(39);
});
