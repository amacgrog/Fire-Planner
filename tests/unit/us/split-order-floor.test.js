// The order-only floor of the both-levers plan (US, Batch 5 step 4d, Task 8; owner, 2026-10-26): with both levers on
// (PLAN_LEVERS), when some bracket's lever `choose` recorded a split, computeCliffPlan also plans the order lever alone (4c's
// planning, `levers: { order: true, split: false }`) and keeps the joint plan only by leverPlanStands against it; otherwise the
// plan and report are the order-only track's (`plan.levers` the caller's copy, `report.leverTrack` 'order'). The households are
// rows of the scan grid (scan-grid.mjs). The sweep over the grid's two-return households (both modes) runs only with
// FIRE_SPLIT_FLOOR_SWEEP=1 (a full-budget suite).
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { scanHouseholds } from '../helpers/scan-grid.mjs';

// picked at the retire-now build (bond reserve Step 4)
// `on` false (bond reserve Step 4 Task 4a): the production path (the switch off), for the identities.
const pickedWorld = async (on = true) => { const w = await world(); if (on) (await w.load('us/core/test-hooks.js')).assignRetireNowBuild(true); return w; };

const SWEEP = process.env.FIRE_SPLIT_FLOOR_SWEEP === '1';
const SWEEP_NAME = 'sweep: the order-only plan never beats the toggle-on plan (192 two-return households x 2 modes)';
// 49 checks, 51 with the sweep (46 / 48 before Task 4a ran the toggle-off identity with the switch off too); the count is skipped only when a test other than the gated sweep is skipped (a -t filter)
const NEW_COUNT = SWEEP ? 51 : 49;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip' && t.name !== SWEEP_NAME)) return;
  if (!SWEEP && suite.tasks.some((t) => t.mode !== 'skip' && t.name === SWEEP_NAME)) return;
  expect(c.total).toBe(NEW_COUNT);
});

const BOTH = { order: true, split: true };
const ORDER = { order: true, split: false };
// a grid household of one withdrawal mode, toggle on (the withdrawal toggle turns on PLAN_LEVERS)
const grid = (mode, filing, age, trad, taxable, spending, elections, conv) => {
  const h = scanHouseholds({ mode, conversions: conv }).find((x) => x.g.filing === filing && x.g.age === age && x.g.trad === trad && x.g.taxable === taxable && x.g.spending === spending && x.g.elections === elections);
  return { ...h.patch, withdrawalMixEnabled: true };
};
// the toggle-on plan (levers null: PLAN_LEVERS) and the order-only plan of one household, in one world, with the order-only
// track count of the toggle-on call
async function plans(patch, on = true) {
  const w = await pickedWorld(on);
  await w.setState(patch);
  const { computeCliffPlan } = await w.load('us/core/projection/run-projection.js');
  const { planCandidateBetter } = await w.load('us/core/cliff-plan/solver.js');
  const { planStats } = await w.load('us/core/projection/engine-state.js');
  const ctx = await w.ctx();
  const t0 = planStats.orderTracks;
  const both = computeCliffPlan(ctx);
  const tracks = planStats.orderTracks - t0;
  const ord = computeCliffPlan(ctx, { levers: ORDER });
  return { w, ctx, computeCliffPlan, planCandidateBetter, planStats, both, ord, tracks };
}
// the kept candidate of a report as planCandidateBetter reads it (the endValue objective: the score is the value)
const kept = (r) => {
  const k = r.candidates[r.keptIndex];
  return { depletedAge: k.depletedAge, homeDrawAge: k.homeDrawAge, score: k.value, n: k.intents + k.orders + k.splits };
};

