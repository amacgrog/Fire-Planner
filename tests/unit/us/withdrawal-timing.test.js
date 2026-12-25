// Withdrawal timing (US, withdrawalTiming end / mid / start): the fraction, applyWithdrawalTiming on hand-built balances (rates of
// 1/8, 1/16 and 1/32 keep every product exact, so the expected values are hand-computed literals), and the engine: 'mid' is the
// default, the setting never reaches tax or MAGI, and each kind of money is timed or not as the spec says.
import { it, expect, afterAll, vi } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';
import { usPlan } from '../helpers/us-plan.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PRE_STEP6_BOND } = require('../../helpers/pre-step6-bond.js');

const NEW_COUNT = 179;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const bal = (o = {}) => ({
  taxable: 0, taxableBasis: 0, bondTaxable: 0, bondTaxableBasis: 0, bridgeBonds: 0, traditional: 0, bondTraditional: 0,
  roth: 0, bondRoth: 0, cash: 0, ...o,
});
const wdOf = (b, o = {}) => ({
  bal: b, accts: { trad: [1, 0, 0, 0], roth: [1, 0, 0, 0] }, traditionalWithdrawn: 0, taxableWithdrawn: 0, rothWithdrawn: 0,
  cashWithdrawn: 0, cashKept: 0, inheritedRothWithdrawn: 0, bondTraditionalWithdrawn: 0, bondTaxableWithdrawn: 0, bondRothWithdrawn: 0, ...o,
});
const NO_ACCT = { trad: [0, 0, 0, 0], roth: [0, 0, 0, 0] };
// applyWithdrawalTiming(wd, f, stockReturn, bondReturn, hysa, rmd, inhTrad, cashIn, bondsIn, taxableIn, acct, bdA, bdB)
const R = 0.125, BR = 0.0625, H = 0.03125;
const loadFns = async () => {
  const w = await world();
  return { ...(await w.load('us/core/projection/balances.js')), ...(await w.load('shared/core/projection/withdrawal-timing.js')) };
};

it('the fraction: end 0, mid 0.5, start 1, anything else 0', async () => {
  const { withdrawalTimingFraction } = await loadFns();
  c.expect(withdrawalTimingFraction('end')).toBe(0);
  c.expect(withdrawalTimingFraction('mid')).toBe(0.5);
  c.expect(withdrawalTimingFraction('start')).toBe(1);
  c.expect(withdrawalTimingFraction(undefined)).toBe(0);
  c.expect(withdrawalTimingFraction('later')).toBe(0);
});

it('a taxable draw misses f of a year of the stock return; the basis stays', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  for (const [f, want] of [[0.5, 993.75], [1, 987.5]]) {
    const b = bal({ taxable: 1000, taxableBasis: 500 });
    const g = applyWithdrawalTiming(wdOf(b, { taxableWithdrawn: 100 }), f, R, BR, H, 0, 0, 0, 0, 0, NO_ACCT, 0, 0);
    c.expect(b.taxable).toBe(want);
    c.expect(b.taxableBasis).toBe(500);
    c.expect(g).toBe(want - 1000);
  }
});

it('a traditional pool: the RMD is not timed, the stock and bond draws each at their own rate', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ traditional: 800, bondTraditional: 200 });
  // 150 drawn: 30 RMD, 40 from bonds, 80 from stocks. Stocks lose 80 * 1/8 * 1/2 = 5, bonds 40 * 1/16 * 1/2 = 1.25.
  const g = applyWithdrawalTiming(wdOf(b, { traditionalWithdrawn: 150, bondTraditionalWithdrawn: 40 }), 0.5, R, BR, H, 30, 0, 0, 0, 0, NO_ACCT, 0, 0);
  c.expect(b.traditional).toBe(795);
  c.expect(b.bondTraditional).toBe(198.75);
  c.expect(g).toBe(-6.25);
});

