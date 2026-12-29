// State rules corrected after the first-user audit (2026-12-25; docs/validation/2026-12-25-audit-findings.md).
//
// Each case runs real STATE_RULES rows for tax year 2026 (yearIndex 0) or later with inflation 0. Expected values are worked by
// hand in the comments, or compare two runs that must agree; the tolerance is half a cent, written out.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const near = (a, b, label) => {
  expect.soft(Math.abs(a - b) <= 0.005, label + ': expected ' + b + ', got ' + a).toBe(true);
};

// (code, sources, filing, yearIndex) => the state's tax; one world per test.
async function states() {
  const w = await world();
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  const st = await w.setState({ inflation: 0 });
  w.setTaxYear(2026);
  const now = await w.ctxBuilder();
  return (code, sources, filing = 'single', yearIndex = 0) => {
    st.stateTax = code;
    return stateIncomeTax(now(), Object.assign({ wages: 0, pension: 0, retirement: 0, gains: 0, taxableSS: 0, ages: [40] }, sources), filing, yearIndex);
  };
}
const kid = (age) => ({ age, student: false, qualifyingChild: true });

it('qualified dividends are ordinary income where the state only favors capital gains', async () => {
  const tax = await states();
  // 60,000 of wages and 10,000 of qualified dividends (carried inside the gains) are taxed as 70,000 of wages.
  for (const code of ['ar', 'mo', 'mt', 'nm', 'sc', 'wi'])
    for (const filing of ['single', 'mfj'])
      near(tax(code, { wages: 60000, gains: 10000, qualifiedDividends: 10000 }, filing), tax(code, { wages: 70000 }, filing), code + ' ' + filing);
  // Wisconsin, 5,000 of the 10,000 are gains: 30% of those only is left out, so 60,000 + 5,000 + 3,500 of income.
  near(tax('wi', { wages: 60000, gains: 10000, qualifiedDividends: 5000 }), tax('wi', { wages: 68500 }), 'wi, half gains');
  // North Dakota leaves out 40% of both, so the split changes nothing.
  near(tax('nd', { wages: 90000, gains: 10000, qualifiedDividends: 10000 }), tax('nd', { wages: 90000, gains: 10000 }), 'nd');
  // Washington's excise is on capital gains: 390,000 of gains and dividends, 100,000 of it dividends, is exactly the deduction;
  // with 20,000 of dividends 80,000 is over it, 7%.
  near(tax('wa', { gains: 390000, qualifiedDividends: 100000 }), 0, 'wa under the deduction');
  near(tax('wa', { gains: 390000, qualifiedDividends: 20000 }), 5600, 'wa over it');
});

it('taxFor hands the state the qualified dividends, on one return and on two', async () => {
  const w = await world();
  const { taxFor } = await w.load('us/core/tax/federal-tax.js');
  const st = await w.setState({ inflation: 0 });
  w.setTaxYear(2026);
  const now = await w.ctxBuilder();
  const person = (o) => Object.assign({ year: 0, filing: 'single', singlePerson: true, otherA: 0, otherB: 0, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0, ageA: 55, ageB: null, invOrd: 0, invQual: 0, propertyTax: 0, mortgageInterest: 0, dependents: [], ownerShareA: 1, k401FracA: 0, k401FracB: 0, conv: 0 }, o);
  const state = (p, gains) => {
    st.stateTax = 'wa';
    const a = taxFor(now(), p, gains, 0);
    st.stateTax = 'tx';
    return a - taxFor(now(), p, gains, 0);
  };
  // Washington, standard deduction: 1,000,000 of dividends owes nothing; 390,000 of realized gains owes 7% of 100,000.
  near(state(person({ invQual: 1000000 }), 0), 0, 'single, dividends');
  near(state(person({ filing: 'mfj', singlePerson: false, ageB: 55, invQual: 1000000 }), 0), 0, 'joint, dividends');
  near(state(person({ filing: 'mfj', singlePerson: false, ageB: 55, invQual: 50000 }), 390000), 7000, 'joint, both');
  // Two returns split both in half: 195,000 of gains each is under the deduction.
  near(state(person({ singlePerson: false, ageB: 55, ownerShareA: 0.5, invQual: 2000000 }), 390000), 0, 'two returns');
});

