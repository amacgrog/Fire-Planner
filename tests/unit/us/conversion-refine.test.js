// The conversion refinement sweep (plan 2026-12-16-conversion-refine-sweep.md, Task 1): at the end of the start search, a coordinate
// sweep over the sizable ages of the final plan's `conv` (refineTargets' targets per age, one `apply` run each, greedyAccepts per
// trial), kept only by bracketCandidateBetter over the plan it started from. Off by default (REFINE_QUICK and REFINE_THOROUGH
// false); computeCliffPlan's `refine` option turns it on. Task 1 runs it only without the withdrawal-order levers. `R` is household
// R, a made-up household (tests/unit/helpers/refine-household.json: MFJ, IL, A 36 retiring at 47, B 37 retiring at 40, renting,
// ACA and Medicaid on, guard and mix on, conversions at 10%, the window 43-68, Quick start search). `RM` is R with the mix off (no
// levers), where the sweep runs. Engine outputs are compared between runs in one process.
// Test (g), the invariant (a kept sweep never leaves noConvKept set; the summary never says "Conversions: none" for a converting
// plan), is checked on every planning the file makes (check). No household here keeps the sweep from a no-conversion start.
// Moved by the controller's ruling (2026-12-16): on RM the sweep's greedy walk gains about 0.064%, below bracketCandidateBetter's
// 0.1% keep margin, so test (c) asserts that the sweep ran and was not kept (the plan of refine false); the prototype's kept plan
// (+0.15%) is R with the mix on, the lever case, so test (f) (the plan's own apply run reproduces the kept candidate) moves to Task 2.
import { it, expect, afterAll } from 'vitest';
import { readFileSync } from 'fs';
import { world } from '../helpers/world.js';
import { scanHouseholds } from '../helpers/scan-grid.mjs';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const late = (x) => (x === null ? Infinity : x);
// Household R (tests/unit/helpers/refine-household.json).
const R = JSON.parse(readFileSync(new URL('../helpers/refine-household.json', import.meta.url), 'utf8'));
const RM = { ...R, withdrawalMixEnabled: false };
// 6 default-mode scan-grid households with conversions on (every 64th of 384), plus R (as conversion-start-search.test.js's GRID).
const GRID = scanHouseholds({ conversions: true, mode: 'default' }).filter((_, i) => i % 64 === 0).map((x) => [x.name, x.patch]).concat([['R', R]]);
// Market scenario (tests/unit/shared/run-source.test.js's crash shape): a 75% fall over two years and a full recovery over two.
const crashAt = (age) => ({ kind: 'crash', order: 'bucket', crashes: [{ age, drop: 75, fallYears: 2, recoverPct: 100, recoverYears: 2, inflation: 30, bondReturn: 20 }] });

