// The whole-run sizing pass in computeCliffPlan (Batch 5 step 5b piece 3, revision 2, spec B0.11.3, B0.11.7; it replaced Task 3's
// sized track): greedyAccepts by hand; on the gap households and the two-return couple at both lengths, report.sized's counts, the
// keep rule (no earlier depletion or first home draw than the unsized plan, a kept pass wins by bracketCandidateBetter) and at least
// one kept plan (NY at 75, spec B0.11.6 I-2); each kept age removed alone would not be accepted back; the run budget at the test
// seam (ctx.test.convRunBudget); a pass that is not kept (the CA couple) leaves the plan and report the unsized ones apart from
// report.sized; the light refresh (search: false) never runs it; a stored plan carrying `conv` round-trips through the guard, is the
// plan used when it ties, and loses to the automatic plan when it is worse; and the summary's conversion clause on hand-built plans.
// Engine outputs are compared between runs in one process (sizing on against sizing off). Not reached: a hand-built two-age
// shortlist (B0.11.7: the shortlist is the proposal run's own, with no seam to replace it); the per-kept-age check and greedyAccepts
// by hand stand for it.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { GAP_CASES, legacyToAccounts } from '../helpers/scan-grid.mjs';
import { createRequire } from 'node:module';

const { PRE_STEP6_BOND } = createRequire(import.meta.url)('../../helpers/pre-step6-bond.js');

// picked at the retire-now build (bond reserve Step 4)
const pickedWorld = async () => { const w = await world(); (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true); return w; };

const c = makeCounter();
const late = (x) => (x === null ? Infinity : x);
// tests/yardstick.mjs's two-return couple (both 60, two single returns until they marry at A's 63; B's pension 60,000).
// Timing pinned to 'end', as GAP_CASES (the kept ages counted below were recorded under it).
const TWO = (life) => ({
  withdrawalTiming: 'end',
  singlePerson: false, filingStatus: 'single', marryLater: true, marriageAgeA: 63, children: [],
  ageA: 60, ageB: 60, retireAgeA: 60, retireAgeB: 60, lifeExpectancyA: life, lifeExpectancyB: life,
  pensionCoverage: 'b', pensionYearlyA: 0, pensionStartAgeA: 60, pensionYearlyB: 60000, pensionStartAgeB: 60,
  taxable: 300000, cash: 0, spending: 100000, acaEnabled: true, acaEnhanced: false, stateTax: 'tx',
  rothConvEnabled: true, rothConvStartAge: 60, rothConvEndAge: 74, rothConvBracket: 22,
  cliffGuardEnabled: true, withdrawalMixEnabled: false, smoothWithdrawals: false,
  ...legacyToAccounts({ traditional: 1600000, roth: 100000 }, { singlePerson: false }),
});
const GAPS = [];
for (const life of [75, 100]) {
  for (const g of GAP_CASES) GAPS.push([`${g.name} ${life}`, g.patch(life, life)]);
  GAPS.push([`two-return couple (TX) ${life}`, TWO(life)]);
}
const gap = (name, life) => GAP_CASES.find((g) => g.name === name).patch(life, life);
const TX = gap('early ACA single (TX)', 75);
const NY = gap('couple 58, trad-heavy, ACA (NY)', 75);
const CAS = [75, 100].map((life) => [`CA ${life}`, gap('couple 62, IRMAA (CA)', life)]);
// S2 (spec 4.2): noneProposed and noneTried, the second walk's (the proposal run's none winners) list length and apply runs
// S3 Task 8e (ruling 24): allNoneTried and allNoneAges, the all-none candidate's (tried after both walks, outside the budget)
// S3 item 3: noConvTried and noConvKept, the no-conversion candidate's (tried after the pass, kept only by bracketCandidateBetter)
// Conversion start search (plan 2026-11-08-conversion-start-search.md): starts, the search's report (mode 'off' by default)
// Bond reserve follow-ups PR B: userTried and userKept, the user bracket's sized plan's (before the no-conversion candidate)
const SIZED_KEYS = ['proposed', 'tried', 'accepted', 'budgetHit', 'kept', 'convIntents', 'noneProposed', 'noneTried', 'allNoneTried', 'allNoneAges', 'userTried', 'userKept', 'noConvTried', 'noConvKept', 'starts', 'refine'];
const withoutConv = (p) => Object.fromEntries(Object.entries(p).filter(([x]) => x !== 'conv'));

