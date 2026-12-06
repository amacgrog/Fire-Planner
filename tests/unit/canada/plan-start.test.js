// Months PR 1, Task 5: the Canada engine's plan start month and income before the start. With a plan start month m (2..12)
// year 0 covers (13 - m) / 12 of a year: the recurring flows (pay, the job's premium, spending, list rows, housing, CPP, OAS,
// pensions, healthcare, the contributions, the income-tested benefits) are that share of a full year's, the one-time items and
// the RRIF minimum stay whole, the returns are the stub's, the loans pay from the start month, and the FI number reads the full
// year. The return carries the whole year's income (the before-start amount entered, CPP/OAS collected before the start,
// pensions and the streams), and the tax already withheld on the earlier money (row.preStartTaxPaid) goes back to the cash.
// Same-process comparisons or hand-computed figures (rule 6); the amounts are powers of two, so every half is exact.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';

const LISTS0 = { loans: [], spendingTiers: [], incomeSources: [], oneTimeIncome: [], extraExpenses: [], lumpExpenses: [], children: [] };
// A single person with nothing but what each case adds: no inflation, no growth, no returns, no yield.
const BASE = {
  ...LISTS0, singlePerson: true, province: 'on', ageA: 40, retireAgeA: 50, lifeExpectancyA: 60,
  inflation: 0, incomeGrowth: 0, medicalInflation: 0, dividendYield: 0, hysaRate: 0, returnRate: 0, bondReturn: 0, bondYears: 0,
  guardrailsEnabled: false, incomeA: 0, healthPremiumA: 0, spending: 0, healthcare: 0, taxable: 1048576, basisRatio: 100, cash: 0,
  cashReserve: 0, traditional: 0, roth: 0, fhsa: 0, tenure: 'rent', rent: 0, maintenance: 0, mortgage: 0, mortgagePrincipal: 0,
  homeValue: 0, propertyTax: 0, homeInsurance: 0, rrspPctA: 0, tfsaPctA: 0, fhsaPctA: 0, matchA: 0, cppMonthlyA: 0,
  oasMonthlyA: 0, pensionCoverage: 'none', pensionYearlyA: 0, ltcEnabled: false, meltdownEnabled: false, pensionSplitEnabled: false,
};
const STREAM = (amount, startAge, endAge) => ({ name: 's', amount, startAge, endAge, followGrowth: false, growth: 0 });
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
    oneTimeIncome: [{ name: 'g', amount: 16384, age: 40, flat: true }],
    lumpExpenses: [{ name: 'l', amount: 2048, age: 40, repeatEvery: 0, untilAge: 40, followGrowth: false, growth: 0 }],
  };
  for (const patch of [WORK, { ...WORK, incomeSources: [STREAM(8192, 30, 60)] }]) {
    const [stub, whole] = await pair(patch);
    const s = stub.rows[0], f = whole.rows[0];
    expect(f.wages > 0).toBe(true);
    expect(s.wages).toBe(f.wages / 2);
    expect(f.payrollPremiums).toBe(1664);
    expect(s.payrollPremiums).toBe(832);
    expect(s.baseSpend).toBe(32768);
    expect(f.baseSpend).toBe(65536);
    expect(s.extraExpense).toBe(2048);
    expect(f.extraExpense).toBe(4096);
    expect(s.housing).toBe(6144);
    expect(f.housing).toBe(12288);
    expect(s.oneTimeCash).toBe(16384);
    expect(f.oneTimeCash).toBe(16384);
    expect(s.lumpExpense).toBe(2048);
    expect(f.lumpExpense).toBe(2048);
    expect(s.share).toBe(0.5);
    expect('share' in f).toBe(false);
    expect('share' in stub.rows[1]).toBe(false);
    // year 1 is a whole year in both runs
    expect(stub.rows[1].baseSpend).toBe(65536);
    expect(stub.rows[1].wages).toBe(whole.rows[1].wages);
    // the FI number reads the whole year
    expect(stub.currentExpense).toBe(whole.currentExpense);
  }
});

