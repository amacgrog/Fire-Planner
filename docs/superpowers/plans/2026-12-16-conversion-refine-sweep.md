# The conversion refinement sweep — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After the conversion start search, one more pass revisits every sizable conversion age of the finished plan, with
every other age held, and tries the targets next to that age's own. It keeps a change only when the whole run is better, so the
plan can find small bracket fills in the working years that today's walk never offers.

**Architecture:** A closure `refinePass(startMeasure, bracket)` inside `computeCliffPlan`'s start-search block (`sMode !== 'off'`)
walks `sizable` (`sizedConvAges(ctx)`) in ascending order. At each age it tries the targets from a new pure helper
`refineTargets`, one `apply` run each, until a run budget is used up. A trial counts only if `greedyAccepts` accepts it, and at
each age the best accepted trial becomes `cur`. With the levers, toggle off's end is refined too, and the toggle's guarantee
(B0.11.9) is checked against the two refined ends, only when a sweep kept something. The sweep ships **off by default**
(`REFINE_QUICK = REFINE_THOROUGH = false`). It is switched
on only after the owner reads Task 3's measurement and decides (switched on for Thorough in Task 4).

**Tech Stack:** plain ESM under `src/`, Vitest (`tests/unit/us/`), and the Playwright page pool for the measurement script.

**Spec:** there is no separate spec. This plan carries the findings below. The owner asked for it on 2026-12-16; it was revised
after an Opus review and a Fable review the same day.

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
  - No new module-level mutable. `REFINE_RUN_BUDGET`, `REFINE_QUICK` and `REFINE_THOROUGH` are primitive constants, like
    `CONV_RUN_BUDGET`, so they stay out of `tests/engine-purity.json`. The ladder is a frozen literal inside `refineTargets`'s module.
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
- Tasks 1-3 change no plan: `REFINE_QUICK` and `REFINE_THOROUGH` are `false`, so every plan, row, golden figure and snapshot is
  byte-identical to main. The one output that changes is the report: `report.sized` gains a `refine` key, so the existing tests
  that pin its key list are updated in Task 1.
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
   - The check runs only when a sweep kept something. Today there is no end-of-block toggle check when no start is kept,
     because toggle on's end may stand only by `leverPassStands`' walk-plan clause (`solver.js:253-257`), where
     `leverPlanStands(on, off)` is false by construction. A check that runs every time would swap in toggle off's plan there,
     although nothing was refined.
   - "One sweep" is decided by object identity, and a single sweep's result object serves both ends. `leverPlanStands` is `===`
     or a strict `planCandidateBetter`, so two equal measures held in different objects do not stand.
   - Covered by Task 2, tests (h-lever), (i-fallback) and (m).
2. **The no-conversion start.** When the final plan is the no-conversion candidate, any accepted change converts, so a kept
   sweep must clear `noConvKept` on whatever report ends up as `sized`, in every branch. Otherwise `cliffPlanSummary`
   (planning.js:137) prints "Conversions: none". Task 1 test (g) checks this invariant on every planning in the file.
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
  - `REFINE_RUN_BUDGET`, `REFINE_QUICK` and `REFINE_THOROUGH` next to `CONV_RUN_BUDGET` (line 88).
  - The `computeCliffPlan` signature (3809).
  - The default `sized.refine` right after `sized.starts = starts` (about 4337).
  - The sweep inside `if (sMode !== 'off')`, after the toggle's check and its fallback, before `if (final !== null)` (about 4412).
- Modify: `src/shared/core/projection/run-context.js` (`NO_TEST`), `src/us/core/cliff-plan/planning.js` (`storeRunContext`'s
  test literal) and `tests/unit/shared/run-context.test.js` (the key lists at 45 and 194): add `refineRunBudget: null`, after
  `startCheck`.
- Modify: the tests that pin `report.sized`'s key list: add `'refine'` after `'starts'`:
  - `tests/unit/us/bracket-search.test.js:314` (`SIZED_KEYS`), and its use at 361;
  - `tests/unit/us/conversion-plan.test.js:50` (`SIZED_KEYS`), and its uses at 143 and 258;
  - `tests/unit/us/order-lever.test.js:447` (the full list) and 473 (the `slice(-6)` list becomes `slice(-7)`, ending in
    `'refine'`).
