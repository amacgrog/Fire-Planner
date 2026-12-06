# Plan start month and income before the plan start (Months PR 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An optional plan start month that makes year 1 a stub (flows and growth for the months left), plus optional
income earned before the plan start, which counts on year 1's tax return and adds no cash.

**Architecture:** One shared helper gives year 1's share `f1 = (13 − m) / 12` (1 without a month). Each year loop
reads the share once per year and multiplies year 0's recurring *cash* flows by it **at their outputs** (never by
swapping the price factor, which several flows do not use), while the *tax-side* figures stay full-year where income
ran before the start. The tax on withheld earlier income is priced once per run, before the year loop, and returned
to year 0's cash as its own flow term, so every existing `totalTax` site stays as it is.

**Tech Stack:** Plain ESM under `src/`, esbuild, Vitest (`tests/unit/`), Playwright root scripts.

**Spec:** `docs/superpowers/specs/2026-12-06-plan-months-design.md` (approved 2026-12-06). This plan is its PR 1: the
plan start month, the before-start income, known income before the start (Social Security / CPP-OAS and pensions),
the withholding boxes, and the unemployment-weeks rule against the start. Row months (PR 2) and loan start months
with the payoff month (PR 3) are out of scope, except that loans and the mortgage that run now pay from the plan
start month (Task 3): a stub year that paid twelve loan payments would be wrong.

## Global Constraints

- With `planStartMonth` unset, every figure is identical to today: `npm test` (golden, exact to the cent), the
  snapshot baselines, the Monte Carlo seeds and saved-plan fingerprints are **unchanged**; no `npm run snapshot:update`.
- **New keys are written only when set**, never as defaults (a default key changes every `monteCarloSeed`,
  `src/shared/core/projection/simulate.js:66`, and every fingerprint). `defaults` gets no new key; the normalizers keep
  a key only when it is valid and not its "off" value; readers treat a missing key as off. Also add the keys to
  `monteCarloSeed`'s appended-when-set handling (the `incomeChanges` pattern: hashed only when present).
- The new fields, both planners unless marked, and their "off" (absent) meaning:
  - `planStartMonth`: integer 2..12 (1 means the whole year: dropped, as absent).
  - `preStartIncomeA`, `preStartIncomeB`: money > 0.
  - `preStartKindA`, `preStartKindB`: `'other'` (absent = `'wages'`; Canada label "Employment").
  - `preStartWithheldA`, `preStartWithheldB`: `false` (absent = withheld).
  - `pensionWithheldA`, `pensionWithheldB`: `false` (absent = withheld).
  - US `ssWithheldA`, `ssWithheldB`; Canada `cppOasWithheldA`, `cppOasWithheldB`: `true` (absent = not withheld).
- A row gets a `share` key only in a stub year (the `row.unemploymentBenefit` convention, run-projection.js:3146).
  Readers use `row.share ?? 1`.
- Hot path: the share is one number read once per year; every year-0 branch is behind `share !== 1`; no allocation.
- One-time items stay whole: one-time income and expenses (lumps), lump expenses, other asset buys and sales.
- Only income that ran before the start goes on the return without cash: Social Security a US partner already
  collects (`ssCollectingA/B`), CPP/OAS whose start age is below the current age (Canada), and a pension whose start
  age is below the current age. Side-income rows wait for row months (PR 2).
- Year 0's ages, calendar year, inflation index, tax brackets, contribution limits and the RMD are unchanged.
- Version badges: US V222 → V223, Canada V104 → V105. README feature list updated.
- Never commit the owner's real figures (public repo); tests use round invented numbers.

## Decisions this plan makes (the spec's "annualized" call, revised)

- **The stub year records no baseline.** Dividing year 0's flow by the share would multiply the full-year RMD, the
  lumps and a nonlinear tax. So in a stub year 0 the guardrail record and `firstWithdrawal` are skipped, as a lump year
  already skips them (`recordOwnNeed`, run-projection.js:52), and the first full year records them.
- **Yearly readers skip the stub.** A reader that shows a yearly amount or rate from "the retirement row" uses the next
  row when that row is a stub year 0 (balances are not divided by anything).