it('income tests read the income the state names', async () => {
  const tax = await states();
  // South Carolina, single, 68. Pension 40,000, taxable Social Security 20,000: federal AGI 60,000. The $15,000 deduction loses
  // 20,000 / 55,000 of itself: 9,545.4545. Taxable 40,000 - 9,545.4545 - 15,000 (age 65) = 15,454.5455 at 1.99% = 307.5455.
  near(tax('sc', { pension: 40000, pensionA: 40000, taxableSS: 20000, ages: [68] }), 307.5455, 'sc');
  // Missouri, single, 70: withdrawals 40,000, taxable Social Security 20,000, federal tax 5,000. Line 6 is 60,000, so 15% of the
  // federal tax (750) is deducted, not the 25% of 40,000. The private pension exemption is gone over 31,000.
  const mo = { retirement: 40000, retirementA: 40000, taxableSS: 20000, taxableSSA: 20000, federalTax: 5000, ages: [70] };
  near(tax('mo', mo), tax('mo', { ...mo, federalTax: 0, retirement: 39250, retirementA: 39250 }), 'mo');
  // Oregon, single, 70: withdrawals 110,000 and taxable Social Security 21,000 make 131,000, over 130,000: 60% of the $8,750 cap,
  // 5,250, of a federal tax of 20,000. (An added 65+ deduction applies to both sides.)
  const or = { retirement: 110000, taxableSS: 21000, federalTax: 20000, ages: [70] };
  near(tax('or', or), tax('or', { ...or, federalTax: 0, retirement: 104750 }), 'or');
});

it('Maryland: 401(k) money in the pension exclusion, the senior credit and the exemption steps', async () => {
  const tax = await states();
  // Single, 70, benefits 24,000 received (taxable 10,000), withdrawals 50,000, all from a 401(k): 40,600 - 24,000 = 16,600 is
  // excluded. AGI 33,400 - 3,400 - 3,200 - 1,000 = 25,800: 20 + 30 + 40 + 22,800 x 4.75% = 1,173, less the 1,000 credit,
  // plus 3.2% county tax of 25,800 = 825.60. From an IRA nothing is excluded: 16,600 more at 7.95%.
  const p = { retirement: 50000, retirementA: 50000, retirement401kA: 50000, ssBenefits: 24000, ssBenefitsA: 24000, taxableSS: 10000, ages: [70] };
  near(tax('md', p), 173 + 825.6, '401(k)');
  near(tax('md', { ...p, retirement401kA: 0 }), 173 + 825.6 + 16600 * 0.0795, 'IRA');
  // The credit reads federal AGI: 95,000 with 10,000 of Social Security is over 100,000 and has none.
  const w = (o) => tax('md', { wages: 95000, ages: [70], ...o });
  near(w({ taxableSS: 5000 }), w({}), 'at the limit');
  // Over it the 1,000 credit goes and the exemption halves (1,600 more taxed at 4.75% + 3.2%).
  near(w({ taxableSS: 10000 }) - w({}), 1000 + 1600 * 0.0795, 'over the limit');
  // Joint, both 65: 1,750; one: 1,000 (and the other's 1,000 exemption is gone: 79.50).
  const j = (ages) => tax('md', { wages: 100000, ages }, 'mfj');
  near(j([70, 60]) - j([70, 70]), 750 + 79.5, 'joint credit');
  // Joint 180,000 with two children: a quarter of four exemptions of 3,200.
  near(tax('md', { wages: 180000, ages: [40, 40], dependents: [kid(5), kid(10)] }, 'mfj') - tax('md', { wages: 176800, ages: [40, 40] }, 'mfj'), 1600 * 0.082, 'a quarter of the exemptions, at 5% + 3.2%');
});

const two = (code, tax) => (a, b, ages, o) => tax(code, { retirement: a + b, retirementA: a, retirementB: b, ages, ...o }, 'mfj');

it('Michigan: early withdrawals, one joint limit, the deduction from 67', async () => {
  const tax = await states();
  const one = (o, y) => tax('mi', { retirement: 50000, retirementA: 50000, ages: [55], ...o }, 'single', y);
  near(one({}), 44100 * 0.0425, 'at 55: 50,000 less the 5,900 exemption is taxed');
  near(one({ ages: [60] }), 0, 'at 60: excluded');
  // 100,000 each at 62: 200,000 - 135,220 - 11,800 = 52,980.
  near(two('mi', tax)(100000, 100000, [62, 62]), 52980 * 0.0425, 'joint limit');
  // 68 and 68, 100,000 of gains and 20,000 of taxable Social Security: 100,000 - 40,000 = 60,000 at 4.25%; from 2029 the
  // Social Security comes off the 40,000: 80,000.
  const g = { gains: 100000, taxableSS: 20000, ages: [68, 68] };
  near(tax('mi', g, 'mfj', 0), 2550, '2026');
  near(tax('mi', g, 'mfj', 3), 3400, '2029');
});