// Follow-up C: the part of the RMD that paid for spending is timed (rmdSpentStock, rmdSpentBond); the reinvested part is not.
it('the spent part of the RMD: stock and bond parts each at their own rate', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ traditional: 800, bondTraditional: 200 });
  // 30 RMD, 24 of it spent: 16 came from stocks, 8 from bonds. Stocks lose 16 * 1/8 * 1/2 = 1, bonds 8 * 1/16 * 1/2 = 0.25.
  const g = applyWithdrawalTiming(wdOf(b, { traditionalWithdrawn: 30 }), 0.5, R, BR, H, 30, 0, 0, 0, 0, NO_ACCT, 0, 0, 16, 8);
  c.expect(b.traditional).toBe(799);
  c.expect(b.bondTraditional).toBe(199.75);
  c.expect(g).toBe(-1.25);
});

it('a down year: the spent RMD avoided part of the loss', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ traditional: 800 });
  const g = applyWithdrawalTiming(wdOf(b, { traditionalWithdrawn: 32 }), 0.5, -R, BR, H, 32, 0, 0, 0, 0, NO_ACCT, 0, 0, 32, 0);
  c.expect(b.traditional).toBe(802);
  c.expect(g).toBe(2);
});

it('no stock traditional left: the stock part of the loss carries to taxable stock, then Roth stock, never to bonds', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  // Stock loss 16 * 1/8 * 1/2 = 1 (no stock traditional left), bond loss 8 * 1/16 * 1/2 = 0.25 (the bond bucket's own part only).
  const b = bal({ traditional: 0, bondTraditional: 200, taxable: 100, taxableBasis: 100 });
  const g = applyWithdrawalTiming(wdOf(b, { traditionalWithdrawn: 30 }), 0.5, R, BR, H, 30, 0, 0, 0, 0, NO_ACCT, 0, 0, 16, 8);
  c.expect(b.traditional).toBe(0);
  c.expect(b.bondTraditional).toBe(199.75);
  c.expect(b.taxable).toBe(99);
  c.expect(b.taxableBasis).toBe(99);
  c.expect(g).toBe(-1.25);
  // Taxable holds 0.5 of it: the other 0.5 from Roth stock.
  const b2 = bal({ traditional: 0, bondTraditional: 200, taxable: 0.5, taxableBasis: 0, roth: 50 });
  const g2 = applyWithdrawalTiming(wdOf(b2, { traditionalWithdrawn: 30 }), 0.5, R, BR, H, 30, 0, 0, 0, 0, NO_ACCT, 0, 0, 16, 8);
  c.expect(b2.taxable).toBe(0);
  c.expect(b2.roth).toBe(49.5);
  c.expect(b2.bondTraditional).toBe(199.75);
  c.expect(g2).toBe(-1.25);
});

it('withdrawRequiredDistributions returns the stock part', async () => {
  const { withdrawRequiredDistributions } = await loadFns();
  const b = bal({ traditional: 20, bondTraditional: 100 });
  c.expect(withdrawRequiredDistributions(b, 50)).toBe(20);
  c.expect(b.traditional).toBe(0);
  c.expect(b.bondTraditional).toBe(70);
});

it('inheritedTimingLoss: each open inherited traditional account loses its spent draw; a Roth or closed account nothing', async () => {
  const w = await world();
  const { inheritedTimingLoss } = await w.load('us/core/income/inherited.js');
  const inh = {
    n: 3, roth: [false, true, false], open: Uint8Array.from([1, 1, 0]),
    bal: Float64Array.from([1000, 500, 0]), draw: Float64Array.from([64, 64, 64]),
  };
  const b = { inheritedTrad: 1000 };
  // share 1/2, rate 1/16: account 0 loses 64 * 1/2 * 1/16 = 2.
  const g = inheritedTimingLoss(inh, b, 0.5, 0.0625);
  c.expect(inh.bal[0]).toBe(998);
  c.expect(inh.bal[1]).toBe(500);
  c.expect(inh.bal[2]).toBe(0);
  c.expect(b.inheritedTrad).toBe(998);
  c.expect(g).toBe(-2);
  // A down year credits it back.
  const g2 = inheritedTimingLoss(inh, b, 0.5, -0.0625);
  c.expect(inh.bal[0]).toBe(1000);
  c.expect(g2).toBe(2);
});