it('stub flows, owner retired: CPP, OAS, the pension, property costs and healthcare are half; the FI number is equal', async () => {
  const OWNER = {
    ageA: 70, retireAgeA: 60, lifeExpectancyA: 90, cppMonthlyA: 1024, cppStartAgeA: 65, oasMonthlyA: 512, oasStartAgeA: 65,
    pensionCoverage: 'a', pensionYearlyA: 8192, pensionStartAgeA: 65, tenure: 'own', homeValue: 262144, propertyTax: 4096,
    homeInsurance: 2048, maintenance: 1024, propertyTaxGrowth: 0, homeInsuranceGrowth: 0, homeGrowth: 0, healthcare: 4096,
    spending: 16384,
  };
  const [stub, whole] = await pair(OWNER);
  const s = stub.rows[0], f = whole.rows[0];
  expect(f.oasClawback).toBe(0);
  expect(f.ss).toBe(18432);
  expect(s.ss).toBe(9216);
  expect(f.pension).toBe(8192);
  expect(s.pension).toBe(4096);
  expect(f.housing).toBe(7168);
  expect(s.housing).toBe(3584);
  expect(f.healthcare).toBe(4096);
  expect(s.healthcare).toBe(2048);
  expect(s.baseSpend).toBe(8192);
  expect(stub.currentExpense).toBe(whole.currentExpense);
  // the return carries the whole year's income; without the healthcare (the medical claim is the stub's: the plan's own
  // payments) the gross tax is the no-month run's too
  expect(s.grossIncome).toBe(f.grossIncome);
  const [stub0, whole0] = await pair({ ...OWNER, healthcare: 0 });
  expect(stub0.rows[0].tax > 0).toBe(true);
  expect(stub0.rows[0].tax).toBe(whole0.rows[0].tax);
});

it('stub RRIF minimum: the required withdrawal is whole', async () => {
  const [stub, whole] = await pair({ ageA: 75, retireAgeA: 60, lifeExpectancyA: 90, traditional: 262144, taxable: 0, cash: 65536 });
  expect(whole.rows[0].rmd > 0).toBe(true);
  expect(stub.rows[0].rmd).toBe(whole.rows[0].rmd);
});

it('stub growth: a market scenario year 0 of -43.75% grows a half year by sqrt(0.5625) - 1 = -25%', async () => {
  const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 60, years: 1, inflation: 0, bondReturn: 0, stockReturn: -43.75 } };
  const [stub, whole] = await pair({ ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, taxable: 100000, marketScenario: SPELL });
  // the surplus (the year's benefits) is reinvested in the taxable account after the growth
  expect(stub.rows[0].taxable - stub.rows[0].reinvested).toBe(75000);
  expect(whole.rows[0].taxable - whole.rows[0].reinvested).toBe(56250);
});

it('stub contributions: an RRSP at 50% of the room on a 200000 wage contributes half the whole year', async () => {
  const [stub, whole] = await pair({ incomeA: 200000, rrspPctA: 50 });
  expect(whole.rows[0].contribRrsp).toBe(16905);
  expect(stub.rows[0].contribRrsp).toBe(8452.5);
  expect(stub.rows[1].contribRrsp).toBe(whole.rows[1].contribRrsp);
});

it('loans and the mortgage pay from the start month; the FI number reads their whole year 0', async () => {
  const LOANED = {
    tenure: 'own', homeValue: 100000, mortgage: 24000, mortgagePrincipal: 24000, mortgageRate: 0, mortgageYears: 2, extraPrincipal: 0,
    loans: [{ name: 'car', principal: 24000, balance: 24000, rate: 0, term: 2, extra: 0 }], spending: 4096,
  };
  const [stub, whole] = await pair(LOANED, 11);
  expect(stub.rows[0].loanPayment).toBe(2000);
  expect(stub.rows[0].housing).toBe(2000);
  expect(stub.rows[1].loanPayment).toBe(12000);
  expect(stub.rows[1].housing).toBe(12000);
  expect(whole.rows[0].loanPayment).toBe(12000);
  expect(whole.currentExpense).toBe(4096 + 12000 + 12000);
  expect(stub.currentExpense).toBe(whole.currentExpense);
});

it('income-tested benefits: the cash keeps the stub\'s share of the year\'s; the gross tax is unchanged', async () => {
  // a low-income retiree living on cash: the year's benefits (the GST/HST credit, Ontario's credits) are paid monthly
  const [stub, whole] = await pair({ ageA: 50, retireAgeA: 50, taxable: 0, cash: 1048576, spending: 16384 });
  const s = stub.rows[0], f = whole.rows[0];
  expect(f.benefits > 0).toBe(true);
  expect(s.benefits).toBe(f.benefits / 2);
  expect(s.tax).toBe(f.tax);
});

// A retired single person at 50 living on cash (no draws are taxed).
const RET = { ageA: 50, retireAgeA: 50, taxable: 0, cash: 1048576, spending: 16384 };