it('Maine: IRA money from 59 and a half, 401(k) money from 55', async () => {
  const tax = await states();
  // 40,000 at 56: wages of 40,000 owe the same when none of it is excluded, 20,000 when half is 401(k) money.
  const me = (o) => tax('me', { retirement: 40000, retirementA: 40000, retirement401kA: 0, ages: [56], ...o });
  near(me({}), tax('me', { wages: 40000 }), 'IRA at 56');
  near(me({ retirement401kA: 20000 }), tax('me', { wages: 20000 }), 'half 401(k) at 56');
  near(me({ retirement401kA: 40000, ages: [54] }), tax('me', { wages: 40000 }), '401(k) at 54');
  near(me({ ages: [60] }), 0, 'IRA at 60');
});

it('Wisconsin: a couple both 67 or older shares $48,000; Oklahoma: no age test', async () => {
  const tax = await states();
  const wi = two('wi', tax);
  near(wi(60000, 0, [70, 70]), tax('wi', { wages: 12000, ages: [70, 70] }, 'mfj'), 'one spouse drew it all');
  near(wi(60000, 0, [70, 60]), tax('wi', { wages: 36000, ages: [70, 60] }, 'mfj'), 'one is 67 or older');
  near(tax('ok', { retirement: 30000, retirementA: 30000, ages: [50] }), tax('ok', { wages: 20000, ages: [50] }), 'ok at 50');
});

it('Georgia: investment income in the exclusion, the dependent exemption and the credit under 6', async () => {
  const tax = await states();
  // Single, 66: withdrawals 30,000, interest 20,000 (inside the wages line, as taxFor builds it) and gains 40,000: 90,000 less 65,000
  // less 15,000 = 10,000 at 4.99%.
  near(tax('ga', { retirement: 30000, retirementA: 30000, wages: 20000, interest: 20000, gains: 40000, ages: [66] }), 499, 'single');
  // Joint, 66 and 50, gains 100,000: only the older spouse's half. 100,000 - 50,000 - 30,000 = 20,000.
  near(tax('ga', { gains: 100000, ages: [66, 50] }, 'mfj'), 998, 'joint');
  // Joint 100,000 of pay, children 3 and 8: 100,000 - 30,000 - 10,000 = 60,000, 2,994 less 250.
  near(tax('ga', { wages: 100000, ages: [40, 40], dependents: [kid(3), kid(8)] }, 'mfj'), 2744, 'children');
});

it('Alabama: the federal tax beside the standard deduction, and $6,000 at 65', async () => {
  const tax = await states();
  // Single, 40, pay 60,000, federal tax 5,000: 60,000 - 2,500 - 5,000 - 1,500 = 51,000: 10 + 100 + 48,000 x 5% = 2,510.
  near(tax('al', { wages: 60000, federalTax: 5000 }), 2510, 'federal tax');
  // Joint, 70 and 60, withdrawals 30,000 each and a 20,000 pension: the pension is exempt, 6,000 of the older one's draw too.
  const p = { pension: 20000, pensionA: 20000, retirement: 60000, retirementA: 30000, retirementB: 30000, ages: [70, 60] };
  near(tax('al', p, 'mfj'), tax('al', { wages: 54000, ages: [70, 60] }, 'mfj'), 'withdrawals');
});

