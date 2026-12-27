# First-Time User Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop history runs buying the bond reserve in working years, make the results sentences agree with each other, and be open about who wrote and checked the planner.

**Architecture:** One gate in each engine's year loop (PR 1). New pure text helpers in `src/shared/core/format/`, painted by the existing verdict and chart modules (PR 2). Markup, copy and `landing-example.json` (PR 3).

**Tech Stack:** plain ES modules, esbuild, Vitest 5, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-27-first-time-user-fixes-design.md`

## Global Constraints

- Three PRs in this order, each from an up-to-date `main`, all merged before fresh start's PR 1.
- Do not start Task 1 before owner decision 1, or Task 7 before decisions 2 and 3.
- PR 1 and PR 2 bump both badges (US from V312, Canada from V166; take the next free number at the merge). PR 3 bumps both too: it changes the planners' callouts.
- Read `CLAUDE.md` and the topic file of the area first. Exact comparisons only in Vitest. No engine figure is copied into a test as a literal; survival counts are the exception, and are checked on Node 22 and 24.
- Never change `defaults`. Copy in quotes in the spec is exact.
- `npm run snapshot:update` only in Tasks 2 and 6, with the reason in the commit message.
- Implementers run on Sonnet or Opus, reviewers on Opus.

## Review Focus

1. A couple, one retired and one working, drawing on savings in an up year: no refill until both have retired (Task 1).
2. A fractional retirement age (60.5): the half-worked year still counts as working, and the refill starts the year after (Task 1).
3. A plan already retired, "Build" and "Held": bit-identical rows (Task 1).
4. A retired partner drawing while the other contributes: W6 stays silent (Task 4).
5. Partner ages on different scales: W3 and W6 name the age the verdict uses (Tasks 3 and 4).

---

## PR 1: no early bonds

### Task 1: The gate in both engines

**Files:**
- Modify: `src/us/core/projection/run-projection.js:2114`, `src/canada/core/projection/run-projection.js:663`
- Modify: `src/shared/core/projection/run-context.js` (`NO_TEST` gains `workingYearBonds: false`), `src/us/core/test-hooks.js` and `src/us/core/cliff-plan/planning.js:38` (carry it, as `retireNowBuild` is carried)
- Modify: `tests/unit/us/conversion-start-search.test.js:214`, `tests/unit/helpers/bond-refill.js` (the `earner` case), `tests/unit/us/bond-buy-start.test.js` (section 4), `tests/unit/us/bond-trigger.test.js` ("the surplus", "the trim")
- Create: `tests/unit/us/bond-working-years.test.js`, `tests/unit/canada/bond-working-years.test.js`

**Interfaces:**
- Consumes: `retiredFrom`, `maintainFrom`, `buyNow` (both already in scope); the engine helper the bond-refill suites use.
- Produces: `const nowGap = (buyNow && year < maintainFrom) || (year < retiredFrom && ctx.test.workingYearBonds !== true);` in both engines. The test-only switch brings the old rule back, so a suite can compare both rules in one process. Every reader of `nowGap` stays as it is.

- [ ] **Step 1: Write the failing tests.** US household `EARLY`: single, 34, retire 60, TX, pay 62,000, spending 28,000, rent 1,300 a month, trad401kA 40,000, rothIraA 15,000, taxable 10,000, cash 10,000, healthcare 9,000, medicareYearly 5,000, ssMonthlyA 2,000 from 67, iraPctA 0, catchupPctA 0, every other key at its default. Canada `EARLY_CA`: single, 34, retire 60, ON, pay 62,000, spending 26,000, rent 1,300, rrspA 40,000, tfsaA 15,000, taxable 10,000, cash 10,000, healthcare 1,000, cppMonthlyA 1,000.
  - `no starting year holds a reserve before the window`: for k401PctA 0, 25, 40, 50, 100 (Canada: rrspPctA 15, 50, 100), every cycle, every row with `age < retireAge - bondYears`: `expect(row.bonds).toBe(0)`.
  - `saving more never drops history off a cliff`: survivors at 40, 50 and 100 are each at least those at 25.
  - `couple`, US: A 58 retiring at 58, B 50 retiring at 62, trad401kA 900,000, spending 80,000; Canada the same with rrspA: `row.bonds` is 0 in every row with `year < 8` (four years before both have retired). Do not assert on `toBondReserve`: a refill never writes it.
  - `fractional`: retireAgeA 60.5: `row.bonds` is 0 below age 56; with the switch off, some cycle has more bonds at 61 than at 60.
  - `retired already`: ages 67 and retire 66, under `bondStart` 'build' and under 'held': all cycles equal, by `toStrictEqual`, those of the run with `test: { workingYearBonds: true }`.
  - `held and still working`: `EARLY` with 'held', k401PctA 0: survivors are at least those with the switch on, and the two runs differ.
- [ ] **Step 2: Run them.** `npx vitest run tests/unit/us/bond-working-years.test.js tests/unit/canada/bond-working-years.test.js` — expected: the first three fail in both countries; `retired already` passes.
- [ ] **Step 3: Change the two lines** to the expression above, and rewrite the comment over each: the gate is no longer only "under 'now'".
- [ ] **Step 4: Run them again.** Expected: PASS.
- [ ] **Step 5: Update the six old cases that pinned the old rule.** Move the `earner` case to a household that has retired and has a surplus (pension above spending), so that it still tests "surplus is not held to one year of expenses". In `bond-buy-start`, the `'retire'` contrast becomes "buys nothing before its window either". In `bond-trigger`, use a retired household with a surplus. In `conversion-start-search`, "a market scenario reaches every start" now finds nothing worth keeping: choose another invented household or crash year for which `kept` is not null. No case is deleted, and each `NEW_COUNT` states its new total.
- [ ] **Step 6: Run** `npx vitest run` in two shells, `--project us` and `--project canada`. Expected: PASS, or failures only in suites that assert history rates of working households; list each with before and after figures in the report.
- [ ] **Step 7: Commit** `Engine: history runs buy no reserve bonds before retirement outside the window`.

### Task 2: What depends on it

**Files:**
- Modify: `src/us/core/cliff-plan/plan-fingerprint.js` (`fingerprintBody`), `docs/help/pages/validation/starting-bonds.md`, `docs/architecture/engine.md` (the H17 bullet), `docs/next-batches-plan.md`, both badges, the snapshots

- [ ] **Step 1: Test** `fingerprintBody` in `tests/unit/us/bond-working-years.test.js`. The new key `bondsFromRetirement: true` is appended last, only when `bondYears > 0`, somebody still works (`ageA < retireAgeA`, or Partner B for a couple) and the run uses the bucket order: `history`, or a market scenario whose order is not 'standard' (the test `bondDrawdownPct` already uses). Cases: a working plan's `historyPlanFingerprint` body has the key; a retired plan's does not, so its applied history plan stays; `planFingerprintJson` has it only under such a scenario. Canada has no history plan to go stale: nothing to do there.
- [ ] **Step 2: Implement it, run the file.** Expected: PASS.
- [ ] **Step 3: The default's study.** Run the command in `docs/architecture/help.md` ("The figures typed by hand") for both sets, about 25 s each. Expected: the figures in the spec's table. Update `starting-bonds.md` (table, version, date). If they differ from the spec's, report it.
- [ ] **Step 4: Snapshots.** `npm run snapshot:update`; read the diff. Main-projection figures outside a market scenario must not move. Any that does is a bug in Task 1.
- [ ] **Step 5: Run** `npm test`, then `npm run test:ui`. Expected: PASS.
- [ ] **Step 6: Commit** `Docs, fingerprint and snapshots for the working-year bond rule (US V313, Canada V167)`.

---

## PR 2: results wording and dark mode

### Task 3: The verdict's sentences (W1 to W4)

**Files:**
- Modify: `src/shared/core/format/history-text.js`, `src/shared/ui/results/plan-verdict.js`, `src/shared/ui/results/nest-egg-tiles.js:24`, `docs/help/pages/using/reading-results.md`, `docs/help/pages/using/problems.md`
- Test: `tests/unit/shared/history-text.test.js` (create if absent), `test_plan_verdict.js`, `test_phone_first_screen.js`

**Interfaces:**
- Produces: `historyLine({ failed, total, span, word, returnRate })` → `{ text: string, link: string }`; `stillWorkingAt(rows, age)` → `boolean`, true when the row with that Partner A age has `working` true. Both in `history-text.js`.

- [ ] **Step 1: Failing unit tests.**
```js
expect(historyLine({ failed: 0, total: 41, span: '1928–1968', word: 'comfortable', returnRate: 7 }))
  .toStrictEqual({ text: 'Held up in all 41 past starting years (1928–1968)', link: 'see them on the chart' });
