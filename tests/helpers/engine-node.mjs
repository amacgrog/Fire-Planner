// Batch 5 step 5a: the US engine in plain Node for the measurement scripts (tests/yardstick.mjs, tests/fill_probe.mjs), no
// browser. Every run is built as computeCliffPlan / optimizePlan build theirs: newRunContext from the inputs, the tax year, a plan
// and a plan mode, then runProjection in the standard mode. The clock is pinned to 2026-06-15 (as the Playwright scripts pin
// it) before any module under src/ is imported, so CURRENT_YEAR and the tax year are 2026. Needs `node --conditions=us`
// (the `#country/*` alias); `ensureUsConditions()` re-runs the calling script with it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6) (inputsOf
// spreads it under every patch: the scripts' households were measured at them; a patch's own bond keys win).
const { PRE_STEP6_BOND } = createRequire(import.meta.url)('./pre-step6-bond.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Re-runs the main script under `--conditions=us` when the flag is missing; returns only in the process that has it.
export function ensureUsConditions() {
  if (process.execArgv.some((a) => a === '--conditions=us' || a === '-C=us')) return;
  const r = spawnSync(process.execPath, ['--conditions=us', ...process.execArgv, ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(r.status === null ? 1 : r.status);
}

// load-time-free helper: pins Date to 15 June 2026 (or of `year`), 12:00 UTC (new Date() and Date.now(); dates with arguments are untouched).
function pinClock(year) {
  const Real = Date,
    PIN = Real.UTC(year, 5, 15, 12, 0, 0);
  class Pinned extends Real {
    constructor(...a) {
      if (a.length) super(...a);
      else super(PIN);
    }
    static now() {
      return PIN;
    }
  }
  globalThis.Date = Pinned;
}

// The fill-just-under copy (Batch 5 step 5a, the probe; never in src/): a copy of src/ in which a 'fill' plan targets $1 UNDER its
// line instead of $1 over (fillPlanOf) and is met only on the line's under side (planMet's fill branch: the household MAGI within
// $1 of the target on either side, and a per-return intent likewise). Each replacement is anchored and must match exactly once,
// so a change to those lines in src/ stops the probe instead of measuring something else.
const UNDER_PATCHES = [
  ['us/core/cliff-plan/solver.js', "return { kind: 'fill', magi: t.magi + 1, label: t.label, id: t.id, ret: t.ret, own: t.own + 1 };",
    "return { kind: 'fill', magi: t.magi - 1, label: t.label, id: t.id, ret: t.ret, own: t.own - 1 };"],
  ['us/core/cliff-plan/solver.js', 'if (!(realizedMagi >= plan.magi - 1)) return false;',
    'if (!(realizedMagi >= plan.magi - 1 && realizedMagi <= plan.magi + 1)) return false;'],
  ['us/core/cliff-plan/solver.js', "return plan.ret === 'A' ? magiA >= plan.own - 1 : plan.ret === 'B' ? magiB >= plan.own - 1 : true;",
    "return plan.ret === 'A' ? magiA >= plan.own - 1 && magiA <= plan.own + 1 : plan.ret === 'B' ? magiB >= plan.own - 1 && magiB <= plan.own + 1 : true;"],
];
// A patched copy of src/ in a temp folder: each [rel, from, to] replaces the one copy of `from` in src/<rel> (more or none stops the
// caller). `fillUnder` uses UNDER_PATCHES; `loadEngine({ patches })` takes a measuring script's own (never shipped, src/ untouched).
function patchedCopy(patches, label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `fire-${label}-`));
  fs.cpSync(path.join(ROOT, 'src'), path.join(dir, 'src'), { recursive: true });
  for (const [rel, from, to] of patches) {
    const f = path.join(dir, 'src', rel),
      text = fs.readFileSync(f, 'utf8'),
      n = text.split(from).length - 1;
    if (n !== 1) throw new Error(`${label} patch: ${rel} has ${n} copies of ${JSON.stringify(from)}, expected 1`);
    fs.writeFileSync(f, text.replace(from, to));
  }
  const remove = () => fs.rmSync(dir, { recursive: true, force: true });
  process.on('exit', remove);
  // Ctrl-C reaches every child process: remove the copy there too before exiting.
  process.on('SIGINT', () => {
    remove();
    process.exit(130);
  });
  return dir;
}

// The engine: { inputsOf(patch), ctxOf(inputs, { planMode, plan, overrides }), run(ctx), autoPlan(inputs, opts),
// optimize(inputs, objective), historical(ctx), monteCarlo(ctx, paths), measure(inputs, sim), planStats, NO_MAPS, currentYear }.
// `overrides` is always the three-key shape { rothBracketByAge, withdrawalMixByAge,
// rothAmountByAge } (one shape for every context of the calling process).
// `sizing` (Batch 5 step 5b piece 3) turns the cliff plan's per-year conversion sizing on (true) or off (false); left out, it is the
// shipped switch, `!testHooks.testConvSizingOff` of src/us/core/test-hooks.js (Fable I-1), so the tools measure the plan the planner
// ships. `sizingArg(args)` reads the scripts' `--sizing` / `--no-sizing` overrides (undefined: neither given).
// `sizedTrials` (Batch 5 step 5, Task 4): Optimize's sized trials, k (ctx.test.sizedTrials); left out, null: plan-search.js's SIZED_TRIALS.
// `{ fillUnder: true }` loads the fill-just-under copy instead (its own module graph: its stats objects are its own).
export function sizingArg(args) {
  if (args.includes('--sizing') && args.includes('--no-sizing')) throw new Error('--sizing and --no-sizing together');
  return args.includes('--sizing') ? true : args.includes('--no-sizing') ? false : undefined;
}
// The shipped switch (src/us/core/test-hooks.js), for a script that must know the default before it loads an engine.
export async function shippedSizing() {
  const { testHooks } = await import(pathToFileURL(path.join(ROOT, 'src', 'us/core/test-hooks.js')).href);
  return !testHooks.testConvSizingOff;
}
let pinned = null;
// retireNowBuild: ctx.test.retireNowBuild (bond reserve Step 4's test-only switch: the pre-Step 4 retire-now build).
// acaRetryMode: ctx.test.acaRetryMode (null as shipped, 'off', 'dry': the ACA under-the-line try, run-projection.js).
// patches: [[rel, from, to], ...] loads a patched copy of src/ (patchedCopy; not with fillUnder); the returned `src(rel)` imports a
// module of the loaded tree (the copy's own module graph), so a script's other engine imports share it.
// taxYear: the year the clock is pinned to, so the plan's first tax year (2026 unless a script asks for another; one per process).
export async function loadEngine({ fillUnder = false, sizing, sizedTrials = null, retireNowBuild = false, acaRetryMode = null, patches = null, taxYear = 2026 } = {}) {
  if (pinned === null) pinClock(taxYear);
  else if (pinned !== taxYear) throw new Error(`loadEngine: the clock is already pinned to ${pinned}`);
  pinned = taxYear;
  if (fillUnder && patches) throw new Error('loadEngine: fillUnder and patches together');
  const base = fillUnder ? patchedCopy(UNDER_PATCHES, '5a-under') : patches && patches.length ? patchedCopy(patches, 'patched') : ROOT,
    src = (rel) => import(pathToFileURL(path.join(base, 'src', rel)).href);
  const [{ normalizeState }, { newRunContext, NO_TEST }, { standardYearSource }, rp, { STANDARD_MODE }, { US_OBJECTIVES }, { optimizePlan }, { US_STATS }, { currentYear }, { pct }] =
    await Promise.all([
      src('us/ui/inputs/normalize-state.js'),
      src('shared/core/projection/run-context.js'),
      src('shared/core/projection/year-sources.js'),
      src('us/core/projection/run-projection.js'),
      src('us/core/projection/year-modes.js'),
      src('us/core/optimizer/objectives.js'),
      src('us/core/optimizer/plan-search.js'),
      src('us/core/cliff-plan/planning.js'),
      src('us/core/tax-year.js'),
      src('shared/core/format/numbers.js'),
    ]);
  const { runHistoricalCyclesWith, monteCarloSummaryWith } = await src('shared/core/projection/simulate.js');
  const { testHooks } = await src('us/core/test-hooks.js');
  const sizingOn = sizing === undefined ? !testHooks.testConvSizingOff : sizing;
  if (currentYear !== taxYear) throw new Error(`tax year ${currentYear}, expected ${taxYear} (clock not pinned)`);
  const NO_MAPS = Object.freeze({ rothBracketByAge: null, withdrawalMixByAge: null, rothAmountByAge: null });
  const TEST = Object.freeze({ ...NO_TEST, convSizingOff: !sizingOn, sizedTrials, retireNowBuild: retireNowBuild === true, acaRetryMode });
  const ctxOf = (inputs, { planMode = 'off', plan = null, overrides = NO_MAPS } = {}) =>
    newRunContext({ inputs, taxYear: currentYear, taxFactors: null, plan, planMode, overrides, stats: US_STATS, test: TEST });
  const run = (ctx) =>
    rp.runProjection(ctx, { mode: STANDARD_MODE, source: standardYearSource(ctx.inputs), retireAgeA: ctx.inputs.retireAgeA, retireAgeB: ctx.inputs.retireAgeB });
  const deflator = (inputs, sim) => Math.pow(1 + pct(inputs.inflation), sim.rows[sim.rows.length - 1].year);
  // Both registry objectives of one run, priced with the plan-free context of its inputs (as computeCliffPlan prices candidates):
  // value (nominal after-tax end value), real (the same in today's dollars), cost (real lifetime tax + healthcare), the scores.
  const measure = (inputs, sim) => {
    const pc = ctxOf(inputs),
      value = US_OBJECTIVES.endValue.value(pc, sim),
      cost = US_OBJECTIVES.lifetimeCost.value(pc, sim);
    return { value, real: value / deflator(inputs, sim), cost, depletedAge: sim.depletedAge ?? null, homeDrawAge: sim.homeDrawAge ?? null, endValue: value, lifetimeCost: cost === 0 ? 0 : -cost };
  };
  return {
    src,
    sizing: sizingOn,
    planStats: US_STATS.plan,
    inputsOf: (patch) => normalizeState({ ...PRE_STEP6_BOND, ...patch }),
    ctxOf,
    run,
    measure,
    NO_MAPS,
    currentYear,
    // The automatic plan (the bracket search on unless opts.search === false), as planForState makes it for these inputs.
    autoPlan: (inputs, opts = {}) => rp.computeCliffPlan(ctxOf(inputs), opts),
    optimize: (inputs, objective) => optimizePlan(ctxOf(inputs), { objective }),
    // Every historical start year (cycles: one run per start, each row's real figure is total / cumFactor) and the seeded Monte
    // Carlo summary, for a context (the store layer's cached wrappers, which take the context as given).
    historical: (ctx) => runHistoricalCyclesWith(ctx),
    monteCarlo: (ctx, paths) => monteCarloSummaryWith(ctx, paths),
  };
}