it('Idaho, Arkansas, Arizona, DC, Montana, Oregon', async () => {
  const tax = await states();
  // Idaho, single: 60,000 - 16,100 - 4,811 = 39,089 at 5.3%, less the $155 food credit.
  near(tax('id', { wages: 60000 }), 39089 * 0.053 - 155, 'id');
  // Arkansas, single, 80,000 of pay: 77,530 taxable: 112 + 144 + 353.60 + 51,130 x 3.7%, less $29.
  near(tax('ar', { wages: 80000 }), 609.6 + 51130 * 0.037 - 29, 'ar');
  // 102,470: 100,000 taxable on the second table: 94 + 95,300 x 3.7%, less $29.
  near(tax('ar', { wages: 102470 }), 94 + 95300 * 0.037 - 29, 'ar, over 97,600');
  // Arizona, single, 70: 60,000 - 16,100 - 6,000 (the federal senior deduction) - 2,100 = 35,800 at 2.5%.
  near(tax('az', { wages: 60000, ages: [70] }), 895, 'az, 70');
  near(tax('az', { wages: 60000 }) - tax('az', { wages: 60000, dependents: [kid(5), kid(17)] }), 150, 'az, children');
  // DC: no child credit.
  near(tax('dc', { wages: 60000, dependents: [kid(5)] }), tax('dc', { wages: 60000 }), 'dc');
  // Montana, single, 70, low bracket: 5,660 more off at 4.7%, on top of what the federal deductions already take off.
  const at = (y) => tax('mt', { wages: 60000, ages: [70] }, 'single', y);
  near(at(0), (60000 - 16100 - 2050 - 6000 - 5660) * 0.047, 'mt');
  // Oregon: 9.9% over 125,000 (no federal tax given); one dollar more costs 9.9 cents there and 8.75 just under.
  near(tax('or', { wages: 200000 + 1000 }) - tax('or', { wages: 200000 }), 99, 'or, over');
  near(tax('or', { wages: 121000 }) - tax('or', { wages: 120000 }), 87.5, 'or, under');
});

it('West Virginia: the 8,000 at 65 is less the filer\'s own Social Security', async () => {
  const tax = await states();
  // Single, 70, 40,000 of pay and 5,000 of taxable benefits (exempt): 40,000 - 2,000 - 3,000 = 35,000. 211 + 421.50 + 316 = 948.50.
  near(tax('wv', { wages: 40000, taxableSS: 5000, taxableSSA: 5000, ages: [70] }), 948.5, 'single');
  // Joint, both 70, pensions of 60,000, benefits of 10,000 and 2,000: nothing left for one, 6,000 for the other.
  // 60,000 - 4,000 - 6,000 = 50,000: 211 + 421.50 + 474 + 422 = 1,528.50.
  near(tax('wv', { pension: 60000, taxableSS: 12000, taxableSSA: 10000, taxableSSB: 2000, ages: [70, 70] }, 'mfj'), 1528.5, 'joint');
});

it('Arizona: the 25% subtraction is for capital gains, not dividends', async () => {
  const tax = await states();
  // Single: gains 30,000 x 75% + dividends 10,000 - 16,100 = 16,400 at 2.5%.
  near(tax('az', { gains: 40000, qualifiedDividends: 10000 }), 410, 'az');
});

it('Maine: the 2026 amount at 65 by filing status', async () => {
  const tax = await states();
  // Single, 70: 60,000 - 15,700 - 5,300 - 2,050 = 36,950: 5.8% x 27,400 = 1,589.20 + 6.75% x 9,550 = 644.625.
  near(tax('me', { wages: 60000, ages: [70] }), 2233.825, 'single, 70');
});

it('fixed limits do not grow with inflation (Oregon, Utah, Vermont)', async () => {
  const w = await world();
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  const st = await w.setState({ inflation: 3 });
  w.setTaxYear(2026);
  const now = await w.ctxBuilder();
  const tax = (code, o, y) => {
    st.stateTax = code;
    return stateIncomeTax(now(), { wages: 0, pension: 0, retirement: 0, gains: 0, taxableSS: 0, ages: [70], ...o }, 'single', y);
  };
  near(tax('or', { wages: 141000, ages: [40] }, 20) - tax('or', { wages: 140000, ages: [40] }, 20), 99, 'or: 9.9% over 125,000 in 2046');
  // Utah, low income: the credit is the whole 4.45% on the benefits, no more.
  near(tax('ut', { wages: 40000, taxableSS: 10000 }, 20), tax('ut', { wages: 50000 }, 20) - 445, 'ut');
  // Utah: the credit's 54,000 start is fixed, so at 104,000 in 2046 the 2.5% over it (1,250) takes all 445 of it.
  near(tax('ut', { wages: 94000, taxableSS: 10000 }, 20), tax('ut', { wages: 104000 }, 20), 'ut, over the start');
  // Vermont: 56,000 and more of AGI is in the phase-out in 2046 as in 2026; at 65,000 every benefit is taxed.
  near(tax('vt', { wages: 55000, taxableSS: 10000 }, 20), tax('vt', { wages: 65000 }, 20), 'vt');
});