expect(historyLine({ failed: 1, total: 41, span: '1928–1968', word: 'comfortable', returnRate: 7 }))
  .toStrictEqual({ text: 'Held up in 97% of 41 past starting years (1928–1968)', link: 'see the bad ones' });
expect(historyLine({ failed: 0, total: 32, span: '1928–1959', word: 'short', returnRate: 6.5 }).text)
  .toBe('Held up in all 32 past starting years (1928–1959). These runs use what markets actually returned, not the 6.5% you entered.');
expect(historyLine({ failed: 7, total: 32, span: '1928–1959', word: 'short', returnRate: 7 }).text)
  .toBe('Held up in 78% of 32 past starting years (1928–1959)');
expect(stillWorkingAt([{ age: 50, working: true }], 50)).toBe(true);
expect(stillWorkingAt([{ age: 60, working: false }], 60)).toBe(false);
```
- [ ] **Step 2: Run** `npx vitest run tests/unit/shared/history-text.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement both**, percent through `successPercent`, the W2 line at `VERDICT_RULES.minHistSuccess` or above; in the same case the status bar's text leaves out "N% historical". Use them in `paintPlanVerdict`; the button keeps `data-verdict-action="bad-years"`. `renderPlanVerdict` stores `lastVerdict.whileWorking = stillWorkingAt(selected.rows, homeDrawAge ?? depletedAge)`, and the W3 sentence follows the run-out sentence when it is true. `nest-egg-tiles.js`: `You have ${fundedPercent(savings, egg)}% of it today`.
- [ ] **Step 4: UI checks** in `test_plan_verdict.js`: the US default plan shows W1's text and Canada's shows a percent; the three patterns that read "Held up in N%" (lines 58, 218, 233) also accept "all N"; `EARLY` with spending 45,000 shows W3; the same household retired at 67 does not; the tile reads "You have 15% of it today" and does not overflow at 390 px.
- [ ] **Step 5: Update the help lines** that quote "15% funded" and "see the bad ones". Run `npm run build`, then `node tests/ui_scripts.js test_plan_verdict.js test_phone_first_screen.js test_help.js`. Expected: PASS.
- [ ] **Step 6: Commit** `Results: sentences that agree with each other`.

