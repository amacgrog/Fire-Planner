// The pension split is chosen with the tax the year is charged (solvePensionSplit, src/canada/core/tax/tax.js): the best transfer of a fine
// grid priced with incomeTaxCA on profiles written by hand, in every province; ties; and what a solve leaves behind
import { afterAll, describe, expect, it } from 'vitest';
import { makeCounter } from '../helpers/count.js';
import { solveSplit, splitOf, splitProfile } from '../helpers/canada-split.js';
import { world } from '../helpers/world.js';

const c = makeCounter();
const PROVINCES = ['on', 'qc', 'bc', 'ab', 'sk', 'mb', 'ns', 'nb', 'nl', 'pe'];
const numbers = (seed) => {
  let k = seed;
  const u = () => (k = (k * 48271) % 2147483647) / 2147483647;
  return { u, pick: (...a) => a[Math.floor(u() * a.length)] };
};
// A made-up couple's year: pay, dividends, medical expenses, children, OAS, a home bought, ages 60 to 90.
function couple({ u, pick }) {
  const ageA = 60 + Math.floor(u() * 31), ageB = 60 + Math.floor(u() * 31), eligibleA = pick(0, 1, 1) * u() * 90000, eligibleB = pick(0, 1) * u() * 50000,
    oasA = ageA >= 65 ? 9000 : 0, oasB = ageB >= 65 ? 9000 : 0, dtcA = pick(0, 0, 1) * u() * 30000, dtcB = dtcA, earnedA = pick(0, 0, 0, 30000), earnedB = pick(0, 0, 0, 20000);
  return {
    eligibleA, eligibleB, ageA, ageB, oasA, oasB, dtcA, dtcB, earnedA, earnedB, medical: pick(0, 0, 5000, 20000), dependents: pick([], [], [], [{ age: 9 }]), hbFed: pick(0, 0, 0, 10000), hbProv: 0, year: 3,
    otherA: eligibleA + oasA + dtcA + earnedA + u() * 30000, otherB: eligibleB + oasB + dtcB + earnedB + u() * 20000,
  };
}
async function solver(province) {
  const w = await world('canada');
  await w.setState({ province, singlePerson: false, inflation: 2, fedRateChangePct: 0 });
  return { tax: await w.load('canada/core/tax/tax.js'), accounts: await w.load('canada/core/accounts/partner-accounts.js'), ctx: await w.ctx() };
}
const least = (price, halfA, halfB) => {
  let best = Infinity;
  for (let i = 0; i <= 400; i++) best = Math.min(best, price(-halfB + ((halfA + halfB) * i) / 400));
  return best;
};