it('a Roth draw at start: a full year; the inherited Roth and traditional last-resort draws are not timed', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ roth: 600, traditional: 600 });
  applyWithdrawalTiming(wdOf(b, { rothWithdrawn: 90, inheritedRothWithdrawn: 30, traditionalWithdrawn: 100 }), 1, R, BR, H, 0, 100, 0, 0, 0, NO_ACCT, 0, 0);
  c.expect(b.roth).toBe(592.5);
  c.expect(b.traditional).toBe(600);
  const b2 = bal({ roth: 600, bondRoth: 100 });
  applyWithdrawalTiming(wdOf(b2, { rothWithdrawn: 40, bondRothWithdrawn: 40 }), 1, R, BR, H, 0, 0, 0, 0, 0, NO_ACCT, 0, 0);
  c.expect(b2.roth).toBe(600);
  c.expect(b2.bondRoth).toBe(97.5);
});

it('a down year: the draw avoided part of the loss (a credit back)', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ taxable: 1000, taxableBasis: 500 });
  const g = applyWithdrawalTiming(wdOf(b, { taxableWithdrawn: 100 }), 0.5, -0.25, BR, H, 0, 0, 0, 0, 0, NO_ACCT, 0, 0);
  c.expect(b.taxable).toBe(1012.5);
  c.expect(b.taxableBasis).toBe(500);
  c.expect(g).toBe(12.5);
});

it('a pool the loss would take below zero floors at 0, and its basis with it', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ taxable: 4, taxableBasis: 500 });
  const g = applyWithdrawalTiming(wdOf(b, { taxableWithdrawn: 100 }), 1, R, BR, H, 0, 0, 0, 0, 0, NO_ACCT, 0, 0);
  c.expect(b.taxable).toBe(0);
  c.expect(b.taxableBasis).toBe(0);
  c.expect(g).toBe(-4);
});

it('an account emptied by its draw: the loss it cannot take comes out of the next stock account', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  // 100 drawn at 1/8 for a whole year is 12.5; taxable holds 4, traditional gives the other 8.5.
  const b = bal({ taxable: 4, taxableBasis: 4, traditional: 800, roth: 50 });
  c.expect(applyWithdrawalTiming(wdOf(b, { taxableWithdrawn: 100 }), 1, R, BR, H, 0, 0, 0, 0, 0, NO_ACCT, 0, 0)).toBe(-12.5);
  c.expect(b.taxable).toBe(0);
  c.expect(b.traditional).toBe(791.5);
  c.expect(b.roth).toBe(50);
  // Traditional holds 2 of it: the last 6.5 from Roth.
  const b2 = bal({ taxable: 4, traditional: 2, roth: 50 });
  c.expect(applyWithdrawalTiming(wdOf(b2, { taxableWithdrawn: 100 }), 1, R, BR, H, 0, 0, 0, 0, 0, NO_ACCT, 0, 0)).toBe(-12.5);
  c.expect(b2.traditional).toBe(0);
  c.expect(b2.roth).toBe(43.5);
  // An emptied bond bucket (100 at 1/16: 6.25) is paid from stock, never from another bond bucket.
  const b3 = bal({ bondTraditional: 0, bondTaxable: 90, traditional: 100 });
  applyWithdrawalTiming(wdOf(b3, { traditionalWithdrawn: 100, bondTraditionalWithdrawn: 100 }), 1, R, BR, H, 0, 0, 0, 0, 0, NO_ACCT, 0, 0);
  c.expect(b3.traditional).toBe(93.75);
  c.expect(b3.bondTaxable).toBe(90);
});

it('bond taxable draws at the bond rate; the bridge counter moves in proportion', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ bondTaxable: 400, bondTaxableBasis: 400, bridgeBonds: 100, taxable: 500, taxableBasis: 500 });
  applyWithdrawalTiming(wdOf(b, { taxableWithdrawn: 80, bondTaxableWithdrawn: 80 }), 0.5, R, BR, H, 0, 0, 0, 0, 0, NO_ACCT, 0, 0);
  c.expect(b.bondTaxable).toBe(397.5);
  c.expect(b.bondTaxableBasis).toBe(397.5);
  c.expect(b.bridgeBonds).toBe(99.375);
  c.expect(b.taxable).toBe(500);
});