it('Virginia: one age deduction for a couple, and the standard deduction schedule', async () => {
  const tax = await states();
  // Joint, both 70, 85,000: 24,000 - 10,000 = 14,000. One of them 70: 12,000 - 10,000 = 2,000, 12,000 and the second 800 more taxed at 5.75%.
  const j = (ages, y) => tax('va', { wages: 85000, ages }, 'mfj', y);
  near(j([70, 60]) - j([70, 70]), 736, 'age deduction');
  // 5.75% of each change of the joint deduction: 900, 200, -12,600.
  const s = (y) => tax('va', { wages: 85000, ages: [40, 40] }, 'mfj', y);
  near(s(0) - s(1), 51.75, '2027');
  near(s(1) - s(2), 11.5, '2028');
  near(s(4) - s(3), 724.5, '2030');
});

it('Rhode Island: the 2026 limits and the 2027 law', async () => {
  const tax = await states();
  const ss = (y, age, wages) => tax('ri', { wages, taxableSS: 20000, taxableSSA: 20000, ages: [age] }, 'single', y);
  near(ss(0, 70, 90000), tax('ri', { wages: 90000, ages: [70] }), 'AGI 110,000 is under the limit');
  near(ss(0, 63, 80000), tax('ri', { wages: 100000, ages: [63] }), '63 in 2026: taxed');
  // 2027: 80,000 less 11,550 and 5,400 is 63,050, at 3.75%.
  near(ss(1, 63, 80000), 2364.375, '63 in 2027: not taxed');
  // Pay of 2,016,450. 2026: taxable 2,000,000, 3,076.875 + 4,959 + 5.99% of 1,813,550 = 116,667.52. From 2027 (11,550 and 5,400 off,
  // brackets at 84,700 and 192,550): taxable 1,999,500, 3,176.25 + 5,122.875 + 5.99% of 1,806,950 = 116,535.43, 132.09 less;
  // and 1% (2027), 2% (2028), 3% (from 2029) of the 999,500 over 1,000,000.
  const top = (y) => tax('ri', { wages: 2000000 + 16450 }, 'single', y) - tax('ri', { wages: 2000000 + 16450 }, 'single', 0);
  near(top(1), 9862.91, '2027');
  near(top(2), 19857.91, '2028');
  near(top(3), 29852.91, '2029');
  // Two children, joint: 660 to 110,640; 114,000 is one step over, 528; none in 2026.
  // The 2027 deduction and four exemptions take 44,750 off, 2026's 43,400: 1,350 at 3.75% is 50.625 less tax.
  const k = (wages, y) => tax('ri', { wages, ages: [40, 40] }, 'mfj', 0) - tax('ri', { wages, ages: [40, 40], dependents: [kid(18), kid(3)] }, 'mfj', y);
  near(k(114000, 1) - k(114000, 0), 578.625, 'credit, one step');
  near(k(110000, 1) - k(110000, 0), 710.625, 'credit, whole');
});

it('Washington from 2028: 9.9% of AGI over 1,000,000, less the gains tax', async () => {
  const tax = await states();
  const wa = (o, y) => tax('wa', { ages: [50, 50], ...o }, 'mfj', y);
  near(wa({ wages: 1500000 }, 1), 0, '2027');
  near(wa({ wages: 1500000 }, 2), 49500, '2028, pay');
  // The gains tax: 7% over 290,000.
  near(wa({ gains: 390000 }, 0), 7000, '2026, gains');
  // Gains alone, 1,278,000: the excise is 7% of 988,000 = 69,160, more than 9.9% of 278,000 = 27,522.
  near(wa({ gains: 1278000 }, 2), 69160, '2028, gains');
  // With 1,000,000 of pay: 9.9% of 1,278,000 = 126,522 in all.
  near(wa({ wages: 1000000, gains: 1278000 }, 2), 126522, '2028, both');
});

it('New Jersey: one joint retirement cap and the 2026-2028 child credit', async () => {
  const tax = await states();
  // Joint, both 70, 50,000 each of retirement income (100,000): all excluded. 60,000 and 60,000 is 120,000: half of it, whatever the 100,000 cap.
  const nj = two('nj', tax);
  near(nj(50000, 50000, [70, 70]), 0, '100,000');
  near(nj(60000, 60000, [70, 70]), tax('nj', { wages: 60000, ages: [70, 70] }, 'mfj'), '120,000');
  const c = (wages, y) => tax('nj', { wages }, 'single', y) - tax('nj', { wages, dependents: [kid(3)] }, 'single', y);
  // Taxable 25,000 after 2,500 of exemptions (1,500 of it the child's, 1.75%): 1,250, from 2029 1,000.
  near(c(27500, 0) - c(27500, 3), 250, 'credit, 2026 against 2029');
  near(tax('nj', { wages: 27500, dependents: [kid(3)] }), 280 + 5000 * 0.0175 - 1250, 'credit, 2026');
});

