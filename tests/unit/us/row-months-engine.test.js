// Months PR 2, Task 3: the US engine reads row months. A month-dated side-income stream pays its months of each year (the
// return carries all of the year's months, the cash the months after the plan start, a wage row's months before the start are
// withheld); the base pay is weighted by month in a year an income change starts or ends by month; the unemployment benefit
// runs from its start month and spills into the next year; a stub year's contributions are priced on the annualized stub pay.
// Hand-computed figures or same-process comparisons (rule 6).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], incomeChanges: [] };
// A single person retired at 50 with everything in cash (no withdrawal is taxed): no inflation, no growth, no yield, the old timing.
const BASE = {
  ...LISTS0, singlePerson: true, ageA: 50, retireAgeA: 50, lifeExpectancyA: 60,
  inflation: 0, incomeGrowth: 0, medicalInflation: 0, withdrawalTiming: 'end', dividendYield: 0, hysaRate: 0, returnRate: 0,
  bondReturn: 0, stateTax: 'tx', acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false, bondYears: 0,
  bridgeBondYears: 0, guardrailsEnabled: false, incomeA: 0, healthPremiumA: 0, spending: 16384, healthcare: 0, medicareYearly: 0,
  taxable: 0, cash: 1048576, cashReserve: 0, trad401kA: 0, tradIraA: 0, rothIraA: 0, roth401kA: 0, tenure: 'rent', rent: 0,
  maintenance: 0, mortgage: 0, mortgagePrincipal: 0, homeValue: 0, propertyTax: 0, homeInsurance: 0, k401PctA: 0, iraPctA: 0,
  catchupPctA: 0, matchA: 0, ssMonthlyA: 0, pensionYearlyA: 0, ltcEnabled: false,
};
const STREAM = (kind, amount, startAge, endAge, months = {}) => ({
  name: 's', amount, startAge, endAge, kind, owner: 'A', followGrowth: false, growth: 0, healthPremium: 0, ...months,
});
const CHANGE = (o) => ({ name: '', owner: 'A', unemployed: false, amount: 0, benefitWeekly: 0, weeks: 26, startAge: 50, endAge: 120, ...o });
async function runOf(patch) {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  return (await engine(w)).simulateRaw();
}

it('stream months, whole years: the start and end years pay their months only', async () => {
  const r = await runOf({ incomeSources: [STREAM('other', 12288, 51, 53, { startMonth: 4, endMonth: 3 })] });
  expect(r.rows[1].wages).toBe(9216);
  expect(r.rows[2].wages).toBe(12288);
  expect(r.rows[3].wages).toBe(3072);
  expect(r.rows[4].wages).toBe(0);
});

it('stream months in the stub: the cash pays the months after the start, the return all of them, the earlier ones withheld', async () => {
  const months = await runOf({ planStartMonth: 7, incomeSources: [STREAM('wages', 12288, 50, 50, { startMonth: 3, endMonth: 10 })] });
  const whole = await runOf({ planStartMonth: 7, incomeSources: [STREAM('wages', 8192, 50, 50)] });
  expect(months.rows[0].wages).toBe(4096);
  expect(whole.rows[0].tax > 0).toBe(true);
  expect(months.rows[0].tax).toBe(whole.rows[0].tax);
  expect(months.rows[0].preStartTaxPaid > 0).toBe(true);
  // the withheld wages: 4096 of months 3-6 here, 8192 x 6/12 for the whole-year row: the same tax paid back
  expect(months.rows[0].preStartTaxPaid).toBe(whole.rows[0].preStartTaxPaid);
});

it('stream months before the start: no cash, the months on the return; wages withheld, other income not', async () => {
  const other = await runOf({ planStartMonth: 5, incomeSources: [STREAM('other', 12288, 50, 50, { endMonth: 4 })] });
  const whole = await runOf({ planStartMonth: 5, incomeSources: [STREAM('other', 4096, 50, 50)] });
  expect(other.rows[0].wages).toBe(0);
  expect(other.rows[0].tax).toBe(whole.rows[0].tax);
  expect('preStartTaxPaid' in other.rows[0]).toBe(false);
  // the same with a common whole-year 65536 'other' stream, so the tax is positive and the 4096 on the return moves it
  const BASE_OTHER = STREAM('other', 65536, 50, 50);
  const otherT = await runOf({ planStartMonth: 5, incomeSources: [BASE_OTHER, STREAM('other', 12288, 50, 50, { endMonth: 4 })] });
  const wholeT = await runOf({ planStartMonth: 5, incomeSources: [BASE_OTHER, STREAM('other', 4096, 50, 50)] });
  const baseT = await runOf({ planStartMonth: 5, incomeSources: [BASE_OTHER] });
  expect(wholeT.rows[0].tax > baseT.rows[0].tax).toBe(true);
  expect(otherT.rows[0].tax).toBe(wholeT.rows[0].tax);
  const wage = await runOf({ planStartMonth: 5, incomeSources: [STREAM('wages', 12288, 50, 50, { endMonth: 4 })] });
  expect(wage.rows[0].wages).toBe(0);
  expect(wage.rows[0].preStartTaxPaid > 0).toBe(true);
});

