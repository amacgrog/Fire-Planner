// HSA rules (US, 2026-12-26): the limits, a year's contributions, what the accounts pay, all by hand; the inputs and the hashes.
import { describe, it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 82;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const HSA = 'us/core/accounts/hsa.js';
const near = (got, want, what) => c.expect(Math.abs(got - want) <= 1e-9 * Math.max(1, Math.abs(want)), `${what}: ${got}, expected ${want}`).toBe(true);

describe('hsaContributions', () => {
  const run = async (inputs, p = {}) => {
    const w = await world();
    const { hsaContributions } = await w.load(HSA);
    return hsaContributions(
      {
        inputs: { hsaCoverage: 'family', hsaContribA: 0, hsaContribB: 0, hsaEmployerA: 0, hsaEmployerB: 0, ...inputs },
        limits: { self: 4400, family: 8750 }, limitFactor: 1, share: 1, okA: true, okB: true, payRoomA: 1e6, payRoomB: 1e6, age: 40, ageB: 40, joint: true, ...p,
      },
      { ownA: -1, ownB: -1, employerA: -1, employerB: -1 },
    );
  };
  const is = (out, ownA, ownB, employerA, employerB) => c.expect(out).toStrictEqual({ ownA, ownB, employerA, employerB });

  it('the limits of 2026 (Rev. Proc. 2025-19) and 2027 (Rev. Proc. 2026-24), Part B, the extra from 55', async () => {
    const w = await world(),
      { figuresFor } = await w.load('us/core/tax/year-tables.js');
    c.expect((await w.load(HSA)).HSA_CATCH_UP_55).toBe(1000);
    c.expect([2026, 2027].map((y) => [figuresFor(y).hsa, figuresFor(y).partB])).toStrictEqual([[{ self: 4400, family: 8750 }, 202.9], [{ self: 4500, family: 9000 }, 209.4]]);
  });
  it('under the limit the entered amounts go in', async () => {
    is(await run({ hsaContribA: 3000, hsaContribB: 2000, hsaEmployerA: 500, hsaEmployerB: 250 }), 3000, 2000, 500, 250);
  });
  it('self-only: each has a limit of their own; the employer counts first', async () => {
    is(await run({ hsaCoverage: 'self', hsaContribA: 5000, hsaContribB: 6000, hsaEmployerA: 1000 }), 3400, 4400, 1000, 0);
    is(await run({ hsaCoverage: 'self', hsaContribA: 100, hsaEmployerA: 5000 }), 0, 0, 4400, 0);
  });
  it('family, joint: one limit, the employers\' money first across both, own money cut in proportion', async () => {
    // own 10,000 and 7,500 over 8,750: half of each
    is(await run({ hsaContribA: 10000, hsaContribB: 7500 }), 5000, 3750, 0, 0);
    // A's employer 2,750 leaves 6,000 for 12,000 of own money
    is(await run({ hsaContribA: 6000, hsaEmployerA: 2750, hsaContribB: 6000 }), 3000, 3000, 2750, 0);
    // both employers' 6,750 leaves 2,000 for 8,000: a quarter
    is(await run({ hsaContribA: 1000, hsaEmployerA: 6000, hsaContribB: 7000, hsaEmployerB: 750 }), 250, 1750, 6000, 750);
    // B's employer uses the limit up: A's own money goes, the employer's stays whole
    is(await run({ hsaContribA: 5000, hsaEmployerB: 8750 }), 0, 0, 0, 8750);
    // the employers alone are over it: 17,500 to 8,750, and no own money
    is(await run({ hsaContribA: 100, hsaEmployerA: 10000, hsaContribB: 100, hsaEmployerB: 7500 }), 0, 0, 5000, 3750);
  });
  it('family, joint: the catch-up room only helps its owner\'s account, the employer\'s money first', async () => {
    // A's employer 1,000 fills A's catch-up; own 10,000 and 7,500 share 8,750
    is(await run({ hsaContribA: 10000, hsaEmployerA: 1000, hsaContribB: 7500 }, { age: 55 }), 5000, 3750, 1000, 0);
    // the employers' 9,750 in A: 1,000 of catch-up and the whole base; B's own 500 has no room
    is(await run({ hsaEmployerA: 9750, hsaContribB: 500 }, { age: 55 }), 0, 0, 9750, 0);
  });
  it('family, not joint: the family limit each', async () => {
    is(await run({ hsaContribA: 9000, hsaContribB: 10000 }, { joint: false }), 8750, 8750, 0, 0);
  });
  it('the catch-up from 55 is in the owner\'s own account and is used first', async () => {
    is(await run({ hsaContribA: 9750 }, { age: 55 }), 9750, 0, 0, 0);
    is(await run({ hsaContribA: 9750 }, { age: 54 }), 8750, 0, 0, 0);
    is(await run({ hsaContribB: 9750 }, { age: 55 }), 0, 8750, 0, 0);
    // both at 55: A 1,000 + 8,750 of 17,500 shared 10,000 to 7,500: 1,000 + 5,000 and 1,000 + 3,750
    is(await run({ hsaContribA: 11000, hsaContribB: 8500 }, { age: 60, ageB: 56 }), 6000, 4750, 0, 0);
  });
  it('the index moves the amounts and the base limits, not the catch-up', async () => {
    is(await run({ hsaContribA: 2000, hsaEmployerA: 100 }, { limitFactor: 1.5 }), 3000, 0, 150, 0);
    is(await run({ hsaContribA: 9000 }, { limitFactor: 2, age: 55 }), 18000, 0, 0, 0);
    is(await run({ hsaContribA: 10000 }, { limitFactor: 2, age: 55 }), 18500, 0, 0, 0);
  });
  it('a stub year takes its share of the amounts, the limits and the catch-up', async () => {
    is(await run({ hsaContribA: 4000, hsaEmployerA: 1000 }, { share: 0.5 }), 2000, 0, 500, 0);
    is(await run({ hsaContribA: 20000 }, { share: 0.5, age: 55 }), 4875, 0, 0, 0);
  });
  it('the pay left caps own money, never the employer\'s; what it frees goes to the other account', async () => {
    is(await run({ hsaContribA: 5000, hsaEmployerA: 1000 }, { payRoomA: 700 }), 700, 0, 1000, 0);
    is(await run({ hsaContribA: 5000, hsaEmployerA: 1000 }, { payRoomA: -50 }), 0, 0, 1000, 0);
    is(await run({ hsaContribA: 8750, hsaContribB: 8750 }, { payRoomA: 0 }), 0, 8750, 0, 0);
    // a self-employed partner's employer amount counts as 0 and takes no room
    is(await run({ hsaContribA: 8750, hsaEmployerA: 2000, incomeKindA: 'self' }), 8750, 0, 0, 0);
    is(await run({ hsaContribA: 8750, hsaEmployerA: 750, hsaEmployerB: 2000, incomeKindB: 'self' }), 8000, 0, 750, 0);
  });
  it('a partner who may not contribute gets nothing, the employer\'s included, and leaves the limit to the other', async () => {
    is(await run({ hsaContribA: 8750, hsaEmployerA: 500, hsaContribB: 8750 }, { okA: false }), 0, 8750, 0, 0);
    is(await run({ hsaContribA: 1000, hsaContribB: 1000, hsaEmployerB: 500 }, { okB: false }), 1000, 0, 0, 0);
  });
});

describe('hsaYear', () => {
  const run = async (p) => {
    const w = await world();
    const { hsaYear } = await w.load(HSA);
    return hsaYear(
      {
        balA: 0, balB: 0, r: 0, f: 0, inA: 0, inB: 0, pays: true, careA: 0, careB: 0, ltcA: 0, ltcB: 0, partBA: 0, partBB: 0,
        owner65A: false, owner65B: false, pooled: true, ...p,
      },
      { paidA: -1, paidB: -1, endA: -1, endB: -1 },
    );
  };
  const is = (out, paidA, paidB, endA, endB) => c.expect(out).toStrictEqual({ paidA, paidB, endA, endB });

  it('pooled: the household\'s care and long-term care, pro rata to the balances', async () => {
    is(await run({ balA: 30000, balB: 10000, careA: 2000, careB: 2000, ltcB: 4000 }), 6000, 2000, 24000, 8000);
  });
  it('pooled: costs over the balances empty both, to exactly 0', async () => {
    is(await run({ balA: 3000, balB: 1000, careA: 5000 }), 3000, 1000, 0, 0);
    const out = await run({ balA: 3333.33, balB: 777.77, r: 0.0713, f: 0.5, inA: 123.45, careA: 1e6 });
    c.expect(out.endA).toBe(0);
    c.expect(out.endB).toBe(0);
  });
  it('pooled: Part B of both, only from an owner of 65, after the care, pro rata to what is left', async () => {
    is(await run({ balA: 10000, balB: 10000, partBA: 2000, partBB: 2000 }), 0, 0, 10000, 10000);
    is(await run({ balA: 10000, balB: 10000, careA: 2000, partBA: 2000, partBB: 2000, owner65A: true }), 5000, 1000, 5000, 9000);
    is(await run({ balA: 30000, balB: 10000, partBA: 2000, partBB: 2000, owner65A: true, owner65B: true }), 3000, 1000, 27000, 9000);
    // A has 1,000 left of 2,000 after the care and B is under 65: A is emptied and the rest is not paid
    is(await run({ balA: 2000, balB: 2000, careA: 2000, partBA: 4000, owner65A: true }), 2000, 1000, 0, 1000);
  });
  it('not pooled: each its own side', async () => {
    is(
      await run({ balA: 10000, balB: 10000, careA: 1000, careB: 2000, ltcA: 3000, ltcB: 500, partBA: 700, partBB: 900, owner65A: true, pooled: false }),
      4700, 2500, 5300, 7500,
    );
    is(await run({ balA: 1000, balB: 10000, careA: 4000, careB: 0, pooled: false }), 1000, 0, 0, 10000);
  });
  it('contributions pay costs of the same year', async () => {
    is(await run({ inA: 4000, careA: 1000 }), 1000, 0, 3000, 0);
  });
  it('a year in which the account may not pay only grows it', async () => {
    is(await run({ balA: 10000, inA: 1000, r: 0.5, f: 0.5, careA: 5000, pays: false }), 0, 0, 16250, 0);
  });
  it('return and timing: 10,000 x 1.5 + (1,000 - 3,000) x 1.25', async () => {
    is(await run({ balA: 10000, inA: 1000, r: 0.5, f: 0.5, careA: 3000 }), 3000, 0, 12500, 0);
    // the most it can pay: (15,000 + 1,250) / 1.25 = 13,000
    is(await run({ balA: 10000, inA: 1000, r: 0.5, f: 0.5, careA: 20000 }), 13000, 0, 0, 0);
    // end of year (f 0) and start of year (f 1)
    is(await run({ balA: 10000, r: 0.5, f: 0, careA: 20000 }), 15000, 0, 0, 0);
    is(await run({ balA: 10000, r: 0.5, f: 1, careA: 20000 }), 10000, 0, 0, 0);
    is(await run({ balA: 10000, r: -0.5, f: 0, careA: 2000 }), 2000, 0, 3000, 0);
  });
  it('empty accounts and no costs give zeros', async () => {
    is(await run({}), 0, 0, 0, 0);
    is(await run({ careA: 1000, partBA: 1000, owner65A: true }), 0, 0, 0, 0);
  });
  it('swapping the partners swaps the results', async () => {
    const x = await run({ balA: 7000, balB: 2000, r: 0.07, f: 0.5, inA: 300, inB: 900, careA: 1000, ltcB: 500, partBA: 200, partBB: 200, owner65A: true });
    const y = await run({ balB: 7000, balA: 2000, r: 0.07, f: 0.5, inB: 300, inA: 900, careB: 1000, ltcA: 500, partBB: 200, partBA: 200, owner65B: true });
    near(x.paidA, y.paidB, 'paid A');
    near(x.paidB, y.paidA, 'paid B');
    near(x.endA, y.endB, 'end A');
    near(x.endB, y.endA, 'end B');
  });
});

describe('medical care', () => {
  const ROW = (o) => ({ name: '', amount: 8000, startAge: 65, endAge: 120, ...o });
  it('medicalCareAt: the base, a change over its ages, the later start, the first on a tie', async () => {
    const w = await world();
    const { medicalCareAt } = await w.load('shared/core/income/medical-care.js');
    c.expect(medicalCareAt({}, 60)).toBe(0);
    c.expect(medicalCareAt({ medicalCare: 3000, medicalChanges: [] }, 60)).toBe(3000);
    const inputs = { medicalCare: 3000, medicalChanges: [ROW({ startAge: 75, endAge: 80, amount: 0 }), ROW({ startAge: 65, endAge: 90 }), ROW({ startAge: 65, amount: 1 })] };
    c.expect([64, 65, 74, 75, 80, 81, 90, 91].map((a) => medicalCareAt(inputs, a))).toStrictEqual([3000, 8000, 8000, 0, 0, 8000, 8000, 1]);
    c.expect(medicalCareAt({ medicalChanges: [ROW()] }, 70)).toBe(8000);
  });
  it('projectedExpense adds it, grown with prices and the extra healthcare growth', async () => {
    const w = await world();
    const { makeProjectedExpense } = await w.load('shared/core/income/projected-expense.js');
    const at = async (patch, year) => {
      await w.setState({ singlePerson: true, ageA: 60, retireAgeA: 60, tenure: 'rent', medicalInflation: 30, ...patch });
      const read = makeProjectedExpense(await w.ctx(), { infl: 1, wageGrowth: 0, schedule: { payments: [], balances: [] }, futureBuy: null, loans: [], singlePerson: true, retireAgeA: 60, retireAgeB: 60 });
      return read(year);
    };
    // prices 100% up and 30% more for healthcare: year 1 costs 1,000 x 2 x 1.3
    near((await at({ medicalCare: 1000 }, 1)) - (await at({}, 1)), 2600, 'year 1');
    near((await at({ medicalCare: 1000, medicalChanges: [ROW({ startAge: 60 })] }, 0)) - (await at({}, 0)), 8000, 'the change');
  });
  it('normalizeState: defaults, dollars never negative, the choices and the list', async () => {
    const w = await world();
    const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
    const KEYS = ['medicalCare', 'medicalChanges', 'hsaEnabled', 'hsaBalanceA', 'hsaBalanceB', 'hsaContribA', 'hsaContribB', 'hsaEmployerA', 'hsaEmployerB', 'hsaCoverage', 'hsaUse'];
    const pick = (s) => KEYS.map((k) => s[k]);
    const OFF = [0, [], false, 0, 0, 0, 0, 0, 0, 'family', 'now'];
    c.expect(pick(normalizeState({}))).toStrictEqual(OFF);
    c.expect(pick(normalizeState({ medicalCare: -5, medicalChanges: 'x', hsaEnabled: 'yes', hsaBalanceA: -1, hsaBalanceB: null, hsaContribA: 'x', hsaContribB: -1, hsaEmployerA: -1, hsaEmployerB: NaN, hsaCoverage: 'both', hsaUse: 'never' }))).toStrictEqual(OFF);
    const on = { hsaEnabled: true, hsaBalanceA: 1, hsaBalanceB: 2, hsaContribA: 3, hsaContribB: 4, hsaEmployerA: 5, hsaEmployerB: 6, hsaCoverage: 'self', hsaUse: 'retired' };
    c.expect(pick(normalizeState({ medicalCare: 7, ...on }))).toStrictEqual([7, [], true, 1, 2, 3, 4, 5, 6, 'self', 'retired']);
    c.expect(normalizeState({ medicalChanges: [{ name: ' Later ', amount: '5000', startAge: 70.2, endAge: 80.9, extra: 1 }, null, { amount: -4, startAge: '', endAge: null }] }).medicalChanges)
      .toStrictEqual([{ name: 'Later', amount: 5000, startAge: 71, endAge: 80 }, { name: '', amount: 0, startAge: 65, endAge: 120 }]);
  });
  it('the list: a fresh row, its title', async () => {
    const w = await world();
    const { DYN } = await w.load('us/core/inputs/dyn.js');
    c.expect(DYN.medicalChanges.fresh()).toStrictEqual({ name: '', amount: 8000, startAge: 65, endAge: 120 });
    c.expect(DYN.medicalChanges.rowTitle(1)).toBe('Medical change 2');
  });
  it('the seed and the fingerprints: as before the keys existed while unused, new ones once used', async () => {
    const w = await world();
    const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
    const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
    const s = normalizeState({});
    const { medicalCare, medicalChanges, hsaEnabled, hsaBalanceA, hsaBalanceB, hsaContribA, hsaContribB, hsaEmployerA, hsaEmployerB, hsaCoverage, hsaUse, ...old } = s;
    const hashes = [(x) => String(monteCarloSeed(2026, 1000, x)), planFingerprintJson, historyPlanFingerprint];
    for (const hash of hashes) {
      const was = hash(old);
      c.expect(hash(s)).toBe(was);
      // left behind with the box off
      c.expect(hash({ ...s, hsaBalanceA: 5000, hsaContribB: 100, hsaCoverage: 'self', hsaUse: 'retired' })).toBe(was);
      c.expect(hash({ ...s, medicalCare: 100 })).not.toBe(was);
      c.expect(hash({ ...s, medicalChanges: [ROW()] })).not.toBe(was);
      c.expect(hash({ ...s, hsaEnabled: true, hsaUse: 'retired' })).not.toBe(hash({ ...s, hsaEnabled: true }));
      // a row's name changes no number
      c.expect(hash({ ...s, medicalChanges: [ROW({ name: 'x' })] })).toBe(hash({ ...s, medicalChanges: [ROW()] }));
    }
  });
});
