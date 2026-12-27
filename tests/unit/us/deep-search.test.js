// Search deeper (spec 2026-12-23-deep-search-design.md; src/us/core/optimizer/deep-search.js): each kind of move finds a gain, the plan
// offered against Optimize's (never worse, never spending less, naming no year it does not follow), an applied plan in use, the budgets, the
// history check and the results that skip it. The households are seeds of tests/helpers/random-households.mjs, found with a scratch scan
// that ran one move at a time; guardrails are off unless named. Values are compared between runs of one process, never literals.
import { it, afterAll, expect } from 'vitest';
import { world } from '../helpers/world.js';
import { makeCounter } from '../helpers/count.js';
import { household } from '../../helpers/random-households.mjs';

const NEW_COUNT = 165;
const c = makeCounter();
afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(NEW_COUNT);
});

const seed = (n, patch) => ({ ...household(n).p, guardrailsEnabled: false, ...patch });
const late = (x) => (x === null ? Infinity : x);
const envelope = (r, over = {}) => ({ v: 1, plan: r.plan, objective: 'endValue', mult: r.mult, madeFor: 'test', taxYear: 2026, summary: { gain: r.gain, success: { hist: [null, null], mc: [null, null] } }, ...over });

async function setup(patch) {
  const w = await world();
  await w.setState(patch);
  const store = await w.load('shared/core/store.js');
  const ds = await w.load('us/core/optimizer/deep-search.js');
  const { lifetimeSpending } = await w.load('shared/core/analysis/spend-floor.js');
  const { optimizePlan } = await w.load('us/core/optimizer/plan-search.js');
  const { isValidStoredPlan, orderPhasesOf } = await w.load('us/core/cliff-plan/plan-shape.js');
  const { bracketCandidateBetter } = await w.load('us/core/cliff-plan/solver.js');
  const { runProjection, lineFell } = await w.load('us/core/projection/run-projection.js');
  const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  const { US_OBJECTIVES } = await w.load('us/core/optimizer/objectives.js');
  const { pct } = await w.load('shared/core/format/numbers.js');
  const deep = async (opts) => ds.deepSearch(await w.ctx(), opts);
  // One `apply` run of `plan` on the state, no stored plan in its inputs.
  const apply = async (plan) => {
    const was = store.state;
    await w.setState({ ...was, storedPlan: null });
    const s = store.state,
      sim = runProjection(await w.ctx({ plan, planMode: 'apply', withPlan: true }), { mode: STANDARD_MODE, source: standardYearSource(s), retireAgeA: s.retireAgeA, retireAgeB: s.retireAgeB }),
      value = US_OBJECTIVES.endValue.value(await w.ctx(), sim),
      last = sim.rows[sim.rows.length - 1];
    const out = { sim, value, score: value, depletedAge: sim.depletedAge, homeDrawAge: sim.homeDrawAge, spend: lifetimeSpending(s, sim), deflator: Math.pow(1 + pct(s.inflation), last.year + 1) };
    store.assignState(was);
    return out;
  };
  // What every offered plan must be, against Optimize's `o`.
  const checkOffered = async (r, o) => {
    const a = await apply(r.plan),
      b = await apply(o.plan);
    c.expect(r.deep.outcome).toBe('better');
    c.expect([r.winner, r.report]).toStrictEqual(['search', null]);
    c.expect(r.mult).toBe(r.plan.mult);
    c.expect(isValidStoredPlan(envelope(r))).toBe(true);
    c.expect(bracketCandidateBetter(a, b)).toBe(true);
    c.expect([r.measure.value, r.measure.score, r.measure.depletedAge, r.measure.homeDrawAge]).toStrictEqual([a.value, a.value, a.depletedAge, a.homeDrawAge]);
    c.expect(a.spend >= b.spend).toBe(true);
    c.expect(ds.historyHolds(r.deep.history.deep, r.deep.history.opt)).toBe(true);
    const rows = new Map(a.sim.rows.map((x) => [x.age, x])),
      was = new Map(b.sim.rows.map((x) => [x.age, x])),
      eq = (x, y) => JSON.stringify(x) === JSON.stringify(y),
      missed = [];
    for (const k in r.plan.intents) if (!rows.get(+k)?.cliffChoice && !(eq(o.plan.intents[k], r.plan.intents[k]) && !was.get(+k)?.cliffChoice)) missed.push('intent ' + k);
    for (const k in r.plan.orders) if (rows.get(+k)?.drawOrder !== r.plan.orders[k]) missed.push('order ' + k);
    for (const k in r.plan.splits) if (rows.get(+k)?.drawSplit !== r.plan.splits[k]) missed.push('split ' + k);
    c.expect(missed).toStrictEqual([]);
    // no line target fell back, but one Optimize's plan names and misses too
    c.expect(r.plan.conv !== null && lineFell(r.plan.conv, a.sim, (k, t) => o.plan.conv !== null && eq(o.plan.conv[k], t) && lineFell({ [k]: t }, b.sim))).toBe(false);
    return { a, b };
  };
  return { w, store, ds, deep, apply, checkOffered, orderPhasesOf, lineFell, optimize: async () => optimizePlan(await w.ctx()) };
}