it('pay by month: a change from April pays three months of the old pay and nine of the new', async () => {
  const WORK = { ageA: 40, retireAgeA: 50, incomeA: 120000 };
  const r = await runOf({ ...WORK, incomeChanges: [CHANGE({ startAge: 41, startMonth: 4, amount: 60000 })] });
  expect(r.rows[0].wages).toBe(120000);
  expect(r.rows[1].wages).toBe(75000);
  expect(r.rows[2].wages).toBe(60000);
  const s = await runOf({ ...WORK, planStartMonth: 7, incomeChanges: [CHANGE({ startAge: 40, startMonth: 4, amount: 60000 })] });
  expect(s.rows[0].wages).toBe(30000);
});

it('unemployment spill: the weeks run from the start month into the next year', async () => {
  const WORK = { ageA: 50, retireAgeA: 70, lifeExpectancyA: 75, incomeA: 120000 };
  const UI = { unemployed: true, weeks: 52, benefitWeekly: 1024, startMonth: 4 };
  const r = await runOf({ ...WORK, incomeChanges: [CHANGE({ ...UI, startAge: 51 })] });
  expect('unemploymentBenefitA' in r.rows[0]).toBe(false);
  expect(r.rows[1].unemploymentBenefitA).toBe(39936);
  expect(r.rows[2].unemploymentBenefitA).toBe(13312);
  expect('unemploymentBenefitA' in r.rows[3]).toBe(false);
  const s = await runOf({ ...WORK, planStartMonth: 7, incomeChanges: [CHANGE({ ...UI, startAge: 50 })] });
  expect(s.rows[0].unemploymentBenefitA).toBe(26624);
  expect(s.rows[1].unemploymentBenefitA).toBe(13312);
});

it('contributions on annualized stub pay: a job starting at the plan start contributes as a whole-year job times the share', async () => {
  const P = { ageA: 40, retireAgeA: 50, planStartMonth: 11, k401PctA: 100, k401TypeA: 'traditional' };
  const months = await runOf({ ...P, incomeA: 0, incomeChanges: [CHANGE({ startAge: 40, startMonth: 11, amount: 120000 })] });
  const plain = await runOf({ ...P, incomeA: 120000 });
  expect(months.rows[0].wages).toBe(20000);
  expect(plain.rows[0].contribTraditional > 0).toBe(true);
  expect(months.rows[0].contribTraditional).toBe(plain.rows[0].contribTraditional);
});

it('contributions on annualized stub pay: a change before the plan start is priced on the stub pay, not the year blend', async () => {
  // the change from September: the stub (November, December) pays 120000 a year; the year's blend would be 40000
  const P = { ageA: 40, retireAgeA: 50, planStartMonth: 11, k401PctA: 10, k401TypeA: 'traditional' };
  const months = await runOf({ ...P, incomeA: 0, incomeChanges: [CHANGE({ startAge: 40, startMonth: 9, amount: 120000 })] });
  const plain = await runOf({ ...P, incomeA: 120000 });
  expect(months.rows[0].wages).toBe(20000);
  expect(plain.rows[0].contribTraditional > 0).toBe(true);
  expect(months.rows[0].contribTraditional).toBe(plain.rows[0].contribTraditional);
});

it('a contributing month-dated stream in the stub: one pricing basis, the stub amount annualized', async () => {
  // a wage stream from October with the plan starting in October annualizes to its whole amount: the same contributions as
  // the stream without months (a personal IRA priced on the year share, 6000, would be under the IRA limit)
  const WAGE = (months) => ({
    ...STREAM('wages', 24000, 50, 50, months), contribute: true, deferralPct: 10, deferralType: 'traditional', matchPct: 50,
    afterTaxPct: 0, personalPct: 100,
  });
  const m = await runOf({ planStartMonth: 10, incomeSources: [WAGE({ startMonth: 10 })] });
  const w = await runOf({ planStartMonth: 10, incomeSources: [WAGE()] });
  expect(w.rows[0].contributions > 0).toBe(true);
  expect(m.rows[0].contributions).toBe(w.rows[0].contributions);
  expect(m.rows[0].contribTraditional).toBe(w.rows[0].contribTraditional);
  // a self-employment stream with profit sharing: the stub's profit sharing never exceeds the no-month run's
  const SELF = (months) => ({
    ...STREAM('self', 120000, 50, 50, months), contribute: true, deferralPct: 0, deferralType: 'traditional',
    profitSharingPct: 25, afterTaxPct: 0,
  });
  const sm = await runOf({ planStartMonth: 10, incomeSources: [SELF({ startMonth: 10 })] });
  const sw = await runOf({ planStartMonth: 10, incomeSources: [SELF()] });
  expect(sw.rows[0].contribTraditional > 0).toBe(true);
  expect(sm.rows[0].contribTraditional <= sw.rows[0].contribTraditional).toBe(true);
  expect(sm.rows[0].contribTraditional).toBe(sw.rows[0].contribTraditional);
});
