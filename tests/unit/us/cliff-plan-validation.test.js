// Cliff plan validation, test 1 (plan docs/superpowers/plans/2026-12-20-cliff-plan-validation.md, "The Vitest file for test 1"):
// the automatic plan with the conversion start search off (planNoStart) is never beaten by a fixed strategy (no conversions, FP's
// bracket fill at 10 / 12 / 22 / 24% with planMode 'off'), in the order the plan's search ranks candidates: later depletion, later
// first home-equity draw, or both equal and M1 (afterTaxEndValueUS, priced with the plan-free context) within max($1, 0.1% of the
// plan's M1). Households 2 and 4 of the measuring script (tests/cliff_plan_validation.mjs), defined exactly as there. Every
// comparison is a pass/fail inequality with a wide margin, not a literal from an engine run (rule 6), so Node 22 and 24 agree.
import { it, expect, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { GAP_CASES, legacyToAccounts } from '../helpers/scan-grid.mjs';

const require = createRequire(import.meta.url);
const { PRE_STEP6_BOND } = require('../../helpers/pre-step6-bond.js');

const c = makeCounter();

// Household 2: from GAP_CASES with patch(90, 90). Household 4: the MA couple, built the same way (the script's MA).
const maPatch = (lifeA, lifeB, timing = 'end') => {
  const p = { singlePerson: false, ageA: 57, ageB: 57, retireAgeA: 57, retireAgeB: 57, acaEnabled: true, stateTax: 'ma', spending: 80000, taxable: 300000 };
  return { ...PRE_STEP6_BOND, ...p, lifeExpectancyA: lifeA, lifeExpectancyB: lifeB, rothConvEnabled: true, rothConvStartAge: 57, rothConvEndAge: 74, ...legacyToAccounts({ traditional: 1400000, roth: 100000 }, p), withdrawalTiming: timing, bondYears: 5 };
};
const HOUSEHOLDS = [
  [2, 'couple 58, trad-heavy, ACA (NY)', GAP_CASES.find((g) => g.name === 'couple 58, trad-heavy, ACA (NY)').patch],
  [4, 'couple 57, ACA (MA)', maPatch],
];
const FIXED = [
  ['none', { rothConvEnabled: false }],
  ['fill10', { rothConvBracket: 10 }],
  ['fill12', { rothConvBracket: 12 }],
  ['fill22', { rothConvBracket: 22 }],
  ['fill24', { rothConvBracket: 24 }],
];
const late = (x) => (x === null || x === undefined ? Infinity : x);

for (const [id, name, patchOf] of HOUSEHOLDS)
  it(`household ${id} (${name}): planNoStart is not beaten by none or fill10..24; no early-withdrawal penalty`, async () => {
    const w = await world();
    const { computeCliffPlan, runProjection } = await w.load('us/core/projection/run-projection.js');
    const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
    const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
    const { US_OBJECTIVES } = await w.load('us/core/optimizer/objectives.js');
    const run = (ctx) =>
      runProjection(ctx, { mode: STANDARD_MODE, source: standardYearSource(ctx.inputs), retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB });
    // M1 with the plan-free context of `priceCtx`'s inputs (as the script's measure and computeCliffPlan price).
    const rec = (priceCtx, sim) => ({ M1: US_OBJECTIVES.endValue.value(priceCtx, sim), depletedAge: sim.depletedAge ?? null, homeDrawAge: sim.homeDrawAge ?? null, sim });

    const base = { ...patchOf(90, 90), acaEnhanced: false };
    // The fixed strategies, each priced with the base inputs' plan-free context (the script's record(I, ...)).
    await w.setState(base);
    const basePrice = await w.ctx();
    const R = {};
    for (const [s, over] of FIXED) {
      await w.setState({ ...base, ...over });
      R[s] = rec(basePrice, run(await w.ctx()));
    }
    // planNoStart: the shipped plan options with the start search off, then the `apply` run, priced on its own inputs.
    await w.setState({ ...base, rothConvStartSearch: 'off' });
    const nsPrice = await w.ctx();
    const { plan } = computeCliffPlan(nsPrice, {});
    const p = rec(nsPrice, run(await w.ctx({ planMode: 'apply', plan })));

    for (const [s] of FIXED) {
      const f = R[s],
        pd = late(p.depletedAge),
        sd = late(f.depletedAge),
        ph = late(p.homeDrawAge),
        sh = late(f.homeDrawAge);
      const ok = pd > sd || ph > sh || (pd === sd && ph === sh && p.M1 >= f.M1 - Math.max(1, 0.001 * Math.abs(p.M1)));
      c.expect(ok, `household ${id} planNoStart vs ${s}: depleted ${p.depletedAge} vs ${f.depletedAge}, home draw ${p.homeDrawAge} vs ${f.homeDrawAge}, M1 ${p.M1} vs ${f.M1}`).toBe(true);
    }
    // A regression pin, observed 0 on 2026-12-20, not a guarantee: the plan may accept an early-withdrawal penalty that pays.
    let penalty = 0;
    for (const r of p.sim.rows) penalty += r.earlyPenalty || 0;
    c.expect(penalty, `household ${id} planNoStart summed earlyPenalty`).toBe(0);
  });

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(12);
});
