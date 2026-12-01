# Add-as-you-go lists, spending tiers, children and loans

Read before touching a DYN list (loans, income streams, one-time income, extra and lump expenses, spending tiers, children), `normalizeLists`, or the loan schedules.

Related: [self-employment.md](self-employment.md), [inherited-accounts.md](inherited-accounts.md), [us-federal-tax.md](us-federal-tax.md), [inputs-and-ui.md](inputs-and-ui.md), [us-health.md](us-health.md), [canada-benefits.md](canada-benefits.md), [us-accounts.md](us-accounts.md), [magi-iteration.md](magi-iteration.md).

## The lists

## Add-as-you-go lists (loans, extra income, extra expenses, one-time items)

`state.loans`, `incomeSources`, `oneTimeIncome`, `extraExpenses`,
`lumpExpenses` (and `children`, below) are arrays that **default to `[]`** (cap `LIST_MAX = 10`);
the old fixed slots and the `otherLoansEnabled`/`otherIncomeEnabled` master
flags are gone. All five render from one generic DYN block (specs per list,
`renderDynList(name)`, delegated input/change/click handlers) — add a field
by editing the spec, not by hand-writing HTML. Ids are `<prefix><index><Field>`
(e.g. `extraExp0Amount`, `lumpExp0RepeatEvery`). Growth model: items have
`followGrowth` (true = income growth for income, inflation for expenses) or
their own `growth` %; `itemGrowthFactor()` applies it from today, and the
historical engine substitutes its actual-inflation `factor`. Age windows use
Partner A's age. `lumpExpenseHits(e, age)` handles repeat-every/until.
Lump expenses are subtracted out of guardrail needs, `firstWithdrawal`, and
`bondTarget` sizing. `normalizeLists()` (called from `normalizeState`)
migrates legacy saves: flag present+off → list dropped; flag on → only
configured loans / `enabled` streams kept, legacy income streams pinned to
`followGrowth:false, growth=inflation` so old projections reproduce exactly.
`flat: true` on `oneTimeIncome`/`lumpExpenses` makes `itemGrowthFactor` return
1 (and one-time income skip `factor`) — the amount is exact dollars at that
age; the growth fields hide via `showIf`. The old Bridge / part-time income
section (`bridge*` fields) is removed; `normalizeLists()` converts a saved
`bridgeEnabled` plan into income streams (start clamped to that partner's
retirement age, Partner B's window shifted into Partner A's age) and deletes
every `bridge*` key — note `normalizeState` spreads unknown keys, so any
retired field must be deleted explicitly or it re-migrates on every load.

**Row names.** Every row of the six lists (not children) carries an optional `name`: a string, trimmed, at most
`LIST_NAME_MAX = 40` characters, `''` when blank (`normalizeLists` keeps it; a missing or non-string value becomes `''`; the bridge
migration writes `''`; the US stream and lump normalizers spread `...x`, so they carry it). The first field of each spec is
`{ key: 'name', kind: 'text', label, placeholder }`; `dynFieldHtml` renders a `text` kind as a `maxlength=40` text box, and
`listRowLabel(spec, item, i)` (`dyn-fields.js`) builds the row header (`Loan 2 · Car`). `list-titles.js` holds the pure
`LIST_ROW_TITLES` (both `dyn.js` files use it for `rowTitle`) and `itemLabel(listKey, item, i)` (the name, else the title), which
the cash-flow diagram uses to label bands. The text is shown only through `textContent` or `escapeHtml`. A name changes no number, so
`monteCarloSeed` and the US stored-plan `fingerprintJson` hash `withoutListNames(...)` (`lists.js`): old saves and named saves hash
alike. Editing: the name box is the one list field whose `input` writes state, header and autosave with no render (the others call
`scheduleRender()`), and whose `change` writes the trimmed value and renders only while `#sankeyCard` is open.

## Income streams, owner and kind