// A fresh world with sizing on (or off) and the state set; `plan(opts, test)` is computeCliffPlan on a context built after the state
// (`test`: fields over the context's test switches, through newRunContext); `applied(plan)` is that plan's `apply` run measured as
// computeCliffPlan measures a candidate (the endValue score is the value).
// `brackets`: a per-age bracket map (optimizerState.rothBracketByAge, written before any context is built); `bracketSearchOff`: the
// cliff plan's bracket search off (testHooks.testBracketSearchOff), as an applied schedule over a conversion age once left it.
async function setup(patch, { sizingOn = true, brackets = null, bracketSearchOff = false } = {}) {
  const w = await pickedWorld();
  const { testHooks } = await w.load('us/core/test-hooks.js');
  testHooks.testConvSizingOff = !sizingOn;
  if (bracketSearchOff) testHooks.testBracketSearchOff = true;
  await w.setState({ ...PRE_STEP6_BOND, bondYears: 5, ...patch }); // pinned at the old default of 5 reserve years: these households were picked and recorded at it (bond reserve Step 0b); the other bond settings before Step 6 (bond reserve Step 6)
  if (brackets) (await w.load('us/core/optimizer-state.js')).optimizerState.rothBracketByAge = brackets;
  const { computeCliffPlan, runProjection } = await w.load('us/core/projection/run-projection.js');
  const { newRunContext } = await w.load('shared/core/projection/run-context.js');
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
  const { US_OBJECTIVES } = await w.load('us/core/optimizer/objectives.js');
  const { greedyAccepts } = await w.load('us/core/cliff-plan/solver.js');
  const plan = async (opts, test = null) => {
    const ctx = await w.ctx();
    return computeCliffPlan(test ? newRunContext({ ...ctx, test: { ...ctx.test, ...test } }) : ctx, opts);
  };
  const applied = async (p) => {
    const ctx = await w.ctx(),
      at = (planMode, pl) => newRunContext({ inputs: ctx.inputs, taxYear: ctx.taxYear, taxFactors: null, plan: pl, planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
    const sim = runProjection(at('apply', p), { mode: STANDARD_MODE, source: standardYearSource(ctx.inputs), retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB });
    const value = US_OBJECTIVES.endValue.value(at('off', null), sim);
    return { depletedAge: sim.depletedAge, homeDrawAge: sim.homeDrawAge, value, score: value };
  };
  return { w, plan, applied, greedyAccepts };
}
// The report without `sized` (a copy).
const withoutSized = (report) => {
  const { sized, ...rest } = report;
  return rest;
};

it("leverPassStands by hand: the lever pass stands, or its walk plan stood and toggle off's improved plan is earlier", async () => {
  const w = await pickedWorld();
  const { leverPassStands } = await w.load('us/core/cliff-plan/solver.js');
  const m = (depletedAge, homeDrawAge, score = 100, n = 0) => ({ depletedAge, homeDrawAge, score, n });
  // the lever pass beats toggle off's: it stands (whatever the walks)
  c.expect(leverPassStands(m(91, 86), m(90, 86), m(89, 85), m(90, 86))).toBe(true);
  // neither stands: the lever walk (90, 85) did not beat toggle off's walk (90, 86)
  c.expect(leverPassStands(m(90, 85), m(90, 86), m(90, 85), m(90, 86))).toBe(false);
  // the I1 case: the lever walk stood (90, 85 against 89, 85), and toggle off's improved plan (89, 87) runs out earlier than it
  c.expect(leverPassStands(m(90, 85), m(89, 87), m(90, 85), m(89, 85))).toBe(true);
  // the walks stood, but toggle off's improved plan (91, 86) dominates the lever walk (90, 85): the fallback is no earlier
  c.expect(leverPassStands(m(90, 85), m(91, 86), m(90, 85), m(89, 85))).toBe(false);
  // the walks stood, toggle off's improved plan (91, 84) runs out later but first draws on the house earlier than the lever walk
  c.expect(leverPassStands(m(90, 85), m(91, 84), m(90, 85), m(89, 85))).toBe(true);
  // null is never, the latest: the lever walk never runs out, toggle off's improved plan (95, 90) does
  c.expect(leverPassStands(m(null, 85), m(95, 90), m(null, 85), m(95, 85))).toBe(true);
  // equal ages: the $1 rule of planCandidateBetter (then fewer intents), as leverPlanStands gives it
  c.expect(leverPassStands(m(90, 85, 101.01), m(90, 85, 100), m(90, 85, 100), m(90, 85, 100))).toBe(true);
  c.expect(leverPassStands(m(90, 85, 101), m(90, 85, 100), m(90, 85, 100), m(90, 85, 100))).toBe(false);
  c.expect(leverPassStands(m(90, 85, 101, 1), m(90, 85, 100, 2), m(90, 85, 100), m(90, 85, 100))).toBe(true);
});

it('greedyAccepts by hand: no earlier depletion or first home draw, then later on either or a score more than $1 above', async () => {
  const w = await pickedWorld();
  const { greedyAccepts } = await w.load('us/core/cliff-plan/solver.js');
  const m = (depletedAge, homeDrawAge, score) => ({ depletedAge, homeDrawAge, score });
  // equal ages: exactly $1 above is not enough, $1.01 is
  c.expect(greedyAccepts(m(null, null, 101), m(null, null, 100))).toBe(false);
  c.expect(greedyAccepts(m(null, null, 101.01), m(null, null, 100))).toBe(true);
  c.expect(greedyAccepts(m(null, null, 100), m(null, null, 100))).toBe(false);
  // a later depletion or first home draw wins at a lower score; null is never, the latest
  c.expect(greedyAccepts(m(86, null, 50), m(85, null, 100))).toBe(true);
  c.expect(greedyAccepts(m(null, null, 50), m(85, null, 100))).toBe(true);
  c.expect(greedyAccepts(m(85, 80, 50), m(85, 79, 100))).toBe(true);
  c.expect(greedyAccepts(m(85, null, 50), m(85, 79, 100))).toBe(true);
  // an earlier depletion or first home draw never wins, whatever the score or the other age
  c.expect(greedyAccepts(m(84, null, 1e9), m(85, null, 100))).toBe(false);
  c.expect(greedyAccepts(m(85, null, 1e9), m(null, null, 100))).toBe(false);
  c.expect(greedyAccepts(m(null, 78, 1e9), m(85, 79, 100))).toBe(false);
  c.expect(greedyAccepts(m(90, 78, 1e9), m(85, null, 100))).toBe(false);
});

it('the pass on the gap households and the two-return couple at 75 and 100: its counts, the keep rule, and kept plans', async () => {
  const keeps = [];
  let secondWalkRan = 0;
  for (const [name, patch] of GAPS) {
    const off = await (await setup(patch, { sizingOn: false })).plan();
    const { plan, applied, greedyAccepts } = await setup(patch);
    const on = await plan();
    const s = on.report.sized,
      u = off.report.candidates[off.report.keptIndex],
      k = on.report.candidates[on.report.keptIndex];
    c.expect(off.report.sized, name).toBe(undefined);
    c.expect(Object.keys(s), name).toStrictEqual(SIZED_KEYS);
    c.expect(Object.keys(s.convIntents), name).toStrictEqual(['none', 'bracket', 'under', 'over']);
    // every shortlisted age is tried, up to the budget; a kept pass's ages are counted per kind (all zero when not kept). S2: the
    // none ages are tried after the shortlist with the budget left (tried counts both walks; budgetHit: an age of either list
    // left untried, so the budget is spent; else the whole shortlist was tried)
    c.expect(s.proposed > 0, name).toBe(true);
    c.expect(s.tried - s.noneTried, name).toBe(Math.min(s.proposed, 24));
    c.expect(s.budgetHit ? s.tried === 24 : s.tried - s.noneTried === s.proposed && s.noneTried <= s.noneProposed, name).toBe(true);
    // S2 (Task 6 review M3): with the budget not hit, the second walk ran on the none ages the first walk left (an age already in
    // conv is skipped, so noneTried can be below noneProposed); the loop end checks it ran somewhere
    if (!s.budgetHit && s.noneTried > 0) secondWalkRan++;
    c.expect(s.accepted <= s.tried, name).toBe(true);
    // the kept conv holds the walks' accepted ages and the all-none candidate's (S3 Task 8e)
    c.expect(s.convIntents.none + s.convIntents.bracket + s.convIntents.under + s.convIntents.over, name).toBe(s.kept ? s.accepted + s.allNoneAges.length : 0);
    // the shortlist never holds none; S2's second walk can add one (a pin, not an invariant; conversion-none.test.js has a kept
    // none). The all-none candidate's ages are counted apart (S3 Task 8e). S3 (the ACA line caps only a year at or under it, PR 3
    // ruling 8): NY at 100's over-the-line years convert on the proposal run, and the second walk turned 4 of them off (0 before).
    // Re-measured for V232 (the fill counts the year's interest and dividends; the IRMAA cap's $1 margin): NY at 100 now keeps
    // five 12% bracket ages (58, 67-70) and no none age, so every household is back to 0
    c.expect(s.convIntents.none - s.allNoneAges.length, name).toBe(0);
    // never an earlier depletion or first home draw than the unsized plan
    c.expect(late(k.depletedAge) >= late(u.depletedAge), name).toBe(true);
    c.expect(late(k.homeDrawAge) >= late(u.homeDrawAge), name).toBe(true);
    if (!s.kept) {
      c.expect(on.plan.conv, name).toBe(null);
      continue;
    }
    keeps.push(name);
    const better = late(k.depletedAge) > late(u.depletedAge) || late(k.homeDrawAge) > late(u.homeDrawAge) || k.value > u.value + Math.max(1, 0.001 * Math.abs(u.value));
    c.expect(better, name).toBe(true);
    c.expect(Object.keys(on.plan.conv).length, name).toBe(s.accepted + s.allNoneAges.length);
    c.expect(k.conv, name).toBe(s.accepted + s.allNoneAges.length);
    // the kept plan through apply is the kept candidate
    const mk = await applied(on.plan);
    c.expect([mk.depletedAge, mk.homeDrawAge, mk.value], name).toStrictEqual([k.depletedAge, k.homeDrawAge, k.value]);
    // the all-none candidate's block removed whole: the kept plan beats the walk's own (S3 Task 8e: accepted only by greedyAccepts)
    if (s.allNoneAges.length) {
      const walkConv = Object.fromEntries(Object.entries(on.plan.conv).filter(([a]) => !s.allNoneAges.includes(Number(a))));
      const mw = await applied({ ...on.plan, conv: Object.keys(walkConv).length ? walkConv : null });
      c.expect(greedyAccepts(mw, mk), `${name} without the all-none block`).toBe(false);
    }
    // each kept age of the walks removed alone: the pass would not accept that plan over the kept one (it lowers the score or
    // delays nothing)
    for (const age of Object.keys(on.plan.conv).filter((a) => !s.allNoneAges.includes(Number(a)))) {
      const rest = { ...on.plan.conv };
      delete rest[age];
      const mr = await applied({ ...on.plan, conv: Object.keys(rest).length ? rest : null });
      // S1 plan changed (the fill counts the draw: TX at 100 keeps 22% where it kept 10%, 8 ages where it kept 5): the pass walks
      // the ages ascending and only adds, so its first age (65, irmaa2) is accepted before the later ones make it worth less;
      // without it the plan scores $7,564 more. The one known exception; every other kept age still fails greedyAccepts. S3 (PR 3:
      // the rule, then Task 8d's probe) moved it: TX at 100 without 65 now fails greedyAccepts, and without 70 passes. V232 (the fill
      // counts the year's interest and dividends; the IRMAA cap's $1 margin) moved it back: without 65 (irmaa2) the plan scores
      // $6,665 more, and without 70 it fails
      const known = name === 'early ACA single (TX) 100' && age === '65';
      c.expect(greedyAccepts(mr, mk), `${name} without ${age}`).toBe(known);
    }
  }
  console.log(`conversion-plan: kept on ${keeps.length} of ${GAPS.length}: ${keeps.join('; ')}`);
  c.expect(secondWalkRan > 0).toBe(true);
  // at least one keeps (spec B0.11.6 I-2): NY at 75
  c.expect(keeps.length >= 1).toBe(true);
  c.expect(keeps.includes('couple 58, trad-heavy, ACA (NY) 75')).toBe(true);
});

it('a kept pass (NY at 75): appended to the candidates, keptIndex and the kept bracket entry name it, the plan carries conv', async () => {
  const off = await (await setup(NY, { sizingOn: false })).plan();
  const { w, plan } = await setup(NY);
  const on = await plan();
  const s = on.report.sized,
    u = off.report.candidates[off.report.keptIndex],
    k = on.report.candidates[on.report.keptIndex];
  c.expect(s.kept).toBe(true);
  c.expect(late(k.depletedAge) >= late(u.depletedAge)).toBe(true);
  c.expect(late(k.homeDrawAge) >= late(u.homeDrawAge)).toBe(true);
  // the unsized candidates are kept as they were, the kept sized one is appended and named; it holds the unsized best's intents
  c.expect(on.report.candidates.slice(0, -1)).toStrictEqual(off.report.candidates);
  c.expect(on.report.keptIndex).toBe(on.report.candidates.length - 1);
  c.expect(on.report.kept).toBe(off.report.kept);
  c.expect([k.family, k.intents]).toStrictEqual([u.family, u.intents]);
  c.expect(k.conv).toBe(s.accepted + s.allNoneAges.length);
  c.expect(on.report.keptBracket).toBe(off.report.keptBracket);
  const e = on.report.brackets.find((x) => x.bracket === on.report.keptBracket);
  c.expect([e.family, e.intents, e.depletedAge, e.homeDrawAge, e.value, e.cost]).toStrictEqual([k.family, k.intents, k.depletedAge, k.homeDrawAge, k.value, k.cost]);
  // the other brackets' entries are unchanged
  c.expect(on.report.brackets.filter((x) => x.bracket !== on.report.keptBracket)).toStrictEqual(off.report.brackets.filter((x) => x.bracket !== off.report.keptBracket));
  // the plan is the unsized plan with the accepted targets
  c.expect(withoutConv(on.plan)).toStrictEqual(withoutConv(off.plan));
  c.expect(off.plan.conv).toBe(null);
  c.expect(Object.keys(on.plan.conv).length).toBe(s.accepted + s.allNoneAges.length);
  // the summary names the sized conversions
  const { cliffPlanSummary } = await w.load('us/core/cliff-plan/planning.js');
  c.expect(cliffPlanSummary(on.plan, on.report).endsWith(' (tax-aware sizing).')).toBe(true);
});

it("the run budget (ctx.test.convRunBudget = 1): one apply run, the budget hit, at most one of the walk's targets", async () => {
  const { plan } = await setup(NY);
  const full = await plan();
  const one = await plan({}, { convRunBudget: 1 });
  const s = one.report.sized;
  c.expect(full.report.sized.proposed >= 2).toBe(true);
  c.expect(s.proposed).toBe(full.report.sized.proposed);
  c.expect(s.tried).toBe(1);
  c.expect(s.budgetHit).toBe(true);
  c.expect(s.accepted <= 1).toBe(true);
  // S3 Task 8e: the all-none candidate runs outside the budget; its ages are apart from the walk's own target
  c.expect(one.plan.conv === null || Object.keys(one.plan.conv).length - s.allNoneAges.length <= 1).toBe(true);
  // the default (null) is the full budget
  c.expect(await plan({}, { convRunBudget: null })).toStrictEqual(full);
});

it("not kept (the CA couple at 75 and 100): the plan and report are the switch-off call's apart from report.sized", async () => {
  for (const [name, patch] of CAS) {
    const off = await (await setup(patch, { sizingOn: false })).plan();
    const on = await (await setup(patch)).plan();
    const s = on.report.sized;
    c.expect(Object.keys(s), name).toStrictEqual(SIZED_KEYS);
    c.expect(s.kept, name).toBe(false);
    c.expect(on.plan, name).toStrictEqual(off.plan);
    c.expect(withoutSized(on.report), name).toStrictEqual(off.report);
  }
});

it('the deferred pass: search: false never runs the pass (no report.sized, the same engine counters as the unsized call)', async () => {
  const counters = async (sizingOn, opts) => {
    const { w, plan } = await setup(TX, { sizingOn });
    const ctx = await w.ctx();
    const before = JSON.stringify(ctx.stats.plan) + JSON.stringify(ctx.stats.magi);
    const out = await plan(opts);
    const after = JSON.stringify(ctx.stats.plan) + JSON.stringify(ctx.stats.magi);
    return { out, before: JSON.parse('[' + before.replace('}{', '},{') + ']'), after: JSON.parse('[' + after.replace('}{', '},{') + ']') };
  };
  const delta = ({ before, after }) => after.map((o, i) => Object.fromEntries(Object.keys(o).map((k) => [k, o[k] - before[i][k]])));
  const lightOn = await counters(true, { search: false }),
    lightOff = await counters(false, { search: false }),
    fullOn = await counters(true, {});
  c.expect('sized' in lightOn.out.report).toBe(false);
  c.expect(lightOn.out).toStrictEqual(lightOff.out);
  c.expect(delta(lightOn)).toStrictEqual(delta(lightOff));
  // no sized year ran in the light call; the full call's proposal run did size years (choose counts its sized years)
  c.expect(delta(lightOn)[0].convYears).toBe(0);
  c.expect(delta(fullOn)[0].convYears > 0).toBe(true);
  // the light plan is not final while the pass is still to run
  c.expect(lightOn.out.report.searched).toBe(false);
  c.expect(fullOn.out.report.searched).toBe(true);
});

it('a partly pinned window (a bracket map) still sizes (sizingApplies, C8); a fully pinned one does not, and its light plan is final', async () => {
  // TX converts 55-74 at 75: a bracket map at 55-60 leaves 61-74 to size; one at every window age leaves none
  const part = new Map([55, 56, 57, 58, 59, 60].map((a) => [a, 22]));
  const full = new Map(Array.from({ length: 20 }, (_, i) => [55 + i, 22]));
  const off = { bracketSearchOff: true };
  const P = await (await setup(TX, { ...off, brackets: part })).plan();
  c.expect(P.report.sized !== undefined).toBe(true);
  c.expect(P.report.sized.proposed > 0).toBe(true);
  const L = await (await setup(TX, { ...off, brackets: part })).plan({ search: false });
  c.expect(L.report.searched).toBe(false);
  const F = await (await setup(TX, { ...off, brackets: full })).plan();
  c.expect(F.report.sized).toBe(undefined);
  const FL = await (await setup(TX, { ...off, brackets: full })).plan({ search: false });
  c.expect(FL.report.searched).toBe(true);
});

it('a stored plan carrying conv: it passes the guard, survives normalizeState, is the plan used when it ties, and loses when worse', async () => {
  const { w, plan } = await setup(TX);
  const { isValidStoredPlan, makePlan } = await w.load('us/core/cliff-plan/plan-shape.js');
  const store = await w.load('shared/core/store.js');
  const auto = await plan();
  // the TX pass is kept (revision 2, Task R2): the automatic plan carries the accepted targets
  c.expect(auto.report.sized.kept).toBe(true);
  const conv = auto.plan.conv;
  c.expect(Object.keys(conv).length).toBe(auto.report.sized.accepted);
  const envelope = (p) => ({ v: 1, plan: p, objective: 'endValue', mult: null, madeFor: 'test', taxYear: 2026, summary: { gain: 0, success: { hist: [null, null], mc: [null, null] } } });
  const p = makePlan({ ...auto.plan });
  const sp = envelope(p);
  c.expect(isValidStoredPlan(sp)).toBe(true);
  await w.setState({ ...TX, storedPlan: sp });
  c.expect(store.state.storedPlan).toStrictEqual(sp);
  const planned = await plan();
  c.expect(planned.report.stored.depletedAge).toBe(null);
  // the automatic plan's own targets: the stored plan ties it and is the plan used, carrying them
  c.expect([planned.report.stored.used, planned.report.stored.reason]).toStrictEqual([true, 'tie']);
  c.expect(planned.plan).toBe(store.state.storedPlan.plan);
  c.expect(planned.plan.conv).toStrictEqual(conv);
  // a well-formed stored plan that converts nothing at every window age (55-74) loses on the score: the automatic plan is used
  const none = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [55 + i, 'none']));
  const worse = envelope(makePlan({ ...auto.plan, conv: none }));
  c.expect(isValidStoredPlan(worse)).toBe(true);
  await w.setState({ ...TX, storedPlan: worse });
  c.expect(store.state.storedPlan).toStrictEqual(worse);
  const lost = await plan();
  c.expect([lost.report.stored.used, lost.report.stored.reason]).toStrictEqual([false, 'score']);
  c.expect(lost.report.stored.value < auto.report.candidates[auto.report.keptIndex].value).toBe(true);
  c.expect(lost.plan).toStrictEqual(auto.plan);
  // a malformed conv drops the stored plan, not the state
  await w.setState({ ...TX, storedPlan: { ...sp, plan: { ...p, conv: { 60: 'b23' } } } });
  c.expect(store.state.storedPlan).toBe(null);
  c.expect(store.state.ageA).toBe(55);
});