// (A narrow dip between two cells can be missed: the limits are a year's worst and $1 on average. Real plans stay under $5 a year, $22 in Nova Scotia.)
describe('the split has the least tax the year can be charged', () => {
  it('before the draws, in every province', async () => {
    for (const province of PROVINCES) {
      const { tax, ctx } = await solver(province), made = numbers(4099);
      let worst = 0, sum = 0;
      for (let i = 0; i < 60; i++) {
        const h = couple(made), price = (x) => tax.incomeTaxCA(ctx, splitProfile(h, x, province), 0, 0), x = solveSplit(tax, ctx, h);
        if (x < -0.5 * h.eligibleB - 1e-9 || x > 0.5 * h.eligibleA + 1e-9) worst = Infinity;
        const over = price(x) - least(price, 0.5 * h.eligibleA, 0.5 * h.eligibleB);
        worst = Math.max(worst, over);
        sum += Math.max(0, over);
      }
      c.expect(worst < 20 && sum < 60, `${province}: ${worst}, ${sum / 60} on average`).toBe(true);
    }
  });

  it('with the draws, gains and a spousal RRSP', async () => {
    for (const province of PROVINCES) {
      const { tax, accounts, ctx } = await solver(province), made = numbers(733);
      let worst = 0, sum = 0;
      for (let i = 0; i < 60; i++) {
        const h = { ...couple(made), tradShareA: made.pick(0, 0.3, 1), attrToA: made.pick(0, 0, 20000), meltA: made.pick(0, 10000) },
          trad = 10000 + made.u() * 80000, gains = made.pick(0, 40000), p = splitProfile(h),
          drawA = accounts.extraDrawA(p, trad),
          halfA = 0.5 * (h.eligibleA + (h.ageA >= 65 ? drawA - accounts.taxedForB(p, trad) : 0)),
          halfB = 0.5 * (h.eligibleB + (h.ageB >= 65 ? trad - drawA - accounts.taxedForA(p, trad) : 0)),
          price = (x) => tax.incomeTaxCA(ctx, splitProfile(h, x, province), gains, trad),
          x = solveSplit(tax, ctx, h, { trad, gains, halfA, halfB, start: solveSplit(tax, ctx, h), cells: 32 });
        if (x < -halfB - 1e-9 || x > halfA + 1e-9) worst = Infinity;
        const over = price(x) - least(price, halfA, halfB);
        worst = Math.max(worst, over);
        sum += Math.max(0, over);
      }
      c.expect(worst < 30 && sum < 60, `${province}: ${worst}, ${sum / 60} on average`).toBe(true);
    }
  });

  it("counts Quebec's health fund", async () => {
    // A has 32,000, 27,000 of it pension, and B 8,000, both 70. The health fund alone decides: a household whose pay is above its income
    // owes none, and its split leaves this couple $100 more to pay.
    const { tax, ctx } = await solver('qc'),
      h = { otherA: 32000, otherB: 8000, eligibleA: 27000, eligibleB: 0, ageA: 70, ageB: 70 },
      price = (x) => tax.incomeTaxCA(ctx, splitProfile(h, x, 'qc'), 0, 0), x = solveSplit(tax, ctx, h), blind = solveSplit(tax, ctx, { ...h, earnedA: 1e6, earnedB: 1e6 });
    c.expect(price(blind) - price(x) > 50, `${blind} ${price(blind)} against ${x} ${price(x)}`).toBe(true);
  });

  it('leaves a dividend credit the tax it is taken from', async () => {
    const { tax, ctx } = await solver('on'),
      h = { otherA: 45000, otherB: 45000, eligibleA: 25000, eligibleB: 0, ageA: 70, ageB: 70, dtcA: 2000, dtcB: 40000 },
      price = (x) => tax.incomeTaxCA(ctx, splitProfile(h, x), 0, 0), x = solveSplit(tax, ctx, h), blind = solveSplit(tax, ctx, { ...h, dtcA: 0, dtcB: 0 });
    c.expect(price(blind) - price(x) > 50, `${blind} ${price(blind)} against ${x} ${price(x)}`).toBe(true);
  });
});

describe('where the tax is the same', () => {
  it('equal incomes are tried to the cent: a dip the grid cannot see', async () => {
    const { tax, ctx } = await solver('on');
    c.expect(solveSplit(tax, ctx, { otherA: 104000, otherB: 40000, eligibleA: 95000, eligibleB: 0, ageA: 70, ageB: 70 })).toBe(32000);
  });

  it('a flat stretch keeps the start', async () => {
    // Both far up the top bracket: no transfer changes the tax.
    const { tax, ctx } = await solver('ab'), h = { otherA: 900000, otherB: 800000, eligibleA: 60000, eligibleB: 40000, ageA: 62, ageB: 62 };
    for (const start of [0, 1234.56, -789]) c.expect(solveSplit(tax, ctx, h, { start })).toBe(start);
    // Manitoba, both 66: the tax is one figure from -3,250 to 6,000.
    const mb = await solver('mb');
    c.expect(solveSplit(mb.tax, mb.ctx, { otherA: 37700, otherB: 31200, eligibleA: 20000, eligibleB: 15000, ageA: 66, ageB: 66 })).toBe(0);
  });

  it('the partners swapped give the transfer the other way', async () => {
    let compared = 0;
    for (const province of ['on', 'qc', 'mb']) {
      const { tax, ctx } = await solver(province), made = numbers(91);
      for (let i = 0; i < 60; i++) {
        const h = couple(made),
          swapped = { ...h, otherA: h.otherB, otherB: h.otherA, eligibleA: h.eligibleB, eligibleB: h.eligibleA, ageA: h.ageB, ageB: h.ageA, oasA: h.oasB, oasB: h.oasA, earnedA: h.earnedB, earnedB: h.earnedA },
          x = solveSplit(tax, ctx, h), y = solveSplit(tax, ctx, swapped), cost = (of, z) => tax.incomeTaxCA(ctx, splitProfile(of, z, province), 0, 0);
        if (x === 0 && y === 0) continue;
        compared++;
        // (the grids start from opposite ends, so the two searches stop within a cell of each other)
        c.expect(Math.abs(x + y) < (0.5 * (h.eligibleA + h.eligibleB)) / 64 && Math.abs(cost(h, x) - cost(swapped, y)) < 10, `${province} ${i}: ${x} and ${y}`).toBe(true);
      }
    }
    c.expect(compared > 90, String(compared)).toBe(true);
  });
});