**Income streams, owner and kind (US, E1b).** A stream row also carries `owner` ('A'/'B'), `kind` ('other' = Not earned /
`'wages'` = W-2) and a contribution panel (`contribute`, `deferralType`, `deferralPct`, `matchPct`, `afterTaxPct`, `personalPct`),
normalized by the US-only `normalizeUsStreams(s, raw)` (`src/us/core/inputs/list-rules.js`; the shared `normalizeLists`
keeps only the common keys, so these are read from `raw`, aligned to the filtered list; anything but a literal `'B'` / `'wages'` /
`true` / `'roth'` is the legacy meaning). Canada's streams are unchanged until E1-CA. The shared list renderer
(now `src/shared/core/inputs/dyn-fields.js`) has a `kind: 'select'` field (`options: [[value, label], ...]`). `streamAmountsForYear(streams, yearCtx, out)`
(pure, scratch `STREAM_OUT`, just above `listAmountsForYear`) splits the year's streams: owner A in single-person mode, the window
tested on the owner's age, W-2 skipped once the owner is dead, not-earned moved to the survivor's bucket; `total` is the old
`extraIncome` sum bit for bit and stays the cash figure. `buildTaxProfile` takes `streamWagesA/B` (added to the owner's wages, less
the traditional contributions in `streamWageCutA/B`) and `streamOtherA/B` (not earned); the profile carries `extraA` / `extraB`
(replacing `extraIncome`), and `taxFor` puts each on its owner's return (the two-filer branch gives B's return `extraB`).
`payrollTax` takes `streamWagesA/B` so the Social Security base and the Additional Medicare threshold are shared with the salary.
`streamPlanContributions` (just above `retirementContributions`) fills contributing W-2 streams after the salary, against
per-person deferral / catch-up / IRA rooms (what the salary left) and per-stream annual-additions room; see the spec
(`docs/superpowers/specs/2026-10-08-e1b-income-streams-design.md`) section 5.4. Every added term is an exact 0 for a legacy save, so
existing snapshots did not move. Tests: `tests/income_streams.js`, `tests/stream_contributions.js`, `test_income_streams.js`.

## One-time income

**One-time income (US, E1d; spec `docs/superpowers/specs/2026-10-09-e1d-one-time-income-design.md`).** A `oneTimeIncome` row also
carries `kind` (`'free'` default = tax-free, `'wages'` = severance or bonus with payroll tax, `'ordinary'` = no payroll tax, `'gain'` =
long-term gain), `owner` ('A'/'B'), `gainPct` (the taxable share of a gain, 0-100, default 100) and `activeBusiness` (the gain leaves
net investment income but stays in MAGI), normalized by the US-only `normalizeUsLumps(s, raw)` (read from the raw save and aligned like
`normalizeUsStreams`; anything unknown is the legacy meaning, tax-free for Partner A). `lumpAmountsForYear(lumps, yearCtx, out)` (pure, scratch
`LUMP_OUT`, just below `streamAmountsForYear`) reads the rows defensively (a raw row loaded through `Object.assign` with no `kind` is tax-free,
any owner but `'B'` is A, a non-number `gainPct` reads as 100 and a boolean `true` reads as 1; hand-edited saves only), puts owner A in single-person mode, treats the owner as dead from the death year
on (a dead owner's wages or ordinary lump goes to the survivor as ordinary income with no payroll tax; a dead owner's gain is tax-free), sends a
gain's basis to `taxFree`, and sums the taxable part in `flowTotal`, the one gate (a lump year is `flowTotal > 0`). `oneTimeAmount` =
`taxFree` (today's cash path, `bal.cash += oneTimeAmount`, bit for bit); taxable lumps join the year's `wages` (so they pay their own tax
inside the flow). Wages lumps reach the owner's return and payroll through `streamWagesA/B` (also the self-employment Social Security wage
base, `ssWagesA/B`), ordinary lumps through `streamOtherA/B`; neither makes a retirement contribution. Gains ride the profile: `lumpOn`,
`lumpGainA/B`, `lumpGainNoNiitA/B` (both `buildTaxProfile` literals always carry them, the survivor remap moves B's into slot A; read only
under `lumpOn`): `taxFor` adds them inside each branch (joint and one-person: to `gains`; two filers: to each return's own `gainA/B`; the NIIT
leaves out the no-NIIT part from net investment income only), `returnMagis` appends each owner's gain, and `magiBase0` and `row.income`
include them. Guardrails: a lump year records no guardrail withdrawal and no `firstWithdrawal`, and clears `prevPortfolio` after its own step,
so the next year holds the multiplier. The trace carries `guardrails`, `firstWithdrawal` and `forcedPass`. Tests: `tests/lump_income.js`,
`test_lump_income.js`.

