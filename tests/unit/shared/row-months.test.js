import { describe, it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
// Recorded by running monteCarloSeed(2026, 500, s) on the tree before the month keys existed, for a plan with one stream
// (and an income change, which Canada keeps raw).
const SEED = { us: 2435806039, canada: 15057816 };
const STREAM = { name: 'Rent', amount: 12000, startAge: 50, endAge: 60 };

const H = () => world().then(async (w) => ({ w, h: await w.load('shared/core/income/year-share.js') }));

describe('row month helpers', () => {
  it('a row without months is active for the whole years from startAge to endAge', async () => {
    const { h } = await H();
    const r = { startAge: 40, endAge: 50 };
    c.expect(h.rowMonthShare(r, 45, 1)).toBe(1);
    c.expect(h.rowMonthShare(r, 39, 1)).toBe(0);
    c.expect(h.rowMonthShare(r, 51, 1)).toBe(0);
  });

  it('start and end months cut the first and last years', async () => {
    const { h } = await H();
    const r = { startAge: 40, startMonth: 4, endAge: 50, endMonth: 3 };
    c.expect(h.rowMonthShare(r, 40, 1)).toBe(9 / 12);
    c.expect(h.rowMonthShare(r, 50, 1)).toBe(3 / 12);
    c.expect(h.rowMonthShare(r, 45, 1)).toBe(1);
    c.expect(h.rowMonthShare(r, 40, 7)).toBe(6 / 12);
  });

  it('a row that starts and ends in one year', async () => {
    const { h } = await H();
    const r = { startAge: 40, startMonth: 3, endAge: 40, endMonth: 10 };
    c.expect(h.rowMonthShare(r, 40, 1)).toBe(8 / 12);
    c.expect(h.rowMonthShare(r, 40, 7)).toBe(4 / 12);
    c.expect(h.rowMonthsBefore(r, 40, 7)).toBe(4 / 12);
  });

  it('an end month before the start month in one year is never active', async () => {
    const { h } = await H();
    const r = { startAge: 40, startMonth: 9, endAge: 40, endMonth: 4 };
    c.expect(h.rowMonthShare(r, 40, 1)).toBe(0);
    c.expect(h.rowMonthsBefore(r, 40, 12)).toBe(0);
    c.expect(h.rowActiveAt(r, 40)).toBe(false);
    c.expect(h.rowActiveAt({ startAge: 40, endAge: 40 }, 40)).toBe(true);
  });

  it('a fractional start age starts in the next whole year', async () => {
    const { h } = await H();
    const r = { startAge: 39.5, startMonth: 4, endAge: 41.5 };
    c.expect(h.rowMonthShare(r, 40, 1)).toBe(9 / 12);
    c.expect(h.rowMonthShare(r, 41, 1)).toBe(1);
    c.expect(h.rowMonthShare(r, 42, 1)).toBe(0);
  });

  it('rowMonthsBefore counts the active months before month m', async () => {
    const { h } = await H();
    c.expect(h.rowMonthsBefore({ startAge: 30, endAge: 50 }, 40, 11)).toBe(10 / 12);
    c.expect(h.rowMonthsBefore({ startAge: 40, startMonth: 11, endAge: 50 }, 40, 11)).toBe(0);
  });

  it('rowHasMonths and the month readers', async () => {
    const { h } = await H();
    c.expect(h.rowHasMonths({ startMonth: 1, endMonth: 12 })).toBe(false);
    c.expect(h.rowHasMonths({ startMonth: 2 })).toBe(true);
    c.expect(h.rowHasMonths({ endMonth: 3.5 })).toBe(false);
    c.expect(h.rowStartMonth({ startMonth: 5 })).toBe(5);
    c.expect(h.rowStartMonth({})).toBe(1);
    c.expect(h.rowEndMonth({ endMonth: 5 })).toBe(5);
    c.expect(h.rowEndMonth({ endMonth: 12 })).toBe(12);
  });

  it('rowMonthKeys keeps only stored values', async () => {
    const { h } = await H();
    c.expect(h.rowMonthKeys({ startMonth: 4, endMonth: '11' })).toStrictEqual({ startMonth: 4, endMonth: 11 });
    c.expect(h.rowMonthKeys({ startMonth: '4' })).toStrictEqual({ startMonth: 4 });
    c.expect(h.rowMonthKeys({ startMonth: 1, endMonth: 12 })).toStrictEqual({});
    c.expect(h.rowMonthKeys({ startMonth: true, endMonth: true })).toStrictEqual({});
  });
});

describe('stream month keys', () => {
  it('startMonth and endMonth keep valid values and drop the rest', async () => {
    const w = await world();
    const one = async (row) => (await w.setState({ incomeSources: [{ ...STREAM, ...row }] })).incomeSources[0];
    c.expect((await one({ startMonth: 4 })).startMonth).toBe(4);
    c.expect((await one({ startMonth: '4' })).startMonth).toBe(4);
    for (const bad of [1, 13, 2.5, 'x', null]) c.expect('startMonth' in (await one({ startMonth: bad }))).toBe(false);
    c.expect((await one({ endMonth: 11 })).endMonth).toBe(11);
    c.expect((await one({ endMonth: '11' })).endMonth).toBe(11);
    for (const bad of [12, 0, 3.5, 'x', null]) c.expect('endMonth' in (await one({ endMonth: bad }))).toBe(false);
  });

  it('a row without months has exactly today\'s keys', async () => {
    const w = await world();
    const row = (await w.setState({ incomeSources: [STREAM] })).incomeSources[0];
    const base = ['name', 'amount', 'startAge', 'endAge', 'followGrowth', 'growth'];
    const us = ['owner', 'kind', 'contribute', 'deferralType', 'deferralPct', 'matchPct', 'afterTaxPct', 'personalPct', 'profitSharingPct', 'healthPremium'];
    c.expect(Object.keys(row)).toStrictEqual([...base, ...(w.country === 'us' ? us : ['owner', 'kind'])]);
  });

  it('a plan without month keys keeps its Monte Carlo seed', async () => {
    const w = await world();
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const s = await w.setState({ incomeSources: [STREAM], ...(w.country === 'us' ? { incomeChanges: [{ owner: 'A', amount: 30000, startAge: 50, endAge: 55 }] } : {}), bondYears: 5, ...(w.country === 'canada' ? { oasMonthlyA: 762.5, oasMonthlyB: 762.5 } : {}) }); // the seed was recorded at the old default of 5 reserve years (bond reserve Step 0b)
    c.expect(monteCarloSeed(2026, 500, s)).toBe(SEED[w.country]);
  });
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(46);
});