- **Reserve sizing uses the full year.** The bucket `bondTarget` / `reserveSpend` (~1506-1513) and `bridgeNeed`'s
  `reserveSpend` (~2421) are sized on year 0's prorated expenses divided by the share (the expenses are linear in it;
  lumps are excluded from those sums already: check and keep it so).
- **IRA (US) / RRSP (Canada):** before-start wages count as compensation, so the IRA cap is
  `Math.min(wageA + earnedExtraA, iraLimitA)`. The contribution is still paid from the plan's year-0 cash. In Canada
  the RRSP room term changes the same way; nothing else reads it, so it has no test of its own.
- **Roth catch-up test** (`wageA > rothCatchupThreshold`, contributions.js:204) reads the full-year wage
  (`wageA / share`), as it is a prior-year-wages test.
- **Unemployment weeks against the start:** with no row months yet, an Unemployed row starts in January of its start
  year, so `52 × (m − 1) / 12` weeks fall before the start and are dropped: weeks paid in year 0 =
  `max(0, weeks − 52 × (m − 1) / 12)`. (The spill into the next year comes with row months, PR 2.)

## Review Focus

1. **A December start (`share = 1/12`) for a retired couple**: year 0's spending, SS, healthcare and growth are a
   twelfth; the RMD is whole; the guardrail baseline comes from year 1 (Task 6 test).
2. **Before-start income with the month cleared**: the amounts are ignored entirely in tax and cash (Task 4 test
   `ignored without a month`).
3. **Month 1 chosen**: normalized away, identical to no month (Task 1 test).
4. **Survivor / single-person plans**: Partner B's before-start income in a single-person plan is ignored; the
   survivor remap and the marry-later two-filer return price the "alone" tax correctly (Task 4 tests;
   `tests/survivor_symmetry.js`).
5. **Historical, Monte Carlo and market-scenario runs** use the stub return in year 0 (Task 3 test through
   `runSourceFor`).

---

### Task 1: The fields (both planners)

**Files:**
- Modify: `src/us/ui/inputs/fields.js`, `src/canada/core/inputs/fields.js` (`FIELDS` entries)
- Modify: `src/us/core/inputs/normalize-state.js` (or where US `normalizeState` lives), `src/canada/core/inputs/normalize-state.js`
- Modify: `src/shared/core/projection/simulate.js` (`monteCarloSeed`: the new keys appended when present)
- Modify: `src/us/index.html`, `src/canada/index.html` (inputs only; Task 7 writes the copy)
- Test: `tests/unit/shared/plan-start-fields.test.js`

**Interfaces:**
- Produces: the keys of Global Constraints, present only when set; `state.planStartMonth` is an integer 2..12 or absent.

- [ ] **Step 1: Write the failing test** (each planner):
  - `planStartMonth: 11` → `11`. `0`, `13`, `2.5`, `'x'`, `1`, `null` → key absent. `'11'` → `11` in **both**
    planners (US `normalize-state.js:19` converts numeric strings; make Canada do the same for this key).
  - A plan with none of the new keys normalizes with none of them (`'planStartMonth' in s` is `false`, etc.).
  - `preStartIncomeA: -5` and `0` → absent (explicit clamp); `50000` → `50000`. `preStartKindA: 'bogus'` → absent;
    `'other'` → `'other'`. `preStartWithheldA: true` → absent; `false` → `false`. US `ssWithheldA: false` → absent.
  - `monteCarloSeed(2026, 500, plan)` is equal for a plan and the same plan normalized (no new keys), and differs when
    `planStartMonth: 11` is added.
- [ ] **Step 2:** `npx vitest run tests/unit/shared/plan-start-fields.test.js` → FAIL.
- [ ] **Step 3:** Implement the `FIELDS` entries (`planStartMonth` as `ssSurvivorStartAge`'s shape:
  `type: 'choice', valueAs: 'number', values: [null, 2, …, 12], fallback: null`; bools as `ssCollectingA`; the kind a
  `choice`; amounts money fields), every one with `mcp: true`, and the normalizer rules above (delete a key at its off
  value). Markup: `<select id="planStartMonth">` with a blank "Not set (full year)" option, January shown but mapping
  to blank, then February..December; a `#preStartFields` block (amount, kind, withheld, for A and B); `ssWithheldA/B`
  beside `ssCollectingA/B`; `pensionWithheldA/B` beside each pension amount; Canada `cppOasWithheldA/B` beside CPP/OAS.
  `#preStartFields` and each withheld box use `reveals` hidden while `planStartMonth` is absent. Undo, autosave and
  export carry the keys through `state` (check `__test_` export round-trip in Task 7).