it('on the return, not in cash: an unwithheld other amount is taxed as a whole-year stream; no tax paid back', async () => {
  const pre = await runOf({ ...RET, planStartMonth: 12, preStartIncomeA: 65536, preStartKindA: 'other', preStartWithheldA: false });
  const stream = await runOf({ ...RET, incomeSources: [STREAM(65536, 50, 50)] });
  const none = await runOf({ ...RET, planStartMonth: 12 });
  const p = pre.rows[0], n = none.rows[0];
  expect(stream.rows[0].tax > 0).toBe(true);
  expect(p.tax).toBe(stream.rows[0].tax);
  expect(p.wages).toBe(n.wages);
  expect('preStartTaxPaid' in p).toBe(false);
  // the tax is paid from the plan's cash (less the cash benefits each run keeps): written out, a sum reassociation
  const diff = n.investable - pre.rows[0].investable;
  expect(Math.abs(diff - (p.tax - n.tax) + (p.benefits - n.benefits)) <= 1e-6).toBe(true);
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
  expect(h.wages).toBe(65536);
  expect(n.wages).toBe(65536);
});

it('payroll counts both: before-start wages plus the stub wages are taxed as one year of pay', async () => {
  const WORK = { ageA: 40, retireAgeA: 50, incomeA: 131072 };
  const stub = await runOf({ ...WORK, planStartMonth: 7, preStartIncomeA: 131072, preStartWithheldA: false });
  const whole = await runOf({ ...WORK, incomeA: 196608 });
  expect(stub.rows[0].wages).toBe(65536);
  expect(stub.rows[0].tax).toBe(whole.rows[0].tax);
});

it('CPP collected before the start, withheld: the box adds the CPP share; the return matches a whole year with the stream', async () => {
  const CPP = { ageA: 70, retireAgeA: 60, lifeExpectancyA: 80, cppMonthlyA: 2048, cppStartAgeA: 65, taxable: 0, cash: 1048576, spending: 16384 };
  const PRE = { ...CPP, planStartMonth: 7, preStartIncomeA: 65536, preStartKindA: 'other' };
  const ticked = await runOf({ ...PRE, cppOasWithheldA: true });
  const unticked = await runOf(PRE);
  const stream = await runOf({ ...CPP, incomeSources: [STREAM(65536, 70, 70)] });
  const t = ticked.rows[0], u = unticked.rows[0], s = stream.rows[0];
  expect(u.preStartTaxPaid > 0).toBe(true);
  expect(t.preStartTaxPaid > u.preStartTaxPaid).toBe(true);
  expect(t.tax).toBe(s.tax);
  expect(u.tax).toBe(s.tax);
  expect(t.ss).toBe(s.ss / 2);
});

it('CPP starting at the current age: the return carries the stub; the box adds no CPP part', async () => {
  const NEW = { ageA: 70, retireAgeA: 60, lifeExpectancyA: 80, cppStartAgeA: 70, taxable: 0, cash: 1048576, spending: 16384, incomeSources: [STREAM(65536, 60, 80)] };
  const stub = await runOf({ ...NEW, cppMonthlyA: 2048, planStartMonth: 7 });
  // a whole-year run of half the benefit: the same CPP and other income on the return
  const half = await runOf({ ...NEW, cppMonthlyA: 1024 });
  expect(half.rows[0].ss > 0).toBe(true);
  expect(stub.rows[0].ss).toBe(half.rows[0].ss);
  expect(stub.rows[0].tax).toBe(half.rows[0].tax);
  const PRE = { ...NEW, cppMonthlyA: 2048, planStartMonth: 7, preStartIncomeA: 65536, preStartKindA: 'other' };
  const ticked = await runOf({ ...PRE, cppOasWithheldA: true });
  const unticked = await runOf(PRE);
  expect(unticked.rows[0].preStartTaxPaid > 0).toBe(true);
  expect(ticked.rows).toStrictEqual(unticked.rows);
});

it('a pension before the start is withheld unless its box is unticked', async () => {
  const PEN = { ageA: 70, retireAgeA: 60, lifeExpectancyA: 80, pensionCoverage: 'a', pensionYearlyA: 65536, pensionStartAgeA: 65, taxable: 0, cash: 1048576, spending: 16384, planStartMonth: 7 };
  const held = await runOf(PEN);
  const not = await runOf({ ...PEN, pensionWithheldA: false });
  expect(held.rows[0].preStartTaxPaid > 0).toBe(true);
  expect('preStartTaxPaid' in not.rows[0]).toBe(false);
  expect(held.rows[0].tax).toBe(not.rows[0].tax);
  expect(held.rows[0].pension).toBe(32768);
});

