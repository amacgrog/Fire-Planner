// A 401(k) set as a percent of pay and an IRA set in dollars a year: hand-computed amounts under the 2026 limits (24,500; 8,000 more from
// 50; IRA 7,500, 8,600 from 50), and the rough Social Security estimate (bend points 1,286 and 7,749; wage base 184,500).
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { usContributions } from '../helpers/us-contributions.js';

const PLAN = {
  k401TypeA: 'traditional', iraTypeA: 'roth', k401PctA: 100, catchupPctA: 100, iraPctA: 0, megaBackdoor: false, matchA: 0, profitSharingPctA: 0,
  k401TypeB: 'roth', iraTypeB: 'roth', k401PctB: 0, catchupPctB: 0, iraPctB: 0, matchB: 0,
};
async function setup() {
  const w = await world();
  await w.setState({});
  w.setTaxYear(2026);
  const { retirementContributions } = await usContributions(w);
  return (patch, args) => retirementContributions({ ...PLAN, ...patch }, { wageB: 0, ageB: null, singlePerson: true, limitFactor: 1, matchA: 0, matchB: 0, ...args });
}
const pay = (percent) => ({ k401ModeA: 'pay', k401PayPctA: percent });

it('a percent of pay is that percent of the pay, up to the limit', async () => {
  const rc = await setup();
  expect(rc(pay(10), { wageA: 85000, age: 40 }).acct.trad[1]).toBe(8500); // was 24,500 x 10% = 2,450
  expect(rc({ k401PctA: 10 }, { wageA: 85000, age: 40 }).acct.trad[1]).toBe(2450);
  expect(rc(pay(40), { wageA: 85000, age: 40 }).acct.trad[1]).toBe(24500);
  expect(rc(pay(0), { wageA: 85000, age: 40 }).acct.trad[1]).toBe(0);
  // At 100% it is the maximum, for pay under the limit too.
  expect(rc(pay(100), { wageA: 20000, age: 40 }).acct.trad[1]).toBe(20000);
});
it('it follows the pay and the limit in later years', async () => {
  const rc = await setup();
  expect(rc(pay(10), { wageA: 100000, age: 45, limitFactor: 1.25 }).acct.trad[1]).toBe(10000);
  expect(rc(pay(50), { wageA: 100000, age: 45, limitFactor: 1.25 }).acct.trad[1]).toBe(30625);
});
it('from 50 it runs on into the catch-up, whatever the catch-up share says', async () => {
  const rc = await setup();
  for (const catchupPctA of [0, 100]) {
    // 30% of 100,000 = 30,000: 24,500 and 5,500 of the 8,000
    expect(rc({ ...pay(30), catchupPctA }, { wageA: 100000, age: 55 }).acct.trad[1]).toBe(30000);
    expect(rc({ ...pay(20), catchupPctA }, { wageA: 100000, age: 55 }).acct.trad[1]).toBe(20000);
    expect(rc({ ...pay(60), catchupPctA }, { wageA: 100000, age: 55 }).acct.trad[1]).toBe(32500);
  }
  // Over the wage threshold the catch-up part is Roth: 20% of 200,000 = 40,000, held to 32,500.
  const high = rc(pay(20), { wageA: 200000, age: 55 });
  expect([high.acct.trad[1], high.acct.roth[1]]).toStrictEqual([24500, 8000]);
});
it('Partner B is set apart from Partner A', async () => {
  const rc = await setup();
  const r = rc({ ...pay(10), k401ModeB: 'pay', k401PayPctB: 5 }, { wageA: 85000, wageB: 60000, age: 40, ageB: 40, singlePerson: false });
  expect([r.acct.trad[1], r.acct.roth[3]]).toStrictEqual([8500, 3000]);
});
it('IRA dollars are held to the limit and the pay, and rise with prices as the limit does', async () => {
  const rc = await setup();
  const ira = (dollars) => ({ iraModeA: 'dollars', iraYearlyA: dollars, k401PctA: 0, catchupPctA: 0 });
  expect(rc(ira(3000), { wageA: 85000, age: 40 }).acct.roth[0]).toBe(3000);
  expect(rc(ira(9000), { wageA: 85000, age: 40 }).acct.roth[0]).toBe(7500);
  expect(rc(ira(9000), { wageA: 85000, age: 55 }).acct.roth[0]).toBe(8600);
  expect(rc(ira(3000), { wageA: 2000, age: 40 }).acct.roth[0]).toBe(2000);
  expect(rc(ira(3000), { wageA: 85000, age: 40, limitFactor: 1.5 }).acct.roth[0]).toBe(4500);
  expect(rc(ira(3000), { wageA: 0, age: 40 }).acct.roth[0]).toBe(0);
});
it('a self-employed partner: a percent of the profit, inside the Solo 401(k) limits', async () => {
  const w = await world();
  w.setTaxYear(2026);
  const { savingNow } = await w.load('us/core/income/yearly-saving.js');
  const s = await w.setState({ ...PLAN, singlePerson: true, ageA: 40, retireAgeA: 60, incomeA: 85000, incomeKindA: 'self', ...pay(10) });
  const ten = savingNow(s, 'k401PctA');
  expect([ten.asked, ten.amount, ten.most]).toStrictEqual([8500, 8500, 24500]);
  const all = savingNow({ ...s, k401PayPctA: 60 }, 'k401PctA');
  expect([all.asked, all.amount]).toStrictEqual([51000, 24500]);
  // Profit sharing that fills the plan's room is not the deferral's limit.
  const big = savingNow({ ...s, ageA: 45, incomeA: 320000, profitSharingPctA: 25, k401PayPctA: 50 }, 'k401PctA');
  expect([big.asked, big.amount, big.most]).toStrictEqual([160000, 24500, 24500]);
  const ira = savingNow({ ...s, iraModeA: 'dollars', iraYearlyA: 9000 }, 'iraPctA');
  expect([ira.asked, ira.amount, ira.most]).toStrictEqual([9000, 7500, 7500]);
});