// (i) The order lever alone keeps a better plan than the joint choose's: the toggle-on plan is the order-only plan.
for (const [name, patch, keepsOrders] of [
  // Since the maintained bond reserve (Batch 5 step 5b) the two households the cases below used before (smooth 52 SEPP conv on, and
  // smooth 62 conv off) end on the order-only track with orders: found by planning all 768 two-return grid households in both modes, with
  // the toggle on (142 plan a second track: 35 end on the joint track, 107 on the order-only track). Task 7's worst household was a 52 SEPP conversions-on one: its
  // default-withdrawal twin keeps five orders; Fable's p2 / p3 household was a 62 one: its smoothed conversions-on twin keeps ten.
  // Since the per-year conversion sizing ships on (V148) the 62 one keeps no orders: its sized lever plan does not stand against
  // toggle off's sized plan (leverPlanStands, spec B0.11.9), so both tracks end on toggle off's sized plan (conv, no orders), with
  // the two passes reported (report.sized.offPass); the order-only track still wins and its plan is still the one kept. Since S1
  // (the fill counts the draw) the sizing keeps nothing there (no conv, one pass); the order-only track still wins.
  // Re-found for V232 (the fill counts the year's interest and dividends; the IRMAA cap's $1 margin): the default 52 SEPP household
  // now ends on the joint track (2 splits, 8 orders). Planning the 96 default-mode two-return conversions-on grid households with the
  // toggle on: 25 plan a second track, 13 end on the order-only track, three of them with orders (62, 750k+750k, 2M, 130k, each
  // election; orders at 62-64); this is the SEPP one, the old household's money and election at 62.
  ['default, two returns, 62, 750k+750k, taxable 2M, 130k, SEPP, conversions on', grid('default', 'single-couple', 62, 1500000, 2000000, 130000, 'sepp', true), true],
  ['smooth, two returns, 62, 750k+750k, taxable 2M, 130k, no elections, conversions on', grid('smooth', 'single-couple', 62, 1500000, 2000000, 130000, 'none', true), false],
])
  it(`the order-only track wins: ${name}`, async () => {
    const { both, ord, tracks } = await plans(patch);
    // 2: this planning's order-only track and the one of its nested conversions-off lever planning (PR 1, the no-conversion
    // candidate), whose lever choose records a split too
    c.expect(tracks).toBe(2);
    c.expect(both.report.leverTrack).toBe('order');
    // the plan is the order-only planning's, with the caller's levers (a copy) and no split
    c.expect(both.plan).toStrictEqual({ ...ord.plan, levers: { ...BOTH } });
    c.expect(both.plan.splits).toBe(null);
    if (keepsOrders) c.expect(both.plan.orders !== null).toBe(true);
    // S1 plan changed (the fill counts the draw): the sizing pass on the 62 household accepts none of its 11 ages (before S1: six
    // b12 targets at 66-72 over the 10% plan), so no conv and no second pass; the order-only track still wins
    else c.expect([both.plan.orders, both.plan.conv !== null, both.report.sized.offPass !== undefined]).toStrictEqual([null, false, false]);
    c.expect(both.report).toStrictEqual({ ...ord.report, leverTrack: 'order' });
    c.expect(both.report.keptSplits).toBe(0);
    c.expect('leverTrack' in ord.report).toBe(false);
  });

// (ii) The joint plan beats the order lever alone (Fable: +89,377 nominal, 4 splits, for the default 58 Rule of 55 conversions-off
// household; since the maintained bond reserve (Batch 5 step 5b) it is the smoothed, conversions-on one, +135,936 with 2 splits
// and no order): it stands. S3 (the ACA line caps only a year at or under it, PR 3): that household (smooth, 58, 250k+250k,
// taxable 2M, 130k, Rule of 55) no longer ends on the joint track. Found by planning the 384 two-return conversions-on grid
// households (both modes) with the toggle on: 13 end on the joint track, the largest end-value gain over the order-only track
// $3,742; this one (2 splits, 3 orders) is the one that wins by a later depletion, 85 / 80 against the order-only plan's 84 / 79.
it('the joint track wins: smooth, two returns, 58, 750k+750k, taxable 300k, 130k, SEPP, conversions on', async () => {
  const { both, ord, tracks, planCandidateBetter } = await plans(grid('smooth', 'single-couple', 58, 1500000, 300000, 130000, 'sepp', true));
  // 2: this planning's order-only track and its nested conversions-off lever planning's (PR 1, the no-conversion candidate)
  c.expect(tracks).toBe(2);
  c.expect(both.report.leverTrack).toBe('joint');
  c.expect(both.plan.splits !== null).toBe(true);
  c.expect(both.report.keptSplits).toBe(Object.keys(both.plan.splits).length);
  c.expect(both.plan.levers).toStrictEqual(BOTH);
  c.expect(planCandidateBetter(kept(both.report), kept(ord.report))).toBe(true);
  // it wins by a later depletion (both run out, so the end values are 0): before S3, by more than 80,000 of end value
  c.expect(kept(both.report).depletedAge > kept(ord.report).depletedAge).toBe(true);
});

// (iii) Identity: no split recorded at any bracket (no second track), a one-return household and toggle off.
for (const [name, patch] of [
  ['default, two returns, 52, 250k+250k, taxable 300k, 60k, no elections, conversions off', grid('default', 'single-couple', 52, 500000, 300000, 60000, 'none', false)],
  // conversions on: the bracket search runs, and no bracket's lever choose records a split
  ['default, two returns, 52, 250k+250k, taxable 300k, 60k, no elections, conversions on', grid('default', 'single-couple', 52, 500000, 300000, 60000, 'none', true)],
  ['one return (MFJ), 58, 750k+750k, taxable 2M, 130k, Rule of 55, conversions on', grid('default', 'mfj', 58, 1500000, 2000000, 130000, 'rule55', true)],
])
  it(`no split recorded, no second track: ${name}`, async () => {
    const { both, ord, tracks } = await plans(patch);
    c.expect(tracks).toBe(0);
    c.expect('leverTrack' in both.report).toBe(false);
    c.expect(both.plan).toStrictEqual({ ...ord.plan, levers: { ...BOTH } });
    c.expect(both.report).toStrictEqual(ord.report);
  });

