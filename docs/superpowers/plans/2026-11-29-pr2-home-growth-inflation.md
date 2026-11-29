# PR 2: the main home's growth follows the run's inflation, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In a historical backtest, a Monte Carlo path or a market scenario, the home's value (and a rent-then-buy purchase
price) keeps the margin over inflation that the "Home appreciation" input implies at the plan's inflation, and follows that run's
own prices. The normal projection does not change by a bit.

**Architecture:** Every year source's `yearInputs(year)` also reports the inflation and the price level the home follows that
year (`homeInflation`, `homeFactor`). A pure helper `homeGrowthForYear(homeGrowth, homeInflation, planInflation)` gives the year's
nominal home growth, `homeGrowth` itself when the two inflations are equal. Both `runProjection`s pass it to `growBalances`, and
at the buy year re-price the rent-then-buy purchase by `homeFactor` over the plan's price level
(`futureHomePurchase(ctx, homeGrowth, priceRatio)`) when that ratio is not 1. The pre-retirement ladder keeps the plan-priced
purchase (no lookahead).

**Tech Stack:** plain ESM in `src/`, Vitest (`tests/unit/`), the snapshot harnesses (`tests/snapshot.js`, `tests/snapshot_ui.js`).

**Spec:** `docs/superpowers/specs/2026-11-29-feedback-batch-design.md`, piece 7 (and the assets spec's "Inflation and rates",
`2026-11-29-assets-design.md`, for the same rule on the asset list). Order: `2026-11-29-feedback-and-assets-index.md`.

## Measured before writing (2026-11-29, on `claude/pr2-home-growth-c71d3c` = PR 1's branch, prototype not committed)

- **The division moves the last bit.** Over the input grid homeGrowth −5% to 15% × inflation −2% to 15% (0.1 steps, 34,371
  pairs) `((1 + g) * (1 + i)) / (1 + i)` differs from `1 + g` in 2,859 pairs (8.3%), e.g. g −5%, i −1% gives
  `0.9500000000000001`; written as a rate and added back (`... - 1`, then `1 + rate`) it is the same 2,859. The defaults
  (3% at 2.5%) and the few common pairs tried happen to be exact, which is why they must not be relied on. So the normal run is
  special-cased: `homeInflation === planInflation` returns `homeGrowth` itself.
- **The purchase price ratio is exact when on plan.** `Math.pow(1 + i, n) / Math.pow(1 + i, n)` is exactly 1 for every i and
  n ≤ 60 (it is x / x), and `x * 1 === x`; the standard source's factor is the very `Math.pow(1 + infl, year)` the ratio divides
  by, and so is a scenario source's on-plan factor.
