// The ACA settlement (US, docs/superpowers/specs/2026-12-23-aca-settlement-design.md): a year that converts nothing, settles over the
// household's ACA 400% line and also settles at or under it at the credited price keeps the under-the-line answer; any other year is
// the year without the try, to the last bit. Tests: the cases that showed the problem (the made-up single person of the gap table), the
// try that runs out of passes, the year after a large conversion, the identities (a failed try, the dry mode, a year that needs no
// try), Medicaid expansion and self-employment, the plan phases with the replay check, and a historical path.
// `ctx.test.acaRetryMode`: null (shipped), 'off' (never tries), 'dry' (every try runs, then is failed).
import { createRequire } from 'node:module';
import { it, expect, afterAll } from 'vitest';
import { world } from '../helpers/world.js';
import { engine } from '../helpers/engine.js';
import { usPlan } from '../helpers/us-plan.js';
import { makeCounter } from '../helpers/count.js';
import { GAP_CASES, scanHouseholds } from '../helpers/scan-grid.mjs';

const { PRE_STEP6_BOND } = createRequire(import.meta.url)('../../helpers/pre-step6-bond.js');
const c = makeCounter();
const HH1 = { ...GAP_CASES[0].patch(90, 90), acaEnhanced: false }; // 55, single, Texas, on the marketplace
const HH2 = { ...GAP_CASES[2].patch(90, 90), acaEnhanced: false }; // a couple of 58, New York (Medicaid expansion)
const gridOf = (filing, age, trad, taxable, spending, conv) => scanHouseholds({ conversions: conv }).find((x) => x.g.filing === filing && x.g.age === age
  && x.g.trad === trad && x.g.taxable === taxable && x.g.spending === spending && x.g.elections === 'none').patch;

// One plan-free run and its trace in a fresh world; `line(size, i)` is the ACA 400% line of a household in year i.
async function runOf(patch, mode = null) {
  const w = await world();
  (await w.load('us/core/test-hooks.js')).assignAcaRetryMode(mode);
  await w.setState(patch);
  const { fplForHousehold, acaNetCost } = await w.load('us/core/healthcare/aca.js');
  const { runProjection } = await w.load('us/core/projection/run-projection.js');
  const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  const ctx = await w.ctx();
  const trace = [];
  const sim = runProjection(ctx, { mode: STANDARD_MODE, source: standardYearSource(ctx.inputs), retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB, trace });
  return { sim, rows: sim.rows, trace, line: (size, i) => fplForHousehold(ctx, size, i) * 4, net: (magi, size, gross, i) => acaNetCost(ctx, magi, size, gross, i), stats: { ...ctx.stats.magi } };
}
const sum = (trace, k) => trace.reduce((s, t) => s + t[k], 0);

it('the first year with no conversions settles under the line, at the credited premium', async () => {
  const off = await runOf({ ...HH1, rothConvEnabled: false }, 'off'), on = await runOf({ ...HH1, rothConvEnabled: false });
  const line = on.line(1, 0);
  c.expect(off.rows[0].magiProxy > line).toBe(true); // the premise: over the line without the try
  c.expect(on.rows[0].magiProxy <= line).toBe(true);
  // the premium is priced within the iteration's $1 of the row's MAGI
  c.expect(Math.abs(on.rows[0].healthcare - on.net(on.rows[0].magiProxy, 1, off.rows[0].healthcare, 0)) <= 1).toBe(true);
});

it('no premium jump between spending x0.95 and x1.05', async () => {
  for (let k = -10; k <= 10; k++) {
    const r = await runOf({ ...HH1, rothConvEnabled: false, spending: 60000 * (1 + k * 0.005) });
    c.expect(r.rows[0].magiProxy <= r.line(1, 0), `spending ${k * 0.5}%`).toBe(true);
  }
});

it('the 22% fill of the first year stops at the line', async () => {
  const off = await runOf(HH1, 'off'), on = await runOf(HH1);
  c.expect(off.rows[0].magiProxy > off.line(1, 0)).toBe(true); // the premise
  c.expect(on.rows[0].magiProxy <= on.line(1, 0)).toBe(true);
  c.expect(on.rows[0].conversionAmount > 0).toBe(true);
  c.expect(on.rows[0].healthcare < off.rows[0].healthcare).toBe(true);
});

it('a try that runs out of passes under the line is kept', async () => {
  // the damped steps end $1.09 apart at 57 (the Fable review, 2026-12-23): the forced pick re-runs the try's best pass
  const patch = gridOf('mfj', 52, 1500000, 300000, 60000, false);
  const off = await runOf(patch, 'off'), on = await runOf(patch);
  const i = 5;
  c.expect(on.rows[i].age).toBe(57);
  c.expect(off.rows[i].magiProxy > off.line(2, i)).toBe(true);
  c.expect(on.rows[i].magiProxy <= on.line(2, i)).toBe(true);
  c.expect(on.trace[i].forcedPass).toBe(true);
  c.expect(on.rows[i].healthcare < off.rows[i].healthcare).toBe(true);
});