## Spending tiers

`state.spendingTiers` is a sixth DYN list (ids `tier<i>…`): amount, startAge,
endAge, followGrowth/growth. `baseSpendingNominal(age, year, factor, incomeFactor)`
is the single place both engines (and `projectedExpense`) read household
spending (`projectedExpense` also adds each year's `loanSchedules().payments`, the Loans list's scheduled payments, as its last term) — the active tier that started latest wins (ties: first in list),
else `state.spending * factor`. Legacy five-slot saves (`enabled`/`age`) are
migrated in `normalizeLists()` as open-ended (end 120) inflation-following
changes, which reproduces the old projections exactly. Additional expenses
(`#extraExpensesGroup`) is `data-cat="spending"`; one-time expenses, other loans and the pre-retirement healthcare group are
also `spending`; additional income is `income`; `extra` keeps survivor planning.

## Income changes (US only)

`state.incomeChanges` is a DYN list (ids `incChg<i>…`; container `#incomeChangeFields`, `DYN.incomeChanges` in `src/us/core/inputs/dyn.js`;
Canada has none, `tests/unit/canada/income-changes-absent.test.js`). A row is `{ name, owner, unemployed, amount, benefitWeekly, weeks,
startAge, endAge }`; `normalizeUsIncomeChanges` (`src/us/core/inputs/list-rules.js`, cap `LIST_MAX`) keeps `owner` `'A'` or `'B'`, `unemployed`
only when literally `true`, `amount` and `benefitWeekly` at 0 or more, `weeks` a whole number 0-52 (default 26), `startAge` a whole age 0-120
(whole, because the benefit is paid at `age === startAge`) and a blank `endAge` as 120 (open-ended). `amount` is kept while Unemployed is
ticked (unticking restores it) and the engine ignores it then. The row's fields are the `name`, the owner (hidden for a single person), the
Unemployed box (which hides the pay box and shows the benefit boxes), the new yearly pay, the weekly benefit (`benefitWeekly`, defaulting when
the row is added to about half of Partner A's weekly pay, capped at $600, 0 when self-employed), the weeks, and the start and end ages,
the partner's own age (a new row starts at Partner A's age + 1). Both defaults come from `incomeChangeDefaults(p)` in the US `dyn.js`; a
switch of owner (the owner field's `onSet`, below) moves the start age and the benefit to the new owner's defaults, each only while it still
holds the previous owner's default, so a typed value stays. `endAge` is an `int` number field with `blankTo: 120` (open-ended) and `startAge`
one with a `blankTo` function giving the owner's age + 1 (Partner A's for a single person), so a cleared start box never makes the change apply from age 0; on `change` the box shows that value. A note appears when the start is at or past the owner's retirement age (no effect).

