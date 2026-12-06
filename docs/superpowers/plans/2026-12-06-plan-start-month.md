# Plan start month and income before the plan start (Months PR 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An optional plan start month that makes year 1 a stub (flows and growth for the months left), plus optional
income earned before the plan start, which counts on year 1's tax return and adds no cash.

**Architecture:** One shared helper gives year 1's share `f1 = (13 − m) / 12` (1 without a month). Each year loop
reads the share once per year and multiplies year 0's recurring *cash* flows by it **at the loop's call sites**
(never by swapping the price factor, which several flows do not use, and never inside shared helpers that other
callers read for a full year). The *tax side* stays full-year where money ran before the start. The tax on withheld
earlier income is priced once, in year 0 before the MAGI passes, and returned to year 0's cash as its own flow term,
so every existing `totalTax` site stays as it is.

**Tech Stack:** Plain ESM under `src/`, esbuild, Vitest (`tests/unit/`), Playwright root scripts.

**Spec:** `docs/superpowers/specs/2026-12-06-plan-months-design.md` (approved 2026-12-06). This plan is its PR 1: the
plan start month, the before-start income, known income before the start (Social Security / CPP-OAS, pensions and
side-income rows already running), the withholding boxes, and the unemployment-weeks rule against the start. Row
months (PR 2) and loan start months with the payoff month (PR 3) are out of scope, except that loans and the mortgage
that run now pay from the plan start month (Task 3).

Reviewed three times (Opus twice, Fable once, 2026-12-06); every review's findings are folded in.

## Global Constraints

- With no `planStartMonth`, every figure is identical to today: `npm test` (golden, exact to the cent), the snapshot
  baselines, Monte Carlo seeds and saved-plan fingerprints are **unchanged**; no `npm run snapshot:update`.
- **New keys are written only when set**, never as defaults; a missing key means off. All of them are **left out of
  `monteCarloSeed` by name** (`src/shared/core/projection/simulate.js:66`, as `withdrawalTiming` and the what-if keys
  are, with a comment line), so turning the month on or off runs the same market paths.
- The new fields (both planners unless marked) and the only value stored for each:
  - `planStartMonth`: integer 2..12. January means the whole year: not stored.
  - `preStartIncomeA`, `preStartIncomeB`: money > 0 (taxable wages, W-2 box 1 / T4 box 14).
  - `preStartKindA`, `preStartKindB`: `'other'` (absent = wages; Canada label "Employment").
  - `preStartWithheldA`, `preStartWithheldB`: `false` (absent = withheld).
  - `pensionWithheldA`, `pensionWithheldB`: `false` (absent = withheld).
  - US `ssWithheldA`, `ssWithheldB`; Canada `cppOasWithheldA`, `cppOasWithheldB`: `true` (absent = not withheld).
  - The before-start and withheld keys are dropped by the normalizer while `planStartMonth` is absent (the engine
    ignores them then, so they must not change a fingerprint).
- **The new keys are not in `FIELDS`.** `FIELDS` cannot hold a set-only key: `tests/field_registry.js` requires every
  key in state, `wireFieldListeners` / `syncControls` wire every `type: 'number'` entry even when `manual`, and
  `normalizeState` writes a choice's `fallback`. So the keys are listed in a new `PLAN_START_KEYS` table (exported by
  `src/shared/core/inputs/plan-start-keys.js`, purpose comment: key, kind, stored value rule) that the normalizers,
  the MCP schema and the wiring read. One hand-written module, `src/shared/ui/inputs/plan-start-inputs.js` (purpose
  comment), writes a key or deletes it at its off value and syncs an absent key to its default display (a withheld box
  absent → ticked for pensions/before-start, unticked for SS/CPP-OAS; an absent amount → empty box). The MCP tool
  (`src/shared/ui/mcp-tools.js:34`) adds the keys to its schema and routes their writes through that module's exported
  `setPlanStartKey(key, value)` (which prunes). Add the module to CLAUDE.md's sanctioned-writes list in the same commit.
  The US normalizer is `src/us/ui/inputs/normalize-state.js`.