it('cash: a draw misses the HYSA rate, the fill proceeds kept as cash earn it', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ cash: 1000 });
  applyWithdrawalTiming(wdOf(b, { cashWithdrawn: 200, cashKept: 100 }), 0.5, R, BR, H, 0, 0, 0, 0, 0, NO_ACCT, 0, 0);
  // -200 / 64 + 100 / 64
  c.expect(b.cash).toBe(998.4375);
});

it('surplus deposits earn f of a year at their own rate, without basis', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ cash: 1000, bondTaxable: 100, bondTaxableBasis: 100, taxable: 1000, taxableBasis: 1000 });
  const g = applyWithdrawalTiming(wdOf(b), 0.5, R, BR, H, 0, 0, 64, 32, 128, NO_ACCT, 0, 0);
  c.expect(b.cash).toBe(1001);
  c.expect(b.bondTaxable).toBe(101);
  c.expect(b.bondTaxableBasis).toBe(100);
  c.expect(b.taxable).toBe(1008);
  c.expect(b.taxableBasis).toBe(1000);
  c.expect(g).toBe(10);
});

it('a contribution earns f of a year in its own account; the backdoor dollars earn nothing', async () => {
  const { applyWithdrawalTiming } = await loadFns();
  const b = bal({ traditional: 1000, roth: 400 });
  const wd = wdOf(b, { accts: { trad: [0.5, 0.5, 0, 0], roth: [0, 0, 1, 0] } });
  // traditional: 80 to IRA A (all backdoor), 160 to 401(k) A: 160 / 16 = 10. Roth: 32 to Roth IRA B: 2.
  const g = applyWithdrawalTiming(wd, 0.5, R, BR, H, 0, 0, 0, 0, 0, { trad: [80, 160, 0, 0], roth: [0, 0, 32, 0] }, 80, 0);
  c.expect(b.traditional).toBe(1010);
  c.expect(wd.accts.trad[0]).toBe(500 / 1010);
  c.expect(wd.accts.trad[1]).toBe(510 / 1010);
  c.expect(b.roth).toBe(402);
  c.expect(wd.accts.roth[2]).toBe(1);
  c.expect(g).toBe(12);
});

// The engine. A retired single person in Texas, all in taxable stock with full basis: no income tax on the draws, so year 0's
// balance difference is the timing alone.
const RETIRED = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 75, stateTax: 'tx', acaEnabled: false, ssMonthlyA: 0,
  pensionCoverage: 'none', pensionYearlyA: 0, tradIraA: 0, trad401kA: 0, rothIraA: 0, roth401kA: 0, taxable: 1000000, basisRatio: 100,
  cash: 0, cashReserve: 0, bondYears: 0, spending: 40000, cliffGuardEnabled: false,
};
const runAt = async (patch, timing) => {
  const w = await world();
  await w.setState(timing === undefined ? patch : { ...patch, withdrawalTiming: timing });
  const e = await engine(w);
  return e.simulateRaw().rows;
};

// The default is 'mid' (since the follow-up PR A): a state with no key runs at 'mid' and its rows carry timingGrowth; 'end' (the
// planner's behavior before the setting) carries no timing field. Its bit-identity with the code before the feature rests on the
// 'end'-pinned suites and the snapshot check recorded in the baselines commit.
it("the default is 'mid': a state with no key gives the mid rows; 'end' has no timingGrowth field", async () => {
  const none = await runAt(RETIRED), mid = await runAt(RETIRED, 'mid'), end = await runAt(RETIRED, 'end');
  c.expect(none).toStrictEqual(mid);
  c.expect(none[0].timingGrowth < 0).toBe(true);
  c.expect('timingGrowth' in end[0]).toBe(false);
});

