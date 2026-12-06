# Row months: start and end months on income changes and side income (Months PR 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Optional start and end months on US income-change rows and on side-income rows (`incomeSources`, both
planners): a row's yearly value is multiplied by the share of the year it runs, composed with PR 1's plan start month,
and an Unemployed change's weeks spill into the next year when they outrun the start year.

**Architecture:** Two pure share helpers join PR 1's `year-share.js`; every reader keeps today's exact expression for a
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

## Global Constraints

- With no row month set, every figure is identical to today, with or without a plan start month: `npm test` (golden,
  exact to the cent), the snapshot baselines, the PR 1 suites, Monte Carlo seeds and fingerprints are **unchanged**; no
  `npm run snapshot:update`.
- The new row keys, the only values stored (anything else is dropped by the normalizer, so the key is absent):
  - `startMonth`: an integer number 2..12 (January is the whole start year: not stored).
  - `endMonth`: an integer number 1..11 (December is the whole end year: not stored).
  - On `incomeSources` rows (shared `normalizeLists`, `src/shared/core/inputs/lists.js:96`, both planners) and US
    `incomeChanges` rows (`normalizeUsIncomeChanges`, `src/us/core/inputs/list-rules.js:51`), appended after the
    existing keys (fingerprints stringify unsorted). Strings are dropped (the select stores numbers).
- Row months are **not** left out of `monteCarloSeed`: like a row's ages they are the plan's own; absent keys leave
  every existing seed unchanged. The MCP schema has no list rows, so it needs nothing.
- A month means the calendar month of the plan year in which the row's owner is that age (US streams and changes:
  the owner's age; Canada streams: Partner A's, as their ages are today).
- Helpers test validity, not presence (a hand-built context may carry a 1 or a 12; it means no month).
- Hot path: no allocation; the per-month loop runs only in a boundary year of a month-dated income change.
- Version badges: US V223 → V224, Canada V105 → V106 (the UI commit). README feature list updated.
- Never commit the owner's real figures (public repo); tests use round invented numbers.

## Decisions this plan makes (owner's spec, filled in)

- **Shares.** For a row with whole ages `s..e`, start month `ms` (default 1) and end month `me` (default 12), at age `a`
  the active months are `lo = a === s ? ms : 1` through `hi = a === e ? me : 12` (none when `a < s` or `a > e`).
  `rowMonthShare(row, a, from)` is `max(0, hi − max(lo, from) + 1) / 12`; `rowMonthsBefore(row, a, m)` is
  `max(0, min(hi, m − 1) − lo + 1) / 12`. A same-year row whose end month is before its start month has no months
  (share 0); its row shows a warning note.