it('a year after a large conversion is tried although its estimate is far over the line', async () => {
  const patch = gridOf('mfj', 52, 1500000, 2000000, 60000, true);
  const off = await runOf(patch, 'off'), on = await runOf(patch);
  // a year whose estimate starts more than twice its premium over the line (last year's draw), kept under it by the try
  const hit = on.trace.findIndex((t, i) => t.acaTries > t.acaTryFails && on.rows[i].magiProxy <= on.line(2, i)
    && i > 0 && on.rows[i - 1].conversionAmount > 100000);
  c.expect(hit > 0).toBe(true);
  c.expect(off.rows[hit].magiProxy > off.line(2, hit)).toBe(true);
});

// The self-employed single person: a small business (its 162(l) deduction moves with the premium).
const SELF = { ...HH1, incomeSources: [{ amount: 12000, startAge: 55, endAge: 64, followGrowth: false, growth: 0, owner: 'A', kind: 'self', contribute: false,
  deferralType: 'traditional', deferralPct: 0, matchPct: 0, afterTaxPct: 0, personalPct: 0, profitSharingPct: 0, healthPremium: 0 }] };
const DRY = [
  ['the single person', HH1], ['the single person, no conversions', { ...HH1, rothConvEnabled: false }], ['the New York couple', HH2],
  ['a couple of 52', gridOf('mfj', 52, 1500000, 300000, 60000, false)], ['a rich couple of 52', gridOf('mfj', 52, 500000, 2000000, 60000, true)],
  ['a parent', gridOf('hoh', 52, 500000, 300000, 60000, true)], ['self-employed', SELF],
];
it('a failed try leaves the year as it was: the dry run is the off run, row for row', async () => {
  let tries = 0;
  for (const [name, patch] of DRY) {
    const off = await runOf(patch, 'off'), dry = await runOf(patch, 'dry');
    c.expect(dry.rows, name).toStrictEqual(off.rows);
    c.expect(dry.stats, name).toStrictEqual(off.stats);
    c.expect(dry.trace.map((t) => t.passes), name).toStrictEqual(off.trace.map((t, i) => t.passes + dry.trace[i].acaTryPasses));
    c.expect(sum(dry.trace, 'acaTries'), name).toBe(sum(dry.trace, 'acaTryFails'));
    c.expect(sum(off.trace, 'acaTries'), name).toBe(0);
    tries += sum(dry.trace, 'acaTries');
  }
  c.expect(tries > 0).toBe(true); // the premise: tries ran
});

it('a year over the line at both prices keeps its row', async () => {
  // taxable 2,000k: the dividends put every marketplace year over the line
  const patch = gridOf('single-person', 52, 1500000, 2000000, 130000, false);
  const off = await runOf(patch, 'off'), on = await runOf(patch);
  c.expect(off.rows.some((r, i) => r.age < 65 && r.magiProxy > off.line(1, i))).toBe(true);
  c.expect(on.rows).toStrictEqual(off.rows);
});

it('a year that finds its own way under the line is not tried', async () => {
  const patch = { ...HH1, rothConvEnabled: false, spending: 45000 };
  const on = await runOf(patch), off = await runOf(patch, 'off');
  let seen = 0;
  for (let i = 0; on.rows[i].age < 65; i++) {
    if (off.rows[i].magiProxy > off.line(1, i)) break; // (later years start from a row the try may have moved)
    seen++;
    c.tick();
    expect.soft(on.trace[i].acaTries, `at ${on.rows[i].age}`).toBe(0);
  }
  c.expect(seen > 0).toBe(true);
});

it('Medicaid expansion and self-employment: every kept year is under the line at its own premium', async () => {
  // each household has a kept year (found by a scan of the spending, the business and the taxable account)
  const cases = [
    ['single, NY', { ...HH1, stateTax: 'ny' }, 1],
    ['couple, NY', { ...HH2, taxable: 400000, spending: 90000 }, 2],
    ['self-employed', { ...SELF, spending: 70000 }, 1],
    ['self-employed, no conversions', { ...SELF, spending: 70000, rothConvEnabled: false }, 1],
  ];
  for (const [name, patch, size] of cases) {
    const on = await runOf(patch), off = await runOf(patch, 'off');
    let kept = 0;
    on.trace.forEach((t, i) => {
      if (!(t.acaTries > t.acaTryFails)) return;
      kept++;
      const row = on.rows[i];
      c.expect(row.magiProxy <= on.line(size, i), `${name} at ${row.age}`).toBe(true);
      // the credited premium of the row's own MAGI (no gross premium in reach), within the iteration's $1
      c.expect(Math.abs(row.healthcare - on.net(row.magiProxy, size, 1e9, i)) <= 1, `${name} at ${row.age}`).toBe(true);
    });
    c.expect(kept > 0, name).toBe(true);
    c.expect(on.stats.unresolved <= off.stats.unresolved, name).toBe(true);
  }
});

