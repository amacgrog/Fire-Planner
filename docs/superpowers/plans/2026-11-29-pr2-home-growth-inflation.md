# PR 2: the main home's growth follows the run's inflation, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In a historical backtest, a Monte Carlo path or a market scenario, the home's value (and a rent-then-buy purchase
price) keeps the margin over inflation that the "Home appreciation" input implies at the plan's inflation, and follows that run's
own prices. The normal projection does not change by a bit. A rent-then-buy plan also chooses its price when it buys: the
same home whatever it costs (today's rule, the default) or a budget in today's dollars that grows with inflation only.

**Architecture:** Every year source's `yearInputs(year)` also reports that year's own inflation
(`yearInflation`). A pure helper `homeGrowthForYear(homeGrowth, yearInflation, planInflation)` gives the year's
nominal home growth, `homeGrowth` itself when the two inflations are equal. Both `runProjection`s pass it to `growBalances`, and
at the buy year re-price the rent-then-buy purchase by the year's `factor` over the plan's price level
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
  special-cased: `yearInflation === planInflation` returns `homeGrowth` itself.
- **The purchase price ratio is exact when on plan.** `Math.pow(1 + i, n) / Math.pow(1 + i, n)` is exactly 1 for every i and
  n ≤ 60 (it is x / x), and `x * 1 === x`; the standard source's factor is the very `Math.pow(1 + infl, year)` the ratio divides
  by, and so is a scenario source's on-plan factor.
- **The prototype** (this design, uncommitted, since reverted): `npx vitest run`
  172 files pass; `tests/golden.js` and the 55 other plain-Node checks of the `npm test` chain pass; `node tests/ui_scripts.js`
  43 of 43 pass. `tests/snapshot.js`: US 442 of 564 scenarios move, Canada 330 of 399: exactly every `hist ...` entry (every
  historical grid scenario owns a home or buys one; `R rent` is not in the grid) and no `std ...` entry. The historical-parity
  suite passes unchanged (its constant path's inflation `st.inflation / 100` is the same double as `pct(inputs.inflation)`).
  Depletion ages move both ways (the `flat` path, 0% inflation, grows a house 0.5% a year; Canada `hist default | real1966`
  depletes at 92 instead of 77 through the larger home-equity last resort). `tests/snapshot_ui.js`: 5 surfaces move, each only in
  `histSuccess` (`#dashHistSuccess`) and the page-text hash that contains it; every `projectionHash` and `rowsHash` is unchanged:
  US `std default` 82% → 87%, `std R` 88% → 92%, `std R everything` 81% → 88%; Canada `std default` 82% → 87%,
  `std R everything` 75% → 77%. (The prototype had no label tip and no new field; Tasks 3 and 4 move every surface's text hash, below.)
- **What the owner will see:** historical success rises for most owners (the house keeps up with prices, and home equity is the
  last resort the run draws on before it counts a path as failed), and can fall on a low-inflation path. This is the intended
  effect of the owner's rule; the commit and the PR say it in these words.

## Global Constraints

- Branch from `main` once PR #132 has merged (until then PR 1's branch); target `main`.
- **The normal projection is unchanged to the bit**: every `std ...` snapshot entry, every golden figure, every existing Vitest
  file. A market scenario's years whose inflation is the plan's are unchanged too.
- The `homeGrowth` input keeps its meaning (nominal growth at the plan's inflation); no migration. One new field (Task 3,
  `buyPriceBasis`, default `'market'`): at the default no plan's numbers, Monte Carlo seed or stored-plan fingerprint change.
- Engine rules of CLAUDE.md: the helper is pure and allocates nothing; the year loop gains no `continue` / `break`; no mode
  switch keyed on the source kind (the special cases are value tests: `yearInflation === planInflation`, `priceRatio !== 1`); the
  per-year value is a `const` computed before the MAGI passes, so nothing joins `scalarSnapshot` (`bal.home` is rewound with
  `bal`). `futureBuy` becomes a `let` replaced only at the top of the buy year, before the passes. No new module-level mutable.
- Vitest rules of CLAUDE.md: through `world()`, `toBe` only, counted suites (one tick per `c.expect`) with the total asserted in
  `afterAll`, expected values hand-computed literals or a second run in the same process (never copied from an engine run).
- Intended snapshot moves: Task 2, every `hist ...` entry of `tests/snapshots/us.json` (442) and `canada.json` (330) and the
  5 `ui_*.json` surfaces above in `histSuccess` and `textHash`; Task 3, `tests/snapshots/legacy_state.json` (every case: `tests/legacy_state.js` hashes the whole normalized state, so the
  new default key moves each; `node tests/legacy_state.js --update`, as commits `8b9d8465` and `dd4b7c81` did); Tasks 3 and 4,
  every `ui_*.json` surface's `textHash` / `textLength` and the MCP schema / enum hashes
  (the new markup is in `<main>`'s text, which `snapshot_ui.js:269` hashes with every `<details>` open). `projectionHash`,
  `rowsHash` and every `std ...` engine entry never move.
- Never commit the owner's scenario file or figures (public repo).
- Badges: US V210 → V211, Canada V98 → V99 (or the next free numbers at the time). README's feature list says it. Outside the
  batch plan: one entry in `docs/reference.md`.
- **Owner decision (2026-11-29):** a market scenario's inflation also moves the home's value and a later purchase price ("home
  value appreciation should be tied to the inflation for that year"). This reverses the home *value* half of C3 (2026-11-20);
  rent, property tax and insurance stay on their own rates.
- **Owner decision (2026-11-29):** the price when buying is a choice, the same home (default) or the budget, and the Other
  assets list gets the same choice per row (its spec, `2026-11-29-assets-design.md`, is updated with this plan; built in the
  assets PRs, not here).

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
- **Buy year at or before today** (`buyAge <= ageA`): the two buttons give the same price (`pow(·, 0) = 1`); accepted.
- **Budget with a negative real margin** (appreciation below inflation): the budget price is then *above* the market price (the
  buyer spends the budget on a bigger home): accepted, it is what the setting says; the tip says "grows with inflation only".
- **Rent then buy on a plan-inflation historical path:** `cumFactor` (a running product) differs from `Math.pow` by ulps, so the
  ratio is not exactly 1 and the purchase moves in the last bit (harmless; parity uses a tolerance). The "plan-inflation path gives
  the same products" check below is for an owned home only: never add a rent-then-buy `toBe` between a plan-inflation path and
  the standard run.

---

### Task 1: the year sources report the year's inflation, and the helper

**Files:**
- Modify: `src/shared/core/projection/year-sources.js` (`standardYearSource` `yearInputs` return :18; `historicalYearSource`
  return :37-43; the header comment :6-9), `src/shared/core/projection/scenario-source.js` (`yearInputs` return :110),
  `src/shared/core/projection/year-factors.js` (new export after `medicalGrowth`; line 1 purpose gains "home growth"),
  `docs/superpowers/inventory/module-map.md` (`npm run analyze`)
- Test: `tests/unit/shared/home-growth-for-year.test.js` (new); extend `tests/unit/shared/scenario-source.test.js`

**Interfaces:**
- Produces: `yearInputs(year)` returns `{ stockReturn, bondReturn, bondYield, factor, limitFactor, yearInflation }`
  from all three sources. `yearInflation` is a decimal: standard `pct(inputs.inflation)` (the same `infl`); historical
  `row[2] / 100` (the `yearInflation` it already sets); scenario the year's `infl` (the plan's outside a spell, crash or history
  window).
- Produces: `homeGrowthForYear(homeGrowth: number, yearInflation: number, planInflation: number): number` in
  `src/shared/core/projection/year-factors.js`: `yearInflation === planInflation ? homeGrowth : ((1 + homeGrowth) * (1 + yearInflation)) / (1 + planInflation) - 1`.

- [ ] **Step 1: Write the failing tests.** `home-growth-for-year.test.js` (counted, total 9), loading
  `shared/core/projection/year-factors.js` and `shared/core/projection/year-sources.js`:
  - `homeGrowthForYear(-0.05, -0.01, -0.01)` `toBe(-0.05)` (a measured pair where the plain formula gives `0.9500000000000001 - 1`);
  - `homeGrowthForYear(0.03, 0.025, 0.025)` `toBe(0.03)`;
  - `homeGrowthForYear(0.03, 0.1, 0.025)` `toBe((1.03 * 1.1) / 1.025 - 1)`;
  - `homeGrowthForYear(0.03, -0.03, 0.025)` `toBe((1.03 * 0.97) / 1.025 - 1)`, and is `< 0`;
  - `standardYearSource({ inflation: 2.5, returnRate: 7, bondReturn: 4 })`: `yearInputs(0).yearInflation` and
    `yearInputs(30).yearInflation` `toBe(2.5 / 100)`;
  - `historicalYearSource({ inflation: 2.5 }, (y) => [2000 + y, 5, [10, -3][y], 3, 3], [])`: `yearInputs(0).yearInflation`
    `toBe(0.1)`; after `endOfYear()`, `yearInputs(1).yearInflation` `toBe(-0.03)`.
  In `scenario-source.test.js`, the existing spell / crash / history cases gain one assertion each:
  `col(out, 'yearInflation')` `toStrictEqual` a hand-written array (the scenario's inflation in its years, the plan's elsewhere);
  update that file's count if it has one.
- [ ] **Step 2: Run** `npx vitest run tests/unit/shared/home-growth-for-year.test.js tests/unit/shared/scenario-source.test.js`.
  Expected: FAIL (`homeGrowthForYear` is not exported; `yearInflation` undefined).
- [ ] **Step 3: Implement** the field in the three returns and the helper, with a comment naming the measurement (the plain
  formula moves the last bit in about 8% of pairs). `npm run analyze` (new export, new purpose line).
- [ ] **Step 4: Run** the two files, then shuffled (`--sequence.shuffle`), then `npm run test:unit` and
  `node scripts/module-map.js --check --require-purpose` (or `npm test`). Expected: PASS; no engine reads the fields yet.
- [ ] **Step 5: Commit** "Year sources report the year's inflation; homeGrowthForYear (exact at the plan's inflation)",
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
- Consumes: `yearInflation`, `homeGrowthForYear` (Task 1).
- Produces: `futureHomePurchase(ctx, homeGrowth, priceRatio = 1)`:
  `homeValueAtPurchase = ctx.inputs.homeValue * Math.pow(1 + homeGrowth, buyYear) * priceRatio` (that order: `x * 1` keeps
  today's double); everything after it unchanged.
- In each year loop, right after `yearInputs`:
  `const homeGrowthYear = homeGrowthForYear(homeGrowth, yearInflation, source.inflation);` and, when
  `futureBuy !== null && year === futureBuy.buyYear`: `const priceRatio = factor / Math.pow(1 + source.inflation, year);`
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

### Task 3: "Price when I buy": the home I want, or my budget (both planners)

The owner's decision (2026-11-29): a buyer may plan for the same home whatever it costs ("Follows home prices", today's rule and
the default) or for a budget in today's dollars, buying less home if homes outrun inflation ("Stays in my budget"). Owners
(`tenure: 'own'`) are unaffected; after the purchase the home grows by "Home appreciation" (Task 2's rule) either way.

**Files:**
- Modify: `src/us/core/inputs/defaults.js` / `src/canada/core/inputs/defaults.js` (`buyPriceBasis: 'market'` after `buyCash`),
  `src/us/ui/inputs/fields.js` / `src/canada/core/inputs/fields.js` (after the `buyCash` entry:
  `{ key: 'buyPriceBasis', type: 'choice', manual: true, values: ['market', 'budget'], fallback: 'market', mcp: true }`),
  `src/shared/core/income/spending-and-loans.js` (`futureHomePurchase`), `src/us/index.html:151-152` /
  `src/canada/index.html:101-106` (markup in `#buyLaterFields`, after the `buyAge` field), `src/shared/ui/inputs/housing-buttons.js`
  (a `setBuyPriceBasis(value)` helper: state, `syncControls`, `render`, `saveInputs`, with its two listeners inside
  `wireHousingButtons`, so `main.js` does not change), `src/us/ui/inputs/sync-controls.js` / `src/canada/ui/inputs/sync-controls.js` (the buttons'
  active state, as the `buyCash` pair at Canada :89-95), `src/shared/core/projection/simulate.js:61` (`monteCarloSeed` leaves
  `buyPriceBasis` out by name, with the comment line the others have), `src/us/ui/results/plan-optimizer.js:48` (the fingerprint
  leaves it out by name and appends `if (buyPriceBasis !== 'market') out.buyPriceBasis = buyPriceBasis;` last, so no stored plan
  goes stale)
- Test: extend `tests/unit/us/home-growth-inflation.test.js` / `tests/unit/canada/home-growth-inflation.test.js`,
  `tests/unit/us/guard-normalize.test.js` / `tests/unit/canada/guard-normalize.test.js`; new root `test_buy_price_basis.js`

**Interfaces:**
- Consumes: `futureHomePurchase(ctx, homeGrowth, priceRatio)` (Task 2).
- Produces: `inputs.buyPriceBasis`, `'market'` | `'budget'`. In `futureHomePurchase` the growth to the buy year is
  `const priceGrowth = ctx.inputs.buyPriceBasis === 'budget' ? pct(ctx.inputs.inflation) : homeGrowth;` and
  `homeValueAtPurchase = ctx.inputs.homeValue * Math.pow(1 + priceGrowth, buyYear) * priceRatio`. On a path the ratio then makes a
  budget price follow the run's prices alone (inflation only); `'market'` is the same double as Task 2.
- Markup (both), in the plain `bondStart` form (commit `ee7f3bb5`, `src/us/index.html:104`): `<div class="field"><label>Price when I
  <span class="info-nw">buy<button type="button" class="info-tip" aria-label="More info" aria-expanded="false" data-tip="Follows
  home prices: you buy the home you entered whatever it costs then, so a market that rises faster than inflation costs you more.
  Stays in my budget: the price grows with inflation only, as if you would buy a little less home rather than pay more in
  today's dollars. Either way the home grows at your appreciation rate once you own it.">i</button></span><small>The same home, or
  the same budget in today's dollars</small></label><div class="choice" role="radiogroup" aria-label="Price when I buy"><button
  type="button" id="buyMarketBtn" role="radio" aria-checked="true" class="active">Follows home prices</button><button type="button"
  id="buyBudgetBtn" role="radio" aria-checked="false">Stays in my budget</button></div></div>`.

- [ ] **Step 1: Write the failing tests.**
  - `home-growth-inflation.test.js` (both; total 31 → 35): the rent-then-buy household (buy at 65, `buyCash`, costs 0) with
    `buyPriceBasis: 'budget'`: standard run `rows[5].housing` `toBe(400000 * Math.pow(1 + p, 5))` and `rows[5].homeEquity`
    `toBe(400000 * Math.pow(1 + p, 5) * (1 + g))`; 10% path `rows[5].housing`
    `toBe(400000 * Math.pow(1 + p, 5) * (F / Math.pow(1 + p, 5)))`; and with `retireAgeA` 65 the standard run's
    `retirementExpense` is below the `'market'` one (`<`: the ladder reads the same basis).
  - `guard-normalize.test.js` (both, a `describe('buyPriceBasis guard')` as `bondStart`'s at US :167): `'bogus'` → `'market'`,
    `'budget'` kept, the default `'market'`; the seed of `{ ...st, buyPriceBasis: 'budget' }` `toBe` the seed of `st` with the
    key deleted (raw inputs are not normalized there: the pattern of `tests/unit/shared/guidance-goals.test.js:41-42`), so the
    key is left out by name. US only, in its own `it`: `storedPlanFingerprint` differs (`not.toBe`) between `'market'` and
    `'budget'`; `plan-optimizer.js` is a UI module, so load it under `vi.stubGlobal('document', {...})` in `try` / `finally
    vi.unstubAllGlobals()` as `tests/unit/us/fed-rate-change.test.js:230-241` does. (A default-vs-deleted fingerprint check would
    prove nothing: `fingerprintJson` normalizes first; the stale-plan proof is `legacy_state.js`, Step 6.) Neither
    `guard-normalize` file is counted.
- [ ] **Step 2: Run** the four files. Expected: the budget and guard cases FAIL.
- [ ] **Step 3: Implement** the field (defaults, `FIELDS`, seed, fingerprint), the engine line, the markup, the listeners and the
  sync, as the `bondStart` field did (commit `ee7f3bb5`); `npm run analyze` if the closures move.
- [ ] **Step 4: Run** the four files shuffled, then `npm run test:unit`. Expected: PASS.
- [ ] **Step 5: UI script** `test_buy_price_basis.js` (US and Canada, exits 1 on a failure): click `#buyLaterBtn` through
  `page.evaluate(() => document.getElementById('buyLaterBtn').click())` (the first-run wizard can cover the controls, see
  `test_children.js:53`), read `window.fireProjectionRows` at the buy year (find the row by `age === state.buyAge`, not a fixed
  index: the defaults buy at row 2) after `__test_flushRender()`; click `#buyBudgetBtn`, flush: `aria-checked` moves and
  the buy year's `housing` falls (defaults: 3% appreciation over 2.5% inflation); reload: the choice is kept (autosave, as `test_children.js:47-49`); at
  390×844 `document.documentElement.scrollWidth > clientWidth` is `false`. `npm run build && node test_buy_price_basis.js`: PASS.
- [ ] **Step 6: Snapshots.** `npm test`: expect only `legacy_state.json` (every case's state hash) and the `ui_*.json` entries
  that hash the MCP schema / enums and the page text to move (the field is `mcp: true`, its markup is in `<main>`), and no engine
  entry (`'market'` is Task 2's double). `legacy_state.js`'s "stored plan before the timing flip, end picked" case
  (`tests/legacy_state.js:52`, :218-223: a plan whose `madeFor` is the pre-PR literal is not stale) must still pass *before* the
  update: it is the real proof that no stored plan goes stale. Then `node tests/legacy_state.js --update` and
  `npm run snapshot:update` (it does not rewrite `legacy_state.json`); `npm test`: PASS.
- [ ] **Step 6b: Badges and README.** The badges move to V211 / V99 here (the first user-facing commit; Task 4 does not bump
  again), and README's housing line adds "a future purchase at the home's market price or within a budget in today's dollars".
- [ ] **Step 7: Commit** "Rent then buy: the price when I buy follows home prices (default) or stays in my budget, both planners";
  the body says no plan's numbers move at the default and that `legacy_state.json` moves only for the added default key.

### Task 4: copy, docs, badges

**Files:**
- Modify: `src/shared/partials/medicalInflation.html:8` (the `homeGrowth` label), `src/shared/partials/marketScenarioCard.html:47`
  (`#msSpellNote`), `src/us/index.html` / `src/canada/index.html` (badges), `README.md:79-80`
- Modify: `docs/architecture/engine.md:124-126` (the `yearInputs` contract gains `yearInflation`; one line on the
  home's growth and the buy-year re-price), `docs/architecture/market-scenarios.md` ("Known approximations": the first bullet adds
  that the ladder and `retirementExpense` keep the plan-priced purchase, the no-lookahead choice; the second moves the home's value
  from "keep their own rates" to "follows the path's factor"), `docs/architecture/test-inventory.md` (the new test files: `home-growth-for-year`, the two `home-growth-inflation` files and `test_buy_price_basis.js`;
  `docs/architecture/inputs-and-ui.md` gains `buyPriceBasis` as `bondStart`'s commit did),
  `docs/reference.md` (one entry: the rule, the 8% measurement, the snapshot counts and the success moves)
- Modify: `tests/snapshots/ui_us.json`, `ui_canada.json` (`npm run snapshot:update`)

- [ ] **Step 1: The label.** `Home <span class="info-nw">appreciation<button type="button" class="info-tip" aria-label="More info"
  aria-expanded="false" data-tip="Yearly growth of your home's value at your plan's inflation rate. The historical, Monte Carlo
  and market scenario views keep the same margin over inflation and follow their own prices, so a high-inflation stretch grows the
  home faster.">i</button></span>` (the shared info-tip pattern; `mainLabelText()` reads the span). `#msSpellNote`: drop "your
  home's value" from the list that keeps its own rate and add it to what rises with this inflation. README: the backtest / Monte
  Carlo line adds "the home's value follows each run's inflation" (the housing line is Task 3's).
- [ ] **Step 2: Badges:** already V211 / V99 (Task 3); none here.
- [ ] **Step 3: Snapshots.** `npm test`: expect every `ui_*.json` surface's `textHash` / `textLength` to mismatch (the tip's `i`
  is in `<main>`'s text) and nothing else (`projectionHash`, `rowsHash`, `histSuccess` and the engine snapshots unchanged since
  Task 2). `npm run snapshot:update`; `npm test` again: PASS.
- [ ] **Step 4: UI.** `npm run test:ui` (all root scripts). Expected: 44 of 44 PASS (Task 3's script added). Mobile width unaffected (a label tip only);
  open the built US page, click the new tip, see the bubble.
- [ ] **Step 5: Commit** "Home appreciation tip and scenario note; docs; UI snapshot text hashes (the tip)".

### Task 5: final checks

- [ ] `npm test` and `npm run test:ui` pass; `npx vitest run --sequence.shuffle` passes.
- [ ] `node tests/bench_runs_interleaved.js --base <a dist/ built from main> --warm-analysis` shows no slowdown beyond noise (one
  field and one helper call a year).
- [ ] Open the PR against `main`, with the spec link, the measurement and the success moves.

## Plan review (Opus, 2026-11-29)

Second review (Opus, the price-when-I-buy task): no blockers. Folded in: the `legacy_state.json` move and the stale-plan proof
(1); a fingerprint test that proves something, and the seed compared with the key deleted (2); the `document` stub (3); the UI
script's wizard, button and buy row (4); the plain `bondStart` markup and a helper in `wireHousingButtons` (5); badges and README
with the first user-facing commit (6); the buy-year-0 note (7); the assets spec notes (8).

First review: no blockers. Folded in: finding 1 (the scenario fallback needed its own price level) became moot when the owner chose that scenarios
move the home (2026-11-29), so the fallback and its `homeFactor` field are gone; the UI snapshot expectations name the tip's text-hash
move on every surface (2); an engine-level market-scenario case per country (3); explicit check counts (4); the row timing of the
products (5); `npm run analyze` moved into Task 1 so the module-map check passes at every commit (6); the rent-then-buy
plan-path ulp caveat in Review Focus (7); the two doc edits named in Task 4 (8); the buy-year `housing` check in both countries
(9). Also moved the snapshot update into Task 2 so each commit passes `npm test`.
