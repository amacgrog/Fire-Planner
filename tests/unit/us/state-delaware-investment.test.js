// Delaware's $12,500 exclusion from 60 covers interest, dividends and gains (30 Del. C. 1106(b)(3); resident return instructions).
//
// The rule as the Division of Revenue states it (FAQ and the PIT-RES instructions for 2024 and 2025, seen in search excerpts on
// 2026-12-25, so secondary): from 60, pension plus "eligible retirement income" (dividends, capital gains net of losses, interest,
// net rental income, qualified plans), $12,500 for each person; under 60 pensions only, $2,000; what spouses own together counts half
// each; an amount over one spouse's limit does not move to the other. Tax year 2026, inflation 0; figures worked by hand.
// Tax on the first 25,000 of taxable income: 66 + 195 + 480 + 260 = 1,001; on 60,000: 1,001 + 1,942.50 = 2,943.50.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';

const near = (a, b, label) => {
  expect.soft(Math.abs(a - b) <= 0.005, label + ': expected ' + b + ', got ' + a).toBe(true);
};
async function delaware() {
  const w = await world();
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  await w.setState({ stateTax: 'de', inflation: 0 });
  w.setTaxYear(2026);
  const ctx = await w.ctx();
  // taxFor puts the interest in `wages` too (ordinary income).
  return (o, filing) => stateIncomeTax(ctx, { pension: (o.pensionA || 0) + (o.pensionB || 0), pensionA: 0, pensionB: 0, retirement: (o.retirementA || 0) + (o.retirementB || 0), retirementA: 0, retirementB: 0, gains: 0, taxableSS: 0, ...o, wages: (o.wages || 0) + (o.interest || 0) }, filing, 0);
}

it("the state's own example: a couple over 60 leaves out 12,500 + 4,500", async () => {
  const tax = await delaware();
  // Pension 10,000 for one; joint accounts with 5,000 of interest and 4,000 of dividends and gains: 4,500 each. Exclusion 17,000.
  // Wages of 60,000 added so that there is tax: 79,000 - 17,000 - 6,500 = 55,500: 1,001 + 30,500 x 5.55% - 4 x 110.
  near(tax({ wages: 60000, pensionA: 10000, interest: 5000, gains: 4000, ages: [62, 62] }, 'mfj'), 2253.75, 'both over 60');
  // The other way round the same.
  near(tax({ wages: 60000, pensionB: 10000, interest: 5000, gains: 4000, ages: [62, 62] }, 'mfj'), 2253.75, 'the other spouse');
});

it('under 60 only a pension counts, to 2,000', async () => {
  const tax = await delaware();
  // 62 and 59, pensions 10,000 and 3,000: 12,500 + 2,000 (not the 4,500 of investment income as well).
  // 82,000 - 14,500 - 6,500 = 61,000: 2,943.50 + 1,000 x 6.6% - 3 x 110.
  near(tax({ wages: 60000, pensionA: 10000, pensionB: 3000, interest: 5000, gains: 4000, ages: [62, 59] }, 'mfj'), 2679.5, '62 and 59');
  // The younger one without a pension: nothing. 79,000 - 12,500 - 6,500 = 60,000: 2,943.50 - 330.
  near(tax({ wages: 60000, pensionA: 10000, interest: 5000, gains: 4000, ages: [62, 59] }, 'mfj'), 2613.5, '62 and 59, one pension');
  // Single, 59, gains of 50,000: 46,750: 1,001 + 21,750 x 5.55% - 110. At 60: 34,250 and 220 of credits.
  near(tax({ gains: 50000, ages: [59] }, 'single'), 2098.125, 'single 59');
  near(tax({ gains: 50000, ages: [60] }, 'single'), 1001 + 9250 * 0.0555 - 220, 'single 60');
});

it('one limit for all of it, and all of the investment income for one person', async () => {
  const tax = await delaware();
  // Single, 70: withdrawals 20,000, interest 2,000, gains 8,000: 30,000 - 12,500 - 3,250 - 2,500 = 11,750: 66 + 195 + 84 - 220.
  near(tax({ retirementA: 20000, interest: 2000, gains: 8000, ages: [70] }, 'single'), 125, 'single 70');
  // Investment income alone, under the limit: 12,000 of it leaves nothing to tax beside 20,000 of wages: 14,250: 66 + 195 + 4,250 x 4.8% - 220.
  near(tax({ wages: 20000, interest: 4000, gains: 8000, ages: [70] }, 'single'), 245, 'investment income only');
});

it("each spouse's own exclusion comes off that spouse's column", async () => {
  const tax = await delaware();
  // Both 67, a pension of 90,000 for one, 80,000 of gains, 40,000 each. Columns: 130,000 - 12,500 - 5,750 = 111,750: 2,943.50 + 51,750 x
  // 6.6% = 6,359; 40,000 - 12,500 - 5,750 = 21,750: 741 + 1,750 x 5.2% = 832. 7,191 - 440. (Jointly 7,354.50.)
  near(tax({ wagesA: 0, wagesB: 0, taxableSSA: 0, taxableSSB: 0, pensionA: 90000, gains: 80000, ages: [67, 67] }, 'mfj'), 6751, 'two columns');
});