- Helpers test validity, not presence: the month counts only when `Number.isInteger(m) && m >= 2 && m <= 12`.
- A row gets a `share` key only in a stub year (the `row.unemploymentBenefit` convention, run-projection.js:3146);
  `preStartTaxPaid` likewise only when > 0. Readers use `row.share ?? 1`.
- Hot path: the share is one number per year; every year-0 branch is behind `share !== 1`; no allocation.
- One-time items stay whole: lumps, lump expenses, other asset buys and sales, a loan borrowed in year 0 (its cash),
  a future home purchase in year 0 (its down payment). The RMD stays whole.
- `projectedExpense` (the FI number, `retirementExpense`, the ladder target; `src/shared/core/*/projected-expense.js`)
  keeps reading **full-year** year-0 values: the share is applied in the year loop, and the loan / mortgage schedules
  expose a full-year year-0 payment for it (below).
- Year 0's ages, calendar year, inflation index, tax brackets and contribution limits are unchanged.
- Version badges: US V222 → V223, Canada V104 → V105. README feature list updated.
- Never commit the owner's real figures (public repo); tests use round invented numbers.

## Decisions this plan makes (owner's spec, filled in)

- **The stub year records no baseline.** In a stub year 0 the guardrail record is skipped, as a lump year skips it, at
  **every** site: `recordOwnNeed` (~51) and the direct `recordGuardrailWithdrawal` calls at ~2159 and ~2166. The
  `firstWithdrawal` writes (~1638, ~1643, ~2157, ~2164; Canada ~341, ~355) compare against
  `firstYear = retirementYear === 0 && share0 !== 1 ? 1 : retirementYear` (a loop-invariant computed once before the
  loop from `planYearShare(inputs, 0)`), so a plan retired now records year 1.
- **Yearly readers skip the stub.** A reader showing a yearly amount or rate from "the retirement row" uses the next
  row when that row has `share`; balances still come from the chosen row.
- **Reserve sizing uses the full year:** the bucket `bondTarget` / `reserveSpend` (~1506-1513) and `bridgeNeed`'s
  `reserveSpend` (~2421) read year 0's full-year recurring expenses (keep the unprorated values in locals), not the
  prorated ones divided back.
- **Payroll tax counts the earlier wages on both sides** (spec): FICA, the Social Security wage base, the Additional
  Medicare threshold and the SE wage-base offset (~482) see `stub wages + earlier wages`; `preStartTaxPaid` includes
  the payroll tax on withheld earlier wages, so it cancels. Canada the same for CPP/EI (`payrollItems`).
- **Deductions and housing on the return are full-year in every stub year**: property tax, mortgage interest and rent
  passed to `buildTaxProfile` use full-year values (the cash side is prorated). The schedules expose `fullYear0` and
  `fullInterest0`, and `housingForYear` gains a `fullYear` switch used by `projectedExpense` and the return.
- **Known income before the start:** Social Security a partner collects (`ssCollectingA/B`, and `ssSurvivorCollecting`
  for a widowed person), CPP/OAS with a start age **at or below** the current age, a pension with a start age at or
  below the current age, and a **side-income row active in year 0 whose start age is at or below the current age** (a
  missing month is January). Withheld: SS by `ssWithheld*`, CPP/OAS by `cppOasWithheld*`, pensions by
  `pensionWithheld*`; a US side-income row by kind (wages withheld; self-employment and other not); a Canada stream
  (no kind, no owner: one total on slot A) not withheld. A self-employment row's months before the start carry SE
  tax on the return (full-year `seA`); its stream health premium is prorated as cash.
