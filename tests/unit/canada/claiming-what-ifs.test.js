// Canada's CPP and OAS start-age search and the two what-ifs (V155): the benefit cut and the federal rate change, by hand, and what the search promises.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const HH = {
  singlePerson: true, ageA: 60, retireAgeA: 60, lifeExpectancyA: 90, incomeA: 0, incomeB: 0, incomeGrowth: 0, spending: 40000, spendingChanges: [], tenure: 'rent', rent: 0, rentGrowth: 0,
  rrspA: 600000, tfsaA: 300000, taxable: 300000, basisRatio: 100, cash: 0, cashReserve: 0, fhsa: 0, bondYears: 0, province: 'ab',
  returnRate: 4, bondReturn: 0, hysaRate: 0, dividendYield: 0, inflation: 0, medicalInflation: 0, healthcare: 0, healthPremiumA: 0, ltcEnabled: false,
  cppMonthlyA: 1000, cppMonthlyB: 1000, oasMonthlyA: 700, oasMonthlyB: 700, cppStartAgeA: 65, oasStartAgeA: 65, cppBenefitBasisA: 'at65', oasBenefitBasisA: 'at65', cppBenefitBasisB: 'at65', oasBenefitBasisB: 'at65',
  pensionYearlyA: 0, pensionYearlyB: 0, meltdownEnabled: false, survivorEnabled: false, guardrailsEnabled: false, smoothWithdrawals: false, incomeSources: [], loans: [], children: [],
};
const drain = (g) => {
  let x = g.next();
  while (!x.done) x = g.next();
  return x.value;
};
async function claimWorld(patch = {}) {
  const w = await world();
  const s = await w.setState({ ...HH, ...patch });
  const { stateContextFor } = await w.load('shared/ui/results/state-context.js');
  return { w, s, contextFor: stateContextFor(), ...(await w.load('canada/core/optimizer/claim-search.js')), ...(await w.load('canada/core/optimizer/plan-search.js')) };
}

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(65);
});

it('the benefit cut takes its share of CPP and OAS from January of its year', async () => {
  const w = await world();
  await w.setState({ ...HH, benefitCutPct: 25, benefitCutYear: 2033 });
  const ctx = await w.ctx();
  const { cppAndOasIncome } = await w.load('canada/core/income/cpp-oas.js');
  const of = (year) => cppAndOasIncome(ctx, { age: 60 + year, ageB: 60, singlePerson: true, factor: 1, isSurvivorPeriod: false, deceasedIsA: false, year });
  // 2026 + 6 = 2032: 1,000 and 700 a month in full; 2033: three quarters.
  c.expect([of(6).cppA, of(6).oasGrossA]).toStrictEqual([12000, 8400]);
  c.expect([of(7).cppA, of(7).oasGrossA]).toStrictEqual([9000, 6300]);
  const e = await engine(w);
  const cut = e.simulateRaw().rows;
  await w.setState({ ...HH });
  const full = (await engine(w)).simulateRaw().rows;
  c.expect(cut[6].total).toBe(full[6].total);
  c.expect(cut[7].ss).toBe(15300);
  c.expect(cut[7].total < full[7].total).toBe(true);
});

it('the federal rate change scales the brackets and the credits, from its year', async () => {
  const w = await world();
  await w.setState({ ...HH, fedRateChangePct: 20, fedRateChangeYear: 2030 });
  const { federalTaxCA } = await w.load('canada/core/tax/tax.js');
  const ctx = await w.ctx();
  // 40,000 less the 16,452 basic amount, at 14%: 3,296.72. A fifth more: 3,956.064.
  c.expect(Math.round(federalTaxCA(ctx, 40000, 3) * 1000)).toBe(3296720);
  c.expect(Math.round(federalTaxCA(ctx, 40000, 4) * 1000)).toBe(3956064);
  await w.setState({ ...HH, fedRateChangePct: -50, fedRateChangeYear: 2026 });
  c.expect(Math.round(federalTaxCA(await w.ctx(), 40000, 0) * 1000)).toBe(1648360);
});

it('the what-if inputs are held to their ranges and leave the Monte Carlo paths alone', async () => {
  const w = await world();
  const s = await w.setState({ ...HH });
  c.expect([s.benefitCutPct, s.benefitCutYear, s.fedRateChangePct, s.fedRateChangeYear]).toStrictEqual([0, 2035, 0, 2030]);
  const odd = await w.setState({ ...HH, benefitCutPct: 140, benefitCutYear: 2031.2, fedRateChangePct: 90, fedRateChangeYear: 'x' });
  c.expect([odd.benefitCutPct, odd.benefitCutYear, odd.fedRateChangePct, odd.fedRateChangeYear]).toStrictEqual([100, 2032, 50, 2030]);
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  c.expect(monteCarloSeed(2026, 500, { ...s, benefitCutPct: 20, fedRateChangePct: 5 })).toBe(monteCarloSeed(2026, 500, s));
});

