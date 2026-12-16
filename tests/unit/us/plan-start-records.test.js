// Months PR 1, Task 6: the stub year records no baseline. A plan retired now with a start month records year 1's draw as
// firstWithdrawal (year 0's is a part of a year); without the month it records year 0's. Hand-computed figures (rule 6).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], incomeChanges: [] };
const BASE = {
  ...LISTS0, singlePerson: true, ageA: 50, retireAgeA: 50, lifeExpectancyA: 60,
  inflation: 0, incomeGrowth: 0, medicalInflation: 0, withdrawalTiming: 'end', dividendYield: 0, hysaRate: 0, returnRate: 0,
  bondReturn: 0, stateTax: 'tx', acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false, bondYears: 0,
  bridgeBondYears: 0, guardrailsEnabled: true, incomeA: 0, healthPremiumA: 0, spending: 12000, healthcare: 0, medicareYearly: 0,
  taxable: 0, cash: 1048576, cashReserve: 0, trad401kA: 0, tradIraA: 0, rothIraA: 0, roth401kA: 0, tenure: 'rent', rent: 0,
  maintenance: 0, mortgage: 0, mortgagePrincipal: 0, homeValue: 0, propertyTax: 0, homeInsurance: 0, k401PctA: 0, iraPctA: 0,
  catchupPctA: 0, matchA: 0, ssMonthlyA: 0, pensionYearlyA: 0, ltcEnabled: false,
};
async function runOf(patch) {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  return (await engine(w)).simulateRaw();
}

it('a plan retired now: firstWithdrawal is year 1 with a start month, year 0 without', async () => {
  const stub = await runOf({ planStartMonth: 12 });
  const whole = await runOf({});
  expect(whole.firstWithdrawal).toBe(12000);
  expect(stub.rows[0].share).toBe(1 / 12);
  expect(stub.rows[0].baseSpend).toBe(1000);
  expect(stub.firstWithdrawal).toBe(12000);
});

it('a fractional retirement age: firstWithdrawal is the first whole retired year', async () => {
  // Retiring at 52.5 from 50: years 0-2 are working (age 52 < 52.5), year 3 is the first retired year. Rows carry whole years,
  // so a lookup at year 2.5 never matched and firstWithdrawal stayed 0.
  const half = await runOf({ retireAgeA: 52.5 });
  expect(half.firstWithdrawal).toBe(12000);
});

it('a fractional current age: firstWithdrawal is the year the loop first sees retired', async () => {
  // 32.2 - 20.2 is 12.000000000000004, while the loop's age (20.2 counted up by one a year) reaches 32.2 exactly in year 12:
  // year 12 is the first retired year, as for 20 retiring at 32. Inflation makes year 13's draw differ from year 12's.
  const frac = await runOf({ ageA: 20.2, retireAgeA: 32.2, inflation: 2 });
  const whole = await runOf({ ageA: 20, retireAgeA: 32, inflation: 2 });
  expect(frac.rows[12].age).toBe(32.2);
  expect(frac.firstWithdrawal).toBe(whole.firstWithdrawal);
});
