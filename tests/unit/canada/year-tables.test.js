// The 2027 figures (Canada): the pick by the plan's first year, and taxes, payroll, limits and benefits worked by hand from them.
//
// Expected values are hand-computed literals from the published 2027 amounts (the sources are beside the figures in
// src/canada/core/tax/year-tables.js, province-rules.js and benefits/benefit-rules.js). Inflation is 0 unless a case says otherwise.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const near = (a, b, label) => {
  expect(Math.abs(a - b) <= 0.005, label + ': expected ' + b + ', got ' + a).toBe(true);
};
async function setup(patch = {}, year = 2027) {
  const w = await world();
  const inputs = await w.setState({ inflation: 0, ...patch });
  // Canada's store context takes its tax year from the device clock, which the tests pin to 2026.
  const { newRunContext } = await w.load('shared/core/projection/run-context.js');
  return { w, tax: await w.load('canada/core/tax/tax.js'), ctx: newRunContext({ inputs, taxYear: year }) };
}

it('the set a plan reads follows its first year, the nearest set outside the range', async () => {
  const { w } = await setup();
  const T = await w.load('canada/core/tax/year-tables.js');
  expect([2025, 2026, 2027, 2030].map((y) => T.figuresFor(y).year)).toStrictEqual([2026, 2026, 2027, 2027]);
  expect(Object.keys(T.CA_2027)).toStrictEqual(Object.keys(T.CA_2026));
  const { PROVINCE_RULES, PROVINCE_CHANGES_2027 } = await w.load('canada/core/tax/province-rules.js');
  expect(Object.keys(PROVINCE_CHANGES_2027)).toStrictEqual(Object.keys(PROVINCE_RULES));
  for (const code of Object.keys(PROVINCE_RULES))
    for (const k of Object.keys(PROVINCE_CHANGES_2027[code])) expect(k === 'estimated' || k in PROVINCE_RULES[code], code + '.' + k).toBe(true);
  const { BENEFIT_RULES, BENEFIT_CHANGES_2027 } = await w.load('canada/core/benefits/benefit-rules.js');
  for (const id of Object.keys(BENEFIT_CHANGES_2027))
    for (const k of Object.keys(BENEFIT_CHANGES_2027[id])) expect(k === 'estimated' || k in BENEFIT_RULES[id], id + '.' + k).toBe(true);
});

it('federal tax for 2027', async () => {
  const { tax, ctx } = await setup();
  // 150,000: 14% x 60,044 + 20.5% x 60,044 + 26% x 29,912 = 8,406.16 + 12,309.02 + 7,777.12 = 28,492.30; less 14% x 16,879.
  near(tax.federalTaxCA(ctx, 150000, 0), 26129.24, 'federal, 150,000');
  // 300,000: 20,715.18 + 26% x 66,069 + 29% x 79,046 + 33% x 34,797 = 72,299.47; less 14% x 15,214 (the minimum) = 2,129.96.
  near(tax.federalTaxCA(ctx, 300000, 0), 70169.51, 'federal, 300,000');
  // OAS recovery: 15% of (107,801 - 97,801).
  near(tax.oasClawback(ctx, 107801, 9150, 0), 1500, 'OAS recovery');
  expect([14, 20.5, 26, 29, 33].map((b) => tax.federalBracketCeilingCA(ctx, b))).toStrictEqual([60044, 120088, 186157, 265203, 265203]);
});

it('provincial tax for 2027 on 100,000, one person of 40, no other credits', async () => {
  // Bracket tax less the basic personal amount at the lowest rate. Ontario: 6,224.3765 + surtax 20% x 284.3765 = 56.8753
  // + the 750 Health Premium. Quebec: the 2,240 living-alone amount is gone (18.75% x 55,690 of reduction).
  const want = { on: 7031.2518, bc: 5902.281, ab: 6893.52, sk: 9132.845, mb: 10129.26, qc: 13460.39, nb: 10212.336, ns: 12504.755, pe: 11767.8924, nl: 10575.18 };
  for (const [code, expected] of Object.entries(want)) {
    const { tax, ctx } = await setup({ province: code });
    near(tax.provincialTaxCA(ctx, 100000, 0, 0, 40), expected, code);
  }
});

it('payroll for 2027 on wages of 90,000', async () => {
  // CPP 5.75% x 73,200 = 4,209.00; CPP2 4% x 10,700 = 428.00; EI 1.64% x 70,800 = 1,161.12.
  const on = await setup({ province: 'on' });
  near(on.tax.payrollItems(on.ctx, 90000, 0).cash, 5798.12, 'Ontario');
  // Deduction: 1% x 73,200 + 428. Federal credit: 4.75% x 73,200 + 1,161.12 + 1,540.
  near(on.tax.payrollItems(on.ctx, 90000, 0).deduction, 1160, 'the enhanced part');
  near(on.tax.payrollItems(on.ctx, 90000, 0).fedCredit, 6178.12, 'the federal credit amounts');
  // QPP 6.3% x 73,200 = 4,611.60; 428.00; EI 1.29% x 70,800 = 913.32; QPIP 0.43% x 90,000 = 387.00.
  const qc = await setup({ province: 'qc' });
  near(qc.tax.payrollItems(qc.ctx, 90000, 0).cash, 6339.92, 'Quebec');
});

