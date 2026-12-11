# History rankings in the plan optimizer card (Part 3): implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The US plan optimizer card gets two more goals, "Survive the most market histories" and "Best worst case". Each one
ranks candidate plans over every historical start year. The search also tries the existing bond settings and conversions on or
off. Apply sets the winning settings and plan in one undoable step.

**Architecture:** Two new engine modules under `src/us/core/optimizer/`:
- `history-rank.js` holds the per-start-year outcomes, the stats and the comparisons.
- `history-search.js` holds the sliced search, a generator the card drives in timer slices, as the claiming card drives
  `claimSearchSteps`.

`optimizePlan` becomes a drained generator (`optimizePlanSteps`), so its trials can run inside the slices and be re-ranked. A
stored plan with a history objective is used only while the inputs' fingerprint and tax year match what it was made for. The
engine checks this through a core fingerprint module (moved out of the card). No projection number moves until a plan is
applied.

**Tech stack:** plain ES modules, esbuild, Vitest (`tests/unit/us/`), Playwright root scripts.

**Spec:** `docs/superpowers/specs/2026-12-08-history-ranking-design.md`, Part 3 and "Review resolutions (Fable, 2026-12-08)",
Part 3. **Where the two differ, the review resolutions win.** Part 2b (`bondStart: 'now'`, `bondNowMaxPct`) is NOT in this PR.

## Global constraints

- Badge: US `V234` -> `V235` in `src/us/index.html`, one bump for the PR. Canada is untouched.
- In the same PR: README's feature list, `docs/architecture/cliff-plan.md` ("The stored plan and Optimize"),
  `docs/architecture/test-inventory.md`, `docs/architecture/module-system.md` only if a rule changes, `npm run analyze`
  (module map), and a `docs/reference.md` section "Optimizer plan quality, Part 3: the history search" with the measured figures.
- Engine rules (CLAUDE.md):
  - The new engine functions take the run context first.
  - They read `ctx.inputs`, never `state`, and import no store module or store-layer file (`simulate.js`, `planning.js`,
    `store-context.js`).
  - They build every context with `newRunContext`.
  - Any new module-level binding with a call initializer is registered in `tests/engine-purity.json`. `tests/engine_purity.js:60-64`
    flags any `CallExpression`, so `HISTORY_OBJECTIVE_IDS`, `HISTORY_RANKINGS` and `SEARCH_VALUES` (`Object.freeze(...)`) each get
    a `"constant"` entry, as `STORED_OBJECTIVE_IDS` has.
- Exact comparisons in Vitest (`toBe` / `toStrictEqual`). Expected money values are hand-computed, or are comparisons of two runs
  in one process; never a literal copied from an engine run (Node 22 / 24 last-bit drift).
- `npm run snapshot:update` only with the owner's OK. Task 7 needs it for `tests/snapshots/ui_us.json`: the radios and the new
  intro move `domHash` / `textHash`. No projection figure may move.
- Never commit the owner's real scenario figures (public repo). Synthetic and scan-grid households only.
- A bug a test exposes in `src/` is reported, not fixed in the same commit.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Verification is `npm test` **and** `npm run build` then `node tests/ui_scripts.js` (every root UI script). PR 1's CI failed
  because only `npm test` ran locally.
- Every review subagent runs on model opus.

## Decisions (beyond the spec, or where the spec left the builder a check)