it('ignored without a month: the amounts are dropped and the rows equal the plan without them', async () => {
  const PRE = { ageA: 40, retireAgeA: 50, incomeA: 131072, preStartIncomeA: 65536, preStartKindA: 'other', preStartWithheldA: false, cppOasWithheldA: true };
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

// A couple of identical retired partners at 50 living on cash (B's fields as A's), a death in year 0.
const COUPLE = {
  ...RET, singlePerson: false, ageB: 50, retireAgeB: 50, lifeExpectancyB: 60, incomeB: 0, healthPremiumB: 0, rrspPctB: 0,
  tfsaPctB: 0, fhsaPctB: 0, matchB: 0, cppMonthlyB: 0, oasMonthlyB: 0, pensionYearlyB: 0, planStartMonth: 7,
  survivorEnabled: true, survivorDeathAge: 50,
};

it('survivor: B\'s before-start income lands on the survivor\'s slot when A dies in year 0 (A dies equals B dies)', async () => {
  const ENTRY = (p) => ({ ['preStartIncome' + p]: 65536, ['preStartKind' + p]: 'other' });
  const aDies = await runOf({ ...COUPLE, survivorPartner: 'A', ...ENTRY('B') });
  const bDies = await runOf({ ...COUPLE, survivorPartner: 'B', ...ENTRY('A') });
  const aDiesNone = await runOf({ ...COUPLE, survivorPartner: 'A' });
  const a = aDies.rows[0], b = bDies.rows[0];
  expect(a.tax > aDiesNone.rows[0].tax).toBe(true);
  expect(a.tax).toBe(b.tax);
  expect(a.preStartTaxPaid > 0).toBe(true);
  expect(a.preStartTaxPaid).toBe(b.preStartTaxPaid);
  expect(a.investable).toBe(b.investable);
  // the late partner's own entry is dropped
  const aDiesOwn = await runOf({ ...COUPLE, survivorPartner: 'A', ...ENTRY('A') });
  expect(aDiesOwn.rows).toStrictEqual(aDiesNone.rows);
});

it('benefits with a taxed draw: a December start keeps 1/12 of the final benefits, never the pre-draw ones', async () => {
  // a GIS retiree with OAS only, living on an RRSP draw: the draw lowers GIS below its pre-draw amount
  const GIS = { ageA: 70, retireAgeA: 60, lifeExpectancyA: 80, oasMonthlyA: 512, oasStartAgeA: 65, taxable: 0, cash: 0, traditional: 1048576, spending: 32768 };
  const stub = await runOf({ ...GIS, planStartMonth: 12 });
  const live = await runOf({ ...GIS, traditional: 0, cash: 1048576 });
  const s = stub.rows[0];
  const final = s.benefitGis + s.benefitAllowance + s.benefitCcb + s.benefitCgeb + s.benefitProvChild + s.benefitProvSenior + s.benefitProvCredit;
  expect(s.traditionalWithdrawn > 0).toBe(true);
  expect(final > 0).toBe(true);
  // the draw cost benefits: a run living on cash keeps more of them
  expect(live.rows[0].benefitGis > s.benefitGis).toBe(true);
  expect(s.benefits).toBe((1 / 12) * final);
  expect(s.benefits >= 0).toBe(true);
});

it('a pension starting at the current age starts at the plan start: the return and the box carry the stub only', async () => {
  // start age = current age: paid from the start month only, like CPP starting this year
  const P = { ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, pensionCoverage: 'a', pensionStartAgeA: 60, pensionWithheldA: true, taxable: 0, cash: 1048576, spending: 16384 };
  const stub = await runOf({ ...P, pensionYearlyA: 48000, planStartMonth: 7 });
  // a whole-year run of half the pension: the same pension on the return
  const half = await runOf({ ...P, pensionYearlyA: 24000 });
  const s = stub.rows[0], h = half.rows[0];
  expect(h.tax > 0).toBe(true);
  expect(s.pension).toBe(24000);
  expect(s.grossIncome).toBe(h.grossIncome);
  expect(s.tax).toBe(h.tax);
  // no pension part withheld before the start (and nothing else before it)
  expect('preStartTaxPaid' in s).toBe(false);
});

it('a pension started before the current age stays whole-year on the return, its withheld part back in the cash', async () => {
  const P = { ageA: 60, retireAgeA: 60, lifeExpectancyA: 70, pensionCoverage: 'a', pensionStartAgeA: 59, pensionYearlyA: 48000, pensionWithheldA: true, taxable: 0, cash: 1048576, spending: 16384 };
  const [stub, whole] = await pair(P);
  const s = stub.rows[0], f = whole.rows[0];
  expect(f.tax > 0).toBe(true);
  expect(s.pension).toBe(24000);
  expect(s.grossIncome).toBe(f.grossIncome);
  expect(s.tax).toBe(f.tax);
  expect(s.preStartTaxPaid > 0).toBe(true);
});
