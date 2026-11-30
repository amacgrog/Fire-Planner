# PR 2b: the bond ladder's build target counts loan payments and leaves out a home purchase, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The reserve built before retirement is sized on the same items the reserve kept after it is: the Loans list's
scheduled payments in, a rent-then-buy purchase's cash out.

**Architecture:** One shared reader changes: `makeProjectedExpense` (`src/shared/core/income/projected-expense.js`) takes the
run's `loans` (from `loanSchedules`) and adds each year's scheduled payments as its last term, and it prices shelter from a copy of
`futureBuy` whose `purchaseCash` is 0, so the buy year's cash never enters it. Both `runProjection`s pass `loans`. Everything that
reads the reader follows: `ladderTarget` (and its tranches), the US `bridgeTarget`, `currentExpense` (the FI number tile) and
`retirementExpense` (the nest egg / FIRE number tile).

**Tech Stack:** plain ESM in `src/`, Vitest (`tests/unit/`), the snapshot scripts (`tests/snapshot.js`, `tests/snapshot_ui.js`).

**Spec:** `docs/superpowers/specs/2026-11-29-feedback-batch-design.md`, piece 8 (owner: "Loans and home purchase don't need to
be sized... Yes please include loans"; `currentExpense`, `retirementExpense` and `ladderTarget` follow). Order:
`docs/superpowers/plans/2026-11-29-feedback-and-assets-index.md`, row 2b.

## Global Constraints

- Stacked on PR 2 (#133, `claude/pr2-home-growth-c71d3c`, head 48473723): this branch starts from that head. The PR targets
  `main` once #133 is merged (until then it is opened against `claude/pr2-home-growth-c71d3c`). If #133 changes before it
  merges, rebase onto it.
- Loan payments are the scheduled ones, nominal, as the year loop pays them: `loans[i].payments[year] || 0`. Never
  `loanPaymentForYear` (its death-year payoff is a one-time amount) and no survivor logic in the reader.
- The reader stays plan-priced: the plan's inflation and the `futureBuy` built before the year loop (the closure keeps that
  original; the loop's re-price at US :391 / Canada :129 never reaches it). No lookahead into a run's path.
- Exactness: a plan with no loans and no rent-then-buy purchase in a year the reader is asked for keeps every figure to the cent
  (`[].reduce(..., 0)` is 0 and `x + 0 === x`; with `futureBuy === null` `housingForYear` never reads it). Years the reader is
  asked for: 0 (`currentExpense`), the tranche years `retirementYear .. retirementYear + ceil(max(bondYears, bridgeYears)) - 1`
  (`bond-ladder.js:84-95`; `retirementExpense` is the first of them). Intended moves are exactly the scenarios with a loan paying
  in one of those years or a purchase in one of them (listed in Task 2). Any other moved entry is a bug: stop and report it.
- Vitest rules of CLAUDE.md: through `world()`, `toBe` only, a count in `afterAll`, expected values from a second run in the same
  process or from the schedule the engine itself reads (`loanSchedules(ctx)`), never a literal copied from an engine run.
- Never commit the owner's scenario file or its figures (public repo).
- Badges: US V211 → V212, Canada V99 → V100 (or the next free numbers when this lands after #133).

## Review Focus

- A loan whose payments run on after a death in the tranche years: the reader counts the scheduled payments (the year loop pays
  it off in the death year). Accepted, as the spec says (plan-priced, no survivor logic); no test, named in engine.md.
- A purchase in year 0 (`buyAge === ageA`): `currentExpense` (FI number) leaves out the purchase cash too. Test in Task 1.
- Canada with an FHSA balance at the purchase: the reader never saw the FHSA (it passes `fhsa` 0), so this is a non-regression
  check only, not a netting test. Test in Task 1.
- A loan paid off before retirement: `ladderTarget` and `retirementExpense` are unchanged; `currentExpense` still counts year 0's
  payment (the FI number is today's spending, which pays the loan, even one that ends in a few years; the spec accepts it).
  Test in Task 1.
- The US bridge reserve (`bridgeBondYears > 0`) follows by construction (`planBondLadder` sizes `bridgeTarget` from the same
  reader, and `bridgeTarget` is not a result field); no separate test, named in engine.md.

---

### Task 1: the reader counts loan payments and leaves out the purchase cash (both planners)

**Files:**
- Modify: `src/shared/core/income/projected-expense.js` (whole function, ~7-34)
- Modify: `src/us/core/projection/run-projection.js:348-351` and `src/canada/core/projection/run-projection.js:106-109` (pass `loans`, comment)
- Modify: `src/us/core/income/year-stages.js` (comment ~13), `src/canada/core/income/year-stages.js` (comment ~343)
- Modify: `tests/unit/us/home-growth-inflation.test.js`, `tests/unit/canada/home-growth-inflation.test.js` (two checks each, below)
- Test (create): `tests/unit/us/ladder-target-loans.test.js`, `tests/unit/canada/ladder-target-loans.test.js`

**Interfaces:**
- Produces: `makeProjectedExpense(ctx, { infl, wageGrowth, schedule, futureBuy, loans, singlePerson, retireAgeA, retireAgeB })`
  → `(year) => number`. `loans` is the array `loanSchedules(ctx)` returns (`[{ payments, balances }]`), required.

- [ ] **Step 1: Write the failing tests.** US file first; the Canada file is the same with the Canada world and
  `canada/core/inputs/dyn.js`, without `bridgeBondYears` (Canada has no such field), and with `fhsa: 20000` in both runs of the
  window-purchase check (commented as a non-regression check: the reader never sees the FHSA).
  Base: a single plan retiring in year 5, `{ singlePerson: true, ageA: 50, retireAgeA: 55, lifeExpectancyA: 90, bondYears: 2,
  bondStart: 'build', bridgeBondYears: 0 }`, run with `e.simulateRaw(55, 55)`. The loan is
  `{ ...DYN.loans.fresh(), principal: 50000, balance: 50000, rate: 5, term }`. The schedule `p` is
  `(await w.load('shared/core/income/spending-and-loans.js')).loanSchedules(await w.ctx())[0].payments`, read after `setState`.
  `none` is the base run without a loan; `t5 = none.retirementExpense`; `t6` is the `retirementExpense` of the same no-loan state
  with `retireAgeA: 56`, run with `e.simulateRaw(56, 56)` (the reader reads the retirement age only in its healthcare line,
  `projected-expense.js:16-19`, and at year 6 both plans are retired, so it is the no-loan reader's year-6 value).
  Counted suite, `NEW_COUNT = 7` in each file:

  - `'a loan paying through the window adds exactly its payments to ladderTarget'` (term 10): `planBondLadder` sums with
    `reduce((a, b) => a + b, 0)`, so `c.expect(withLoan.ladderTarget).toBe((0 + (t5 + p[5])) + (t6 + p[6]))`.
  - `'retirementExpense adds the retirement year payment'` (term 10): `c.expect(withLoan.retirementExpense).toBe(t5 + p[5])`.
  - `'currentExpense adds year 0 payment'` (term 10): `c.expect(withLoan.currentExpense).toBe(none.currentExpense + p[0])`.
  - `'a loan paid off before retirement leaves the target alone'` (term 3): `c.expect(paid.ladderTarget).toBe(none.ladderTarget)`
    and `c.expect(paid.retirementExpense).toBe(none.retirementExpense)` (two checks).
  - `'a purchase in the window leaves ladderTarget alone whatever its closing costs'`: `tenure: 'rentThenBuy', buyAge: 55,
    buyCash: false`, `buyClosingPct` 0 vs 4 (closing costs change only `purchaseCash`; `loanPrincipal` is price less down payment,
    `spending-and-loans.js:207-209`): `c.expect(close4.ladderTarget).toBe(close0.ladderTarget)`.
  - `'a purchase in year 0 leaves currentExpense alone'`: the same with `buyAge: 50` (buy year 0):
    `c.expect(close4.currentExpense).toBe(close0.currentExpense)`.

  Fix PR 2's two checks that compared ladder expenses differing only by the purchase cash (`BUY` is `buyCash: true`, so with the
  cash left out both sides read the same shelter): in both `home-growth-inflation.test.js` files, the checks at ~:64-68 ("does not
  look ahead") and ~:86-88 (`budget.retirementExpense < market.retirementExpense`) run `{ ...BUY, buyCash: false, ... }` (both
  sides of each), so the price reaches the reader through the buy-year mortgage payment. Their counts do not change.

- [ ] **Step 2: Run them to verify they fail**

  Run: `npx vitest run tests/unit/us/ladder-target-loans.test.js tests/unit/canada/ladder-target-loans.test.js tests/unit/us/home-growth-inflation.test.js tests/unit/canada/home-growth-inflation.test.js`
  Expected: in the new files the three loan checks and the two purchase checks FAIL (the two paid-off checks pass already) and the
  count assertion fails; the edited `home-growth-inflation` checks PASS before the fix (they must pass both before and after).

- [ ] **Step 3: Implement** in `projected-expense.js`: take `loans`; build once, outside the returned closure,
  `const buyNoCash = futureBuy === null ? null : { ...futureBuy, purchaseCash: 0 }` and pass it to `housingForYear` in place of
  `futureBuy` (Canada's `housingForYear` keeps its `fhsa` default of 0); add the year's
  `loans.reduce((sum, l) => sum + (l.payments[year] || 0), 0)` as the **last** term of the returned sum. Rewrite the comment above
  the function: it sizes the bond ladder and bridge build and the FI / FIRE tiles; it counts the Loans list's scheduled payments
  and leaves out a future home's purchase cash, as the kept reserve's `reserveSpend` does. Both `run-projection.js` calls add
  `loans` (in scope: US :251, Canada :63) and their comment above (US :348-350, Canada :106-108) mentions loans. Both
  `year-stages.js` comments ("projectedExpense() reads only `.housing`") add that it passes a `futureBuy` with no purchase cash.

- [ ] **Step 4: Run the tests and the unit suite**

  Run the Step 2 command → PASS; the same with `--sequence.shuffle` → PASS; then `npm run test:unit` → PASS. No other unit test
  should move (the reviewer checked `retirement-expense`, `bond-held`, `bridge`, `historical-parity`, `maintained-reserve`
  (its buy at 66 is year 5, outside tranches 0-3), the sankey and verdict suites); if one does, stop and report it.

- [ ] **Step 5: Commit**

  ```bash
  git add src/shared/core/income/projected-expense.js src/us/core/projection/run-projection.js src/canada/core/projection/run-projection.js src/us/core/income/year-stages.js src/canada/core/income/year-stages.js tests/unit/us/ladder-target-loans.test.js tests/unit/canada/ladder-target-loans.test.js tests/unit/us/home-growth-inflation.test.js tests/unit/canada/home-growth-inflation.test.js
  git commit -m "Bond ladder build target: counts the Loans list's scheduled payments, leaves out a home purchase's cash (both planners)"
  ```

### Task 2: snapshots, docs, badges

**Files:**
- Modify: `tests/snapshots/us.json`, `tests/snapshots/canada.json`, `tests/snapshots/ui_us.json`, `tests/snapshots/ui_canada.json`
- Modify: `tests/snapshot.js` (the move log, ~:55-90)
- Modify: `docs/architecture/engine.md` (:136, :153-159, :211-214), `docs/architecture/lists.md` (the loans part, ~:131-165),
  `docs/architecture/test-inventory.md`, `docs/reference.md`, `docs/superpowers/plans/2026-11-29-feedback-and-assets-index.md`
  (row 2b → this file), `README.md` (:44 and :73), `src/us/index.html:17`, `src/canada/index.html:17`

- [ ] **Step 1: Snapshot diff before updating.** `npm run build`, then `npm run snapshot`. Expected moved entries, per country,
  and nothing else (86 each): `std R loans`, `std R survivor+loans`, `std R survivor mid-loan`, `std R all lists`,
  `std R everything` (the grid's loan pays 11,329 / 11,329 / 10,094 in years 0-2; R retires in year 0), `std R rentThenBuy`
  (buy year 4, inside R's tranches 0-4), and the historical grid's `R loans`, `R all lists`, `R everything`, `R rentThenBuy`
  (20 entries each: 10 series × plain and rich). `default rentThenBuy` does not move (buy year 2, retirement year 12). In
  `ui_us.json` / `ui_canada.json` only `std R everything` moves; `legacy_state.json` does not move. Anything else: stop and report.
- [ ] **Step 2:** `npm run snapshot:update`, then add a move-log entry to `tests/snapshot.js` (the style of the entries at
  ~:55-90): what changed, the moved entries (count and names, US and Canada), and one figure per country from the snapshot dump
  (for example `std R loans`'s `currentExpense` before → after, which grows by year 0's 11,329).
- [ ] **Step 3: Docs.** engine.md: where the ladder is sized (:136, :153-159), say `ladderTarget` and `bridgeTarget` read
  `projectedExpense`, which counts the Loans list's scheduled payments (never the death-year payoff, so a death in the tranche
  years still counts the scheduled ones) and leaves out the purchase cash; in the maintained-reserve paragraph (:211-214) say the
  build and the kept reserve now count the same items (loan payments in, lumps and purchase cash out), the build at the plan's
  prices. lists.md: `projectedExpense` reads `loanSchedules().payments`. test-inventory.md: the two new files and the two edited
  `home-growth-inflation` checks. reference.md: one line (outside the batch plan, as PR 1 did). README :44: the reserve is
  "sized in years of expenses (loan payments included, a home purchase's cash left out)"; :73: the FI and FIRE numbers include
  the Loans list's payments. Badges V212 / V100.
- [ ] **Step 4: Full check.** `npm test` → PASS; `node tests/ui_scripts.js test_buy_price_basis.js test_market_scenario.js test_spending_and_fi_widgets.js` → PASS.
- [ ] **Step 5: Commit**, naming the moved entries in the message body:

  ```bash
  git add tests/snapshots tests/snapshot.js docs README.md src/us/index.html src/canada/index.html
  git commit -m "PR 2b: intended snapshot moves (loans and the rent-then-buy purchase in the tranche years), docs, badges V212/V100"
  ```
