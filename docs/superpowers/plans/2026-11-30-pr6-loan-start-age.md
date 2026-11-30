# PR 6: Loans with a start age (US + Canada)

Spec: [other assets, "First PR: loans with a start age"](../specs/2026-11-29-assets-design.md#first-pr-loans-with-a-start-age-both-planners).
Index: [2026-11-29-feedback-and-assets-index.md](2026-11-29-feedback-and-assets-index.md). Branch `claude/pr6-loan-start-age` from
`main` (d8d41cc5, PR 5 #137 merged), targets `main`. Badges: US V216, Canada V102.

Reviewed by Opus (2026-11-30) against the code, and the revision re-reviewed; the findings are folded in below. Owner decision (2026-11-30): a future
loan's principal is in today's dollars and **follows each run's price level** to its start year, as a future home purchase's
mortgage does.

Behaviour for every existing save is unchanged to the cent: a row without `startAge` (every save today) runs from year 0 exactly
as now, the hashes (Monte Carlo seed, stored-plan fingerprint, guidance memo) are unchanged, and golden stays exact. Snapshot
baselines move only for the new row keys `loanCash` and `loanRatios` (checked first with `node tests/snapshot.js --ignore loanCash,loanRatios`: 0 scenarios
moved; then `npm run snapshot:update`, logged in the `tests/snapshot.js` header and said in the commit).

## What the code is today

- `loanSchedules(ctx)` (`src/shared/core/income/spending-and-loans.js:119`): per row `{ payments, balances }` for years
  `0..last`. A fixed-term row starts at `balance` (the "Remaining balance" box), pays `mortgagePayment(principal || balance,
  pct(rate), term)` a month plus `extra` while `year < term`. A revolving row is `revolvingSchedule(loan, months)` from `balance`.
- `loanPaymentForYear` (same file, :16) sums each row's year: 0 after the death year in the survivor period; in the death year the
  balance at the end of the year before (`year > 0 ? balances[year - 1] : row.balance`); otherwise `payments[year]`. The US and
  Canada Sankey columns (`src/{us,canada}/core/income/sankey-columns.js:146-156 / 137-147`) copy that rule per row.
- Readers needing no change (they read `payments` / `balances`): the rows' `loanBalance` and `total`, `makeProjectedExpense`
  (the ladder target, PR 2b), the end value (`solver.js:550`), `spending-room.js:105`, the projection table, the cash-flow chart's
  Loans band, the "Other loans" group summary. No MCP tool, print report, guidance or optimizer reads the schedules.
- The year's cash: US `flow` (`run-projection.js:~1495-1512`), then `const flowOwn = flow` and the 162(l) carry
  `flow += seCarryIn` (:1516-1517), inside the MAGI passes (`bal` rewound by `balSnapshot`); guardrails and `firstWithdrawal`
  read `flowOwn`. Canada: `const flow = ...` (:260-279), no passes; the deficit branch records the guardrail and
  `firstWithdrawal` from `wd.need - lumpExpense` (:330-331).
- A future home purchase is re-priced at the run's price level in its buy year: `priceRatio = factor / Math.pow(1 +
  source.inflation, year)`, rebuilt only when `!== 1` (US :389-393, Canada :126-130). The standard source gives exactly 1.

## Decisions

1. **`startAge` (Partner A's age), fixed-term rows only.** Absent by default and stays absent (blank box, placeholder "Now");
   `normalizeLists` keeps it only when finite, rounded, clamped 0-120, appended after `payment` (unsorted stringify), so an old
   save normalizes and hashes as before. `loanStartYear(loan, ageA)` (new export): 0 for a revolving row or a missing/non-finite
   `startAge`, else `max(0, round(startAge − ageA))`. Start year 0 runs from `balance` exactly as today. A revolving row gets no
   start age (a deviation from the spec's "amortized or revolving", Claude's call: a card has no principal and a future card
   balance is spending; logged in the batch notes). `withoutInertListKeys` drops `startAge` from a revolving row, and from a
   fixed-term row whose `loanStartYear(r, inputs.ageA) === 0` (it runs identically to no key, so it hashes the same).
2. **A future row (start year s > 0)** owes nothing before s. It borrows `principal × Math.pow(1 + pct(inflation), s) × ratio`,
   `ratio` the run's price level at s over the plan's (1 in a standard run). Its schedule is the fixed-term loop started at
   year s from that balance: level payment from that balance and `term`, `year − s < term`, `extra` as today (nominal, not
   re-priced). `balance` is not read. A future row with principal 0 **or term 0** owes nothing and borrows nothing.
3. **Per-run re-pricing (owner's decision).** A new export `loanHorizon(ctx)` (today's `last`, moved out of `loanSchedules`) and
   `loanSchedule(ctx, i, last, ratio = 1)` building one row's schedule; `loanSchedules(ctx)` maps it with `loanHorizon(ctx)`, and
   the loops, the Sankey and the tests pass the same horizon. Each schedule object is `{ payments, balances, startYear, borrowed }` for both kinds
   (`borrowed` 0 unless s > 0; `revolving-loan.test.js:120`'s key list is updated). In the year loops (both), with the home's
   re-pricing: for each row with `startYear === year > 0`, `ratio = factor / Math.pow(1 + source.inflation, year)`; when
   `ratio !== 1`, `loans[i] = loanSchedule(ctx, i, last, ratio)` (the run's own fresh array; one allocation per future row per
   path run) and `loanRatios[i] = ratio` in a per-run array created at the first re-pricing, filled with 1 (null until then).
   Every row carries `loanRatios` (one row shape: null in a standard run, the run's one array from the first re-pricing on).
   `makeProjectedExpense` gets `loans.slice()`, so every plan-time figure (the ladder, the end-of-run `retirementExpense`) stays
   plan-priced, as the home's copied `futureBuy` does. The Sankey rebuilds a row's schedule with `row.loanRatios?.[i] ?? 1` through the same `loanSchedule`, so it reconciles.
4. **The borrowed cash enters the year's flow (review D1).** `loanPaymentForYear` returns `{ loanPayment, loanCash }`
   (`loanCash`: the sum of `l.borrowed` over rows with `l.startYear === year`, 0 when `isSurvivorPeriod && year >= deathYear`;
   it replaces today's one-key object, so no added allocation). US: `if (loanCash > 0) flow += loanCash;` right after the
   `seCarryIn` line, so it offsets the purchase it pays for (entered as a one-time expense) before any draw, and the
   guardrails / `firstWithdrawal` keep reading `flowOwn` (a loan is not a yearly draw). `loanCash` is a `const` read before the
   passes; the pass body only adds it, so no snapshot entry. Canada: `const flowOwn = <today's sum>`, `const flow = loanCash > 0
   ? flowOwn + loanCash : flowOwn`; the deficit branch's guardrail and `firstWithdrawal` read `Math.max(0, -flowOwn -
   lumpExpense)` (identical to today when there is no loan), and the surplus branch records the same when `flowOwn < 0`
   (possible only with loan cash). It is not income: no tax, MAGI or ACA figure reads it. Rows gain `loanCash` next to
   `oneTimeCash`. The US forced pass's comments "Only reachable with a carry" / "without one flowOwn is the flow" become "with
   a carry or loan cash".
5. **Death.** A loan starting in or after the survivor period's death year never starts (no cash, payments or balance: the
   schedule is zero before s, so the death-year payoff `balances[year − 1]` is 0; the year-0 branch reads `row.balance` only when
   `startYear === 0`). The survivor still pays the purchase (the one-time expense). A loan already running is paid off in the
   death year, as today.
6. **One per-loan rule.** `loanYearPayment(ctx, l, i, year, deathYear, isSurvivorPeriod)` (positional: no per-loan object) is
   one row's payment for the year; `loanPaymentForYear` sums it in a plain `for` loop in row order from 0 (bit-identical) and
   sums `loanCash` in the same loop; both Sankey columns call it instead of their copies.
7. **Display.** Money in: `cashFlowParts`' `income` part adds `(row.loanCash ?? 0)` ("Wages & other income"), and `excessRmd`
   subtracts it with `oneTimeCash` (hand-built test rows have no key). Sankey (both): an Other inflows item per borrowing row,
   `{ key: 'borrowed:' + i, label: 'Borrowed', sub: <the row's label as listItem gives it>, value, list: 'loans' }`, and the
   Earned + Other pair figure adds `row.loanCash`. CSV (both): "Borrowed" after "One-time income".
8. **UI.** A "Starts at age" num box (`blank: true`, `placeholder: 'Now'`, int, 0-120, `showIf: isFixedTermLoan`) after the type
   select, short "Partner A's age; blank if already running". "Remaining balance" hides while the start is in the future:
   `showIf: (it) => !(loanStartYear(it, state.ageA) > 0)` (Canada `dyn.js` gains the `store.js` import, no cycle; its load-time
   comment becomes "defaults and state are read only inside arrows"). A row note (`kind: 'note'`, warn) when a fixed-term row has
   a `startAge` at or below today's age and `balance` 0: "This loan has started: enter its remaining balance." Both
   `syncControls` already re-render the loan list (`renderLoanFields()`, US :38, Canada :33), so a change of Partner A's age
   refreshes the box and the note (review D3; found while building, no change needed). The principal's tip adds: for a loan that starts later, the amount you will borrow in today's
   dollars (it rises with inflation to the start year), arriving as cash that year, so enter what it pays for as a one-time
   expense. The list tip adds one sentence on start ages. The group summary keeps counting every row's full-year payment.

## Tasks

1. **Engine (shared).** `loanStartYear`, `loanSchedule` / `loanSchedules`, `loanYearPayment`, `loanPaymentForYear`; normalizer;
   `withoutInertListKeys`. Vitest `tests/unit/shared/loan-start-age.test.js` (hand-computed figures, exact comparisons):
   - a row with `startAge` at today's age, and below it, gives a schedule `toStrictEqual` to the same row without the key;
   - $20,000, 6%, 5 years, inflation 0, s = 3: rounded payments `[0,0,0,4640,4640,4640,4640,4640,0]`, `balance: 99999` not read,
     `borrowed` 20000, `startYear` 3; term 0 or principal 0: all zero, `borrowed` 0;
   - inflation 2%, s = 2: `Math.round(borrowed * 100)` is `2080800`; ratio 1.1: `Math.round(borrowed * 100)` is `2288880`;
   - normalizer: absent stays absent, `'abc'` drops it, `64.6` → 65, `-3` → 0, `200` → 120;
   - hashes as literal strings (as `revolving-loan.test.js:195`): `JSON.stringify(withoutInertListKeys(s).loans)` of an old row is
     the five-key string; a revolving row with `startAge`, and a fixed-term row with a past `startAge`, carry none;
   - `loanPaymentForYear`: death year before, at and after s (no cash, no payment; a year-0 death with a future row reads 0);
     `loanCash` only in year s.
2. **Year loops (US, Canada).** Decisions 3 and 4. Vitest `tests/unit/{us,canada}/loan-start-age-run.test.js`, same-process
   comparisons only: the row's `loanCash === loanSchedules(ctx)[i].borrowed` in year s and 0 elsewhere; `loanPayment` and
   `loanBalance` equal the schedule's `payments[y]` / `balances[y]` before and after s; a death before s gives `loanCash`,
   `loanPayment`, `loanBalance` all 0; in a retired deficit year s with a one-time expense, the year's withdrawals
   (`traditionalWithdrawn + taxableWithdrawn + rothWithdrawn + cashWithdrawn`) are lower than the same plan without the loan
   (the cash offsets the purchase in the flow); a market-scenario run (an inflation spell over s, the context from `w.ctx()` after `setState`) gives `row.loanRatios[i] !== 1` and `loanCash`
   equal to `loanSchedule(ctx, i, loanHorizon(ctx), row.loanRatios[i]).borrowed`; `loanRatios` is null in a standard run.
3. **Charts, Sankey, CSV.** Decision 7. Update `tests/unit/us/sankey-columns.test.js:59` and the Canada twin (the pair figure adds
   `loanCash`) and add a future-loan start year with no `issues`, standard and scenario run. Extend
   `tests/unit/{us,canada}/cash-flow-balance.test.js` with a future-loan scenario (assert some row's `loanCash > 0`, the file's
   no-vacuous-scenario rule). `test_export_report.js:82, :143`: 65 → 66 US, 56 → 57 Canada.
4. **UI.** Decision 8 in both `dyn.js` and `sync-controls.js`. Extend `test_revolving_debt.js` (it holds the loan rows) or
   `test_dynamic_lists.js`: a future start age hides Remaining balance and changes `fireProjectionRows` (that year's `loanCash`,
   later `loanPayment`); clearing the box deletes the key and restores the rows; raising Partner A's age past the start shows the
   box and the note; a revolving row shows no start box. Mobile width check (390×844). Snapshot step as above.
5. **Docs and badges.** `lists.md` "Loan schedules" (start age, re-pricing, the flow credit, death rule, `loanYearPayment`),
   `engine.md` if the flow credit belongs beside the 162(l) carry note, `test-inventory.md`, README (both planners' loan lines),
   the index row for PR 6, the batch notes (the revolving deviation), `npm run analyze` (new exports). Badges US V216, Canada V102.
6. **Checks.** `npm run test:unit`, the new suites alone and `--sequence.shuffle`, `npm test`, `node tests/ui_scripts.js
   test_dynamic_lists.js test_revolving_debt.js test_export_report.js`, the interleaved bench
   (`tests/bench_runs_interleaved.js`) for the US gate, then a final Opus review of the branch.

## Left out (PR 7)

The asset row naming a loan (the start age then read-only from the asset's buy age, and `price − principal` from savings).

## As built (2026-11-30)

- The start field, the balance `showIf` and the note live in `src/shared/core/inputs/dyn-fields.js` (`DYN_LOAN_START_FIELD`,
  `loanStartsLater`, `DYN_LOAN_STARTED_NOTE`, which read the store), spread into both `dyn.js` loan specs; Canada's `dyn.js` gains
  no import. Their `showIf` is an inline arrow (`tests/ui_cycles.js` treats a reference to `isFixedTermLoan` as not inert).
- `test_revolving_debt.js` reads the payoff note by `data-dyn-k="payoffNote"`: a loan row now has two notes.
- The UI script is its own file, `test_loan_start_age.js`. The run suite is one shared file, `tests/unit/shared/loan-start-age-run.test.js`,
  run in both projects; its purchase check is a working year (a retired default plan runs out of money before the start year).
- The batch notes went into `lists.md` ("A start age"), as the feedback batch's other PRs did.
