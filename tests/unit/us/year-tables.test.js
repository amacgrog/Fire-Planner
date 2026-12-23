// The 2027 figures (src/us/core/tax/year-tables.js): a plan whose first year is 2027 reads them, a 2026 plan reads the 2026 set.
// Every expected number is a hand-worked literal; the bracket checks use the cumulative tax column printed in Rev. Proc. 2026-35,
// tables 1 to 3 (a figure the engine does not hold), so a mistyped cap shows.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 67;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const near = (a, b, msg) => {
  c.tick();
  expect.soft(Math.abs(a - b) <= 0.005, `${msg}: ${a} vs ${b}`).toBe(true);
};
async function setup(patch = {}, year = 2027) {
  const w = await world();
  await w.setState({ stateTax: 'tx', acaEnabled: true, acaEnhanced: false, singlePerson: false, filingStatus: 'mfj', children: [], ...patch });
  w.setTaxYear(year);
  return { w, ctx: await w.ctx(), rules: await w.load('us/core/tax/federal-rules.js'), fed: await w.load('us/core/tax/federal-tax.js') };
}

it('a plan reads the set of its first year; a year outside the sets reads the nearest one', async () => {
  const w = await world();
  const { figuresFor, tableYearFor, US_2026, US_2027 } = await w.load('us/core/tax/year-tables.js');
  c.expect([2025, 2026, 2027, 2028].map(tableYearFor)).toStrictEqual([2026, 2026, 2027, 2027]);
  c.expect(figuresFor(2026) === US_2026 && figuresFor(2027) === US_2027).toBe(true);
  const shape = (o) => (Array.isArray(o) ? 'list' : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)])) : typeof o);
  c.expect(JSON.stringify(shape(US_2027))).toBe(JSON.stringify(shape(US_2026)));
  // Year 1 of a 2026 plan is 2027 with the 2026 amounts indexed, not the 2027 set: 32,200 x 1.
  const { ctx, rules } = await setup({ inflation: 0 }, 2026);
  c.expect(rules.standardDeduction(ctx, 'mfj', 1)).toBe(32200);
});

it('the brackets give the cumulative tax printed in Rev. Proc. 2026-35', async () => {
  const { ctx, fed, rules } = await setup();
  const T = {
    mfj: [[25600, 2560], [104050, 11974], [218250, 37098], [416650, 84714], [529100, 120698], [793650, 213290.5]],
    hoh: [[18250, 1825], [69650, 7993], [109100, 16672], [208300, 40480], [264550, 58480], [661350, 197360]],
    single: [[12800, 1280], [52025, 5987], [109125, 18549], [208325, 42357], [264550, 60349], [661375, 199237.75]],
  };
  for (const [filing, rows] of Object.entries(T)) {
    for (const [income, tax] of rows) near(fed.ordinaryTax(ctx, income, 0, filing, 0), tax, `${filing} ${income}`);
    const [top, tax] = rows[5];
    near(fed.ordinaryTax(ctx, top + 1000, 0, filing, 0), tax + 370, `${filing} 1,000 into the 37% bracket`);
  }
  c.expect([rules.bracketCeilingReal(ctx, 22, 'mfj'), rules.bracketCeilingReal(ctx, 24, 'hoh')]).toStrictEqual([218250, 208300]);
});

it('deductions, gain bands, QBI, child credits and payroll', async () => {
  const { ctx, fed, rules } = await setup();
  c.expect(rules.standardDeduction(ctx, 'mfj', 0, [65, 66])).toBe(36600); // 33,200 + 2 x 1,700
  c.expect(rules.standardDeduction(ctx, 'single', 0, [65])).toBe(18700); // 16,600 + 2,100
  c.expect(rules.standardDeduction(ctx, 'hoh', 0, [40])).toBe(24925);
  c.expect(rules.saltCap(ctx, 0, 0)).toBe(40804);
  near(rules.saltCap(ctx, 0, 600000), 13819, 'SALT phase-down: 40,804 - 30% x (600,000 - 510,050)');
  near(fed.longTermGainTax(ctx, 61050, 0, 0, 'single', 0), 1500, '10,000 over the 51,050 zero band');
  near(fed.longTermGainTax(ctx, 112100, 0, 0, 'mfj', 0), 1500, '10,000 over the 102,100 zero band');
  near(fed.longTermGainTax(ctx, 78350, 0, 0, 'hoh', 0), 1500, '10,000 over the 68,350 zero band');
  near(fed.longTermGainTax(ctx, 573200, 0, 0, 'single', 0), 78822.5, '512,150 x 15% + 10,000 x 20%');
  near(fed.longTermGainTax(ctx, 643600, 0, 0, 'mfj', 0), 81725, '531,500 x 15% + 10,000 x 20%');
  near(fed.longTermGainTax(ctx, 608400, 0, 0, 'hoh', 0), 81507.5, '530,050 x 15% + 10,000 x 20%');
  near(fed.qbiDeduction(ctx, 100000, 416600, 0, true, 0), 20000, 'at the joint threshold');
  near(fed.qbiDeduction(ctx, 100000, 491600, 0, true, 0), 5000, 'half way: 20,000 x 0.25');
  near(fed.qbiDeduction(ctx, 100000, 245800, 0, false, 0), 5000, 'half way, other returns');
  near(fed.qbiDeduction(ctx, 1030, 50000, 0, true, 0), 415, 'the minimum');
  near(fed.qbiDeduction(ctx, 1029, 50000, 0, true, 0), 205.8, 'one dollar short of the minimum');
  const kids = [{ age: 5, qualifyingChild: true }, { age: 8, qualifyingChild: true }];
  c.expect(fed.childCredits(ctx, kids, 'mfj', 0, 100000, 10000, 100000)).toStrictEqual({ nonrefundable: 4600, refundable: 0 });
  c.expect(fed.childCredits(ctx, kids, 'mfj', 0, 100000, 0, 100000)).toStrictEqual({ nonrefundable: 0, refundable: 3600 });
  near(fed.payrollTax(ctx, { wageA: 200000, wageB: 0, healthPremiumA: 0, healthPremiumB: 0, filing: 'mfj', year: 0 }), 14822.6, '192,300 x 6.2% + 200,000 x 1.45%');
  near(fed.selfEmploymentTax(ctx, 300000, 0, 0, {}).tax, 31879.65, '192,300 x 12.4% + 277,050 x 2.9%');
});

