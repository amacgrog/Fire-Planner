// Months PR 2, Task 4: under the withdrawal-timing setting, deposits from month-dated pay earn from their own months' window
// (basePayTimed for the main pay by runs of months; the engine's contribution and surplus credits). Hand-computed literals for
// the helper; the engine checks compare the credit with the year's deposits within written-out tolerances (the credit is a
// difference of balance sums, not exact).
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 15;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const CHANGE = (o) => ({ name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 41, endAge: 120, ...o });

it('basePayTimed: a run of months earns its window; a plan start clips the period', async () => {
  const w = await world();
  const { basePayTimed } = await w.load('shared/core/income/income-changes.js');
  const inputs = { singlePerson: true, incomeA: 0, incomeB: 0, incomeChanges: [CHANGE({ startMonth: 10, amount: 120000 })] };
  // 120000 x 3 / 12 = 30000 over October-December: 3 / 12 of the year at "start", 1.5 / 12 at "mid"
  c.expect(basePayTimed(inputs, 'A', 41, 1, 1)).toBe(7500);
  c.expect(basePayTimed(inputs, 'A', 41, 1, 0.5)).toBe(3750);
  // a stub from November: 120000 x 2 / 12 = 20000 over the whole stub (2 / 2)
  c.expect(basePayTimed(inputs, 'A', 41, 11, 1)).toBe(20000);
});

// A single person working, everything at 8 % (stocks, bonds, cash), no inflation, every balance 0, nothing spent: year 0 has
// no income, so year 1 starts from the same (empty) balances in every run, and year 1 has no draws: its timing is credits only.
const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], incomeChanges: [] };
const BASE = {
  ...LISTS0, singlePerson: true, ageA: 40, retireAgeA: 50, lifeExpectancyA: 70,
  inflation: 0, incomeGrowth: 0, medicalInflation: 0, dividendYield: 0, hysaRate: 8, returnRate: 8, bondReturn: 8,
  stateTax: 'tx', acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false, bondYears: 0, bridgeBondYears: 0,
  guardrailsEnabled: false, incomeA: 0, healthPremiumA: 0, spending: 0, healthcare: 0, medicareYearly: 0,
  taxable: 0, cash: 0, cashReserve: 0, trad401kA: 0, tradIraA: 0, rothIraA: 0, roth401kA: 0, tenure: 'rent', rent: 0,
  maintenance: 0, mortgage: 0, mortgagePrincipal: 0, homeValue: 0, propertyTax: 0, homeInsurance: 0, k401PctA: 40, iraPctA: 0,
  catchupPctA: 0, matchA: 0, ssMonthlyA: 0, pensionYearlyA: 0, ltcEnabled: false, megaBackdoor: false, iraBackdoorA: false,
  iraBackdoorB: false,
};
const runAt = async (patch, timing) => {
  const w = await world();
  await w.setState({ ...BASE, ...patch, withdrawalTiming: timing });
  return (await engine(w)).simulateRaw().rows;
};
const deposits = (row) => row.contributions + row.employerContrib + row.reinvested + row.cashTopUp;

it("a job from October: year 1's deposits earn 3 / 12 of the year at start, half that at mid", async () => {
  const plan = { incomeChanges: [CHANGE({ startMonth: 10, amount: 120000 })] };
  const start = await runAt(plan, 'start'), mid = await runAt(plan, 'mid');
  c.expect(start[1].contributions > 0).toBe(true);
  c.expect(start[1].taxableWithdrawn + start[1].traditionalWithdrawn + start[1].rothWithdrawn + start[1].cashWithdrawn).toBe(0);
  c.expect(Math.abs(start[1].timingGrowth - 2 * mid[1].timingGrowth) <= 1e-6).toBe(true);
  c.expect(Math.abs(start[1].timingGrowth - deposits(start[1]) * 0.08 * 3 / 12) <= 1e-6).toBe(true);
});

it('the same job from January (no months) earns a full year at start', async () => {
  const start = await runAt({ incomeChanges: [CHANGE({ amount: 30000 })] }, 'start');
  c.expect(start[1].contributions > 0).toBe(true);
  c.expect(Math.abs(start[1].timingGrowth - deposits(start[1]) * 0.08) <= 1e-6).toBe(true);
});

it('a contributing wage stream from October: its contributions and the surplus earn 3 / 12 of the year at start', async () => {
  const stream = {
    name: 's', amount: 120000, startAge: 41, endAge: 45, startMonth: 10, kind: 'wages', owner: 'A', followGrowth: false, growth: 0,
    healthPremium: 0, contribute: true, deferralType: 'traditional', deferralPct: 10,
  };
  const start = await runAt({ incomeSources: [stream] }, 'start');
  c.expect(start[1].contributions > 0).toBe(true);
  c.expect(Math.abs(start[1].timingGrowth - deposits(start[1]) * 0.08 * 3 / 12) <= 1e-6).toBe(true);
});

// A couple: A's job from October, B's from January (no months), both from age 41 (year 1), each deferring into a 401(k). The
// per-account balances (accountTrace) at "start" less those at "end" are each partner's credit.
it("a couple: B's 401(k) earns a full year, A's 3 / 12 of one", async () => {
  const couple = {
    singlePerson: false, ageB: 40, retireAgeB: 50, lifeExpectancyB: 70, incomeB: 0, healthPremiumB: 0, trad401kB: 0, tradIraB: 0,
    rothIraB: 0, roth401kB: 0, k401PctB: 40, iraPctB: 0, catchupPctB: 0, matchB: 0, ssMonthlyB: 0, pensionYearlyB: 0,
    incomeChanges: [CHANGE({ startMonth: 10, amount: 120000 }), CHANGE({ owner: 'B', amount: 120000 })],
  };
  const traceAt = async (timing) => {
    const w = await world();
    await w.setState({ ...BASE, ...couple, withdrawalTiming: timing });
    return (await engine(w)).accountTrace()[1].trad;
  };
  const start = await traceAt('start'), end = await traceAt('end');
  const endA = end[0] + end[1], endB = end[2] + end[3];
  c.expect(endA > 0).toBe(true);
  c.expect(endB > 0).toBe(true);
  c.expect(Math.abs(start[2] + start[3] - endB - endB * 0.08) <= 1e-6).toBe(true);
  c.expect(Math.abs(start[0] + start[1] - endA - endA * 0.08 * 3 / 12) <= 1e-6).toBe(true);
});
