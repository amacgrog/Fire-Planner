// Plan for heirs (spec 2026-12-23-heirs-design.md): the flat price in endTaxUS, the rate reaching each choice, the never-worse check
// in computeCliffPlan, the fingerprints and the Monte Carlo seed. Figures are hand-computed.
import { it, afterAll, expect } from 'vitest';
import { createRequire } from 'node:module';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';

const require = createRequire(import.meta.url);
const { PRE_STEP6_BOND } = require('../../helpers/pre-step6-bond.js');
// A household whose plan ended lower at its own rate without the check (random household 300099 of tests/helpers/random-households.mjs,
// guardrails off so the guardrails rule of spend-floor.js has no part, 22%), measured on the bond settings before Step 6. (Until V272:
// 300023 with guardrails on, whose plan that rule changed; until V287 300118, which the engine fixes of 2026-12-25 moved.)
const MOVER = { ...PRE_STEP6_BOND, ...require('../helpers/heirs-household.json') };

const NEW_COUNT = 99;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

async function setup(patch) {
  const w = await world();
  await w.setState(patch);
  const rp = await w.load('us/core/projection/run-projection.js');
  const solver = await w.load('us/core/cliff-plan/solver.js');
  const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  const { pricingContextFor } = await w.load('shared/core/projection/run-source.js');
  const store = await w.load('shared/core/store.js');
  const { planStats } = await w.load('us/core/projection/engine-state.js');
  // One `apply` run of `plan` on the current state: its ages and end value.
  const measure = async (plan) => {
    const ctx = await w.ctx({ plan, planMode: 'apply', withPlan: true }),
      s = store.state,
      sim = rp.runProjection(ctx, { mode: STANDARD_MODE, source: standardYearSource(s), retireAgeA: s.retireAgeA, retireAgeB: s.retireAgeB });
    return { sim, value: solver.afterTaxEndValueUS(pricingContextFor(ctx), sim), depletedAge: sim.depletedAge, homeDrawAge: sim.homeDrawAge };
  };
  return { w, ...rp, ...solver, store, planStats, measure };
}
const kept = (report) => report.brackets.find((b) => b.bracket === report.keptBracket);
const never = (age) => (age === null ? Infinity : age);

// 1,000,000 traditional, 100,000 of it basis: 900,000 taxed. At 24%, 216,000; at 0%, 0; at 50%, 450,000. End value: 1,000,000 +
// 200,000 Roth + 300,000 taxable + 50,000 cash + 400,000 home - 20,000 loans = 1,930,000 less the tax.
it('the price: a flat rate on the traditional money above the basis', async () => {
  const estate = { profile: {}, traditional: 1000000, traditionalBasis: 100000, roth: 200000, taxable: 300000, cash: 50000, homeEquity: 400000, loans: 20000, lastGain: 0, lastTrad: 0 };
  const { w, endTaxUS, afterTaxEndValueUS } = await setup({ heirsEnabled: true, heirsTaxPct: 24 });
  let ctx = await w.ctx();
  c.expect(endTaxUS(ctx, { estate })).toBe(216000);
  c.expect(afterTaxEndValueUS(ctx, { estate })).toBe(1714000);
  c.expect(endTaxUS(ctx, { estate: { ...estate, traditionalBasis: 0 } })).toBe(240000);
  c.expect(endTaxUS(ctx, { estate: { ...estate, traditional: 0, traditionalBasis: 0 } })).toBe(0);
  c.expect(endTaxUS(ctx, { estate: { ...estate, traditional: 90000 } })).toBe(0);
  c.expect(endTaxUS(ctx, { estate: null })).toBe(0);
  for (const [pct, tax] of [[0, 0], [50, 450000]]) {
    await w.setState({ heirsEnabled: true, heirsTaxPct: pct });
    ctx = await w.ctx();
    c.expect(endTaxUS(ctx, { estate })).toBe(tax);
    c.expect(afterTaxEndValueUS(ctx, { estate })).toBe(1930000 - tax);
  }
});

it('the box off: the plan, the report and the end value are the same for any stored rate, and no check runs', async () => {
  const out = [];
  for (const patch of [{}, { heirsTaxPct: 0 }, { heirsTaxPct: 50 }]) {
    const { w, computeCliffPlan, planStats, measure } = await setup({ ...MOVER, ...patch });
    const r = computeCliffPlan(await w.ctx());
    c.expect(planStats.heirsChecks).toBe(0);
    c.expect('heirsCheck' in r.report).toBe(false);
    out.push({ r, v: (await measure(r.plan)).value });
  }
  c.expect(out[1]).toStrictEqual(out[0]);
  c.expect(out[2]).toStrictEqual(out[0]);
});