| # | Question | Decision |
|---|---|---|
| D1 | Where is a stale history plan dropped (I5 says "the planning adapter")? | **In the engine**, in `computeCliffPlan`'s stored-plan block. The fingerprint is a pure function of `ctx.inputs` (no store read), so the engine may compute it. That covers every planning: the dashboard, `planForState`, `ownPlanFor`, Optimize's `current`, and the variants (a variant's inputs differ, so the plan drops there, which is I5's rule). The adapter would miss `optimizePlan`. |
| D2 | The fingerprint in `core/` (revised after the plan review, C1) | `src/us/core/cliff-plan/plan-fingerprint.js` (new): `planFingerprintJson(inputs)` is today's `fingerprintJson` body minus the `normalizeState` call. The card's `storedPlanFingerprint(s)` becomes `String(fnv1a32(planFingerprintJson(normalizeState(s))))`, the same value as today, still used for end-value plans and the search key. **A history plan uses its own `historyPlanFingerprint(inputs)`**: `String(fnv1a32(json))`, where `json` is `planFingerprintJson(inputs)` re-serialized with sorted keys at every depth (the canonical replacer of `monteCarloSeed`, `simulate.js:71-73`), on the inputs **as the engine sees them, not normalized**. The live state is not a fixed point of `normalizeState`: a typed box writes `Number(v) \|\| 0` unrounded (`field-listeners.js:20-24`), and a UI-added list row has another key order than a normalized one. Apply computes `madeFor = historyPlanFingerprint(s)` inside its `fn`, and the engine compares `historyPlanFingerprint(ctx.inputs)`: one function on the same object. After a reload, a value that normalization rounds (an unrounded typed value) does make the plan stale. That is correct, because the engine's inputs changed. |
| D3 | `fnv1a32` lives in `simulate.js` (store layer), which the engine may not import | Move it to `src/shared/core/format/hash.js` (new, pure). `simulate.js` imports it and re-exports it under the same name, so existing importers (`plan-optimizer.js`, `monte-carlo.test.js`) are unchanged. |
| D4 | The history guard's verdict names | `historyPlanVerdict(stored, auto, fresh)` in `solver.js` returns `'stale'` (not fresh), `'depletes'`, `'home'` or `'kept'`. "Used" becomes `reason === 'better' \|\| reason === 'tie' \|\| reason === 'kept'` at both sites (`run-projection.js` stored block, `plan-search.js` `current.inUse`). No score test (spec). |
| D5 | Score of a history plan inside `optimizePlan` (`current`) | It is measured on the end value (`x.value`), as an `endValue` plan is. `inUse` comes from `historyPlanVerdict`, with `fresh` computed as in D1. |
| D6 | Contexts in the search | Built as `optimizePlan` builds them: `newRunContext` from `ctx`'s fields, with `ctxOver(inputs, planMode, plan)`. **No `contextFor`** (author's call, against the spec's signature). The search needs planning contexts (`'off'`, no plan) and apply contexts with a chosen plan. A `contextFor` gives a variant its own kept plan, which is neither. `optimizePlan` already runs its copies this way, and `tests/engine_purity.js` checks only imports. The plan reviewer should confirm this. |
| D7 | Slicing protocol | Generators yield `{ kind: 'plan-next' }` right before a planning (the driver then ends the slice, so a planning runs alone, as in the claiming card), and `{ kind: 'step', done, estimate }` after each start-year run and each planning. `done` counts candidates ranked on history, and `estimate` is the running estimate. |
| D8 | Stop | Stop drops the job. The card shows "Search stopped." with no result (author's call: a partial result would need its own wording and its own Apply rules). |
| D9 | Material vs fine comparison | A comparison is **material** (I4) when the candidate's searched settings differ from the incumbent's, and **fine** (the planner's tolerance) when they are equal (candidate 1 against candidate 0; Optimize's trials against the incumbent at the best settings). |
| D10 | "Equal" in I4 | It is read as "within the key's tolerance", so the comparison falls through to the next key. Material tolerances: `worst10` needs a rise of at least `max(1000, 0.03 x \|inc.worst10\|)`, and `median` a rise of at least `max(1, 0.03 x \|inc.median\|)`. Fine tolerances: more than `max(1, 0.001 x \|inc.x\|)` (D20). A candidate loses on a key when the incumbent is ahead by the same rule the other way: material, `inc - c >=` the tolerance; fine, `inc - c >` it. Counts compare exactly. Task 4 tests both boundaries. |
| D11 | The anti-goal floor (a candidate must never be worse than candidate 0 on the ranking's first key) | Checked separately against candidate 0, exactly: `histSurvive` needs `c.survived >= c0.survived`, and `histWorst` needs `c.worst10 >= c0.worst10`. With D10's fall-through alone, a chain of within-tolerance steps could drift below c0. |
| D12 | The budget | It counts history runs (ranked candidates) from candidate 0 on. It is checked before each settings candidate, and **only the settings search stops on it**: `budgetHit` is set, and the re-rank always runs to its end, whether or not the budget was hit (I8: its runs count beyond the budget). A search therefore ranks at most `budget` plus the distinct trial plans (about 17). Default `HISTORY_BUDGET = 100`. |
| D13 | `__test_optimizePlan` with a history id | It runs the sliced job to its end synchronously and returns the JSON result. A third argument `{ budget, reRank }` is for tests only. `__test_flushHistorySearch()` runs a started job to its end. |
| D14 | A history plan under a market scenario | The fingerprint includes `marketScenario`, so turning a scenario on makes the plan stale and the automatic plan runs. Turning the scenario off brings the plan back. The status line under a scenario says "Your applied plan was checked against market history for the normal market; it is not used while a market scenario is on." This text replaces the generic scenario lines for history plans. |
| D16 | The stale stored block (review I3) | A history plan that is not fresh skips its `apply` run. `report.stored = { used: false, reason: 'stale', depletedAge: null, homeDrawAge: null, value: null, cost: null, bracketHonoured, converts }`. The fingerprint (a stringify of the state) is computed only when `sp.objective` is a history id. |
| D17 | Guidance moves and the claiming card with a history plan applied (review I4) | Every variant planning drops the plan (D1), so a move's or a non-current claim cell's figure includes the switch to the automatic plan: that is what runs after Try or Apply. This is recorded in `cliff-plan.md` and the reference notes. `claim-text.js:447`'s line becomes, for a history plan: "Applying other ages stops using your plan checked against market history; search again after applying." No line is added to the moves card. |
| D18 | End-value Search with a history plan applied (review I2) | `optimizePlan` measures the history plan on the end value. When it is in use and `winner === 'base'`, the summary says: "Your applied plan was chosen for {label}; on after-tax end value the automatic plan does better. Clear the applied plan to use it." No Apply is offered. When the search wins, Apply is offered as today and stores under `endValue`. |
| D19 | `bondTradPct`'s condition (beyond the spec) | It is searched when there is traditional money and Roth money **or conversions on**, because conversions make Roth money. |
| D20 | The fine tolerance's base | `|inc.x|`, the incumbent's value, as `rankBetter` uses the best's score. |
| D21 | The job's inputs (review minor) | The card runs the generator on a `JSON.parse(JSON.stringify(state))` copy taken at Search, so an in-place write between slices is never read. The key check still drops the job when the live key changes. |
| D22 | Bonds already held (Fable I4; **owner confirmed 2026-12-10**) | While `bondStart === 'held'`, none of the three bond fields is searched. Under 'held' the sizes describe what the user says they hold, so changing them would rewrite their accounts with no sale and no tax. Only conversions on or off is searched then. Follow-up (its own PR, owner idea 2026-12-10): a partly held reserve (an amount held now, with a target the plan builds toward); once that input exists, the search can size the target while the held amount stays fixed. |
| D23 | The history job's key and `searchedFor` (Fable I1) | History jobs and results are keyed on `currentYear + '\|' + historyPlanFingerprint(state)`, not on the normalized `searchKey()`. An edit that normalization would erase still drops the job and refuses Apply, so `madeFor` is always the fingerprint of the inputs that were searched. |
| D24 | Detecting D14's case (Fable I2) | Under a scenario, the status line compares `historyPlanFingerprint(scenarioSnapshot) === sp.madeFor`. The snapshot is the raw clone, and Revert swaps that very object back. The existing strip-the-scenario test (`plan-optimizer.js:293`) stays for end-value plans. |
| D25 | Apply only for inputs in their saved form (Fable I3) | A history Apply is refused when `historyPlanFingerprint(state) !== historyPlanFingerprint(normalizeState(state))`, with the note "Some of your inputs hold values the planner rounds when it saves them; reload the page, then search again." Otherwise the scenario comparison's current row and overlay (which project a normalized copy) and a reload would see the plan as stale while the dashboard uses it. Key order no longer matters (the fingerprint sorts keys), so only an unrounded or out-of-range typed value triggers this. |
| D26 | Negative end values (Fable minor) | A path's outcome is `Math.max(0, value)`: a surviving path whose loans exceed its assets counts as nothing left, never below a depleted path. `survived` still counts it. |
| D27 | `ssLateStartEnabled` (Fable minor) | `historyPlanFingerprint` includes it. The legacy fingerprint leaves it out ("the ages carry its whole effect"), which holds only after normalization; the new function has no saved plans to protect. |
| D15 | Where the figures go | `docs/reference.md` (this work is outside `docs/next-batches-plan.md`'s batches, as PR 1 and PR 2's notes were). |

## Review Focus

1. **A plan already applied (any objective) when the user picks a history goal.** Candidate 0 is what runs today, and "Now" in
   the card is candidate 0. A tie must never replace it. Test: Task 5, `floor: the applied plan is candidate 0 and a tie keeps it`.
2. **Apply, then Undo, then Redo.** One entry: the bond fields, `rothConvEnabled` and `storedPlan` all revert together, and the
   sidebar controls show the reverted values. Test: Task 7 UI script section "apply-undo".
3. **Editing the inputs while a history search runs.** The job is dropped (its key changed) and no stale result is drawn. Test:
   Task 7 UI script section "edit-during-search".
4. **A history plan applied, then the inputs change and change back.** The plan drops (automatic plan in use, status says to
   search again), then comes back in use with the "fresh" status. Test: Task 2 Vitest `stale then fresh again`, and Task 7 UI
   section "stale-and-back".
5. **A projection longer than the data** (`HIST` has 98 years; `lastStart < 0` needs more than 97 projection years, which
   `normalizeState`'s limits may or may not allow). The search returns `status: 'noHistory'` before any run, and the card says
   "No market history is long enough for this plan." Test: Task 4 `statsOf of an empty list`; Task 5 `noHistory status` when the
   builder finds normalized inputs that reach it (for example `ageA` at its lowest and `lifeExpectancyA` 110), else a comment in
   the suite saying it is unreachable and why.

---

### Task 1: The fingerprint and the hash move to `core/`

**Files:**
- Create: `src/shared/core/format/hash.js`, `src/us/core/cliff-plan/plan-fingerprint.js`
- Modify: `src/shared/core/projection/simulate.js` (import and re-export `fnv1a32`), `src/us/ui/results/plan-optimizer.js`
  (`fingerprintJson` and `storedPlanFingerprint` delegate)
- Test: `tests/unit/us/plan-fingerprint.test.js` (new)

**Interfaces:**
- Produces: `fnv1a32(str) -> number` (hash.js); `planFingerprintJson(inputs) -> string` and
  `historyPlanFingerprint(inputs) -> string` (plan-fingerprint.js; D2, D27). The card's `storedPlanFingerprint(s)` keeps its
  signature and its values.

- [ ] **Step 1: Record the current fingerprints.** Before any change, in a scratch Node script under the scratchpad (through
  `tests/helpers/engine-node.mjs` or a built page), record `storedPlanFingerprint` for three states: the defaults, the defaults
  with `{ bondStart: 'held', bondTradPct: 60, bridgeBondYears: 4, withdrawalTiming: 'end' }`, and a widowed single person with
  `ssWidowed: true, ssSurvivorStartAge: 62`. These hashes are deterministic string hashes, not engine floats, so literals are
  allowed.
- [ ] **Step 2: Write the failing test** `plan-fingerprint.test.js`:
  - `String(fnv1a32(planFingerprintJson(normalizeState(x))))` equals the three literals from Step 1.
  - `planFingerprintJson` leaves out `storedPlan`: the same state with and without a valid stored plan gives one string.
  - `historyPlanFingerprint` ignores key order: one state, and the same state with its top-level keys and one list row's keys
    in reverse order, give one value.
  - `historyPlanFingerprint` sees an unrounded value: `bondTradPct` 60 and 60.4 give different values.
  - Load `normalizeState` through `w.load('us/ui/inputs/normalize-state.js')`.
- [ ] **Step 3: Run** `npx vitest run tests/unit/us/plan-fingerprint.test.js`. Expected: FAIL (module missing).
- [ ] **Step 4: Implement.**
  - Move `fnv1a32` into `hash.js` with a line-1 purpose comment. `simulate.js` keeps `export { fnv1a32 } from '../format/hash.js'`
    or an equivalent import plus export.
  - `plan-fingerprint.js` takes the body and every comment of `fingerprintJson` verbatim, except the `normalizeState` call,
    and adds `historyPlanFingerprint` (D2).
  - `plan-optimizer.js`: `fingerprintJson(s)` becomes `planFingerprintJson(normalizeState(s))`, and `storedPlanFingerprint`
    delegates. `liveFingerprint` keeps its memos.
- [ ] **Step 5: Run** the new test, then `npx vitest run tests/unit/shared/monte-carlo.test.js`, then `node tests/engine_purity.js`
  and `node tests/core_purity.js`. Expected: PASS.
- [ ] **Step 6: Commit** "Plan fingerprint and fnv1a32 move to core (no value changes)".

### Task 2: Stored plans with a history objective, and their guard

**Files:**
- Modify: `src/us/core/cliff-plan/plan-shape.js`, `src/us/core/cliff-plan/solver.js`,
  `src/us/core/projection/run-projection.js` (stored block, about line 4277), `src/us/core/optimizer/plan-search.js` (`current`,
  about line 98)
- Test: `tests/unit/us/stored-plan.test.js` (extend), `tests/unit/us/plan-shape.test.js` (extend)

**Interfaces:**
- Consumes: `historyPlanFingerprint` (Task 1).
- Produces:
  - `HISTORY_OBJECTIVE_IDS = Object.freeze(['histSurvive', 'histWorst'])` (plan-shape.js, with a `// load-time:` comment as at
    `plan-shape.js:66`). `isValidStoredPlan` accepts `STORED_OBJECTIVE_IDS` or `HISTORY_OBJECTIVE_IDS`.
  - `historyPlanVerdict(stored, auto, fresh) -> 'stale'|'depletes'|'home'|'kept'` (solver.js).
  - `report.stored.reason` may now be `'stale'` or `'kept'`. `report.stored.used` is true for `'kept'`.

- [ ] **Step 1: Write the failing tests.**
  - `plan-shape.test.js`: a valid plan stored under `'histSurvive'` / `'histWorst'` passes. `'histBest'` fails.
    `guard-normalize.test.js`'s equality stays on `STORED_OBJECTIVE_IDS` and is not touched.
  - `stored-plan.test.js` uses one household from the existing stored-plan tests. Store its own Optimize winner (or the automatic
    plan with a changed `mult`) under `'histSurvive'`, with `madeFor = historyPlanFingerprint(state)` and `taxYear` the world's
    year:
    - Fresh: `report.stored` is `{ used: true, reason: 'kept' }`, and `computeCliffPlan(...).plan` is the stored plan. This holds
      even when the plan scores lower on the end value. Pick a stored plan the end-value guard rejects with `'score'`, and assert
      that the same plan under `'endValue'` gives `'score'`.
    - `madeFor` changed by one character: `report.stored` is exactly D16's stale object (`toStrictEqual`), and
      `ctx.stats`' run count shows no `apply` run of the stored plan. Use the counter the existing stored-plan tests read, or
      compare the planning's run count with and without the stale plan.
    - `taxYear` minus one: `'stale'`.
    - **stale then fresh again**: `setState({ bondYears: x + 1 })` gives `'stale'`, then `setState({ bondYears: x })` gives
      `'kept'` again.
    - A stored history plan that depletes earlier than the automatic plan gives `'depletes'`, even when fresh. Reuse the
      `DEPLETING` households' construction from `plan-search.test.js`.
  - `historyPlanVerdict` unit cases (hand-built measures): not fresh gives `'stale'`; fresh and `depletedAge` earlier gives
    `'depletes'`; fresh and `homeDrawAge` earlier gives `'home'`; fresh, same ages and lower score gives `'kept'`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - At both `objectiveById(sp.objective)` sites, branch on `HISTORY_OBJECTIVE_IDS.includes(sp.objective)` first.
  - History branch: `fresh = sp.taxYear === ctx.taxYear && historyPlanFingerprint(inputs) === sp.madeFor`. When fresh, the
    stored plan's apply run, scored on the end value, then `historyPlanVerdict`. When stale, no run, and D16's report.
  - `claim-text.js:447`'s line for a history plan (D17): `claimLines` reads `storedPlan.objective`.
  - In `plan-search.js`, `current.inUse` includes `'kept'`, and `optimizePlan`'s `ctx` gives the tax year.
  - Comments say why (D1, D4, D5).
- [ ] **Step 4: Run** the two files, then `npx vitest run tests/unit/us/plan-search.test.js tests/unit/us/guard-normalize.test.js`.
  Expected: PASS.
- [ ] **Step 5: Commit** "Stored plans: history objectives, guarded by freshness and the depletion and home-draw verdicts".

### Task 3: Monte Carlo on a given seed (I2)

**Files:**
- Modify: `src/shared/core/projection/simulate.js` (`monteCarloSummaryWith`)
- Test: `tests/unit/shared/monte-carlo.test.js` (extend)

**Interfaces:**
- Produces: `monteCarloSummaryWith(ctx, pathCount, seed)`, with `seed` optional.
  - Left out: the key and the run are today's (the seed is computed on a miss only; a cache hit stringifies nothing more).
  - Given: the key's `args` become `pathCount + ',' + seed`, so a run on another seed has its own entry.

- [ ] **Step 1: Write the failing tests.**
  - With the default seed passed explicitly, the result is `toStrictEqual` to the call without it.
  - A variant `{ ...base, bondYears: base.bondYears + 2 }` run on the base's seed differs from the variant on its own seed in
    `successRate` or `bands`. Pick a household where it does, and assert `not.toStrictEqual`.
  - Two calls with the same ctx and different seeds do not return the same cached object.
- [ ] **Step 2: Run it.** Expected: FAIL. **Step 3: Implement.** **Step 4: Run it** again. Expected: PASS.
- [ ] **Step 5: Commit** "Monte Carlo summary: an optional seed (the history card compares on one set of paths)".

### Task 4: `history-rank.js`: outcomes, stats, comparisons

**Files:**
- Create: `src/us/core/optimizer/history-rank.js`
- Test: `tests/unit/us/history-rank.test.js` (new)

**Interfaces:**
- Produces:
  - `export const HISTORY_RANKINGS = Object.freeze(['histSurvive', 'histWorst'])`, with a `// load-time:` comment (so for
    `SEARCH_VALUES` in Task 5).
  - `export function* historyOutcomeSteps(ctx, inputs, plan)`. Each historical start year with a full run of data (`lastStart =
    HIST.length - 1 - projectionYears`, as `runHistoricalCyclesWith`; `HIST` comes from `historical-data.js`, and
    `projectionYearsOf` / `pathContext` are private to the store-layer `simulate.js`, so copy them here, don't import them) is
    run with `simulateHistoricalWith` (`runs.js`) on a fresh
    `newRunContext({ inputs, taxYear: ctx.taxYear, taxFactors: [], plan, planMode: plan ? 'apply' : 'off', overrides:
    ctx.overrides, stats: ctx.stats, test: ctx.test })`.
    - It yields `{ kind: 'step' }` after each start year.
    - It returns `{ outcomes: number[], survived, n }`. Per start year (clamped at 0 per D26), the outcome is
      `afterTaxEndValueUS(pathCtx, sim) / lastRow.cumFactor`, or `0` when `sim.depletedAge` is truthy (the historical view's
      test). `survived` counts the falsy ones.
  - `export function statsOf(outcomes, survived) -> { survived, n, worst10, median }`.
    - Sort a copy ascending. `median = sorted[Math.floor(0.5 * (n - 1) + 0.5)]`.
    - `worst10 = survived < 0.9 * n ? 0 : sorted[Math.floor(0.1 * (n - 1) + 0.5)]`.
    - `n === 0` gives `{ survived: 0, n: 0, worst10: 0, median: 0 }`.
  - `export function historyBetter(ranking, c, inc, material) -> boolean`. A strict win, per D10. The key order is
    `histSurvive`: survived, worst10, median; and `histWorst`: worst10, survived, median.
  - `export function historyFloorOk(ranking, c, c0) -> boolean` (D11).
  - `export function deterministicOk(m, ref) -> boolean`: `late(m.depletedAge) >= late(ref.depletedAge) &&
    late(m.homeDrawAge) >= late(ref.homeDrawAge)` (null is Infinity).

- [ ] **Step 1: Write the failing tests** (all hand-computed):
  - `statsOf` on 10 outcomes `[0, 0, 5, 1, 9, 3, 7, 2, 8, 6]` with survived 8: `n` is 10 and survived 8 < 9, so worst10 is 0, and
    median is `sorted[5] = 5`.
  - With survived 10 on `[10..19]` shuffled: worst10 = `sorted[1] = 11` and median = `sorted[5] = 15`.
  - With n = 1: worst10 and median are both the single value.
  - `statsOf` of an empty list gives zeros.
  - `historyBetter` material, `histWorst`:
    - inc worst10 100,000 against c 102,999: no win (the 3% tolerance is 3,000).
    - c 103,000: win.
    - inc 10,000 against c 10,999: no win (the $1,000 floor).
    - c within tolerance on worst10 with survived + 1: win.
    - c within tolerance on worst10 with survived - 1: loss.
  - `histSurvive`: survived + 1 wins even with a lower worst10; same survived with worst10 + 3% wins.
  - Fine tolerance: inc 1,000,000 against c 1,001,000: no win (the tolerance is 1,000 and "more than" is strict); c 1,001,001:
    win.
  - Loss boundaries (D10), `histWorst` then the next key decides (c.survived + 1): material, inc 100,000 against c 97,000 is a
    loss (`inc - c` = 3,000 = tolerance), c 97,001 falls through and wins; fine, inc 1,000,000 against c 999,000 falls through
    and wins, c 998,999 is a loss.
  - D26: a surviving path whose value is negative counts 0 (hand-built: `statsOf` gets what `historyOutcomeSteps` gives; test
    the clamp through a one-path helper the module exports as `outcomeOf(value, depleted)`).
  - `historyFloorOk`: `histWorst` with c.worst10 one dollar below c0 gives false; `histSurvive` with c.survived one below gives
    false.
  - Parity on one household (the defaults): take one `sc = storeContext()`. `historyOutcomeSteps(sc, sc.inputs, sc.plan)`
    drained gives `survived / n` equal (`toBe`) to `runHistoricalCyclesWith(sc).successRate`, loaded through the world. Both use
    the same plan, so it is a comparison of two runs in one process.
- [ ] **Step 2: Run it.** Expected: FAIL. **Step 3: Implement** (imports: `HIST`, `simulateHistoricalWith`, `newRunContext`,
  `afterTaxEndValueUS`). **Step 4: Run it** again. Expected: PASS. Also run `node tests/engine_purity.js`.
- [ ] **Step 5: Commit** "History rank: per-start-year outcomes, stats and the two rankings".

### Task 5: `optimizePlanSteps`, and the history search

**Files:**
- Modify: `src/us/core/optimizer/plan-search.js`
- Create: `src/us/core/optimizer/history-search.js`
- Test: `tests/unit/us/plan-search.test.js` (extend), `tests/unit/us/history-search.test.js` (new)

**Interfaces:**
- Consumes: Task 4's exports; `computeCliffPlan`; `drainSteps` (`src/shared/core/analysis/spending-room.js`).
- Produces:
  - `export function* optimizePlanSteps(ctx, opts)`. It is today's `optimizePlan` body, with `yield { kind: 'plan-next' }` before
    every planning and `yield { kind: 'step' }` after it, and the same return value. Two additions to the return value:
    - each `trials[i]` carries `plan` (its unsized planning's plan);
    - `trials[i].sized`, when set, carries `plan` too.
  - `optimizePlan(ctx, opts)` becomes `drainSteps(optimizePlanSteps(ctx, opts))`.
  - `export const HISTORY_BUDGET = 100`, `MATERIAL_PCT = 0.03`, `MATERIAL_MIN = 1000`, and
    `SEARCH_VALUES = Object.freeze({ bondYears: [0, 2, 3, 5, 7, 8], bondTradPct: [0, 50, 100], bridgeBondYears: [0, 2, 4, 6] })`.
  - `export function searchedFields(inputs) -> string[]`. In the order `bondYears`, `bondTradPct`, `bridgeBondYears`,
    `rothConvEnabled`, each included only when:
    - None of the three bond fields while `bondStart === 'held'` (D22).
    - `bondYears`: otherwise always.
    - `bondTradPct`: traditional money (`trad401k*`, `tradIra*`, B's only for a couple) > 0, and Roth money (`rothIra*`,
      `roth401k*`) > 0 or `rothConvEnabled`. Skipped while the incumbent's `bondYears` is 0, which is checked per candidate.
    - `bridgeBondYears`: `retireAgeA < 59.5`, or a couple with `retireAgeB < 59.5`.
    - `rothConvEnabled`: only when true in the inputs.
  - Values tried for a numeric field: its list plus the current value, sorted ascending, without the incumbent's value.
  - `export function* historySearchSteps(ctx, { ranking, budget = HISTORY_BUDGET, reRank = true, fields = null })`, returning the
    result below. `fields` is for tests only: when set, it replaces `searchedFields(inputs)` (filtered to the fields that
    apply), so a test can reach `rothConvEnabled` without the bond values ahead of it.
  - `keptMeasure(byCost, report)` is exported from `plan-search.js`; the search calls it with `byCost` false.

**The search** (spec Part 3 and I3, I4, I8; D9-D12):
1. Statuses, before any run:
   - `'scenario'` when `ctx.inputs.marketScenario`.
   - `'off'` when `!ctx.inputs.cliffGuardEnabled`.
   - `'noHistory'` when `lastStart < 0`.
2. The copy: `{ ...inputs, storedPlan: null }`.
3. Settings memo: a `Map` from the JSON of the four searched values to `{ settings, inputs, plan, report, measure, stats }`. A
   settings point is planned and ranked once. **The memo holds only plannings of copies (`storedPlan: null`).** Candidate 0's
   planning of `inputs` (with a stored plan) is kept outside it, so a return to the current settings gets the automatic plan,
   never the stored one (review I1).
4. Planning a point: `computeCliffPlan(ctxOver(variant, 'off', null), { noConvMemo: new Map() })`. These are the defaults, so
   it is the plan the dashboard computes after Apply. Its measure is `keptMeasure(false, report)`.
5. Candidate 0:
   - With a valid `inputs.storedPlan`: plan `inputs` itself. If `report.stored.used`, candidate 0 is `{ kind: 'current', plan:
     storedPlan.plan, measure: report.stored's ages }`, ranked on the copy with that plan.
   - Otherwise candidate 0 is the automatic plan at the current settings (`kind: 'auto'`).
   - When candidate 0 is `'current'`, the automatic plan at the current settings is candidate 1, compared fine.
6. A candidate is eligible only if `deterministicOk(c.measure, ownBase.measure)`, `deterministicOk(c.measure, c0.measure)` and
   `historyFloorOk(ranking, c.stats, c0.stats)`. Automatic plans pass the first test trivially.
7. Coordinate passes (at most 3; a pass with no change ends them):
   - For each searched field, in order, try each value against the incumbent's settings.
   - A candidate replaces the incumbent on `eligible && historyBetter(ranking, c.stats, inc.stats, material)`.
   - Before each candidate: if `ranked >= budget`, set `budgetHit` and leave the passes.
8. Re-rank (when `reRank`):
   - Run `optimizePlanSteps` (end value, default levers) on the incumbent's settings copy. Do not use a bare `yield*`: wrap it and
     re-yield each `{ kind: 'step' }` with the search's `done` and `estimate` (`'plan-next'` passes through). Its base planning
     repeats the memo's planning of the same settings (one extra planning, accepted).
   - Take the distinct plans of every trial, in trial order, each unsized plan followed by its sized plan when there is one. The
     dedupe key is the whole plan less `mult` (`JSON.stringify` of `PLAN_KEYS` minus `mult`, so `conv` and `levers` count).
     This is **not** `optimizePlan`'s sized-step key (`plan-search.js:176`), which leaves out `conv` and would merge each sized
     plan into its unsized trial (Fable C1).
   - Skip any equal to the incumbent's plan.
   - Each eligible one (its `ownBase` is that optimizePlan's `base`) is ranked on history and compared **fine**. A strict win
     replaces the incumbent (`kind: 'trial'`).
   - When the incumbent is `'current'`, the re-rank runs at the current settings with the same rules.
9. The projection rows: run the winner and candidate 0 on the standard source (`runSourceFor` + `runProjection`, `'apply'` with
   their plans), and take `objectiveBreakdown(priceCtx, sim).endValue` (today's dollars).

**The result**, as plain data (no sims):
```
{ status, ranking, winner: 'current'|'auto'|'trial', settings: { bondYears, bondTradPct, bridgeBondYears, rothConvEnabled },
  changed: string[] (fields whose winning value differs from the inputs, in search order),
  plan (the stored plan to apply: the trial's plan when winner 'trial', else null),
  runPlan (the plan the winner runs), nowPlan (candidate 0's), mult (runPlan.mult),
  stats: { winner: { survived, n, worst10, median }, now: {...} },
  projection: { winner, now }, gain: projection.winner - projection.now,
  measure: { winner: { depletedAge, homeDrawAge }, now: {...} },
  report (the winner's planning report, for cliffPlanSummary), allSurvived (every ranked candidate survived n of n),
  c1Plan (candidate 1's plan, null when there is none), ranked, plannings, budgetHit }
```
A winner that is candidate 0 has `changed: []` and `plan: null`. With `winner: 'auto'` and `changed: []` (candidate 1 beat an
applied plan), Apply clears the stored plan.

- [ ] **Step 1: Write the failing tests.**
  - `plan-search.test.js`: the existing assertions stay as they are and are the refactor's guard. Their `trials` comparisons
    (`plan-search.test.js` about 183, 274, 449) keep working because both sides gain `plan`. New:
    - every trial carries a `plan`, and a sized one carries `sized.plan`;
    - the count of `{ kind: 'plan-next' }` yields from `optimizePlanSteps` equals `plannings`.
  - `history-search.test.js`. Vitest's `testTimeout` is 60 s and the whole unit run must stay under two minutes, so: use
    `reRank: false` and budgets of 3 or less except in one re-rank case, time each case first, and comment its run time. The
    full default search is measured in Task 6's scratch script, not in Vitest.
    - `status 'scenario'`, `'off'`, and `'noHistory'` as Review Focus 5 says. Each returns before any planning: the drained
      generator yields nothing.
    - `searchedFields` on hand-built inputs: a single person retiring at 62 with no Roth and conversions off gives
      `['bondYears']`; a couple with B retiring at 55 and Roth money gives all four (with conversions on).
    - **floor: the applied plan is candidate 0 and a tie keeps it.** Store the automatic plan itself as a `'histWorst'` plan
      (fresh). With `budget: 2`, the search ranks only candidate 0 and candidate 1, which are equal on history. Expected:
      `winner: 'current'`, `changed: []`, `plan: null`, and `ranked` 2, so candidate 1 really was ranked.
    - **memo: a return to the current settings gets the automatic plan.** Store a fresh history plan that differs from the
      automatic plan (another `mult`'s plan). Run with `budget: 3` on a household whose first searched value loses. Expected:
      `result.c1Plan` `toStrictEqual`s the automatic plan of the copy, not the stored plan. There is no test switch on
      `ctx.test`, which is a fixed-key literal (one context shape).
    - **material threshold.** One of the 19 households of the spec's re-measure where conversions off has the higher worst 10%
      (the builder finds it with the scan grid and names it in a comment): with `ranking: 'histWorst'`, `reRank: false`,
      `fields: ['rothConvEnabled']` and `budget: 3`, the
      winner has `rothConvEnabled: false` in `changed`, and `stats.winner.worst10 >= Math.max(stats.now.worst10 * 1.03,
      stats.now.worst10 + 1000)`, `stats.winner.survived >= stats.now.survived`.
    - **budget.** With `budget: 2` on the same household (default fields): `budgetHit: true`, and `ranked` is 2.
    - **held.** With `bondStart: 'held'` and conversions on, `searchedFields` is `['rothConvEnabled']`.
    - **re-rank dedupe.** On `SINGLE52_MULT`, with a sized trial whose plan differs from its unsized trial only in `conv`, both
      are ranked (count them through `ranked`).
    - **determinism.** Two runs with `budget: 3` on the same inputs `toStrictEqual`.
    - **re-rank** (`reRank: true`, `budget: 2`) on a household where Optimize's end-value search wins (`SINGLE52_MULT`): every
      ranked trial is eligible or skipped, and the winner is never worse than candidate 0 on the first key. Record `ranked`,
      `plannings` and the run time in a comment.
  - Run each new suite alone and shuffled (`npx vitest run tests/unit/us/history-search.test.js --sequence.shuffle`).
- [ ] **Step 2: Run them.** Expected: FAIL. **Step 3: Implement** `optimizePlanSteps` first (re-run `plan-search.test.js`
  before going on), then `history-search.js`. **Step 4: Run** both suites and `node tests/engine_purity.js`. Expected: PASS.
- [ ] **Step 5: Commit**, two commits: "optimizePlan as a drained generator; trials carry their plans" and "History search: the
  settings passes and Optimize's trials re-ranked on market history".

### Task 6: Measure on the grid sample (before the card)

**Files:** none committed except the notes. A scratch script in the scratchpad, through `tests/helpers/engine-node.mjs`.

- [ ] **Step 1:** On the spec's re-measure sample (every 4th conversions-on `scanHouseholds` household, plus the 3 gap cases at
  95; 99 households), run `historySearchSteps` drained for both rankings. Record:
  - the wall time per search (median, max) and the share that hit the budget;
  - the count of households whose winner changes a setting, by field (bondYears, bondTradPct, bridge, conversions);
  - against candidate 0, the worst-10% and survived changes;
  - the count of households where the 19 conversions-off shortfalls close.
- [ ] **Step 2:** If more than 10% of searches hit the budget, or the median wall time is over 40 s, stop. Report to the
  controller with the figures before the card is built: Quick / Thorough would then be the owner's decision (spec I8).
- [ ] **Step 3:** Record whether any winner's change to `bondYears` or the bridge is material. This answers the spec's Part 2b
  gate ("only if Part 3 shows that bond timing matters"). Write the figures into the draft `docs/reference.md` section (committed
  in Task 8).

### Task 7: The card

**Files:**
- Modify: `src/us/index.html` (radios, intro, progress line, Stop, result table header, Apply label), `src/us/ui/results/plan-optimizer.js`,
  `src/us/ui/install-test-hooks.js`, `tests/field_registry.js` (`UI_ONLY` gets the three radio ids)
- Create: `test_plan_optimizer_history.js` (root UI script)
- Test: `tests/snapshots/ui_us.json` (with the owner's OK)

**Interfaces:**
- Consumes: `historySearchSteps`, `HISTORY_RANKINGS`, `historyPlanFingerprint`, `monteCarloSummaryWith(ctx, n, seed)`, `monteCarloSeed`.
- Produces:
  - `__test_optimizePlan(objective, levers, opts)` (history ids drive the job to its end, D13);
  - `__test_flushHistorySearch()`;
  - `__test_setHistorySearchOpts({ budget, reRank })`, test only, which sets what the card's own Search passes, so the click
    paths stay fast;
  - `__test_planOptimizerCard()` with more fields (`goal`, `progress`, `historyRows`, `stopShown`, `goalsDisabled`).

**Markup and copy (exact):**
- Radios `name="planGoal"`, with ids and labels:
  - `planGoalEndValue`: "After-tax end value" (checked by default).
  - `planGoalHistSurvive`: "Survive the most market histories".
  - `planGoalHistWorst`: "Best worst case".
- The intro replaces today's paragraph and covers the three goals:
  > Find the plan that best fits your goal. "After-tax end value" searches for the most after-tax end value on your own
  > assumptions; it takes a few seconds. The two history goals rank plans over every historical start year (1928–2025):
  > "Survive the most market histories" first counts the start years that never run out, then the worst 10% of end values;
  > "Best worst case" ranks the worst 10% first. They also try your retirement and bridge bond sizes, the bond split and
  > conversions on or off, and Apply sets those with the plan. A history search can take up to a minute. No plan runs out of
  > money or draws on home equity earlier than the plan you have now.
- Progress `#planOptimizerProgress`: `Checking {done} of about {estimate} plans…`, beside `#planOptimizerStopBtn` "Stop".
- Under a scenario, the two history radios are disabled, with the note `#planOptimizerGoalNote`: "Turn off the market scenario
  to rank plans on market history." (I6).
- History result: `#planOptimizerHistory` table. Rows:
  - "Histories that last" (`{survived} of {n}`)
  - "Worst 10% at the end" (money)
  - "Median at the end"
  - "Projection at the end"
  - "Monte Carlo success" (both columns on candidate 0's seed)

  The columns are "This plan" and "Now", with the caption "(today's dollars, after tax)". The end-value result keeps today's
  table and layout.
- Summary line: the changed settings in the spec's form ("Retirement bonds 5 → 7 years; bridge bonds 0 → 4 years; conversions
  turned off."; unchanged conversions say "conversions kept on" only when the field was searched). When `changed` is empty and
  the winner is `'current'`: "Your plan already ranks best on this goal." With `allSurvived`: "Every market history lasts with
  these plans, so both history goals rank the same way." When either column has under 90% survived and the goal is
  `histWorst`: "Fewer than 9 in 10 market histories last; ranked by how many do." With `budgetHit`: "The search stopped at its
  limit of {budget} plans; this is the best it found."
- Apply button label for a history result: "Apply these settings and this plan →".
- Status lines for a stored history plan (replacing the generic used / not-used lines when `HISTORY_OBJECTIVE_IDS` has the
  objective; labels `histSurvive` = "survive the most market histories", `histWorst` = "best worst case"):
  - used: `Applied for: {label}. Checked against market history on these inputs.`
  - `reason === 'stale'`: `Your inputs changed since this plan was checked against market history; search again. The automatic plan is in use.`
  - `'depletes'` / `'home'`: today's not-used line with its reason.
  - Under a scenario: D14's line.
- Other result statuses:
  - `'off'`: "The cliff plan is off, so there is no plan to search." (today's line).
  - `'scenario'` (reachable through the hook only): the I6 note.
  - `'noHistory'`: "No market history is long enough for this plan."
- End-value result with a history plan in use and `winner === 'base'`: D18's line.

**Behavior:**
- A history goal's Search starts a job:
  - `{ gen, key: historyKey(), state, it: historySearchSteps(storeRunContext(copy), { ranking, ...testOpts }) }`, with `copy`
    the JSON copy of D21 and `historyKey() = currentYear + '|' + historyPlanFingerprint(state)` (D23).
  - It is driven by a step function like `claiming-card.js` `step`: `SLICE_MS` 30, a slice ends after a `'plan-next'` unless
    nothing has run yet, and the job is armed with `setTimeout` unless `guidanceHeld()`.
  - A changed `state` object or key drops the job and clears the progress line (Review Focus 3).
  - A collapsed or hidden card parks the job and re-arms it when shown, as `claiming-card.js` does (about line 162).
  - Stop drops the job (D8).
  - While a job runs, the Search button and the radios are disabled.
- On completion:
  - Hide Stop, show "Finishing…" in the progress line, and compute the Monte Carlo row in its own timer slice (it takes about
    as long as today's `searchPlan` rates and cannot be stopped), with `monteCarloSummaryWith(storeRunContext(winnerInputs, { plan: runPlan, planMode: 'apply' }),
    mcPathCount, monteCarloSeed(currentYear, mcPathCount, state))`. The "Now" column uses the copy with `nowPlan`.
  - Store `lastPlanSearch = { ...result, objective: ranking, searchedFor: historyKey(), rates }`. `renderSearchStaleness`
    compares a history result with `historyKey()`, and an end-value result with `searchKey()` as today.
  - Draw the result.
- Apply for a history result: refused (as today) when `searchedFor` is stale (against `historyKey()`), under a scenario, or
  during a move preview; and refused with D25's note when the state is not in its saved form.
  - Only with `result.plan` (an `'auto'` winner stores null and builds nothing): before the edit, build `candidate = { v: 1, plan: copy, objective: ranking, mult, madeFor: '', taxYear: currentYear,
    summary: { gain, success: { hist: [winner survived/n, now survived/n], mc: [winner rate, now rate] } } }` and check it with
    `isValidStoredPlan`; return false on failure. Never return early inside `fn`: that would leave an empty "Applied plan"
    entry in the undo history.
  - Then one `applyEdit('Applied plan', fn, { toast: true })`. Inside `fn`: set each changed field on `s`; then, with
    `result.plan`, `candidate.madeFor = historyPlanFingerprint(s)` (last, after the fields: D2) and `s.storedPlan = candidate`;
    without `result.plan`, `s.storedPlan = null`.

  Then `syncControls()`, plus whatever `rothConvEnabled`'s `sync: 'contrib'` needs (the builder checks which sync function the
  field's change listener calls, and calls the same), then `render()` and `saveInputs()`.
- `renderSearchStaleness` and `offerOf` handle history results. The offer is any `winner !== 'current'` with `changed.length > 0
  || plan !== null || (winner === 'auto' && state.storedPlan)`.

- [ ] **Step 1: Write the UI script** `test_plan_optimizer_history.js`. It exits 1 on any failure, and its pages are held (do not
  add it to `HOLD_OFF`). Use a fast household: a single person with modest balances. A history run's work is about
  (98 - Y) x Y projection-years for Y projection years, which peaks at Y = 49, so changing the life expectancy does not save
  much; the saving is in shorter plannings. Set `{ budget: 4, reRank: false }` through `__test_setHistorySearchOpts` and the
  hook's third argument, plus `fields` where a section needs a particular setting; no full-default run (that is Task 6's).
  Print the script's wall time; it must stay under 60 s.
  - **Results without a long search (Fable C2).** A real stored history plan needs a re-rank win, which these budgets never
    reach. So the sections that need one (6, 7, 10, 11, 12) build it:
    - take a history result from a budget-2 run, so `searchedFor`, `stats` and `settings` are real;
    - replace its `plan` with an end-value search's plan, `winner: 'trial'`, `changed: []`;
    - apply it through `__test_applyStoredPlan(result)`, which takes history results too.
    A settings change (section 6) uses Task 5's material household with `fields: ['rothConvEnabled']`, a real `'auto'` win.
  Sections:
  1. radios: three, end value checked, labels as above; the end-value Search still works (`winner` set, old table shown).
  2. history search through the hook: the progress line hides at the end; the history table has 5 rows and 3 columns;
     "Histories that last" "Now" equals the historical view's rate for the current plan (`__test_` hook of the history view, or
     `runHistoricalCycles` through an existing hook).
  3. click path: check `planGoalHistWorst`, click Search, see the progress line, `__test_flushHistorySearch()`, see the result.
  4. Stop: start, click Stop, then "Search stopped.", no result, and the Search button enabled again.
  5. edit-during-search: start, `__test_editState` a field, flush, then no result drawn and the job dropped.
  6. apply-undo, twice:
     - the material household's `'auto'` win: Apply turns conversions off, the sidebar control shows it, and `storedPlan` is
       null;
     - the built `'trial'` result: Apply stores the plan, and the status line is "Applied for: …".
     Each time, Undo reverts everything in one step and Redo restores it.
  7. stale-and-back: after Apply with a stored plan, change `bondYears` and see the stale line and the automatic plan in use
     (`__test_` cliff report `stored.reason === 'stale'`); change it back and see "Applied for: …" again. Reload (the saved
     inputs) and it is still in use.
  8. scenario: with a market scenario on, the history radios are disabled and the note shows. With section 6's stored plan,
     the status line is D14's (D24's test); after Revert, "Applied for: …" again.
  8b. not in saved form (D25): type 60.4 in `bondTradPct`'s box through `__test_editState`, run a history search, and see
     Apply refused with D25's note.
  9. 390 px: `scrollWidth > clientWidth` is false with a history result drawn.
  10. raw-state fingerprint (review C1): add an income stream through the UI's add button, type a value in one of its boxes
      and in a sidebar number box (fire `change`), run a history search that stores a plan, and Apply. The cliff report's
      `stored.reason` is `'kept'` at once, and again after a reload of the saved inputs.
  11. end value with a history plan applied: with section 6's stored history plan in use, run the end-value Search. When the
      result is `winner: 'base'`, the summary is D18's line and Apply is hidden.
  12. claiming card with a history plan applied: its footer line is D17's.
- [ ] **Step 2:** `npm run build`, then `node test_plan_optimizer_history.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the markup, the card and the hooks. Update `test_plan_optimizer.js` only where the intro text or the
  radios change what it pins.
- [ ] **Step 4:** `npm run build`, then `node test_plan_optimizer_history.js test_plan_optimizer.js test_claiming_card.js`.
  Expected: PASS. Then `node tests/snapshot_ui.js`: expect only `domHash` / `textHash` / `textLength` movers in `ui_us.json`
  (list them). **Ask the controller for the owner's OK** before `npm run snapshot:update`.
- [ ] **Step 5: Commit** "Plan optimizer card: the two history goals (search, progress, Stop, Apply with settings)".

### Task 8: Docs, badge, module map

- [ ] `src/us/index.html` badge `V235`.
- [ ] README: the Plan optimizer bullet gains the two history goals, the settings they try and the one-step Apply.
- [ ] `docs/architecture/cliff-plan.md`:
  - "The stored plan and Optimize" gains: the history objectives, their freshness guard (D1, D4), `optimizePlanSteps`, the
    history search, the hooks (D13), the fingerprints (D2), and what a history plan does to guidance moves and the claiming card (D17).
  - `module-system.md` only if a rule changed (none is planned).
- [ ] `docs/architecture/test-inventory.md`: the new Vitest suites and the root script.
- [ ] `docs/reference.md`: "Optimizer plan quality, Part 3: the history search (2026-12-xx; V235 US)" with Task 6's figures, the
  decisions D1-D15 in one paragraph each where they deviate from the spec, and the Part 2b answer.
- [ ] The spec's status line: "Part 3 built (V235)".
- [ ] `npm run analyze`, then commit "Docs, badge V235 and module map for the history search".

### Task 9: Full verification

- [ ] `npm test`: every step passes. Report the step count.
- [ ] `npm run build`, then `node tests/ui_scripts.js`: every root script passes. Report the count and the new script's time.
- [ ] `npx vitest run --sequence.shuffle`: passes.
- [ ] Final whole-branch review (opus), fix the findings, re-run what they touch.
- [ ] Do not push. Report the branch tip to the controller.
