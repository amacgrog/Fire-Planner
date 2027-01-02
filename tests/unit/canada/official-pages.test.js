// The rules read on official pages on 2026-12-29 (docs/validation/2026-12-29-canada-official-pages.md): the QPP survivor's pension with one's
// own, Quebec's credits passed to the spouse (line 431), and Ontario's health premium. Expected values are worked by hand.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { solveSplit } from '../helpers/canada-split.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(39);
});
const near = (a, b, label = '', tol = 0.005) => c.expect(Math.abs(a - b) <= tol, `${label}: ${a} is not ${b}`).toBe(true);
async function setup(patch = {}, year = 2026) {
  const w = await world();
  const inputs = await w.setState({ inflation: 0, ...patch });
  const { newRunContext } = await w.load('shared/core/projection/run-context.js');
  return { w, inputs, tax: await w.load('canada/core/tax/tax.js'), ctx: newRunContext({ inputs, taxYear: year }) };
}

// 2026: the largest base pension is 1,441.25 a month and the fixed part from 45 is 610.43.
async function combined() {
  const { w, inputs } = await setup({ province: 'qc' });
  const { survivorCppYearly, widowedCppYearly } = await w.load('canada/core/income/cpp-oas.js');
  const base = { ...inputs, cppBenefitBasisA: 'at65', cppBenefitBasisB: 'at65', cppStartAgeA: 65 };
  return {
    couple: (age, late, own, start) => survivorCppYearly({ ...base, cppMonthlyA: late, cppMonthlyB: own, cppStartAgeB: start }, 'B', age, 2026) / 12,
    widowed: (age, late, own, start) => widowedCppYearly({ ...base, cppLateSpouseMonthly: late, cppMonthlyA: own, cppStartAgeA: start }, age, true, 2026) / 12,
  };
}

it("the QPP survivor's pension with one's own from 65 (section 136.1)", async () => {
  const { couple, widowed } = await combined();
  near(couple(70, 1000, 500, 65), 900, '60% less 40% of their own: 500 + 400');
  near(couple(70, 1000, 1000, 65), 1375, '37.5% when it is larger: 1,000 + 375');
  near(couple(70, 1400, 1300, 65), 1441.25, 'the maximum');
  // Their own from 60: 1,000 x (1 - 60 x (0.5% + 0.1% x 1,000 / 1,441.25)) = 658.37. The maximum is 1,441.25 x 0.64 = 922.40.
  near(couple(70, 1000, 1000, 60), 922.4, 'the maximum falls with an early start');
  // Their own from 70: 1,420; the maximum is 2,046.55, and 37.5% is more than 600 - 568.
  near(couple(72, 1000, 1000, 70), 1795, 'a late start: 1,420 + 375');
  near(couple(70, 1507.65, 1507.65, 65), 1540.85, 'half of the additional pension on top: 1,507.65 + 0 + 33.20');
  near(couple(70, 1000, 1507.65, 60), 1507.65 * 0.64, 'never below zero');
  near(widowed(70, 1000, 1000, 65), 1375, 'already widowed');
});

it("the QPP survivor's pension with one's own under 65 (section 136)", async () => {
  const { couple } = await combined();
  near(couple(50, 1000, 400, 65), 985.43, 'their own not started: 610.43 + 375');
  // Their own 800 from 62: 800 x (1 - 36 x (0.5% + 0.1% x 800 / 1,441.25)) = 640.01, and 187.50 fits under 1,129.94.
  near(couple(62, 500, 800, 62), 1437.94, '640.01 + 610.43 + 187.50');
  near(couple(62, 1000, 1000, 60), 1532.83, 'the fixed part is on top of the maximum: 922.40 + 610.43');
});

// Two spouses of 60 with pay only, so that no health contribution is charged. `alone`: the two returns with nothing passed on.
async function spouses(province, over, year = 2026) {
  const { w, tax, ctx } = await setup({ province }, year);
  const { AMT_OUT } = await w.load('canada/core/tax/amt.js');
  const p = { year: 0, ageA: 60, ageB: 60, otherA: 60000, otherB: 1, earnedA: 60000, earnedB: 1, dtcA: 0, dtcB: 0, ...over };
  const family = p.otherA + p.otherB,
    one = (k, spouse) => tax.personTaxCA(ctx, p['other' + k], 0, 0, p['dtc' + k], 60, 0, family, 0, 0, spouse, 0, 0, 0, 0, 0, 0, 0, p['amtCarry' + k] || 0, p['gainHalf' + k] || 0, 0, p['amtCarryQ' + k] || 0),
    aHigh = p.otherA >= p.otherB,
    alone = one('A', aHigh ? p.otherB : -1) + one('B', aHigh ? -1 : p.otherA);
  const together = tax.incomeTaxCA(ctx, p);
  return { passed: alone - together, amt: { ...AMT_OUT } };
}