it('the never-worse check: where the search ends lower, the plan made with the box off is kept, priced at the heirs\' rate', async () => {
  const off = await setup(MOVER),
    offOut = off.computeCliffPlan(await off.w.ctx());
  const on = await setup({ ...MOVER, heirsEnabled: true, heirsTaxPct: 22 }),
    ctx = await on.w.ctx(),
    out = on.computeCliffPlan(ctx);
  c.expect(on.planStats.heirsChecks).toBe(1);
  c.expect(out.report.heirsCheck).toStrictEqual({ used: true });
  c.expect(out.plan).toStrictEqual(offOut.plan);
  // what the search alone would have kept: the light pass's plan is not it, so the search is run as Optimize's trials run it
  const alone = on.computeCliffPlan(ctx, { mult: [1, 1, 1] });
  c.expect(on.planStats.heirsChecks).toBe(1);
  const a = await on.measure(alone.plan),
    b = await on.measure(out.plan);
  c.expect(a.value < b.value - 1).toBe(true);
  c.expect(kept(out.report).value).toBe(b.value);
  c.expect(out.report.candidates[out.report.keptIndex].value).toBe(b.value);
  c.expect(kept(out.report).depletedAge).toBe(b.depletedAge);
  // the rate only re-prices: the off report still holds its own figure
  c.expect(kept(offOut.report).value).not.toBe(b.value);
});

it('at any rate the plan is never worse, for the heirs, than the plan made with the box off', async () => {
  const off = await setup(MOVER),
    base = off.computeCliffPlan(await off.w.ctx()).plan;
  for (const pct of [0, 12, 24, 32]) {
    const on = await setup({ ...MOVER, heirsEnabled: true, heirsTaxPct: pct }),
      m = await on.measure(on.computeCliffPlan(await on.w.ctx()).plan),
      b = await on.measure(base);
    c.expect(never(m.depletedAge) >= never(b.depletedAge) && never(m.homeDrawAge) >= never(b.homeDrawAge)).toBe(true);
    c.expect(m.value >= b.value - 1).toBe(true);
  }
});

it('a caller\'s memo of the conversions-off planning is not written by the other planning', async () => {
  const { w, computeCliffPlan } = await setup({ ...MOVER, heirsEnabled: true, heirsTaxPct: 22 });
  const own = new Map(),
    ctx = await w.ctx();
  computeCliffPlan(ctx, { mult: [1, 1, 1], noConvMemo: own });
  const shared = new Map();
  computeCliffPlan(ctx, { noConvMemo: shared });
  for (const [k, v] of own) c.expect(kept(shared.get(k).report).value).toBe(kept(v.report).value);
  c.expect(shared.size).toBe(own.size);
});

it('with nothing to search, the light pass still leaves the plan to the full pass', async () => {
  const patch = { ...MOVER, rothConvEnabled: false };
  const { w } = await setup(patch);
  const planning = await w.load('us/core/cliff-plan/planning.js'),
    { cliffPlanStore } = await w.load('us/core/cliff-plan-store.js'),
    { planStats } = await w.load('us/core/projection/engine-state.js');
  planning.refreshCliffPlan({ light: true });
  c.expect(planning.searchPending()).toBe(false);
  await w.setState({ ...patch, heirsEnabled: true, heirsTaxPct: 12 });
  planning.refreshCliffPlan({ light: true });
  c.expect(planning.searchPending()).toBe(true);
  c.expect(planStats.heirsChecks).toBe(0);
  planning.refreshCliffPlan();
  c.expect(planning.searchPending()).toBe(false);
  c.expect(planStats.heirsChecks).toBe(1);
  c.expect(cliffPlanStore.report.searched).toBe(true);
});

it('Optimize: only its starting planning runs the check, and it never ends below it', async () => {
  const { w, planStats } = await setup({ ...MOVER, heirsEnabled: true, heirsTaxPct: 22 });
  const { optimizePlan } = await w.load('us/core/optimizer/plan-search.js');
  const r = optimizePlan(await w.ctx());
  c.expect(r.plannings > 1).toBe(true);
  c.expect(planStats.heirsChecks).toBe(1);
  c.expect(r.measure.score >= r.base.score).toBe(true);
  c.expect(r.base.report.heirsCheck.used).toBe(true);
});

