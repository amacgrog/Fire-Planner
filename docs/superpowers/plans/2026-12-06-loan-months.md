# Loan months: loan start months and the computed payoff month (Months PR 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An optional start month on a fixed-term loan that starts later and on a future home purchase (rent then buy),
and a payoff month, computed from the term and any extra monthly payment, shown on every loan row and the mortgage, in
both planners.

**Architecture:** The schedules in `src/shared/core/income/spending-and-loans.js` already step month by month inside each
year and, since PR 1, start year 0's loop at the plan start month. This PR starts the loop of a later loan's start year at
its own month, records the month of each schedule's last payment, and splits the purchase year of a rent-then-buy plan
between rent (the months before the purchase) and owning (the months from it) in both `housingForYear`s. Every new path
is behind a valid month; with none, every expression is today's. Downstream code keeps reading `schedule.payments[year]` /
`schedule.balances[year]`.

**Tech Stack:** Plain ESM under `src/`, esbuild, Vitest (`tests/unit/`), Playwright root scripts.

**Spec:** `docs/superpowers/specs/2026-12-06-plan-months-design.md` (approved 2026-12-06), section "Loans and mortgages",
with "Inputs and UI" and the "Calls made" entries *Loan payoff months are always shown* and *Canada gets … loan months*;
non-goal: no early-payoff month. Reviewed by Opus (2026-12-06); its findings are folded in. PR 1 (`2026-12-06-plan-start-month.md`, merged #149) and PR 2
(`2026-12-06-row-months.md`, #150, the base branch `claude/months-pr2-row-months-8be743`) are the base:
`planStartMonthOf`, `rowStartMonth`, `rowMonthKeys`, `PLAN_START_KEYS` / `setPlanStartKey`, the schedules' `fullYear0`,
`yearLabel`'s `MONTHS`, `dynRowMonthField`.

## Global Constraints

- With no loan start month and no buy month, every figure is identical to today, with or without a plan start month or
  row months: `npm test` (golden, exact to the cent), the PR 1 and PR 2 suites, Monte Carlo seeds and fingerprints are
  **unchanged**. The only intended change for such plans is display text: the payoff lines (Task 4). If
  `tests/snapshot_ui.js` differs only by that text, run `npm run snapshot:update` and say so in the commit; any other
  snapshot change is a bug.
- The new keys, and the only values stored (anything else is dropped, so the key is absent):
  - `loans[i].startMonth`: integer 2..12 (January is the whole start year: not stored), kept only on a fixed-term row
    (`type !== 'revolving'`) that keeps a `startAge`; a numeric string (`'7'`) is stored as its number. Take only
    `startMonth` from `rowMonthKeys(l)` (it also returns `endMonth`, which a loan never stores). Spread after `startAge` in `normalizeLists` (`src/shared/core/inputs/lists.js:78-93`), both planners.
  - `buyMonth` (top level): integer 2..12, stored whatever the tenure (as `buyAge` is). Not a `FIELDS` key (a set-only key
    cannot be one: PR 1's Global Constraints): add it to `PLAN_START_KEYS` as kind `'month'`, and make
    `prunePlanStartKeys` treat it like `planStartMonth` (validated on its own, never pruned for a missing plan start
    month; the comments of `prunePlanStartKeys` and `setPlanStartKey` that say every dependent key goes without a month
    name the exception). Its control is wired by `plan-start-inputs.js` (the generic `change` branch; `syncPlanStartInputs` sets a
    `'month'` select's value for every month key, not only `planStartMonth`). The MCP schema picks it up through
    `planStartKeys()`. Update the table's purpose comment and CLAUDE.md's sanctioned-writes line for the module (it now
    writes `buyMonth` too).
- **Seeds and fingerprints.** Both new keys are the plan's own (like row months): **not** left out of `monteCarloSeed` by
  name. `withoutInertListKeys` (`lists.js:208`) drops a loan's `startMonth` wherever it drops or lacks `startAge` (a
  revolving row, a start age at or below today's, a row an asset names, no start age), and drops `buyMonth` when
  `tenure !== 'rentThenBuy'`: an inert month changes no hash.
- A month means the calendar month of the plan year in which Partner A is that age (loan start ages and `buyAge` are
  Partner A's today).
- Engine helpers test validity, not presence: `rowStartMonth(loan)` (2..12, else 1) for a loan; `buyMonthOf` (below)
  for the purchase.
- Version badges: US V224 → V225, Canada V106 → V107, in Task 4's commit (the user-facing change). README feature list and
  the topic docs updated in that commit.
- Never commit the owner's real figures (public repo); tests use round invented numbers.

## Decisions this plan makes (owner's spec, filled in)

- **Which loans read a start month.** Only a fixed-term row with a future start (`loanStartYearOf(inputs, i) > 0`) that no
  other asset names (`assetNamingLoan(inputs, i) === null`): its loop starts in its start year at month
  `rowStartMonth(loan) - 1` (0-based) and runs `Math.ceil(term) * 12` payments, so its last year is partial. A row
  running now (no start age, or one at or below today's age) pays from the plan start month as PR 1 made it, and ignores
  a stored month; a row an asset names starts with the asset (asset dates have no months: spec non-goal) and ignores it.
  The UI shows the month select only where it is read.
- **What stays whole.** The borrowed cash (`borrowed`, `loanCash`) arrives whole in the start year, as one-time items
  do. Under `withdrawalTiming` the borrowed cash keeps the year's fraction `f` (PR 2's `fSurplus` treats `loanCash` so; an
  approximation, named in engine.md). `projectedExpense` keeps reading `payments[year]` (year 0: `fullYear0`): a year in
  which a later loan starts part-way shows its own partial payment, as a loan's last partial year already does.
- **The payoff month.** Each schedule (revolving included, for one object shape: below) records the year index and the
  1-based month of the last payment its monthly loop makes (`lastPayYear`, `lastPayMonth`; `null` with no payment). The
  payoff is that month when the balance at the horizon is below 1 and the last payment's year is at or before the
  projection's last year (`projectionLastYear(inputs)`, new in `spending-and-loans.js`: the rule the year loops use for
  their length, e.g. `Math.ceil(lifeExpectancyA − ageA)` and in a couple the larger with B's; read the loops and match
  them); otherwise "still owed" (no "paid off at age 110" beside a projection that ends at 95). An asset sale wins over
  the term: when the sale truncation zeroes the years from `endYear` and `endYear <= lastPayYear`, it sets
  `lastPayYear` / `lastPayMonth` to `null`, and the loan is paid off at the sale (no month: sales have none).
  `mortgageSchedule`'s `payoffYear` and `mortgageResultAges`'s `payoffAge` stay as they are; the text reads only the new
  fields, so its month and year come from one source.
- **One schedule shape.** The revolving branch of `loanSchedule` returns the same keys in the same order as the fixed
  branch (`lastPayYear` / `lastPayMonth` from `revolvingSchedule`'s `payoffMonth`, offset by the plan start month), so the
  `loans` array stays monomorphic for `loanYearPayment` (CLAUDE.md's one-shape lesson).
- **The purchase month (rent then buy).** `buyMonthOf(inputs, buyYear)`: 0 when `buyMonth` is not a valid 2..12 (today's
  path, PR 1's stub offset included), else `buyMonth`, raised to the plan start month when the purchase is in year 0 of a
  stub (`Math.max(buyMonth, planStartMonthOf(inputs))`): the **cash** month `b`. The **raw** month `b0` is `buyMonth`
  itself. They differ only when a year-0 purchase month falls before the plan start: the household owns from `b0` (the
  return says so) but the plan's cash, which starts at the plan start month, pays only from `b`; the down payment stays
  whole. The mortgage's loop starts at month `b - 1` of the buy year; its `fullYear0` / `fullInterest0` are the months
  from `b0 - 1` (`buildDeferredMortgage`'s new last parameter `fullOff`, default 0: the whole-year recompute runs when
  `off !== fullOff` and starts at `fullOff`; PR 1's path passes 0, so its doubles hold; with `b === b0` they are
  `payments[0]` / `interest[0]`).
- **The purchase year's housing** (both `housingForYear`s, only when `futureBuy.buyMonth !== 0` and
  `year === futureBuy.buyYear`), with `from` the first month the cash counts (the plan start month in year 0 of a stub
  when not `fullYear`, else 1):
  - cash: `rent × (b − from) / 12 + payments[year] + (maintenance × factor + propCosts) × (13 − b) / 12 + purchase cash`
    (Canada: the purchase cash net of the FHSA, as today);
  - the return, by the raw month: rent `rent × (b0 − 1) / 12` (US `rent`, Canada `rentPaid`; PR 1's rule that the
    months before the plan start count on the return), property tax `× (13 − b0) / 12` (US `propertyTax`, Canada
    `propertyTaxPaid`), US mortgage interest `interest[year]` (year 0 of a stub: `fullInterest0`, the months from `b0`);
  - `fullYear` (projectedExpense, the reserve sizing): `rent × (b0 − 1) / 12 + fullYear0 + costs × (13 − b0) / 12`;
  - in a stub year 0 the cash months add to the stub: `(b − m) + (13 − b) = 13 − m`.
  Every other year, and every plan without a buy month, takes today's code unchanged.
- **Kept yearly (named in engine.md and lists.md as approximations):** the purchase is priced at the start of the buy year
  (`homeValueAtPurchase`), whatever the month: an October purchase pays January's price, so the down payment, closing costs
  and mortgage are slightly low (the year-end home value is right either way; owner's call 2026-12-06: leave it); Canada's FHSA contributions stop
  at the buy year whatever the month (`canada/core/income/year-stages.js:290`); the borrowed cash of a later loan is
  whole and keeps the timing fraction `f`.
- **Display.** Partner A's age and the calendar year `CURRENT_YEAR + yearIndex` (`src/shared/core/inputs/current-year.js`),
  the month as `MONTHS` in `src/shared/core/format/stub-label.js` (export a `monthYear(calendarYear, month)` →
  `'Oct 2049'` there). Copy:
  - fixed-term loan row: `Paid off Oct 2049 (age 57)`; sold first: `Paid off at the asset's sale in 2040 (age 48)`;
    still owed: `Still owed at the end of the projection`; nothing to pay (no balance, or a later loan with no principal
    or term): hidden.
  - revolving row (the existing note gains the date): `Paid off in 2 years 10 months (Oct 2029, age 37), with $3,500 in
    interest.` — the first payment is in the plan start month (January without one), so the date is the
    `payoffMonth`-th month counted from it. Its other texts are unchanged.
  - mortgage (`#payoffHint`, tenure own): `Paid off Oct 2049 (age 57)`; `Mortgage remains after the projection` as today;
    no payment at all (no balance): `No mortgage balance`.
  - rent then buy (`#buyPayoffHint`): `Mortgage starts Jul 2031 (age 40); paid off Jun 2061 (age 70)` /
    `Mortgage starts Jul 2031 (age 40); remains after the projection` / cash: `Purchased for cash in Jul 2031 (age 40)`.
    The month shown is the purchase mortgage's first payment month, which the run returns (`mortgageResultAges`'s
    `buyCalMonth`): render never re-derives the buy year. Payoff dates on both hints come from `mortgageResultAges`'s
    `payoffYearIdx` / `payoffCalMonth` (`null` when still owed: "remains after the projection").
  The loan rows' note refreshes on list edits (`dynApplyVisibility`) and on every render (each planner's `render()` calls
  `dynApplyVisibility('loans')` where it writes `#payoffHint`), since the plan start month, Partner A's age, inflation and
  an asset's sale age move it.

## Review Focus

1. **A buy month before the plan start month in year 0** (buy at today's age in April, plan from July): no rent cash in
   year 0, three months of rent and nine of property tax on the return, the mortgage's cash from July (Task 3 test).
2. **A stored month that is not read** (a row running now, a revolving row, a row an asset names, no start age): figures,
   seed and fingerprint equal a row without it; the select is hidden (Task 1 and Task 2 tests, Task 4 Playwright).
3. **The extra monthly payment moves the payoff month** on a loan, the mortgage and the purchase mortgage (Task 2).
4. **An asset sale before the term ends** shows the sale line, not a payoff month after the sale (Task 2, Task 4).
5. **Historical, Monte Carlo and scenario runs**: a later loan re-priced in the year loop (`loanSchedule(ctx, i, …,
   loanRatio)`, US run-projection ~429, Canada ~157; only when `loanRatio !== 1`) keeps its month (Task 3 test through
   `runSourceFor` with an inflation spell).

---

### Task 1: The keys, their normalization and their hashes (both planners)

**Files:**
- Modify: `src/shared/core/inputs/lists.js` (`normalizeLists` loans ~78-93; `withoutInertListKeys` ~208)
- Modify: `src/shared/core/inputs/plan-start-keys.js` (`buyMonth: 'month'`, the independent month rule)
- Modify: `test_plan_start_month.js:164` (`props.slice(-11)` → `props.slice(-keys.length)`; recheck its `stateKeys`
  assertions at ~53, ~116, ~132, ~172 with `buyMonth` in the table)
- Test: `tests/unit/shared/loan-month-keys.test.js`

**Interfaces:**
- Produces: the stored keys of Global Constraints.

- [ ] **Step 1: Write the failing test** (each planner, through `w.setState` / the country's `normalizeState`):
  - loan `{ …CAR, startAge: 53, startMonth: 7 }` → `startMonth` `7`; `'7'` → `7`; `1`, `13`, `2.5`, `'x'`, `null` →
    absent; a revolving row with `startAge: 53, startMonth: 7` → absent; a fixed row without `startAge` → absent;
    `endMonth: 5` on a loan → absent.
  - `buyMonth: 7` → `7` with `tenure: 'own'` and `'rentThenBuy'`; `'7'` → `7`; `1`, `13`, `'x'` → absent; `planStartMonth`
    absent does not drop it.
  - `withoutInertListKeys`: a fixed row `{ startAge: 53, startMonth: 7 }` at `ageA: 50` keeps it; at `ageA: 55` (start age
    passed) and on a row an asset names (US) the month goes with the start age; `buyMonth` goes when `tenure !== 'rentThenBuy'`.
  - Seeds: `normalizeState` of a plan with `loans: [{ …CAR, startAge: 53 }]` has no `startMonth` and no `buyMonth` key;
    its `monteCarloSeed` equals that of the same plan with an inert month (`startMonth: 7` on a row whose start age has
    passed; `buyMonth: 7` with `tenure: 'own'`), and differs with `startMonth: 7` on the later row.
- [ ] **Step 2:** `npx vitest run tests/unit/shared/loan-month-keys.test.js` → FAIL.
- [ ] **Step 3:** implement as Global Constraints.
- [ ] **Step 4:** run → PASS; `npm run test:unit`; the new file alone and with `--sequence.shuffle`; `npm run analyze`;
  `npm run build && node tests/field_registry.js && node test_plan_start_month.js`.
- [ ] **Step 5: Commit** `Months PR 3: loan start month and buy month keys`

### Task 2: The schedules: start months and the last payment

**Files:**
- Modify: `src/shared/core/income/spending-and-loans.js` (`loanSchedule`, `mortgageSchedule`, `buildDeferredMortgage`,
  `futureHomePurchase`, `mortgageResultAges`; new `buyMonthOf`, `loanPayoffOf`)
- Modify: `tests/unit/us/named-loan.test.js:30` (the exact key list gains `lastPayYear`, `lastPayMonth`)
- Test: `tests/unit/shared/loan-months.test.js` (US-only cases skip on Canada; the check count per country)

**Interfaces:**
- Consumes: Task 1's keys.
- Produces:
  - `loanSchedule`, `mortgageSchedule`, `buildDeferredMortgage` results gain `lastPayYear` (year index or `null`) and
    `lastPayMonth` (1..12 or `null`): the last payment the loop made, `null` when it made none or a sale ended the loan
    first. `loanSchedule`'s revolving branch returns the same keys in the same order.
  - `buyMonthOf(inputs, buyYear) -> number` (0, or the effective month 2..12: Decisions).
  - `futureHomePurchase(...)` result gains `buyMonth` (`buyMonthOf(ctx.inputs, buyYear)`).
  - `projectionLastYear(inputs) -> number` (Decisions).
  - `loanPayoffOf(schedule, lastYear) -> null | { sale: true, year } | { sale: false, year, month }`, with `year: null,
    month: null` when still owed (Decisions); `null` when no payment was made and nothing is paid at a sale. A sale:
    `Number.isFinite(endYear) && endYear <= lastYear && payoff > 0`.
  - `loanPayoffFor(ctx, i)`: `loanPayoffOf(loanSchedule(ctx, i, loanHorizon(ctx)), projectionLastYear(ctx.inputs))`.
  - `futureHomePurchase(...)` result gains `buyMonth` (cash, `b`) and `buyMonthRaw` (`b0`; 0 without a month).
  - `mortgageResultAges` gains `payoffYearIdx` / `payoffCalMonth` (the reading schedule's `lastPayYear` / `lastPayMonth`
    under the still-owed rule: the purchase mortgage for rent then buy, else the mortgage; `null` for a cash purchase or
    no payment) and `buyCalMonth` (rent then buy: the purchase mortgage's first payment month, `b`, or without a buy month
    the plan start month for a year-0 purchase in a stub, else 1; `null` otherwise).

- [ ] **Step 1: Write the failing tests** (`inflation: 0`, `ageA: 50`, `lifeExpectancyA/B: 95`, 0% rates so every
  figure is exact):
  - `later loan from July`: `{ principal: 12000, rate: 0, term: 1, extra: 0, startAge: 52, startMonth: 7 }`: payments
    `[0, 0, 6000, 6000, 0]`, balances `[0, 0, 6000, 0, 0]`, `borrowed` `12000`, `lastPayYear` `3`, `lastPayMonth` `6`;
    `loanPayoffOf` → `{ sale: false, year: 3, month: 6 }`.
  - `extra moves the payoff`: the same with `extra: 1000`: payments `[0, 0, 12000, 0]`, last payment `(2, 12)`.
  - `month ignored where not read`: `startMonth: 7` on a row with `startAge: 50` (runs now), and (US) on a row an asset
    bought at 52 names: the schedule `toStrictEqual`s the same row without the month.
  - `runs now from the plan start`: `planStartMonth: 11`, `{ principal: 24000, balance: 24000, rate: 0, term: 2 }`:
    last payment `(2, 10)`; without the plan start month: `(1, 12)`.
  - `still owed`: `startAge: 80, term: 50, principal: 60000` → `{ sale: false, year: null, month: null }`.
  - `sold first` (US): an asset bought at 51, sold at 53, naming a 0% 36000 loan over 3 years → `{ sale: true, year: 3 }`.
  - `mortgage`: `tenure: 'own', mortgage: 24000, mortgagePrincipal: 24000, mortgageRate: 0, mortgageYears: 2,
    extraPrincipal: 0` → last payment `(1, 12)`; `extraPrincipal: 1000` → `(0, 12)`; `planStartMonth: 11`, no extra →
    `(2, 10)`. `mortgageResultAges(...).payoffMonth` reads it.
  - `purchase from July`: `tenure: 'rentThenBuy', buyAge: 52, buyMonth: 7, homeValue: 150000, buyPriceBasis: 'budget',
    buyDownPct: 20, buyClosingPct: 0, buyTerm: 10, mortgageRate: 0, buyExtraPrincipal: 0`: `buyMonth` `7`;
    `buySchedule.payments[2]` `6000`, `[3]` `12000`, `[12]` `6000`, last payment `(12, 6)`; `buyExtraPrincipal: 1000` →
    last payment `(7, 6)` (2000 a month: 60 payments from July of year 2).
  - `buy month clamp`: `buyAge: 50, buyMonth: 4, planStartMonth: 7` → `buyMonth` `7`, `buyMonthRaw` `4`, `payments[0]`
    `6000`, `fullYear0` `9000`; `buyMonth: 9, planStartMonth: 4` → `9`, `9`, `fullYear0` `4000`.
  - `projection end`: `ageA: 50, lifeExpectancyA: 95` (single), a loan starting at 90 over 10 years → still owed (its
    last payment is past year 45, inside the 70-year horizon).
  - `revolving shape`: a revolving and a fixed schedule have equal `Object.keys`.
  - `no month`: with `buyMonth` `1`, `13` or absent, and a loan `startMonth` `1` or absent, the schedules `toStrictEqual`
    each other (the golden suite and the PR 1 / PR 2 suites guard today's doubles).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.** In `loanSchedule` the offset becomes
  `s === 0 ? (m !== 0 ? m − 1 : 0) : asset === null ? rowStartMonth(loan) − 1 : 0`, the inner loop starts at it when
  `year === s` (identical to today's `year === 0` for `s === 0`), and the whole-year `fullYear0` recompute runs only for
  `s === 0 && off !== 0`. `buildDeferredMortgage` takes a last parameter `fullOff = 0` (Decisions: the whole-year recompute
  runs when `off !== fullOff`, from `fullOff`). `futureHomePurchase` passes `off = b !== 0 ? b − 1 : (PR 1's)` and
  `fullOff = b0 !== 0 ? b0 − 1 : 0`. The last-payment fields are two `let`s set inside each loop; the sale truncation
  clears them (Decisions). Update the functions' comments.
- [ ] **Step 4:** run → PASS; `npm run test:unit`; `npm run build && node tests/golden.js` (unchanged);
  `node tests/bench_runs_interleaved.js --warm-analysis` within noise of the base branch.
- [ ] **Step 5: Commit** `Months PR 3: loan and purchase start months in the schedules, the last payment`

### Task 3: The purchase year's housing and the runs (both planners)

**Files:**
- Modify: `src/us/core/income/year-stages.js` (`housingForYear`), `src/canada/core/income/year-stages.js` (`housingForYear`)
- Test: `tests/unit/us/loan-months-run.test.js`, `tests/unit/canada/loan-months-run.test.js`

**Interfaces:**
- Consumes: Task 2's `futureBuy.buyMonth`, `planStartMonthOf`.
- Produces: rows whose `housing` and `loanPayment` follow the months; no new row keys.

- [ ] **Step 1: Write the failing tests** (each planner; `inflation: 0`, growth rates 0, `rent: 1000`,
  `propertyTax: 1200`, `homeInsurance: 0`, `maintenance: 2400`, a purchase as Task 2's with `buyMonth: 4`, `buyAge: 52`):
  - `housingForYear` in the buy year: housing `3000 + 9000 + 3600 × 9 / 12 + purchase cash` (`2700` for the costs); the
    return's rent `3000`, property tax `900`; the year before: `12000`, rent; the year after: whole-year owning.
  - stub, `buyAge: 50, buyMonth: 4, planStartMonth: 7` (cash from July): rent cash `0`, return rent `3000`, payments
    `6000`, costs `1800`, property tax `900`; `buyMonth: 9, planStartMonth: 4`: rent cash `5000`, return rent `8000`,
    costs `1200`, property tax `400`.
  - `fullYear` (projectedExpense) in buy year 0 with `buyMonth: 9` and no plan start month: `rent × 8 / 12 +
    payments[0] + 3600 × 4 / 12`.
  - run: a later loan from July (Task 2's) gives `rows[2].loanPayment` `6000`, `rows[3].loanPayment` `6000` and
    `rows[2].loanCash` `12000` (both planners). Through `runSourceFor` with an inflation spell on a 0% plan
    (`{ kind: 'inflation', spell: { age: 50, years: 1, inflation: 25, … } }`: price factors 1, 1.25, 1.25, the loan's ratio
    at year 2 is 1.25): `rows[2].loanCash` `15000`, `rows[2].loanPayment` `7500`, `rows[3].loanPayment` `7500`.
  - no month: rows of a rent-then-buy plan with `buyMonth: 1` `toStrictEqual` those with it absent.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement the purchase-year branch of Decisions in both functions, behind
  `futureBuy.buyMonth !== 0 && year === futureBuy.buyYear`, placed before the existing owning return.
- [ ] **Step 4:** run → PASS; `npm run test:unit`; `npm run build && node tests/golden.js`; `node tests/engine_purity.js`;
  `node tests/survivor_symmetry.js`.
- [ ] **Step 5: Commit** `Months PR 3: the purchase year splits rent and owning by the buy month`

### Task 4: The controls, the payoff lines, copy and docs (both planners)

**Files:**
- Modify: `src/shared/core/inputs/dyn-fields.js` (a `DYN_LOAN_MONTH_FIELD` and a `DYN_LOAN_PAYOFF_NOTE`, both
  exported; `revolvingLoanNote` gains the date), `src/us/core/inputs/dyn.js`, `src/canada/core/inputs/dyn.js` (the
  month after `DYN_LOAN_START_FIELD`, the payoff note after `extra`)
- Modify: `src/shared/core/format/stub-label.js` (`monthYear`)
- Modify: `src/shared/ui/inputs/plan-start-inputs.js` (a `'month'` select synced by its key)
- Modify: `src/us/index.html`, `src/canada/index.html` (the `buyMonth` select beside `#buyAge`; the version badges)
- Modify: `src/us/ui/results/render.js:130-148`, `src/canada/ui/results/render.js:85-103` (the hints;
  `dynApplyVisibility('loans')`)
- Modify: `README.md`, `CLAUDE.md` (the sanctioned-writes line), `docs/architecture/lists.md` ("Loan schedules"),
  `docs/architecture/engine.md`, `docs/architecture/inputs-and-ui.md`, `docs/architecture/test-inventory.md`
- Test: `test_loan_months.js` (root Playwright); update the revolving note literals in
  `tests/unit/shared/revolving-loan.test.js:242-245` and `test_revolving_debt.js:72`; a Vitest case for
  `monthYear` and `loanPayoffNote` in `tests/unit/shared/loan-months.test.js`

**Interfaces:**
- Consumes: Tasks 1-3. The note builds its schedule with the country's `storeContext` (`#country/core/seam-storeContext`;
  US with `{ withPlan: false }`) and calls `loanPayoffFor(ctx, i)`; a row not in `state.loans` (`indexOf` −1: tests pass
  raw rows) gives `{ text: '', warn: false }`.
- Produces: `monthYear(calendarYear, month) -> string`; `loanPayoffNote(item) -> { text, warn: false }`.

- [ ] **Step 1: Write the failing tests.**
  - Vitest: `monthYear(2049, 10)` is `'Oct 2049'`; `loanPayoffNote` of Task 2's later loan from July is
    `` `Paid off Jun ${CURRENT_YEAR + 3} (age 53)` `` (`CURRENT_YEAR` read from `current-year.js` in the test); the sold
    loan `` `Paid off at the asset's sale in ${CURRENT_YEAR + 3} (age 53)` ``; still owed: `Still owed at the end of the
    projection`; a row with no balance: `''`; a raw row not in the list: `''`. The revolving literals gain `` ` (${monthYear(…)}, age …)` `` computed from
    `CURRENT_YEAR`, with and without `planStartMonth: 11`.
  - Playwright `test_loan_months.js`, US and Canada: add a fixed-term loan; the month select (`#loan0StartMonth`) is
    hidden with a blank start age, with a start age at today's age and on a revolving row, shown with a later one; choosing
    July sets `state.loans[0].startMonth === 7` (a `__test_` state read) and, on a 0% loan, `fireProjectionRows` payments
    in the start year exactly half of January's (`__test_flushRender()` after each edit); the payoff note matches
    `/^Paid off [A-Z][a-z]{2} \d{4} \(age \d+\)$/` and changes when `extra` rises; rent then buy: `#buyMonth`'s blank
    option stores no `buyMonth`, July stores `7` and changes `fireProjectionRows[buyYear].housing`; `#payoffHint` and
    `#buyPayoffHint` match the Decisions' patterns; export then import keeps both keys; at 390×844 `scrollWidth >
    clientWidth` stays false.
- [ ] **Step 2:** `npm run build`, run → FAIL.
- [ ] **Step 3: Implement.** `DYN_LOAN_MONTH_FIELD` is `dynRowMonthField('start', 'In the start age\'s year')` with
  `showIf: (it) => it.type !== 'revolving' && namedByAsset(it) === null && loanStartsLater(it)`. The payoff note's
  `showIf` is `isFixedTermLoan`. The `buyMonth` select: label "Buy month", `<small>` "In the buy age's year; rent stops
  then", blank option "January", then February..December (values 2..12). README: the loan start month, the purchase
  month, the payoff lines. lists.md "Loan schedules": the start-month offset, `lastPay*`, `loanPayoffOf`, the purchase
  year's split. engine.md: the purchase year's housing and the whole borrowed cash under the timing fraction.
  inputs-and-ui.md: `buyMonth` in the set-only table, the loan row's month, the render-time refresh of the loan notes.
  test-inventory.md: the new tests. Badges US V225, Canada V107. `npm run analyze`.
- [ ] **Step 4:** `npm run build`; `node test_loan_months.js`, `node test_revolving_debt.js`,
  `node test_plan_start_month.js`, `node test_row_months.js`; `npm test`; `npm run test:ui`.
- [ ] **Step 5: Commit** `Months PR 3: loan and buy month selects, payoff lines, copy and docs (US V225, Canada V107)`