// One move at a time: the part of the plan that move writes is the only part that changed (an order drops with orderPhases).
for (const [name, n, moves, fields] of [
  ['a stay-under in one year', 300010, 'i', ['intents', 'family']],
  ['stay-unders in two neighbouring years', 300012, 'p', ['intents', 'family']],
  ['a conversion target in one year', 300025, 'c', ['conv']],
  ['a conversion target over a run of years', 300025, 'b', ['conv']],
  ['the withdrawal order', 300031, 'o', ['orders']],
])
  it('a move alone finds a gain: ' + name, async () => {
    const { w, deep, optimize, checkOffered, orderPhasesOf } = await setup(seed(n));
    const r = await deep({ moves }),
      o = await optimize();
    await checkOffered(r, o);
    // orders and splits may also lose the years Optimize's plan named and no year followed
    const lost = (k) => r.plan[k] === null || Object.keys(r.plan[k]).every((a) => o.plan[k] !== null && o.plan[k][a] === r.plan[k][a]);
    c.expect(Object.keys(r.plan).filter((k) => JSON.stringify(r.plan[k]) !== JSON.stringify(o.plan[k]) && !fields.includes(k) && !((k === 'orders' || k === 'splits') && lost(k)) && k !== 'orderPhases')).toStrictEqual([]);
    c.expect(r.plan.orderPhases).toStrictEqual(orderPhasesOf(await w.ctx(), r.plan.orders));
  });

// Seed 300031: no conversions, Optimize wins with a plan of its own; with every move.
it('every move: the gain is against the automatic plan, Optimize is untouched and the slices give the same result', async () => {
  const { w, ds, deep, optimize, apply, checkOffered } = await setup(seed(300031));
  const o = await optimize(),
    gen = ds.deepSearchSteps(await w.ctx()),
    seen = [];
  let x = gen.next();
  for (; !x.done; x = gen.next()) seen.push(x.value);
  const r = x.value,
    { a } = await checkOffered(r, o),
    today = await apply(o.base.plan);
  c.expect(r.gain).toBe((a.value - today.value) / a.deflator);
  c.expect(r.gain > o.gain).toBe(true);
  // the steps: Optimize's, its result once, a step a trial, a step a start year for each plan
  c.expect(seen.filter((v) => v.kind === 'optimized').map((v) => v.result)).toStrictEqual([o]);
  c.expect(seen.filter((v) => v.kind === 'plan-next').length).toBe(o.plannings);
  const polish = seen.filter((v) => v.phase === 'polish'),
    hist = seen.filter((v) => v.phase === 'history');
  c.expect(polish.map((v) => v.tried)).toStrictEqual(polish.map((v, i) => i + 1));
  c.expect([hist.length, hist[hist.length - 1].done, hist[0].of]).toStrictEqual([2 * r.deep.history.opt.n, 2 * r.deep.history.opt.n, 2 * r.deep.history.opt.n]);
  // a household that does not convert gets no conversion target
  c.expect(r.plan.conv).toBe(null);
  c.expect(await deep()).toStrictEqual(r);
});

