# Moving States (PR 1, US) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: reviewed 2026-12-30 (an independent review that built Tasks 1 to 4 in a copy) and approved by the owner. Corrections from the review, which replace what the tasks below say:

- **Task 1:** `whole-ages.test.js` waits for Task 5 (it reads the list's spec). `tests/legacy_state.js`'s baseline is updated with this task, after checking that `stateMoves` is the only difference.
- **Task 2:** the $3,070 case needs renting, no interest and no payroll premium; "cliff plan off" is `cliffGuardEnabled: false`; the guard also catches a destructured `stateTax`.
- **Task 3:** the basis case is 250 / 0.83, because the draw that pays the extra tax is itself taxed. The automatic plan moves conversions too, not only Optimize; the test covers both, with the conversion window running past the move.
- **Task 5:** state labels come from one table equal to the selector's own labels ("New York (state only)"); the group summary shows the state only with an active move; an emptied age box must not become age 0.
- **Task 6:** the help says the conversion window must run past the move's age.

**Goal:** A US plan can change its state of residence at chosen ages, and state tax, the Medicaid line and the poverty line follow.

**Architecture:** One pure function, `stateCodeAt(inputs, yearIndex)`, replaces every direct `inputs.stateTax` read in `src/us/core` outside the inputs. `stateIncomeTax` gets a separate year for the state's code, because `lambdaEstimate` prices a future year at today's indexing. The list is an ordinary DYN list.

**Tech stack:** plain ES modules, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-30-moving-state-and-home-design.md`, section 2.

## Rules that hold for every task

- An empty list, or only rows without a state, changes nothing to the last bit: `tests/golden.js` and `tests/snapshot_ui.js` figures stay as they are (the page text changes in Task 5).
- `taxFor` and `stateIncomeTax` are the hottest functions in the planner. `stateCodeAt` allocates nothing, and with no moves it is one property read and one length test.
- No new key on the run context, on `ctx.inputs` or on a profile (one context shape; `LAMBDA_PROFILE` already has `rateYear`).
- Tests go through `world()`; exact comparisons; expected values are worked out by hand or are two runs in one process.

---

### Task 1: The state of a year

**Files:** create `src/us/core/tax/resident-state.js`; modify `src/us/core/inputs/defaults.js` (`stateMoves: []`, beside `medicalChanges`), `src/us/core/inputs/list-rules.js` (`normalizeStateMoves`), `src/us/ui/inputs/normalize-state.js` (call it after `normalizeMedicalChanges`); test `tests/unit/us/state-moves.test.js`.

**Interfaces produced:** `stateCodeAt(inputs, yearIndex) -> code`; `activeStateMoves(inputs) -> [{ state, age }]` (rows with a state, by age, the later of two at one age only); `normalizeStateMoves(s, raw)`.

- [ ] **Step 1: Failing tests.** With `stateTax: 'ma'`, `ageA: 50`:
  - no `stateMoves` key, `[]`, and `[{ state: '', age: 60 }]` give `'ma'` in years 0 and 40;
  - `[{ state: 'fl', age: 60 }]`: year 9 `'ma'`, year 10 `'fl'`, year 40 `'fl'`;
  - out of order, `[{ state: 'ca', age: 70 }, { state: 'fl', age: 60 }]`: years 10, 19, 20 give `'fl'`, `'fl'`, `'ca'`;
  - two at one age: the lower row's; an age at or below 50: from year 0; an `undefined` year: `'ma'`.
  - `normalizeStateMoves`: `'zz'`, `5`, `'constructor'` and a missing state become `''`; an age of `'62.4'` becomes 62, blank becomes 65, 500 becomes 120; non-objects are dropped; 11 rows become 10; extra keys are dropped; a save without the key loads `[]`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/us/state-moves.test.js`. Expected: fails, no such module.
- [ ] **Step 3: Implement.**

```js
// The state a plan's household lives in, year by year: the resident state, then each move

  // The state in force in projection year `yearIndex`: the move with the highest age at or under Partner A's age then (of two at one
  // age the later row), else the resident state. A row without a state is not a move yet. Hot path: taxFor calls it, so nothing is
  // allocated and a plan without moves pays one read and one test.
  export function stateCodeAt(inputs, yearIndex) {
    const moves = inputs.stateMoves;
    if (moves === undefined || moves.length === 0) return inputs.stateTax;
    const age = inputs.ageA + yearIndex;
    let code = inputs.stateTax,
      from = -Infinity;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      if (m.state !== '' && m.age <= age && m.age >= from) {
        code = m.state;
        from = m.age;
      }
    }
    return code;
  }
  // The moves that count, by age; of two at one age only the later row.
  export function activeStateMoves(inputs) {
    const byAge = new Map();
    for (const m of inputs.stateMoves ?? []) if (m.state !== '') byAge.set(m.age, m);
    return [...byAge.values()].sort((a, b) => a.age - b.age);
  }
```

  `normalizeStateMoves` copies `normalizeMedicalChanges`'s reader; the state is kept only when it is a string and `Object.hasOwn(STATE_RULES, x.state)`; the age is `wholeAge(num(x.age, 65, 120))`.
- [ ] **Step 4: Run.** Expected: pass. Add `stateMoves` to the list in `tests/unit/shared/whole-ages.test.js`. `npm run analyze`. **Commit.**

### Task 2: Tax and health read the year's state

**Files:** modify `src/us/core/tax/state-tax.js` (`stateRuleForYear`, `stateIncomeTax`), `src/us/core/tax/federal-tax.js:257` and its four `stateIncomeTax` calls (368, 464, 636, 637), `src/us/core/healthcare/aca.js` (72, 84, 107), `src/us/core/cliff-plan/solver.js:394`; create the guard `tests/state_reads.js` (plain Node, group `guards` in `tests/npm_test.js`).

**Interfaces:** `stateIncomeTax(ctx, sources, filing, yearIndex, codeYear = yearIndex)`: the row comes from `stateCodeAt(ctx.inputs, codeYear)`; its scheduled variant and its indexing stay on `yearIndex`.

- [ ] **Step 1: Failing tests,** one single person, inflation 0, tax year 2026:
  - Wages $100,000, no contributions, `'pa'` then Florida at `ageA + 5`: `rows[4].tax - rows[5].tax` is $3,070 (3.07% of $100,000; the federal side takes the standard deduction in both). Written with a tolerance of $0.01 as `Math.abs(a - b) <= 0.01`.
  - A move at `ageA` to `'fl'` gives rows strictly equal to a plan with `stateTax: 'fl'`. A move past the plan's end gives rows strictly equal to no move.
  - With `rothConvEnabled` and the cliff plan off, every row before the move is strictly equal to the plan without it.
  - Move from no income tax to a row with `needsPerPerson` (Florida to Delaware, a couple with one pension each): the years after equal the Delaware plan's `taxFor` on the same profile, and a call for a Florida year between two Delaware years changes neither (stale scratch fields).
  - `acaCoverageKind` at 1.2 times the poverty line: Massachusetts to Texas gives 3 before and 1 after, with Medicaid enrollment on and an age and tax year where the work rule doesn't apply (2026).
  - `fplForHousehold`, one person, no indexing: $15,650 before a move to Alaska, $19,550 after.
  - `magiThresholds` lists a Medicaid line only in the Massachusetts years.
- [ ] **Step 2: Run.** Expected: all but the two "strictly equal to no move" cases fail.
- [ ] **Step 3: Implement.** In `taxFor`:

```js
      // The state of the year priced: a future sample (lambdaEstimate's rateYear) is taxed by the state lived in then, at this year's indexing.
      codeYear = profile.rateYear !== undefined ? profile.rateYear : profile.year,
      stateRule = stateRuleFor(stateCodeAt(ctx.inputs, codeYear)),
```

  and `codeYear` as the fifth argument of the four calls. `aca.js` and `solver.js` read `stateCodeAt(inputs, yearIndex)`, once per function.
  Look at every other user of `profile.rateYear`: it must be set by `lambdaEstimate` only.
- [ ] **Step 4: The guard.** `tests/state_reads.js` fails on `.stateTax` anywhere in `src/us/core` outside `tax/resident-state.js` and `inputs/`. See it fail on the old `aca.js` line, then pass.
- [ ] **Step 5: Run** the new file, `tests/unit/us/state-*.test.js`, `tax-caches.test.js`, `node tests/golden.js`, `node tests/engine_purity.js`. Then `tests/bench_runs_interleaved.js --warm-analysis` against `main`: no change beyond the noise of `main` against itself. **Commit.**

### Task 3: The value of waiting, and the state basis

**Files:** modify `src/us/core/projection/run-projection.js` (the `stateBasis` block, near 1017); test in `state-moves.test.js`.

- [ ] **Step 1: Failing or proving tests.**
  - `lambdaEstimate` for a California plan with a move to Florida before its first sample equals the same call on a Florida plan, strictly (same arguments); and is lower than California's.
  - The basis: one person of 60, returns, inflation and yields 0, $5,000 into a traditional IRA at 60, then retired; spending met from cash at 61, and from the IRA from 62 on. Massachusetts throughout against Massachusetts, Florida at 61, Massachusetts at 62: at 62 the second pays $250 more (5% of the $5,000 no longer credited), within a cent. If the household's Massachusetts exemption or no-tax status hides it, raise the draw, not the tolerance.
- [ ] **Step 2: Implement,** directly above `const stateYearRule`:

```js
      // A new state gives no credit for contributions another state taxed (spec section 2). Before the passes: no snapshot entry.
      if (year > 0 && stateCodeAt(inputs, year) !== stateCodeAt(inputs, year - 1)) stateBasis[0] = stateBasis[1] = 0;
```

- [ ] **Step 3: Measure what Optimize does.** An invented California couple retired at 58 with $2,000,000 in traditional accounts and a move to Nevada at 63: with the plan Optimize makes, the conversions of ages 58 to 62 are a smaller share of the
  total than in the same plan without the move. Assert the direction, not a figure. If it doesn't hold, stop and report before writing the help sentence about Optimize.
- [ ] **Step 4: Run** `npm run test:unit:us` and `npx vitest run --sequence.shuffle tests/unit/us/state-moves.test.js`. **Commit.**

### Task 4: Fingerprint and seed

**Files:** modify `src/us/core/cliff-plan/plan-fingerprint.js`, `src/shared/core/projection/simulate.js` (`monteCarloSeed`); tests in `plan-fingerprint.test.js` and `state-moves.test.js`.

- [ ] **Step 1: Failing tests.** For the fingerprint, the history fingerprint and the seed: the same with no key, `[]`, and one row without a state; different with an active row; the same after a row without a state is added to an active one. A stored plan made before the key existed stays fresh.
- [ ] **Step 2: Implement.** Take `stateMoves` out of the rest in both. Where there is a row with a state, append `stateMoves` with only those rows, last. `simulate.js` is shared, so it filters inline (`row.state !== ''`) and does not import from `src/us`. Check that the `simulate` result cache keys on `stateMoves` (it must see an edit of a row).
- [ ] **Step 3: Run, commit.**

### Task 5: The page

**Files:** `src/us/core/inputs/dyn.js` (the `stateMoves` spec), `src/shared/core/inputs/list-titles.js` (`Move 1`), `src/us/index.html` (`<div id="stateMoveFields"></div>` under the selector's field, the selector's hint, "Not modeled", the badge), `src/us/ui/inputs/sync-controls.js` (`renderDynList('stateMoves')`), `render-group-summaries.js`, `state-tax-treatment-note.js`, `src/us/ui/results/render.js:320-323`, `src/us/ui/plans/print-report.js`, `csv-columns.js`; a new root script `test_state_moves.js`; `tests/legacy_state.js`.

- [ ] **Step 1: Write `test_state_moves.js`** (it must fail first): add a row; the note asks for a state; no figure on the page changes; choose Florida and age 62; `fireProjectionRows` tax changes only from that age; the group reads "Massachusetts, then Florida at 62"; the note names both states;
  undo and redo; remove; save, reload; the CSV has a "State" column only with a move; the report lists the move; at 390 x 844 the page is no wider than the screen; a one-person plan reads "From age".
- [ ] **Step 2: The spec.** `fresh: () => ({ state: '', age: Math.max(65, state.ageA + 1) })`. Fields: a select, options from `STATE_RULES` by name with " — no income tax" where `tax.kind === 'none'` and a first "Choose a state"; a test holds them equal to the `#stateTax` markup's options. A number field `age` (`int: true`, 18 to 120).
  A note field with, in this order: no state ("Choose a state: until then this move isn't in the plan."); an age at or below today's; a later row at the same age; else "Taxed as a resident of Florida from the whole year you turn 62." Tip: what follows the state and what doesn't (spec section 2), under 60 words.
- [ ] **Step 3: The rest.** Names come from `STATE_RULES[code].name`. The CSV column reads `stateCodeAt(state, r.year)`; the row object gets no new key. The federal rate text joins the group's summary with " · " as today.
- [ ] **Step 4: Run** `npm run build`, the new script, `test_dynamic_lists.js`, `test_undo_history.js`, `node tests/legacy_state.js`. Then `node tests/snapshot_ui.js`; look at each difference (text only), update the baselines and say so in the commit. **Commit.**

### Task 6: Help, docs, badge

- [ ] `docs/help/pages/using/household.md`: replace "Moving to another state partway through the plan isn't possible..." with how to add a move, that the whole move year is taxed in the new state, that premiums, living costs and home costs stay as entered, and to press Optimize if converting after the move could pay. The "common mistake" about choosing today's state now points to a move.
- [ ] `docs/help/pages/validation/state-tax.md`, `formulas-section/f-state-tax.md`; `questions.json` ("What if we move to another state?"); a search for "relocate" and "move to Florida" in `tests/help_page.js`.
- [ ] `README.md`, `docs/architecture/us-state-tax.md` (the function, `codeYear`, the basis), `lists.md`, `us-health.md`, `magi-iteration.md` only if the basis line needs it, `test-inventory.md`; `docs/roadmap.md` and `docs/next-batches-plan.md` (E4's status and notes); `CLAUDE.md`, one line: a state's rule is read for its year through `stateCodeAt`.
- [ ] US badge up by one from `main`'s at the time. Canada's stays: nothing it shows changes.
- [ ] `npm run analyze`, `npm run build`, `node tests/npm_test.js --group guards`, `node tests/help_content.js`. **Commit.**

### Task 7: Review and the full run

- [ ] Fetch `main` and merge it in. Push, `gh workflow run test.yml --ref <branch>`, read the result.
- [ ] Independent review of the code; fix; run again on the final commit.
- [ ] Ask the owner before opening the pull request, and again before merging.

## Not in this plan

Part-year state returns, a credit for tax paid to another state, a province move, anything about the home (PR 2), and Washington's tax on a property under Other assets (spec section 6).