it('mid and start: the same draws and tax in year 0, the end balance lower by the timing (start twice mid)', async () => {
  const end = await runAt(RETIRED, 'end'), mid = await runAt(RETIRED, 'mid'), start = await runAt(RETIRED, 'start');
  for (const k of ['taxableWithdrawn', 'traditionalWithdrawn', 'tax', 'magiProxy', 'expenses']) {
    c.expect(mid[0][k]).toBe(end[0][k]);
    c.expect(start[0][k]).toBe(end[0][k]);
  }
  c.expect(mid[0].timingGrowth < 0).toBe(true);
  // Each is a difference of two sums, rounded once each: within a cent of twice mid's.
  c.expect(Math.abs(start[0].timingGrowth - 2 * mid[0].timingGrowth) <= 0.01).toBe(true);
  // One subtraction apart (the balance and the growth are each rounded once): within a cent.
  c.expect(Math.abs(end[0].taxable + mid[0].timingGrowth - mid[0].taxable) <= 0.01).toBe(true);
  c.expect(mid[mid.length - 1].investable < end[end.length - 1].investable).toBe(true);
  c.expect(start[start.length - 1].investable < mid[mid.length - 1].investable).toBe(true);
});

it('a working year: contributions and the saved surplus earn the timing credit', async () => {
  const working = {
    singlePerson: true, ageA: 40, retireAgeA: 50, lifeExpectancyA: 80, stateTax: 'tx', incomeA: 150000, spending: 50000,
    taxable: 100000, basisRatio: 100, cash: 0, cashReserve: 0, trad401kA: 100000, tradIraA: 0, rothIraA: 0, roth401kA: 0,
  };
  const end = await runAt(working, 'end'), mid = await runAt(working, 'mid');
  c.expect(end[0].contributions > 0).toBe(true);
  c.expect(end[0].reinvested > 0).toBe(true);
  c.expect(mid[0].timingGrowth > 0).toBe(true);
  c.expect(mid[0].traditional > end[0].traditional).toBe(true);
  c.expect(mid[0].taxable > end[0].taxable).toBe(true);
  c.expect(mid[0].tax).toBe(end[0].tax);
});

it('an RMD-funded surplus year: nothing from the RMD is timed', async () => {
  // 80, all traditional, spending well under the RMD: the surplus is RMD money, so nothing is credited or lost.
  const rmdYear = {
    singlePerson: true, ageA: 80, retireAgeA: 60, lifeExpectancyA: 85, stateTax: 'tx', ssMonthlyA: 3000, ssStartAgeA: 70,
    trad401kA: 2000000, tradIraA: 0, rothIraA: 0, roth401kA: 0, taxable: 0, cash: 0, cashReserve: 0, spending: 20000,
  };
  // Follow-up C: the part of the RMD that paid for the year's spending is timed; the reinvested part is not.
  const end = await runAt(rmdYear, 'end'), mid = await runAt(rmdYear, 'mid');
  c.expect(mid[0].rmd > 0).toBe(true);
  c.expect(mid[0].traditionalWithdrawn).toBe(mid[0].rmd);
  // Precondition: part of the RMD is spent (what was reinvested or kept is under the RMD).
  c.expect(end[0].reinvested + end[0].cashTopUp < end[0].rmd).toBe(true);
  c.expect(mid[0].timingGrowth < 0).toBe(true);
  // The timing is the whole difference in the year-0 investable balance (each side rounded once: within two cents).
  c.expect(Math.abs(end[0].investable + mid[0].timingGrowth - mid[0].investable) <= 0.02).toBe(true);
});

it('a surplus covering the whole RMD: nothing from the RMD is timed, only the income surplus is credited', async () => {
  const surplus = {
    singlePerson: true, ageA: 80, retireAgeA: 60, lifeExpectancyA: 85, stateTax: 'tx', ssMonthlyA: 9000, ssStartAgeA: 70,
    trad401kA: 1000000, tradIraA: 0, rothIraA: 0, roth401kA: 0, taxable: 0, cash: 0, cashReserve: 0, spending: 1000,
  };
  const end = await runAt(surplus, 'end'), mid = await runAt(surplus, 'mid');
  c.expect(end[0].rmd > 0).toBe(true);
  // Precondition: flow >= rmd (the reinvested and kept surplus is at least the RMD).
  c.expect(end[0].reinvested + end[0].cashTopUp >= end[0].rmd).toBe(true);
  c.expect(mid[0].timingGrowth >= 0).toBe(true);
});

