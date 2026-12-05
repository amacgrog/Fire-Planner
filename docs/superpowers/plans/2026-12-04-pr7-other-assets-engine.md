# PR 7: Other assets, the engine (US)

Spec: [other assets](../specs/2026-11-29-assets-design.md), "Design (as decided)". Index:
[2026-11-29-feedback-and-assets-index.md](2026-11-29-feedback-and-assets-index.md). Branch from `main` (ebce007d, PR 6 #138
merged), targets `main`. Badge: US V217 (Canada unchanged: no Canada behaviour changes, see "Canada" below).

Reviewed by Opus (2026-12-04) against the code; its ten findings are folded in below (R1-R10).

**Scope.** The `otherAssets` list in the state, its normalizer and hashes, the engine (value, purchase, carrying cost, sale and its
tax, the named loan, survivor basis), the row keys, net worth, the end value, and every existing reconciliation kept true (the
Sankey has no `issues`, the cash-flow chart balances). **PR 8** adds what a user sees: the sidebar list (`dyn.js`, markup, group
summary, list undo), the loan box shown read-only, the table, CSV and print-report columns, and the Sankey and cash-flow labels.
After PR 7 no user can enter an asset (no markup), so every existing plan is unchanged to the cent: golden stays exact, the seed
and fingerprint of a plan with no asset are unchanged, and no row of such a plan gains a key (R3: the new row keys exist only in a run with assets, PR 5's rule),
so the only baseline that moves is `tests/snapshots/legacy_state.json` (the new default `otherAssets: []`, as PR 5's
`incomeChanges`), updated with `npm run snapshot:update` and said in the commit.

## What the code is today

- **The lists' year amounts.** `listAmountsForYear(ctx, {...})` (`src/us/core/income/streams-and-lumps.js:98`) is called once a
  year before the MAGI passes (`run-projection.js:435`) and returns `{ extraIncome, streams, lumps, oneTimeAmount, extraExpense,
  lumpExpense }` (a fresh object). `lumps` is the scratch `LUMP_OUT`, read at once (:441-446): `flowTotal` (the taxable part,
  into `wages`), `gainA/B`, `taxFree` (= `oneTimeAmount`, added to `bal.cash` at :1558). A dead owner's gain is tax-free
  (full step-up); after a death, money goes to the living partner's slot and the survivor remap moves it.
- **Expenses.** `expenses = baseSpend + healthcare + ltc + housing + loanPayment + extraExpense + lumpExpense` (:1499).
  `lumpExpense` is left out of the guardrails' need (`recordOwnNeed`, :1256, :2150, :2157), the bond target (:1500), the kept
  reserve's `reserveSpend` (:1506) and the refill cap (:1662). `extraExpense` counts in all of them.
- **Loans (PR 6).** `loanSchedule(ctx, i, last, ratio)` → `{ payments, balances, startYear, borrowed }`; `loanYearPayment` (one
  row's year, the death-year payoff from `balances[year − 1]`); `loanPaymentForYear` → `{ loanPayment, loanCash }`; `loanCash`
  enters `flow` after the 162(l) carry, so it offsets a purchase. A future loan is re-priced to the run in its start year
  (`loanRatios`). All in `src/shared/core/income/spending-and-loans.js`.
- **Plan-time expense.** `makeProjectedExpense` (`src/shared/core/income/projected-expense.js`) sizes the ladder and bridge and
  feeds the FI / FIRE tiles: spending, healthcare, LTC, shelter, `extraExpenses`, the loans' `payments[year]`; no one-time
  expense, no home purchase cash.
- **Rows and the end.** `total = investable + homeEquity − loanBalance` (:3078). `row.total` feeds the legacy value, decisions,
  field impact, `debtAtEndOf` and the Monte Carlo net-worth bands. `depletedAge` reads `wd.need`, not `total`.
  `result.estate` (non-enumerable, :3365) carries `homeEquity` and `loans`; `afterTaxEndValueUS` (`solver.js:545`) adds
  `homeEquity` untaxed and subtracts `loans`.
- **Display that reconciles.** The US Sankey (`src/us/core/income/sankey-columns.js`) rebuilds each list item and reconciles
  the extra bucket against `row.extraExpense + row.lumpExpense` (:183) and the other inflows against `row.oneTimeCash` and the
  lump wages; the cash-flow chart's "Other expenses" band is `row.extraExpense + row.lumpExpense` (`cash-flow-parts.js:11`).
- **A new US list (PR 5's template).** `defaults.incomeChanges: []`, `normalizeUsIncomeChanges(s, raw)` in
  `src/us/core/inputs/list-rules.js` called from `src/us/ui/inputs/normalize-state.js:56`, `NAMED_LISTS` in `lists.js:189`,
  `list-titles.js`, `reset-plan.js:34`, and the seed (`simulate.js:65`) and fingerprint (`plan-optimizer.js:48, :80`) that take
  the key only when it holds a row.

## Decisions

1. **Row.** `otherAssets` (US `defaults`: `[]`), at most `LIST_MAX` rows, normalized by `normalizeUsOtherAssets(s, raw)` (after
   `normalizeUsIncomeChanges`; read from the raw save as PR 5 does). Fields and guards (a blank field takes its default):
   `name` (as every list), `type` `'property'` | `'vehicle'` (else property), `owned` (bool), `buyAge` (int 0-120, default 60),
   `price` (≥ 0, today's dollars), `paid` (≥ 0; the basis of an owned property), `growth` (−20 to 20, default 0.5 property / 0
   vehicle), `depreciation` (0 to 50, default 0 property / 15 vehicle), `carry` (≥ 0), `sell` (`'keep'` or an int 0-120; default
   `'keep'`), `loan` (int, else −1), `owner` `'A'` | `'B'` | `'joint'` (default joint), `priceBasis` `'market'` | `'budget'`
   (default market). A numeric `sell` at or below `buyAge` (bought) becomes `buyAge + 1`. `loan` is kept only when it names an
   existing fixed-term row not already named by an earlier asset; otherwise −1. The normalizer reads no age but the row's own
   (Partner A's age can change after a load): the engine clamps against today's age (decision 2).
2. **Years (engine).** `assetBuyYear(a, ageA)`: 0 when `owned`, else `max(0, round(buyAge − ageA))` (a past buy age buys this
   year). `assetSaleYear(a, ageA)`: `Infinity` for `'keep'`, else `max(buy + 1, round(sell − ageA))` (an owned asset is never
   sold in year 0). A sale past the plan's last year is a keep.
3. **Value, a pure function** `assetValue(a, ageA, inflation, year, factor)` (shared, `src/shared/core/income/other-assets.js`,
   `factor` the run's price level at `year`, as the year loop and the Sankey have it): 0 before the buy year and after the sale
   year. With `G = 1 + pct(growth)` and `R = G × (1 − pct(depreciation))`: owned, `price × factor × R^year`; bought at `b`,
   market, `price × factor × G^b × R^(year − b)`; budget, `price × factor × R^(year − b)`. The buy year's value is the purchase
   price (no depreciation in it); the sale year's is the sale value. The run's price level at `b` cancels out of a held value, so
   the value needs no per-run memory and is one double per year across passes, the Sankey included. The year loop computes
   each row's value once a year at the year top into a per-run array (R10) and reuses it for the basis, the sale, the purchase
   and the row's `otherAssets`.
4. **Basis, per run.** `newAssetBasis(inputs)`: `null` with no rows (every save today), else one array per run with the owned
   rows' `paid` (nominal, as entered) and 0 elsewhere. At the top of the year (beside the PR 6 loan re-pricing, before the
   passes, so it needs no snapshot entry): a bought row's basis is set in its buy year to its purchase price (the value that
   year); in the survivor period's death year, a held row's dead share of the basis (1 for the dead partner's own row, ½ for a
   joint one, 0 otherwise; no community-property rule) resets to the same share of that year's value. Registered in
   `tests/engine-purity.json` only if it is module-level (it is not: a `const` of the run).
5. **The sale.** In the sale year (the rows continue under a survivor), the sale value joins `LUMP_OUT` inside
   `listAmountsForYear` (a new optional `assets` argument: the run's asset state or null), **before** `oneTimeAmount =
   lumps.taxFree` is read (R4; `streams-and-lumps.js:103-104`): gain =
   `max(0, value − basis)` for a property, 0 for a vehicle; `taxFree += value − gain`, `flowTotal += gain`, and the gain goes to
   `gainA` / `gainB` by owner: joint half to each, A or B to that slot, single person to A; after a death all of it to the
   living partner's slot (the remap moves it, as `lumpAmountsForYear` does). Not `activeBusiness` (so NIIT applies). The
   existing one-time gain rule is not reused: its dead-owner step-up is replaced by decision 4's reset. So taxes, MAGI, ACA,
   IRMAA and NIIT need no new code, and the sale's tax-free part lands in `bal.cash` as one-time income does.
   **The named loan's payoff comes out of the sale (R2).** The payoff is known at the year top (decision 7's schedule). The
   sale's tax-free part pays it first: `taxFree −= min(payoff, value − gain)`, and only an underwater remainder goes into
   `lumpExpense`. Paying it through `lumpExpense` alone would sweep the proceeds into taxable (`sweepExcessCash`,
   `run-projection.js:1561`) and then sell taxable or traditional money to pay the loan, adding MAGI, ACA and IRMAA effects in the
   sale year for money the sale itself covers. The row keeps `loanPayoff` for display; the Sankey's sale item is the net proceeds.
6. **Purchase and carrying cost.** `listAmountsForYear` folds them into the totals it already returns: `lumpExpense +=` the
   purchase price in the buy year (owned rows never buy); `extraExpense +=` `carry × factor` (today's dollars following the
   run's inflation, as a followGrowth expense) from the buy year through the year before the sale (or the plan's end). The
   returned object gains `assetBuy`, `assetCarry`, `assetSale`, `assetGain`, `assetPayoff` for the rows (0 without assets). Each
   asset term is appended after the existing reduce (the purchase after `lumpExpense`'s, the carrying cost after
   `extraExpense`'s; R4). So the purchase is
   kept out of the guardrails' need, the bond target and the refill cap, and the carrying cost is spending everywhere spending
   counts. With `assets === null` the function runs its old statements only (no added term on the hot path).
   **A purchase in or after the survivor period's death year (R8)** still happens (the survivor buys what the couple planned, as
   PR 6 decided for a one-time purchase), but the named loan never starts (`loanPaymentForYear` borrows nothing from the death
   year on), so the whole price comes from savings. Logged in `lists.md`, with a test.
7. **The named loan.** One source of truth, the asset: `loanStartYearOf(inputs, i)` (new, shared) gives a loan named by a bought
   asset that asset's buy year, a loan named by an owned asset 0, any other loan `loanStartYear(loan, ageA)` (PR 6).
   `loanSchedule` reads it (a named loan's own `startAge` is ignored; `withoutInertListKeys` drops it). **A loan named by a bought
   asset always borrows (R1)**, its buy year 0 included (a past buy age): `borrowed = principal` grown to the buy year at the
   plan's inflation, times the run's ratio, and `balance` is never read; `loanPaymentForYear`'s `startYear === year && borrowed >
   0` then pays the cash in year 0 too. `loanYearPayment`'s year-0 death branch reads 0 for a row with `borrowed > 0` (a loan due
   to start in the death year never starts). The year loop's re-pricing (`run-projection.js:400`, today `year > 0`) also covers
   year 0 for such a row (R9), so its cash and its asset's price move with the same factor. The buy year's
   `loanCash` (PR 6) offsets the purchase in the flow, so savings pay `price − borrowed`. A loan bigger than the price brings the
   rest in as cash, as an unnamed future loan does (a deviation from the spec's "never below 0": keeps one rule for borrowed cash;
   logged in `lists.md`). A named loan **ends in its asset's sale year** `e`: `loanSchedule` gains `endYear` (`Infinity` for
   every other row) and `payoff` (`balances[e − 1]`, 0 otherwise) and zeroes `payments` and `balances` from `e` on. Every
   schedule object gets the two keys (one shape; `revolving-loan.test.js:120`'s key list updated). `loanYearPayment` returns 0
   from `endYear` on (its first test); `loanPaymentForYear` returns `{ loanPayment, loanCash, loanPayoff }`, `loanPayoff` the
   sum of `payoff` for rows with `endYear === year`, except after the survivor period's death year. The payoff is
   paid from the sale (decision 5), its underwater rest through `lumpExpense` (behind `if (... > 0)`: `lumpExpense` becomes a
   `let`; a one-off kept out of the guardrails and the reserve, unlike a payment), so the death-year rule and the sale never both pay it: a death before `e` pays the balance in the death year and nothing at
   `e`; a death in `e` pays it once, at the sale.
8. **Rows.** New keys, only in a run with assets (R3, PR 5's rule at `run-projection.js:3139`; readers use `?? 0`):
   `otherAssets` (the held values at the year's end: rows with `buy ≤ year < sale`), `assetBuy`, `assetCarry`, `assetSale` (the
   sale value), `assetGain`, and `loanPayoff` only in a year it is > 0. So `tests/se_health.js:584`'s pinned row,
   `snapshot_ui.js`'s `rowsHash` and `cliff_plan.js:434` see no change. `total = investable + homeEquity − loanBalance +
   otherAssets`, the term appended last and only in a run with assets (R5). `investable`, `depletedAge`,
   the success rate and "lasts through" never read the value.
9. **End value.** `result.estate.otherAssets` = the last row's `otherAssets` (0 with no rows). `afterTaxEndValueUS` adds
   `e.otherAssets` untaxed, as `homeEquity`: appended after `- (e.loans || 0)` (`solver.js:550`) and only when > 0 (`x + 0`
   turns −0 into +0; R5). A kept asset's named loan still owed is in `loans` already.
10. **Plan-time expense.** `makeProjectedExpense` adds each row's carrying cost at the plan's inflation for its years (the
    recurring cost the reserve and the FI tiles must cover), never the purchase or the payoff (the payoff is out of `payments`).
    Reads `ctx.inputs.otherAssets` only when it is a non-empty array (Canada's inputs have none).
11. **Hashes.** `NAMED_LISTS` gains `'otherAssets'`. The seed and the fingerprint take `otherAssets` only when it holds a row,
    appended after the rest (PR 5's rule). `withoutInertListKeys` also drops the `startAge` of a loan an asset names.
12. **Display kept true.** US Sankey: an Other inflows item per sold row (`'assetSale:' + i`, label "Sold", sub the row's label),
    extra items per row for the carrying cost (`'assetCarry:' + i`) and the purchase (`'assetBuy:' + i`), and a
    `'loanPayoff:' + i` item for a loan's sale-year payoff, each rebuilt with the same functions and factor, so `reconcile` finds
    no issue. The cash-flow chart needs nothing (the totals carry them). Wording is PR 8's.
13. **Canada.** The shared loan changes (`endYear`, `payoff`, `loanPayoff`, `loanStartYearOf`) give `Infinity` / 0 for every
    Canada row: no Canada number changes, so no Canada badge. `tests/unit/canada/income-changes-absent.test.js`'s twin checks
    Canada's state has no `otherAssets`.

## Tasks

1. **State and helpers.** `defaults`, `normalizeUsOtherAssets`, `NAMED_LISTS`, `list-titles.js` ("Asset N"), `reset-plan.js`,
   seed, fingerprint, `withoutInertListKeys`; `src/shared/core/income/other-assets.js` (`assetBuyYear`, `assetSaleYear`,
   `assetValue`, `newAssetBasis`, the year-top basis step, the carrying cost). Vitest `tests/unit/us/other-assets.test.js`:
   normalizer guards and defaults; hashes of a plan without assets equal to today's (literal strings); value curves at
   inflation 0 against hand figures (owned property, a market and a budget purchase with growth ≠ 0, a vehicle at 15%;
   compared as `Math.round(x * 100)`); the basis reset shares.
2. **Loans.** Decision 7 in `spending-and-loans.js`. Extend `tests/unit/shared/loan-start-age.test.js` / `loan-schedule.test.js`:
   a named loan's start follows the asset's buy age and ignores its own `startAge`; `endYear` / `payoff` and zeroed tails; an
   unnamed row's schedule `toStrictEqual` to today's plus `endYear: Infinity, payoff: 0`; `loanPaymentForYear` with a death
   before, at and after `e` (the balance paid exactly once).
3. **Year loop.** Decisions 4-6, 8, 9 in `run-projection.js` and `streams-and-lumps.js`; decision 10. Vitest
   `tests/unit/us/other-assets-run.test.js`, same-process comparisons and hand figures (inflation 0, growth 0, depreciation 0
   where exactness needs it; plans with no other lump or extra rows, or `toBe(base + term)` in summation order; R5): an owned
   property, `owner: 'A'`, carry 0, sold for 500,000 with basis 200,000, gives the same `tax` and `magi` as the same plan with a
   one-time gain row (flat 500,000, `gainPct` 60, owner A, the same age; R6); a vehicle sale adds nothing to tax and all to `oneTimeCash`; Keep:
   `estate.otherAssets` is the last value and `afterTaxEndValueUS(with) === afterTaxEndValueUS(without) + estate.otherAssets`
   (forward expressions only); `total === investable + homeEquity - loanBalance + otherAssets`; the purchase year's `lumpExpense` and the carrying cost's `extraExpense` against the same plan
   without the asset; a named loan: `loanCash` in the buy year, `loanPayoff` and `loanBalance` 0 from the sale, the payoff taken from
   the sale's cash (`oneTimeCash` lower by it, no extra withdrawal against the same plan with the payoff at 0), an underwater sale
   putting only the rest in `lumpExpense`; a past buy age with a named loan (R1: `loanCash` in year 0, `balance` unread); a
   purchase after the death (R8: full price, no `loanCash`); the survivor case (owner A dies before the sale, growth ≠ 0: the
   gain is the value at sale minus the value at death, both taken from `assetValue` in the same process, never a `Math.pow`
   literal; rule 6); a market-scenario run
   prices the purchase at the scenario's level; `projectedExpense` counts the carrying cost and not the purchase.
4. **Display.** Decision 12. `tests/unit/us/sankey-columns.test.js`: an asset plan (sale, carry, purchase, named loan payoff)
   with no `issues`, standard and scenario run. `tests/unit/us/cash-flow-balance.test.js`: an asset scenario (assert some row's
   `assetSale > 0`, the file's no-vacuous-scenario rule).
5. **Docs and badge.** `lists.md` (a new "Other assets" section: the row, value, basis, sale, the named loan, the deviation in
   decision 7), `engine.md` (the year-top basis step beside the loan re-pricing; `loanPayoff` in `lumpExpense`),
   `test-inventory.md`, the index row for PR 7, `npm run analyze`. README waits for PR 8 (nothing a user sees). Badge US V217.
6. **Checks.** `npm run test:unit`, the new suites alone and `--sequence.shuffle` (both Node 22 and 24 for the run suite), the
   snapshot step above, `npm test`, `tests/survivor_symmetry.js` extended with a joint asset (identical partners, a sale after
   the death, growth ≠ 0; R7), `tests/engine_purity.js`, the interleaved bench
   (`tests/bench_runs_interleaved.js --warm-analysis`) for the US gate, then a final Opus review of the branch.

## Left out (PR 8)

The sidebar list and its fields (with the loan box read-only from the asset), group summary and undo, index remapping when a loan
row is removed, table / CSV / print-report columns, Sankey and cash-flow labels, README, the UI script (toggling a row changes
`fireProjectionRows`), the mobile check. From the whole-branch review:

- (a) Remap or clear `otherAssets[k].loan` when a loan row is removed or switched to revolving.
- (b) The read-only loan box requires a principal on a bought asset's named loan (else a year-0 death reads the loan's typed balance:
  `spending-and-loans.js:22`).
- (c) `loanStartsLater` (`dyn-fields.js`) reads the asset for a named loan.
- (d) Distinct labels for an asset's carry vs purchase items in the Sankey, and no "underwater" in the payoff label (a low basis also
  leaves a rest).

## As built (2026-12-04)

Where the code differs from the plan above (the code wins):

- `listAmountsForYear` keeps its six-key return. The year's totals (`yearBuy`, `yearCarry`, `yearSale`, `yearGain`, `yearPayoff`,
  `yearRest`, `yearSales`) live on the run's asset object (`newAssetRun`, written by `assetAmountsForYear`); the plan's `assetBuy` ...
  keys on the return cost about 3.5% on the bench. So it must stay one call per year.
- `newAssetBasis` became `newAssetRun` (basis, values, buy / sale years, payoffs and totals in one run object), and `assetYearTop` is its
  year-top step; `assetValue` takes no `inflation` argument (`assetValue(a, ageA, year, factor)`).
- `loanPaymentForYear` keeps its `{ loanPayment, loanCash }` shape: there is one payoff path (the sale's tax-free part, the underwater rest in
  `lumpExpense`), and `loanYearPayment` returns 0 from `endYear` on.
- Rows carry `assetSales` in a sale year (`{ i, value, gain, paid, rest }` per row), because the Sankey needs each sale's split.
- Sankey items: `'assetSale:' + i` (Other inflows, "Sold", the net proceeds `value - paid`), `'assetCarry:' + i` and `'assetBuy:' + i` (Extra), and
  `'loanPayoff:' + i` only for an underwater rest.
- Badge: US V217; Canada unchanged. README unchanged (PR 8).
