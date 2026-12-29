// The Canada Workers Benefit, the GIS that makes up a partial OAS, and the CPP and EI contributions the GIS leaves out of income.
// Amounts of 2026: CRA indexation page and Schedule 6 (2025) for the CWB; ESDC tables for the GIS (docs/sources/). Worked by hand.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 39;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const near = (got, want, label) => {
  c.tick();
  const ok = Math.abs(got - want) < 1e-6;
  if (!ok) expect.soft(ok, `${label}: expected ${want}, got ${got}`).toBe(true);
};
const prof = (over) => ({
  otherA: 0, otherB: 0, dtcA: 0, dtcB: 0, penA: 0, penB: 0, ageA: 50, ageB: null, singlePerson: true, year: 0, oasA: 0, oasB: 0,
  earnedA: 0, earnedB: 0, survivor: false, dependents: [], ...over,
});
async function setup(patch = {}) {
  const w = await world();
  await w.setState({ province: 'on', inflation: 0, ...patch });
  const ben = await w.load('canada/core/benefits/benefits.js');
  const ctx = await w.ctx();
  const at = (over) => {
    ben.benefitsFor(ctx, prof(over), 0, 0);
    return ben.getBenefits();
  };
  return { w, ben, ctx, at };
}
const KID = [{ age: 10 }];

it('Canada Workers Benefit: nine provinces and the territories without their own version', async () => {
  const { at } = await setup();
  near(at({ earnedA: 6000, otherA: 6000 }).cwb, 810, '27% of 3,000');
  near(at({ earnedA: 10000, otherA: 10000 }).cwb, 1665, 'the maximum: 27% of 7,000 is 1,890');
  near(at({ earnedA: 3000, otherA: 3000 }).cwb, 0, 'nothing on the first 3,000');
  near(at({ earnedA: 0, otherA: 20000 }).cwb, 0, 'nothing without work');
  near(at({ earnedA: 30000, otherA: 30000 }).cwb, 1273.8, '1,665 less 15% of 2,608');
  near(at({ earnedA: 38500, otherA: 38500 }).cwb, 0, 'gone at 27,392 + 1,665 / 0.15 = 38,492');
  near(at({ earnedA: 20000, otherA: 20000, dependents: KID }).cwb, 2869, 'a parent gets the family amount');
  near(at({ earnedA: 20000, otherA: 20000, dependents: [{ age: 19 }] }).cwb, 1665, 'a child of 19 does not count');
  const couple = { singlePerson: false, ageB: 50 };
  near(at({ ...couple, earnedA: 40000, otherA: 40000 }).cwb, 1556.65, '2,869 less 15% of 8,749');
  near(at({ ...couple, earnedA: 20000, otherA: 20000, earnedB: 20000, otherB: 20000 }).cwb, 2869, '16,714 of the lower pay left out');
  near(at({ ...couple, earnedA: 40000, otherA: 40000, earnedB: 10000, otherB: 10000 }).cwb, 1556.65, 'a lower pay of 10,000 left out whole');
  near(at({ ...couple, earnedA: 40000, otherA: 40000, earnedB: 6000, workB: 15000, otherB: 6000 }).cwb, 1556.65, 'a lower pay of 15,000 with 9,000 in an RRSP: only 6,000 left out');
  near(at({ earnedA: 5000, workA: 10000, otherA: 5000 }).cwb, 1665, 'the pay before RRSP contributions');
  const b = at({ earnedA: 10000, otherA: 10000 });
  near(b.total, b.cwb + b.cgeb + b.provCredit, 'part of the total');
});

it('Canada Workers Benefit: Alberta and Quebec', async () => {
  const ab = await setup({ province: 'ab' });
  near(ab.at({ earnedA: 5000, otherA: 5000 }).cwb, 470.4, 'Alberta: 21% of 2,240');
  near(ab.at({ earnedA: 20000, otherA: 20000 }).cwb, 1785, 'Alberta: 1,750 raised by 2%');
  const qc = await setup({ province: 'qc' });
  near(qc.at({ earnedA: 10000, otherA: 10000 }).cwb, 2834.8, 'Quebec: 37.3% of 7,600');
  near(qc.at({ earnedA: 13000, otherA: 13000 }).cwb, 3882.18, 'Quebec: 37.3% of 12,808 - 2,400');
  near(qc.at({ earnedA: 10000, otherA: 10000, dependents: KID }).cwb, 1520, 'Quebec, one parent: 20% of 7,600');
});