it('the plan phases replay a tried year exactly', async () => {
  // choose (natural, sized, order and trial phases) and apply, with the replay check on; the couples filing two returns have no
  // household line, so their split phases never try
  let tries = 0;
  for (const patch of [HH1, HH2, gridOf('single-couple', 52, 1500000, 300000, 130000, true)]) {
    const w = await world();
    const hooks = await w.load('us/core/test-hooks.js');
    hooks.assignReplayCheck(true);
    await w.setState(patch);
    const e = await engine(w);
    e.simulate(); // the plan search and the apply run
    const trace = e.accountTrace();
    if (patch.filingStatus === 'single') c.expect(sum(trace, 'acaTries')).toBe(0);
    else tries += sum(trace, 'acaTries');
    c.expect(hooks.testHooks.replayMismatch).toBe(0);
    c.expect(hooks.testHooks.replayCheckedForced + hooks.testHooks.replayCheckedR6 + hooks.testHooks.replayCheckedSeedP5 > 0).toBe(true);
  }
  c.expect(tries > 0).toBe(true); // the premise: applied years tried
});

it('choose and apply agree in the order phase, tries on, and dry is off there too', async () => {
  const out = {};
  for (const mode of [null, 'off', 'dry']) {
    const w = await world();
    (await w.load('us/core/test-hooks.js')).assignAcaRetryMode(mode);
    await w.setState({ ...HH1, spending: 70000 });
    const P = await usPlan(w);
    const { makePlan } = await w.load('us/core/cliff-plan/plan-shape.js');
    const plan = makePlan({ bracket: 22, bracketFrom: 22, levers: { order: true, split: false } });
    const chosen = P.runPlanMode({ planMode: 'choose', plan });
    const applied = P.runPlanMode({ planMode: 'apply', plan: { ...plan, intents: chosen.intents || {}, orders: chosen.orderIntents || {} } });
    out[mode] = { chosen: chosen.rows, applied: applied.rows };
  }
  c.expect(out.dry.chosen).toStrictEqual(out.off.chosen);
  c.expect(out.dry.applied).toStrictEqual(out.off.applied);
  c.expect(out.null.applied.map((r) => r.total)).toStrictEqual(out.null.chosen.map((r) => r.total));
});

it('as shipped, a plan still keeps ACA stay-unders and sized years', async () => {
  const w = await world();
  await w.setState({ ...PRE_STEP6_BOND, ...GAP_CASES[0].patch(90, 90), acaEnhanced: false, bondYears: 0 });
  const { computeCliffPlan, runProjection } = await w.load('us/core/projection/run-projection.js');
  const { STANDARD_MODE } = await w.load('us/core/projection/year-modes.js');
  const { standardYearSource } = await w.load('shared/core/projection/year-sources.js');
  const { fplForHousehold, acaNetCost } = await w.load('us/core/healthcare/aca.js');
  const { state } = await w.load('shared/core/store.js');
  const ctx = await w.ctx(),
    { plan } = computeCliffPlan(ctx);
  const ap = await w.ctx({ planMode: 'apply', plan });
  const { rows } = runProjection(ap, { mode: STANDARD_MODE, source: standardYearSource(state), retireAgeA: state.retireAgeA, retireAgeB: state.retireAgeB });
  const kept = Object.keys(plan.intents).filter((a) => plan.intents[a].kind === 'under' && plan.intents[a].line === 'aca400');
  c.expect(kept.length > 0).toBe(true);
  c.expect(plan.conv !== null && Object.values(plan.conv).some((t) => t !== 'none')).toBe(true);
  for (const a of kept) {
    const i = rows.findIndex((r) => r.age === Number(a)),
      row = rows[i];
    c.expect(/^stayed under ACA 400% line/.test(row.cliffChoice), `at ${a}`).toBe(true);
    c.expect(row.magiProxy <= fplForHousehold(ctx, 1, i) * 4, `at ${a}`).toBe(true);
    c.expect(Math.abs(row.healthcare - acaNetCost(ctx, row.magiProxy, 1, 1e9, i)) <= 1, `at ${a}`).toBe(true);
  }
});

it('historical paths: dry is off, and no more years end unresolved', async () => {
  const res = {};
  for (const mode of [null, 'off', 'dry']) {
    const w = await world();
    (await w.load('us/core/test-hooks.js')).assignAcaRetryMode(mode);
    await w.setState(HH1);
    const e = await engine(w);
    const { magiStats } = await w.load('us/core/projection/engine-state.js');
    const before = magiStats.unresolved;
    res[mode] = { out: e.runHistoricalCyclesRaw(), unresolved: magiStats.unresolved - before };
  }
  c.expect(res.dry.out).toStrictEqual(res.off.out);
  c.expect(res.null.unresolved <= res.off.unresolved).toBe(true);
});

afterAll(({}, suite) => {
  if (suite.tasks.some((t) => t.mode === 'skip')) return;
  expect(c.total).toBe(118);
});
