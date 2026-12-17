# The conversion refinement sweep — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After the conversion start search, one more pass revisits every sizable conversion age of the finished plan, with
every other age held, and tries the targets next to that age's own. It keeps a change only when the whole run is better, so the
plan can find small bracket fills in the working years that today's walk never offers.

**Architecture:** A closure `refinePass(startMeasure, bracket)` inside `computeCliffPlan`'s start-search block (`sMode !== 'off'`)
walks `sizable` (`sizedConvAges(ctx)`) in ascending order. At each age it tries the targets from a new pure helper
`refineTargets`, one `apply` run each, until a run budget is used up. A trial counts only if `greedyAccepts` accepts it, and at
each age the best accepted trial becomes `cur`. With the levers, toggle off's end is refined too, and the toggle's guarantee
(B0.11.9) is checked against the two refined ends. The sweep ships **off by default** (`REFINE_DEFAULT = false`). It is switched
on only after the owner reads Task 3's measurement and decides.

**Tech Stack:** plain ESM under `src/`, Vitest (`tests/unit/us/`), and the Playwright page pool for the measurement script.

**Spec:** there is no separate spec. This plan carries the findings below. The owner asked for it on 2026-12-16; it was revised
after an Opus review the same day.

## Background: why, and what was rejected (measured 2026-12-16)

The trigger was a real household: one partner retired early, the other still working, conversions starting in the working
years at the 10% bracket. Its figures are kept out of the repo, because the repo is public. On that household the plan made one
large conversion at the 22% fill in a working year. Holding the rest of the plan and filling the 12% bracket in each working
year of the window instead ended higher. Two causes, traced through `planTr.conv`:

1. **One proposal per age.** `choose` records only each year's best local score (`convShortlist`). In the first window year
   `lambda` was 0.37, so the biggest conversion scored best (the `b32` fill). `walk` refused it and never tried a smaller target
   at that age.
2. **A distorted proposal path.** The proposal `choose` run converts its own winners as it goes. Paying their tax empties the
   penalty-free money set aside for the years before the conversions season. The bridge check (`bridgeShort`) then dropped
   *every* candidate in the next three working years, so those ages were never proposed.

**Rejected (prototyped, measured on that household, reverted):**
- (a) Retrying the next smaller targets when an age's proposal is refused (2 per age): **-0.6%** against today's plan.
- (b) A second `choose` proposal that holds the accepted ages (`choose` honouring a non-empty `plan.conv`): no change.
- (a) and (b) together: **-0.3%**.

Both are myopic: a smaller conversion accepted early moves the path, and the walk then makes worse choices later.

**What works:** a coordinate sweep from the *finished* plan, every age ascending, every other age held. One sweep: **+1.2%** end
value. A second sweep adds nothing. Trying only the neighbouring targets (`refineTargets` below) reaches the same plan in 106
apply runs instead of 164.

