# Row months: start and end months on income changes and side income (Months PR 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Optional start and end months on US income-change rows and on side-income rows (`incomeSources`, both
planners): a row's yearly value is multiplied by the share of the year it runs, composed with PR 1's plan start month,
and an Unemployed change's weeks spill into the next year when they outrun the start year.

**Architecture:** Pure share helpers join PR 1's `year-share.js`; every reader keeps today's exact expression for a
row without months and uses the helpers only for a row with them, so a plan without row months computes the same
doubles. Income changes get a month-weighted base pay (`basePayMonths`) used only in a year where a month-dated row
starts or ends for that partner (`incomeChangeBoundary`); `basePayAt` becomes that year's blend, so its other readers
(the cliff-plan solver, IRMAA, the earnings test, the Sankey) follow. The job flag, coverage and the IRMAA appeal stay
yearly.

**Tech Stack:** Plain ESM under `src/`, esbuild, Vitest (`tests/unit/`), Playwright root scripts.

**Spec:** `docs/superpowers/specs/2026-12-06-plan-months-design.md` (approved 2026-12-06), section "Income changes (US)
and side income: start and end months", with "Shares", "Inputs and UI", "Calls made" and "Left to the builder". PR 1's
plan (`2026-12-06-plan-start-month.md`) and code are the base: `planStartMonthOf`, `planYearShare`, `uiWeeksAfterStart`,
`STREAM_OUT.pre*`, `preStartTaxPaid`. Loans (PR 3) are out of scope.

Reviewed by Opus (2026-12-06); its findings are folded in.

## Global Constraints

- With no row month set, every figure is identical to today, with or without a plan start month: `npm test` (golden,
  exact to the cent), the snapshot baselines, the PR 1 suites, Monte Carlo seeds and fingerprints are **unchanged**; no
  `npm run snapshot:update`.
- The new row keys, the only values stored (anything else is dropped by the normalizer, so the key is absent):
  - `startMonth`: an integer 2..12 (January is the whole start year: not stored).
  - `endMonth`: an integer 1..11 (December is the whole end year: not stored).
  - An integer-valued numeric string (`'4'`) is stored as the number, as PR 1 does for `planStartMonth`.
  - On `incomeSources` rows (shared `normalizeLists`, `src/shared/core/inputs/lists.js:96`, both planners) and US
    `incomeChanges` rows (`normalizeUsIncomeChanges`, `src/us/core/inputs/list-rules.js:51`), spread after each
    normalizer's existing keys (on a US stream they land before the US keys `normalizeUsStreams` adds; harmless: the
    seed sorts keys and an absent key changes nothing).
- Row months are **not** left out of `monteCarloSeed`: like a row's ages they are the plan's own; absent keys leave
  every existing seed unchanged. The MCP schema has no list rows, so it needs nothing.
- A month means the calendar month of the plan year in which the row's owner is that age (US streams and changes:
  the owner's age; Canada streams: Partner A's, as their ages are today). Stream ages are not rounded today, so the
  helpers take the start year as `Math.ceil(startAge)` and the end year as `Math.floor(endAge)` (the years the whole-age
  window `startAge <= a <= endAge` already selects).