it('Quebec: credits a spouse has no tax for go to the other (line 431)', async () => {
  // 14% x 18,952 = 2,653.28, less the 0.14 of tax on 1 dollar.
  near((await spouses('qc', {})).passed, 2653.14, 'the basic amount');
  near((await spouses('qc', { otherA: 1, earnedA: 1, otherB: 60000, earnedB: 60000 })).passed, 2653.14, 'from A to B');
  near((await spouses('qc', { otherA: 20000, earnedA: 20000 })).passed, 146.72, 'no more than the tax: 2,800 - 2,653.28');
  // 10,000 of taxable dividends: 1,400 of tax, 2,653.28 of credits and 11.7% x 10,000: line 425 is in the negative amount too.
  near((await spouses('qc', { otherB: 10000, dtcB: 10000 })).passed, 2423.28, 'the dividend credit');
  near((await spouses('qc', { otherB: 30000, earnedB: 30000 })).passed, 0, 'both pay tax');
  near((await spouses('on', {})).passed, 0, 'Ontario has no such transfer');
  // 2027: 14% x 19,549 = 2,736.86.
  near((await spouses('qc', {}, 2027)).passed, 2736.72, '2027');
});

it("Quebec: the passed credits count for half in the spouse's minimum tax (TP-776.42-V, work chart 8)", async () => {
  // The gain of the minimum tax's own test, on A's return: 600,000, half of it taxed. Regular 64,131.1825, minimum 77,774.16.
  const gain = { otherA: 300000, earnedA: 300000, gainHalfA: 300000 };
  const a = await spouses('qc', gain);
  near(a.passed, 1326.57, 'half of 2,653.14');
  near(a.amt.addQA, 13642.9775 + 2653.14 - 1326.57, 'what the minimum adds');
  // B's dividends of 10,000 taxable: the dividend credit uses 1,170 of the 1,400 of tax first, so 2,653.28 - 230 = 2,423.28 are credits.
  near((await spouses('qc', { ...gain, otherB: 10000, dtcB: 10000 })).passed, 1211.64, 'with a dividend credit');
  // Dividends of 30,000 taxable: tax 4,200, credits 2,653.28 and 3,510: 1,963.28, all of them credits.
  near((await spouses('qc', { ...gain, otherB: 30000, earnedB: 30000, dtcB: 30000 })).passed, 981.64, 'part of the credits');
});

it('Quebec: a minimum tax carryover is used after the passed credits', async () => {
  // A's tax on 60,000: 7,608.30 + 19% x 5,655 - 2,653.28 = 6,029.47; less 2,653.14 leaves 3,376.33.
  const a = await spouses('qc', { amtCarryQA: 5000 });
  near(a.amt.usedQA, 3376.33, 'no more than what is left');
  near(a.passed, 1029.47, 'both together clear the tax: 6,029.47 - 5,000');
  const b = await spouses('qc', { amtCarryQA: 1000 });
  near(b.amt.usedQA, 1000, 'a small carryover');
  near(b.passed, 2653.14, 'and all of the credits');
});

it('the pension split counts the passed credits', async () => {
  for (const pension of [30000, 45000, 60000, 90000]) {
    const { tax, ctx } = await setup({ province: 'qc' });
    // `earned` only keeps the health contributions out of it.
    const price = (x) => tax.incomeTaxCA(ctx, { year: 0, ageA: 66, ageB: 66, otherA: pension - x, otherB: x, penA: pension - x, penB: x, earnedA: 1e6, earnedB: 1e6, dtcA: 0, dtcB: 0 });
    const x = solveSplit(tax, ctx, { otherA: pension, otherB: 0, eligibleA: pension, eligibleB: 0, ageA: 66, ageB: 66, earnedA: 1e6, earnedB: 1e6 });
    let best = Infinity;
    for (let i = 0; i <= 500; i++) best = Math.min(best, price((pension / 2) * (i / 500)));
    c.expect(price(x) <= best + 1, `${pension}: ${price(x)} at ${x}, best ${best}`).toBe(true);
  }
});

it('the pension split counts the passed credits beside a medical claim', async () => {
  // Ages 66 and 60: Quebec leaves a split of B's pension alone, and A's moves on both returns.
  for (const [medical, otherA, otherB, pension, ageA, ageB] of [[20000, 60000, 5000, 60000, 66, 60], [20000, 50000, 12000, 45000, 66, 60], [5000, 90000, 0, 90000, 60, 66]]) {
    const { tax, ctx } = await setup({ province: 'qc' });
    const price = (x) => tax.incomeTaxCA(ctx, { year: 0, ageA, ageB, otherA: otherA - x, otherB: otherB + x, penA: pension - x, penB: x, provShift: tax.quebecKeeps(ctx, x, ageA, ageB), medical, earnedA: 1e6, earnedB: 1e6, dtcA: 0, dtcB: 0 });
    const x = solveSplit(tax, ctx, { otherA, otherB, eligibleA: pension, eligibleB: 0, ageA, ageB, medical, earnedA: 1e6, earnedB: 1e6 });
    let best = Infinity;
    for (let i = 0; i <= 400; i++) best = Math.min(best, price((pension / 2) * (i / 400)));
    c.expect(price(x) <= best + 1, `${otherA} and ${otherB}: ${price(x)} at ${x}, best ${best}`).toBe(true);
  }
});

it("Ontario's health premium stays in dollars (Taxation Act, 2007, sections 23 and 24)", async () => {
  const { w, tax, ctx } = await setup({ province: 'on', inflation: 3 });
  const { PROV_TAX } = await w.load('canada/core/tax/rules.js');
  for (const year of [0, 30])
    for (const [income, premium] of [[22000, 120], [60000, 600], [500000, 900]]) {
      tax.provincialTaxCA(ctx, income, year);
      near(PROV_TAX.last - PROV_TAX.pre, premium, `${income} in year ${year}`);
    }
});