// A fresh world with `patch` set; `refine` and `levers` (each passed to computeCliffPlan only when given, so undefined leaves the
// option out); `test`: fields over the context's test switches (through newRunContext). `out` is computeCliffPlan (search on), `k`
// its kept candidate, `applied(p)` p's `apply` run through runSourceFor, measured as computeCliffPlan measures a candidate (the
// endValue score is the value), with its rows; `summary` is cliffPlanSummary of the planning.
async function planned(patch, { refine, levers, test = null } = {}) {
  const w = await world();
  await w.setState(patch);
  const { computeCliffPlan, runProjection } = await w.load('us/core/projection/run-projection.js');
  const { newRunContext } = await w.load('shared/core/projection/run-context.js');
  const { runSourceFor, pricingContextFor } = await w.load('shared/core/projection/run-source.js');
  const { US_OBJECTIVES } = await w.load('us/core/optimizer/objectives.js');
  const { cliffPlanSummary } = await w.load('us/core/cliff-plan/planning.js');
  const ctx0 = await w.ctx(),
    ctx = test ? newRunContext({ ...ctx0, test: { ...ctx0.test, ...test } }) : ctx0;
  const opts = {};
  if (refine !== undefined) opts.refine = refine;
  if (levers !== undefined) opts.levers = levers;
  const out = computeCliffPlan(ctx, opts);
  const applied = (p) => {
    const at = (planMode, pl) => newRunContext({ inputs: ctx.inputs, taxYear: ctx.taxYear, taxFactors: null, plan: pl, planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
    const r = runSourceFor(at('apply', p)),
      sim = runProjection(r.ctx, { mode: r.mode, source: r.source, retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB });
    const value = US_OBJECTIVES.endValue.value(pricingContextFor(at('off', null)), sim);
    return { depletedAge: sim.depletedAge, homeDrawAge: sim.homeDrawAge, value, rows: sim.rows };
  };
  return { w, out, k: out.report.candidates[out.report.keptIndex], applied, summary: cliffPlanSummary(out.plan, out.report) };
}
// Test (g): the invariant on one planning (two checks).
const check = (p, msg) => {
  const sized = p.out.report.sized;
  c.expect(!(sized.refine.kept && sized.noConvKept), msg + ' refine kept and noConvKept').toBe(true);
  const converts = p.out.plan.conv !== null && Object.values(p.out.plan.conv).some((t) => t !== 'none');
  c.expect(converts && p.summary.includes('Conversions: none'), msg + ' summary: ' + p.summary).toBe(false);
};
// One planning's plain figures (its kept candidate, plan and report.sized), planned once per file and shared between the tests
// that compare the same plannings (each planning a fresh world, checked once; only plain figures are kept, no module).
// Shuffle-safe: filled on first use.
const memo = new Map();
async function keptOf(name, patch, opts = {}) {
  const key = name + '|' + JSON.stringify(opts);
  if (!memo.has(key)) {
    const p = await planned(patch, opts);
    check(p, key);
    memo.set(key, { k: { depletedAge: p.k.depletedAge, homeDrawAge: p.k.homeDrawAge, value: p.k.value }, plan: p.out.plan, sized: p.out.report.sized });
  }
  return memo.get(key);
}
// Neither age of `a` earlier than `b`'s; with both equal, `a`'s value no lower (three checks).
const noWorse = (a, b, msg) => {
  c.expect(late(a.depletedAge) >= late(b.depletedAge), msg + ' run-out').toBe(true);
  c.expect(late(a.homeDrawAge) >= late(b.homeDrawAge), msg + ' home draw').toBe(true);
  const equal = late(a.depletedAge) === late(b.depletedAge) && late(a.homeDrawAge) === late(b.homeDrawAge);
  c.expect(!equal || a.value >= b.value, msg + ' value').toBe(true);
};

const M = { id: 'medicaid', ret: 'H', side: 'over' },
  N = { id: 'acaFloor', ret: 'H', side: 'over' };
const TABLE = [
  [[undefined, 10, []], ['none', 'b12']],
  [[undefined, 22, []], ['b12', 'b24', 'none']],
  [['b12', 10, [M]], ['b10', 'b22', M, null]],
  [['none', 22, [M]], ['b10', M, null]],
  [[M, 22, [M, N]], ['none', 'b22', N, null]],
  [['b35', 10, []], ['b32', null]],
];

it('(a) refineTargets: the try order per kind of current target', async () => {
  const w = await world();
  const { refineTargets } = await w.load('us/core/cliff-plan/solver.js');
  for (const [args, want] of TABLE) c.expect(refineTargets(...args), JSON.stringify(args)).toStrictEqual(want);
});

it('(b) refineTargets: only the plan\'s own lines, never current, null exactly when current is set, no duplicates', async () => {
  const w = await world();
  const { refineTargets } = await w.load('us/core/cliff-plan/solver.js');
  for (const [args] of TABLE) {
    const [current, , lines] = args,
      got = refineTargets(...args),
      msg = JSON.stringify(args),
      keys = got.map((t) => JSON.stringify(t));
    c.expect(got.every((t) => t === null || typeof t === 'string' || lines.some((l) => JSON.stringify(l) === JSON.stringify(t))), msg + ' lines').toBe(true);
    c.expect(current !== undefined && keys.includes(JSON.stringify(current)), msg + ' current').toBe(false);
    c.expect(got.includes(null), msg + ' null').toBe(current !== undefined);
    c.expect(new Set(keys).size, msg + ' duplicates').toBe(keys.length);
  }
});

it('(c) R with the mix off: the sweep runs and keeps nothing, the plan of refine false', async () => {
  const on = await keptOf('RM', RM, { refine: true }),
    off = await keptOf('RM', RM, { refine: false });
  const r = on.sized.refine;
  c.expect(r.runs > 0, JSON.stringify(r)).toBe(true);
  c.expect(r.kept).toBe(false);
  c.expect(r.via).toBe('none');
  c.expect(r.ages).toStrictEqual([]);
  c.expect(on.plan).toStrictEqual(off.plan);
});

it('(d) R with refine false: the default report, and the plan of a planning with the option left out', async () => {
  const off = await keptOf('R', R, { refine: false }),
    dflt = await keptOf('R', R, {});
  c.expect(off.sized.refine).toStrictEqual({ runs: 0, accepted: 0, kept: false, ages: [], budgetHit: false, via: 'none' });
  c.expect(off.plan).toStrictEqual(dflt.plan);
});

it('(e) R with the start search off: no sweep run, the plan of refine false', async () => {
  const S = { ...R, rothConvStartSearch: 'off' };
  const on = await keptOf('R/off', S, { refine: true }),
    off = await keptOf('R/off', S, { refine: false });
  c.expect(on.sized.refine.runs).toBe(0);
  c.expect(on.plan).toStrictEqual(off.plan);
});

it('(h) report.sized has the same keys with refine true, false and the start search off', async () => {
  for (const [name, h] of [['R', R], ['RM', RM]]) {
    const t = await keptOf(name, h, { refine: true }),
      f = await keptOf(name, h, { refine: false }),
      o = await keptOf(name + '/off', { ...h, rothConvStartSearch: 'off' }, { refine: true });
    c.expect(Object.keys(t.sized), name).toStrictEqual(Object.keys(f.sized));
    c.expect(Object.keys(o.sized), name).toStrictEqual(Object.keys(f.sized));
    c.expect(Object.keys(f.sized).slice(-2), name).toStrictEqual(['starts', 'refine']);
  }
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  // (a) 6; (b) 24; (c) 5; (d) 2; (e) 2; (h) 6; check (g): 2 per planning, 8 plannings = 16
  expect(c.total).toBe(61);
});
