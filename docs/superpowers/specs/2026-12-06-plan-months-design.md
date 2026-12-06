# Months: a plan start month and month-dated rows — design

Status: approved by the owner 2026-12-06. Both planners. Plans: PR 1 (plan start month, income before the plan start) first.

## Intent

The engine is yearly and every date is a whole age, so year 1 is always a full calendar year. A plan made in
December after ten months of unemployment counts twelve months of salary, savings, contributions and spending
that never happen: the balances entered are today's, so ten of those months are already behind them. Rows that
start or stop part-way through a year (a job starting in November, a side income ending in April, a loan whose
first payment is in September) have the same problem in their first and last years.

The fix: an optional month on the dates that matter, turned into a fraction of the year's full value. The engine
stays yearly.

## Goals

- An optional **plan start month**. Year 1 counts its flows only from that month.
- An optional **income earned before the plan start**, per partner, shown only when a plan start month is set: it
  counts on year 1's tax return and adds nothing to cash or the accounts.
- Optional **start and end months** on income changes (US) and side income (the recurring income list, both planners).
- An optional **start month** on loans and mortgages. A loan's **end month is computed**, from its term and its extra
  monthly payment, and shown on the row; it is not an input.

## Non-goals

- **No payment lag.** A job starting in September is counted from September, not from the first paycheck in
  October. The owner judged the timing effect negligible (it moves one month of pay's growth).
- **No months on** expenses, spending tiers, one-time income or expenses, other asset purchases and sales, retirement,
  Social Security or pension starts. They keep whole years for now.
- **No monthly engine.** Tax, ACA, IRMAA and the MAGI iteration stay yearly.
- **No early-payoff month** for a loan.
- **No birth month.** Ages stay whole.

## Anti-goals

- **Any figure moving for a plan with no months set.** Every month field is optional, and absent means today's
  behavior exactly: `npm test` and the snapshot baselines stay unchanged.
- **Counting earlier income twice.** Income before the plan start is already in (or spent out of) today's balances;
  it must never add cash.
- **Dates that read in two ways.** Every month means one calendar month of one plan year.

## Constraints

- The engine invariants in `CLAUDE.md`: the engine reads `ctx.inputs` only, hot paths allocate nothing, a new
  enum-like or numeric field is guarded in `normalizeState` / `normalizeLists` (US `normalizeUsStreams` and the
  income-change normalizer in `list-rules.js`), the MAGI snapshot rules, base pay read through `basePayAt` /
  `activeIncomeChange`, loan payments from `schedule.payments[year]`.
- Old saves load unchanged; a month key is written only when set (as `loans[i].startAge` is today, kept only when a
  number), so fingerprints of plans without months do not change.
- Each planner's version badge is bumped and `README.md` updated.

## Approaches

1. **A month fraction on the yearly engine (chosen).** Each dated item gets a share per year: the months it is
   active over 12, multiplying its yearly amount wherever the engine reads it. Loans, whose schedules already step
   month by month inside each year, start their month loop at the start month instead.
2. **Fractional ages** (34.75). Rejected: puts decimals in every age field, and the code assumes whole ages
   throughout (`age === r.startAge`, `Math.round` in the normalizers).
3. **A monthly engine.** Rejected: a rewrite of both year loops, while tax, ACA, IRMAA and the MAGI iteration are
   yearly anyway; the gain in accuracy is too small to be worth it.

## What the owner decided

- The plan start month is optional; so is every row month.
- A month means a calendar month of the plan year in which the person is that age ("January at 34" is January of
  the plan year where Partner A (or the row's owner) is 34). No birth month.
- Income before the plan start is a separate optional field, not a row: tax only, no cash, no investments.
- The tax on that earlier income is treated as **already paid** (withheld). Year 1's cash pays only the extra tax
  the plan's own months add on top of it: `tax(full year) − tax(earlier income alone)`. Any small unwithheld
  remainder is ignored.
- A row's months before the plan start are ignored for cash (that income is already in today's balances).
- **Income the plan already knows before the plan start counts on year 1's return** (2026-12-06): Social Security,
  pensions and side-income rows that were running before the start month count those months on the tax return,
  with no cash. Base salary and income changes are excluded (earlier wages go only in the before-start field).
- **Withheld or not decides who pays that tax.** Withheld income's tax is already paid (year 1's cash pays only the
  extra the plan's months add); income without withholding has its tax paid from year 1's cash in full (due in April).
  The underpayment penalty is not modeled.
- **Health coverage stays out of scope.** The job flag stays yearly: months on an income change move pay only, never
  employer coverage, premiums, ACA eligibility or Medicare. A household "whose plan covers us" choice is not planned.
- **Priority:** the plan start month and the before-start income come first; row months and loan months after.
- Loans: an optional start month; the end month follows from the term and is recomputed with the extra monthly
  payment, shown on the row.
- No payment lag (non-goals).

## The design

### Shares

For a row active from age `s` month `ms` to age `e` month `me` (a missing start month is 1, a missing end month 12),
its share in the plan year at age `a`:

- `a < s` or `a > e`: 0
- `s < a < e`: 1
- `a === s === e`: `(me − ms + 1) / 12`
- `a === s`: `(13 − ms) / 12`; `a === e`: `me / 12`

In year 1 the share is further limited to the months from the plan start month on: a row's active months that fall
before the plan start do not count. With no months set every share is 0 or 1, as today.

A helper computing this (a pure function of the row, the age and the plan start month) is shared by both planners,
placed in `src/shared/core/income/` next to `spending-and-loans.js`.

### Plan start month (`planStartMonth`, 2..12; January is the whole year, so it is stored as not set)

Year 1's share is `f1 = (13 − m) / 12`. In year 1:

- Base pay, base spending, the list rows' yearly amounts (expenses, tiers and income streams included, even
  without months of their own), contributions, health premiums, benefits being collected, pensions and
  property costs are multiplied by `f1` (a row with its own months uses its own share, limited as above).
- **Market growth in year 1 is for the stub:** each account's year-1 return becomes `(1 + r)^f1 − 1` (normal,
  historical, Monte Carlo and scenario runs alike). Without this, a December plan would give today's balances a full
  year of growth in one month. *(Builder's call how; my call that it is in scope: see "Calls made".)*
- Loans pay from the plan start month on (below).
- Ages, calendar years and the inflation index are unchanged: year 2 is still the next calendar year.
- The `withdrawalTiming` setting applies to the stub as to a full year ('mid' = the middle of the stub).

### Income earned before the plan start

Shown only when `planStartMonth` is set. Per partner (A, and B in a couple): an amount and a kind.

- US kinds: **wages** (taxable wages, W-2 box 1, so pretax 401(k) money is not counted twice; payroll tax applies; counts as earned income for IRA contribution eligibility) and
  **other taxable** (unemployment insurance and the like: federal ordinary income, no payroll tax; state treatment
  per the state's rule if the state rules already distinguish unemployment pay, else as other ordinary income).
- Canada kinds: **employment** and **other taxable** (EI and the like).
- It is added to year 1's income for every tax and income test (federal, state/provincial, MAGI for ACA and IRMAA's
  lookback, Canada's income-tested benefits and the OAS recovery), and nothing else: no cash, no account, no
  contribution room.
- A **"Taxes withheld"** checkbox on the field, on by default.
- Year 1's cash pays `tax(year 1 with all earlier income) − tax(the withheld earlier income alone)`, where "alone" is
  the same household's return with only that income (payroll tax on earlier wages included in both, so it cancels).

### Known income before the plan start

When a plan start month is set, the months before it of Social Security, pensions and side-income rows (each row by
its own start and end) count on year 1's return and income tests, and add no cash. Each has a withheld setting that
decides which side of the formula above it falls on:

- **US Social Security:** a "Taxes withheld" checkbox per partner, **off** by default (withholding is opt-in, Form W-4V).
- **US pensions:** a checkbox per partner, **on** by default (periodic pension payments withhold unless the payee opts
  out, Form W-4P).
- **Canada CPP and OAS:** a checkbox per partner, off by default (tax is deducted only on request). **Canada
  pensions:** on by default (withheld at source).
- **Side-income rows:** by kind, no new box: wage streams withheld, self-employment and other not.

The checkboxes are shown only when a plan start month is set (they change nothing otherwise).

### Income changes (US) and side income: start and end months

Optional `startMonth` / `endMonth` on each row (1..12, absent = whole years).

- **Side income** (`incomeSources`): the stream's yearly amount times its share.
- **Income changes**: base pay becomes a month-weighted blend. Each month of the year takes the change active in
  that month by the existing rule (the latest start among active rows), and the year's base pay is the sum over
  months of that month's pay / 12. A year with no month-dated row takes the existing whole-year path untouched
  (hot path: no per-month loop when no row in the plan has months).
- **Unemployment** (an income change marked Unemployed): the benefit starts in the start month; the weeks paid in the
  start year are capped at the weeks left in that year, and the rest is paid the next year.

### Loans and mortgages

- Optional `startMonth` on a fixed-term loan that has a start age, and on a future home purchase (rent then buy):
  the monthly loop in `loanSchedule` / `buildDeferredMortgage` starts at that month of the start year, and the term
  counts months (`term × 12` payments), so the last year is partial too.
- A loan that runs now (no start age), and the current mortgage, pay from the plan start month when it is set.
- For a future home purchase with a start month, rent stops at the purchase month (the rent share is the months
  before it) and the down payment and closing costs are paid in the purchase year as today.
- Revolving cards and credit lines get no start month (they run now).
- **The end month is computed and shown** on each fixed-term row and the mortgage, in the row's header or under the
  term: "Paid off Oct 2049 (age 57)". It is the month of the last payment in the monthly loop, so the extra monthly
  payment moves it. A loan an other asset names ends with the asset's sale as today; that wins over the term.

### Inputs and UI

- `planStartMonth` near the top of the sidebar, with the ages: a month select whose blank option is "Not set
  / January (full year)" (no separate January option). The before-start income fields appear under it when a month is chosen.
- Row months: a month select beside each start and end age, blank by default.
- The results table and charts label year 1 with its months when the start month is set (for example
  "2026 (Nov–Dec)").
- Normalizers: a month is kept only when it is an integer 1..12; anything else is dropped (absent). The before-start
  amount is a money field (`class="money"`, non-digit stripping); the kind is an enum with a fallback.
- Undo, autosave, export and the MCP input schema carry the new fields.

## Calls made (the owner can override)

- **Year-1 growth is prorated** (`(1 + r)^f1 − 1`). Not discussed; without it the start month would cut year 1's
  savings but still give the balances a full year of returns, which is the larger error for a late-year start.
- **All of year 1's flows** are prorated by the plan start month, not only the rows given months of their own
  (otherwise a December start would still spend a full year).
- **Contribution limits stay full-year** in year 1 (contributions made before the plan start are unknown).
- **Inflation stays on calendar years**: no shift of the price index for a stub year.
- **Unemployment weeks spill** into the next year when they outrun the start year.
- **Canada gets** the plan start month, the before-start field, side-income months and loan months; income changes
  are US-only, so their months are too.
- **One-time items dated at the current age stay whole** (a one-time income or expense, an other asset's buy or sale):
  the user dated them in the plan, so they are still to come; one already done is removed from the plan.
- **Year 1's RMD is the full year's required amount**, taken in the stub (the law requires it by December 31; one
  already taken is not modeled). Conversions and withdrawals are the plan's own, sized within the stub.
- **The stub year sets no baseline** (revised in planning, 2026-12-06). Dividing year 1's flows by `f1` would
  multiply the full-year RMD, the one-time items and a nonlinear tax. So a stub year 1 records no guardrail entry and
  no `firstWithdrawal` (as a lump year already does), and the first full year records them; a reader that shows a
  yearly amount or rate from a stub row uses the next row; reserve sizing uses year 1's prorated expenses divided by
  `f1`. The table and charts show year 1's dollars as they are.
- **Health in year 1 is all prorated:** premiums, the ACA premium credit (a monthly credit: the stub's months),
  Medicare and IRMAA premiums are multiplied by `f1`. The credit is priced on the full year's MAGI, before-start income
  included. Coverage before the plan start is not modeled.
- **Contributions are prorated with the year's pay** (revised in planning, 2026-12-06): they are figured on the
  full-year pay and multiplied by `f1`, since the contribution model is a percent of the limit, which a short year's
  pay can still reach. Before-start wages therefore add no contribution and need no earned-income rule.
- **Loan payoff months are always shown.** A loan with no start month, or one that runs now, has its payment loop
  start in January of year 1 (today's behavior), or in the plan start month when one is set; the payoff month is the
  loop's last payment either way.
- **Unemployment weeks against the plan start**: an Unemployed row's weeks run from its start month at 52/12 weeks a
  month; weeks that fall before the plan start are dropped (that income belongs in the before-start field).

## Left to the builder

- Where the share is applied in each year loop, and how to keep the no-months path allocation-free and exact.
- The year-1 growth mechanics in each run mode, and the `withdrawalTiming` interplay.
- How the "tax on earlier income alone" is priced inside the MAGI iteration (one extra `taxFor` per year-1 pass at
  most), and which snapshot or estimate rules that touches.
- The exact UI placement and copy, the info-bubble text, and the tests (Vitest for the shares, the loan schedule and
  the tax split; a root Playwright script for the fields and the year-1 label).
- PR split (suggested: shares + plan start month + before-start income; then row months; then loans).
