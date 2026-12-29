# The per-year solver and the cliff plan (US)

Read before touching `magiThresholds`, `lambdaEstimate`, the `wd` cap primitives, the run modes (`off` / `choose` / `apply`), planning (`computeCliffPlan`, `planForState`, `refreshCliffPlan`) or their test hooks.

Related: [magi-iteration.md](magi-iteration.md), [engine.md](engine.md), [us-health.md](us-health.md), [module-system.md](module-system.md).

## Per-year solver and the cliff plan

- **Per-year solver and the cliff plan (3C redesign, US; section "Per-year solver (Batch 3C)" just above
  `newWithdrawal`; spec `docs/superpowers/specs/2026-10-07-cliff-plan-design.md`).** Hooks: `magiThresholds` (the year's
  federal lines in household MAGI, each `{ magi, label, id, ret, family }`: `id` in `medicaid | medicaidWork | acaFloor | aca400 |
  irmaa1..irmaa5 | senior | ctc`, `ret` 'H' or, in a two-return year, 'A' / 'B', `family` `aca | irmaa | tax`; lines within $1 of each other count as one: the earlier is kept, except that an `aca` or `irmaa` line replaces a `tax` line, so an intent never names `senior` or `ctc`; with
  `c.lo/c.hi` only the lines in that reach, a shared empty list (`NO_THRESHOLDS`) when none; IRMAA lines sit on the tiers of
  the year the surcharge is charged, two years on (`c.irmaaGrowth`, the year loop passes `irmaaGrowth2`, the estimate
  `irmaaAt` uses), on this year's return's filing status (the return SSA will read, E3) for the partners on Medicare then, and
  in a year with an in-year IRMAA appeal candidate on this year's edges (growth 1, per return through `c.irmaaGrowthA/B`; the
  candidate's partners added: `a: medA || inYrA`); the edges are Medicare's MAGI translated
  into the engine's with `magiForIrmaaLine` on this year's return (`c.profile`'s benefit, `c.filing`); the Roth-conversion ceiling
  `irmaaTierCeiling` keeps this year's edges, the safe side there, 13.7 A), `lambdaEstimate` (future tax on a
  traditional dollar, 9 `taxFor` calls: three sample years, each walking today's pool forward at the real return net of
  `tradShare x` the year's need less benefits started since, pricing `max(RMD, min(pool, draw))`, moved to the year the
  walk empties the pool (`movedSample` flags it; a known defect, measured in Batch 5 step 4a by `tests/plan_mult_table.js`, the
  lambda table of the Batch 5 notes, and left for step 5); since step 4a the year's `lambda` is multiplied by the plan's phase
  multiplier (`mult`, below) in `choose` only; IRMAA is priced on Medicare's MAGI (`irmaaMagiOf`
  with the sample's own benefits); two-return samples price IRMAA per person; each sample's federal rates are its own year's
  (feedback C2: `LAMBDA_PROFILE.rateYear = ys`, so a rate change that starts after this year is priced in, while the brackets,
  deductions and indexing stay this year's: [us-federal-tax.md](us-federal-tax.md), "The federal rate what-if"); the year loop's `lambdaOf` passes `need = max(0, -flow - lumpExpense)` and the start-of-year traditional
  share), `afterTaxValue`. Primitives on `wd`: `magiCap`, `releaseMagiCap`, `fillTraditional`, `freeTraditional`,
  `cappableTraditional` and `cappableGain`. `magiCap` limits penalty-free traditional draws and, since Batch 5 step 4b, every
  stock-account taxable sale (through `takeStockTaxable`, the order phase's traditional-first draw included) and the standard order's down-year bridge sale (`takeBridgeBonds`, the bridge reserve's pre-step; the bucket orders' bridge spending is in the reserve's uncapped step), but not the bucket strategy's bond refill
  (`refillBondReserve`) or `releaseMagiCap`'s sales (made with the cap lifted). The ladder gain, the bond reserve's sales and
  early Roth earnings still raise MAGI too, so it is not a hard MAGI guarantee. Inside the 219(g) range (a covered partner contributing to a traditional IRA, IRA deduction PR 2) MAGI moves faster than 1:1 with a draw or a sale (each dollar also shrinks the deduction, whose nondeductible part adds back), so a plan's MAGI line can be overshot there. `releaseMagiCap` runs before penalized money,
  inherited money and home equity: it lifts the cap and draws the held-back bridge first, then the taxable, then the traditional, the cap held back.
  `cappableTraditional` is the traditional drawn that a cap could limit: `takeTraditional` with
  `penalized === false && uncapped === false` (the order phase's traditional-first draw in `drawMixedStockAccounts` among them). A new traditional draw path
  that honours `magiCapLeft` must add to it, or the plan never offers a stay-under for that mode.
  `cappableGain` (a `newWithdrawal` field, 0 per pass) is its counterpart for gains: the gain of the pass's `takeStockTaxable`
  sales and down-year `takeBridgeBonds` sales (the standard order's capped pre-step; the bridge dollars it holds back are left by the reserve step, `wd.bridgeHeldBack`, and sold by `releaseMagiCap` first). `takeStockTaxable(wd, amount)` (`withdrawals/draws.js`) is `takeTaxableCapped(wd, 'taxable', amount, magiCapLeft(wd))`
  under a cap that is not off and `takeTaxable(wd, 'taxable', amount)` otherwise (so the plan-off run is unchanged), and adds
  the sale's gain. Its callers are the explicit mix's and the smoothing's taxable shares, `mixFallthrough`, `withdrawStandard`'s
  default sale, the order phase's traditional-first cascade and `BUCKET_STEP.taxable`. Not counted: the bond refill and `releaseMagiCap`'s sales (as
  above, the held-back bridge's too), and also the ladder gain and the reserve step's `bondTaxable` sales. A new stock-account taxable sale goes through `takeStockTaxable`, or
  the plan never offers a gains-capped stay-under for that mode. The bond reserve's traditional draw is uncapped in both
  strategies.
  **Run modes** (`ctx.planMode`, `ctx.plan`): `off` (no steering; byte for byte the guard-off year,
  pinned by `tests/plan_off_anchor.js --base DIR` with a tree at or after `4834615`, E3 Task 3), `choose` (deterministic run only: each withdrawal year with
  a line in reach runs as phases: the natural year converged, then each candidate from `yearPlanCandidates` (a
  stay-under at the nearest real cliff and at the largest one, offered only when `underEligible`: cappable traditional
  drawn (`natTrad`) or, on a household line (`ret` `'H'`), a cappable gain realized (`natGain`, `wd.cappableGain`; since
  Batch 5 step 4b, with no bound on the money that replaces it, owner ruling R0 (c): the trial's own iteration is the test;
  per-return lines are left out, their caps being translated with the traditional share), and the natural MAGI less its
  conversion over the line; a fill to the nearest floor, `fillEligible`, penalty-free
  traditional only) as its own converged iteration from the year's snapshot, seeded from the natural draw; a trial wins
  if it met its line, left no need unmet, cut premium plus IRMAA by more than $1 and beats the natural `afterTaxValue`
  score by more than $1; a stay-under year converts nothing; the winner is recorded as `intents[age] = { kind, line, ret }`
  and returned as the non-enumerable `cliffIntents`), and `apply` (follow `plan.intents` by Partner A's age: the intent's
  line looked up by `id` and `ret` in that year's lines, built only in a year with an intent; absent line, natural year
  already on the plan's side or ineligible: the natural year, except that an IRMAA stay-under whose tier is absent while a higher
  tier of the same return is in reach (its own tier at or under the year's floor) stays under that next tier instead
  (`nextIrmaaTier`, `planStats.nextTier`; ACA and tax lines keep the natural year; a `choose` replay never takes it, since `choose`
  records only lines in reach, so it runs only in the superset run, the family subset runs and a stored plan applied after the
  inputs changed; `nextTier` is not an outcome counter: the year is also counted as applied, skipped or fallback; the plan
  summary still names the planned tier); otherwise one trial, kept if it met its line with no need
  unmet, else the natural year is replayed. No scoring, no lambda). `apply(choose's intents)` replays `choose` exactly.
  **"Met" is one predicate, `planMet(plan, realizedMagi, magiA, magiB)` (Batch 5 step 4d, owner ruling R1 (a)),** shared by
  the trial record, `apply` and the row label: the household MAGI on the plan's side of its line and, for a per-return intent
  (ret A / B, two-return years only), that return's own MAGI (`returnMagis`) on its side of the return's own line. Each line
  carries `own` (the line in the return's own MAGI before `toHousehold`; `magi` for ret H) and each plan `own - 1` (under) /
  `own + 1` (fill); `NO_PLAN.own` is 0. Without it a return could end over its own line while the household test passed
  (the traditional share places the cap, gains split half and half).
  **The order phase (Batch 5 step 4c).** The phased year runs: the natural year; then, in `choose` with
  `plan.levers.order === true` (`orderLever`) or in `apply` with `plan.orders[age] === 'traditional'`, the order phase; then the
  trials. A year tries the order when its natural pass is orderable (`wd.orderable`: it reached the stock-account step with need
  left, taxable and penalty-free traditional money, and no explicit mix ran, A6) and converted nothing (`conversionAmount === 0`,
  A15 (a)). The order phase is a fresh converged iteration from the year's snapshot with `wd.taxAwareOrder = 'traditional'`
  (`yearOrder`), seeded as a trial is. In `choose` the natural year's record is then built whatever the lines (with its score:
  `lambdaOf()` is first called there, so the trials score with the same lambda as without the lever), saved with its trials
  (`orderNat`), and the order phase is scored as a trial is; it is kept when `ok` (`flow < 0`, it drew traditional-first, no
  need unmet, no more home equity than the natural year: A4) and its score beats the natural score by more than $1, and recorded
  as `orderIntents[age] = 'traditional'` (non-enumerable `sim.orderIntents`, absent with the lever off). In `apply` it is always
  kept (`planStats.orderApplied`). A kept order phase is the year's natural record (`naturalRec.order = 'traditional'`): its lines
  (from its own `preConvMagi` and need), its eligibility (`natOf`) and its trials, which run traditional-first (every trial
  start, winner replay and apply fallback sets `yearOrder` from the record it seeds from); it seeds the next year (A3). A rejected
  one restores the natural record and trials, or replays the natural year's final pass. `apply` on a year that cannot carry
  the order (a historical path whose taxable is gone, a bucket down year covered by cash and bonds: A7, A13, or a conversion year)
  keeps the natural year (`planStats.orderYears` / `orderSkipped`). A row whose kept pass ran traditional-first carries
  `drawOrder: 'traditional'`. `apply` of `choose`'s intents and orders replays `choose` exactly
  (`tests/unit/us/order-lever.test.js`). The `irmaaChecks` push (`irmaaZeroSaving`) reads the kept order's MAGI as the natural one
  in a kept-order year.
  **The split stage (Batch 5 step 4d).** After the order phase and before the trials, in `choose` with `plan.levers.split ===
  true` (`splitLever`) or in `apply` with `plan.splits[age]` set (`planSplits`), a year may run split phases: converged iterations
  with `yearSplit` 0 (A's traditional accounts first) or 1 (B's), seeded as a trial is from the stage's starting record, with the
  share estimate `estShareA` at 1 or 0 ([magi-iteration.md](magi-iteration.md)). The stage starts at the end of the phase it starts
  from: the natural year when no order phase starts, a kept order phase, or (after a rejected order) the restored natural record,
  whose eligibility was saved in `orderNat.canSplit` when the order phase started (the order pass's draws are not the natural
  pass's). It starts only when `canSplit`: a two-return year, no conversion, a draw year (`flow < 0`), discretionary traditional
  money drawn (`wd.traditionalWithdrawn - rmd > 0`), both partners' penalty-free traditional money at the withdrawal's start
  (`wd.splittable`), and the lever or an intent at the age. `wd.splittable` is evaluated (`freeOf` allocates) only on the passes
  whose end can read it: the natural phase's and an order phase's, at an age the lever or an intent covers; never a split
  phase's, a trial's or a replay's (`testHooks.splitCheckCalls` counts the evaluations). The starting record is built whatever the lines (choose: scored, as an
  order year's) and saved with its trials (`splitNat`); `apply`'s intent lookup is skipped there and runs once, at the split
  phase's end. **Each split phase builds its own lines** (owner ruling R2 (a)): the same `magiThresholds` call from its own pass
  (`preMagiA/B` at its `estShareA`, `costAt` / `irmaaAt` and `natOf` at its realized share; at share 1 B's per-return lines are NaN
  through `toHousehold` and dropped, which is right: an A-only draw cannot move B's return), and in `choose` its own trials,
  stored in its record. In a cascade year (the first partner runs out) the lines are translated at the average share while a cap
  removes the second partner's dollars one for one, so a stay-under can over-shoot; `planMet` judges the return (R1) and the
  score decides (a known approximation, Fable review M1, M2). Under the bucket strategy the fall-through to the other partner is
  per bucket: once the first partner's share of the bond reserve is gone, the reserve's uncapped draw takes the other partner's
  bond dollars while the first partner's stock-account traditional money remains, so a path's realized share can sit below 1
  (0.877 in `SPLIT_H1`'s first year on the historical paths) with no split skipped; D1's accounting prices it as drawn. `choose` runs A-first, then B-first, and keeps (D7) `best = start;
  A, then B: if ok && score > best.score + (best === start ? 1 : 0)`, `ok` being the order phase's (it drew, no need unmet, no
  more home equity than the start). A kept split is the year's natural record: it is recorded as `splitIntents[age] = 'A' |
  'B'` (non-enumerable `sim.splitIntents`, absent with the lever off), its trials run (from its record: `yearSplit =
  naturalRec.split`, `estShareA = naturalRec.shareA`), or with none its final pass is replayed unless it is B's (the pass that
  just ran); the start winning restores `splitNat` (its trials, or a replay of its final pass). It seeds the next year (A3).
  `apply` keeps its one phase (`planStats.splitApplied`) unless the split pass drew nothing (`flow >= 0`: its share would stay at
  `estShareA`); such a pass is not a split: counted `splitSkipped`, the stage's starting record's final pass is replayed
  (`splitRun` -1, the one replay whose end runs the phase-end block), with the share at `ownerShareA0`, no `drawSplit`, and the
  year's intent lookup runs over its lines as in a year with no split intent (`choose` never keeps such a phase: `ok` requires a
  draw, so `apply` of `choose`'s plan still replays it). An intent the year cannot carry keeps the natural year (`splitSkipped`;
  `splitYears = splitApplied + splitSkipped`). Every replay takes its record's `yearSplit` and `estShareA`, so it
  repeats the same pass. A row whose kept pass drew one partner first carries `drawSplit`. The trace carries `split` (`{ natScore,
  scoreA, scoreB, okA, okB, kept }` in `choose`, `{ kept }` in `apply`), `shareA` (the kept phase's realized share) and the test-only
  `splitLines` (each split phase's line count). D13's fallback (one split phase) was not needed: planning `SPLIT_H1` measured 11 ms
  in the page with the split lever on. `apply` of `choose`'s intents, orders and splits replays `choose` exactly
  (`tests/unit/us/two-return-split.test.js`).
  **A held phase is judged on its settled return** (B5 decision 4, spec 6.7): the natural phase and each trial settle at their end
  (the 162(l) settlement), so `met`, `ok`, the records' `realized` and `seA/B`, `cliffCost` (`healthcareRet`, the return's premium,
  plus `irmaaAt` at the settled pair: `irmaaAt(trad, gain, ia, ib, sa, sb)`), the choose score (`afterTaxValue + seSettle -
  irmaaAt`) and the row's label read the return; an unheld phase computes the in-year expressions unchanged. The apply natural
  record has no `cliffCost` or score. `computeCliffPlan`'s cost (and `tests/solver_scan.js`) adds a settled row's
  `taxSettled + healthcareSettled` instead of its `tax + healthcare`, through `rowCost` (`src/us/core/projection/row-cost.js`),
  which the objective registry's `lifetimeCost` (`src/us/core/optimizer/objectives.js`) and the Roth optimizer's `lifetimeTax` (`rowTax`) read too: every whole-run cost scores
  a settled year on its return.
  **Planning** (`src/us/core/cliff-plan/planning.js`, above the engine): `computeCliffPlan(ctx)` (in `run-projection.js`; pure; its runs go through `runSourceFor` (the standard mode with no tax factors, or under a market scenario the bucket or standard order with the scenario's tax factors), and it prices each candidate's end value under that standard-run context) runs `choose`, the ACA-only and
  IRMAA-only subsets through `apply` when both families appear, and `off`, and keeps the best by rule A
  (`planCandidateBetter`, Batch 5 step 4b, decision 9: a candidate that depletes or first draws on home equity earlier than the running best (null: never, the latest for both) is never kept; one later on either and earlier on neither wins; both ages equal, the measure's `score` by more than $1 decides both ways (the after-tax end value unless `objective` says otherwise, step 4a), then fewer intents. The running best starts at `off`, so the kept family never depletes or first draws on the house earlier than `off`, by construction; that holds for the automatic plan, while Optimize's `bracketEvenBest` ranks depletion before the home draw, unchanged. `report.candidates` entries carry `homeDrawAge` after `depletedAge`; each candidate's `value` and `cost` are read from the objective registry, `US_OBJECTIVES.endValue` and `lifetimeCost` in `src/us/core/optimizer/objectives.js`, which the plan names explicitly);
  `afterTaxEndValueUS(ctx, sim)` reads the run's non-enumerable `estate` (final balances, last year's tax profile): face value
  for Roth, taxable (stepped-up basis), cash and home equity, traditional net of ten slices of tax on the last year's
  return, less `estate.loans` (the Loans list's balances still owed in the last year, the row's `loanBalance`; 0 in survivor
  years; since V210: before, a loan outliving the plan raised the end value); a `choose` run that records no intent is the `off` run row for row, so it is reused as the `none` candidate.
  **Plan for heirs** (`heirsEnabled`, `heirsTaxPct`): while the box is on, `endTaxUS` returns the traditional money left (less
  basis) times that one rate in place of the ten slices, so every reader of the end value (the automatic plan, Optimize, the
  history goals, the claiming search, the bracket card) prices the heirs' tax at once. A plan search walks a different path under
  a different price and can end lower at the heirs' rate than the plan made with the box off, so `computeCliffPlan` ends with
  **the never-worse check**: on the dashboard's end-value search (`search` on, conversions sized; before the stored-plan guard, so both guards judge against the final automatic plan) it also plans
  with the box off, prices that plan at the heirs' rate, and uses it when the searched plan runs out or first draws on the house earlier than it, or
  when it does neither and leaves over $1 more (`heirsCheckTakes`); `report.heirsCheck` marks it and `cliffPlanSummary` says so. The check is made on the plan's own
  assumptions, not over market histories, and costs one more plan (about twice the planning time while the box is on).
  `planStats.heirsChecks` counts it. Box off: no code path changes. Suite `tests/unit/us/heirs.test.js`, scan `tests/heirs_scan.mjs`.
  **The superset candidate** (S1 Task 2g, `task-2g-trace-report.md` in the follow-ups' sdd folder): `choose` also records, per
  year, the intent it would hold if every met trial counted: the winner when a trial won, else the `ok` trial with the lowest
  cliff cost (the one that cuts premium plus IRMAA the most), as the non-enumerable `cliffAltIntents` beside `cliffIntents` (a
  superset of it). When it holds more intents than `cliffIntents` (some met trial lost the year's score), stage 0 measures it as
  one more candidate, family `all`, through one `apply` run of `makePlan({ ...base, intents: alt, family: 'all' })`, after
  `choose`'s own `all`, and keeps it only by `planCandidateBetter`, as every candidate. Why: the year's keep test scores a trial
  against the natural year with a lambda (whose samples can all be moved, the 4a defect), so a near tie can drop a met IRMAA
  stay-under that the whole run would keep (`single 66; 1500k; 300k; 130k`, smooth: three met tier-2 stay-unders lost by
  $681-$2,825 at the 24% bracket; holding them lasts 86 / 83 against 85 / 82). The greedy choice and "`apply` replays `choose`"
  are unchanged; the superset's `apply` is not a `choose` replay (it was built on `choose`'s path), and its candidate reports
  its own run. So the stage-0 candidates can carry two `all` entries (find the kept one by `keptIndex` only: `report.kept` names a family, and `candidates.find((c) => c.family === report.kept)` would return `choose`'s own `all`, not the kept superset). It adds at most one
  `apply` run per bracket, only when a met trial lost. Stage 1 (the levers' `choose`) records `cliffAltIntents` too but does not
  measure it.
  **The bracket search** (Batch 5 step 3a; on since US V139: `testHooks.testBracketSearchOff` defaults to `false`, read as
  `ctx.test.bracketSearchOff`): `computeCliffPlan(ctx, { search = true })` runs that whole selection once per flat bracket of
  `BRACKET_CANDIDATES` (`[10, 12, 22, 24, 32, 35]`): the user's bracket first (today's plan exactly), then the others
  ascending, each on plans carrying `{ bracket, bracketFrom: rothConvBracket }` (`choose`, the subsets through `apply` and
  `off` all convert at that bracket), and keeps one by `bracketCandidateBetter` (`solver.js`): no earlier depletion and no
  earlier first home-equity draw (`sim.homeDrawAge`; `null` latest for both), then later depletion or later first home draw,
  else a value higher by more than `Math.max(1, 0.001 * |best.value|)`; replaced only on a strict win. It applies only with
  conversions and the guard on, a conversion age of Partner A inside the plan (any state, RI and PA included) and the switch off; otherwise (and with `search: false`) the plan is the user's bracket's. The promise (`tests/bracket_search.js`): the kept plan never runs out, or first draws on the house, earlier than the user's bracket (search off, which sizes the user's bracket). The rank above is on unsized stage-0 bests and sizing can gain the user's bracket more than the kept one, so since Bond reserve follow-ups PR B the sizing pass also sizes the user's bracket when the search moved toggle off's bracket (below, "The user bracket's sized plan"): the promise holds by construction for toggle off (without the levers) through the sizing pass and the no-conversion candidate (not under `rankEvenly`; with the levers toggle on is held against toggle off by B0.11.9); the start search is not covered by construction and stays held by the grid gate (576 rows). Every plan is
  built by `makePlan` (below) and starts `{ intents, family, bracket, bracketFrom }`; the report keeps `candidates` / `kept` for the kept bracket and adds
  `brackets` (`[{ bracket, family, intents (a count), depletedAge, homeDrawAge, value, cost, score }]`, in search order; `score` since step 4a),
  `keptBracket` and `searched` (true after `search: true`, or when the search does not apply: the plan is final).
  **Planned years the run did not carry out (V271).** The plan keeps them (a market path can follow one), and the default run marks them for
  display: `sim.cliffMissed`, by Partner A's age (display only, not enumerable, `apply` runs only; never an age with a `cliffChoice`): `'side'` (already on the plan's side, nothing to do), `'missed'` (the
  line was there and the year could not be put on its side) or `'absent'` (no such line, or a year that draws nothing). `cliffPlanSummary(plan,
  report, sim)` marks the last two ("not followed at 63 in this projection") when given the plan's own run; the ACA goal answer names only the
  `cliffChoice` years and tells of the `'missed'` ones apart. With Guyton-Klinger guardrails on, `guardrailNoteText` (`src/us/ui/results/guardrail-note.js`)
  adds a caveat under the summary (`#cliffPlanGuardrailNote`) and in the Plan optimizer (`#planOptimizerGuardrailNote`), with the lifetime spending given up
  against no cliff plan from 1% of it and why the plan was picked all the same (one extra run, never in the light render).
  **The guardrails rule (V272; `src/shared/core/analysis/spend-floor.js`; spec `docs/superpowers/specs/2026-12-24-guardrails-plan-spending-design.md`).** A plan
  could win by triggering guardrail spending cuts. So with guardrails on, `computeCliffPlan` finds a floor, the plan-off run's `lifetimeSpending` at the user's
  settings, and `measure` marks a run more than $1 under it `spendsLess: true` (absent otherwise; report entries and `keptMeasure` carry it). Every
  rank reads it through `spendRank` after the two ages and before the score: `planCandidateBetter`, `bracketCandidateBetter`, `greedyAccepts`,
  `bracketEvenBest`, `heirsCheckTakes`, `storedPlanVerdict` (reason `'spending'`) and Optimize's `rankBetter`. A new rank must too. A marked plan therefore wins only
  by lasting longer or drawing on the house later. The nested plannings and Optimize's trials get the floor through the `spendFloor` option (null: no
  rule). `historyPlanVerdict` and the history goals' own ranks do not use it. Guardrails off: the floor is null and nothing changes.
  Where the kept bracket shows: `cliffPlanSummary` adds a conversion clause once the search has run with other brackets to try
  (`report.searched && report.brackets.length > 1`; none while it is pending, and it follows "no steering helps this plan" too):
  "Conversions: the cliff plan uses the 24% bracket, not your 22%, within your conversion ages." or "Conversions: your 22%
  bracket (no other flat bracket does better)."; the decision question's ladder row (removed in dashboard guidance PR 3) named the plan's bracket when it differed. The flat-bracket card (`computeRothOptimizer`) pins each trial's window ages
  (`rothConvStartAge`, from Partner A's age, to `rothConvEndAge`) to its own bracket through the override map when the plan's
  bracket differs from the setting, so its row for the user's bracket is that bracket's run (with the plan's intents), not the
  plan's; the plan's own row runs unpinned at the setting, so it is the dashboard's run, sized when the plan keeps sizing (R5
  review I-A); otherwise its trials are unchanged. Its baseline is then the plan's bracket (the dashboard's run): `currentBracket` is
  `plan.bracket` (the pick's tie-break), that row is marked "(cliff plan)" and the user's "(your setting)", and the summary reads
  "The cliff plan already uses the 24% bracket (not your 22% setting), ..." when that is the pick, else "fill to the X% bracket
  instead of the cliff plan's 24%". With the plan on the setting the card reads as before ("your current 22%").
  The card's first row is "No conversions" (V198, the owner's request, 2026-11-22; `bracket: null`): `{ ...state, rothConvEnabled:
  false }` run with its own plan (`ownPlanContextFor`: the plan `refreshCliffPlan` keeps once the box is off, `ownPlanFor`, cached in
  `ownPlanCache`), so the row is exactly the dashboard's run after the user turns conversions off (`test_bracket_search.js`
  checks that). It is not the cliff plan's bracket search: the dashboard keeps converting while the box is on (the per-year sizing
  already offers a no-conversion year, `report.sized.noConvKept`). `pickFlatBracket` gives a $1 tie to the current bracket,
  else the lowest tied converting bracket, and takes the row when it beats every bracket in the pool or when that tied bracket's
  run converts nothing (each row's `converts`; since V233 the automatic plan can keep its own conversions-off planning, so the
  current row can tie the "No conversions" row while converting nothing; owner, 2026-12-10). That tie's summary names no gain:
  "... — at your current N% bracket the plan converts nothing in any year, so it ends the same as not converting." When it is the pick
  the summary reads "Suggested: turn off the Roth conversion ladder (in the sidebar) rather than fill to ...
  N% bracket — ..." (the link's words a `guidance-field` button that calls `revealField('rothConvEnabled')` (`src/shared/ui/inputs/reveal-field.js`), wired in
  `roth-optimizer-controls.js`; the card has no Apply, as for a bracket, so the user changes the setting). Two caveats: the row's
  plan is searched for its own inputs, while the bracket rows other than the dashboard's own run with the converting plan's
  intents, so against those rows it is slightly favoured (against the dashboard's row the comparison is exact); and each edit
  while the card is open plans the conversions-off inputs once more (4-10 ms on the gap cases, no bracket search or sizing pass
  runs without conversions), one more entry in the 16-entry `ownPlanCache` the moves and claiming cards share. When the plan's
  sizing already converts nothing, the null row ties the dashboard's and the summary keeps "your current N% ... already". The old per-year
  and multi-lever optimizers (`optimizeRothLadderPerYear`, `optimizeMultiLever`, `pickGuardedRun`), which started from the plan's
  bracket the same way, were deleted in Batch 5 step 5 (V149); the plan card's Optimize is the one search.
  Under the table the card lists the conversion schedule (Batch 5 step 5, Task 5; the schedule-why plan, V155): the dashboard's own
  run, read from its rows, no extra projection ([inputs-and-ui.md](inputs-and-ui.md)). `scheduleRows` shows every row of the ladder
  window (`rothConvStartAge`-`rothConvEndAge`) and, outside it, a row that converts at least $1 or carries `convHeldBy`; two
  adjacent rows that both convert under $1 with the same why collapse into one ("62-66", $0). `scheduleWhy`, the first rule that
  applies:
  - a row that converts: "Tax-free basis only" for an IRA basis year whose conversion is all tax-free basis (`conversionGross` at
    least $1, the taxable `conversionAmount` under $1: a sized "no conversion" still converts the free basis, which costs nothing);
    the sized year's own target (`convChoice`, when nothing but the sizing held it); "Filled to" a fill
    `cliffChoice`'s line; the held kind ("Held by the ACA 400% line", "Held under an IRMAA tier", "The whole remaining balance",
    "Held by the cliff plan's stay-under", "Held by the cliff plan's fill"); any other target; "Fill to the top of the N% bracket";
  - a row under $1: "Stayed under" a stay-under `cliffChoice`'s line; "No conversion; Partner A's accounts drawn first" (a split
    year, `drawSplit`); "No conversion (tax-aware)"; the held kind; `convZeroBy` ('full' "No room left in the N% bracket",
    'locked' "Locked by the 72(t) payments", 'empty' "Nothing left to convert"); "Filled to"; any other target; the fallback "No
    conversion", which no household found reaches (`tests/unit/us/conv-zero-by.test.js`).

  The solver's labels are mapped exactly ('Medicaid line' -> 'the Medicaid line', 'Medicaid work-rule income' -> "the income Medicaid's work rule asks for", 'ACA credit floor (100%)' -> 'the ACA credit
  floor', 'ACA 400% line' -> 'the ACA 400% line', 'IRMAA tier' -> 'an IRMAA tier', anything else unchanged; the projection table's
  own annotation keeps "stayed under ACA 400% line"). The N of both bracket texts is the card's: the plan's flat bracket from
  `cliffPlanStore` when the plan was made for this setting, else the setting. It must stay in step with `convBracketFor`, which the
  engine resolves from `ctx.plan` (no `rothBracketByAge` pin reaches the dashboard's run). The row fields `convHeldBy`,
  `convOverAca` and `convZeroBy` are card-only (the conversion block decides them; no engine path reads them: [engine.md](engine.md),
  "The card-only conversion fields", and the S4 and schedule-why notes in `docs/next-batches-plan.md`). `#conversionScheduleNone`
  ("This plan converts nothing.") shows when no row converts at least $1, and the table when any row is shown, so a run that only
  holds $0 years shows both. The table carries `.conversion-schedule-table` (`src/shared/styles/styles.css`: no 760 px minimum,
  the Why column wraps), so it fits the card at 1280 and 390 px.
  Between the bracket table and the schedule sits one card-only line (S4, V154): `#rothOptimizerOverLine` names the bracket rows
  that run out before the dashboard's run and convert, at least $1 more than it, in a `convOverAca` year ("The 22%, 24%, 32% and
  35% rows run out sooner: they convert at 60-61, when you're already over the ACA 400% line, so the extra tax buys no premium
  savings."). `computeRothOptimizer` keeps each row's `overAca` map (age to conversion) for it; ages print through `ageRanges`.
  It is hidden when empty. S4's second line, `#rothOptimizerHeld` ("What holds the conversions: ..."), was removed in V155: the
  schedule now says the same thing year by year.
  `refreshCliffPlan()` (first line of `render()`) stores `cliffPlan`, `cliffPlanKey` (JSON of state),
  `cliffPlanReport` and `cliffPlanState` (the state object); it re-plans only when the inputs change (state JSON, tax year
  `currentYear`, the optimizer override maps), otherwise it keeps the plan and only records the state object.
  `refreshCliffPlan({ light: true })` (the light render of a field input) plans with `search: false` and sets
  `cliffPlanStore.searchPending` when the search applies; a full refresh (a full `render()`, `renderDeferred()`, `ensureTestPlan`)
  also re-plans an unchanged key whose plan is not `searched` (the deferred pass: `docs/architecture/inputs-and-ui.md`). The engine never plans: `storeContext()` (every
  `simulate` / `simulateHistorical`) gets the plan from `planForState(state, overrides)` (overrides default to the store's
  maps; since Stage 3 planning runs the engine on a context of exactly `inputs` and `overrides`, so `inputs` need not be
  `state`; the cache keys hold the tax year and the inputs' JSON, not the overrides (`refreshCliffPlan` compares the maps by identity, but `planForState`'s `cliffPlanCache` key does not hold them): a test that sets a map drops the cache itself, `__test_setRothOverride` / `__test_setWithdrawalMixOverride` and a Vitest fresh context after the write do). The override seams since Batch 5 step 5 (the age-keyed `appliedRothSchedule` / `appliedMixSchedule` inputs are retired): `rothBracketByAge` is the flat-bracket card's pinning (R5 I-A) and the tests'; `withdrawalMixByAge` (the explicit-mix draw and `WITHDRAWAL_MIX_CANDIDATES`, the mix fallthrough of step 2b) and `rothAmountByAge` (the yardstick and the fill probe) are test-only, no UI path reaches them. A test that forces a conversion age's bracket with the map also switches the bracket search off (`test.bracketSearchOff`) when the map covers a conversion age, since the old schedule did. `planForState(inputs)` (every step also requires the tax year `currentYear` the plan was made under): the very object `refreshCliffPlan` planned
  for gives `cliffPlan` (dashboard, and every variant of that state object through `variantContext`: age lines, field impacts,
  the old decision questions, optimizer trials, which apply the main plan by age and never re-plan); else guard off gives null; else the
  state's JSON equal to `cliffPlanKey` gives `cliffPlan` when it is searched or its search is pending (`searchPending`: the light
  render's user's-bracket plan, so a normalized copy of the live state, as the scenario comparison's current row and overlay
  project on a light render, runs no search on a keystroke; the deferred pass redraws them through `renderBody` when the kept plan
  differs; the identity step serves it searched or not), and a computed, searched `cliffPlan` served this way is also put in
  `cliffPlanCache`, so a copy of it (a saved scenario equal to the live state) is not planned again after the live state moves
  on; else `cliffPlanCache` (searched plans only) (`planning.js`; 16 entries, emptied when full; keyed on the tax year and the state's JSON) gives or
  stores the plan computed for it now (the scenario comparison and overlay swaps, and load / undo / reset before
  `render()`). The state-replacement sites are NOT edited (all are shared code under `src/shared/`, and a clear at the comparison swap
  would wipe the plan mid-render): a new code path that swaps `state` needs nothing; one that mutates it in place
  without restoring must call `render()`. Tests: the US hooks (`src/us/ui/install-test-hooks.js`, installed after the shared ones) redefine
  `__test_simulate`, `__test_simulateHistorical`, `__test_runHistoricalCycles`, `__test_runMonteCarlo` and
  `__test_accountTrace` to re-plan when the state's JSON or the tax year changed or the plan is not searched (`ensureTestPlan`, never called from production code; it also
  wraps `__test_objectiveScore`, `__test_objectiveBreakdown`; the plan card's hooks `__test_optimizePlan`, `__test_applyStoredPlan`, `__test_clearStoredPlan`
  and `__test_planOptimizerCard` need no re-plan: `optimizePlan` plans its own working copy); `__test_setCliffPlan` marks its plan as not computed (the next refresh re-plans) but searched
  (`ensureTestPlan` keeps it); `__test_setBracketSearch(on)` turns the search on or off (returns the old setting) and drops the
  stored key, state object and `cliffPlanCache`; `__test_setConversionSizing(on)` does the same for the per-year conversion sizing
  (`testHooks.testConvSizingOff`, Batch 5 step 5b piece 3); `__test_setSizedTrials(k)` sets Optimize's sized trials
  (`testHooks.sizedTrials`, null: `SIZED_TRIALS`; Batch 5 step 5, Task 4; no plan reads it, so nothing is dropped; returns the old
  value); `__test_cliffPlanState()` reads `{ bracket, bracketFrom, searched, searchPending }`
  without refreshing; `__test_rothOptimizerCard()` returns the flat-bracket card's rows (`computeRothOptimizer`); and
  `__test_cliffPlanComputes()` counts the plans of `refreshCliffPlan` (`cliffPlanStore.computes`) and
  `__test_planForStateComputes()` those `planForState` computes itself (`cliffPlanStore.stateComputes`);
  benchmarks use `__test_simulateRaw` / `__test_simulateHistoricalRaw` after one refresh; `__test_runPlanMode`,
  `__test_refreshCliffPlan`, `__test_setCliffPlan`, `__test_planForState`, `__test_replaceState`,
  `__test_scenarioMetrics`, `__test_planStats` (the plan-mode hooks build their context with `storeContext({ plan, planMode, taxFactors })`;
  `tests/unit/helpers/us-plan.js` mirrors them); `window.__test_planTrace(rowFn)` returns the `choose` trace (each
  year's candidates, `movedSample`, `lambdaNeed` (the need passed to `lambdaEstimate`, null when lambda was not computed),
  the intent, and in a `choose` year with lines `natTrad` / `natGain`, what `underEligible` read; `tauGain` beside `lambda`; in a year
  with an order phase `order` (`{ natScore, score, ok, kept }` in `choose`, `{ kept }` in `apply`) and in `choose` the two phases'
  end balances `natBal` / `orderBal`; `tests/se_health.js`'s
  identity hash deletes them), or with `rowFn` the `apply` trace on that path. `planStats` counts
  what `apply` did (intentYears, applied, skippedSide, skippedIneligible, fallback, absent, nextTier, rothShift, irmaaStayUnders,
  irmaaZeroSaving, orderYears, orderApplied, orderSkipped, splitYears, splitApplied, splitSkipped; cumulative, scans read deltas). `magiStats.planMissed` counts plan years (choose / apply) whose
  final realized MAGI missed the plan's target (an invariant guard: a plan wins only when it met its line). Rows carry `cliffChoice` ("stayed under ..." / "filled to ...") only
  in a year where the plan was carried out; `annotateSolverRows` (US, after the shared `renderTable`) puts it in the
  status cell's tooltip. State-law cliffs and the senior / CTC lines are priced by `taxFor` but are not candidates.
  The `wd` field `taxAwareOrder` is the order phase's draw order (set from the year's order, `yearOrder`, on each pass: see
  "The order phase" above); `onlyPartner` (read by `tradGroup`) is set only by the split draw (Batch 5 step 4d: with `wd.splitFirst` 0 or 1,
  `takeTraditional` and `fillTraditional` draw that partner's penalty-free accounts first, then the other's, and `profile.ownerShareA` follows
  the realized share on every probe, `solveSplitForNet`); the year loop sets `splitFirst` in a split pass ("The split stage" above).
  Tests: `tests/cliff_plan.js`, `tests/cliff_guard.js`, `tests/end_value_us.js`, `tests/solver_hooks.js`,
  `tests/solver_primitives.js` (in `npm test`); `tests/plan_off_anchor.js --base DIR`, `tests/bench_solver.js --base DIR`,
  `tests/solver_scan.js`, `tests/plan_mult_table.js` (not in `npm test`; `tests/solver_gap.js`, whose reference was the deleted multi-lever search, went in Batch 5 step 5, the yardstick replaces its gap table).

- **Variants and their plans (the claiming search, SS claiming optimizer PR 3).** `stateContextFor()` hands every variant of the
  state the kept plan (`variantContext`'s identity rule), whose intents are per-year lines made for the state; a variant that
  would earn a stay-under that the state does not earn never gets one. The claiming search (`src/us/core/optimizer/claim-search.js`,
  [us-social-security.md](us-social-security.md)) ranks its grid that way and then re-measures the current choice and its top
  three other choices with the plan `ownPlanFor` gives each (the moves card's rule): planned with the base's guardrails, run with
  them off, the current choice planned as the state itself so it keeps the kept plan. In a Vitest world a kept plan exists only
  after `refreshCliffPlan()`; without one every variant plans itself through `planForState`. `ownPlanFor`'s cache
  (`OWN_PLAN_CACHE_MAX`) holds 16 plans since PR 4 (the claiming card): its re-measure adds up to three, the moves card about
  five, a Try and its Revert more, and at 8 the clear-when-full cache could empty itself between the two cards.
- **When a Build plan buys (bond reserve Step 4, Task 4c, US).** The ramp's brokerage sales (the bridge, and reserve money the
  retirement accounts cannot hold) are gains in `wd.taxableGainGross`, so the solver, the MAGI iteration and the ACA / IRMAA lines see
  them as before; nothing in the solver changes. What moves is when: with "Buy over" longer than the reserve, or "Start buying: Now",
  the sales fall in more (and earlier) working years, plus a possible top-up sale in the last working year. For a couple retiring years
  apart (the household retires when the later partner does) those years can be ones in which the earlier partner is retired and on the
  ACA, where the gain counts toward the premium credit's income: a plan can lose some credit it kept under the default window. The
  info tip says so. Under the defaults the window is today's (bit-identical).
- **Net sizing and the cap (bond reserve Step 5, US).** The plan is computed on the standard run, which reads `bondSizing` and
  `bondCapPct` (the reserve's targets, so the draws and the ladder's build sales they cause), so a plan made with either set differs
  from one made without; both plan fingerprints carry each key away from its off value (`'gross'`, 0; with a reserve), so a stored plan goes stale
  when they change. `bridgeNeed` (the conversion bridge check) still reads the bridge's gross spending.

## The stored plan and Optimize (Batch 5 step 4a, US V140)

Spec `docs/superpowers/specs/2026-10-25-b5-stored-plan-design.md` (sections 4.1-4.7), plan
`docs/superpowers/plans/2026-10-25-b5-stored-plan-4a.md`; figures in the Batch 5 notes of `docs/next-batches-plan.md` ("Batch 5
step 4a").

- **One plan shape** (`src/us/core/cliff-plan/plan-shape.js`). `makePlan(fields)` returns a plan with every key of `PLAN_KEYS`
  in this order: `intents, family, bracket, bracketFrom, orders, splits, levers, mult, orderPhases, conv` (defaults `{}`, `'none'`, then
  `null`; an unknown field throws), so every plan the engine sees (computed, held for a bracket, stored) has one hidden class
  (`solveRothConversion` reads `plan.bracket`, `apply` reads `plan.intents[age]` every year). `orders`, `splits`, `levers` and
  `orderPhases` are `null` in 4a; 4c fills `levers`, `orders` and `orderPhases` (below), 4d `splits`. The module also holds
  `PLAN_LEVERS` (`{ order: true, split: true }`, frozen; the levers with the withdrawal toggle on and Optimize's default, 4d D10;
  4c's `ORDER_LEVERS` had `split: false`), `orderPhasesOf(ctx,
  orders)` (the sorted distinct `phaseOf` of an order map's ages; `null` for `null` or no keys), `PLAN_LINE_IDS` (the line ids an intent can
  name), `PLAN_FAMILIES`, `PLAN_RETS`, `PLAN_KINDS`, `BRACKET_CANDIDATES` (moved here, re-exported by `run-projection.js`),
  `MULT_GRID` (`[0, 0.5, 1, 1.5, 2]`), `phaseOf(ctx, age)` and the stored plan's guard (`STORED_PLAN_KEYS`,
  `STORED_OBJECTIVE_IDS`, `isValidStoredPlan`, `migrateStoredPlan`; [inputs-and-ui.md](inputs-and-ui.md)) and `lineNameOf(id)` (a
  line's name in the summary and the row labels: moved out of `cliffPlanSummary`, same strings). `select(null)` (the user's bracket with no
  `mult`) still passes `null` as the plan: today's runs, byte for byte.
- **`mult`, the per-phase lambda multiplier.** `plan.mult` is `[m1, m2, m3]` or `null` (= `[1, 1, 1]`), by Partner A's age:
  `phaseOf` is 0 before 65, 1 from 65 until A's `rmdStartAge`, 2 from it. In `choose` only, `lambdaOf` passes the year's
  multiplier to `lambdaEstimate`, which returns `lambda = (SOLVER_LAMBDA_MULT * mult * rateSum) / 3` (exact for 1; `tauGain` is
  not multiplied; `LAMBDA_MAX` still clamps); `apply` and `off` never read it. The trace records the year's `lambda`
  (`planTr.lambda`, trace only; `tests/se_health.js`'s identity hash deletes it before hashing). `computeCliffPlan(ctx, { mult })`
  with a `mult` other than all ones runs every `choose` with it (the user's bracket's as `makePlan({ bracket: from, bracketFrom:
  from, mult })`) and returns a plan carrying it; `null` or `[1, 1, 1]` is today's plan.
- **`computeCliffPlan(ctx, { search = true, mult = null, objective = 'endValue', rankEvenly = false, tieBracket = null, offMemo =
  null, levers = null, noConvMemo = null })`.** (`levers`: the order and split levers, below; `noConvMemo`: the conversions-off plannings' memo, in the no-conversion candidate paragraph.) `objective` is a registry id (`objectiveById`; an unknown id throws): each measure gains `score` (its last key),
  the value for `endValue`, `cost === 0 ? 0 : -cost` for `lifetimeCost` (never `-0`), and `planCandidateBetter` /
  `bracketCandidateBetter` compare `score` (for `endValue` the value: unchanged). `rankEvenly` keeps the bracket by
  `bracketEvenBest(brackets, tieBracket)` (`solver.js`) over every bracket's best instead of the strict-win chaining from the
  user's bracket: the latest depletion, then the latest first home draw, then the top score, where every bracket within
  `max($1, 0.1% of |top|)` (inclusive) ties and the tie goes to `tieBracket` when it is among them, else to the lowest bracket
  (the kept bracket no longer depends on the setting: 3a's follow-up, spec decision 6). `offMemo` is a caller-owned `Map` keyed
  by bracket holding each bracket's `off` measure (it depends on neither `mult` nor the ranking); it is valid for one working copy
  of the inputs and one objective (the stored `score` is the objective's), and a kept `none` family's `intents` can be the memo's
  shared `{}` (never mutate a returned plan). `report.candidates` carry no `score`. The defaults give today's plan. The report
  always has `keptIndex` (after `kept`): the kept candidate's index in `candidates`; find the kept candidate by it, never by
  `family === report.kept` (with the order lever one family names several candidates).
- **The levers' keep rule** (Batch 5 step 4c, spec 7.3, A2, A11, A12; the split lever 4d, D9, D10). `computeCliffPlan(ctx, {
  levers = null })`: the effective levers are `levers` when `levers.order` or `levers.split` is true, else `PLAN_LEVERS` when
  `levers` is `null` and `inputs.withdrawalMixEnabled` is on, else none (a levers option with both off is no lever at all: the
  plan and report are byte-identical to toggle off). With no lever `select` is the 4b code and nothing below runs. With the
  lever, each bracket's `select` runs:
  - **stage 0**, today's lever-free selection unchanged (its `choose`, its `off` measure, shared and memoized as before, and its
    family subsets);
  - **stage 1**, the lever's `choose` (`makePlan({ ...base, mult, levers })`, `base` the held bracket plan or `{ bracket: from,
    bracketFrom: from }`), its family subsets through `apply` and its `all`, every one holding all its order intents
    (`sim.orderIntents`) and all its split intents (`sim.splitIntents`), or, with no cliff intent, the run itself as family
    `none`. Chained from stage 0's best. A lever run that records no order and no split adds no candidate (stage 0's selection
    stands, and its families are neither measured nor reported); one that records splits but no orders counts (4d);
  - **stage 2** (when the lever run recorded orders or splits), at the kept bracket only, after the bracket search has ranked
    the stage-1 bests (A11's fallback: a full planning of the TX gap household measured 273 ms with stage 2 at every bracket,
    174 ms after): the best lever candidate (the top: best among stage 1's, whether or not it beat stage 0) with its family and
    intents and (`stage2.ords`) each phase's orders alone with the top's splits (when the orders span two or more phases), then
    no orders with the top's splits (only when the top holds orders: a top with splits and no orders would re-run its own plan,
    4d's D9 amendment), then (4d, D9: only when the top holds splits) the top's orders with `splits: null`. A try is skipped
    when it would be `off`: no orders is skipped for family `none` with no splits, no splits for family `none` with no orders.
    The kept bracket's `brackets` entry is rebuilt from its final best.

  **The split lever's keep rule** (4d, D9; spec 8: one subset, with and without): stage 1 holds every split of the lever
  `choose` run, stage 2 adds the one no-splits candidate, and no other subset of the splits is tried. An empty `orders` or
  `splits` map is `null` in `measure` and so in every plan (Opus review I1: `isValidStoredPlan` requires `orderPhases` null
  exactly when `orders` is, so a splits-only Optimize winner carrying `orders: {}` would be dropped on load). Every lever
  candidate replaces the running best only on `planCandidateBetter`, whose `n` counts cliff intents, orders and splits (the
  measure's `ni` is the cliff count alone), so a tie keeps the plan with fewer orders and splits, and a tie with the lever-free
  best keeps it. The bracket rank (`keptBracketOf`,
  `solver.js`: `bracketCandidateBetter`'s strict-win chaining, or `bracketEvenBest` with `rankEvenly`) is not a total order, so a
  lifted bracket best can move the kept bracket to one with an earlier depletion or first home draw than toggle off's. Hence the
  **whole-plan check**, last (after stage 2): toggle off's kept bracket and best are ranked as today over every bracket's stage-0
  best (no new run), and the lever plan's kept candidate stands only when it is that candidate or beats it by
  `planCandidateBetter` (`leverPlanStands`); otherwise the returned plan and report are toggle off's (stage 0's candidates and
  bracket entries, the lever's report fields, `levers` set, `orders` null). So the whole plan never depletes or first draws
  on the house earlier than the toggle-off plan, by construction (A2; `order-lever.test.js`'s scan property and synthetic pair).

  **The order-only floor** (4d, Task 8; owner, 2026-10-26). With both levers (`lev.order && lev.split`, so `PLAN_LEVERS`) a kept
  split displaces that year's stay-under and changes the trajectory, so later order decisions differ and the joint planning can
  keep a plan below what the order lever alone keeps (Task 7's scan: 39 of the 384 two-return household-modes, worst -281,578
  nominal). The automatic planning (everything before the stored-plan guard) is the inner `automatic(lev, offMemo,
  stage0Memo)`, which returns `{ kept, best, cands, brackets, split }`, `split` true when some bracket's lever `choose` recorded
  a split. When it is, `computeCliffPlan` runs `automatic({ order: true, split: false }, memo, s0memo)` too: exactly 4c's
  planning (its family subsets, bracket rank, stage 2 and its own A2 check), sharing the `off` measures (the caller's `offMemo`, else one `Map` made for the
  pair before the first track) and each bracket's whole stage 0 (Batch 5 step 5, Task 6: `stage0Memo`, a `Map` keyed by bracket
  made for this one planning, as stage 0 reads `mult` and the objective; stage 0 reads neither the levers nor the track, so the second track
  starts from the first's stage-0 best and a copy of its candidate list, the measures shared and never written: a pure
  speed-up, every plan and report byte-identical on the 384 two-return household-modes; the `ctx.stats` run counters now count stage 0 once), and bumps
  `ctx.stats.plan.orderTracks`. The joint result stands only on a strict win,
  `planCandidateBetter(joint.best, orderOnly.best)` (a tie, including both tracks falling back to the same toggle-off candidate,
  goes to the order-only track); otherwise the plan and report are the order-only track's (`plan.levers` still the caller's
  copy, `splits` null, `keptSplits` 0). `report.leverTrack` (`'joint'` | `'order'`) is set only when both tracks
  ran. So the toggle-on plan never ends below the order lever's alone, by construction (`split-order-floor.test.js`, whose
  sweep over the grid's 384 two-return household-modes runs with `FIRE_SPLIT_FLOOR_SWEEP=1`). Toggle off, a levers option with
  `split` false and a toggle-on household with no recorded split run one track, byte for byte as before. The stored-plan guard
  runs once, on the surviving result. Cost: the order-only track is a second planning, less its stage 0, for the households
  that record a split (before Task 6's stage-0 share: SPLIT_H1 7 -> 17 ms against 4c; Task 7's worst household 248 -> 402 ms,
  outside the gate set; after it, Task 7's worst household's Optimize in Node 9.7 -> 7.8 s on lifetimeCost and 6.4-7.7 ->
  5.8-6.2 s on endValue, warm, cloud machine).
  The plan carries `levers` (a copy `{ ...lev }`, never the frozen `PLAN_LEVERS`: it can reach `state.storedPlan`), `orders`
  (the kept candidate's held orders or `null`), `orderPhases` and `splits` (the kept candidate's held splits or `null`); with the
  lever each candidate in the report gains `orders` (a count), `orderPhases` and `splits` (a count) after `intents`, and the
  report gains `keptOrderPhases` and `keptSplits` (a count; toggle off keeps the 4b shapes). Cost with the toggle on: one
  `choose` and up to two subset `apply` runs per bracket (beyond stage 0's, which since Task 2g can add the superset's `apply`), plus up to five `apply` runs at the kept bracket. `cliffPlanSummary`
  adds, after the cliff clauses, one clause from `plan.orders` and one per partner from `plan.splits`, each as runs of
  consecutive ages ("draw traditional before taxable at 60-63, 66; draw Partner A's traditional accounts first at 64-65, 67;
  draw Partner B's traditional accounts first at 62", A's before B's); "no steering" only when the plan has no intents, orders
  or splits.
- **The guarded comparison** (spec 4.3, owner decision 1). When `ctx.inputs.storedPlan` is set (and the guard is on), after the
  automatic selection `computeCliffPlan` runs `apply` on `storedPlan.plan` once (same `ctxFor`, measured like every candidate) and
  asks `storedPlanVerdict(stored, auto)` (`solver.js`; both scores on the stored plan's own `objective`): `'depletes'` if the
  stored plan depletes earlier, else `'home'` if it first draws on the house earlier (null = never = latest), `'better'` if later
  on either, then, with `tol = max(1, 0.001 * |stored.score|)`, `'better'`, `'score'` or `'tie'`. `'better'` and `'tie'` use it:
  the returned `plan` is `storedPlan.plan` itself, else the automatic plan. The report keeps the automatic plan's fields
  (`candidates`, `kept`, `brackets`, `keptBracket`) and gains `stored: { used, reason, depletedAge, homeDrawAge, value, cost,
  bracketHonoured, converts }` (`bracketHonoured`: `plan.bracketFrom === rothConvBracket`; otherwise its intents run at the
  setting; `converts`: `conversionsInPlan(inputs)`, conversions on and a conversion age of Partner A inside the plan); with
  no stored plan the report has no `stored` key. The light render compares with the user's-bracket plan, the deferred pass with
  the searched one (a `lifetimeCost` plan can lose and win again: one switch). `cliffPlanSummary` of a used stored plan starts
  "Applied plan: ", skips the "not used" family clauses and adds " Conversions: the applied plan uses the X% bracket." only when
  the plan converts (`converts`) and the bracket is honoured and differs from `bracketFrom` ("Applied plan: no steering." with no
  intents). Every planning path
  (render, `planForState`, its cache, comparison swaps) gets the winner with no store-layer special case; `storedPlan` is in the
  state's JSON, so the plan keys already cover it. Cost: one `apply` run per planning, only with a stored plan.
- **`optimizePlan(ctx, { objective = 'endValue', levers = PLAN_LEVERS, sizedTrials })`** (`src/us/core/optimizer/plan-search.js`; engine,
  context first, no store import). `levers` goes to every search planning (Batch 5 step 4c, A8, and 4d, D10: the order and split
  levers run in the search with the toggle on or off; `{ order: false, split: false }` is the 4b search); candidate 0 stays `plan(inputs)`, the
  automatic plan, which follows the toggle. `optimizePlan` makes one `noConvMemo` `Map` per call and passes it to every search planning, so the nested conversions-off plannings run once per working copy (`ctx.test.noConvMemoOff`, a Vitest-only seam, switches it off to compare). An applied plan's order years run even with the toggle off, since `apply` reads `plan.orders` regardless. One working copy `{ ...ctx.inputs, storedPlan: null }`; every
  planning and run gets a `newRunContext` from `ctx`'s fields over it (through `runSourceFor`: standard mode with no tax factors, or under a market scenario its mode and tax factors). Candidates: `base`, the
  copy's automatic plan (candidate 0); `current`, a valid stored plan run through `apply` on the copy (`inUse` by
  `storedPlanVerdict` on its own objective); the search: from `[1, 1, 1]` (a `rankEvenly` planning, `tieBracket` base's bracket,
  one `offMemo` per call), up to 3 passes over the phases the plan reaches (some A age in `ageA .. ageA + years`), each trying
  every other `MULT_GRID` value per phase and keeping a strict win, each planning with the sizing pass off; then the sized trials
  (Batch 5 step 5, Task 4; below, "Optimize" under the whole-run sizing pass), whose best replaces the unsized best. Rank (`rankBetter`): nothing earlier than `base` on depletion
  or the first home draw, then later depletion, later home draw, then a score higher by more than `max($1, 0.1% of
  |best.score|)`; in the order base, current, search, a strict win replacing. `gain` (today's dollars, `gainInTodaysDollars`) is
  the winner's `apply` run against what runs today (`current` when in use, else `base`; so a stored plan not in use that wins
  is measured against `base`). `current` also carries `bracketHonoured` and `converts` (as `report.stored` has them). Result: `{ plan,
  mult, objective, measure, base, current, gain, plannings, winner ('base' | 'current' | 'search'), report, trials, sizedCount }`
  (`report` is the winner's planning's, else base's; `trials` every unsized search planning's `{ mult, measure, sized }`, `sized`
  null or the sized re-planning's `{ measure }`; `sizedCount` the sized re-plannings); guard off: `plan: null`, `sizedCount` 0. The
  winner's `apply` run reproduces `measure` (a unit test). 14 plannings when nothing wins (base, which runs the sizing pass when it applies, the `[1, 1, 1]` start, 4
  per searched phase), more when a pass changes something, plus `sizedCount`; trials are not memoized by `mult` (pass 2 repeats pass 1's).
- **The plan card** (`src/us/ui/results/plan-optimizer.js`, replacing the multi-lever card's UI in V140; the multi-lever search
  itself was deleted in V149): `searchPlan(objective)` runs `optimizePlan(storeRunContext(state))` (the end-value goal's Search
  always passes `DEFAULT_OBJECTIVE_ID`, the end value; the two history goals run their own job, below; `searchPlan` keeps the parameter for the hook), then
  the "with" and "without" rates on the working copy through `storeRunContext(copy, { plan, planMode: 'apply' })`,
  `runHistoricalCyclesWith` and `monteCarloSummaryWith(ctx, mcPathCount)`. Apply is offered on a search win that gains more than
  $1 (`applyGateOpen`), lasts longer, or first draws on the house later (also on a win of a stored plan the guard does not use:
  Apply re-stores it under the searched objective; the plan line then describes the stored plan only), and refused when the inputs or the tax year changed since the search
  (`searchedFor`, `'<tax year>|<fingerprint>'`; every render also hides a drawn result's Apply and says "Your inputs changed
  since this search; search again." until the inputs are back to the searched ones). The result also carries `storedObjective` (the applied plan's objective when the search ran), which picks the legacy line "The automatic plan does at least as well on after-tax end value ..." for a `lifetimeCost` plan in use. Apply, Clear, the status line and the fingerprint: [inputs-and-ui.md](inputs-and-ui.md). The flat-bracket card names "the applied plan" when `report.stored.used`.
- **Hooks** (`src/us/ui/install-test-hooks.js`): `__test_optimizePlan(objective)` (the card's search, drawn into the card; still takes `'lifetimeCost'`: the UI scripts make a legacy stored plan with it; a JSON
  copy of the result with `rates`), `__test_applyStoredPlan(result)` (default the card's last search; `false` when refused),
  `__test_clearStoredPlan()`, `__test_planOptimizerCard()` (what the card shows, and `ms`: the last Search's wall time, search and
  rates). The Vitest helper mirrors the search as `usOptimizer(w).optimizePlan(objective)` (`tests/unit/helpers/us-plan.js`, no
  rates or DOM). `tests/plan_mult_table.js` prints the lambda table.
- **The history goals (Optimizer plan quality Part 3, US V235)**; spec `docs/superpowers/specs/2026-12-08-history-ranking-design.md`, decisions D1-D27 in `docs/reference.md`, "Optimizer plan quality, Part 3". The card has three goals again: the end value (above) and two that rank plans on every historical start year, `histSurvive` (most start years that never run out, then the worst 10% of end values, then the median) and `histWorst` (worst 10% first). A history plan can be stored too: the ids are `HISTORY_OBJECTIVE_IDS` (`plan-shape.js`), which `isValidStoredPlan` accepts beside `STORED_OBJECTIVE_IDS`; they are not in `US_OBJECTIVES`, so not in `STORED_OBJECTIVE_IDS`. **The bond settings were off from bond reserve Step 0 (2026-12-10) to Step 6 PR 2 (2026-12-15, V243), and are searched again:** `searchedFields(inputs, bonds)` adds `bondYears`, `bondGlideYears` (Step 2), `bondTradPct` and `bridgeBondYears` only when `bonds` is true, and `historySearchSteps` takes `bonds` (the card and the scan pass nothing or `bonds: true`; `false` is for tests and the scan's `--search-bonds-off`), both defaulting to `HISTORY_BOND_SEARCH` (`true` since Step 6 PR 2). So a history search tries the reserve's size and glide, the split, the bridge and turning conversions off, and re-ranks Optimize's trials. The trigger, the sizing and the cap are never searched (S1): every candidate runs with the user's own. See "Reserve shapes (Step 6 PR 2)" below. The glide to stocks (`bondGlideYears`, bond reserve Step 2) is one of the switched-off bond settings: `searchedFields` lists it right after `bondYears`, and the search tries the two as one pair (`bondPairsFor(inputs, at)`: a 0-year reserve with the user's own glide, then every size above 0 with every glide, values `[0, 5]` plus the inputs' own; spec `docs/superpowers/specs/2026-12-12-bond-reserve-step-2-glide-design.md`, "The history search"), so the outcome depends on the pair order. A held plan's glide is searched too (bond reserve Step 4, H7), behind the same switch. Why they were off: `docs/reference.md`, "Optimizer plan quality, Part 3", "Bond settings off"; spec `docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`. Why they are on, and the near phase and the card: `docs/reference.md`, "Bond reserve Step 6 (PR 2): the US search and card"; spec `docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md`, "PR 2".
  - **Reserve shapes (bond reserve Step 6 PR 2, US V243; plan `docs/superpowers/plans/2026-12-15-bond-reserve-step-6-pr2-search.md`, O1-O6).** The result gains `floor`, `shapes`, `near`, `next` and `nearRef`.
    - **The owned-bonds floor** (`bondFloorSteps(ctx, inputs)` / `bondFloorOf(ctx, inputs)`, N6, O2): with Build, a reserve above 0 and a `bondNow*Pct` above 0, the smallest size in the size list (`SEARCH_VALUES.bondYears` plus the user's own, above 0) at which one standard run (`planMode 'off'`) holds every owned bond as reserve or bridge (`ownedAbove` summing to at most $2); the user's own size when no listed size does (never forced to 8); 0 otherwise. `bondPairsFor(inputs, at, floor)` drops the sizes below it (the 0-year pair only at floor 0), and the single-field `valuesFor('bondYears')` path too; candidate 0's own shape is exempt. Known limits: it is measured at the user's own bridge (the bridge is searched without a floor) and ignores the cap (the placement is uncapped).
    - **The near phase** runs after the coordinate passes, outside `HISTORY_BUDGET` (O4): it ranks every (size, glide) shape at the winner's other settings (the automatic plan at each; all memo hits when the passes converged) and sets `near` (eligible and not materially beaten by the reference; the winner's own shape always) and `next` (the best eligible shape outside `near`, in the planner's fine order, a tie in list order; null when every shape is near). It is skipped on a budget hit (`near: []`, `next: null`) and when no bond field is searched. The reference `nearRef` is `{ kind, stats }`: the point at the winner's shape, kind `'winner'` when the winner is the automatic plan, kind `'auto'` (the automatic plan at the winner's settings) when it is an applied plan or a re-ranked trial plan (O3, revised 2026-12-15: a second shape is named in 41 of 96 draw searches instead of 21). The near rankings count in `allSurvived`. After the re-rank picks a trial plan the shapes are classified again (no new runs).
    - **O6:** a shape in the near phase that materially beats the winner becomes the winner (as one more pass would) and the shapes are classified again; it never fired in the 192 measured searches (the winner and ranked count equal main's bond-on search in all 192).
    - **The card** (`plan-optimizer.js`, `shapeLines(r)` with `shapeText` / `nextText`): "These reserve shapes held up about as well in market history on the goal '<goal>': <pairs>." (or "This reserve shape held up best ..." for one), "Your current reserve is one of them." / "It is your current reserve.", the next line ("The next shape, <shape>, <ran out in N more of the n histories | fell short in N more years across the histories | had a worst 10% / median end value about P% lower>", from `historyDecidingKey(ranking, nearRef.stats, next.stats, true)`, with "(each shape checked with the automatic plan at these settings)" when `nearRef.kind` is `'auto'`), the line "The starting reserve is a general shape; on this goal your plan did as well without one." for a winner of 0 years from a reserve above 0, and an Apply note ("Apply sets <shape>; the other shapes held up about as well ... under Retirement bonds"; a held plan's reads "Apply moves your reserve to stocks over G years; ..." or, at a glide of 0, "Apply keeps your reserve for life; ...") only when more than one shape is near and Apply changes the size or glide. A held plan's shapes are the glide alone ("your 4 years moved to stocks over 5" / "kept for life"). The line "Every market history lasts with these plans." lost its "so both history goals rank the same way" tail. No "optimal", "best for you" or "recommended". Known limits, measured: `next` is absent in 25 of 192 searches (more on `histWorst`, because the eligibility rules (histWorst's worst-10% floor against the current plan, the deterministic guard) leave few other shapes), and no scan household sets the bond sliders, so the floor is exercised only by the unit cases (`tests/unit/us/history-search.test.js`).
  - **Search** (`src/us/core/optimizer/history-search.js`, `historySearchSteps(ctx, { ranking, budget, reRank, fields, bonds })`; with `bonds` off (the default, Step 0 above) only `rothConvEnabled` can be searched; engine, never a store import, no `contextFor`: contexts are built as `optimizePlan` builds them, D6). Candidate 0 is what runs today: the applied plan when the guard uses it (`'current'`), else the automatic plan at the current settings (`'auto'`); candidate 1, the automatic plan at the current settings, is ranked only when the applied plan is candidate 0. Then up to 3 coordinate passes over the searched settings (`searchedFields`, in this order: `bondYears`, `bondGlideYears` (bond reserve Step 2; tried with `bondYears` as one pair through `bondPairsFor`, never on its own), `bondTradPct`, `bridgeBondYears`, then `rothConvEnabled` (tried the other way, only while on); `bondTradPct` only with traditional money and Roth money or conversions on, D19, and not while the incumbent holds no retirement bonds; `bridgeBondYears` only when a partner retires before 59 1/2; while `bondStart === 'held'` (D22) only `bondGlideYears`, alone and only with `bondYears > 0` (bond reserve Step 4, H7: how to get rid of bonds already held; the size, the split and the bridge are facts), which the pass loop runs as a single setting since the size is not searched). `SEARCH_VALUES` holds the values a numeric setting is tried at (`bondYears` 0, 2, 3, 5, 7, 8; `bondTradPct` 0, 50, 100; `bridgeBondYears` 0, 2, 4, 6; `bondGlideYears` 0, 5; plus the inputs' own value). Each candidate is the automatic planning of its settings (memoized per settings point), run on every start year by `historyOutcomeSteps` and summed up by `statsOf` (`history-rank.js`); it must not run out or draw on the home earlier than its own planning base and candidate 0 (`deterministicOk`), and `historyBetter` compares it with the incumbent: a **material** comparison (3% of the incumbent, at least $1,000 for the worst 10%) when the settings differ, the planner's **fine** tolerance when equal (D9, D10), and `historyFloorOk`, so nothing ends below candidate 0 on the ranking's first key (D11). The budget (default `HISTORY_BUDGET` = 100 history runs) stops only the settings passes; the re-rank always finishes (D12). The re-rank (`reRank`, default on) runs `optimizePlanSteps` at the winning settings and ranks each distinct eligible trial plan, so a winner is `'current'`, `'auto'` or a `'trial'`. The result's `isNow` says the winner is candidate 0 (what runs today); the card reads it for an `'auto'` winner that changes nothing (below).
  - **`optimizePlanSteps(ctx, opts)`** (`plan-search.js`) is the old `optimizePlan` body as a generator that yields `{ kind: 'plan-next' }` before each planning and `{ kind: 'step' }` after; `optimizePlan` drains it, so its result is unchanged. Its trials now carry `plan` **and `report`** (a `'trial'` winner needs its planning report for `cliffPlanSummary`); this makes the end-value `lastPlanSearch` result bigger (every trial's report is kept in it). The history search's `done` and `estimate` count candidate plans, not steps (D7). The result has `status: 'ok'`; the early statuses `'scenario'`, `'off'` and `'noHistory'` return before any planning, with null or empty fields, and every result carries `searched` (the fields it searched, in order; `[]` for an early status).
  - **Freshness (D1, D4, D14, D16).** A history plan stores `madeFor`, `historyPlanFingerprint(inputs)` (`src/us/core/cliff-plan/plan-fingerprint.js`, D2: the plan fingerprint's JSON re-serialized with sorted keys at every depth, on the inputs as the engine sees them, not normalized; includes `marketScenario` and `ssLateStartEnabled`, D27; `bondsFromRetirement: true` where `workingYearBondsChanged(inputs)`, since US V313: the bucket order stopped buying bonds in working years, so a plan made before must go stale (a reserve, a partner still working, and not a Build plan that buys from now); the end-value plan's fingerprint has that key only under a bonds-first market scenario). In `computeCliffPlan`'s stored-plan block, `historyPlanVerdict(stored, auto, fresh)` (`solver.js`) returns `'stale'`, `'depletes'`, `'home'` or `'kept'`; there is no score test. A stale plan skips its `apply` run and reports `stored = { used: false, reason: 'stale', ... }`; "used" is `better`, `tie` or `kept`. Every variant planning (guidance moves, a non-current claiming cell) has other inputs, so it drops the plan, and its figure includes the switch to the automatic plan, which is what Try or Apply does (D17); `claim-text.js` says so for a history plan. `fnv1a32` moved to `src/shared/core/format/hash.js` (D3).
  - **The card** (`plan-optimizer.js`): `historySearchSteps` runs in 30 ms slices on a JSON copy of the state, keyed on `currentYear|historyPlanFingerprint(state)|<the stored plan's JSON>` (D21, D23; the stored plan is in the key because the fingerprint leaves it out and an edit is in place, so a Clear, or an undo of the applied plan alone, drops a job and makes a drawn result stale; `madeFor` stays the bare fingerprint, D2; the key is memoized on the state's JSON and the year), with a progress line, Stop (drops the job, "Search stopped.", D8), parking while the card is closed and the same `guidanceHeld()` hold as the claiming card. The Monte Carlo rates run in their own slice. The table shows "This plan" against "Now" in today's dollars. Apply (`applyHistoryResult`) is one `applyEdit('Applied plan', ..., { toast: true })` that sets the changed settings, then `madeFor`, then `storedPlan` (null for an `'auto'` winner); it is refused when the inputs changed, under a scenario, during a move preview, or when the inputs hold values the planner rounds on save (D25). An `'auto'` winner that changes nothing only clears the applied plan, so Apply reads "Clear the applied plan →"; when that plan is not in use (stale or beaten, so the winner is candidate 0, `isNow`) the summary says "Your applied plan is not in use on these inputs; the automatic plan ranks best. Apply clears it."; with no applied plan the same winner says "Your plan already ranks best on this goal." with no plan text and no Apply, as a `'current'` winner does. Under a scenario the history goals are disabled with a note and the status line says the plan is not used (D14, D24); an end-value Search while a history plan is in use measures it on the end value and, when the search does not beat it, offers no Apply (D18).
  - **Failed years (bond reserve Step 1, PR D, US V237; spec `docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`, O3 and O5).** `historyOutcomeSteps` also returns `failedYears`: for each depleted start year, the years from its first short year to the plan's end, summed over all start years (`statsOf` carries it; `history-search.js` passes it on to the stats the card reads). The key orders are `histSurvive`: survived, **failedYears**, worst 10%, median; `histWorst`: worst 10%, survived, **failedYears**, median (`keysOf` in `history-rank.js`). Fewer is better. The material rule (`historyBetter(..., true)`, used to adopt a change) needs at least max(1, 3% of the incumbent's) fewer; the fine rule (the re-rank) takes any difference. **Small counts (O3):** below 34 failed years the margin is 1, so one fewer failed year decides a settings change under `histSurvive`. **O5:** under `histSurvive` a plan may win on the worst 10% with a few more failed years, when survived is equal and the extra is below the margin; the card's summary names the key that decided (`historyDecidingKey`, which `historyBetter` is built on, so the text cannot drift from the rule): "it wins on the worst 10%" or "on the median end value" (below 90% surviving the worst 10% is 0 for both, so the median decides), with ", within the margin the search allows" when failedYears comes before that key in the ranking's order (always under `histSurvive`; under `histWorst` only before the median), and no clause when neither of those two decided. Where the key changed a winner in the measuring set, it lowered failedYears by 2-6 and the worst 10% with it (`docs/reference.md`, "Bond reserve Step 1"). **The card** adds a row "Years short, all histories" under "Histories that last" (the plan's and now's `failedYears`, `0` when every history lasts), and the `histWorst` note reads "...ranked by how many do, then by the years they fall short".
  - **The measuring households and script.** `tests/unit/helpers/draw-households.mjs` holds 48 synthetic households (draw rates 3.5, 4, 4.5 and 5%; renters and owners; retiring now, in 3 and in 5 years; single and couple; `bondYears` pinned at 5) with calibrated balances as literals; `tests/history_draw_scan.mjs` (plain Node, `--conditions=us`) runs each through `historySearchSteps` with `bonds: true` under both rankings and prints the winners' settings, the plain history view at 0, 2 and 5 bond years, and a summary by `bondYears`; `--calibrate`, `--at`, `--json` and `--compare` are described in `test-inventory.md`. It is a bench, not part of `npm test`; Steps 2-6 report against its recorded figures.
  - **Hooks** (D13): `__test_optimizePlan(objective, levers, opts)` with a history id runs the job to its end synchronously and returns a JSON result (`opts` is `{ budget, reRank, fields }`, for tests); `__test_flushHistorySearch()` finishes a started job; `__test_stepHistorySearch()` runs one slice as its timer would (to see the "Checking n of about m plans" line); `__test_setHistorySearchOpts(opts)`; `__test_planOptimizerCard()` also returns `goal`, `goalsDisabled`, `goalNote`, `progress`, `stopShown`, `searchDisabled`, `pending`, `ratesShown`, `historyRows` and `applyLabel`. `tests/unit/us/ss-survivor.test.js`'s "one formula" scan allows `cliff-plan/plan-fingerprint.js`, which only names the survivor keys it leaves out.
- **Search deeper (US V270)**; spec `docs/superpowers/specs/2026-12-23-deep-search-design.md`, plan and figures `docs/superpowers/plans/2026-12-24-deep-search.md`. A box on the card (end-value goal only, off by default, never the automatic plan) that improves Optimize's plan a few years at a time.
  - **Engine** (`src/us/core/optimizer/deep-search.js`, `deepSearchSteps(ctx, { levers, moves, passes, budget })`, a generator; `deepSearch` drains it): runs `optimizePlanSteps` unchanged, yields its result once (`{ kind: 'optimized' }`, what Stop offers), then the **polish**: up to `DEEP_PASSES` (4) passes of five moves over the plan's years (one stay-under, two neighbouring ones, one conversion target, a run of targets, order and split), each trial one `apply` run, at most `DEEP_RUNS` (2,500) trials. A trial replaces the plan by `greedyAccepts` (never an earlier run-out or home draw).
  - **Refusals:** a trial is dropped when a stay-under it names is not met or a line target falls (`lineFell`, shared with `computeCliffPlan`), or when its **lifetime spending is below Optimize's plan's** (`lifetimeSpending`; owner ruling: with guardrails a plan could otherwise win by spending less). A year Optimize's own plan names and misses is not held against a trial. Orders and splits no year followed are removed at the end; when that changes the run, the polish is dropped.
  - **History check:** the polished plan and Optimize's plan both run on every full historical start year (`historyOutcomeSteps`); `historyHolds` decides: at least as many survive, and neither the median nor the worst 10% is over 0.1% lower. It does not look at the years short or at single start years, so the texts claim only those three. Failing it, the result is Optimize's plan. `deep.outcome` is `'better'`, `'history'` or `'none'`; the card adds `'stopped'`.
  - **The result** keeps `optimizePlan`'s shape plus `deep`. A `'better'` winner is `'search'` with `report: null`, because no planning made it: the card describes the plan itself (`polishedSummary`) and hides the multipliers line. It is stored and guarded as any end-value plan. The card runs it in the same sliced job as the history goals (`startJob`), disabled with a reason under a market scenario and when no start year holds the whole plan (`fullStartsOf`).
- **Step 4b, the gains-capped stay-under (US V141)**: a year over an ACA or IRMAA line only because of investment gains gets a
  stay-under that caps the taxable sale (`takeStockTaxable`, `wd.cappableGain`, `natGain` in `choose`; owner ruling R0 (c), no
  free-money bound), and `planCandidateBetter` never keeps a family that first draws on the house earlier (decision 9). The
  paragraphs it updated are above, in "Per-year solver and the cliff plan" (the primitives, `underEligible`, the keep rule); the
  figures, rulings and follow-ups are in the Batch 5 notes of `docs/next-batches-plan.md` ("Batch 5 step 4b").

## Per-year conversion sizing: the plan's `conv` and `apply` (Batch 5 step 5b piece 3, Task 1; on since V148)

Spec `docs/superpowers/specs/2026-10-24-b5-conversion-sizing-design.md` (B0 authoritative, B6), plan
`docs/superpowers/plans/2026-10-27-b5-piece3-conversion-sizing.md`. This section covers the plan's field, the resolver and `apply`;
`choose`'s sizing and the plan search (the whole-run pass) follow in the next sections.

- **The switch.** `ctx.test.convSizingOff` (`NO_TEST` false; `storeRunContext` copies `testHooks.testConvSizingOff`, `false`: sizing
  ships on since the switch-on commit, V148, 2026-10-29). With it set, `apply` ignores `plan.conv` and the run is the unsized one
  byte for byte (C6). A Vitest test that needs the unsized plan turns sizing off with `testHooks.testConvSizingOff = true` before
  `w.ctx()` (or the planning call); a browser test with `__test_setConversionSizing(false)` then `__test_refreshCliffPlan()`. The next `NO_TEST` field, `convRunBudget` (null: the
  pass's `CONV_RUN_BUDGET`), is set only by Vitest, through a context built by `newRunContext` with `{ ...ctx.test, convRunBudget }`;
  `storeRunContext` always passes null. Then `sizedTrials` (null: `SIZED_TRIALS`), is Optimize's `k` (below), copied by
  `storeRunContext` from `testHooks.sizedTrials` as `convSizingOff` is.
- **`plan.conv`** (the last of `PLAN_KEYS`, default `null`: no sizing) is a map from Partner A's age to a target: `'none'`, a flat
  bracket `'b10'`..`'b35'` (`BRACKET_CANDIDATES`), or exactly `{ id, ret, side }` (keys in that order; `id` in `PLAN_LINE_IDS`,
  `ret` in `PLAN_RETS`, `side` `'under'` | `'over'`). `isValidStoredPlan` checks it (`convOk`); a malformed `conv` drops the stored
  plan, not the state, and so does an empty map (`{}` is `choose`'s sentinel, never a plan's: a plan's empty `conv` is null, as an
  empty `orders` or `splits` is; Fable M-1).
- **The resolver** (`src/shared/core/withdrawals/conversion-targets.js`, pure): `resolveConvTarget(target, { lines, preMagi,
  preMagiA, preMagiB, shareA, convertible, bracketTop })` gives `'none'` 0, a bracket `bracketTop(pct)` capped at `convertible`, a
  household line `magi -/+ 1 - preMagi`, a per-return line `(own -/+ 1 - preMagiX) / shareX` (`shareX` is `shareA` for A,
  `1 - shareA` for B); a line not in `lines` (by `id` and `ret`), a return with no share or an amount `<= 0` gives `-1` (not
  carried), else the amount capped at `convertible`. `convLineTargets(lines, lineIds)` lists the line targets a lines list offers
  (`acaFloor` `'over'`, every other id in `lineIds` `'under'`; the US passes `PLAN_LINE_IDS`, so `senior` / `ctc` are not targets, C2).
- **`apply`** (`run-projection.js`): `planConv` is `plan.conv` in `apply` with `convSizingOff` false (as shipped), only when the
  plan was made for the current bracket setting (`plan.bracketFrom === rothConvBracket`, as `solveRothConversion` honours
  `plan.bracket`; R5 I-1): a variant at another setting (the flat-bracket card's trials, a stale applied plan) runs unsized, so the
  card's other rows are their brackets' own unsized runs and the user's row is the dashboard's run. `choose` needs no such gate
  (computeCliffPlan makes its plans with `bracketFrom: from`). A year's target `convTarget` is set at
  the year's start when `planConv[age]` is set, the year is in the conversion window (enabled, `rothConvStartAge..rothConvEndAge`)
  and the age is not exempt (`convExempt(ctx, age)`: in `ctx.overrides.rothBracketByAge`, or `ctx.overrides.rothAmountByAge`; C8). It is phase state, held for the year (no record restores it; nothing goes into
  `scalarSnapshot`); `convFell` is reset at each pass start; `convDone` is declared for `choose` (Task 2). In the conversion block a
  sized pass sets `estUsed`, builds the lines only for a line target (`convLinesAt(preMagi, preA, preB, hi)`: `magiThresholds` with
  `irmaa: { filing, a: medA, b: medB }`, the two-year growth, `lo: preMagi` and `hi`; `apply` passes `hi` Infinity, a choice
  offering candidates inside the reach passes `preMagi + convertible`; the guard's own call
  at the phase end cannot be reused, it reads `inYrA` / `inYrB`, known only after the conversion), and resolves the target with
  `bracketTop = (pct) => solveRothConversionTop(ctx, profile, convertible, year, pct, estTrad, estGain)`. On `-1` it converts
  `solveRothConversion` at `min(convertible, magiSafeRoom)` with `estTrad` below it (the bracket conversion under today's ceiling:
  the user's bracket, or the plan's searched one) and sets `convFell`. A line above `preMagi + convertible` is found (no upper bound in `apply`) and the
  resolver caps the conversion at the convertible balance (B6). The fill clamp still
  applies after either branch; a stay-under trial still converts nothing.
- **The plain fill counts the year's draw** (Batch 5 follow-ups S1, spec 4.1; US V151). `solveRothConversion(ctx, profile,
  maxAvailable, yearIndex, ageKey, drawBelow)` passes `drawBelow` to `solveRothConversionTop`; its two call sites in the year loop,
  the plain branch and the `-1` fallback above, pass the pass's `estTrad`, the estimate `bracketTop` already passed. So every path
  through the fill (the flat bracket, the plan's searched bracket, the bracket card's trials, the fallback, `choose`'s bracket
  target, which is the phase's own `conversionAmount`) fills ordinary income, the year's discretionary traditional draw included,
  to the bracket top: a year drawing $180k from traditional converts nothing at 10%. `choose`'s `'b10'..'b35'` candidates already
  priced at the realized `drawTrad` (unchanged); the test-only `rothAmountByAge` keeps its meaning, and under a `rothBracketByAge`
  override the fill counts the draw too. *What is in `otherA/B` and what is `estTrad`* (re-checked on bd7ea0b): `buildTaxProfile`
  (`src/us/core/income/year-stages.js`) puts the wages, pensions, streams, lumps, self-employment, `rmdA/B` (which hold the 72(t)
  payments: `rmdA - sepp72A` is the RMD part) and the scheduled inherited draw (`inheritedA/B`) in `otherA/B`; the inherited
  last-resort estimate is `profile.inhEstA/B`, which the fill adds separately; `estTrad` is only the discretionary draw (spending,
  tax and premium paid from traditional money). Nothing is counted twice or left out, and two-return and survivor years read the
  same fields. *The iteration:* the plain fill sets `estUsed` whenever it runs (a non-zero bracket and something to convert), so the
  year iterates with no ACA premium and no finite ceiling, and `convReadEst` marks a pass whose conversion read `estTrad`: the secant
  step, the kink jump, the IRMAA tier holds and the forced-pick tie (an exact overpay tie goes to the smallest-drift pass in any
  such year, not only a sized one) are in [magi-iteration.md](magi-iteration.md). *Stored plans* applied at V140-V150 run under the
  new fill silently (spec 4.5, owner-accepted, no compatibility code), and since the superset candidate (above) the guard's
  `storedPlanVerdict` can read `'score'` for a plan it read `'tie'` before.
- **The fill counts the year's investment income and gains** (US V232). `solveRothConversionTop(ctx, profile, cap, yearIndex,
  bracketPct, drawBelow, gainsBelow)` adds `profile.invOrd` (non-qualified dividends, bond and cash interest: ordinary income, as
  `taxFor` counts it) to the fill's other income, and the year's gains (`gainsBelow`, plus `profile.invQual` and a lump year's
  `lumpGainA + lumpGainB`) to the provisional income that sets taxable Social Security only, never to the ordinary total. Each is
  added only when non-zero (as `drawBelow`), so a year without them gives the same doubles. Every engine caller passes the gain
  beside the draw: the pass's `estGain` beside `estTrad` (the sized `bracketTop`, the plain fill, the `-1` fallback, both held-kind
  probes), and `choose`'s `bracketTop` the realized `gain` beside `drawTrad`. Before V232 the fill saw `invOrd` (and the Social
  Security it makes taxable) as room and converted past the bracket top. Two separate filers stay priced as one combined return
  against one single bracket (as before); `taxFor` gives each return half of `invOrd` and the gains and its own lump gain, so loading
  them on the one return under-fills such a couple further (the safe side). `gainsBelow` defaults to 0 (the pre-V232 fill). The pass loop needs nothing new:
  `estGain` is already a carried estimate and in the convergence test (the secant step still moves only `estTrad`; a year whose
  fill moves with the gain converges on the plain step, `tests/unit/us/conversion-fill-income.test.js`).
- **Counters and the row.** At the kept pass of a year with a target: `planStats.convYears`, and `convApplied` or `convFellBack`
  (`convYears = convApplied + convFellBack`). The row gains `convChoice` (only on such a year's row): `'no conversion
  (tax-aware)'`, `'the top of the 12% bracket'`, `'just under IRMAA tier 2'`, `'just over the ACA credit floor'` (with
  `" (Partner B's return)"` for a per-return line), or `'the bracket conversion (target not reachable this year)'` when the kept pass fell
  back. A per-pass resolution means a year whose early passes carried a line and whose kept pass did not is not bit-identical to
  the unsized year (the conversion is; `tests/unit/us/conversion-apply.test.js` (h)): on a fallback only the amount, the bracket
  conversion, is reproduced, not the whole unsized year (Fable M-5). Measured (2026-12-17, household N of
  `tests/unit/us/conversion-line-fell.test.js`): a Medicaid line at 58 that fell back converted 0 as the plain year does, but the
  year converged at another MAGI point and the end value differed by $100.33 from dropping the entry. So no planning step keeps a
  fallen line and no step can drop one afterwards without re-measuring: a trial whose own run leaves any line entry of its `conv`
  fallen back (`lineFell` in `computeCliffPlan`, a scan of the trial's rows) is never accepted, by the pass's walk, its all-none
  candidate or the refinement sweep (plan `docs/superpowers/plans/2026-12-17-no-fallen-line-targets.md`, US V251). Before it, the
  walk accepted such a trial whenever the fallen run beat `cur` by more than $1, in every start-search mode; the summary then named
  a line the year never followed, and a historical or Monte Carlo path where the line exists would follow the line instead.

### `choose`: the choice at the bracket phase and the sized phase (Task 2)

- **When.** `choose` with `plan.conv` non-null (the sentinel `{}`) and `convSizingOff` false (`convChooseOn`), in a year inside the
  conversion window whose age is not exempt (`convChoose`). At the end of the year's first phase (the bracket phase: the natural year
  as today), before the order stage (`trialIdx < 0 && !orderRun && splitRun === 0 && !convDone`), once (`convDone`), when
  `convertsThisYear` and the convertible balance is above 0.
- **Prices**, at the bracket phase's realized draws (`drawTrad = traditionalGross - conversionAmount`, `gain = taxableGainGross`):
  the pre-conversion MAGI in the form of `irmaaAt`'s (`magiBase + drawTrad + gain`, the inherited form with a ledger), each return's
  from `returnMagis`; `tax(c) = taxFor(ctx, profile, gain, drawTrad + c)` with `profile.conv = c` and `profile.medicalExpense` at
  `premium(c)` (both restored from the saved doubles); `premium(c) = costAt(drawTrad + c, gain, pairA, pairB, inhRealA, inhRealB)`;
  `irmaa(c) = irmaaAt(...)` with the same pair. Year 0 without `irmaaPriorKnown`: `seStand0` around each `costAt`, then the year-0
  history doubles restored. The PA / RI 401(k) conversion fractions are not re-derived per candidate (C7).
- **Candidates:** the bracket target (target `null`, the phase's own `conversionAmount`), `'none'`, `'b10'`..`'b35'` at distinct
  amounts (`solveRothConversionTop` with the realized `drawTrad` and `gain` below), one per `convLineTargets` entry over the lines
  `convLinesAt(preM, preA, preB, preM + convertible)` that resolves above 0, and `{ id: 'medicaid', ret, side: 'over' }` when the
  premium plus IRMAA just over the Medicaid line is lower than just under it (`yearPlanCandidates`' floor reading). `medicaidWork` ($6,960 of MAGI from 2027, only while
  enrolling and without a young child, US V335) is, like `acaFloor`, always an `over` target, and a fill intent when the natural year is under it. Score:
  `convScore(c, lambda, dTax, dPremium, dIrmaa)` against `c = 0`, `lambda` the year's held `lambdaOf().lambda` (computed from the bracket
  phase). Scan order: a stable sort by amount (the bracket target first at an equal amount, 0 included). `pickConvTarget`
  (revision 2, B0.11.1: ties go to the bracket): the running best starts at the bracket target, and every other candidate not
  dropped, in scan order, replaces it only by a score higher by more than $1; so a year whose candidates all score $0 (TX at 75,
  lambda at the 22% bracket's 0.22) keeps the bracket with no intent and no sized phase, and among the others a tie goes to the
  smaller amount. A list with no bracket entry (only a unit test builds one) starts at its first candidate not dropped.
- **The bridge (B0.7):** while a living partner is under 59.5 next year, a candidate above the bracket conversion is dropped when
  `bridgeShort({ accessible, extra: c - bracketConv, freeTradShare, taxIncrease, early })`: `accessible =
  penaltyFreeMoney(wd, status)` (`status` is `wd.status` in a draw year, else `accountStatuses` into a local; `wd` is not written),
  `freeTradShare` the penalty-free share of the traditional pool, `taxIncrease` the candidate's tax + premium + IRMAA less the
  bracket target's, `{ early, late } = bridgeNeed(ctx, ...)` (this year's `reserveSpend` less `benefitIncomeAt` (its Social Security at the year's
  `ssPaidShare`, the benefit-cut what-if of feedback B2, through the engine's `paidBenefitYearly` (own, or a widowed person's higher of own and survivor, SS PR 2), as
  `lambdaEstimate`'s samples are; their post-death samples call `survivorBenefitYearly` with the death the life expectancies
  imply even with survivor modeling off, so since SS PR 2 a couple whose first to die is entered at full retirement age gets
  SSA's survivor rules there too (the widow's limit, the start at 60, none for an unmarried couple); [us-social-security.md](us-social-security.md)) with wages to the run's
  retirement ages, years `year+1..year+4` and after, to the youngest living partner's 59.5; C4, C7). The early years only
  (controller ruling): short when `accessible - extra x freeTradShare - taxIncrease < early`. `late` is traced, not tested: each extra
  converted dollar adds a dollar of access from year + 5 for less than a dollar of tax, so a total-need test only gets easier as the
  conversion grows; the drain risk is the years before it seasons. The check is monotone in the amount.
- **Near ties** (controller ruling): a target other than the bracket's whose amount is within $1 of the bracket conversion is not
  offered (`convOffered`), so the bracket stands with no intent and no sized phase.
- **The winner.** The bracket target: the year goes on as today. Any other: `convTarget` is set (constant for the year), recorded in
  `convIntents[age]`, and the year re-runs as the **sized phase** from the year's start seeds (`prevDiscTraditional`, ..., `estShareA
  = 0`; `seHeld`, `seKind`, `forcedPass`, `phaseUnresolved`, `passLog`, `phasePass` reset), so `apply` with `plan.conv[age]` (its first
  phase sized) reproduces it pass for pass. Its end builds the natural record and runs the order, split and trial stages: a `'none'`
  winner lets the order and split stages run, a converting one does not. The run returns `cliffConvIntents` (non-enumerable, choose
  with sizing only).
- **The shortlist** (revision 2, spec B0.11.2). Every priced year also records its shortlist entry, `convShortlist[age]`: the
  best-scoring candidate that is neither the bracket target (`target === null`) nor `'none'` and that the bridge did not drop (a tie
  keeps the earlier in the scan order), whether or not it wins the year; a year with no such candidate has none. It is read from the
  same `cands` right after `pickConvTarget` and returned as `cliffConvShortlist` (non-enumerable, beside `cliffConvIntents`). The
  same runs also record the priced years whose winner is `'none'` (it beat the bracket target by more than $1), returned as
  `cliffConvNone` (non-enumerable): Partner A's ages, ascending (S2, Batch 5 follow-ups spec 4.2). The
  rest of the run is unchanged: it is only the whole-run pass's proposal. Test-only: `planTr.conv = { candidates: [{ target, c, score, dropped, total }], winner, bracketConv, lambda,
  bridge }` (allocated only in a sized year).

### The whole-run sizing pass in `computeCliffPlan`, the summary and the row tooltip (Task 3, revision 2 Task R2)

- **When.** `sizing && search && sizingApplies(ctx)`: the guard on, `conversionsInPlan(inputs)`, sizing not switched off (`convSizingOff` false, as shipped), and at least one
  conversion age inside the plan that `convExempt` does not exempt. It is its own test, not `bracketSearchApplies` (which is not switched off by a bracket map): a partly pinned window (`rothBracketByAge` over some ages) sizes its other ages (C8). The light refresh (`search: false`) never runs it, and
  `report.searched` is `search || (!applies && !sizingApplies(ctx))`, so a light plan whose only search is the pass still gets its
  deferred pass. `sizingApplies` is computed once per planning (Fable M-4). `sizing` (default true) is false only in Optimize's
  unsized mult trials (below; its sized re-plannings pass true).
- **`sizePass(bracket, base, pLev)`** (spec B0.11.9 step 1): one pass, a helper inside `computeCliffPlan`. It returns the pass's
  final measure (`best`: the final `cur` when kept, else `base`) and its report, both against `base`.
- **The proposal**, after the whole automatic selection (the bracket rank, 4c's stages, the whole-plan check, 4d's order-only floor)
  and before the stored-plan guard: one `choose` run at the kept bracket (`bracketFrom` the user's, the planning's `mult`) with
  `pLev` and `conv: {}`. `pLev` is the kept track's levers (`automatic()`'s `keptLev`: the track's own levers, `{ order: true,
  split: false }` for the order-only track) when the kept best holds orders or splits, else `null` (B0.11.9 step 2). Its
  `cliffConvShortlist`, then its `cliffConvNone`, are what the pass walks; its own guard intents, orders and conversion winners are
  not used.
- **The pass** (spec B0.11.3; it replaced Task 3's sized track and its family subsets). `cur` starts as the unsized kept best (its
  intents, family, orders, orderPhases, splits; `conv` empty). The shortlist's ages, ascending: each adds its target to cur's conv for
  one `apply` run (`makePlan({ bracket: kept, bracketFrom, mult, intents, family, orders, orderPhases, splits, conv: trial })`,
  measured by `measure` with that conv), at most `CONV_RUN_BUDGET` (24, a primitive engine constant: `tests/engine_purity.js` lists
  only object-holding bindings, so it is not in `tests/engine-purity.json`) runs; the Vitest seam `ctx.test.convRunBudget` (always null from `storeRunContext`) overrides it. The last `NO_TEST` field, `startCheck` (`'drop'` | `'revert'` | null; Vitest only, null from `storeRunContext`), forces the start search's toggle check onto its two fallback branches (below); after it, `refineRunBudget` (null: `REFINE_RUN_BUDGET`; Vitest only) caps the refinement sweep and `refineCheck` (null; Vitest only) forces its lever rule's later branches (below). The
  trial becomes `cur` only by `greedyAccepts(m, cur)` (`solver.js`): no earlier depletion and no earlier first home draw (null: never),
  and a later depletion, or a later first draw, or a score more than $1 above; never a trial whose run leaves a line entry of its
  `conv` fallen back (`lineFell`, above under "Counters and the row"; the run still counts as `tried`). The guard intents, orders and splits stay cur's: the
  pass changes only `conv`. Each acceptance is at least as good as cur on both ages, so the pass never brings either earlier.
  **Then the `none` ages** (S2, spec 4.2: added after today's walk, so the shortlist's proposals and their budget are untouched):
  with the budget left (one `tried` count for both walks), each age of `cliffConvNone` adds `'none'` at that age to cur's conv for
  one `apply` run (`resolveConvTarget` gives it 0), accepted only by `greedyAccepts`; an age the first walk already put in conv is
  skipped (not tried). A household whose shortlist used the whole budget, or with no `'none'` winner, does not move.
  **Then the all-none candidate** (S3 Task 8e, ruling 24): after both walks, whether or not the budget was hit, one more `apply`
  run of cur's conv plus `'none'` at every `cliffConvNone` age that conv does not hold (`rest`), tried when `rest` holds two or more
  ages, or one with the budget hit (a lone age with the budget left is one the `none` walk tried and refused). It is outside the
  budget (not counted in `tried` or `accepted`; `budgetHit` unchanged, so every count S2's tests read keeps its meaning) and accepted
  only by `greedyAccepts(m, cur)`. Why: one `'none'` age alone cannot move a depleting household's run-out, so the walks refuse each
  age and accept nothing (the MFJ 52 / 250k + 250k / 2000k / 130k grid rows: 24 runs, accepted 0); the whole block at once turns the
  over-the-line conversions off and gives the run-out back (93 / 87 -> 95 / 89 for that household). Why after the walks, not first:
  measured on the 384-household grid per mode, tried first it changes the greedy path whenever it is accepted, so a household whose
  walk found a good plan can end on a worse one (default: end value down in 35 rows, worst -9.87%); tried after, it only ever
  replaces the walk's final plan by a better one (0 rows down, 0 earlier; the kept count 137 -> 145 on `conversion_sizing`'s grid).
  `sizePass` also returns `walkBest`, the pass's result before the candidate (cur when the walks alone would be kept, else base; no
  run), for the lever guard below.
  **Then the no-conversion candidate** (Found by S3, item 3; US V156; plan
  `docs/superpowers/plans/2026-11-04-s3-no-conversion-candidate.md`): after the pass and the lever fallback below, in
  `computeCliffPlan`, one more `apply` run: the `none` family (no intents, orders or splits) with `'none'` at every sizable
  conversion age (`sizedConvAges`: Partner A's ages from the window's start, not before today, to its end, not after `ageA` plus the
  longer life, as survivor years are keyed by A's age; `convExempt` ages left out, as `apply` leaves them alone), at the user's own
  bracket (`bracket: from`): the plan converts nothing, so the bracket does not reach it (measured identical at every flat bracket on
  the 768 grid plannings, pinned in `conversion-none.test.js`), and the plan then names no other bracket. It is skipped when the
  final plan already is that plan, and it replaces the final plan (the pass's when kept, else the automatic best) only by
  `bracketCandidateBetter`, so no plan ends earlier or scores lower than without it. When kept it is appended to
  `report.candidates`, `keptIndex` names it, `report.keptBracket` is the user's bracket and that bracket's `report.brackets` entry is
  refreshed from it (the entry then shows the plan, not that bracket's own selection; `keptBracketOf` is not re-run). Why: in a few
  households the family stage keeps stay-unders only because they suppress over-the-line conversions, and no walk from that base
  gets back to converting nothing (the scan grid's single 62 / 500k / 2M / 130k: the walks and the all-none candidate refused,
  299,408; the candidate 326,510, main's figure before S3). Why after the pass, not at family selection (the owner's alternative B:
  each bracket's `none` family with the proposal's `'none'` ages as one more stage-0 candidate): measured on `conversion_sizing`'s
  grid, at stage 0 it changes the base the greedy pass starts from, and 4 rows ended earlier than without it, at 12 runs per
  planning. With the levers the toggle's guarantee is held, as `leverPassStands` holds it, against toggle off's plan before the
  candidate (a toggle-on plan that the candidate does not beat stays; measured: 0 toggle-on rows earlier than toggle off on the 768
  grid rows, and the case never reached in 222 lever plannings).
  **PR 1 (history ranking spec, Part 1, 2026-12-08): the candidate is the household's own conversions-off planning.** The plan
  above lacked the stay-unders (and, with the toggle on, the orders) the conversions-off planning keeps, so the automatic plan
  could end below simply turning conversions off (the grid's MFJ 58 / 500k / 300k / 60k: conversions off plans three `aca400`
  stay-unders at 62-64). Now `noConvOf(levers)` runs a nested `computeCliffPlan` on `{ ...inputs, storedPlan: null,
  rothConvEnabled: false }` (`search: false`, `sizing: false`, `startSearch: 'off'`, the caller's objective; no `mult`, `offMemo`
  or `rankEvenly`), counted in `ctx.stats` as any planning (so a lever planning whose nested lever planning records a split counts
  a second `orderTracks`), and measures its plan (family, intents, orders, order phases, splits) by one `apply` run with `'none'`
  at every sizable age at the user's bracket (no `mult`: only `choose` reads it). The lever-free measure (`noConv`) is always
  taken (the no-conversion floor and toggle off's start-search chain read it); with the levers the lever planning's measure is the
  candidate when `leverPlanStands` it against the lever-free one. A measure whose plan is the final plan's (`samePlanShape`,
  `solver.js`: family, intents, orders, splits and conv compared key by key, a null map equal to an empty one) is that plan, with
  no run; `noConvTried` is `!samePlanShape(fin, candidate)` (stricter than the spec's "conv is 'none' at every sizable age": a final
  plan that converts nothing but lacks the stay-unders is still compared). The fallback report's `noConvTried` compares toggle
  off's best with the lever-free measure. `computeCliffPlan`'s `noConvMemo` option (a caller-owned Map for one working copy of the
  inputs, keyed `${objective}|${levKey}`, `levKey` `'0'` or `'o'` / `'s'` / `'os'`) holds the nested plannings' returns.
  **Then the start-age search** (`rothConvStartSearch`: `'off'` | `'quick'` | `'thorough'`, default `'quick'` since the owner's
  2026-11-08 ruling; US V173+; plan `docs/superpowers/plans/2026-11-08-conversion-start-search.md`), last in the sizing block of
  `computeCliffPlan`, after the no-conversion candidate. Runs that skip `normalizeState` and lack the key (`tests/snapshot.js`,
  `tests/golden.js`, the grid scripts without `--start-search`) run `'off'` (the engine's fallback for any value but `'quick'` and
  `'thorough'`), while the app's default is `'quick'`. Why: the pass proposes on a path that converts in years a later plan leaves
  alone (working years at the bracket's fill), and accepts one age at a time, so `'none'` over a run of years that pays only
  together with the later targets is never accepted; with a wide window the plan can start converting too early (household H of
  `tests/unit/helpers/start-search-household.json`, a made-up MFJ couple, A retiring at 55, window 48-78: `'off'` converts nothing). A start `k` re-runs the pass's walk (`walk`, from `startPass`)
  with the proposal a `choose` run on a shallow copy of the inputs with `rothConvStartAge: k`, from a seed: one `apply` run of the
  base (`sBase` at `sBracket`, toggle off's selection after the user bracket's check above) with `'none'` at every sizable age before `k` (the prefix, held in `conv` throughout), with today's
  budget. The **start ages** `K` are the sizable ages whose row converts in one `apply` run of the base (`conversionAmount` > 0),
  ascending, without the first only when it is the window's first sizable age (a start there repeats the base's own proposal): a
  start where the base converts nothing changes nothing the prefix does not. A first converting age after the window's start
  (working years before it) is a start: the pass's proposal priced it on the path its earlier years' proposals left (found
  2026-11-08: a window beginning in the working years kept the plain fill in the first retired years, while the same window beginning at retirement found a higher plan over the Medicaid line). **Quick:** every third age of `K` (indices 0, 3, 6, ...), then the untried neighbours (index -1, then
  +1) of the best of those. **Thorough:** Quick's exact sequence first (so it is never worse than Quick), then the other ages
  ascending, at most `START_CAP` (16) starts in all; when they do not fit, the untried ages at evenly spread indices for the places
  left, which can try fewer than `START_CAP` when a spread index hits an age already tried (Quick is never cut, so a window of more
  than about 40 converting ages tries more than `START_CAP` with Quick and Thorough adds none). **The keep rule:** the starts' final
  `cur` plans are chained from the plan the block ends on with `'off'` (today's finished plan) by `bracketCandidateBetter`, in the order
  tried, so the plan never ends earlier or lower than with `'off'`; a kept start sets `final` and `keptBracket` (`sBracket`), and the
  block below appends it to the candidates and refreshes its `brackets` entry. **The toggle chain** (B0.11.9; with the levers): the same
  start measures (no new run) are chained from toggle off's end too (its pass, the no-conversion measure when it beats it, then the
  starts). When either chain kept a start and toggle on's searched end does not stand by `leverPlanStands(onEnd, offEnd)`, toggle
  on's start is dropped first, so its `'off'` end (which stood by today's rules) stays; toggle off's searched plan replaces it only
  when toggle off's chain kept a start and toggle on's `'off'` end does not stand against toggle off's searched end either
  (`leverPlanStands(onOffEnd, offEnd)`), taking toggle off's plan, candidates, `brackets` and pass report as the pass's fallback does.
  The Vitest seam `ctx.test.startCheck` (`'drop'` | `'revert'`) reaches both branches. `ctx.stats.plan.startSearches`
  (`planStats.startSearches`) counts the searches that run. The field is excluded from `monteCarloSeed` by name (it changes the
  plan's shape, not a simulation draw), and it enters the stored plan's fingerprint (`madeFor`) like any input, so a plan applied
  before the field existed reads "computed for different inputs" until it is re-applied once (accepted, no fingerprint compatibility
  code: the owner's 2026-10-29 precedent). The summary adds " Conversion start ages searched: starting at N did best." when a start
  was kept (never for an applied plan). After a kept refinement sweep (below) it adds "; the plan was then refined one age at a
  time.", or, when the sweep made ages before N convert (a changed age whose target is not `'none'`), reads "the search started
  at N; refining one age at a time then added conversions at A, B." so it does not contradict the sized list (review 2026-12-17, M2). Measured on household H (2026-11-08, Node v24): `'off'` 98,000,691 (the no-conversion
  candidate kept), Quick and Thorough keep start 64 (99,135,221; Quick tries 55 first, its first converting age; before the
  first converting age was a start, Quick kept 62, 98,902,118, and Thorough 57, 99,152,337); measured at 2f42fc3 (before that fix): the 768-row scan grid x toggle x objective: Quick and
  Thorough 0 rows earlier, 0 lower on endValue, 15 improved (13 with the toggle on), Thorough identical to Quick on all 768; on
  lifetimeCost 4 rows have a lower end value (the objective's trade: lower cost), 0 earlier; toggle on never earlier than off; Quick
  tried at most 9 starts; `conversion_sizing` (384): a start kept on 15. Cost: planning time on conversions-on rows mean 501 -> 894 ms
  (Quick) / 1154 ms (Thorough); `bench_planning` worst NY @100 toggle on 178 -> 495 ms (Quick); the page's deferred refresh on
  household H about 200 -> 1,050 ms (Quick) / 1,800 ms (Thorough); `bench_optimize` and `bench_runs_interleaved` within noise. With Quick
  as the default, the UI snapshot "std R everything" historical success moved 77% -> 85% (the one outcome move in the baselines).
- **The refinement sweep (on with a Thorough start search)** (plan `docs/superpowers/plans/2026-12-16-conversion-refine-sweep.md`, Tasks 1, 2 and 4). Why: the
  pass and the start search accept one age at a time from a proposal priced on another path, so a plan can keep a target a
  neighbouring one beats once the rest of `conv` is fixed. Last in the start search's block (`sMode !== 'off'`), after the toggle's
  check and its fallback, when `computeCliffPlan`'s `refine` option is set (null, the default: `REFINE_QUICK` with a Quick search,
  `REFINE_THOROUGH` with a Thorough one: since Task 4 (owner decision 2026-12-17, US V250) `REFINE_QUICK` is `false` and
  `REFINE_THOROUGH` `true`, so a Thorough search runs the sweep; with Quick (the default mode) the plan and rows stay byte-identical to before and only
  `report.sized` gains its `refine` key (the default `{ runs: 0, ... via: 'none' }`); and
  `REFINE_RUN_BUDGET` is 128 (Task 3: 128 cuts no sweep on its grids). Cost under Thorough at 128 (the plan's "Task 3 results",
  measured on the flipped build): `bench_planning`'s median of row medians about 150 -> 280 ms with the toggle off and 175 -> 316 ms
  with it on, the claiming search about +30%, one history search +2-3 s; tests pass `true` or `false`; Optimize's sized
  re-plannings pass `startSearch: 'off'`, so it never runs there), `refinePass(start, bracket)` sweeps the sizable ages of a plan
  ascending: at each age, `refineTargets(conv[age], bracket, linesOf(conv))` (`solver.js`; the age's entry: `undefined` for the
  plain bracket conversion, a ladder string, or a line object) gives the targets in try order, drawn from the frozen ladder
  `REFINE_LADDER` (`'none'`, `'b10'` .. `'b35'`, every one passing `convTargetOk`) and the plan's own line targets (ascending age of
  first use; never a line the plan does not use), never the current entry, and `null` (remove the age: back to the plain bracket
  conversion with its ceiling, which a sized `'b' + bracket` is not) whenever the age holds an entry. For the bracket conversion: its
  ladder neighbours, then `'none'`, then the lines; for a ladder string: its neighbours, the lines, `null`; for a line: `'none'`,
  `'b' + bracket`, the other lines, `null`. Each target is one `apply` run (`trialAt`: the start's guard intents, family, orders
  and splits at the sweep's bracket, only `conv` changed, measured as the pass measures), and the age's best trial by `greedyAccepts` (chained from the
  sweep's current plan) becomes it. A trial in which any line target of its `conv` fell back in its run (`lineFell`: the row's
  `convChoice` is `CONV_FELL_CHOICE`, "the bracket conversion (target not reachable this year)": the year converted the plain bracket
  fill) is never accepted, so the summary never names a line the year does not follow, and a historical or Monte Carlo path where the
  line exists cannot follow it instead of the measured fill (review 2026-12-17, M1; test (q), household Q). Any line, the start's own
  included (until 2026-12-17-no-fallen-line-targets.md, V251, only a line the sweep set: an unchanged line made unreachable by
  another age's change could stay). Dropping the trial, not reordering the targets: an age with no
  entry has no `null` to try first, and the start's measure need not be `trialAt`'s. At most `REFINE_RUN_BUDGET` (128 per sweep, a primitive constant; the Vitest seam
  `ctx.test.refineRunBudget`, null from `storeRunContext`, overrides it) runs. The swept plan is kept only by
  `bracketCandidateBetter` over the start, so it never ends earlier or lower; a kept sweep sets `final` (appended to the candidates
  by the block below) and clears `noConvKept` (the plan then converts). With `final` null the start may be a `choose`-measured best
  `trialAt` would not reproduce: harmless, every trial is its own `apply` run and the keep rule compares against the start's own
  measure. An emptied `conv` is stored as null (`makePlan`). **Without the levers** (`auto.off === null`): one sweep,
  `refinePass(final || best, keptBracket)`, whose kept plan is the plan (`via: 'on'`). **With the levers** (Task 2; B0.11.9 wins over
  "never earlier than `refine: false`", as the toggle check's fallback already does, and when toggle off's plan replaces toggle on's
  the promise holds against toggle off's `refine: false` plan): toggle off's own planning runs the sweep too (its levers are off), so
  toggle on must stand against toggle off's *refined* end. `onStart` is the plan the block ends on (`final || best`), `offEnd` toggle
  off's chain end, at `offBracket` (`from` when `offEnd` is the no-conversion measure with no kept start, `offNoConvKept && offK ===
  null`, else `sBracket`). **The identity rule:** when `offEnd === onStart` (the same object; `leverPlanStands` is `===` or a strict
  `planCandidateBetter`, so two equal measures in different objects are two ends) and `keptBracket === offBracket`, one sweep runs at
  `keptBracket` and its one result serves both ends (same object and same bracket: an end swept at another bracket is another
  sweep, as when `noConvMeasure` returns `fin` itself and `offBracket` is `from` while `keptBracket` is not); the ends were measured to be one object (not asserted) on the 6 scan-grid households of the test and H with the mix on, and they are one after the toggle check's fallback (which makes the plan
  `offEnd`). Otherwise `onR = refinePass(onStart, keptBracket)` and `offR = refinePass(offEnd, offBracket)`. Then: **neither kept**:
  nothing else changes (no new toggle check runs: toggle on may stand only by `leverPassStands`' walk-plan clause, where
  `leverPlanStands(on, off)` is false by construction, and a check would swap in toggle off's plan though nothing was refined);
  `onR.kept` and `leverPlanStands(onR.best, offR.best)`: toggle on's refined plan (`via: 'on'`); else `!offR.kept`, or
  `leverPlanStands(onStart, offR.best)`: `onStart` (`via: 'unrefined'`, toggle on's plan of `refine: false`); else toggle off's
  refined plan (`via: 'off'`) with `keptBracket = offBracket` and toggle off's report swapped in (`toOffReport`, the toggle check's
  fallback's swap, skipped when that fallback already made `sized` toggle off's). Every branch whose plan is a kept sweep (`'on'`,
  `'off'`) clears `noConvKept` on the report that is `sized`. So "never worse than `refine: false`" holds against the same planning
  with `refine: false` unless `via` is `'off'`, and then against the levers-off planning with `refine: true` (the plan is toggle
  off's refined plan). Measured on household R (`tests/unit/helpers/refine-household.json`, 2026-12-16): with the mix off the sweep's
  greedy walk gained about 0.064%, under the 0.1% keep margin (not kept); with the mix on two sweeps ran (toggle on's end holds the
  lever plan) and toggle on's was kept (about 0.157%, `via: 'on'`), but that plan held a Medicaid line at 55 that fell back (the
  start's own line, made unreachable by `'none'` at 53). Since the no-fallen-line rule (V251, above) the sweeps take another greedy
  path: with the mix off it keeps about +0.133%, and with the mix on the plan is toggle off's refined one (`via: 'off'`); household
  R45 (R with conversions from 45) now holds the two-sweep `via: 'on'` case (+0.21% over `refine: false`, toggle off's sweep keeps
  nothing). With a crash at 50 the ends are one object and the one sweep is kept (`via: 'on'`). In the Vitest suite households W and R reach `'off'` on their own, and none reaches `'unrefined'` (the 6 scan-grid households and H keep no sweep);
  `tests/conversion_refine.js` (Task 3) found both on its working-years grid: household W (R's fields with the 401(k) A at $300,000,
  spending $40,000 and conversions from 45) reaches `'off'` (test (o)), and two others reach `'unrefined'` with toggle off's sweep kept.
  The Vitest seam `ctx.test.refineCheck` (`'unrefined'` | `'off'` | null, null from `storeRunContext`; it acts only once a sweep kept
  a plan) forces them: `'unrefined'` makes the `'on'` check fail, `'off'` makes it and the `'unrefined'` stand check fail (the
  `!offR.kept` step stays: with toggle off's sweep kept nothing there is no refined toggle-off plan to pick). On R45 with the mix on
  toggle off's sweep keeps nothing, so both seams give `'unrefined'`; `'off'` is reached by household W without a seam (test (o)).
- **The keep rule.** When an age or the all-none candidate was accepted, the final `cur` replaces the automatic best only by `bracketCandidateBetter(cur,
  best)`. Not kept: the plan and report are the unsized ones byte for byte, plus `report.sized` (the CA couple: about +0.01%, under
  the 0.1% margin). Kept: the plan carries cur's `conv` (`makePlan({ ..., conv: best.conv })`; null for an unsized best), the
  candidate is appended to `report.candidates` (with `conv`, a count) and `keptIndex` names it, and the kept bracket's
  `report.brackets` entry is refreshed from it (as stage 2 refreshes it). `plan.levers` stays the caller's.
- **The user bracket's sized plan** (Bond reserve follow-ups PR B, US V205; plan `docs/superpowers/plans/2026-11-24-bond-reserve-followups.md`, "PR B"). Why: the bracket is kept on the stage-0 bests (lever-free, unsized) and the pass sizes only the kept one, so sizing could gain the user's bracket more than the kept bracket: under `bondStart: 'held'` five RI / PA couples of the `tests/bracket_search.js` grid (MFJ 52, 401(k) 250k + 250k, taxable 300k, spending 60k: RI none / rule55, PA none / rule55 / sepp) kept 10% or 12% and ran out at 92 / 93, the user's 22% sized at 93 / 94 (under `'build'` every bracket ties at stage 0 for those rows, so 22% stays kept; the mechanism is not specific to held). `automatic()` returns `user`, the user bracket's stage-0 selection (lever-free: `best0` and `cands.slice(0, n0)` with the levers). After the pass at the kept bracket and, with the levers, toggle off's own pass, and before the lever guard, the no-conversion candidate and the start search: toggle off's selection `offSel` is `auto.off` with the levers, else the kept one (`{ bracket: keptBracket, best, cands, brackets }`); when `!rankEvenly && offSel.bracket !== from` (`userTried`; never when the search does not apply, since only the user's bracket is then selected), one more `sizePass(from, auto.user.best, null)` runs (the user pass; no levers). Its plan replaces toggle off's sized plan (`offSized` with the levers when toggle off's pass ran on its own, else the one pass) by `userBracketStands(user, other)` (`solver.js`; `userKept`): the other plan runs out, or first draws on the house, earlier than the user's (null: never, latest), or `bracketCandidateBetter(user, other)`. Why not `bracketCandidateBetter` alone: it is a partial order on the two ages, so a plan that runs out later but first draws on the house earlier is not beaten by it and the gate would still fail; the first clause makes the user's bracket the floor on both ages, as `keptBracketOf`'s chain from the user's bracket does at stage 0. On equal ages within the 0.1% threshold the other bracket stands. Not `keptBracketOf` re-run over the sized plans: that reverts ties to the user's bracket and moves rows the bug does not touch. **The swap** (`userKept`): `offSel` becomes the user's selection (`auto.user`'s best and candidates, `brackets` toggle off's); with `offSized` it becomes the user pass, and toggle on's lever pass is then judged against it by `leverPassStands` (B0.11.9: toggle on is never below toggle off's fixed sized plan; on a fall back the plan is the user's sized plan; the user bracket's own lever plan is not sized, for cost); otherwise `pass` is the user pass and `keptBracket`, `best`, `cands` and `brackets` are the user bracket's, so the summary reads "your 22% bracket". `report.sized.offPass` is then the user pass's figures (toggle off's own pass at its kept bracket is no longer reported; `userKept` marks it). **Not under `rankEvenly`** (Optimize's sized re-plannings rank evenly, `bracketEvenBest`, ties to the base plan's bracket, so the user's bracket has no priority there and could install an unsized best; Optimize keeps its own floor, `rankBetter` against the base planning, which is not `rankEvenly` and gets this fix). **The no-conversion floor** (no run): whenever the plan going into the no-conversion step is toggle off's sized plan (the no-lever path, `auto.off === null`; with the levers, the one pass being toggle off's, `offSized === null`, or the lever pass's fall back, `pass === offSized`), when the user pass ran and was not kept, after the no-conversion step, if `bracketCandidateBetter(noConv, uPass.best)` (search off ends on the candidate whenever it beats the user's sized plan) and `userBracketStands(noConv, fin)` (`fin`: the plan the step ended on), the candidate is kept as that step keeps it (`final = noConv`, `keptBracket = from`, `noConvKept = true`); without it a kept plan at another bracket (90 / 85) that the candidate (89 / 86) does not beat ends earlier on the home draw than search off. With the levers and the lever pass standing, toggle on is left to B0.11.9 (toggle off's own planning is the no-lever path and gets the floor); without the two lever cases above toggle on could end earlier than toggle off (whole-branch review). The start search's toggle-off chain applies the same floor (`offEnd` becomes the no-conversion measure, `offNoConvKept`, by `bracketCandidateBetter` or by the floor against `offEnd`), so that chain starts from toggle off's planning's end. **The start search's base** (`sBase`, `sBracket`) is captured after the swap (`offSel.best`, `offSel.bracket`), and its fall-back branch (toggle off's searched plan) takes `offSel`'s `best`, `cands` and `brackets`, so both toggle states start from the same base. **Cost:** one more `sizePass` per planning whenever the search moved toggle off's bracket (the user pass); nothing on a hot path. `report.sized` gains `userTried` and `userKept` (below). Measured on the `solver_scan` `--sizing --conv-only --mc 10` grid (960 rows, 480 per mode): 0 rows earlier; the differing rows end higher except two that end lower by 0.017% at the same ages (the swap moves the start search's base).
- **The toggle's guarantee after sizing** (spec B0.11.9; the unsized whole-plan check, `leverPlanStands`, compares unsized plans,
  and an order's value depends on the conversions: with sizing on, A2 failed on 6 of the 768 grid households, TX @100 by $887 and
  the HoH 52 pair by $42,061). With the levers, when the kept best is not toggle off's own (`best !== auto.off.best`; `automatic()`
  returns `off`: toggle off's kept bracket, stage-0 best, candidates and `brackets`), a second `sizePass` runs on toggle off's
  selection (`pLev` null; after a user-bracket swap toggle off's fixed sized plan is the user pass, see "The user bracket's sized plan" above, so the lever pass is judged against it), and the sized lever plan stands only by `leverPassStands(sizedOn, sizedOff, walkOn, walkOff)`
  (`solver.js`, S3 Task 8e, ruling 24): `leverPlanStands(sizedOn, sizedOff)`, or the walk plans' own `leverPlanStands` pick (the pick
  before the all-none candidate, recomputed with no run) when toggle off's sized plan runs out or first draws on the house earlier
  than the lever walk plan. Why: `leverPlanStands` is `planCandidateBetter`, a partial order on the two ages, so the candidate can
  improve toggle off's plan to one with a later home draw but an earlier run-out than the lever walk plan; the lever plan then no
  longer beats it and the plain pick would fall back to a plan that ends earlier than the walks' pick. With the guard the lever pass
  (at least its walk plan on both ages) stands, and the toggle's guarantee is then held against toggle off's walk plan (which the
  lever walk plan beat), not against its improved plan. The other direction needs no guard (a lever plan that now beats toggle
  off's improved plan is at least its walk plan). Not reached on the 768 grid households with the mix on; tested on hand-written
  measures (`conversion-plan.test.js`). Otherwise the plan and
  report are toggle off's sized ones (its bracket, candidates and `brackets`, `levers` still the caller's), as the unsized revert.
  The condition is "not toggle off's best", not the spec's "holds orders or splits": a kept best with no orders and no splits can
  still carry the lever run's guard intents (stage 2's no-orders try; the HoH 52 pair), and its one pass is then not toggle off's
  (builder's finding, pinned in `order-lever.test.js`, since S3 on a single person at 58: the HoH 52 plan now holds orders); a kept best on a different bracket from toggle off's also gets the second
  pass, and one equal to toggle off's in value but not the same object only costs it (the comparison then keeps either). When the
  kept best is toggle off's (no levers, or the unsized revert), the one pass is toggle off's own. On the fallback `report.sized` is
  toggle off's pass, so `offPass` repeats its figures. Seen with sizing on: `split-order-floor.test.js`'s smoothed two-return
  couple at 62 ends on toggle off's sized plan (conv, no orders) on both tracks. The order-only floor (4d) stays unsized: measured after sizing on the 768 grid households (50
  floor runs, 21 joint), the joint plan never ends below the order-only track's sized plan.
- **`report.sized`** (only when the pass ran; the kept plan's pass): `{ proposed, tried, accepted, budgetHit, kept, convIntents: {
  none, bracket, under, over }, noneProposed, noneTried, allNoneTried, allNoneAges }`, plus `offPass: { proposed, tried, accepted, kept, noneProposed, noneTried, allNoneTried, allNoneAges }` (test and diagnosis only) when the second
  pass ran (after a swap to the user's bracket it holds the user pass's figures), then `userTried` and `userKept` (PR B, above: the user bracket's pass ran; its plan replaced toggle off's sized plan; on every sized report) after `offPass` and before `noConvTried`: the shortlist's size, the `apply` runs (both walks), the ages accepted (both walks), whether the budget left an age of
  either list untried, whether cur stands, and the counts per kind of the kept conv (zero when not kept; a line target by its side;
  `none` counts the kept `'none'` ages, from the second walk and the candidate), then `noneProposed` (`cliffConvNone`'s length) and
  `noneTried` (the second walk's `apply` runs), then `allNoneTried` (the all-none candidate ran) and `allNoneAges` (Partner A's ages,
  ascending, the candidate's set when accepted, else `[]`; a kept conv holds `accepted + allNoneAges.length` ages), then
  `noConvTried` (the no-conversion candidate ran: false only when the final plan already was it) and `noConvKept` (the plan is
  the no-conversion candidate; a kept start clears it, as the plan then converts), then `starts` (the start-age search, above: `{ mode, ages, tried, runs, kept }`; with `'off'`
  `{ mode: 'off', ages: [], tried: [], runs: 0, kept: null }`; `kept` is an age or null), then `refine` (the refinement sweep, above: `{ runs, accepted, kept, ages, budgetHit, via }`; the default `{ runs: 0, accepted: 0, kept: false, ages: [], budgetHit: false, via: 'none' }` on every sized report, set right after `starts` and re-added after it by the toggle check's fallback; written last, on the report that is `sized`; `runs` every sweep's `apply` runs (both sweeps with the levers), `accepted` the ages the final plan's sweep changed and `ages` those ages ascending (0 and `[]` unless that sweep was kept, so for `'none'` and `'unrefined'`), `budgetHit` whether the budget stopped either sweep, `via` `'none'` (nothing kept), `'on'` (toggle on's refined plan, or the one sweep's), `'unrefined'` (a sweep kept a plan, but the plan is toggle on's of `refine: false`) or `'off'` (toggle off's refined plan, with its report)). Every other field is the pass's own (with a kept start, the pass's or, after the toggle check's revert, toggle off's pass's; only
  `noConvKept` follows the plan, false once a start is kept): `kept` and `convIntents` describe the pass's plan, not the
  candidate, so `conversion_sizing`'s keep floor counts the pass's keeps. The summary for a kept candidate is one sentence,
  "Conversions: none (tax-aware sizing: not converting does better over the whole plan).", with no bracket clause.
- **What it finds** (sizing on, against the unsized kept plan; the after-tax end value): TX at 75 +0.58% and at 100 +0.18%, NY +1.80%
  and +2.42%, the two-return couple +0.48% and +2.57%, the CA couple not kept at either length: the Fable c2 prototype's figures, 6 of
  8 kept, with 13-20 `apply` runs per planning before S2's `'none'` walk (S2 adds about 2.6 more `apply` runs per planning; 34 conversion_sizing and 93 scan households use the full budget of 24, Batch 5 follow-ups S2 results). Task R3 measures the gates.
- **Over-the-line years (Batch 5 follow-ups S3, PR 3, US V153; ruling 8).** With the guard on the ACA 400% line caps a
  conversion only while the year's pre-conversion MAGI is at or under it, or until a pass converting nothing shows the year over
  it ([us-health.md](us-health.md), "The ACA conversion ceiling"). So an over-the-line year converts on the proposal run; where that
  does not pay, its per-year winner is `'none'`, and the `'none'` walk (one age at a time, within the budget) or the all-none
  candidate (the block at once) turns it off. The stay-under is still what gets a year back under the line (the plan's `aca400`
  intents); the sizing pass only decides whether a year already over converts. Measured at `6bab805` (Task 9r, against main
  `2fc43c7`): the all-none candidate ran in 541 and was kept in 99 of the 960 scan-grid plannings (mean 9.04 ages); 21 of the 25
  grid rows the walks left earlier than main are restored (most a year later than main), and no row is earlier than S3 before the
  candidate (`9fb1163`) in any guard-on set; `conversion_sizing`'s kept sized plans 137 -> 145 (the keep floor, `FLOOR = 130` then, 76 since V232, reads
  it). The four grid rows still earlier than main were ones where the candidate was tried and refused (two by the family stage;
  one is ruling 11's residual), owner-accepted; the no-conversion candidate (above, V156) restores the two family-stage rows (HoH 58
  / 500k / 2M / 130k rule55, default 91 / 87 and smooth 91 / 86, main's) and the single 62 / 500k / 2M / 130k rows (326,510 x3), so
  two remain (smooth two single returns 52 / 2M / 130k sepp and smooth single 58 / 300k / 60k, ruling 11's residual). The lever households
  (`withdrawalMixEnabled` on the 768 grid rows): `offPass` ran in 108 + 114 plannings, 0 rows earlier, 0 down, and
  `leverPassStands` never differed from `leverPlanStands` (its second branch is covered by the hand-written measures only). With the
  guard off the planner does not run and the line caps every marketplace year as before S3 (the brake).
- **Optimize** (spec B0.11.4; Batch 5 step 5 spec section 4, Task 4): its base planning (`plan(inputs)`) is the automatic planning,
  pass included; its mult trials pass `sizing: false`, and its sized re-plannings pass `startSearch: 'off'` (the base planning ran the one start search; a re-planning would run it once per trial). When base's planning ran the pass (`base.report.sized`), Optimize then
  re-plans its best `k` distinct trials with the pass on: the trials ordered as the rank sees them (no earlier than base on
  depletion and the first home draw first, then the later depletion, the later first home draw, the higher score; ties in search
  order, a stable sort), the first `k` whose plans differ (`JSON.stringify` of `intents, family, bracket, orders, orderPhases,
  splits`: `mult` is not compared, so of a duplicate set the first in that order is sized, at its own multiplier) re-planned with
  the trial's own options (`mult`, `objective`, `rankEvenly`, `tieBracket`, the call's `offMemo`, `levers`) and `sizing: true`,
  each recorded as `trials[i].sized = { measure }`. The best of them by `rankBetter` (the first as the start) replaces the unsized
  best; the final rank (base, current, the search's best) is unchanged. So with sizing on a search winner always carries its
  sizing (so Optimize combines a multiplier with sizing again; the unsized-only trials of B0.11.4 no longer apply). A sized
  re-planning is no earlier on Rule A than its unsized self and within $1 on score (the pass keeps a sized plan only over the
  planning's own unsized plan; the toggle-off fallback, `leverPlanStands` / `planCandidateBetter`, can end up to $1 lower, which
  `rankBetter`'s max($1, 0.1%) margin makes moot). `k` is `sizedTrials`, else `ctx.test.sizedTrials` when set
  (`__test_setSizedTrials`), else `SIZED_TRIALS` (plan-search.js): the largest of 1, 2, 3 within Optimize's +40% gate against
  `cf22985` on the gap households (B0.11.5; the timings are in the Batch 5 step 5 notes). Sizing off, conversions off, or `k` 0:
  no trial is sized and the result is the unsized search's (`sized: null` everywhere, `sizedCount` 0; pinned in
  `plan-search.test.js`).
- **The summary** (`cliffPlanSummary`): inside the `conversions` string (so the no-steering return prints it too), the plan's
  targets as runs of consecutive ages with an equal target: "Conversions: the top of the 24% bracket at
  62-65; just under IRMAA tier 2 at 66-70; none at 71-74 (tax-aware sizing)." (a per-return line adds "(Partner B's return)"); when
  a bracket clause also prints, the two make one clause (R5 I-3, owner wording): "Conversions: your 22% bracket (no other flat
  bracket does better), sized by year: the top of the 24% bracket at 62-65; … (tax-aware sizing)." or "Conversions: the cliff plan
  uses the 24% bracket, not your 22%, within your conversion ages, sized by year: …" (an applied plan: "Conversions: the applied plan
  uses the 24% bracket, sized by year: …"; an applied plan made for another setting prints no sizing clause, since `apply` does not
  follow its targets); with no
  targets, when the automatic plan's pass ran and was not kept, "Conversions: the plan's bracket (tax-aware sizing found nothing better)."; when the bracket search also printed its clause the two merge
  into one ("Conversions: the cliff plan uses the 24% bracket, not your 22%, within your conversion ages; tax-aware sizing found nothing better." or
  "Conversions: your 22% bracket (no other flat bracket does better; tax-aware sizing found nothing better).")
- **The row tooltip** (`annotateSolverRows`): `Conversion: ${row.convChoice}` beside the cliff choice. The bracket select's info tip
  (Fable I-3; reverted in revision 2 Task R1 while sizing shipped off, restored with the switch-on commit, V148) adds that the bracket
  is the starting point: with the guard on the plan may size each conversion year on its own (the top of another bracket, just
  under or over a healthcare or IRMAA line, or no conversion), kept only on the bracket search's terms, judged on the whole plan; a
  year where nothing does better keeps the plan's bracket, and the summary lists the choices by age.
- **Optimize's final result** with sizing on is a sized re-planning (Task 4), so the after-sizing toggle check (B0.11.9, inside
  each planning) covers it; the Batch 5 notes' follow-up (an unsized trial winner) is closed by it. With sizing off nothing is
  sized, as before.

## Validation

- **Validated 2026-12-20** ([report](../validation/2026-12-20-cliff-plan-validation.md)): the plan against no conversions, FP's
  bracket fills and a naive fill that ignores the ACA line, on four households; one stay-under year by hand; the premium credit
  against Rev. Proc. 2025-25 and Form 8962; stability under input nudges; no early-withdrawal penalty. Rerun with
  `node tests/cliff_plan_validation.mjs` after a change to the planning.
