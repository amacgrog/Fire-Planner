// Withdrawal timing when an account runs out (US): the growth a draw missed is charged to the next account that holds money, and what
// nobody holds is money that was not there to spend. Also: a balance emptied to a speck below zero never turns the plan into NaN.
//
// Before 2026-12-25 the part of the loss an emptied account could not hold was dropped (each balance floored at 0), which flattered
// every plan in the year an account ran out. Hand-computed; rates of 1/8, 1/16 and 1/32 keep the products exact.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const bal = (o = {}) => ({
  taxable: 0, taxableBasis: 0, bondTaxable: 0, bondTaxableBasis: 0, bridgeBonds: 0, traditional: 0, bondTraditional: 0,
  roth: 0, bondRoth: 0, cash: 0, ...o,
});
const wdOf = (b, o = {}) => ({
  bal: b, accts: { trad: [1, 0, 0, 0], roth: [1, 0, 0, 0] }, traditionalWithdrawn: 0, taxableWithdrawn: 0, rothWithdrawn: 0,
  cashWithdrawn: 0, cashKept: 0, inheritedRothWithdrawn: 0, bondTraditionalWithdrawn: 0, bondTaxableWithdrawn: 0, bondRothWithdrawn: 0,
  timingUnplaced: 0, ...o,
});
const NO_ACCT = { trad: [0, 0, 0, 0], roth: [0, 0, 0, 0] };
const R = 0.125, BR = 0.0625, H = 0.03125;
const timing = async () => {
  const w = await world();
  const { applyWithdrawalTiming } = await w.load('us/core/projection/balances.js');
  return (b, o, { f = 1, r = R, rmd = 0, spentStock = 0, spentBond = 0 } = {}) => {
    const wd = wdOf(b, o);
    const change = applyWithdrawalTiming(wd, f, r, BR, H, rmd, 0, 0, 0, 0, NO_ACCT, 0, 0, spentStock, spentBond);
    return { change, unplaced: wd.timingUnplaced };
  };
};

it('an emptied brokerage account: the rest of the loss comes from the next account that paid', async () => {
  const run = await timing();
  // 800 from brokerage (4 left), 80 from traditional. Losses at 1/8: 100 and 10. Brokerage holds 4, so 96 more from traditional.
  const b = bal({ taxable: 4, taxableBasis: 2, traditional: 1000, roth: 500 });
  expect(run(b, { taxableWithdrawn: 800, traditionalWithdrawn: 80 })).toStrictEqual({ change: -110, unplaced: 0 });
  expect([b.taxable, b.taxableBasis, b.traditional, b.roth]).toStrictEqual([0, 0, 894, 500]);
  // Half a year: 50 and 5.
  const h = bal({ taxable: 4, taxableBasis: 2, traditional: 1000, roth: 500 });
  expect(run(h, { taxableWithdrawn: 800, traditionalWithdrawn: 80 }, { f: 0.5 }).change).toBe(-55);
  expect(h.traditional).toBe(949);
});

it('the account that paid this year comes before one that did not', async () => {
  const run = await timing();
  // Before 59 and a half: brokerage emptied, then Roth contributions; the penalized traditional money was not touched.
  const b = bal({ traditional: 1000, roth: 500 });
  expect(run(b, { taxableWithdrawn: 800, rothWithdrawn: 80 }).change).toBe(-110);
  expect([b.traditional, b.roth]).toStrictEqual([1000, 390]);
  // Nothing else paid (the draw just emptied it): the next in line, traditional.
  const n = bal({ traditional: 1000, roth: 500 });
  run(n, { taxableWithdrawn: 800 });
  expect([n.traditional, n.roth]).toStrictEqual([900, 500]);
});

it('two emptied accounts, then Roth, cash and bonds', async () => {
  const run = await timing();
  // Losses 100 + 50 + 10 = 160 on brokerage, traditional and Roth; Roth holds 60, cash 40, the bonds the last 60 (basis with them).
  const b = bal({ roth: 60, cash: 40, bondTaxable: 200, bondTaxableBasis: 190, bridgeBonds: 100 });
  expect(run(b, { taxableWithdrawn: 800, traditionalWithdrawn: 400, rothWithdrawn: 80 })).toStrictEqual({ change: -160, unplaced: 0 });
  expect([b.taxable, b.traditional, b.roth, b.cash, b.bondTaxable, b.bondTaxableBasis, b.bridgeBonds]).toStrictEqual([0, 0, 0, 0, 140, 140, 70]);
});

