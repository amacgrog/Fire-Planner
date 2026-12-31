// State rows that change in tax year 2027, against figures worked by hand from the published amounts.
//
// Each case runs one real STATE_RULES row for tax year 2027 with inflation 0. The expected values are hand-computed literals.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const near = (a, b, label) => {
  expect(Math.abs(a - b) <= 0.005, label + ': expected ' + b + ', got ' + a).toBe(true);
};

// One state's tax in tax year `startYear + yearIndex` for a plan starting in `startYear`.
async function stateTax(code, sources, filing, { startYear = 2027, yearIndex = 0, inflation = 0 } = {}) {
  const w = await world();
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  await w.setState({ stateTax: code, inflation });
  w.setTaxYear(startYear);
  const ctx = await w.ctx();
  const s = Object.assign({ wages: 0, pension: 0, retirement: 0, gains: 0, taxableSS: 0, ages: [40] }, sources);
  return stateIncomeTax(ctx, s, filing, yearIndex);
}

it('Minnesota: the 2027 brackets, deduction and Social Security subtraction', async () => {
  // Tax Year 2027 Inflation-Adjusted Amounts. Single, wages 100,000: 100,000 - 15,800 = 84,200.
  // 5.35% x 34,390 = 1,839.865; 6.8% x 49,810 = 3,387.08; 5,226.945.
  near(await stateTax('mn', { wages: 100000 }, 'single'), 5226.945, 'MN single, wages 100,000');
  // Wages 90,000 and 10,000 of taxable benefits: AGI 100,000 is 10,790 over 89,210, three steps of 4,000: 70% subtracted.
  // 100,000 - 7,000 - 15,800 = 77,200. 1,839.865 + 6.8% x 42,810 (2,911.08) = 4,750.945.
  near(await stateTax('mn', { wages: 90000, taxableSS: 10000, ssBenefits: 10000 }, 'single'), 4750.945, 'MN single, benefits 70% subtracted');
});

it('Missouri: the 2027 brackets, with the federal 2027 deduction', async () => {
  // Wages 160,000 (no federal tax deduction over 125,000): 160,000 - 16,600 = 143,400. 1,392 x (2 + 2.5 + 3 + 3.5 + 4 + 4.5)%
  // = 271.44; 4.7% x (143,400 - 9,744 = 133,656) = 6,281.832; 6,553.272.
  near(await stateTax('mo', { wages: 160000 }, 'single'), 6553.272, 'MO single, wages 160,000');
});

it('North Carolina: 3.49%; Kentucky: a $3,470 deduction', async () => {
  // 60,000 - 12,750 = 47,250 x 3.49% = 1,649.025. 60,000 - 3,470 = 56,530 x 3.5% = 1,978.55.
  near(await stateTax('nc', { wages: 60000 }, 'single'), 1649.025, 'NC single');
  near(await stateTax('ky', { wages: 60000 }, 'single'), 1978.55, 'KY single');
});

it('North Carolina: 3.24% from 2030 to 2032, 2.99% from 2033', async () => {
  // G.S. 105-153.7(a) as rewritten by S.L. 2026-41, sec. 44.1. 60,000 - 12,750 = 47,250: x 3.49% = 1,649.025, x 3.24% = 1,530.90,
  // x 2.99% = 1,412.775. A plan that starts in 2026: years 3, 4, 6, 7 and 30 are 2029, 2030, 2032, 2033 and 2056.
  for (const [yearIndex, want] of [[3, 1649.025], [4, 1530.9], [6, 1530.9], [7, 1412.775], [30, 1412.775]])
    near(await stateTax('nc', { wages: 60000 }, 'single', { startYear: 2026, yearIndex }), want, 'NC single, year ' + yearIndex);
  near(await stateTax('nc', { wages: 60000 }, 'single', { startYear: 2033 }), 1412.775, 'NC single, a plan that starts in 2033');
});

it('Colorado: six brackets on federal taxable income, the same joint as single', async () => {
  // Single, wages 1,201,000: over $300,000 the deduction is at most 1,000, taxable 1,200,000. 3.7% x 25,000 = 925; 4.2% x 75,000 = 3,150; 4.4% x 400,000 = 17,600;
  // 7.4% x 250,000 = 18,500; 7.9% x 250,000 = 19,750; 8.4% x 200,000 = 16,800; 76,725.
  near(await stateTax('co', { wages: 1201000 }, 'single'), 76725, 'CO single, top bracket');
  // Joint, wages 133,200: taxable 100,000. 925 + 3,150 = 4,075.
  near(await stateTax('co', { wages: 133200, ages: [40, 40] }, 'mfj'), 4075, 'CO joint');
});

