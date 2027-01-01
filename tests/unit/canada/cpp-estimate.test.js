// The rough CPP estimate (cpp-estimate.js): the Acts' formula against published maximums, and what an early start gains, by hand
import { afterAll, describe, expect, it } from 'vitest';
import { makeCounter } from '../helpers/count.js';
import { world } from '../helpers/world.js';

const c = makeCounter();
const near = (got, want, by, what) => c.expect(Math.abs(got - want) <= by, `${what}: ${got}, want ${want}`).toBe(true);
// Full years of work from `from` to `to` at `share` of the ceiling.
const years = (from, to, share) => Array.from({ length: to - from }, (_, i) => ({ age: from + i, months: 12, share }));
const load = async () => {
  const w = await world('canada');
  return { w, ...(await w.load('canada/core/inputs/cpp-estimate.js')) };
};
const HH = { singlePerson: true, province: 'on', ageA: 45, retireAgeA: 65, incomeA: 74600, cppStartAgeA: 65, incomeSources: [] };

describe('the formula', () => {
  it('gives the published maximums at 65', async () => {
    const { cppParts } = await load();
    const total = (year, quebec) => {
      const p = cppParts(years(18, 65, 2), { age: 65, year, quebec });
      return p.base + p.first + p.second;
    };
    near(total(2026, false), 1507.65, 0.02, '2026');
    near(total(2027, false), 1578.42, 0.02, '2027');
    near(total(2027, true), 1578.42, 0.02, '2027, Quebec');
  });
  it("gives Retraite Quebec's yearly maximums for the years to come", async () => {
    const { cppParts } = await load();
    // "Maximum retirement pension that a person aged 65 receives each year", read 2027-01-01: the year of the start, then the three parts.
    for (const [start, ...parts] of [
      [2027, 17885, 849, 207], [2028, 17885, 998, 290], [2029, 17885, 1147, 373], [2030, 17885, 1296, 456], [2045, 17885, 3531, 1704], [2050, 17885, 4276, 2119], [2065, 17885, 5959, 3326],
    ]) {
      const p = cppParts(years(18, 65, 2), { age: 65 - (start - 2027), year: 2027, quebec: true });
      [p.base, p.first, p.second].forEach((x, i) => near(x * 12, parts[i], 0.6, `${start}, part ${i + 1}`));
    }
  });
  it('leaves out 17% of the months (Quebec 15%), and never averages over less than 120', async () => {
    const { cppParts } = await load();
    const base = (career, opts = {}, at = 65) => cppParts(career, { age: 65, year: 2027, ...opts }).baseAt(at);
    // 564 months less 96 is 468, less 85 is 479; 504 less 86 is 418, less 76 is 428. The largest base pension is 1,490.42.
    near(base(years(22, 45, 1)), (1490.42 * 276) / 468, 0.001, '23 years');
    near(base(years(22, 45, 1), { quebec: true }), (1490.42 * 276) / 479, 0.001, '23 years, Quebec');
    near(base(years(22, 45, 1), {}, 60), (1490.42 * 276) / 418, 0.001, '23 years, from 60');
    near(base(years(22, 45, 1), { quebec: true }, 60), (1490.42 * 276) / 428, 0.001, '23 years, from 60, Quebec');
    near(base(years(18, 65, 0.5)), 1490.42 / 2, 0.001, 'half pay for life');
  });
});

