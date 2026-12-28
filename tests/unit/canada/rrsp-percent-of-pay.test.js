// An RRSP set as a percent of pay: up to the room the year's pay opens (18% of it, 33,810 at most in 2026), less the employer match.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const YEAR = { match: 0, moreEarned: 0, rate: 1, payRate: 0.1, catchUp: 0, carried: 0, entered: 0, limit: 33810, age: 40, share: 1 };
async function setup() {
  const { rrspForPartner } = await (await world()).load('canada/core/accounts/partner-accounts.js');
  return (patch) => ({ ...rrspForPartner({ ...YEAR, ...patch }) });
}

it('a percent of pay is that percent of the pay, up to the room it opens', async () => {
  const rrsp = await setup();
  expect(rrsp({ wage: 85000 }).contrib).toBe(8500);
  expect(rrsp({ wage: 85000, payRate: -1, rate: 0.1 }).contrib).toBe(1530); // the share of the room
  expect(rrsp({ wage: 85000, payRate: 0.4 }).contrib).toBe(15300);
  expect(rrsp({ wage: 300000, payRate: 0.15 }).contrib).toBe(33810);
  expect(rrsp({ wage: 85000, payRate: 0 }).contrib).toBe(0);
});
it('the match uses the room first', async () => {
  const rrsp = await setup();
  expect(rrsp({ wage: 100000, match: 5000, payRate: 0.12 }).contrib).toBe(12000);
  expect(rrsp({ wage: 100000, match: 5000, payRate: 0.18 }).contrib).toBe(13000);
});
it('unused room is reached by the catch-up amount only, and the rest is carried on', async () => {
  const rrsp = await setup();
  expect(rrsp({ wage: 100000, payRate: 0.3, carried: 50000 })).toStrictEqual({ contrib: 18000, left: 50000 });
  expect(rrsp({ wage: 100000, payRate: 0.1, carried: 50000, catchUp: 3000 })).toStrictEqual({ contrib: 13000, left: 55000 });
});
it('none after the RRSP closes, and none without pay', async () => {
  const rrsp = await setup();
  expect(rrsp({ wage: 85000, age: 72 }).contrib).toBe(0);
  expect(rrsp({ wage: 0 }).contrib).toBe(0);
});
it('the line under the box', async () => {
  const w = await world();
  const { savingNow } = await w.load('canada/core/income/yearly-saving.js');
  const s = await w.setState({ singlePerson: true, ageA: 40, retireAgeA: 60, incomeA: 85000, matchA: 0, rrspModeA: 'pay', rrspPayPctA: 40 });
  expect(savingNow(s, 'rrspPctA')).toStrictEqual({ asked: 34000, amount: 15300, most: 15300 });
});
