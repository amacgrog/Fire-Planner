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
2. An older plan without a setup record: `neededItems` is `[]`, so only the $0 test applies, and the sentence names the price or rent (Task 1).
3. No correct benefit entry sets the hint off: the largest amount at each start age, in either basis (Task 2).
4. `mortgageRate` is shown in the box as an assumption but stays an open key, so choosing Own still asks (Task 6).
5. Every reader of the example's figures (`test_landing.js`, unit suites, help, README) follows the new example (Task 3).

---

### Task 1: The housing goal

**Files:** `src/shared/core/analysis/goal-answers.js`, `src/shared/core/format/answer-text.js`, `src/shared/ui/results/guidance-answers.js`, both `sync-controls.js`, both `index.html`, `docs/help/pages/using/housing.md`, `docs/architecture/inputs-and-ui.md`. **Tests:** `tests/unit/shared/goal-answers.test.js`, `test_guidance_answers.js`.

**Interfaces:**
- `houseVariants(base)` → `{ variants: [{ key: 'rent' | 'buy' | 'payoff', patch }], missing: null | 'rent' | 'buy' }`.
  - own: `rent` when `answered({ tenure: 'rent' }) && base.rent > 0`, else `missing: 'rent'`; `payoff` as today.
  - rent: `{ key: 'buy', patch: { tenure: 'rentThenBuy', buyAge: Math.max(base.ageA, base.buyAge) } }` when answered and `homeValue > 0`, else `missing: 'buy'`.
  - rentThenBuy: `rent`, never missing.
  - `answered(patch)` is `neededItems({ ...base, ...patch }).length === 0`.
- `houseAnswerText(base, changes, missing = null)`: the sentences, then the missing one.

- [ ] Unit tests (both countries): a fresh plan answered as a renter gives `{ variants: [], missing: 'buy' }`; with the five Rent → Buy answers, the `buy` variant; with all but the property tax, `missing: 'buy'`; as an owner with a mortgage, `payoff` only and `missing: 'rent'`; with the rent answered, both; a record-free plan with `homeValue: 0` or `rent: 0` is missing; a buy age already past is lifted to the age now. An engine case: the `buy` variant's result is the same whatever `mortgage` holds.
- [ ] Text tests: every sentence of the spec, "at 40" and "now", the small-difference forms, payoff then missing.
- [ ] Implement. With no variant the unit runs no projection. Links: missing rent → `field:rent`, "Enter a rent →"; otherwise the present one, for a renter on `field:buyLaterBtn`.
- [ ] `#renterFieldsShared` shows for an owner while the `house` goal is chosen, with `#rentCompareNote` inside it. Both `syncControls` read `chosenGoals(state)`; a goal's chip runs `syncControls` as well, on `guidance-change`, so the box appears at once.
- [ ] UI test, both planners, blank start: the reported renter shows the missing sentence and no "$"; its link lands on a visible control; an owner with no rent follows "Enter a rent →" to a visible, empty box, types 2000, and the answer becomes "Renting at $2,000 a month …" while the verdict's room is unchanged.
- [ ] Commit.

### Task 2: Hints for mistyped figures

**Files:** create `src/us/core/inputs/benefit-limits.js`, `src/canada/core/inputs/benefit-limits.js` and `seam-benefitLimits.js` in both; modify both `year-tables.js`, `docs/help/figure-sources.js`, `docs/help/sources.json`, `src/shared/core/format/budget-text.js`, `src/shared/ui/inputs/match-note.js`, the pay and benefit help pages. **Tests:** create `tests/unit/shared/typed-hints.test.js`; `test_fresh_budget.js`.

**Interfaces:**
- Year tables: US `ssMost: 5181` / `5358`; Canada `cpp.retirement: 1507.65` / `1578.42`.
- `benefitLimits(s, p)` → `[{ key, name, most, when }]`, `most` in whole dollars rounded up, `when` such as "2027, starting at 70".
- `benefitText(monthly, limit)` and `payText(yearly, { spending, allPay })` → `{ text, warn }`, as `spendingText`'s. `spending` is null while unanswered.

