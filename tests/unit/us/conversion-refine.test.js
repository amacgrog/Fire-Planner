// The conversion refinement sweep (plan 2026-12-16-conversion-refine-sweep.md, Tasks 1 and 2): at the end of the start search, a
// coordinate sweep over the sizable ages of the final plan's `conv` (refineTargets' targets per age, one `apply` run each,
// greedyAccepts per trial), kept only by bracketCandidateBetter over the plan it started from. By default (computeCliffPlan's
// `refine` option null) it runs with a Thorough start search only (REFINE_THOROUGH true, REFINE_QUICK false: owner decision
// 2026-12-17, test (p)); the option true or false overrides that. With the withdrawal-order levers (Task 2) both toggle ends
// are swept (one sweep when they are one object) and the result is held by the toggle's rule (report.sized.refine.via: 'on', 'off',
// 'unrefined' or 'none'). `R` is household R, a made-up household (tests/unit/helpers/refine-household.json: MFJ, IL, A 36 retiring
// at 47, B 37 retiring at 40, renting, ACA and Medicaid on, guard and mix on, conversions at 10%, the window 43-68, Quick start
// search). `RM` is R with the mix off (no levers). `H` is household H (tests/unit/helpers/start-search-household.json, made up).
// Engine outputs are compared between runs in one process.
// Test (g), the invariant (a kept sweep never leaves noConvKept set; the summary never says "Conversions: none" for a converting
// plan), is checked on every planning the file makes (check). No household here keeps the sweep from a no-conversion start.
// Since the no-fallen-line rule (plan 2026-12-17-no-fallen-line-targets.md: a trial whose run leaves any line of its conv fallen
// back is refused; before it R's refined plan kept a Medicaid line at 55 that fell back): RM's sweep keeps a plan (+0.133%), and R
// with the mix on ends via 'off' (toggle off's refined plan, RM's). So test (c), a sweep that runs and keeps nothing, is the first
// scan-grid household with the mix off (Quick; (k)'s planning), and the kept-via-'on' case with two sweeps, tests (c-kept) and (n),
// is household R45: R with conversions from 45 (toggle on's refined plan is +0.21% over refine false, toggle off's keeps
// nothing; measured 2026-12-17). Test (f) stays on R (kept, via 'off').
// Test (n) forces the lever rule's later branches through ctx.test.refineCheck; test (o) reaches the 'off' branch on household W.
// "Never worse than refine false" is asserted by `via` (viaRule): unless via is 'off', against the same planning with refine
// false; with 'off', against the levers-off planning with refine true (the plan then is toggle off's refined plan).
// Fixtures near the keep margin: W reaches 'off' at about +0.113% (bracketCandidateBetter keeps above 0.1%), measured 2026-12-16 with
// conversions from 45; from 46 since V301 (test (o)).
// A later engine or tax-table change can flip it. To re-find a
// replacement, `npm run build` then `node tests/conversion_refine.js --sets work --budgets 128`: it lists the working-years
// households per `via` ('off', 'unrefined', and the kept toggle-off sweeps).
// Review 2026-12-17: (q) the sweep keeps no line target its year cannot carry (M1), (r) the start sentence after a kept sweep (M2),
// (s) the toggle check's fallback followed by a kept sweep and (t) the lifetimeCost objective (M3).
import { it, expect, afterAll } from 'vitest';
import { readFileSync } from 'fs';
import { world } from '../helpers/world.js';
import { scanHouseholds } from '../helpers/scan-grid.mjs';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const late = (x) => (x === null ? Infinity : x);
// A world with the Roth IRA income limit off: household R and its variants were picked before the limit (V304), pay into Roth IRAs over
// it, and these checks pin the search's own steps on them.
async function limitlessWorld() {
  const w = await world();
  (await w.load('us/core/test-hooks.js')).testHooks.testRothLimitOff = true;
  return w;
}
// Household R (tests/unit/helpers/refine-household.json).
const R = JSON.parse(readFileSync(new URL('../helpers/refine-household.json', import.meta.url), 'utf8'));
const RM = { ...R, withdrawalMixEnabled: false };
// Household H (tests/unit/helpers/start-search-household.json), with the Quick start search.
const H = { ...JSON.parse(readFileSync(new URL('../helpers/start-search-household.json', import.meta.url), 'utf8')), rothConvStartSearch: 'quick' };
// toggle off's planning of a mix-on household (as order-lever.test.js passes it)
const LEVERS_OFF = { order: false, split: false };
// 6 default-mode scan-grid households with conversions on (every 64th of 384), plus R (as conversion-start-search.test.js's GRID).
const GRID = scanHouseholds({ conversions: true, mode: 'default' }).filter((_, i) => i % 64 === 0).map((x) => [x.name, x.patch]).concat([['R', R]]);
// Market scenario (tests/unit/shared/run-source.test.js's crash shape): a 75% fall over two years and a full recovery over two.
const crashAt = (age) => ({ kind: 'crash', order: 'bucket', crashes: [{ age, drop: 75, fallYears: 2, recoverPct: 100, recoverYears: 2, inflation: 30, bondReturn: 20 }] });

