// Where money left over and the RRSP meltdown go (V191), and Ontario's two bracket tops that don't rise with prices

import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 34;
const c = makeCounter();
const near = (a, b, label, tol = 0.01) => c.expect(Math.abs(a - b) <= tol, `${label}: ${a} vs ${b}`).toBe(true);

// One retired person: no home, no health cost, no benefits by age, prices and markets still.
const ONE = {
  singlePerson: true, province: 'on', ageA: 60, retireAgeA: 60, lifeExpectancyA: 64, incomeA: 0, tenure: 'own', homeValue: 0, mortgage: 0, mortgagePrincipal: 0,
  maintenance: 0, propertyTax: 0, homeInsurance: 0, healthcare: 0, inflation: 0, medicalInflation: 0, returnRate: 0, bondReturn: 0, hysaRate: 0, dividendYield: 0,
  cash: 0, cashReserve: 0, bondYears: 0, taxable: 0, basisRatio: 100, rrspA: 0, tfsaA: 0, tfsaRoomA: 0, cppMonthlyA: 0, oasMonthlyA: 0, cppStartAgeA: 65, oasStartAgeA: 65,
  spending: 40000, meltdownEnabled: false, withdrawalTiming: 'end',
};
const COUPLE = { ...ONE, singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyB: 64, incomeB: 0, rrspB: 0, tfsaB: 0, tfsaRoomB: 0, cppMonthlyB: 0, oasMonthlyB: 0, cppStartAgeB: 65, oasStartAgeB: 65 };
async function rowsOf(patch) {
  const w = await world();
  await w.setState(patch);
  const { simulateFresh } = await w.load('shared/core/projection/simulate.js');
  return simulateFresh().rows;
}
const PENSION = { pensionCoverage: 'a', pensionYearlyA: 90000, pensionStartAgeA: 60 };
const left = (r) => r.pension + r.benefits - r.tax - r.expenses;

it('money left over in retirement goes to the TFSA while there is room, then to the non-registered account', async () => {
  const rows = await rowsOf({ ...ONE, ...PENSION, tfsaRoomA: 10000 });
  const [a, b] = rows;
  c.expect(left(a) > 20000).toBe(true);
  near(a.surplusToTfsa, 10000, 'the room entered');
  near(a.taxable, left(a) - 10000, 'the rest');
  near(b.surplusToTfsa, 7000, "the next year's new room");
  near(b.roth, 17000, 'the TFSA after two years');
  c.expect(a.surplusToTfsa <= a.reinvested).toBe(true);
});

it("a couple's spare money uses both partners' room, and a survivor's only their own", async () => {
  const both = await rowsOf({ ...COUPLE, ...PENSION, tfsaRoomA: 4000, tfsaRoomB: 9000 });
  near(both[0].surplusToTfsa, 13000, 'both rooms');
  for (const [who, own] of [['A', 9000], ['B', 4000]]) {
    const one = await rowsOf({ ...COUPLE, ...PENSION, pensionYearlyA: 150000, pensionSurvivorPctA: 100, tfsaRoomA: 4000, tfsaRoomB: 9000, survivorEnabled: true, survivorPartner: who, survivorDeathAge: 61, survivorSpendingPct: 100 });
    near(one[0].surplusToTfsa, 13000, `before ${who} dies`);
    near(one[1].surplusToTfsa, 7000, `after ${who} dies, the survivor's new room (${own} was used)`);
  }
});

it('while somebody works, the TFSA gets only what is set', async () => {
  const [r] = await rowsOf({ ...ONE, retireAgeA: 64, incomeA: 120000, rrspPctA: 0, tfsaPctA: 0, matchA: 0, tfsaRoomA: 50000 });
  c.expect([r.surplusToTfsa, r.roth]).toStrictEqual([undefined, 0]);
  c.expect(r.reinvested > 0).toBe(true);
});

