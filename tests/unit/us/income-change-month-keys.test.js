import { describe, it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const CHANGE = { owner: 'A', amount: 30000, startAge: 50, endAge: 55 };

describe('income change month keys', () => {
  it('startMonth and endMonth keep valid values and drop the rest', async () => {
    const w = await world();
    const one = async (row) => (await w.setState({ incomeChanges: [{ ...CHANGE, ...row }] })).incomeChanges[0];
    c.expect((await one({ startMonth: 4 })).startMonth).toBe(4);
    c.expect((await one({ startMonth: '4' })).startMonth).toBe(4);
    for (const bad of [1, 13, 2.5, 'x', null]) c.expect('startMonth' in (await one({ startMonth: bad }))).toBe(false);
    c.expect((await one({ endMonth: 11 })).endMonth).toBe(11);
    for (const bad of [12, 0, 3.5, 'x', null]) c.expect('endMonth' in (await one({ endMonth: bad }))).toBe(false);
  });

  it('a change without months has exactly today\'s keys', async () => {
    const w = await world();
    const row = (await w.setState({ incomeChanges: [CHANGE] })).incomeChanges[0];
    c.expect(Object.keys(row)).toStrictEqual(['name', 'owner', 'unemployed', 'amount', 'benefitWeekly', 'weeks', 'startAge', 'endAge']);
  });
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(14);
});
