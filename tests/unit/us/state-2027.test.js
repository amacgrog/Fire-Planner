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

it('Colorado: six brackets on federal taxable income, the same joint as single', async () => {
  // Single, wages 1,216,600: taxable 1,200,000. 3.7% x 25,000 = 925; 4.2% x 75,000 = 3,150; 4.4% x 400,000 = 17,600;
  // 7.4% x 250,000 = 18,500; 7.9% x 250,000 = 19,750; 8.4% x 200,000 = 16,800; 76,725.
  near(await stateTax('co', { wages: 1216600 }, 'single'), 76725, 'CO single, top bracket');
  // Joint, wages 133,200: taxable 100,000. 925 + 3,150 = 4,075.
  near(await stateTax('co', { wages: 133200, ages: [40, 40] }, 'mfj'), 4075, 'CO joint');
});

it('Rhode Island: the 2027 brackets and the surtax, 1%, 2%, then 3%', async () => {
  // Single, wages 1,216,950: less 11,550 and 5,400 = 1,200,000. 3.75% x 84,700 = 3,176.25; 4.75% x 107,850 = 5,122.875;
  // 5.99% x 1,007,450 = 60,346.255; 68,645.38. Surtax on 200,000: 2,000 in 2027, 4,000 in 2028, 6,000 from 2029.
  const s = { wages: 1216950 };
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
  // Single, taxable 1,100,000: 1,638.50 + 6.75% x 38,600 (2,605.50) + 7.15% x 1,033,150 (73,870.225), and 2% of 69,600 (1,392).
  near(await stateTax('me', { wages: 1122050 }, 'single'), 79506.225, 'ME surcharge');
});

it('a plan that starts in 2026 reads the published 2027 dollars in its second year, not the 2026 ones indexed', async () => {
  // Minnesota, 5% inflation: the same 5,226.945 in 2027. In 2028 everything is 1.05 times the 2027 amounts, so wages of 105,000
  // owe 1.05 x 5,226.945 = 5,488.29225.
  near(await stateTax('mn', { wages: 100000 }, 'single', { startYear: 2026, yearIndex: 1, inflation: 5 }), 5226.945, 'MN 2027');
  near(await stateTax('mn', { wages: 105000 }, 'single', { startYear: 2026, yearIndex: 2, inflation: 5 }), 5488.29225, 'MN 2028');
});
