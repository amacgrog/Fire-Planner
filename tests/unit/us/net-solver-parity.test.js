// The faster draw solver against the old 24-step bisection on real US tax profiles (plan
// docs/superpowers/plans/2026-12-05-faster-draw-solver.md, section 5.1, the parity block): drawTaxable and the two traditional
// solvers over needs from $1 to $400,000, other income 0 to 300,000, Texas, California and New York, single and joint, with and
// without the 10% penalty. On these curves (no ACA, IRMAA or benefit inside the US taxFor) the net is monotone, so every case is
// declared monotone: the new net covers the target within a tenth of a cent (or the old bracket's width at a huge need), and the
// new gross is within the old answer's final bracket width plus a tenth of a cent over (1 - the top marginal rate). The top
// marginal rate of these profiles is under 0.65 by hand (37% federal + 13.3% CA + 3.8% NIIT + 10% penalty = 64.1%).
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const NEW_COUNT = 8;
const c = makeCounter();

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const TOP_RATE = 0.65;
const TOL = 1e-3;
const BASE = {
  otherA: 0, otherB: 0, extraA: 0, extraB: 0, wageA: 0, wageB: 0, pensionA: 0, pensionB: 0, rmdA: 0, rmdB: 0, ssA: 0, ssB: 0,
  seOn: false, invOrd: 0, invQual: 0, propertyTax: 0, rent: 0, ownerShareA: 1, k401FracA: 0, k401FracB: 0,
  mortgageInterest: 0, medicalExpense: 0, year: 0, dependents: [],
};
const SINGLE = { ...BASE, filing: 'single', ageA: 60, ageB: null, singlePerson: true };
const JOINT = { ...BASE, filing: 'mfj', ageA: 60, ageB: 60, singlePerson: false, ownerShareA: 0.5 };
const NEEDS = [1, 37, 900, 12000, 45000, 110000, 400000];
const OTHER = [0, 30000, 95000, 300000];

// The old bisection, copied from the pre-solver draws.js as the reference (it is not code under test): returns the old answer
// and its final bracket width.
function oldBisect(netAt, target, lo, hi) {
  const w0 = hi - lo;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (netAt(mid) < target) lo = mid;
    else hi = mid;
  }
  return { x: hi, width: w0 * 2 ** -24 };
}

async function grid(state, fn) {
  const w = await world();
  await w.setState({ stateTax: state, inflation: 0 });
  const { taxFor } = await w.load('us/core/tax/federal-tax.js');
  const shared = await w.load('shared/core/withdrawals/draws.js');
  const draws = await w.load('us/core/withdrawals/draws.js');
  const ctx = await w.ctx();
  const bad = [];
  for (const prof of [SINGLE, JOINT])
    for (const other of OTHER)
      for (const need of NEEDS) fn({ ctx, taxFor, shared, draws, profile: { ...prof, otherA: other }, need, bad });
  return bad;
}
// One case: the new answer (x, net) against the old bisection of netAt on [lo, hi].
function compare(bad, label, netAt, need, lo, hi, x, net) {
  const old = oldBisect(netAt, need, lo, hi);
  const netTol = Math.max(TOL, old.width);
  if (!(net >= need && net - need <= netTol)) bad.push(`${label}: net ${net} for ${need}`);
  if (!(Math.abs(x - old.x) <= old.width + TOL / (1 - TOP_RATE))) bad.push(`${label}: gross ${x} against the old ${old.x}`);
}

for (const state of ['tx', 'ca', 'ny']) {
  it(`${state}: drawTaxable (gain ratio 0, 0.5, 1) matches the old bisection`, async () => {
    const bad = await grid(state, ({ ctx, taxFor, shared, profile, need, bad }) => {
      for (const ratio of [0, 0.5, 1]) {
        const pool = 10 * need + 1000;
        const d = shared.drawTaxable(ctx, pool, pool * (1 - ratio), need, profile, 0, 0);
        const base = taxFor(ctx, profile, 0, 0);
        const netAt = (g) => g - (taxFor(ctx, profile, g * ratio, 0) - base);
        compare(bad, `${state} ${profile.filing} other ${profile.otherA} need ${need} ratio ${ratio}`, netAt, need, need, need * 3 + 1, d.taken, d.net);
      }
    });
    c.expect(bad).toStrictEqual([]);
  });
  it(`${state}: the two traditional solvers, penalized or not, match the old bisection`, async () => {
    const bad = await grid(state, ({ ctx, taxFor, draws, profile, need, bad }) => {
      for (const pen of [0, 1]) {
        const bal = 10 * need + 1000;
        const base = taxFor(ctx, profile, 0, 0);
        const netAt = (x) => x - (taxFor(ctx, profile, 0, x) - base) - x * 0.1 * pen;
        const a = draws.solveTraditionalForNet(ctx, bal, need, 0, 0, profile, pen, 1);
        compare(bad, `${state} ${profile.filing} other ${profile.otherA} need ${need} pen ${pen} ForNet`, netAt, need, 0, Math.min(bal, need * 6 + 1), a.fromTrad, a.tradNet);
        const b = draws.solveTraditionalForNetFromNeed(ctx, bal, need, 0, 0, profile, pen, 1);
        compare(bad, `${state} ${profile.filing} other ${profile.otherA} need ${need} pen ${pen} FromNeed`, netAt, need, need, need * 6 + 1, b.fromTrad, b.tradNet);
        // the penalty is 10% of the gross, exactly as before
        if (b.penalty !== b.fromTrad * 0.1 * pen) bad.push(`penalty ${b.penalty}`);
      }
    });
    c.expect(bad).toStrictEqual([]);
  });
}

it('a balance that nets short returns the whole balance and its net, as the bisection did', async () => {
  const w = await world();
  await w.setState({ stateTax: 'ca', inflation: 0 });
  const { taxFor } = await w.load('us/core/tax/federal-tax.js');
  const draws = await w.load('us/core/withdrawals/draws.js');
  const ctx = await w.ctx();
  const p = { ...SINGLE, otherA: 50000 };
  const base = taxFor(ctx, p, 0, 0);
  // 1,000 of balance against a need of 5,000: the old answer is the balance (min(bal, hi)), priced
  const r = draws.solveTraditionalForNetFromNeed(ctx, 1000, 5000, 0, 0, p, 0, 1);
  c.expect(r).toStrictEqual({ fromTrad: 1000, tradNet: 1000 - (taxFor(ctx, p, 0, 1000) - base), penalty: 0 });
  const q = draws.solveTraditionalForNet(ctx, 1000, 5000, 0, 0, p, 0, 1);
  c.expect(q).toStrictEqual({ fromTrad: 1000, tradNet: 1000 - (taxFor(ctx, p, 0, 1000) - base), penalty: 0 });
});
