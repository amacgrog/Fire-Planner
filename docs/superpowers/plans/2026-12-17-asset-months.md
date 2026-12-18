# Fractional-age series PR 3: buy and sell months for the US other assets (US V252) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An other-asset row (US) takes an optional buy month and sell month, so a part-year purchase or sale is set with a month instead of a fractional age.

**Architecture:** Two optional row keys, `buyMonth` and `sellMonth`, read only through two helpers in `src/shared/core/income/other-assets.js`. The months move the carrying cost in the buy and sale years and the linked loan's first payment, last payment and payoff, exactly as the home purchase's `buyMonth` (Months PR 3) moves rent and the purchase mortgage. The price, the value, the gain and the cash of the purchase and the sale stay yearly. A row without a month runs the existing statements, so every existing plan is bit-identical.

**Tech Stack:** plain ES modules under `src/`, Vitest (`tests/unit/`), Playwright (`test_other_assets.js`).

**Spec:** this document's "Design" section (a small change: the short design, approved by the owner 2026-12-17, lives here rather than in `docs/superpowers/specs/`). Series context: `docs/roadmap.md` ("Fractional-age series"; PR 1 #176, PR 2 #177), `docs/superpowers/specs/2026-12-06-plan-months-design.md` (this PR reverses its non-goal "no months on other asset purchases and sales").

**Branch:** `claude/asset-months` from `main` once #179 (V251) has merged. Badge US V252; Canada unchanged (it has no other assets; the shared files it runs are unchanged for it, since `assetNamingLoan` is null there).

## Design (approved 2026-12-17)

Why: the owner's rule (2026-12-16) is that only the retirement ages are fractional and a part-year goes through a month picker. Other assets were the one dated item left with whole-year ages only.

- **Inputs.** `buyMonth` (bought rows only: hidden while "I own it now" is ticked) beside the buy age; `sellMonth` (only while the sell age is a number) beside the sell age. Month selects, blank = January = today's behaviour. Stored only as an integer 2..12; anything else is absent.
- **What a month moves:**
  - Carrying cost in the buy year: the months from the buy month on, `(13 - b) / 12` of the year's carry.
  - Carrying cost in the sale year: the months before the sale, `(s - 1) / 12` of the year's carry (today: 0).
  - A linked loan of a bought row makes its first payment in the buy month, its last in the month before the sale month; the sale pays the balance owed then.
  - Year 0 of a stub (a plan start month `m`): a purchase counts from `max(b, m)` (cash month), as `buyMonthOf` does for the home; the whole-year figures (`extraExpenseFull`, `fullYear0`, the plan-time expense) count from the raw `b`.
- **What stays yearly:** the purchase price, the value and its growth, the basis, the gain and its tax, the purchase cash (a lump expense in the buy year) and the sale cash (in the sale year). A sale is still at least the year after the purchase.
- **Approaches considered.** (1) Months move only the flows that are monthly today (carry, loan), as the home purchase does: picked, it matches the one existing precedent and needs no monthly value. (2) Also grow the value to the month (sale value at `R^((s-1)/12)` past the year top): rejected, the home purchase does not, and it would split the year's net worth between two values. (3) Allow buying and selling in the same year: rejected, rare, and it would break the `sale >= buy + 1` invariant the engine and the notes rely on.

## Global Constraints

- Bit-identical for every row without a month: the golden tests, `snapshot_ui` and every existing Vitest suite pass unchanged; no baseline is re-recorded. Where a new branch is added, the old expression runs unchanged when the month is 1.
- A month key is stored only as an integer 2..12 (`buyMonth` only on a row with `owned: false`; `sellMonth` only on a row whose `sell` is a number). The fingerprint and the seed (`withoutInertListKeys`) never see an inert one.
- Engine rules (CLAUDE.md): the engine reads `ctx.inputs` only, allocates nothing new per year on the hot path (no arrays or objects in `assetAmountsForYear` / `assetCarry`), and never imports a store module.
- Copy: month names in full in the selects ("June"), short in the notes (`monthYear`, "Jun 2040").
- Badge: US `V251` -> `V252` in `src/us/index.html`. README's feature list and `docs/architecture/lists.md` ("Other assets (US only)") updated in the same commit as the UI. `docs/roadmap.md`: PR 3 marked done.
- Unit tests follow the Vitest rules in CLAUDE.md (through `world()`, exact `toBe` / `toStrictEqual`, the check counter where a suite already uses one: update its `NEW_COUNT`).