// Seed 300019 (300013 until V287): conversions on, Optimize offers nothing over the automatic plan (its winner is 'base').
it('the polish stands where Optimize finds nothing', async () => {
  const { deep, optimize, checkOffered } = await setup(seed(300019));
  const o = await optimize(),
    r = await deep({ moves: 'o' });
  c.expect(o.winner).toBe('base');
  c.expect(o.gain).toBe(0);
  await checkOffered(r, o);
  c.expect(r.gain > 1).toBe(true);
});

it('an applied plan in use: polished from it, the gain against it; made for another bracket, its targets are dropped', async () => {
  const s = await setup(seed(300031));
  const o = await s.optimize(),
    st = s.store.state;
  await s.w.setState({ ...st, storedPlan: envelope(o) });
  const held = await s.optimize();
  c.expect([held.winner, held.current.inUse]).toStrictEqual(['current', true]);
  const r = await s.deep();
  const { a, b } = await s.checkOffered(r, held);
  c.expect(r.gain).toBe((a.value - b.value) / a.deflator);
  c.expect(JSON.stringify(s.store.state.storedPlan)).toBe(JSON.stringify(envelope(o)));
  // applied again, the deeper plan is what runs, and nothing more is found from it
  await s.w.setState({ ...st, storedPlan: envelope(r) });
  const again = await s.deep();
  c.expect(again.current.inUse).toBe(true);
  c.expect(again.gain).toBe(0);
  c.expect(again.deep.outcome).toBe('none');
  // the same plan named for another bracket setting runs at the setting: the polish names the setting
  const from = st.rothConvBracket === 22 ? 24 : 22;
  await s.w.setState({ ...st, storedPlan: envelope({ ...o, plan: { ...o.plan, bracket: from, bracketFrom: from, conv: { 70: 'none' } } }) });
  const other = await s.deep();
  c.expect([other.deep.outcome, other.plan.bracket, other.plan.bracketFrom, other.plan.conv]).toStrictEqual(['better', st.rothConvBracket, st.rothConvBracket, null]);
  c.expect(other.measure).toStrictEqual(r.measure);
});

// Seed 300024 with guardrails (300028 until V287, 300004 until the state corrections of V310): with the rule switched off the search offers another plan, one that spends less over life.
it('guardrails: a plan that wins by spending less is refused', async () => {
  const { deep, optimize, checkOffered } = await setup(seed(300024, { guardrailsEnabled: true }));
  await checkOffered(await deep(), await optimize());
});

// Seed 300021 at a 24% heirs' rate: without the rule the search offers a plan that names a stay-under its year misses.
it('a plan that names a stay-under its year misses is refused', async () => {
  const { deep, optimize, checkOffered } = await setup(seed(300021, { heirsEnabled: true, heirsTaxPct: 24 }));
  await checkOffered(await deep(), await optimize());
});

// Seed 300017 (300020 until V287, where one pass without the rule kept a line target that fell back in its year; of the first 140 seeds
// none does now, so the rule itself is held by the lineFell test below and this checks the offered plan).
it('a plan whose line target falls back is refused', async () => {
  const { deep, optimize, checkOffered } = await setup(seed(300017));
  await checkOffered(await deep({ moves: 'cbo', passes: 1 }), await optimize());
});

// Seed 300028: the orders alone find a gain under 0.1% of the end value; it is not offered, and the history check does not run.
it('a gain too small to matter is not offered', async () => {
  const { deep, optimize } = await setup(seed(300028));
  const r = await deep({ moves: 'o', passes: 1 }),
    { deep: d, ...rest } = r;
  c.expect(rest).toStrictEqual(await optimize());
  c.expect([d.outcome, d.history, d.runs > 0]).toStrictEqual(['none', null, true]);
});