- **Contributions are prorated** (spec): `retirementContributions` is called with the **full-year** pay (the pay
  before the share) and its money outputs are multiplied by `share` (US: `traditionalContrib*`, `rothContrib`, the
  `acct` arrays in place, `employerContrib`, the solo and stream cuts; `covered*` and `iraLimit*` untouched; Canada:
  RRSP, TFSA, FHSA the same). No `earnedExtra` parameter: the full-year pay is the compensation. The Roth catch-up
  test then reads the full-year pay as it is.
- **The tax return's SS and pension totals stay full-year.** The `ss` / `pension` locals keep the full-year values
  (they feed MAGI at ~723, ~1430, ~1691, and the profile); new `ssCash` / `pensionCash` locals feed only the flow
  (~1519-1521) and `row.ss` / `row.pension`. Canada the same: the flow (~259) reads `cppCash…oasCash`.
- **Canada's income-tested benefits are paid monthly:** in a stub year the cash keeps `share` of the year's benefits
  (`(1 − share) × benefitsFor(...)` is subtracted at the pre-withdrawal profile); the return's tax is unchanged.
- **Unemployment weeks:** only in year 0 of a stub, an Unemployed row starting at the current age (January, with no
  row months yet) pays `uiWeeksAfterStart(Math.min(52, weeks), m)` weeks. Later rows are untouched.

## Review Focus

1. **A December start (`share = 1/12`)**: year 0's flows are a twelfth, the RMD and one-time items whole, the FI
   number unchanged from a no-month run, the guardrail baseline from year 1 (Tasks 3 and 6 tests).
2. **Clearing the month** with before-start amounts entered: the amounts are dropped, rows equal a plan that never had
   them (Task 1 and Task 4 tests).
3. **The blank and January options** store nothing (Task 7 Playwright).
4. **Survivor / single-person / marry-later plans**: Partner B's before-start income in a single-person plan is
   ignored; the "alone" return uses the year's filing branch (Task 4; `tests/survivor_symmetry.js`).
5. **Historical, Monte Carlo and scenario runs** use the stub return in year 0 (Task 3 test through `runSourceFor`).

---

### Task 1: The fields and their normalization (both planners)

**Files:**
- Create: `src/shared/core/inputs/plan-start-keys.js`: `PLAN_START_KEYS` (shared keys) plus a country list from each
  side's seam (US `ssWithheldA/B`, Canada `cppOasWithheldA/B`), and `prunePlanStartKeys(state)` (the stored-value rules)
- Modify: `src/us/ui/inputs/normalize-state.js`, `src/canada/core/inputs/normalize-state.js` (call `prunePlanStartKeys`)
- Modify: `src/shared/core/projection/simulate.js` (`monteCarloSeed`: the keys left out by name)
- Test: `tests/unit/shared/plan-start-fields.test.js`

**Interfaces:**
- Produces: the stored keys of Global Constraints, nothing else.

- [ ] **Step 1: Write the failing test** (each planner):
  - `planStartMonth: 11` → `11`; `'11'` → `11` (both planners); `0`, `1`, `13`, `2.5`, `'x'`, `null` → absent.
  - `normalizeState({})` has none of the new keys; its `monteCarloSeed(2026, 500, s)` equals the literal recorded by
    running the same line on `main` before the change (write the literal into the test).
  - With `planStartMonth: 11`: `preStartIncomeA: -5` / `0` → absent, `50000` → `50000`; `preStartKindA: 'bogus'` /
    `'wages'` → absent, `'other'` → `'other'`; `preStartWithheldA: true` → absent, `false` → `false`; US
    `ssWithheldA: false` → absent, `true` → `true`.
  - Without `planStartMonth`: `preStartIncomeA: 50000`, `preStartWithheldA: false`, `pensionWithheldA: false` → absent.
  - `monteCarloSeed` of a plan with and without `planStartMonth: 11` is equal.
- [ ] **Step 2:** `npx vitest run tests/unit/shared/plan-start-fields.test.js` → FAIL.
- [ ] **Step 3:** implement `PLAN_START_KEYS` and `prunePlanStartKeys` (delete a key at its off value; drop the
  dependent keys without a month; numeric strings to numbers for `planStartMonth` in both planners), called by both
  normalizers. No `FIELDS` entry (Global Constraints); `node tests/field_registry.js` still passes.
