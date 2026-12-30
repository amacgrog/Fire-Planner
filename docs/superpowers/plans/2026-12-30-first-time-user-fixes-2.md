# First-Time User Fixes, Second Round: Implementation Plan

**Goal:** Remove seven places where the planner compares with, warns about or quotes something the person never entered, or takes a mistyped figure silently.

**Architecture:** Pure text and analysis helpers in `src/shared/core/`, painted by the modules that paint them today. Country maxima behind one new seam. No engine module changes.

**Spec:** `docs/superpowers/specs/2026-12-30-first-time-user-fixes-2-design.md`

## Global constraints

- One branch (`claude/first-user-fixes-261`), one PR. Badges: US V338, Canada V195 (#262 holds V194; take the next free number after merging `main`).
- Read `CLAUDE.md` and the area's topic file first. Exact comparisons in Vitest, expected values worked out by hand, no engine figure copied into a test. Each `NEW_COUNT` is raised by the checks added.
- `defaults`, the engines and `tests/golden.js` stay as they are. `tests/snapshots/us.json` and `canada.json` must not move; `ui_us.json` and `ui_canada.json` only in Task 8.
- Copy in quotes in the spec is exact. Implementers on Sonnet or Opus, reviewers on Opus.
- Tests are written and seen to fail before the change they cover.

## Review focus

1. The renter comparison really buys the home: an entered `mortgage` left over from an earlier "Own" must not count (Task 1).
2. An older plan without a setup record: `neededItems` is `[]`, so $0 and the old example's values are what counts as missing (Task 1). The answer's memo follows the record.
3. No correct benefit entry sets the hint off, a young saver's projected amount included (Task 2).
4. `mortgageRate` is shown in the box as an assumption but stays an open key, so choosing Own still asks (Task 6).
5. Every reader of the example's figures (`test_landing.js`, unit suites, help, README) follows the new example (Task 3).

---

### Task 1: The housing goal

**Files:** `src/shared/core/analysis/goal-answers.js`, `src/shared/core/format/answer-text.js`, `src/shared/ui/results/guidance-answers.js`, `src/shared/ui/results/example-note.js`, both `sync-controls.js`, both `index.html`, `docs/help/pages/using/housing.md`, `docs/architecture/inputs-and-ui.md`. Create `src/shared/ui/inputs/rent-box.js`. **Tests:** `tests/unit/shared/goal-answers.test.js`, `test_guidance_answers.js`, `test_fresh_budget.js`.

**Interfaces:**
- `houseVariants(base)` → `{ variants: [{ key: 'rent' | 'buy' | 'payoff', patch }], missing: null | 'rent' | 'buy' }`. `known(keys, patch)`: no needed item with the patch, no 0 for the first key, and without a record no `isExampleValue`.
  - own: `{ key: 'rent', patch: { tenure: 'rent', taxable, basisRatio } }`: proceeds `max(0, homeValue - mortgage)` added to `taxable`, the basis share re-weighted so that they carry no gain.
  - rent: `{ key: 'buy', patch: { tenure: 'rentThenBuy', buyAge: max(ageA, buyAge) } }`.
  - rentThenBuy: `{ key: 'rent', patch: { tenure: 'rent' } }`, never missing. own with a mortgage: `payoff`, as today.
- `houseAnswerText(base, changes, missing = null)`: the sentences, then the missing one.
- `syncRentBox()` (`rent-box.js`): the container's `hidden`, its label and its hint, from the tenure and `chosenGoals(state)`. Both `syncControls` and `guidance-change` call it. `guidance-change` never runs `syncControls`: that would rewrite a box being typed in.

- [ ] Unit tests (both countries): a fresh plan answered as a renter is `missing: 'buy'`; with the five answers, the `buy` variant; without the property tax, missing; as an owner with a mortgage, `payoff` and `missing: 'rent'`; an old plan at `defaults` is missing on either side, until its value changes or is confirmed; a buy age already past is lifted. Engine cases: `buy` is the same whatever `mortgage` holds; after `rent`, the first row's opening money is the old savings plus the home less the loan, with no gain taxed on it.
- [ ] Text tests: every sentence of the spec, "now", "in cash", the small-difference forms, payoff then missing.
- [ ] Implement. The house answer is kept with the JSON of its `houseVariants`, and counts as measured only while that matches; `impactKey` stays as it is. With no variant the unit runs no projection.
- [ ] UI tests, both planners, blank start: the reported renter shows the missing sentence and no "$"; its link lands on a visible control; "None" for the last open cost changes the answer; an owner follows "Enter a rent →" to a visible, empty box, types 2000, and gets "renting at $2,000 a month" with the verdict's room unchanged; a half-typed value survives a goal's click and the end of the measuring job; the example line of an old plan doesn't name the rent. `test_guidance_answers.js` starts on `defaults`: give it a real rent.
- [ ] Commit.

### Task 2: Hints for mistyped figures

**Files:** create `src/us/core/inputs/benefit-limits.js`, `src/canada/core/inputs/benefit-limits.js` and `seam-benefitLimits.js` in both; modify `src/shared/core/format/budget-text.js`, `src/shared/ui/inputs/match-note.js`, a help page. **Tests:** create `tests/unit/shared/typed-hints.test.js`; `test_fresh_budget.js`.

**Interfaces:**
- `benefitLimits(s)` → `[{ key, most, lead }]`: `key` without the partner, `most` in whole dollars rounded up, `lead` the first sentence. No new table key.
- `benefitText(monthly, limit)` and `payText(yearly)` → `{ text, warn }`, as `spendingText`'s.

- [ ] Unit tests, amounts worked out by hand from the tables: US 2027 $5,647, 2026 $5,419; CPP `yampe / 36 × 1.42`; QPP `× 1.588`; OAS. The published maxima at every start age give `''`, and so does each line itself; a dollar more gives the hint. 32,000 gives both sentences, 100,000 the first alone. Pay: 7,000 gives both sentences and 15,000 the month alone; 12,000 beside $40,000 of spending is never amber; 0 gives `''`.
- [ ] Implement; `renderMonthlyNotes` paints them in the sidebar and the setup. Nothing for an unanswered box, for Partner B in a one-person plan, or for the pay of somebody already retired.
- [ ] UI test, both planners: typing 32000 (Canada: CPP 18000) in the setup shows the amber line there and in the sidebar; 2,000 clears it; no overflow at 390 px.
- [ ] Commit.

### Task 3: The US example and the budget line

**Files:** `scripts/landing-example.json`, `scripts/lib/landing-example.js` (its pick list), `index.html`, `src/shared/core/analysis/yearly-budget.js`, `src/shared/core/format/budget-text.js`, `docs/help/pages/using/reading-results.md`. **Tests:** `test_landing.js`, `tests/unit/shared/yearly-budget.test.js`, and any suite that reads the example (`grep -rn landing-example tests test_*.js`).

- [ ] Add `k401ModeA/B: "pay"`, `k401PayPctA/B: 9`, `iraPctA/B: 0`.
- [ ] `yearlyBudget` returns `saving`: the cash-flow part `contributions` it already subtracts (a US HSA is in it), in today's dollars. `budgetText` uses the second ending when `saving >= -amount / 2`.
- [ ] Tests: the example shows no "more than your pay" line and no contributions line, and its contributions are 9% of pay; the page has the new sentence. `budgetText`: a gap of 10,000 with a saving of 5,000 names both, with 4,999 only the spending; a real row for each.
- [ ] Read the landing page at 390 and 1280 px. Its figures are those of the year it is built in.
- [ ] Commit.

### Task 4: "This plan assumes"

**Files:** `history-text.js`, `lower-returns.js`, `docs/help/pages/using/charts.md`, `searches.md`, `canada.md`, `README.md`. **Tests:** `history-text.test.js`, `test_lower_returns.js`, `test_plan_verdict.js`.

- [ ] Change the expected strings, see them fail, change the copy. Commit.

### Task 5: The penalty's years

**Files:** `contribution-draws.js`, `plan-verdict.js`. **Tests:** `contribution-draws.test.js`, `test_contribution_types.js`.

- [ ] `contributionDraws` → `{ from, to, penalty, penaltyFrom, penaltyTo }` (null without a penalty over a dollar). Move `contributionsText` to `src/shared/core/format/budget-text.js` so that Vitest can reach it.
- [ ] Tests: draws at 51 to 59 with penalties from 53 give 53 and 59; the told sentence reads "from age 53 to 59"; untold with equal ranges "in those years", with others "from age 53 to 59"; one year "at age 53"; a couple on B's scale. Commit.

### Task 6: The later home's mortgage rate

**Files:** `assumption-keys.js`, `setup-marks.js`. **Tests:** `tests/unit/shared/fresh-start-pr2.test.js` (its "names no item the person was asked for" allows exactly this key), `test_fresh_setup.js` or `test_fresh_first_visit.js`.

- [ ] `['mortgageRate', …]` before `buyTerm`, for a financed purchase while the key is open. `syncSetup` treats a key in `assumptionKeys(state)` as not open. Its note that no key there is a must-answer key is corrected.
- [ ] Tests, both planners: a fresh Rent → Buy plan lists "Mortgage interest rate: 5.5%", and the box shows 5.5; with cash it doesn't; the key is still open, and choosing Own with a mortgage asks for it with an empty box. Commit.

### Task 7: The Canadian trust links

**Files:** `src/canada/index.html`, `docs/help/pages/validation/trust.md`. **Tests:** `test_help.js`.

- [ ] Test: click each link from a cold open at 390 and 1280 px: the "The Canadian planner" heading is within the viewport, and "no tax professional has reviewed it" is visible below it. The US links still open the page's top. (`test_help.js` checks only the article today.) Commit.

### Task 8: Closing

- [ ] Badges, `README.md`, `docs/architecture/inputs-and-ui.md`, `test-inventory.md`, `npm run analyze`.
- [ ] `node tests/snapshot_ui.js`, read the differences, then update the UI baselines for the intended text only.
- [ ] `node tests/npm_test.js --group guards`, `npm run test:unit`, the UI scripts touched, a 390 px look at each new line.
- [ ] An Opus review of the final diff; fix; merge `main` if it moved; push; the full run on GitHub; the PR, unmerged.