- Create: `tests/unit/helpers/refine-household.json` (household R, below).
- Test: `tests/unit/us/conversion-refine.test.js`. `noWorse`, `keptOf`, `GRID`, `crashAt` and `planned` are file-local in
  `conversion-start-search.test.js`: copy them, and give the copy of `planned` the `refine`, `levers` and `test` options.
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
    `null` in the array means "remove the age from `conv`": back to the plain bracket conversion, with its ceiling. A sized
    `'b' + keptBracket` is not the same thing, because it has no ceiling.
  - The ladder is a frozen literal, `['none', 'b10', 'b12', 'b22', 'b24', 'b32', 'b35']`. Every entry passes `convTargetOk`
    (`plan-shape.js:88-90`), so a refined plan saved as a stored plan still validates.
  - `undefined`: the existing ladder neighbours of `'b' + keptBracket` (index - 1, then + 1), then `'none'`, then `lineTargets`.
  - A ladder string (`'none'` included): its existing neighbours (- 1, then + 1), then `lineTargets`, then `null`.
  - A line object: `'none'`, then `'b' + keptBracket`, then the other `lineTargets`, then `null`.
- Produces: `computeCliffPlan(ctx, { ...today's options, refine = null })`.
  - `null` means `sMode === 'quick' ? REFINE_QUICK : sMode === 'thorough' && REFINE_THOROUGH`, and both constants are `false`
    until Task 4.
  - The default lives in this one place, so the store, Optimize's base planning (plan-search.js:100), the history search
    (history-search.js:239), `planForState` and `ownPlanFor` all follow it with no change of their own.
  - Optimize's sized re-plannings pass `startSearch: 'off'`, so the sweep never runs there.
  - Tests and the Task 3 hook pass `true` or `false` explicitly.
- Produces: `report.sized.refine = { runs, accepted, kept, ages, budgetHit, via }`. It is present whenever `sized.starts` is: the
  default is set right after `sized.starts = starts` (outside the `sMode` block), so the key comes right after `starts`.
  - The default is `{ runs: 0, accepted: 0, kept: false, ages: [], budgetHit: false, via: 'none' }`.
  - `runs`: the sweep's apply runs (summed over both sweeps with the levers).
  - `accepted`: the ages changed in the final plan's sweep.
  - `kept`: whether a refined plan became the final plan.
  - `ages`: the changed ages, ascending, when kept; else `[]`. `changedAges(a, b)` is a local helper: the ages whose entries
    differ between the two `conv` maps (`JSON.stringify` per entry; an absent entry differs from any target).
  - `budgetHit`: whether the budget stopped either sweep.
  - `via`: `'none'` (no sweep kept anything), `'on'` (the refined toggle-on plan), `'unrefined'` (toggle on kept unrefined
    against a refined toggle off), or `'off'` (toggle off's refined plan replaced toggle on's).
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
    | `('b12', 10, [M])` | `['b10', 'b22', M, null]` |
    | `('none', 22, [M])` | `['b10', M, null]` |
    | `(M, 22, [M, N])` | `['none', 'b22', N, null]` |
    | `('b35', 10, [])` | `['b32', null]` |
  - (b) Over that table, no result holds a line target outside `lineTargets`, or `current`. `null` appears exactly when
    `current` is not `undefined`.
  - (c) R, mix off (`withdrawalMixEnabled: false`, so there are no levers), with `refine: true`:
    - `report.sized.refine.kept` is true;
    - `noWorse(kept, keptOf(refine: false))`;
    - the two kept candidates differ in `conv`.
  - (d) R with `refine: false`: `report.sized.refine` is the default, and the plan `toStrictEqual`s the plan of a planning with
    the option left out.
  - (e) R with `rothConvStartSearch: 'off'` and `refine: true`: `runs` is 0, and the plan equals the `refine: false` plan.
  - (f) `applied(out.plan)` of (c) gives exactly the kept candidate's `depletedAge`, `homeDrawAge` and `value` (`toBe`).
  - (g) An invariant, asserted on every planning the file makes, through one `check(out)` helper that each test calls:
    - `!(out.report.sized.refine.kept && out.report.sized.noConvKept)`;
    - `cliffPlanSummary(out.plan, out.report)` never reads "Conversions: none" when `out.plan.conv` holds a target other than
      `'none'`.

    A dedicated case is not required, because a no-conversion start with a kept sweep may be unreachable: from a `'none'` start
    with no lines, the only target is `'b10'`. If one of the file's households does reach it, say which in the test's comment.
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
      const trial = { ...conv, [a]: t };
      if (t === null) delete trial[a];             // back to the plain bracket conversion
      const m = trialAt(start, trial, bracket);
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

  - Without the levers (`auto.off === null`): `const r = refinePass(final || best, keptBracket)`. Then:
    - when `r.kept`: set `final = r.best` and `sized.noConvKept = false`, and fill `sized.refine` with `via: 'on'`;
    - when not: `sized.refine` keeps its default except `runs` and `budgetHit`.
  - An empty `conv` after the sweep is stored as `null` on the plan, as `makePlan` already does for an empty map.
  - Note in the comment: when `final === null`, `start` may be a `choose`-measured best that `trialAt` would not reproduce. That is
    harmless, because each trial is measured by its own `apply` run, and the keep rule compares against `start`'s own measure.
  - In the fallback branch, add `delete rep.refine` to its delete list, and re-add `refine` after `starts`, so the key order
    matches.
  - With the levers, Task 2 adds the second sweep. Until then, with `auto.off !== null`, the sweep does not run (`runs` 0).
    Say so in the comment.