// The rate prices each choice: a lower rate can only raise what a fixed plan leaves, by the traditional money left times the difference.
it('the rate reaches a market-history outcome and the claiming search', async () => {
  const at = async (pct) => {
    const { w, store } = await setup({ ...MOVER, rothConvEnabled: false, spending: 40000, ssBenefitBasisA: 'pia', ssBenefitBasisB: 'pia', heirsEnabled: true, heirsTaxPct: pct });
    const { historyOutcomeSteps } = await w.load('shared/core/analysis/history-rank.js');
    const { claimSearchSteps } = await w.load('us/core/optimizer/claim-search.js');
    const { ownPlanContextFor } = await w.load('us/core/projection/store-context.js');
    const { stateContextFor } = await w.load('shared/ui/results/state-context.js');
    const it1 = historyOutcomeSteps(await w.ctx(), store.state, null);
    let h = it1.next();
    while (!h.done) h = it1.next();
    const contextFor = stateContextFor(),
      it2 = claimSearchSteps(contextFor(store.state), contextFor, (p, r) => ownPlanContextFor(p)(r));
    let first = it2.next();
    while (!first.done) first = it2.next();
    return { history: h.value.outcomes, claim: JSON.stringify(first.value) };
  };
  const low = await at(0),
    high = await at(40);
  c.expect(low.history.every((v, i) => v >= high.history[i])).toBe(true);
  c.expect(low.history.some((v, i) => v > high.history[i] + 1000)).toBe(true);
  c.expect(low.claim).not.toBe(high.claim);
});