it('a new plan enters the amounts at 65; a stored plan without the choice keeps them as typed', async () => {
  const w = await world();
  const { normalizeState } = await w.load('canada/core/inputs/normalize-state.js');
  const keys = ['cppBenefitBasisA', 'cppBenefitBasisB', 'oasBenefitBasisA', 'oasBenefitBasisB'];
  c.expect(keys.map((k) => normalizeState(null)[k])).toStrictEqual(['at65', 'at65', 'at65', 'at65']);
  c.expect(keys.map((k) => normalizeState({ spending: 1 })[k])).toStrictEqual(['atClaim', 'atClaim', 'atClaim', 'atClaim']);
  c.expect(normalizeState({ cppBenefitBasisA: 'at65' }).cppBenefitBasisA).toBe('at65');
});

it('which ages can be compared', async () => {
  const S = await claimWorld();
  const status = (patch) => S.claimStatus(S.claimAxes({ ...S.s, ...patch }));
  c.expect(status({})).toBe('ok');
  c.expect(status({ cppMonthlyA: 0, oasMonthlyA: 0 })).toBe('none');
  c.expect(status({ cppBenefitBasisA: 'atClaim', oasBenefitBasisA: 'atClaim' })).toBe('atClaim');
  c.expect(status({ ageA: 68 })).toBe('none'); // both started at 65
  c.expect(status({ ageA: 70, cppStartAgeA: 70, oasStartAgeA: 70 })).toBe('nothing');
  const [a] = S.claimAxes({ ...S.s, ageA: 67, cppStartAgeA: 62, oasStartAgeA: 67 });
  c.expect([a.cpp.fixed, a.oas.ages]).toStrictEqual(['collecting', [67, 68, 69, 70]]);
});

it('a single person: the best of all 66 pairs, tried one by one', async () => {
  const S = await claimWorld();
  const r = drain(S.claimSearchSteps(S.s, S.contextFor));
  c.expect(r.grids[0].cells.length).toBe(66);
  let best = S.measureInputs(S.contextFor, S.s);
  const now = best;
  for (let cpp = 60; cpp <= 70; cpp++)
    for (let oas = 65; oas <= 70; oas++) {
      const m = S.measureInputs(S.contextFor, { ...S.s, cppStartAgeA: cpp, oasStartAgeA: oas });
      if (S.planBeats(m, best)) best = m;
    }
  c.expect(Math.abs(r.best.m.value - best.value) <= 1).toBe(true);
  c.expect(r.best.m.value > now.value).toBe(true);
  c.expect(r.now.value).toBe(now.value);
  c.expect(r.longevity.map((e) => e.endAge)).toStrictEqual([80, 85, 90, 95]);
  // A short life favors the early start, a long one the late start.
  c.expect(r.longevity[0].ages.cppStartAgeA <= r.longevity[3].ages.cppStartAgeA).toBe(true);
});

it('no age is offered when none does better, and a fixed pension stays put', async () => {
  const S = await claimWorld({ oasBenefitBasisA: 'atClaim' });
  const r = drain(S.claimSearchSteps(S.s, S.contextFor));
  c.expect(Object.keys(r.best.ages)).toStrictEqual(['cppStartAgeA']);
  c.expect(r.grids[0].cells.length).toBe(11);
  const again = drain(S.claimSearchSteps({ ...S.s, ...r.best.ages }, S.contextFor));
  c.expect(again.best.isCurrent).toBe(true);
  c.expect(again.gain).toBe(0);
});

it('a couple: neither partner can do better alone', async () => {
  const S = await claimWorld({ singlePerson: false, ageB: 62, retireAgeB: 62, lifeExpectancyB: 88, rrspB: 100000, tfsaB: 0, cppMonthlyB: 600, spending: 60000 });
  const r = drain(S.claimSearchSteps(S.s, S.contextFor));
  c.expect(r.longevity).toBe(null);
  c.expect(r.grids.map((g) => g.p)).toStrictEqual(['A', 'B']);
  c.expect(r.grids.flatMap((g) => g.cells).some((x) => S.planBeats(x.m, r.best.m))).toBe(false);
  c.expect(S.planBeats(r.now, r.best.m)).toBe(false);
});

it("a deceased partner's CPP counts at its amount at 65, so delaying it gains nothing", async () => {
  const S = await claimWorld({ singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyB: 90, rrspB: 0, tfsaB: 0, cppMonthlyB: 300, spending: 60000, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 66 });
  const { cppAndOasIncome } = await S.w.load('canada/core/income/cpp-oas.js');
  // Partner A never reaches a start at 70. The survivor, 67, has 300 of their own and 600 - 120 from A's 1,000 at 65: 780 a month.
  for (const cppStartAgeA of [60, 65, 70]) {
    await S.w.setState({ ...S.s, cppStartAgeA });
    c.expect(cppAndOasIncome(await S.w.ctx(), { age: 67, ageB: 67, singlePerson: false, factor: 1, isSurvivorPeriod: true, deceasedIsA: true, year: 7 }).cppB).toBe(9360);
  }
  // Survivor 58, not yet started: the flat 238.17 and 375 a month from the death, whether or not the deceased had started.
  const at62 = async (patch) => {
    await S.w.setState({ ...S.s, survivorDeathAge: 61, ...patch });
    return Math.round(cppAndOasIncome(await S.w.ctx(), { age: 62, ageB: 58, singlePerson: false, factor: 1, isSurvivorPeriod: true, deceasedIsA: true, year: 2 }).cppB * 100);
  };
  c.expect([await at62({ cppStartAgeA: 65 }), await at62({ cppStartAgeA: 60 })]).toStrictEqual([735804, 735804]);
  await S.w.setState(S.s);
  const r = drain(S.claimSearchSteps(S.s, S.contextFor));
  c.expect(r.best.ages.cppStartAgeA < 66 || r.best.isCurrent).toBe(true);
});

