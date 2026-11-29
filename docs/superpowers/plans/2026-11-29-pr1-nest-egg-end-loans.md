# PR 1: nest egg tile and end value with loans owed, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The "Nest egg for your retirement" tile shows a year of retirement spending × the multiple whatever the bond years,
and the US after-tax end value subtracts loans still owed in the plan's last year.

**Architecture:** `retirementExpense` stops reading the bond ladder's first tranche and reads `projectedExpense(retirementYear)`
in both `runProjection`s. The US result's non-enumerable `estate` gains `loans`, which `afterTaxEndValueUS` subtracts.

**Tech Stack:** plain ESM in `src/`, Vitest (`tests/unit/`), Playwright root scripts.

**Spec:** `docs/superpowers/specs/2026-11-29-feedback-batch-design.md`, pieces 1 and 6. Order: `2026-11-29-feedback-and-assets-index.md`.

## Global Constraints

- Branch from `main` (PR #131 merged 2026-11-29).
- Every plan with `bondYears >= 1` keeps `retirementExpense` to the cent; every US plan with no loan balance in its last year keeps
  its end value to the cent. Two intended snapshot moves, each named in its commit: Task 1 the `'R bondYears0'` scenarios' `rest`
  (US and Canada, `tests/snapshot_scenarios.js:70`, `:168`; `tests/snapshot.js:196` hashes non-row result fields and drops
  `undefined`), Task 2 any scenario with a loan alive in its last year.
- Vitest rules of CLAUDE.md: through `world()`, `toBe` only, a count in `afterAll` for a counted suite, expected values from a
  second run in the same process (never a literal copied from an engine run).
- Never commit the owner's scenario file or its figures (public repo).
- Badges: US V209 → V210, Canada V97 → V98 (or the next free numbers at the time). README: no feature change (bug fixes); the
  Batch notes / `docs/reference.md` rule of CLAUDE.md applies (this is outside the batch plan: one line in `docs/reference.md`).

## Review Focus

- `bondYears` 0 with `bridgeBondYears` > 0: `retirementExpense` is still the full year (the bridge never fed it).
- A plan that retires now (`retirementYear` 0): the tile reads year 0's projected expense, as `currentExpense` does.
- A historical or Monte Carlo run: `retirementExpense` is per run; the historical-parity helper compares it across paths
  (`tests/unit/helpers/historical-parity.js:102`) and must still pass.
- Survivor modeling: the last year's `loanBalance` is 0, so the end value is unchanged.
- A revolving loan (credit card) never paid off: its last-year balance is subtracted like an amortized one.
- Accepted consequence of Task 2 (plan review): every candidate shares one loan schedule, so a constant offset leaves strict
  comparisons alone, but four use a relative tolerance `max(1, 0.001 × |score|)` (`bracketCandidateBetter` `solver.js:179`,
  `bracketEvenBest` `:206`, the stored-plan verdict `:263`, Optimize's `better` `plan-search.js:44`): for a plan with loans alive
  in its last year the kept bracket, an Optimize win or a verdict can move. Intended; the commit says so.

---

### Task 1: `retirementExpense` from the projection, both planners

**Files:**
- Modify: `src/us/core/projection/run-projection.js:3252` (`projectedExpense` in scope from `:350`), `src/canada/core/projection/run-projection.js:427` (`projectedExpense` `:108`, `retirementYear` `:102`)
- Test: `tests/unit/us/retirement-expense.test.js` (new), `tests/unit/canada/retirement-expense.test.js` (new)

**Interfaces:**
- Produces: `result.retirementExpense` = `projectedExpense(retirementYear)` (the function `planBondLadder` is given), any `bondYears`.

- [ ] **Step 1: Write the failing tests** (one file per country, same three cases; counted with `makeCounter`, `NEW_COUNT` 3).
  Each builds a household with `retireAgeA` a few years out, runs `simulate` (`tests/unit/helpers/engine.js`) at `bondYears: 1`
  to get the reference `ref = sim.ladderTarget` (one whole tranche = that year's projected expense), then:
  - `bondYears: 0` → `retirementExpense` `toBe(ref)` (today `undefined`);
  - `bondYears: 0.5` → `toBe(ref)` (today `ref * 0.5`);
  - `bondYears: 3` → `toBe(ref)` (unchanged).
  Use `bondStart: 'build'` and no bridge. `makeProjectedExpense` (`src/shared/core/income/projected-expense.js:10`) reads only
  inputs, the inflation and the schedule (plan review), so bond years cannot move the reference. `simulateRaw` is enough (no
  re-plan needed).
- [ ] **Step 2: Run** `npx vitest run tests/unit/us/retirement-expense.test.js tests/unit/canada/retirement-expense.test.js`. Expected: the 0 and 0.5 cases fail.
- [ ] **Step 3: Implement.** In each result literal, `retirementExpense: projectedExpense(retirementYear)`.
- [ ] **Step 4: Run** the two files, then `npx vitest run --sequence.shuffle tests/unit/us/retirement-expense.test.js tests/unit/canada/retirement-expense.test.js`. Expected: PASS.
- [ ] **Step 5: Extend `test_spending_and_fi_widgets.js`:** set `bondYears` to 0 through its field, `__test_flushRender()`, check
  `#fireNumber` is not `$0` and `#fireNumberSub` does not start with `0%`, and, with a household set so it reaches the nest egg
  (large `taxable`, low `spending`), `#fiRetireAge` is not "Beyond plan horizon". `npm run build && node test_spending_and_fi_widgets.js`. Expected: PASS.
- [ ] **Step 6: Snapshots.** `npm test`; expect only the `'R bondYears0'` scenarios (and any with `bondYears` under 1) to move, in
  `rest` only. Then `npm run snapshot:update`.
- [ ] **Step 7: Commit** "Nest egg tile: retirement spending from the projection, not the first ladder tranche (bondYears 0 read $0)";
  the body names the moved snapshot scenarios.

### Task 2: the US end value subtracts loans still owed

**Files:**
- Modify: `src/us/core/projection/run-projection.js` (the `estate` `defineProperty`, ~3300-3315), `src/us/core/cliff-plan/solver.js:544-548`
- Modify: `tests/unit/us/objectives.test.js` (the `synth` estate gains `loans: 0`, and the "rows the UI shows" formula at `:127`
  gains `- e.loans`: no count change), `tests/end_value_us.js:57` (its reference formula gains `- e.loans`)
- Test: `tests/unit/us/end-value-loans.test.js` (new)

**Interfaces:**
- Produces: `sim.estate.loans` (number, the last row's `loanBalance`; 0 with no rows); `afterTaxEndValueUS(ctx, sim)` =
  previous value − `e.loans`.

- [ ] **Step 1: Write the failing tests** (counted, `NEW_COUNT` 4):
  - synthetic: the objectives test's `synth` estate with `loans: 300` gives `afterTaxEndValueUS` exactly 300 below the same with
    `loans: 0` (the written-out tolerance rule does not apply: integers, `toBe`);
  - engine: a short single plan (`singlePerson: true`, `ageA: 60`, `lifeExpectancyA: 80`) with one amortized loan that outlives it
    (`{ ...DYN.loans.fresh(), principal: 50000, balance: 50000, rate: 5, term: 30 }`; `term` clamps to 0-50,
    `lists.js:81`; `const { DYN } = await w.load('us/core/inputs/dyn.js')` as `tests/unit/shared/list-names.test.js:12`): `sim.estate.loans` `toBe(sim.rows.at(-1).loanBalance)` and is `> 0`;
  - engine: the same loan with `term: 5`: `sim.estate.loans` `toBe(0)` (a loan paid off before the end changes nothing);
  - survivor: the long loan with `survivorEnabled: true` and a death age inside the plan: `sim.estate.loans` `toBe(0)`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/us/end-value-loans.test.js`. Expected: FAIL (`loans` undefined).
- [ ] **Step 3: Implement.** `estate.loans: rows.length ? rows[rows.length - 1].loanBalance : 0` (appended last: the estate is
  non-enumerable, so no snapshot changes shape); `afterTaxEndValueUS` returns `... + T - endTaxUS(ctx, sim) - (e.loans || 0)` (a hand-built estate without `loans` reads 0, not NaN). Add
  `loans: 0` to `objectives.test.js`'s `synth` and to any other hand-built estate the grep `estate: {` under `tests/` finds.
- [ ] **Step 4: Run** `npm run test:unit:us`. Expected: PASS. Then `npm test`. Expected: PASS; if a snapshot or golden figure
  moves, confirm its fixture has a loan alive in its last year, then `npm run snapshot:update` and name the moved figures in the
  commit.
- [ ] **Step 5: Docs and badges.** The formula in `docs/architecture/cliff-plan.md:138` and `docs/architecture/us-accounts.md:152`
  (both say what `afterTaxEndValueUS` adds); `docs/architecture/test-inventory.md` entries for the three new test files; one entry
  in `docs/reference.md`; badges US V210, Canada V98.
- [ ] **Step 6: Commit** "US end value subtracts loans still owed in the last year (Canada's estate already did); badges V210/V98".
  The body says where the value shows (the Roth optimizer card `src/us/ui/results/roth-optimizer.js:69`, the plan card's objective
  breakdown, the claiming card's search), that the kept bracket, Optimize and the stored-plan verdict can move for plans with a
  loan alive in the last year, and names any moved snapshot scenarios.

### Task 3: final checks

- [ ] `npm test` and `node tests/ui_scripts.js test_spending_and_fi_widgets.js` pass.
- [ ] Load the owner's scenario file from `D:\Downloads` in the built US page (not committed): the tile shows a nest egg above $0.
- [ ] Open the PR against `main`, with the spec link.
