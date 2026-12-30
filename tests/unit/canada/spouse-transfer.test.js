// The age and pension amounts a spouse cannot use, claimed by the other (federal Schedule 2 and the provinces' Schedules S2), and Manitoba's
// family tax benefit (Schedule MB428-A). Expected values are worked by hand from the 2026 amounts of the CRA's TD1 forms: federal basic 16,452 and age 9,208.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 20;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const near = (actual, expected, label, tol = 1e-6) => {
  c.tick();
  expect.soft(Math.abs(actual - expected) <= tol, `${label}: expected ${expected}, got ${actual}`).toBe(true);
};
async function setup(province) {
  const w = await world();
  const tx = await w.load('canada/core/tax/tax.js');
  await w.setState({ province, inflation: 0 });
  const ctx = await w.ctx();
  const couple = (o) => tx.incomeTaxCA(ctx, { singlePerson: false, year: 0, dtcA: 0, dtcB: 0, ...o }, 0, 0);
  // Two returns with nothing moved; the first claims the spouse amount for the second.
  const apart = (a, b, kids = 0) => tx.personTaxCA(ctx, a.net, 0, 0, 0, a.age, a.pen || 0, null, 0, 0, b.net) + tx.personTaxCA(ctx, b.net, 0, 0, 0, b.age, b.pen || 0, null, 0, 0, -1, 0, kids);
  return { tx, ctx, couple, apart };
}

it('a spouse under the basic amount passes on the whole age and pension amounts (Alberta)', async () => {
  const { couple, apart } = await setup('ab');
  // Federal 9,208 + 2,000 at 14%; Alberta 6,345 + 1,753 at 8%.
  const saved = 0.14 * 11208 + 0.08 * 8098;
  const base = apart({ net: 60000, age: 66 }, { net: 12000, age: 66, pen: 3000 });
  near(base - couple({ otherA: 60000, otherB: 12000, ageA: 66, ageB: 66, penA: 0, penB: 3000 }), saved, 'B to A');
  near(base - couple({ otherA: 12000, otherB: 60000, ageA: 66, ageB: 66, penA: 3000, penB: 0 }), saved, 'A to B');
});

it('income over the other amounts uses them up first (Saskatchewan, with its senior supplement)', async () => {
  const { couple, apart } = await setup('sk');
  // Federal: 9,208 - (22,000 - 16,452) = 3,660. Saskatchewan: 5,901 + 2,569 - (22,000 - 20,381) = 6,851 at 10.5%.
  near(apart({ net: 60000, age: 70 }, { net: 22000, age: 70 }) - couple({ otherA: 60000, otherB: 22000, ageA: 70, ageB: 70, penA: 0, penB: 0 }), 0.14 * 3660 + 0.105 * 6851, 'what is left');
  // The contribution and employment credits come first too: 1,000 federal and 400 provincial leave that much more to pass on.
  const at = (fed, prov) => couple({ otherA: 60000, otherB: 22000, ageA: 70, ageB: 70, penA: 0, penB: 0, fedCreditB: fed, provCreditB: prov });
  // B owes nothing either way, so A's gain is the whole difference.
  near(at(0, 0) - at(1000, 400), 0.14 * 1000 + 0.105 * 400, "B's own credits");
  // The one who passes them on may claim the spouse amount; it does not count. A, 70, at 29,000: 8,470 - 8,619 is nothing left in Saskatchewan;
  // at 28,000: 8,470 - 7,619 = 851, though the 21,400 of B (40) allows a spouse amount of 1,019. Federally 9,208 is used up at both.
  const b = { net: 21400, age: 40 };
  near(apart({ net: 28000, age: 70 }, b) - couple({ otherA: 28000, otherB: 21400, ageA: 70, ageB: 40 }), Math.min(0.105 * 851, 0.105 * 1019), 'the spouse amount is left out');
  // Saskatchewan's child amounts pass on as well: 2 x 8,358.
  near(
    apart({ net: 60000, age: 40 }, { net: 10000, age: 40 }) - couple({ otherA: 60000, otherB: 10000, ageA: 40, ageB: 40, penA: 0, penB: 0, dependents: [{ age: 5 }, { age: 8 }] }),
    0.105 * 16716,
    'child amounts',
  );
});

