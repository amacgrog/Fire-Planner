// Months PR 1, Task 4: the US engine's income before the plan start. In a stub year 0 the return carries the whole year's
// income: the before-start amount a partner entered (wages or other), Social Security, pensions and the side income that ran
// before the start; the cash keeps the stub's share. The tax already withheld on the earlier money (row.preStartTaxPaid) goes
// back to the cash. Also Task 3's follow-ups: the reserves and the return's mortgage interest read the whole year, and a
// purchase in year 0 pays its mortgage from the start month. Same-process comparisons or hand-computed figures (rule 6).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [], incomeChanges: [] };
// A single person with nothing but what each case adds: no inflation, no growth, no returns, no yield, the old timing.
const BASE = {
  ...LISTS0, singlePerson: true, ageA: 50, retireAgeA: 50, lifeExpectancyA: 60,
  inflation: 0, incomeGrowth: 0, medicalInflation: 0, withdrawalTiming: 'end', dividendYield: 0, hysaRate: 0, returnRate: 0,
  bondReturn: 0, stateTax: 'tx', acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false, bondYears: 0,
  bridgeBondYears: 0, guardrailsEnabled: false, incomeA: 0, healthPremiumA: 0, spending: 16384, healthcare: 0, medicareYearly: 0,
  taxable: 0, cash: 1048576, cashReserve: 0, trad401kA: 0, tradIraA: 0, rothIraA: 0, roth401kA: 0, tenure: 'rent', rent: 0,
  maintenance: 0, mortgage: 0, mortgagePrincipal: 0, homeValue: 0, propertyTax: 0, homeInsurance: 0, k401PctA: 0, iraPctA: 0,
  catchupPctA: 0, matchA: 0, ssMonthlyA: 0, pensionYearlyA: 0, ltcEnabled: false,
};
const OTHER = (amount, startAge, endAge) => ({ name: 'o', amount, startAge, endAge, kind: 'other', followGrowth: false, growth: 0 });
async function runOf(patch) {
  const w = await world();
  await w.setState({ ...BASE, ...patch });
  return (await engine(w)).simulateRaw();
}

it('on the return, not in cash: an unwithheld other amount is taxed as a whole-year stream; no tax paid back', async () => {
  const pre = await runOf({ planStartMonth: 12, preStartIncomeA: 65536, preStartKindA: 'other', preStartWithheldA: false });
  const stream = await runOf({ incomeSources: [OTHER(65536, 50, 50)] });
  const none = await runOf({ planStartMonth: 12 });
  expect(stream.rows[0].tax > 0).toBe(true);
  expect(pre.rows[0].tax).toBe(stream.rows[0].tax);
  expect(none.rows[0].tax).toBe(0);
  expect(pre.rows[0].wages).toBe(none.rows[0].wages);
  expect('preStartTaxPaid' in pre.rows[0]).toBe(false);
  // the tax is paid from the plan's cash: the investable money is lower by it
  const diff = none.rows[0].investable - pre.rows[0].investable;
  expect(Math.abs(diff - pre.rows[0].tax) <= 1e-6).toBe(true);
});

it('withheld is already paid: the same return, the withheld tax back in the cash', async () => {
  const WORK = { ageA: 40, retireAgeA: 50, incomeA: 131072, planStartMonth: 7, preStartIncomeA: 65536 };
  const held = await runOf(WORK);
  const not = await runOf({ ...WORK, preStartWithheldA: false });
  const h = held.rows[0], n = not.rows[0];
  expect(h.tax).toBe(n.tax);
  expect(h.preStartTaxPaid > 0).toBe(true);
  expect('preStartTaxPaid' in n).toBe(false);
  const diff = h.investable - n.investable;
  expect(Math.abs(diff - h.preStartTaxPaid) <= 1e-6).toBe(true);
  expect(h.wages).toBe(n.wages);
  expect(h.wages).toBe(65536);
});