it('the benefit formula at and between its bend points', async () => {
  const w = await world();
  await w.setState({});
  w.setTaxYear(2026);
  const { benefitFromAverage } = await w.load('us/core/inputs/ss-estimate.js');
  const ctx = await w.ctx();
  expect(benefitFromAverage(ctx, 1000)).toBe(900);
  expect(benefitFromAverage(ctx, 1286)).toBe(1157.4);
  expect(benefitFromAverage(ctx, 5000)).toBe(2345.8); // 1,157.40 + 0.32 x 3,714 = 2,345.88, down to the dime
  expect(benefitFromAverage(ctx, 7749)).toBe(3225.5); // + 0.32 x 6,463 = 2,068.16
  expect(benefitFromAverage(ctx, 10000)).toBe(3563.2); // + 0.15 x 2,251 = 337.65
});
it('the rough estimate: a career from 22 at today\'s pay', async () => {
  const w = await world();
  w.setTaxYear(2026);
  const { ssEstimate, ssEstimateAnswer } = await w.load('us/core/inputs/ss-estimate.js');
  const base = await w.setState({ singlePerson: true, ageA: 34, retireAgeA: 60, incomeA: 85000, ssCollectingA: false });
  const at = (patch) => ssEstimate({ ...base, ...patch }, 'A');
  // 85,000 / 12 = 7,083; 1,157.40 + 0.32 x 5,797 = 3,012.44
  expect(at({})).toStrictEqual({ monthly: 3000, from: 22, to: 60 });
  // 23 of 35 years: 85,000 x 23 / 35 / 12 = 4,654; 1,157.40 + 1,077.76 = 2,235.16
  expect(at({ retireAgeA: 45 }).monthly).toBe(2250);
  // Pay counts up to the wage base: 184,500 / 12 = 15,375; 3,225.56 + 0.15 x 7,626 = 4,369.46
  expect(at({ incomeA: 400000 }).monthly).toBe(4350);
  // Self-employed: 85,000 x 0.9235 / 12 = 6,541; 1,157.40 + 0.32 x 5,255 = 2,839
  expect(at({ incomeKindA: 'self' }).monthly).toBe(2850);
  expect([at({ incomeA: 0 }), at({ retireAgeA: 31, ageA: 30 }), at({ ssCollectingA: true })]).toStrictEqual([null, null, null]);
  expect(ssEstimateAnswer(base, 'A').set).toStrictEqual({ ssMonthlyA: 3000, ssBenefitBasisA: 'pia' });
  // Without pay in the plan: the last job's pay and the age work stopped. 70,000 x 35 / 35 / 12 = 5,833; 1,157.40 + 0.32 x 4,547 = 2,612.44
  const retired = { incomeA: 0, ageA: 63, retireAgeA: 63 },
    last = (pay, to, patch) => ssEstimate({ ...base, ...retired, ...patch }, 'A', { pay, to });
  expect(last(70000, 60)).toStrictEqual({ monthly: 2600, from: 22, to: 60 });
  // 28 of 35 years: 70,000 x 28 / 35 / 12 = 4,666; 1,157.40 + 0.32 x 3,380 = 2,239
  expect(last(70000, 50).monthly).toBe(2250);
  // no pay, no age, under ten years, after the age now, already collecting
  expect([last(0, 60), last(NaN, 60), last(70000, NaN), last(70000, 31), last(70000, 64), last(70000, 60, { ssCollectingA: true })]).toStrictEqual([null, null, null, null, null, null]);
  // the plan's own pay kind belongs to its own pay
  expect(last(70000, 60, { incomeKindA: 'self' }).monthly).toBe(2600);
  // retired with the old pay still in the plan: only with the age it ended; 28 years as above, and a self-employed pay counts at 92.35%
  expect(ssEstimate({ ...base, ageA: 63, retireAgeA: 63 }, 'A')).toBe(null);
  expect(last(70000, 50, { incomeA: 70000 }).monthly).toBe(2250);
  // 70,000 x 0.9235 x 28 / 35 / 12 = 4,309; 1,157.40 + 0.32 x 3,023 = 2,124.76
  expect(last(70000, 50, { incomeA: 70000, incomeKindA: 'self' }).monthly).toBe(2100);
  expect(ssEstimateAnswer({ ...base, ...retired }, 'A', { pay: 70000, to: 60 })).toStrictEqual({ amount: 2600, set: { ssMonthlyA: 2600, ssBenefitBasisA: 'pia' }, needs: ['ageA'] });
  // The other tax year's figures: 1,206 + 0.32 x (7,083 - 1,340) = 3,043.76
  w.setTaxYear(2027);
  expect(at({}).monthly).toBe(3050);
});
