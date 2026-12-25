// SS claiming optimizer PR 3: the claiming-age search (src/us/core/optimizer/claim-search.js, and the axes, variant and stream
// key in src/us/core/income/social-security.js). The tax year is 2026 and every figure is invented. The hand-computed cases use
// ZERO_TAX: one cash balance at 0%, no home, no wages, no Medicare charge, inflation 0, Texas, and yearly Social Security of at
// most 37,200, so provisional income stays under $25,000 and no tax is due; each first checks that every distinct run pays the
// same tax and healthcare, so the after-tax end value orders as the sum of the yearly benefit. The sums in the comments count
// one row a year from the current age to the life expectancy, both included; the own factor is in units of 1/3600 (62: 2520,
// 63: 2700, 66: 3360, 67: 3600, 68: 3888, 69: 4176, 70: 4464 for a full retirement age of 67), the survivor factor in units of
// 1/84000 (60: 60060, 61: 63480, 62: 66900, 63: 70320, 64: 73740, 65: 77160, 66: 80580, 67: 84000).
import { it, afterAll, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 1066;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// One cash balance, everything else zeroed (the defaults own a home with a mortgage, charge Medicare from 65 and carry wages
// and three retirement balances); the reserve holds all the cash, so nothing is swept into taxable.
const ZERO_TAX = {
  singlePerson: true, ageA: 62, retireAgeA: 62, lifeExpectancyA: 90, incomeA: 0, tenure: 'rent', rent: 0, homeValue: 0,
  mortgage: 0, mortgagePrincipal: 0, maintenance: 0, cash: 400000, cashReserve: 1000000, taxable: 0, tradIraA: 0, trad401kA: 0,
  rothIraA: 0, roth401kA: 0, returnRate: 0, hysaRate: 0, bondReturn: 0, bondYears: 0, dividendYield: 0, inflation: 0,
  spending: 10000, healthcare: 0, medicareYearly: 0, acaEnabled: false, cliffGuardEnabled: false, rothConvEnabled: false,
  stateTax: 'tx', ssMonthlyA: 2000, ssStartAgeA: 62, ssBenefitBasisA: 'pia',
};
// A widowed person of 60 (born 1966: full retirement age and survivor full retirement age both 67).
const WIDOWED = { ...ZERO_TAX, ageA: 60, retireAgeA: 60, ssMonthlyA: 2500, ssStartAgeA: 70, ssWidowed: true, ssSurvivorMonthlyFra: 2000, ssSurvivorStartAge: null };
// PR 2's couple (both 62, born 1964, 2,000 a month each at full retirement age), the cliff plan off.
const COUPLE = {
  singlePerson: false, filingStatus: 'mfj', marryLater: false, ageA: 62, ageB: 62, retireAgeA: 62, retireAgeB: 62,
  lifeExpectancyA: 90, lifeExpectancyB: 90, incomeA: 0, incomeB: 0, spending: 60000, taxable: 400000,
  tradIraA: 0, tradIraB: 0, trad401kA: 300000, trad401kB: 300000, rothIraA: 50000, rothIraB: 50000, roth401kA: 0, roth401kB: 0,
  cash: 30000, inflation: 0, dividendYield: 0, survivorEnabled: true, survivorPartner: 'A', survivorDeathAge: 75, survivorSpendingPct: 70,
  ltcEnabled: false, healthcare: 0, ssMonthlyA: 2000, ssMonthlyB: 2000, ssStartAgeA: 62, ssStartAgeB: 62, ssLateStartEnabled: false,
  ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia', stateTax: 'tx', acaEnabled: false, cliffGuardEnabled: false,
};
const SPELL = { kind: 'inflation', order: 'standard', spell: { age: 67, years: 2, inflation: 25, bondReturn: 0, stockReturn: null } };

// A world with `patch` as the state (and the kept plan refreshed when the cliff plan is on), its factories and helpers.
async function setup(patch) {
  const w = await world();
  await w.setState(patch);
  const store = await w.load('shared/core/store.js');
  if (store.state.cliffGuardEnabled) (await w.load('us/core/cliff-plan/planning.js')).refreshCliffPlan();
  const state = store.state;
  const contextFor = (await w.load('shared/ui/results/state-context.js')).stateContextFor();
  const { ownPlanContextFor } = await w.load('us/core/projection/store-context.js');
  const planContextFor = (p, r) => ownPlanContextFor(p)(r);
  const cs = await w.load('us/core/optimizer/claim-search.js');
  const ss = await w.load('us/core/income/social-security.js');
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const { pricingContextFor } = await w.load('shared/core/projection/run-source.js');
  const { US_OBJECTIVES } = await w.load('us/core/optimizer/objectives.js');
  const { rowCost } = await w.load('us/core/projection/row-cost.js');
  const ctx = contextFor(state);
  const axes = ss.ssClaimAxes(ctx);
  const measured = (runCtx) => {
    const sim = simulateWith(runCtx);
    return { sim, value: US_OBJECTIVES.endValue.value(pricingContextFor(runCtx), sim), depletedAge: sim.depletedAge || null };
  };
  // A choice run directly, as the search runs it: the variant (or the state), guardrails off, any extra keys.
  const variant = (cell, extra = {}) => ({ ...(cell ? ss.ssClaimVariant(state, axes, cell) : state), guardrailsEnabled: false, ...extra });
  const direct = (cell, extra) => measured(contextFor(variant(cell, extra)));
  const run = () => {
    const yields = [];
    const gen = cs.claimSearchSteps(ctx, contextFor, planContextFor);
    for (;;) {
      const r = gen.next();
      if (r.done) return { res: r.value, yields };
      yields.push(r.value);
    }
  };
  return { w, store, state, ctx, contextFor, planContextFor, ownPlanContextFor, cs, ss, axes, measured, variant, direct, run, rowCost };
}
const cellOf = (res, survivor, a, b = null) => res.cells.findIndex((x) => x.survivor === survivor && x.a === a && x.b === b);
const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

// ---- Task 1: axes, status, variant, stream key, ranking ----

it('the own axis of a single person', async () => {
  const axesOf = async (patch) => {
    const s = await setup({ ...ZERO_TAX, ...patch });
    return s.ss.ssClaimAxes(s.ctx).a;
  };
  c.expect(await axesOf({ ageA: 60, retireAgeA: 60 })).toStrictEqual({ ages: range(62, 70), fixed: null, current: 62 });
  c.expect(await axesOf({ ageA: 66, retireAgeA: 66 })).toStrictEqual({ ages: range(66, 70), fixed: null, current: 66 });
  c.expect(await axesOf({ ageA: 66, retireAgeA: 66, ssStartAgeA: 64, ssCollectingA: true })).toStrictEqual({ ages: [], fixed: 'collecting', current: 64 });
  c.expect(await axesOf({ ageA: 66, retireAgeA: 66, ssStartAgeA: 68, ssCollectingA: true })).toStrictEqual({ ages: range(66, 70), fixed: null, current: 68 });
  c.expect((await axesOf({ ageA: 72, retireAgeA: 72 })).fixed).toBe('past');
  c.expect((await axesOf({ ageA: 72, retireAgeA: 72, ssBenefitBasisA: 'atClaim' })).fixed).toBe('past');
  c.expect((await axesOf({ ssBenefitBasisA: 'atClaim' })).fixed).toBe('atClaim');
  c.expect((await axesOf({ ssMonthlyA: 0 })).fixed).toBe('none');
  c.expect(await axesOf({ ageA: 64, retireAgeA: 64, ssLateStartEnabled: true, ssStartAgeA: 72 })).toStrictEqual({ ages: range(64, 70), fixed: null, current: 72 });
});

it('the axes of a widowed person and a couple', async () => {
  let s = await setup({ ...WIDOWED, ageA: 59, retireAgeA: 59 });
  c.expect(s.axes.kind).toBe('widowed');
  c.expect(s.axes.survivor).toStrictEqual({ ages: range(60, 67), fixed: null, current: 67 });
  c.expect(s.axes.a).toStrictEqual({ ages: range(62, 70), fixed: null, current: 70 });
  c.expect(s.axes.b).toBe(null);
  // Born 1958: survivor full retirement age 66 and 4 months, rounded up to 67, already past at 68.
  s = await setup({ ...WIDOWED, ageA: 68, retireAgeA: 68 });
  c.expect(s.axes.survivor.fixed).toBe('past');
  c.expect(s.axes.a.ages).toStrictEqual(range(68, 70));
  s = await setup({ ...WIDOWED, ageA: 63, retireAgeA: 63, ssSurvivorStartAge: 60, ssSurvivorCollecting: true });
  c.expect(s.axes.survivor).toStrictEqual({ ages: [], fixed: 'collecting', current: 60 });
  s = await setup({ ...WIDOWED, ssSurvivorMonthlyFra: 0 });
  c.expect(s.axes.kind).toBe('single');
  c.expect(s.axes.survivor).toBe(null);
  s = await setup(COUPLE);
  c.expect(s.axes.kind).toBe('couple');
  c.expect(s.axes.a.ages).toStrictEqual(range(62, 70));
  c.expect(s.axes.b.ages).toStrictEqual(range(62, 70));
  s = await setup({ ...COUPLE, ssBenefitBasisB: 'atClaim' });
  c.expect(s.axes.b.fixed).toBe('atClaim');
  c.expect(s.axes.a.fixed).toBe(null);
});

it('the status (spec 7.4)', async () => {
  const statusOf = async (patch) => {
    const s = await setup(patch);
    return s.cs.claimStatus(s.axes);
  };
  c.expect(await statusOf({ ...ZERO_TAX, ssMonthlyA: 0 })).toBe('none');
  c.expect(await statusOf({ ...ZERO_TAX, ssCollectingA: true })).toBe('collecting');
  c.expect(await statusOf({ ...ZERO_TAX, ssBenefitBasisA: 'atClaim' })).toBe('atClaim');
  c.expect(await statusOf({ ...ZERO_TAX, ageA: 72, retireAgeA: 72 })).toBe('nothing');
  c.expect(await statusOf({ ...ZERO_TAX, ageA: 72, retireAgeA: 72, ssBenefitBasisA: 'atClaim' })).toBe('nothing');
  c.expect(await statusOf({ ...ZERO_TAX, ageA: 70, retireAgeA: 70, ssStartAgeA: 70 })).toBe('nothing');
  c.expect(await statusOf({ ...ZERO_TAX, ageA: 70, retireAgeA: 70, ssLateStartEnabled: true, ssStartAgeA: 72 })).toBe('ok');
  c.expect(await statusOf({ ...ZERO_TAX })).toBe('ok');
  c.expect(await statusOf({ ...WIDOWED, ssBenefitBasisA: 'atClaim' })).toBe('ok');
  c.expect(await statusOf({ ...WIDOWED, ageA: 63, retireAgeA: 63, ssBenefitBasisA: 'atClaim', ssSurvivorStartAge: 60, ssSurvivorCollecting: true })).toBe('atClaim');
  c.expect(await statusOf({ ...WIDOWED, ageA: 63, retireAgeA: 63, ssStartAgeA: 62, ssCollectingA: true, ssSurvivorStartAge: 60, ssSurvivorCollecting: true })).toBe('collecting');
  // A spouse with no own benefit files for the spousal excess (SS PR 5): B's age is a choice, unless A's amount is not a PIA.
  c.expect(await statusOf({ ...COUPLE, ssCollectingA: true, ssMonthlyB: 0 })).toBe('ok');
  c.expect(await statusOf({ ...COUPLE, ssCollectingA: true, ssMonthlyB: 0, ssBenefitBasisA: 'atClaim' })).toBe('collecting');
  c.expect(await statusOf({ ...COUPLE, ssCollectingA: true, ssBenefitBasisB: 'atClaim' })).toBe('atClaim');
  // A one-cell grid that is the current choice, beside an own benefit in atClaim: 'atClaim' (entering it would give a choice).
  c.expect(await statusOf({ ...COUPLE, ageA: 70, retireAgeA: 70, ssStartAgeA: 70, ssBenefitBasisB: 'atClaim' })).toBe('atClaim');
});

it('the variant writes only the varied keys', async () => {
  let s = await setup(WIDOWED);
  const before = structuredClone(s.state);
  c.expect(s.ss.ssClaimVariant(s.state, s.axes, { survivor: 60, a: 70, b: null })).toStrictEqual({ ...s.state, ssSurvivorStartAge: 60, ssStartAgeA: 70 });
  c.expect(s.state).toStrictEqual(before);
  s = await setup({ ...WIDOWED, ssBenefitBasisA: 'atClaim' });
  c.expect(s.ss.ssClaimVariant(s.state, s.axes, { survivor: 60, a: 64, b: null })).toStrictEqual({ ...s.state, ssSurvivorStartAge: 60 });
});

it('the stream key', async () => {
  // Own 2,500 at 62 is 21,000; the survivor benefit at 62 (19,114.28...) and 63 (20,091.42...) is never higher, at 64
  // (21,068.57...) it is.
  const s = await setup({ ...WIDOWED, ssStartAgeA: 62 });
  const key = (survivor) => s.ss.ssStreamKey(s.contextFor(s.ss.ssClaimVariant(s.state, s.axes, { survivor, a: 62, b: null })));
  c.expect(key(62) === key(63)).toBe(true);
  c.expect(key(62) === key(64)).toBe(false);
  // A start of 60 at 64, not collecting, claims now: the stream of a start at 64.
  const t = await setup({ ...ZERO_TAX, ageA: 64, retireAgeA: 64, ssStartAgeA: 60 });
  c.expect(t.ss.ssStreamKey(t.ctx) === t.ss.ssStreamKey(t.contextFor({ ...t.state, ssStartAgeA: 64 }))).toBe(true);
});

it('the ranking', async () => {
  const { cs } = await setup(ZERO_TAX);
  const m = (depletedAge, value) => ({ depletedAge, value, today: value });
  c.expect(cs.claimBetter(m(null, 0), m(90, 1e9))).toBe(true);
  c.expect(cs.claimBetter(m(90, 1e9), m(null, 0))).toBe(false);
  c.expect(cs.claimBetter(m(null, 100.5), m(null, 100))).toBe(false);
  c.expect(cs.claimBetter(m(null, 101.5), m(null, 100))).toBe(true);
  c.expect(cs.claimBetter(m(85, 0), m(84, 1e9))).toBe(true);
  c.expect(cs.claimBetter(m(84, 1e9), m(85, 0))).toBe(false);
  c.expect(cs.claimBetter(m(85, 1e9), m(85, 0))).toBe(false);
  c.expect(cs.claimPick([m(null, 100), m(null, 100.6), m(null, 100.9)])).toBe(0);
  c.expect(cs.claimPick([m(90, 5), m(null, 100), m(null, 105)])).toBe(2);
  c.expect(cs.CLAIM_END_AGES).toStrictEqual([80, 85, 90, 95]);
  c.expect(Object.isFrozen(cs.CLAIM_END_AGES)).toBe(true);
});

// ---- Task 2: the grid, the dedupe, the hand-computed winners ----

// Every distinct run pays the same tax and healthcare (so the end value orders as the benefit sum), and none runs out.
function checkZeroCost(s, res, { runsOut = false } = {}) {
  const costs = new Set();
  res.cells.forEach((cell, i) => {
    if (cell.sameAs !== null) return;
    const { sim } = s.direct(cell);
    costs.add(sim.rows.reduce((t, r) => t + s.rowCost(r), 0));
    if (!runsOut) c.expect(sim.depletedAge || null).toBe(null);
  });
  c.expect(costs.size).toBe(1);
}
// Every "same as" pair is one run: the two variants' rows are equal.
function checkSameAs(s, res) {
  res.cells.forEach((cell) => {
    if (cell.sameAs === null) return;
    c.expect(s.direct(cell).sim.rows).toStrictEqual(s.direct(res.cells[cell.sameAs]).sim.rows);
  });
}
// The search's measure of cell i is the direct run's.
function checkDirect(s, res, i) {
  const d = s.direct(res.cells[i]);
  c.expect(res.cells[i].measure.value).toBe(d.value);
  c.expect(res.cells[i].measure.depletedAge).toBe(d.depletedAge);
}

it('survivor first, own at 70 wins', async () => {
  // Survivor 60, own 70: 10 x 17,160 + 21 x 37,200 = 952,800. Next: survivor 61, own 70: 9 x 18,137.14 + 781,200 = 944,434.29;
  // own 62 then survivor 67: 5 x 21,000 + 24 x 24,000 = 681,000.
  const s = await setup(WIDOWED);
  const { res } = s.run();
  c.expect(res.status).toBe('ok');
  c.expect(res.cells.length).toBe(72);
  checkZeroCost(s, res);
  c.expect(res.gridBest).toBe(cellOf(res, 60, 70));
  c.expect(res.current.cell).toBe(cellOf(res, 67, 70));
  // Survivor 62 and 63 under own 62 never pay more than the own 21,000: one run.
  c.expect(res.cells[cellOf(res, 63, 62)].sameAs).toBe(cellOf(res, 62, 62));
  c.expect(res.cells.filter((x) => x.sameAs === null).length < 72).toBe(true);
  checkSameAs(s, res);
  for (const i of [cellOf(res, 60, 70), cellOf(res, 61, 70), cellOf(res, 67, 62)]) checkDirect(s, res, i);
});

it('own first, survivor later wins', async () => {
  // Own 62, survivor 67: 5 x 16,800 + 24 x 36,000 = 948,000. Next: survivor 67, own 63: 4 x 18,000 + 864,000 = 936,000;
  // survivor 66, own 62: 4 x 16,800 + 25 x 34,534.28 = 930,557; survivor 60, own 70: 10 x 25,740 + 21 x 29,760 = 882,360.
  const s = await setup({ ...WIDOWED, ssMonthlyA: 2000, ssSurvivorMonthlyFra: 3000 });
  const { res } = s.run();
  checkZeroCost(s, res);
  c.expect(res.gridBest).toBe(cellOf(res, 67, 62));
  checkSameAs(s, res);
  for (const i of [cellOf(res, 67, 62), cellOf(res, 67, 63), cellOf(res, 60, 70)]) checkDirect(s, res, i);
});

it('a single person: the winner by end age, and ties to the current choice', async () => {
  // At 80: 68 gives 13 x 25,920 = 336,960; 67 14 x 24,000 and 66 15 x 22,400 both 336,000; 70 11 x 29,760 = 327,360.
  let s = await setup({ ...ZERO_TAX, lifeExpectancyA: 80, ssStartAgeA: 67 });
  let { res } = s.run();
  checkZeroCost(s, res);
  c.expect(res.gridBest).toBe(cellOf(res, null, 68));
  c.expect(res.current.cell).toBe(cellOf(res, null, 67));
  const m66 = res.cells[cellOf(res, null, 66)].measure,
    m67 = res.cells[cellOf(res, null, 67)].measure;
  c.expect(s.cs.claimPick([m67, m66])).toBe(0);
  c.expect(s.cs.claimPick([m66, m67])).toBe(0);
  for (const a of [62, 68, 70]) checkDirect(s, res, cellOf(res, null, a));
  // At 90: 70 gives 21 x 29,760 = 624,960 over 69's 22 x 27,840 = 612,480.
  s = await setup(ZERO_TAX);
  ({ res } = s.run());
  checkZeroCost(s, res);
  c.expect(res.gridBest).toBe(cellOf(res, null, 70));
  c.expect(res.cells.every((x) => x.sameAs === null)).toBe(true);
});

it('the current choice: claims now, and outside the grid', async () => {
  let s = await setup({ ...ZERO_TAX, ageA: 64, retireAgeA: 64, ssStartAgeA: 60 });
  let { res } = s.run();
  c.expect(res.current.cell).toBe(cellOf(res, null, 64));
  c.expect(res.current.a).toBe(64);
  s = await setup({ ...ZERO_TAX, ageA: 64, retireAgeA: 64, ssLateStartEnabled: true, ssStartAgeA: 72 });
  ({ res } = s.run());
  c.expect(res.current.cell).toBe(-1);
  c.expect(res.current.a).toBe(72);
  c.expect(res.current.sameAs).toBe(null);
  // Seven cells and the current choice, at the plan's end age and at 80, 85 and 95 (90 is the plan's).
  c.expect(res.runs).toBe(32);
  const d = s.direct(null);
  c.expect(res.current.measure.value).toBe(d.value);
  // A widowed person's survivor start of 69: the stream of no cell, an extra run.
  s = await setup({ ...WIDOWED, ssSurvivorStartAge: 69 });
  ({ res } = s.run());
  c.expect(res.current.cell).toBe(-1);
});

it('a tie goes to the current choice through the search', async () => {
  // A widowed person of 62 (born 1964), life expectancy 66, own 2,500 at 62 (21,000 a year) and a survivor benefit of 1,500
  // (18,000 at 67 at most): no survivor start ever pays more under own 62, so every survivor start with own 62 is one stream,
  // and own 62 wins (5 x 21,000 = 105,000 against 63's 4 x 22,500 = 90,000). The current choice, survivor 63 with own 62, is a
  // duplicate of the canonical (62, 62): it wins the tie, and neither is among the three re-measured others.
  const s = await setup({ ...WIDOWED, ageA: 62, retireAgeA: 62, lifeExpectancyA: 66, ssStartAgeA: 62, ssSurvivorMonthlyFra: 1500, ssSurvivorStartAge: 63 });
  const { res } = s.run();
  checkZeroCost(s, res);
  const cur = cellOf(res, 63, 62),
    canon = cellOf(res, 62, 62);
  c.expect(res.current.cell).toBe(cur);
  c.expect(res.cells[cur].sameAs).toBe(canon);
  c.expect(res.gridBest).toBe(cur);
  c.expect(res.best.cell).toBe(cur);
  c.expect(res.best.isCurrent).toBe(true);
  c.expect(res.best.gain).toBe(0);
  c.expect(res.top.slice(1).some((t) => t.cell === cur || t.cell === canon)).toBe(false);
});

it('a run-out case', async () => {
  // Claims at 62-66 drain more than 300,000 by 90 (62: 29 x 13,200 = 382,800; 66: 4 x 30,000 + 25 x 7,600 = 310,000); 67
  // drains 294,000 (end 6,000); 70 drains 8 x 30,000 + 21 x 240 = 245,040 (end 54,960, the best).
  const s = await setup({ ...ZERO_TAX, cash: 300000, spending: 30000 });
  const { res } = s.run();
  checkZeroCost(s, res, { runsOut: true });
  c.expect(res.gridBest).toBe(cellOf(res, null, 70));
  for (const a of range(62, 66)) c.expect(res.cells[cellOf(res, null, a)].measure.depletedAge === null).toBe(false);
  for (const a of range(67, 70)) c.expect(res.cells[cellOf(res, null, a)].measure.depletedAge).toBe(null);
  c.expect(s.cs.claimBetter(res.cells[cellOf(res, null, 66)].measure, res.cells[cellOf(res, null, 62)].measure)).toBe(true);
});

// ---- Task 3: the re-measure, the longevity row, guardrails, scenarios, couples ----

it('the longevity row', async () => {
  // At 85: 70 gives 16 x 29,760 = 476,160 over 69's 17 x 27,840 = 473,280; at 95 26 x 29,760 over 27 x 27,840.
  let s = await setup(ZERO_TAX);
  let { res } = s.run();
  c.expect(res.longevity.map((e) => e.endAge)).toStrictEqual([80, 85, 90, 95]);
  c.expect(res.longevity.map((e) => res.cells[e.cell].a)).toStrictEqual([68, 70, 70, 70]);
  c.expect(res.longevity[2].cell).toBe(res.gridBest);
  // The grid (9 runs) and three more end ages (9 each): 90 reuses the grid.
  c.expect(res.runs).toBe(36);
  c.expect(res.longevity[0].sameAsCurrent).toBe(false);
  s = await setup(WIDOWED);
  ({ res } = s.run());
  c.expect(res.longevity.length).toBe(4);
  s = await setup(COUPLE);
  ({ res } = s.run());
  c.expect(res.longevity).toBe(null);
});

it('the re-measure with each choice’s own plan', async () => {
  // On ACA coverage until 65 with Roth conversions on: each choice's own plan sizes its conversions anew, so the re-measure
  // moves the top cells (asserted below).
  const ACA = {
    ...WIDOWED, acaEnabled: true, cliffGuardEnabled: true, rothConvEnabled: true, spending: 45000, taxable: 200000,
    trad401kA: 700000, cash: 30000, cashReserve: 30000, returnRate: 7, dividendYield: 1.5, healthcare: 18000, medicareYearly: 10000,
  };
  const s = await setup(ACA);
  const { res, yields } = s.run();
  c.expect(res.top[0].cell).toBe(res.current.cell);
  c.expect(res.top.length).toBe(4);
  c.expect(res.plannings).toBe(4);
  // The current choice plans as the state itself: the kept plan.
  const cur = s.measured(s.ownPlanContextFor(s.state)(s.variant(null)));
  c.expect(res.top[0].measure.value).toBe(cur.value);
  // The three others are the best three distinct non-current grid runs by the sort key, in the earlier-ages order.
  const key = (m) => [m.depletedAge === null ? 0 : 1, m.depletedAge === null ? 0 : -m.depletedAge, -m.value];
  const less = (x, y) => {
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
    return false;
  };
  const curCanon = res.cells[res.current.cell].sameAs ?? res.current.cell;
  const pool = res.cells.map((x, i) => i).filter((i) => res.cells[i].sameAs === null && i !== res.current.cell && i !== curCanon);
  const chosen = res.top.slice(1).map((t) => t.cell);
  for (const i of pool) if (!chosen.includes(i)) for (const j of chosen) c.expect(less(key(res.cells[i].measure), key(res.cells[j].measure))).toBe(false);
  const sum = (x) => (x.survivor ?? 0) + (x.a ?? 0);
  for (let i = 1; i < chosen.length; i++) c.expect(sum(res.cells[chosen[i - 1]]) <= sum(res.cells[chosen[i]])).toBe(true);
  for (const t of res.top.slice(1)) {
    const cell = res.cells[t.cell],
      d = s.measured(s.ownPlanContextFor(s.ss.ssClaimVariant(s.state, s.axes, cell))(s.variant(cell)));
    c.expect(t.measure.value).toBe(d.value);
    c.expect(t.measure.depletedAge).toBe(d.depletedAge);
  }
  c.expect(res.top.slice(1).some((t) => t.measure.value !== res.cells[t.cell].measure.value)).toBe(true);
  c.expect(res.best.gain).toBe(res.best.measure.today - res.top[0].measure.today);
  // The yields: one 'run' a projection, a 'plan-next' and a 'plan' around each own-plan context.
  c.expect(yields.filter((y) => y === 'run').length).toBe(res.runs);
  c.expect(yields.filter((y) => y === 'plan-next').length).toBe(4);
  c.expect(yields.filter((y) => y === 'plan').length).toBe(4);
  yields.forEach((y, i) => {
    if (y === 'plan-next') c.expect(yields[i + 1]).toBe('plan');
  });
  // The cliff plan off: the grid measures stand, nothing is planned.
  const off = await setup({ ...ACA, cliffGuardEnabled: false });
  const o = off.run();
  c.expect(o.res.plannings).toBe(0);
  c.expect(o.yields.includes('plan-next')).toBe(false);
  for (const t of o.res.top.slice(1)) c.expect(t.measure).toStrictEqual(o.res.cells[t.cell].measure);
});

it('guardrails off and a market scenario reach every run', async () => {
  // Invested balances growing at 7%, so the guardrails' prosperity rule fires (they never do on the all-cash fixture).
  const INVESTED = { ...WIDOWED, taxable: 600000, trad401kA: 300000, cash: 30000, cashReserve: 30000, returnRate: 7, spending: 45000 };
  const plainG = (await setup(INVESTED)).run().res;
  const g = await setup({ ...INVESTED, guardrailsEnabled: true });
  const guard = g.run().res;
  c.expect(guard.cells).toStrictEqual(plainG.cells);
  // The fixture is guardrail-sensitive: the same choice run with guardrails on ends elsewhere.
  const cell = guard.cells[cellOf(guard, 60, 70)];
  c.expect(g.measured(g.contextFor({ ...g.ss.ssClaimVariant(g.state, g.axes, cell) })).value === cell.measure.value).toBe(false);
  const plain = (await setup(WIDOWED)).run().res;
  const s = await setup({ ...WIDOWED, marketScenario: SPELL });
  const { res } = s.run();
  for (const i of [cellOf(res, 60, 70), cellOf(res, 67, 62)]) checkDirect(s, res, i);
  c.expect(res.cells.some((x, i) => x.measure.value !== plain.cells[i].measure.value)).toBe(true);
});

it('couples run, and their dedupe', async () => {
  let s = await setup(COUPLE);
  let { res } = s.run();
  c.expect(res.kind).toBe('couple');
  c.expect(res.cells.length).toBe(81);
  c.expect(res.current.cell).toBe(cellOf(res, null, 62, 62));
  c.expect(res.cells.every((x) => x.sameAs === null)).toBe(true);
  for (const i of [cellOf(res, null, 62, 62), cellOf(res, null, 70, 66), cellOf(res, null, 65, 70)]) checkDirect(s, res, i);
  // Both life expectancies 67, no death modeled: starts of 68-70 are never paid, so they share a key. Each partner has 7
  // distinct streams (62..67 and one for 68-70), so 49 of the 81 cells run and 32 are "same as".
  s = await setup({ ...COUPLE, lifeExpectancyA: 67, lifeExpectancyB: 67, survivorEnabled: false });
  ({ res } = s.run());
  c.expect(res.cells[cellOf(res, null, 69, 62)].sameAs).toBe(cellOf(res, null, 68, 62));
  c.expect(res.cells[cellOf(res, null, 70, 70)].sameAs).toBe(cellOf(res, null, 68, 68));
  c.expect(res.cells.filter((x) => x.sameAs !== null).length).toBe(32);
  checkSameAs(s, res);
});

// PR A (couple survivor view), Decision 1: the late partner's start ages at or after the death age are one choice.
it('the late partner: the death on the axes and the folded axis', async () => {
  const axesOf = async (patch) => (await setup({ ...COUPLE, ...patch })).axes;
  let axes = await axesOf({});
  c.expect(axes.death).toStrictEqual({ partner: 'A', age: 75, unclaimed: null });
  c.expect(axes.a.ages).toStrictEqual(range(62, 70));
  axes = await axesOf({ survivorDeathAge: 66 });
  c.expect(axes.death).toStrictEqual({ partner: 'A', age: 66, unclaimed: 66 });
  c.expect(axes.a).toStrictEqual({ ages: [62, 63, 64, 65, 66], fixed: null, current: 62 });
  c.expect(axes.b.ages).toStrictEqual(range(62, 70));
  // A fractional death age loads as the nearest whole age (65.4 is 65, a year before the old ceiling's 66; ages but the retirement
  // ages are whole).
  axes = await axesOf({ survivorDeathAge: 65.4 });
  c.expect({ a: axes.a, unclaimed: axes.death.unclaimed }).toStrictEqual({ a: { ages: [62, 63, 64, 65], fixed: null, current: 62 }, unclaimed: 65 });
  // A current start at or after the death is the representative age.
  axes = await axesOf({ survivorDeathAge: 66, ssStartAgeA: 68 });
  c.expect(axes.death.unclaimed).toBe(68);
  c.expect(axes.a).toStrictEqual({ ages: [62, 63, 64, 65, 68], fixed: null, current: 68 });
  axes = await axesOf({ ssLateStartEnabled: true, ssStartAgeA: 72, survivorDeathAge: 66 });
  c.expect(axes.death.unclaimed).toBe(72);
  c.expect(axes.a).toStrictEqual({ ages: [62, 63, 64, 65, 72], fixed: null, current: 72 });
  // Dying before a benefit could start: fixed, and the other partner is still searched.
  let s = await setup({ ...COUPLE, survivorDeathAge: 62 });
  c.expect(s.axes.a).toStrictEqual({ ages: [], fixed: 'deceased', current: 62 });
  c.expect(s.axes.death.unclaimed).toBe(null);
  c.expect(s.cs.claimStatus(s.axes)).toBe('ok');
  // PR B: B is 62 at the death, so the survivor start (62..67) is still a choice beside B's collecting benefit.
  s = await setup({ ...COUPLE, survivorDeathAge: 62, ssCollectingB: true });
  c.expect(s.axes.survivor).toStrictEqual({ ages: range(62, 67), fixed: null, current: 62 });
  c.expect(s.cs.claimStatus(s.axes)).toBe('ok');
  // B 68 at the death (born 1958: survivor full retirement age 66 and 4 months, 67 rounded) and collecting: no survivor axis,
  // nothing to choose.
  s = await setup({ ...COUPLE, ageB: 68, retireAgeB: 68, ssStartAgeB: 66, ssCollectingB: true, survivorDeathAge: 62 });
  c.expect(s.axes.survivor).toBe(null);
  c.expect(s.cs.claimStatus(s.axes)).toBe('nothing');
  // Partner B dies: mirrored.
  axes = await axesOf({ survivorPartner: 'B', survivorDeathAge: 66 });
  c.expect(axes.death.partner).toBe('B');
  c.expect(axes.b.ages).toStrictEqual([62, 63, 64, 65, 66]);
  c.expect(axes.a.ages).toStrictEqual(range(62, 70));
  // No death modeled, an earlier reason, a single person and a widowed person.
  c.expect((await axesOf({ survivorEnabled: false })).death).toBe(null);
  axes = await axesOf({ ssBenefitBasisA: 'atClaim', survivorDeathAge: 66 });
  c.expect(axes.a.fixed).toBe('atClaim');
  c.expect(axes.death.unclaimed).toBe(null);
  c.expect((await setup(ZERO_TAX)).axes.death).toBe(null);
  c.expect((await setup(WIDOWED)).axes.death).toBe(null);
});

it('the late partner: the folded axis runs, and the current choice stays in the grid', async () => {
  // Both life expectancies 67 and A dying at 65 (death year 3): A's axis is 62-64 plus 65 (one choice for 65-70), and since PR B
  // B's survivor start (B is 65 at the death) is 65, 66 or 67: 4 x 9 x 3 = 108 cells. PIA 24,000 a year each. The survivor
  // years are B's 65-67, each paying max(B's own, the survivor amount S from the survivor start x). B's own: 62 16,800; 63
  // 18,000; 64 19,200; 65 20,800; 66 22,400 (from 66); 67 24,000 (from 67); 68-70 never paid by 67, so one stream (B's 68-70
  // are twins for every A and x). A claimed at 62-64 (before the death): S = min(24,000 f(x), max(0.825, r) 24,000) = 19,800
  // at every x (24,000 f(65) = 22,045.71); A at 65 (the death year: never paid): S = 24,000 f(x), 22,045.71 / 23,022.86 /
  // 24,000. Per A of 62-64: B 62-64 (own below 19,800) 3 streams each; B 65 (20,800 above S) 1; B 66 (x 65 pays at 65, 66
  // and 67 pay alike) 2; B 67 3; B 68-70 3 shared: 18 of 27 run, 9 "same as". A 65: B 62-67 3 each, B 68-70 3 shared: 21
  // of 27, 6 "same as". In all 3 x 9 + 6 = 33 "same as".
  let s = await setup({ ...COUPLE, lifeExpectancyA: 67, lifeExpectancyB: 67, survivorDeathAge: 65 });
  c.expect(s.axes.a.ages).toStrictEqual([62, 63, 64, 65]);
  c.expect(s.axes.survivor).toStrictEqual({ ages: [65, 66, 67], fixed: null, current: 65 });
  let { res } = s.run();
  c.expect(res.cells.length).toBe(108);
  c.expect(res.cells[cellOf(res, 65, 65, 69)].sameAs).toBe(cellOf(res, 65, 65, 68));
  c.expect(res.cells[cellOf(res, 67, 62, 65)].sameAs).toBe(cellOf(res, 65, 62, 65));
  c.expect(res.cells[cellOf(res, 66, 62, 65)].sameAs).toBe(cellOf(res, 65, 62, 65));
  c.expect(res.cells[cellOf(res, 67, 62, 66)].sameAs).toBe(cellOf(res, 66, 62, 66));
  c.expect(res.cells[cellOf(res, 66, 65, 65)].sameAs).toBe(null);
  c.expect(res.cells.filter((x) => x.sameAs !== null).length).toBe(33);
  checkSameAs(s, res);
  // A current start after the death is the "not claiming" cell, not an extra run outside the grid. B is 66 at a death at 66:
  // survivor 66 or 67, 5 x 9 x 2 = 90 cells.
  s = await setup({ ...COUPLE, survivorDeathAge: 66, ssStartAgeA: 68 });
  ({ res } = s.run());
  c.expect(res.cells.length).toBe(90);
  c.expect(res.current.cell).toBe(cellOf(res, 66, 68, 62));
  c.expect(res.cells[res.current.cell].a).toBe(68);
});

it('the late partner: the search runs the folded axis', async () => {
  // A dies at 66: A's ages are 62-65 and one "not claiming" choice (5), B's are 62-70 (9), and since PR B the survivor start
  // (B is 66 at the death) 66 or 67 (2): 90 cells.
  let s = await setup({ ...COUPLE, survivorDeathAge: 66 });
  let { res } = s.run();
  c.expect(res.cells.length).toBe(90);
  c.expect(res.current.cell).toBe(cellOf(res, 66, 62, 62));
  c.expect(res.status).toBe('ok');
  // The "not claiming" cell measures as a direct run of a start at 66.
  checkDirect(s, res, cellOf(res, 66, 66, 62));
  checkDirect(s, res, cellOf(res, 67, 66, 62));
  // A current start after the death is that cell, with no extra run. The distinct streams (death year 4, B's survivor years
  // 66-90; x 66 and 67 differ only in B's 66 unless the survivor amount S differs): A claimed at 62-64 gives S = 19,800 at both
  // starts (the widow's limit 0.825 x 24,000; 24,000 f(66) = 23,022.86), A at 65 S = 20,800 (r = 3120 / 3600), so the two
  // starts pay alike when B's own at 66 is at least S: B 65 (20,800) and 66 (22,400), else differ: 7 x 2 + 2 = 16 distinct
  // of 18 for each of A 62-65. A's "not claiming" 68 (never paid: S = 24,000 f(x), 23,022.86 or 24,000) differs at B's 66 for
  // every B (own at most 22,400 there): 18. 4 x 16 + 18 = 82 runs.
  s = await setup({ ...COUPLE, survivorDeathAge: 66, ssStartAgeA: 68 });
  ({ res } = s.run());
  c.expect(res.current.cell).toBe(cellOf(res, 66, 68, 62));
  c.expect(res.cells[res.current.cell].a).toBe(68);
  c.expect(res.runs).toBe(82);
  s = await setup({ ...COUPLE, survivorDeathAge: 66, ssLateStartEnabled: true, ssStartAgeA: 72 });
  ({ res } = s.run());
  c.expect(s.axes.a.ages).toStrictEqual([62, 63, 64, 65, 72]);
  c.expect(res.current.cell).toBe(cellOf(res, 66, 72, 62));
  c.expect(res.cells[res.current.cell].a).toBe(72);
  c.expect(res.runs).toBe(82);
  // Dying before a benefit could start: A has no ages; B is searched, and B's survivor start (B is 62 at the death: 62-67):
  // 9 x 6 = 54 cells.
  s = await setup({ ...COUPLE, survivorDeathAge: 62 });
  ({ res } = s.run());
  c.expect(res.cells.length).toBe(54);
  c.expect(res.cells.every((x) => x.a === null)).toBe(true);
  c.expect(res.axes.a.fixed).toBe('deceased');
});

// SS PR 5: zero-tax couples (ZERO_TAX's balances, both 62 born 1964, married; the cliff plan off). The couple's Social Security
// is at most 42,912 a year (A 29,760, B 5,952 own and 7,200 excess) and the survivor's 29,760, so provisional income stays under
// $32,000 joint and $25,000 single. Both life expectancies are stated: the plan runs to the later one after a death, and the
// survivor is paid to it. The spousal factor in units of 1/3600 (62: 2340, 63: 2520, 64: 2700, 65: 3000, 66: 3300, 67 on: 3600).
const ZERO_COUPLE = {
  ...ZERO_TAX, singlePerson: false, filingStatus: 'mfj', marryLater: false, ageB: 62, retireAgeB: 62, incomeB: 0, tradIraB: 0,
  trad401kB: 0, rothIraB: 0, roth401kB: 0, ssBenefitBasisB: 'pia', ssStartAgeB: 62, ltcEnabled: false, survivorEnabled: true,
  survivorPartner: 'B', survivorDeathAge: 75, survivorSpendingPct: 100,
};
// A 2,000 and B 400 (excess 600), B dying at 75, both life expectancies 90. A's own: units x (91 - k) years, rising to 93,744 at
// 70; B's own: units x (75 - k), highest at 62 (32,760); the excess from max(kA, kB) is 600 x 12 x 5 = 36,000 with A at 70.
// Household totals: (70, 62) 704,640; the current (62, 62) 591,720; the diagonal (k, k) 591,720; 607,680; 620,040; 642,400;
// 659,720; 672,000; then B's own delayed credits (32 a month a year) come off the excess (42 U.S.C. 402(k)(3)(A), 402(w): V282), 2,688, 4,608 and
// 5,760 less than without that: 680,160; 684,480; 684,960.
const LOW_EARLY = { ...ZERO_COUPLE, ssMonthlyA: 2000, ssMonthlyB: 400, lifeExpectancyA: 90, lifeExpectancyB: 90 };
// A 2,000, B with no own benefit (excess 1,000), B dying at 75, both life expectancies 85. A's own (20/3) x units x (86 - k):
// 66 448,000; 67 456,000; 68 466,560; 69 473,280; 70 476,160. The excess (10/3) x units x (75 - x), x = max(kA, kB): 66 99,000;
// 67 96,000; 68 84,000; 69 72,000; 70 60,000. Totals: 66 547,000; 67 552,000; 68 550,560; 69 545,280; 70 536,160.
const SPOUSAL_MOVES_IT = { ...ZERO_COUPLE, ssMonthlyA: 2000, ssMonthlyB: 0, ssBenefitBasisB: 'atClaim', lifeExpectancyA: 85, lifeExpectancyB: 85 };

it('a couple: the lower earner claims early and the higher earner waits', async () => {
  const s = await setup(LOW_EARLY);
  const { res } = s.run();
  c.expect(res.kind).toBe('couple');
  c.expect(res.cells.length).toBe(81);
  checkZeroCost(s, res);
  c.expect(res.gridBest).toBe(cellOf(res, null, 70, 62));
  c.expect(res.best.cell).toBe(cellOf(res, null, 70, 62));
  c.expect(res.current.cell).toBe(cellOf(res, null, 62, 62));
  // The gain the excess sets (written-out tolerance: the sums of many yearly doubles).
  c.expect(Math.abs(res.best.gain - (704640 - 591720)) <= 0.01).toBe(true);
  const diag = range(62, 70).map((k) => res.cells[cellOf(res, null, k, k)].measure.today - res.current.measure.today),
    want = [591720, 607680, 620040, 642400, 659720, 672000, 680160, 684480, 684960].map((t) => t - 591720);
  c.expect(diag.every((d, i) => Math.abs(d - want[i]) <= 0.01)).toBe(true);
  for (const i of [cellOf(res, null, 70, 62), cellOf(res, null, 70, 70), cellOf(res, null, 66, 64)]) checkDirect(s, res, i);
});

it('a couple: the spousal excess moves the higher earner earlier, and the marriage gate', async () => {
  let s = await setup(SPOUSAL_MOVES_IT);
  let { res } = s.run();
  c.expect(s.axes.b.fixed).toBe(null);
  c.expect(s.axes.b.ages).toStrictEqual(range(62, 70));
  checkZeroCost(s, res);
  c.expect(res.gridBest).toBe(cellOf(res, null, 67, 62));
  // Every B start up to A's 67 pays alike, so it is one run named by the earliest.
  for (const b of range(63, 67)) c.expect(res.cells[cellOf(res, null, 67, b)].sameAs).toBe(cellOf(res, null, 67, 62));
  c.expect(res.cells[cellOf(res, null, 67, 68)].sameAs).toBe(null);
  checkSameAs(s, res);
  const at = (a) => res.cells[cellOf(res, null, a, 62)].measure.today - res.cells[cellOf(res, null, 66, 62)].measure.today,
    want = { 67: 5000, 68: 3560, 69: -1720, 70: -10840 };
  for (const a of [67, 68, 69, 70]) c.expect(Math.abs(at(a) - want[a]) <= 0.01).toBe(true);
  // Two single filers: no excess, so B has no axis and A waits to 70.
  s = await setup({ ...SPOUSAL_MOVES_IT, filingStatus: 'single' });
  ({ res } = s.run());
  c.expect(s.axes.b.fixed).toBe('none');
  checkZeroCost(s, res);
  c.expect(res.gridBest).toBe(cellOf(res, null, 70, null));
});

it('refusals run nothing, and the state is not written', async () => {
  for (const patch of [{ ...ZERO_TAX, ssMonthlyA: 0 }, { ...ZERO_TAX, ssCollectingA: true }, { ...ZERO_TAX, ssBenefitBasisA: 'atClaim' }, { ...ZERO_TAX, ageA: 72, retireAgeA: 72 }]) {
    const s = await setup(patch);
    const { res, yields } = s.run();
    c.expect(Object.keys(res)).toStrictEqual(['status', 'kind', 'axes', 'ownFixed']);
    c.expect(yields.length).toBe(0);
  }
  const s = await setup(WIDOWED);
  const before = structuredClone(s.state);
  s.run();
  c.expect(s.state).toStrictEqual(before);
});

// ---- Couple survivor PR B: the couple's survivor start axis ----

// B1's couple on ZERO_COUPLE: both 62 (born 1964: full and survivor full retirement ages 67), A 1,750 a month (21,000 a year at
// full retirement age; start 67), B 2,000 (start 62: own 16,800), A dying at 63 (death year 1; A has not claimed and is under
// full retirement age, so the survivor base is 21,000 x f(x)), both life expectancies 90. Household Social Security is at most
// 26,040 + 29,760 = 55,800 a year (provisional income under $32,000 joint) and the survivor's at most 29,760, so no tax is due.
const SURV = { ...ZERO_COUPLE, survivorPartner: 'A', survivorDeathAge: 63, ssMonthlyA: 1750, ssMonthlyB: 2000, ssStartAgeA: 67, ssStartAgeB: 62, lifeExpectancyB: 90 };
// The hand case: A dies at 62 (death year 0, before a benefit could start), B collects from 62 (16,800 own).
const SURV_HAND = { ...SURV, survivorDeathAge: 62, ssCollectingB: true };
// B's own above the survivor amount at every start: B collects 2,600 from 62 (21,840 a year), above 21,000 x f(x) <= 21,000.
const OWN_HIGH = { ...SURV, ssMonthlyB: 2600, ssCollectingB: true };

it('a couple: the survivor axis', async () => {
  let s = await setup(SURV);
  c.expect(s.axes.survivor).toStrictEqual({ ages: range(63, 67), fixed: null, current: 63 });
  c.expect(s.axes.a).toStrictEqual({ ages: [62, 67], fixed: null, current: 67 });
  c.expect(s.axes.b.ages).toStrictEqual(range(62, 70));
  s = await setup({ ...SURV, ssSurvivorCoupleStartAge: 65 });
  c.expect(s.axes.survivor.current).toBe(65);
  // The mirror: B dies at 63, A is the survivor.
  s = await setup({ ...SURV, survivorPartner: 'B', ssMonthlyA: 2000, ssMonthlyB: 1750, ssStartAgeA: 62, ssStartAgeB: 67 });
  c.expect(s.axes.survivor).toStrictEqual({ ages: range(63, 67), fixed: null, current: 63 });
  // No choice to show: the survivor past 67 at the death, the late partner's amount as paid at its start, not married at the
  // death (two single filers; "start single, then marry" with the wedding at A's 65), no amount, no death modeled.
  for (const patch of [
    { survivorDeathAge: 75 },
    { ssBenefitBasisA: 'atClaim' },
    { filingStatus: 'single' },
    { marryLater: true, marriageAgeA: 65 },
    { ssMonthlyA: 0 },
    { survivorEnabled: false },
  ])
    c.expect((await setup({ ...SURV, ...patch })).axes.survivor).toBe(null);
});

it('a couple: the variant and the stream key name the survivor start', async () => {
  let s = await setup(SURV);
  const before = structuredClone(s.state);
  c.expect(s.ss.ssClaimVariant(s.state, s.axes, { survivor: 66, a: 67, b: 62 })).toStrictEqual({ ...s.state, ssSurvivorCoupleStartAge: 66, ssStartAgeA: 67, ssStartAgeB: 62 });
  c.expect(s.state).toStrictEqual(before);
  // The stream key: a start of 63 pays 17,580 from 63 (above own 16,800), 67 pays own until 67; null is the first age, 63.
  const key = (x) => s.ss.ssStreamKey(s.contextFor({ ...s.state, ssSurvivorCoupleStartAge: x }));
  c.expect(key(63) === key(67)).toBe(false);
  c.expect(key(null) === key(63)).toBe(true);
  // A widowed person's variant still writes ssSurvivorStartAge.
  s = await setup(WIDOWED);
  c.expect(s.ss.ssClaimVariant(s.state, s.axes, { survivor: 61, a: 70, b: null })).toStrictEqual({ ...s.state, ssSurvivorStartAge: 61, ssStartAgeA: 70 });
});

it('a couple: the survivor start is searched', async () => {
  const s = await setup(SURV);
  const { res } = s.run();
  c.expect(res.status).toBe('ok');
  // A 62 or 67 (the "not claiming" choice for 63-70), B 62-70, survivor 63-67: 2 x 9 x 5 = 90 cells.
  c.expect(res.cells.length).toBe(90);
  c.expect(res.current.cell).toBe(cellOf(res, 63, 67, 62));
  checkZeroCost(s, res);
  // Survivor starts that pay differently are separate runs: under A 67, B 62 every start pays its own stream.
  for (const x of range(63, 67)) c.expect(res.cells[cellOf(res, x, 67, 62)].sameAs).toBe(null);
  checkSameAs(s, res);
  checkDirect(s, res, cellOf(res, 67, 67, 62));
  checkDirect(s, res, cellOf(res, 64, 62, 70));
});

it('a couple: own above the survivor benefit makes every survivor start one run', async () => {
  for (const cliffGuardEnabled of [false, true]) {
    const s = await setup({ ...OWN_HIGH, cliffGuardEnabled });
    c.expect(s.axes.b.fixed).toBe('collecting');
    c.expect(s.axes.survivor.ages).toStrictEqual(range(63, 67));
    const { res } = s.run();
    c.expect(res.cells.length).toBe(10);
    for (const a of [62, 67]) {
      c.expect(res.cells[cellOf(res, 63, a)].sameAs).toBe(null);
      for (const x of range(64, 67)) c.expect(res.cells[cellOf(res, x, a)].sameAs).toBe(cellOf(res, 63, a));
    }
    checkSameAs(s, res);
  }
});

it('a couple: the hand case, A deceased and B collecting', async () => {
  // B's sums over 62-90 (29 years) from 16,800 own and 21,000 x f(x) from x: 62 487,200 (f(62) gives 16,725, below own);
  // 63 509,040; 64 531,345; 65 551,940; 66 570,825; 67 588,000.
  const s = await setup(SURV_HAND);
  c.expect(s.axes.a).toStrictEqual({ ages: [], fixed: 'deceased', current: 67 });
  c.expect(s.axes.b.fixed).toBe('collecting');
  c.expect(s.axes.survivor).toStrictEqual({ ages: range(62, 67), fixed: null, current: 62 });
  const { res } = s.run();
  c.expect(res.cells.length).toBe(6);
  c.expect(res.cells.every((x) => x.a === null && x.b === null)).toBe(true);
  checkZeroCost(s, res);
  c.expect(res.current.cell).toBe(cellOf(res, 62, null));
  const want = [487200, 509040, 531345, 551940, 570825, 588000].map((t) => t - 487200),
    got = range(62, 67).map((x) => res.cells[cellOf(res, x, null)].measure.today - res.cells[cellOf(res, 62, null)].measure.today);
  c.expect(got.every((d, i) => Math.abs(d - want[i]) <= 0.01)).toBe(true);
  c.expect(res.gridBest).toBe(cellOf(res, 67, null));
  c.expect(res.best.cell).toBe(cellOf(res, 67, null));
  checkDirect(s, res, cellOf(res, 67, null));
});

it('a couple: a death in the past runs the current survivor start outside the grid', async () => {
  // Both 64 (born 1962), A dying at 63 (death year -1, A 'deceased'), B 1,000 a month (own at 64: 9,600): the engine starts the
  // survivor benefit at max(60, 64 - 1) = 63 for the key's null, below the axis's first age 64 (no start already gone), so the
  // current choice (f(63): 17,580 from year 0, above B's own) is no cell and runs outside the grid.
  const s = await setup({ ...SURV, ageA: 64, retireAgeA: 64, ageB: 64, retireAgeB: 64, ssMonthlyB: 1000 });
  c.expect(s.axes.a.fixed).toBe('deceased');
  c.expect(s.axes.survivor).toStrictEqual({ ages: range(64, 67), fixed: null, current: 63 });
  const { res } = s.run();
  c.expect(res.cells.length).toBe(28);
  c.expect(res.current.cell).toBe(-1);
  c.expect(res.current.survivor).toBe(63);
  c.expect(res.current.sameAs).toBe(null);
  c.expect(res.runs).toBe(res.cells.filter((x) => x.sameAs === null).length + 1);
  const d = s.direct(null);
  c.expect(res.current.measure.value).toBe(d.value);
  // With the key at 65 the current choice is the cell again.
  const k = await setup({ ...SURV, ageA: 64, retireAgeA: 64, ageB: 64, retireAgeB: 64, ssMonthlyB: 1000, ssSurvivorCoupleStartAge: 65 });
  c.expect(k.run().res.current.cell).toBe(cellOf(k.run().res, 65, null, 64));
});

it('the pair grid pick', async () => {
  const w = await world();
  const { claimPairGridPick } = await w.load('us/core/optimizer/claim-rank.js');
  const m = (value) => ({ depletedAge: null, value, today: value });
  // Two pairs, survivor 63-65 each, row-major as the search builds them; listed out of order to check the ascending scan.
  const cells = [
    { survivor: 65, a: 62, b: 62, measure: m(110) },
    { survivor: 63, a: 62, b: 62, measure: m(110) },
    { survivor: 64, a: 62, b: 62, measure: m(100) },
    { survivor: 63, a: 67, b: 62, measure: m(100) },
    { survivor: 64, a: 67, b: 62, measure: m(100.5) },
    { survivor: 65, a: 67, b: 62, measure: m(102) },
  ];
  // Ties go to the earlier survivor start; the current cell is scanned first when it is in the pair.
  c.expect(claimPairGridPick(cells, -1, 62, 62)).toBe(1);
  c.expect(claimPairGridPick(cells, 0, 62, 62)).toBe(0);
  c.expect(claimPairGridPick(cells, 4, 62, 62)).toBe(1);
  // A win by more than $1 replaces; 100.5 against 100 does not.
  c.expect(claimPairGridPick(cells, -1, 67, 62)).toBe(5);
  c.expect(claimPairGridPick(cells, 4, 67, 62)).toBe(5);
  c.expect(claimPairGridPick(cells, -1, 70, 62)).toBe(-1);
});

it('a couple: the re-measure, by pair when both own starts vary', async () => {
  // Both own axes vary: the three re-measured cells are three different (A, B) pairs, each the pair's grid pick. On SURV this
  // distinguishes the pair rule from the old three best distinct cells. The household's sums over 62-90: B's own from b, and
  // from x until b the survivor amount S(x): under A 67 (never paid) 21,000 f(x) (63..65: 17,580; 18,435; 19,290); under A 62
  // the widow's limit caps it at 0.825 x 21,000 = 17,325 at every x, and A's own 14,700 is paid in year 0. B 70: 21 x 29,760
  // = 624,960 plus (70 - x) S(x); B 69: 22 x 27,840 = 612,480 plus (69 - x) S(x). So (A 62, B 70) gives 760,935 (x 63) and
  // 743,610 (x 64); (A 67, B 70) 748,020 (x 63) and 735,570 (x 64); (A 62, B 69) 731,130 (x 63). The old rule's three are
  // 760,935, 748,020 and 743,610: two of them one pair. The pair rule takes x 63 of (62, 69), (62, 70) and (67, 70).
  let s = await setup({ ...SURV, cliffGuardEnabled: true });
  let { res } = s.run();
  c.expect(res.top.length).toBe(4);
  c.expect(res.plannings).toBe(4);
  const others = res.top.slice(1).map((t) => res.cells[t.cell]);
  c.expect(new Set(others.map((x) => x.a + '/' + x.b)).size).toBe(3);
  c.expect(res.top.slice(1).map((t) => t.cell)).toStrictEqual([cellOf(res, 63, 62, 69), cellOf(res, 63, 62, 70), cellOf(res, 63, 67, 70)]);
  // The old rule's three (the best distinct non-current cells by the sort key) hold only two pairs.
  const key = (m) => (m.depletedAge === null ? 0 : 1e12) - m.value;
  const old = res.cells.map((x, i) => i).filter((i) => res.cells[i].sameAs === null && i !== res.current.cell);
  old.sort((i, j) => key(res.cells[i].measure) - key(res.cells[j].measure));
  c.expect(old.slice(0, 3)).toStrictEqual([cellOf(res, 63, 62, 70), cellOf(res, 63, 67, 70), cellOf(res, 64, 62, 70)]);
  for (const t of res.top.slice(1)) {
    const { a, b } = res.cells[t.cell],
      pair = res.cells.map((x, i) => i).filter((i) => res.cells[i].a === a && res.cells[i].b === b);
    pair.sort((i, j) => res.cells[i].survivor - res.cells[j].survivor);
    const list = pair.includes(res.current.cell) ? [res.current.cell, ...pair.filter((i) => i !== res.current.cell)] : pair;
    c.expect(t.cell).toBe(list[s.cs.claimPick(list.map((i) => res.cells[i].measure))]);
  }
  // Only the survivor start varies (A deceased, B collecting): the existing rule, three distinct survivor cells.
  s = await setup({ ...SURV_HAND, cliffGuardEnabled: true });
  ({ res } = s.run());
  c.expect(res.top.length).toBe(4);
  const xs = res.top.slice(1).map((t) => res.cells[t.cell].survivor);
  c.expect(new Set(xs).size).toBe(3);
  c.expect(xs.includes(res.cells[res.current.cell].survivor)).toBe(false);
});