it('the higher income can be the one that passes them on, and the receiver cannot save more than its tax', async () => {
  const { couple, apart } = await setup('on');
  // A, 70, at 24,000 leaves 9,208 - 7,548 = 1,660 (232.40), B, 40, at 18,000 owes 14% of 1,548 = 216.72 federally.
  near(apart({ net: 24000, age: 70 }, { net: 18000, age: 40 }) - couple({ otherA: 24000, otherB: 18000, ageA: 70, ageB: 40, penA: 0, penB: 0 }), 216.72, 'A to B');
  // Ontario works its low-income reduction out after a minimum tax carryover: at 40 with 24,000, tax 556.06 less a carryover of 1,231.50
  // is nil, so only the health premium of 240 is left (federal tax is cleared too: 14% x 7,548 = 1,056.72 is under 5,000).
  const { tx, ctx } = await setup('on');
  near(tx.personTaxCA(ctx, 24000, 0, 0, 0, 40, 0, null, 0, 0, -1, 0, 0, 0, 0, 0, 0, 0, 5000), 240, 'a carryover before the reduction');
  // Nothing to pass on: both under 65 with no pension, or both using everything.
  near(couple({ otherA: 60000, otherB: 5000, ageA: 50, ageB: 50 }), apart({ net: 60000, age: 50 }, { net: 5000, age: 50 }), 'under 65');
  near(couple({ otherA: 60000, otherB: 40000, ageA: 70, ageB: 70 }), apart({ net: 60000, age: 70 }, { net: 40000, age: 70 }), 'both use theirs');
});

it('Quebec: the federal amounts after the abatement, and its own credits (line 431)', async () => {
  const { tx, ctx, couple } = await setup('qc');
  // Both working (no health contribution): 9,208 at 14% x 83.5%. Quebec: the two age amounts, 7,972, less 18.75% of 72,000 - 42,955, leave
  // 2,526.0625, half each; the lower income has 14% of 18,952 + 1,263.03125 = 2,830.104375 of credits and 1,680 of tax.
  const apart = tx.personTaxCA(ctx, 60000, 0, 0, 0, 66, 0, 72000, tx.quebecPoolAmount(ctx, 66, 0, 0), 0, 12000) + tx.personTaxCA(ctx, 12000, 0, 0, 0, 66, 0, 72000, tx.quebecPoolAmount(ctx, 66, 0, 0));
  near(apart - couple({ otherA: 60000, otherB: 12000, ageA: 66, ageB: 66, penA: 0, penB: 0, earnedA: 60000, earnedB: 12000 }), 0.14 * 9208 * 0.835 + 2830.104375 - 1680, 'Quebec');
});

it("Manitoba's family tax benefit", async () => {
  const { tx, ctx, couple, apart } = await setup('mb');
  const mb = (income, age, ...rest) => tx.provincialTaxCA(ctx, income, 0, 0, age, 0, null, 0, ...rest);
  // At 30,000: 10.8% x (30,000 - 15,780) = 1,535.76 before it; at 40: 2,065 - 2,700 is nothing; at 67 the age amount is 3,728 - 337.65 = 3,390.35.
  near(mb(30000, 40), 1535.76, 'nil at 30,000 under 65');
  near(mb(30000, 67), 1535.76 - 0.108 * (3390.35 + 1430), '4,130 - 2,700 = 1,430 at 67');
  near(mb(31715, 44, 0), 0.108 * (31715 - 15780 - 9134 - 1275.65), 'a claimed spouse: 4,130 - 2,854.35');
  near(mb(31715, 44, -1, 1, 0, 0, 0, 2), 0.108 * (31715 - 15780 - 9134 - 4027.65), 'a single parent of two: 2,752 for the second child');
  // Nothing for a child while a spouse is claimed; at 31,715 and a spouse with 10,000 (over 9,134, not claimed) the child counts.
  near(mb(31715, 44, 0, 0, 0, 0, 0, 1), mb(31715, 44, 0), 'no child amount with a claimed spouse');
  near(mb(31715, 44, 10000, 0, 0, 0, 0, 1), 0.108 * (31715 - 15780 - 1962.65), '2,065 + 2,752 - 2,854.35');
  // Only when the age amount alone is over what is left of the spouse's income: at 20,100 with 1,000 of pension, 4,728 - 4,320 = 408 passes on,
  // but not the 2,065 (3,728 is under 4,320); at 19,400, 1,108 and the 2,065 do. A, 70, at 30,000 has 4,130 - 2,700 = 1,430 of the benefit already.
  const prov = (net) => apart({ net: 30000, age: 70 }, { net, age: 70, pen: 1000 }) - couple({ otherA: 30000, otherB: net, ageA: 70, ageB: 70, penB: 1000 });
  // Federally more passes on than A can use: A's own tax, 14% of 30,000 - 16,452 - 9,208.
  const fed = 0.14 * 4340;
  near(prov(20100), fed + 0.108 * 408, 'the pension amount alone');
  near(prov(19400), fed + 0.108 * (1108 + 2065), 'the age amount too');
  // A spouse's age amount moved to this return adds 2,065: 6,195 - 5,400 = 795 at 60,000, both 70, and the 3,728 itself.
  near(apart({ net: 60000, age: 70 }, { net: 10000, age: 70 }) - couple({ otherA: 60000, otherB: 10000, ageA: 70, ageB: 70 }), 0.14 * 9208 + 0.108 * (3728 + 795), "with the spouse's age amount");
});