`src/us/core/income/income-changes.js` holds the helpers. `activeIncomeChange(inputs, p, age)` is the owner's row active at that partner's age
(start through end, inclusive) that started **latest** (the spending tiers' rule; a tie goes to the first row), `null` when none or when the
list is missing (a hand-built test profile). `basePayAt(inputs, p, age)` is 0 for an Unemployed row, the row's `amount` otherwise, else
`incomeA` / `incomeB`; `unemploymentBenefitAt(inputs, p, age)` is `benefitWeekly * min(52, weeks)` at the Unemployed row's `startAge`, else 0.
**First-year rule:** the benefit is paid only in the year the partner's age equals the row's `startAge`, so a row that has already started
(start age at or below the age now) pays no benefit. The engine multiplies it by the year's price level and pays it only while the partner is
working (under the death-clamped retirement age), as not-earned income on that partner's slot (`streamOtherA/B`), also in `row.wages`;
the row carries `unemploymentBenefit` / `unemploymentBenefitA` / `unemploymentBenefitB` only in a year that pays one. Base pay is read
through these helpers ([engine.md](engine.md)); the field, the summary, the report, the wizard and the guidance read `incomeA` / `incomeB` directly.
Health coverage and the tax treatment: [us-health.md](us-health.md). The key is in `monteCarloSeed` and the plan optimizer's `fingerprintJson`
(a list that is empty adds nothing to either), and `tests/unit/us/income-changes.test.js` covers the helpers and the engine.
A single person's Partner B row counts as Partner A's (`activeIncomeChange` reads `(inputs.singlePerson ? 'A' : r.owner)`, the rule income streams and lumps follow); survivor periods keep `singlePerson` false, so the survivor remap is unaffected.
Test: `node test_dynamic_lists.js`.

## Children

`state.children` is a seventh DYN list (ids `child<i>BirthYear` / `child<i>Student`; group `#childrenGroup`,
`data-cat="profile"`, inside the shared `spendingTiersGroup` partial (`src/shared/partials/`); its copy lives in each
planner's `DYN.children` spec, so Canada's note says it feeds the Canada Child Benefit, the Canada Groceries and Essentials Benefit and the provincial child benefits). A row is `{ birthYear, student }`;
`normalizeLists` (shared) clamps the year to the **fixed** bounds `CHILD_BIRTH_YEAR_MIN/MAX` (1950-2100, never
relative to the clock, so a saved year cannot drift on reload), drops rows without a usable year, and keeps
`student` only when literally `true`. An optional `joinYear` (E2, adoption; the row's "Joins the household in" field) is
kept by `normalizeLists` only when it is a year (same fixed bounds) later than the birth year, otherwise the key is left
off, so a legacy row keeps its exact shape; `dependentsInYear` and the US `hasChildAtMost` (the Medicaid child-13 test,
the one reader that loops over `inputs.children` itself, `hasChildAtMost(inputs, taxYear, maxAge)`) skip a child while `c.joinYear > taxYear` (a missing key
compares false), so a joined child counts for its whole join year and its age stays `taxYear - birthYear`. The field
uses the shared list renderer's opt-in `blank: true` / `placeholder` number options (`src/shared/core/inputs/dyn-fields.js`: a missing
value shows an empty box; clearing the box deletes the key; the third opt-in, `blankTo: n`, makes a cleared box read as `n` instead of deleting the key or reading 0: the income changes' end age uses `blankTo: 120`, open-ended, in `src/shared/ui/inputs/dynamic-list-editing.js`; `blankTo` may also be a function of the row, as the income changes' start age uses it). A select or check field may also carry `onSet(item, prev)`, called after a change of value (never for a typed box); it may change other values of the row and returns true to redraw the row's boxes, the focus returning to the field (the income changes' owner). Nothing is adjusted for children automatically (spending stays the
user's). `dependentsInYear(inputs, taxYear)` (shared, now in `src/shared/core/inputs/lists.js`, takes a CALENDAR year; the US
engines pass `taxYearOf(ctx, yearIndex)`) returns `{ age, student, qualifyingChild }` per child born by then, with
`age = taxYear - birthYear` (a birth year counts as age 0 for the whole year). `qualifyingChild` is the
federal rule: `age <= 18`, or `age <= 23` for a full-time student; each credit applies its OWN cutoff to `age`
(the Child Tax Credit is `age <= 16`; the child-care credit would be `age <= 12`). Qualifying relatives and
disabled-at-any-age children are not modeled. `dependentsInYear` returns a shared frozen empty array when there
are no children (hot path; do not mutate the result). **US plumbing:** `buildTaxProfile` puts
`profile.dependents` on every profile (including the survivor remap: children stay with the surviving
parent), and `acaHouseholdSize(ctx, singlePerson, isSurvivorPeriod, yearIndex)` (adults plus qualifying children)
feeds both `acaNetCost` (via `healthcareCost`) and the 400%-FPL guard in `conversionMagiCeiling`, so cost and
guard cannot drift apart. Profiles built elsewhere (the Roth solver and optimizer literals) have no
`dependents`: a consumer must treat a missing list as none. Canada reads it through `dependentsInYear(ctx.inputs, ctx.taxYear + year)` for the income-tested
benefits (7L: the Canada Child Benefit, the Canada Groceries and Essentials Benefit and the provincial child
benefits); no Canadian tax credit uses it. Tests: `tests/child_dependents.js` (in `npm test`), `test_children.js`.
Test: `node test_dynamic_lists.js`, `node test_spending_and_fi_widgets.js`.

