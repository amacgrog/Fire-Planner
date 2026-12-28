// The worked examples US official documents print, as tests of the US planner (level A evidence, docs/validation/README.md). Every expected
// figure is typed from the document, never computed by the planner; each case names the document, its year and page, and
// docs/validation/2026-12-28-official-examples.md lists the examples used and, by document, the ones that could not be, and why.
// Read 2026-12-28: IRS publications and instructions at https://www.irs.gov/pub/irs-pdf/<name>.pdf (p915, p590a, p590b, p974, p575, p560,
// i8962, i8959, i5329, i1040s8); regulations at https://www.law.cornell.edu/cfr/text/<title>/<section> (ssa.gov and ecfr.gov were closed).
// The amounts of an example's own year are passed in where the function takes them. A figure is compared at the document's rounding, written
// out in `dollar` and `dime`. An example the planner does not match is pinned with both figures in the last block, never loosened.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const NEW_COUNT = 118;

// The IRS rounds to the nearest dollar; Social Security rounds a monthly benefit down to the dime (20 CFR 404.410 rounds the reduction up).
// 1e-6 keeps a figure that is a whole dime from falling to the one below on its last bit.
const dollar = (actual, printed, label) => c.expect(Math.round(actual), label).toBe(printed);
const dime = (actual, printed, label) => c.expect(Math.floor(actual * 10 + 1e-6) / 10, label).toBe(printed);

it('taxable Social Security (Publication 915, 2026)', async () => {
  const w = await world();
  const { taxableSocialSecurity } = await w.load('us/core/tax/social-security-tax.js');
  // Page 4, the example under "Figuring total income": benefits 1,500, a pension of 17,000 and interest of 700: none taxable.
  c.expect(taxableSocialSecurity(1500, 17700, 'single')).toBe(0);
  // Page 8, example 1: 5,980 of benefits, 28,990 of other income.
  dollar(taxableSocialSecurity(5980, 28990, 'single'), 2990, 'example 1');
  // Page 9, example 2: a couple, 5,600 of benefits, 29,750 of income less a 1,000 IRA deduction: none taxable.
  c.expect(taxableSocialSecurity(5600, 29750 - 1000, 'mfj')).toBe(0);
  // Page 10, example 3: a couple, 10,000 of benefits, 40,500 of income (200 of it excluded savings bond interest): the 85% range.
  dollar(taxableSocialSecurity(10000, 40500, 'mfj'), 6275, 'example 3');
  // Pages 12-15, Terry Jackson: 11,000 of benefits, 25,500 of other income (worksheet 1, line 19). Worksheet 4, line 19: the 9,000 for 2026.
  dollar(taxableSocialSecurity(11000, 25500, 'single'), 3000, 'Terry Jackson, worksheet 1');
  dollar(taxableSocialSecurity(9000, 25500, 'single'), 2500, 'Terry Jackson, worksheet 4');
});