it('the premium credit and the IRMAA tiers', async () => {
  const { w, ctx } = await setup();
  const aca = await w.load('us/core/healthcare/aca.js'),
    irmaa = await w.load('us/core/healthcare/irmaa.js');
  c.expect([aca.fplForHousehold(ctx, 1, 0), aca.fplForHousehold(ctx, 2, 0), aca.fplForHousehold(ctx, 4, 0)]).toStrictEqual([15960, 21640, 33000]);
  c.expect([1.2, 1.33, 1.5, 3, 3.5].map((r) => aca.acaExpectedPct(ctx, r, false))).toStrictEqual([2.15, 3.23, 4.3, 10.22, 10.22]);
  near(aca.acaNetCost(ctx, 43280, 2, 20000, 0), 2934.38, '43,280 (200%) x 6.78%');
  near(aca.acaNetCost(ctx, 86560, 2, 20000, 0), 8846.43, '86,560 (400%) x 10.22%');
  near(aca.acaNetCost(ctx, 86561, 2, 20000, 0), 20000, 'a dollar over 400%');
  const at = (magi, filing) => irmaa.irmaaSurcharge(ctx, magi, filing, 0);
  // Part B plus Part D a month, times 12: 99.10, 249.10, 399.00, 548.90, 598.80.
  [[112000, 0], [112001, 1189.2], [141001, 2989.2], [177001, 4788], [212001, 6586.8], [499999, 6586.8], [500000, 7185.6]].forEach(([m, v]) => near(at(m, 'single'), v, `single ${m}`));
  [[224000, 0], [224001, 1189.2], [282001, 2989.2], [354001, 4788], [424001, 6586.8]].forEach(([m, v]) => near(at(m, 'mfj'), v, `joint ${m}`));
});

it('the contribution limits and the IRA deduction ranges', async () => {
  const full = { k401PctA: 100, k401PctB: 100, catchupPctA: 100, catchupPctB: 100, iraPctA: 100, iraPctB: 100, megaBackdoor: true, megaPctA: 100, megaPctB: 0, matchA: 5, matchB: 0, profitSharingPctA: 0, profitSharingPctB: 0, k401TypeA: 'traditional', k401TypeB: 'traditional', iraTypeA: 'roth', iraTypeB: 'roth' };
  const { w, ctx } = await setup(full);
  const { retirementContributions } = await w.load('us/core/income/contributions.js');
  const { iraRange } = await w.load('us/core/income/ira-deduction.js');
  const r = retirementContributions(ctx, { wageA: 400000, wageB: 155000, age: 61, ageB: 52, singlePerson: false, limitFactor: 1 });
  // Slots: IRA A, 401(k) A, IRA B, 401(k) B. A's 11,750 catch-up is Roth (pay over 155,000); B's 8,500 is not (pay at 155,000).
  // 401(k) A: 25,500 + a match of 5% x 375,000; Roth: 11,750 + after-tax 75,000 - 25,500 - 18,750. B: 25,500 + 8,500.
  c.expect(r.acct).toStrictEqual({ trad: [0, 44250, 0, 34000], roth: [8600, 42500, 8600, 0] });
  c.expect(iraRange(ctx, 'mfj', true, false, false, 1)).toStrictEqual([133000, 153000]);
  c.expect(iraRange(ctx, 'mfj', false, true, false, 1)).toStrictEqual([250000, 260000]);
  c.expect(iraRange(ctx, 'single', true, false, false, 1)).toStrictEqual([83000, 93000]);
});