it('SS before the start, withheld: the box adds the SS share; the return matches a whole year with the stream', async () => {
  const SS = { ageA: 70, retireAgeA: 60, lifeExpectancyA: 80, ssMonthlyA: 2048, ssStartAgeA: 67, ssCollectingA: true };
  const PRE = { ...SS, planStartMonth: 7, preStartIncomeA: 65536, preStartKindA: 'other' };
  const ticked = await runOf({ ...PRE, ssWithheldA: true });
  const unticked = await runOf(PRE);
  const stream = await runOf({ ...SS, incomeSources: [OTHER(65536, 70, 70)] });
  const t = ticked.rows[0], u = unticked.rows[0], s = stream.rows[0];
  expect(u.preStartTaxPaid > 0).toBe(true);
  expect(t.preStartTaxPaid > u.preStartTaxPaid).toBe(true);
  // the taxable SS is a function of the SS and the other income (both equal): the tax and the MAGI equal the whole-year run's
  expect(t.tax).toBe(s.tax);
  expect(u.tax).toBe(s.tax);
  expect(t.magiProxy).toBe(s.magiProxy);
  expect(t.ss).toBe(s.ss / 2);
});

it('side income before the start: a wage stream carries its whole year on the return, half in cash, its tax withheld', async () => {
  const WAGES = { name: 'w', amount: 65536, startAge: 40, endAge: 60, kind: 'wages', owner: 'A', followGrowth: false, growth: 0, healthPremium: 0 };
  const stub = await runOf({ planStartMonth: 7, incomeSources: [WAGES] });
  const whole = await runOf({ incomeSources: [WAGES] });
  const s = stub.rows[0], f = whole.rows[0];
  expect(f.tax > 0).toBe(true);
  expect(s.tax).toBe(f.tax);
  expect(s.wages).toBe(32768);
  expect(f.wages).toBe(65536);
  expect(s.preStartTaxPaid > 0).toBe(true);
  expect(s.preStartTaxPaid < f.tax).toBe(true);
});

it('payroll counts both: before-start wages plus the stub wages are taxed as one year of pay', async () => {
  const WORK = { ageA: 40, retireAgeA: 50, incomeA: 131072 };
  const stub = await runOf({ ...WORK, planStartMonth: 7, preStartIncomeA: 131072, preStartWithheldA: false });
  const whole = await runOf({ ...WORK, incomeA: 196608 });
  expect(stub.rows[0].wages).toBe(65536);
  expect(stub.rows[0].tax).toBe(whole.rows[0].tax);
});

it('ignored without a month: the amounts are dropped and the rows equal the plan without them', async () => {
  const PRE = { ageA: 40, retireAgeA: 50, incomeA: 131072, preStartIncomeA: 65536, preStartKindA: 'other', preStartWithheldA: false, ssWithheldA: true };
  const a = await runOf(PRE);
  const b = await runOf({ ageA: 40, retireAgeA: 50, incomeA: 131072 });
  expect(a.rows).toStrictEqual(b.rows);
});

it('single person ignores B: Partner B\'s before-start income changes nothing', async () => {
  const P = { ageA: 40, retireAgeA: 50, incomeA: 131072, planStartMonth: 7 };
  const a = await runOf({ ...P, preStartIncomeB: 65536, preStartWithheldB: false });
  const b = await runOf(P);
  expect(a.rows).toStrictEqual(b.rows);
});

it('reserve sizing reads the whole year: a stub year 0 holds the no-month run\'s bond reserve', async () => {
  // a reserve held from the start is trimmed to its target before the draw: 2 years of the whole year's 65536 in both runs (a
  // reserve sized on the stub's 32768 would trim to 65536)
  const R = { ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, spending: 65536, bondYears: 2, cash: 0, taxable: 1048576, basisRatio: 100, bondStart: 'held' };
  const stub = await runOf({ ...R, planStartMonth: 7 });
  const whole = await runOf(R);
  expect(whole.rows[0].bonds).toBe(131072);
  expect(stub.rows[0].bonds).toBe(whole.rows[0].bonds);
  expect(stub.rows[0].expenses).toBe(32768);
});