- [ ] **Step 4:** run → PASS; `npm run build` succeeds; `npm run analyze` if a module's exports changed.
- [ ] **Step 5: Commit** `Months PR 1: plan start month and before-start income fields`

### Task 2: The shared year-share helpers

**Files:**
- Create: `src/shared/core/income/year-share.js` (line 1 purpose comment, then a blank line)
- Test: `tests/unit/shared/year-share.test.js`

**Interfaces:**
- Produces:
  - `planYearShare(inputs, year) -> number`: `(13 − inputs.planStartMonth) / 12` when `year === 0` and the key is
    present, else `1`.
  - `stubReturn(r, share) -> number`: `r` itself when `share === 1`, else `Math.pow(1 + r, share) − 1`.
  - `preStartOn(inputs) -> boolean`: the `planStartMonth` key is present.
  - `uiWeeksAfterStart(weeks, inputs) -> number`: `weeks` without a month, else `Math.max(0, weeks − 52 * (m − 1) / 12)`.

- [ ] **Step 1: Write the failing test**:
  - `planYearShare({}, 0)` `1`; `({ planStartMonth: 11 }, 0)` `2 / 12`; `({ planStartMonth: 11 }, 1)` `1`;
    `({ planStartMonth: 12 }, 0)` `1 / 12`.
  - `stubReturn(0.07, 1)` `0.07`; `stubReturn(-0.4375, 0.5)` `-0.25` (`Math.pow(0.5625, 0.5)` is exactly `0.75`).
  - `preStartOn({})` false; `({ planStartMonth: 2 })` true.
  - `uiWeeksAfterStart(26, {})` `26`; `(26, { planStartMonth: 7 })` `0`; `(52, { planStartMonth: 4 })` `39`.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS; `npm run analyze`.
- [ ] **Step 5: Commit** `Months PR 1: year-share helpers`

### Task 3: US engine, year 0 as a stub (cash, healthcare, loans, growth)

**Files:**
- Modify: `src/us/core/projection/run-projection.js` (loop head ~395-530, `hcArgs` ~1125, spending ~1434,
  reserves ~1506-1513 and ~2421, growth ~1547, the row ~3100-3150)
- Modify: `src/us/core/income/streams-and-lumps.js` (`STREAM_CTX.share`, applied to recurring streams and
  `extraExpenses` only, ~144-156), `src/us/core/income/year-stages.js` (`housingForYear` outputs ~18-26),
  `src/us/core/healthcare/aca.js` or wherever `healthcareCost` lives (`hcArgs.share` on `healthcare`, `ltc`, `premA`,
  `premB`), `src/us/core/income/contributions.js` (catch-up test)
- Modify: `src/shared/core/income/spending-and-loans.js` (`loanSchedule`, `mortgageSchedule`, `revolvingSchedule`)
- Test: `tests/unit/us/plan-start-stub.test.js`

**Interfaces:**
- Consumes: `planYearShare`, `stubReturn`, `uiWeeksAfterStart` (Task 2).
- Produces: the loop local `share`; `row.share` in a stub year 0 only; `hcArgs.share`; `STREAM_CTX.share`.