- [ ] **Step 4:** run → PASS; `npm run build`.
- [ ] **Step 5: Commit** `Months PR 1: plan start month and before-start income keys`

### Task 2: The shared year-share helpers

**Files:**
- Create: `src/shared/core/income/year-share.js` (line 1 purpose comment, then a blank line)
- Test: `tests/unit/shared/year-share.test.js`

**Interfaces:**
- Produces:
  - `planStartMonthOf(inputs) -> number | 0`: the month when valid (integer 2..12), else 0.
  - `planYearShare(inputs, year) -> number`: `(13 − m) / 12` when `year === 0` and `m = planStartMonthOf(inputs)` is
    not 0, else `1`.
  - `stubReturn(r, share) -> number`: `r` itself when `share === 1`, else `Math.pow(1 + r, share) − 1`.
  - `uiWeeksAfterStart(weeks, m) -> number`: `Math.max(0, weeks − 52 * (m − 1) / 12)`; the caller passes
    `Math.min(52, weeks)` and calls it only in a stub year 0.

- [ ] **Step 1: Write the failing test**:
  - `planStartMonthOf({})` `0`; `({ planStartMonth: 0 })` `0`; `({ planStartMonth: 1 })` `0`; `({ planStartMonth: 11 })` `11`.
  - `planYearShare({}, 0)` `1`; `({ planStartMonth: 11 }, 0)` `2 / 12`; `({ planStartMonth: 11 }, 1)` `1`;
    `({ planStartMonth: 12 }, 0)` `1 / 12`; `({ planStartMonth: 0 }, 0)` `1`.
  - `stubReturn(0.07, 1)` `0.07`; `stubReturn(-0.4375, 0.5)` `-0.25`.
  - `uiWeeksAfterStart(26, 7)` `0`; `(52, 4)` `39`; `(Math.min(52, 60), 4)` `39`.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS; `npm run analyze`.
- [ ] **Step 5: Commit** `Months PR 1: year-share helpers`

### Task 3: US engine, year 0 as a stub (cash, healthcare, loans, growth)

**Files:**
- Modify: `src/us/core/projection/run-projection.js` (loop head ~395-530, `hcArgs` ~1125, spending ~1434, FICA ~1475,
  reserves ~1506-1513 and ~2421, growth ~1547, timing ~3056, the row ~3100-3150)
- Modify: `src/us/core/income/streams-and-lumps.js` (`STREAM_CTX.share`: recurring streams, their health premium
  (`premiumFactor`), `extraExpenses` and `assets.yearCarry` (~152); not lumps, lump expenses, asset buys and sales)
