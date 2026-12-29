// Maine: the standard deduction, the pension deduction and the personal exemption shrink with income (36 M.R.S. 5124-C(2),
// 5122(2)(M-3), 5126-A(2)): each loses the share (income - start) / width, at most all of it. The starts rise with prices, the
// widths do not. Pension: federal income, applied after the cap and the Social Security reduction. The others: Maine income.
//
// The real `me` row. Expected values are worked by hand from the published (or, where the row says so, estimated) amounts.
// 2026: 5.8% to 27,400, 6.75% to 64,850, 7.15% above (joint 54,850 / 129,750, head of household 41,100 / 97,300); standard
// deduction 15,700 / 31,400 / 23,550, 2,050 more at 65 (1,650 each if married); exemption 5,300 a filer.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 28;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const near = (a, b, label) => {
  c.tick();
  expect.soft(Math.abs(a - b) <= 0.005, label + ': expected ' + b + ', got ' + a).toBe(true);
};

// (sources, filing, yearIndex) => Maine's tax in a plan that starts in `startYear`.
async function maine({ startYear = 2026, inflation = 0 } = {}) {
  const w = await world();
  const { stateIncomeTax } = await w.load('us/core/tax/state-tax.js');
  await w.setState({ stateTax: 'me', inflation });
  w.setTaxYear(startYear);
  const now = await w.ctxBuilder();
  return (sources, filing = 'single', yearIndex = 0) =>
    stateIncomeTax(now(), Object.assign({ wages: 0, pension: 0, retirement: 0, gains: 0, taxableSS: 0, ages: [50] }, sources), filing, yearIndex);
}
// A pension of filer A, 62 (a couple: both 62).
const pension = (amount, wages, more) => Object.assign({ wages, pension: amount, pensionA: amount, ages: [62] }, more);

it('the standard deduction shrinks over 75,000 / 112,500 / 150,000 of Maine income', async () => {
  const tax = await maine();
  // 102,250 - 15,700 - 5,300 = 81,250: 1,589.20 + 2,527.875 + 7.15% x 16,400 (1,172.60).
  near(tax({ wages: 102250 }), 5289.675, 'at the start: whole');
  // 50,000 over: a third of 15,700 left, 5,233.33. Taxable 141,716.67.
  near(tax({ wages: 152250 }), 9613.0417, 'two thirds gone');
  // At 70 the 2,050 shrinks with the rest: a third of 17,750 left, 5,916.67.
  near(tax({ wages: 152250, ages: [70] }), 9564.1833, 'two thirds gone, at 70');
  near(tax({ wages: 177250 }), 11774.725, 'all gone');
  near(tax({ wages: 177250, ages: [70] }), 11774.725, 'all gone, the amount at 65 as well');
  // Joint, both 70, 75,000 over 204,550: half of 34,700 left.
  near(tax({ wages: 279550, ages: [70, 70] }, 'mfj'), 16949.325, 'joint, half gone');
  // Head of household, 56,250 over 153,400: 11,775 left. Taxable 192,575.
  near(tax({ wages: 209650 }, 'hoh'), 12989.4625, 'head of household, half gone');
});

it('the standard deduction from 2027: the federal one, with starts that keep up with prices', async () => {
  const t27 = await maine({ startYear: 2027 });
  // 37,500 over 105,350: half of 16,600 left; exemption 5,450. Taxable 129,100 on the 2027 brackets (28,250 / 66,850).
  near(t27({ wages: 142850 }), 8694.875, 'a plan from 2027, half gone');
  // 300,000 - 5,450 = 294,550.
  near(t27({ wages: 300000 }), 20524.55, 'a plan from 2027, all gone');
  const t26 = await maine({ inflation: 3 });
  // The same starts and brackets; its federal deduction is 2026's with the plan's own inflation, 16,100 x 1.03 = 16,583.
  near(t26({ wages: 142850 }, 'single', 1), 8695.4827, 'a plan from 2026 in 2027');
  // 2028: start 105,350 x 1.03 = 108,510.50, width still 75,000; 37,500 over: half of 17,080.49 left; exemption 5,613.50.
  // Taxable 131,856.755 on 29,097.50 / 68,855.50.
  near(t26({ wages: 146010.5 }, 'single', 2), 8875.9097, 'a plan from 2026 in 2028');
});