On made-up households the gain is small:
- Start-search household H: +0.03%. This is under the 0.1% keep margin, so it is not kept.
- Household R (Task 1's fixture): +0.15%.
- Two other variants: +0% to +0.3%.

Each costs 75-155 runs. **The value across households is unknown, which is why Task 3 measures it before anything is switched on.**

## Global Constraints

- Engine rules (CLAUDE.md):
  - `computeCliffPlan` reads only `ctx`.
  - Contexts come from `newRunContext`, with one shape: a new `ctx.test` field goes in `NO_TEST`, in `storeRunContext`'s literal
    and in `run-context.test.js`'s two key lists.
  - No store import.
  - No new module-level mutable. `REFINE_RUN_BUDGET` and `REFINE_DEFAULT` are primitive constants, like `CONV_RUN_BUDGET`, so
    they stay out of `tests/engine-purity.json`. The ladder is a frozen literal.
  - Never write a measure or a returned plan.
- No change to the year loop, `choose`, `apply` or the MAGI iteration: the sweep only composes `conv` maps for `apply` runs.
- Vitest:
  - Exact comparisons only.
  - Expected engine figures come from two runs in one process, never literals copied from an engine run (rule 6).
  - "Never worse" is `noWorse` (`conversion-start-search.test.js`): no earlier run-out, no earlier first home draw, and the value
    no lower only when both ages are equal. It is never `value >=` alone, because `bracketCandidateBetter` may trade value for a
    later age.
  - A new suite is run alone and shuffled.
- Made-up households only. No figure of the owner's scenario goes in tests, fixtures, commits or docs.
- A bug a test exposes elsewhere in `src/` is reported, not fixed here.
- Tasks 1-3 change no output: `REFINE_DEFAULT` is `false`, so `npm test` (golden, snapshots, grids) is byte-identical to main.
- Task 4 is the behaviour change. Snapshot movers are listed, and the owner OKs them before `npm run snapshot:update`.
- US version badge: the next free number at merge time, in Task 4's commit only. Main has `V248`; `V249` is reserved by the
  unpushed fractional-age PR 2. Canada is unchanged.
- Docs move with the code: each task updates `cliff-plan.md` and `test-inventory.md` for what it adds. Run `npm run analyze`
  after Task 1, because `solver.js` gains an export.

## Review Focus

1. **The toggle's guarantee with the levers.**
   - Toggle off's own planning runs the sweep too (the levers are off there, so its `offEnd` is null). Its real plan is therefore
     the *refined* toggle-off end.
   - Toggle on must stand against that refined end, not the unrefined one.
   - Covered by Task 2, tests (h-lever) and (i-fallback).
2. **The no-conversion start.** When the final plan is the no-conversion candidate, any accepted change converts, so a kept
   sweep must clear `sized.noConvKept`. Otherwise `cliffPlanSummary` (planning.js:137) prints "Conversions: none". Task 1 test (g).
3. **The report's key order.** The toggle-off fallback rebuilds `sized` by spreading, deleting and re-adding keys, and an
   existing test compares `Object.keys(report.sized)` across plannings (`conversion-start-search.test.js:210`). Task 1 test (h)
   and that existing test.
4. **A line target the year does not have.** `resolveConvTarget` gives -1, so `apply` falls back to the bracket conversion.
   - Against a `cur` holding the bracket conversion this is a no-op trial, which costs a run.
   - Against a `cur` holding `'none'` it is a real change, and it may be accepted (`apply` reproduces it).
   - `refineTargets` offers only line targets the plan already uses. Task 1 test (b).
5. **A market scenario.** Every trial prices through `runSourceFor`, as the existing `run` and `measure` do. Task 2 test (j).

---

### Task 1: `refineTargets`, the switch (off), and the sweep without the levers

**Files:**
- Modify: `src/us/core/cliff-plan/solver.js`: new export `refineTargets`.
- Modify: `src/us/core/projection/run-projection.js`:
  - `REFINE_RUN_BUDGET` and `REFINE_DEFAULT` next to `CONV_RUN_BUDGET` (line 88).
  - The `computeCliffPlan` signature (3809).
  - The default `sized.refine` right after `sized.starts = starts` (about 4337).
  - The sweep inside `if (sMode !== 'off')`, after the toggle's check and its fallback, before `if (final !== null)` (about 4412).
- Modify: `src/shared/core/projection/run-context.js` (`NO_TEST`), `src/us/core/cliff-plan/planning.js` (`storeRunContext`'s
  test literal) and `tests/unit/shared/run-context.test.js` (the key lists at 45 and 194): add `refineRunBudget: null`, after
  `startCheck`.
- Create: `tests/unit/helpers/refine-household.json` (household R, below).
- Test: `tests/unit/us/conversion-refine.test.js`.
- Docs: `docs/architecture/cliff-plan.md` (a subsection "The refinement sweep (off by default)" after the start search, and the
  report field) and `docs/architecture/test-inventory.md` (the new file).

**Interfaces:**
- Produces: `refineTargets(current, keptBracket, lineTargets)` in `solver.js`, pure.
  - Inputs:
    - `current`: the age's entry in the plan's `conv`: `undefined` (the bracket conversion), a ladder string, or a line object
      `{ id, ret, side }`.
    - `keptBracket`: a number from `BRACKET_CANDIDATES`.
    - `lineTargets`: the distinct line objects in the plan's `conv`, in ascending age order of first use.
  - Returns a new array of targets in try order, with no duplicates and without `current` (compared by `JSON.stringify`).
  - The ladder is a frozen literal, `['none', 'b10', 'b12', 'b22', 'b24', 'b32', 'b35']`.
  - `undefined`: the existing ladder neighbours of `'b' + keptBracket` (index - 1, then + 1), then `'none'`, then `lineTargets`.
  - A ladder string (`'none'` included): its existing neighbours (- 1, then + 1), then `lineTargets`.
  - A line object: `'none'`, then `'b' + keptBracket`, then the other `lineTargets`.
- Produces: `computeCliffPlan(ctx, { ...today's options, refine = REFINE_DEFAULT })`. The default lives in this one place, so the
  store, Optimize's base planning (plan-search.js:100) and the history search (history-search.js:239) all follow it with no
  change of their own. Optimize's sized re-plannings pass `startSearch: 'off'`, so the sweep never runs there.
- Produces: `report.sized.refine = { runs, accepted, kept, ages, budgetHit }`. It is present whenever `sized.starts` is, inserted
  right after `starts`, and defaults to `{ runs: 0, accepted: 0, kept: false, ages: [], budgetHit: false }`.
  - `runs`: the sweep's apply runs (both sweeps with the levers).
  - `accepted`: the ages changed in the kept plan's sweep.
  - `kept`: whether a refined plan became the final plan.
  - `ages`: the changed ages, ascending, when kept; else `[]`.
  - `budgetHit`: whether the budget stopped either sweep.
- Produces: `REFINE_RUN_BUDGET = 128`, per sweep. It is overridden by `ctx.test.refineRunBudget` when that is not null.

**Household R** (made up). `refine-household.json` is exactly this patch over the defaults (through `w.setState`):

```json
{"singlePerson":false,"filingStatus":"mfj","stateTax":"il","ageA":36,"ageB":37,"lifeExpectancyA":92,"lifeExpectancyB":92,
"retireAgeA":47,"retireAgeB":40,"incomeA":170000,"incomeB":110000,"k401TypeA":"traditional","k401TypeB":"traditional",
"iraTypeA":"roth","iraTypeB":"roth","trad401kA":420000,"trad401kB":150000,"tradIraA":0,"tradIraB":0,"rothIraA":10000,
"rothIraB":60000,"roth401kA":0,"roth401kB":50000,"rothIraBasisA":10000,"rothIraBasisB":40000,"taxable":250000,"cash":80000,
"spending":46000,"tenure":"rent","rent":2200,"pensionYearlyA":20000,"pensionStartAgeA":65,"ssMonthlyA":2400,"ssMonthlyB":1900,
"ssStartAgeA":67,"ssStartAgeB":67,"acaEnabled":true,"cliffGuardEnabled":true,"rothConvEnabled":true,"rothConvStartAge":43,
"rothConvEndAge":68,"rothConvBracket":10,"ltcEnabled":false,"inflation":3,"rothConvStartSearch":"quick",
"smoothWithdrawals":true,"withdrawalMixEnabled":true,"medicaidWhenEligible":true,"acaEnhanced":true,"bondYears":2,
"bridgeBondYears":4,"bondGlideYears":5,"withdrawalTiming":"mid","bondSizing":"net","bondStart":"held",
"bondBuyStart":"retire","bondCapPct":20,"bondTradPct":100}
```

The prototype's sweep kept a plan here (+0.15%). If the implementation does not keep one, report that before changing R.

- [ ] **Step 1: Write the failing tests** in `conversion-refine.test.js`. Use a `planned(patch, { refine, levers, test })` helper
  shaped like `conversion-start-search.test.js`'s; it passes `refine` and `levers` through to `computeCliffPlan`.
  - (a) The `refineTargets` table, where `M = { id: 'medicaid', ret: 'H', side: 'over' }` and `N = { id: 'acaFloor', ret: 'H', side: 'over' }`:

    | Call | Result |
    |---|---|
    | `(undefined, 10, [])` | `['none', 'b12']` |
    | `(undefined, 22, [])` | `['b12', 'b24', 'none']` |
    | `('b12', 10, [M])` | `['b10', 'b22', M]` |
    | `('none', 22, [M])` | `['b10', M]` |
    | `(M, 22, [M, N])` | `['none', 'b22', N]` |
    | `('b35', 10, [])` | `['b32']` |
  - (b) Over that table, no result holds a line target outside `lineTargets`, or `current`.
  - (c) R, mix off (`withdrawalMixEnabled: false`, so there are no levers), with `refine: true`:
    - `report.sized.refine.kept` is true;
    - `noWorse(kept, keptOf(refine: false))`;
    - the two kept candidates differ in `conv`.
  - (d) R with `refine: false`: `report.sized.refine` is the default, and the plan `toStrictEqual`s the plan of a planning with
    the option left out.
  - (e) R with `rothConvStartSearch: 'off'` and `refine: true`: `runs` is 0, and the plan equals the `refine: false` plan.
  - (f) `applied(out.plan)` of (c) gives exactly the kept candidate's `depletedAge`, `homeDrawAge` and `value` (`toBe`).
  - (g) A household whose final plan is the no-conversion candidate, and where the sweep keeps a converting plan, has
    `noConvKept` false. If none of R, H at spending 34,000 or the 6 `GRID` households reaches this, report it and test the rule
    through `ctx.test.refineRunBudget` on the one that comes closest. Do not invent a household.
  - (h) `Object.keys(report.sized)` is the same list for `refine: true`, `refine: false` and `rothConvStartSearch: 'off'` on R.
  - Count the checks (`makeCounter`, and an `afterAll` that asserts the total).
- [ ] **Step 2: Run them, and expect them to fail.** Run `npx vitest run tests/unit/us/conversion-refine.test.js`.
- [ ] **Step 3: Implement `refineTargets`.** Add a one-line comment above it.
- [ ] **Step 4: Implement `refinePass`.** Place it after the toggle's check and its fallback branch.
  - `trialAt(base, conv, bracket)`: one `apply` run of `makePlan({ bracket, bracketFrom: from, mult: useMult, intents, family,
    orders, orderPhases, splits, conv })`, with everything but `conv` taken from `base`. Measure it as `walk`'s `trialMeasure`
    does.
  - `linesOf(conv)`: a local helper.
  - The loop:

```js
const refinePass = (start, bracket) => {
  let cur = start, conv = { ...(start.conv || {}) }, runs = 0, accepted = 0, budgetHit = false;
  const budget = ctx.test.refineRunBudget == null ? REFINE_RUN_BUDGET : ctx.test.refineRunBudget;
  for (const a of sizable) {
    let bestAt = null, bestConv = null;
    for (const t of refineTargets(conv[a], bracket, linesOf(conv))) {
      if (runs === budget) { budgetHit = true; break; }
      const trial = { ...conv, [a]: t }, m = trialAt(start, trial, bracket);
      runs++;
      if (greedyAccepts(m, bestAt || cur)) { bestAt = m; bestConv = trial; }
    }
    if (bestAt) { cur = bestAt; conv = bestConv; accepted++; }
    if (budgetHit) break;
  }
  const kept = cur !== start && bracketCandidateBetter(cur, start);
  return { best: kept ? cur : start, kept, runs, accepted, budgetHit, ages: kept ? changedAges(start.conv, conv) : [] };
};
```

  - Without the levers (`auto.off === null`): `const r = refinePass(final || best, keptBracket)`. When `r.kept`:
    - set `final = r.best`;
    - set `sized.noConvKept = false`;
    - fill `sized.refine`.
  - Note in the comment: when `final === null`, `start` may be a `choose`-measured best that `trialAt` would not reproduce. That is
    harmless, because each trial is measured by its own `apply` run, and the keep rule compares against `start`'s own measure.
  - In the fallback branch, add `delete rep.refine` to its delete list, and re-add `refine` after `starts`, so the key order
    matches.
  - With the levers, Task 2 adds the second sweep. Until then, with `auto.off !== null`, the sweep does not run (`runs` 0).
    Say so in the comment.
- [ ] **Step 5: Run the file shuffled, then the conversion suites.**
  - `npx vitest run tests/unit/us/conversion-refine.test.js --sequence.shuffle` passes.
  - `npx vitest run tests/unit/us/conversion-*.test.js tests/unit/us/order-lever.test.js tests/unit/shared/run-context.test.js`
    passes.
- [ ] **Step 6: Run `npm run analyze`, `node tests/engine_purity.js` and `npm test`.** All pass, with no snapshot or golden change.
- [ ] **Step 7: Commit** as `Conversion refinement sweep, off by default (plan 2026-12-16, Task 1)`, with the docs.

### Task 2: the levers — both ends refined — and the budget and market tests

**Files:**
- Modify: `src/us/core/projection/run-projection.js` (the start-search block: track `offBracket`, the second sweep, and the
  three-step check)
- Test: `tests/unit/us/conversion-refine.test.js`
- Docs: `docs/architecture/cliff-plan.md` (the subsection's lever paragraph)

**Interfaces:**
- Consumes: Task 1's `refinePass`, `report.sized.refine` and `ctx.test.refineRunBudget`.

**The rule** (it replaces the review's open question). B0.11.9 wins over "never earlier than `refine: false`", as the existing
fallback branch already does. When the fallback replaces the plan, the promise holds against toggle off's `refine: false` plan.

- `offBracket` is the bracket `offEnd`'s `conv` was built at, tracked at every assignment of `offEnd`:
  - `offRes.best`: the bracket of that pass, i.e. `offSel`'s kept bracket, or `from` when `userKept`;
  - the no-conversion measure: `from`;
  - a kept start: `sBracket`.
- With `auto.off !== null`:
  1. Set `onR = refinePass(onStart, keptBracket)` and `offR = refinePass(offEnd, offBracket)`. When `offEnd === onStart` (the same
     object), these are one sweep, run once.
  2. If `leverPlanStands(onR.best, offR.best)`, the final plan is `onR.best`.
  3. Else, if `leverPlanStands(onStart, offR.best)`, the final plan is `onStart` (toggle on unrefined).
  4. Else, the final plan is `offR.best`, with toggle off's report swapped in exactly as the existing fallback does, and
     `keptBracket = offBracket`.
- `sized.refine` reports the sweep whose plan is final, with `runs` summed over both sweeps.

- [ ] **Step 1: Write the tests:**
  - (l) R with `refineRunBudget: 3`: `runs` is 3, `budgetHit` is true, and `noWorse` against `refine: false`.
  - (h-lever) R and H with the mix on (levers `PLAN_LEVERS`):
    - The kept plan is `noWorse` than the same household's toggle-off planning with `refine: true` (`levers: { order: false,
      split: false }`, as `order-lever.test.js:245` does), compared as `conversion-start-search.test.js:185` compares the toggle.
    - With `refine: false` on both, the same holds (today's guarantee is unchanged).
  - (i-fallback) H with the mix on and `test: { startCheck: 'revert' }`:
    - first assert that the fallback is reached (`report.sized.starts.kept !== null`, and the plan is toggle off's searched one);
    - then assert that `report.sized.refine` follows `starts`, and that its `kept` matches whether `out.plan.conv` differs from
      the `refine: false` planning's.
  - (j) R with a market scenario (`crashAt(50)`): the kept candidate equals `applied(out.plan)` (`toBe` on the three fields), and
    is `noWorse` than `refine: false`.
  - (k) The 6 `GRID` households plus H, `'quick'`, mix off: `noWorse` than `refine: false`.
- [ ] **Step 2: Implement the rule above**, then run the file shuffled and the suites from Task 1, Step 5.
- [ ] **Step 3: Re-count the checks, and commit** as `Refinement sweep with the levers: both ends refined (plan 2026-12-16, Task 2)`.

### Task 3: measure, then the owner decides

**Files:**
- Create: `tests/conversion_refine.js` (plain Node and Playwright, using `tests/helpers/page-pool.js` with `--workers N`; not
  in `npm test`).
- Modify: `src/us/ui/install-test-hooks.js`. Add `window.__test_planWithRefine(on)`, which returns
  `JSON.parse(JSON.stringify(computeCliffPlan(storeRunContext({ ...state, storedPlan: null }), { refine: on })))`. It has no
  store write, and nulls `storedPlan` so the stored-plan branch cannot replace the plan.
- Modify: `docs/architecture/test-inventory.md` (the script and the hook).

- [ ] **Step 1: Write the script.** It plans each household twice, with the sweep on and off.
  - Per household and in total, it prints:
    - the end value difference (in % and in today's dollars);
    - run-out and first home draw for both;
    - `refine.runs`, `kept` and `budgetHit`;
    - the planning's wall time for both.
  - It exits 1 when the sweep-on plan is not `noWorse`.
  - The households:
    1. The scan grid's 384 conversions-on, default-order households, with `--start-search quick`.
    2. A working-years grid generated in the script, 64 households in all:
       - MFJ, A 36 and B 37;
       - A retiring at 47 or 55, and B retiring 0 or 7 years before A;
       - IL or MA;
       - traditional 401(k) A $300,000 or $700,000;
       - spending $40,000 or $70,000;
       - the mix on, conversions at 10% from 2 years before A retires to 68;
       - 32 households, each run in `'quick'` and in `'thorough'`.
    3. R and H.
- [ ] **Step 2: Run it.** Run `npm run build` first. Then flip `REFINE_DEFAULT` locally (not committed) and run
  `node tests/bench_planning.js --base <main build>`.
- [ ] **Step 3: Record the results.** Fill in this plan's "Task 3 results" section: the counts kept, the gain distribution, the
  runs and time added, and the budget hits. Then commit the script, the hook, the inventory line and the results.
- [ ] **Step 4: Stop for the owner's decision.**
  - D1: turn the sweep on for `'quick'` and `'thorough'`, for `'thorough'` only, or not at all. If not at all, the branch closes
    and its findings stay here.
  - D2: `REFINE_RUN_BUDGET`.
  - Recommendation: on for both, if no household is worse and the `bench_planning` medians stay inside today's gates (toggle off
    <= 250 ms, toggle on <= 350 ms); otherwise `'thorough'` only.

### Task 3 results

(filled in by Task 3)

### Task 4: switch on as decided, docs, badge

**Files:**
- Modify: `src/us/core/projection/run-projection.js`. Set `REFINE_DEFAULT` per D1. For `'thorough'` only, the default becomes
  `sMode === 'thorough'` at the call site instead of a constant.
- Modify: `docs/architecture/cliff-plan.md` (the subsection's title and the default) and `README.md` (the conversion planning
  line).
- Modify: `src/us/index.html` (the version badge).
- Modify: `tests/conversion_sizing.js` / `tests/bracket_search.js` only if a gate moves. Re-base with the owner's OK, as at V232.

- [ ] **Step 1: Flip the default.** Run `npm test` and `npm run test:ui`, and list every snapshot mover with its end-value change.
- [ ] **Step 2: Update the snapshots, then commit.** Once the owner OKs the movers, run `npm run snapshot:update`. Commit the
  docs and the badge with it, as `Conversion refinement sweep on for <modes> (US V<n>)`, saying that the snapshots moved and why.