// A fresh world with `patch` set; `refine` and `levers` (each passed to computeCliffPlan only when given, so undefined leaves the
// option out); `test`: fields over the context's test switches (through newRunContext). `out` is computeCliffPlan (search on), `k`
// its kept candidate, `applied(p)` p's `apply` run through runSourceFor, measured as computeCliffPlan measures a candidate (the
// endValue score is the value), with its rows; `summary` is cliffPlanSummary of the planning.
async function planned(patch, { refine, levers, objective, test = null } = {}) {
  const w = await limitlessWorld();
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
  if (objective !== undefined) opts.objective = objective;
  const out = computeCliffPlan(ctx, opts);
  const applied = (p) => {
    const at = (planMode, pl) => newRunContext({ inputs: ctx.inputs, taxYear: ctx.taxYear, taxFactors: null, plan: pl, planMode, overrides: ctx.overrides, stats: ctx.stats, test: ctx.test });
    const r = runSourceFor(at('apply', p)),
      sim = runProjection(r.ctx, { mode: r.mode, source: r.source, retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB });
    const price = pricingContextFor(at('off', null)),
      value = US_OBJECTIVES.endValue.value(price, sim),
      cost = US_OBJECTIVES.lifetimeCost.value(price, sim);
    return { depletedAge: sim.depletedAge, homeDrawAge: sim.homeDrawAge, value, cost, rows: sim.rows };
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
  // the options in key order, so { refine, test } and { test, refine } are one planning
  const key = name + '|' + JSON.stringify(Object.keys(opts).sort().map((o) => [o, opts[o]]));
  if (!memo.has(key)) {
    const p = await planned(patch, opts);
    check(p, key);
    const a = p.applied(p.out.plan);
    memo.set(key, { k: { depletedAge: p.k.depletedAge, homeDrawAge: p.k.homeDrawAge, value: p.k.value, cost: p.k.cost }, app: { depletedAge: a.depletedAge, homeDrawAge: a.homeDrawAge, value: a.value, cost: a.cost }, plan: p.out.plan, sized: p.out.report.sized });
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

// The two ages of `a` no earlier than `b`'s (two checks; the toggle's guarantee, as conversion-start-search.test.js compares it).
const agesNoEarlier = (a, b, msg) => {
  c.expect(late(a.depletedAge) >= late(b.depletedAge), msg + ' run-out').toBe(true);
  c.expect(late(a.homeDrawAge) >= late(b.homeDrawAge), msg + ' home draw').toBe(true);
};
// "Never worse than refine false", by `via` (three checks): `got` is keptOf(name, patch, { ...opts, refine: true }).
const viaRule = async (name, patch, opts, got) => {
  const ref = got.sized.refine.via === 'off' ? await keptOf(name, patch, { ...opts, refine: true, levers: LEVERS_OFF }) : await keptOf(name, patch, { ...opts, refine: false });
  noWorse(got.k, ref.k, name + ' via ' + got.sized.refine.via);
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
  const w = await limitlessWorld();
  const { refineTargets } = await w.load('us/core/cliff-plan/solver.js');
  for (const [args, want] of TABLE) c.expect(refineTargets(...args), JSON.stringify(args)).toStrictEqual(want);
});

it('(b) refineTargets: only the plan\'s own lines, never current, null exactly when current is set, no duplicates', async () => {
  const w = await limitlessWorld();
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

it('(c) the first scan-grid household with the mix off: the sweep runs and keeps nothing, the plan of refine false', async () => {
  const [name, patch] = GRID[0],
    p = { ...patch, rothConvStartSearch: 'quick', withdrawalMixEnabled: false };
  const on = await keptOf(name + '/k', p, { refine: true }),
    off = await keptOf(name + '/k', p, { refine: false });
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

// (p) The default per start search mode (owner decision 2026-12-17): with `refine` left out, Thorough runs the sweep (the planning
// of refine true) and Quick does not (the default report and, by (d), the plan of refine false). R is a Quick household.
it('(p) the default: Thorough runs the sweep, Quick does not', async () => {
  const T = { ...R, rothConvStartSearch: 'thorough' };
  const tDflt = await keptOf('R/thorough', T, {}),
    tOn = await keptOf('R/thorough', T, { refine: true });
  c.expect(tDflt.sized.refine.runs > 0, JSON.stringify(tDflt.sized.refine)).toBe(true);
  c.expect(tDflt.sized.refine).toStrictEqual(tOn.sized.refine);
  c.expect(tDflt.plan).toStrictEqual(tOn.plan);
  c.expect(tDflt.k).toStrictEqual(tOn.k);
  const qDflt = await keptOf('R', R, {});
  c.expect(qDflt.sized.refine.runs).toBe(0);
  c.expect(qDflt.sized.refine.via).toBe('none');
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

// Household R45 (made up): R with conversions from 45, the mix on (Quick).
const R45 = { ...R, rothConvStartAge: 45 };
it('(c-kept) R45 with the mix on: the sweep keeps a plan (via on), never worse, a different conv', async () => {
  const on = await keptOf('R45', R45, { refine: true }),
    off = await keptOf('R45', R45, { refine: false });
  const r = on.sized.refine;
  c.expect(r.kept, JSON.stringify(r)).toBe(true);
  c.expect(r.via).toBe('on');
  await viaRule('R45', R45, {}, on);
  c.expect(JSON.stringify(on.plan.conv) !== JSON.stringify(off.plan.conv), JSON.stringify([on.plan.conv, off.plan.conv])).toBe(true);
});

it("(f) R with the mix on: the kept plan's own apply run reproduces the kept candidate", async () => {
  const on = await keptOf('R', R, { refine: true });
  c.expect(on.app.depletedAge).toBe(on.k.depletedAge);
  c.expect(on.app.homeDrawAge).toBe(on.k.homeDrawAge);
  c.expect(on.app.value).toBe(on.k.value);
});

it('(l) R with the mix off and a budget of 3: one sweep of 3 runs, the budget hit, never worse', async () => {
  const on = await keptOf('RM', RM, { refine: true, test: { refineRunBudget: 3 } }),
    off = await keptOf('RM', RM, { refine: false });
  c.expect(on.sized.refine.runs).toBe(3);
  c.expect(on.sized.refine.budgetHit).toBe(true);
  noWorse(on.k, off.k, 'RM budget 3');
});

// (m) The identity rule. On R with the mix on the two ends are two objects (two sweeps: toggle on's end holds the lever plan), so
// the household is the first GRID one (couple, MFJ, age 52, 401(k) 250k + 250k, taxable 300k, spending 60k, no elections), where
// toggle on's end is toggle off's (one object, measured 2026-12-16: the same runs on every GRID household and H with the mix on).
// One sweep runs, the levers-off planning's. There the sweep keeps nothing, so the 'on' clause holds vacuously; the identity case
// with a kept sweep is R with the market scenario of (j) (one object there, measured 2026-12-16: the sweep keeps a plan, via 'on').
// The rule's other half (one object and one bracket: keptBracket === offBracket) is unreached (ruling 4): the one object at two
// brackets needs noConvMeasure to return `fin` itself at a bracket other than `from`, and no made-up household reaches it (measured
// 2026-12-17: the 384 conversions-on scan-grid households and the 32 working-years households with the mix on, Thorough by default
// and Quick with refine true: 259 one-object cases each, every one at one bracket). It is covered by reading, not by a test.
it('(m) one sweep when both toggle ends are one object', async () => {
  const [name, patch] = GRID[0],
    p = { ...patch, rothConvStartSearch: 'quick', withdrawalMixEnabled: true };
  const on = await keptOf(name + '/m', p, { refine: true }),
    lo = await keptOf(name + '/m', p, { refine: true, levers: LEVERS_OFF });
  c.expect(on.sized.refine.runs > 0, JSON.stringify(on.sized.refine)).toBe(true);
  c.expect(on.sized.refine.runs, JSON.stringify([on.sized.refine, lo.sized.refine])).toBe(lo.sized.refine.runs);
  c.expect(!on.sized.refine.kept || on.sized.refine.via === 'on').toBe(true);
  // R with the market scenario: one sweep, kept, via 'on'
  const S = { ...R, marketScenario: crashAt(50) };
  const x = await keptOf('R/crash', S, { refine: true }),
    xlo = await keptOf('R/crash', S, { refine: true, levers: LEVERS_OFF });
  c.expect(x.sized.refine.runs, JSON.stringify([x.sized.refine, xlo.sized.refine])).toBe(xlo.sized.refine.runs);
  c.expect(x.sized.refine.kept).toBe(true);
  c.expect(x.sized.refine.via).toBe('on');
  // R: two sweeps (toggle on's runs and toggle off's, the levers-off planning's), more than the levers-off planning's one
  const r = await keptOf('R', R, { refine: true }),
    rlo = await keptOf('R', R, { refine: true, levers: LEVERS_OFF });
  c.expect(r.sized.refine.runs > rlo.sized.refine.runs, JSON.stringify([r.sized.refine, rlo.sized.refine])).toBe(true);
});

it("(h-lever) R and H with the mix on: no earlier than toggle off, refine true and false", async () => {
  for (const [name, h] of [['R', R], ['H', H]]) {
    for (const refine of [true, false]) {
      const on = await keptOf(name, h, { refine }),
        lo = await keptOf(name, h, { refine, levers: LEVERS_OFF });
      agesNoEarlier(on.k, lo.k, `${name} refine ${refine}`);
    }
  }
});

// (i-fallback) H with the mix on and ctx.test.startCheck 'revert' (conversion-start-search.test.js): the toggle check's fallback
// makes toggle off's searched end the plan, so toggle on's end is toggle off's (one object): one sweep, after the fallback. On H
// that sweep keeps nothing (measured 2026-12-16), so `kept` is false and the plan is the refine false planning's.
it("(i-fallback) H with the toggle check's fallback: the sweep follows starts", async () => {
  const test = { startCheck: 'revert' };
  const f = await keptOf('H', H, { refine: false, test }),
    lo = await keptOf('H', H, { refine: false, levers: LEVERS_OFF });
  // the fallback is reached: a start kept, the plan toggle off's searched one
  c.expect(f.sized.starts.kept !== null).toBe(true);
  c.expect(f.plan.conv).toStrictEqual(lo.plan.conv);
  c.expect(f.k).toStrictEqual(lo.k);
  const t = await keptOf('H', H, { refine: true, test });
  c.expect(t.sized.starts.kept !== null).toBe(true);
  c.expect(Object.keys(t.sized).slice(-2)).toStrictEqual(['starts', 'refine']);
  c.expect(t.sized.refine.kept, JSON.stringify(t.sized.refine)).toBe(JSON.stringify(t.plan.conv) !== JSON.stringify(f.plan.conv));
  await viaRule('H', H, { test }, t);
});

it('(j) R with a market scenario: the kept candidate is the plan\'s apply run, never worse', async () => {
  const S = { ...R, marketScenario: crashAt(50) };
  const on = await keptOf('R/crash', S, { refine: true });
  c.expect(on.app.depletedAge).toBe(on.k.depletedAge);
  c.expect(on.app.homeDrawAge).toBe(on.k.homeDrawAge);
  c.expect(on.app.value).toBe(on.k.value);
  await viaRule('R/crash', S, {}, on);
});

it('(k) 6 scan-grid households and H, Quick, the mix off: never worse than refine false', async () => {
  for (const [name, patch] of GRID.filter(([n]) => n !== 'R').concat([['H', H]])) {
    const p = { ...patch, rothConvStartSearch: 'quick', withdrawalMixEnabled: false };
    const on = await keptOf(name + '/k', p, { refine: true }),
      off = await keptOf(name + '/k', p, { refine: false });
    noWorse(on.k, off.k, name);
  }
});

// ctx.test.refineCheck (a Vitest seam) on R45 with the mix on, where both sweeps run and toggle on's keeps a plan. 'unrefined' makes
// the 'on' check fail, so the plan is toggle on's of refine false. 'off' makes the 'unrefined' stand check fail too, but on R45
// toggle off's sweep keeps nothing (measured 2026-12-17; its levers-off planning keeps nothing either), so the 'off' branch has no
// refined plan to pick and the plan is again 'unrefined'. Household W reaches 'off' without the seam (test (o)).
it('(n) the refineCheck seam: unrefined, and off with no toggle-off sweep kept', async () => {
  const off = await keptOf('R45', R45, { refine: false }),
    lo = await keptOf('R45', R45, { refine: true, levers: LEVERS_OFF });
  c.expect(lo.sized.refine.kept).toBe(false);
  for (const seam of ['unrefined', 'off']) {
    const u = await keptOf('R45', R45, { refine: true, test: { refineCheck: seam } });
    const r = u.sized.refine;
    c.expect(r.via, seam).toBe('unrefined');
    c.expect(r.kept, seam).toBe(false);
    c.expect(r.accepted, seam).toBe(0);
    c.expect(r.ages, seam).toStrictEqual([]);
    c.expect(r.runs > lo.sized.refine.runs, seam + ' two sweeps').toBe(true);
    c.expect(u.plan, seam).toStrictEqual(off.plan);
    c.expect(u.k, seam).toStrictEqual(off.k);
  }
});

// (o) The 'off' branch, reached by household W (made up; tests/conversion_refine.js's working-years grid, measured 2026-12-16): R's
// fields with the 401(k) A at $300,000, spending $40,000 and conversions from 46 (A retires at 47, B at 40, IL, Quick; from 45 until V301, whose charge for the
// growth an emptied account missed ended the kept sweep there). With the mix
// on, toggle on's refined plan does not stand against toggle off's refined end and toggle on's unrefined plan does not either, so
// the plan is toggle off's refined plan: report.sized is toggle off's (the levers-off planning's with refine true, but for the keys
// toOffReport sets), noConvKept false, the `brackets` entry at the kept bracket is the kept candidate, and the plan's own `apply`
// run reproduces the kept candidate.
const W = { ...R, trad401kA: 300000, spending: 40000, rothConvStartAge: 46 };
const OWN_KEYS = ['offPass', 'userTried', 'userKept', 'noConvTried', 'noConvKept', 'starts', 'refine'];
it("(o) household W reaches via 'off': toggle off's refined plan and report", async () => {
  const p = await planned(W, { refine: true });
  check(p, 'W');
  const sized = p.out.report.sized,
    r = sized.refine;
  c.expect(r.via, JSON.stringify(r)).toBe('off');
  c.expect(r.kept).toBe(true);
  c.expect(sized.noConvKept).toBe(false);
  const lo = await keptOf('W', W, { refine: true, levers: LEVERS_OFF });
  const rest = (z) => Object.fromEntries(Object.entries(z).filter(([key]) => !OWN_KEYS.includes(key)));
  c.expect(rest(sized)).toStrictEqual(rest(lo.sized));
  c.expect(p.out.plan.conv).toStrictEqual(lo.plan.conv);
  const e = p.out.report.brackets.find((x) => x.bracket === p.out.plan.bracket);
  c.expect(e.depletedAge).toBe(p.k.depletedAge);
  c.expect(e.homeDrawAge).toBe(p.k.homeDrawAge);
  c.expect(e.value).toBe(p.k.value);
  const a = p.applied(p.out.plan);
  c.expect(a.depletedAge).toBe(p.k.depletedAge);
  c.expect(a.homeDrawAge).toBe(p.k.homeDrawAge);
  c.expect(a.value).toBe(p.k.value);
  await viaRule('W', W, {}, { k: p.k, sized });
});

// (q) M1 (review 2026-12-17): a line target the year cannot carry runs the plain bracket fill, the run of null (back to the bracket);
// the sweep never accepts such a trial (trialAt; since 2026-12-17-no-fallen-line-targets.md any line of the trial's conv, and the
// pass's walk refuses them too: conversion-line-fell.test.js), so no kept conv entry is a line its year falls back from. Household Q (made up):
// R's fields with the 401(k) A at $700,000, spending $70,000, MA, conversions from 45, Thorough (the sweep on by default). Before the
// fix its kept plan carried a Medicaid line at an age whose row read the fallback, and the summary named the line there. Table (a)
// is unchanged: the fix drops the trial rather than reordering the targets (the order alone would not hold when the start's measure
// is not trialAt's, or for an age with no entry, whose fallen-back line ties the start rather than null).
const FELL = 'the bracket conversion (target not reachable this year)';
const Q = { ...R, stateTax: 'ma', trad401kA: 700000, spending: 70000, rothConvStartAge: 45, rothConvStartSearch: 'thorough' };
it('(q) household Q: no kept conv entry is a line target its year falls back from', async () => {
  const p = await planned(Q);
  check(p, 'Q');
  c.expect(p.out.report.sized.refine.kept, JSON.stringify(p.out.report.sized.refine)).toBe(true);
  const conv = p.out.plan.conv || {},
    lines = Object.keys(conv).map(Number).filter((a) => typeof conv[a] === 'object');
  c.expect(lines.length > 0, JSON.stringify(conv)).toBe(true);
  const a = p.applied(p.out.plan);
  c.expect(lines.filter((age) => a.rows.find((r) => r.age === age).convChoice === FELL)).toStrictEqual([]);
  c.expect(a.depletedAge).toBe(p.k.depletedAge);
  c.expect(a.homeDrawAge).toBe(p.k.homeDrawAge);
  c.expect(a.value).toBe(p.k.value);
});

// (r) M2: the start sentence after a kept sweep. Constructed plan and report (cliffPlanSummary is pure): refined ages before the
// start that convert (a target other than 'none', or removed from conv: the bracket fill) are named; otherwise the sentence says the
// plan was refined; without a kept sweep it is the search's own. Then household W, Thorough (the sweep on by default): a kept start
// and a kept sweep that changed no age before it.
it('(r) the start sentence after a kept sweep', async () => {
  const w = await limitlessWorld();
  const { cliffPlanSummary } = await w.load('us/core/cliff-plan/planning.js');
  const plan = { intents: {}, orders: null, splits: null, bracket: 10, bracketFrom: 10, conv: { 45: 'b12', 46: 'none', 50: 'b10' } };
  const at = (refine) => cliffPlanSummary(plan, { sized: { kept: true, starts: { kept: 48 }, refine } });
  const head = 'Cliff plan: no steering helps this plan. Conversions: the top of the 12% bracket at 45; none at 46; the top of the 10% bracket at 50 (tax-aware sizing).';
  c.expect(at({ kept: true, ages: [44, 45, 46, 50] })).toBe(head + ' Conversion start ages searched: starting at 48 did best; refining one age at a time then added conversions at 44, 45.');
  c.expect(at({ kept: true, ages: [46, 50] })).toBe(head + ' Conversion start ages searched: starting at 48 did best; the plan was then refined one age at a time.');
  c.expect(at({ kept: false, ages: [] })).toBe(head + ' Conversion start ages searched: starting at 48 did best.');
  const p = await planned({ ...W, rothConvStartSearch: 'thorough' });
  check(p, 'W/thorough');
  const sized = p.out.report.sized;
  c.expect(sized.refine.kept, JSON.stringify(sized.refine)).toBe(true);
  c.expect(sized.starts.kept !== null && sized.refine.ages.every((a) => a >= sized.starts.kept), JSON.stringify([sized.starts, sized.refine])).toBe(true);
  c.expect(p.summary.endsWith(' Conversion start ages searched: starting at ' + sized.starts.kept + ' did best; the plan was then refined one age at a time.'), p.summary).toBe(true);
});

// (s) M3: the toggle check's fallback followed by a kept sweep, on household W with ctx.test.startCheck 'revert': the fallback makes
// toggle off's searched end the plan (as the refine false planning shows), and the one sweep that follows keeps a plan (via 'on'),
// so noConvKept is cleared on the swapped report. The 'off' pick after a fallback (`if (!fellBack) toOffReport()` skipped) is not
// reached: after the fallback both toggle ends are one object at one bracket, so one sweep runs and `via` is 'on' or 'unrefined'.
it("(s) household W with the toggle check's fallback: a kept sweep after it", async () => {
  const test = { startCheck: 'revert' };
  const f = await keptOf('W', W, { refine: false, test }),
    lo = await keptOf('W', W, { refine: false, levers: LEVERS_OFF });
  c.expect(f.sized.starts.kept !== null).toBe(true);
  c.expect(f.plan.conv).toStrictEqual(lo.plan.conv);
  const t = await keptOf('W', W, { refine: true, test });
  c.expect(t.sized.refine.via, JSON.stringify(t.sized.refine)).toBe('on');
  c.expect(t.sized.refine.kept).toBe(true);
  c.expect(t.sized.noConvKept).toBe(false);
  c.expect(t.app.depletedAge).toBe(t.k.depletedAge);
  c.expect(t.app.homeDrawAge).toBe(t.k.homeDrawAge);
  c.expect(t.app.value).toBe(t.k.value);
});

// (t) M3: the lifetimeCost objective, on household R45 (W until V287; the sweep keeps a plan, via 'on'). "Never worse" by that objective's own
// comparison (bracketCandidateBetter on score -cost): neither age earlier, and with both equal no higher cost, against refine false.
it('(t) household R45 on lifetimeCost: never worse than refine false, the plan reproduces the kept candidate', async () => {
  const opts = { objective: 'lifetimeCost' };
  const on = await keptOf('R45', R45, { ...opts, refine: true }),
    off = await keptOf('R45', R45, { ...opts, refine: false });
  c.expect(on.sized.refine.kept, JSON.stringify(on.sized.refine)).toBe(true);
  c.expect(on.sized.refine.via).toBe('on');
  c.expect(late(on.k.depletedAge) >= late(off.k.depletedAge), 'run-out').toBe(true);
  c.expect(late(on.k.homeDrawAge) >= late(off.k.homeDrawAge), 'home draw').toBe(true);
  const equal = late(on.k.depletedAge) === late(off.k.depletedAge) && late(on.k.homeDrawAge) === late(off.k.homeDrawAge);
  c.expect(!equal || on.k.cost <= off.k.cost, 'cost').toBe(true);
  c.expect(on.app.depletedAge).toBe(on.k.depletedAge);
  c.expect(on.app.homeDrawAge).toBe(on.k.homeDrawAge);
  c.expect(on.app.cost).toBe(on.k.cost);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  // (a) 6; (b) 24; (c) 5; (d) 2; (e) 2; (h) 6; (c-kept) 6; (f) 3; (l) 5; (m) 7; (h-lever) 8; (i-fallback) 9; (j) 6; (k) 21;
  // (n) 15; (o) 14; (p) 6; (q) 6; (r) 6; (s) 8; (t) 8; check (g): 2 per planning, 52 plannings = 104
  expect(c.total).toBe(277);
});
