// The pension split's memo (solvePensionSplit, src/canada/core/tax/tax.js): a kept solve is the very double a new one gives
import { afterAll, describe, expect, it } from 'vitest';
import { makeCounter } from '../helpers/count.js';
import { splitOf, splitProfile } from '../helpers/canada-split.js';
import { world } from '../helpers/world.js';

const c = makeCounter();
const PROVINCES = ['on', 'qc', 'bc', 'ab', 'sk', 'mb', 'ns', 'nb', 'nl', 'pe'];
const YEAR = 9;
const kid = (age) => ({ age });
// Every field of a profile that incomeTaxCA reads, at its plain value.
const PLAIN = {
  year: YEAR, dtcA: 0, dtcB: 0, oasA: 9200, oasB: 9200, earnedA: 0, earnedB: 0, selfA: 0, selfB: 0, medical: 0, fedCreditA: 0, fedCreditB: 0, provCreditA: 0, provCreditB: 0, provDedA: 0, provDedB: 0, hbFed: 0, hbProv: 0,
  amtCarryA: 0, amtCarryB: 0, amtCarryQA: 0, amtCarryQB: 0, gainHalfA: 0, gainHalfB: 0, tradShareA: 0.5, attrToA: 0, attrToB: 0, meltA: 0, meltB: 0, drawnA: 0, drawnAll: 0, lifDrawnA: 0, lifDrawnB: 0, lifRoomA: 0, lifRoomB: 0, dependents: [],
};
// Three households, so that every value of the key moves the split of one of them (the third: Quebec's health contributions).
const HOUSEHOLDS = [
  { ...PLAIN, otherA: 200000, otherB: 60000, eligibleA: 180000, eligibleB: 9000, ageA: 72, ageB: 67 },
  { ...PLAIN, otherA: 30000, otherB: 31000, eligibleA: 27000, eligibleB: 9000, ageA: 66, ageB: 60 },
  { ...PLAIN, otherA: 44000, otherB: 38000, eligibleA: 39000, eligibleB: 0, ageA: 70, ageB: 60, oasB: 0 },
];
const INPUTS = { fedRateChangePct: 0, fedRateChangeYear: 2030, inflation: 2 };
// A path's index factors: one a year, as a historical run carries them.
const factors = Array.from({ length: 40 }, (_, i) => 1 + 0.03 * i);
const withAt = (i, v) => factors.map((x, k) => (k === i ? v : x));

function solveOn(tax, ctx, base, { of = {}, inputs = {}, taxYear = 2026, taxFactors = factors, trad = 0, gains = 0, halfA = null, halfB = null, start = 0, cells = 32 } = {}) {
  const h = { ...base, ...of },
    own = { ...ctx, inputs: { ...ctx.inputs, ...INPUTS, ...inputs }, taxYear, taxFactors };
  return tax.solvePensionSplit(own, splitOf(h), splitProfile(h), trad, gains, halfA ?? 0.5 * h.eligibleA, halfB ?? 0.5 * h.eligibleB, start, cells);
}
// Eight solves like nothing else here: they push out whatever is kept.
const pushOut = (tax, ctx, base) => {
  for (let i = 1; i <= 8; i++) solveOn(tax, ctx, base, { of: { otherA: 7000 + i, eligibleA: 5000 + i } });
};
const field = (k, v, from = {}) => ({ name: k, from, to: { ...from, of: { ...from.of, [k]: v } } });
// A year with draws, and one where a spousal RRSP's attribution and the LIF fields count (extraDrawA, taxedForA / taxedForB).
const DRAWS = { trad: 40000, gains: 20000 },
  ATTR_A = { trad: 40000, of: { attrToA: 30000, drawnA: 5000, drawnAll: 20000, lifRoomA: 9000, lifRoomB: 9000, lifDrawnA: 2000, lifDrawnB: 2000 } },
  ATTR_B = { trad: 40000, of: { ...ATTR_A.of, attrToA: 0, attrToB: 30000 } };
