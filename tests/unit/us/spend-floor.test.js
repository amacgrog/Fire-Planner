// The guardrails rule (spec 2026-12-24-guardrails-plan-spending-design.md; src/shared/core/analysis/spend-floor.js): with guardrails on, a plan
// that spends less over life than no cliff plan ranks below every plan that does not, at the same run-out and first-home-draw ages.
// `spendFloor: null` is the planning without the rule.
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const c = makeCounter();
const EXPECTED = 44;

const at = (dep, home, score, spendsLess, n = 0) => ({ depletedAge: dep, homeDrawAge: home, score, n, ...(spendsLess ? { spendsLess: true } : {}) });

it('every rank: the ages first, then the rule, then the score', async () => {
  const w = await world();
  const S = await w.load('us/core/cliff-plan/solver.js');
  const less = at(null, null, 2e6, true),
    full = at(null, null, 1e6, false),
    later = at(95, null, 1, true),
    earlier = at(90, null, 2e6, false);
  for (const f of ['planCandidateBetter', 'bracketCandidateBetter', 'greedyAccepts', 'heirsCheckTakes', 'userBracketStands', 'leverPlanStands']) {
    c.expect(S[f](less, full)).toBe(false);
    c.expect(S[f](full, less)).toBe(true);
    c.expect(S[f](later, earlier)).toBe(true); // it makes the money last longer
    c.expect(S[f](at(null, null, 2e6, true), at(null, null, 1e6, true))).toBe(true); // both marked: the score decides
  }
  const v = S.storedPlanVerdict;
  c.expect(v(less, full)).toBe('spending');
  c.expect(v(full, less)).toBe('better');
  c.expect(v(later, earlier)).toBe('better');
  c.expect(v(at(null, null, 1e6, true), less)).toBe('score');
  const e = (bracket, m) => ({ bracket, ...m });
  c.expect(S.bracketEvenBest([e(24, less), e(12, full)], 24).bracket).toBe(12);
  c.expect(S.bracketEvenBest([e(24, less), e(12, at(null, null, 1e6, true))], null).bracket).toBe(24);
});

it('the floor and the mark', async () => {
  const w = await world();
  const { lifetimeSpending, spendFloorOf, spendsUnder } = await w.load('shared/core/analysis/spend-floor.js');
  const sim = { rows: [{ year: 0, baseSpend: 100 }, { year: 1, baseSpend: 110 }] },
    on = { inflation: 10, guardrailsEnabled: true };
  c.expect(lifetimeSpending({ inflation: 0 }, sim)).toBe(210);
  c.expect(Math.abs(lifetimeSpending(on, sim) - 200) < 1e-9).toBe(true);
  c.expect(spendFloorOf({ ...on, guardrailsEnabled: false }, () => { throw new Error('no run with guardrails off'); })).toBe(null);
  c.expect(spendFloorOf({ inflation: 0, guardrailsEnabled: true }, () => sim)).toBe(210);
  c.expect(spendsUnder({ inflation: 0 }, sim, 211)).toBe(false); // $1 of slack
  c.expect(spendsUnder({ inflation: 0 }, sim, 211.01)).toBe(true);
  c.expect(spendsUnder({ inflation: 0 }, sim, null)).toBe(false);
});

// The early ACA single (TX) of tests/unit/helpers/scan-grid.mjs at life 100: without the rule its plan wins by triggering spending cuts.
const TX = {
  singlePerson: true, ageA: 55, retireAgeA: 55, acaEnabled: true, stateTax: 'tx', spending: 60000, taxable: 600000,
  lifeExpectancyA: 100, rothConvEnabled: true, rothConvStartAge: 55, rothConvEndAge: 74, tradIraA: 0, tradIraB: 0,
  trad401kA: 1200000, trad401kB: 0, rothIraA: 100000, rothIraB: 0, roth401kA: 0, roth401kB: 0, rothIraBasisA: 0, rothIraBasisB: 0,
  cliffGuardEnabled: true, withdrawalMixEnabled: false, guardrailsEnabled: true,
};

it('the automatic plan, Optimize and a stored plan', async () => {
  const w = await world();
  const state = await w.setState(TX);
  const { computeCliffPlan } = await w.load('us/core/projection/run-projection.js');
  const { optimizePlan } = await w.load('us/core/optimizer/plan-search.js');
  const { storeRunContext } = await w.load('us/core/cliff-plan/planning.js');
  const { simulateWith } = await w.load('shared/core/projection/runs.js');
  const { lifetimeSpending } = await w.load('shared/core/analysis/spend-floor.js');
  const spend = (plan) => lifetimeSpending(state, simulateWith(plan ? storeRunContext(state, { plan, planMode: 'apply' }) : storeRunContext(state)));
  const none = spend(null),
    now = computeCliffPlan(storeRunContext(state)),
    before = computeCliffPlan(storeRunContext(state), { spendFloor: null });
  c.expect(spend(before.plan) < 0.99 * none).toBe(true); // the case needs the rule
  c.expect(spend(now.plan) >= none - 1).toBe(true);
  const opt = optimizePlan(storeRunContext(state), { sizedTrials: 1 });
  c.expect(spend(opt.plan) >= none - 1).toBe(true);
  c.expect(opt.measure.spendsLess).toBe(undefined);

  // the old plan, applied: no longer used, and the reason says why (here and in Optimize)
  const storedPlan = { plan: before.plan, objective: 'endValue', madeFor: 'x', taxYear: 2026 },
    ctx = storeRunContext({ ...state, storedPlan });
  const guarded = computeCliffPlan(ctx);
  c.expect([guarded.report.stored.used, guarded.report.stored.reason]).toStrictEqual([false, 'spending']);
  c.expect(guarded.plan).toStrictEqual(now.plan);
  // the rule is off with guardrails off: the same plan and report with and without a floor to find
  const off = { ...state, guardrailsEnabled: false };
  c.expect(computeCliffPlan(storeRunContext(off))).toStrictEqual(computeCliffPlan(storeRunContext(off), { spendFloor: null }));
}, 60000);

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(EXPECTED);
});