// An 80-year-old with a 10-year inherited IRA received two years ago (age 78; tax year 2026, so 2024: not a stretch row) and
// spending above Social Security, the RMD and the scheduled draw: a deficit year, so all of both December draws are spent.
const INHERITED_DEFICIT = {
  singlePerson: true, ageA: 80, retireAgeA: 60, lifeExpectancyA: 90, stateTax: 'tx', ssMonthlyA: 2000, ssStartAgeA: 70,
  trad401kA: 500000, tradIraA: 0, rothIraA: 0, roth401kA: 0, taxable: 1000000, basisRatio: 100, cash: 0, cashReserve: 0,
  spending: 200000, oneTimeIncome: [{ age: 78, amount: 300000, kind: 'inheritedTrad', owner: 'A' }],
};
it('a deficit year with an inherited draw: both December draws are timed', async () => {
  const end = await runAt(INHERITED_DEFICIT, 'end'), mid = await runAt(INHERITED_DEFICIT, 'mid');
  c.expect(mid[0].inheritedDraw > 0).toBe(true);
  c.expect(mid[0].rmd > 0).toBe(true);
  c.expect(end[0].reinvested + end[0].cashTopUp).toBe(0);
  c.expect(mid[0].timingGrowth < 0).toBe(true);
  c.expect(mid[0].inheritedTrad < end[0].inheritedTrad).toBe(true);
  c.expect(mid[0].traditional < end[0].traditional).toBe(true);
  c.expect(mid[0].tax).toBe(end[0].tax);
  c.expect(mid[0].traditionalWithdrawn).toBe(end[0].traditionalWithdrawn);
  c.expect(Math.abs(end[0].investable + mid[0].timingGrowth - mid[0].investable) <= 0.02).toBe(true);
});

it("the deadline year: a closed inherited account's part is not dropped", async () => {
  // Received at 74 (2020 at tax year 2026: a 10-year row, not a stretch one), so year 4 is its deadline: inheritedApply draws the
  // whole grown balance and closes it. No own traditional account (no RMD), no bonds, no cash: year 4's only timed money is the
  // brokerage draw and the inherited draw, all spent (a deficit year, share 1), each at 1/16 * 1/2. Without the carry to taxable the
  // closed account's part would be missing (thousands of dollars).
  const patch = {
    ...INHERITED_DEFICIT, trad401kA: 0, bondYears: 0, returnRate: 6.25,
    oneTimeIncome: [{ age: 74, amount: 300000, kind: 'inheritedTrad', owner: 'A' }],
  };
  const mid = await runAt(patch, 'mid');
  c.expect(mid[4].inheritedDraw > 0).toBe(true);
  c.expect(mid[4].inheritedTrad).toBe(0);
  c.expect(mid[4].rmd).toBe(0);
  c.expect(mid[4].reinvested + mid[4].cashTopUp).toBe(0);
  const want = -(mid[4].taxableWithdrawn + mid[4].inheritedDraw) * 0.03125;
  // Each row figure is rounded to the cent: within two cents.
  c.expect(Math.abs(mid[4].timingGrowth - want) <= 0.02).toBe(true);
});

it('the December draws never reach the passes: year 0 tax, MAGI and draws are the same at every value', async () => {
  for (const patch of [INHERITED_DEFICIT]) {
    const end = await runAt(patch, 'end'), mid = await runAt(patch, 'mid'), start = await runAt(patch, 'start');
    for (const k of ['tax', 'magiProxy', 'rmd', 'inheritedDraw', 'traditionalWithdrawn']) {
      c.expect(mid[0][k]).toBe(end[0][k]);
      c.expect(start[0][k]).toBe(end[0][k]);
    }
  }
});

it('a Roth conversion year: the conversion is not timed', async () => {
  const conv = {
    singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, stateTax: 'tx', acaEnabled: false, ssMonthlyA: 0,
    tradIraA: 0, trad401kA: 1000000, rothIraA: 0, roth401kA: 0, taxable: 400000, basisRatio: 100, cash: 0, cashReserve: 0,
    spending: 40000, rothConvEnabled: true, rothConvStartAge: 60, rothConvEndAge: 62, rothConvBracket: 22, cliffGuardEnabled: false,
  };
  const end = await runAt(conv, 'end'), mid = await runAt(conv, 'mid');
  c.expect(end[0].conversionAmount > 0).toBe(true);
  c.expect(mid[0].conversionAmount).toBe(end[0].conversionAmount);
  c.expect(mid[0].tax).toBe(end[0].tax);
  c.expect(mid[0].magiProxy).toBe(end[0].magiProxy);
  // The traditional pool only lost the draw's share (none here: the spending came from taxable), so it ends where 'end' ends.
  c.expect(end[0].traditionalWithdrawn - end[0].rmd).toBe(0);
  c.expect(mid[0].traditional).toBe(end[0].traditional);
  c.expect(mid[0].taxable < end[0].taxable).toBe(true);
});