it('cash and a bond reserve that ran out: at their own rate, from the stocks', async () => {
  const run = await timing();
  // 320 of cash at 1/32 = 10; 160 of bonds at 1/16 = 10.
  const b = bal({ taxable: 1000, taxableBasis: 1000 });
  expect(run(b, { cashWithdrawn: 320, traditionalWithdrawn: 160, bondTraditionalWithdrawn: 160 }).change).toBe(-20);
  expect([b.taxable, b.taxableBasis]).toStrictEqual([980, 980]);
});

it('nothing left anywhere: the rest is reported, no balance goes below zero', async () => {
  const run = await timing();
  const b = bal({ roth: 30 });
  expect(run(b, { taxableWithdrawn: 800, rothWithdrawn: 80 })).toStrictEqual({ change: -30, unplaced: 80 });
  expect(b.roth).toBe(0);
  // The spent part of a required withdrawal too.
  const c = bal({ roth: 1 });
  expect(run(c, { traditionalWithdrawn: 64 }, { rmd: 64, spentStock: 64 })).toStrictEqual({ change: -1, unplaced: 7 });
});

it('a down year: the emptied account keeps its credit, as before', async () => {
  const run = await timing();
  const b = bal({ traditional: 1000 });
  expect(run(b, { taxableWithdrawn: 800 }, { r: -R })).toStrictEqual({ change: 100, unplaced: 0 });
  expect([b.taxable, b.traditional]).toStrictEqual([100, 1000]);
});

// The engine: Texas, no income but the accounts, no tax (all basis and Roth), growth 10%, inflation 0.
const PLAN = {
  singlePerson: true, ageA: 70, retireAgeA: 70, lifeExpectancyA: 72, stateTax: 'tx', acaEnabled: false, ssMonthlyA: 0, medicareYearly: 0,
  pensionCoverage: 'none', pensionYearlyA: 0, tradIraA: 0, trad401kA: 0, rothIraA: 0, rothIraBasisA: 0, roth401kA: 0, taxable: 0, basisRatio: 100,
  cash: 0, cashReserve: 0, bondYears: 0, spending: 40000, cliffGuardEnabled: false, rothConvEnabled: false, dividendYield: 0, tenure: 'rent', rent: 0,
  healthcare: 0, inflation: 0, medicalInflation: 0, returnRate: 10, hysaRate: 0, withdrawalTiming: 'start',
};
const run = async (patch) => {
  const w = await world();
  await w.setState({ ...PLAN, ...patch });
  return (await engine(w)).simulateRaw();
};
const near = (a, b, label) => expect.soft(Math.abs(a - b) <= 0.01, `${label}: expected ${b}, got ${a}`).toBe(true);

it('money leaving on 1 January: the year an account runs out ends where a hand count does', async () => {
  // 30,000 in brokerage and 100,000 in Roth, 40,000 spent on 1 January: 90,000 grows to 99,000; 59,000 to 64,900; 24,900 to 27,390.
  const { rows, depletedAge } = await run({ taxable: 30000, rothIraA: 100000, rothIraBasisA: 100000 });
  near(rows[0].investable, 99000, 'year 1');
  near(rows[1].investable, 64900, 'year 2');
  near(rows[2].investable, 27390, 'year 3');
  expect(rows.map((r) => r.shortfall)).toStrictEqual([0, 0, 0]);
  expect(depletedAge).toBe(null);
  // Through the year: half of the growth on 40,000 is missed every year: 143,000 - 42,000 = 101,000; 111,100 - 42,000 = 69,100; 34,010.
  const mid = await run({ taxable: 30000, rothIraA: 100000, rothIraBasisA: 100000, withdrawalTiming: 'mid' });
  near(mid.rows[0].investable, 101000, 'mid, year 1');
  near(mid.rows[1].investable, 69100, 'mid, year 2');
  near(mid.rows[2].investable, 34010, 'mid, year 3');
});

