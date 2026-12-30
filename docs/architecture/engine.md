# The engine and the run context

Read before touching `runProjection`, the run context, the year sources and modes, the per-year helpers, `bal`, the withdrawal strategies, or anything on the `taxFor` hot path.

Related: [magi-iteration.md](magi-iteration.md), [cliff-plan.md](cliff-plan.md), [us-accounts.md](us-accounts.md), [lists.md](lists.md), [module-system.md](module-system.md), [inherited-accounts.md](inherited-accounts.md), [canada-benefits.md](canada-benefits.md), [us-state-tax.md](us-state-tax.md).

## Overview


Every declaration lives in a module: the tax code, the engine (`taxFor`, `runProjection`, `simulate`, the withdrawal solvers) and
`defaults` under `core/`, the DOM code (`render`, `syncControls`, the charts, the wizard, the MCP tools, the listeners) under `ui/`;
each planner's `main.js` only calls the start-up functions (see [module-system.md](module-system.md)). The bullets below say
"the function X"; find it with `grep -rn "function X" src`, or by topic in `docs/superpowers/inventory/module-map.md`
(`docs/superpowers/inventory/stage{2,3,4}-region-map.md` for the old shared regions). The `defaults`, `normalizeState` and `FIELDS` write-ups are in
[inputs-and-ui.md](inputs-and-ui.md).

## `runProjection` and the run context

