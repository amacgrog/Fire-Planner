// "Convert nothing" in the whole-run sizing pass (Batch 5 follow-ups S2, spec 4.2): a `choose` run with sizing records its `none`
// winners (cliffConvNone, Partner A's ages ascending, not enumerable); computeCliffPlan's pass walks them after the shortlist with
// the budget left, each a trial adding 'none' at that age, accepted only by greedyAccepts (report.sized's noneProposed and
// noneTried). The household is the snapshot's `std G two returns 62 aca smooth` (two single returns at 62, 401(k) 750k + 750k,
// taxable 300k, spending 60k, ACA, smooth, converting at the 22% fill, the guard on), where Task 5's measurement found `none`
// winners at 62-64 while the kept plan converted there. S3 Task 8e (ruling 24): after both walks, the all-none candidate (the walk's
// conv plus 'none' at every proposal `none` age it does not hold), outside the budget, accepted only by greedyAccepts
// (report.sized's allNoneTried and allNoneAges), on three scan-grid households (default mode, guard on). Engine outputs are
// compared between runs in one process.
import { it, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { usPlan } from '../helpers/us-plan.js';
import { scanHouseholds } from '../helpers/scan-grid.mjs';
import { createRequire } from 'node:module';

// picked at the retire-now build (bond reserve Step 4)
const pickedWorld = async () => { const w = await world(); (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true); return w; };

const require = createRequire(import.meta.url);
const { scenarios } = require('../../snapshot_scenarios.js');
const { legacyToAccounts } = require('../../legacy_balances.js');

const NAME = 'std G two returns 62 aca smooth';
const late = (x) => (x === null ? Infinity : x);
// A default-mode scan-grid household with conversions on (as conversion-fill-draw.test.js finds one), the guard on.
const gridOf = (filing, age, trad, taxable, spending, elections) => scanHouseholds({ conversions: true }).find((x) => x.g.filing === filing
  && x.g.age === age && x.g.trad === trad && x.g.taxable === taxable && x.g.spending === spending && x.g.elections === elections).patch;

// A fresh world with the household set (`patch`: the snapshot household's by default; `sizingOn` false: testHooks.testConvSizingOff,
// the unsized planning). `plan(test)` is computeCliffPlan (the deferred pass: search on) on a context built after the state (`test`:
// fields over the context's test switches, through newRunContext); `choose(p, trace)` and `apply(p)` are single runs in that plan
// mode (usPlan's runPlanMode); `applied(p)` is p's `apply` run measured as computeCliffPlan measures a candidate (the endValue score
// is the value), with its rows.
async function setup(patch = null, { sizingOn = true, retryOff = false } = {}) {
  const sc = scenarios(true).find((s) => s.name === NAME);
  const w = await pickedWorld();
  const { testHooks, assignAcaRetryMode } = await w.load('us/core/test-hooks.js');
  testHooks.testConvSizingOff = !sizingOn;
  if (retryOff) assignAcaRetryMode('off');
  // Timing pinned to 'end': this test's subject is the no-conversion candidate on households found under it, not the withdrawal timing (the US default is 'mid' since 2026-11-28).
  await w.setState({ ...(patch ?? legacyToAccounts(sc.patch, null)), withdrawalTiming: 'end' });
  const { computeCliffPlan, runProjection } = await w.load('us/core/projection/run-projection.js');
  const { newRunContext } = await w.load('shared/core/projection/run-context.js');
  const { makePlan } = await w.load('us/core/cliff-plan/plan-shape.js');
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
  const { US_OBJECTIVES } = await w.load('us/core/optimizer/objectives.js');
  const { greedyAccepts } = await w.load('us/core/cliff-plan/solver.js');
  const P = await usPlan(w);
  const plan = async (test = null) => {
    const ctx = await w.ctx();
    return computeCliffPlan(test ? newRunContext({ ...ctx, test: { ...ctx.test, ...test } }) : ctx);
  };
  const choose = (p, trace = false) => P.runPlanMode({ planMode: 'choose', plan: p, planTrace: trace });
  const apply = (p) => P.runPlanMode({ planMode: 'apply', plan: p });
  const applied = async (p) => {
    const ctx = await w.ctx(),
      at = (planMode, pl) => newRunContext({ inputs: ctx.inputs, taxYear: ctx.taxYear, taxFactors: null, plan: pl, planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
    const sim = runProjection(at('apply', p), { mode: STANDARD_MODE, source: standardYearSource(ctx.inputs), retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB });
    const value = US_OBJECTIVES.endValue.value(at('off', null), sim);
    return { depletedAge: sim.depletedAge, homeDrawAge: sim.homeDrawAge, value, score: value, rows: sim.rows };
  };
  return { w, plan, choose, apply, applied, makePlan, greedyAccepts, ageA: sc.patch.ageA };
}
// The sized planning (`on`, its pass report `s`, kept candidate `k`, kept plan applied `mk`), the unsized one's kept candidate (`u`,
// its plan `off`), and the pass's proposal run's `none` list (`none`: the kept bracket, no levers, conv {}; as 'cliffConvNone lists
// the ages whose winner is none' builds it).
async function planned(patch, retryOff = false) {
  const O = await setup(patch, { sizingOn: false, retryOff });
  const offOut = await O.plan();
  const S = await setup(patch, { retryOff });
  const on = await S.plan();
  const none = S.choose(S.makePlan({ bracket: on.plan.bracket, bracketFrom: on.plan.bracketFrom, conv: {} })).sim.cliffConvNone;
  return { ...S, on, s: on.report.sized, k: on.report.candidates[on.report.keptIndex], mk: await S.applied(on.plan), u: offOut.report.candidates[offOut.report.keptIndex], off: offOut.plan, none };
}

it('cliffConvNone lists the ages whose winner is none', async () => {
  const { choose, apply, makePlan, plan, ageA } = await setup();
  const auto = await plan();
  // the pass's proposal run: the kept bracket, no levers (the kept plan holds no orders or splits), conv: {}
  const p = makePlan({ bracket: auto.plan.bracket, bracketFrom: auto.plan.bracketFrom, conv: {} });
  const r = choose(p, true),
    none = r.sim.cliffConvNone;
  expect(Object.keys(r.sim).includes('cliffConvNone')).toBe(false);
  const expected = [];
  for (const t of r.trace) if (t.conv && t.conv.winner === 'none') expected.push(ageA + t.year);
  expect(expected.length > 0).toBe(true);
  expect(none).toStrictEqual(expected);
  // ascending, and every one also a recorded intent (choose records each winner that is not the bracket)
  for (let i = 1; i < none.length; i++) expect(none[i] > none[i - 1]).toBe(true);
  for (const a of none) expect(r.sim.cliffConvIntents[a]).toBe('none');
  // a choose run with conv null, and an apply run, record none
  expect(choose({ ...p, conv: null }).sim.cliffConvNone).toBe(undefined);
  expect(apply(auto.plan).sim.cliffConvNone).toBe(undefined);
});

it('a kept none target converts 0 at its age', async () => {
  const { plan, apply } = await setup();
  const auto = await plan();
  const s = auto.report.sized;
  expect(s.kept).toBe(true);
  expect(s.convIntents.none > 0).toBe(true);
  expect(s.noneTried > 0).toBe(true);
  expect(s.noneTried <= s.noneProposed).toBe(true);
  const noneAt = Object.keys(auto.plan.conv).filter((a) => auto.plan.conv[a] === 'none');
  expect(noneAt.length).toBe(s.convIntents.none);
  const rows = apply(auto.plan).rows;
  for (const a of noneAt) {
    const row = rows.find((x) => x.age === Number(a));
    expect(row.conversionAmount).toBe(0);
  }
  // not vacuous: the same ages convert when the plan holds no target there
  const rest = Object.fromEntries(Object.entries(auto.plan.conv).filter(([, t]) => t !== 'none'));
  const restRows = apply({ ...auto.plan, conv: rest }).rows;
  for (const a of noneAt) expect(restRows.find((x) => x.age === Number(a)).conversionAmount > 0).toBe(true);
});

it('a full budget tries no none age', async () => {
  const { plan, choose, makePlan } = await setup();
  const full = await plan();
  const n = full.report.sized.proposed;
  const capped = await plan({ convRunBudget: n });
  const s = capped.report.sized;
  expect(s.proposed).toBe(n);
  expect(s.tried).toBe(n);
  expect(s.noneTried).toBe(0);
  // the budget left the none ages untried
  expect(s.budgetHit).toBe(true);
  // S3 Task 8e: every 'none' in the plan is the all-none candidate's (the walk with the full budget still tries no none age)
  expect(Object.entries(capped.plan.conv ?? {}).filter(([, t]) => t === 'none').map(([a]) => Number(a))).toStrictEqual(s.allNoneAges);
  const sv = choose(makePlan({ bracket: capped.plan.bracket, bracketFrom: capped.plan.bracketFrom, conv: {} })).sim;
  expect(s.noneProposed).toBe(sv.cliffConvNone.length);
  expect(s.noneProposed > 0).toBe(true);
});

it("the all-none candidate turns a depleting household's over-the-line block off at once", async () => {
  // couple, MFJ; age 52; 401(k) 250k A + 250k B; taxable 2000k; spending 130k; elections sepp (re-found for V232 in the same scan
  // grid: the fill counting the year's interest and dividends, the household with elections none now has its walk accept one age, so
  // the block is no longer the walks' first change there; the sepp household is the one grid household whose walks accept nothing,
  // budget spent, and whose all-none block alone is kept: unsized run-out 93 / home 87, kept 95 / 89). The old household (elections
  // none) at 9fb1163: proposed 21, noneProposed 19, tried 24, accepted 0, the budget hit, plan.conv null, run-out 93 / home 87;
  // 2fc43c7 94 / 88; planning's prototype 95 / 89. ACA settlement (2026-12-23): pinned without the under-the-line try
  // (ctx.test.acaRetryMode 'off'), with which the walks accept one age
  const { on, s, k, mk, u, off, none, applied, greedyAccepts } = await planned(gridOf('mfj', 52, 500000, 2000000, 130000, 'sepp'), true);
  // premise: the walks accept nothing on a depleting household with the budget spent, and one 'none' age alone cannot move it
  expect(s.accepted).toBe(0);
  expect(s.budgetHit).toBe(true);
  expect(u.depletedAge !== null).toBe(true);
  expect(none.length >= 3).toBe(true);
  for (const age of none.slice(0, 3)) {
    const m = await applied({ ...off, conv: { [age]: 'none' } });
    expect(greedyAccepts(m, u), `none at ${age} alone`).toBe(false);
  }
  // the candidate: every proposal none age at once (accepted 0, so every age), kept
  expect(s.allNoneTried).toBe(true);
  expect(s.allNoneAges).toStrictEqual(none);
  expect(Object.keys(on.plan.conv).map(Number)).toStrictEqual(s.allNoneAges);
  expect(Object.values(on.plan.conv).every((t) => t === 'none')).toBe(true);
  expect(s.kept).toBe(true);
  expect(late(k.depletedAge) > late(u.depletedAge)).toBe(true);
  expect(late(k.homeDrawAge) >= late(u.homeDrawAge)).toBe(true);
  expect([mk.depletedAge, mk.homeDrawAge, mk.value]).toStrictEqual([k.depletedAge, k.homeDrawAge, k.value]);
  for (const a of s.allNoneAges) expect(mk.rows.find((x) => x.age === a).conversionAmount, `age ${a}`).toBe(0);
  // outside the budget
  expect(s.tried <= 24).toBe(true);
});

it("the all-none candidate only ever replaces the walk's plan by a better one", async () => {
  // (b1) accepted after a walk that kept targets: single person, HoH (1 child b. 2016); age 58; 401(k) 500k A; taxable 2000k;
  // spending 60k; elections none (re-found for V232 in the same scan grid: the fill counting the year's interest and dividends, the
  // age-52 household's pass is no longer kept (accepted 3, the all-none candidate refused); at 58 the walks accept 6 and the
  // candidate adds 5 'none' ages, 62-64 and 71-72)
  {
    const { on, s, mk, applied, greedyAccepts } = await planned(gridOf('hoh', 58, 500000, 2000000, 60000, 'none'));
    expect(s.accepted > 0 && s.allNoneAges.length >= 2).toBe(true);
    const conv = on.plan.conv;
    expect(Object.keys(conv).length).toBe(s.accepted + s.allNoneAges.length);
    for (const a of s.allNoneAges) expect(conv[a]).toBe('none');
    // the walk's own plan: the kept conv less the candidate's ages
    const walkConv = Object.fromEntries(Object.entries(conv).filter(([a]) => !s.allNoneAges.includes(Number(a))));
    expect(Object.keys(walkConv).length).toBe(s.accepted);
    const walk = await applied({ ...on.plan, conv: walkConv });
    expect(greedyAccepts(mk, walk)).toBe(true);
    expect(greedyAccepts(walk, mk)).toBe(false);
  }
  // (b2) refused: couple, MFJ; age 52; 401(k) 250k A + 250k B; taxable 300k; spending 60k; elections none (planning's prototype:
  // the walk accepted { 57: 'b10' }, the candidate tried and refused)
  {
    const { on, s, mk, none, applied, greedyAccepts } = await planned(gridOf('mfj', 52, 500000, 300000, 60000, 'none'));
    // premise: the walk kept a target, the candidate was tried, the pass is kept (so the kept plan is the walk's cur, the plan the
    // candidate was compared with)
    expect(s.accepted > 0).toBe(true);
    expect(s.allNoneTried).toBe(true);
    expect(s.kept).toBe(true);
    expect(s.allNoneAges).toStrictEqual([]);
    expect(Object.keys(on.plan.conv).length).toBe(s.accepted);
    // the refused trial rebuilt: the kept conv plus 'none' at each proposal none age not in it
    const trial = { ...on.plan.conv };
    for (const a of none) if (!(a in trial)) trial[a] = 'none';
    expect(Object.keys(trial).length - s.accepted >= 2).toBe(true);
    const m = await applied({ ...on.plan, conv: trial });
    expect(greedyAccepts(m, mk)).toBe(false);
  }
});

// Found by S3, item 3: the no-conversion candidate (the none family, 'none' at every sizable conversion age, at the user's bracket),
// tried after the pass and kept only by bracketCandidateBetter over the final plan. The household was the scan grid's `single 62;
// 500k; 2000k; 130k; none`: the family stage keeps stay-unders that only suppress the over-the-line conversions, and neither walk
// nor the all-none candidate gets back to the plan that converts nothing. Re-found for V232 (the fill counts the year's interest
// and dividends; the IRMAA cap's $1 margin) in the same scan grid: that household's pass is now kept ('none' at 62-67 by the second
// walk, at the 10% bracket), so the no-conversion candidate is not; of the grid's 5 households that keep it, this was `HoH 66; 500k;
// 2000k; 130k; none`. Re-found for V287 (surcharges that grow, the other
// engine fixes of 2026-12-25): of the grid's 3 that keep it, this is `MFJ 58; 500k; 2000k; 130k; none`.
it('the no-conversion candidate: kept over the final plan, converting nothing at any window age', async () => {
  const patch = gridOf('mfj', 58, 500000, 2000000, 130000, 'none');
  // the household's own conversions-off planning (PR 1: the candidate is its plan, with 'none' at every sizable age), planned
  // first: each setup makes a new world
  const off = await (await setup({ ...patch, rothConvEnabled: false })).plan();
  const { w, on, s, k, mk, applied, makePlan } = await planned(patch);
  const { bracketCandidateBetter } = await w.load('us/core/cliff-plan/solver.js');
  const { cliffPlanSummary } = await w.load('us/core/cliff-plan/planning.js');
  expect(s.noConvTried).toBe(true);
  expect(s.noConvKept).toBe(true);
  // the pass's own figures stay the pass's: its walks and the all-none candidate kept nothing here
  expect(s.kept).toBe(false);
  expect(s.convIntents).toStrictEqual({ none: 0, bracket: 0, under: 0, over: 0 });
  expect([on.plan.family, on.plan.intents, on.plan.orders, on.plan.splits]).toStrictEqual([off.plan.family, off.plan.intents, off.plan.orders, off.plan.splits]);
  expect(on.plan.bracket).toBe(on.plan.bracketFrom);
  expect(on.report.keptBracket).toBe(on.plan.bracketFrom);
  // the window is 58-72 (rothConvStartAge 58, rothConvEndAge 72): 'none' at every age, and every window row converts 0
  const ages = Array.from({ length: 15 }, (_, i) => 58 + i);
  expect(on.plan.conv).toStrictEqual(Object.fromEntries(ages.map((a) => [a, 'none'])));
  for (let a = 58; a <= 72; a++) expect(mk.rows.find((x) => x.age === a).conversionAmount, `age ${a}`).toBe(0);
  // appended last and named by keptIndex; the kept measure is the plan's applied run, and it beats every other candidate
  expect(on.report.keptIndex).toBe(on.report.candidates.length - 1);
  expect([k.depletedAge, k.homeDrawAge, k.value]).toStrictEqual([mk.depletedAge, mk.homeDrawAge, mk.value]);
  for (const c of on.report.candidates.slice(0, -1)) expect(bracketCandidateBetter({ ...k, score: k.value }, { ...c, score: c.value })).toBe(true);
  // the bracket does not reach a plan that converts nothing: the same run at every flat bracket
  for (const b of [10, 12, 22, 24, 32, 35]) {
    const m = await applied(makePlan({ bracket: b, bracketFrom: on.plan.bracketFrom, conv: on.plan.conv }));
    expect([m.depletedAge, m.homeDrawAge, m.value], `bracket ${b}`).toStrictEqual([mk.depletedAge, mk.homeDrawAge, mk.value]);
  }
  // the summary's conversions clause is one sentence, with no bracket clause and no list of ages
  const text = cliffPlanSummary(on.plan, on.report);
  expect(text.endsWith(' Conversions: none (tax-aware sizing: not converting does better over the whole plan).')).toBe(true);
  expect(text.includes('bracket')).toBe(false);
});

it('the no-conversion candidate is not kept where the pass already does better (the snapshot household)', async () => {
  const { on, s, mk } = await planned(null);
  expect(s.noConvTried).toBe(true);
  expect(s.noConvKept).toBe(false);
  // the plan is not the no-conversion candidate's: it converts in some year. V232 (the fill counts the year's interest and
  // dividends; the IRMAA cap's $1 margin): the pass's kept conv is now { 62, 63, 64: 'none' } (the second walk's three none ages)
  // with no intents, so the old proxy (family none, no intents, every conv target 'none') no longer told the two apart; the rows do
  expect(on.plan.conv).toStrictEqual({ 62: 'none', 63: 'none', 64: 'none' });
  expect(mk.rows.some((x) => x.conversionAmount > 0)).toBe(true);
});

// PR 1 (docs/superpowers/specs/2026-12-08-history-ranking-design.md, Part 1): the no-conversion candidate is the household's own
// conversions-off planning (a nested computeCliffPlan on { ...inputs, storedPlan: null, rothConvEnabled: false }) measured with
// 'none' at every sizable age. The household is the review's MFJ 58 one: conversions off plans three aca400 stay-unders (62-64)
// that the old candidate (no intents) could not hold, and ended above the automatic plan.
it('the full no-conversion candidate: the automatic plan ends no lower than its own conversions-off planning', async () => {
  const patch = gridOf('mfj', 58, 500000, 300000, 60000, 'none');
  const S = await setup(patch);
  const on = await S.plan();
  const mOn = await S.applied(on.plan);
  const O = await setup({ ...patch, rothConvEnabled: false });
  const off = await O.plan();
  const mOff = await O.applied(off.plan);
  expect(late(mOn.depletedAge) >= late(mOff.depletedAge)).toBe(true);
  // the keep tolerance, written out (bracketCandidateBetter's max($1, 0.1%))
  expect(mOn.value >= mOff.value - Math.max(1, 0.001 * Math.abs(mOff.value))).toBe(true);
  expect(on.report.sized.noConvKept).toBe(true);
  // the stay-unders came across
  expect(Object.keys(off.plan.intents).length > 0).toBe(true);
  expect(on.plan.intents).toStrictEqual(off.plan.intents);
  expect(Object.values(on.plan.conv).every((t) => t === 'none')).toBe(true);
});

it('a saved plan in the inputs does not reach the nested planning', async () => {
  const patch = gridOf('mfj', 58, 500000, 300000, 60000, 'none');
  const S = await setup(patch);
  const before = await S.plan();
  const { isValidStoredPlan } = await S.w.load('us/core/cliff-plan/plan-shape.js');
  const store = await S.w.load('shared/core/store.js');
  // a different valid plan (a converting one), in the stored shape plan-optimizer's applyStoredPlan writes
  const sp = { v: 1, plan: S.makePlan({ bracket: 24, bracketFrom: 22 }), objective: 'endValue', mult: [1, 1, 1], madeFor: 'test', taxYear: 2026, summary: { gain: 0, success: { hist: [null, null], mc: [null, null] } } };
  expect(isValidStoredPlan(sp)).toBe(true);
  await S.w.setState({ ...patch, withdrawalTiming: 'end', storedPlan: sp });
  expect(store.state.storedPlan).toStrictEqual(sp);
  const after = await S.plan();
  expect(after.report.stored !== undefined).toBe(true);
  expect([after.report.sized.noConvTried, after.report.sized.noConvKept]).toStrictEqual([before.report.sized.noConvTried, before.report.sized.noConvKept]);
  expect(after.report.candidates).toStrictEqual(before.report.candidates);
  // the nested plannings' own results: any planning on inputs that hold a stored plan sets report.stored, so each memo value
  // (a nested planning's return) must carry none
  const { computeCliffPlan } = await S.w.load('us/core/projection/run-projection.js');
  const memo = new Map();
  computeCliffPlan(await S.w.ctx(), { noConvMemo: memo });
  expect(memo.size > 0).toBe(true);
  for (const res of memo.values()) expect(res.report.stored).toBe(undefined);
});

it('samePlanShape: equal regardless of key order; null equals an absent map', async () => {
  const w = await pickedWorld();
  const { samePlanShape } = await w.load('us/core/cliff-plan/solver.js');
  const x = { kind: 'under', line: 'aca400', ret: 'joint' },
    y = { kind: 'under', line: 'aca400', ret: 'joint' },
    base = { family: 'aca', intents: { 62: x, 63: y }, orders: { 60: 'traditional' }, splits: null, conv: { 62: 'none', 63: 'none' } };
  expect(samePlanShape(base, { conv: { 63: 'none', 62: 'none' }, splits: null, orders: { 60: 'traditional' }, intents: { 63: { ...y }, 62: { ret: 'joint', line: 'aca400', kind: 'under' } }, family: 'aca' })).toBe(true);
  // conv null against conv absent (and splits null against an absent map)
  expect(samePlanShape({ ...base, conv: null }, { family: 'aca', intents: base.intents, orders: base.orders })).toBe(true);
  // one differing intent line
  expect(samePlanShape(base, { ...base, intents: { 62: x, 63: { ...y, line: 'medicaid' } } })).toBe(false);
  // one extra order age
  expect(samePlanShape(base, { ...base, orders: { 60: 'traditional', 61: 'traditional' } })).toBe(false);
  // the family
  expect(samePlanShape(base, { ...base, family: 'all' })).toBe(false);
});

// Review Focus 1 and 3: with the withdrawal toggle on, the candidate is the conversions-off lever planning (orders kept) when it
// stands against the lever-free one, so the toggle-on plan never ends below toggle off's. The household (found on the grid's
// 2000k-taxable rows with withdrawalMixEnabled: true): couple, MFJ; age 52; 401(k) 250k A + 250k B; taxable 2000k; spending 60k;
// elections none, whose conversions-off planning holds orders.
it('the toggle on: the plan never ends below toggle off (the conversions-off planning keeps orders)', async () => {
  const patch = gridOf('mfj', 52, 500000, 2000000, 60000, 'none');
  const OffOn = await setup({ ...patch, rothConvEnabled: false, withdrawalMixEnabled: true });
  const offLever = await OffOn.plan();
  // premise: the conversions-off planning with the toggle on holds orders
  expect(offLever.plan.orders !== null).toBe(true);
  const T0 = await setup({ ...patch, withdrawalMixEnabled: false });
  const m0 = await T0.applied((await T0.plan()).plan);
  const T1 = await setup({ ...patch, withdrawalMixEnabled: true });
  const on = await T1.plan();
  const m1 = await T1.applied(on.plan);
  expect(late(m1.depletedAge) >= late(m0.depletedAge)).toBe(true);
  expect(late(m1.homeDrawAge) >= late(m0.homeDrawAge)).toBe(true);
  // the keep tolerance, written out (bracketCandidateBetter's max($1, 0.1%))
  expect(m1.value >= m0.value - Math.max(1, 0.001 * Math.abs(m0.value))).toBe(true);
  // the lever candidate was kept: the conversions-off lever planning's orders came across
  expect(on.report.sized.noConvKept).toBe(true);
  expect(on.plan.orders).toStrictEqual(offLever.plan.orders);
});
