// The federal rules only high incomes meet: the alternative minimum tax (IRC 55, Form 6251) and the 2/37 cut in itemized deductions
// (IRC 68 from 2026). Every expected figure is worked out by hand from the 2026 amounts of Rev. Proc. 2025-32.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

async function setup(patch = {}) {
  const w = await world();
  await w.setState({ stateTax: 'tx', inflation: 0, children: [], ...patch });
  const ctx = await w.ctx();
  const fed = await w.load('us/core/tax/federal-tax.js');
  const rules = await w.load('us/core/tax/federal-rules.js');
  const tax = (p, gains = 0) =>
    fed.taxFor(ctx, { filing: 'mfj', singlePerson: false, year: 0, ageA: 50, ageB: 50, wageA: 0, wageB: 0, otherA: 0, otherB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0, ...p }, gains, 0);
  return { ctx, fed, rules, tax };
}
const near = (a, b) => expect.soft(Math.abs(a - b) <= 0.01, `${a} vs ${b}`).toBe(true);

it('a large gain takes the exemption away, so the ordinary income is taxed at 26%', async () => {
  // Joint, 60,000 of pay and a 1,500,000 long-term gain. Regular: 60,000 - 32,200 = 27,800 at 10% / 12% = 2,840; the gain 0% on
  // 71,100, 15% on 514,800 (77,220), 20% on 914,100 (182,820); investment tax 3.8% of 1,310,000 = 49,780.
  // Minimum tax: 140,200 less half of (1,560,000 - 1,000,000) is nothing left; 26% x 60,000 = 15,600, so 12,760 more than 2,840.
  const { tax } = await setup();
  near(tax({ wageA: 60000, otherA: 60000 }, 1500000), 2840 + 77220 + 182820 + 49780 + 12760);
});

it('a gain under the phase-out owes none', async () => {
  // The same couple with a 900,000 gain: 960,000 less 140,200 leaves the whole 60,000 of pay under the exemption.
  const { fed, ctx } = await setup();
  const regular = fed.ordinaryTax(ctx, 60000, 0, 'mfj', 32200, 1) + fed.longTermGainTax(ctx, 900000, 60000, 0, 'mfj', 32200, 1);
  expect(fed.amtTax(ctx, 60000, 900000, 0, 'mfj', [50, 50], 32200, 0, regular, 0, 0, 1)).toBe(0);
});

it('two single returns: each has its own exemption', async () => {
  // A: 40,000 of pay and half of a 1,400,000 gain: 740,000. Exemption 90,100 - 120,000 = 0, so 26% x 40,000 = 10,400 against
  // 40,000 - 16,100 = 23,900: 1,240 + 1,380 = 2,620. B: the gain alone, no ordinary income: none.
  const { fed, ctx } = await setup({ filingStatus: 'single' });
  const regular = fed.ordinaryTax(ctx, 40000, 0, 'single', 16100, 1) + fed.longTermGainTax(ctx, 700000, 40000, 0, 'single', 16100, 1);
  near(fed.amtTax(ctx, 40000, 700000, 0, 'single', [50], 16100, 0, regular, 0, 0, 1), 10400 - 2620);
});

it('the 28% rate starts at 244,500 of excess', async () => {
  const { rules, ctx } = await setup();
  near(rules.amtFlatTax(ctx, 0, 244500), 63570);
  near(rules.amtFlatTax(ctx, 0, 344500), 63570 + 28000);
  near(rules.amtExemptionLeft(ctx, 'mfj', 0, 1100000), 90200);
  near(rules.amtExemptionLeft(ctx, 'hoh', 0, 680200), 0);
});

it('the 37% bracket keeps 35 cents of an itemized dollar', async () => {
  // Single, 700,000 of pay, 20,000 of property tax (10,000 counts at this income) and 50,000 of mortgage interest: 60,000 less
  // 2/37 of the smaller of 60,000 and 700,000 - 640,600 = 59,400, 3,210.81. Tax: 192,979.25 + 37% x (643,210.81 - 640,600).
  const { rules, ctx, tax } = await setup({ singlePerson: true });
  near(rules.federalDeduction(ctx, 'single', 0, [50], 700000, 0, 20000, 50000), 56789.19);
  near(tax({ filing: 'single', singlePerson: true, wageA: 700000, otherA: 700000, propertyTax: 20000, mortgageInterest: 50000 }), 193945.25);
  // At the start of the bracket nothing is cut; the standard deduction never is.
  near(rules.federalDeduction(ctx, 'single', 0, [50], 640600, 0, 20000, 50000), 60000);
  near(rules.federalDeduction(ctx, 'single', 0, [50], 900000, 0, 0, 0), 16100);
});

it('two single returns pay their own minimum tax', async () => {
  // As above, A owes 7,780. B has the gain alone, 700,000: exemption 90,100 - 50% x (700,000 - 500,000) = 0, so the whole gain is in the
  // minimum tax base; it is taxed at the gain rates, without the 16,100 standard deduction: 20% x 16,100 = 3,220.
  // The regular tax: A 1,240 + 1,380 = 2,620 on 23,900; A's gain fills 23,900 to 723,900: 0% to 49,450, 15% to 545,500, 20% above =
  // 74,407.50 + 35,680 = 110,087.50. B's 683,900: 74,407.50 + 27,680 = 102,087.50. The 3.8% tax: A 20,520 (540,000), B 19,000 (500,000).
  const { tax, rules } = await setup({ filingStatus: 'single' });
  const got = tax({ filing: 'single', wageA: 40000, otherA: 40000 }, 1400000);
  near(got, 2620 + 110087.5 + 102087.5 + 20520 + 19000 + 7780 + 3220);
});
