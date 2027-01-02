// The pension split's memo (solvePensionSplit, src/canada/core/tax/tax.js): a kept solve is the very double a new one gives
import { afterAll, describe, expect, it } from 'vitest';
import { makeCounter } from '../helpers/count.js';
import { world } from '../helpers/world.js';

const c = makeCounter();
const PROVINCES = ['on', 'qc', 'bc', 'ab', 'sk', 'mb', 'ns', 'nb', 'nl', 'pe'];
const YEAR = 9;
// Two households, so that every value of the key moves the split of one of them (kids: Saskatchewan's child amount).
const HOUSEHOLDS = [
  { otherA: 200000, otherB: 60000, eligibleA: 180000, eligibleB: 9000, ageA: 72, ageB: 67, oasA: 9200, oasB: 9200, kids: 0 },
  { otherA: 30000, otherB: 31000, eligibleA: 27000, eligibleB: 9000, ageA: 66, ageB: 60, oasA: 9200, oasB: 9200, kids: 0 },
];
const PAY_FIELDS = { fedA: 0, provA: 0, dedA: 0, fedB: 0, provB: 0, dedB: 0, med: 0, rk: 0 };
const INPUTS = { fedRateChangePct: 0, fedRateChangeYear: 2030, inflation: 2 };
// A path's index factors: one a year, as a historical run carries them.
const factors = Array.from({ length: 40 }, (_, i) => 1 + 0.03 * i);
const withAt = (i, v) => factors.map((x, k) => (k === i ? v : x));

function solveOn(tax, ctx, base, { args = {}, pay = {}, inputs = {}, taxYear = 2026, taxFactors = factors, noPay = false, start = null } = {}) {
  const a = { ...base, ...args },
    own = { ...ctx, inputs: { ...ctx.inputs, ...INPUTS, ...inputs }, taxYear, taxFactors };
  return tax.solvePensionSplit(own, a.otherA, a.otherB, a.eligibleA, a.eligibleB, YEAR, a.ageA, a.ageB, a.oasA, a.oasB, a.kids, noPay ? null : { ...PAY_FIELDS, ...pay }, start);
}
// Eight solves like nothing else here: they push out whatever is kept.
const pushOut = (tax, ctx, base) => {
  for (let i = 1; i <= 8; i++) solveOn(tax, ctx, base, { args: { otherA: 7000 + i, eligibleA: 5000 + i } });
};
// Every value of the key, changed alone, from `from` where the household as it stands would not show it.
const CHANGES = [
  ...Object.entries({ otherA: 99000, otherB: 12000, eligibleA: 20000, eligibleB: 70000, ageA: 61, ageB: 58, oasA: 2000, oasB: 1000, kids: 2 }).map(([k, v]) => ({ name: k, to: { args: { [k]: v } } })),
  ...['fedA', 'provA', 'dedA', 'fedB', 'provB', 'dedB', 'med'].map((k) => ({ name: k, to: { pay: { [k]: 15000 } } })),
  { name: 'rk', to: { pay: { rk: 2 } } },
  { name: 'no pay', from: { pay: { med: 15000 } }, to: { noPay: true } },
  { name: 'rate change', to: { inputs: { fedRateChangePct: 40 } } },
  { name: 'rate change year', from: { inputs: { fedRateChangePct: 40 } }, to: { inputs: { fedRateChangePct: 40, fedRateChangeYear: 2050 } } },
  { name: 'tax year', to: { taxYear: 2027 } },
  { name: 'index factor', to: { taxFactors: withAt(YEAR, 1.9) } },
  { name: 'resumed factor', to: { taxFactors: withAt(4, 1.9) } }, // 2030, the year British Columbia's indexing resumes
  { name: 'inflation', from: { taxFactors: null }, to: { taxFactors: null, inputs: { inflation: 6 } } },
  { name: 'start', to: { start: 3000 } }, // (a search from a start ends a hair beside the full one)
  { name: 'province', to: { inputs: { province: 'ab' } } },
];