it('Pennsylvania, New Jersey, Massachusetts: contributions the state taxes', async () => {
  const w = await world();
  const { runProjection } = await w.load('us/core/projection/run-projection.js');
  const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  // One worker, 40, $120,000 of pay, nothing else: the state's part of the first year's tax is the run in the state less the run in
  // Texas. Itemizing is off the table (no property tax, and state tax under the standard deduction), so the federal tax is the same.
  const run = async (stateTax, patch) => {
    const st = await w.setState({ singlePerson: true, filingStatus: 'single', ageA: 40, retireAgeA: 60, incomeA: 120000, inflation: 0, raise: 0, stateTax, tenure: 'rent', rent: 0, spending: 20000, healthcare: 0, ssMonthlyA: 0, matchA: 0, k401PctA: 0, iraPctA: 0, k401TypeA: 'traditional', iraTypeA: 'traditional', ...patch });
    w.setTaxYear(2026);
    return runProjection(await w.ctx(), { mode: STANDARD_MODE, source: standardYearSource(st), retireAgeA: st.retireAgeA, retireAgeB: st.retireAgeB }).rows;
  };
  const stateTaxOf = async (code, patch) => (await run(code, patch))[0].tax - (await run('tx', patch))[0].tax;
  const none = {}, plan = { k401PctA: 100 }, ira = { iraPctA: 100 };
  // Pennsylvania taxes both: the same tax with and without.
  const pa = await stateTaxOf('pa', none);
  near(await stateTaxOf('pa', plan), pa, 'pa, 401(k)');
  near(await stateTaxOf('pa', ira), pa, 'pa, IRA');
  // New Jersey and Massachusetts tax the IRA contribution only.
  for (const [code, rate] of [['nj', 0.0637], ['ma', 0.05]]) {
    const base = await stateTaxOf(code, none);
    near(await stateTaxOf(code, ira), base, code + ', IRA');
    near(base - (await stateTaxOf(code, plan)), 24500 * rate, code + ', 401(k)');
  }
});

it('a taxed contribution comes out first and is not taxed twice', async () => {
  const w = await world();
  const { taxFor } = await w.load('us/core/tax/federal-tax.js');
  const st = await w.setState({ inflation: 0 });
  w.setTaxYear(2026);
  const now = await w.ctxBuilder();
  const person = (o) => Object.assign({ year: 0, filing: 'single', singlePerson: true, otherA: 0, otherB: 0, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0, ageA: 50, ageB: null, invOrd: 0, invQual: 0, propertyTax: 0, mortgageInterest: 0, dependents: [], ownerShareA: 1, k401FracA: 0, k401FracB: 0, conv: 0 }, o);
  const state = (code, p, draw) => {
    st.stateTax = code;
    const a = taxFor(now(), p, 0, draw);
    st.stateTax = 'tx';
    return a - taxFor(now(), p, 0, draw);
  };
  const on = { stateAddOn: true, stateAddA: 0, stateAddB: 0, stateBasisA: 30000, stateBasisB: 0 };
  // Massachusetts, 100,000 drawn at 50 with 30,000 of basis: 5% of 30,000 less.
  near(state('ma', person({}), 100000) - state('ma', person(on), 100000), 1500, 'ma');
  near(state('pa', person({}), 100000) - state('pa', person(on), 100000), 921, 'pa');
  // Joint, the basis is Partner A's and A owns a tenth of the pool: only 10,000 of the 30,000 is used this year.
  const joint = { filing: 'mfj', singlePerson: false, ageB: 50, ownerShareA: 0.1 };
  near(state('pa', person(joint), 100000) - state('pa', person({ ...joint, ...on }), 100000), 307, 'pa, joint');
});

it("Michigan: the 2029 change to the senior deduction leaves the personal exemption's indexing alone", async () => {
  const w = await world();
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  await w.setState({ stateTax: 'mi', inflation: 2.5 });
  w.setTaxYear(2026);
  const ctx = await w.ctx();
  // Four exemptions of 6,100 indexed from 2027: 24,400 x 1.025^2 = 25,635.25 in 2029; (100,000 - 25,635.25) x 4.25% = 3,160.50.
  near(stateIncomeTax(ctx, { wages: 100000, pension: 0, retirement: 0, gains: 0, taxableSS: 0, ages: [40, 40], dependents: [kid(8), kid(10)] }, 'mfj', 3), 3160.5, '2029');
});