## Loan schedules

- `mortgageSchedule()` / `loanSchedules()` — compute a fixed level monthly
  payment via `mortgagePayment(principal, annualRate, years)` from the
  **original** principal and term, never from the current balance and
  years-remaining (a real loan's payment doesn't shrink just because extra
  principal was paid down). Downstream code reads `schedule.payments[year]`/
  `schedule.balances[year]`, never `state.mortgage*`/`loan.term` directly.
  `annualRate` is a fraction: every caller passes `pct(rate)` (the inputs hold
  percent). Until V164/V71 `loanSchedules()` and the "Other loans" group summary
  passed the raw percent, so a 6% loan was amortized at 600% and paid off in
  year 0 (`tests/unit/shared/loan-schedule.test.js`).
- **Revolving rows (feedback B3, US V182 / Canada V86).** A loan row carries `type` (`'amortized'`, the default and anything
  `normalizeLists` does not recognize, or `'revolving'`: a credit card or line of credit), `minPct` (default 2, 0-100),
  `minFloor` (25) and `payment` (0; feedback B5: a revolving row with all three at 0 is stored with `minPct` 1, and
  `revolvingSchedule` reads a live 0/0/0 row the same way, returning `floored: true`, which the row note names), after the old keys (`fingerprintJson` and `impactKey` stringify unsorted, so the old
  keys keep their order). A revolving row's schedule is `revolvingSchedule(loan, months)` (`spending-and-loans.js`): each
  month the balance accrues `pct(rate) / 12`, then pays `min(owed, max(payment, min(owed, max(owed * pct(minPct), minFloor))))`;
  one APR for the whole run, no new charges (they are spending), the payment nominal. `loanSchedules` keeps only its
  `{ payments, balances }` (years 0 to the longer partner's horizon, never fewer than 71, as an amortized row; until B5 both
  kinds stopped at year 70, so a longer plan lost its balance), so every reader (the year's payment, the death-year payoff, the
  row's `loanBalance`, the Sankey, CSV and report) is unchanged. A missing key reads as the normalizer's default (raw rows in
  `tests/snapshot.js` and the Sankey tests), and every dispatch tests `type === 'revolving'`. The fields: the shared
  `DYN_LOAN_TYPE_FIELD` and `DYN_REVOLVING_FIELDS` (`dyn-fields.js`, spread into both `dyn.js` loan specs; the fixed-term
  fields' `showIf` is `isFixedTermLoan`), and a `kind: 'note'` line, `revolvingLoanNote(item)` (the payoff time and interest
  over 100 years, or a `warn` line when the first payment does not cover the month's interest). A note is a `<p class="dyn-note">`,
  not a `.field` and not an input, so neither field search nor the edit handlers see it. `dynApplyVisibility` refreshes each
  note and each row header on every list edit, typing included: row-local text like the name box's header, not a render (do
  not move it into the render). `LIST_ROW_TITLES.loans(i, item)` titles an unnamed card "Card or credit line N" (header,
  Sankey band and sub-label, remove button, undo text). The hashes: `withoutInertListKeys` (`lists.js`) drops the names and a
  fixed-term row's four revolving keys, so the Monte Carlo seed, the US stored-plan fingerprint and the guidance memo key of a
  save with a fixed-term loan are what they were before B3. An older build loading a newer save reads a card as a term-0 loan
  (no payments). Tests: `tests/unit/shared/revolving-loan.test.js`, `test_revolving_debt.js`.
- **Survivor years.** `loanPaymentForYear` pays every other loan's remaining
  balance (the schedule's balance at the end of the year before) as a lump sum in
  the death year and charges nothing after it, so the rows' `loanBalance` (which
  `total` subtracts) is 0 when `isSurvivorPeriod` (`year >= deathYear`), in both
  `runProjection`s. Until V183/V87 it kept summing `l.balances[year]` from the death
  year on, as if the payments continued, which understated net worth and the estate
  (`tests/unit/shared/survivor-loan-balance.test.js`). The mortgage is not paid off.
- **A start age (PR 6, US V216 / Canada V102).** A fixed-term row may carry `startAge` (Partner A's age). The key is absent by
  default and stays absent (`normalizeLists` keeps it only as a finite number, rounded, clamped 0-120, after `payment`; the
  box is `blank: true`, so emptying it deletes the key). `loanStartYear(loan, ageA)` is 0 for a revolving row (a card gets no
  start age: it has no principal, and a future card balance is spending; the spec allowed both kinds), a row without the key, or
  one at or below today's age: that row runs from its remaining balance exactly as before. A future row (start year s > 0) owes
  nothing before s and borrows `principal × (1 + inflation)^s` (today's dollars, owner's decision 2026-11-30) at the start of s;
  principal 0 or term 0 borrows nothing. `loanSchedule(ctx, i, last, ratio)` builds one row (`loanSchedules` maps it over
  `loanHorizon(ctx)`); each schedule is `{ payments, balances, startYear, borrowed }` for both kinds. **Re-pricing:** a path run
  (historical, Monte Carlo, market scenario) re-prices a future row in its start year by the run's price level over the plan's
  (`factor / (1 + inflation)^s`), as the rent-then-buy purchase is: both year loops replace `loans[i]` and record the ratio in a
  per-run `loanRatios` array that every row carries (null until a loan is re-priced; one row shape). `makeProjectedExpense` gets
  a copy of the plan-priced list, so the ladder and the FI figures stay plan-priced. **The cash:** `loanPaymentForYear` returns
  `{ loanPayment, loanCash }`; `loanCash` (the rows' `loanCash`) enters the year's flow after the 162(l) carry (US: `flow +=
  loanCash` after `flowOwn`; Canada: `flow = flowOwn + loanCash`), so it pays for what it was borrowed for (a one-time expense)
  before anything is drawn; the guardrail and `firstWithdrawal` records read `flowOwn` (Canada records a year the cash turned
  into a surplus from `flowOwn` too), and so does the US `lambdaOf`; it is never income or MAGI. **Death:** none is borrowed
  from the survivor period's death year on, so a loan due to start then never starts (its schedule is 0 before s, so the
  death-year payoff is 0; the year-0 branch reads the row's balance only for a start year of 0). One per-loan rule,
  `loanYearPayment(ctx, l, i, year, deathYear, isSurvivorPeriod)`, serves `loanPaymentForYear` and both Sankey columns.
  **Display:** the cash-flow chart counts `loanCash` in "Wages & other income" (and `excessRmd` subtracts it); the Sankey shows
  a "Borrowed" Other inflows item per loan (its sub-label the loan's name) and rebuilds each schedule with `row.loanRatios`;
  CSV "Borrowed". **UI:** "Starts at age" (`DYN_LOAN_START_FIELD`, placeholder "Now"); "Remaining balance" hides while
  `loanStartsLater(it)`; `DYN_LOAN_STARTED_NOTE` warns while a future loan has no principal or term, and when a start age has passed with no balance entered (both in
  `dyn-fields.js`, which reads the store for Partner A's age). `syncControls` re-renders the loan list in both planners, so a
  change of Partner A's age refreshes both. Hashes: `withoutInertListKeys` drops a revolving row's `startAge` and a fixed-term
  row's start age at or below today's age, so an old save hashes as before. Tests: `tests/unit/shared/loan-start-age.test.js`,
  `loan-start-age-run.test.js`, the Sankey and cash-flow-balance suites' future-loan cases, `test_loan_start_age.js`.