- Modify: the US `healthcareCost` (`hcArgs.share` on `healthcare`, `ltc`, `premA`, `premB`; the credit's MAGI untouched)
- Modify: `src/shared/core/income/spending-and-loans.js` (`loanSchedule`, `mortgageSchedule`, `revolvingSchedule`)
- Test: `tests/unit/us/plan-start-stub.test.js`

**Interfaces:**
- Consumes: Task 2's helpers.
- Produces: the loop local `share`; `row.share`; `hcArgs.share`; `STREAM_CTX.share`; the loan schedules gain
  `fullYear0` (the year-0 payment of a full year, which `projectedExpense` reads instead of `payments[0]`).

- [ ] **Step 1: Write the failing tests** (no inflation, `withdrawalTiming: 'end'`, `dividendYield: 0`,
  `hysaRate: 0`; amounts powers of two; each case run with `planStartMonth: 7` (share 0.5) and without):
  - `stub flows, working` (single, working, `acaEnabled: false`): pay, the job's health premium, base spending, an
    extra-expense row, a recurring income stream, rent (renter) are each exactly half the other run's; a one-time
    income and expense in year 0 are equal.
  - `stub flows, owner retired` (single, 70, retired, collecting SS, pension, owns a home, `acaEnabled: false`): SS,
    pension, property tax and insurance, healthcare are half; the FI number (`currentExpense`) is equal (no mortgage
    in this plan; the mortgage case is the `loans` test).
  - `stub RMD` (single, 75, traditional 262144): the RMD is equal in both runs.
  - `stub growth`: all-stock taxable 100000, no flows, a market-scenario spell with `stockReturn: -43.75` in year 0
    through `runSourceFor` (a crash rescales by `qNow/qPrev`, scenario-source.js:67: not a spell): year 0's end stock
    balance is `75000` (`Math.pow(0.5625, 0.5)` is `0.75` exactly; run on Node 22 and 24, CLAUDE.md rule 6).
  - `stub contributions`: working, 401(k) 50% of a 200000 wage, `planStartMonth: 7`: the contribution is half of the
    no-month run's (`toBe`).
  - `loans pay from the start month` (`planStartMonth: 11`): a loan running now, 0% rate, `principal` and `balance`
    24000, `term: 2`: payments `2000`, `12000`, `10000`; balances `22000`, `10000`, `0`; `fullYear0` is `12000`. The
    same for the mortgage. A revolving card owing 1200 at 0% with a fixed 100 payment: year 0 `200`, year 1 `1000`.
    Without the month, a 0% loan of 33000 over 27.5 years pays `1200` a year for 27 years, then `600`, then `0`
    (hand-computed: 100 a month).
  - `unemployment weeks` (`planStartMonth: 4`): an Unemployed change at the current age, 60 weeks at 1024: year 0
    pays `39 × 1024 = 39936`; the same row starting at the next age pays its full 52 weeks there.
  - `no month`: `rows[0]` has no `share` key.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.** `share = planYearShare(inputs, year)` at the loop head. When `share !== 1`, multiply at
  the call sites: `payA` / `payB`, the job health premiums (~474), the cash SS and pension (new `ssCash` / `pensionCash`
  locals for the flow and the row; `ss`, `pension`, `ssA/B`, `pensionA/B` stay full-year: "Decisions"), the housing outputs used for **cash** (rent, property costs, maintenance; keep the full values for
  the return and for reserve sizing), base spending (~1434), `inv` (priced with the **raw** `hysa` and yield, then
  times `share`), the recurring list outputs (`STREAM_CTX.share`; `STREAM_OUT` gains `preWagesA/B`, `preOtherA/B`, `preSelfA/B`: the
  unprorated amounts of rows that ran before the start, zeroed each call, same owner and dead routing, for Task 4),
  `hcArgs.share`, and the contributions ("Decisions": full-year pay in, outputs times `share`). Returns: destructure the
  raw values as `stockReturn0` / `bondReturn0` and make `stockReturn` / `bondReturn` / `hysaY` the stubbed values for
  **every** existing read (growth ~1547, timing ~3056, and the replays that must match the ledger: `INH_CTX.stockReturn`
  ~460, the IRA-basis split ~552, ~598-599, ~705, ~1368-1369, `inheritedApply` ~1548, `inhRate` ~3061; home and
  other-asset growth too); only `investmentIncome` (~541) reads the raw `hysa` and `bondYield`. FICA (~1475) and the SE wage-base offset (~482) are Task 4's. Loans: a row that runs now
  starts its year-0 month loop at month `m − 1` only when `m` is valid (else 0, as today); the term counts
  `Math.ceil(term) × 12` payments from the first month (identical to `year − s < term` for every existing term);
  `mortgageSchedule` the same; `revolvingSchedule` takes the offset so its calendar-year grouping starts at the start
  month. Each schedule returns `fullYear0`; `projectedExpense` reads it for year 0. Add `row.share` only when
  `share !== 1`.
- [ ] **Step 4:** run → PASS; `npm run test:unit:us`; `npm run build && node tests/golden.js` (unchanged);
  `node tests/engine_purity.js`; `node tests/bench_runs_interleaved.js --warm-analysis` within noise of `main`.
- [ ] **Step 5: Commit** `Months PR 1: US year 0 as a stub`

### Task 4: US engine, income before the plan start on the return

**Files:**
- Create: `src/us/core/income/pre-start.js` (purpose comment): `preStartTaxPaid(ctx, yearFacts) -> number`
- Modify: `src/us/core/projection/run-projection.js` (year 0 after `filingStatusFor` ~533; `buildTaxProfile` ~607;
  FICA ~1475; SE offset ~482; the flow after ~1535, before `flowOwn`; the row)
- Test: `tests/unit/us/pre-start-income.test.js`

**Interfaces:**
- Consumes: Task 2; Task 3's `share`, `ssFullA/B`, `pensionFullA/B` and the full-year housing values.
- Produces: `preStartTaxPaid(ctx, yearFacts)`: the household's `taxFor` plus payroll tax on the **withheld** earlier
  money alone (ticked before-start amounts; `(1 − share)` of withheld SS, pensions and wage-kind side-income rows that
  ran before the start), built through `buildTaxProfile` with every other input 0 (so `seOn: false`, the year's filing
  status, the survivor remap and the marry-later two-filer branch all come from the same code). `yearFacts` carries
  the year-0 values the loop has at that point (filing, singlePerson, ages, the full-year amounts). Computed once in
  year 0 after `filingStatusFor`, before the MAGI passes. Row key `preStartTaxPaid` only when > 0.

- [ ] **Step 1: Write the failing tests** (single person; `hysaRate: 0`, `dividendYield: 0`, 0% returns, no inflation):
  - `on the return, not in cash`: retired at 50, no other income, cash enough for the year, `planStartMonth: 12`,
    `preStartIncomeA: 65536`, `preStartKindA: 'other'`, `preStartWithheldA: false`: year 0's `row.tax` equals the tax
    of a no-month run of the same plan with a 65536 'other' income stream that year (two runs, `toBe`) minus nothing
    else (spending set so neither run draws from a taxable account); `row.wages` equals the run without the earlier
    income.
  - `withheld is already paid`: working, with a surplus, `preStartIncomeA: 65536` withheld vs. not: `row.tax` equal;
    total investable money at the end of year 0 is higher in the withheld run by `row.preStartTaxPaid`, written out
    as `Math.abs(diff − row.preStartTaxPaid) <= 1e-6` (a sum reassociation is not exact).
  - `SS before the start, withheld`: `ssCollectingA: true`, `planStartMonth: 7`, a withheld before-start 65536 'other'
    and `ssWithheldA: true` vs. `false`: `row.preStartTaxPaid` is larger with the SS box ticked; the taxable SS equals
    that of a no-month run carrying a 65536 'other' stream that year; the year's MAGI equals that run's too.
  - `side income before the start`: a wage-kind income stream active from an age below the current one,
    `planStartMonth: 7`: the return carries the full-year amount, cash half, and `row.preStartTaxPaid > 0`.
  - `payroll counts both`: contributions and premiums 0, before-start wages 131072 (not withheld) plus stub wages:
    `row.tax` equals a no-month run's whose year pay is 131072 + the stub wages (two runs).
  - `ignored without a month`, `single person ignores B`: rows `toStrictEqual` the plan without the amounts.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.** In year 0 when the month is valid: `buildTaxProfile` gets the full-year SS / pension /
  side-income for those that ran before the start, the full-year property tax, mortgage interest and rent, and the
  before-start amounts on their owner's slot (`'wages'` on the wage side, `'other'` on `streamOtherA/B`); the survivor
  remap and the single-person rule (B ignored) apply as to every slot. FICA and the SE offset add the earlier wages.
  The flow term `if (preTax > 0) flow += preTax` goes after ~1535 and before `flowOwn` (it is the year's own money,
  so it is in `flowOwn` too). The values are constants fixed before the passes: no snapshot or estimate change (a
  comment says so). The full-year side-income amounts come from Task 3's `STREAM_OUT.pre*` fields. A module scratch
  object in `pre-start.js`, if any, is registered in `tests/engine-purity.json`.
- [ ] **Step 4:** run → PASS; `npm run test:unit:us`; `node tests/survivor_symmetry.js`; `node tests/estimate_sites.js`.
- [ ] **Step 5: Commit** `Months PR 1: US income before the plan start`

### Task 5: Canada engine

**Files:**
- Modify: `src/canada/core/projection/run-projection.js` (~127-280; `wages` ~163 and `flowOwn` ~259 are `const`:
  add the terms where they are declared)
- Modify: `src/canada/core/income/year-stages.js`: `listAmountsForYear` (share on recurring items only),
  `healthcareCost` (~181), `retirementContributions` (~240: full-year pay in, outputs times `share`), the benefits
  ("Decisions": cash keeps `share`), `buildTaxProfile` (~46: new per-slot parameters
  `preWageA/B`, `preOtherA/B`, carried through the deceased-A remap ~141; `payrollItems` sees the earlier wages)
- Create: `src/canada/core/income/pre-start.js`: `preStartTaxPaid(ctx, yearFacts)` priced with **`incomeTaxCA`** plus
  CPP/EI (not `taxFor`, which nets off GIS and provincial benefits, tax.js:357)
- Test: `tests/unit/canada/plan-start.test.js`

**Interfaces:**
- Consumes: Task 2; the loan schedules' `fullYear0` (Task 3). Produces `row.share`, `row.preStartTaxPaid` as Tasks 3-4.

- [ ] **Step 1: Write the failing tests**: Task 3's `stub flows` (Canada's: pay, spending, an extra expense, a stream,
  housing, CPP/OAS collected, pension, healthcare halved; a one-time item and the RRIF minimum equal; the FI number
  equal), `stub growth`, `loans`; Task 4's `on the return, not in cash`, `withheld is already paid` (with a withheld
  before-start 65536 and `cppOasWithheldA: true` vs. false for a CPP collected before the start: the term is larger
  with the box ticked), `ignored without a month`, and a deceased-A survivor case where B's before-start income lands
  on the survivor's slot.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement as Tasks 3-4. **Step 4:** `npm run test:unit:canada`;
  `node tests/survivor_symmetry.js`. **Step 5: Commit** `Months PR 1: Canada plan start month and before-start income`