it('both fingerprints and the Monte Carlo seed: untouched while off, the rate counted while on, the seed never', async () => {
  const w = await world();
  const { normalizeState } = await w.load('us/ui/inputs/normalize-state.js');
  const { planFingerprintJson, historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const { monteCarloSeed } = await w.load('shared/core/projection/simulate.js');
  const base = normalizeState({}),
    { heirsEnabled, heirsTaxPct, ...before } = base;
  c.expect([heirsEnabled, heirsTaxPct]).toStrictEqual([false, 24]);
  const seed = monteCarloSeed(2026, 1000, before);
  for (const pct of [0, 24, 50]) {
    const s = { ...base, heirsTaxPct: pct };
    c.expect(planFingerprintJson(s)).toBe(planFingerprintJson(before));
    c.expect(historyPlanFingerprint(s)).toBe(historyPlanFingerprint(before));
    c.expect(monteCarloSeed(2026, 1000, { ...s, heirsEnabled: true })).toBe(seed);
  }
  const on = (pct) => ({ ...base, heirsEnabled: true, heirsTaxPct: pct });
  c.expect(planFingerprintJson(on(24))).not.toBe(planFingerprintJson(base));
  c.expect(planFingerprintJson(on(24))).not.toBe(planFingerprintJson(on(22)));
  c.expect(historyPlanFingerprint(on(24))).not.toBe(historyPlanFingerprint(base));
  c.expect(historyPlanFingerprint(on(24))).not.toBe(historyPlanFingerprint(on(22)));
});

it('a stored end-value plan and a history plan across on, a new rate, and off', async () => {
  const { w, computeCliffPlan, store } = await setup(MOVER);
  const { historyPlanFingerprint } = await w.load('us/core/cliff-plan/plan-fingerprint.js');
  const plan = computeCliffPlan(await w.ctx()).plan;
  const stored = (objective, madeFor) => ({ v: 1, plan, objective, mult: [1, 1, 1], madeFor, taxYear: 2026, summary: { gain: 0, success: { hist: [0.9, 0.9], mc: [0.9, 0.9] } } });
  const verdict = async (sp, patch) => {
    await w.setState({ ...MOVER, storedPlan: sp, ...patch });
    c.expect(store.state.storedPlan === null).toBe(false);
    return computeCliffPlan(await w.ctx()).report.stored;
  };
  const hist = stored('histSurvive', historyPlanFingerprint(store.state));
  c.expect((await verdict(hist, {})).reason).toBe('kept');
  c.expect((await verdict(hist, { heirsEnabled: true })).reason).toBe('stale');
  c.expect((await verdict(hist, { heirsEnabled: true, heirsTaxPct: 12 })).used).toBe(false);
  c.expect((await verdict(hist, { heirsTaxPct: 12 })).reason).toBe('kept');
  const end = stored('endValue', 'x');
  c.expect((await verdict(end, {})).reason).toBe('tie');
  // At 22% the automatic plan is this very plan (the check), at 0% another one beats it.
  c.expect((await verdict(end, { heirsEnabled: true, heirsTaxPct: 22 })).reason).toBe('tie');
  c.expect((await verdict(end, { heirsEnabled: true, heirsTaxPct: 0 })).used).toBe(false);
});

it('the "What I leave behind" clause: the run total less the rate times the traditional money left, in today\'s dollars', async () => {
  const w = await world();
  const { legacyExtra } = await w.load('us/core/analysis/legacy-value.js');
  // The estate and the last row of a run, by hand: $1,000,000 in all, $400,000 of it traditional (no basis), prices doubled.
  const sim = {
    rows: [{ total: 1000000, year: 30, cumFactor: 1.9, endFactor: 2 }],
    estate: { profile: {}, traditional: 400000, traditionalBasis: 0, roth: 0, taxable: 600000, cash: 0, homeEquity: 0, loans: 0 },
  };
  const clause = async (patch) => {
    await w.setState(patch);
    return legacyExtra(await w.ctx(), sim);
  };
  c.expect(await clause({ heirsEnabled: false, heirsTaxPct: 25 })).toBe('');
  // 1,000,000 - 100,000 = 900,000, halved.
  c.expect(await clause({ heirsEnabled: true, heirsTaxPct: 25 })).toBe(", about $450K after your heirs' income tax at 25%");
  c.expect(await clause({ heirsEnabled: true, heirsTaxPct: 0 })).toBe(''); // no tax: nothing to add
});

it('the guidance goals ask for the rate only while the box is on', async () => {
  const w = await world();
  const { goalBroughtIds } = await w.load('shared/core/inputs/guidance-scope.js');
  const { defaults } = await w.load('us/core/inputs/defaults.js');
  for (const goal of ['convert', 'legacy']) {
    const s = { ...defaults, guidanceGoals: [goal] };
    c.expect(goalBroughtIds(s).has('heirsTaxPct')).toBe(false);
    c.expect(goalBroughtIds({ ...s, heirsEnabled: true }).has('heirsTaxPct')).toBe(true);
  }
});

it('the check\'s rule, by hand: earlier depletion or home draw first, then more than $1', async () => {
  const w = await world();
  const { heirsCheckTakes } = await w.load('us/core/cliff-plan/solver.js');
  const m = (depletedAge, homeDrawAge, score) => ({ depletedAge, homeDrawAge, score });
  // [the plan made with the box off, the searched one, taken]
  for (const [alt, best, taken] of [
    [m(null, null, 100), m(90, null, 900), true], // the searched one runs out, the other never
    [m(92, null, 100), m(90, null, 900), true],
    [m(null, null, 100), m(null, 85, 900), true], // it draws on the house, the other never
    [m(90, null, 900), m(null, null, 100), false], // the other way round: more money does not buy an earlier end
    [m(null, 85, 900), m(null, null, 100), false],
    [m(90, null, 101), m(90, null, 100), false], // equal ages: more than $1
    [m(90, null, 101.5), m(90, null, 100), true],
    [m(null, null, 100), m(null, null, 900), false],
  ])
    c.expect(heirsCheckTakes(alt, best)).toBe(taken);
});

it('the check plans with the caller\'s own options, and the summary says it stepped in', async () => {
  const { cliffPlanSummary } = await (await world()).load('us/core/cliff-plan/planning.js');
  const SAID = ' Planned as without Plan for heirs: that plan does better for your heirs here.';
  for (const [patch, pct, opts] of [
    [{ withdrawalMixEnabled: true }, 32, { levers: false }],
    [{ withdrawalMixEnabled: true }, 22, { levers: false }],
  ]) {
    const off = await setup({ ...MOVER, ...patch }),
      offOut = off.computeCliffPlan(await off.w.ctx(), opts),
      offDefault = off.computeCliffPlan(await off.w.ctx());
    c.expect(offOut.plan).not.toEqual(offDefault.plan);
    const on = await setup({ ...MOVER, ...patch, heirsEnabled: true, heirsTaxPct: pct }),
      out = on.computeCliffPlan(await on.w.ctx(), opts);
    c.expect(out.plan).toStrictEqual(offOut.plan);
    c.expect(cliffPlanSummary(out.plan, out.report).endsWith(SAID)).toBe(true);
  }
});