- **Side income, cash and return.** A month-dated stream's yearly amount `full` is multiplied by
  `rowMonthShare(row, age, 1)` in a whole year. In a stub year 0 (plan start month `m`) the cash is
  `full × rowMonthShare(row, age, m)`, the return carries `full × rowMonthShare(row, age, 1)` (PR 1: income the plan
  knows before the start counts on year 1's return), and a wage row's months before the start,
  `full × rowMonthsBefore(row, age, m)`, are withheld (PR 1's rule by kind). Health premiums of a wage row follow the
  same shares; its coverage bit stays yearly (`streamCoverBits` and `coverA/B` unchanged: health is out of scope).
- **The withheld stream amounts move into STREAM_OUT.** `STREAM_OUT` gains `heldWagesA/B` and `heldPremiumA/B`: every
  wage row's before-start amount in a stub year (a row without months: `full × rowMonthsBefore`, i.e. `(m − 1) / 12`),
  and `preStartTaxPaid` takes them as they are (its `× rest` on the stream fields goes; SS and pensions keep `× rest`).
  `pre*` keeps its PR 1 meaning: the return's amounts (all of the row's months in the year).
- **Income changes.** Each month of the year takes the change active in that month by the existing rule (latest start
  wins), with the start compared as `(startAge, startMonth)`: `activeIncomeChange` breaks a tie of start ages by the
  later start month (a missing month is January, so rows without months keep today's pick). The year's base pay is the
  sum over its months of that month's pay, over 12. A year in which no month-dated row of that partner starts
  (`startMonth > 1`) or ends (`endMonth < 12`) takes today's whole-year path untouched.
- **What stays yearly** (spec: months on an income change move pay only): `chgA/B` (the year's change by whole ages)
  decides `jobA/B`, the job's premium and coverage, Medicare's age + 2 test (run-projection.js:1328) and the IRMAA
  appeal events (`irmaa.js:33-45`, keyed on ages, untouched).
- **Unemployment.** An Unemployed change's weeks `W = min(52, weeks)` run from its start month at 52/12 weeks a month.
  Its start year pays `min(W, 52 × (13 − ms) / 12)` weeks less the weeks before the plan start
  (`52 × (m − ms) / 12` when a stub year 0 has `m > ms`), floored at 0; the next year (the owner's age `startAge + 1`)
  pays the rest, `W − 52 × (13 − ms) / 12` when positive, less the weeks before the plan start when that year is a stub
  year 0 (`uiWeeksAfterStart(rest, m)`). The spill is paid while the partner is still under the retirement age (the
  same rule as the start year), whatever change is active then; a new job ending the benefit early is not modeled.
  Without a start month `ms = 1`: the start year pays `min(W, 52)` and nothing spills (weeks are capped at 52), as today.
- **Contributions in a stub year with month-dated pay** (refines PR 1's rule): they are priced on the year's pay
  (`payFull`: the blend over all 12 months; a stream item's `pay`: `full × rowMonthShare(row, age, 1)`) and multiplied
  by `contribShare = (cash earned pay) / (year earned pay)` over the main pay and the contributing streams, instead of
  `share`; when no month-dated pay touches year 0 (or the year pay is 0) it stays `share`, exactly. (A job starting in
  the plan's start month contributes on its whole pay, not on a twelfth of it.)
- **Readers that rebuild these amounts** (the Sankey's earned and other items, US and Canada) use the same helpers and
  the same expressions, so a stub or month-dated year still balances to the row.

## Review Focus

1. **A plan without row months, with and without a plan start month**: identical rows. `npm test` (golden, snapshots)
   and the PR 1 suites (`plan-start-*.test.js`, `pre-start-income.test.js`) pass unchanged (every task's Step 4).
2. **A row whose months all fall before the plan start** (side income January–April, plan start May): no cash, the
   return carries four months, a wage row's tax is withheld (Task 3 test `stream months before the start`).
3. **A same-year row with its end month before its start month**: share 0, no crash, the warning note (Tasks 1 and 6).
4. **Clearing a month select** writes no key (blank → deleted), and choosing January as a start or December as an end
   stores nothing (Task 6 Playwright).
5. **Unemployment weeks across a year end and a plan start** (Task 2 and Task 3 tests).

---

### Task 1: The share helpers and the normalizers

**Files:**
- Modify: `src/shared/core/income/year-share.js` (line 1 purpose comment: add "and a row's months")
- Modify: `src/shared/core/inputs/lists.js:96-102` (the `incomeSources` map), `src/us/core/inputs/list-rules.js:58-72`
- Test: `tests/unit/shared/row-months.test.js`

**Interfaces:**
- Produces (in `year-share.js`):
  - `rowStartMonth(row) -> number`: `row.startMonth` when an integer 2..12, else 1.
  - `rowEndMonth(row) -> number`: `row.endMonth` when an integer 1..11, else 12.
  - `rowHasMonths(row) -> boolean`: `rowStartMonth(row) !== 1 || rowEndMonth(row) !== 12`.
  - `rowMonthShare(row, age, from) -> number` and `rowMonthsBefore(row, age, m) -> number` ("Decisions").
  - `rowMonthKeys(x) -> object`: `{ startMonth }` / `{ endMonth }` for the valid stored values only (for the normalizers' spread).

- [ ] **Step 1: Write the failing test** (a world per `it`, CLAUDE.md rule 1; counted, rule 3):
  - `rowMonthShare({ startAge: 40, endAge: 50 }, 45, 1)` `1`; `(…, 39, 1)` and `(…, 51, 1)` `0`.
  - `{ startAge: 40, startMonth: 4, endAge: 50, endMonth: 3 }`: at 40 `9 / 12`, at 50 `3 / 12`, at 45 `1`; at 40 from 7 `6 / 12`.
  - `{ startAge: 40, startMonth: 3, endAge: 40, endMonth: 10 }` at 40: `8 / 12`; from 7 `4 / 12`; `rowMonthsBefore(…, 40, 7)` `4 / 12`.
  - `{ startAge: 40, startMonth: 9, endAge: 40, endMonth: 4 }` at 40: `0`; `rowMonthsBefore(…, 40, 12)` `0`.
  - `rowMonthsBefore({ startAge: 30, endAge: 50 }, 40, 11)` `10 / 12`; `({ startAge: 40, startMonth: 11, endAge: 50 }, 40, 11)` `0`.
  - `rowHasMonths({ startMonth: 1, endMonth: 12 })` false; `({ startMonth: 2 })` true; `({ endMonth: '3' })` false.
  - Normalizers (each planner for streams, US for changes, through `w.setState`): `startMonth: 4` kept; `1`, `13`,
    `2.5`, `'4'`, `null` dropped; `endMonth: 11` kept, `12` dropped; a row without months has exactly today's keys
    (`toStrictEqual` a literal); `monteCarloSeed` of a plan with a stream and an income change but no month keys equals
    its value on the branch base (a literal recorded before the change, as PR 1's test did).
- [ ] **Step 2:** `npx vitest run tests/unit/shared/row-months.test.js` → FAIL.
- [ ] **Step 3:** implement the helpers; both normalizers append `...rowMonthKeys(x)` after their existing keys.
- [ ] **Step 4:** run → PASS; `npm run test:unit`; `npm run analyze`.
- [ ] **Step 5: Commit** `Months PR 2: row month helpers and normalization`

### Task 2: US income changes by month

**Files:**
- Modify: `src/us/core/income/income-changes.js`
- Test: `tests/unit/us/income-change-months.test.js` (the existing `income-changes.test.js` must pass unchanged)

**Interfaces:**
- Consumes: Task 1's helpers.
- Produces:
  - `activeIncomeChange(inputs, p, age)`: unchanged signature; ties of `startAge` go to the later `rowStartMonth`, then the first row.
  - `incomeChangeBoundary(inputs, p, age) -> boolean`: a row of `p` (every row in a single-person plan) has
    `age === startAge && rowStartMonth > 1` or `age === endAge && rowEndMonth < 12`.
  - `basePayMonths(inputs, p, age, from) -> number`: the sum over months `from..12` of that month's pay (the month rule
    of "Decisions": a row is active in month k when `(age > s || k >= ms) && (age < e || k <= me)`; Unemployed pays 0;
    none: `incomeA` / `incomeB`), over 12. Today's dollars, before growth. Allocates nothing.
  - `basePayAt(inputs, p, age)`: `incomeChangeBoundary ? basePayMonths(inputs, p, age, 1) : <today's expression>`.
  - `unemploymentBenefitAt(inputs, p, age, m = 0) -> number`: the start-year part plus the spill ("Decisions"), today's
    dollars; `m` is the plan start month in a stub year 0, else 0. With `m === 0` and no months it is today's value.

- [ ] **Step 1: Write the failing test**:
  - Tie: two A rows from 50, one `startMonth: 6` listed first and one without: at 51 the month-6 row is active.
  - `incomeA: 120000`, a change at 41 `startMonth: 4` to `60000` (end 120): `basePayAt(…, 'A', 41)` `75000`;
    `basePayMonths(…, 41, 7)` `30000`; `basePayAt(…, 42)` `60000`; `basePayAt(…, 40)` `120000`.
  - The same change `endAge: 41, endMonth: 9`: at 41 `90000` (3 × 120000 + 6 × 60000 + 3 × 120000, over 12).
  - Unemployed `startAge: 41, startMonth: 4, weeks: 52, benefitWeekly: 1024`: at 41 `39936` (39 weeks), at 42 `13312`;
    with `m = 7` at 41 `26624`. `startMonth: 7` at 41 `26624`, at 42 with `m = 4` `13312`, with `m = 0` `26624`.
    Without months, weeks 52: at 41 `53248`, at 42 `0` (today's).
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS; `npx vitest run tests/unit/us/income-changes.test.js`.
- [ ] **Step 5: Commit** `Months PR 2: US income changes by month`

### Task 3: US engine

**Files:**
- Modify: `src/us/core/income/streams-and-lumps.js` (`streamAmountsForYear`, `STREAM_OUT`, `STREAM_CTX`,
  `listAmountsForYear`: a `startMonth` argument beside `share`)
- Modify: `src/us/core/projection/run-projection.js` (pay ~441-447, unemployment ~457-460, contributions ~581-588,
  the `preStartTaxPaid` call ~636-643)
- Modify: `src/us/core/income/pre-start.js` (the stream fields are the before-start amounts; comment updated)
- Test: `tests/unit/us/row-months-engine.test.js`

**Interfaces:**
- Consumes: Tasks 1-2.
- Produces: `STREAM_OUT.heldWagesA/B`, `heldPremiumA/B` (zeroed each call); contribution items gain `cash` (the item's
  cash pay); a loop-invariant `chgMonths` (any income change with months) read before the year loop.

- [ ] **Step 1: Write the failing tests** (single, no inflation, `incomeGrowth: 0`, `withdrawalTiming: 'end'`,
  `dividendYield: 0`, `hysaRate: 0`, `acaEnabled: false`, amounts powers of two or round):
  - `stream months, whole years` (retired at 50, `ageA: 50`): an 'other' stream 12288 from 51 `startMonth: 4` to 53
    `endMonth: 3`: `row.wages` year 1 `9216`, year 2 `12288`, year 3 `3072`, year 4 `0`.
  - `stream months in the stub` (`planStartMonth: 7`): a wage stream 12288 at the current age `startMonth: 3`,
    `endMonth: 10` (same age): year 0's `row.wages` is `4096`; its `row.tax` equals a no-month run's with a whole-year
    8192 wage stream that year (two runs, `toBe`); `row.preStartTaxPaid > 0`.
  - `stream months before the start` (`planStartMonth: 5`): an 'other' stream 12288 at the current age `endMonth: 4`
    only: year 0's `row.wages` is `0`; `row.tax` equals a no-month run's with a 4096 'other' stream; no `preStartTaxPaid`.
  - `pay by month` (working, `incomeA: 120000`, a change at age + 1 `startMonth: 4` to 60000): year 1's `row.wages`
    `75000`; with `planStartMonth: 7` and the change at the current age, year 0's `30000`.
  - `unemployment spill` (working to 70): Unemployed at age + 1 `startMonth: 4`, 52 weeks at 1024: year 1's
    `row.unemploymentBenefitA` `39936`, year 2's `13312`. With `planStartMonth: 7` and the row at the current age: year 0
    `26624`, year 1 `13312`.
  - `contributions on the month's pay` (`planStartMonth: 11`, `incomeA: 0`, a change at the current age `startMonth: 11`
    to 120000; 401(k) traditional deferral 100%): year 0's traditional contribution equals a no-month, no-start plan's
    whose `incomeA` is 20000 (two runs, `toBe`).
  - `no months` is pinned by the golden tests, the snapshots and the PR 1 suites (Step 4), which must pass unchanged.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.** Streams: a row with `rowHasMonths` uses the shares of "Decisions" for `amount`, `pre*`,
  premiums, `held*` and the item's `pay` / `cash`; a row without keeps every PR 1 expression and adds
  `full × rowMonthsBefore(row, age, m)` to `held*` in a stub. Pay: `bA = chgMonths && incomeChangeBoundary(inputs, 'A', age)`;
  `payFullA = workingA ? (bA ? basePayMonths(…, 1) : <today's>) * incomeFactor : 0`;
  `payA = stub ? (bA ? basePayMonths(…, startMonth) * incomeFactor : payFullA * share) : payFullA` (B the same).
  Unemployment: `uiA = workingA ? unemploymentBenefitAt(inputs, 'A', age, stub ? startMonth : 0) * factor : 0` (the
  `uiWeeksAfterStart` import moves to `income-changes.js` if unused here). Contributions: `contribShare` ("Decisions")
  replaces `share` in the stub block's multiplications when `bA || bB` or a contributing stream with months is active
  in year 0. `preStartTaxPaid` gets `streams.heldWagesA/B` and `heldPremiumA/B`. No snapshot or estimate change: all of
  these are fixed before the MAGI passes (a comment says so).
- [ ] **Step 4:** run → PASS; `npm run test:unit:us`; `npm run build && node tests/golden.js` (unchanged);
  `node tests/engine_purity.js`; `node tests/estimate_sites.js`; `node tests/survivor_symmetry.js`;
  `node tests/bench_runs_interleaved.js --warm-analysis` within noise of the branch base.
- [ ] **Step 5: Commit** `Months PR 2: US engine reads row months`

### Task 4: Canada engine

**Files:**
- Modify: `src/canada/core/income/year-stages.js:28-43` (`listAmountsForYear`: a `startMonth` argument)
- Modify: `src/canada/core/projection/run-projection.js:174` (pass it)
- Test: `tests/unit/canada/row-months.test.js`

- [ ] **Step 1: Write the failing tests**: Task 3's `stream months, whole years` (`row.wages`), `stream months in the
  stub` with an untyped stream (`row.wages` `4096`; `row.tax` equals a no-month run's with an 8192 stream), `stream
  months before the start` (`row.wages` `0`). A plan without row months is pinned by golden and the PR 1 suites.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement: when no stream has months, today's statements run as they are; otherwise `extraIncomeFull`
  is `Σ full × rowMonthShare(s, age, 1)` and `extraIncome` is `Σ full × rowMonthShare(s, age, stub ? startMonth : 1)`.
  Canada streams are not withheld (PR 1), so `preStartTaxPaid` is untouched.
- [ ] **Step 4:** run → PASS; `npm run test:unit:canada`; `node tests/survivor_symmetry.js`.
- [ ] **Step 5: Commit** `Months PR 2: Canada engine reads row months`

### Task 5: The Sankey's rebuilt amounts

**Files:**
- Modify: `src/us/core/income/sankey-columns.js:91-106`, `src/canada/core/income/sankey-columns.js:82-87`
- Test: `tests/unit/us/row-months-sankey.test.js`, `tests/unit/canada/row-months-sankey.test.js`

- [ ] **Step 1: Write the failing tests**: for Task 3's `stream months, whole years` year 1 and `stream months in the
  stub` year 0, the stream's Sankey item value is the row's stream cash (`9216`, `4096`); for `pay by month` year 1 the
  `wagesA` item is `75000`; the existing balance check the Sankey tests use (money in equals money out within their
  stated tolerance) holds for each of these rows.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement: a stream with months takes `full × rowMonthShare(s, ownerAge, share !== 1 ? m : 1)` (`m`
  from `planStartMonthOf(inputs)`); wages take `basePayMonths(…, share !== 1 ? m : 1) * incomeFactor` when
  `incomeChangeBoundary`, else today's expression.
- [ ] **Step 4:** run → PASS; `npm run test:unit`.
- [ ] **Step 5: Commit** `Months PR 2: the Sankey reads row months`

### Task 6: The month selects, copy, docs and badges

**Files:**
- Modify: `src/shared/core/inputs/dyn-fields.js` (`dynOptionsHtml` ~150: an absent key selects the `''` option;
  new `DYN_ROW_MONTH_FIELDS(kind)` or two field constants and `DYN_ROW_MONTHS_NOTE`)
- Modify: `src/shared/ui/inputs/dynamic-list-editing.js:47-49` (a `select` with `blank: true` deletes the key on `''`,
  checked before `numeric`)
- Modify: `src/us/core/inputs/dyn.js` (income streams ~247-248, income changes ~392-396: a month select after each age
  box, the note; the changes' `tip` and the weeks field's `short` "Paid from the start month" replacing "Paid in the
  first year", and "paid in the change's first year" in the tip becoming "paid from its start month; weeks past
  December are paid the next year"), `src/canada/core/inputs/dyn.js` (~78-79)
- Modify: `src/us/index.html` V224, `src/canada/index.html` V106
- Create: `test_row_months.js` (repo root)
- Modify: `README.md`, `CLAUDE.md` (the `basePayAt` invariant: it is the year's month-weighted base pay),
  `docs/architecture/lists.md` (row months, the shares, the selects), `docs/architecture/engine.md` ("Plan start
  month": composing with row months, `held*`, `contribShare`, the spill), `docs/architecture/inputs-and-ui.md` (the
  blank select), `docs/architecture/test-inventory.md`; `npm run analyze`

- [ ] **Step 1: Write the failing test** `test_row_months.js` (US and Canada; `__test_flushRender()` after each change):
  add an income stream; its row shows a "Start month" and an "End month" select, blank by default, with no key in
  state; choosing April writes `startMonth: 4` and changes `fireProjectionRows` in the start year; choosing the blank
  option again deletes the key; choosing December as the end month is the blank option (no key). US: an income change
  row shows both selects; a same-year row with the end month before the start month shows the warning note. At
  390×844 `scrollWidth > clientWidth` stays false.
- [ ] **Step 2:** `npm run build`, run → FAIL.
- [ ] **Step 3:** implement. Options: start `['', 'January']`, then `['2', 'February']` … `['12', 'December']`; end
  `['1', 'January']` … `['11', 'November']`, `['', 'December']`; `numeric: true, blank: true`. Labels "Start month"
  (`short` "In the start age's year") and "End month" (`short` "Last month received"; changes: "Last month it
  applies"). Note text: "Ends before it starts: no effect." (warn), shown when `startAge === endAge` and
  `rowEndMonth < rowStartMonth`.
- [ ] **Step 4:** `npm test` → PASS (golden and snapshots unchanged); `node test_row_months.js` → PASS;
  `npm run test:ui` → PASS.
- [ ] **Step 5: Commit** `Months PR 2: row month selects, copy and docs (US V224, Canada V106)`