it('the pension deduction shrinks over 100,000 of federal income', async () => {
  const tax = await maine();
  near(tax(pension(49824, 60000)), 2372.2, 'under the start: the whole 49,824');
  near(tax(pension(49824, 77976)), 3585.58, 'at 127,800: still whole');
  // 50,000 over: 24,912 left. Maine income 152,888, so 5,099.78 of the standard deduction is left.
  near(tax(pension(49824, 127976)), 9668.2078, 'half gone, and the order of the two');
  near(tax(pension(49824, 177976)), 15389.05, 'all gone');
  // 50,000 over 191,700 as head of household.
  near(tax(pension(49824, 191876), 'hoh'), 13606.6663, 'head of household, half gone');
  // Joint, only A has a pension, 50,000 over 255,600.
  near(tax(pension(49824, 255776, { ages: [62, 62] }), 'mfj'), 17165.6998, 'joint, half gone');
});

it('the pension deduction and Social Security: benefits lower the cap, the taxable part counts as federal income', async () => {
  const tax = await maine();
  // Cap 49,824 - 24,000 = 25,824. Federal income 110,000 + 49,824 + 20,000 = 179,824, 52,024 over: 12,389.32 left.
  // Maine income 147,434.68: 6,241.34 of the standard deduction left. Taxable 135,893.34.
  near(tax(pension(49824, 110000, { taxableSS: 20000, taxableSSA: 20000, ssBenefits: 24000, ssBenefitsA: 24000 })), 9196.6737, 'with benefits');
});

it('the pension deduction in 2027 and 2028', async () => {
  // 50,000 over 131,700: half of 50,256 left. Maine income 156,572; 5,262.86 of 16,600 left.
  near((await maine({ startYear: 2027 }))(pension(50256, 131444)), 9893.1532, 'a plan from 2027');
  const t26 = await maine({ inflation: 3 });
  near(t26(pension(50256, 131444), 'single', 1), 9893.5386, 'a plan from 2026 in 2027 (federal deduction 16,583)');
  // 2028: cap 51,763.68, start 135,651, width 100,000: half left. Maine income 159,769.16; 5,406.85 of 17,080.49 left.
  near(t26(pension(51763.68, 133887.32), 'single', 2), 10083.6917, 'a plan from 2026 in 2028');
});

it('the personal exemption shrinks over 125,000 of Maine income', async () => {
  const tax = await maine();
  // At the starts the exemption is whole (the standard deduction is long gone): 341,000 - 5,300 = 335,700.
  near(tax({ wages: 341000 }), 23482.85, 'single, at the start');
  near(tax({ wages: 409150, ages: [50, 50] }, 'mfj'), 27456.25, 'joint, at the start');
  near(tax({ wages: 403500 }), 28141.075, 'single, half gone');
  near(tax({ wages: 471650, ages: [50, 50] }, 'mfj'), 32303.95, 'joint, half gone');
  // 4,117.075 + 7.15% x 535,150.
  near(tax({ wages: 600000 }), 42380.3, 'all gone: every dollar is taxed');
  // Head of household, 62,500 over 375,050: 2,650 left. Taxable 434,900.
  near(tax({ wages: 437550 }, 'hoh'), 30315.7, 'head of household, half gone');
  // 2027: 62,500 over 351,350: 2,725 left. Taxable 411,125.
  near((await maine({ startYear: 2027 }))({ wages: 413850 }), 28859.6625, 'a plan from 2027, half gone');
});