- [ ] **Step 5: Run the file shuffled, then the conversion suites.**
  - `npx vitest run tests/unit/us/conversion-refine.test.js --sequence.shuffle` passes.
  - `npx vitest run tests/unit/us/conversion-*.test.js tests/unit/us/order-lever.test.js tests/unit/us/bracket-search.test.js tests/unit/shared/run-context.test.js`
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

- `offBracket` is the bracket `offEnd`'s `conv` was built at. `offSel.bracket` is already `from` after `userKept`
  (run-projection.js:4156), and `sBracket` is `offSel.bracket` (4182), so: `from` when `offEnd` is the no-conversion measure
  with no kept start (`offNoConvKept && offK === null`), else `sBracket`.
- With `auto.off !== null`, `onStart` is the plan the block ends on (`final || best`), and `offEnd` is toggle off's chain end:
  1. If `offEnd === onStart` (the same object), run one sweep, `r = refinePass(onStart, keptBracket)`, and use that one result
     object for both ends. When `r.kept`, the final plan is `r.best` (`via: 'on'`); it stands against itself by identity.
  2. Otherwise, run `onR = refinePass(onStart, keptBracket)` and `offR = refinePass(offEnd, offBracket)`.
  3. **If neither kept anything, stop here.** The plan, report and branches are today's, and `sized.refine` holds only the summed
     `runs` and `budgetHit`. No new toggle check runs: the walk-plan clause may be the only reason toggle on stands.
  4. If `onR.kept` and `leverPlanStands(onR.best, offR.best)`, the final plan is `onR.best` (`via: 'on'`).
  5. Else, if `!offR.kept`, the final plan is `onStart` (`via: 'unrefined'`). Toggle off is unchanged, so today's standing holds.
  6. Else, if `leverPlanStands(onStart, offR.best)`, the final plan is `onStart` (`via: 'unrefined'`).
  7. Else, the final plan is `offR.best` (`via: 'off'`), with toggle off's report swapped in as the existing fallback does
     (4382-4404) and `keptBracket = offBracket`. The swap is skipped when the existing fallback already ran, because `sized` is
     then toggle off's report already.
- In every branch whose final plan is a kept sweep (steps 1, 4 and 7), set `noConvKept = false` on the report that becomes
  `sized`.
- `sized.refine` is written last, on the report that is `sized`. `runs` and `budgetHit` cover both sweeps; `accepted`, `kept` and
  `ages` describe the sweep whose plan is final (zero, false and `[]` for `'unrefined'` and `'none'`).