## Review Focus

1. A month left on a row that no longer reads it ("I own it now" ticked after a buy month was set; the sell box blanked after a sell month was set): the engine ignores it and the plan fingerprint does not change (Task 1 tests).
2. A year-0 purchase whose buy month is before the plan start month: carry and loan count from the start month; the whole-year figures from the buy month (Task 2 and Task 3 tests).
3. A death in the sale year with a sell month: the loan's pre-sale payments are paid once, the sale pays the rest once, nothing in the death-year lump (Task 3 test).
4. A loan the schedule pays off before the sell month in the sale year: payoff 0, the payoff note shows the last payment month, not the sale (Task 3 test).
5. An old save (no month keys, or a stored 1, 13, '6' string, 6.5): loads to the same rows as today, except `'6'` which is read as 6, as `rowMonthKeys` reads it (Task 1 test).

---

### Task 1: The month keys and the helpers

**Files:**
- Modify: `src/shared/core/income/other-assets.js` (new exports; `assetCarry` gains a parameter)
- Modify: `src/us/core/inputs/list-rules.js` (`normalizeUsOtherAssets`)
- Modify: `src/shared/core/inputs/lists.js` (`withoutInertListKeys`)
- Test: `tests/unit/us/asset-months.test.js` (new)

**Interfaces:**
- Produces:
  - `assetBuyMonth(a) -> 1..12`: `a.buyMonth` when `!a.owned` and it is an integer 2..12, else 1.
  - `assetSellMonth(a) -> 1..12`: `a.sellMonth` when `typeof a.sell === 'number'` and it is an integer 2..12, else 1.
  - `assetCarry(a, ageA, year, factor, from = 1)`: the year's carrying cost on the basis the caller then multiplies by its year share. `from` is the first month the period counts (the plan start month in a stub year 0, else 1). Held years other than the buy and sale years, and a buy or sale month of 1: `a.carry * factor` exactly as today. Buy year with `b = assetBuyMonth(a) > 1`: `a.carry * factor` when `b <= from` (a year-0 buy month at or before the plan start: the whole period, never `x * k / k`), else `a.carry * factor * (13 - b) / (13 - from)`. Sale year with `s = assetSellMonth(a) > 1`: `a.carry * factor * (s - 1) / 12` (a sale is never in year 0, so `from` is 1 there). Sale year with `s === 1`: 0 as today.

- [ ] **Step 1: Write the failing tests** in `tests/unit/us/asset-months.test.js` (header comment, `makeCounter`, `afterAll` count as in `other-assets-run.test.js`). Copy that file's `asset()` helper (`:30`, explicit `growth: 0, depreciation: 0`: the normalizer's property default is growth 0.5, which would price a 100,000 purchase at 100,500) and build every asset row in Tasks 1-3 through it:
  - `helpers: the months a row reads` — `assetBuyMonth` gives 6 for `{owned:false,buyMonth:6}`, 1 for `{owned:true,buyMonth:6}`, 1 for buyMonth 1, 13, 6.5, absent; `assetSellMonth` gives 7 for `{sell:65,sellMonth:7}`, 1 for `{sell:'keep',sellMonth:7}`.
  - `assetCarry: buy month 4 and sell month 7, carry 12000, factor 1` — buy year 9000, a middle year 12000, sale year 6000, the year after 0; with no months: buy year 12000, sale year 0 (the asset `{buyAge:61, sell:64}` at `ageA` 60).
  - `assetCarry in a stub year 0` — row bought at 60 (year 0) with buyMonth 10: `from` 7 gives 6000 (12000 × 0.5), `from` 1 gives 3000; with buyMonth 4: `from` 7 gives 12000, `from` 1 gives 9000.
  - `normalizer keeps a month only where it is read` — `w.setState` with rows: `{owned:false,buyMonth:6,sell:65,sellMonth:7}` keeps both; `{owned:true,buyMonth:6}` drops `buyMonth`; `{sell:'keep',sellMonth:7}` drops `sellMonth`; `buyMonth` 1, 13, 6.5, `''` absent; `'6'` read as 6.
  - `fingerprint key order` — `JSON.stringify(withoutInertListKeys(...))` of a row given `sellMonth` then `buyMonth` equals that of the normalized row (`buyMonth` then `sellMonth`).
  - `fingerprint ignores an inert month` — `withoutInertListKeys` of a state whose owned row carries `buyMonth: 6` and whose kept row carries `sellMonth: 7` (written after the normalizer, as an edit would leave them) equals that of the same state without them (`toStrictEqual`).