it("normalization keeps the three values and maps a junk value or a missing key to the default 'mid'", async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  c.expect(normalizeState({ withdrawalTiming: 'mid' }).withdrawalTiming).toBe('mid');
  c.expect(normalizeState({ withdrawalTiming: 'start' }).withdrawalTiming).toBe('start');
  c.expect(normalizeState({ withdrawalTiming: 'end' }).withdrawalTiming).toBe('end');
  c.expect(normalizeState({ withdrawalTiming: 'later' }).withdrawalTiming).toBe('mid');
  c.expect(normalizeState({}).withdrawalTiming).toBe('mid');
});

// ss-claim-basis.test.js's RETIREE: its stored-plan fingerprint before the default became 'mid' was '47067756' (recorded on the
// pre-flip build; the literal that suite pins at 'end').
const FP_RETIREE = {
  singlePerson: true, ageA: 65, retireAgeA: 65, lifeExpectancyA: 90, incomeA: 0, spending: 40000, taxable: 800000, cash: 30000,
  inflation: 0, ssMonthlyA: 2000, ssStartAgeA: 65, stateTax: 'tx', acaEnabled: false, healthcare: 0, rothConvEnabled: false,
  // picked and recorded at the old default of 5 reserve years (bond reserve Step 0b)
  // the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)
  ...PRE_STEP6_BOND,
  bondYears: 5,
};
it("the Monte Carlo seed is the same at every value; the fingerprint counts the key away from 'end', so the default moved it", async () => {
  const w = await world();
  const s = await w.setState(FP_RETIREE);
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  const seed = monteCarloSeed(2026, 500, s);
  c.expect(monteCarloSeed(2026, 500, { ...s, withdrawalTiming: 'end' })).toBe(seed);
  c.expect(monteCarloSeed(2026, 500, { ...s, withdrawalTiming: 'start' })).toBe(seed);
  // plan-optimizer.js sits in the UI tree: its imports look elements up at load, so give them an empty document.
  vi.stubGlobal('document', { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} });
  try {
    const { storedPlanFingerprint } = await w.load('us/ui/results/plan-optimizer.js');
    // 'end' gives the pre-flip fingerprint back: a plan applied before the flip reads fresh again once End of year is picked.
    c.expect(storedPlanFingerprint({ ...s, withdrawalTiming: 'end' })).toBe('47067756');
    // The default ('mid') is in the hash: a plan applied before the flip (madeFor '47067756') now reads "computed for different inputs".
    c.expect(s.withdrawalTiming).toBe('mid');
    c.expect(storedPlanFingerprint(s) === '47067756').toBe(false);
    const { withdrawalTiming, ...noKey } = s;
    c.expect(storedPlanFingerprint(noKey)).toBe(storedPlanFingerprint(s));
    c.expect(storedPlanFingerprint({ ...s, withdrawalTiming: 'start' }) !== storedPlanFingerprint(s)).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('historical and Monte Carlo runs take the setting: success at mid is no higher than at end', async () => {
  const lean = { ...RETIRED, spending: 50000, lifeExpectancyA: 90 };
  const at = async (timing) => {
    const w = await world();
    await w.setState({ ...lean, withdrawalTiming: timing });
    const e = await engine(w);
    const cycles = e.runHistoricalCyclesRaw();
    return { hist: cycles.successRate, mc: e.monteCarloSummary(200).successRate, growth0: cycles.cycles[0].rows[0].timingGrowth, growth3: cycles.cycles[0].rows[3].timingGrowth };
  };
  const end = await at('end'), mid = await at('mid');
  c.expect(mid.hist <= end.hist).toBe(true);
  c.expect(mid.mc <= end.mc).toBe(true);
  // The setting reaches the historical engine: the 1928 cycle's first year (up) loses growth on the draw, its fourth (1931, down)
  // gets part of the loss back, and an 'end' row carries no timing field.
  c.expect(mid.growth0 < 0 && mid.growth3 > 0).toBe(true);
  c.expect(end.growth0).toBe(undefined);
});

it('with the cliff plan and conversions on, year 0 converges to the same tax, MAGI, conversion and draws at every value', async () => {
  const plan = {
    singlePerson: false, ageA: 58, ageB: 58, retireAgeA: 58, retireAgeB: 58, lifeExpectancyA: 80, lifeExpectancyB: 80, stateTax: 'ma',
    incomeA: 0, incomeB: 0, ssMonthlyA: 0, ssMonthlyB: 0, tradIraA: 0, trad401kA: 400000, trad401kB: 300000, rothIraA: 50000,
    rothIraB: 0, roth401kA: 0, roth401kB: 0, taxable: 300000, basisRatio: 60, cash: 30000, cashReserve: 20000, bondYears: 3,
    spending: 70000, acaEnabled: true, cliffGuardEnabled: true, rothConvEnabled: true, rothConvStartAge: 58, rothConvEndAge: 64,
    rothConvBracket: 12,
  };
  const end = await runAt(plan, 'end'), mid = await runAt(plan, 'mid'), start = await runAt(plan, 'start');
  for (const k of ['tax', 'magiProxy', 'conversionAmount', 'traditionalWithdrawn', 'taxableWithdrawn', 'rothWithdrawn']) {
    c.expect(mid[0][k]).toBe(end[0][k]);
    c.expect(start[0][k]).toBe(end[0][k]);
  }
});

// The plan-level suites pin 'end' (their households were picked for a property under it), so one replay invariant runs at the
// default: apply of choose's own intents reproduces choose, row for row, for PLAN_G58 (its ACA stay-unders) at 'mid'.
it("at the default 'mid', apply of choose's intents reproduces choose (PLAN_G58)", async () => {
  const { PLAN_G58 } = require('../../helpers/plan-households.js');
  const w = await world();
  await w.setState({ ...PRE_STEP6_BOND, ...PLAN_G58, withdrawalTiming: 'mid' }); // the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)
  const { makePlan } = await w.load('us/core/cliff-plan/plan-shape.js');
  const P = await usPlan(w);
  const chosen = P.runPlanMode({ planMode: 'choose', plan: makePlan({}) });
  c.expect(Object.keys(chosen.intents).length > 0).toBe(true);
  c.expect(chosen.rows[0].timingGrowth !== undefined).toBe(true);
  const applied = P.runPlanMode({ planMode: 'apply', plan: makePlan({ intents: chosen.intents, family: 'all' }) });
  c.expect(applied.rows).toStrictEqual(chosen.rows);
  c.expect(applied.depletedAge).toBe(chosen.depletedAge);
  c.expect(applied.homeDrawAge).toBe(chosen.homeDrawAge);
});

// The same invariant on a sample of the scan grid at the default (the grid pins 'end' for its property suites): four households,
// conversions on, every 96th of the 384.
it("at the default 'mid', apply of choose's intents reproduces choose on a scan-grid sample", async () => {
  const { scanHouseholds } = await import('../helpers/scan-grid.mjs');
  const sample = scanHouseholds({ conversions: true, timing: 'mid' }).filter((_, i) => i % 96 === 0);
  c.expect(sample.length).toBe(4);
  for (const h of sample) {
    const w = await world();
    await w.setState(h.patch);
    const { makePlan } = await w.load('us/core/cliff-plan/plan-shape.js');
    const P = await usPlan(w);
    const chosen = P.runPlanMode({ planMode: 'choose', plan: makePlan({}) });
    c.expect(chosen.rows[0].timingGrowth !== undefined, h.name).toBe(true);
    const applied = P.runPlanMode({ planMode: 'apply', plan: makePlan({ intents: chosen.intents, family: 'all' }) });
    c.expect(applied.rows, h.name).toStrictEqual(chosen.rows);
  }
});