### Task 6: The stub year's records and yearly readers

**Files:**
- Modify: `src/us/core/projection/run-projection.js` (`recordOwnNeed` ~51, `recordGuardrailWithdrawal` calls ~2159 and
  ~2166, `firstWithdrawal` ~1638, ~1643, ~2157, ~2164), `src/canada/core/projection/run-projection.js` (~341, ~355)
- Modify: `src/us/ui/results/render.js:71`, `src/canada/ui/results/render.js:43`, `src/us/ui/plans/print-report.js:65`,
  `src/canada/ui/plans/print-report.js:31`, `src/shared/ui/plans/scenario-comparison.js:18`, and any tile or verdict
  reader of a yearly amount from a row (grep `retirementYear` in `src/*/ui`)
- Test: `tests/unit/us/plan-start-records.test.js`, `tests/unit/canada/plan-start-records.test.js`

- [ ] **Step 1: Write the failing tests**: retired single person living on cash only (no tax), spending 12000,
  healthcare, LTC, rent and property costs 0, no inflation, guardrails on, `planStartMonth: 12`: `firstWithdrawal` is
  `12000` (year 1's), not `1000`; without the month it is `12000` from year 0.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement (the guardrail skip beside the lump-year skip at every site; the
  `firstWithdrawal` sites compare against `firstYear`, "Decisions").
  **Step 4:** run → PASS; `npm run test:unit`. **Step 5: Commit** `Months PR 1: the stub year's records and readers`

