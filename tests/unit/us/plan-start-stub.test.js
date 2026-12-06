// Months PR 1, Task 3: the US engine's year 0 as a stub. With a plan start month m (2..12) year 0 covers (13 - m) / 12 of a
// year: the recurring flows (pay, the job's premium, spending, list rows, housing, Social Security, pensions, healthcare, the
// contributions) are that share of a full year's, the one-time items and the RMD stay whole, the returns are the stub's, the
// loans pay from the start month, and the FI number reads the full year. Each case runs with planStartMonth 7 (share 0.5) and
// without; the amounts are powers of two, so every half is exact. Same-process comparisons or hand-computed figures (rule 6).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], incomeChanges: [] };
// A single person with nothing but what each case adds: no inflation, no growth, no returns, no yield, the old timing.
const BASE = {
  ...LISTS0, singlePerson: true, ageA: 40, retireAgeA: 50, lifeExpectancyA: 60,
  inflation: 0, incomeGrowth: 0, medicalInflation: 0, withdrawalTiming: 'end', dividendYield: 0, hysaRate: 0, returnRate: 0,
  bondReturn: 0, stateTax: 'tx', acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false, bondYears: 0,
  bridgeBondYears: 0, guardrailsEnabled: false, incomeA: 0, healthPremiumA: 0, spending: 0, healthcare: 0, medicareYearly: 0,
  taxable: 1048576, cash: 0, cashReserve: 0, trad401kA: 0, tradIraA: 0, rothIraA: 0, roth401kA: 0, tenure: 'rent', rent: 0,
  maintenance: 0, mortgage: 0, mortgagePrincipal: 0, homeValue: 0, propertyTax: 0, homeInsurance: 0, k401PctA: 0, iraPctA: 0,
  catchupPctA: 0, matchA: 0, ssMonthlyA: 0, pensionYearlyA: 0, ltcEnabled: false,
};
async function runOf(patch) {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  return (await engine(w)).simulateRaw();
}
// The same plan with planStartMonth m and without: [stub, whole].
async function pair(patch, m = 7) {
  return [await runOf({ ...patch, planStartMonth: m }), await runOf(patch)];
}

it('stub flows, working: pay, the premium, spending, an extra expense, a stream and rent are half; one-time items equal', async () => {
  const WORK = {
    incomeA: 131072, healthPremiumA: 64, payFrequency: 'biweekly', spending: 65536, rent: 1024,
    extraExpenses: [{ name: 'x', amount: 4096, startAge: 40, endAge: 45, followGrowth: false, growth: 0 }],
    oneTimeIncome: [{ name: 'g', amount: 16384, age: 40, kind: 'free' }],
    lumpExpenses: [{ name: 'l', amount: 2048, age: 40, repeatEvery: 0, untilAge: 40, followGrowth: false, growth: 0 }],
  };
  const STREAM = { name: 's', amount: 8192, startAge: 30, endAge: 60, kind: 'other', followGrowth: false, growth: 0 };
  for (const patch of [WORK, { ...WORK, incomeSources: [STREAM] }]) {
    const [stub, whole] = await pair(patch);
    const s = stub.rows[0], f = whole.rows[0];
    expect(f.wages > 0).toBe(true);
    expect(s.wages).toBe(f.wages / 2);
    expect(f.payrollPremiums).toBe(1664);
    expect(s.payrollPremiums).toBe(832);
    expect(s.baseSpend).toBe(32768);
    expect(f.baseSpend).toBe(65536);
    expect(s.extraExpense).toBe(2048);
    expect(s.housing).toBe(6144);
    expect(f.housing).toBe(12288);
    expect(s.oneTimeCash).toBe(f.oneTimeCash);
    expect(s.oneTimeCash).toBe(16384);
    expect(s.lumpExpense).toBe(f.lumpExpense);
    expect(s.lumpExpense).toBe(2048);
    // year 1 is a whole year in both runs
    expect(stub.rows[1].baseSpend).toBe(65536);
    expect(stub.rows[1].wages).toBe(whole.rows[1].wages);
  }
});

it('stub flows, owner retired: SS, the pension, property costs and healthcare are half; the FI number is equal', async () => {
  const OWNER = {
    ageA: 70, retireAgeA: 60, lifeExpectancyA: 90, ssMonthlyA: 2048, ssStartAgeA: 67, ssCollectingA: true,
    pensionCoverage: 'a', pensionYearlyA: 8192, pensionStartAgeA: 65, tenure: 'own', homeValue: 262144, propertyTax: 4096,
    homeInsurance: 2048, maintenance: 1024, propertyTaxGrowth: 0, homeInsuranceGrowth: 0, homeGrowth: 0, medicareYearly: 4096,
    spending: 16384,
  };
  const [stub, whole] = await pair(OWNER);
  const s = stub.rows[0], f = whole.rows[0];
  expect(f.ss).toBe(24576);
  expect(s.ss).toBe(12288);
  expect(f.pension).toBe(8192);
  expect(s.pension).toBe(4096);
  expect(f.housing).toBe(7168);
  expect(s.housing).toBe(3584);
  expect(f.healthcare).toBe(4096);
  expect(s.healthcare).toBe(2048);
  expect(stub.currentExpense).toBe(whole.currentExpense);
});