describe('the memo of the pension split', () => {
  it('gives the double a new solve gives, whichever value of the key changed', async () => {
    const moved = new Set();
    for (const province of ['on', 'bc', 'qc', 'sk']) {
      const w = await world('canada');
      await w.setState({ province, singlePerson: false });
      const tax = await w.load('canada/core/tax/tax.js'),
        ctx = await w.ctx();
      for (const base of HOUSEHOLDS)
        for (const { name, from, to } of CHANGES) {
          pushOut(tax, ctx, base);
          const alone = solveOn(tax, ctx, base, to),
            back = solveOn(tax, ctx, base, from); // beside the other way round: a value kept wrongly shows in one of the two
          pushOut(tax, ctx, base);
          const before = solveOn(tax, ctx, base, from), // now kept, with one value other than the next solve's
            beside = solveOn(tax, ctx, base, to);
          c.expect(beside, `${province} ${name}`).toBe(alone);
          c.expect(back, `${province} ${name}, back`).toBe(before);
          if (alone !== before) moved.add(name);
        }
    }
    // Each change moves the split somewhere, so a value missing from the key would show above.
    c.expect(CHANGES.filter((x) => !moved.has(x.name)).map((x) => x.name)).toStrictEqual([]);
  });

  it('reads nothing from the context or from `pay` that the key does not hold', async () => {
    const w = await world('canada');
    const seen = new Set(),
      watched = (name, o) => new Proxy(o, { get: (t, k) => (seen.add(`${name}.${String(k)}`), t[k]) });
    const tax = await w.load('canada/core/tax/tax.js');
    for (const province of PROVINCES) {
      await w.setState({ province, singlePerson: false });
      const ctx = await w.ctx();
      for (const a of [...HOUSEHOLDS, { otherA: 14000, otherB: 6000, eligibleA: 12000, eligibleB: 5000, ageA: 62, ageB: 58, oasA: 0, oasB: 0 }])
        for (const [med, kids, rate] of [[0, 0, 0], [45000, 2, 20]]) {
          const inputs = watched('inputs', { ...ctx.inputs, ...INPUTS, fedRateChangePct: rate }),
            taxFactors = watched('taxFactors', factors);
          tax.solvePensionSplit(watched('ctx', { ...ctx, inputs, taxFactors }), a.otherA, a.otherB, a.eligibleA, a.eligibleB, YEAR, a.ageA, a.ageB, a.oasA, a.oasB, kids, watched('pay', { ...PAY_FIELDS, med }));
        }
    }
    const held = 2030 - (await w.ctx()).taxYear;
    c.expect([...seen].sort()).toStrictEqual(
      ['ctx.inputs', 'ctx.taxFactors', 'ctx.taxYear', 'inputs.fedRateChangePct', 'inputs.fedRateChangeYear', 'inputs.province', `taxFactors.${held}`, `taxFactors.${YEAR}`, ...Object.keys(PAY_FIELDS).map((k) => `pay.${k}`)].sort()
    );
  });

  it('prices nothing for a kept solve, and keeps eight a year', async () => {
    const w = await world('canada');
    await w.setState({ province: 'on', singlePerson: false });
    const tax = await w.load('canada/core/tax/tax.js'),
      ctx = await w.ctx();
    let reads = 0;
    const inputs = new Proxy({ ...ctx.inputs, ...INPUTS }, { get: (t, k) => (reads++, t[k]) }),
      own = { ...ctx, inputs },
      cost = (otherA) => {
        reads = 0;
        tax.solvePensionSplit(own, otherA, 31000, 62000, 9000, YEAR, 72, 67, 9200, 9200, 0, { ...PAY_FIELDS });
        return reads;
      };
    c.expect(cost(80000) > 100).toBe(true);
    c.expect(cost(80000) < 10).toBe(true);
    for (let i = 1; i <= 7; i++) cost(80000 + i);
    c.expect(cost(80000) < 10).toBe(true);
    cost(80008);
    c.expect(cost(80000) > 100).toBe(true);
  });
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(422);
});