- **The prototype** (this design with the field read as `yearInflation` / `factor`, uncommitted, since reverted): `npx vitest run`
  172 files pass; `tests/golden.js` and the 55 other plain-Node checks of the `npm test` chain pass; `node tests/ui_scripts.js`
  43 of 43 pass. `tests/snapshot.js`: US 442 of 564 scenarios move, Canada 330 of 399: exactly every `hist ...` entry (every
  historical grid scenario owns a home or buys one; `R rent` is not in the grid) and no `std ...` entry. The historical-parity
  suite passes unchanged (its constant path's inflation `st.inflation / 100` is the same double as `pct(inputs.inflation)`).
  Depletion ages move both ways (the `flat` path, 0% inflation, grows a house 0.5% a year; Canada `hist default | real1966`
  depletes at 92 instead of 77 through the larger home-equity last resort). `tests/snapshot_ui.js`: 5 surfaces move, each only in
  `histSuccess` (`#dashHistSuccess`) and the page-text hash that contains it; every `projectionHash` and `rowsHash` is unchanged:
  US `std default` 82% → 87%, `std R` 88% → 92%, `std R everything` 81% → 88%; Canada `std default` 82% → 87%,
  `std R everything` 75% → 77%. (The prototype had no label tip; Task 3's tip moves every surface's text hash, below.)
- **What the owner will see:** historical success rises for most owners (the house keeps up with prices, and home equity is the
  last resort the run draws on before it counts a path as failed), and can fall on a low-inflation path. This is the intended
  effect of the owner's rule; the commit and the PR say it in these words.

## Global Constraints

- Branch from `main` once PR #132 has merged (until then PR 1's branch); target `main`.
- **The normal projection is unchanged to the bit**: every `std ...` snapshot entry, every golden figure, every existing Vitest
  file. A market scenario's years whose inflation is the plan's are unchanged too.
- The `homeGrowth` input keeps its meaning (nominal growth at the plan's inflation); no new field, no migration, no cache key change.
- Engine rules of CLAUDE.md: the helper is pure and allocates nothing; the year loop gains no `continue` / `break`; no mode
  switch keyed on the source kind (the special cases are value tests: `homeInflation === planInflation`, `priceRatio !== 1`); the
  per-year value is a `const` computed before the MAGI passes, so nothing joins `scalarSnapshot` (`bal.home` is rewound with
  `bal`). `futureBuy` becomes a `let` replaced only at the top of the buy year, before the passes. No new module-level mutable.
- Vitest rules of CLAUDE.md: through `world()`, `toBe` only, counted suites (one tick per `c.expect`) with the total asserted in
  `afterAll`, expected values hand-computed literals or a second run in the same process (never copied from an engine run).
- Intended snapshot moves: Task 2, every `hist ...` entry of `tests/snapshots/us.json` (442) and `canada.json` (330) and the
  5 `ui_*.json` surfaces above in `histSuccess` and `textHash`; Task 3, every `ui_*.json` surface's `textHash` / `textLength`
  (the new `i` button is in `<main>`'s text, which `snapshot_ui.js:269` hashes with every `<details>` open). `projectionHash`,
  `rowsHash` and every `std ...` engine entry never move.
- Never commit the owner's scenario file or figures (public repo).
- Badges: US V210 → V211, Canada V98 → V99 (or the next free numbers at the time). README's feature list says it. Outside the
  batch plan: one entry in `docs/reference.md`.
- **Owner decision (asked 2026-11-29; the plan assumes yes until told otherwise):** a market scenario's inflation also moves the
  home's value and a later purchase price. This reverses the home *value* half of C3 (2026-11-20); rent, property tax and
  insurance stay on their own rates. **If the owner says no:** `scenarioYearSource` reports `homeInflation: planInfl` and
  `homeFactor: Math.pow(1 + planInfl, year)` (the plan's price level, so the buy-year ratio is exactly 1), Task 1's scenario
  assertions and Task 2's scenario case expect the plain rule, and Task 3's tip says "historical and Monte Carlo views" (not
  "market scenario"), leaving `#msSpellNote` and the home-value line of `market-scenarios.md` as they are.

## Review Focus

- **Deflation and negative growth** (the 1930s, `homeGrowth` below 0): the factor stays positive and the home shrinks with prices;
  Task 2's deflation case pins it.
- **Rent then buy with the buy year at year 0** (`buyAge <= ageA`): the ratio is `1 / 1`, the price is today's input value, the
  same double as before.
- **Lookahead:** the pre-retirement ladder, `currentExpense`, `retirementExpense` and `ladderTarget` read the plan-priced
  purchase, so a backtest never sizes its ladder from prices it could not know (Task 2 pins `retirementExpense` across two paths).
- **A home drawn on as the last resort** (`takeHomeEquity` lowers `bal.home`): later years grow what is left by the year's factor;
  no reader recomputes the home from the input (every reader of `bal.home` / `homeEquity` reads the engine's figure: the draws
  `src/shared/core/withdrawals/draws.js:48`, the rows, the estates, CSV, the report, the Sankey and the table).
- **Rent then buy on a plan-inflation historical path:** `cumFactor` (a running product) differs from `Math.pow` by ulps, so the
  ratio is not exactly 1 and the purchase moves in the last bit (harmless; parity uses a tolerance). The "plan-inflation path gives
  the same products" check below is for an owned home only: never add a rent-then-buy `toBe` between a plan-inflation path and
  the standard run.

---

### Task 1: the year sources report the home's inflation and price level, and the helper

**Files:**
- Modify: `src/shared/core/projection/year-sources.js` (`standardYearSource` `yearInputs` return :18; `historicalYearSource`
  return :37-43; the header comment :6-9), `src/shared/core/projection/scenario-source.js` (`yearInputs` return :110),
  `src/shared/core/projection/year-factors.js` (new export after `medicalGrowth`; line 1 purpose gains "home growth"),
  `docs/superpowers/inventory/module-map.md` (`npm run analyze`)
- Test: `tests/unit/shared/home-growth-for-year.test.js` (new); extend `tests/unit/shared/scenario-source.test.js`

**Interfaces:**
- Produces: `yearInputs(year)` returns `{ stockReturn, bondReturn, bondYield, factor, limitFactor, homeInflation, homeFactor }`
  from all three sources. `homeInflation` is a decimal: standard `pct(inputs.inflation)` (the same `infl`); historical
  `row[2] / 100` (the `yearInflation` it already sets); scenario the year's `infl` (the plan's outside a spell, crash or history
  window). `homeFactor` is the price level at the start of the year: the same value as `factor` in all three (it exists so the
  owner's "no" changes only the scenario source).
- Produces: `homeGrowthForYear(homeGrowth: number, homeInflation: number, planInflation: number): number` in
  `src/shared/core/projection/year-factors.js`: `homeInflation === planInflation ? homeGrowth : ((1 + homeGrowth) * (1 + homeInflation)) / (1 + planInflation) - 1`.

- [ ] **Step 1: Write the failing tests.** `home-growth-for-year.test.js` (counted, total 11), loading
  `shared/core/projection/year-factors.js` and `shared/core/projection/year-sources.js`:
  - `homeGrowthForYear(-0.05, -0.01, -0.01)` `toBe(-0.05)` (a measured pair where the plain formula gives `0.9500000000000001 - 1`);
  - `homeGrowthForYear(0.03, 0.025, 0.025)` `toBe(0.03)`;
  - `homeGrowthForYear(0.03, 0.1, 0.025)` `toBe((1.03 * 1.1) / 1.025 - 1)`;
  - `homeGrowthForYear(0.03, -0.03, 0.025)` `toBe((1.03 * 0.97) / 1.025 - 1)`, and is `< 0`;
  - `standardYearSource({ inflation: 2.5, returnRate: 7, bondReturn: 4 })`: `yearInputs(0).homeInflation` and
    `yearInputs(30).homeInflation` `toBe(2.5 / 100)`; `yearInputs(30).homeFactor` `toBe(Math.pow(1 + 2.5 / 100, 30))`;
  - `historicalYearSource({ inflation: 2.5 }, (y) => [2000 + y, 5, [10, -3][y], 3, 3], [])`: `yearInputs(0).homeInflation`
    `toBe(0.1)`; after `endOfYear()`, `yearInputs(1).homeInflation` `toBe(-0.03)` and `.homeFactor` `toBe(1.1)`.
  In `scenario-source.test.js`, the existing spell / crash / history cases gain one assertion each:
  `col(out, 'homeInflation')` `toStrictEqual` a hand-written array (the scenario's inflation in its years, the plan's elsewhere)
  and `col(out, 'homeFactor')` `toStrictEqual(col(out, 'factor'))`; update that file's count if it has one.
- [ ] **Step 2: Run** `npx vitest run tests/unit/shared/home-growth-for-year.test.js tests/unit/shared/scenario-source.test.js`.
  Expected: FAIL (`homeGrowthForYear` is not exported; `homeInflation` undefined).
- [ ] **Step 3: Implement** the two fields in the three returns and the helper, with a comment naming the measurement (the plain
  formula moves the last bit in about 8% of pairs). `npm run analyze` (new export, new purpose line).
- [ ] **Step 4: Run** the two files, then shuffled (`--sequence.shuffle`), then `npm run test:unit` and
  `node scripts/module-map.js --check --require-purpose` (or `npm test`). Expected: PASS; no engine reads the fields yet.
- [ ] **Step 5: Commit** "Year sources report the home's inflation and price level; homeGrowthForYear (exact at the plan's inflation)",
  with `module-map.md`.

### Task 2: both engines grow the home, and price a future purchase, by the run's inflation

**Files:**
- Modify: `src/us/core/projection/run-projection.js` (the `year-factors.js` import :12; `futureBuy` :232 to `let`; the year loop's
  destructure :382, then the `homeGrowthYear` const and the buy-year re-price; `growBalances` call :1494; a comment at
  `makeProjectedExpense` :348), `src/canada/core/projection/run-projection.js` (`futureBuy` :44; destructure :120; `growBalances`
  :269; comment at :108; import), `src/shared/core/income/spending-and-loans.js` (`futureHomePurchase` :198-200 and its comment)
- Modify: `tests/snapshots/us.json`, `canada.json`, `ui_us.json`, `ui_canada.json` (`npm run snapshot:update`, Step 5)
- Test: `tests/unit/us/home-growth-inflation.test.js`, `tests/unit/canada/home-growth-inflation.test.js` (new)

**Interfaces:**
- Consumes: `homeInflation`, `homeFactor`, `homeGrowthForYear` (Task 1).
- Produces: `futureHomePurchase(ctx, homeGrowth, priceRatio = 1)`:
  `homeValueAtPurchase = ctx.inputs.homeValue * Math.pow(1 + homeGrowth, buyYear) * priceRatio` (that order: `x * 1` keeps
  today's double); everything after it unchanged.
- In each year loop, right after `yearInputs`:
  `const homeGrowthYear = homeGrowthForYear(homeGrowth, homeInflation, source.inflation);` and, when
  `futureBuy !== null && year === futureBuy.buyYear`: `const priceRatio = homeFactor / Math.pow(1 + source.inflation, year);`
  and if `priceRatio !== 1`, `futureBuy = futureHomePurchase(ctx, homeGrowth, priceRatio)`. This runs before
  `retirementContributions` (Canada, reads only `buyYear`, unchanged) and `housingForYear` (both), so the buy year's cash, the FHSA
  `homePurchase` (Canada :161), the mortgage schedule, `bal.home`, the US `reserveSpend` (:1462) and, after the loop,
  `mortgageResultAges` read the path's price. `makeProjectedExpense` keeps the object it was given before the loop (plan-priced).
- `growBalances(ctx, bal, { ..., homeGrowth: homeGrowthYear, inv })`; `balances.js` unchanged.

- [ ] **Step 1: Write the failing tests** (one file per country, the same cases; counted, one tick per `c.expect`, total 31).
  Household: `singlePerson: true`, `ageA` 60, `retireAgeA` 60, `lifeExpectancyA` 70, `taxable` 5,000,000, `spending` 40,000,
  `tenure: 'own'`, `homeValue` 500,000, `mortgage` 0, `mortgagePrincipal` 0, `homeGrowth` 3, `inflation` 2.5, `maintenance` 0,
  `propertyTax` 0, `homeInsurance` 0 (rich enough that home equity is never drawn). Runs: `simulateRaw()` (through
  `runSourceFor`) and `simulateHistoricalRaw(rowFn)` (`tests/unit/helpers/engine.js`). Write `g = 3 / 100`, `p = 2.5 / 100`,
  `r10 = (1 + g) * (1 + 0.1) / (1 + p) - 1`. Each product starts at `h = 500000` and, for y in 0..5, does `h *= 1 + rate` and
  then compares `rows[y].homeEquity` (`rows[0]` is already one year of growth):
  - **normal unchanged** (6): standard run, rate `g` every year (the old rule: passes before and after; it guards the special case);
  - **plan-inflation path** (6): `rowFn = (y) => [2000 + y, 5, 2.5, 3, 3]`, rate `g` every year;
  - **high-inflation path** (6): `[2000 + y, 5, 10, 3, 3]`, rate `r10` every year (today `g`);
  - **deflation year** (4): `[2000 + y, 5, y === 1 ? -3 : 2.5, 3, 3]`: rows 0-2 with rates `g`, `(1 + g) * 0.97 / (1 + p) - 1`, `g`
    (3), and `rows[1].homeEquity < rows[0].homeEquity` (1);
  - **rent then buy** (3): `tenure: 'rentThenBuy'`, `buyAge` 65, `buyCash: true`, `homeValue` 400,000 (Canada: `fhsa`,
    `fhsaPctA`, `fhsaPctB` at their default 0). On the 10% path, with `F` the product `1 * (1 + 0.1)` taken five times (the
    source's own order), `rows[5].homeEquity` `toBe((400000 * Math.pow(1 + g, 5) * (F / Math.pow(1 + p, 5))) * (1 + r10))` and
    `rows[5].housing` `toBe(400000 * Math.pow(1 + g, 5) * (F / Math.pow(1 + p, 5)))` (all home costs 0 and no rent in the buy
    year, so the buy year's housing is the purchase cash); on the standard run `rows[5].homeEquity`
    `toBe(400000 * Math.pow(1 + g, 5) * (1 + g))`;
  - **no lookahead** (1): the rent-then-buy household with `retireAgeA` 65 (the buy year is the retirement year): the 10% path's
    `retirementExpense` `toBe` the standard run's;
  - **market scenario** (5): the owned household with `marketScenario: { kind: 'inflation', order: 'standard', spell: { age: 62,
    years: 2, inflation: 10, bondReturn: 3, stockReturn: null } }` (normalized by `w.setState`, as
    `tests/unit/canada/inflation-spell.test.js:14`), `simulateRaw()`: rows 0-1 with rate `g`, rows 2-3 with rate `r10` (4); and the
    rent-then-buy household (buy at 65, after the spell) under the same scenario: with
    `F5 = Math.pow(1 + p, 2) * (1 + 0.1) * (1 + 0.1) * (1 + p)` (the scenario's factor path: the plan's `pow` until the spell,
    then a running product), `rows[5].homeEquity` `toBe((400000 * Math.pow(1 + g, 5) * (F5 / Math.pow(1 + p, 5))) * (1 + g))` (1).
- [ ] **Step 2: Run** `npx vitest run tests/unit/us/home-growth-inflation.test.js tests/unit/canada/home-growth-inflation.test.js`.
  Expected: the high-inflation, deflation, path rent-then-buy and scenario cases FAIL; the normal, plan-path and no-lookahead
  cases pass.
- [ ] **Step 3: Implement** as in Interfaces, the same lines in both engines.
- [ ] **Step 4: Run** the two files shuffled, then `npm run test:unit` (expected: PASS, including both `historical-parity.test.js`),
  then `npm run build && node tests/golden.js` (expected: passes) and `node tests/snapshot.js` (expected: only `hist ...` entries
  mismatch, 442 US / 330 Canada; any `std ...` entry in the list is a bug in the special cases: stop and fix).
- [ ] **Step 5: Snapshots.** `npm test`: expect only those engine entries and the 5 UI surfaces (`histSuccess` and `textHash`) to
  mismatch; `npm run snapshot:update`; `npm test` again: PASS.
- [ ] **Step 6: Commit** "Home value and a future purchase follow each run's own inflation (backtests, Monte Carlo, scenarios)".
  The body: the normal projection is unchanged to the bit; every historical / Monte Carlo snapshot entry moves (all homeowners),
  no standard one; the dashboard's historical success moves (the 5 surfaces with their before / after); historical success rises
  for most owners because the house keeps up with prices and home equity is the last resort.

### Task 3: copy, docs, badges

**Files:**
- Modify: `src/shared/partials/medicalInflation.html:8` (the `homeGrowth` label), `src/shared/partials/marketScenarioCard.html:47`
  (`#msSpellNote`), `src/us/index.html` / `src/canada/index.html` (badges), `README.md:79-80`
- Modify: `docs/architecture/engine.md:124-126` (the `yearInputs` contract gains `homeInflation` / `homeFactor`; one line on the
  home's growth and the buy-year re-price), `docs/architecture/market-scenarios.md` ("Known approximations": the first bullet adds
  that the ladder and `retirementExpense` keep the plan-priced purchase, the no-lookahead choice; the second moves the home's value
  from "keep their own rates" to "follows the path's factor"), `docs/architecture/test-inventory.md` (the three new test files),
  `docs/reference.md` (one entry: the rule, the 8% measurement, the snapshot counts and the success moves)
- Modify: `tests/snapshots/ui_us.json`, `ui_canada.json` (`npm run snapshot:update`)

- [ ] **Step 1: The label.** `Home <span class="info-nw">appreciation<button type="button" class="info-tip" aria-label="More info"
  aria-expanded="false" data-tip="Yearly growth of your home's value at your plan's inflation rate. The historical, Monte Carlo
  and market scenario views keep the same margin over inflation and follow their own prices, so a high-inflation stretch grows the
  home faster.">i</button></span>` (the shared info-tip pattern; `mainLabelText()` reads the span). `#msSpellNote`: drop "your
  home's value" from the list that keeps its own rate and add it to what rises with this inflation. README: the backtest / Monte
  Carlo line adds "the home's value follows each run's inflation".
- [ ] **Step 2: Badges** V211 / V99.
- [ ] **Step 3: Snapshots.** `npm test`: expect every `ui_*.json` surface's `textHash` / `textLength` to mismatch (the tip's `i`
  is in `<main>`'s text) and nothing else (`projectionHash`, `rowsHash`, `histSuccess` and the engine snapshots unchanged since
  Task 2). `npm run snapshot:update`; `npm test` again: PASS.
- [ ] **Step 4: UI.** `npm run test:ui` (all root scripts). Expected: 43 of 43 PASS. Mobile width unaffected (a label tip only);
  open the built US page, click the new tip, see the bubble.
- [ ] **Step 5: Commit** "Home appreciation tip and scenario note; docs; UI snapshot text hashes (the tip); badges V211/V99".

### Task 4: final checks

- [ ] `npm test` and `npm run test:ui` pass; `npx vitest run --sequence.shuffle` passes.
- [ ] `node tests/bench_runs_interleaved.js --base <a dist/ built from main> --warm-analysis` shows no slowdown beyond noise (two
  fields and one helper call a year).
- [ ] Open the PR against `main`, with the spec link, the measurement and the success moves.

## Plan review (Opus, 2026-11-29)

No blockers. Folded in: the owner-decision fallback now has its own price level (`homeFactor`), so a "no" also keeps a
rent-then-buy purchase on plan, and it covers the tip copy (finding 1); the UI snapshot expectations name the tip's text-hash
move on every surface (2); an engine-level market-scenario case per country (3); explicit check counts (4); the row timing of the
products (5); `npm run analyze` moved into Task 1 so the module-map check passes at every commit (6); the rent-then-buy
plan-path ulp caveat in Review Focus (7); the two doc edits named in Task 3 (8); the buy-year `housing` check in both countries
(9). Also moved the snapshot update into Task 2 so each commit passes `npm test`.