it('the return\'s mortgage interest is the whole year: the itemized tax equals the no-month run\'s', async () => {
  const OWN = {
    incomeSources: [OTHER(262144, 40, 60)], tenure: 'own', homeValue: 1048576, mortgage: 524288, mortgagePrincipal: 524288,
    mortgageRate: 6, mortgageYears: 30, extraPrincipal: 0, propertyTax: 8192, propertyTaxGrowth: 0, homeGrowth: 0,
  };
  const stub = await runOf({ ...OWN, planStartMonth: 7 });
  const whole = await runOf(OWN);
  const noRate = await runOf({ ...OWN, mortgageRate: 0 });
  // the interest is deducted (itemizing): a 0% mortgage pays more tax
  expect(noRate.rows[0].tax > whole.rows[0].tax).toBe(true);
  expect(stub.rows[0].tax).toBe(whole.rows[0].tax);
});

it('a purchase in year 0 of a stub pays its mortgage from the start month; fullYear0 is a whole year', async () => {
  const w = await world();
  const m = await w.load('shared/core/income/spending-and-loans.js');
  const BUY = {
    ...BASE, tenure: 'rentThenBuy', buyAge: 50, homeValue: 240000, buyDownPct: 20, buyClosingPct: 0, buyCash: false,
    buyTerm: 2, buyExtraPrincipal: 0, mortgageRate: 0, buyPriceBasis: 'budget',
  };
  await w.setState({ ...BUY, planStartMonth: 11 });
  const buy = m.futureHomePurchase(await w.ctx(), 0).buySchedule;
  // 192000 at 0% over 24 payments of 8000: (13 - 11) = 2 payments in year 0, then 12, then the last 10
  expect(buy.payments.slice(0, 4)).toStrictEqual([16000, 96000, 80000, 0]);
  expect(buy.balances.slice(0, 3)).toStrictEqual([176000, 80000, 0]);
  expect(buy.fullYear0).toBe(96000);
  const stubRun = (await engine(w)).simulateRaw();
  await w.setState(BUY);
  const wholeBuy = m.futureHomePurchase(await w.ctx(), 0).buySchedule;
  expect(wholeBuy.payments.slice(0, 3)).toStrictEqual([96000, 96000, 0]);
  expect(wholeBuy.fullYear0).toBe(96000);
  const wholeRun = (await engine(w)).simulateRaw();
  // the cash pays the down payment and the two months; the FI number reads the whole year
  expect(stubRun.rows[0].housing).toBe(48000 + 16000);
  expect(stubRun.currentExpense).toBe(wholeRun.currentExpense);
});

// A couple of identical retired partners (B's fields as A's).
const COUPLE = {
  singlePerson: false, ageB: 50, retireAgeB: 50, lifeExpectancyB: 60, incomeB: 0, healthPremiumB: 0, k401PctB: 0, iraPctB: 0,
  catchupPctB: 0, matchB: 0, ssMonthlyB: 0, pensionYearlyB: 0, trad401kB: 0, tradIraB: 0, rothIraB: 0, roth401kB: 0,
  planStartMonth: 7, preStartIncomeA: 65536, preStartIncomeB: 65536,
};

it('survivor symmetry: a death in year 0 drops the late partner\'s entry; A dies equals B dies', async () => {
  const D = { ...COUPLE, survivorEnabled: true, survivorDeathAge: 50 };
  const a = await runOf({ ...D, survivorPartner: 'A' });
  const b = await runOf({ ...D, survivorPartner: 'B' });
  const both = await runOf(COUPLE);
  expect(a.rows[0].preStartTaxPaid > 0).toBe(true);
  expect(a.rows[0].preStartTaxPaid).toBe(b.rows[0].preStartTaxPaid);
  expect(a.rows[0].tax).toBe(b.rows[0].tax);
  expect(a.rows[0].investable).toBe(b.rows[0].investable);
  // one entry instead of two
  expect(a.rows[0].preStartTaxPaid < both.rows[0].preStartTaxPaid).toBe(true);
});