describe('what an early start gains', () => {
  it('is the shorter average, on the base part', async () => {
    const { cppParts, earlyGains } = await load();
    // Before 2019 there is only the base part: work that ended by then gains 468 / 418, 428, 438, 448, 458 on all of it.
    c.expect(earlyGains(cppParts(years(22, 45, 1), { age: 59, year: 2026 }))).toStrictEqual([1.1196, 1.0935, 1.0685, 1.0446, 1.0218]);
    c.expect(earlyGains(cppParts(years(22, 45, 1), { age: 59, year: 2026, quebec: true }))).toStrictEqual([1.1192, 1.0936, 1.0692, 1.0436, 1.0213]);
    // Uneven pay: 276 months at the ceiling and 168 at half: (276 + 142 / 2) / 418 over (276 + 168 / 2) / 468.
    const uneven = cppParts([...years(22, 45, 1), ...years(45, 59, 0.5)], { age: 65, year: 2026 });
    near(uneven.baseAt(60) / uneven.base, 347 / 418 / (360 / 468), 1e-9, 'uneven');
  });
  it('is none for work to 65, and never a loss', async () => {
    const { cppParts, earlyGains } = await load();
    c.expect(earlyGains(cppParts(years(18, 65, 1), { age: 45, year: 2027 }))).toBe(null);
    c.expect(earlyGains(cppParts(years(40, 65, 1), { age: 45, year: 2027 }))).toBe(null);
  });
});

describe('the estimate', () => {
  it('is the career on the plan, to the nearest $25, with the basis and the gains', async () => {
    const { w, cppEstimate, cppEstimateAnswer, cppParts } = await load();
    const s = await w.setState({ ...HH, retireAgeA: 50 });
    const p = cppParts(years(22, 50, 1), { age: 45, year: 2026 }),
      e = cppEstimate(s, 'A');
    c.expect(e.monthly).toBe(Math.round((p.base + p.first + p.second) / 25) * 25);
    c.expect([e.from, e.to, e.after]).toStrictEqual([22, 50, false]);
    const a = cppEstimateAnswer(s, 'A');
    c.expect(Object.keys(a.set)).toStrictEqual(['cppMonthlyA', 'cppBenefitBasisA', 'cppEarlyA']);
    c.expect(a.set.cppBenefitBasisA).toBe('at65');
    c.expect(a.set.cppEarlyA.length).toBe(5);
  });
  it('reads the age work began, part years, self-employed pay whole, and later pay', async () => {
    const { w, cppEstimate } = await load();
    const of = async (patch, best) => cppEstimate(await w.setState({ ...HH, ...patch }), 'A', best);
    const full = await of({});
    c.expect((await of({ cppWorkAgeA: 40 })).monthly < full.monthly * 0.75).toBe(true);
    c.expect((await of({ cppWorkAgeA: 40 })).from).toBe(40);
    c.expect((await of({ incomeKindA: 'self' })).monthly).toBe(full.monthly);
    const at50 = await of({ retireAgeA: 50 }), half = await of({ retireAgeA: 50.5 }), at51 = await of({ retireAgeA: 51 });
    c.expect(at50.monthly <= half.monthly && half.monthly <= at51.monthly && at50.monthly < at51.monthly).toBe(true);
    const later = await of({ retireAgeA: 50, incomeSources: [{ name: '', amount: 30000, startAge: 50, endAge: 61, owner: 'A', kind: 'wages', flat: false }] });
    c.expect(later.monthly > at50.monthly && later.after && later.early[0] < at50.early[0]).toBe(true);
    const best = await of({ ageA: 62, retireAgeA: 62, incomeA: 0 }, { pay: 74600, to: 55 });
    c.expect([best.to, best.after]).toStrictEqual([55, false]);
    // Retired with the old pay still in the plan: nothing after the age those years ended.
    c.expect(await of({ ageA: 62, retireAgeA: 62, incomeA: 74600 }, { pay: 74600, to: 55 })).toStrictEqual(best);
    const on = await of({ ageA: 55, retireAgeA: 60, incomeA: 40000 }, { pay: 90000, to: 50 }); // the years from 50 to 55 count at today's pay
    c.expect(on.after).toBe(true);
  });
  it("reads Quebec's share, and each partner's own streams to their end", async () => {
    const { w, cppEstimate, cppParts, earlyGains } = await load();
    const qc = cppEstimate(await w.setState({ ...HH, retireAgeA: 50, province: 'qc' }), 'A');
    c.expect(qc.early).toStrictEqual(earlyGains(cppParts(years(22, 50, 1), { age: 45, year: 2026, quebec: true })));
    const stream = (endAge, owner) => [{ name: '', amount: 74600, startAge: 50, endAge, owner, kind: 'wages', flat: false }];
    const couple = async (incomeSources, p) => cppEstimate(await w.setState({ ...HH, singlePerson: false, retireAgeA: 50, ageB: 45, retireAgeB: 50, incomeB: 74600, incomeSources }), p);
    const none = await couple([], 'B');
    c.expect(await couple(stream(56, 'B'), 'A')).toStrictEqual(await couple([], 'A'));
    const p = cppParts(years(22, 57, 1), { age: 45, year: 2026 }); // to 56 and that whole year
    c.expect((await couple(stream(56, 'B'), 'B')).monthly).toBe(Math.round((p.base + p.first + p.second) / 25) * 25);
    c.expect((await couple(stream(56, 'B'), 'B')).monthly > none.monthly).toBe(true);
  });
  it('is not offered without pay, over the exemption, or once the pension has started', async () => {
    const { w, cppEstimate } = await load();
    const of = async (patch, best) => cppEstimate(await w.setState({ ...HH, ...patch }), 'A', best);
    c.expect(await of({ incomeA: 0 })).toBe(null);
    c.expect(await of({ incomeA: 3500 })).toBe(null);
    c.expect(await of({ ageA: 62, retireAgeA: 62 })).toBe(null);
    c.expect(await of({ ageA: 62, retireAgeA: 64, cppStartAgeA: 61 })).toBe(null);
    c.expect((await of({ ageA: 62, retireAgeA: 64, cppStartAgeA: 62 })) !== null).toBe(true);
    c.expect(await of({ ageA: 55 }, { pay: 80000, to: 56 })).toBe(null);
    // 67 with the start age not answered: the 65 in the plan is a placeholder.
    const s = { ...(await w.setState({ ...HH, ageA: 67, retireAgeA: 68 })) };
    c.expect(cppEstimate(s, 'A')).toBe(null);
    c.expect(cppEstimate({ ...s, setupRecord: { open: ['cppStartAgeA'], typical: [], skipped: [] } }, 'A') !== null).toBe(true);
  });
});