- [ ] **Step 1: Write the failing tests** (single person unless said; amounts powers of two so halving is exact;
  `withdrawalTiming: 'end'`, `dividendYield: 0`, no inflation):
  - `stub flows` (`planStartMonth: 7`, share 0.5, vs. the same plan without it): year 0's pay, base spending, an
    extra-expense row, a recurring income stream, rent, property tax and insurance, the job's health premium,
    SS (collecting), pension, ACA premium (a retired under-65 plan) are each exactly half the other run's; a one-time
    income and a one-time expense in year 0 are equal in both; the RMD (a 75-year-old) is equal in both.
  - `stub growth`: all-stock taxable 100000, no flows, a market scenario of −43.75% in year 0 through `runSourceFor`,
    `planStartMonth: 7`: year 0's end stock balance is `75000`.
  - `loans pay from the start month`: a loan running now, 0% rate, `principal: 24000`, `balance: 24000`, `term: 2`
    (1000 a month), `planStartMonth: 11`: payments year 0 `2000`, year 1 `12000`, year 2 `10000`; balances `22000`,
    `10000`, `0`. The same for the mortgage (`mortgage`, `mortgagePrincipal`, `mortgageYears`). A revolving card with
    a fixed 100 payment and 1200 owed at 0%: year 0 pays `200`, year 1 `1000`.
  - `unemployment weeks`: an Unemployed change starting at the current age, 26 weeks at 1024 a week,
    `planStartMonth: 4`: year 0's benefit is `(26 − 13) × 1024` = `13312`.
  - `no month`: `rows[0]` has no `share` key.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.** `share = planYearShare(inputs, year)` at the loop head; when `share !== 1`:
  multiply `payA` / `payB`, the health premiums (~474), SS and pension's cash values (keep the full values in
  `ssFullA/B`, `pensionFullA/B` for Task 4), the housing outputs (rent, property costs, maintenance) and the recurring
  list outputs (via `STREAM_CTX.share`), base spending (~1434), and `investmentIncome`'s result (~541) by `share`;
  set `hcArgs.share` (healthcare, LTC and the premiums inside `healthcareCost` are multiplied; the credit's MAGI is
  untouched); replace the year's `stockReturn`, `bondReturn` and `hysa` with `stubReturn(x, share)` before their first
  use; pay `uiWeeksAfterStart(weeks)` weeks in year 0. The catch-up test reads `wageA / share`. Reserve sizing:
  per "Decisions". Leave `factor` and `incomeFactor` themselves untouched. Loans: a row that runs now starts its
  year-0 month loop at `planStartMonth − 1` and the term counts `term × 12` payments (not `year − s < term`);
  `mortgageSchedule` the same; `revolvingSchedule` takes the month offset so its calendar-year grouping starts at the
  start month. Add `row.share` only when `share !== 1`.
- [ ] **Step 4:** run → PASS; `npm run test:unit:us`; `npm run build && node tests/golden.js` → unchanged;
  `node tests/engine_purity.js`; `node tests/bench_runs_interleaved.js --warm-analysis` within noise of `main`.
- [ ] **Step 5: Commit** `Months PR 1: US year 0 as a stub`

### Task 4: US engine, income before the plan start on the return

**Files:**
- Create: `src/us/core/income/pre-start.js` (purpose comment): `preStartTaxPaid(ctx, yearFacts) -> number`
- Modify: `src/us/core/projection/run-projection.js` (`buildTaxProfile` call ~607, the flow sum, the row)
- Modify: `src/us/core/income/contributions.js` (`retirementContributions` gains `earnedExtraA = 0, earnedExtraB = 0`)
- Test: `tests/unit/us/pre-start-income.test.js`

**Interfaces:**
- Consumes: `preStartOn` (Task 2); Task 3's `share`, `ssFullA/B`, `pensionFullA/B`.
- Produces: `preStartTaxPaid(ctx, yearFacts)`: the household's `taxFor` on the **withheld** earlier income alone
  (ticked before-start amounts, plus `(1 − share)` of withheld SS and pensions collected before the start), built
  through `buildTaxProfile` with every other input 0 (so `seOn: false`, the year-0 filing status, the survivor remap
  and the marry-later two-filer branch all come from the same code); `yearFacts` is the year-0 values the loop
  already has (filing, singlePerson, ages). Row key `preStartTaxPaid` only when > 0.