### Task 4: Contributions paid for by withdrawals (W6)

**Files:**
- Create: `src/shared/core/analysis/contribution-draws.js`
- Modify: `src/shared/ui/results/plan-verdict.js`, `src/us/index.html`, `src/canada/index.html` (`<div id="planVerdictContrib" hidden></div>` after `#planVerdictHist`), `docs/help/pages/using/contributions.md`, `docs/help/pages/using/reading-results.md`
- Test: `tests/unit/shared/contribution-draws.test.js`, `test_contribution_types.js`

**Interfaces:**
- Produces: `contributionDraws(rows, inputs)` → `null` or `{ from: number, to: number, penalty: number }`: Partner A ages of the first and last such year, and the sum of `earlyPenalty` in today's dollars, each year through `displayValueOf('real', inputs.inflation, …)`.

- [ ] **Step 1: Failing unit tests** on hand-made rows with inflation 0: two qualifying years at 36 and 38 with penalties 1,000 and 2,000 give `{ from: 36, to: 38, penalty: 3000 }`; no withdrawal gives `null`; a year at or after either partner's retirement age is ignored; a single plan ignores `ageB`; a row without `earlyPenalty` (Canada) counts it as 0; a year with `lumpExpense` above 0 or a home purchase is skipped.
- [ ] **Step 2: Run, see FAIL. Step 3: Implement. Step 4: Run, see PASS.**
- [ ] **Step 5: Paint it** in `renderPlanVerdict` with the spec's W6 text; one year reads "At age 36 you pay…"; the penalty sentence only above 500. Ages go through `scaledAgeText`. Hidden in a market scenario.
- [ ] **Step 6: UI check** in `test_contribution_types.js`: `EARLY` at 100% shows the line with "early-withdrawal penalties"; at 25% it is hidden, also with a $60,000 one-time expense at 40. Run the script. Expected: PASS.
- [ ] **Step 7: Commit** `Results: say when contributions are paid for by withdrawals`.