it('Social Security claimed early: own, spouse and survivor (20 CFR 404.410)', async () => {
  const w = await world();
  // A year's benefit through the function the year loop uses, on a household whose birth years give the example's full retirement ages.
  const monthly = async (patch) => {
    await w.setState({ taxable: 500000, inflation: 0, ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia', ...patch });
    const { socialSecurityIncome } = await w.load('us/core/income/social-security.js');
    const ctx = await w.ctx(),
      s = ctx.inputs;
    const r = socialSecurityIncome(ctx, { year: 0, age: s.ageA, ageB: s.ageB, singlePerson: s.singlePerson, factor: 1, isSurvivorPeriod: false, deceasedIsA: false, deathYear: Infinity });
    return { a: r.ssA / 12, b: r.ssB / 12 };
  };
  // (a) Alex: full retirement age 65 and 8 months (born 1941), 980.50 at that age, claimed at 62: 751.70.
  const alex = await monthly({ singlePerson: true, filingStatus: 'single', ageA: 85, retireAgeA: 85, lifeExpectancyA: 95, ssMonthlyA: 980.5, ssStartAgeA: 62, ssCollectingA: true });
  dime(alex.a, 751.7, 'Alex');
  // (b) Ashley: 65 and 4 months (born 1939), a full spouse's benefit of 412.40 (half of 824.80), from 63: 332.20.
  const ashley = await monthly({
    singlePerson: false, filingStatus: 'mfj', ageA: 87, ageB: 87, retireAgeA: 87, retireAgeB: 87, lifeExpectancyA: 95, lifeExpectancyB: 95,
    ssMonthlyA: 824.8, ssStartAgeA: 62, ssCollectingA: true, ssMonthlyB: 0, ssStartAgeB: 63, ssCollectingB: true,
  });
  dime(ashley.b, 332.2, 'Ashley');
  // (c)(1) Ms. Bogle: a survivor's full retirement age of 65 and 4 months (born 1941), 785.70 at that age, from 64: 729.70.
  const bogle = await monthly({
    singlePerson: true, filingStatus: 'single', ageA: 85, retireAgeA: 85, lifeExpectancyA: 95, ssMonthlyA: 0, ssWidowed: true, ssSurvivorMonthlyFra: 785.7,
    ssSurvivorStartAge: 64, ssSurvivorCollecting: true,
  });
  dime(bogle.a, 729.7, 'Ms. Bogle');
});

it('IRA contributions: the income limits and the limit of pay (Publication 590-A, 2025)', async () => {
  const w = await world();
  const { iraDeductionLimit } = await w.load('us/core/income/ira-deduction.js');
  // Page 16: single, covered at work, income 90,000 against 79,000 to 89,000: no deduction.
  c.expect(iraDeductionLimit(7000, 90000, 79000, 89000)).toBe(0);
  // Pages 17 and 20, example 2: joint income 238,500. The covered spouse (126,000 to 146,000) none; the other (236,000 to 246,000) 5,250.
  c.expect(iraDeductionLimit(7000, 238500, 126000, 146000)).toBe(0);
  c.expect(iraDeductionLimit(7000, 238500, 236000, 246000)).toBe(5250);
  // Pages 57-59, the comprehensive example: joint, 65, wages of 115,000 and 3,000 of other income, benefits of 12,000, 8,000 paid in. Taxable
  // benefits 10,200 (the cap of 85%) before the deduction and after it; a deduction of 7,120 (the text says 7,200 once, a slip: 880 is left).
  const { taxableSocialSecurity } = await w.load('us/core/tax/social-security-tax.js');
  dollar(taxableSocialSecurity(12000, 118000, 'mfj'), 10200, 'comprehensive example, worksheet 1');
  c.expect(iraDeductionLimit(8000, 118000 + 10200, 126000, 146000)).toBe(7120);
  dollar(taxableSocialSecurity(12000, 118000 + 10200 - 7120, 'mfj'), 10200, 'comprehensive example, worksheet 3');
  // Page 44, worksheet 2-2: the Roth limit of a single person at 151,000 (150,000 to 165,000).
  c.expect(iraDeductionLimit(7000, 151000, 150000, 165000)).toBe(6540);
  // Page 10, Danny: pay of 3,500 limits the contribution to 3,500. 26 CFR 1.408A-3, A-3(d) example 3: pay of 900, at most 900.
  const saved = async (incomeA) => {
    await w.setState({
      singlePerson: true, filingStatus: 'single', ageA: 30, retireAgeA: 60, incomeA, iraTypeA: 'roth', iraPctA: 100, k401PctA: 0, catchupPctA: 0, matchA: 0, healthPremiumA: 0,
      cash: 100000, spending: 10000, stateTax: 'tx',
    });
    return (await engine(w)).simulateRaw().rows[0].contribRoth;
  };
  c.expect(await saved(3500)).toBe(3500);
  c.expect(await saved(900)).toBe(900);
});

it('required withdrawals and inherited accounts (Publication 590-B, 2025)', async () => {
  const w = await world();
  // Page 8: 100,000, the owner 75 and the spouse six years younger (24.6): 4,065.
  await w.setState({ singlePerson: false, filingStatus: 'mfj', ageA: 75, ageB: 69, retireAgeA: 75, retireAgeB: 69 });
  const { requiredDistributions, singleLifeFactor } = await w.load('us/core/income/distributions.js');
  const { inheritedDraw } = await w.load('us/core/income/inherited.js');
  const ctx = await w.ctx();
  const rmd = (dollars) => requiredDistributions(ctx, {
    traditional: dollars, bondTraditional: 0, age: 75, ageB: 69, singlePerson: false, isSurvivorPeriod: false, deceasedIsA: false, ownerShareA: 1, workingA: false, workingB: false,
    retireAgeA: 75, retireAgeB: 69, accountDollars: [dollars, 0, 0, 0],
  }).rmdA;
  dollar(rmd(100000), 4065, 'age 75');
  // 26 CFR 1.408-8(e)(4)(iii): two IRAs of 150,000 together, the owner 75: 6,097.56 for the year.
  c.expect(Math.round(rmd(150000) * 100) / 100).toBe(6097.56);
  // Page 11: a beneficiary of 57 uses 29.8.
  c.expect(singleLifeFactor(57)).toBe(29.8);
  // Page 12: a parent died in 2021 and the heir was 55 in 2022 (31.6): 2026 is the fifth year, 31.6 less 4 = 27.6. On 27,600
  // (our balance) that is 1,000. The planner draws only this least amount for deaths before 2020 (the last argument); for this heir a plan draws
  // more, an even share of the ten years.
  c.expect(singleLifeFactor(55)).toBe(31.6);
  dollar(inheritedDraw(27600, 0, 5, singleLifeFactor(55), false, true), 1000, 'the fifth year');
});

// The formula on the example's own balance. A plan takes the already taxed share at the start of the year, without that year's own contribution
// (docs/architecture/us-accounts.md), so it would not show 0.092 for this year.
it('a conversion with after-tax money in the IRA (Publication 590-B, 2025, pages 16 to 19: Rose Green)', async () => {
  const w = await world();
  const { iraBasisRatios, conversionTaxable } = await w.load('us/core/accounts/ira-basis.js');
  // 2,300 already taxed, 20,000 left at the year end and 5,000 converted: 0.092, 460 tax-free, 4,540 taxable.
  const held = [25000, 0, 0, 0],
    ratios = iraBasisRatios([2300, 0], held, [0, 0]);
  c.expect(ratios[0]).toBe(0.092);
  dollar(conversionTaxable(ratios, held, null, 5000), 4540, 'taxable part');
});

// A Roth IRA's history replayed on the planner's ledger: per year [year, contribution, taxable part converted, tax-free part converted], then
// a draw in `at` by an owner of `age` from an account of `dollars`.
async function rothDraw(history, at, age, dollars, draw) {
  const w = await world();
  const roth = await w.load('us/core/accounts/roth-ledger.js');
  const { penaltyStatus } = await w.load('us/core/accounts/penalty-status.js');
  const R = [0, 1, 2, 3].map(() => ({ basis: 0, conv: [] }));
  for (const [year, contribution, taxable, free] of history) {
    roth.rothAccountsSeason(R, year);
    roth.rothAccountsContribute(R, [contribution, 0, 0, 0]);
    roth.rothAccountsConvert(R, [taxable, 0], year, [free, 0]);
  }
  roth.rothAccountsSeason(R, at);
  return { L: R[0], roth, sp: roth.rothSlotSplit(R[0], 0, dollars, draw, penaltyStatus('ira', age)) };
}
const parts = ({ sp }) => [sp.earn, sp.penaltyBase]; // taxed as income, charged the 10%

it('the order money leaves a Roth IRA (26 CFR 1.408A-6, A-10)', async () => {
  // Example 1: 80,000 converted in 1998, 20,000 of it already taxed, and 2,000 contributed. A draw of 2,000 is all contribution.
  const B = [[1998, 2000, 60000, 20000]];
  c.expect(parts(await rothDraw(B, 1998, 50, 82000, 2000))).toStrictEqual([0, 0]);
  // Example 2: a draw of 5,000 is 2,000 of contributions and 3,000 converted, which owes the 10%.
  const two = await rothDraw(B, 1998, 50, 82000, 5000);
  c.expect([two.sp.fromBasis, two.sp.fromConv]).toStrictEqual([2000, 3000]);
  c.expect(parts(two)).toStrictEqual([0, 3000]);
  // Example 3: 2,000 more in 1999, then all 90,000: 4,000 contributed, 80,000 converted, 6,000 earned. The 10% falls on 60,000 and 6,000.
  const three = await rothDraw([...B, [1999, 2000, 0, 0]], 1999, 50, 90000, 90000);
  c.expect([three.sp.fromBasis, three.sp.fromConv]).toStrictEqual([4000, 80000]);
  c.expect(parts(three)).toStrictEqual([6000, 60000 + 6000]);
  // Example 4: 2,000 a year through 2002, 85,000 drawn in 2002: 10,000, 60,000 and 15,000. No income; the 10% on 60,000.
  const four = [...B, ...[1999, 2000, 2001, 2002].map((y) => [y, 2000, 0, 0])];
  const f = await rothDraw(four, 2002, 50, 90000, 85000);
  c.expect([f.sp.fromBasis, f.sp.fromConv]).toStrictEqual([10000, 60000 + 15000]);
  c.expect(parts(f)).toStrictEqual([0, 60000]);
  // Example 5: nothing drawn until 2003, then all 170,000. The conversion's five years are over: only the 80,000 earned is taxed and charged.
  c.expect(parts(await rothDraw(four, 2003, 50, 170000, 170000))).toStrictEqual([80000, 80000]);
  // Example 6: 20,000 converted in 1998, 15,000 in 1999 (2,000 of it already taxed); 30,000 drawn in 2003: the 10% on 10,000.
  const C = [[1998, 0, 20000, 0], [1999, 0, 13000, 2000]];
  c.expect(parts(await rothDraw(C, 2003, 50, 35000, 30000))).toStrictEqual([0, 10000]);
  // Example 7: the same when the draw is qualified: no 10%.
  c.expect(parts(await rothDraw(C, 2003, 60, 35000, 30000))).toStrictEqual([0, 0]);
});

it('Roth IRA draws in the IRS documents (Form 5329 instructions, 2026; Publication 590-B, 2025)', async () => {
  // Form 5329 instructions, page 4: conversions of 20,000 in 2022 (15,000 taxable) and 10,000 in 2023 (7,000 taxable), 2,000 contributed in each
  // year, 33,000 drawn in 2026 at 53. The 10% is on 22,000; the next 1,000 drawn owes nothing.
  const d = await rothDraw([[2022, 2000, 15000, 5000], [2023, 2000, 7000, 3000]], 2026, 53, 50000, 33000);
  c.expect([d.sp.fromBasis, d.sp.fromConv]).toStrictEqual([4000, 29000]);
  c.expect(parts(d)).toStrictEqual([0, 22000]);
  d.roth.rothSlotApply(d.L, d.sp);
  c.expect(d.roth.rothSlotSplit(d.L, 0, 17000, 1000, { free: false, qualified: false }).penaltyBase).toBe(0);
  // Publication 590-B, page 36, Amelia: 80,000 converted in 2021 (20,000 already taxed), 5,000 contributed in 2025, 7,000 drawn in 2025 at
  // 60: 5,000 of contributions and 2,000 converted, none taxed.
  const amelia = await rothDraw([[2021, 0, 60000, 20000], [2025, 5000, 0, 0]], 2025, 60, 85000, 7000);
  c.expect([amelia.sp.fromBasis, amelia.sp.fromConv]).toStrictEqual([5000, 2000]);
  c.expect(parts(amelia)).toStrictEqual([0, 0]);
});

it('a draw from a Roth 401(k) is part earnings (26 CFR 1.402A-1, A-7 and A-8)', async () => {
  const w = await world();
  const { rothSlotSplit, rothSlotApply } = await w.load('us/core/accounts/roth-ledger.js');
  // 21,850 contributed and 1,150 earned; 12,000 drawn: 11,400 of contributions and 600 of income, leaving 10,450.
  const L = { basis: 21850, conv: [] },
    sp = rothSlotSplit(L, 1, 23000, 12000, { free: false, qualified: false });
  dollar(sp.fromBasis, 11400, 'contributions');
  dollar(sp.earn, 600, 'income');
  rothSlotApply(L, sp);
  dollar(L.basis, 10450, 'contributions left');
});

it('the 10% additional tax (Publication 590-B, 2025, page 29; Publication 575, 2025, page 28)', async () => {
  const w = await world();
  const { penaltyStatus, rule55Applies } = await w.load('us/core/accounts/penalty-status.js');
  // Publication 575, George: left the job at 49, draws from that plan in the year of turning 55: the exception does not apply.
  const rule55 = rule55Applies({ ruleOf55A: true, ruleOf55B: false }, false, 49, 0);
  c.expect(rule55).toBe(false);
  c.expect(penaltyStatus('k401', 55, { rule55 }).free).toBe(false);
  // Tom Jones: 35, 3,000 from a traditional IRA, no exception: 300.
  // The IRA is all he has, so the year draws exactly that.
  await w.setState({
    singlePerson: true, filingStatus: 'single', ageA: 35, retireAgeA: 35, lifeExpectancyA: 60, incomeA: 0, taxable: 0, cash: 0, cashReserve: 0, bondYears: 0, trad401kA: 0, roth401kA: 0,
    rothIraA: 0, tradIraA: 3000, tradIraBasisPctA: 0, inflation: 0, returnRate: 0, stateTax: 'tx', healthcare: 0, acaEnabled: false, spending: 20000, rothConvEnabled: false, cliffGuardEnabled: false,
  });
  const row = (await engine(w)).simulateRaw().rows[0];
  c.expect(row.traditionalWithdrawn).toBe(3000);
  dollar(row.earlyPenalty, 300, 'Tom Jones');
});

it('Additional Medicare Tax (Form 8959 instructions, 2026, pages 2 to 4)', async () => {
  const w = await world();
  await w.setState({});
  const { payrollTax, additionalMedicareTax } = await w.load('us/core/tax/federal-tax.js');
  const ctx = await w.ctx();
  // The document prints the amount the 0.9% falls on.
  const taxedOn = (wageA, wageB, seNeA, seNeB, filing) => additionalMedicareTax(wageA + seNeA, wageB + seNeB, filing) / 0.009;
  dollar(taxedOn(0, 0, 130000, 0, 'single'), 0, 'Ann');
  dollar(taxedOn(0, 0, 220000, 0, 'single'), 20000, 'Bob');
  dollar(taxedOn(130000, 0, 145000, 0, 'single'), 75000, 'Carl');
  dollar(taxedOn(150000, 175000, 0, 0, 'mfj'), 75000, 'Erin and Frank');
  dollar(taxedOn(130000, 0, 0, 140000, 'mfj'), 20000, 'Kathleen and Liam');
  // Kathleen and Liam owe 180.00, here through the payroll tax of a year.
  const pay = { wageA: 130000, wageB: 0, healthPremiumA: 0, healthPremiumB: 0, filing: 'mfj', year: 0 };
  c.expect(Math.round((payrollTax(ctx, { ...pay, seNeB: 140000 }) - payrollTax(ctx, pay)) * 100) / 100).toBe(180);
});

it('Net Investment Income Tax (26 CFR 1.1411-2(b)(2))', async () => {
  const w = await world();
  const { niitTax } = await w.load('us/core/tax/federal-tax.js');
  // A, single, 50,000 of net investment income: nothing at an income of 190,000, 760 at 220,000.
  c.expect(niitTax(190000, 50000, 'single')).toBe(0);
  dollar(niitTax(220000, 50000, 'single'), 760, 'year 2');
});

it('the deduction for business income (26 CFR 1.199A-1)', async () => {
  const w = await world();
  await w.setState({});
  const { qbiDeduction } = await w.load('us/core/tax/federal-tax.js');
  const ctx = await w.ctx();
  // (c)(3) examples 1 to 3, below the 2018 and the 2026 threshold alike.
  dollar(qbiDeduction(ctx, 100000, 81000, 0, false, 0), 16200, 'example 1');
  dollar(qbiDeduction(ctx, 100000, 74000, 7000, false, 0), 13400, 'example 2');
  dollar(qbiDeduction(ctx, 100000, 270000, 0, true, 0), 20000, 'example 3');
  // (d)(4) example 1: above the range with no wages and no property: nothing. (The planner gives nothing to any business above the range.)
  c.expect(qbiDeduction(ctx, 1000000, 980000, 0, false, 0)).toBe(0);
});

it('half of the self-employment tax (Publication 974, 2025, page 60: Carla Birch)', async () => {
  const w = await world();
  await w.setState({});
  const { selfEmploymentTax } = await w.load('us/core/tax/federal-tax.js');
  // A profit of 30,000, far under the Social Security ceiling of any year: 2,119.
  dollar(selfEmploymentTax(await w.ctx(), 30000, 0, 0, {}).half, 2119, 'deductible half');
});

it('the premium credit (Form 8962 instructions, 2025, page 21; Publication 974, 2025, pages 24, 45 and 60-63)', async () => {
  const w = await world();
  await w.setState({ acaEnhanced: true });
  const { acaExpectedPct } = await w.load('us/core/healthcare/aca.js');
  const ctx = await w.ctx();
  // The form's own rounding: income as a whole percentage of the poverty line (the rest dropped), the figure at four decimals.
  const figure = (percent) => Math.round(acaExpectedPct(ctx, percent / 100, true) * 100 + 1e-6) / 10000;
  // Joe: 77,672 is 380%: 0.0800, a contribution of 6,214 and, on a benchmark premium of 9,600, a credit of 3,386.
  c.expect(figure(380)).toBe(0.08);
  dollar(77672 * figure(380), 6214, 'Joe, contribution');
  dollar(9600 - 77672 * figure(380), 3386, 'Joe, credit');
  // Paulette and Quentin: 117,000 is 375%: 0.0788, 9,220 a year (page 45 prints 9,604 once, a slip: its next line uses 9,220) and 768 a month.
  c.expect(figure(375)).toBe(0.0788);
  dollar(117000 * figure(375), 9220, 'Paulette and Quentin, a year');
  dollar((117000 * figure(375)) / 12, 768, 'Paulette and Quentin, a month');
  // Andrew (page 24): 85,800 is 275%: 4,290 a year, 358 a month.
  dollar(85800 * figure(275), 4290, 'Andrew, a year');
  dollar((85800 * figure(275)) / 12, 358, 'Andrew, a month');
  // Carla: a premium of 13,000, a poverty line of 31,200. Income 97,425: a credit of 6,862. Income 103,337: 1,794 after the 4,200 paid in advance.
  const credit = (income) => 13000 - income * figure(Math.floor((income / 31200) * 100));
  dollar(credit(97425), 6862, 'Carla, step 2');
  dollar(credit(103337) - 4200, 1794, 'Carla, step 4');
});

it('the premium credit after an estimate above the Medicaid line (26 CFR 1.36B-2(c)(2)(vi), example 5)', async () => {
  const w = await world();
  // Taxpayer G: estimated at 140% of the poverty line, the year ends at 130%, inside the Medicaid range: still treated as not eligible for
  // Medicaid, so the credit is settled on the return. The example has no premium; 5,200 is ours. Part of it is paid: not nothing (Medicaid),
  // not all of it (no credit).
  await w.setState({ acaEnhanced: false, stateTax: 'il', medicaidWhenEligible: true });
  const { acaNetCost, fplForHousehold } = await w.load('us/core/healthcare/aca.js');
  const ctx = await w.ctx(),
    paid = acaNetCost(ctx, 1.3 * fplForHousehold(ctx, 1, 0), 1, 5200, 0, 1);
  c.expect(paid > 0).toBe(true);
  c.expect(paid < 5200).toBe(true);
});

it('a child who turns 17 in the year (Schedule 8812 instructions, 2026, page 2, example 1)', async () => {
  const w = await world();
  await w.setState({ children: [{ birthYear: 2009 }] });
  const { childCredits } = await w.load('us/core/tax/federal-tax.js');
  const { dependentsInYear } = await w.load('shared/core/inputs/lists.js');
  const ctx = await w.ctx();
  // 17 on December 30, 2026: neither the child tax credit nor its refundable part. With no income tax to reduce, only the refundable part
  // could pay, and a child of 16 is paid it.
  const refund = (inputs) => childCredits(ctx, dependentsInYear(inputs, 2026), 'mfj', 0, 30000, 0, 30000).refundable;
  c.expect(refund(ctx.inputs)).toBe(0);
  c.expect(refund({ children: [{ birthYear: 2010 }] }) > 0).toBe(true);
  // With tax to reduce, only the 500 for other dependents is left (our figure, not the example's).
  c.expect(childCredits(ctx, dependentsInYear(ctx.inputs, 2026), 'mfj', 0, 100000, 10000, 100000).nonrefundable).toBe(500);
});

// One self-employed person of `profit` whose only contribution is profit sharing at `pct` percent, with a year's own limits.
async function profitSharing(profit, half, pct, compensation, additions) {
  const w = await world();
  await w.setState({});
  const { soloPlanContributions } = await w.load('us/core/income/contributions.js');
  const none = { deferral: 0, catchUp: 0, profit: 0, afterTax: 0, ira: 0, pay: -1, iraDollars: -1 };
  const out = { trad: [0, 0, 0, 0], roth: [0, 0, 0, 0], employeeTrad: 0, employeeRoth: 0, planCut: [0, 0], iraCut: [0, 0] };
  soloPlanContributions({
    se: [profit, 0], half: [half, 0], main: [profit, 0], w2Comp: [0, 0], iraLeft: [0, 0], mainPct: [{ ...none, profit: pct }, none], list: { n: 0, items: [] },
    rooms: { deferral: [0, 0], catchUp: [0, 0], personal: [0, 0], comp: [0, 0] }, annualAdditions: additions, compensation, mainRoth: [false, false], iraPretax: [false, false], megaOn: false,
  }, out);
  return out.trad[1];
}

it("a self-employed person's contribution rate (Publication 560, 2025, page 40, the rate table; page 38, the example of 10%)", async () => {
  const RATES = [
    0.009901, 0.019608, 0.029126, 0.038462, 0.047619, 0.056604, 0.065421, 0.074074, 0.082569, 0.090909, 0.099099, 0.107143, 0.115044, 0.122807, 0.130435, 0.137931,
    0.145299, 0.152542, 0.159664, 0.166667, 0.173554, 0.180328, 0.186992, 0.193548, 0.2,
  ];
  for (let i = 0; i < RATES.length; i++) {
    const got = await profitSharing(100000, 0, i + 1, 350000, 70000);
    c.expect(Math.round((got / 100000) * 1e6) / 1e6, `${i + 1}%`).toBe(RATES[i]);
  }
});

// The examples the planner does not match. Each pins the document's figure and the planner's, so neither can move unseen; what each means
// and who it touches: docs/validation/2026-12-28-official-examples.md.
const differs = (actual, printed, planner, label) => {
  c.expect(actual === printed, `${label}: now equal to the document; move it to the examples that match`).toBe(false);
  c.expect(actual, label).toBe(planner);
};

it('DISAGREES: delayed retirement credits of people born before 1943 (20 CFR 404.313(b)(2), Alan)', async () => {
  const w = await world();
  // Born January 15, 1933, 782.60 at 65, claimed at 66: 11/24 of 1% a month, so 825.60. The planner gives everyone 2/3 of 1%: 845.20.
  await w.setState({
    singlePerson: true, filingStatus: 'single', ageA: 93, retireAgeA: 93, lifeExpectancyA: 98, taxable: 500000, inflation: 0, ssBenefitBasisA: 'pia', ssMonthlyA: 782.6, ssStartAgeA: 66, ssCollectingA: true,
  });
  const { paidBenefitYearly } = await w.load('us/core/income/social-security.js');
  differs(Math.floor((paidBenefitYearly(await w.ctx(), 'A', 93, 1, 1) / 12) * 10 + 1e-6) / 10, 825.6, 845.2, 'Alan');
});

it('DISAGREES: a spouse more than ten years younger (Publication 590-B, 2025, page 8)', async () => {
  const w = await world();
  // 100,000, the owner 75 and the spouse, sole beneficiary, 64: Table II, 25.3, so 3,953. The planner always uses Table III (24.6): 4,065.
  await w.setState({ singlePerson: false, filingStatus: 'mfj', ageA: 75, ageB: 64, retireAgeA: 75, retireAgeB: 64 });
  const { requiredDistributions } = await w.load('us/core/income/distributions.js');
  const r = requiredDistributions(await w.ctx(), {
    traditional: 100000, bondTraditional: 0, age: 75, ageB: 64, singlePerson: false, isSurvivorPeriod: false, deceasedIsA: false, ownerShareA: 1, workingA: false, workingB: false,
    retireAgeA: 75, retireAgeB: 64, accountDollars: [100000, 0, 0, 0],
  });
  differs(Math.round(r.rmdA), 3953, 4065, 'the younger spouse');
});

it('DISAGREES: IRS examples that depart from the rule printed beside them', async () => {
  const w = await world();
  const { iraDeductionLimit } = await w.load('us/core/income/ira-deduction.js');
  const { rmdDivisor } = await w.load('us/core/income/distributions.js');
  // Publication 590-A (2025), page 19, example 1: joint income 126,500 (126,000 to 146,000): 6,825 printed; line 4 of the same worksheet
  // says to round up to the next 10: 6,830.
  differs(iraDeductionLimit(7000, 126500, 126000, 146000), 6825, 6830, 'IRA deduction, example 1');
  // Publication 590-B (2025), page 12, Justin, 73 in 2025: 38,400 / 26.5 = 1,449.06, printed as 1,450.
  differs(Math.round(38400 / rmdDivisor(73)), 1450, 1449, 'Justin, 2025');
  // For 2026, when Justin is 74, the page still divides 34,800 by the figure for 73 (1,313). Table III has 25.5 at 74: 1,365.
  differs(Math.round(34800 / rmdDivisor(74)), 1313, 1365, 'Justin, 2026');
  // Publication 590-B (2025), pages 36-37, Ishmael, 57: 50,000 contributed through 2024 and 5,500 in 2025, 10,000 converted in 2005, 20,000
  // rolled over in 2016, 85,500 drawn in 2025. The page charges the 10% on 10,000 of the 2016 rollover (20,000 on line 1, 10,000 of it exempt for
  // a first home), though page 35 ends that tax five years after a rollover: nothing is charged here.
  const ishmael = await rothDraw([[2000, 50000, 0, 0], [2005, 0, 10000, 0], [2016, 0, 20000, 0], [2025, 5500, 0, 0]], 2025, 57, 110500, 85500);
  differs(ishmael.sp.penaltyBase, 10000, 0, 'Ishmael');
});

it('DISAGREES: examples whose worksheet rounds a rate the planner keeps whole', async () => {
  // Publication 560 (2025), pages 40-41: a profit of 200,000, 13,596 of half the self-employment tax, a plan rate of 8.5%: 14,540 at a rate cut
  // to 0.078. 186,404 x 0.085 / 1.085 is 14,603.
  differs(Math.round(await profitSharing(200000, 13596, 8.5, 350000, 70000)), 14540, 14603, 'Publication 560');
  // Publication 974 (2025): the form drops the decimals of the income percentage and rounds the rate to four. Without that: Paulette and
  // Quentin (page 45) 9,214 for the printed 9,220; Carla at 97,425 (page 61) a credit of 6,856 for the printed 6,862.
  const w = await world();
  await w.setState({ acaEnhanced: true });
  const { acaExpectedPct } = await w.load('us/core/healthcare/aca.js');
  const ctx = await w.ctx(),
    contribution = (income) => (income * acaExpectedPct(ctx, income / 31200, true)) / 100;
  differs(Math.round(contribution(117000)), 9220, 9214, 'Paulette and Quentin');
  differs(Math.round(13000 - contribution(97425)), 6862, 6856, 'Carla');
});