const MELT = { meltdownEnabled: true, meltdownStartAge: 60, meltdownEndAge: 60, meltdownBracket: 14 };
it('a meltdown fills the TFSA, then pays for the year, then goes to the non-registered account', async () => {
  // The first bracket ends at 58,523. No room is entered: this year's 7,000.
  const [small] = await rowsOf({ ...ONE, ...MELT, rrspA: 500000, taxable: 300000, spending: 20000 });
  near(small.meltdown, 58523, 'the bracket');
  near(small.roth, 7000, 'the TFSA');
  near(small.meltdownSpent, small.expenses + small.tax - small.benefits, "the year's spending and tax");
  near(small.meltdownToTaxable, 58523 - 7000 - small.meltdownSpent, 'what is left');
  near(small.taxable, 300000 + small.meltdownToTaxable, 'nothing is sold');
  near(small.taxableWithdrawn, 0, 'nothing is sold');
  near(small.traditional, 500000 - 58523, 'the RRSP');
  // Spending above it: all of the rest pays, and the other accounts pay what is missing.
  const [large] = await rowsOf({ ...ONE, ...MELT, rrspA: 500000, taxable: 300000, spending: 80000 });
  near(large.meltdownSpent, 58523 - 7000, 'all of it');
  c.expect(large.meltdownToTaxable).toBe(undefined);
  near(large.taxableWithdrawn, large.expenses + large.tax - large.benefits - large.meltdownSpent, 'the rest of the year');
  // Room for all of it: nothing is spent, as before.
  const [roomy] = await rowsOf({ ...ONE, ...MELT, rrspA: 500000, taxable: 300000, tfsaRoomA: 100000 });
  near(roomy.roth, 58523, 'all in the TFSA');
  c.expect(roomy.meltdownSpent).toBe(undefined);
});

it('a meltdown spent on January 1 misses the year of growth, as any draw', async () => {
  const p = { ...ONE, ...MELT, rrspA: 500000, taxable: 300000, spending: 20000, returnRate: 5 };
  const [end] = await rowsOf(p),
    [start] = await rowsOf({ ...p, withdrawalTiming: 'start' });
  near(end.meltdownSpent, start.meltdownSpent, 'the same amount');
  near(end.investable - start.investable, 0.05 * end.meltdownSpent, 'its growth');
});

it("the bucket mode: in a down year the RRSP's bonds and the other reserves pay before its stocks", async () => {
  const w = await world();
  const { meltdownSpend, spendMeltdown } = await w.load('canada/core/withdrawals/rrsp-meltdown.js');
  const bal = () => ({ traditional: 100000, bondTraditional: 10000, cash: 5000, bondTaxable: 8000, bondRoth: 2000 });
  // Up: all of the short year. Down, short by 20,000: 10,000 of RRSP bonds, and the other 15,000 of reserve covers the rest.
  c.expect([meltdownSpend(bal(), 50000, 20000, false), meltdownSpend(bal(), 50000, 20000, true)]).toStrictEqual([20000, 10000]);
  // Down, short by 40,000: 10,000 + 15,000 of reserve leave 15,000 for the RRSP's stocks.
  const b = bal(),
    spent = meltdownSpend(b, 50000, 40000, true);
  c.expect(spent).toBe(25000);
  c.expect([spendMeltdown(b, spent, true), b.traditional, b.bondTraditional]).toStrictEqual([15000, 85000, 0]);
});

it("Ontario's brackets at 150,000 and 220,000 stay there while the lower ones rise", async () => {
  const w = await world();
  const { provincialTaxCA } = await w.load('canada/core/tax/tax.js');
  // No credits and no surtax inside a difference taken high above every threshold: the marginal rate, times 1.56 for the surtax
  // (1.2 in 15 years, when its second line has risen past this income's tax).
  await w.setState({ ...ONE, inflation: 3 });
  const at = await w.ctxBuilder(),
    marginal = (inc, year) => (provincialTaxCA(at(), inc + 100, year) - provincialTaxCA(at(), inc, year)) / 100;
  near(marginal(148000, 5), 0.1116 * 1.56, 'under 150,000 in five years', 1e-9);
  near(marginal(160000, 5), 0.1216 * 1.56, 'over 150,000', 1e-9);
  near(marginal(225000, 5), 0.1316 * 1.56, 'over 220,000', 1e-9);
  // In 15 years the second top (107,785) has passed 150,000: the 12.16% still starts at 150,000.
  near(marginal(151000, 15), 0.1216 * 1.2, 'where a rising bracket meets the fixed one', 1e-9);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