- `runProjection(ctx, { mode, source, retireAgeA, retireAgeB, trace, planTrace, accountLog })` — the one
  year-by-year drawdown/compounding engine behind everything: almost every
  chart/table/metric is built from its `{ rows, depletedAge, ... }` return. `ctx` is the **run context**
  (`newRunContext` in `src/shared/core/projection/run-context.js`: `inputs`, `taxYear`, `taxFactors`, `plan`, `planMode`,
  `overrides`, `stats`, `test`, always in that key order; spec `docs/superpowers/specs/2026-10-22-stateless-engine-design.md`).
  **The engine reads only the context:** `runProjection`
  (`const inputs = ctx.inputs` at its top; the year loop reads `inputs.x`, never `state.x`) and every module it calls read the
  inputs, `ctx.taxYear`, `ctx.taxFactors` (a historical path's per-year tax-index factors), `ctx.overrides` (`rothBracketByAge`: the
  flat-bracket card's pinning of a bracket's window ages when the cliff plan's bracket differs from the setting, R5 I-A, a live UI
  seam, also used by the tests; the test-only `withdrawalMixByAge`: a forced mix for an age, the explicit-mix draw, which no UI path
  reaches, kept for the tests and the yardstick; and the test-only `rothAmountByAge`, Batch 5 step 5a: a Map of Partner A's age to a
  nominal conversion amount that `solveRothConversion` returns, bounded by the traditional money available, with the year's MAGI
  ceiling lifted at a mapped age in `run-projection.js`; it acts only where a conversion runs at all (`convertsThisYear`: the
  conversion window, not a split phase), and under a plan a stay-under year still converts 0 and a fill year at most the natural
  year's conversion; absent from every context the app builds, read only by
  `tests/yardstick.mjs` and `tests/fill_probe.mjs`, and keyed in `simulate.js`'s cache; the age-keyed `appliedRothSchedule` / `appliedMixSchedule` inputs are retired (Batch 5 step 5:
  `normalizeState` deletes them), so these maps are the only per-age seams), `ctx.plan` / `ctx.planMode` and `ctx.test`, and bump the sinks in `ctx.stats` (US
  `magi` / `plan`, `engine-state.js`'s `magiStats` / `planStats`, and `hooks`, `testHooks`; Canada `null`), never a store
  binding, and never writes its inputs (a deep-frozen state runs: `tests/unit/shared/engine-ratchet.test.js`). The engine is
  `runProjection` and its import closure plus `computeCliffPlan` and the `core/analysis/` and `core/optimizer/` modules;
  `tests/engine_purity.js` fails if any of them reaches a store module. It never plans, and passes its own `ctx` to every function it calls. Engine functions take the context
  FIRST: `taxFor(ctx, profile, gains, traditionalExtra)` in both countries (and `incomeTaxCA`, `personTaxCA`, `benefitsFor`,
  `healthcareCost`, `buildTaxProfile`, the draws and solvers), `taxIndexFactor(ctx, yearIndex)`, `taxYearOf(ctx, yearIndex)`,
  `medicalGrowth(ctx, year)`, `newWithdrawal(ctx, { ... })` (the withdrawal carries it as `wd.ctx` for its draws and solvers),
  `solveRothConversion(ctx, ...)` / `solveRothConversionTop(ctx, profile, cap, yearIndex, bracketPct, drawBelow, gainsBelow)`, `growBalances(ctx, bal,
  ...)`, `guardrailSpendingMultiplier(ctx, g, working)` / `recordGuardrailWithdrawal(ctx, g, ...)`, `magiThresholds(ctx, c)`,
  `lambdaEstimate({ ..., ctx })`, `afterTaxEndValueUS(ctx, sim)` and Canada `afterTaxEstate(ctx, sim)` (both price with the context
  of the run that made `sim`); a function that needs only the inputs takes them: `getBondYears(inputs)`,
  `dependentsInYear(inputs, taxYear)`, `qualifyingChildCount(inputs, taxYear)`, `rule55Applies(inputs, working, retireAge,
  partner)`. **Convention differences left for item 5 of `docs/roadmap.md` (TypeScript):** besides those, the account ledger
  (`accountsNew(inputs)` and friends), `penalty-status.js` and the US `hasChildAtMost(inputs, taxYear, maxAge)` take `inputs`
  rather than `ctx`; `lambdaEstimate` takes the context inside its options object (`{ ..., ctx }`); and the draws and solvers read
  the context from the withdrawal (`wd.ctx`), not from an argument. A `ui/` caller passes `storeContext({ withPlan: false })` (it
  allocates: UI only); a `window.__test_*` hook keeps its old signature and builds the context itself. **One context shape:**
  every context that reaches an engine function is built by `newRunContext`, through the factories below or `w.ctx()` /
  `w.ctxBuilder()` in Vitest; never a hand-built literal or another object (see the hot-path rules). In the US every factory goes
  through `storeRunContext(inputs, opts)` (`src/us/core/cliff-plan/planning.js`), which gives `overrides` a fresh two-key literal
  `{ rothBracketByAge, withdrawalMixByAge }`, `test` a fresh `{ inhForce, inhNoNeedAdj }` literal (captured from `testHooks` when
  built) and `stats: US_STATS` (`{ magi, plan, hooks }`, one module constant); the exception is `computeCliffPlan`'s `ctxFor`
  (`run-projection.js`), which builds its contexts with `newRunContext` directly, reusing its parent context's `overrides`,
  `stats` and `test` objects so the shape stays one. **The store layer** (the only modules besides the
  UI that read the store; `adapters` in `tests/engine-purity.json`, none of them an engine module): the two
  `src/<country>/core/projection/store-context.js`, the shared `src/shared/core/projection/simulate.js` and US
  `src/us/core/cliff-plan/planning.js`. `storeContext(opts)` (seam `#country/core/seam-storeContext`) builds a context from the
  store: US plans with `planForState(state, overrides)` unless `planMode` is passed (then `plan` / `planMode` are taken as given);
  `{ withPlan: false }` gives no plan; Canada's tax year is `CURRENT_YEAR`. `variantContext(base, variant, opts)` (seam
  `#country/core/seam-variantContext`) is the context of a variant of `base` (a shallow copy `{ ...base, field: value }`, or
  `base` itself) with the plan rule of spec section 6: when `base` is the object the kept plan was made for under the current tax
  year, every variant applies the kept plan; otherwise the variant gets `planForState(variant, overrides)`, planned and cached by
  its own JSON (`opts.overrides`: an optimizer trial's two maps, default the store's; planning sees the same maps). **Variants run on
  copies, never by mutating `state`:** the analysis and optimizer functions (`projectionVerdict`, `retireLaterSteps`,
  `simulateAtRealCagr`, ...) take `base` and a `contextFor` factory (some also take `selected`: `projectionVerdict(base,
  contextFor, selected?)`, `retireLaterSteps(base, contextFor, baseWord)`, `simulateAtRealCagr(base, contextFor, r)`), where
  `contextFor(variant, overrides?)` is a context factory their caller passes, and they never import the store layer; the UI passes
  `stateContextFor()` (`src/shared/ui/results/state-context.js`: `variantContext` with the store's state object itself as
  `base`), and a Vitest test loads the same `stateContextFor` through its world. `impactSetup` / `fieldImpact`
  (`src/shared/core/analysis/field-impact.js`) follow the same rule with their own signature, `(base, ..., contextFor)`. Variants share nested arrays (`children`, `oneTimeIncome`, ...) with the base, which is
  safe because the engine never writes its inputs; never deep-copy or normalize a variant. Money is converted to display units
  with the variant's own inputs: `displayValueOf(mode, inflation, n, yearIndex)` (`src/shared/core/format/display-value.js`, pure;
  the display mode is an argument of the analysis and optimizer functions that convert, passed down from the UI), while the
  store-reading `displayValue` stays for the UI. The pure entry points
  are `simulateWith(ctx, a, b)` and `simulateHistoricalWith(ctx, rowFn, a, b)` (`src/shared/core/projection/runs.js`; the
  historical one expects `ctx.taxFactors` to be a fresh array). Two
  thin store wrappers call them (`src/shared/core/projection/simulate.js`; `runMonteCarlo` seeds mulberry32 with
  `monteCarloSeed(taxYear, pathCount, inputs)`, a hash of a key-sorted serialization of the inputs without the
  dismissed-warning fields). `simulate(retireAgeA, retireAgeB)` is the standard
  projection (`STANDARD_MODE` + `standardYearSource(inputs)`: constant plan return,
  inflation and bond assumptions; with no market scenario, see `runSourceFor`). `simulateHistorical(rowFn, retireAgeA,
  retireAgeB)` is the historical-backtest / Monte Carlo run (`BUCKET_MODE` +
  `historicalYearSource(inputs, rowFn, taxFactors)`, which records each year's tax-index factor in the context's own fresh
  `taxFactors` array, the one `taxIndexFactor` reads),
  where `rowFn(year)` returns actual
  `[calendarYear, stockReturn, inflation, bondReturn, optional Treasury yield]`
  from the embedded 1928–2025 dataset or a block-bootstrapped path). The engine runs
  many times per render (current settings, ±1yr/±3yr lines, each Monte Carlo
  path, each field-impact measurement), so it needs to stay cheap — avoid
  per-year allocations that a hot path doesn't need (the bucket-step table is
  built once at module level for that reason).

  **The result cache.** The store wrappers `simulate`, `runHistoricalCycles` and `monteCarloSummary` (the chart view's
  reduction of `runMonteCarlo`: success rate, counts and percentile bands, not every path) are cached, so repeated calls
  within a render are hits that return the identical (shared) object. The `sim` key is `kind|args|taxYear|JSON(inputs)`
  (`simulate()` resolves its default ages first, so it shares the entry of `simulate(retireAgeA, retireAgeB)`); an entry is used
  only if the plan mode, the JSON of the plan, the override maps (keyed by their entries, since the JSON of a `Map` is `{}`)
  and the test switches also equal the context's. Since Batch 5 step 4a the `hist` and `mc` entries are made by the
  context-taking `runHistoricalCyclesWith(ctx)` and `monteCarloSummaryWith(ctx, pathCount)` (`runHistoricalCycles()` /
  `monteCarloSummary(n)` are wrappers over `storeContext()`, results unchanged), whose key (`successKey`) is
  `kind|args|taxYear|JSON(inputs without storedPlan)|JSON(ctx.plan)`: the engine reads a saved plan only through `ctx.plan`
  (as the Monte Carlo seed leaves `storedPlan` out), and a run with another plan (the plan card's "with" and "without" rates)
  has its own entry; the entry check is the same. Each cycle or path gets its own `newRunContext` from the given context's
  fields (`taxFactors: []`), never the context itself. Each kind is a bounded LRU (`RESULT_CACHE_LIMITS`: `sim` 64, `hist` 8,
  `mc` 16). `simulateFresh` and `runHistoricalCyclesFresh` are the uncached bodies (the `window.__test_*` hooks and the Vitest
  helper's `*Raw` use them); `runMonteCarlo` is uncached. A hit skips the run, so it bumps none of the `ctx.stats` sinks
  (US `magiStats`, `planStats`, the `testHooks` counters): a test that reads them uses the uncached functions.
  `assignFreezeResults(true)` (`__test_freezeSimResults`) deep-freezes every stored result, including those already cached
  when it is turned on, so a write to a shared result throws.

## Year source and mode
- **`accountLog` (US, the CSV export).** An opt-in output array, null on every other run: after each row is pushed the engine
  appends `{ trad, roth }`, each the four `ACCOUNT_SLOTS` accounts' year-end dollars (`accountBalances` of the pool including its
  bond share, as the `trace` record reads them), so `accountLog[i]` belongs to `rows[i]`. The engine only pushes to it. The run
  entry point is `simulateWithAccountLog(ctx)` (`src/shared/core/projection/runs.js`, returning `{ sim, accountLog }`); Canada's
  `runProjection` ignores the option (its accounts are pooled), so its log stays empty. Test: `tests/unit/us/account-log.test.js`.

- **Year source and mode.** A normal run takes its mode and source from `runSourceFor` (the plan's rates, or `scenarioYearSource` under
  `inputs.marketScenario`; [market-scenarios.md](market-scenarios.md)). A year source supplies each year's market inputs
  (`yearInputs(year)` → stock return, bond return, bond interest yield,
  inflation `factor` and `yearInflation`, that year's own rate; `endOfYear()` advances running inflation). The mode is a
  small object of explicit capability switches. Today it has one,
  `bucketStrategy` (cash/bonds first in a down year, bond reserve refilled in up
  years, instead of the standard cascade); both modes run the detailed rows, the
  Roth-conversion age key, the safe-MAGI ceiling and the pre-retirement bond ladder. Rows and result fields are identical in both modes;
  historical rows additionally carry `cumFactor` and the result carries
  `startYear`. The main home's value grows by `homeGrowthForYear(homeGrowth, yearInflation, planInflation)`
  (`src/shared/core/projection/year-factors.js`): the input itself in a year at the plan's inflation (so the normal projection is exact to
  the bit; the plain formula moves the last bit in about 8% of pairs), else the same real growth at the year's own inflation. A rent-then-buy
  purchase is re-priced at the buy year by `factor / Math.pow(1 + planInflation, buyYear)` when that ratio is not 1, on either price basis: `buyPriceBasis`
  picks the growth (`homeGrowth` for `'market'`, the plan's inflation for `'budget'`) and the path's price level scales both; the ladder and `retirementExpense` keep the plan-priced shelter (no lookahead), without the purchase's cash (PR 2b: see the "reserve held from the start" bullet below). The bond reserve is refilled gradually: `routeSurplus` fills it from
  surplus cash (limited by the surplus and `bondTarget`, no extra cap; in the bucket order from `retiredFrom` on only, see `nowGap` below), and
  `refillBondReserve(wd, bondTarget, { maxMove })` (up years, after the draw)
  moves at most one year of that year's non-lump expenses into bonds:
  traditional, then Roth (no income, no penalty), then taxable last, a real sale
  through `drawTaxable` whose gain goes into `wd.taxableGainGross` (so tax, MAGI
  and the MAGI iteration see it) with the tax paid from the proceeds; never cash
  or home equity. `rotateIntoBondLadder` (the pre-retirement ladder, both
  engines) uses the same source order (traditional, Roth, taxable last); a taxable
  move is a real sale through `drawTaxable` whose gain it returns, and the engine
  adds that to `wd.taxableGainGross` (and to the row's tax/income in a surplus
  year). Its ramp asks for `(year - rotationStartYear + 1) / windowLen` of the targets, and the window's last whole year
  (`floor(rotationEndYear)`, `lastBuy` in the US) asks for all of them (owner 2026-12-16, US V247 / Canada V115): a fractional
  retirement year (5.5, a window of 0.5-4.5) reached only 0.9 in year 4, and a window inside one year (4.5-4.5, "Buy over" 1
  year) held no whole year and bought nothing. A whole window's last year was already exactly 1, so whole ages are unchanged.
- **The first retired year (fractional-age series PR 2, US V249 / Canada V117).** Rows carry whole years and a year is working while
  `age < retireAge`, so a fractional `retirementYear` (5.5: retiring at 60.5 from 55) works year 5 and is first retired in year 6,
  the engines' `retiredFrom` (the loop that counts the ages up, #173). The lookups that read a per-year table or event at the
  retirement year read `retiredFrom`: `planBondLadder`'s `sizeFrom` (the tranches and the bridge are priced at `sizeFrom + i`; the
  expense tables, `l.payments[year]` and the mortgage's `schedule.payments[year]`, hold whole years only, so at 5.5 every tranche
  read no loan), the result's `retirementExpense` (the FIRE number), the US bridge's `bridgeOverAt` at retirement, the US owned-bond
  deflator `defl = (1 + inflation)^retiredFrom` (1 for a retire-now plan, one retiring within the year included), and the US IRMAA appeal's E (`firstRetiredYear`, `us-health.md`).
  Both engines' first maintained year is `maintainFrom = max(floor(rotationEndYear) + 1, retiredFrom)` (a const): every maintained
  rule (the trims, the standard target, the US cap and its `capFirstYear`, the US bridge's surplus top-up) tests `year >= maintainFrom`,
  and the US `glideStart` is it. At a whole retirement year `retiredFrom === retirementYear` (and `maintainFrom` is
  `rotationEndYear + 1`), so nothing moves. The build window is unchanged (#174: at 5.5 it fills with year 4), so year 5 is a gap year:
  the reserve sits through the last working year with no maintained rule. It is not an over-build: a whole R's build toward year-R
  prices grows one year before the first trim, and 5.5's toward year-6 prices grows two. The retirement tiles still read
  `retirementRow` (`floor`, row 5 at 5.5: the balances when retiring during year 5), the FIRE number and the reserve year 6 (the first
  year of retired spending). Tests: `tests/unit/shared/retirement-year-lookups.test.js`.
- **The reserve held from the start (bond reserve split PR 1, 2026-11-23; opt-in, owner amendment the same day).** Both
  engines set `heldStart = inputs.bondStart === 'held'` and pass `held: heldStart` to `planBondLadder` (the US passes
  `heldStart || retireNowBuy`: a retire-now `'build'` plan buys its reserve on day one since Step 4, next bullet but one; in Canada
  the default `'build'` changes no plan, a year-0 retiree included). A held plan that retires in year 0 gets an empty window (`rotationStartYear` 0,
  `rotationEndYear` -1), so `maintainFrom` is 0 (1 for a retirement within the year, at a fractional age) and the maintained rules below run from year 0; a Canada
  `'build'` plan that retires in year 0 (and a US one under the test-only `ctx.test.retireNowBuild`) keeps its window over the first `ceil(bondYears)` retired years
  (`rotationEndYear = max(0, ceil(window) - 1)`). When `heldStart && bondYears > 0` the engines call `placeHeldReserve(bal, { target: ladderTarget })`
  before the year loop: before year 0's investment income, `balSnapshot` and `growBalances`, so it needs no snapshot entry. It is a
  relabel of the opening balances (traditional, then Roth, then taxable with its basis share; no sale, no tax, no MAGI). While
  `heldStart`, the `rotateIntoBondLadder` call is skipped at both call sites (`ladderGain` 0, `cfLadderTax` 0): a held reserve
  that dips below the ramp in a down path is not rebuilt by a taxed sale. `rotationEndYear` is kept, so a `'held'` plan that
  retires later holds `ladderTarget` untouched through its working years (no window move, no trim) and the maintained rules start
  at retirement. `ladderTarget` and the US `bridgeTarget` read `projectedExpense` (`makeProjectedExpense`, `projected-expense.js`), which counts the Loans list's scheduled payments (`loanSchedules().payments[year]`, never the death-year payoff, so a death in the tranche years still counts the scheduled ones) and leaves out a rent-then-buy purchase's cash (shelter is priced from a `futureBuy` copy with `purchaseCash: 0`; the buy year's mortgage payment still counts). A held year-0 retiree is placed at `ladderTarget`; in the standard mode it is trimmed to `reserveSpend * bondYears` in the
  same year, while the bucket mode trims only in an up year, so after a down year 0 the excess over the target stays in bonds
  until the first up year.
  `bal.bridgeBonds` (the US bridge reserve's counter, see the bridge bullet below) is in both `bal` literals; the US `trace` records carry
  `bondTaxable`, `bondTraditional`, `bondRoth` and `bridgeBonds`. Tests: `tests/unit/shared/bond-held.test.js`, `test_bond_reserve.js`.
- **The traditional/Roth split of the retirement reserve (bond reserve split PR 2, US; `bondTradPct`, 0-100, default 100).** The US engine
  passes `tradShare = bondTradPct / 100` to `placeHeldReserve`, `rotateIntoBondLadder`, both standard-mode `refillBondReserve` calls
  and the bucket refills (`wopts.tradShare`). Each fills through `fillSplit(bal, amount, want)`: traditional up to the `tradShare`
  want (`target * tradShare - bondTraditional`), Roth for the rest, then traditional again for what Roth cannot hold; the taxable
  brokerage fill is the last resort, as before. At 100 the want is the whole amount, the old traditional-then-Roth order, so a default
  plan does not move. The trim (`trimBondReserve`) stays pro rata, so it keeps the split the fills made. No fill or trim moves
  traditional money into Roth to restore a split a short Roth left (conversions are how Roth money appears). Canada passes
  its own share, over the RRSP and TFSA. `bondTradPct` is left out of `monteCarloSeed` and of the plan fingerprint at its default.
  Result field `bondSplitHeld`: the traditional share, in whole percent rounded, of `bondTraditional + bondRoth` at the fill, before any
  draw (a held plan: a const right after `placeHeldReserve`; a build plan: a `let` set right after `rotateIntoBondLadder` in year
  `rotationEndYear`, in `scalarSnapshot`); `null` with no reserve or nothing in the retirement part. The US render shows the note
  `#bondSplitNote` when it differs from `bondTradPct` by 1 or more ("Held 100/0 at retirement: not enough in Roth."). Tests:
  `tests/unit/us/bond-split.test.js`, `test_bond_reserve.js`.
- **The bonds you own now and the retire-now purchase (bond reserve Step 4, US; spec
  `docs/superpowers/specs/2026-12-12-bond-reserve-step-4-held-now-design.md`).** Three inputs, `bondNowTradPct`, `bondNowRothPct`,
  `bondNowTaxablePct` (whole percent 0-100, default 0, read only under `'build'`): the share of each account kind's opening balance that
  is in bonds today. `ownedBonds(inputs, bal)` (`src/shared/core/withdrawals/bond-ladder.js`) turns them into dollars of the opened
  `bal` (`traditional`, `roth`, `taxable`; a single person's B slots are already 0), or `null` when all three are 0. `retireNowBuy =
  !heldStart && retirementYear < 1 && ctx.test.retireNowBuild !== true` (planBondLadder's own retire-now test; the ages are not
  rounded). When `!heldStart` with a reserve or a bridge and `retireNowBuy || owned !== null`, `placeOwnedReserve` (shared
  `bond-ladder.js`, beside `placeHeldReserve`, which is not touched) runs before the year loop where the held placement does (before
  year 0's growth: no snapshot entry): the owned brokerage bonds fill the bridge first (up to `bridgeTarget`, with their basis share),
  then the retirement reserve takes the owned traditional and Roth bonds (scaled by one fraction when they alone exceed `ladderTarget`)
  and then the rest of the owned brokerage bonds, up to `ladderTarget`; owned bonds above the targets stay stocks (N1). Every relabel is
  clamped to its account. **The cap is in today's dollars** (N1, owner, Task 4a): the run passes `ladderTarget / defl` and
  `bridgeTarget / defl`, `defl = retireNowBuy ? 1 : (1 + source.inflation)^retiredFrom` (the sizing year, fractional-age PR 2; the forced 1 keeps a
  retire-now plan, one retiring within the year included, on the nominal target: `retirementOnly` is true only then, so the day-one
  purchase fills it, and the reserve note and the bridge shortfall compare against it). What
  follows: owned bonds at the cap earn the bond return until retirement, ahead of the nominal target (at the defaults, bonds 4% and
  inflation 2.5%, (1.04/1.025)^R of it: 1.16x at R = 10, 1.34x at R = 20); the ramp buys nothing while they are ahead (N2), and the
  excess is trimmed back to stocks at the first maintained year (standard projection: the year after the window; bucket mode: the first
  up year, or the glide). Bridge bonds above the bridge target are not trimmed and stay in the bridge until 59 1/2. Example: 40 retiring
  at 60 with a 5-year reserve: the sliders count up to 5 years of retirement spending in today's dollars, those bonds earn the bond
  return for 20 years, the ramp buys nothing and at 60 about a quarter go back to stocks. With no retirement reserve (a bridge only)
  `ownedAbove.trad` and `.roth` are 0 (those sliders are hidden). For a retire-now plan the rest is then bought inside traditional and Roth (`fillSplit`, a swap, no tax), never
  by a brokerage sale, and the bridge's rest takes spare cash above the cash reserve (`cashFree`, at full basis, as the held placement);
  `rotateIntoBondLadder` is skipped (`placedNow = heldStart || retireNowBuy`), and `bondSplitHeld`, `bridgeFilled`, `bridgeShortfall`
  are set right after the placement. A plan retiring later keeps its ramp, which counts the owned bonds (its `remaining` subtracts what
  is held: it buys nothing until the schedule passes them, N2). **The top-up (H11):** a retire-now build plan's `refillBondReserve`
  never sells brokerage stock, for its life: the standard projection's withdrawal-year call passes `taxable: !retireNowBuy`, and the
  bucket options carry `refillTaxable: !retireNowBuy`, which `withdrawBucket` and `withdrawBucketPenaltyAware` pass on as `taxable:
  opts.refillTaxable !== false` (Canada's options have no field: today's). Results (whole dollars, consts, left out of
  `tests/snapshot.js`): `reserveShortNow` (the reserve a retire-now plan could not buy inside its accounts), `bridgeFromCash` (the spare
  cash put into its bridge), `ownedAbove` (`{ trad, roth, taxable }`, the owned bonds the cap left as stocks; `null` without the
  placement or with every slider at 0), `reserveBoughtNow` (what the retire-now purchase bought, `placeOwnedReserve`'s `bought`),
  `splitFromOwned` (the owned relabel alone put traditional above `cap x tradShare` or Roth above `cap x (1 - tradShare)`, a dollar of
  slack: the split note's wording) and `reserveYearToday` (one reserve year in the cap's unit: the today's-dollar target over
  `bondYears`, or the bridge's over the bridge years; the readout's divisor). **The guard:** a US `refillBondReserve` call names
  `taxable` and the US bucket options literal names `refillTaxable` (`tests/refill_taxable.js`); the penalty-aware bucket draws are
  counted in `testHooks.bucketPenaltyAwareCalls` (bumped in `runWithdraw`, test-only; `bond-held-now.test.js` reads it). With the sliders at 0, a held plan, a plan retiring in year 1 or later and a plan with no reserve and no bridge are
  bit-identical to before. The test-only switch `ctx.test.retireNowBuild` (US `testHooks.testRetireNowBuild`, `assignRetireNowBuild`,
  `window.__test_setRetireNowBuild`, `loadEngine({ retireNowBuild })`) restores the pre-Step 4 retire-now ramp for the suites whose
  household was picked at it.
- **When a Build plan buys (bond reserve Step 4, Task 4c, H14-H17; US).** Two inputs, `bondBuyStart` (`'retire'` default | `'now'`) and
  `bondBuyYears` (X, whole years 0-15, 0 = the reserve's length `max(ceil(bondYears), ceil(bridgeYears))`, today's window), read only
  by a `'build'` plan retiring in year 1 or later with a reserve or a bridge (`buyCustom`; a retire-now plan and Held ignore both). At
  the defaults `buyWindow` is `ladder` itself, so every run is bit-identical. Otherwise the run builds, before the loop (consts, no
  snapshot entry), the windows it passes to the unchanged `rotateIntoBondLadder` (whose signature and `planBondLadder`'s result
  are untouched): `'retire'` with X: `[max(0, retirementYear - X), rotationEndYear]` toward the nominal targets; `'now'`: `[0, buyLen -
  1]`, `buyLen = min(X, lastBuy + 1)`, toward the targets in the prices of the window's end (H16 option (b), owner 2026-12-13: the
  nominal targets over `nowDefl = (1 + inflation)^(lastBuy + 1 - buyLen)`, so the reserve is full when the window ends; owned bonds
  counted, N2), and in `lastBuy` (`floor(rotationEndYear)`, R - 1 for a whole-year retirement) a one-year window toward the nominal
  targets (`buyTopUp`, progress 1: H16's top-up, buying only what is missing: $0 when the bonds earned at least the inflation, as at
  the default rates; in history it buys when bonds lost to inflation or a working year spent some, H17). The exponent counts from `lastBuy`, where the ramp holds the
  nominal targets, not from `retirementYear`: equal for a whole-year retirement, `floor(R) - buyLen` for a fractional one (so bonds
  earning exactly the inflation need no top-up), a whole number, never negative, 0 when X >= R: then the window's targets are the
  nominal ones and its last year is the top-up's, and for a whole-year retirement `'now'` is `'retire'` with X = R bit for bit. Bonds
  above the targets at retirement go back to stocks at the first maintained year (a bridge's excess stays until 59 1/2). The owned
  bonds' cap stays in today's dollars (`defl`, N1). The years between are outside both windows: the call buys nothing and zeroes `LADDER_OUT.saleTax` (no stale
  `cfLadderTax`). `rotationEndYear` stays the ladder's, so no maintained rule, trim or glide runs before retirement, and
  `bondSplitHeld`, `bridgeFilled` and `bridgeShortfall` are still read at R - 1 against the nominal targets. **The bucket gate (H17):**
  `nowGap = (buyNow && year < maintainFrom) || (year < retiredFrom && ctx.test.workingYearBonds !== true)` (a per-year const, both
  engines): the surplus routing gets `bondTarget` null and the withdrawal-year refill a `bondTarget` of 0 (moves nothing). So in every
  bucket-order run (history, Monte Carlo, a bonds-first scenario) no surplus and no refill buys retirement bonds before `retiredFrom`,
  whatever the start (`'retire'`, `'now'`, held): only the build window does, and a held reserve a working year used is topped up from
  retirement on. The `retiredFrom` half is the first-time user fixes' (US V313 / Canada V167, owner 2026-12-27; it reverses Batch 1's
  uncapped surplus refill for working years, which put most of a young saver's money in bonds); the `buyNow` half is H17's: implied by
  it now, it decides alone only under the test switch. A partly worked last year is a working year, and a partner's death before their retirement age
  moves `retiredFrom` to the later of the death and the survivor's retirement (`retireAgeX = min(retireAgeX, death)`). A plan retired
  from year 0 is bit-identical. The bridge's surplus top-up (`bridgeTarget`) is untouched. The test-only switch
  `ctx.test.workingYearBonds` (US `testHooks.testWorkingYearBonds`, `assignWorkingYearBonds`) restores the rule before. A plan ranked
  on history before the rule goes stale through the fingerprint key `bondsFromRetirement`, where the rule changed its runs
  (`workingYearBondsChanged`, `year-factors.js`; [cliff-plan.md](cliff-plan.md), "Freshness"; [canada-draw-plan.md](canada-draw-plan.md)). Tests:
  `tests/unit/{us,canada}/bond-working-years.test.js`. Under `'now'`, in those runs, a working year that has to draw (a couple after the first partner
  retires, a low-income year) can spend the early bonds first (a down year draws cash and bonds first), and they are bought back only
  by the last working year's top-up. The bridge-ends-in-the-ramp report reads the buy window (under `'now'`, `min(1, year /
  buyLen)` of the window's bridge target); for a plan retiring in year 1 or later it is unreachable (a bridge open at retirement
  is open in every earlier year: the living only age, and a death before retirement moves retirement with it), kept for the formula's
  sake. Tests: `tests/unit/us/bond-buy-start.test.js`, `test_bond_reserve.js`.
- **Known limits of the retirement reserve (bond reserve roadmap, 2026-12-10; spec `docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`).** The reserve is held for life
  and refilled in any year whose stock return is 0 or more, so it is a permanent bond holding rather than a tent around
  retirement (roadmap Steps 2 and 3). A Canada retire-now `'build'` plan buys its reserve over its first retired years whatever the
  market does, so it can buy after a crash (the US buys it on day one since Step 4; Canada's port is a later series, D4). A US plan retiring in one
  year still buys its bridge and any reserve overflow by a taxed brokerage sale in its last working year, and its top-up may sell
  brokerage after retirement; the same plan retiring now buys neither (a discontinuity the "retire one year earlier" variants can show). The target is gross expenses times the years, ignoring Social Security
  and pensions (opt-in remedy: Step 5). The history search did not search the bond settings from Step 0 to Step 6 PR 2; since V243 it does (`HISTORY_BOND_SEARCH` is `true`), never below the bonds the plan owns now, and its card names the shapes that held up (`cliff-plan.md`, "Reserve shapes (bond reserve Step 6 PR 2)").
  A new US plan no longer keeps the reserve for life: since Step 6 it starts with 4 years of expenses in bonds, moved to stocks over
  5 years after retirement (the glide, next bullet, Step 2), spent first when stocks are 10% below their peak (the trigger, Step 3,
  the bullet after the glide's) and capped at 20% of savings (Step 5); the old crude down-year test ("any year whose stock return is
  below 0") is what a trigger of 0 still gives. A saved plan keeps its own settings (the save migration).
  Why these values (owner D6, 2026-12-14): the largest reserve that never clearly loses to no reserve on survival (`4g5`: 2 of 18
  other-country stretches behind, the limit), second to 5 years on US history and within the margin on three of the four US sources,
  with the cap at 20 because the checks found it within the margin of 25 everywhere and slightly better on almost every source; the
  measurement is in `docs/reference.md`, "Bond reserve Step 6 (PR 1): the US defaults". `bondSizing` stays `'gross'`.
- **The glide to stocks (bond reserve Step 2, US; `bondGlideYears`, 0-15, default 5 since Step 6 (a saved plan keeps its own), 0 = off; spec
  `docs/superpowers/specs/2026-12-12-bond-reserve-step-2-glide-design.md`).** `runProjection` reads `glideYears`
  (`getBondGlideYears`, 0 without a retirement reserve) and `glideStart` = G0 = `maintainFrom` (fractional-age PR 2; `ladder.rotationEndYear + 1` at a whole age), the first maintained
  year: the first retired year (6 at 5.5) for a plan retiring in year 1 or later (build or held), 0 for a held plan retiring now and (Step 4) a US
  `'build'` plan retiring now, and the build window's end + 1 for a Canada `'build'` plan retiring now (the window is the larger of the reserve's and the bridge's, so a longer
  bridge delays the glide). Each year `glideF = max(0, 1 - (year - G0) / glideYears)` from G0 on, 1 before (a per-year const that
  depends only on `year`, so the MAGI passes need no snapshot entry). Both targets take it: the bucket mode's `bondTarget` and the
  standard mode's `stdBondTarget`, so every reader follows (the trims, `surplusBondTarget`, both `refillBondReserve` calls, the
  surplus routing and the bucket orders' `wopts.bondTarget`). From G0 + glideYears the target is 0 and nothing refills it. While
  gliding the bucket mode also trims in a down year from G0 on (the glide is a schedule, spec G3); the standard mode's trim already
  runs every year. The trim is today's pro-rata `trimBondReserve` (G6): bonds become stocks in the same account, a relabel with no
  tax event (G5). The bridge reserve is untouched (the trim leaves its dollars in `bondTaxable`; it still ends at 59 and a half). A
  market scenario's run takes the glide in the scenario's own mode (`run-source.js:18`). The off case (0) keeps today's expressions
  verbatim (not `* 1`), so it is bit-identical.
- **The down-market trigger (bond reserve Step 3, US; `bondDrawdownPct`, 0-50, default 10 since Step 6 (a saved plan keeps its own), 0 = off; spec
  `docs/superpowers/specs/2026-12-13-bond-reserve-step-3-trigger-design.md`).** In the bucket mode `runProjection` reads
  `ddX = getBondDrawdownPct(ctx.inputs) / 100` (0 in the standard mode) and keeps two run-local `let`s, `mktLevel` and `mktPeak`
  (both 1 at the plan start: the peak starts there, decision D), the real total-return level of the run's stock series and its
  highest value so far. The year end advances them after the pass loop, right before `source.endOfYear()` and only when `ddX > 0`:
  `mktLevel *= (1 + stockReturn) / (1 + inflation)` (the stub's return and `stubReturn(yearInflation, share)` in a stub year 0),
  then the peak. Nothing inside the MAGI passes writes them, so they need no snapshot entry and no estimate site; no `continue` of
  the year loop exists (every `continue` in the year body belongs to the pass loop or an inner loop), so a year that runs always
  advances them. At the year top, before the passes, the per-year const `bucketDown = ddX > 0 ? 1 - mktLevel / mktPeak > ddX :
  stockReturn < 0` reads last year's close at every withdrawal timing (decision C: no peek; year 0 reads 0, so the first fall from
  any peak, year 0's included, is drawn stocks first, and the first year back within X is still down). With the trigger off it is
  today's expression, so the off case is bit-identical. Three bucket sites read it: the lifelong reserve's trim
  (`!bucketDown || glideYears > 0`: the glide's every-year trim is unchanged, decision G), `surplusBondTarget` (`!bucketDown &&
  !nowGap`) and the bucket `wopts`, which passes `down: bucketDown` beside `yearReturn`. The two bucket orders (`withdrawBucket`,
  shared `bucket-order.js`, and `withdrawBucketPenaltyAware`, US `strategies.js`) read `opts.down` for the down order and the
  refill, and fall back to `yearReturn < 0` when it is absent. So cash and the bridge's spending (the
  bridge is spent inside `bondTaxable` in the down order) follow the trigger (decision H); the bridge's surplus top-up
  (`routeSurplus`'s `bridgeTarget`) and the build ramp do not (decision M). The standard mode never reads it (decision F:
  `withdrawStandard`'s down-year bridge keeps `yearReturn < 0`); a market scenario in the bucket order does, so its cliff plan can
  move with X.
- **Net sizing and the cap (bond reserve Step 5, US; `bondSizing`, `'gross'` | `'net'`, default `'gross'`; `bondCapPct`, 0-50, default
  20 since Step 6 (a saved plan keeps its own), 0 = off; spec `docs/superpowers/specs/2026-12-13-bond-reserve-step-5-net-sizing-design.md`).** `runProjection` reads `sizeNet =
  bondYears > 0 && bondSizingNet(inputs)` and `capF = getBondCapPct(inputs) / 100` (0 without a retirement reserve).
  - **G(y)** (`src/us/core/withdrawals/reserve-size.js`, `guaranteedIncomeAt(ctx, y, ageA, ageB, factor, singlePerson, deathYear,
    deceasedIsA)`): the household's Social Security plus pensions in year `y` at price level `factor`, as the engine pays them:
    `paidBenefitYearly` for each living partner, `survivorBenefitYearly` from the death year on, at `ssPaidShare(ctx, y)` (the
    sanctioned functions called directly, as `socialSecurityIncome` does, not a formula copy), plus `pensionTotal`, the
    non-allocating sibling of `pensionIncome` (`pension-income.js`; both sum the per-partner `pensionOf`), summed `ss + pension`.
    Not counted: wages, self-employment, the income list, RMDs, inherited draws, unemployment. Whole-year amounts in a stub year.
  - **The window.** At each year top, under `sizeNet` only, `fillReserveWindow` (`src/shared/core/withdrawals/reserve-window.js`; it reads each country's `guaranteedIncomeAt` through its seam) `(ctx, G, F, year, bondYears, age, ageB, factor, ...)`
    writes `G[k] = G(year + k)` at this year's `factor` with the ages `age + k` / `ageB + k` (a single person's null `ageB` gives a
    number the single branch never reads; for a non-dyadic fractional age `age + k` can differ in the last bit from the loop's own
    `age` after k increments, equal at k = 0), and `F[k]`, the window year's survivor mask: 1 for a year at or after a modeled death
    while this year is before it and the survivor spending is below 100% (decision 11; in the survivor period `S` already carries
    the cut), else 0, for `k < ceil(bondYears)`. `G` and `F` are per-run `Float64Array(16)`s allocated once before the loop, only
    under net sizing, and passed explicitly (no module state). It returns the year-top const `windowG`: true when any `G[k] > 0` or
    `F[k] === 1`. Only then do the targets take `netReserveTarget(G, F, S, cutD, N) = Σ_{k<⌊N⌋} max(0, S - F[k]·cutD - G[k]) +
    (N - ⌊N⌋)·max(0, S - F[⌊N⌋]·cutD - G[⌊N⌋])` (each term floored at 0; benefits above the spending give 0), with `cutD =
    baseSpendFull × (1 - pct(survivorSpendingPct))`: as in the engine's own survivor years, the cut applies to the base spending
    only (the uncut, guardrail-adjusted, whole-year base of this year). The deceased's healthcare and LTC share and the death year's
    loan payoff are not modeled in the window. Otherwise today's `S × N`, so a window without a benefit or a cut (and gross sizing)
    is bit-identical. `S` is `expensesFull - lumpExpense` (bucket) or `reserveSpend` (standard), and the glide
    multiplies the result as before (`(S × N) × glideF`). `G` depends only on the year and the inputs, so no snapshot entry, no
    estimate site. In working years the window is already net within N years of a benefit's start, as the build is.
  - **The build's tranches.** `planBondLadder` takes an optional `reserveExpense` (default `projectedExpense`)
    for the retirement reserve's tranches only; under `sizeNet` it is `max(0, projectedExpense(y) - G(y))` at the plan's projected
    price level `f = (1 + inflation)^y`, and from a modeled death on `max(0, projectedExpense(y) - (1 - cut) ×
    baseSpendingNominal(ctx, ageA + y, y, f, f) - G(y))` (projectedExpense's own base term: the base spending cut only; a closure
    built once per run). So `ladderTarget` (Held, the
    ramp, the day-one purchase, the owned sliders' cap, and the readout's unit `reserveYearToday`) is net. The bridge's tranches
    stay on `projectedExpense`.
  - **The cap.** From the first maintained year (`year >= maintainFrom`), after the glide, each pass caps `bondTarget` /
    `stdBondTarget` (now per-pass `let`s, recomputed every pass) at `capF × P`, where `P` is the investable portfolio at the year's
    start (`taxable + bondTaxable + traditional + bondTraditional + roth + bondRoth + cash`, plus the open inherited accounts: the
    balances at that site are the year's opening ones, since the passes rewind `bal` and nothing writes them earlier in the pass).
    Every reader takes the capped target: the trims (a relabel to stocks in the same account, no tax), `surplusBondTarget`, both
    `refillBondReserve` calls and `wopts.bondTarget`. The build is uncapped (the ramp, Held, the day-one purchase; the first
    maintained year trims to the cap). The bridge's bonds are in `P` but not in the reserve the cap is compared with (the trim and the
    refill count `bondTaxable - bridgeHeld`), so the bridge is never trimmed by it. In the bucket mode without a glide there is no
    down-year trim (Step 3's rule), so the cap binds there through the refill and the surplus routing only, and the excess is trimmed
    at the next up year. `reserveCappedAt` (a result field, `null` unless the cap binds in the first maintained year: that year's
    capped target, for the readout) is a year-loop `let` in `scalarSnapshot` and its restore; `reserveCappedToday` is the same figure deflated by the engine's own price factor of that year (`(1 + source.inflation)^capFirstYear`, the readout's unit, divided by `reserveYearToday`); `tests/snapshot.js` leaves both out.
  - With both settings off the code takes today's expressions, so nothing moves (golden, `us.json`). Tests:
    `tests/unit/us/bond-net-sizing.test.js`.
- **Canada's bond reserve (parity roadmap PR 3, V153).** The Canada engine reads the same settings with the same rules: `bondSizing`, `bondCapPct`,
  `bondGlideYears`, `bondDrawdownPct`, `bondTradPct` (the RRSP share), `bondBuyStart` / `bondBuyYears` and the three `bondNow*Pct`. Its defaults are off or
  what the planner did before, so a plan without the keys gives the same numbers. The differences:
  - `guaranteedIncomeAt` (`src/canada/core/withdrawals/reserve-size.js`) is CPP or QPP, OAS and pensions through `cppAndOasIncome`: gross, before the OAS
    recovery tax. GIS and the provincial benefits are left out, since they depend on the draws the reserve is sized for.
  - A Build plan retiring now keeps its ramp over the first retired years. There is no day-one purchase: `placeOwnedReserve` runs only for bonds owned now,
    with `retirementOnly` false. The maintained rules (cap, glide) start when the ramp ends.
  - No bridge reserve and no `refillTaxable` rule: an RRSP or TFSA can be drawn at any age, so there is nothing to bridge.
  - The cap's base counts the FHSA, as the guardrails' portfolio does. A reserve move stays inside its account, so `rrspShareA` / `tfsaShareA` do not change.
  - The readouts' figures are on `result.reserve`, which is not enumerable, as `result.estate` is; `src/canada/ui/results/bond-reserve.js` reads it.
  - Tests: `tests/unit/canada/bond-reserve.test.js`, `test_canada_bonds.js`.
- **The bridge reserve (bond reserve split PR 3, US; `bridgeBondYears`, 0-15, default 0 = off).** A second bond reserve held only in the
  brokerage account, to pay the early retirement years before the retirement accounts open at 59 and a half without selling stocks
  at a low. It is a dollar counter, `bal.bridgeBonds`, inside `bal.bondTaxable` (not an account); `bridgeHeld(bal)` reads it clamped to
  `bondTaxable` (0 when absent) and every retirement-reserve total (`rotateIntoBondLadder`, `refillBondReserve`, `routeSurplus`,
  `trimBondReserve`) subtracts it, so the retirement reserve is sized as it was. Readers that mean all bonds (the rows' `bonds`,
  `investable`, net worth, `penaltyFreeMoney`, the cliff plan's valuation) keep counting it. Every read is behind `bridgeBonds > 0`
  (or `bridgeYears > 0`), with today's expression otherwise: with the bridge off nothing moves to the bit.
  - **Fill, once.** `planBondLadder` sizes `bridgeTarget` (the projected expenses of the first `bridgeYears` retired years) and lengthens
    the build window to the longer reserve. A held plan relabels the brokerage account, then the free cash above `cashReserve`, into bonds
    (`placeHeldReserve`, `bridgeTarget`, `cashFree`; no sale, no tax); a US build plan retiring now (Step 4) relabels the owned brokerage
    bonds (the `bondNowTaxablePct` slider), then the spare cash above `cashReserve`, and buys nothing more (`placeOwnedReserve`;
    `bridgeShortfall` is the rest); a build plan with a window first counts its owned brokerage bonds (bridge first), then sells brokerage stocks only, in the ramp beside the retirement
    reserve (a taxed sale; the ramp fills the bridge first, so the retirement reserve's brokerage sale stacks on the bridge sale's gain), never traditional or Roth. A bridge already over at retirement
    (`bridgeOverAt`) is not bought and does not widen the build window (the run reads `bridgeYears` as 0, result `bridgeYearsEff`, so rows equal a bridge-0 plan's); a build plan that reaches 59 and a half inside its ramp stops buying
    (the call passes `bridgeTarget: 0` from that year) and reports what the counter held (possibly 0) against the share the ramp had reached by the year before (`bridgeTarget` times the previous progress: a well-funded bridge shows no shortfall, a never-filled one its gap). Results: `bridgeFilled` and
    `bridgeShortfall` (whole dollars, what the fill held and fell short of its target: lets in `scalarSnapshot`, shown by the render's
    `#bridgeShortNote`), `bridgeAtRetirement` (the counter at the end of the results readout's bond row, `reserveReadoutYear(retirementYear)`
    (`bond-ladder.js`: `floor(retirementYear) - 1`, the build's last whole year, or year 0 for a plan retiring now; rows carry whole
    years, so a fractional retirement age's `retirementYear - 1` (4.5) matches no row: never look one up there, US V244 / Canada V112): the readout subtracts it so the funded-years figure counts the retirement reserve alone). The snapshot
    baselines leave all three out.
  - **Spent first, never refilled by a sale.** `takeBondTaxable(wd, amount)` (shared `draws.js`) is `takeTaxable(wd, 'bondTaxable', ...)`
    plus the counter falling by what the draw took: the bridge's dollars go first wherever `bondTaxable` is drawn (the two
    `bondTaxable` steps of `withdrawStandard`, penalty-aware and not, and `BUCKET_STEP.bondTaxable`, which the bucket and
    penalty-aware bucket orders share; no other draw site touches `bondTaxable`). In the standard order, a down year (`yearReturn < 0`, passed in the standard mode's
    `wopts` as `yearReturn: stockReturn`; any other caller leaves it out) first runs `takeBridgeOnly`, so the bridge is spent before
    brokerage stocks; an up year is unchanged (stocks first, the bridge reached only as `bondTaxable` in the reserve step). In the
    bucket order the existing down-year sequence already reaches `bondTaxable` before stocks, and now spends the bridge first within it.
    Under a cliff plan's MAGI cap the standard order's down-year bridge sale honours the cap: `takeBridgeBonds` (US `draws.js`, beside `takeStockTaxable`) calls `takeBridgeOnly(wd, amount, magiCapLeft(wd))`, which sells at most the bridge dollars whose gain fits the room (`room` defaults to Infinity: uncapped, bit-identical), and adds the sale's gain to `cappableGain` on every sale, capped or not, so a stay-under sees it. Held-back dollars are released last: when the pre-step leaves bridge dollars unsold with need remaining under a cap, `wd.bridgeHeldBack` (a per-pass flag, false in `newWithdrawal`, not in the MAGI snapshot) makes the reserve step's draw (`takeReserveBonds` -> `takeRetirementBonds`, both branches) take only the retirement reserve's part (`bondTaxable` less the bridge, its basis share, counter untouched), and `releaseMagiCap` sells the held-back bridge first (uncapped `takeBridgeOnly`), before the stocks and traditional money it releases, so the cap steers MAGI through Roth and cash first and nothing is stranded. When the flag is set the capped trial therefore spends the retirement reserve (its taxable part, `bondTraditional`, `bondRoth`) before the held-back bridge, the reverse of "the bridge goes first", for the capped trial only. Without the flag the code is today's. The bucket orders spend the bridge only inside that uncapped `BUCKET_STEP.bondTaxable` (the reserve's own place; capping it would strand money, since `releaseMagiCap` never releases `bondTaxable`). The build ramp fills the bridge before the retirement reserve's brokerage last resort, as the held placement does, so the two starts agree on brokerage order; only a held plan also draws free cash into the bridge. A build plan whose brokerage is small now shows its gap on the retirement reserve (the bridge took the brokerage first), a shortfall nothing reports, as without a bridge. Inside the build window a draw that spends bridge bonds is re-bought by the next year's ramp (the window is the bridge's one fill); after the window nothing buys the bridge back with a sale: the
    retirement reserve's refill and trim never move it. Only a surplus year tops it up: `routeSurplus` gets
    `bridgeTarget = reserveSpend * bridgeYears` while `!bridgeOver && year >= maintainFrom` (the retirement years on; a held
    plan retiring now from year 0), after the retirement reserve's own deficit, counted in `SURPLUS_OUT.toBonds`.
  - **The end.** `bridgeOver` (once per year, `bridgeOverAt`: every living partner 59 and a half or more; a dead partner no longer
    counts, so with a survivor it ends when the living partner turns 59 and a half, or in the death year if the other had already) is
    tested right after `rotateIntoBondLadder`: `endBridge(bal)` relabels the bridge's bonds and their basis share into the brokerage
    account, a reallocation that never touches `wd`, so it adds no gain and no tax. The plain projection (no down year) never spends
    the bridge before then, so in it the bridge is only the relabel at 59 and a half. A historical or Monte Carlo run goes through the
    same year body (no historical-only fork), in the bucket mode. Tests: `tests/unit/us/bridge.test.js`, `test_bond_reserve.js`.
- **The standard mode's maintained reserve (Batch 5 step 5b, owner ruling 4).** After the ladder build
  (`year >= maintainFrom`, `bondYears > 0`; from year 0 for a held plan that retires in year 0) the standard mode holds the reserve at the bucket mode's target,
  `stdBondTarget = reserveSpend * bondYears`, where `reserveSpend` is the year's expenses less `lumpExpense` and, in a future home's buy
  year, its purchase cash (US `futureBuy.purchaseCash`, Canada net of the FHSA; Opus review C1), also the refill's cap (a `const` per
  pass: nothing for the MAGI snapshot; PR 2b: the build and this kept reserve now count the same items, loan payments in and lumps and purchase cash out, the build at the plan's prices): `trimBondReserve`
  (right after `rotateIntoBondLadder`, so after growth, RMDs, the conversion or meltdown and the cash sweep, before the
  withdrawal) moves any excess back to stocks of the same kind, the same fraction from each bucket, taxable bonds with their
  basis share and no tax event; `refillBondReserve` (after `withdrawStandard`, inside the US `runWithdraw`, so on every pass and
  before the plan's fill step) tops a shortfall up with the bucket mode's cap; and `routeSurplus` gets `stdBondTarget`, so in a
  surplus year the surplus tops the reserve up first. What the surplus does not cover is then refilled by reallocation: after `routeSurplus`, a surplus year calls
  `refillBondReserve(wd, bondTarget, { maxMove, taxable: false })`, which moves traditional, then Roth, stocks into bonds and never sells taxable stock
  (no tax event). In a surplus year the year's own retirement
  contribution is already in the balances, so this refill can move it into bonds, whereas a deficit year adds the contribution after its refill;
  the move is a reallocation (no tax event), so the year's tax and the reserve's size are the same in both orders. Without it the reserve was
  drawn last and never refilled or trimmed, so it compounded at the bond return while the stocks were spent, and a conversion
  or meltdown of reserve money silently moved it into stocks. The US refill runs before the cliff plan's fill step, and a fill draws `bondTraditional` too, so a fill year can draw some of
  what was just refilled; the refill's taxable last resort is outside a stay-under's MAGI cap, as in the bucket mode. The bucket mode trims too, in an up year only (the year it
  refills), at the same point: with piece 1 a conversion keeps reserve money in bonds, so without it the reserve outgrew its
  target for good. Tests:
  `tests/unit/shared/maintained-reserve.test.js`.
- The stock-account step of the bucket strategy is one grouped step,
  `BUCKET_STEP.stocks`, that delegates to `drawMixedStockAccounts` (US: applied/
  override mix, the order intent, smooth) or `drawSmoothStockAccounts` (Canada: smooth
  only), the same code `withdrawStandard` uses, with the bucket's own bisection
  bracket (`solveTraditionalForNetFromNeed`); with no mix mode on it runs the
  original taxable -> traditional -> Roth steps. Cash and the bond buckets keep
  their place in the down/up-year orders. The pre-retirement ladder is sized once from the plan's assumed
  inflation (`source.inflation`) in both engines. Do not add a new
  historical-only fork of the year loop; add a mode switch.

## Tax-code hot-path rules and the context shape

- **The draw solvers (2026-12-05; plan `docs/superpowers/plans/2026-12-05-faster-draw-solver.md`).** Every withdrawal solve that
  prices a draw with `taxFor` (shared `drawTaxable`; US `solveTraditionalForNet`, `solveTraditionalForNetFromNeed`,
  `solveSplitForNet`, `rothDraw`, the traditional rows of `takeInherited`; Canada's two RRSP solvers) finds its gross with
  `solveNet(netAt, target, lo, hi, netLo, netHi, tolX)` (`src/shared/core/withdrawals/net-solver.js`): regula falsi with the
  Illinois modification and a bisection safeguard, on the solver's own bracket (each keeps the bracket the old 24-step bisection
  had). The caller caps the top at the pool or balance and prices it; `solveNet` needs that top to cover the target, prices `lo`
  first when its net is unknown (a `lo` that covers is the answer: a draw that adds no tax), and returns the evaluated top in the
  scratch `NET_ROOT` (`x`, `net`). It stops when the top's net is within `NET_TOL` ($0.001) of the target (each probe aims
  `NET_AIM`, $0.000001, above it, so a probe inside a linear piece of the tax lands covering), or when the bracket is at most
  `tolX` wide, 2^-24 of the starting bracket, the old bisection's final width (an upward jump of the net across the target: its
  right side, as before); a probe outside the bracket, or the third of three steps that each fail to halve it, bisects, so at most
  3 x 24 + 4 probes. A probe whose net is NaN counts as covering, as in the bisection. Measured on 19 planned US households: 3.3
  probes a solve (the bisection: 24 to 36), `taxFor` calls 4,840,474 -> 966,680. **A pool that nets short:** where the capped top
  nets short of the target, the answer is the top (all of the pool) and its net, except where the net may dip: there the old
  bisection (`bisectNet`, the same loop) runs on the old bracket, clamped as before, and finds a covering draw inside the pool when
  one of its midpoints lands on it, as it always did. Canada always runs it (`DRAW_NET_MAY_DIP`, a country seam: its benefits stop
  in steps). The US runs it when `shortTopMayDip` (`net-solver.js`) says a covering draw is possible: the top nets at most
  `SHORT_GAP` (50%) of the target short, or the average rate from the bracket's bottom to the top is over `SHORT_RATE` (0.65), or the
  top's net is NaN. A state's all-or-nothing step (Rhode Island's retirement and Social Security modifications, New York's
  recapture, Maryland, Oregon, Ohio, Connecticut) makes the US net fall by thousands past it: on 384 planned RI / PA / CA / NY
  households 757 of 1.49M short tops had a covering draw inside the pool (all netting at most 22.5% short or at a rate over 0.65; a
  Texas-only sample had none, which is why a first version skipped the fallback in the US). The guard runs the fallback on about
  40% of short tops and misses none of them on that sample or on MD / OR / OH / CT; running it on every short top cost most of the
  speed-up. The probes that write the profile (`solveSplitForNet`'s
  `ownerShareA`, `takeInherited`'s `inhExtra*` / `inhExcl*`) are priced again at the result. A new draw solver goes through
  `solveNet` (and, where its pool can net short, `bisectNet` behind `DRAW_NET_MAY_DIP` / `shortTopMayDip`). Tests: `tests/unit/shared/net-solver.test.js`
  (hand curves and the guard), `tests/unit/us/net-solver-parity.test.js` (against the old bisection on real profiles),
  `tests/unit/canada/net-solver-draws.test.js` (the dip fallback on the Nova Scotia cliff).
- **Tax-code hot-path rules (7D part 2).** `taxFor` is the hottest function (each withdrawal solve probes it about 5 times, 25 to 50
  before the draw solvers above), so: `taxIndexFactor(ctx, yearIndex)` (`src/shared/core/projection/year-factors.js`, with its memo `taxFactorInflation`) remembers the plan's own factor per whole
  year index while `ctx.inputs.inflation` is the value it was computed for (`Math.pow` was a fifth of a projection; the historical
  path still reads its own per-run array first); `drawTaxable`'s bisection computes the no-draw `taxFor` once, not per probe
  (the other solvers already did). Measured and rejected, do not retry: a memo inside `standardDeduction`, a conformity-
  deduction cache, and a 4-slot memo of the federal pass (the lagged pass reused by the main pass) all cost as much to look up as
  they save. A memo must be keyed on every input it reads (so it never needs clearing) and give the very double the uncached
  path gives; verify with `tests/unit/us/tax-caches.test.js` and the snapshots. **The context shape (stateless engine):**
  `taxFor` and the other hot functions read `ctx.inputs` / `ctx.taxYear` / `ctx.taxFactors` on every call, and per-year paths read
  the nested `ctx.overrides`, `ctx.stats` and `ctx.test`, so every context passed to them must share `newRunContext`'s hidden
  class, nested objects included (US: built through `storeRunContext`). Measured (stateless-engine Tasks 11 and 12): while a
  getters-only bridge object (`LIVE_CTX`, deleted in Task 16) still reached `taxFor`, `taxIndexFactor` and the healthcare helpers
  through the cliff-plan solver, their context loads went polymorphic for every later run (planning ran first), and the US gate was
  +10 to +14% against the stage 1 tree (CPU profile: `taxFor` self time +55%); with one shape it is -4 to +4%. So: no second
  context shape on a path real contexts also take, and the context is passed as an argument, never held in a module-level binding
  (no "current context" set around a run). `tests/bench_runs_interleaved.js --warm-analysis` is the gate that catches a slip.
  **The registry:** every module-level mutable of an engine module is listed by kind in `tests/engine-purity.json` (`mutables`):
  `memo` (keyed on every input it reads, never cleared, the very double the uncached path gives: `taxFactorByYear` /
  `taxFactorInflation`, `stateRuleCache`, `PROVINCE_COMPILED`, `medicaidLimitCache`, `RAMQ_CAP`, ...), `scratch` (a buffer reused
  on every call because allocating measured slow; every field its reader uses is written earlier in the same call: `SOURCES_*`,
  `STREAM_OUT`, `STREAM_CTX`, `INH_OUT`, `BEN`, `PAY`, ...), `constant` (rule tables, `HIST`, mode objects), `counter` (the US sinks
  `magiStats` / `planStats`, written only through `ctx.stats`) and `cache`. `tests/engine_purity.js` fails on an unregistered
  module-level `let` or mutable `const` (object, array, `Map`, `Set`, typed array) in an engine module: a new one is registered with
  its kind in the same commit, and anything else is passed in the context.

## Per-year helpers

- **Per-year helpers** (section "Per-year helpers shared by simulate() and
  simulateHistoricalCore()", just above `simulate()`). The year loop is a
  sequence of named stages: `listAmountsForYear`, `retirementContributions`,
  `socialSecurityIncome`/`cppAndOasIncome` (US: each benefit times `ssPaidShare(ctx, year)`, the benefit-cut what-if of
  feedback B2, exactly 1 by default; every amount comes from the one formula of `social-security.js`, `paidBenefitYearly` /
  `survivorBenefitYearly`, which the cliff plan's estimates and the Sankey call too (SS PR 1; PR 2 adds a
  widowed single person's survivor benefit and SSA's survivor rules for a couple whose deceased's amount is at full retirement
  age; PR 5 a couple's spousal excess in `paidBenefitYearly`; [us-social-security.md](us-social-security.md)); a later per-year share, such as C4's
  means test, is passed in by the caller and multiplied into it), `pensionIncome`,
  `requiredDistributions`, `housingForYear`, `loanPaymentForYear`,
  `filingStatusFor`, `buildTaxProfile`, `conversionMagiCeiling` (US; it also takes the year's IRMAA holds, magi-iteration.md),
  `healthcareCost`, `payrollTax`, then balance mutations (`growBalances`,
  `withdrawRequiredDistributions`, `applyRothConversion`/`applyRrspMeltdown`,
  `sweepExcessCash`, `rotateIntoBondLadder`) and the withdrawal. Add a new
  per-year rule to the matching helper, not inline in an engine.

## Balances

- **Account balances live in one `bal` object** (`bal.taxable`,
  `bal.taxableBasis`, `bal.bondTaxable`, `bal.bondTaxableBasis`,
  `bal.bondTraditional`, `bal.bondRoth`, `bal.traditional`, `bal.roth`,
  `bal.cash`, `bal.home`, `bal.mortgage`, plus `bal.fhsa` in Canada), not loose
  `let`s. A Roth conversion (US `applyRothConversion`) or RRSP meltdown (Canada `applyRrspMeltdown`) takes stock traditional
  first, then `bal.bondTraditional`; the stock part lands in `bal.roth` and the bond part in `bal.bondRoth` (Batch 5 step 5b),
  so converted reserve money stays in the reserve: drawn last before home equity, at the bond return. The ledgers
  (`accountsConvert`, the Roth ledger) and the RMDs work on the pools and do not see the split. The MAGI-iteration snapshot is `{ ...bal }`, so a new balance field is
  rewound automatically; only scalars (depletedAge, homeDrawAge, firstWithdrawal) still need
  adding to `scalarSnapshot`; guardrail state lives in a `guardrails` object
  (`newGuardrails`, `guardrailSpendingMultiplier`, `recordGuardrailWithdrawal`).
- **The brokerage cost basis stays at cost after a fall (US V334 / Canada V186).** `bal.taxableBasis` and `bal.bondTaxableBasis` are what was
  paid, so either can stand above its balance; every change of a balance that is not a plain sale, move or deposit goes through
  `src/shared/core/withdrawals/taxable-basis.js`, never `Math.min(balance, basis)` (up to V333 / V185 that lowered the basis for good and taxed the
  recovery). `heldBasis` (growth): unchanged, 0 in an empty account. `basisOfSale` (`drawTaxable`): a sale at a loss has no gain and takes its full
  share of the basis. `basisAfterMissedGrowth` (withdrawal timing in an up year, `chargeTimingLoss`, the closed inherited account): under water the
  basis falls in proportion (the draw sold that many more shares); otherwise only what the balance cannot hold comes off, because a year's interest was
  credited in full on bonds sold halfway through it. Without that part every steady plan's bond bucket would build up a loss that never happened. A down
  year's timing never lowers a basis, a deposit's included, and `basisWithTimingCredit` gives a draw's share back under water (the money left before the
  whole fall, so fewer shares were sold; an account the draw emptied gets none). `basisAfterPartYear`: a first part year's income is the yearly one times
  the share and its return is compounded, which is no loss. An excess within rounding (1e-9 of the balance) is not a loss, which keeps a
  steady plan equal to the old engine to the bit. A steady return under the dividend yield is a real fall of the price, and there the results differ.
  Moves between the two buckets carry a pro rata share, a loss too: bonds moved back to stocks at a loss lower a later gain there. Otherwise a realized loss is not used against gains or income.
  In Canada's after-tax estate the stocks and bonds share one gain, so a loss in one lowers the other's. `tests/unit/shared/basis-after-fall.test.js`.
- **Withdrawal timing (2026-11-28; spec `docs/superpowers/specs/2026-11-28-withdrawal-timing-design.md`).** `growBalances`
  grows every balance for the whole year and the draws come out after it: every dollar leaves on December 31 (`withdrawalTiming:
  'end'`, fraction 0, the planner's convention before the setting). At `'mid'` (0.5, close to a monthly engine:
  `withdrawal-timing-monthly.test.js`; **the default since 2026-11-28**, follow-up A) or `'start'` (1), `applyWithdrawalTiming` (`balances.js`) runs once a year **after the MAGI iteration has converged** (inside the
  pass loop after every `continue`, so it reads the kept pass), just before the row: it is never income, tax or MAGI, never in the
  snapshot, and year 0's tax and draws are the same at every value. Each dollar drawn loses `f` of a year of its own bucket's
  return; `newWithdrawal` counts the bond buckets' draws (`bondTraditionalWithdrawn`, `bondTaxableWithdrawn`, `bondRothWithdrawn`,
  set at the draw sites that know the bucket, the US-only bond-taxable wrappers in shared `draws.js` included), so a bucket-strategy
  crash year's bond draw is priced at the bond return, not the stock return. **December money (follow-up C, 2026-11-29; plan
  `docs/superpowers/plans/2026-11-29-withdrawal-timing-rmd-spent.md`):** the RMD with the 72(t) payments in it and the scheduled
  inherited draw (`D = rmd + inhDraw`) land late in the year, but the part of them that paid for the year's spending is timed like
  any draw (spending happens through the year whether the RMD is taken monthly or in December after other money bridged it); only
  the part reinvested as surplus is not. Income pays spending first and a surplus is December money first (the same order as
  `surplusScale`): `spentShare = (D - min(D, max(0, flow))) / D`, on `flow` (the carry in it), not `flowOwn`. The RMD's spent part
  is priced by bucket (`withdrawRequiredDistributions` returns its stock part): the stock loss comes out of `bal.traditional` first
  and, when that is empty by timing time (the RMD, the reserve's rotation or refill, or a draw emptied it), out of taxable stock,
  then Roth stock; it comes out of a bond bucket only when no stock balance holds it (an earlier version always carried
  it into `bondTraditional`, which left the maintained reserve under its target at `'mid'`). The bond part is priced at the bond
  return on `bondTraditional` (a 72(t) amount above the pool after a crash is floored in `withdrawRequiredDistributions` but priced
  here in full; the bond floor bounds it). All of it falls on the pool's accounts pro rata (the RMD owner's slot is not singled out; under the December reading the bridging
  money came from another account at the same household total). The inherited part is charged per account on the inherited ledger
  (`inheritedTimingLoss`, `inherited.js`); a closed account (its deadline year, when the draw is its whole grown balance) cannot
  take its part, which comes out of `bal.taxable` (where the lump went), then of the other accounts (next item). **An account a draw
  emptied (V301, 2026-12-25)** has nothing left to lose its missed growth from. Each balance still stops at 0, because a negative one would
  earn a return, but what it could not hold is no longer dropped (that flattered every plan in the year an account ran out):
  `chargeTimingLoss` takes it from the accounts that paid this year, then from the others, in the order of the withdrawals (`LOSS_ORDER`:
  taxable, traditional, Roth, cash, then the three bond buckets), as if the account had been that much smaller when the draw was
  made. Like every timing loss it is not income or tax. What no account holds is left in `wd.timingUnplaced`, and `runProjection`
  goes on as the withdrawals do: the inherited accounts (`inheritedCharge`), then home equity, then the year's `shortfall`. That
  money was never there to draw, so `uncountDraws` first takes it back out of the row's draws; a dollar not drawn misses no growth either, so
  each stands for 1 + its rate of the loss. The year's tax stays as settled. At `'end'` nothing changes, to the bit. **Canada (V151)** has the same three
  values with the default `'end'`, so a saved plan does not move: `applyWithdrawalTimingCA` (`src/canada/core/projection/balances.js`), its own
  buckets and the FHSA. The RRIF minimum follows the December-money rule above, and `chargeTimingLoss` / `uncountDraws` are shared
  (`src/shared/core/withdrawals/timing-loss.js`). Its meltdown and the FHSA dollars that buy the home are not timed. Contributions paid out of a RRIF minimum keep their
  full credit, as in the US. `tests/unit/canada/withdrawal-timing.test.js`. Not timed: the reinvested part of `D`, the inherited last-resort draws (`inheritedGrossA/B`, `inheritedRothWithdrawn`:
  `inh.lastResort` is the decedent cap's running counter, not this year's draw per account; a follow-up), Roth conversions, the
  backdoor, the ladder build, trims and refills and the tax part of their sales, home equity. Deposits earn
  `f` of a year: the contributions per account slot through `accountsContribute` (less the backdoor's IRA dollars), the surplus to
  cash, bonds and taxable scaled down by the share the RMD and the scheduled inherited draw paid, and the fill's kept cash. **Deposit
  timing follows the row's months (Months PR 2, 2026-12-06):** money from month-dated pay comes in over its own months, so in a
  year with month-dated pay (a boundary year of a partner's main pay, `bA` / `bB`, or a month-dated stream with cash) the deposits
  earn their own fractions, passed as `applyWithdrawalTiming`'s trailing `fContribA`, `fContribB` (A's slots 0-1, B's 2-3) and
  `fSurplus` (`cashIn`, `bondsIn`, `taxableIn`); each defaults to `f`, and the draws, the spent RMD, `cashKept` and the inherited
  rate keep `f`. A window of months `lo..hi` of the period (the year from 1, the stub from the start month, `n = 13 - from`)
  earns `windowDepositFraction(lo, hi, from, f)` = `(f × (hi − lo + 1) + (12 − hi)) / n` (0 at `f = 0`; the whole period gives
  `f`). The main pay's runs of months with one active change are summed by `basePayTimed` (`income-changes.js`); the month-dated
  streams' cash and timed cash (`STREAM_OUT.monthCash`, `monthTimed`, `monthContribCash*`, `monthContribTimed*`, and
  `contribCash*` for every contributing row) are filled by `streamAmountsForYear` only when `STREAM_CTX.timingF > 0`.
  `fContribX` is `Σ cash × fraction / Σ cash` over that partner's earned pay (main pay and contributing streams); `fSurplus` over
  the year's cash income (main pay, streams, Social Security, pensions, the unemployment benefit, `lumpFlow`, `loanCash`, the
  investment income). Every other source is one whole-period window (`f`); an empty sum, or a partner with no month-dated pay,
  keeps `f`. A plan without row months passes `timingF` itself three times (no arithmetic): its doubles are unchanged. The
  bridge counter is rescaled with `bondTaxable` (its draw losses and deposit credits pro rata, a bridge-only draw's loss
  included: an approximation). A down year's return is negative,
  so a draw then avoids part of the loss (no clamp: a clamp would bias Monte Carlo); at `'start'` a saver's deposits earn a full
  year, so `'start'` is optimistic for someone still contributing. The draw-side loss falls on the pool's accounts pro rata (the
  same-allocation assumption); one-time cash and the inherited Roth payout get no credit though cash later drawn from them is
  timed. The readers of `bal` after the adjustment (`bridgeAtRetirement`, the investable sums, the row, the account log, next
  year's growth) all see the timed balances. The row carries `timingGrowth` (the change, credits less losses) only when the setting
  is on, so an `'end'` row is hash-identical to the code before the setting (checked when the default flipped: every snapshot
  scenario forced to `'end'` matched the old `us.json` 564/564). Since the flip the default is in the stored-plan fingerprint
  (`fingerprintJson` counts the key away from `'end'`): a plan applied before it reads "computed for different inputs" and
  fresh again at `'end'`; a save without the key loads at `'mid'`. Tests whose subject is not the timing pin `'end'` (the scan
  grid's `timing` option, the property households in `plan-households.js`, per-test pins with a reason). Canada (V160): a new plan starts at `'mid'`; a save without the key loads at `'end'` (`normalizeState`), and the snapshot grid pins `'end'`.

## Cash-flow fields on the row

Every row of every run (standard and historical, both countries) carries display-only fields that the Cash flow chart reads
through `cashFlowParts` (`src/shared/core/format/cash-flow-parts.js`): `cashWithdrawn`, `homeWithdrawn`, `cashTopUp`, `reinvested`,
`toBondReserve`, `contributions`, `oneTimeCash`, `taxableSaleForTax`, `shortfall`, US `inheritedRothPayout`, Canada `rothWithdrawn` (the TFSA
draw) and `meltdown`. They are numbers, 0 when nothing happened, and no engine path reads them. Where each is recorded:

- A surplus year routes through `routeSurplus` (`year-modes.js`, scratch `SURPLUS_OUT`): cash up to the reserve (`cashTopUp`), the
  bond reserve (`toBondReserve`) and the rest to taxable (`reinvested`). A deficit is drawn; what no account covers is `shortfall`.
- **`cashTopUp` is the whole credit to cash, not just the surplus top-up.** US: `oneTimeAmount + inhRothPayout + (flow >= 0 ? the
  surplus cash-reserve top-up : wd.cashKept + cfForcedCash)`; Canada: `oneTimeAmount + cfCashTopUp`. So it also holds the one-time
  cash and (US) the inherited Roth payout, which `oneTimeCash` / `inheritedRothPayout` carry on the in side, and `cashFlowParts`
  subtracts them back out of the top-up for `excessRmd`. In a US deficit year it holds the fill-to-the-line proceeds kept as cash
  and the forced refund's cash credit. A new flow that credits cash adds to the in side once, not again in `cashTopUp`.
- New `wd` scalars: both countries `cashWithdrawn` and `saleForTax`; the US also `cashKept` (the fill-to-the-line draw's after-tax
  proceeds kept as cash); Canada also `rothWithdrawn` and `homeDrawn` (the US `wd` already had them). The bond ladder's rotation reports
  its sale's tax through the scratch `LADDER_OUT.saleTax` (`bond-ladder.js`) and the withdrawal-year refill through `wd.saleForTax`
  (the tax paid out of the sale). Both scratches are registered in `tests/engine-purity.json`.
- A loan's borrowed cash (PR 6, `loanCash`) is in the flow and counted in the `income` part.
- The one-time cash and the inherited Roth payout are credited to cash outside the flow; the forced pass's refund is credited to
  cash (`cashTopUp`); the 162(l) carry is read from `seSettlementIn`. Internal moves (cash sweeps, bond trims, refills inside an
  account) are on neither side. Row fields are built inside the MAGI pass body, so each pass sets them afresh.
- **The balance check:** in every row the parts' in side equals the out side within $1. `tests/unit/us/cash-flow-balance.test.js`
  and `tests/unit/canada/cash-flow-balance.test.js` run many scenarios (each asserts its feature is non-zero somewhere, so none
  passes vacuously); their header comments list each flow, its line and its side. A new flow that moves cash without a field
  here breaks the check. `tests/se_health.js` drops these keys before its pinned hashes.
- **The Sankey redesign's fields (task 1, display only, no engine path reads them):** US `contribTraditional` and `contribRoth`
  (`traditionalContrib`, `rothContrib`; their sum is `contributions`), `employerContrib` (the employer contribution `retirementContributions` returns: the W-2 matches plus the W-2 profit sharing,
  which the year adds to the traditional balance outside the flow) and `payrollPremiums` (`healthPremiumA + healthPremiumB` plus the
  W-2 streams' `streams.premiumA + streams.premiumB`, which reduce the wages). Canada `contribRrsp`, `contribTfsa`, `contribFhsa`
  (sum is `contributions`), `employerContrib` (the match, `matchA + matchB`) and `payrollPremiums` (`healthPremiumA + healthPremiumB`). 0 when
  nothing happened; `tests/unit/{us,canada}/row-sankey-fields.test.js` covers them and `tests/se_health.js` drops them before its hashes.
  **Base pay (PR 5; both planners since Canada V151):** a partner's base pay at an age is read through `basePayAt` (the year's month-weighted pay; `basePayWhole` is the yearly pick) / `activeIncomeChange` (`src/shared/core/income/income-changes.js`: the income change active at that age, else `incomeA` / `incomeB`), never `inputs.incomeA` / `incomeB` directly; see [lists.md](lists.md), "Income changes".

## Plan start month (Months PR 1, US V223 / Canada V105)

A plan may start partway through the calendar year: `planStartMonth` m (2..12; set-only, see [inputs-and-ui.md](inputs-and-ui.md),
"Set-only keys") makes year 0 a **stub year** covering `share = (13 - m) / 12` of a year. The helpers are in
`src/shared/core/income/year-share.js`: `planStartMonthOf(inputs)` (the month only when `Number.isInteger(m) && 2 <= m <= 12`, else
0: helpers test validity, not presence), `planYearShare(inputs, year)` (1 except in year 0), `stubReturn(r, share)` (the compounded
fraction `(1 + r)^share - 1`) and `uiWeeksAfterStart(weeks, m)`. With no month every figure is what it was (golden, snapshots, Monte
Carlo seeds and fingerprints: the keys are left out of `monteCarloSeed` by name). Both year loops compute `share` and
`stub = share !== 1` at the loop head; every year-0 branch is behind `stub`, one number per year, no allocation.

- **Cash vs. the return.** The cash side (the flow, the row's flows) is the stub: pay and its premiums, streams and their premiums,
  spending, extra expenses, an asset's carrying cost, housing (rent, maintenance, property costs; the mortgage and loans pay from the
  start month), healthcare and long-term care, Social Security / CPP / OAS / pensions (`ssCash`, `pensionCash`; Canada `cppCashX`,
  `oasCashX`), the investment income (the stub return; the yield's outputs times `share`) and the contributions
  (`retirementContributions` is called with the **full-year** pay, the compensation, and its money outputs are multiplied by
  `share`; the limits and coverage flags are untouched). The **tax return keeps the full year** where the year's real return has it:
  the `ss` / `pensionA` / `pensionB` locals (they feed the MAGI and the profile) for a benefit or pension paid before the start, property tax, rent and mortgage interest (`fullInterest0`), and
  the income before the start (below). One-time items stay whole: lumps, lump expenses, asset buys and sales, a loan borrowed in
  year 0, a year-0 home purchase's down payment, and the RMD / RRIF minimum. Year 0's ages, calendar year, price level, brackets and
  limits are unchanged.
- **Full-year values kept for sizing.** `projectedExpense` (the FI number, `retirementExpense`, the ladder target) reads year 0 as a
  whole year: the schedules expose `fullYear0` (the loan, revolving, mortgage and deferred-mortgage schedules: year 0's payment of
  a whole year from a 12-month replay) and the mortgages `fullInterest0`; `housingForYear` takes a `fullYear` switch (US 7th
  argument, Canada 7th: `fhsa` is the 6th) and `loanPaymentForYear({ stub })` returns `loanPaymentFull`. The reserve sizing
  (`bondTarget`, `reserveSpend`, so `bridgeNeed` and the refill's `maxMove`, and the bucket `refillCap`) reads `expensesFull`, the
  whole-year recurring expenses kept in locals, never the prorated ones divided back.
- **Income before the start** (`preStartIncomeX`, kind `preStartKindX` wages or `'other'`; plus what the plan already knows was paid
  before the start): it counts on year 0's return, not in its cash (it is already in the balances). One rule for benefits and
  pensions: **a benefit or pension counts as paid before the start only when it began before this year** (US Social Security: the
  collecting box, `ssCollectedBefore` in `social-security.js`: `ssCollectingX`, and `ssSurvivorCollecting` for a widowed person;
  CPP / OAS and pensions, both countries: a start age **strictly below** the partner's current age, `pensionColX` / `cppColX` /
  `oasColX`). One that starts in year 0 (not collecting, or a start age equal to the current age) starts at the plan start: the
  return and the MAGI carry only the stub, as the cash does, and `preStartTaxPaid` gets no part of it. The other known before-start
  income: a US side-income row active in year 0 (its start age at or below the current age; the return carries its whole-year
  amount through `STREAM_OUT.pre*`, a self row with whole-year SE tax) and Canada's streams (no kind, no owner: one total,
  whole-year on the return). Payroll tax counts the earlier wages on both sides (FICA, the wage base, the Additional Medicare threshold, the SE
  wage-base offset; Canada CPP / EI through `payrollItems`).
- **`preStartTaxPaid`** (`src/<country>/core/income/pre-start.js`): the tax already withheld on the before-start money, priced as an
  "alone" return through `buildTaxProfile` and `taxFor` / `incomeTaxCA` with only the withheld money (floored at 0), plus the payroll
  tax on withheld wages. Withheld: the entered amount unless `preStartWithheldX === false`, `(1 - share)` of a pension paid before
  the start unless `pensionWithheldX === false`, of Social Security when `ssWithheldX === true`, of CPP / OAS when `cppOasWithheldX === true`, of a
  US wage stream (self and other streams, and Canada's streams, are not). The flow adds it back (US `flow += preTax` before
  `flowOwn`; Canada `flowOwn = flowOwn0 - benLost + preTax`): it was paid from money already in the balances. A dead partner's entry,
  and B's in a single-person plan, is dropped.
- **Canada's income-tested benefits are paid monthly:** a stub year's cash keeps `share` of the year's final benefits
  (`row.benefits = share × benefitsNow`; the draw is sized on the pre-withdrawal `benLost` and the excess returns to cash). The
  return's tax is unchanged; `row.benefitGis` and the other parts stay whole-year figures. See [canada-benefits.md](canada-benefits.md).
- **Unemployment weeks:** in a stub year 0, an Unemployed row without row months starting at the current age (January) pays
  `uiWeeksAfterStart(Math.min(52, weeks), m)` weeks; a row with months follows the Row months bullet below.
- **The records skip the stub.** A stub year 0 records no guardrail baseline (`recordOwnNeed` gets `lumpYear || stub`; the direct
  `recordGuardrailWithdrawal` calls are behind `!stub`), and `firstWithdrawal` compares against `firstYear` (1 when the plan is retired
  in year 0 and year 0 is a stub, else the first year the loop counts as not working: a retirement at 5.5 works year 5 and
  first draws in year 6; it counts the ages up as the loop does, since `Math.ceil(retirementYear)` is a year late when a fractional
  current age makes the subtraction land just above a whole number, 32.2 - 20.2), a loop invariant. A reader showing a yearly amount from "the retirement
  row" uses the next row when that row has `share`; balances still come from the chosen row.
- **The row.** `row.share` is set only in a stub year and `row.preStartTaxPaid` only when > 0 (the `row.unemploymentBenefit`
  convention): readers use `row.share ?? 1` and `row.preStartTaxPaid ?? 0`. `row.ss` / `row.pension` (and Canada `row.benefits`) are
  the cash; `row.tax` is the return's whole tax. The displays: `cashFlowParts`' tax part is `row.tax - preStartTaxPaid`;
  `sankeyColumns` (both countries) multiplies every recurring item it rebuilds from the inputs by `row.share ?? 1` (pay, streams, Social
  Security / CPP / OAS / pensions, extra expenses, carrying costs; Canada's benefit split from the row's whole-year figures), nets
  the tax the same way, and in a Canada stub year shows the year's whole OAS recovery with the taxes (it can exceed the stub's OAS);
  `yearLabel` (`src/shared/core/format/stub-label.js`) labels the stub year `2026 (Nov–Dec)` in the cash-flow tooltip and the Sankey
  readout, and the CSV adds a Months column when a row has `share`. Tests: `tests/unit/{us,canada}/plan-start-display.test.js` (a
  stub row's parts balance), `tests/unit/shared/stub-label.test.js`.
- Tests: `tests/unit/shared/year-share.test.js`, `tests/unit/us/plan-start-stub.test.js`, `tests/unit/us/pre-start-income.test.js`,
  `tests/unit/canada/plan-start.test.js`, `tests/unit/{us,canada}/plan-start-records.test.js`. Known gaps (deferred): a dead
  partner's entered `'other'` amount in a year-0 death is dropped, not moved to the survivor; Canada's FHSA lifetime cap is applied
  before the share; the medical expense and 162(l) deductions stay on the stub premiums (coverage before the start is not modeled).
- **Row months (Months PR 2, US V224 / Canada V106).** A stream and a US income change may carry `startMonth` (2..12) and `endMonth`
  (1..11), absent for the whole year ([lists.md](lists.md), "Row months"). They compose with the plan start month: a month-dated
  stream's cash in a stub year 0 is `full * rowMonthShare(row, age, m)`, its return carries `full * rowMonthShare(row, age, 1)`, and a
  wage row's months before the start are withheld (`full * rowMonthsBefore(row, age, m)`). `STREAM_OUT` gains `preWholeWagesA/B` and
  `preWholePremiumA/B` (rows without months: their whole-year amounts) and `heldWagesA/B` and `heldPremiumA/B` (rows with months: the
  withheld part); `preStartTaxPaid` takes `preWhole * rest + held`, so a plan without row months keeps PR 1's doubles. Contributions in a
  stub year are priced on the whole year's pay and multiplied by `share`; month-dated pay is annualized first (`basePayMonths(...) /
  share`, a stream's `full * rowMonthShare / share`). A US deposit earns from where its months sit under the timing setting
  (`windowDepositFraction`, the `fContribA/B` and `fSurplus` fractions in `applyWithdrawalTiming`); each is `f` itself when no month-dated
  source has cash. An Unemployed change pays from its start month (with months: at most 52/12 weeks a month through its end month); weeks past December spill into the next year
  (`unemploymentBenefitAt`), less the weeks before the plan start in a stub year.
- **Loan start months and the purchase month (Months PR 3, US V225 / Canada V107).** A later loan's `startMonth` and the payoff
  months are in [lists.md](lists.md), "Loan schedules". **The purchase month:** a top-level `buyMonth` (2..12, a set-only key in
  `PLAN_START_KEYS` kept whatever the tenure, [inputs-and-ui.md](inputs-and-ui.md)) moves the rent-then-buy purchase inside its
  year. `buyMonthOf(inputs, buyYear)` gives the cash month `b` (0 without a valid month: today's path; raised to the plan start
  month for a purchase in year 0 of a stub) and `buyMonthRaw` the raw month `b0`; `futureHomePurchase` returns both
  (`buyMonth`, `buyMonthRaw`), its mortgage paying from month `b` with `fullYear0` / `fullInterest0` counted from `b0`
  (`buildDeferredMortgage`'s `fullOff`). Both `housingForYear`s split the purchase year only when `futureBuy.buyMonth !== 0`:
  the cash is `rent × (b − from) / 12 + payments[year] + (upkeep and property costs) × (13 − b) / 12 + purchase cash` (`from`: the
  plan start month in year 0 of a stub, else 1; Canada nets the FHSA as before); the return takes rent `× (b0 − 1) / 12`, property
  tax `× (13 − b0) / 12` and (US) the year's mortgage interest; `fullYear` (projectedExpense, the reserve sizing) the same by `b0`.
  **The asset months (US, V252):** an other asset's `buyMonth` / `sellMonth` use the same plan-start clamp (`assetBuyMonth` / `assetSellMonth`,
  `assetCarry`'s `from`): the carry runs from the buy month to the sell month, and the linked loan starts at the buy month and pays only the months before
  the sell month in the sale year ([lists.md](lists.md), "Other assets", "Months").
  Every other year, and every plan without a buy month, runs today's code. `mortgageResultAges` (both engines' results) adds
  `payoffYearIdx` / `payoffCalMonth` (the reading schedule's last payment, null with no payment or still owed), `buyCalMonth`
  (the purchase mortgage's first payment month) and `buyYearIdx` (the purchase's year index, so render never re-derives it), which `#payoffHint` / `#buyPayoffHint` read ("Paid off Oct 2049 (age 57)",
  "Mortgage starts Jul 2031 (age 40); paid off Jun 2061 (age 70)", "Purchased for cash in Jul 2031 (age 40)"; with no
  payment, the old `payoffAge` is today's age (own: "No mortgage balance") or the buy age: "Purchased in Jul 2031 (age 40), no mortgage balance" for a 100% down payment). **Kept yearly (approximations):**
  the purchase is priced at the start of the buy year whatever the month (`homeValueAtPurchase`: an October purchase pays
  January's price, so the down payment, closing costs and mortgage are slightly low; the year-end home value is right either
  way; owner's call 2026-12-06); Canada's FHSA contributions stop at the buy year whatever the month; a later loan's borrowed
  cash arrives whole in its start year and the whole of it keeps the year's withdrawal-timing fraction `f` (`fSurplus` treats
  `loanCash` so). Tests: `tests/unit/shared/loan-months.test.js`, `tests/unit/{us,canada}/loan-months-run.test.js`.

## Withdrawals

- **Withdrawals** build a `wd` object (`newWithdrawal`) and run a strategy:
  `withdrawStandard` (simulate: explicit/optimizer mix, the order intent, smooth, or
  taxable-then-traditional, then the Roth/cash/bond/home fallback) or
  `withdrawBucket` (simulateHistorical: cash and bonds first in a down year, then
  stocks; in an up year stocks first, then refill the bond reserve). Both are
  built from `takeTaxable`/`takeTraditional`/`takeRoth`/`takeCash`/
  `takeHomeEquity`, which return net cash and leave `wd.need` to the caller
  (the strategies differ on clamping a tiny overshoot to zero).
  **`homeDrawAge` (US, Batch 5 step 3a, spec A4).** Each US call site of `takeHomeEquity` (`withdrawStandard`,
  `BUCKET_STEP.home`) adds its return to `wd.homeDrawn` (a `newWithdrawal` field, 0 per pass); the year loop records the
  first age whose kept pass has `wd.homeDrawn > 1` (the depletion threshold, so float leftovers never count) in the
  `homeDrawAge` scalar, which is in `scalarSnapshot` with `depletedAge` and rewinds with the passes. The run returns it
  non-enumerable (`sim.homeDrawAge`, a number or `null`, as `cliffIntents` is), so no row and no snapshot field changes.
  **The order phase (US, Batch 5 step 4c).** The phased year (`choose` / `apply`) runs as: the natural year; the order phase
  (`choose` with `plan.levers.order`, `apply` with an order intent at the age; only in a year whose natural pass is orderable and
  converted nothing); the cliff trials. Its per-year state (`yearOrder`, `orderRun`, `orderNat`) lives with
  `yearPlan` / `naturalRec`, outside the MAGI restore; each pass sets `wd.taxAwareOrder = yearOrder` right after `newWithdrawal`,
  and `drawMixedStockAccounts` runs traditional-first when it is `'traditional'` and the pass is orderable. A row whose kept pass
  ran traditional-first carries `drawOrder: 'traditional'` (set after the row literal, like `cliffChoice`); `choose` returns the
  kept orders as the non-enumerable `orderIntents`. With the lever off nothing allocates on the per-year path. Details:
  [cliff-plan.md](cliff-plan.md), "The order phase".
  **The split stage (US, Batch 5 step 4d).** After the order phase and before the trials, the phased year may run split phases
  (`choose` with `plan.levers.split`, `apply` with `plan.splits[age]`): fresh converged iterations with `yearSplit` 0 (A's
  traditional accounts first) or 1 (B's), in a two-return year whose starting record converted nothing, drew discretionary
  traditional money and found both partners holding penalty-free traditional money (`wd.splittable`, set right after
  `wd.penaltyAware` only when a split can be read, through the module-level `freeOf(wd, p)`). In a split pass `wd.splitFirst =
  yearSplit` makes every penalty-free `takeTraditional` / `fillTraditional` draw take that partner's accounts first, and
  `profile.ownerShareA` becomes the **realized share** of the year's traditional income (A's attributed dollars over
  `traditionalGross`, D1: the dollars added before the first split draw at the pro-rata share). Because the pass prices each
  return's premium and conversion ceiling before it draws, a split pass starts at its estimate `estShareA` (the fifth MAGI-iteration
  estimate: [magi-iteration.md](magi-iteration.md)) and is set back to the year's start-of-year share (`ownerShareA0`) at the
  withdrawal's start; the per-year state (`yearSplit`, `estShareA`, `splitRun`, `splitNat`, `splitRecA`) lives with `yearOrder`
  outside the MAGI restore, and every record carries `split`, `estShareA` and `shareA` (the realized share at the phase end). A
  split pass never converts (the `convertsThisYear` guard). A row whose kept pass drew one partner first carries `drawSplit: 'A' |
  'B'`; `choose` returns the kept splits as the non-enumerable `splitIntents`. The estate's end-tax profile (`result.estate.profile`)
  carries `ownerShareA0` of the last year, not a split year's realized share, so a last-year split does not tax the whole
  traditional estate on one partner's return (outside a split year the two are the same double). With the lever off the per-year
  path adds only compares. Details: [cliff-plan.md](cliff-plan.md), "The split stage".
  **The card-only conversion fields (US, Batch 5 follow-ups S4 Task 10).** Two row fields, set after the row literal like
  `cliffChoice` and read by no engine path (only the Roth bracket card, `src/us/ui/results/roth-optimizer.js`):
  `convHeldBy` names the limit that held a conversion-window year's conversion below the bracket fill F (absent when nothing
  did; not in a split year or an amount-map age): `'stayUnder'` (a phased stay-under year, F at least $1), `'sized'` (a sized year
  that carried its target), `'plan'` (a phased fill year whose natural cap lowered the conversion), `'aca'` / `'irmaa'` (the
  conversion within $1 of its ceiling room below the balance; the kind is `CEIL_OUT.kind`, [magi-iteration.md](magi-iteration.md)),
  `'balance'` (the conversion is the whole convertible balance, F reaching it), first match wins; the first four need F at least
  the conversion + $1. `convOverAca: true` marks a year converting at least $1 whose kept pass's pre-conversion MAGI is over an ACA
  400% line the ceiling call computed (household, or a return with a share of the conversion). Both are decided **inside the
  conversion block** from per-pass `let`s (`heldKind`, `overAca`, `natCapped`, beside `convertibleTr`; the convertible balance is one
  per-pass `const` there), because the fill's inputs (`profile.seHealthA/B`) are rewritten after it; every kept path re-runs the pass
  body, so no snapshot entry is needed. The test is one fill call per gated pass at most (`solveRothConversionTop` capped at
  `min(convertible, conversion + 1)` returning its cap), only in a gated pass (a sized or natural-capped year, a stay-under year, or a
  conversion at its ceiling room); a plain year below its cap makes none. `hookStats.heldFills` (test-only) counts the calls. The
  trace record carries the kept pass's `preConvMagi`, `magiSafeRoom`, `estSeA` and `estSeB`. Tests: `tests/unit/us/conv-held-by.test.js`.
  A third card-only field (the schedule-why plan, revision 2, V155), `convZeroBy`, says why a window year that nothing held converts
  under $1 (absent otherwise; never with `convHeldBy`): `'full'`, the bracket fill F is under the conversion + $1, the exact
  complement of the held test, so no room is left in the bracket (F < $2; set in the plain / fill path when something is
  convertible, the year is not a sized year that carried its target (a `convFell` year can be 'full') and the bracket is not a
  pinned 0%; and in the stay-under branch when its own fill call capped at $1 returns less than 1); `'locked'`, nothing
  convertible while the 72(t) lock holds the rest (`seppLocked` at least $1, and `traditionalBeforeRmd - rmd` at least $1); `'empty'`, nothing
  convertible otherwise (the balance gone). None is set at an amount-map age (test-only: the map's amount says nothing about the
  room). It is decided with no new fill call, from the per-pass `let zeroKind` beside `heldKind` (not named `convNone`: that is
  S2's function-scope map, which a local in the pass body would shadow), and needs no snapshot entry for the same reason.
  Tests: `tests/unit/us/conv-zero-by.test.js` (the boundary F in [1, conversion + 1) has no household and is explained there, a
  controller ruling: every 'full' row found converts $0 with F under $1).
  **A mix's shortfall falls through (US, Batch 5 step 2b).** A mix mode (`drawMixedStockAccounts`) draws each bucket's fixed
  share; a share its bucket cannot cover used to be dropped, so a one-bucket mix (`roth`, `taxable`) skipped the other stock
  accounts and the need fell through Roth, cash, bonds, inherited money to `takeHomeEquity` (the loophole the end-value search
  exploited). Now, when it returned true and need is left, `mixFallthrough` (`strategies.js`; both `withdrawStandard` and
  `BUCKET_STEP.stocks`) draws taxable, then penalty-free traditional (same draws as the no-mix default) before Roth, cash,
  bonds, inherited money and home equity. A plan with no mix mode runs its two default lines unchanged (byte-identical). Under the cliff plan's MAGI cap
  (`wd.magiCap` set and not off) the fallthrough's taxable sale is `takeTaxableCapped(wd, 'taxable', need, magiCapLeft(wd))`
  (US-only, `withdrawals/draws.js`): it sells at most `room / gainRatio` gross (the whole pool when the ratio is 0, never
  `0 / 0`); the gain can exceed the room by an ulp. It does not add to `cappableTraditional`. `releaseMagiCap` first draws the
  taxable the cap held back (`if (wd.need > 0 && wd.bal.taxable > 0)`), then traditional as before. Since Batch 5 step 4b every
  stock-account taxable sale (the no-mix default included) goes through `takeStockTaxable`, which applies this cap and counts the
  gain in `cappableGain` ([cliff-plan.md](cliff-plan.md)), so the step-2b asymmetry (the no-mix default sold taxable uncapped) is
  gone. Canada is unchanged (its only mix mode is balance-proportional smooth withdrawals).
  `solveTraditionalForNet` and `solveTraditionalForNetFromNeed` search different brackets; under the old bisection they gave
  slightly different (~1e-7) answers, and since the draw solvers (above) both end within $0.001 of the target's net on a
  continuous curve (a cliff can still give them different crossings). Both are kept so no caller changes; folding them into one
  is a later cleanup.
  `solveRothConversionTop(ctx, profile, cap, yearIndex, bracketPct, drawBelow, gainsBelow)` is the bracket fill (Batch 5 step 5b piece 3
  renamed it from `solveRothConversionTo` and exported it; `drawBelow`, the pass's estimated discretionary traditional draw
  `estTrad`, is added to the fill's other income only when non-zero, so a year with `estTrad === 0` gives the same doubles as a
  fill with no draw; since V232 it also counts `profile.invOrd` as ordinary income and `gainsBelow` (the pass's `estGain`), `invQual`
  and a lump year's gains in the provisional income that sets taxable Social Security, each only when non-zero:
  [cliff-plan.md](cliff-plan.md)). Since Batch 5 follow-ups S1 (spec 4.1) the plain fill no longer passes 0:
  `solveRothConversion(ctx, profile, maxAvailable, yearIndex, ageKey, drawBelow, gainsBelow)` takes the draw (and, since V232, the gain) and both of
  its year-loop call sites (the plain branch and the sized path's `-1` fallback) pass `estTrad`, as the sized `bracketTop` already
  did, so a bracket fills ordinary income, the year's own draw included ([cliff-plan.md](cliff-plan.md),
  [magi-iteration.md](magi-iteration.md) for the iteration it needs). `solveRothConversion`
  resolves the bracket (override map, then the cliff plan's `ctx.plan.bracket` when the plan carries one and
  `ctx.plan.bracketFrom === inputs.rothConvBracket`, so a variant that changes the setting never gets a plan made for another;
  then the setting; Batch 5 step 3a, spec A4) and calls it; `apply` and `choose` read the plan's bracket alike. The US year loop builds the
  healthcare-cost block (`hcArgs`, `costAt`) and the `irmaaAt` / `lambdaOf` closures before the conversion (3C B5,
  for Batch 5's conversion pricing; `healthcareCost` itself still runs after the conversion is known).
- **The 162(l) carry (US, Batch 5 step 1; spec 6.5).** A year whose kept phase settles a held 162(l) deduction
  (`magi-iteration.md`, "Third estimate") leaves its settlement (a refund > 0, a balance due < 0) in the loop-level `seCarry`,
  written once at the year end (`seCarry = seSettle`) and read and cleared at the start of the next year (`seCarryIn`, fixed for
  every pass and phase, so no snapshot entry). The next year appends it to its cash flow after both strategies' sums
  (`if (seCarryIn !== 0) flow += seCarryIn`): the cash mechanics (the branch, `wd.need`, the forced pass's gate, the plan's gate
  and reach, the statistic) read the flow with it; it is cash, never income or MAGI. The records read the flow before it,
  `flowOwn` (its own double, never derived by subtracting): `recordOwnNeed` decides and sizes the guardrail record and
  `firstWithdrawal` from `flowOwn` whichever cash branch runs (a carry can tip a year across zero), the forced pass re-records
  when `flowOwn < 0` (`-flowOwn - refund`) and, when a balance due tipped the year (`flowOwn >= 0 > flow`), only where the
  inherited path recorded (E1e: `max(0, -flowOwn - refund - lumpExpense + inhNeedAdj)`), and `lambdaOf`'s need uses `flowOwn`. The row of the receiving year carries
  `seSettlementIn`. The last year's carry has no next year: it is added to the estate's `cash` (`result.estate`, not
  enumerable), not to the rows. With no carry `flowOwn` is `flow`, so every unsettled run is byte-identical. A loan that starts this
  year (PR 6) adds its borrowed cash to the flow right after the carry (`if (loanCash > 0) flow += loanCash`), read by the same
  cash mechanics and left out of the records in the same way ([lists.md](lists.md), "A start age"); Canada splits its flow the same
  way (`flowOwn`, then `flow`).

**Other assets (PR 7, US).** `newAssetRun(inputs)` makes the run's asset object (null with no `otherAssets` rows: every old plan runs its old
statements only). At the year top, right after the loan re-pricing and before the MAGI passes, `assetYearTop` values each row once for the
year, sets a bought row's basis in its buy year, resets the dead partner's share of a held row's basis in the death year and reads each named
loan's payoff (`loans[i].payoff` in the loan's `endYear`, 0 after the death year; with a sell month it is the balance after the pre-sale months' payments, V252). It writes only there, once a year, before the passes, so it
needs no snapshot entry and is not module-level (nothing to register in `tests/engine-purity.json`). **Side channel:** `listAmountsForYear`
keeps its six-key return; the year's asset totals (`yearBuy`, `yearCarry`, `yearSale`, `yearGain`, `yearPayoff`, `yearRest`, `yearSales`) are
written onto the run's asset object by `assetAmountsForYear` (a fourth key on every return cost about 3.5% on the bench). So `listAmountsForYear`
must stay the one call per year: a second caller would overwrite the totals. A sale joins `LUMP_OUT` before `oneTimeAmount` is read; the
purchase and a payoff's rest go into `lumpExpense` and the carrying cost into `extraExpense`, only with assets ([lists.md](lists.md),
"Other assets"). The rows, `total` and `estate.otherAssets` take the held values.

## Death clamp

**Death clamp (both planners).** At the top of each `runProjection`, after `deathYear`, the deceased partner's `retireAgeA/B`
becomes `min(retirement age, survivorDeathAge)`: wages, contributions, health premiums, `retirementYear`, `makeProjectedExpense`,
ACA eligibility and the account statuses all key off the clamped value. Test: `tests/survivor_salary.js`.

**Other loans at a death.** `loanPaymentForYear` pays every other loan off in the death year and nothing after, so each row's
`loanBalance` is 0 from the death year on (`isSurvivorPeriod`), in both planners; the mortgage runs on. See "Loan schedules" in
[lists.md](lists.md); test: `tests/unit/shared/survivor-loan-balance.test.js`.

## Objectives

The objective registry (B5 step 2) prices a finished standard run two ways. `src/shared/core/analysis/objectives.js` holds the
country-free ranking: `objectiveBetter(a, b)` (a later depletion age, null = never, wins whatever the score; else `a`
wins when `a.score > b.score + 1`; otherwise false and the caller breaks the tie; the cliff plan's Rule A no longer goes through
it: since B5 step 4b, decision 9, `planCandidateBetter` also never keeps an earlier first home draw, see [cliff-plan.md](cliff-plan.md)) and `pickBest(cands, preferred)` (latest
depletion, then the scores within $1 of the best, then the caller's tie-break). `src/us/core/optimizer/objectives.js` holds the
US pricing: `US_OBJECTIVES = { endValue, lifetimeCost }` (`endValue`, the default: `afterTaxEndValueUS`, nominal, max;
`lifetimeCost`: the real, undiscounted sum of `rowCost(r) / (1 + inflation)^r.year`, min; `score` is higher-is-better),
`objectiveById` (throws on an unknown or missing id), `objectiveBreakdown(ctx, sim)` (`lifetimeCost`, `lifetimeTax`,
`healthcare`, `rmds`, `endTax`, `endValue`, `depletedAge`, all in today's dollars) and `gainInTodaysDollars`. Rows are read
through the step 1 helpers `rowCost` / `rowTax` (`projection/row-cost.js`); `endTaxUS` is split out of `afterTaxEndValueUS` in
`cliff-plan/solver.js`. The registry scores standard runs only: a historical row's real value divides by its `cumFactor`, not
the inflation input. (The old `optimizeMultiLever` / `optimizeRothLadderPerYear` searches, with their guardrail picks
(`pickGuardedRun`), were deleted in Batch 5 step 5; Optimize, `optimizePlan`, takes the objective id and ranks with `rankBetter`.)
`rothScheduleCost` is retired. `applyGateOpen(gain)` (`gain > 1`) is the plan card's Apply gate. `notWorseThan(selectedDepletedAge,
depletedAge)` is the one guardrail against the current plan (no depletion when it has none, no earlier depletion when it has
one) that the flat-bracket card reads. The flat-bracket card
(`computeRothOptimizer`, `src/us/ui/results/roth-optimizer.js`) prices each bracket's run with that run's own `variantContext`
(`endValue.score`, plus `afterTaxEnd` in display dollars for its column) and picks with `pickFlatBracket(results,
selectedDepletedAge, currentBracket)` (`core/optimizer/roth-schedule.js`): the brackets that pass the guardrail (all when none
does), then `pickBest`, the tie going to the current bracket, else the lowest converting bracket; the "No conversions" row
(`bracket: null`, conversions off with its own plan, [cliff-plan.md](cliff-plan.md)) when it is the one tied row, or when the
tied bracket the tie-break picks converts nothing (the row's `converts`). The shared `renderRothOptimizer` writes its
four-cell rows first; the US `annotateRothOptimizer` (fed by `lastRothOptimizer`, called right after it from `render()`, as
Canada's is) rewrites the summary and the five-cell rows.

## Home moves

`src/shared/core/income/home-moves.js`, run by both planners. `activeHomeMoves(inputs)` is the finished rows that happen: from today's age to the plan's end, after a Rent → Buy
purchase, the first of a year, none while renting. With none, `planHomes` and `newHomeRun` return `null` and every old statement runs untouched.

- **Two copies of the homes.** `planHomes(ctx)` is priced at the plan's own inflation and never written (`projectedExpense`, the reserve, the nest egg, the notes). The run's
  (`newHomeRun`) replaces an entry in its move year, at the path's prices.
- **`homeYearTop`** runs once a year before the MAGI passes, so it needs no snapshot entry. It sells and buys in one step and writes `bal.home`, `bal.mortgage` and, when money is left,
  `bal.taxable` and its basis. A shortfall is `run.expense`, a one-time expense. Taking the sale as cash and the purchase as an expense would sell stocks for a down payment the sale had covered.
- **`run.value`** is the home's value without any last-resort draw, so what was drawn (`value - bal.home`) is paid back once, from the sale.
- **The gain** is only in `lumpGainA/B` (with `lumpYear`), never in `flowTotal`: the money is already in the brokerage account. `homeSaleTax` (`src/us/core/tax/home-sale.js`) works out the
  exclusion (a survivor's $500,000 needs the test passed before the death) and, for a home outside the year's state (its own is the one lived in the year after the purchase), that state's own tax; the profile carries `homeGainSkipA/B` and `homeStateTaxA/B`.
- **`wd.homeHold`:** the home just bought can't pay for its own purchase. `takeHomeEquity` holds that much back, so the year is short.
- **Canada** never taxes the gain (no `homePaid`; `move.gain` can be above 0 for a home bought in the plan, and nothing there reads it), so nothing reaches the return or the benefits. `housingForYear` takes the homes as its ninth argument (as `makeProjectedExpense` passes them) and returns the new home's
  rent or property tax for the credits; `homeValue` and `fhsaToRoth` are null, so the home buyers' amount and the FHSA stay with Rent → Buy. `homeAssessed` (Manitoba) is `run.value` only from the first move on: in a Rent → Buy purchase year `run.value` is still 0.
  The new home's costs grow at the plan's own rates on a historical path, as Canada's do for today's home. The draw plan's fingerprint has the active moves only. Not taxed: a home sold within 365 days of buying it (`homeMoveWarning` names it).
- Not modeled: a move in a given month, mortgage insurance, the partial exclusion, keeping the old home (Other assets has second homes).

Tests: `tests/unit/us/home-moves.test.js`, `tests/unit/canada/home-moves.test.js`, `test_home_moves.js`.