it('a solve leaves the profile and the split as it found them', async () => {
  const { tax, ctx } = await solver('qc'),
    h = { otherA: 90000, otherB: 20000, eligibleA: 60000, eligibleB: 5000, ageA: 62, ageB: 70, medical: 3000 };
  for (const [held, half] of [[0, 30000], [4000, 30000], [4000, 30000], [-1500, 30000], [4000, -2500]]) { // (solved, solved, kept, kept, nothing to split)
    const split = splitOf(h), profile = splitProfile(h);
    tax.setSplit(ctx, split, profile, held);
    c.expect(profile).toStrictEqual(splitProfile(h, held, 'qc'));
    const was = { ...profile }, wasSplit = { ...split };
    tax.solvePensionSplit(ctx, split, profile, 0, 0, half, 2500, 0, 64);
    c.expect(profile).toStrictEqual(was);
    c.expect(split).toStrictEqual(wasSplit);
  }
});

it('a year without draws has the split with the least tax', async () => {
  // Pensions above the spending: Quebec with one partner under 65 at first, and Nova Scotia, where a coarse grid of the first split (8 cells)
  // misses by $443.
  for (const [province, pension, ageB] of [['qc', 60000, 62], ['ns', 55000, 70]]) {
    const w = await world('canada');
    await w.setState({
      singlePerson: false, province, ageA: ageB === 62 ? 66 : 70, ageB, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 90, tenure: 'rent', rent: 0, spending: 20000, healthcare: 0, pensionCoverage: 'a', pensionYearlyA: pension, pensionStartAgeA: 60,
      rrspA: 0, rrspB: 0, tfsaA: 0, tfsaB: 0, taxable: 0, cash: 0, cashReserve: 0, cppMonthlyA: 0, cppMonthlyB: 0, oasMonthlyA: 0, oasMonthlyB: 0, medicalInflation: 0, returnRate: 0, dividendYield: 0, interestRate: 0, bondYears: 0, inflation: 0, pensionSplitEnabled: true, planStartMonth: 1,
    });
    const { simulateFresh } = await w.load('shared/core/projection/simulate.js'), tax = await w.load('canada/core/tax/tax.js'), ctx = await w.ctx(), { rows } = simulateFresh();
    for (const y of [0, 2, 5, 15]) { // (in Quebec B turns 65 in year 3; only A has something to split)
      const h = { otherA: pension, otherB: 0, eligibleA: pension, eligibleB: 0, ageA: (ageB === 62 ? 66 : 70) + y, ageB: ageB + y, year: y };
      c.expect(rows[y].traditionalWithdrawn).toBe(0);
      const best = least((x) => tax.incomeTaxCA(ctx, splitProfile(h, x, province), 0, 0), pension / 2, 0);
      c.expect(Math.abs(rows[y].tax - best) < 5, `${province} year ${y}: ${rows[y].tax} against ${best}`).toBe(true);
    }
  }
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(208);
});