it('the summary: the sized clause by runs of equal targets, per-return targets, the not-kept clause, a sizing-only plan', async () => {
  const w = await pickedWorld();
  const { cliffPlanSummary } = await w.load('us/core/cliff-plan/planning.js');
  const { makePlan } = await w.load('us/core/cliff-plan/plan-shape.js');
  const conv = {};
  for (const a of [62, 63, 64, 65]) conv[a] = 'b24';
  for (const a of [66, 67, 68, 69, 70]) conv[a] = { id: 'irmaa2', ret: 'H', side: 'under' };
  for (const a of [71, 72, 73, 74]) conv[a] = 'none';
  const intents = { 58: { kind: 'under', line: 'aca400', ret: 'H' }, 59: { kind: 'under', line: 'aca400', ret: 'H' } };
  // report.sized's shape (the summary reads only `kept`)
  const sz = (kept) => ({ proposed: 1, tried: 1, accepted: kept ? 1 : 0, budgetHit: false, kept, convIntents: { none: 0, bracket: kept ? 1 : 0, under: 0, over: 0 } });
  const report = (sized, extra = {}) => ({ candidates: [], kept: 'all', keptIndex: 0, brackets: [{ bracket: 22 }], keptBracket: 22, searched: true, ...(sized ? { sized } : {}), ...extra });
  const SIZED = ' Conversions: the top of the 24% bracket at 62-65; just under IRMAA tier 2 at 66-70; none at 71-74 (tax-aware sizing).';
  // a plan whose only lever is sizing (the no-steering return)
  c.expect(cliffPlanSummary(makePlan({ bracket: 22, bracketFrom: 22, conv }), report(sz(true)))).toBe('Cliff plan: no steering helps this plan.' + SIZED);
  // after the cliff clauses
  c.expect(cliffPlanSummary(makePlan({ intents, family: 'all', bracket: 22, bracketFrom: 22, conv }), report(sz(true)))).toBe('Cliff plan: stay under the ACA 400% line at 58-59.' + SIZED);
  // with the bracket clause (more than one bracket searched): one merged clause (R5 I-3)
  const RUNS = 'the top of the 24% bracket at 62-65; just under IRMAA tier 2 at 66-70; none at 71-74 (tax-aware sizing).';
  c.expect(cliffPlanSummary(makePlan({ bracket: 22, bracketFrom: 22, conv }), report(null, { brackets: [{ bracket: 22 }, { bracket: 24 }] }))).toBe('Cliff plan: no steering helps this plan. Conversions: your 22% bracket (no other flat bracket does better), sized by year: ' + RUNS);
  c.expect(cliffPlanSummary(makePlan({ bracket: 24, bracketFrom: 22, conv }), report(null, { brackets: [{ bracket: 22 }, { bracket: 24 }], keptBracket: 24 }))).toBe('Cliff plan: no steering helps this plan. Conversions: the cliff plan uses the 24% bracket, not your 22%, within your conversion ages, sized by year: ' + RUNS);
  // an applied plan: merged with its bracket clause; made for another setting (apply does not follow its targets), no sizing clause
  const stored = (bracketHonoured) => ({ stored: { used: true, converts: true, bracketHonoured } });
  c.expect(cliffPlanSummary(makePlan({ bracket: 24, bracketFrom: 22, conv }), stored(true))).toBe('Applied plan: no steering. Conversions: the applied plan uses the 24% bracket, sized by year: ' + RUNS);
  c.expect(cliffPlanSummary(makePlan({ bracket: 22, bracketFrom: 22, conv }), stored(true))).toBe('Applied plan: no steering. Conversions: ' + RUNS);
  c.expect(cliffPlanSummary(makePlan({ bracket: 24, bracketFrom: 22, conv }), stored(false))).toBe('Applied plan: no steering.');
  // per-return targets, and a gap in the ages splits a run
  const perRet = { 60: { id: 'aca400', ret: 'A', side: 'under' }, 61: { id: 'aca400', ret: 'A', side: 'under' }, 62: { id: 'aca400', ret: 'B', side: 'under' }, 64: { id: 'acaFloor', ret: 'H', side: 'over' } };
  c.expect(cliffPlanSummary(makePlan({ conv: perRet }), null)).toBe("Cliff plan: no steering helps this plan. Conversions: just under the ACA 400% line (Partner A's return) at 60-61; just under the ACA 400% line (Partner B's return) at 62; just over the ACA credit floor at 64 (tax-aware sizing).");
  // the track ran and was not kept
  c.expect(cliffPlanSummary(makePlan({ intents, family: 'all', bracket: 22, bracketFrom: 22 }), report(sz(false)))).toBe("Cliff plan: stay under the ACA 400% line at 58-59. Conversions: the plan's bracket (tax-aware sizing found nothing better).");
  // the track ran and was not kept, with a bracket clause: one merged clause
  const two = [{ bracket: 22 }, { bracket: 24 }];
  c.expect(cliffPlanSummary(makePlan({ bracket: 24, bracketFrom: 22 }), report(sz(false), { brackets: two, keptBracket: 24 }))).toBe('Cliff plan: no steering helps this plan. Conversions: the cliff plan uses the 24% bracket, not your 22%, within your conversion ages; tax-aware sizing found nothing better.');
  c.expect(cliffPlanSummary(makePlan({ bracket: 22, bracketFrom: 22 }), report(sz(false), { brackets: two }))).toBe('Cliff plan: no steering helps this plan. Conversions: your 22% bracket (no other flat bracket does better; tax-aware sizing found nothing better).');
  // conv null and no track: today's strings
  c.expect(cliffPlanSummary(makePlan({ intents, family: 'all', bracket: 22, bracketFrom: 22 }), report(null))).toBe('Cliff plan: stay under the ACA 400% line at 58-59.');
  c.expect(cliffPlanSummary(makePlan({}), null)).toBe('Cliff plan: no steering helps this plan.');
  // the conversion start search's sentence: a kept start prints it after the conversions clause (not for an applied plan, nor when no start was kept)
  const START = ' Conversion start ages searched: starting at 58 did best.';
  const withStarts = (starts) => report(sz(true), { sized: { ...sz(true), starts } });
  c.expect(cliffPlanSummary(makePlan({ bracket: 22, bracketFrom: 22, conv }), withStarts({ mode: 'quick', ages: [], tried: [], runs: 2, kept: 58 }))).toBe('Cliff plan: no steering helps this plan.' + SIZED + START);
  c.expect(cliffPlanSummary(makePlan({ intents, family: 'all', bracket: 22, bracketFrom: 22, conv }), withStarts({ mode: 'quick', ages: [], tried: [], runs: 2, kept: 58 }))).toBe('Cliff plan: stay under the ACA 400% line at 58-59.' + SIZED + START);
  c.expect(cliffPlanSummary(makePlan({ bracket: 22, bracketFrom: 22, conv }), withStarts({ mode: 'quick', ages: [], tried: [], runs: 2, kept: null }))).toBe('Cliff plan: no steering helps this plan.' + SIZED);
  // an applied plan (report.stored.used) whose report carries a kept start: no start sentence
  c.expect(cliffPlanSummary(makePlan({ bracket: 22, bracketFrom: 22, conv }), { ...withStarts({ mode: 'quick', ages: [], tried: [], runs: 2, kept: 58 }), stored: { used: true, converts: true, bracketHonoured: true } })).toBe('Applied plan: no steering. Conversions: ' + RUNS);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  // revision 2 (Task R2): the whole-run pass (6 of 8 gap runs keep, each kept age removed alone), the budget, CA not kept, the
  // stored plan that loses
  // the total counts the kept gap households' checks; 220 after the 5b surplus-year refill (two-return @100 no longer keeps);
  // 217 after B0.11.10's forced pick (TX at 100, NY at 75 and two-return at 75 each keep one age fewer); 229 after S1 (the fill
  // counts the draw: kept ages 27 -> 35, TX 75 +1, two-return 75 +1, TX 100 5 -> 8, NY 100 1 -> 4); 230 after the S2 finish (one check that the second walk ran); 216 after S3 (PR 3: the rule and the probe change
  // the gap households' kept ages, NY 100 keeping 4 'none' ages); 225 with Task 8e's nine leverPassStands checks by hand;
  // 232 with the New York 2027-2032 rate cut (V1: lower New York rates from 2027 let its gap households keep three more ages);
  // 233 in V232 (the fill counts the year's interest and dividends, the IRMAA cap's $1 margin: kept ages TX 75 10, NY 75 5,
  // TX 100 8, NY 100 5, one more in all)
  expect(c.total).toBe(233);
});
