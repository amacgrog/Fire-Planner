// Months PR 1, Task 6: the stub year records no baseline. A plan retired now with a start month records year 1's draw as
// firstWithdrawal (year 0's is a part of a year); without the month it records year 0's. The whole run's figure is checked
// as a written-out range (rule 2), and the stub's against it in the same process.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [] };
const BASE = {
  ...LISTS0, singlePerson: true, province: 'on', ageA: 50, retireAgeA: 50, lifeExpectancyA: 60,
  inflation: 0, incomeGrowth: 0, medicalInflation: 0, dividendYield: 0, hysaRate: 0, returnRate: 0, bondReturn: 0, bondYears: 0,
  guardrailsEnabled: true, incomeA: 0, healthPremiumA: 0, spending: 12000, healthcare: 0, taxable: 0, basisRatio: 100, cash: 1048576,
  cashReserve: 0, traditional: 0, roth: 0, fhsa: 0, tenure: 'rent', rent: 0, maintenance: 0, mortgage: 0, mortgagePrincipal: 0,
  homeValue: 0, propertyTax: 0, homeInsurance: 0, rrspPctA: 0, tfsaPctA: 0, fhsaPctA: 0, matchA: 0, cppMonthlyA: 0,
  oasMonthlyA: 0, pensionCoverage: 'none', pensionYearlyA: 0, ltcEnabled: false, meltdownEnabled: false, pensionSplitEnabled: false,
};
async function runOf(patch) {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  return (await engine(w)).simulateRaw();
}

it('a plan retired now: firstWithdrawal is year 1 with a start month, year 0 without', async () => {
  const stub = await runOf({ planStartMonth: 12 });
  const whole = await runOf({});
  // Ontario's income-tested credits trim the 12000 a little: a written-out range for the whole run's year-0 draw, then the
  // stub's compared with it in the same process.
  expect(whole.firstWithdrawal > 11000 && whole.firstWithdrawal < 12000).toBe(true);
  expect(stub.rows[0].share).toBe(1 / 12);
  expect(stub.rows[0].baseSpend).toBe(1000);
  expect(stub.firstWithdrawal).toBe(whole.firstWithdrawal);
});


it('a fractional retirement age: firstWithdrawal is the first whole retired year', async () => {
  // Retiring at 52.5 from 50: years 0-2 are working (age 52 < 52.5), year 3 is the first retired year, as for a retirement at
  // 53. Rows carry whole years, so a lookup at year 2.5 never matched and firstWithdrawal stayed 0.
  const half = await runOf({ retireAgeA: 52.5 });
  const whole = await runOf({ retireAgeA: 53 });
  expect(whole.firstWithdrawal > 11000 && whole.firstWithdrawal < 12000).toBe(true);
  expect(half.firstWithdrawal).toBe(whole.firstWithdrawal);
});