// Every value of the key, changed alone, from `from` where the household as it stands would not show it.
const CHANGES = [
  ...Object.entries({ otherA: 99000, otherB: 12000, eligibleA: 20000, eligibleB: 70000, ageA: 61, ageB: 58, oasA: 2000, oasB: 1000, dtcA: 25000, dtcB: 25000, fedCreditA: 15000, fedCreditB: 15000, provCreditA: 15000, provCreditB: 15000, provDedA: 15000, provDedB: 15000, medical: 15000, hbFed: 10000, hbProv: 10000, gainHalfA: 400000, gainHalfB: 400000, amtCarryA: 20000, amtCarryB: 20000, amtCarryQA: 20000, amtCarryQB: 20000, earnedA: 60000, earnedB: 60000 }).map(([k, v]) => field(k, v)),
  ...['A', 'B'].map((p) => field('self' + p, 20000, { of: { ['earned' + p]: 20000 } })),
  field('tradShareA', 0.9, DRAWS), field('meltA', 30000, DRAWS), field('meltB', 30000, DRAWS), field('drawnA', 18000, { trad: 40000, of: { drawnAll: 20000 } }),
  ...[ATTR_A, ATTR_B].flatMap((from) => [field('drawnAll', 39000, from), field('lifDrawnA', 9000, from), field('lifDrawnB', 9000, from), field('lifRoomA', 30000, from), field('lifRoomB', 30000, from)]),
  field('attrToA', 30000, { trad: 40000 }), field('attrToB', 30000, { trad: 40000 }),
  { name: 'children under 18', to: { of: { dependents: [kid(5), kid(8)] } } },
  { name: 'a child of 18', to: { of: { dependents: [kid(18)] } } },
  { name: 'children of 17, not 18', from: { of: { dependents: [kid(18), kid(18), kid(18)] } }, to: { of: { dependents: [kid(17), kid(17), kid(17)] } } },
  // A final return (-1) owes no minimum tax; one without the field does.
  { name: 'final return', from: { of: { gainHalfA: 400000, amtCarryA: null } }, to: { of: { gainHalfA: 400000, amtCarryA: -1 } } },
  // The eligible pension alone, the most that may move as it was (a year with draws can have that).
  { ...field('eligibleA', 6500, { halfA: 6000 }), name: 'eligibleA alone' }, { ...field('eligibleB', 30000, { halfB: 4500 }), name: 'eligibleB alone' },
  { name: 'trad', to: { trad: 30000 } },
  { name: 'gains', to: { gains: 90000 } },
  { name: 'halfA', to: { halfA: 3000 } },
  { name: 'halfB', from: { of: { otherA: 20000, otherB: 90000, eligibleB: 50000 } }, to: { of: { otherA: 20000, otherB: 90000, eligibleB: 50000 }, halfB: 3000 } },
  { name: 'start', to: { start: 3000 } },
  { name: 'cells', to: { cells: 7 } },
  { name: 'rate change', to: { inputs: { fedRateChangePct: 40 } } },
  { name: 'rate change year', from: { inputs: { fedRateChangePct: 40 } }, to: { inputs: { fedRateChangePct: 40, fedRateChangeYear: 2050 } } },
  { name: 'tax year', to: { taxYear: 2027 } },
  { name: 'index factor', to: { taxFactors: withAt(YEAR, 1.9) } },
  { name: 'resumed factor', to: { taxFactors: withAt(4, 1.9) } }, // 2030, the year British Columbia's indexing resumes
  { name: 'inflation', from: { taxFactors: null }, to: { taxFactors: null, inputs: { inflation: 6 } } },
  { name: 'province', to: { inputs: { province: 'ab' } } },
];

describe('the memo of the pension split', () => {
  it('gives the double a new solve gives, whichever value of the key changed', async () => {
    const moved = new Set();
    for (const province of ['on', 'bc', 'qc', 'sk', 'nb']) {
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

  it('reads nothing from the profile or the context that the key does not hold', async () => {
    const w = await world('canada');
    const seen = new Set(),
      watched = (name, o) => new Proxy(o, { get: (t, k) => (seen.add(`${name}.${String(k)}`), t[k]) });
    const tax = await w.load('canada/core/tax/tax.js');
    const priced = new Set();
    for (const province of PROVINCES) {
      await w.setState({ province, singlePerson: false });
      const ctx = await w.ctx();
      for (const a of [...HOUSEHOLDS, { ...PLAIN, otherA: 14000, otherB: 6000, eligibleA: 12000, eligibleB: 5000, ageA: 62, ageB: 58, oasA: 0, oasB: 0 }])
        for (const [extra, rate, from] of [[{}, 0, {}], [{ ...ATTR_A.of, medical: 45000, dependents: [kid(4), kid(9)], earnedA: 9000, selfA: 9000, hbFed: 10000, hbProv: 10000, amtCarryA: 900, dtcB: 3000, gainHalfA: 90000 }, 20, DRAWS], [ATTR_B.of, 20, DRAWS]]) {
          const plain = { ...ctx.inputs, ...INPUTS, fedRateChangePct: rate },
            inputs = watched('inputs', plain),
            h = { ...a, ...extra },
            own = watched('ctx', { ...ctx, inputs, taxFactors: watched('taxFactors', factors) });
          tax.solvePensionSplit(own, splitOf(h), splitProfile(h), from.trad ?? 0, from.gains ?? 0, 0.5 * h.eligibleA, 0.5 * h.eligibleB, 0, 32);
          // What the price itself reads from the profile.
          tax.incomeTaxCA({ ...ctx, inputs: plain }, new Proxy(splitProfile(h), { get: (t, k) => (priced.add(String(k)), t[k]) }), from.gains ?? 0, from.trad ?? 0);
        }
    }
    const held = 2030 - (await w.ctx()).taxYear;
    c.expect([...seen].sort()).toStrictEqual(['ctx.inputs', 'ctx.taxFactors', 'ctx.taxYear', 'inputs.fedRateChangePct', 'inputs.fedRateChangeYear', 'inputs.province', `taxFactors.${held}`, `taxFactors.${YEAR}`].sort());
    // Every field the price reads is in the key: each but these is changed alone above. (penA and penB are the eligible pensions; the
    // year index picks the memo's slot; a couple is never singlePerson; provShift is 0 before a transfer.)
    const changed = new Set(CHANGES.map((x) => x.name));
    c.expect([...priced].filter((k) => !changed.has(k)).sort()).toStrictEqual(['dependents', 'penA', 'penB', 'provShift', 'singlePerson', 'year']);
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
        const h = { ...HOUSEHOLDS[0], otherA, otherB: 31000, eligibleA: 62000, dependents: [kid(7)] }; // (a new array each time, as a plan with a child has)
        tax.solvePensionSplit(own, splitOf(h), splitProfile(h), 0, 0, 31000, 4500, 0, 64);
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
  expect(c.total).toBe(1927);
});