- [ ] Unit tests: 32,000 in the US gives the spec's sentence; 5,358 gives `''` and 5,359 the first sentence and, since 447 is possible, the second; 100,000 gives the first sentence alone. For every start age in both bases the largest correct entry gives `''`. Quebec names the QPP and 72. OAS: 765.55, 842.11 and 765.55 × 1.36 × 1.1 give `''`, 9,186 the hint. Pay: 7,000 gives the month and the second sentence, amber only with spending above all pay; 15,000 gives the month alone; 0 gives `''`; a part-time partner beside a $100,000 pay is not amber.
- [ ] Implement; `renderMonthlyNotes` paints them in the sidebar and the setup. Nothing for an unanswered box, for Partner B in a one-person plan, or for the pay of somebody already retired.
- [ ] UI test, both planners: typing 32000 (Canada: CPP 18000) in the setup shows the amber line there and in the sidebar; 2,000 clears it; no overflow at 390 px.
- [ ] Commit.

### Task 3: The US example and the budget line

**Files:** `scripts/landing-example.json`, `scripts/lib/landing-example.js` (its pick list), `index.html`, `src/shared/core/analysis/yearly-budget.js`, `src/shared/core/format/budget-text.js`, `docs/help/pages/using/reading-results.md`. **Tests:** `test_landing.js`, `tests/unit/shared/yearly-budget.test.js`, and any suite that reads the example (`grep -rn landing-example tests test_*.js`).

- [ ] Add `k401ModeA/B: "pay"`, `k401PayPctA/B: 9`, `iraPctA/B: 0`.
- [ ] `yearlyBudget` returns `saving` (the row's contributions in today's dollars). `budgetText` uses the second ending when `saving >= -amount / 2`.
- [ ] Tests: the example shows no "more than your pay" line and no contributions line, and its contributions are 9% of pay; the page has the new sentence. `budgetText`: a gap of 10,000 with a saving of 5,000 names both, with 4,999 only the spending; a real row for each.
- [ ] Read the landing page at 390 and 1280 px. Compare its figures with the spec's 9% column.
- [ ] Commit.

### Task 4: "This plan assumes"

**Files:** `history-text.js`, `lower-returns.js`, `docs/help/pages/using/charts.md`, `searches.md`, `canada.md`. **Tests:** `history-text.test.js`, `test_lower_returns.js`, `test_plan_verdict.js`.

- [ ] Change the expected strings, see them fail, change the copy. Commit.

### Task 5: The penalty's years

**Files:** `contribution-draws.js`, `plan-verdict.js`. **Tests:** `contribution-draws.test.js`, `test_contribution_types.js`.

- [ ] `contributionDraws` → `{ from, to, penalty, penaltyFrom, penaltyTo }` (null without a penalty over a dollar). Move `contributionsText` to `src/shared/core/format/budget-text.js` so that Vitest can reach it.
- [ ] Tests: draws at 51 to 59 with penalties from 53 give 53 and 59; the told sentence reads "from age 53 to 59"; untold with equal ranges "in those years", with others "from age 53 to 59"; one year "at age 53"; a couple on B's scale. Commit.

### Task 6: The later home's mortgage rate

**Files:** `assumption-keys.js`, `setup-marks.js`. **Tests:** `tests/unit/shared/fresh-start-pr2.test.js` or the suite that covers `assumptionKeys`, `test_fresh_setup.js` or `test_fresh_first_visit.js`.

- [ ] `['mortgageRate', financed]` before `buyTerm`. `syncSetup` treats a key in `assumptionKeys(state)` as not open. Its note that no key there is a must-answer key is corrected.
- [ ] Tests, both planners: a fresh Rent → Buy plan lists "Mortgage interest rate: 5.5%", and the box shows 5.5; with cash it doesn't; the key is still open, and choosing Own with a mortgage asks for it with an empty box. Commit.

### Task 7: The Canadian trust links

**Files:** `src/canada/index.html`, `docs/help/pages/validation/trust.md`. **Tests:** `test_help.js`.

- [ ] Test: click each link from a cold open at 390 and 1280 px: the "The Canadian planner" heading is within the viewport, and "no tax professional has reviewed it" is visible below it. The US links still open the page's top. Commit.

### Task 8: Closing

- [ ] Badges, `README.md`, `docs/architecture/inputs-and-ui.md`, `test-inventory.md`, `npm run analyze`.
- [ ] `node tests/snapshot_ui.js`, read the differences, then update the UI baselines for the intended text only.
- [ ] `node tests/npm_test.js --group guards`, `npm run test:unit`, the UI scripts touched, a 390 px look at each new line.
- [ ] An Opus review of the final diff; fix; merge `main` if it moved; push; the full run on GitHub; the PR, unmerged.