it('Rhode Island: the 2027 brackets and the surtax, 1%, 2%, then 3%', async () => {
  // Single, wages 1,200,000: no deduction or exemption is left over 300,350. 3.75% x 84,700 = 3,176.25; 4.75% x 107,850 = 5,122.875;
  // 5.99% x 1,007,450 = 60,346.255; 68,645.38. Surtax on 200,000: 2,000 in 2027, 4,000 in 2028, 6,000 from 2029.
  const s = { wages: 1200000 };
  near(await stateTax('ri', s, 'single'), 70645.38, 'RI 2027');
  near(await stateTax('ri', s, 'single', { yearIndex: 1 }), 72645.38, 'RI 2028');
  near(await stateTax('ri', s, 'single', { yearIndex: 2 }), 74645.38, 'RI 2029');
});

it('Rhode Island: no age test for the Social Security subtraction from 2027', async () => {
  // Single, 64, wages 60,000 and 10,000 of taxable benefits (AGI under the limit): 60,000 - 11,550 - 5,400 = 43,050 x 3.75%
  // = 1,614.375. In 2026 the same filer is under 67: 70,000 - 11,200 - 5,250 = 53,550 x 3.75% = 2,008.125.
  const s = { wages: 60000, taxableSS: 10000, taxableSSA: 10000, ssBenefits: 12000, ssBenefitsA: 12000, ages: [64] };
  near(await stateTax('ri', s, 'single'), 1614.375, 'RI 2027, age 64');
  near(await stateTax('ri', s, 'single', { startYear: 2026 }), 2008.125, 'RI 2026, age 64');
});

it('Maine: the federal standard deduction and the 2027 brackets', async () => {
  // Single, wages 60,000: 60,000 - 16,600 - 5,450 = 37,950. 5.8% x 28,250 = 1,638.50; 6.75% x 9,700 = 654.75; 2,293.25.
  near(await stateTax('me', { wages: 60000 }, 'single'), 2293.25, 'ME single');
  // Joint, wages 110,000: 110,000 - 33,200 - 10,900 = 65,900. 5.8% x 56,500 = 3,277; 6.75% x 9,400 = 634.50; 3,911.50.
  near(await stateTax('me', { wages: 110000, ages: [40, 40] }, 'mfj'), 3911.5, 'ME joint');
  // Joint, both 70, wages 100,000: 1,700 more each: 52,500 x 5.8% = 3,045.
  near(await stateTax('me', { wages: 100000, ages: [70, 70] }, 'mfj'), 3045, 'ME joint, 70');
  // Single, wages 1,122,050, the deduction and the exemption gone: 1,638.50 + 6.75% x 38,600 (2,605.50) + 7.15% x 1,055,200
  // (75,446.80), and 2% of 91,650 (1,833).
  near(await stateTax('me', { wages: 1122050 }, 'single'), 81523.8, 'ME surcharge');
});

it('a plan that starts in 2026 reads the published 2027 dollars in its second year, not the 2026 ones indexed', async () => {
  // Minnesota, 5% inflation: the same 5,226.945 in 2027. In 2028 everything is 1.05 times the 2027 amounts, so wages of 105,000
  // owe 1.05 x 5,226.945 = 5,488.29225.
  near(await stateTax('mn', { wages: 100000 }, 'single', { startYear: 2026, yearIndex: 1, inflation: 5 }), 5226.945, 'MN 2027');
  near(await stateTax('mn', { wages: 105000 }, 'single', { startYear: 2026, yearIndex: 2, inflation: 5 }), 5488.29225, 'MN 2028');
});