it('the alone return uses the year\'s filing branch: B\'s withheld amount on a single return before marrying', async () => {
  const B = { ...COUPLE, preStartIncomeA: undefined };
  const married = await runOf(B);
  const later = await runOf({ ...B, marryLater: true, marriageAgeA: 55 });
  expect(married.rows[0].preStartTaxPaid > 0).toBe(true);
  expect(later.rows[0].preStartTaxPaid > married.rows[0].preStartTaxPaid).toBe(true);
});

it('SS starting in year 0 (not collecting): the return and the MAGI carry the stub; the box adds no SS part', async () => {
  // start age = current age, not collecting: paid from the start month only
  const NEW = { ageA: 70, retireAgeA: 60, lifeExpectancyA: 80, ssStartAgeA: 70, ssCollectingA: false, incomeSources: [OTHER(65536, 60, 80)] };
  const stub = await runOf({ ...NEW, ssMonthlyA: 2048, planStartMonth: 7 });
  // a whole-year run of half the benefit: the same SS and other income on the return
  const half = await runOf({ ...NEW, ssMonthlyA: 1024 });
  const s = stub.rows[0], h = half.rows[0];
  expect(h.ss > 0).toBe(true);
  expect(s.ss).toBe(h.ss);
  expect(s.tax).toBe(h.tax);
  expect(s.magiProxy).toBe(h.magiProxy);
  // a withheld before-start amount: ticking the SS box changes nothing
  const PRE = { ...NEW, ssMonthlyA: 2048, planStartMonth: 7, preStartIncomeA: 65536, preStartKindA: 'other' };
  const ticked = await runOf({ ...PRE, ssWithheldA: true });
  const unticked = await runOf(PRE);
  expect(unticked.rows[0].preStartTaxPaid > 0).toBe(true);
  expect(ticked.rows[0].preStartTaxPaid).toBe(unticked.rows[0].preStartTaxPaid);
  expect(ticked.rows).toStrictEqual(unticked.rows);
});

it('a pension starting at the current age starts at the plan start: the return, the MAGI and the box carry the stub only', async () => {
  // start age = current age: paid from the start month only, like Social Security not yet collected
  const P = { ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, pensionStartAgeA: 60, pensionWithheldA: true };
  const stub = await runOf({ ...P, pensionYearlyA: 48000, planStartMonth: 7 });
  // a whole-year run of half the pension: the same pension on the return
  const half = await runOf({ ...P, pensionYearlyA: 24000 });
  const s = stub.rows[0], h = half.rows[0];
  expect(h.tax > 0).toBe(true);
  expect(s.pension).toBe(24000);
  expect(s.tax).toBe(h.tax);
  expect(s.magiProxy).toBe(h.magiProxy);
  // no pension part withheld before the start (and nothing else before it)
  expect('preStartTaxPaid' in s).toBe(false);
});

it('a pension started before the current age stays whole-year on the return, its withheld part back in the cash', async () => {
  const P = { ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, pensionStartAgeA: 59, pensionYearlyA: 48000, pensionWithheldA: true };
  const stub = await runOf({ ...P, planStartMonth: 7 });
  const whole = await runOf(P);
  const s = stub.rows[0], f = whole.rows[0];
  expect(f.tax > 0).toBe(true);
  expect(s.pension).toBe(24000);
  expect(s.tax).toBe(f.tax);
  expect(s.magiProxy).toBe(f.magiProxy);
  expect(s.preStartTaxPaid > 0).toBe(true);
});