- [ ] **Step 1: Write the tests:**
  - "Never worse than `refine: false`" is asserted by `via`. Unless `via === 'off'`, assert `noWorse` against the same planning
    with `refine: false`. When `via === 'off'`, assert `noWorse` against the levers-off `refine: true` planning instead: the plan
    then *is* toggle off's refined plan.
  - (l) R, mix off, with `refineRunBudget: 3`: `runs` is 3 (one sweep), `budgetHit` is true, and `noWorse` against `refine: false`.
  - (m) The identity rule. On a household where `offEnd === onStart` (R with the mix on, if its toggle-on and toggle-off ends
    are one object there; otherwise the first `GRID` household where they are, named in the comment), `runs` equals the
    levers-off planning's `runs` (one sweep, not two). When the sweep keeps a plan, `via` is `'on'`.
  - (h-lever) R and H with the mix on (levers `PLAN_LEVERS`):
    - The kept plan is `noWorse` than the same household's toggle-off planning with `refine: true` (`levers: { order: false,
      split: false }`, as `order-lever.test.js:245` does), compared as `conversion-start-search.test.js:185` compares the toggle.
    - With `refine: false` on both, the same holds (today's guarantee is unchanged).
  - (i-fallback) H with the mix on and `test: { startCheck: 'revert' }`:
    - first assert that the fallback is reached (`report.sized.starts.kept !== null`, and the plan is toggle off's searched one);
    - then assert that `report.sized.refine` follows `starts`, and that its `kept` matches whether `out.plan.conv` differs from
      the `refine: false` planning's.
  - (j) R with a market scenario (`crashAt(50)`): the kept candidate equals `applied(out.plan)` (`toBe` on the three fields), and
    is never worse by the `via` rule above.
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
  - It exits 1 when the sweep-on plan is worse by Task 2's `via` rule. On the mix-on households it also plans the levers-off
    planning with the sweep on, and exits 1 when toggle on is not `noWorse` than it (the toggle's guarantee, both refined).
  - It counts the households whose Optimize winner changes with the sweep on (`__test_optimizePlan`, `endValue` objective, on
    the working-years grid only). Information only: the base planning is refined, but Optimize's sized re-plannings are not
    (`startSearch: 'off'`), so the base may win more often.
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
- [ ] **Step 2: Run it**, after `npm run build`, at budgets of 48, 64 and 128 (`refineRunBudget` through the hook's context).
  Report the runs distribution (median, 90th percentile, max) per budget, and how much of the gain each budget keeps.
- [ ] **Step 3: Time the callers.** Flip `REFINE_QUICK` and `REFINE_THOROUGH` locally (not committed). The planning runs not
  once but in several callers, so time each with the sweep on and off, on `bench_planning`'s households:
  - `node tests/bench_planning.js --base <main build>` (the dashboard's deferred planning);
  - the guidance flush (`__test_flushRender()` then `__test_flushGuidance()`: `ownPlanFor` per move);
  - the scenario comparison (`planForState` per compared scenario);
  - the claiming search (`__test_flushClaimSearch()`);
  - one history search.

  The light render is unaffected, because `search: !light` skips the sizing block.
- [ ] **Step 4: Record the results.** Fill in this plan's "Task 3 results" section: the counts kept, the gain distribution, the
  runs and the time added per caller and per budget, the budget hits, the Optimize flips, and the toggle-guarantee check. Then
  commit the script, the hook, the inventory line and the results.
- [ ] **Step 5: Stop for the owner's decision.**
  - Decision (owner, 2026-12-17): on for `'thorough'` only, `REFINE_RUN_BUDGET` 128; Quick unchanged (`REFINE_QUICK` false).
  - D1: turn the sweep on for `'quick'` and `'thorough'`, for `'thorough'` only, or not at all. If not at all, the branch closes
    and its findings stay here.
  - D2: `REFINE_RUN_BUDGET`.
  - Recommendation: on for both, if no household is worse and the `bench_planning` medians stay inside today's gates (toggle off
    <= 250 ms, toggle on <= 350 ms) at the chosen budget, with no caller in Step 3 slowed past what the owner accepts; otherwise
    `'thorough'` only. With both ends refined, toggle on can run two sweeps, so a budget of 48-64 is the likely fit for
    `'quick'`.

### Task 3 results

Measured 2026-12-16 on the 8-thread Windows laptop (Node 22, Playwright Chromium), made-up households only. Script:
`tests/conversion_refine.js` (hook `window.__test_planWithRefine`). Commands: `--sets work,rh --budgets 48,64,128 --workers 4`
(123 s), `--sets scan --scan-budgets 128 --workers 4` (59 s, the full 384, not cut), `--optimize OFF,ON128` (217 s),
`--callers off,on48,on64,on128` on the gap households and on R/H (`--caller-set rh`), and `node tests/bench_planning.js --base
<off build>` with the flipped build at each budget in `dist/` (the flip, `REFINE_QUICK` / `REFINE_THOROUGH` true and
`REFINE_RUN_BUDGET` at 48 / 64 / 128, built with `scripts/build.js --out` into scratch directories, never committed).

**Never worse.** No household is worse by the `via` rule at any budget, and on every mix-on household toggle on is `noWorse`
than the levers-off planning with the sweep on (the toggle's guarantee, both refined): the script exited 0 on every run, with no
page error.

**Kept, per set, mode and budget** (gain: the kept candidates' end value, sweep on minus off; today's dollars = nominal over the
last row's inflation factor; medians and p90 over the kept households only):

| Set | Budget | Kept | Ages later | Budget hit | `via` | Gain median | p90 | max | Sum (today) |
|---|---|---|---|---|---|---|---|---|---|
| scan (384, Quick) | 128 | 30 | 2 | 0 | none 354, on 30 | 0.235% / $10,783 | 2.347% / $35,779 | 2.347% / $49,299 (*) | $401,186 |
| work (64) | 48 | 24 (12 Quick, 12 Thorough) | 0 | 52 | none 38, on 22, off 2, unrefined 2 | 0.262% / $34,465 | 0.480% / $45,890 | 0.654% / $72,629 | $760,721 |
| work (64) | 64 | 24 (12 + 12) | 0 | 12 | none 38, on 22, off 2, unrefined 2 | 0.277% / $34,465 | 0.480% / $45,890 | 0.654% / $72,629 | $797,295 |
| work (64) | 128 | 24 (12 + 12) | 0 | 0 | none 36, on 22, off 2, unrefined 4 | 0.277% / $34,465 | 0.480% / $45,890 | 0.654% / $72,629 | $797,295 |
| R, H | 48 | 0 | 0 | 2 | none 2 | - | - | - | $0 |
| R, H | 64 | 0 | 0 | 1 | none 2 | - | - | - | $0 |
| R, H | 128 | 1 (R, via on) | 0 | 0 | on 1, none 1 | 0.157% / $7,743 | | | $7,743 |

(*) The two scan households whose first home draw moves 73 -> 74 ("couple, two single returns; age 52; 401(k) 250k + 250k;
taxable 300k; spending 60k", elections none and rule55) end near zero, so their gain is +190.5% ($23,588 today); they are left
out of the % max above. Smallest kept gain: 0.111% (the 0.1% keep margin). On the working-years grid Quick and Thorough give the
same plans and figures at every budget (the 32 pairs are identical), so every working-years count is 2x the 32 combinations.

**How much of the gain each budget keeps.** Working-years grid: 64 keeps all of 128's gain ($797,295, the same 24 households, no
household's gain lower); 48 keeps 95.4% ($760,721; 8 households a little lower, none lost). R: its kept sweep needs 158 runs over
two sweeps, so at 48 and 64 the budget stops it and it keeps nothing (R is not worse, only unrefined). The scan grid ran at 128 only
(ruling 2): its runs reach 121, so a lower budget would cut some of its 30.

**Runs per planning** (`report.sized.refine.runs`, every sweep of the planning; with the levers two sweeps can run):

| Set | Budget | Median | p90 | Max |
|---|---|---|---|---|
| scan | 128 | 33 | 63 | 121 |
| work | 48 | 81 | 96 | 96 |
| work | 64 | 83 | 103 | 118 |
| work | 128 | 83 | 103 | 132 |
| R, H | 48 / 64 / 128 | R 96 / 128 / 158; H 48 / 62 / 62 (H hits 48) | | |

**The 'off' and 'unrefined' branches, and kept toggle-off sweeps** (ruling 4). The scan grid (mix off, no levers) reaches neither.
On the working-years grid:
- `via 'off'` (toggle off's refined plan replaces toggle on's): "A retires 47, B 7 years before; IL; 401(k) A 300k; spending 40k",
  Quick and Thorough, at every budget (+0.111% at 48, +0.113% at 64 and 128). This is household W; the new test (o) in
  `tests/unit/us/conversion-refine.test.js` covers it (via 'off', report.sized toggle off's but for the keys toggle on's planning
  sets, `noConvKept` false, the plan's `conv` the levers-off refined plan's, the `brackets` entry at the kept bracket and the plan's
  own `apply` run reproduce the kept candidate; 219 checks, run shuffled).
- `via 'unrefined'` with toggle off's sweep kept: "A retires 55, B 7 years before; MA; 401(k) A 700k; spending 70k" (Quick and
  Thorough, every budget) and, at 128 only, "A retires 47, B 0 years before; IL; 401(k) A 700k; spending 40k" (Quick and
  Thorough; at 48 and 64 its sweeps hit the budget and keep nothing).
- `via 'on'` with toggle off's sweep also kept: all 22 'on' households at every budget (the refineCheck 'off' seam tells).
R and H: neither reaches 'off' or 'unrefined', and neither toggle-off sweep keeps a plan.

**Optimize (endValue), working-years grid, flipped build at 128 against the off build:** the winner's kind changes on 2 of 64
("A retires 55, B 7 years before; IL; 401(k) A 700k; spending 70k", Quick and Thorough: 'search' -> 'base', the refined base now
beats the search's trials); the winner's plan changes on 24 (the refined base wins). Winners: off {base 62, search 2}, on {base 64}.
Optimize's median time 6.4 s (off) and 6.0 s (on): within noise.

**Time added per caller and budget** (medians over the households; the flipped builds; single page, nothing else running):

| Caller | Households | off | 48 | 64 | 128 |
|---|---|---|---|---|---|
| Deferred planning (`bench_planning`, median of the row medians), toggle off | gap 6 rows | 154 / 150 / 150 ms (base of each run) | 217 ms | 256.5 ms | 280.5 ms |
| Deferred planning, toggle on | gap 6 rows | 181 / 174 / 175.5 ms | 280.5 ms | 290.5 ms | 316 ms |
| Deferred planning, worst row (NY @100 toggle on) | | 375-380 ms | 476 ms | 503 ms | 480 ms |
| Guidance flush (`__test_flushGuidance()` after a flushed render) | gap 12 | 163 ms | 147 ms | 184 ms | 158 ms |
| Scenario comparison (`__test_scenarioMetrics`, one compared state) | gap 12 | 279 ms | 384 ms | 426 ms | 413 ms |
| Scenario comparison | R, H (4) | 661 ms | 845 ms | 893 ms | 981 ms |
| Claiming search (`__test_flushClaimSearch()`) | R, H (4; benefits at FRA) | 2,375 ms | 2,943 ms | 3,175 ms | 3,106 ms |
| One history search (`histSurvive`) | gap 12 | 11.1 s | 12.6 s | 13.4 s | 13.6 s |
| One history search | R, H (4) | 24.3 s | 27.6 s | 29.5 s | 29.0 s |

`bench_planning` per row at 128: +29% to +96% (TX @100 toggle off 160 -> 314 ms; CA @75 toggle on 100 -> 129 ms). The guidance
flush does not move beyond noise (not looked into further). The gap households claim no Social
Security, so the claiming search is timed on R and H only. The light render is unaffected (`search: !light`).

**Against the recommendation's gates** (median of `bench_planning`'s row medians; toggle off <= 250 ms, toggle on <= 350 ms):
budget 48 is inside both (217 / 280.5 ms); 64 is over on toggle off (256.5 ms); 128 is over on toggle off (280.5 ms). No household
is worse at any budget. Per row, the NY rows are over the gates already without the sweep (318-380 ms).

### Task 4: switch on as decided, docs, badge

**Files:**
- Modify: `src/us/core/projection/run-projection.js`. Set `REFINE_QUICK` and `REFINE_THOROUGH` per D1, and
  `REFINE_RUN_BUDGET` per D2.
- Modify: the tests the switch-on moves:
  - `tests/unit/us/conversion-refine.test.js` (d): with the sweep on by default, compare `refine: false` against the planning
    with `rothConvStartSearch: 'off'` instead of against the option left out;
  - `tests/unit/us/order-lever.test.js:376` (`on.report.sized` strictly equal to `off`'s: `refine.runs` can differ);
  - `tests/unit/us/conversion-start-search.test.js:199-203` (the `startCheck: 'drop'` assertions), if a kept sweep moves them.

  Each change is listed in the commit with its reason.
- Modify: `docs/architecture/cliff-plan.md` (the subsection's title and the default) and `README.md` (the conversion planning
  line).
- Modify: `src/us/index.html` (the version badge).
- Modify: `tests/conversion_sizing.js` / `tests/bracket_search.js` only if a gate moves. Re-base with the owner's OK, as at V232.

- [ ] **Step 1: Flip the default.** Run `npm test` and `npm run test:ui`, and list every snapshot mover with its end-value change.
- [ ] **Step 2: Update the snapshots, then commit.** Once the owner OKs the movers, run `npm run snapshot:update`. Commit the
  docs and the badge with it, as `Conversion refinement sweep on for <modes> (US V<n>)`, saying that the snapshots moved and why.