it('published for 2027: Oregon, Maryland single, Michigan and Vermont', async () => {
  // Oregon single, wages 60,000, 5,000 of federal tax: 60,000 - 5,000 - 3,000 = 52,000. 4.75% x 4,700 = 223.25; 6.75% x 7,050 =
  // 475.875; 8.75% x 40,250 = 3,521.875; 4,221.00; less the 272 credit.
  near(await stateTax('or', { wages: 60000, federalTax: 5000 }, 'single'), 3949, 'OR single');
  // 12,000 of federal tax counts to 9,000: 100,000 - 9,000 - 3,000 = 88,000: 699.125 + 8.75% x 76,250 (6,671.875) - 272.
  near(await stateTax('or', { wages: 100000, federalTax: 12000 }, 'single'), 7099, 'OR single, the 9,000 cap');
  // Maryland single, wages 60,000: 60,000 - 3,500 - 3,200 = 53,300: 90 + 4.75% x 50,300 (2,389.25) + 3.2% x 53,300 (1,705.60).
  near(await stateTax('md', { wages: 60000 }, 'single'), 4184.85, 'MD single');
  // Michigan single, wages 60,000: 53,900 x 4.25%.
  near(await stateTax('mi', { wages: 60000 }, 'single'), 2290.75, 'MI single');
  // The 6,100 grows from 2027, also past the change of 2029: 4% inflation, 2029: 60,000 - 6,100 x 1.0816 = 53,402.24 x 4.25%.
  near(await stateTax('mi', { wages: 60000 }, 'single', { yearIndex: 2, inflation: 4 }), 2269.5952, 'MI single, 2029');
  // Vermont joint, wages 150,000 (deduction 16,250 estimated): 150,000 - 16,250 - 11,200 = 122,550: 3.35% x 87,450 = 2,929.575;
  // 6.6% x 35,100 = 2,316.60.
  near(await stateTax('vt', { wages: 150000, ages: [40, 40] }, 'mfj'), 5246.175, 'VT joint');
});

// Worked out from each state's indexing rule, not published on 2026-12-26 (`estimated` in the row). When a state publishes its amounts,
// put them in the row and work these cases again.
it('estimated for 2027: Wisconsin, North Dakota, Arkansas, Idaho, Utah', async () => {
  // Wisconsin single, wages 100,000: deduction 14,430 less 12% of 79,200 (9,504) = 4,926; exemption 700: 94,374. 3.5% x 15,620 =
  // 546.70; 4.4% x 38,100 = 1,676.40; 5.3% x 40,654 = 2,154.662.
  near(await stateTax('wi', { wages: 100000 }, 'single'), 4377.762, 'WI single');
  // North Dakota single, wages 80,000: 63,400 - 51,175 = 12,225 x 1.95%. Joint, 160,000: 126,800 - 85,500 = 41,300 x 1.95%.
  near(await stateTax('nd', { wages: 80000 }, 'single'), 238.3875, 'ND single');
  near(await stateTax('nd', { wages: 160000, ages: [40, 40] }, 'mfj'), 805.35, 'ND joint');
  // Arkansas single, wages 80,000: 77,460: 114 + 150 + 363.80 + 3.7% x 50,260 (1,859.62) = 2,487.42; less the 29 credit.
  near(await stateTax('ar', { wages: 80000 }, 'single'), 2458.42, 'AR single');
  // Over 100,500 of taxable income (120,000) the lower steps are gone: 2% x 4,800 + 3.7% x 115,200 = 96 + 4,262.40 = 4,358.40 - 29.
  near(await stateTax('ar', { wages: 122540 }, 'single'), 4329.4, 'AR single, second table');
  // Idaho single, wages 60,000: 43,400 - 5,112 = 38,288 x 5.3% = 2,029.264; less the 155 food credit.
  near(await stateTax('id', { wages: 60000 }, 'single'), 1874.264, 'ID single');
  // Utah single, wages 50,000: 2,225 less (996 - 1.3% x 30,692 = 398.996) = 597.004.
  near(await stateTax('ut', { wages: 50000 }, 'single'), 1627.996, 'UT single');
});

it('estimated for 2027 beside published amounts: Maryland joint, Oregon and Vermont head of household, Michigan retirement', async () => {
  // Maryland joint, wages 100,000: 100,000 - 7,050 - 6,400 = 86,550: 90 + 4.75% x 83,550 (3,968.625) + 3.2% x 86,550 (2,769.60).
  near(await stateTax('md', { wages: 100000, ages: [40, 40] }, 'mfj'), 6828.225, 'MD joint');
  // Oregon head of household, wages 60,000: 55,175: 446.50 + 951.75 + 8.75% x 31,675 (2,771.5625) - 272.
  near(await stateTax('or', { wages: 60000 }, 'hoh'), 3897.8125, 'OR head of household');
  // Vermont head of household, wages 100,000: 82,250: 3.35% x 70,200 (2,351.70) + 6.6% x 12,050 (795.30).
  near(await stateTax('vt', { wages: 100000 }, 'hoh'), 3147, 'VT head of household');
  // Michigan single, 62, 100,000 from an IRA: 100,000 - 69,976 - 6,100 = 23,924 x 4.25%.
  near(await stateTax('mi', { retirement: 100000, retirementA: 100000, ages: [62] }, 'single'), 1016.77, 'MI single');
});