### Task 7: The inputs module, UI copy, the year-0 label, docs, badges

**Files:**
- Create: `src/shared/ui/inputs/plan-start-inputs.js` (purpose comment; one exported wiring function called once from
  each `main.js`): the listeners and sync for every new key (Global Constraints)
- Create: `src/shared/core/format/stub-label.js`: `yearLabel(calendarYear, row, planStartMonth) -> string`
- Modify: `src/us/index.html`, `src/canada/index.html` (markup: `<select id="planStartMonth">` with "Not set (full
  year)" and January..December, January writing nothing; `#preStartFields` (amount, kind, withheld, A and B), the
  withheld boxes beside SS / CPP-OAS / each pension; copy; badges V223 / V105)
- Modify: `src/shared/ui/charts/cash-flow-chart.js:175`, `src/shared/ui/charts/sankey.js:383`,
  `src/shared/ui/charts/sankey-fullscreen.js:46`, `src/us/ui/plans/csv-columns.js:19`,
  `src/canada/ui/plans/csv-columns.js:14` (CSV keeps the numeric year and adds a "Months" column only when a row has
  `share`), the results table's year cell
- Modify: `src/us/core/income/sankey-columns.js` (~87-102, ~185-197) and `src/canada/core/income/sankey-columns.js`
  (~74-82): the rebuilt recurring items times `row.share ?? 1`; `src/shared/ui/charts/cash-flow-parts.js:37`: the tax
  part is `row.tax − (row.preStartTaxPaid ?? 0)` (Vitest: a stub row's Sankey and cash-flow parts balance to the row)
- Create: `test_plan_start_month.js` (repo root)
- Modify: `CLAUDE.md` (sanctioned writes: `plan-start-inputs.js`), `README.md`, `docs/architecture/engine.md`
  ("Plan start month": the share, the cash/tax split, the records, `fullYear0`), `docs/architecture/inputs-and-ui.md`
  (set-only keys, the manual module), `docs/architecture/lists.md` (loans' month counting),
  `docs/architecture/test-inventory.md`; `npm run analyze`

- [ ] **Step 1: Write the failing tests**: Vitest `yearLabel(2026, { year: 0, share: 2 / 12 }, 11)` is
  `'2026 (Nov–Dec)'`; `(2026, { year: 0, share: 1 / 12 }, 12)` is `'2026 (Dec)'`; `(2027, { year: 1 }, 11)` is
  `'2027'`. Playwright `test_plan_start_month.js`, US and Canada: `#preStartFields` hidden until a month is chosen and
  again after "Not set" or January, and then `'planStartMonth' in state` is false (read through a `__test_` hook);
  the pension withheld box shows ticked and the SS box unticked with their keys absent; choosing November gives
  `fireProjectionRows[0].share === 2 / 12` and the cash-flow hover text `${CURRENT_YEAR} (Nov–Dec)` (year from the
  page); entering 50000 before-start income changes `fireProjectionRows[0].tax` and not `.wages`; export then import
  keeps the keys; at 390×844 `scrollWidth > clientWidth` stays false. `__test_flushRender()` after each `fill`.
- [ ] **Step 2:** `npm run build`, run → FAIL.
- [ ] **Step 3:** implement. Copy: the month select's `<small>` "The month your balances are as of"; the before-start
  amount's info bubble: "Taxable wages (W-2 box 1) or other taxable income you were paid this year before the plan
  start. It counts on this year's tax return but not in cash: it is already in your balances. Tax withheld: its tax
  was taken out of the pay." (Canada: "T4 box 14".) Withheld boxes: "Tax withheld".
- [ ] **Step 4:** `npm test` → PASS (golden and snapshots unchanged); `node test_plan_start_month.js` → PASS;
  `npm run test:ui` → PASS.
- [ ] **Step 5: Commit** `Months PR 1: inputs, labels, copy and docs (US V223, Canada V105)`