it('what a partial OAS falls short of a full one', async () => {
  const { w } = await setup();
  const { oasShort } = await w.load('canada/core/income/cpp-oas.js');
  const short = (oasMonthlyA, oasBenefitBasisA = 'at65', oasStartAgeA = 65) => oasShort({ oasMonthlyA, oasBenefitBasisA, oasStartAgeA }, 'A', 762.5);
  near(short(381.25), 4575, '20 of 40 years: 381.25 x 12');
  near(short(762.5), 0, 'a full pension');
  near(short(765.55), 0, 'more than the full one');
  near(short(742), 0, 'an older maximum is a full pension');
  near(short(724.375), 457.5, '38 of 40 years');
  near(short(0), 0, 'no OAS, no GIS');
  near(short(518.5, 'atClaim', 70), 4575, 'entered at 70: 518.50 / 1.36 = 381.25');
  near(short(381.25, 'at65', 70), 4575, 'a late start does not shrink it');
});

it('the GIS makes up a partial OAS, and takes it back past the end of the table', async () => {
  const { at, ben } = await setup();
  const G = ben.gisAnnual;
  const one = (income, short) => at({ ageA: 70, oasA: 4575, otherA: 4575 + income, oasShortA: short }).gis;
  near(one(10000, 4575), G('single', 10000) + 4575, 'added in full where the table pays');
  near(one(30000, 4575), 1131, '4,575 less half of 30,000 - 23,112');
  near(one(33000, 4575), 0, 'nothing past 23,112 + 9,150');
  near(one(30000, 0), 0, 'a full OAS: nothing past 23,112');
  const two = (income, a, b, ageB = 70) => at({ singlePerson: false, ageA: 70, ageB, oasA: 4575, oasB: ageB >= 65 ? 4575 : 0, otherA: 4575 + income, otherB: ageB >= 65 ? 4575 : 0, oasShortA: a, oasShortB: b });
  near(two(10000, 4575, 4575).gis, 2 * G('spouseOas', 10000) + 9150, 'both short');
  near(two(10000, 4575, 0).gis, 2 * G('spouseOas', 10000) + 4575, 'one short');
  near(two(20000, 4575, 0, 62).gis, G('couplePensioner', 20000) + 4575, 'a spouse on the Allowance');
  near(two(20000, 4575, 0, 50).gis, G('spouseNoOas', 20000) + 4575, 'a spouse under 60');
});

it('a whole plan: a worker of 66 with half an OAS', async () => {
  // Pay 20,000. CPP on 16,500: 4.95% is 816.75 and 1% is 165; EI at 1.63% is 326. Net income without OAS is 19,835; the GIS also leaves
  // out 816.75 + 326, and of the 18,692.25 of pay after contributions 5,000 and half of the next 10,000: 8,692.25 is left.
  const { w, ben } = await setup({
    singlePerson: true, ageA: 66, retireAgeA: 70, lifeExpectancyA: 75, incomeA: 20000, incomeGrowth: 0, oasMonthlyA: 381.25, oasStartAgeA: 65, oasBenefitBasisA: 'at65',
    cppMonthlyA: 0, spending: 15000, taxable: 0, cash: 0, rrspA: 0, tfsaA: 0, homeValue: 0, mortgageBalance: 0, rent: 0, propertyTax: 0, maintenance: 0, healthcare: 0, dependents: [],
    rrspModeA: 'pay', rrspPayPctA: 0, incomeStreams: [], lumpSums: [], returnRate: 0,
  });
  const { simulateFresh } = await w.load('shared/core/projection/simulate.js');
  const row = simulateFresh().rows[0];
  near(row.benefitGis, ben.gisAnnual('single', 8692.25) + 4575, 'GIS');
  near(row.benefitCwb, 1665, 'CWB: net income 24,410 is under 27,392');
});

it('the 2027 figures', async () => {
  const { w } = await setup();
  const { benefitRules } = await w.load('canada/core/benefits/benefit-rules.js');
  const R = benefitRules({ taxYear: 2027 });
  c.expect([R.cwb.other.alone.max, R.cwb.other.couple.max, R.cwb.other.alone.from, R.cwb.other.couple.from, R.cwb.secondEarner]).toStrictEqual([1709, 2943, 28104, 32064, 17148]);
  c.expect([R.oas.recommendedMonthly, R.gis.situations.single[0][1]]).toStrictEqual([765.55, 13721.52]);
});