### Task 5: "Savings run out" on the chart (W5)

**Files:**
- Modify: `src/shared/ui/charts/retirement-markers.js`, its caller for the Projection view
- Test: `test_chart_lines.js`

**Interfaces:**
- Produces: `drawRetirementMarkers(ctx, { x, maxAge, p, w, h, runOutAge = null })`. A number adds the mark `{ age: runOutAge, label: 'Savings run out' }`, in amber, placed by `placeMarkerLabels` with the others. The Historical and Monte Carlo callers pass nothing.

- [ ] **Step 1: Failing check:** a plan whose home pays (`homeDrawAge` not null) returns a drawn label 'Savings run out' on Projection; the default plan does not; neither does the Historical view.
- [ ] **Step 2: Implement**, passing `homeDrawAge` from the shown run.
- [ ] **Step 3: Run** `node tests/ui_scripts.js test_chart_lines.js test_chart_fullscreen.js`. Expected: PASS, with no overlapping labels at 390 px.
- [ ] **Step 4: Commit** `Chart: mark where savings run out and the home takes over`.

### Task 6: Dark mode (D1, D2) and closing PR 2

**Files:**
- Modify: `src/shared/styles/styles.css`, both badges, `README.md`, `docs/architecture/inputs-and-ui.md`
- Test: `test_result_cards.js`

- [ ] **Step 1: Failing check** in both themes, both planners: open `#methodologyCard`; every visible text link in it has at least 4.5:1 contrast with its background; `getComputedStyle(document.documentElement).colorScheme` is `dark` in dark mode.
- [ ] **Step 2: Implement** `a{color:var(--blue)}` beside the base rules, `color-scheme:dark` in the dark `:root` block, `color-scheme:light` in the light one. Element-level only, so every class rule still wins.
- [ ] **Step 3: Look at** both planners and the help in both themes at 1440 and 390 px, and at the print report from dark mode: selects, checkboxes, scrollbars, top-bar links. Attach the screenshots to the PR.
- [ ] **Step 4: Run** `npm test` and `npm run test:ui`. Expected: PASS; text snapshots move only for W1 and W4 (update them, and say so).
- [ ] **Step 5: Commit** `Dark mode links and controls (US V314, Canada V168)`.

---

## PR 3: trust and the landing page

### Task 7: Copy, links and an honest example

**Files:**
- Modify: `index.html`, `scripts/landing-example.json`, `src/us/index.html:385`, `src/canada/index.html:300`, `src/us/ui/plans/print-report.js:184`, `src/canada/ui/plans/print-report.js:175`, both badges, `README.md`
- Test: `test_landing.js`, `test_info_tips.js`

- [ ] **Step 1: Open both source pages** in the spec and confirm the 0.5% rate and the $4,310 average. If a page says otherwise, use its figure, rounded to $100, and correct the spec.
- [ ] **Step 2: Failing checks.** `test_landing.js`: the example has `propertyTax` and `homeInsurance` above 0; the page text holds "Claude" and "The example here is American."; `test_info_tips.js`: `#limitationsCallout a[href="Help.html#trust"]` exists in both planners, and the callout and the printed report contain "written by an AI (Claude)".
- [ ] **Step 3: Implement** the copy exactly as approved. In `landing-example.json`: `"propertyTax": 2100, "homeInsurance": 4300`, `"spending": 78000`, the tier's `"amount": 64000` (or the owner's other choice).
- [ ] **Step 4: Run** `npm run build`, then `node tests/ui_scripts.js test_landing.js test_info_tips.js test_help.js`. Expected: PASS; the page says about 49 of 59. Look at it at 320, 390 and 1280 px.
- [ ] **Step 5: Commit** `Landing page: who wrote it, the Canadian planner, and an example that pays property tax`.
- [ ] **Step 6: Tell the fresh-start session** that all three are merged, with the new example's figures.
