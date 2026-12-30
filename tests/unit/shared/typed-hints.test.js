// The hints under a benefit and a pay that look like the wrong period (benefitLimits, benefitText, payText). The limits are worked out by hand
// from the year tables. The painted lines: test_fresh_budget.js.
import { it, expect, afterAll, inject } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const isUS = inject('country') === 'us';
const NEW_COUNT = isUS ? 19 : 21;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});
const NONE = { text: '', warn: false };

async function hints(patch = {}) {
  const w = await world();
  const s = await w.setState(patch);
  const { benefitLimits } = await w.load(`${w.country}/core/inputs/benefit-limits.js`);
  const { benefitText, payText } = await w.load('shared/core/format/budget-text.js');
  return { w, s, benefitLimits, benefitText, payText };
}

if (isUS) it('Social Security: a career at the wage base, claimed at 70', async () => {
  const { w, s, benefitLimits, benefitText } = await hints();
  // 2026: 184,500 / 12 = 15,375 a month: 0.9 x 1,286 + 0.32 x 6,463 + 0.15 x 7,626 = 4,369.46, to the dime below 4,369.40; x 1.24 = 5,418.06
  c.expect(benefitLimits(s).map((l) => [l.key, l.most])).toStrictEqual([['ssMonthly', 5419]]);
  // 2027: 192,300 / 12 = 16,025: 0.9 x 1,340 + 0.32 x 6,737 + 0.15 x 7,948 = 4,554.04, 4,554.00; x 1.24 = 5,646.96
  w.setTaxYear(2027);
  const [limit] = benefitLimits(s);
  c.expect(limit.most).toBe(5647);
  // SSA's published maxima for 2027 are below it, at 70 (5,358) as well; so is the limit itself
  for (const n of [0, 1, 2000, 4000, 5358, 5647]) c.expect(benefitText(n, limit)).toStrictEqual(NONE);
  const lead = 'Even a full career at the top pay comes to about $5,647 a month from Social Security, starting at 70.';
  c.expect(benefitText(5648, limit)).toStrictEqual({ text: `${lead} This box is for one month: if $5,648 is for a year, enter $471.`, warn: true });
  c.expect(benefitText(32000, limit)).toStrictEqual({ text: `${lead} This box is for one month: if $32,000 is for a year, enter $2,667.`, warn: true });
  // a twelfth of 100,000 is too much as well
  c.expect(benefitText(100000, limit)).toStrictEqual({ text: lead, warn: true });
});

if (!isUS) it('CPP, QPP and OAS: the largest each formula gives', async () => {
  const { s, benefitLimits, benefitText } = await hints({ province: 'on' });
  // 2026: 85,000 / 36 = 2,361.11; x 1.42 at 70 = 3,352.78. OAS 762.50 x 1.36 at 70 x 1.1 from 75 = 1,140.70
  const [cpp, oas] = benefitLimits(s);
  c.expect([cpp.key, cpp.most, oas.key, oas.most]).toStrictEqual(['cppMonthly', 3353, 'oasMonthly', 1141]);
  // the published CPP maximum at 65, the same started at 70, and the limits themselves
  for (const n of [0, 1578.42, 2241, 3353]) c.expect(benefitText(n, cpp)).toStrictEqual(NONE);
  for (const n of [0, 763, 1141]) c.expect(benefitText(n, oas)).toStrictEqual(NONE);
  c.expect(benefitText(18000, cpp)).toStrictEqual({ text: 'Even a full career at the top pay comes to about $3,353 a month from the CPP, starting at 70. This box is for one month: if $18,000 is for a year, enter $1,500.', warn: true });
  c.expect(benefitText(9000, oas)).toStrictEqual({ text: 'OAS pays at most about $1,141 a month, starting at 70 and past 75. This box is for one month: if $9,000 is for a year, enter $750.', warn: true });
  // x 1.588 at 72 = 3,749.44
  const qpp = benefitLimits({ ...s, province: 'qc' })[0];
  c.expect([qpp.key, qpp.most]).toStrictEqual(['cppMonthly', 3750]);
});

it("a year's pay that may be a month's: it offers, and never warns", async () => {
  const { payText } = await hints();
  const offer = (month, n, year) => ({ text: `About ${month} a month. This box is for a whole year: if ${n} is what you earn in a month, enter ${year}.`, warn: false });
  c.expect(payText(7000)).toStrictEqual(offer('$583', '$7,000', '$84,000'));
  c.expect(payText(12000)).toStrictEqual(offer('$1,000', '$12,000', '$144,000'));
  c.expect(payText(14999)).toStrictEqual(offer('$1,250', '$14,999', '$179,988'));
  c.expect(payText(15000)).toStrictEqual({ text: 'About $1,250 a month.', warn: false });
  c.expect(payText(85000)).toStrictEqual({ text: 'About $7,083 a month.', warn: false });
  c.expect(payText(0)).toStrictEqual(NONE);
});

it('one row per benefit the country has, each for a control', async () => {
  const { s, benefitLimits } = await hints();
  for (const limit of benefitLimits(s)) for (const p of ['A', 'B']) c.expect(limit.key + p in s).toBe(true);
});