- [ ] **Step 2: Run to verify they fail:** `npx vitest run tests/unit/us/asset-months.test.js` — FAIL (`assetBuyMonth` is not a function).

- [ ] **Step 3: Implement** the two helpers and `assetCarry`'s `from` in `other-assets.js` (purpose comments as the file's style); in `normalizeUsOtherAssets` read the months with the same reader as `rowMonthKeys` (a number, or a non-blank numeric string) and spread `buyMonth` / `sellMonth` into the returned row only under the rules above, after `priceBasis` (so an old save's row keeps its key order); in `withoutInertListKeys` map `out.otherAssets` to drop `buyMonth` on an owned row and `sellMonth` on a row whose `sell` is not a number, and re-emit a kept `buyMonth` then `sellMonth` last in that order (a live edit can add them in either order; the fingerprint stringifies unsorted); return the row itself when the row has neither key, so a plan without months hashes as before.

- [ ] **Step 4: Run** `npx vitest run tests/unit/us/asset-months.test.js tests/unit/us/other-assets.test.js tests/unit/us/other-assets-run.test.js` — PASS.

- [ ] **Step 5: Commit** `Asset months: the buyMonth / sellMonth keys and helpers (PR 3, task 1)`.

### Task 2: The carrying cost in the year loop, the Sankey and the plan-time expense

**Files:**
- Modify: `src/shared/core/income/other-assets.js` (`newAssetRun`'s literal gains `yearCarryFull`)
- Modify: `src/us/core/income/streams-and-lumps.js` (`assetAmountsForYear`, `listAmountsForYear`; the `yearCarryFull !== yearCarry` comparison comes before `assets.yearCarry *= share`, ~:250)
- Modify: `src/us/core/income/sankey-columns.js:~212-215`
- Modify: `src/shared/core/income/projected-expense.js:43` (no change of call: `from` defaults to 1, the whole-year figure; add a comment saying so)
- Test: `tests/unit/us/asset-months.test.js`

**Interfaces:**
- Consumes: `assetCarry(a, ageA, year, factor, from)` (Task 1).
- Produces: `assets.yearCarry` (the period's carry, after the share, as today) and a new run field `assets.yearCarryFull` (the whole year's carry, `from` 1, before any share), added to `newAssetRun`'s literal after `yearRest` (same object shape for every run).

- [ ] **Step 1: Write the failing tests** (run tests through `engine(w).simulateRaw()` as `other-assets-run.test.js` does; single person of 60, inflation 0, Texas, rent 0, as its `SINGLE`):
  - `carry follows the buy and sell months` — asset `{buyAge:61, buyMonth:4, sell:64, sellMonth:7, carry:12000, price:100000}`: `rows[y].assetCarry` is `[0, 9000, 12000, 12000, 6000, 0]` for y 0..5; `rows[1].assetBuy` 100000 and `rows[4].assetSale` 100000 (the cash unchanged); `rows[y].extraExpense` equals the same plan without the asset plus that carry.
  - `no month: the same rows as today` — the same asset without the months, and with `buyMonth: 1, sellMonth: 13` in the raw state (the normalizer drops both): `rows` `toStrictEqual` each other.
  - `stub year 0, bought this year` — `planStartMonth: 7`, asset `{buyAge:60, buyMonth:10, carry:12000}`: `rows[0].assetCarry` 3000; with `buyMonth: 4`, 6000. The plan-time expense (`makeProjectedExpense`, as in `other-assets-run.test.js`'s last test) for year 0 counts 3000 for buyMonth 10 and 9000 for buyMonth 4 (whole year from the raw month).
  - `Sankey reconciles` — in `row-months-sankey.test.js`'s style, no reconcile issue in either case: (a) `planStartMonth: 7`, asset bought at 60 with buyMonth 10, carry 12000: year 0's `assetCarry:0` item is 3000; (b) no plan start month, asset `{buyAge:61, buyMonth:4, sell:64, sellMonth:7, carry:12000, loan:0}` with the 120000 rate-0 loan of Task 3: year 4's `assetCarry:0` item is 6000 and its `loan:0` item 6000 (the one reconcile of the new sale-year payment against `row.loanPayment`).

- [ ] **Step 2: Run to verify they fail** — FAIL on the buy-year carry (12000, not 9000).

- [ ] **Step 3: Implement.** `assetAmountsForYear` gains a `startMonth` argument (passed explicitly from `listAmountsForYear`; today it takes none, `streams-and-lumps.js:184`). It passes `from = startMonth || 1` when `year === 0` (else 1) into the summed `assetCarry`; only when `year === 0 && startMonth > 0` does it also sum `carryFull` with `from` 1 in the same loop (no second call per row in other years, no allocation); otherwise `yearCarryFull = yearCarry`. In `listAmountsForYear`, only when `assets.yearCarryFull !== assets.yearCarry`: `extraExpenseFull` is (the sum before the asset carry was added) + `yearCarryFull`, built from the pre-carry sum rather than as a difference; every other plan keeps the existing statements verbatim. In `sankey-columns.js` pass the same `from` (year 0 with `share !== 1`: `planStartMonthOf(inputs)`, else 1).

- [ ] **Step 4: Run** `npx vitest run tests/unit/us/asset-months.test.js tests/unit/us/other-assets-run.test.js tests/unit/us/row-months-sankey.test.js` — PASS.

- [ ] **Step 5: Commit** `Asset months: the carrying cost follows the buy and sell months (PR 3, task 2)`.

### Task 3: The linked loan

**Files:**
- Modify: `src/shared/core/income/spending-and-loans.js` (`loanSchedule`, `loanYearPayment`, and the comment blocks above them and above `loanPayoffOf` at ~:43, "sales have no month", and ~:236-246); `loanPayoffOf` itself is unchanged
- Modify: `src/shared/core/inputs/dyn-fields.js:136-138` (`loanPayoffNote`'s sale line reads `assetSellMonth(assetNamingLoan(state, i))`)
- Test: `tests/unit/us/asset-months.test.js`, `tests/unit/shared/loan-months.test.js` (its count, if it asserts one)

**Interfaces:**
- Consumes: `assetBuyMonth`, `assetSellMonth` (Task 1).
- Produces: a schedule whose `payments[endYear]` holds the pre-sale months' payments and whose `payoff` is the balance at the sale. The schedule keeps its keys and their order (one shape: `revolving-loan.test.js:120`, `named-loan.test.js:30`); `loanPayoffOf` keeps returning `{ sale: true, year }` (`loan-months.test.js:94`).

Rules for `loanSchedule` when an asset names the row (`asset !== null`), b = `assetBuyMonth(asset)`, s = `assetSellMonth(asset)`, m = `planStartMonthOf(inputs)`:
- First month: a bought row starts at month `b` of its start year; in year 0 at `max(b, m || 1)`. (Today: January, or `m` in year 0.) An owned row is unchanged.
- `fullYear0` of a bought row in year 0 with `b > 1`: the payments from month `b` to December (the raw month, as the home's `fullYear0`). The recompute starts at `fullOff = b - 1` and is bounded by `month - fullOff < n`, as `buildDeferredMortgage` does (~:389); it runs only when `off !== fullOff` (today's recompute at ~:308 starts at 0 with `month < n`, and stays that way for every other row).
- The month loop stops at the sale: no payment in a year after `endYear`, and in `endYear` only months `0 .. s - 2`. `payoff` is the balance after those months (`balances[endYear - 1]` when `s === 1`, as today); `payments` and `balances` are 0 from the sale on (`balances[endYear]` 0; `payments[endYear]` the pre-sale months).
- The sale stops the loop only when `endYear <= last`; `payoff` is read only when `endYear - 1 <= last`, else 0 (today's guard, ~:318). A loop that simply ran out at `last` is not a sale stop.
- `lastPayYear` / `lastPayMonth` are the loop's last payment, set to null only when `endYear <= last` and the sale stopped the loop with a payment still due: at the stop point `balance > 0 && k < n`. For `s === 1` this is exactly today's `endYear <= lastPayYear` rule (~:326), including a term that ends with a balance left and a sale at `last + 1`; not `payoff > 0`, which differs in both.

`loanYearPayment` order: `year > endYear` -> 0; survivor period and `year > deathYear` -> 0; `year === endYear` -> `payments[year] || 0` (0 when `s === 1`, today's value); then the death-year rule and the normal payment as today.

- [ ] **Step 1: Write the failing tests** (loan `{principal:120000, balance:0, rate:0, term:10, extra:0}`: 1,000 a month, exact at rate 0 and inflation 0; read the schedule with `m.loanSchedules(await w.ctx())` as `other-assets-run.test.js` does):
  - `loan from the buy month to the month before the sale` — asset `{buyAge:61, buyMonth:4, sell:64, sellMonth:7, price:200000, loan:0}`: `payments.slice(0,6)` `[0, 9000, 12000, 12000, 6000, 0]`, `payoff` 81000, `balances[4]` 0, `rows[4].loanPayment` 6000, `rows[4].loanPayoff` 81000, `[lastPayYear, lastPayMonth]` `[null, null]`.
  - `no months: the schedule of today` — the same asset without months: `payments[4]` 0, `payoff` 120000 - 36000 = 84000 (years 1-3), `endYear` 4.
  - `year-0 purchase before the plan start` — `planStartMonth: 7`, asset `{buyAge:60, buyMonth:4, loan:0, price:200000}` kept: `payments[0]` 6000 (July on), `fullYear0` 9000 (April on); buyMonth 10: `payments[0]` 3000, `fullYear0` 3000.
  - `death in the sale year` — `{ ...DEATH, loans: [the 120000 rate-0 loan], survivorDeathAge: 64, otherAssets: [asset({ buyAge: 61, buyMonth: 4, sell: 64, sellMonth: 7, price: 200000, loan: 0, owner: 'A' })] }` (`DEATH`: `other-assets-run.test.js:160`; a bought row, not `owned`): `rows.map(r => r.loanPayment).slice(0, 6)` `[0, 9000, 12000, 12000, 6000, 0]`, `rows[4].loanPayoff` 81000, `loanPayoff` on row 4 only.
  - `death before the sale year` — the same plan with `survivorDeathAge: 63`: `rows[3].loanPayment` 99000 (120000 − 9000 − 12000, the death-year balance), `rows[4].loanPayment` 0, no row has `loanPayoff` (pins `loanYearPayment`'s order: the survivor check before `year === endYear`).
  - `sale past the horizon` — a schedule built with `last = endYear - 1` (the sale one year past it): `toStrictEqual` the schedule today's code gives (payoff from `balances[last]`, lastPay kept); and with `last = endYear - 2`: payoff 0, lastPay kept.
  - `paid off in the sale year before the sell month` — loan `{principal:15000, rate:0, term:1.25}` (1,000 a month, 15 payments) on an asset bought at 61 (month blank), sold at 62 month 7: `payoff` 0, `[lastPayYear, lastPayMonth]` `[2, 3]`, `loanPayoffOf` `{ sale: false, year: 2, month: 3 }` (today's code says the sale paid it). Without the sell month the result is today's `[null, null]` and `{ sale: true, year: 2 }`.
  - `payoff note shows the sale month` — `loanPayoffNote` for the first test's loan reads `Paid off at the asset's sale in Jul <year> (age 64)`; with no sell month, today's text `in <year> (age 64)`. `<year>` is `CURRENT_YEAR + 4`, read from `shared/core/inputs/current-year.js` through `w.load`, never a literal.

- [ ] **Step 2: Run to verify they fail.**

- [ ] **Step 3: Implement** the rules above; move `endYear`'s computation above the loop. `loanPayoffNote`: when `p.sale`, `sm = assetSellMonth(assetNamingLoan(state, i))`; `sm > 1` uses `monthYear(CURRENT_YEAR + p.year, sm)`, else the year alone as today.

- [ ] **Step 4: Run** `npx vitest run tests/unit/us/asset-months.test.js tests/unit/shared/loan-months.test.js tests/unit/us/loan-months-run.test.js tests/unit/us/other-assets-run.test.js` — PASS; then `npm run test:unit` — PASS.

- [ ] **Step 5: Commit** `Asset months: the linked loan starts and ends with the months (PR 3, task 3)`.

### Task 4: The row's selects, notes and docs (V252)

**Files:**
- Modify: `src/us/core/inputs/dyn.js` (`otherAssets.fields`; the list's `tip` at ~:171, whose "until the year before the sale" becomes false; `assetRowStatus`; `assetNote` at ~:65, "What is still owed at the sale" names the sell month; the loan row's `assetLoanNote` at ~:82, "starts when the asset is bought (at age N) and ends when it is sold", names both months; `fresh` unchanged: no month keys)
- Modify: `src/shared/core/inputs/dyn-fields.js` (export a month-select builder for any key, or reuse `dynRowMonthField`'s option list: one `MONTH_NAMES`)
- Modify: `src/us/ui/plans/print-report.js:60` (the buy text names the month)
- Modify: `src/us/index.html` (badge V252), `README.md`, `docs/architecture/lists.md` (the other-assets section and the hashing line at ~:416), `docs/architecture/engine.md` (~:675 "Loan start months and the purchase month": the asset's buy and sell months; ~:813 `assetYearTop`'s payoff), `docs/architecture/test-inventory.md` (an entry for `tests/unit/us/asset-months.test.js` beside `other-assets-run` / `loan-months`), `docs/roadmap.md`
- Test: `tests/unit/us/other-assets-ui.test.js`, `test_other_assets.js`

**Interfaces:**
- Consumes: `assetBuyMonth`, `assetSellMonth` (Task 1); `monthYear` (existing).
- Produces: fields `{ key: 'buyMonth', kind: 'select', numeric: true, blank: true, label: 'Buy month', short: "In the buy age's year", showIf: (it) => !it.owned }` after `buyAge`, and `{ key: 'sellMonth', ..., label: 'Sell month', short: "In the sell age's year", showIf: (it) => typeof it.sell === 'number' }` after `sell`; options January (value '') .. December ('12'), as `dynRowMonthField`'s start month. Both get a tip (below).

- [ ] **Step 1: Write the failing tests.**
  - `other-assets-ui.test.js`: `assetRowStatus` reads `Sold at 64 (July)` with `sellMonth: 7`, `Sold at 64` without; `assetNote` for a bought row with a loan and `buyMonth: 4` says the loan starts `in April, at age 61` (without a month: today's `at age 61`); `assetLoanNote` of that loan row names April and, with `sellMonth: 7`, July. (The print-report line is checked in `test_other_assets.js`: `otherAssetRows` is private to a DOM module.)
  - `test_other_assets.js` (extend; update its header comment): add a row bought at A + 1, carry 12,000; the "Buy month" select is visible and the "Sell month" select hidden (kept); pick April, `__test_flushRender()`, `fireProjectionRows[1].assetCarry` is 9000; the print report's line reads `bought in April at <A + 1>` (beside the existing report check, ~:147); Undo: the select is back on January and `fireProjectionRows[1].assetCarry` is 12000; pick April again; type a sell age, the "Sell month" select appears; pick July, the row header reads `Sold at <age> (July)`; tick "I own it now", "Buy month" hides and the plan's rows equal those of the same row typed without a buy month; untick it again. Run the 390×844 check while both selects are visible: no horizontal scroll.

- [ ] **Step 2: Run to verify they fail:** `npx vitest run tests/unit/us/other-assets-ui.test.js`; `npm run build && node test_other_assets.js`.

- [ ] **Step 3: Implement** the fields (through the field descriptors: a select writes through `applyEdit` like every list-row select; nothing new in the listeners), the status and note texts, the print line (`bought in April at 61`; a year-0 purchase with a month: `bought this April`, without: today's `bought this year`); the list tip's carrying-cost sentence: "The carrying cost is spending from the purchase (its month, if set) until the sale (its month, if set; else the year before the sale age), rising with inflation."; the loan notes name a set month ("in April, at age 61", "in July"); the field tip on "Buy month": "The month of the purchase in the buy age's year. The carrying cost and a linked loan's payments start then; the price is the year's."; on "Sell month": "The month of the sale in the sale age's year. The carrying cost and a linked loan's payments run until then; the loan's balance is paid from the sale. The sale's value and tax are the year's." Bump the badge; README's other-assets line gains "a buy and a sell month"; `lists.md`'s "Other assets (US only)" section describes the keys, the helpers, the carry and loan rules and the stub clamp; `roadmap.md` marks PR 3 done (V252).

- [ ] **Step 4: Run** `npm test` (all groups pass; no golden or snapshot change) and `npm run test:ui` — PASS. Run `npm run analyze` first if `npm test` reports the module map stale (new exports in `other-assets.js`).

- [ ] **Step 5: Commit** `Other assets: buy and sell months (US V252, fractional-age PR 3)`.