describe('in the plan', () => {
  it('raises a start before 65, a part year between its neighbours, and nothing else', async () => {
    const { w } = await load();
    const { cppYearly, cppStartFactor, qppStartFactor } = await w.load('canada/core/income/cpp-oas.js');
    const early = [1.1, 1.08, 1.06, 1.04, 1.02],
      at = (start, patch = {}) => cppYearly({ province: 'on', cppMonthlyA: 1000, cppBenefitBasisA: 'at65', cppStartAgeA: start, cppEarlyA: early, ...patch }, 'A', 2026);
    near(at(60), 1100 * 12 * 0.64, 1e-9, 'at 60');
    near(at(62.5), 1050 * 12 * cppStartFactor(62.5), 1e-9, 'at 62.5');
    near(at(64.5), 1010 * 12 * cppStartFactor(64.5), 1e-9, 'at 64.5');
    for (const start of [65, 70]) c.expect(at(start)).toBe(at(start, { cppEarlyA: null }));
    c.expect(at(60, { cppEarlyA: null })).toBe(12000 * cppStartFactor(60));
    c.expect(at(60, { cppBenefitBasisA: 'atClaim' })).toBe(12000);
    near(at(60, { province: 'qc' }), 1100 * 12 * qppStartFactor(60, 1100 / 1441.25), 1e-9, 'Quebec');
  });
  it("is in the survivor's pension, and goes when an amount is typed", async () => {
    const { w } = await load();
    const { survivorCppYearly } = await w.load('canada/core/income/cpp-oas.js'),
      { FIELDS } = await w.load('canada/core/inputs/fields.js');
    const s = await w.setState({ ...HH, singlePerson: false, cppMonthlyA: 1000, cppBenefitBasisA: 'at65', cppStartAgeA: 60, cppEarlyA: [1.1, 1.08, 1.06, 1.04, 1.02], cppMonthlyB: 0, cppBenefitBasisB: 'at65', cppStartAgeB: 65 });
    near(survivorCppYearly(s, 'B', 70, 2026), 1100 * 0.6 * 12, 0.001, '60% of 1,100');
    for (const p of ['A', 'B']) {
      const v = { ...s, cppEarlyA: [1.1], cppEarlyB: [1.1] };
      FIELDS.find((f) => f.key === 'cppMonthly' + p).onInput(v);
      c.expect([v.cppEarlyA, v.cppEarlyB]).toStrictEqual(p === 'A' ? [null, [1.1]] : [[1.1], null]);
    }
  });
  it('reaches the projection and can move the best start age', async () => {
    const { w } = await load();
    const { stateContextFor } = await w.load('shared/ui/results/state-context.js'),
      { claimSearchSteps } = await w.load('canada/core/optimizer/claim-search.js');
    const drain = (g) => {
      let x = g.next();
      while (!x.done) x = g.next();
      return x.value;
    };
    const base = { ...HH, ageA: 60, retireAgeA: 60, lifeExpectancyA: 82, incomeA: 0, spending: 30000, taxable: 0, rrspA: 0, tfsaA: 900000, cppMonthlyA: 1000, cppBenefitBasisA: 'at65', oasMonthlyA: 740, oasStartAgeA: 65, oasBenefitBasisA: 'at65', bondReturn: 0, returnRate: 0, inflation: 0 };
    const best = async (patch) => drain(claimSearchSteps(await w.setState({ ...base, ...patch }), stateContextFor())).best.ages.cppStartAgeA;
    const flat = await best({ cppStartAgeA: 65 }),
      raised = await best({ cppStartAgeA: 65, cppEarlyA: [1.1196, 1.0935, 1.0685, 1.0446, 1.0218] });
    c.expect([flat, raised]).toStrictEqual([70, 60]);
    // 1,000 x 1.1196 x 0.64 x 12 a year from 60.
    await w.setState({ ...base, cppStartAgeA: 60, cppEarlyA: [1.1196, 1.0935, 1.0685, 1.0446, 1.0218] });
    const { simulateWith } = await w.load('shared/core/projection/runs.js');
    near(simulateWith(await w.ctx()).rows[1].ss, 8598.53, 0.01, 'the second year');
  });
  it('leaves a saved plan as it was: rows, random paths, and the match of an applied draw plan', async () => {
    const { w } = await load();
    const s = await w.setState({ ...HH });
    const { cppEarlyA, cppEarlyB, cppWorkAgeA, cppWorkAgeB, ...old } = s;
    const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js'),
      { drawPlanFingerprint } = await w.load('canada/core/withdrawals/draw-plan.js'),
      { variantContext } = await w.load('canada/core/projection/store-context.js'),
      { simulateWith } = await w.load('shared/core/projection/runs.js');
    c.expect(monteCarloSeed(2026, 100, s)).toBe(monteCarloSeed(2026, 100, old));
    c.expect(drawPlanFingerprint(s, 'legacy')).toBe(drawPlanFingerprint(old, 'legacy'));
    c.expect(drawPlanFingerprint({ ...s, cppEarlyA: [1.1, 1.08, 1.06, 1.04, 1.02] }, 'legacy') !== drawPlanFingerprint(old, 'legacy')).toBe(true);
    c.expect(JSON.stringify(simulateWith(variantContext(s, s)).rows)).toBe(JSON.stringify(simulateWith(variantContext(old, old)).rows));
  });
  it('keeps five good factors and drops anything else', async () => {
    const { w } = await load();
    for (const [v, want] of [[[1.1, 1.08, 1.06, 1.04, 1.02], [1.1, 1.08, 1.06, 1.04, 1.02]], [[1.1], null], [[1.1, 1, 1, 1, 9], null], ['x', null], [undefined, null], [[1, 1, 1, 1, NaN], null]])
      c.expect((await w.setState({ ...HH, cppEarlyA: v })).cppEarlyA).toStrictEqual(want);
    c.expect([(await w.setState({ ...HH, cppWorkAgeA: 'x' })).cppWorkAgeA, (await w.setState({ ...HH, cppWorkAgeA: 90 })).cppWorkAgeA]).toStrictEqual([22, 65]);
  });
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(83);
});
