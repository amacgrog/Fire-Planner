// The Canada draw solvers on the faster solver (plan docs/superpowers/plans/2026-12-05-faster-draw-solver.md, sections 4.2 and 5.1):
// a pool sitting in a benefit cliff's dip takes the old bisection, which finds the covering draw inside the pool (review finding 1);
// the RRSP solver's new early return for a target at or under 0 (review finding 13).
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 9;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

// Nova Scotia, single 70, OAS 9,150, property tax 3,000, other income 32,212 (benefits.test.js, "step cliffs"): GIS ends near
// other income 32,262 and the seniors rebate (800) with it. A taxable sale at a gain ratio of 0.5 nets about 0.79 of its gross
// up to the cliff (a gross near 199: a gain of about 100 crosses it), then about -636 at a gross of 200; it covers 90 from a gross
// of about 115 (a net of 90.7 at 115) to the cliff.
const P = { otherA: 32212, otherB: 0, dtcA: 0, dtcB: 0, penA: 0, penB: 0, ageA: 70, ageB: null, singlePerson: true, year: 0, oasA: 9150, oasB: 0, earnedA: 0, earnedB: 0, survivor: false, dependents: [], propertyTaxPaid: 3000 };
async function setup() {
  const w = await world();
  const state = await w.setState();
  state.province = 'ns';
  const shared = await w.load('shared/core/withdrawals/draws.js');
  const canada = await w.load('canada/core/withdrawals/draws.js');
  const ctx = await w.ctx();
  return { ctx, shared, canada };
}

it('a pool in the dip after the NS cliff: the covering sale inside the pool, never the short pool', async () => {
  const { ctx, shared } = await setup();
  // need 90, pool 250 (basis 125: gain ratio 0.5): the whole pool nets about -590; the bracket [90, 271] reaches past the pool, so
  // the old bisection's first midpoint (180.5) covers and it converges to the covering range's left end, near 115
  const d = shared.drawTaxable(ctx, 250, 125, 90, { ...P }, 0, 0);
  c.expect(d.net >= 90).toBe(true);
  c.expect(d.taken > 110 && d.taken < 120).toBe(true);
  c.expect(d.gain).toBe(d.taken * 0.5);
  // with a large pool the fast path runs (the top covers after widening) and the sale covers the need as well
  const e = shared.drawTaxable(ctx, 100000, 0, 100, { ...P }, 0, 0);
  c.expect(e.net >= 100 && e.net - 100 <= 0.001).toBe(true);
});

it('the RRSP solvers return nothing for a target at or under 0 or an empty balance', async () => {
  const { ctx, canada } = await setup();
  c.expect(canada.solveTraditionalForNet(ctx, 1000, 0, 0, 0, { ...P })).toStrictEqual({ fromTrad: 0, tradNet: 0 });
  c.expect(canada.solveTraditionalForNet(ctx, 1000, -5, 0, 0, { ...P })).toStrictEqual({ fromTrad: 0, tradNet: 0 });
  c.expect(canada.solveTraditionalForNet(ctx, 0, 100, 0, 0, { ...P })).toStrictEqual({ fromTrad: 0, tradNet: 0 });
  c.expect(canada.solveTraditionalForNetFromNeed(ctx, 0, 100, 0, 0, { ...P })).toStrictEqual({ fromTrad: 0, tradNet: 0 });
  // an ordinary draw away from the cliff nets the target within a tenth of a cent
  const r = canada.solveTraditionalForNetFromNeed(ctx, 100000, 1000, 0, 0, { ...P, otherA: 60000 });
  c.expect(r.tradNet >= 1000 && r.tradNet - 1000 <= 0.001).toBe(true);
});