- [ ] **Step 1: Write the failing tests** (single person, no other income, no balances to draw on except cash enough
  for the year, no investment income, so the tax is the earlier income's alone unless said):
  - `on the return, not in cash`: `planStartMonth: 12`, `preStartIncomeA: 50000`, `preStartKindA: 'other'`,
    `preStartWithheldA: false`: year 0's `row.tax` equals the tax of a no-month run of the same plan with a 50000
    'other' income stream for that year (two runs, `toBe`); year 0's `row.wages` is the same as the run without the
    earlier income.
  - `withheld is already paid`: a **working** plan with a surplus (no draws), `preStartWithheldA: true` vs. `false`:
    `row.tax` equal in both; the withheld run's year-0 end cash is higher by exactly `row.preStartTaxPaid`
    (0% returns).
  - `SS collected before the start`: `ssCollectingA: true`, `planStartMonth: 7`: year 0's SS on the return is
    `ssFullA` (taxable-SS figures equal to a no-month run's), cash SS is half; `ssWithheldA: true` adds
    `row.preStartTaxPaid > 0`.
  - `ignored without a month`: `preStartIncomeA: 50000` with no `planStartMonth` → rows `toStrictEqual` the plan
    without it.
  - `single person ignores B`: `singlePerson: true`, `preStartIncomeB: 50000`, `planStartMonth: 11` → rows
    `toStrictEqual` the plan without the B amount.
  - `IRA cap`: `preStartKindA: 'wages'` 100000, stub wages 4096, IRA 100%: the IRA contribution equals `iraLimitA`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.** In year 0 when `preStartOn`: give `buildTaxProfile` `ssFullA/B` and `pensionFullA/B`
  for those collected before the start, the `'wages'` amounts on `wageA/B`'s tax side (FICA stays on the stub wages),
  the `'other'` amounts on `streamOtherA/B`. Compute `preStartTaxPaid` once before the year loop and add it to year
  0's flow as its own appended term (`if (preTax > 0) flow += preTax` beside the unemployment term, not inside
  `wages`). The values are per-year constants fixed before the MAGI passes: no snapshot or estimate change (say so in
  a comment; `node tests/estimate_sites.js` passes). Pass `earnedExtraA/B` to `retirementContributions`.
- [ ] **Step 4:** run → PASS; `npm run test:unit:us`; `node tests/survivor_symmetry.js`; `node tests/estimate_sites.js`.
- [ ] **Step 5: Commit** `Months PR 1: US income before the plan start`

### Task 5: Canada engine

**Files:**
- Modify: `src/canada/core/projection/run-projection.js` (~127-280; `wages` ~163 and `flowOwn` ~259 are `const`:
  add the new terms where they are declared), `src/canada/core/income/year-stages.js` (`listAmountsForYear` share on
  recurring items only, `housingForYear`, `healthcareCost` ~181, `retirementContributions` ~240, `cppAndOasIncome`)
- Modify: `src/shared/core/income/spending-and-loans.js` if Canada's loans use it (Task 3 already changed it)
- Create: `src/canada/core/income/pre-start.js`: `preStartTaxPaid(ctx, yearFacts)` priced with **`incomeTaxCA`**,
  not `taxFor` (Canada's `taxFor` nets off GIS and provincial benefits, tax.js:357)
- Test: `tests/unit/canada/plan-start.test.js`

**Interfaces:**
- Consumes: Task 2's helpers. Produces the same `row.share`, `row.preStartTaxPaid` and behaviors as Tasks 3-4.

- [ ] **Step 1: Write the failing tests**: Task 3's `stub flows` (Canada's flows: pay, spending, an extra expense,
  a stream, housing, CPP/OAS collected, pension, healthcare; a one-time item and the RRIF minimum whole), `stub growth`
  and `loans`; Task 4's `on the return, not in cash`, `withheld is already paid` (`cppOasWithheldA: true` with a CPP
  start age below the current age), `ignored without a month`.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement as Tasks 3-4. **Step 4:** `npm run test:unit:canada`;
  `node tests/survivor_symmetry.js`. **Step 5: Commit** `Months PR 1: Canada plan start month and before-start income`

### Task 6: The stub year's records and yearly readers

**Files:**
- Modify: `src/us/core/projection/run-projection.js` (`recordOwnNeed` ~51, `firstWithdrawal` sites ~1638, ~1643,
  ~2157, ~2164), `src/canada/core/projection/run-projection.js` (~341, ~355)