it('the 2027 contribution limits: RRSP 35,390, TFSA 7,500', async () => {
  const { w, ctx } = await setup({ rrspPctA: 100, tfsaPctA: 100 });
  const { retirementContributions } = await w.load('canada/core/income/year-stages.js');
  const c = retirementContributions(ctx, { wageA: 300000, wageB: 0, year: 0, limitFactor: 1, futureBuy: { buyYear: 0 }, fhsaUsedA: 0, fhsaUsedB: 0, room: { rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0 }, age: 40, ageB: 40 });
  expect(c.rrspContribA).toBe(35390);
  expect(c.rothContrib).toBe(7500);
});

it('the 2027 child and groceries benefits, and a province with a 2027 row', async () => {
  const profile = { year: 0, otherA: 30000, otherB: 30000, ageA: 40, ageB: 40, dependents: [{ age: 3, student: false, qualifyingChild: true }] };
  const run = async (province) => {
    const { w, ctx } = await setup({ province });
    const b = await w.load('canada/core/benefits/benefits.js');
    b.benefitsFor(ctx, profile, 0, 0);
    return b.getBenefits();
  };
  const on = await run('on');
  // CCB 8,369 - 7% x (60,000 - 39,231) = 6,915.17. CGEB 457 x 2 + 240 - 5% x (60,000 - 47,639) = 535.95.
  near(on.ccb, 6915.17, 'CCB');
  near(on.cgeb, 535.95, 'CGEB');
  // Quebec family allowance: 60,000 is under the 62,169 couple threshold, the full 3,165.
  near((await run('qc')).provChild, 3165, 'Quebec family allowance');
});

it('the province note names the year of its figures', async () => {
  const { w } = await setup();
  const { provinceTaxTreatmentNote } = await w.load('canada/core/tax/province-rules.js');
  expect(provinceTaxTreatmentNote('mb', 2026)).toContain("Manitoba's 2026 provincial brackets");
  expect(provinceTaxTreatmentNote('mb', 2027)).toContain("Manitoba's 2027 provincial brackets");
});

it('a plan that starts in 2026 keeps the 2026 set', async () => {
  const { tax, ctx } = await setup({ province: 'on' }, 2026);
  // 150,000: 8,193.22 + 11,997.01 + 26% x 32,955 (8,568.30) = 28,758.53; less 14% x 16,452.
  near(tax.federalTaxCA(ctx, 150000, 0), 26455.25, 'federal, 2026');
});

// Worked out from published indexing, not published on 2026-12-26 (`estimated` in the rows, and the comment on `cpp` in the year
// table). When the official amounts are out, put them in and work these cases again.
it('estimated for 2027: the provincial benefits; the GIS as published', async () => {
  const run = async (province, profile) => {
    const { w, ctx } = await setup({ province });
    const b = await w.load('canada/core/benefits/benefits.js');
    b.benefitsFor(ctx, { year: 0, otherB: 0, ageB: 40, ...profile }, 0, 0);
    return b.getBenefits();
  };
  const kid = { age: 8, student: false, qualifyingChild: true };
  const couple = { otherA: 30000, ageA: 40, dependents: [kid] };
  // Ontario, one child, family income 30,000: 1,796.88 - 8% x (30,000 - 27,429) = 1,591.20. The sales tax credit: 3 x 386, under 37,071.
  const on = await run('on', couple);
  near(on.provChild, 1591.2, 'Ontario Child Benefit');
  // With 12,000 of rent (2,400 of occupancy cost): 296 + 240 + 75 = 611 more.
  near((await run('on', { ...couple, rentPaid: 12000 })).provCredit - on.provCredit, 611, 'Ontario energy and property tax credit');
  near(on.provCredit, 1158, 'Ontario Sales Tax Credit');
  // Alberta, one child, no wages, 30,000: 1,560 - 8.05% x (30,000 - 28,678) = 1,453.579.
  near((await run('ab', couple)).provChild, 1453.579, 'Alberta Child and Family Benefit');
  // Saskatchewan: 496 x 2 + 195, under 39,345.
  near((await run('sk', couple)).provCredit, 1187, 'Saskatchewan Low-Income Tax Credit');
  // A single person of 70 in Newfoundland and Labrador: 1,944 - 11.66% x (35,000 - 31,412) = 1,525.6392.
  near((await run('nl', { singlePerson: true, otherA: 35000, ageA: 70, oasA: 9150 })).provSenior, 1525.6392, 'NL Seniors Benefit');
  // The GIS of a single person with OAS and nothing else, January 2027: 1,143.46 a month.
  near((await run('bc', { singlePerson: true, otherA: 9150, ageA: 70, oasA: 9150 })).gis, 13721.52, 'GIS');
});

it("estimated for 2027: the CPP survivor's pension", async () => {
  const { w } = await setup();
  const { survivorCppYearly } = await w.load('canada/core/income/cpp-oas.js');
  const monthly = (age, late, own, year) =>
    survivorCppYearly({ cppMonthlyA: late, cppMonthlyB: own, cppBenefitBasisA: 'at65', cppBenefitBasisB: 'at65', cppStartAgeA: 65, cppStartAgeB: 65 }, 'B', age, year) / 12;
  // 244.60 + 37.5% x 1,000; the 2026 plan keeps 238.17.
  near(monthly(50, 1000, 0, 2027), 619.6, 'under 65');
  near(monthly(50, 1000, 0, 2026), 613.17, 'under 65, 2026');
  // Their own 1,300 and the survivor's part together stop at 1,490.42 (1,300 + 600 - 240 = 1,660).
  near(monthly(70, 1000, 1300, 2027), 1490.42, 'the largest basic pension');
});