it('stub RMD: the required distribution is whole', async () => {
  const [stub, whole] = await pair({ ageA: 75, retireAgeA: 60, lifeExpectancyA: 90, tradIraA: 262144, taxable: 0 });
  expect(whole.rows[0].rmd > 0).toBe(true);
  expect(stub.rows[0].rmd).toBe(whole.rows[0].rmd);
});

it('stub growth: a market scenario year 0 of -43.75% grows a half year by sqrt(0.5625) - 1 = -25%', async () => {
  const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 60, years: 1, inflation: 0, bondReturn: 0, stockReturn: -43.75 } };
  const [stub, whole] = await pair({ ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, taxable: 100000, basisRatio: 100, marketScenario: SPELL });
  expect(stub.rows[0].taxable).toBe(75000);
  expect(whole.rows[0].taxable).toBe(56250);
});

it('stub contributions: a 401(k) at 50% of the limit on a 200000 wage contributes half the whole year', async () => {
  const [stub, whole] = await pair({ incomeA: 200000, k401PctA: 50, k401TypeA: 'traditional' });
  expect(whole.rows[0].contributions > 0).toBe(true);
  expect(stub.rows[0].contributions).toBe(whole.rows[0].contributions / 2);
  expect(stub.rows[1].contributions).toBe(whole.rows[1].contributions);
});

it('loans pay from the start month; fullYear0 is a whole year', async () => {
  const w = await world();
  const m = await w.load('shared/core/income/spending-and-loans.js');
  await w.setState({
    ...BASE, planStartMonth: 11, tenure: 'own', homeValue: 100000, mortgage: 24000, mortgagePrincipal: 24000, mortgageRate: 0,
    mortgageYears: 2, extraPrincipal: 0,
    loans: [
      { name: 'car', principal: 24000, balance: 24000, rate: 0, term: 2, extra: 0 },
      { name: 'card', type: 'revolving', balance: 1200, rate: 0, payment: 100, minPct: 2, minFloor: 25 },
    ],
  });
  const ctx = await w.ctx();
  const [car, card] = m.loanSchedules(ctx);
  expect(car.payments.slice(0, 4)).toStrictEqual([2000, 12000, 10000, 0]);
  expect(car.balances.slice(0, 3)).toStrictEqual([22000, 10000, 0]);
  expect(car.fullYear0).toBe(12000);
  const mort = m.mortgageSchedule(ctx);
  expect(mort.payments.slice(0, 4)).toStrictEqual([2000, 12000, 10000, 0]);
  expect(mort.balances.slice(0, 3)).toStrictEqual([22000, 10000, 0]);
  expect(mort.fullYear0).toBe(12000);
  expect(mort.fullInterest0).toBe(0);
  expect(card.payments.slice(0, 3)).toStrictEqual([200, 1000, 0]);
  expect(card.fullYear0).toBe(1200);
  // the engine pays the stub schedule in year 0 (cash) and the FI number reads the whole year
  const res = (await engine(w)).simulateRaw();
  expect(res.rows[0].loanPayment).toBe(2200);
  expect(res.rows[0].housing).toBe(2000);
  // without the month: a 0% loan of 33000 over 27.5 years pays 100 a month
  await w.setState({ ...BASE, loans: [{ name: 'long', principal: 33000, balance: 33000, rate: 0, term: 27.5, extra: 0 }] });
  const [long] = m.loanSchedules(await w.ctx());
  for (let y = 0; y < 27; y++) expect(long.payments[y], 'year ' + y).toBe(1200);
  expect(long.payments[27]).toBe(600);
  expect(long.payments[28]).toBe(0);
  expect(long.fullYear0).toBe(1200);
});

it('the FI number reads the loans\' and the mortgage\'s whole year 0', async () => {
  const LOANED = {
    tenure: 'own', homeValue: 100000, mortgage: 24000, mortgagePrincipal: 24000, mortgageRate: 0, mortgageYears: 2, extraPrincipal: 0,
    loans: [{ name: 'car', principal: 24000, balance: 24000, rate: 0, term: 2, extra: 0 }], spending: 4096,
  };
  const [stub, whole] = await pair(LOANED, 11);
  expect(stub.currentExpense).toBe(whole.currentExpense);
  expect(whole.currentExpense).toBe(4096 + 12000 + 12000);
});

it('unemployment weeks: a row at the current age pays the weeks left after the start; one a year later its full 52', async () => {
  const UI = (startAge) => ({ incomeA: 65536, incomeChanges: [{ name: '', owner: 'A', unemployed: true, amount: 0, benefitWeekly: 1024, weeks: 60, startAge, endAge: 49 }] });
  const now = await runOf({ ...UI(40), planStartMonth: 4 });
  expect(now.rows[0].unemploymentBenefit).toBe(39936);
  const later = await runOf({ ...UI(41), planStartMonth: 4 });
  expect(later.rows[1].unemploymentBenefit).toBe(53248);
});

it('no month: the rows carry no share key; a stub year 0 carries it alone', async () => {
  const [stub, whole] = await pair({ incomeA: 65536 });
  expect('share' in whole.rows[0]).toBe(false);
  expect(stub.rows[0].share).toBe(0.5);
  expect('share' in stub.rows[1]).toBe(false);
});