// With the switch on and off (Task 4a): an identity, so the whole case runs on the production path too.
it.each([true, false])('toggle off and both levers off: no levers, no second track (switch on: %s)', async (on) => {
  const { computeCliffPlan, ctx, planStats } = await plans({ ...grid('default', 'single-couple', 58, 1500000, 2000000, 130000, 'rule55', false), withdrawalMixEnabled: false }, on);
  const t0 = planStats.orderTracks;
  const off = computeCliffPlan(ctx),
    leversOff = computeCliffPlan(ctx, { levers: { order: false, split: false } }),
    split = computeCliffPlan(ctx, { levers: { order: false, split: true } });
  c.expect(planStats.orderTracks - t0).toBe(0);
  c.expect(leversOff).toStrictEqual(off);
  c.expect([off.plan.levers, 'leverTrack' in off.report, 'leverTrack' in split.report]).toStrictEqual([null, false, false]);
});

// The caller's offMemo is shared by both tracks: the order-only track (which wins here) reads the caller's entries. Each entry
// is replaced by a sentinel copy whose cost is -1 (the endValue rank never reads the cost), which must reach the winning
// report's candidate 0 (the kept bracket's `off` measure); a track with a memo of its own would report the real cost.
it('offMemo: the order-only track reads the caller memo entries', async () => {
  const { computeCliffPlan, ctx } = await plans(grid('smooth', 'single-couple', 52, 1500000, 2000000, 130000, 'sepp', true));
  const memo = new Map();
  const withMemo = computeCliffPlan(ctx, { offMemo: memo });
  const without = computeCliffPlan(ctx);
  c.expect(withMemo).toStrictEqual(without);
  c.expect(memo.size).toBe(6);
  const sentinel = new Map([...memo].map(([b, m]) => [b, { ...m, cost: -1 }]));
  const r = computeCliffPlan(ctx, { offMemo: sentinel }).report;
  c.expect(r.leverTrack).toBe('order');
  c.expect(r.candidates[0].family).toBe('none');
  c.expect(r.candidates[0].cost).toBe(-1);
});

// D9 amendment (Task 5 review minor 1): a top with splits and no orders gets no "no orders" stage-2 try (it would re-run the
// top's own plan), so no two lever candidates of the kept bracket are the same plan.
it('stage 2: a top with splits and no orders is not re-run as its own no-orders try', async () => {
  // smooth, two returns, 58, 250k+250k, taxable 2M, 130k, Rule of 55, conversions off: the lever run records splits, no order,
  // and the joint plan wins (two splits kept)
  const { both } = await plans(grid('smooth', 'single-couple', 58, 500000, 2000000, 130000, 'rule55', false));
  // the joint track stands, so the report's candidates are the joint planning's
  c.expect(both.report.leverTrack).toBe('joint');
  const cands = both.report.candidates;
  const lever = cands.filter((x) => x.splits > 0 || x.orders > 0);
  c.expect(lever.length > 0 && lever.every((x) => x.orders === 0)).toBe(true);
  const key = (x) => JSON.stringify([x.family, x.intents, x.orders, x.splits, x.value, x.cost]);
  c.expect(new Set(lever.map(key)).size).toBe(lever.length);
});

// (iv) The sweep: over the scan grid's two-return households in both withdrawal modes, the toggle-on plan's kept candidate is
// never beaten by the order-only plan's (planCandidateBetter).
it.runIf(SWEEP)(SWEEP_NAME, async () => {
  const w = await pickedWorld();
  const { computeCliffPlan } = await w.load('us/core/projection/run-projection.js');
  const { planCandidateBetter } = await w.load('us/core/cliff-plan/solver.js');
  const below = [];
  let n = 0;
  const t0 = performance.now();
  for (const mode of ['default', 'smooth'])
    for (const h of scanHouseholds({ mode }).filter((x) => x.g.filing === 'single-couple')) {
      await w.setState({ ...h.patch, withdrawalMixEnabled: true });
      const ctx = await w.ctx();
      const memo = new Map();
      const both = computeCliffPlan(ctx, { offMemo: memo }),
        ord = computeCliffPlan(ctx, { levers: ORDER, offMemo: memo });
      n++;
      if (planCandidateBetter(kept(ord.report), kept(both.report))) below.push(`${mode} ${h.name}`);
    }
  console.log(`split-order-floor sweep: ${n} household-modes, ${below.length} below the order-only plan, ${Math.round(performance.now() - t0)} ms`);
  c.expect(n).toBe(384);
  c.expect(below).toStrictEqual([]);
}, 3600000);