it('a line target that fell back is refused, unless the year is exempt', async () => {
  const { lineFell } = await setup({});
  const line = { id: 'aca400', ret: 'H', side: 'under' },
    sim = { rows: [{ age: 60, convChoice: 'the bracket conversion (target not reachable this year)' }, { age: 61 }] };
  c.expect(lineFell({ 60: line }, sim)).toBe(true);
  c.expect(lineFell({ 61: line }, sim)).toBe(false);
  c.expect(lineFell({ 60: 'none' }, sim)).toBe(false);
  c.expect(lineFell({ 60: line }, sim, (age, t) => age === 60 && t === line)).toBe(false);
  c.expect(lineFell({ 60: line }, sim, () => false)).toBe(true);
});

// Seed 300025: a new target makes a year convert, so the order Optimize's plan names there is no longer followed (checkOffered: no
// offered plan keeps one). Put back, it changes no row.
it('an order no year follows any more leaves the plan, and the run is the same with it', async () => {
  const { deep, optimize, apply } = await setup(seed(300025));
  const o = await optimize(),
    r = await deep({ moves: 'c' }),
    gone = Object.keys(o.plan.orders).filter((a) => r.plan.orders === null || r.plan.orders[a] === undefined);
  c.expect(gone.length > 0).toBe(true);
  c.expect((await apply({ ...r.plan, orders: o.plan.orders, orderPhases: o.plan.orderPhases })).sim.rows).toStrictEqual((await apply(r.plan)).sim.rows);
});

it('the budgets: a run budget and a pass budget end the polish, still never worse', async () => {
  const { deep, optimize } = await setup(seed(300031));
  const o = await optimize(),
    none = await deep({ budget: 0 }),
    few = await deep({ budget: 20 }),
    one = await deep({ passes: 1 });
  c.expect(none).toStrictEqual({ ...o, deep: { runs: 0, passes: 1, budgetHit: true, outcome: 'none', history: null } });
  c.expect([few.deep.budgetHit, few.deep.runs <= 21, few.measure.value >= o.measure.value]).toStrictEqual([true, true, true]);
  c.expect([one.deep.passes, one.deep.budgetHit, one.measure.value >= o.measure.value]).toStrictEqual([1, false, true]);
});

const stats = (survived, median, worst10, n = 60) => ({ survived, n, failedYears: 0, median, worst10 });
it('the history comparison: each limit refuses on its own, by more than 0.1%', async () => {
  const { ds } = await setup({});
  const o = stats(55, 1000000, 200000);
  for (const [d, ok] of [
    [stats(55, 1000000, 200000), true],
    [stats(54, 2000000, 400000), false],
    [stats(55, 999000, 200000), true],
    [stats(55, 998999, 400000), false],
    [stats(55, 1000000, 199800), true],
    [stats(56, 2000000, 199799), false],
    [stats(55, 1000000, 200000, 0), false],
  ])
    c.expect(ds.historyHolds(d, o)).toBe(ok);
  c.expect(ds.historyHolds(stats(40, 0, 0), stats(40, 0, 0))).toBe(true);
});

// Seed 300019, the runs of targets alone: worth more on the plan's rates, worse in market history.
it("refused by the history check: Optimize's plan, and it says so", async () => {
  const { ds, deep, optimize } = await setup(seed(300019));
  const o = await optimize(),
    r = await deep({ moves: 'b' }),
    { deep: d, ...rest } = r;
  c.expect(rest).toStrictEqual(o);
  c.expect(d.outcome).toBe('history');
  c.expect(ds.historyHolds(d.history.deep, d.history.opt)).toBe(false);
});

it("no check can run: Optimize's result, no polish", async () => {
  for (const patch of [
    { marketScenario: { kind: 'inflation', order: 'standard', spell: { age: 67, years: 2, inflation: 25, bondReturn: 0, stockReturn: null } } },
    { cliffGuardEnabled: false },
    // longer than the market data: no full run of start years
    { singlePerson: true, ageA: 5, retireAgeA: 5, lifeExpectancyA: 110, rothConvEnabled: false },
  ]) {
    const { deep, optimize } = await setup(seed(300031, patch));
    c.expect(await deep()).toStrictEqual({ ...(await optimize()), deep: { runs: 0, passes: 0, budgetHit: false, outcome: 'none', history: null } });
  }
});
