// The CPP survivor's pension with the survivor's own (Canada, V156): section 58 of the CPP Act by hand, and ESDC's published 2026 maxima.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(23);
});

// The survivor's monthly CPP in cents. By default Partner B survives, both amounts are at 65 and both start at 65.
async function monthly() {
  const w = await world();
  const { survivorCppYearly } = await w.load('canada/core/income/cpp-oas.js');
  return (age, late, own, over = {}, survivor = 'B') => {
    const [A, B] = survivor === 'B' ? [late, own] : [own, late];
    const inputs = { cppMonthlyA: A, cppMonthlyB: B, cppBenefitBasisA: 'at65', cppBenefitBasisB: 'at65', cppStartAgeA: 65, cppStartAgeB: 65, ...over };
    return Math.round((survivorCppYearly(inputs, survivor, age) / 12) * 100);
  };
}

it("ESDC's 2026 maxima", async () => {
  const m = await monthly();
  c.expect(m(65, 1507.65, 0)).toBe(90459); // 65 and over: 904.59
  c.expect(m(64, 1507.65, 0)).toBe(80354); // under 65: 803.54
  // With their own pension at 65: published 1,531.56, on the year's exact figures; 1,531.55 on the rounded 1,507.65.
  c.expect(m(65, 1507.65, 1507.65)).toBe(153155);
});

it('65 and over: 60% less 40% of the smaller of that share and their own', async () => {
  const m = await monthly();
  c.expect(m(70, 1000, 0)).toBe(60000);
  c.expect(m(70, 1000, 300)).toBe(78000); // 300 + 600 - 120
  c.expect(m(70, 1000, 600)).toBe(96000); // 600 + 600 - 240
  c.expect(m(70, 1000, 1000)).toBe(136000); // 1,000 + 600 - 240
  c.expect(m(70, 1000, 1300)).toBe(144125); // 1,300 + 360 is over the maximum
  c.expect(m(70, 0, 1000)).toBe(100000); // no pension of the deceased: their own only
});

it('under 65: the flat rate and 37.5%, less the same offset once their own has started', async () => {
  const m = await monthly();
  c.expect(m(50, 1000, 400)).toBe(61317); // 238.17 + 375, their own not started
  c.expect(m(62, 0, 400, { cppStartAgeB: 60 })).toBe(25600); // 400 x 0.64, and no flat rate without a contributor
  // Started at 60: 1,000 x 0.64, 238.17, 375 - 150, and the 150 taken off is not reduced by the early start (150 x 0.36 = 54).
  c.expect(m(62, 1000, 1000, { cppStartAgeB: 60 })).toBe(115717);
  c.expect(m(67, 1000, 1000, { cppStartAgeB: 60 })).toBe(108640); // 640 + 360 + 240 x 0.36
});

it('a late start raises their own pension only', async () => {
  const m = await monthly();
  c.expect(m(69, 1000, 1000, { cppStartAgeB: 70 })).toBe(60000); // their own not started
  c.expect(m(70, 1000, 1000, { cppStartAgeB: 70 })).toBe(178000); // 1,420 + 360
});

it("the deceased's start age changes nothing, and an amount entered at the start age is taken back to 65", async () => {
  const m = await monthly();
  for (const cppStartAgeA of [60, 70]) c.expect(m(70, 1000, 300, { cppStartAgeA })).toBe(78000);
  c.expect(m(70, 640, 300, { cppStartAgeA: 60, cppBenefitBasisA: 'atClaim' })).toBe(78000);
  c.expect(m(70, 1000, 640, { cppStartAgeB: 60, cppBenefitBasisB: 'atClaim' })).toBe(108640);
});

it('either partner can be the survivor', async () => {
  const m = await monthly();
  for (const [age, late, own] of [[70, 1000, 300], [62, 1000, 400], [70, 1507.65, 1507.65], [70, 1000, 1300]]) c.expect(m(age, late, own, {}, 'A')).toBe(m(age, late, own));
});