it('a rate cut never raises the tax on a large gain (the minimum tax), and leaves a V154 plan current', async () => {
  const w = await world();
  const { personTaxCA } = await w.load('canada/core/tax/tax.js');
  const taxAt = async (fedRateChangePct) => {
    await w.setState({ ...HH, province: 'on', fedRateChangePct, fedRateChangeYear: 2026 });
    return personTaxCA(await w.ctx(), 50000, 1000000, 0, 0, 50);
  };
  const t = [await taxAt(-50), await taxAt(-20), await taxAt(0), await taxAt(20)];
  c.expect(t[0] < t[1] && t[1] < t[2] && t[2] < t[3]).toBe(true);
  const { drawPlanFingerprint } = await w.load('canada/core/withdrawals/draw-plan.js');
  const s = await w.setState({ ...HH });
  const { benefitCutPct, benefitCutYear, fedRateChangePct, fedRateChangeYear, ...old } = s;
  c.expect(drawPlanFingerprint(s)).toBe(drawPlanFingerprint(old));
  c.expect(drawPlanFingerprint({ ...s, benefitCutPct: 10 }) === drawPlanFingerprint(old)).toBe(false);
});

// Both CPP ages against each other (V206). In these two couples each partner at their best given the other is not the couple's best: a cell of
// the first grid ranks higher, so the search goes again; in the Quebec one Partner B's OAS age moves with it, so the grid is drawn again too.
const COUPLES = {
  Ontario: [{ singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 95, cppMonthlyA: 800, cppMonthlyB: 200, spending: 50000, rrspA: 300000, rrspB: 0, taxable: 0, province: 'on', returnRate: 5 }, 11],
  Quebec: [{ singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyA: 90, lifeExpectancyB: 90, cppMonthlyA: 800, cppMonthlyB: 600, spending: 60000, rrspA: 600000, rrspB: 0, taxable: 300000, province: 'qc', returnRate: 4 }, 13],
};
for (const [name, [patch, side]] of Object.entries(COUPLES))
  it(`both CPP ages, ${name}: no cell beats the best, and a cell is the plain plan`, async () => {
    const { s, contextFor, claimSearchSteps, measureInputs, planBeats } = await claimWorld(patch);
    const r = drain(claimSearchSteps(s, contextFor)),
      { oasA, oasB, cells } = r.pair;
    c.expect(cells.length).toBe(side * side);
    c.expect([oasA, oasB]).toStrictEqual([r.best.ages.oasStartAgeA, r.best.ages.oasStartAgeB]);
    c.expect(cells.filter((x) => planBeats(x.m, r.best.m, r.now.spend)).length).toBe(0);
    c.expect(r.grids.flatMap((g) => g.cells).filter((x) => planBeats(x.m, r.best.m, r.now.spend)).length).toBe(0);
    c.expect(cells.find((x) => x.a === r.best.ages.cppStartAgeA && x.b === r.best.ages.cppStartAgeB).m.value).toBe(r.best.m.value);
    for (const [a, b] of [[60, 60], [60, 59 + side], [59 + side, 60], [62, 67]])
      c.expect(cells.find((x) => x.a === a && x.b === b).m.value).toBe(measureInputs(contextFor, { ...s, cppStartAgeA: a, cppStartAgeB: b, oasStartAgeA: oasA, oasStartAgeB: oasB }).value);
  });
it('both CPP ages: only with both open, from the ages now', async () => {
  const of = async (patch) => {
    const { s, contextFor, claimSearchSteps } = await claimWorld({ singlePerson: false, ageB: 60, retireAgeB: 60, lifeExpectancyA: 85, lifeExpectancyB: 85, ...patch });
    return drain(claimSearchSteps(s, contextFor)).pair;
  };
  c.expect(await of({ singlePerson: true })).toBe(null);
  c.expect(await of({ cppBenefitBasisB: 'atClaim' })).toBe(null);
  c.expect(await of({ cppMonthlyA: 0 })).toBe(null);
  c.expect(await of({ ageB: 66, retireAgeB: 66, cppStartAgeB: 65 })).toBe(null);
  const late = await of({ ageA: 68, retireAgeA: 68, cppStartAgeA: 68, ageB: 67, retireAgeB: 67, cppStartAgeB: 67, oasBenefitBasisA: 'atClaim' });
  c.expect([late.cells.length, late.cells[0].a, late.cells[0].b, late.oasA]).toStrictEqual([12, 68, 67, null]);
});