it('the last account runs out: what the missed growth would have paid is unmet spending', async () => {
  // 100,000, 40,000 on 1 January: 66,000; 28,600; the third year has 28,600 for 40,000: 11,400 short.
  const s = await run({ rothIraA: 100000, rothIraBasisA: 100000 });
  near(s.rows[1].investable, 28600, 'year 2');
  near(s.rows[2].shortfall, 11400, 'year 3 short');
  near(s.rows[2].rothWithdrawn, 28600, 'year 3 drawn');
  near(s.rows[2].investable, 0, 'year 3 left');
  expect(s.depletedAge).toBe(72);
  // 107,000: 73,700 and 37,070 left; the third year's 40,777 after growth covers 40,000 only if the money stayed in all year: 2,930 short.
  const t = await run({ rothIraA: 107000, rothIraBasisA: 107000 });
  near(t.rows[2].shortfall, 2930, 'covered only by growth it missed');
  expect(t.depletedAge).toBe(72);
  // An owner pays it from the home, as any other need.
  const o = await run({ rothIraA: 107000, rothIraBasisA: 107000, tenure: 'own', homeValue: 300000, homeGrowth: 0, mortgage: 0, mortgagePrincipal: 0, maintenance: 0, propertyTax: 0, homeInsurance: 0 });
  near(o.rows[2].homeWithdrawn, 2930, 'from the home');
  near(o.rows[2].homeEquity, 297070, 'the home after it');
  expect(o.rows[2].shortfall).toBe(0);
  expect([o.depletedAge, o.homeDrawAge]).toStrictEqual([null, 72]);
});

it('inherited accounts pay before the home and before a shortfall', async () => {
  const w = await world();
  const { inheritedCharge } = await w.load('us/core/income/inherited.js');
  const inh = { n: 3, roth: [true, false, false], open: Uint8Array.from([1, 1, 0]), bal: Float64Array.from([10, 100, 0]) };
  const b = { inheritedTrad: 100, inheritedRoth: 10 };
  expect(inheritedCharge(inh, b, 30)).toBe(30);
  expect([b.inheritedRoth, b.inheritedTrad]).toStrictEqual([0, 80]);
  expect(inheritedCharge(inh, b, 100)).toBe(80);
  expect([b.inheritedRoth, b.inheritedTrad]).toStrictEqual([0, 0]);
});

it('a speck below zero: the inherited total is the sum of its accounts, and an empty reserve is not trimmed', async () => {
  const w = await world();
  const { trimBondReserve } = await w.load('shared/core/withdrawals/bond-ladder.js');
  const b = bal();
  trimBondReserve(b, -1e-12);
  expect(b).toStrictEqual(bal());
  // The random household 6598 cut down: two inherited accounts used up in one year, a bond cap in percent of what is left. It read NaN
  // from 92 on.
  await w.setState({
    bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 20, ageB: 66, medicalInflation: 3, returnRate: 9.4, ssMonthlyA: 0, ssMonthlyB: 0,
    otherAssets: [{ type: 'vehicle', owned: true, buyAge: 74, price: 251000, paid: 252000, growth: -0.1, depreciation: 0, carry: 1000, sell: 89, loan: 0, owner: 'joint' }],
    spendingTiers: [{ amount: 135000, startAge: 82, endAge: 90, followGrowth: true, growth: 3 }],
    oneTimeIncome: [{ amount: 118000, age: 89, flat: false, kind: 'inheritedTrad', owner: 'B', gainPct: 23 }, { amount: 14000, age: 89, flat: true, kind: 'inheritedTrad', owner: 'B', gainPct: 38 }],
  });
  const { rows } = (await engine(w)).simulateRaw();
  expect(rows.every((r) => [r.taxable, r.traditional, r.roth, r.bonds, r.cash, r.tax, r.investable, r.total, r.shortfall].every((x) => Number.isFinite(x) && x >= 0))).toBe(true);
});