- Helpers test validity, not presence (a hand-built context may carry a 1 or a 12; it means no month) and accept a
  missing `incomeChanges` list (hand-built test inputs, `income-changes.test.js:43-58`). Like `basePayAt` and
  `planYearShare`, the new income-change helpers take `inputs`, not `ctx`: pure functions of the inputs, called by
  the engine with `ctx.inputs` (CLAUDE.md's `fn(ctx, ...)` rule is for engine functions that read the context).
- Hot path: no allocation; the per-month loop runs only in a boundary year of a month-dated income change.
- **Doubles:** a plan without row months computes today's doubles at every changed site, with or without a plan start
  month (the withheld amounts included: "Decisions").
- Version badges: US V223 → V224, Canada V105 → V106 (the UI commit). README feature list updated.
- Never commit the owner's real figures (public repo); tests use round invented numbers.

## Decisions this plan makes (owner's spec, filled in)

- **Shares.** For a row with start year `s = ceil(startAge)`, end year `e = floor(endAge)`, start month `ms` (default 1)
  and end month `me` (default 12), at age `a` the active months are `lo = a === s ? ms : 1` through
  `hi = a === e ? me : 12` (none when `a < s` or `a > e`). `rowMonthShare(row, a, from)` is
  `max(0, hi − max(lo, from) + 1) / 12`; `rowMonthsBefore(row, a, m)` is `max(0, min(hi, m − 1) − lo + 1) / 12`.
- **A row with no months at an age is not active at that age** (a same-year row whose end month is before its start
  month): `rowActiveAt(row, age)` is today's window `startAge <= age <= endAge`, and also requires
  `rowMonthShare(row, age, 1) > 0` when `rowHasMonths(row)`. Every yearly window test of these rows uses it:
  `streamAmountsForYear`, `streamCoverBits`, `activeIncomeChange`, the IRMAA stream event (`irmaa.js:39`: the row counts
  only when `rowActiveAt(s, floor(endAge))`), the Canada `listAmountsForYear` and both Sankeys. So the row's warning
  note "Ends before it starts: no effect." is true.
- **Side income, cash and return.** A month-dated stream's yearly amount `full` is multiplied by
  `rowMonthShare(row, age, 1)` in a whole year. In a stub year 0 (plan start month `m`) the cash is
  `full × rowMonthShare(row, age, m)`, the return carries `full × rowMonthShare(row, age, 1)` (PR 1: income the plan
  knows before the start counts on year 1's return), and a wage row's months before the start,
  `full × rowMonthsBefore(row, age, m)`, are withheld (PR 1's rule by kind). Health premiums of a wage row follow the
  same shares; its coverage bit stays yearly (by `rowActiveAt`: health is out of scope).
- **Withheld stream amounts, exact.** `pre*` keeps its PR 1 meaning, the return's amounts (all of the row's months in
  the year). `STREAM_OUT` gains, filled only in a stub year and zeroed each call: `preWholeWagesA/B` and
  `preWholePremiumA/B` (the rows **without** months: their whole-year amounts, PR 1's `pre*` sum for them) and
  `heldWagesA/B` and `heldPremiumA/B` (the rows **with** months: `full × rowMonthsBefore(row, age, m)`).
  `preStartTaxPaid`'s stream wages become `preWhole × rest + held` (premiums alike), so a plan without row months gets
  PR 1's doubles exactly.
- **Income changes by month.** `activeIncomeChangeInMonth(inputs, p, age, k)`: the existing rule (latest start wins) over
  the rows active in month `k` (`(age > s || k >= ms) && (age < e || k <= me)`), the start compared as
  `(startAge, startMonth)`; a tie goes to the first row. `activeIncomeChange` (the year's change) uses `rowActiveAt` and
  breaks a tie of start ages by the later start month (a missing month is January, so rows without months keep today's
  pick). The year's base pay is the sum over its months of that month's pay, over 12. A year in which no month-dated
  row of that partner starts (`startMonth > 1`) or ends (`endMonth < 12`) takes today's whole-year path untouched.
- **What stays yearly** (spec: months on an income change move pay only): `chgA/B` (the year's change) decides
  `jobA/B`, the job's premium and coverage and Medicare's age + 2 test (run-projection.js:1328). The **IRMAA appeal's
  work-stoppage test stays yearly too**: `irmaa.js:33,36` read the new `basePayWhole(inputs, p, age)` (today's
  `basePayAt` expression, exported) instead of the blended `basePayAt`. So an Unemployed row starting in December
  removes the employer plan for that whole year (a year of marketplace premiums): README and lists.md say so.
- **Unemployment.** An Unemployed change's weeks `W = min(52, weeks)` run from its start month at 52/12 weeks a month.
  - **Which row pays:** a row pays its start-year part when it is the change active in its own start month
    (`activeIncomeChangeInMonth(inputs, p, startAge, ms) === row`); for rows without months that is today's yearly pick,
    so today's figures hold (a same-age job row listed first still wins the tie and pays none).
  - Its start year pays `min(W, 52 × (13 − ms) / 12)` weeks less the weeks before the plan start (`52 × (m − ms) / 12`
    when a stub year 0 has `m > ms`), floored at 0.
  - **The spill:** the next year (the owner's age `startAge + 1`) a row that paid its start year pays the rest,
    `W − 52 × (13 − ms) / 12` when positive, less the weeks before the plan start when that year is a stub year 0
    (`uiWeeksAfterStart(rest, m)`), whatever change is active then (a new job ending the benefit early is not
    modeled). A spill and a new Unemployed start in the same year add.
  - Both are paid only while the partner is under the retirement age (the caller passes the benefit only while
    `workingX`, as today). Without a start month `ms = 1`: the start year pays `min(W, 52)` and nothing spills (weeks
    are capped at 52), as today.
- **Contributions in a stub year** keep PR 1's rule, priced on a whole year's pay and multiplied by `share` (spec: "figured
  on the full-year pay and multiplied by f1"). For month-dated pay the whole year's pay is its stub pay annualized:
  - main pay of a partner whose year 0 is a boundary year: `basePayMonths(inputs, p, age, m) × incomeFactor / share`
    goes to `retirementContributions` as that partner's wage or self-employment pay;
  - a contributing stream item with months: `pay = full × rowMonthShare(row, age, m) / share`.
  - Pay without months keeps PR 1's values exactly. So a job starting in the plan's start month contributes as a
    whole-year job times the share, per partner, with no new output fields.
  - In a whole year a month-dated item's `pay` is the year's own pay (`full × rowMonthShare(row, age, 1)`), and the main
    pay is the year's blend, as `payFull` already is.
- **Deposit timing follows the row's months (US; added at the owner's request, 2026-12-06).** Under the timing setting
  (`withdrawalTiming`, fraction `f`: end 0, mid 0.5, start 1) a deposited dollar earns `f` of the year's return (the
  stub's return in a stub year), as if the money came in evenly over the whole period. Money from month-dated pay comes in
  over its own months instead, so it earns from where its window sits:
  - A **window** is a run of the period's months `lo..hi` holding one source at one rate. The period is the year
    (`from = 1`) or the stub (`from = m`), `n = 13 − from` months.
  - `windowDepositFraction(lo, hi, from, f)` is `f × (hi − lo + 1) / n + (12 − hi) / n` for `f > 0`, else 0 ("end" keeps
    its convention: every dollar arrives on December 31). A window covering the whole period gives `f`. "start" deposits
    at the window's first month, "mid" at its middle.
  - **Fractions per year**, used only by the deposit credits of `applyWithdrawalTiming` (draws keep `f`):
    - `fContribA` / `fContribB`, for each partner's contribution slots (`acct` slots 0-1 are A's, 2-3 B's): over that
      partner's earned pay (main pay, wage or self-employment, gross `payX`, and that partner's contributing streams).
      Main pay that funds no contribution still weights it (an approximation).
    - `fSurplus`, for the surplus deposits (`cashIn`, `bondsIn`, `taxableIn`): over the year's cash income, meaning the
      main pay (gross `payX`), every stream, the cash Social Security and pensions, the unemployment benefit, the taxable
      one-time income (`lumpFlow`), a starting loan's cash (`loanCash`) and the investment income (`inv.ordinary +
      inv.qualified`).
    Each is `Σ cash × its fraction / Σ cash`. A source without months is one whole-period window (its fraction is `f`).
    Everything but month-dated main pay and month-dated streams is always `f`; the unemployment benefit is too, even
    from a month-dated row (an approximation). Main pay in a boundary year is a window per run of months with the same
    active change (`basePayTimed`; in a stub its runs are clipped at `from`). A partner counts only while working
    (`workingX`). An empty sum gives `f`. A stream with zero cash is skipped (no `-0` in the sums).
  - **Exactness:** all three are `f` itself, computed by no arithmetic, in a year where no month-dated source has cash
    (every plan without row months), and nothing runs at `f = 0`. `cashKept` (the fill's kept proceeds) stays at `f`.
  - Example: a job from October at "start" in a full year: its contributions earn 3/12 of the year's return; at "mid",
    1.5/12. A side income from January to April at "mid": 20/24 of the year's return.
  - Canada has no timing setting yet (its port is a follow-up), so this is US-only.
- **Readers that rebuild these amounts** (the Sankey's earned and other items, US and Canada, wages and self-employment)
  use the same helpers and the same expressions, so a stub or month-dated year still balances to the row.

## Review Focus

1. **A plan without row months, with and without a plan start month**: identical rows. `npm test` (golden, snapshots)
   and the PR 1 suites (`plan-start-*.test.js`, `pre-start-income.test.js`) pass unchanged (every task's Step 4).
2. **A row whose months all fall before the plan start** (side income January–April, plan start May): no cash, the
   return carries four months, a wage row's tax is withheld (Task 3 tests `stream months before the start`, `wage`
   variant).
3. **A same-year row with its end month before its start month**: inactive everywhere, no crash, the warning note
   (Tasks 1, 2 and 7).
4. **Clearing a month select** writes no key (blank → deleted), and choosing January as a start or December as an end
   stores nothing (Task 7 Playwright).
5. **Unemployment weeks across a year end and a plan start**, and a benefit row followed by a new job in the same year
   (Task 2 and Task 3 tests).
6. **Timing with month-dated pay**: a plan without row months at "mid" or "start" keeps its doubles (golden runs the
   default "mid"); a month-dated job's deposits earn from its own window (Task 4 tests).

---

### Task 1: The share helpers and the normalizers

**Files:**
- Modify: `src/shared/core/income/year-share.js` (line 1 purpose comment: add "and a row's months")
- Modify: `src/shared/core/inputs/lists.js:96-102` (the `incomeSources` map), `src/us/core/inputs/list-rules.js:58-72`
- Test: `tests/unit/shared/row-months.test.js` (helpers and the stream normalizer: the same checks in both Vitest
  projects; the seed literal per `w.country`), `tests/unit/us/income-change-month-keys.test.js` (the changes' normalizer)

**Interfaces:**
- Produces (in `year-share.js`):
  - `rowStartMonth(row) -> number`: `row.startMonth` when an integer 2..12, else 1.
  - `rowEndMonth(row) -> number`: `row.endMonth` when an integer 1..11, else 12.
  - `rowHasMonths(row) -> boolean`: `rowStartMonth(row) !== 1 || rowEndMonth(row) !== 12`.
  - `rowMonthShare(row, age, from) -> number`, `rowMonthsBefore(row, age, m) -> number`, `rowActiveAt(row, age) -> boolean`
    ("Decisions": start year `Math.ceil(startAge)`, end year `Math.floor(endAge)`).
  - `rowMonthKeys(x) -> object`: `{ startMonth }` / `{ endMonth }` for the stored values only (a number, or an
    integer-valued numeric string converted), for the normalizers' spread.

- [ ] **Step 1: Write the failing tests** (a world per `it`, CLAUDE.md rule 1; counted, rule 3):
  - `rowMonthShare({ startAge: 40, endAge: 50 }, 45, 1)` `1`; `(…, 39, 1)` and `(…, 51, 1)` `0`.
  - `{ startAge: 40, startMonth: 4, endAge: 50, endMonth: 3 }`: at 40 `9 / 12`, at 50 `3 / 12`, at 45 `1`; at 40 from 7 `6 / 12`.
  - `{ startAge: 40, startMonth: 3, endAge: 40, endMonth: 10 }` at 40: `8 / 12`; from 7 `4 / 12`; `rowMonthsBefore(…, 40, 7)` `4 / 12`.
  - `{ startAge: 40, startMonth: 9, endAge: 40, endMonth: 4 }` at 40: share `0`, `rowMonthsBefore(…, 40, 12)` `0`,
    `rowActiveAt` false; `rowActiveAt({ startAge: 40, endAge: 40 }, 40)` true.
  - `{ startAge: 39.5, startMonth: 4, endAge: 41.5 }`: at 40 `9 / 12` (start year 40), at 41 `1`, at 42 `0`.
  - `rowMonthsBefore({ startAge: 30, endAge: 50 }, 40, 11)` `10 / 12`; `({ startAge: 40, startMonth: 11, endAge: 50 }, 40, 11)` `0`.
  - `rowHasMonths({ startMonth: 1, endMonth: 12 })` false; `({ startMonth: 2 })` true; `({ endMonth: 3.5 })` false.
  - Normalizers (streams in both planners, changes in the US, through `w.setState`): `startMonth: 4` and `'4'` → `4`;
    `1`, `13`, `2.5`, `'x'`, `null` dropped; `endMonth: 11` kept, `12` dropped; a row without months has exactly
    today's keys (`toStrictEqual` a literal); `monteCarloSeed` of a plan with a stream (and, US, an income change) but
    no month keys equals its value on the branch base (a literal per country, recorded before the change).
- [ ] **Step 2:** `npx vitest run tests/unit/shared/row-months.test.js tests/unit/us/income-change-month-keys.test.js` → FAIL.
- [ ] **Step 3:** implement the helpers; both normalizers spread `...rowMonthKeys(x)` after their existing keys.
- [ ] **Step 4:** run → PASS (and `--sequence.shuffle`); `npm run test:unit`; `npm run analyze`.
- [ ] **Step 5: Commit** `Months PR 2: row month helpers and normalization`

### Task 2: US income changes by month, and the yearly readers

**Files:**
- Modify: `src/us/core/income/income-changes.js`
- Modify: `src/us/core/income/streams-and-lumps.js` (`streamCoverBits` uses `rowActiveAt`), `src/us/core/healthcare/irmaa.js:33,36,39`
- Test: `tests/unit/us/income-change-months.test.js` (the existing `income-changes.test.js` must pass unchanged)

**Interfaces:**
- Consumes: Task 1's helpers.
- Produces:
  - `activeIncomeChange(inputs, p, age)`: unchanged signature; windows by `rowActiveAt`; ties of `startAge` go to the
    later `rowStartMonth`, then the first row.
  - `activeIncomeChangeInMonth(inputs, p, age, k) -> row | null`: the month rule ("Decisions").
  - `incomeChangeBoundary(inputs, p, age) -> boolean`: a row of `p` (every row in a single-person plan) has
    `age === ceil(startAge) && rowStartMonth > 1` or `age === floor(endAge) && rowEndMonth < 12`.
  - `basePayWhole(inputs, p, age) -> number`: today's `basePayAt` expression.
  - `basePayMonths(inputs, p, age, from) -> number`: the sum over months `from..12` of that month's pay
    (`activeIncomeChangeInMonth`; Unemployed pays 0; none: `incomeA` / `incomeB`), over 12. Today's dollars, before
    growth. Allocates nothing.
  - `basePayAt(inputs, p, age)`: `incomeChangeBoundary ? basePayMonths(inputs, p, age, 1) : basePayWhole(inputs, p, age)`.
  - `unemploymentBenefitAt(inputs, p, age, m = 0) -> number`: the start-year part plus the spill ("Decisions"), today's
    dollars; `m` is the plan start month in a stub year 0, else 0. With `m === 0` and no months it is today's value.

- [ ] **Step 1: Write the failing test**:
  - Tie: two A rows from 50 at different amounts, the one without a month listed **first**, the `startMonth: 6` one
    second: `activeIncomeChange(…, 51)` is the month-6 row (today's rule picks the first).
  - `incomeA: 120000`, a change at 41 `startMonth: 4` to `60000` (end 120): `basePayAt(…, 'A', 41)` `75000`;
    `basePayMonths(…, 41, 7)` `30000`; `basePayAt(…, 42)` `60000`; `basePayAt(…, 40)` `120000`; `basePayWhole(…, 41)` `60000`.
  - The same change `endAge: 41, endMonth: 9`: at 41 `90000`.
  - A same-year change `startAge: 41, startMonth: 9, endAge: 41, endMonth: 4` to 0: `activeIncomeChange(…, 41)` null,
    `basePayAt(…, 41)` `120000`.
  - Unemployed `startAge: 41, startMonth: 4, weeks: 52, benefitWeekly: 1024`: at 41 `39936` (39 weeks), at 42 `13312`;
    with `m = 7` at 41 `26624`. `startMonth: 7` at 41 `26624`, at 42 with `m = 4` `13312`, with `m = 0` `26624`.
    Without months, weeks 52: at 41 `53248`, at 42 `0` (today's).
  - Benefit then a job: Unemployed at 41 `startMonth: 4`, 26 weeks at 1024, and a job change at 41 `startMonth: 9`
    to 60000: at 41 `26624` (the benefit row is active in April), `basePayAt(…, 41)` is
    `(3 × 120000 + 5 × 0 + 4 × 60000) / 12` = `50000`.
  - IRMAA stays yearly: `incomeA: 120000`, `retireAgeA: 42`, an Unemployed change at 41 `startMonth: 4`:
    `basePayWhole(…, 41)` is `0` while `basePayAt(…, 41)` is `30000`, and `irmaaAppealTable` (through the engine's call,
    a context from `w.ctx`) has no work-stoppage event for A, as without the month.
  - `streamCoverBits` with a same-year wage row whose end month is before its start month: bit 0.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS; `npx vitest run tests/unit/us/income-changes.test.js`;
  `npm run test:unit:us`.
- [ ] **Step 5: Commit** `Months PR 2: US income changes by month`

### Task 3: US engine

**Files:**
- Modify: `src/us/core/income/streams-and-lumps.js` (`streamAmountsForYear`, `STREAM_OUT`, `STREAM_CTX`,
  `listAmountsForYear`: a `startMonth` argument beside `share`, 0 outside a stub)
- Modify: `src/us/core/projection/run-projection.js` (pay ~441-447, unemployment ~457-460, the contributions' inputs
  ~539-580, the `preStartTaxPaid` call ~636-643)
- Modify: `src/us/core/income/pre-start.js` (stream wages `preWhole × rest + held`; comment updated)
- Test: `tests/unit/us/row-months-engine.test.js`

**Interfaces:**
- Consumes: Tasks 1-2.
- Produces: `STREAM_OUT.preWholeWagesA/B`, `preWholePremiumA/B`, `heldWagesA/B`, `heldPremiumA/B` ("Decisions");
  a loop-invariant `chgMonths` (any income change with months) read before the year loop; the `preStartTaxPaid`
  yearFacts gain `streamHeldWagesA/B`, `streamHeldPremiumA/B` beside the renamed `streamWholeWagesA/B`,
  `streamWholePremiumA/B`.

- [ ] **Step 1: Write the failing tests** (single, no inflation, `incomeGrowth: 0`, `withdrawalTiming: 'end'`,
  `dividendYield: 0`, `hysaRate: 0`, `acaEnabled: false`; for a `row.tax` comparison every balance is in cash or Roth,
  so no withdrawal is taxed, and both runs carry the same `planStartMonth`):
  - `stream months, whole years` (retired at 50, `ageA: 50`): an 'other' stream 12288 from 51 `startMonth: 4` to 53
    `endMonth: 3`: `row.wages` year 1 `9216`, year 2 `12288`, year 3 `3072`, year 4 `0`.
  - `stream months in the stub` (`planStartMonth: 7`): a wage stream 12288 at the current age `startMonth: 3`,
    `endMonth: 10` (same age): year 0's `row.wages` is `4096`; its `row.tax` equals that of a run with the same start
    month and a whole-year 8192 wage stream (the return carries 8192 in both; `toBe`);
    `row.preStartTaxPaid > 0`.
  - `stream months before the start` (`planStartMonth: 5`): an 'other' stream 12288 at the current age `endAge` the
    current age, `endMonth: 4`: year 0's `row.wages` is `0`; `row.tax` equals a same-start run's with a whole-year
    4096 'other' stream (`toBe`); no `preStartTaxPaid` key. `wage` variant: the same row as wages: `row.wages` `0`,
    `row.preStartTaxPaid > 0`.
  - `pay by month` (working, `incomeA: 120000`, a change at age + 1 `startMonth: 4` to 60000): year 1's `row.wages`
    `75000`; with `planStartMonth: 7` and the change at the current age, year 0's `30000`.
  - `unemployment spill` (working to 70): Unemployed at age + 1 `startMonth: 4`, 52 weeks at 1024: year 1's
    `row.unemploymentBenefitA` `39936`, year 2's `13312`. With `planStartMonth: 7` and the row at the current age: year 0
    `26624`, year 1 `13312`.
  - `contributions on annualized stub pay` (`planStartMonth: 11`, `incomeA: 0`, a change at the current age
    `startMonth: 11` to 120000; 401(k) traditional deferral 100%): year 0's `traditionalContrib` equals that of a
    same-start plan with `incomeA: 120000` and no change (two runs, `toBe`: both price 120000 and multiply by 2 / 12).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.** Streams: the window is `rowActiveAt`; a row with `rowHasMonths` uses the shares of
  "Decisions" for `amount`, `pre*`, premiums, `held*` and the contribution item's `pay`; a row without keeps every PR 1
  expression and adds to `preWhole*` in a stub. Pay: `bA = workingA && chgMonths && incomeChangeBoundary(inputs, 'A', age)`;
  `payFullA = workingA ? (bA ? basePayMonths(…, 1) : <today's>) * incomeFactor : 0`;
  `payA = stub ? (bA ? basePayMonths(…, startMonth) * incomeFactor : payFullA * share) : payFullA` (B the same).
  Contributions: in a stub with `bA`, `wageFullA` / `seMainFullA` (and the `seFullA` SE pricing) take `payA / share`
  instead of `payFullA`; B the same. Unemployment: `uiA = workingA ? unemploymentBenefitAt(inputs, 'A', age, stub ?
  startMonth : 0) * factor : 0` (drop the `uiWeeksAfterStart` import here if unused). No snapshot or estimate change:
  all of these are fixed before the MAGI passes (a comment says so).
- [ ] **Step 4:** run → PASS; `npm run test:unit:us`; `npm run build && node tests/golden.js` (unchanged);
  `node tests/engine_purity.js`; `node tests/estimate_sites.js`; `node tests/survivor_symmetry.js`;
  `node tests/bench_runs_interleaved.js --warm-analysis` within noise of the branch base.
- [ ] **Step 5: Commit** `Months PR 2: US engine reads row months`

### Task 4: Deposit timing for month-dated pay (US)

**Files:**
- Modify: `src/shared/core/income/year-share.js` (`windowDepositFraction`)
- Modify: `src/us/core/income/income-changes.js` (`basePayTimed`)
- Modify: `src/us/core/income/streams-and-lumps.js` (`STREAM_CTX.timingF`; the new `STREAM_OUT` fields, declared in
  the literals, not added at run time)
- Modify: `src/us/core/projection/balances.js` (`applyWithdrawalTiming`: trailing parameters)
- Modify: `src/us/core/projection/run-projection.js` (capture after `listAmountsForYear` ~461; the timing call ~3174-3180;
  `timingF` into `listAmountsForYear`)
- Modify: `docs/architecture/engine.md` ("Withdrawal timing": the deposit fractions; same commit)
- Test: `tests/unit/shared/deposit-timing.test.js`, `tests/unit/us/row-months-timing.test.js`

**Interfaces:**
- Consumes: Tasks 1-3 (`rowMonthShare`, `rowActiveAt`, `incomeChangeBoundary`, `activeIncomeChangeInMonth`, the stream
  shares, `bA` / `bB`, which Task 3 defines as `workingX && chgMonths && incomeChangeBoundary(...)`).
- Produces:
  - `windowDepositFraction(lo, hi, from, f) -> number` ("Decisions").
  - `basePayTimed(inputs, p, age, from, f) -> number`: over the months `from..12`, `Σ` per run of consecutive months with
    the same active change (`activeIncomeChangeInMonth`) of `pay × months / 12 × windowDepositFraction(run)`. Today's
    dollars, before growth (the caller multiplies by `incomeFactor`). Allocates nothing.
  - `STREAM_OUT.monthCash` (the cash of the month-dated streams), `monthTimed` (`Σ cash × fraction` over them),
    `monthContribCashA/B` and `monthContribTimedA/B` (the same over the month-dated contributing streams, by owner
    slot), and `contribCashA/B` (the cash of every contributing stream, by owner slot). Filled only for month-dated rows
    (plus `contribCashA/B`, two additions a contributing row) and only when `STREAM_CTX.timingF > 0` (a context
    without `timingF`, as the test hook's at `install-test-hooks.js:283`, fills none); zeroed each call. A stream's
    window is its active months from `max(lo, from)` to `hi`.
  - `applyWithdrawalTiming(..., rmdSpentStock = 0, rmdSpentBond = 0, fContribA = f, fContribB = f, fSurplus = f)`:
    - `taxableIn` and `bondsIn` use `stockReturn × fSurplus` and `bondReturn × fSurplus` (the same doubles as `sf` / `bf`
      when `fSurplus === f`);
    - the cash line keeps `(cashIn + wd.cashKept) * cf` when `fSurplus === f`, else
      `cashIn * (hysa * fSurplus) + wd.cashKept * cf`;
    - `timingCredit` prices slots 0-1 at `stockReturn × fContribA` and 2-3 at `stockReturn × fContribB` (a rate per slot
      pair; with both defaults, `sf` as today);
    - every draw term, `rmdSpent*` and the inherited rate keep `sf` / `bf` / `cf`.

- [ ] **Step 1: Write the failing tests** (counted, run shuffled):
  - `windowDepositFraction(10, 12, 1, 1)` `3 / 12`; `(10, 12, 1, 0.5)` `1.5 / 12`; `(1, 4, 1, 0.5)` `20 / 24`;
    `(1, 12, 1, 0.5)` `0.5`; `(1, 12, 1, 1)` `1`; `(10, 12, 1, 0)` `0`; stub `(7, 12, 7, 0.5)` `0.5`, `(11, 12, 7, 1)` `2 / 6`.
  - `basePayTimed`: `incomeA: 0`, a change at 41 `startMonth: 10` to 120000: `(…, 41, 1, 1)` is `7500`
    (`30000 × 3 / 12`); `(…, 41, 1, 0.5)` `3750`; with a plan start, `(…, 41, 11, 1)` is `20000 × 2 / 2` = `20000`.
  - Engine (single, working; `returnRate: 8`, the bond return 8, `bondYears: 0`, `hysaRate: 8`, no inflation; every
    starting balance 0, `healthPremiumA: 0`, no housing cost, spending 0, the backdoor and after-tax Roth off, no one-time
    income; so year 0 has no income and year 1 starts from the same balances in every run, and year 1 has no draws).
    `incomeA: 0`, a change at age + 1 `startMonth: 10` to 120000, a 401(k) deferral:
    - year 1's `row.timingGrowth` at `'start'` is twice its value at `'mid'` (`Math.abs(start − 2 × mid) <= 1e-6`: the
      credit is a difference of balance sums, not exact);
    - at `'start'` it is `(row.contributions + row.employerContrib + row.reinvested + row.cashTopUp) × 0.08 × 3 / 12`
      (the same tolerance);
    - the same plan with the change in January (no months) credits a full year at `'start'` (`× 0.08`, the same way).
  - Couples: A's change from October and B working all year at `'start'`: B's 401(k) credit is a full year's (B's
    contribution × 0.08) and A's is `3 / 12` of a year's (read through the account ledger the timing suites use, or
    two runs that differ only in A's start month; the same tolerance).
  - `no months` is pinned by golden (the default "mid") and the existing `withdrawal-timing*.test.js` suites ("start"
    and "mid"), which must pass unchanged (Step 4).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.** Right after `listAmountsForYear` (~461) capture the new stream fields and `streams.total`
  into locals (scratch read once, as `LUMP_OUT` is at ~465). At the timing call, when `timingF !== 0` and
  (`bA || bB || stMonthCash > 0`):
  - each partner's timed main pay: `bX ? basePayTimed(…, stub ? startMonth : 1, timingF) × incomeFactor : payX × timingF`
    (0 when not working);
  - `fContribX = (timedX + stMonthContribTimedX + (stContribCashX − stMonthContribCashX) × timingF) / (payX + stContribCashX)`;
  - `fSurplus = (timedA + timedB + stMonthTimed + (stTotal − stMonthCash + ssCash + pensionCash + uiA + uiB + lumpFlow +
    loanCash + inv.ordinary + inv.qualified) × timingF) / (payA + payB + stTotal + ssCash + pensionCash + uiA + uiB +
    lumpFlow + loanCash + inv.ordinary + inv.qualified)`;
  - a zero denominator gives `timingF`. Otherwise all three are `timingF`. Pass them. Computed after the passes have
    converged, as the timing is: no snapshot or estimate change.
- [ ] **Step 4:** run → PASS; `npm run test:unit:us`; `npm run build && node tests/golden.js` (unchanged);
  `node tests/engine_purity.js`; `node tests/survivor_symmetry.js`; `npx vitest run tests/unit/us/withdrawal-timing*.test.js`
  (unchanged); `node tests/bench_runs_interleaved.js --warm-analysis` within noise.
- [ ] **Step 5: Commit** `Months PR 2: deposit timing follows the row's months`

### Task 5: Canada engine

**Files:**
- Modify: `src/canada/core/income/year-stages.js:28-43` (`listAmountsForYear`: a `startMonth` argument)
- Modify: `src/canada/core/projection/run-projection.js:174` (pass it)
- Test: `tests/unit/canada/row-months.test.js`

- [ ] **Step 1: Write the failing tests** (Task 3's conditions): `stream months, whole years` (`row.wages`),
  `stream months in the stub` (`row.wages` `4096`; `row.tax` equals a same-start run's with a whole-year 8192 stream),
  and `stream months before the start` (`row.wages` `0`; `row.tax` equals a same-start run's with a whole-year 4096
  stream). A plan without row months is pinned by golden and the PR 1 suites.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement: when no stream has months, today's statements run as they are; otherwise the window is
  `rowActiveAt`, `extraIncomeFull` is `Σ full × rowMonthShare(s, age, 1)` and `extraIncome` is
  `Σ full × rowMonthShare(s, age, stub ? startMonth : 1)`. Canada streams are not withheld (PR 1), so
  `preStartTaxPaid` is untouched.
- [ ] **Step 4:** run → PASS; `npm run test:unit:canada`; `node tests/survivor_symmetry.js`.
- [ ] **Step 5: Commit** `Months PR 2: Canada engine reads row months`

### Task 6: The Sankey's rebuilt amounts

**Files:**
- Modify: `src/us/core/income/sankey-columns.js:91-106` (wages, streams, self-employment),
  `src/canada/core/income/sankey-columns.js:82-87`
- Test: `tests/unit/us/row-months-sankey.test.js`, `tests/unit/canada/row-months-sankey.test.js`

- [ ] **Step 1: Write the failing tests**: for Task 3's `stream months, whole years` year 1 and `stream months in the
  stub` year 0, the stream's Sankey item value is the row's stream cash (`9216`, `4096`); for `pay by month` year 1 the
  `wagesA` item is `75000`, and with `incomeKindA: 'self'` the `seA` item is `75000`; the balance check the existing
  Sankey tests use holds for each of these rows (find it in `tests/unit/*/sankey*.test.js` and reuse it).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement: the stream window is `rowActiveAt`; a stream with months takes
  `full × rowMonthShare(s, ownerAge, share !== 1 ? m : 1)` (`m` from `planStartMonthOf(inputs)`); wages and
  self-employment take `basePayMonths(…, share !== 1 ? m : 1) * incomeFactor` when `incomeChangeBoundary`, else today's
  expression.
- [ ] **Step 4:** run → PASS; `npm run test:unit`.
- [ ] **Step 5: Commit** `Months PR 2: the Sankey reads row months`

### Task 7: The month selects, copy, docs and badges

**Files:**
- Modify: `src/shared/core/inputs/dyn-fields.js`: `dynOptionsHtml` (~150) compares `String(item[f.key] ?? '')`, so an
  absent key selects the `''` option (no existing select has a `''` option); new exports
  `dynRowMonthField(which, short)` (`which` is `'start'` or `'end'`; static `options`, `numeric: true, blank: true`)
  and `DYN_ROW_MONTHS_NOTE` (a `note` field)
- Modify: `src/shared/ui/inputs/dynamic-list-editing.js:47-49` (a `select` with `blank: true` deletes the key on `''`,
  checked before `numeric`)
- Modify: `src/us/core/inputs/dyn.js` (income streams ~247-248, income changes ~392-396: a month select after each
  age box, then the note), `src/canada/core/inputs/dyn.js` (~78-79)
- Modify: `src/us/index.html` V224, `src/canada/index.html` V106
- Create: `test_row_months.js` (repo root)
- Modify: `README.md`, `CLAUDE.md` (the base-pay invariant: `basePayAt` is the year's month-weighted base pay,
  `basePayWhole` the yearly pick for the yearly rules), `docs/architecture/lists.md` (row months, the shares,
  `rowActiveAt`, the selects, the yearly job flag), `docs/architecture/engine.md` ("Plan start month": composing with
  row months, `preWhole*` / `held*`, annualized contributions, the spill), `docs/architecture/us-health.md` (the IRMAA
  appeal reads `basePayWhole`), `docs/architecture/inputs-and-ui.md` (the blank select),
  `docs/architecture/test-inventory.md`; `npm run analyze`

- [ ] **Step 1: Write the failing test** `test_row_months.js` (US and Canada; `__test_flushRender()` after each change):
  add an income stream; its row shows a "Start month" and an "End month" select, blank by default, with no key in
  state; choosing April writes `startMonth: 4` and changes `fireProjectionRows` in the start year; choosing the blank
  option again deletes the key; the end select's December is the blank option (no key). US: an income change row
  shows both selects; a same-year row with the end month before the start month shows the warning note. At
  390×844 `scrollWidth > clientWidth` stays false.
- [ ] **Step 2:** `npm run build`, run → FAIL.
- [ ] **Step 3:** implement. Options: start `['', 'January']`, then `['2', 'February']` … `['12', 'December']`; end
  `['1', 'January']` … `['11', 'November']`, `['', 'December']`. Labels "Start month" (`short` "In the start age's
  year") and "End month" (`short` streams "Last month received", changes "Last month it applies"). Note: "Ends before
  it starts: no effect." (warn), shown when the row's start and end years are equal and `rowEndMonth < rowStartMonth`.
  Copy that the spill makes wrong: the changes list `tip` (dyn.js ~369: "paid in the change's first year (a change
  that has already started pays none)" becomes "paid from its start month, at 52 weeks a year; weeks past December
  are paid the next year (a change that started before last year pays none)"), the Unemployed box's tip (~391: "paid
  in the first year" becomes "paid from the start month"), the weeks field's `short` ("Paid from the start month").
  The changes `tip` also says that months move pay only: the employer health plan follows whole ages.
- [ ] **Step 4:** `npm test` → PASS (golden and snapshots unchanged); `node test_row_months.js` → PASS;
  `npm run test:ui` → PASS.
- [ ] **Step 5: Commit** `Months PR 2: row month selects, copy and docs (US V224, Canada V106)`