- Modify: `src/us/ui/results/render.js:71`, `src/canada/ui/results/render.js:43`, `src/us/ui/plans/print-report.js:65`,
  `src/canada/ui/plans/print-report.js:31`, `src/shared/ui/plans/scenario-comparison.js:18`, and any tile or verdict
  reader of a yearly amount from a row (grep `retirementYear` in `src/*/ui`)
- Test: `tests/unit/us/plan-start-records.test.js`, `tests/unit/canada/plan-start-records.test.js`

**Interfaces:**
- Consumes: `row.share`.
- Produces: a stub year 0 records no guardrail entry and no `firstWithdrawal`; the next retired year does
  (`retirementYear` itself is unchanged). Readers: when the chosen row has `share`, yearly amounts and rates come
  from the next row; balances from the chosen row.

- [ ] **Step 1: Write the failing tests**: retired single person, guardrails on, `planStartMonth: 12`:
  `firstWithdrawal` equals year 1's recorded withdrawal (read from the same run's guardrail record), not year 0's;
  without the month it is year 0's as today.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement (the skip is one more condition beside the lump-year skip; the
  record moves to "the first non-stub retired year"). **Step 4:** run → PASS; `npm run test:unit`.
- [ ] **Step 5: Commit** `Months PR 1: the stub year's records and yearly readers`

### Task 7: UI copy, the year-0 label, docs, badges

**Files:**
- Create: `src/shared/core/format/stub-label.js`: `yearLabel(calendarYear, row, planStartMonth) -> string`
- Modify: `src/shared/ui/charts/cash-flow-chart.js:175`, `src/shared/ui/charts/sankey.js:383`,
  `src/shared/ui/charts/sankey-fullscreen.js:46`, `src/us/ui/plans/csv-columns.js:19`,
  `src/canada/ui/plans/csv-columns.js:14` (CSV keeps the numeric calendar year and adds a "Months" column only when a
  row has `share`), the results table's year cell
- Modify: `src/us/index.html`, `src/canada/index.html` (labels, descriptors, info bubbles; badges V223 / V105)
- Create: `test_plan_start_month.js` (repo root)
- Modify: `README.md`, `docs/architecture/engine.md` ("Plan start month": the share, the cash/tax split, the records),
  `docs/architecture/inputs-and-ui.md` (the fields, set-only keys), `docs/architecture/lists.md` (loans' month
  counting), `docs/architecture/test-inventory.md`; `npm run analyze`

- [ ] **Step 1: Write the failing tests**: Vitest `yearLabel(2026, { year: 0, share: 2 / 12 }, 11)` is
  `'2026 (Nov–Dec)'`; `(2026, { year: 0, share: 1 / 12 }, 12)` is `'2026 (Dec)'`; `(2027, { year: 1 }, 11)` is
  `'2027'`. Playwright `test_plan_start_month.js`, US and Canada: `#preStartFields` hidden until a month is chosen and
  again after choosing "Not set" or January; choosing November gives `fireProjectionRows[0].share === 2 / 12` and the
  cash-flow hover's year text `${CURRENT_YEAR} (Nov–Dec)` (year read from the page); entering 50000 before-start income
  changes `fireProjectionRows[0].tax` and not `fireProjectionRows[0].wages`; export then import keeps the keys; at
  390×844 `scrollWidth > clientWidth` stays false. `__test_flushRender()` after each `fill`.
- [ ] **Step 2:** `npm run build`, run → FAIL.
- [ ] **Step 3:** implement. Copy: the month select's `<small>` "The month your balances are as of"; the before-start
  amount's info bubble: "Income you were paid this year before the plan start. It counts on this year's tax return
  but not in cash: it is already in your balances. Tax withheld: its tax was taken out of the pay." Withheld boxes:
  "Tax withheld".
- [ ] **Step 4:** `npm test` → PASS (golden and snapshots unchanged); `node test_plan_start_month.js` → PASS;
  `npm run test:ui` → PASS.
- [ ] **Step 5: Commit** `Months PR 1: labels, copy and docs (US V223, Canada V105)`
