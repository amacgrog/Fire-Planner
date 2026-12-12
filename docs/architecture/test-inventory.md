# Test inventory

Read to find the test for an area, or before adding a benchmark, a scan or a Playwright script.

Related: [module-system.md](module-system.md), [engine.md](engine.md).

## Tests, benches and scans

- `tests/state_modules.js` (the state modules in plain Node), `tests/country_contract.js` (the `#country` seam contract, code in
  `scripts/lib/country-contract.js`), `tests/closure_names.js` (no undeclared name in any `src/**/*.js`), `tests/core_purity.js`
  (no browser global, DOM method call or `ui/` import in any `src/**/core/` file; it reads only `core/` files),
  `tests/core_import.js` (every `core/` module imports in plain Node, one fresh process per module), `tests/ui_cycles.js` (import
  cycles only among `ui/` modules: a cycle with a member outside `ui/` fails; and every `ui/` and `core/` module passes the load-time guard),
  `tests/main_entry.js` (each `main.js` is imports plus one IIFE of calls and if statements), `tests/doc_paths.js` (every
  module path under `src/` named in CLAUDE.md, `docs/architecture/*.md` and `docs/superpowers/inventory/*.md` exists; every topic file CLAUDE.md names exists and each is named there), `tests/module_map.js` (the module-map
  script's write and check modes, on fixture trees), `tests/no_bare_imports.js` (no
  `import './x.js';` in `src/`), `tests/module_names.js` (no module file name ending in `-<digits>.js`), `tests/src_paths.js` (every file under `src/` has a side: `core/`, `ui/` or entry), `tests/no_markers.js`
  (no `@@shared` marker anywhere in `src/`), `tests/extraction_plan.js` / `tests/extract_units.js` / `tests/marker_source.js` /
  `tests/regroup_modules.js` / `tests/compare_builds.js` (the extraction tool, its helper, the regroup tool and the build
  comparison, on fixture trees), `tests/closure_analyzer.js` (the analyzer), `tests/assemble_html.js` (`assembleHtml`),
  `tests/build_output.js` (what `npm run build` wrote to `dist/`), `tests/planner_path.js` (`tests/helpers/planner-path.js`, which
  finds the built planner, fails with a clear message when it is not built).

- Undo history (undo PR 1): `tests/unit/shared/edits.test.js` (Vitest, the edit module: applyEdit and merge keys, groups, record:false, replaceState / recordEntry / swapState / withTemporaryState (a history call inside it throws), undoTo and undoThrough, redo, the 50-entry limit, stash and restore, absorbing outside writes, checkStateWrites) and the Playwright script `test_undo_history.js` (both planners: the topbar control, the menu list and redo section, Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z and their text-input and wizard exceptions, the toast (hidden by a newer entry), the nine actions, the preview stash; undo PR 2 adds: labelled field edits and their merge (`input` opens, `change` / `blur` close), the button groups' labels, the wizard as one entry, the menu's focus return and roles, the shortcut guards and `modalOpen()` (also for the toast's Undo button), unique field names (`__test_fieldNames()`) and the 390 px layout after a field edit; `window.__test_undoHistory()` returns `{ undo, redo }`). The Vitest case in `edits.test.js` checks that an estimate prune during an open field entry is undone with it. The runtime state-writes check (test-only global `__testCheckStateWrites`, preload `tests/helpers/check-state-writes.js`) runs in every root script's pages in check mode (the page throws), and `tests/ui_scripts.js` fails a script that wrote outside `applyEdit` and prints the summary. Undo PR 3 adds to `test_undo_history.js` (both planners): adding a row, a typed row box (one entry, old to new, Undo restores the box), a row name enabling Undo with no render, typed back recording nothing, typing then removing as two entries, a select and a checkbox, Ctrl+Z on a focused row checkbox, a linked-loan retype undone with its asset link, the plan start controls (labels, start-year rules, unique names incl. the Canada withheld boxes), the survivor selects, the headline withdrawal-rate boxes, the goal chips (and the market-scenario lock), a confirmed estimate (badge gone, then back after Undo), an unusual-assumption dismissal, and the 390 px layout after a list-row edit with the menu open. Its `writeOutside` helper forces a render by clicking the active dollar-view button (a test-hook write alone is absorbed only at the next render).
- Cash-flow chart: `tests/unit/shared/cash-flow-parts.test.js` (`cashFlowParts`: the parts for US and Canada rows, the zero keys,
  both countries' labels, a US basis conversion's gross), `tests/unit/us/cash-flow-balance.test.js` and `tests/unit/canada/cash-flow-balance.test.js` (money in
  equals money out within $1 in every row of many scenarios, and the new row fields are finite numbers), and the Playwright script
  `test_cash_flow_chart.js` (the view, the Style row, the three styles, the remembered style, mobile width, tooltip, touch and the spending bands), and `tests/unit/us/spending-bands.test.js` and `tests/unit/canada/spending-bands.test.js` (`spendingBands`: the five bands sum to `row.expenses`, the Healthcare, Loans and Other bands equal their row fields, `sankeyColumns`' `spendItems` reconcile with the bands).
- CSV export and printed report: `tests/unit/us/account-log.test.js` (the `accountLog` option: one entry per row, rows unchanged
  by it, year-0 slots equal to the opening balances grown, slots adding up to the row pools, Partner B empty for a single
  person; 29 checks) and the Playwright script `test_export_report.js` (both planners: the file name names the dollar view,
  the column and row counts, Year index and Calendar year, Net assets against the run's rows in today's and future dollars,
  Partner B blank for a single person, the US per-account traditional columns adding up to the household column, the Canada
  RRSP/TFSA labels; the report's two tables, the cash-flow table balancing within $1 a row on its cells' unrounded values,
  lifetime taxes and today's balances; no sideways scroll at 390 px).
- Guidance goals (dashboard guidance PR 2, task 1): `tests/unit/shared/guidance-goals.test.js` (both projects: the `guidanceGoals` default and guard, the seed and fingerprint leaving it out, the goal tables naming real fields, the scope rules (single drops the survivor goal and partner B, gated fields wait for their feature), `criticalRows`, a goal making its fields countable estimates).
- Bond reserve default (Step 0b): `tests/unit/shared/bond-default.test.js` (both projects: `defaults.bondYears` is 2 (US) and 5 (Canada), a save with no `bondYears` loads at that default, and `getBondYears` falls back to 5 for a non-number in both).
- Cash-flow diagram (Sankey): `tests/unit/{us,canada}/row-sankey-fields.test.js` (the display-only row fields), `tests/unit/shared/list-names.test.js` (names on list rows), `tests/unit/shared/sankey-layout.test.js` and `sankey-model.test.js`, `tests/unit/us/sankey-columns.test.js`
  and `tests/unit/canada/sankey-columns.test.js`, and the Playwright script `test_sankey.js` (both planners: five bar columns in
  the card at 1280x900, names as their own bands and as text, the slider redrawing from the run `render()` gave it, the
  future-dollars switch, unique gradient ids, the tooltip; the desktop full-screen overlay (covers the window, taller, Escape
  closes, focus to ✕ and back); a phone (`isMobile` + `hasTouch`) at 390x844: the card shows only "View full screen", the
  overlay splits Money in above Money out with the group labels in full in a working and a retirement year, the slider
  moves the year; turned to 844x390: five columns at least 900 px wide; no sideways page scroll anywhere).
- `tests/unit/` — the Vitest unit tests for `core/` (design `docs/superpowers/specs/2026-10-21-vitest-design.md`, plan
  `docs/superpowers/plans/2026-10-21-vitest.md`), configured by `vitest.config.mjs` (two projects, `us` and `canada`; each passes its
  country as an ssr resolve condition for `#country/*` and as `inject('country')`). Layout: `clock.js` (pins the system time to
  2026, the only setup file), `shared/*.test.js` (run in both projects: the guards `guard-imports`, `guard-exact` and
  `guard-isolation`, and the tests of the helpers), `us/*.test.js` (US project only), `canada/*.test.js` (Canada project only)
  and `helpers/`. Every test calls `world()` for a fresh module graph and loads `src/` through it. Helpers:
  `world.js` (`world()`, `load`, `setState`, `setTaxYear`; the only file that imports `src/`), `engine.js` (the cached
  `simulate`, `runHistoricalCycles` and `monteCarloSummary`; the uncached `simulateRaw`, `simulateHistoricalRaw` and
  `runHistoricalCyclesRaw`, matching the `window.__test_*` hooks; `simulateHistorical`, `runMonteCarlo`; the suites
  `shared/monte-carlo.test.js` (the seeded Monte Carlo) and `shared/result-cache.test.js` (the result cache) test these),
  `rules.js` (`withRuleRow`, `withCompiledFlags`), `count.js` (`makeCounter`), `markup.js` (values the old pages read from the
  DOM or the markup), `us-contributions.js` (the contribution-function hooks), `bond-refill.js` (the cases of
  `refillBondReserve` and `rotateIntoBondLadder` shared by the two `bond-refill` files), `historical-parity.js` (the scenarios
  and comparison of the two `historical-parity` files) and `us-plan.js` (a port of the test-only plan-mode hooks
  `__test_runPlanMode`, `__test_planTrace` and `__test_rowFnFor` of `src/us/ui/install-test-hooks.js`, and in `usOptimizer` of
  its optimizer hooks `__test_simulate`, `__test_objectiveScore(id, sim)`, `__test_objectiveBreakdown(sim)`, the plan search
  and the override setters, each re-planning the cliff plan first as `ensureTestPlan` does; keep it in step with that installer;
  the `multi-lever.js` helper of the retired optimizer suites went in Batch 5 step 5). `tests/estate_optimizer.js` is the one Playwright remnant of the move to Vitest (the 5 optimizer-ranking checks
  of the old `estate` script, which need the `ui/` `computeRothOptimizer`). See "Where a new test goes" in CLAUDE.md.
- Vitest timing: the US project took about 152 s on the development machine before the history search, over the "under two minutes"
  CLAUDE.md used to say; the history suites add about 11 s. A run on a loaded machine is slower.
- `tests/unit/us/flat-bracket.test.js` (Vitest, in `npm test`, 18 checks): the flat-bracket card's pick `pickFlatBracket` (a
  tie keeps the current bracket, else the lowest tied; the "No conversions" row (`bracket: null`) wins only on a score more than
  $1 higher or a later depletion, loses a $1 tie to the current and to the lowest tied converting bracket, and is dropped by the
  guardrail like any row; the guardrail drops a higher score that depletes; the passing pool still
  ranks the later depletion first; when nothing passes, the latest depletion group and the $1 tie) and the shared guardrail
  `notWorseThan` (literal cases).
- The old optimizer suites (`roth-optimizer-per-year.test.js`, `multi-lever-optimizer|mix|combined|determinism.test.js`) and the
  root script `test_optimizer_ui.js` were deleted with `optimizeMultiLever` in Batch 5 step 5 (V149). What of them survives: the
  mix weights and a forced mix year are in `tests/unit/us/mix-fallthrough.test.js`, the plan card's same answer in nominal and real
  mode is section 6 of `test_plan_optimizer.js`.
- Stateless-engine checks (design `docs/superpowers/specs/2026-10-22-stateless-engine-design.md`, plan `docs/superpowers/plans/2026-10-22-stateless-engine.md`):
  `tests/unit/shared/engine-ratchet.test.js` (Vitest, in `npm test`; the ratchet: identical inputs give identical output, the order of
  runs does not matter, a deep-frozen state runs, and a historical run planned nested equals one planned after a refresh);
  `tests/engine_purity.js` + `tests/engine-purity.json` (in `npm test`: the `storeModules` list (the single source of the store modules), the `adapters` list (store-reading modules above the engine, excluded from the engine set: the two `store-context.js`, the shared `simulate.js` and US `cliff-plan/planning.js`), the `stillReaching` list of engine modules that still
  reach the store modules, empty in both countries since Stage 4, so the check now means "no engine module reaches the store" and
  fails on any that does, and the registry of every module-level mutable in the engine modules by kind: memo, scratch, constant,
  counter, cache); `tests/state_writes.js` + `tests/state-writes.json` (in `npm test`, after `engine_purity.js`; undo history PR 1: parses every `src/` file with espree and eslint-scope and counts the direct writes to the store's `state` (an assignment, update, `delete`, mutating call or `Object.assign` on `state` or a chain rooted at it, or a call of `assignState`, resolved to an import from `shared/core/store.js`; a write inside a function passed to `applyEdit` / `withTemporaryState` and the files `edits.js` and `store.js` do not count). The JSON is a ratchet, file to count: a new writer or a higher count fails, a lower count fails with `lower <file> to <n>`, a file with no writes left fails with `remove <file>`; `node tests/state_writes.js --write` rewrites it; after undo PR 4 the JSON holds only the two `main.js` start-up lines); `tests/estimate_sites.js [file]` (in `npm test`, after `engine_purity.js`; Batch 5 follow-ups S1 Task 2f): parses
  `src/us/core/projection/run-projection.js` (espree) and checks every MAGI-estimate site of the US year loop against the site table
  in [magi-iteration.md](magi-iteration.md) ("The IRMAA tier holds within a year"): every `estTrad = ...` site (not the declaration,
  not the update's `estTrad = next;`) sits in a block ending in `continue;` that assigns `irmaaHold` / `irmaaHoldA` / `irmaaHoldB` or
  says `// hold: kept` (since S3 Task 8d, every such block also assigns `acaShown` with the holds); every object literal keyed `estTrad` lists the three holds (and `acaShown`); no other assignment form to `estTrad`; every
  `replaying = true;` block restores `estTrad` and sets `replayRec` (the `forcedPass = true;` block `forcedPick`, the `capPass = true;`
  block `capPick`); and the counts are the table's (13 sites, 4 literals, 7 replay blocks, 1 declaration, 2 updates); `tests/replay_check.js [--root DIR] [--sets
  snap,grid,lever,plans] [--scan N]` (Playwright, not in `npm test`, about 75 s): the engine's replay check (`ctx.test.replayCheck`,
  `window.__test_replayCheck`) over the US snapshot scenarios, the conversion_sizing grid, its lever variant (the two-return and MFJ
  couples at 62 and 66 with the withdrawal toggle on), the plan tests' phased fixtures (plan-search, order-lever, two-return-split,
  split-order-floor, gains-capped, stored-plan; planned with the toggle on and off, choose with both levers and the apply of what it
  recorded, Optimize on two) and, with `--scan N`, the first N solver_scan households in both modes: every replayed and forced pass
  and every seeded phase's first pass repeats its source (the IRMAA holds entering it; a replay's conversion and settled MAGI, the
  forced pass's conversion and pre-settlement MAGI); prints `replayMismatch` and the `replayChecked*` counts per kind and set, exit 1
  on a mismatch; `tests/analysis_parity.js --base DIR [--households a,b] [--ignore-us-keys k1,k2]` (Playwright, not in `npm test`: compares
  `window.__test_analysisBundle()` of two built trees per household, a never-refreshed pass and a refreshed pass, with self-checks
  that the plan households PLAN_G58 and PLAN_G62 still plan and that PLAN_G58's no-refresh path is exercised;
  `--ignore-us-keys` drops those keys of the bundle's `us` part in both trees before comparing, for a base that still has a part
  this tree removed (Batch 5 step 5: `perYear,multiLever,scheduleCost,card`); the base of every stateless-engine stage is the stage 1 tree). The households of both live in
  `tests/helpers/plan-households.js` (its property households pin withdrawal timing `'end'`; `households()` runs PLAN_G58 and PLAN_G62 at the default `'mid'`). `__test_analysisBundle` (the guidance list's field impacts (`impacts`), the verdict and the moves (`verdict`, `moves`), the CAGR
  sweep, the unusual-assumption impacts, `us.planEndValue` (the after-tax end value on one historical path), the flat-bracket card, in both display modes; it throws if the state changed)
  and `__test_replaceState` (replace the state as load / undo / reset do, without `render()`) are installed by
  `src/shared/ui/install-test-hooks.js`; each country installer registers its part with `assignCountryAnalysis`.
- `tests/npm_test.js [--jobs N] [--list]` — `npm test` itself (2026-12-04; it replaced the `&&` chain in `package.json`, same 88
  steps in the same order): the build, then five groups one after another, and a failed group stops the run once all of its steps
  have finished: `build`, `guards` (the generator checks, the module-map check and the structural guards, `assemble_html` through
  `src_paths`), `vitest` (alone: it keeps every core busy), `checks` (`golden` through `legacy_state`) and `snapshot_ui` (alone: 8 pages
  of its own and wall-clock waits). A pool group runs N steps at a time (default half the logical CPUs, at most 4; `--jobs 1` is the
  old one-at-a-time order) and prints each step's whole output when it ends, then the slowest five. While a pool runs more than one
  step it sets `FIRE_TEST_WORKERS=2` for the page-pool guards. A new check is added to its group's list in `tests/npm_test.js`, not
  to `package.json`. `tests/helpers/page-pool.js` — `runChunked({ items, chunk, workers, open, run })` runs a guard's households
  on several browser processes at once (one Chromium per worker, so the pages cannot share a renderer), a chunk per `page.evaluate`,
  and returns the results in item order; `workerCount()` reads `--workers N`, else `FIRE_TEST_WORKERS`, else half the logical CPUs,
  at most 4. Used by `bracket_search.js` and `conversion_sizing.js`.
- `tests/golden.js` — hand-verified year-by-year drawdown/compounding math
  checks, run via `npm test` along with the other `tests/*.js` files listed in
  `tests/npm_test.js` (all wired into CI). `tests/unit/us/tax-brackets.test.js` and
  `tests/unit/canada/tax-brackets.test.js` (Vitest, in `npm test`) cover every tax
  schedule (federal, each state/province, NIIT, OAS clawback) against hand-computed
  literals and per-bracket reference sums; run them whenever a bracket or tax function changes.
- `tests/unit/us/aca-enhanced.test.js` (Vitest, in `npm test`) — the ACA applicable percentage: the enhanced banded table (IRC 36B(b)(3)(A)(iii)) and the regular one, and `acaNetCost` at 200%, 300%, 305% and 500% of FPL (hand-computed).
- `tests/unit/us/aca-reconcile.test.js` (Vitest, in `npm test`) — the return's price: `acaCoverageKind` for each branch, `acaNetCost` with `recon` 1/2/3 (Medicaid stays 0 over the line), and `healthcareCost` capturing `ACA_KIND` (hand-computed); a drift sweep (counted) checks that the in-year price matches `acaCoverageKind` over a MAGI grid crossing the Medicaid line, 100%, 133%, 150% and 400%, in an expansion and a non-expansion state, with the Medicaid box and the enhanced credit on and off, and the 2027 work requirement and its child exemption.
- `tests/unit/us/se-settlement.test.js` (Vitest, in `npm test`) — the 162(l) settlement of a held phase: the identity and the next year's `seSettlementIn`, the settled MAGI against the `ctx.test.seNoSettle` run, the return's price (`acaNetCost` with the paid kind), the legal bound, `settleChoice` (pure), the 400% jump claiming `lo`, the reconciliation price under the Medicaid line and under 133%, an uncredited year claiming the credit, a forced unheld year with no deduction, two returns, the year-0 IRMAA stand-in (step 1 at the premium paid, not the top tier), IRMAA two years on and the appeal at the settled MAGI, the forced pass under a carry in both directions (and an inherited-path re-record net of the refund under a tipping balance due), historical / Monte Carlo determinism, and the Task 5 probe households (5.02 chosen on an exact tie with the year-0 stand-in at the chosen return's MAGI, a forced held year's kind from its realized pricing, an itemizer's settled medical expense, the kinds reset before the capture) (hand-computed or two runs in one process; the cases not constructible are listed in its header).
- `tests/unit/us/se-carry.test.js` (Vitest, in `npm test`) — the 162(l) carry through the test switch `ctx.test.seCarryAt`: a zero carry changes nothing, a refund lowers next year's draw, a refund that tips a draw year into a surplus and a balance due that tips a surplus year into a draw keep the year's guardrail record and `firstWithdrawal` (read from `flowOwn`), and the last year's carry goes to the estate's cash (two runs compared in one world).
- `tests/unit/us/row-cost.test.js` (Vitest, in `npm test`) — `rowCost` / `rowTax` (hand values: the paid figures, or a settled row's return) and the registry's `lifetimeCost` scoring a settled run on its return (the FP 82,000 household).
- `tests/unit/us/se-settlement-plan.test.js` (Vitest, in `npm test`) — the cliff plan judges a held phase on its settled return: the natural record's `realized` and `cliffCost` (the return's premium, IRMAA at the settled MAGI), a kept trial's `cliffCost` at the moved return premium, the natural score as the unsettled score plus `seSettlement` (`ctx.test.seNoSettle`), a stay-under the return breaks is not `ok` and not chosen, `lambdaNeed` unchanged by a carry (`ctx.test.seCarryAt`), and `computeCliffPlan`'s candidate cost from the settled rows (every run through `runPlanMode` with an explicit plan mode; the cases not constructible are listed in its header).
- `tests/unit/us/bracket-search.test.js` (Vitest, in `npm test`, 181 checks) — the cliff plan's bracket search (Batch 5 step 3a, spec A2-A3, the search switched on per test): `bracketCandidateBetter`'s every branch (depletion, the first home draw, the 0.1% threshold edge and the $1 floor; a richer plan drawing on the house sooner never wins), the search's order and report (the CA gap case at 100: brackets 22, 10, 12, 24, 32, 35; the kept bracket owns `candidates` / `kept`; it keeps a higher bracket), skipped for conversions off, no window age, `bracketSearchOff`, the guard off and `search: false`, and the scan grid's first 24 converting households never deplete or first draw on the house earlier than the user's bracket. And the user bracket's sized plan (Bond reserve follow-ups PR B: an RI held couple keeps the user's bracket, the swap's plan and candidate equal search off's, the build household runs no user pass, `rankEvenly` runs none, the `report.sized` key list, `userBracketStands` on hand-written measures). And the conversion bracket in the engine (spec A4): a plan carrying `bracket` 24 made for the 22% setting runs as the 24% setting row for row (the CA gap case, and a `marryLater` couple across the marriage), a plan whose `bracketFrom` is not the setting is ignored, the override map wins over the plan's bracket, `apply` reproduces `choose` with the bracket held (the CA and NY gap cases), and `sim.homeDrawAge` (an owner with only home equity draws on it in year 0 and depletes later; a renter and a funded owner `null`; not enumerable). Every run through `runPlanMode` with an explicit plan mode (the engine and plan tests). (The two checks of the old optimizers against the searched plan, Task 5, went with them in Batch 5 step 5.) And `computeCliffPlan`'s step 4a options: `rankEvenly` with `tieBracket` 22 keeps the same bracket and the same per-bracket entries at the settings 12 and 22 (CA, TX and a named grid household where the strict-win default differs), `objective: 'lifetimeCost'` scores every entry `-cost` and keeps the cheapest at equal ages, a zero cost scores `+0`, `offMemo` (six keys, reused, equal with and without a memo, also under a `mult`), and `bracketEvenBest`'s tie rules on synthetic entries.
- Batch 5 step 4a suites (Vitest, in `npm test`; spec `docs/superpowers/specs/2026-10-25-b5-stored-plan-design.md`): `tests/unit/us/plan-shape.test.js` (30 checks: `makePlan`'s key order, defaults, unknown-field throw and frozen lists; `PLAN_LEVERS` (4d; `ORDER_LEVERS` in 4c) and `orderPhasesOf` (4c); the plans `computeCliffPlan` returns carry `PLAN_KEYS`; every intent `choose` records over every bracket on the gap households and 48 scan households is in the id lists); `tests/unit/us/plan-mult.test.js` (20 checks: `phaseOf` at `rmdStartAge` 73 and 75, the multiplier in the `choose` trace's `lambda`, `[1, 1, 1]` byte-identical to no `mult`, a non-unit `mult` reaching the plan); `tests/unit/us/guard-normalize.test.js` (the stored plan's guard: a valid plan kept as the same object and JSON, the default `null`, a 4a / 4b plan (levers, orders, orderPhases null) and a two-phase `orderPhases` kept (4c), 33 malformed kinds each dropping the whole plan, the `rothConvBracket` fallback and its numeric strings, the inlined objective ids equal the registry's); `tests/unit/us/stored-plan.test.js` (130 checks: `storedPlanVerdict`'s table; the automatic plan stored as is is used on a tie and the rest of the report is unchanged; no stored plan, no `stored` key; the `score`, `depletes`, `home` and `lifetimeCost` verdicts; a changed bracket setting; `stored.converts` (no bracket clause with the ladder off or its ages before the plan); another tax year (repriced, the verdict the measures imply); the guard off; the summary of an applied plan); `tests/unit/shared/success-with.test.js` (both projects: `monteCarloSeed` leaves out `storedPlan`; `runHistoricalCyclesWith` / `monteCarloSummaryWith` equal the fresh functions on US and Canada households, the wrappers return the With entry, another plan has its own entry, the key leaves out `storedPlan`); `tests/unit/us/plan-search.test.js` (274 checks: with per-year conversion sizing on (Batch 5 step 5b piece 3, revision 2 Task R2), NY at 75 on endValue: the trials' unsized measures equal the switch-off search's, the sized base wins carrying `conv`, passes `isValidStoredPlan` and is the plan used once stored, and on lifetimeCost the search's winner, a sized trial (Batch 5 step 5, Task 4), carries `conv`; the sized trials (Task 4): SIZED66 (two single returns, 66) wins with a sized trial carrying `conv`, reproduced through `apply`, the sized trials being the first `SIZED_TRIALS` distinct plans of the rank's order, each no earlier than its unsized self, the winner their best; sizing off or conversions off sizes nothing and equals `sizedTrials: 0`; `k = 0` (the option or `testHooks.sizedTrials`) is the unsized search, its winner recomputed from the trials; `optimizePlan` on the gap households at 100 and 75 never earlier than base, at least base's score, its winner reproduced through `apply`, deterministic; the depleting household; a stored search winner (SINGLE52, `lifetimeCost`) used with `'better'` and kept by a second search; a win by later depletion (MFJ58); a stored plan the guard does not use that wins on another objective (MFJ62: `winner` 'current', the gain against base, used once re-stored); 4c's `levers`: `{ order: false }` is the 4b search on SINGLE52, the default keeps the properties there and on H1 with the toggle on).
- History search suites (Optimizer plan quality Part 3, US V235; Vitest, in `npm test`; spec `docs/superpowers/specs/2026-12-08-history-ranking-design.md`): `tests/unit/us/history-rank.test.js` (60 checks: the outcome summary of a set of start years, `statsOf`, `historyBetter` and `historyFloorOk` with both rankings, the material and fine tolerances at their boundaries (D10), the floor against candidate 0 (D11), negative end values (D26)); `tests/unit/us/history-search.test.js` (69 checks: the early statuses and `searched`, candidate 0 and 1, the coordinate passes and which fields are searched (D19, D22; the bond settings off by default, bond reserve Step 0, and the cases that search bond settings pass the tests-only `bonds: true`), the budget and the re-rank that always finishes (D12), the winner kinds, the `step` / `plan-next` yields and the `done` / `estimate` counts (D7)); `tests/unit/us/plan-fingerprint.test.js` (the legacy fingerprint keeps its stored values; `historyPlanFingerprint` sorts keys at every depth, reads the inputs raw, and includes `marketScenario` and `ssLateStartEnabled`); additions to `stored-plan.test.js` (183 checks, 133 before: a history plan's `madeFor`, `historyPlanVerdict`, the stale block, a variant dropping the plan), `plan-search.test.js` (`optimizePlanSteps` drained equals `optimizePlan`; trials carry `plan` and `report`), `plan-shape.test.js` and `shared/monte-carlo.test.js` (`fnv1a32` from its new module). `test_plan_optimizer_history.js` (root, `npm run test:ui`, about 30 s) drives the card: the three goal radios, progress and Stop, an edit during the search, Apply with settings as one Undo step, a stale plan after an edit and its return after reverting, a reload, a market scenario, the D25 refusal, the end-value Search with a history plan applied, the claiming card's line (D17) and a 390 px width, and a cleared applied plan marking the result stale (during a search and after it).
- `tests/unit/us/order-draw.test.js` (Vitest, in `npm test`, 65 checks; Batch 5 step 4c) — the draw step's order intent: `drawMixedStockAccounts` with `wd.taxAwareOrder === 'traditional'` draws penalty-free traditional before taxable (hand formulas for the draw solver's answers: at zero tax a sale is exactly the need), the explicit mix wins and leaves `wd.orderable` false, smoothing still runs with the toggle on (A1), and the bucket path's stock step.
- `tests/unit/us/plan-met.test.js` (Vitest, in `npm test`, 34 checks; Batch 5 step 4d, R1 (a)) — the per-return met guard: in a two-return year a stay-under or fill on Partner A's or B's line is met only when the household MAGI is on its side of the plan's line and the intent's own return MAGI is on its side of the return's own line (`plan.own`; plans carry own - 1 or own + 1).
- `tests/unit/us/penalized-drain.test.js` (Vitest, in `npm test`, 18 checks) — `takePenalized` drains the penalized source it picks: two early Roth IRAs holding both buckets, and a penalized IRA beside a SEPP 401(k), each emptied in one pass per candidate (room `min(bucket, share x pool)`, `groupRoom`), not halved over the 40 passes; a candidate that covers the need stops there.
- `tests/unit/us/free-room.test.js` (Vitest, in `npm test`, 43 checks) — the penalty-free draws drain the free money they may use (room `min(bucket, share x pool)`, `groupRoom`): `takeTraditional` and `fillTraditional` beside a SEPP account, the split draw and its fill across both partners, `takeRoth` beside a penalized Roth IRA, each a stock call then a bond call with nothing stranded; an early Roth IRA's basis is free room in either bucket, and an early Roth IRA whose basis is less than its dollars has its whole basis as room in the stock bucket; the Roth rooms' sum never draws more than the bucket while the draw stays pro rata to the rooms.
- `tests/unit/us/split-draw.test.js` (Vitest, in `npm test`, 49 checks; Batch 5 step 4d) — the split draw: with `wd.splitFirst` set, `takeTraditional` and `fillTraditional` draw one partner's penalty-free accounts first (`wd.onlyPartner`), then the other's, and `profile.ownerShareA` is the realized share (A first, B first, A running out, a fill, a MAGI cap across both partners); `splitFirst` -1 is the pro-rata solver to the bit; `solveSplitForNet`'s probe share equals the pro-rata solvers priced at share 1 (A) and 0 (B).
- `tests/unit/us/two-return-split.test.js` (Vitest, in `npm test`, 158 checks; Batch 5 step 4d) — the split stage of the phased year on `tests/helpers/plan-households.js`'s `SPLIT_H1`, `SPLIT_ML` and `SPLIT_CONV` and three scan-grid two-return rows, the lever passed explicitly (`levers: { order: true, split: true }`): `SPLIT_H1`'s A-first at 60 (`magiB` the pension alone, `magiA` the whole draw, the trace's `shareA` 1, no lines); under ACA both phases ran with their own lines (A's non-empty, B's empty) and `apply` replays whatever is kept; survivor symmetry with identical partners filing single and the lever on (A-dies equals B-dies, no split kept); an order rejected then a split kept at the same age (C2); no split in a conversion year, after a marry-later wedding, or filing jointly; the lever off is the lever-free `choose` row for row; `apply` of `choose`'s intents, orders and splits reproduces `choose` (including a kept stay-under on A's own ACA line in a split year); a partner under 59.5 without Rule of 55 is never split and the years are the lever-free run's; `apply` skips a split the year cannot carry (`splitSkipped`) with the rows of the plan without it; the counters (`splitYears = splitApplied + splitSkipped`); `apply`'s B-first; the estate's end-tax profile at the start-of-year share in a last-year split; and the per-return met guard at the trial and `apply` call sites (at 65, with A drawing first, a stay-under on A's IRMAA line that meets the household line but not A's return: trial not ok, `apply` falls back).
- `tests/unit/us/split-order-floor.test.js` (Vitest, in `npm test`, 46 checks, 48 with the sweep; Batch 5 step 4d, Task 8) — the order-only floor of the both-levers plan: on two scan-grid two-return households where the order lever alone keeps more (Task 7's worst, smooth 52 SEPP converting, and smooth 62) the toggle-on plan and report are the order-only planning's (`levers` the caller's, `leverTrack` 'order'); on default 58 Rule of 55 the joint plan stands (`leverTrack` 'joint', splits kept; since S3 on smooth two returns 58 / 750k+750k / 300k / 130k / SEPP, better by a later depletion, where it was better by more than 80,000 on another household); with no split recorded at any bracket (conversions off and on), one return (MFJ), toggle off and either single lever, no second track runs (`planStats.orderTracks`) and the plan is the order-only one; the order-only track reads the caller's `offMemo` (a sentinel entry reaches the winning report); a tie goes to the order-only track; stage 2 never re-runs a splits-only top as its own no-orders try (a joint win on smooth 58 Rule of 55). With `FIRE_SPLIT_FLOOR_SWEEP=1`, the sweep over the grid's 192 two-return households x 2 modes: the order-only plan never beats the toggle-on plan (0 of 384; about 51-54 s alone).
- Batch 5 step 5b piece 3, Task 3 and revision 2 Task R2 (Vitest, in `npm test`): `tests/unit/us/conversion-plan.test.js` (225 checks since S3, 230 at S2; S3 Task 8e restated the gap-households checks for the all-none candidate (`SIZED_KEYS` gains `allNoneTried` / `allNoneAges`, the kept conv counts `accepted + allNoneAges.length`, the block removed whole fails `greedyAccepts`, each walk age removed alone; the TX@100 known exception is 70 since S3, NY@100 keeps 4 walk `'none'` ages) and the run-budget case, and added `leverPassStands` by hand (9 checks); the whole-run sizing pass in `computeCliffPlan` with sizing on, runs in one process against sizing off: `greedyAccepts` by hand; on the gap households and the two-return couple at 75 and 100, `report.sized`'s shape and counts (`tried` less `noneTried` is the shortlist up to 24 (S2), `accepted` the ages accepted, `convIntents` the kept conv's targets by kind, zero when not kept), never an earlier depletion or first home draw, a kept pass wins by `bracketCandidateBetter` and is reproduced through `apply`, each kept age removed alone would not be accepted back, and at least one keeps (NY at 75; 5 of 8 do since the surplus-year refill and B0.11.10); a kept pass on NY at 75 (the candidate appended, `keptIndex` and the kept bracket's `brackets` entry, the plan the unsized one plus `conv`, the summary's clause); the run budget at the seam (`ctx.test.convRunBudget` 1: one run, `budgetHit`; null is the full budget); the CA couple not kept at both lengths (the plan and report the unsized ones apart from `report.sized`); the light refresh (`search: false`) never runs it (no `report.sized`, the same engine counters as the unsized call); a partly scheduled window sizes, a fully scheduled one does not; a stored plan carrying `conv` passes the guard and survives `normalizeState` (TX at 75: the automatic plan's own targets tie and are used; every window age `'none'` loses on the score and the automatic plan runs); the summary's conversion clause on hand-built plans, merged with the bracket clause into one "Conversions:" clause, R5 I-3).
- S2 Task 6 (Vitest, in `npm test`): `tests/unit/us/conversion-none.test.js` (11 cases: PR 1 of the history ranking spec adds four, the full no-conversion candidate on the grid's MFJ 58 / 500k / 300k / 60k (the automatic plan ends no lower than its conversions-off planning and holds its stay-unders), a stored plan not reaching the nested planning, `samePlanShape`, and the toggle on never ending below toggle off on MFJ 52 / 1500k / 2M / 60k (the conversions-off lever planning's orders kept); S3 item 3 adds two, the no-conversion candidate kept on the scan grid's single 62 / 500k / 2M / 130k (the none family, 'none' at every window age, every window row converting 0, the same run at every flat bracket, the summary's one sentence) and not kept on the snapshot household; S3 Task 8e adds two, the all-none candidate turning a depleting household's over-the-line block off at once and only ever replacing the walk's plan by a better one, accepted and refused; 'a full budget tries no none age' restated: every `'none'` in the plan is the candidate's; Batch 5 follow-ups spec 4.2) — "convert nothing" in the whole-run sizing pass, on the snapshot's `std G two returns 62 aca smooth`: `cliffConvNone` is the proposal run's trace ages whose winner is `'none'` (ascending, non-enumerable, absent on a `conv: null` choose and on apply); the kept plan's `'none'` ages convert 0 through `apply` (and convert without them), `report.sized.convIntents.none` above 0; with `ctx.test.convRunBudget` equal to the shortlist's length no `'none'` age is tried (`noneTried` 0, `budgetHit`, no kept `'none'`) and `noneProposed` is the proposal run's `cliffConvNone` length.
- Batch 5 step 5b piece 3, Task 2 (Vitest, in `npm test`): `tests/unit/us/conversion-choose.test.js` (158 checks: the near-tie filter (`convOffered`, and the TX single at 52 whose bracket stands), `choose` with
  `conv: {}` and sizing on: the one-dollar test (22 cents inside the 22% band, `convScore` hand literals), `pickConvTarget`'s tie rule,
  `bridgeShort` / `bridgeNeed` / `benefitIncomeAt` / `penaltyFreeMoney` by hand, the bridge (early years only) on the TX single at 52 with taxable
  400,000 and a 12% bracket (b32 dropped, b22 not; the traced figures without the need are not short), `apply` of choose's
  `cliffConvIntents`, intents, orders and splits reproducing choose on the TX, NY and CA gap households, the two-return couple, a
  self-employment household and a year-0 Medicare household without prior MAGIs (rows, `depletedAge` and `homeDrawAge`; Fable M-6);
  revision 2 (Task R1, spec B0.11.1): ties to the bracket on the TX single at 75 (its $0-tie years 66-74 record no intent, convert
  the bracket amount and are apply's unsized years), and the bracket winning year 0 with the IRMAA stand-in priced (Fable I-4: TX
  at 66, bracket 10, taxable 100,000, spending 40,000; `rows[0]` is the `conv: null` run's); revision 2 (Task R2, spec B0.11.2): the
  shortlist on NY at 75 (`cliffConvShortlist` is the trace's best non-dropped candidate other than the bracket and none, each priced
  year, recorded whatever wins; absent with conv null, in `apply` and with the switch off, empty on exempt ages); the CA couple's `'none'` winner at 62 with a kept
  order phase; a per-return line (A's 400% line at 61); the switch off and every age exempt record nothing and are the
  `conv: null` run).
- Batch 5 step 5b piece 3, Task 1 (Vitest, in `npm test`): `tests/unit/shared/conversion-targets.test.js` (21 checks, both
  projects: `resolveConvTarget` on hand-built lines, one case per branch: `'none'`, a bracket and its cap, a household line under
  and over, a per-return line on A and on B, a line at or one dollar over `preMagi`, an absent id or return, a return with share 0,
  the cap at `convertible`; `convLineTargets` keeps the ceilings `'under'`, the ACA floor `'over'` and drops `senior` / `ctc`;
  `pickConvTarget`'s ties to the bracket (revision 2: the best starts at the bracket entry, dropped or not, and only a score higher
  by more than $1 replaces it));
  `tests/unit/us/conversion-apply.test.js` (70 checks since S3: `apply` following `plan.conv` with sizing on, two runs in one process on the
  TX early ACA single at 75 and the yardstick's two-return couple: (a) `conv: null` is the plan without it; (b) a `'none'` year;
  (c) `'b12'` at year 0 under the 12% top plus the standard deduction (renting) and below `'b22'`; (d) under the ACA 400% line,
  carried and counted (at 59 since S3: 55-58 now convert over the line); (e) the same at an age already over it, the unsized conversion and run, counted fallen back; (f) exempt
  ages (a bracket map, the yardstick's amount map); (g) the switch off; (h) a per-return target on B (the pension on A: B's return
  below B's line; the yardstick couple: fallen back, the unsized conversion); (i) the real-1966 path, under the line where carried
  and, with targets only at ages that cannot carry it, the unsized path year for year); (j) a line above the year's MAGI plus
  the convertible balance converts the whole balance (capped, counted applied); (k) the forced pick in a sized year: `std R
  everything` at 60 within the 24% top (converged since S1) and, on real 1961, still forced, every pass tied at an overpay of 0, the
  pick the smallest-drift pass (S1 Task 4; since S3 the `'b24'` target is constructed on the automatic plan, which keeps no sized
  year); (l) a plan made for 22% sizes nothing on a variant at 12% (the unsized apply there) and follows `plan.conv` on 22% (R5 I-1;
  since S3 with `'none'` at 55-58, since the line targets alone now size as the unsized run does). `plan-shape.test.js` (30 checks) and
  `stored-plan.test.js` (133 checks since S1) gain `conv`: the key, its default, a legacy v1 plan migrated, a valid `conv` kept and four
  malformed ones and an empty map (revision 2, Fable M-1) dropping the plan; `guard-normalize.test.js` the migrated copy.
- `tests/unit/us/conversion-fill-income.test.js` (Vitest, in `npm test`, 9 cases, US V232) — the bracket fill counts the year's
  investment income as `taxFor` does: `invOrd` fills the bracket (MFJ and single, hand literals), the gains / `invQual` / lump gains
  raise taxable Social Security only (hand literals, 10% MFJ), no income gives the same doubles, the fill lands on `taxFor`'s
  bracket top (the marginal rate over $1,000 on each side), the engine wiring (the row's conversion is the fill at the kept pass's
  `estTrad` and `estGain`), and a Social Security phase-in year whose fill moves with the gain converges unforced.
- `tests/unit/us/conversion-fill-draw.test.js` (Vitest, in `npm test`, 40 cases since S3; S1, S2 Task 4b; S3 Tasks 8-8f: an over-the-line ACA year at 63-64 converts under its IRMAA hold and can release it; the straddle (converged or forced, never unresolved; never kept under its realized price, (g2), a regression check: the failing-first test of the knife-edge is `conversion-aca-ceiling.test.js`'s property); 8c's damped and undamped steps; 8d's probe cases (a year kept under the line, a year truly over computing the S3 row after one probe pass, the two-return and no-share cases, a guard-on ruling-11 year keeping its credit, the replay reaching a probed year; `ctx.test.acaProbeOff` gives S3's run); 8f's two brake cases (with the guard off the line caps a marketplace year over it; `ctx.test.acaBrakeOff` is the planning's planless run, which pins the switch, not the brake), the guard-off cases that test S3's over-the-line behaviour taking `acaBrakeOff`) — the conversion fill counting the year's draw: the fill with the draw (a 10% fill converts $0 in a draw-heavy year), the secant step, the kink, option Y, the forced-pick tie, the IRMAA tier holds and their release, the conversions-off and out-of-window gate (row for row against the holds forced off), the rule-4 release, and the cap pick (a non-ACA year at the cap keeps its smallest-drift pass, is not counted forced, leaves the ACA forced pick alone, skips a pass that released its hold, and is reached by the replay check).
- S3 (Batch 5 follow-ups PR 3, US V153; [us-health.md](us-health.md), "The ACA conversion ceiling"): `tests/unit/us/conversion-aca-ceiling.test.js`
  (Vitest, in `npm test`, 11 cases) — `conversionMagiCeiling`'s ACA rule by direct call (and since V232 its IRMAA cap: the tier line less `MAGI_ITER_TOL`, household and per return) (under the line it caps at the line less
  `MAGI_ITER_TOL`; over it no cap; exactly at it and within $1 under it no room; two returns, a return over its own line uncapped and
  the other's room still capping; over the line and not shown the line still caps, the probe flags; a return with no share not probed;
  over the line the IRMAA hold sets the ceiling, household and per return) and the knife-edge property on three households of S2's
  knife-edge list (no converting row lands over its line by at most `MAGI_ITER_TOL`; the failing-first test of Task 8b's margin;
  not vacuous: a row within $2 under its line). The test-only switches `ctx.test.acaProbeOff` (S3's run without the probe,
  `assignAcaProbeOff`) and `ctx.test.acaBrakeOff` (the guard-off run without the brake, `assignAcaBrakeOff`; in the browser
  `window.__test_setAcaBrakeOff`) sit in `NO_TEST`, `planning.js`, `test-hooks.js`, `run-context.test.js` and
  `tests/state_modules.js`. `tests/cliff_plan.js`: T4.3 runs with conversions on again (Task 8b, follow-up 10: it fails without the
  margin), and case 1 compares the guard-on `off` run with the guard-off default run with the brake off (Task 8f), restoring the
  hook's previous value afterwards.
- S4 (Batch 5 follow-ups PR 4, Task 10; [engine.md](engine.md), "The card-only conversion fields"): `tests/unit/us/conv-held-by.test.js`
  (Vitest, in `npm test`, 10 cases, 53 counted checks) — the card-only row fields `convHeldBy` / `convOverAca` and `CEIL_OUT.kind`:
  the Dana and Chris fixture's dashboard run (59 `'aca'`, 64-66 `'stayUnder'`, no `convOverAca`, at least one `hookStats.heldFills` call per gated year) and the
  card's 22% row (`convOverAca` at 60 and 61 only, run-out 94); `'irmaa'` (a hand-checked year at the 109,000 line); `'aca'` with the
  guard on and with the brake (over the line, held at $0, no flag); `'sized'` and `'stayUnder'` in one run (the NY gap household at
  100); `'balance'` (no fill call); a plain run below its caps (a finite room it converts below; 0 fill calls); a 162(l) year whose estimate differs from the settled deduction and whose kind matches a direct fill with the pass's `estSeA` / `estSeB` (no year was found where the settled pair answers differently); two returns by
  direct `conversionMagiCeiling` call (ACA on A, IRMAA on B, a tie reads `'aca'`). The `'plan'` kind has no household. `tests/snapshot.js
  --compare A B --ignore f1,f2` and `tests/plan_off_anchor.js --base DIR --ignore f1,f2` drop those row keys from both sides before
  comparing (test tooling: S4's proof that only the two card-only fields move).
  `tests/unit/us/conv-zero-by.test.js` (Vitest, in `npm test`, 8 cases, 30 counted checks; the schedule-why plan, revision 2) — the
  card-only `convZeroBy`: the fixture's 'full' years (60-63, 67; each fill capped at the conversion + 1 falls short, a held year's
  reaches it), 'empty' when the balance is gone, 'locked' under a 72(t) series (the scan grid's single at 52: 52-59, then 'empty'),
  never with a held kind and never on a sized year that carried its target (the NY gap household), a `convFell` year that is
  'full', a pinned 0% bracket never 'full', a picked-pass year with the replay check on, and the historical mode (the same age map);
  every window year under $1 has a reason (the schedule's fallback is never reached). The boundary F in [1, c + 1) has no household
  (explained in the header, a controller ruling).
  `tests/unit/us/roth-optimizer-ages.test.js` (Vitest, in `npm test`, 6 cases, 67 counted checks; S4 Task 11, the schedule-why plan) —
  the bracket card's `ageRanges` (runs, gaps, a single age, none, unsorted with a repeat), `scheduleWhy` on constructed rows (ruling 3
  for a converting row in order, R2-3 for a row under $1 in order with whole strings, the label map with an unknown label and
  `constructor`) and `scheduleRows` (which rows show: the window and, outside it, converting or held rows; the collapse: adjacent
  only, never across a hidden age, never a converting row, split years by partner), on frozen input rows.
- `tests/unit/us/plan-superset.test.js` (Vitest, in `npm test`; S1 Task 2g) — the stay-under superset candidate on scan-grid's smooth `single 66; 1500k; 300k; 130k`: `choose` at 24% records 7 intents and the superset `cliffAltIntents` 10 (66-75), and `computeCliffPlan` keeps the superset (the second `all` candidate, later than `choose`'s own) at 24% with 86 / 83 on every election.
- `tests/unit/us/order-lever.test.js` (Vitest, in `npm test`, 492 checks; Batch 5 step 4c) — the order phase of `choose` / `apply` on `tests/helpers/plan-households.js`'s `ORDER_H1` ... `ORDER_H4` and `ORDER_DROP` (Task 2's H1, whose single order the whole-run keep rule drops; the order-year specifics below are its): with the lever off (`levers` null or `{ order: false }`) `choose` is the 4b run row for row with no `orderIntents`; a `choose` with the lever that keeps nothing is `off` row for row; `apply` of `choose`'s intents and orders reproduces it (rows, `depletedAge`, `homeDrawAge`) with an order phase on both traces, including a combined order + cliff year (H2), a two-return year before a marry-later wedding (H3) and a kept order year with no lines (H4); the `drawOrder` label and the larger traditional draw in H1's order year; `apply` skips an order the year cannot carry (an age after taxable is gone, a bucket down year on the 1973 path) with `planStats.orderSkipped` and the rows of the plan without it (A7, A13); an explicit mix year gets no order (A6); every kept order is a strict win with `ok`, and ORDER_DROP's order year re-scored by hand (`afterTaxValue` of `natBal` / `orderBal` less the IRMAA) to the bit. The keep rule (Task 3): on H1 with the toggle on the plan keeps a subset of `choose`'s orders, `orderPhases` is `orderPhasesOf` of them, `levers` a copy of `PLAN_LEVERS` (4d), the `apply` run no earlier than `off`, `keptIndex` and the lever's report fields; toggle off (and `levers: { order: false }`) the 4b plan and report; ORDER_DROP drops its order (a lever candidate lost on depletion); a grid household whose orders span three phases keeps phase 2's alone (stage 2); the summary's order clause; the whole-plan check (`keptBracketOf` / `leverPlanStands` on a synthetic brackets pair: a lifted 22% best that moves the kept bracket to an earlier home draw does not stand); and A2 over the scan sample (`i % 16 === 0`), H1 and the gap households: the kept toggle-on plan is never earlier than the kept toggle-off plan on either age, nor lower by more than $1 at equal ages. And the user bracket's sized plan with the levers (Bond reserve follow-ups PR B): an RI held couple whose user's 22% sized replaces toggle off's plan through the one pass (no `offPass`; the start check's `'revert'` seam leaves the swapped plan), and the TX single 58 (build) where it replaces toggle off's own pass (`offPass`) and toggle on's lever pass falls back to it; both never earlier than toggle off.
- `test_live_withdrawal_mix.js` (Playwright, root, `npm run test:ui`; Batch 5 step 4c, 17 checks with 4d's) — the "Tax-aware withdrawal order" checkbox is now the order lever: on `ORDER_H1` (MFJ 62) the plan keeps orders at 65-67 and the rows carry `drawOrder: 'traditional'`, the light and deferred plans agree on `orders`, the toggle with the cliff plan off changes no row (A9), and the info tip opens. Batch 5 step 4d adds a split check on `SPLIT_H1` (a couple filing single): toggle on, `fireProjectionRows[0].drawSplit === 'A'`, toggle off, no row carries `drawSplit`, and no horizontal scroll at 390x844.
- `tests/unit/us/irmaa-next-tier.test.js` (Vitest, in `npm test`, 4 cases; 2026-11-09) — `apply` of an IRMAA stay-under whose tier is under the year's floor: a single 75-year-old (TX, inflation 0) whose RMD and Social Security are over tier 1 and whose natural draw is over tier 2; a tier-1 plan stays under tier 2 (`planStats.nextTier` 1, `absent` 0, a Roth draw replaces gains), row for row the tier-2 plan's run; a tier-5 plan (above the reach) and an absent `aca400` intent still count `absent` and keep `off`'s rows.
- `tests/unit/us/gains-capped.test.js` (Vitest, in `npm test`, 814 checks since S3; Batch 5 step 4b) — `takeStockTaxable` is `takeTaxable` to the bit without a cap and holds every stock-account taxable sale to the room under one, counted in `wd.cappableGain` (the ladder gain, the bond reserve and the release not counted; each strategy capped); `underEligible`'s gains-capped term (household lines only, no free-money bound, owner ruling R0 (c); a `c` with no `natGain` reads the old answer); the TX gap household's ages 62-63 kept as `aca400` stay-unders on the kept bracket, met and cheaper than `off`, never earlier than `off`; its year 0 at 22% offering a gains-driven stay-under that meets the line (also with `cash: 0`); `apply` of `choose` row for row on it and two gains-driven scan households; `magiStats.planMissed` 0 over its planning and historical cycles. And `planCandidateBetter`'s home-aware rule (decision 9): pure cases (an earlier depletion or first home draw never kept, a later one on either wins, then the $1 score test, then fewer intents; T5.1's cases without `homeDrawAge` unchanged); a property over 96 scan households (every 16th, both withdrawal modes, `search: false`; since S3 plus the grid's entry 11, the one household that moves, since none of the sample does: 814 checks) and the gap households (at 75 and 100, plus one searched planning each) that the kept candidate is no earlier on either age than `none` and the plan's run no earlier than `off`; the old rule replayed over each report never kept an earlier home draw (0), and the household whose kept family the rule moves (`none` -> `all`, a later home draw at equal depletion and value) is pinned.
- `tests/unit/us/state-rules.test.js` (Vitest, in `npm test`; US only, the Canada table is covered by `tests/unit/canada/province-rules.test.js`) — the state-tax table: every jurisdiction present, every field explicit, schema ranges.
  `tests/unit/us/state-mechanisms.test.js` — each mechanism on a synthetic jurisdiction `zz` (hand-computed): recapture, step tables,
  every credit kind, per-person exclusions, columns, indexing, and the `taxFor` per-person plumbing.
  `tests/unit/us/state-primary-sources.test.js` (Vitest, in `npm test`; V1, 2026-11-16) — one case per state rule figure
  corrected against the state's own forms or statute, on the real row at projection year 0 (hand-computed, form line
  cited).
  `tests/bench_runs.js [--root DIR]` — the timing gate (400 `simulate()` + 120 historical runs, median of 3, per
  state); not in `npm test`; compare a worktree of the previous commit (run `npm ci && npm run build` in the worktree first) with the working tree (+5% allowed).
  Wall-clock noise between runs is ±10% on this machine, so for a decision compare two trees in ONE process, interleaved
  (load each tree's `Planner_US.html` in its own page, alternate rounds, take medians), and use `bench_runs.js` for the record.
  `tests/bench_runs_interleaved.js --base DIR [--rounds 11] [--states ...]` is that comparison: bench_runs.js's workload,
  two trees in one process, interleaved rounds, medians; not in `npm test`; `--household appeal` (E3) times the IRMAA
  appeal household (age 66, retiring at 67) instead of the default one; `--household split` (Batch 5 step 4d) times `SPLIT_H1` (a couple filing single, the toggle on, its plan applied), both partners 60; `--warm-analysis` runs `window.__test_analysisBundle()`
  once on each tree's page before the timed rounds (both trees need the hook: the stateless-engine stage 1 tree and later), so the
  variant contexts of the field impacts, the verdict and moves and optimizers have reached the hot functions first and a context-shape slip
  (a second hidden class, see the hot-path rules) shows in the gate; the stateless-engine stage gates use it. Its +5% gate was
  missed by S3 (+7.5% to +9.5% worst on three 21-round runs against `2fc43c7`; the probe's extra passes) and accepted by the owner as
  S3's cost (2026-11-03); a later change is measured against the S3 tree.
  `tests/bench_heavy.js [--root DIR] [--states ...]` — per state: a slider move with every results card closed
  and with all open, and one Monte Carlo run; uses only hooks that exist
  at the 7C merge so it runs unchanged on an old worktree; not in `npm test`.
  `tests/bench_input.js [--root DIR] [--planner us|canada|both] [--steps N] [--drag N] [--views proj,hist,mc]` — slider
  responsiveness (responsiveness PR B): per planner, chart view and card setting (all closed, all open), on a fresh page, the
  synchronous time of one `input` step (median, p90), a drag of one `input` per animation frame (median and longest frame gap,
  total) and the `change` that ends it (the deferred pass); uses only the DOM, so it times old builds too; not in `npm test`.
  `tests/bench_optimize.js --base DIR [--rounds 3] [--household NAME] [--out FILE]` (Batch 5 step 5, Task 4) — Optimize wall time
  (`__test_optimizePlan`, the search plus the four rates) on the gap households at life 75 and 100, both objectives, a cold page per
  measurement: the `--base` tree against this tree at k = 1, 2, 3 sized trials (`__test_setSizedTrials`), median of the rounds; not in `npm test`.
  Its gate since Batch 5 follow-ups S3 (owner, 2026-11-02, PR 3 ruling 29): per planning, `ms / plannings` per head against the base,
  +40%; the whole-search time and the plannings count are information (S3 doubled some heads' plannings, 15 -> 29, at a lower cost
  per planning). The script prints the figures and carries no threshold.
  `tests/bench_planning.js [--base DIR] [--rounds 9] [--household NAME] [--out FILE]` (Batch 5 step 5, Task 7) — the full (deferred)
  planning per input change (`__test_refreshCliffPlan` after a spending edit) per gap household at life 75 and 100 with the withdrawal toggle
  off and on, median of 3 x rounds samples (27 by default), with `--base` the "before" tree too; not in `npm test`. Reference gates (by hand, no threshold in the script): 600 ms toggle off / 650 ms toggle on with Quick, the default (conversion start search; measured worst case NY @100, 462 / 495 ms).
  Per-year solver scripts (3C, US; none in `npm test`): `tests/bench_solver.js --base DIR [--rounds N]` — interleaved timing
  (two trees, one process, medians) of one `simulate()` and one historical path for the ACA early retiree (CA, the +30% gate)
  the converting ACA early retiree (conversions to 74 at 22%, the bracket search on in the head tree; +30% gate) and the default household. `tests/solver_scan.js [--root DIR] [--dump FILE.json] [--order] [--sizing | --no-sizing] [--conv-only]` (`--sizing`, Batch 5 step 5b piece 3 (`--no-sizing` leaves it out; neither flag: the shipped switch of the `--root` tree, revision 2): also plans every household and mode with the per-year conversion sizing on and prints the sized plan against the bracket plan on the standard projection (depletion and first-home-draw age later / same / earlier, the households keeping a sized plan, value and cost change), the guard on against off with sizing on, and the historical and Monte Carlo success rates of the bracket plan, the sized plan and the guard off (information, not a gate); exit 1 on a sized plan that depletes or first draws on the house earlier; `--conv-only` keeps the conversions-on half; `--order`, Batch 5 step 4c: also the toggle-on kept plan against the toggle-off one, value and cost better-equal-worse by conversions off / on, depletion and first-home-draw age, the kept orders and phases, the kept split years (Batch 5 step 4d, a count), MAGI and healthcare after the first order year, 3C's five households; exit 1 on an earlier depletion or home draw) — the cliff-plan sweep: 864 households (the 768 plus the first 48 conversions-on ones with RI and with PA), default order and smooth, the
  plan applied vs `off`: value / cost / depletion better-equal-worse on the standard projection, then every historical
  start year and 200 seeded Monte Carlo paths (success with and without the plan, per-path after-tax value and Roth /
  traditional / taxable differences, `planStats`, the moved-sample cross); exits 1 if a household's plan depletes earlier
  than off on the standard projection (about 18 minutes); since Batch 5 step 3a also the bracket search on vs off and the guard on vs off, with a first-home-draw-age column, an earlier depletion or first home draw under the kept plan than under the user's bracket counting as a failure. `tests/bench_plan.js` — the planning ratio (`refreshCliffPlan()`
  against one `off` projection, five households; report only since Batch 5 step 4b: the 5x mark predates 3a's bracket search,
  and the planning gate is spec 5's 150 ms). (`tests/solver_gap.js`, the gap table against a slow `optimizeMultiLever` reference, was deleted in Batch 5 step 5: the yardstick replaces it.) `tests/yardstick.mjs [--lengths L] [--objectives endValue,lifetimeCost] [--cases 0,1,2,3] [--jobs N] [--budget N] [--hold-bonds] [--levers all|conv] [--sizing | --no-sizing] [--json OUT]` — the gap yardstick (Batch 5 step 5a; plain Node through `tests/helpers/engine-node.mjs`, no browser, no build): the automatic plan and Optimize against reference A (a capless per-year coordinate ascent over the conversion amount, through the test-only `ctx.overrides.rothAmountByAge`, the withdrawal mix and smoothing; the automatic plan pinned, Optimize's plan pinned and no plan) and reference C (coordinate ascent over the plan's own per-age intents, orders, splits and bracket), on the three gap households and a two-return couple, on both objectives; `--hold-bonds` (the headline) also holds every reference run to the automatic plan's bond-reserve share (within 0.5 points); `--sizing` / `--no-sizing` (Batch 5 step 5b piece 3, Task 4; `--no-sizing` revision 2) plans, optimizes and runs every reference with the per-year conversion sizing on / off (neither flag: the shipped switch, `testConvSizingOff` of `src/us/core/test-hooks.js`, sizing on since the switch-on commit, V148; Fable I-1; independent of the other two flags); `--levers conv` (Batch 5 step 5b piece 3, Task 0) searches the conversion amount alone and reports, per changed age, A's MAGI and the local marginal cost just below and above its amount (where it sits against the lines and bracket tops; about 40 s); every run also reports, per plan (automatic / Optimize / A / C), the reserve-to-target ratio after the ladder build (spec B0.11.7, 2026-10-28: the columns "Min reserve ratio" and "Years < 95%", `reserve` in the JSON; reported, not gated); measurement only, about 11 minutes on 4 jobs. `tests/fill_probe.mjs [--mode default|smooth|both] [--jobs N] [--from N] [--limit N] [--sizing | --no-sizing] [--json OUT]` (and `--winners IN.json [--pick best|held] [--mc N]`, the risk pass) — the fill probe (Batch 5 step 5a): on the 768-household scan grid, the automatic plan plus one fill intent (to $1 over a line, shipped; to $1 under it, through a patched copy of `src/` the helper makes in a temp folder) per year or phase, at `aca400` before 65 and `irmaa1..5` from 63; wins, gains, profiles, Rule A, the engine's carried / absent / skipped counts, the bond-held wins, and per winner the greedy accumulation and three routes (the order toggle, the explicit traditional mix, a conversion to the same MAGI) and Optimize; the risk pass re-runs the winners for the bond share, every historical start year and seeded Monte Carlo; `--sizing` / `--no-sizing` (Batch 5 step 5b piece 3) makes the automatic plan, and so every trial's base, with sizing on / off (neither: the shipped switch); measurement only, about 25 minutes on 4 jobs (the risk pass about 6). `tests/helpers/engine-node.mjs` — the US engine in plain Node for those two (pinned clock, `normalizeState`, `newRunContext` + `runProjection`, `computeCliffPlan`, `optimizePlan`, the registry's measures; `{ sizing }` turns the cliff plan's conversion sizing on or off, and left out is the shipped switch (`!testHooks.testConvSizingOff`, read through the helper's own loader; Fable I-1), `sizingArg(args)` reads the scripts' `--sizing` / `--no-sizing` and `shippedSizing()` the switch; `{ fillUnder: true }` loads the patched copy, whose three anchored replacements stop the script if `src/` moves). `tests/plan_mult_table.js [--root DIR] [--objective endValue|lifetimeCost] [--sample every16|conv] [--no-gap] [--limit N] [--levers on|off]` — the lambda table (Batch 5 step 4a, spec section 9; `--levers off`, Batch 5 step 5, searches with `{ order: false, split: false }` through the second argument of `__test_optimizePlan(objective, levers)`, so the multiplier acts alone; default `on` is the card's search): on the gap households at 75 and 100 and a 48-household scan sample, the plan card's search per phase (before 65, 65 to the RMD start, RMD years): the multiplier kept, the gain over the `[1, 1, 1]` start and over the automatic plan, the share of the phase's plan years with `movedSample` (`__test_planTrace()`), and per-phase counts; measurement only, about 2 minutes.
  `tests/unit/us/tax-caches.test.js` (Vitest, in `npm test`) — the
  guard for the tax-code memos and the per-row `needsPerPerson` flag: identical doubles (`Object.is`), never a tolerance.
- `tests/unit/canada/benefit-rules.test.js` / `tests/unit/canada/gis-tables.test.js` / `tests/unit/canada/benefits.test.js` (Vitest, in `npm test` through `vitest run`) — the Canada income-tested benefit table coverage, every row of the ESDC GIS tables against the fitted knots, and hand-computed benefit cases (see [canada-benefits.md](canada-benefits.md)); `docs/sources/` holds the ESDC tables and the extraction script.
- `tests/unit/canada/province-primary-sources.test.js` (Vitest, in `npm test`; V1, 2026-11-16) — one case per province rule figure corrected against the province's or the CRA's own pages, on the real row at projection year 0 (hand-computed, source cited); the US counterpart is the state suite of the same name.
- `tests/deductions.js` — US federal deductions (age-based standard deduction,
  senior deduction through 2028, SALT cap schedule, simplified itemizing, the
  $750,000 mortgage-debt limit), hand-computed, plus engine-level cases with the
  clock pinned. `tests/medicare_enrollment.js` — Medicare/IRMAA start at
  `max(65, retirement age)`.
- `tests/child_dependents.js` — the children list: `normalizeState` cleaning, `dependentsInYear` /
  qualifying-child ages, and the US ACA household size and its effect on the 400%-FPL cliff; E2: the join year (normalization,
  dependents, the US ACA household, Medicaid child-13 test, filing status and credits, a US engine case, the Canada CCB).
- `tests/aca_medicaid.js` — Medicaid and the premium-credit floor in `acaNetCost` (hand-computed: expansion, non-expansion and
  Wisconsin at several shares of the poverty line, the checkbox, 2026 versus 2027, the child-13 exemption, all 51 codes, engine rows).
  `tests/irmaa_appeal.js` — E3: the lookback's filing status and the IRMAA appeal (form SSA-44), hand-computed;
  `test_irmaa_appeal.js` (Playwright, `npm run test:ui`) covers the status tooltip and the callout.
  `tests/bracket_search.js [--workers N]` (in `npm test`, after `cliff_plan.js`; about 120 s on 4 workers on a 2026-12 8-thread laptop, 364 s on one page (it was about 22 s before the conversion start search, V173, and the user-bracket sizing, PR B); the held rows add about a third to the 480 rows' time; the households run on `tests/helpers/page-pool.js` workers and the output does not depend on their count) — the bracket-search guard (spec A5.3): the scan grid's 384 conversions-on, default-order households plus the first 48 of them with RI and with PA (decision 16), then the same 96 RI / PA rows with `bondStart: 'held'` (576 rows; Bond reserve follow-ups PR B), the kept plan (search on) against the user's-bracket plan (search off) on the standard projection; exits 1 on an earlier depletion or an earlier first home draw (`null` = never = latest); prints its seconds.
  `tests/conversion_sizing.js [--root DIR] [--dump FILE.json] [--start-search off|quick|thorough] [--workers N]` (in `npm test`, after `bracket_search.js`; about 46 s on 4 workers on the same laptop, 121 s on one page; page-pool workers: the dump is byte-identical whatever their count, the summed planning time is not) — the conversion-sizing guard (Batch 5 step 5b piece 3, spec B9 / B0.8): the scan grid's 384 conversions-on, default-order households, the plan with the sizing on (`__test_setConversionSizing(true)`) against the same plan with it off (the bracket search on in both) on the standard projection; exits 1 on an earlier depletion or an earlier first home draw (`null` = never = latest), or a kept sized plan with the switch off, and when it is vacuous (revision 2, Fable I-2: no household carries `report.sized`, or none keeps a sized plan), and (S3, the keep floor, spec 4.3 D) when fewer than `FLOOR = 76` households keep a sized plan (90% of the 85 kept at V232, rounded down; it was 130, 90% of the 145 kept at `6bab805`, until the fill counted the year's interest and dividends); prints the households that keep a sized plan (the kept ratio), the pass's apply runs and accepted ages in all, the budget hits, the households whose plan is the no-conversion candidate (`report.sized.noConvKept`, information: the kept count and `FLOOR` count the pass's own keeps), the planning's wall time with sizing on, and its seconds. `--root DIR` measures the build of another tree; `--dump FILE.json` also writes `[{ id, mode, runOut, firstHomeDraw, endValue, conv, inv, path }]` per household (`id`: the household's description, never a grid index; `runOut`, `firstHomeDraw`: an age or `null` for never; `endValue`: the after-tax end value of the sizing-on plan's run, through `__test_runPlanMode({ endValue: true })`; `conv`, `inv`: that run's yearly Roth conversions and investable end balances in whole dollars; `path`: an FNV-1a hash of the run's yearly path, `tests/helpers/path-fingerprint.js`); the output and the exit code do not change.
  `tests/solver_scan.js --dump FILE.json` — writes the same `[{ id, mode, runOut, firstHomeDraw, endValue, conv, inv, path }]` per household and mode (`id` carries the RI / PA copies' variant; the sizing-on plan with `--sizing`, else the bracket plan), and `tests/compare_household_dumps.js <before.json> <after.json>` (no browser, not in `npm test`) prints the rows that differ between two such dumps (runOut, firstHomeDraw, endValue or `path` differs; the largest per-year `conv` and `inv` differences; the header counts the differing rows that run out on both builds; a dump without `path` compares as before) and exits 1, listing them, when any row depletes or first draws on the house earlier in the second (`null` = never = latest) or the two dumps do not cover the same rows. Use them with `--root` on a worktree of the previous commit to compare a change household by household.
  `tests/hist_depletion_cause.js DIR_A DIR_B` — no browser, not in `npm test`: reads two `node tests/snapshot.js --dump` outputs and classifies each `hist ...` or shifted `std ... shift+-N` US scenario that depletes earlier in B as a bridge drain (B has an `earlyPenalty` before the youngest partner's 59.5, converted more at an earlier age than A, A has none) or market variance (spec A5.1); exits 1 on any bridge drain.
  `tests/pa_employer_plan.js` — Pennsylvania's employer-plan exclusion end to end (the engine, per-filer 401(k) shares, hand-computed
  including the 10% early-withdrawal penalty). `tests/ri_ira_exclusion.js` — Rhode Island's exclusion end to end (401(k) money
  from 67 qualifies, IRA money never; hand-computed). `tests/state_child_credits.js` — the state child credits (MN, VT, UT, OR, ME, NJ) run
  through each row's real credit literals on a flat-10% synthetic base.
- `tests/income_streams.js` — income stream owner and kind (E1b, US): `streamAmountsForYear`, payroll tax on stream wages, the ACTC,
  two-return and survivor cases, hand-computed. `tests/stream_contributions.js` — `streamPlanContributions` and its rooms through
  `retirementContributions` and the engine. `tests/survivor_salary.js` — a partner who dies before retiring stops working at death
  (both planners). `test_income_streams.js` (Playwright, `npm run test:ui`) covers the stream rows' owner/kind/panel controls.
- `tests/lump_income.js` — E1d (US): `lumpAmountsForYear`, payroll tax and the return placement of taxable lumps, gain lumps in `taxFor`, the NIIT active-business exclusion, dead-owner and survivor cases, hand-computed. `test_lump_income.js` (Playwright, `npm run test:ui`) covers the one-time income rows' kind/owner/gain controls.
- `tests/inherited_accounts.js` — E1e (US): `singleLifeFactor`, `inheritedDraw` (the floor and cap sweep, stretch rows), `inheritedLedger`, the five state kinds through `taxFor` (the sources scratch objects never stale), the account in the engine (federal, ACA, IRMAA, NIIT, the Roth fill, owner B on two returns, the survivor and the successor rule), the need readers (decisions 15, 16), the last resort's placements and its identity against a scheduled draw, the fourth estimate, the receipt-year slot, the fill convergence bound, hand-computed. `test_inherited_accounts.js` (Playwright, `npm run test:ui`) covers the inherited kinds' owner/gain controls, a kind change reaching the projection, and the status tooltip.
- `tests/unit/us/self-employment.test.js` (Vitest, in `npm test`) — E1c (US): `selfEmploymentTax` (the 92.35% base, the $400 floor, the wage-base interaction, half deducted),
  `soloPlanContributions` (deferral room after W-2 plans, profit sharing C x r / (1 + r), one annual-additions room, IRA, all from household
  cash) and the engine plumbing, hand-computed. `tests/se_health.js` — W-2 stream premium as coverage (`streamCoverBits`), the 162(l)
  deduction inside the MAGI iteration (`seHealthDeduction`: caps, spouse-plan bar, two returns, the band case, the Roth fill, the cliff-plan
  replay), the invariant grid of the settlement (spec section 8 (a)-(e), (c2): legal bound, return's price, 0 understated, best candidate,
  identity, carry) and the base-pinned identity cases, a phased choose run with no held phase among them (`SE_CASE='base identity'`; `SE_BASE_DIST=<dir>` runs them on another build to
  print the hashes recorded against `d8e3cee`). `tests/survivor_symmetry.js` also runs identical self-employed partners with a settled
  year before the death year (the carry reaches the survivor). `tests/unit/us/qbi.test.js` (Vitest, in `npm test`) — `qbiDeduction` (threshold, phase-in, cap, the $400 minimum) and the engine. `test_self_employment.js`
  (Playwright, `npm run test:ui`) covers the income-type buttons and the stream `self` kind in the UI.
- `tests/field_registry.js` — guards the field registry (see `FIELDS`): every
  sidebar control registered, every entry resolvable, MCP schema == registry.
- `tests/legacy_state.js` — a corpus of old/partial/invalid saved states whose
  `normalizeState()` result is pinned (`tests/snapshots/legacy_state.json`); run it
  when touching `normalizeState`, `normalizeLists`, or an enum guard. Four "ss couple start" cases (the couple survivor start key: '64' loads 64, '59', 'abc' and 70 load null) and the "empty" default are asserted beyond the hash too. Two more cases are asserted beyond the hash (Batch 5 step 5):
  "retired schedules" (a raw state with `appliedRothSchedule` / `appliedMixSchedule`, a valid key and a garbage one in each: after the
  US load neither key is in `state` and the dashboard runs) and "stored plan across step 5" (a stored plan with the real `madeFor` a
  7a7df54 build produced when the plan was applied through the card on COUPLE62; it loads valid and unchanged, the guard still compares
  it, and the card says "computed for different inputs", where the pre-step-5 builds say "Applied plan in use."). Feedback B1
  adds three asserted cases ("ss start ..."): no switch key and a start age of 72 opens with the switch on and keeps 72, 80 opens
  on at 75, and the switch off clamps 72 to 70. The withdrawal timing default (2026-11-28) adds four: COUPLE62 with the step-5 plan
  and the `madeFor` a fresh Apply stored before the flip (`'1106041688'`) loads at `'mid'` and reads "computed for different
  inputs"; the same save at `'end'` reads fresh; a saved `'end'` is kept and a junk value loads as `'mid'`.
- `tests/unit/us/ss-late-start.test.js` (Vitest, US, in `npm test`; feedback B1, 36 checks) — the Social Security start age
  past 70: on, 72 pays 0 before 72 and 24,000 (2,000 x 12, no inflation) from 72; off clamps 72 to 70 (paid from 70); on
  clamps 80 to 75; the migration of a save without the key; a hand-edited `"false"`; `clampSsStartAges` lowers only the top;
  the key moves neither `monteCarloSeed` nor `storedPlanFingerprint`; survivor symmetry (identical partners, both from 72,
  death at 75: `ss`, `tax`, `income` and `investable` equal exactly, 48,000 at 72-74, 24,000 after); the start ages'
  FIELDS `min` / `max` (the MCP limits) are 62 and `SS_START_AGE_MAX_LAW_CHANGE`.
- `test_pension_coverage.js` (root Playwright, US and Canada, in `npm run test:ui`) — pension coverage: for a couple the None / A only
  buttons decide whose pension is paid; for a single person the buttons (`#pensionCoverageField`) and Partner B's pension fields are
  hidden and an entered pension is paid under every stored coverage.
- `test_ss_late_start.js` (root Playwright, US, in `npm run test:ui`; feedback B1) — the switch: the box's `max` 70 / 75,
  a typed 72 clamped to 70 when off and kept when on (rows: 0 at 70-71, paid from 72), 76 clamped to 75, unchecking lowers
  the age to 70 and the rows pay from 70 again; the MCP tool (a stubbed `document.modelContext`): off clamps 73 to 70, the
  switch and an age together keep it in either key order, the switch off alone lowers it, 60 and 76 are ignored, and a
  Canada life expectancy below the age is raised to age + 1; no overflow at 390x844 on the inputs view. `test_info_tips.js` checks the switch's bubble copy.
- `tests/unit/us/fed-rate-change.test.js` (Vitest, US, in `npm test`; feedback C2, 53 checks) — the federal rate what-if:
  one MFJ household (150,000 ordinary, 90,000 gains) hand-computed from the 2026 tables at 2026 law (28,840), at +20% (34,608)
  and with the gains box clear (31,908), and -20%; the two-return branch (15,340 and 18,408); Alabama's federal-tax deduction lowers its state tax under a rise; the change starts in its year and not before; the top rate at +50 is 55.5%;
  the input clamps, the year rule and the box; the preset constants and the bubble; 0% is row for row a run whose inputs lack
  the keys (and the cached store run is unchanged at 0 with another year and the box clear); the bracket ceilings and a year-0
  conversion are unchanged while its tax rises; a rise from 2030 leaves 2026-2029 alone; `lambdaEstimate` from 2026 sees a 2030
  rise and is the same double for a change past every sample; `endTaxUS` prices at the scaled rates; the Monte Carlo seed and
  (at 0) the stored-plan fingerprint do not move.
- `tests/unit/us/ss-benefit-cut.test.js` (Vitest, US, in `npm test`; feedback B2, 58 checks) — the Social Security benefit
  cut: 22% from 2030 pays 24,000 before and 18,720 (24,000 x 78%, no inflation) from 2030; the rows before the cut equal the
  uncut run's; a cut from year 0 is row for row the run of a benefit entered at 1,560 a month (so taxable Social Security,
  the MAGI and the state treatment follow); the Pub. 915 worksheet on the cut benefit (9,056 against 11,300, hand-computed);
  a percent of 0 is no cut at any start year, a start year before the tax year cuts from year 0, 100% pays nothing; the
  defaults (0, 2033); `normalizeState`'s clamps (percent 0-100, the year rounded up into 2000-2200, a blank is 2033); the
  Trustees constants and the bubble naming the same figures; the keys move no `monteCarloSeed`, and the fingerprint only
  while the cut is on; the cliff plan's `benefitIncomeAt` takes the cut; survivor symmetry (identical partners from 67, cut
  from 2033, death at 75: 48,000 at 67-68, 37,440 at 69-74, 18,720 after).
- `tests/unit/us/ss-claim-basis.test.js` (Vitest, US, in `npm test`; SS claiming optimizer PR 1, 67 checks) — the full
  retirement age table; the claim factors at 62, full retirement age and 70 for FRAs of 67, 66 and 66 and 6 months, and the
  clamp to 62-70; the factor age (collecting, claims now); the FRA follows the tax year; `atClaim` keeps the old formula to the
  bit; the `pia` rows at 62, 67, 70, below 62, past 70 under the switch, claims now and collecting at 65 and 72; collecting has
  no effect in `atClaim`; a state without the keys projects as `atClaim`; survivor symmetry in `pia` (62 and 70 claims, death
  at 75); the cliff plan's `benefitIncomeAt` and the Sankey read the same benefit; the one-formula scan of `src/us/core/`;
  `normalizeState`'s guards; the Monte Carlo seed and the stored-plan fingerprint against values recorded on `main`.
- `tests/unit/us/ss-survivor.test.js` (Vitest, US, in `npm test`; SS claiming optimizer PR 2, 140 checks) — the survivor full
  retirement age table; the survivor factor f(x) (71.5% at 60, units of 1/1000 of 28.5%) for survivor FRAs of 67 and 66 and 4
  months; the null start resolved; the two-quote reading (agree within $2 either way, the widow's limit, disagree); the widowed
  amount with and without the limit; the deceased's base (claimed early, at or after full retirement age, not yet, credits
  stopping at 70) and the reduced survivor factor; `atClaim` keeps today's swap to the bit; `paidBenefitYearly` is
  `ownBenefitYearly` for anyone not widowed; the marriage test; widowed rows in both orders, a survivor benefit never higher,
  the limit and disagreeing quotes in the rows, claims now, collecting, the benefit cut; the widowed keys change nothing for a
  couple; the couple rule (the widow's limit, unmarried, `atClaim`) and a survivor under 60 at the death; the cliff plan and the
  Sankey agree; the one-formula scan for `ssSurvivor`; the earnings-test FRA from the retirement table; `normalizeState`'s guards;
  the estimate gate; the Monte Carlo seed and the stored-plan fingerprint against the values recorded on `main`; a survivor older
  than the deceased, a death in year 0 of a deceased already collecting, a survivor in `atClaim`, a death before a later wedding; and (couple-survivor PR B, `ssSurvivorCoupleStartAge`) the couple's
  survivor start key by hand figures (null, 65, 67, 60, the mirror, `atClaim`, unmarried, a later wedding), the `survivorEnabled`
  gate directly and in the cliff plan's rows, and the seed and fingerprint.
  `tests/survivor_symmetry.js` also runs identical partners of 62 with both amounts at full retirement age, claimed at 62,
  one dying at 75 (`runSsPia`): the survivor is paid 82.5% under the widow's limit, A-dies equal to B-dies; and (PR 5,
  `runSsSpousal`) mirrored partners of 3,000 and 1,000 with the higher earner dying at 75: the spousal excess before the death,
  the survivor benefit after, A-dies equal to B-dies; and (couple-survivor PR B, `runSsCoupleStart`) a death at 63 with the key at 66,
  the survivor keeping their own 16,800 until the start, A-dies equal to B-dies.
- `tests/unit/us/ss-spousal.test.js` (Vitest, US, in `npm test`; SS claiming optimizer PR 5, 102 checks) — the spousal benefit:
  the factor (units of 1/3600, no delayed credits); the excess at 62 and at full retirement age in the rows' own order; deemed
  filing in both orders and at different ages, a worker past 70 under the "law changes" switch; the marriage gate (`marryLater`
  in the wedding year, before it, after it; two single filers); whose PIA is known (an amount of 0 in either basis, `atClaim`,
  exactly half, A as the spouse); collecting and claims now (also with no own benefit); no excess in the survivor period; the
  benefit cut (rows) and an inflation factor of 1.37 (the functions); the cliff plan's `benefitIncomeAt` agrees; nothing moves for the default plan,
  identical partners or exactly half; the stream key covers the excess and its own/excess split; the scan that no core module
  but `social-security.js` calls `ownBenefitYearly`.
- `tests/unit/us/claim-search.test.js` (Vitest, US, in `npm test`; SS claiming optimizer PR 3, 1,066 checks since couple survivor PR B) — the claiming
  search (`src/us/core/optimizer/claim-search.js`): the axes of a single, widowed and couple household (claims now, collecting,
  `'past'` before `atClaim`, a later start under the "law changes" switch), the status of spec 7.4, the variant's keys, the
  stream key, the ranking and its scan; on a no-tax cash household, hand-computed winners (survivor at 60 then own at 70; own
  at 62 then survivor at 67; a single person's 68 at 80 and 70 at 85-95; a run-out case; a tie won by the current choice as a
  duplicate of the winning cell), every "same as" pair against two
  real runs, measures against direct runs, the current choice inside and outside the grid; the re-measure with each choice's
  own plan (the current choice keeps the kept plan) and its yields, the cliff plan off, guardrails off, a market scenario,
  couples (81 cells, the horizon dedupe; couple survivor PR A: `death` on the axes, the folded late-partner axis (a fractional death age folds from its ceiling), `'deceased'`, the current choice as the representative cell, Partner B mirrored; restated in PR B with the survivor axis and hand-derived run counts); couple survivor PR B: the couple's survivor start axis (its six null cases, the key as `current`, Partner B mirrored), the variant writing `ssSurvivorCoupleStartAge`, the stream key's survivor period (null shares the first age), survivor starts that pay differently never "same as", own above the survivor benefit making every start one run (cliff plan off and on), a hand case (A `'deceased'`, B collecting, best survivor start 67), a death in the past running the current survivor start outside the grid, `claimPairGridPick`, and the re-measure by pair (three different pairs, each the pair's grid pick, where the old rule's three hold two pairs) beside the survivor-only grid's existing rule; refusals that run nothing, and the state never written.
- `tests/unit/us/claim-text.test.js` (Vitest, US, in `npm test`; SS claiming optimizer PR 4) — the claiming card's
  text (`src/us/core/format/claim-text.js`) on hand-built results (246 checks since couple survivor PR B): a choice's names, the headline's four cases, the difference
  text, a cell's label and shown measure (a twin of a re-measured cell or of the current choice shows its twin's figures; the
  current cell stays "current"), the tooltips, the current choice outside the grid, the longevity sentence, the fixed-axis,
  status and measured lines; one real search of a single person. PR 5: a couple's names, Apply label and tooltips (the partner
  letters kept), the same-age pick (a diagonal twin, a fixed axis), the headline's same-age tails (the gap, "about the same" within
  $1 or below, run-outs both ways), the couple's legend and fixed-axis, status and measured lines, and one real couple search.
  Couple survivor PR A: a death inside the claiming ages (`axes.death`, either partner): the "not claiming" names, short form and
  Apply label, never "both at" and never a same-age pair, `claimDeathLine`, `claimAxisHeader` ("66+"), the `'deceased'` fixed
  line, the `'nothing'` line's death clause with the other partner's `'collecting'`, `'none'` and `'past'`, and the current line's
  "(never paid: ...)" under the late-start switch. Couple survivor PR B: a couple's survivor start in the names, short forms,
  Apply label, tooltip head and headline ("(as soon as it can start)" for `claimSurvivorFirst`; `claimSurvivorFull` null for a
  couple; Partner B dying mirrored), `claimPairCell` (the best kept in its pair over a higher grid figure, the grid winner, ties
  to the current cell then the earliest start, the current pair's other shown cell labelled by its difference), `claimSameAge`
  reading pairs (a case the old per-cell pick gets wrong) and the same-age tail naming the start, `claimGridLayout` (the pair
  grid, survivor by B or by A, the survivor-only column, every old layout unchanged), the survivor-only and survivor-by-B texts,
  fixed lines and legends (never "null"), `claimShades` over the shown cells only, and a re-measured top entry that is itself a
  twin showing its own-plan figures (for itself, its canonical cell and that cell's other twins), the fixed line naming the
  survivor when the varied partner is not the survivor (B dying with A fixed, A's folded axis with B fixed), and
  `claimMarkRechecked` (the dot on a re-measured top entry that is a twin, never on its other twins or the current cell).
- `test_claiming_card.js` (root Playwright, US, in `npm run test:ui`, held; SS claiming optimizer PR 4; couples, PR 5) — the
  default couple's card with its line naming both partners and the field button, and A's axis alone once A is in `pia`; the card
  hidden for no Social Security and everything collecting; the `'atClaim'` line painted at once and its field button; no search
  while closed; measuring until the flush, a close and reopen starting no second job (the parked re-arm itself is not exercised); the single grid (the current cell outlined,
  the tooltips, the longevity row); no search in the light render, one after the deferred pass; a rename and a goal chip keep the result; the
  current choice outside the grid; the widowed 8 x 9 grid with "same as" cells and a hand-computed headline, Apply (the ages,
  the `null` survivor start, the synced boxes), the new result, Undo; Apply refused on changed inputs, in market-scenario mode
  and in a move preview; a couple's 9 x 9 grid (the hand winner and headline, no end-age row), Apply writing both ages and Undo,
  a spouse with no own benefit and its "same as" cells; a couple with Partner A dying at 66 (couple survivor PR A: five rows, the
  last headed "66+", the death line, the current cell; the death age moved to 75 through its field gives nine rows and no line);
  couple survivor PR B on test_ss_survivor.js's couple (A dying at 63, the key at 65): the 2 x 9 pair grid of 90 cells (corner,
  "63+" row, the current pair outlined, the legend's pair sentence, every title naming a survivor start, never "null"), Apply
  writing both starts and the key (`null` for the first age) with the synced select and new rows, one Undo restoring all three;
  the late partner in `'atClaim'` naming no survivor start; A dying at 62 (survivor rows by B's starts, its fixed line and
  legend); A dying at 60, a death in the past (the current survivor start outside the grid, Apply writing the age, never `null`);
  the real timer path unheld; no sideways scroll at 390x844 with the couple, the folded couple, the survivor pair and the widowed grids.
- `test_ss_survivor.js` (root Playwright, US, in `npm run test:ui`; SS claiming optimizer PR 2) — the widowed switch hidden for a
  couple, the group revealed, the rows at 60, 67 and 70, the select's first option, the paid-from note and the quote check (no
  quote, a limit, disagreeing), the group summary, the survivor earnings-test warning, the null start kept through the autosave
  and a reload, the rows back when unticked, the MCP tool, no overflow at 390x844; and the couple's survivor start select (PR B):
  hidden with modeling off, the notes (first option, 67, the survivor's own benefit higher, the widow's limit, `'atClaim'`,
  unmarried, no amount, past), the rows moving with the choice, the choice kept through a reload.
- `test_collapsible_banners.js` (root Playwright, both planners, in `npm run test:ui`, held) — each banner has one toggle,
  collapses to its headline (the verdict word, the guidance heading, the unusual title, goal answers one line each), the goal
  answers keep their toggle across a repaint, both choices survive a reload, the search and pills hide and the filter resets to
  All, mobile keeps its search, no overflow at 390x844.
- `test_ss_basis.js` (root Playwright, US, in `npm run test:ui`; SS claiming optimizer PR 1) — the basis choice moves the rows
  (70% at 62, a claim now at 65, collecting since 62) and the check line, the collecting box changes nothing in the start-age
  basis, the group summary, the guided-entry panel's link, the MCP tool (an off-list basis ignored), the spousal check line (PR 5:
  unreduced, reduced, alone for no own benefit, the `atClaim` hint, none), no overflow at 390x844 with the guide open.
- `test_fed_rate_change.js` (root Playwright, US, in `npm run test:ui`; feedback C2) — the defaults and the note; "Rates rise
  20% from 2030" sets 20% from 2030 and the 2031 row's tax rises while 2029's does not; the gains box clear lowers it, still
  above today's; the group summary; the same button removes the change (today's rows, an undo entry); a typed -20 lowers the
  tax and offers Remove; 150 reads 50 and -80 reads -50; the year's rounding and blank; the MCP limits; no overflow at 390x844.
  `test_info_tips.js` checks the bubble, and `tests/legacy_state.js` an old save's defaults and an out-of-range change.
- `test_ss_benefit_cut.js` (root Playwright, US, in `npm run test:ui`; feedback B2) — the defaults and the button's note;
  "Use the Trustees' projection" sets 22% from 2033 and the rows pay 78% from 2033 (2032 unchanged); 0 restores the uncut
  rows; the same button then reads "Remove the benefit cut" and restores the uncut rows, with an undo entry that brings 22%
  back and a reload that keeps the cut off; a typed cut also offers Remove and a typed 0 the preset; a typed 150 reads 100; a typed 2034.4 reads 2035 once the box is left, an emptied one 2033; the MCP limits and
  rounding (a stubbed
  `document.modelContext`); no overflow at 390x844 on the inputs view. `test_info_tips.js` checks the cut's bubble copy, and
  `tests/legacy_state.js` the defaults of an old save and an out-of-range cut.
- `tests/unit/us/ira-deduction.test.js` (Vitest, in `npm test`; IRA deduction PR 2 Tasks 1-2) — `iraDeductionLimit` (the joint and
  spouse ranges, the reduction rounded down to $10, the $200 floor, the top of the range, an indexed limit), `iraRange` (qss reads
  the joint covered range, hoh and single the single range, the spouse range only on a joint return) and the coverage flags and
  IRA amounts `retirementContributions` returns (any plan money in the 401(k) slot covers, a Solo 401(k) deferral included).
- `tests/unit/us/ira-basis.test.js` (Vitest, in `npm test`; PR 2 Task 4) — the basis helpers of `ira-basis.js` (`iraBasisOpening`,
  `iraBasisRatios`, `groupTaxableFraction`, `conversionTaxable` and `conversionGross`: the zero-ratio identity, the blended IRA
  segment, the 401(k)s behind it, an all-basis segment) and `normalizeState`'s fallback for a bad `tradIraBasisPctA/B`. `test_ira_basis.js` (Playwright,
  `npm run test:ui`) — the basis sliders: A's shows, B's hides for a single person, the value reaches state, moving A's slider
  changes the first traditional-draw year (taxable income lower, basis recovered), no horizontal scroll at 390x844.
- `tests/unit/us/ira-deduction-engine.test.js` (Vitest, in `npm test`; PR 2 Task 3) — the IRC 219(g) phase-out in the year loop: a fully
  phased-out IRA taxes as no IRA, nobody covered keeps the full deduction (every row equals the `ctx.test.iraPhaseoutOff` run), a
  partial deduction at the joint range's midpoint, the single range on two returns (marry-later), a draw year's deduction recomputed
  from the row's `iraMagi`, and a Roth IRA partner untouched.
- `tests/unit/us/ira-basis-engine.test.js` (Vitest, in `npm test`; PR 2 Task 5) — traditional IRA basis in the year loop, at 0% returns
  so the ratio is the slider: an RMD from a half-basis IRA is half taxable, the 10% falls on a penalized draw's taxable half, the
  owner case's nondeductible 17,200 becomes basis, basis survives a loss year above the fallen balance, and a 0%-basis plan with
  draws and RMDs carries no basis fields and equals the `ctx.test.iraPhaseoutOff` run; also an uneven ratio (25%: taxed at 0.75), the
  couple RMD split and the survivor whole-pool RMD (in the engine's expression order), the estate basis capped at the IRA, and the
  draw primitives (the MAGI cap and the fill as taxable rooms at ratio 0.25, and ratio 1: no cap, no fill). Task 5b: a 100%-basis
  conversion is tax-free, a 25% one is taxed on three quarters (the amount map), the fill sizes in taxable dollars (gross = taxable
  / 0.75), an all-basis IRA converts whole in a fill year, the pro-rata identity (the basis recovered is the conversion's tax-free
  part plus the draw's), and the Roth ledger's order (`rothAccountsConvert` with a free part, `rothSlotSplit`'s penalty base,
  `rothFreeCaps`). Task 6: an all-basis converting year names no `convZeroBy`; a 0%-basis conversion (amount map and fill) equals
  the `iraPhaseoutOff` run; a sized year (`apply`, target `'b12'`) with basis has `conversionGross === conversionAmount / (1 -
  0.25)`; "survivor keeps basis" (A dies with B's IRA half basis, the mirror gives the same rows, the survivor's taxable RMD is the
  trace profile's `rmdA` with `rmdB` 0, and the tax is below the 0%-basis run's). `tests/survivor_symmetry.js` also runs identical
  US partners with 50% IRA basis each (A-dies == B-dies, the survivor's RMDs partly tax-free).
- `tests/unit/us/retirement-expense.test.js` and `tests/unit/canada/retirement-expense.test.js` (Vitest, in `npm test`; V210 / V98) — `result.retirementExpense` (the nest egg tile's yearly retirement spending) is a full year at `bondYears` 0, 0.5 and 3, against the `bondYears` 1 run's single tranche. `test_spending_and_fi_widgets.js` checks the tile is not $0 at `bondYears` 0.
- `test_spending_and_fi_widgets.js`, `healthGroupUS` (V214; feedback 2026-11-29 piece 3) — on a fresh US page at 1280 and 390 px:
  "Healthcare before Medicare" is the first Spending group, open on load, and holds the pre-65 premium, the ACA / Medicaid switches
  and the payroll premiums; its summary names the pre-65 premium and follows the ACA switch, which the Retirement income summary
  no longer names; no overflow at 390 px.
- `tests/unit/us/end-value-loans.test.js` (Vitest, in `npm test`; V210) — `afterTaxEndValueUS` subtracts `estate.loans` exactly (hand-built estate); a loan outliving a short plan leaves its last-row `loanBalance` in `estate.loans`; a paid-off loan and a survivor run (loans paid in the death year) leave 0.
- `tests/unit/us/ira-backdoor.test.js` (Vitest, in `npm test`; IRA deduction PR 3) — the backdoor Roth box: a clean backdoor (the
  owner case, both ticked) is tax-free and taxes as the unticked run; a partial phase-out taxes the backdoor pro rata (2,150 of 4,300);
  pre-tax IRA money makes it taxable (8606 lines 6-9) and basis is conserved; a Roth IRA partner never backs door; a deficit year still
  backs door; a 72(t) IRA never converts (its nondeductible dollars stay as basis); and `backdoorMove` on hand-built ledgers (the
  account slots, the balances with the bond side, the basis, the Roth ledger's taxable-then-free entries). `test_ira_basis.js` also
  checks each box's row (hidden for a Roth IRA, B's for a single person) and that ticking A's box adds `backdoor` to the first row;
  `tests/survivor_symmetry.js` runs identical partners backing door with pre-tax IRA money through a death before retirement
  (A-dies == B-dies); `tests/unit/shared/cash-flow-parts.test.js` counts `backdoor` in the conversion flow.
- `tests/unit/us/contribution-types.test.js` (Vitest, in `npm test`) — per-partner contribution types (`k401TypeA/B`, `iraTypeA/B`): mixed
  types route each partner's 401(k) and IRA dollars on their own, a stream IRA follows its owner's type, and the Solo 401(k) / Solo IRA
  dollars follow each owner's type (hand-computed). `test_contribution_types.js` (Playwright, `npm run test:ui`) — the A/B type buttons:
  a click writes only that partner's key and changes the tax (B has no workplace plan there, so B's traditional IRA is deductible:
  a fully phased-out one would tax like a Roth), the buttons hide for a single person.
- `tests/unit/us/account-ledger.test.js` (Vitest, in `npm test`) — the US per-account share ledger (contribution routing,
  conversion order, MAGI-iteration rewind, share invariants); `tests/account_inputs.js` —
  how the eight account inputs, the Roth basis rules, single-person mode and the opening
  ownership ratio feed the engine; `tests/unit/us/contribution-limits.test.js` (Vitest, in `npm test`) — the plan limits, catch-ups,
  compensation limit, contribution order and profit sharing (hand-computed). `tests/unit/helpers/scan-grid.mjs` — test helper (ESM): `GAP_CASES` (the gap table's three households, `patch(lifeA, lifeB, timing = 'end')`) and
  `scanHouseholds({ conversions, mode, timing = 'end' })` (both pin the withdrawal timing to `'end'`, the timing their properties were found under; the US default is `'mid'`) (the 768-household sweep grid, `{ name, patch, g }` each, in the sweep's interleaved order);
  Vitest suites import it directly, the CommonJS scripts (`solver_scan.js`, `cliff_plan.js` F2) through
  `await import(pathToFileURL(...))`; it re-exports `legacyToAccounts`. `tests/legacy_balances.js` — test helper that turns the old
  pooled vocabulary (`traditional`, `roth`, `traditionalSharePctA`, `rothBasisPct`) into the
  per-partner account fields (`legacyToAccounts` for state patches, `translateFieldList` and
  `setBalance` for DOM-driven tests); the snapshot grid and many older tests still speak the old
  vocabulary through it. `test_wizard_accounts.js` — the three-step US wizard and the
  Retirement accounts group.
- `tests/unit/{us,canada}/bond-refill.test.js` (Vitest, in `npm test`, one file per planner) — the cases are in `tests/unit/helpers/bond-refill.js`: hand-computed unit tests of `refillBondReserve` (cap, order,
  realized gain, never home/cash) and of `rotateIntoBondLadder`, plus engine checks of the cap and the surplus path.
- `tests/unit/shared/bond-held.test.js` (Vitest, in `npm test`, both projects; bond reserve split PR 1) — `planBondLadder`'s year-0 window (built: start 0, end 4 for 5 bond years, as before; held: `rotationEndYear` -1, start 0) and `bridgeTarget` (its own sum over `bridgeYears`, the window as long as the longer reserve), `fillSplit` (traditional to the want, Roth, traditional again, the unplaced rest returned) and `placeHeldReserve` (a relabel with no tax: the retirement accounts first, the guarded bridge step from taxable then free cash, the last-resort taxable relabel with its basis share; `bridgeBonds` untouched without a bridge), hand-computed literals. The engine cases (Task 1.3; held is opt-in): a `'held'` year-0 retiree holds the reserve at its maintained target from row 0; under a crash at retirement (bucket order) year 0 keeps at least three of its four reserve years and no fall year raises the bonds; a `'held'` plan retiring in 10 years holds `ladderTarget` unchanged through its working years (bonds 0%); a `'build'` plan retiring in 3 years holds a third of `ladderTarget` in year 0, and a `'build'` plan retiring in year 0 a fifth (bondYears 5: today's ramp). A no-tax check: a held plan with no traditional or Roth (the taxable last resort), basis 0%, no dividends, interest or cash sweep, has year 0's tax, income and draws equal to the same plan with no reserve (only the balances differ).
- `tests/unit/us/bond-split.test.js` (Vitest, in `npm test`, US project; bond reserve split PR 2) — `fillSplit` where Roth covers the rest (traditional 300, Roth 400, 500 with a want of 100), `refillBondReserve`'s `tradShare` (0.8: 400 traditional and 100 Roth; the overflow to traditional when Roth is short; the taxable last resort unchanged; the default 1 the old order), a held year-0 retiree at `bondTradPct` 80 whose trace buckets keep four parts traditional to one part Roth through the same-year trim, `bondSplitHeld` (80 with ample Roth, 100 with none, null with no reserve; the build plan's fill at `rotationEndYear` and its 4:1 trace; the withdrawal-year refills at 4:1), no Roth money in the reserve until a conversion makes some, and `bondTradPct`'s normalization ('' / null / non-number 100, rounded, clamped).
- `tests/unit/us/bridge.test.js` (Vitest, in `npm test`, US project; bond reserve split PR 3, Task 3.1) — the bridge counter `bal.bridgeBonds` in the shared moves, hand-computed: `trimBondReserve` (the retirement part trimmed by its own total, the bridge's dollars and basis share left; no key without a bridge), `refillBondReserve`'s deficit counting only the retirement part, `takeBondTaxable` (the bridge goes first, to 0 at the least, no key written without one), `takeBridgeOnly` (the bridge's pool with its basis share, never more than the bridge), `endBridge` (dollars and basis share to the brokerage, no tax), `routeSurplus` (retirement deficit first, then the bridge, both in `toBonds`; null `bondTarget` goes straight to the bridge; no `bridgeTarget` the old body), `rotateIntoBondLadder`'s bridge ramp (brokerage only, beside the retirement fill) and `growBalances` growing the counter only when held. Tasks 3.2-3.3 (runProjection): `bridgeBondYears` clamps, `bridgeOverAt` (single, couple, a dead partner), the held and build fills and `bridgeShortfall`, `bridgeAtRetirement`; a bucket-order and a standard-order crash at 52 (the fall years spend the bridge, not brokerage stocks; up years leave it), never refilled by a sale, the plain projection's relabel at 60 (rows `bonds` fall and `taxable` rises by the moved amount), a couple's end by the living partner (A dies at 62, B dies at 55), the surplus top-up of a held plan retiring now, and a build plan that turns 59 and a half inside its ramp. Task A2 (the follow-ups): the standard order's down-year bridge sale under a MAGI cap (`takeBridgeBonds`, hand-computed: a binding cap sells only the room and cash pays the rest, with no cash the reserve step sells the rest uncapped, no room, a zero-gain bridge identical capped or not, no cap or `off` bit-identical to `takeBridgeOnly` with `cappableGain` counting the gain, an up year leaves the bridge). Task A4: the bridge dollars a cap held back are released last (penalty-aware with Roth room enough or too small, the non-penalty-aware reserve step, no cap unchanged, a zero-gain bridge at room 0, and a run-level crash-at-52 `choose` year whose ACA stay-under trial holds with a held bridge as without one).
- `tests/unit/us/withdrawal-timing.test.js` (Vitest, in `npm test`, US project; withdrawal timing) — `withdrawalTimingFraction`
  (end 0, mid 0.5, start 1, anything else 0); the default `'mid'` (a state with no key gives the mid rows; normalization keeps the
  three values and maps junk or a missing key to `'mid'`); `applyWithdrawalTiming` on hand-built balances at rates 1/8, 1/16, 1/32 (exact
  literals): a taxable draw at mid and start, a traditional pool's unspent RMD untimed and its stock and bond draws at their own rates,
  the spent RMD by bucket (its stock loss carried to the bond bucket when the RMD emptied the stock balance, a down year's credit),
  `withdrawRequiredDistributions`' stock part, `inheritedTimingLoss` on a hand-built ledger (an open traditional account loses its
  spent draw, a Roth or closed account nothing, a down year credits it), a
  Roth draw at start with the inherited Roth and traditional last-resort draws untimed, a down year's credit back, the zero floor
  and basis clamp, the bridge counter in proportion, cash drawn and kept, the surplus deposits, the per-slot contribution credit
  with the backdoor dollars excluded; the engine: the default is `'mid'` (a state with no key gives the mid rows) and `'end'` carries no `timingGrowth`, year 0's draws and
  tax identical at mid and start (start twice mid's change), a working year's contribution and surplus credit, an RMD year's spent
  part timed (the investable identity), a surplus covering the whole RMD untimed, a deficit year with an inherited draw (both December
  draws timed, year 0's tax, MAGI and draws identical at every value), the deadline year's closed inherited account charged to
  taxable (an exact identity),
  a conversion untimed, the seed unchanged at every value, the fingerprint at `'end'` the pre-flip literal
  `'47067756'` and the default's different from it,
  historical and Monte Carlo success no higher at mid, year 0 identical across the three with the cliff plan and conversions on, and at the default `apply` of `choose`'s intents
  reproducing `choose` row for row (PLAN_G58).
- `tests/unit/us/withdrawal-timing-monthly.test.js` (Vitest, in `npm test`, US project) — the planner's year rule at mid against a
  monthly engine (fixed nominal draw of 4%, 30 years, r 5.4% and 8%): within 0.05%, nearer than the end-of-year rule; start below
  mid below end. Pure arithmetic.
- `tests/unit/shared/net-solver.test.js` (Vitest, in `npm test`, both projects; 54 checks; the draw solvers, 2026-12-05) — `solveNet` on hand-built net curves with hand-computed answers: a linear piece (one probe, two with `lo` priced first), tax brackets (the root in the 12% piece, at most 6 probes, `NET_ROOT.net` the evaluated top's to the bit), an upward step (its right side within `tolX`), a downward cliff (the continuous crossing beyond it), two crossings (one of the two covering intervals), a phase-in at `lo` (`lo` itself), a NaN probe (covering), tiny and huge targets, a top that already covers (no probe), a grid of bracket targets (at most 8 probes); `bisectNet` (the old loop: `need + (2 need + 1) / 2^24` at zero tax, a pool in a dip, 24 probes); `shortTopMayDip`, the US guard for the fallback (a top just past a state-like step: yes, and the bisection finds the covering draw; a well-short top at 30%: no; a rate over 0.65 from `lo`: yes; a NaN top: yes; `lo` priced once when unknown).
- `tests/unit/us/net-solver-parity.test.js` (Vitest, in `npm test`, US; 8 checks) — the parity block: `drawTaxable` (gain ratio 0, 0.5, 1) and the two traditional solvers (with and without the 10%) against a copy of the old 24-step bisection on real profiles (TX, CA, NY; single and joint; other income 0 to 300,000; needs 1 to 400,000): the net covers the target within $0.001 (or the old width at a huge need) and the gross is within the old answer's final width plus $0.001 / (1 - 0.65); a balance that nets short is the balance, priced.
- `tests/unit/canada/net-solver-draws.test.js` (Vitest, in `npm test`, Canada; 9 checks) — the Canada draws on the draw solver: a pool in the dip after the Nova Scotia cliff takes the old bisection (`DRAW_NET_MAY_DIP`) and sells about 115, never the short pool; the RRSP solvers' early return for a target at or under 0 or an empty balance.
- `tests/unit/shared/home-growth-for-year.test.js` (Vitest, in `npm test`, both projects; 9 checks) — `homeGrowthForYear`: the input itself (same double) at the plan's inflation, the real-growth formula elsewhere, hand-computed literals.
- `tests/unit/us/home-growth-inflation.test.js` and `tests/unit/canada/home-growth-inflation.test.js` (Vitest, in `npm test`; 35 checks each; PR 2) — the home's value follows each run's inflation: a historical row, a Monte Carlo path and a market-scenario spell move it by the same real growth, a rent-then-buy purchase is re-priced at the buy year's price level (both bases: the budget price grows with inflation only, then is scaled by the path's price level like the market one), the ladder keeps the plan-priced shelter (the purchase's cash no longer reaches it, so two checks use `buyCash: false` and see the price only through the buy-year mortgage payment), and the standard run is unchanged to the bit.
- `tests/unit/us/ladder-target-loans.test.js` and `tests/unit/canada/ladder-target-loans.test.js` (Vitest, in `npm test`; 7 checks each; PR 2b) — `projectedExpense` counts the Loans list's scheduled payments and leaves out a rent-then-buy purchase's cash: a loan paying through the build window adds exactly its scheduled payments to `ladderTarget`, `retirementExpense` and `currentExpense`; a loan paid off before retirement leaves `ladderTarget` and `retirementExpense` alone; the purchase's closing costs no longer reach `ladderTarget` (purchase in the window) or `currentExpense` (purchase in year 0); the Canada file runs the purchase checks with an FHSA balance as a non-regression. The death-year payoff and the US `bridgeTarget` follow by construction and are untested (the US file pins `bridgeBondYears: 0`, neither runs a death).
- `test_buy_price_basis.js` (root Playwright, both planners, in `npm run test:ui`; PR 2) — the "Price when I buy" buttons (follows home prices default, budget) change the buy year's housing figure, the choice survives a reload, and no horizontal overflow at 390x844.
- `test_withdrawal_timing.js` (root Playwright, US, in `npm run test:ui`) — each timing button changes `fireProjectionRows`
  (Through the year is the default and checked on load, `timingGrowth` negative in year 0; End of year has no timing field and ends
  higher, start of year lower), Through the year gives back the default rows exactly, the choice survives a reload, and the timing and bond-reserve start buttons sit inside their sidebar group and the
  viewport at 1280x900 and 390x844 (inputs view) with no horizontal overflow.
- `test_bond_reserve.js` (root Playwright, both planners, in `npm run test:ui`; bond reserve split PRs 1-3) — on a plan retiring in 5 years "Start with it held" raises `fireProjectionRows[0].bonds` from the ramp's first step to the whole reserve and Build restores it exactly; a plan retiring now with Build shows the `#bondStartNote` hint ("You retire this year: the reserve is built over your first 5 years...") with Build enabled and checked, and the hint hides once Held is picked; at bondYears 1 the hint says "your first year"; no horizontal scroll at 390x844, and both start buttons inside their group and the screen there (inputs view). US (PR 2): moving the `bondTradPct` slider from 100 to 80 changes the rows, the `#bondSplitNote` line is empty when the split was held and reads "Held 100/0 at retirement: not enough in Roth." with no Roth money, and the page does not overflow at 390x844 with the slider shown. US (PR 3): setting `bridgeBondYears` to 3 on a 52-year-old retiring now with a held reserve raises `fireProjectionRows[0].bonds`, a small brokerage shows `#bridgeShortNote` ("Bridge short by $...: the brokerage account is too small.") and it clears at 0, a large one shows none, and the page does not overflow at 390x844 with the field shown.
- `tests/unit/shared/revolving-loan.test.js` (Vitest, in `npm test`, both projects; feedback B3, 112 US / 111 Canada checks) — a
  credit card or line of credit as a loan row, against exact-fraction hand figures to the cent: $10,000 at 22% with a 2% / $25
  minimum paid at the minimum (203.67 the first month, paid off in month 1,158, 81,039.69 of interest), at $400 (month 34,
  3,499.76) and at $150 (the minimum is larger until month 152); the $25 floor on $1,000; a 1% minimum below the interest (the
  balance grows); 0% APR; a raw row's defaults (null reads 0, as the normalizer reads it); the warning in cents; `loanSchedules`' shape (71 years); a fixed-term loan unchanged by the new keys;
  `normalizeLists`' guards; an old save loads as fixed-term with the old keys first and hashes as before (the five-key JSON, the
  US seed literal of main); the projection's `loanPayment` and `loanBalance`; the row note and warning; the type-aware titles;
  the Sankey label and sub-label; the spec's `showIf` by type.
- `test_revolving_debt.js` (root Playwright, both planners, in `npm run test:ui`; feedback B3) — choosing "Credit card or line of
  credit" swaps the fields and retitles the row; a $10,000 card at 22% paid at $400 makes year 0's `loanPayment` 4,800 in
  `window.fireProjectionRows` and shows the payoff note; a 1% minimum shows the warning; the type survives a reload; switching
  back restores the fixed-term fields; a 0% minimum with a $0 floor reads as 1% (the same year-0 payment, the note says so,
  and the reload stores `minPct` 1; feedback B5); no overflow at 390x844 on the inputs view. `test_info_tips.js` and `test_guidance.js`
  check the updated trust copy.
- `tests/unit/shared/loan-start-age.test.js` (Vitest, in `npm test`, runs in both projects; PR 6) — a loan with a start age, hand
  figures: a start age at or below today's age gives the same schedule as none; $20,000 at 6% over 5 years starting 3 years out pays
  nothing before year 3, then 4,640 a year for five years, borrows 20,000 and never reads its balance; principal 0 or term 0 borrows
  nothing; at 2% inflation two years out it borrows 20,808.00, and 22,888.80 at a price ratio of 1.1; a card has no start age;
  `loanPaymentForYear`'s cash only in the start year; a death in year 0, before or in the start year never starts it, a later one
  pays it off; the normalizer's guard and key order; the hashes (an old row, a past start age and a card's start age hash as before).
- `tests/unit/shared/loan-start-age-run.test.js` (Vitest, in `npm test`, runs in both projects; PR 6) — both year loops: the rows'
  `loanCash`, `loanPayment` and `loanBalance` follow the schedule; a death before the start gives none; the cash keeps the start
  year's purchase from being drawn (more invested than without the loan); a market scenario's inflation spell re-prices the loan
  (`row.loanRatios`, the cash equal to `loanSchedule` at that ratio), and `loanRatios` is null in a standard run.
- `tests/unit/us/other-assets.test.js` (Vitest, US, in `npm test`; PR 7) — the Other assets list's state and pure helpers: the normalizer's
  guards and defaults (type, `sell` past `buyAge`, `loan` kept only for an existing fixed-term row not already named), the hashes (an empty
  list gives the same Monte Carlo seed and stored-plan fingerprint as no key, a non-empty list moves both, a row name moves neither), and the
  value curves at inflation 0 against hand figures (an owned property, a market and a budget purchase with growth not 0, a vehicle at 15%),
  plus `assetCarry`, `assetDeadShare` and `assetGain`. `tests/unit/us/other-assets-run.test.js` (US) — the year loop:
  an owned property's sale gives the same `tax` and `magi` as the same plan with a one-time gain row, a vehicle sale adds no tax, the purchase
  in `lumpExpense`, the carrying cost in `extraExpense`, `total`, `estate.otherAssets` and `afterTaxEndValueUS`, a named loan's cash, its
  payoff taken from the sale and the rest the sale's tax-free part cannot cover (an underwater sale or a low basis) in `lumpExpense`, a death before and in the sale year (the balance paid once), a purchase
  after the death (full price, no `loanCash`), the survivor's basis step-up to the value in the death year, a market scenario's price level and
  `projectedExpense` (carry, no purchase). `tests/unit/us/named-loan.test.js` (US) — a loan an asset names: the start from the asset (its own
  `startAge` ignored), year-0 borrowing, `endYear` / `payoff` and zeroed tails, `loanYearPayment` with a death before, at and after the sale
  (the balance paid once at most), an unnamed row beside a named one keeping its old schedule, `withoutInertListKeys` (an asset's loan loses its start age, an unnamed row's keeps it) and the year loop's rows. `tests/unit/canada/other-assets-absent.test.js` (Canada) —
  Canada's state has no `otherAssets` key.
- Extended in PR 7: `tests/survivor_symmetry.js` (a joint asset: identical partners, a sale after the death, growth not 0), the US
  `sankey-columns.test.js` (an asset plan with a sale, carrying cost, purchase and named-loan payoff has no `issues`, standard and scenario run),
  the US `cash-flow-balance.test.js` (an asset scenario, asserting some row's `assetSale > 0` and an `assetSales` rest > 0) and `revolving-loan.test.js` (the schedule's key
  list now has `endYear` and `payoff`).
- `tests/unit/us/other-assets-ui.test.js` (Vitest, US, in `npm test`; PR 8) — the Other assets list's UI rules through the DYN spec:
  `remapAssetLoans` / `unlinkAssetLoan` and the loans spec's `onRemove` and retype hooks, `loanStartsLater` for a named loan, the named loan's
  hidden start box, started note and balance box, the type switch's `onSet`, `fresh`, `rowStatus` (kept, sold, a sale at the buy age, an
  owned row sold at today's age, a sale past the plan's end), `assetLoanOptions`, `assetNote` and `assetLoanNote`.
- `test_other_assets.js` (root Playwright, US, in `npm run test:ui`; PR 8) — the sidebar list in the built file: no asset changes nothing
  (66 CSV columns, no table column, the old subtitle and caption); a fresh row reads Kept, a blank sell box stores `keep`, a sale age reads
  Sold at N; the table column, the 72 CSV columns with the six asset headers, the print report's column and line, the chart subtitle, the
  net-worth caption and the Sankey label with an asset; removing the last asset restores all of it; the type switch and a typed growth
  clamped; owned and bought fields; the loan link (options, the loan's boxes and notes, removing and retyping a loan, reload); the
  balance-box rule; no overflow at 390x844. `test_dynamic_lists.js`'s US empty-list count is now 9 (the new list).
- `test_loan_start_age.js` (root Playwright, both planners, in `npm run test:ui`; PR 6) — a future start age hides Remaining
  balance (with a note until the principal and term are entered) and puts the borrowed cash in year 3 of
  `window.fireProjectionRows` with five years of payments from it; clearing the
  box deletes the key; a past start age with no balance shows the note; raising Partner A's age past the start shows the box and
  the note; a card shows no start box; no overflow at 390x844.
- `tests/unit/shared/loan-schedule.test.js` (Vitest, in `npm test`, runs in both projects) — `loanSchedules` amortizes an other
  loan at its rate as a fraction: $20,000 at 6% for 5 years pays a hand-computed $386.66 a month for five years; a 0% loan pays
  principal over the term.
- `tests/unit/shared/survivor-loan-balance.test.js` (Vitest, in `npm test`, runs in both projects) — survivor modeling with a
  $24,000 0% loan over 8 years and a death at 60 (Partner A, then B): the rows' `loanBalance` is the schedule's balance before the
  death year and 0 from it on, the death year pays the $15,000 left, and `total` is `investable + homeEquity - loanBalance`;
  the same for two revolving rows (a $1,200 0% card paying the $25 floor, a $10,000 12% credit line paying only its interest,
  so its balance never falls), to the last row; without survivor modeling the schedule runs its full term.
- `tests/unit/shared/market-scenario-normalize.test.js` (Vitest, in `npm test`, runs in both projects) — `normalizeMarketScenario`: off for
  bad shapes, the clamps and roundings of every crash and history field, the 10-crash cap, bad rows dropped, and the key deleted by both `normalizeState`s;
  C3: the inflation spell's clamps, its blank stock return (null) and the shapes that turn it off.
- `tests/unit/us/inflation-spell.test.js` and `tests/unit/canada/inflation-spell.test.js` (Vitest, in `npm test`; feedback C3) — a 25% spell on a 0% plan:
  the row factors 1, 1, 1, 1.25, 1.5625, 1.5625, Social Security (US) or gross CPP and OAS (Canada) and spending times them (literals), spending in today's
  dollars equal every year, and a working partner's wages equal to the plan run's.
- `tests/unit/shared/market-scenario-text.test.js` (Vitest, in `npm test`, runs in both projects) — `describeMarketScenario`, hand-computed strings: a crash's age and
  year (clamped to the first plan age, "after the plan ends" past the last), the recovery phrases, the fall rates with a signed bond, crashes joined with "; then ", history windows (start before
  the plan, `endAge`, the plan's last age, the empty window), the order suffix; C3: the inflation spell's sentence (the plan's or its own stock return, one year,
  capped at and past the last age) and its window.
- `test_guidance_answers.js` (root Playwright, both planners, in `npm run test:ui`; dashboard guidance PR 3) — the moves card and the goal answers (`src/shared/ui/results/guidance-answers.js`): no moves on the Comfortable default plan; on a Short plan (US 78,000, Canada 76,000) 1-4 moves under "Runs out at", each result in the move copy, fixing moves first; Try (`__test_tryMove`) on the first move, and in the US the conversions move when listed, gives `__test_projectionVerdict()` the move's word, room, cut and guardrails and `__test_planVerdict()` its room; a Tight plan (64,000: "Tight in the projection.", fixing rows "makes it Comfortable in the projection", Try reads Comfortable); every chip gives one answer per goal in `GOALS` order, unticking drops one with no job and re-ticking shows the kept answer with no job; the answers' copy (spend, retire, legacy, US convert, survivor); the spend link focuses `#spending` (the inputs view at 390 px) and the legacy link scrolls `#mainChartCard` into view; the light render only dims and the deferred pass starts the job; a change stops the job (`.measuring` until the next one); the US unfixable household has no cut-spending move; a single person has no survivor chip or answer and single ages; under a market scenario the moves show with every Try disabled ("Revert the market scenario to try a change.") and the answers are measured; no horizontal scroll at 390 px with every chip on; the base reused from the verdict card (`baseFrom` `'verdict'`) equals the job's own (`__test_jobBaseVerdict()`) on the default, the Short and the Tight plan, and inputs changed after the card ran (an `input` with no render, then a chip) are measured by the job (`'job'`, equal to the hook too); the jobs finish on their own timers, and under `__testHoldGuidance` both stay pending with no step for 300 ms until the flush ends them; Try then Revert shows the real plan's base, moves, answers and field figures at once (no job, the same values as before Try, no new step, nothing dimmed, Try enabled). It runs with the hold off (`HOLD_OFF`) and reads the job through `__test_guidanceAnswers()` after `__test_flushRender()` and `__test_flushGuidance()`.
- `test_move_preview.js` (root Playwright, both planners, in `npm run test:ui`) — Try shows the change, the banner and the save status; a reload brings the real plan back; Keep on a fresh page is saved; Revert restores the state and hides the undo toast; Keep offers an Undo back to the real settings; one preview at a time (Run, the Run button, a scenario on, the goal chips); Reset reverts first; the scenario list is locked; the CSV's first line notes the preview; 390 px.
- `test_market_scenario_mode.js` (root Playwright, both planners, in `npm run test:ui`) — Run changes the rows and shows the banner text; Save current locked; the autosave unchanged by an edit
  (flushed with `pagehide`); undo toast hidden; the Historical and Monte Carlo notes; the CSV's first line; a reload drops the scenario; Revert restores the rows exactly; Reset then Undo ends on the
  real state; 390 px; US: the plan card's "made for the normal market" line and Revert restoring `storedPlan`.
- `tests/unit/shared/market-scenario-card.test.js` (Vitest, in `npm test`, runs in both projects) — the card's DOM-free helpers, hand-computed: `CRASH_PRESETS` rates, `presetCrashShape` literals at a plan return, `normalizeCardSettings` (defaults, garbage, the age clamps into `[ageA, L]`, a chip turning Custom, a stale return), `cardSettingsToScenario`, `previewSummaryText`, `planLastAge`, `marketScenarioWindows` and `scenarioMarketPath`; PR 4 adds the crash list (`crashLegs`, `cardCrashCount`, the cap, `nextCrashAge` / `newCrashRow`, the two-leg Depression entry and its `cardSettingsToScenario` order) and `unionWindows` (in the text suite); `market-scenario-card-text.test.js` covers `crashRowSummary` and `secondLegNote`; Task 1 also added cases to the normalize, text, scenario-source and run-source suites (the kind `'plan'`) and to `tests/unit/us/roth-optimizer-ages.test.js` (`scheduleRows` carries `factor` with `cumFactor`); C3 adds `SPELL_PRESETS` (pinned to the cited `HIST` rows' compound means), the spell's settings (clamps, the chip and a blank stock box) and its `cardSettingsToScenario`.
- `test_market_scenario.js` (root Playwright, both planners, in `npm run test:ui`) — the card: defaults over garbage storage (not rewritten), the presets with and without the stock shape, the preview (the summary line, both canvases, the debounced refresh after an edit, a 90% permanent drop running the money out under the scenario only, the running note), edits leaving the rows, the saved plan, the other planner's key and the render sentinel alone, recovery at 0%, reload, a plan change after the card was set, Run / disabled state, reload / Revert / Reset while on, real history, the banner copy, the main chart's scenario band (pixel count), the crash list (Add, Remove, the open row, the cap and its note, the Depression entry's second leg, a PR 3 save), no clamping while typing through a render, the preview's portfolio tip (the US clause, Canada's plain text), the inflation spell (C3: the default chip, a preset, a blank stock box, the description, the preview's price chart, Run's banner and rows from the second spell year on, the verdict's scenario line, reload), 390 / 768 px.
- `tests/unit/shared/scenario-source.test.js` (Vitest, in `npm test`, runs in both projects) — `scenarioYearSource`, hand-computed: the crash level
  through fall and recovery, stacked crashes (order-independent), the inflation and bond override, the off-plan inflation factor and tax factors, history windows and `endAge`, the yield rule;
  C3: the inflation spell's years (inflation, bonds, the optional stock return, the plan's yield, the factor raised from the year after it starts) and `scenarioPricePath`.
- `tests/unit/shared/run-source.test.js` (Vitest, in `npm test`, runs in both projects) — `runSourceFor`: the same ctx and standard source with no scenario,
  a fresh context and the bucket or standard mode under one, `simulateWithAccountLog`, and a source-text guard against a stray `standardYearSource(` call.
- `tests/unit/shared/scenario-pricing.test.js` (Vitest, in `npm test`, runs in both projects; the last case US only) — the factor path (`scenarioFactorPath`) matches the factor the run
  applies, hand-computed path literals, standard rows carry no `cumFactor`, `pricingContextFor` (leaves a standard ctx alone, prices a scenario ctx), and the US `realCost` divisor reads the row's own factor.
- `tests/unit/us/scenario-plan.test.js` (Vitest, US, in `npm test`) — planning under a scenario: the kept measure equals the scenario apply run, `optimizePlan` with a stored plan, the plan differs with and without the crash, and `choose` replays as `apply`.
- `tests/unit/shared/maintained-reserve.test.js` (Vitest, in `npm test`, runs in both projects) — the standard mode's maintained
  reserve (Batch 5 step 5b): hand-computed `trimBondReserve` cases, and engine checks that the standard projection holds the
  target after the build (refill, trim, surplus top-up), that a home's buy year leaves the purchase out of the target, that the
  bucket mode trims in an up year and never in a down year, that `bondYears` 0 holds nothing, `refillBondReserve` with `taxable: false` (order, caps, never a taxable sale), and the surplus-year refill.
- `tests/unit/us/reserve-conversion.test.js` and `tests/unit/canada/reserve-meltdown.test.js` (Vitest, in `npm test`) — a Roth
  conversion / RRSP meltdown of reserve money lands in the Roth / TFSA bond bucket (Batch 5 step 5b), and the ledgers see only
  the pools.
- `tests/unit/{us,canada}/historical-parity.test.js` (Vitest, in `npm test`, one file per planner; the scenarios and the
  comparison are in `tests/unit/helpers/historical-parity.js`) — runs a constant-return historical path (equal to
  the plan's own assumptions, `bondYears: 0`) next to `simulate()` and asserts every
  shared row field agrees year by year; the US file also checks the safe-MAGI wiring in the source and that `apply` with
  an empty plan equals `off`. `tests/historical_rates.js [--root DIR]` prints the historical and (seeded from the inputs; `--seed` applies only to an older, unseeded --root tree)
  Monte Carlo success rates for a few scenarios, for before/after tables; not in
  `npm test`.
- `tests/snapshot.js` + `tests/snapshot_scenarios.js` + `tests/snapshots/{us,canada}.json`
  — exact-match characterization test of `simulate()`/`simulateHistorical()`
  over ~540 US / ~375 Canada scenarios (standard, retirement-age shifts, and
  historical/Monte-Carlo-style paths; the US grid's `G ...` cliff-guard households and, since Batch 5 step 4d, the `S ...`
  two-return draw-split households: kept splits, their replay on two historical paths and the per-return guard, toggle on and
  off); the committed baseline stores hashes.
  `tests/snapshot_ui.js` + `tests/snapshots/ui_*.json` pins field wiring (each
  sidebar control: state change, visibility, reload round trip), the MCP tool
  schema, a clean load at desktop/mobile width, and rendered-results text (the wiring capture runs the guidance jobs to their
  end with `__test_flushGuidance()` first, so the moves card's visibility does not depend on the machine's speed). Both
  run in `npm test`. **Only run `npm run snapshot:update` for an intended
  behavior change**, and say so in the commit; a pure refactor must leave the
  baseline untouched. To see *what* changed after a failure:
  `node tests/snapshot.js --root <worktree of good ref> --dump A --update-nothing` (run `npm ci && npm run build` in the worktree first),
  `node tests/snapshot.js --dump B`, `node tests/snapshot.js --compare A B`.
- `test_*.js` (repo root, committed) — Playwright scripts covering UI/feature behavior (20: the wizard, children, the
  add-as-you-go lists, income streams, one-time income, inherited accounts, self-employment, the plan optimizer card, the category rail, info bubbles, ...). `tests/ui_scripts.js` runs every root `test_*.js` (found by name, two
  at a time; a script that asserts a wall-clock limit would go in the `SERIAL` set and run alone afterwards, none does now) and fails if any fails: `npm run
  test:ui` (builds first, about 2½ minutes), its own CI step after `npm test`. Run one with `node test_foo.js`. The runner preloads
  `tests/helpers/hold-guidance.js` (`node -r`) into every script but its `HOLD_OFF` ones (`test_guidance.js`,
  `test_guidance_answers.js`, whose checks are about the jobs themselves): it wraps Playwright's `launch` so every context the
  script opens sets `globalThis.__testHoldGuidance = true` before the page runs, and the two guidance jobs wait for the script's
  `__test_flushGuidance()` instead of running on their timers. The runner also preloads `tests/helpers/check-state-writes.js` into every
  script (the `HOLD_OFF` ones too): it sets `globalThis.__testCheckStateWrites = true` in each context, so the edit module's
  `absorbOutsideWrites` logs and throws `state written outside applyEdit: <keys>` (after absorbing it), counts the keys, and writes
  `$STATE_WRITES_DIR/<script>.json`; after the run the runner prints `state writes outside applyEdit:` with one line
  per key (total and scripts). A script whose report lists any key (or has none) fails even with exit code 0 (`verdict` in `tests/ui_scripts.js`; `tests/state_writes_runner.js` (in the `npm test` guards group) checks the rule). A single-script run (`node test_foo.js`) is not held; every
  script passes both ways. The root scripts write the state through `window.__test_editState(fn)` (`applyEdit('Test edit', fn, { record: false })`); `test_undo_history.js`'s `writeOutside` pages opt out of the check with `open(..., { outsideWrites: true })`. Detection timing: a direct write is caught only at the next render or edit-module call, so one made just before the page exits goes undetected; a direct write while a merge entry or a group (the wizard) is open joins it and is not flagged. The `tests/*.js` Playwright checks are not under the runtime check. New `test_undo_history.js` cases (undo PR 4): the MCP tool (one entry, three keys, four keys with `and 1 more`, a clamp joining its entry, a call while typing, a call that changes nothing, a plan start key, a call with nothing accepted), `__test_editState` (alone and joining an open entry), the load and comparison hooks, and the mobile case with the longest (MCP) label.
  `test_result_cache.js` (both planners) freezes every cached simulation result (`window.__test_freezeSimResults`), visits every view, dollar display, path count and card, and asserts no page error (no caller writes to a cached result) and a stable Monte Carlo success figure across view, card and slider round trips (flushing the deferred render after the slider).
  `test_plan_verdict.js` (both planners) checks the plan verdict card: the word and its colour attribute, that the spending
  room is the edge of what lasts (base + room lasts, base + room + 1000 does not), the Short sentence, the unfixable case
  (US, no gauge), the retirement ages wording, the guardrails sentence (and the bar's guardrail text), the historical line and
  the status bar, a market scenario (no history in the verdict), the spending gauge (pin, labels, mobile width), no gauge with a
  spending tier, the Tight that history alone sets (feedback B4: `returnRate` 10 and `spending` 66000 give the "in an average
  market ... runs out in N of the T" sentence and `Tight (history)` in the bar, the sentence dimmed while a newer backtest is
  pending, mobile width; `returnRate` 7 gives small room with weak history, which keeps the plain sentence), the gauge pin not
  leaking from a Short plan, no `#shortfallBanner` left (the moves card replaced it), a card at its minimum that outlives the
  plan (feedback B5: Tight with the debt sentence, `debt left at end` in the bar, the moves head naming the debt with no moves,
  mobile width, and no sentence once the balance is 0), the future-dollar view and mobile width.
  `test_guidance.js` (both planners) checks the guidance card: the first-run ranking (the basics still at their example value lead
  the list in sidebar order with "Still the example value: enter yours." and no figure, the measured rows follow with their figure
  copy and descend, every ranked field badged, start ages under "Everything else"), that a chip is a pure filter (rows and every other input unchanged, the ranked ids within the
  basics and the goal's fields, the critical choice row's reason) and is saved (reload, and a first-run click), the review walk over the
  ranked list (start, Next dismisses and moves on), a filled field leaving the card, the light render only dimming (`.measuring`, no
  job) while the deferred pass starts the job, a change stopping a job before its setup commits, a light render mid-job keeping the last
  committed figures and their order (dimmed), a focused row keeping the focus over a repaint, a list-row rename neither dimming nor
  re-measuring, the heading's separator sharing `#guidanceReviewWrap` with the Review button, the walk surviving chips and ending
  when a chip drops the reviewed field (mobile view unchanged), guardrails, the chips locked under a market scenario, a Short plan,
  single households (no survivor chip, no partner-B or hidden field named or counted) and mobile width with the list expanded. It
  reads the goal tables through `__test_guidanceTables()` and the card through `__test_guidance()` after `__test_flushRender()` and
  `__test_flushGuidance()`.
  `test_deferred_render.js` (both planners, page clock) checks the deferred render: an `input`'s light render (`window.__test_flushLightRender()`) redraws the projection and
  leaves the Monte Carlo view and an open card stale (class and `aria-busy`) with their last picture; `window.__test_flushRender()`,
  the field's `change` and the idle pauses draw them exactly as a full render does (typing: nothing until 400 ms after the last
  keystroke, restarted by each, the deferred pass 50 ms later; a slider: the light render at 150 ms, the deferred at 250 ms); a
  full render clears a pending pass.
  `test_plan_optimizer.js` (US, Batch 5 step 4a) checks the plan card (`src/us/ui/results/plan-optimizer.js`; hooks
  `__test_optimizePlan(objective)`, `__test_applyStoredPlan(result)`, `__test_clearStoredPlan()`, `__test_planOptimizerCard()`):
  the card has no lifetime-cost goal (V234: a check pins it; the history goals have their own script, `test_plan_optimizer_history.js`); sections 1 and 3 store a legacy `lifetimeCost` plan through the hook and check its status line and the card's end-value search with it in use. On SINGLE52 of `tests/unit/us/plan-search.test.js` (lifetimeCost; sections 1 and 3 turn the per-year conversion sizing off with `__test_setConversionSizing(false)`, as that test does, since SINGLE52's sized base beats every unsized trial), loaded through the autosave, the hook's lifetimeCost search shows a gain and four
  rates, Apply stores the plan and the dashboard rows are its `apply` run and the Monte Carlo rate the card's "with" rate; undo
  (the toast); a drawn search gone stale (spending typed, then another tax year through `__test_setCurrentYear`: Apply hides,
  the card says to search again, Apply is refused; back to the searched inputs, Apply shows; a write through the state with no render is refused, the key computed fresh; the convert goal's answer (`[data-goal-answer="convert"]`) names "the applied plan's" bracket with a stored plan in use, on the gap table's CA household); the reload round trip; a stale plan still used (Partner A's life expectancy one year off) and one no longer used
  (spending up: the reason, the automatic plan's rows; the rows drawn from the last input through the flush switch plan at most
  once); the guard off; Clear; the gap table's TX single at life 100 and the depleting household (no Apply, "already the best");
  Search right after Apply ("your applied plan");
  a saved scenario with the stored plan in the comparison (typing plans nothing for it; loading it gives its row); 390 px; MFJ62
  (a stored lifetimeCost plan the guard does not use wins on endValue: Apply offered, re-stored under endValue, then used). It
  prints the card's Search wall time (search and the four rates). Section 6 (moved from the retired `test_optimizer_ui.js`): the
  ACA-cliff household entered through the fields gives the same Search result and Apply state in nominal and in real mode.
  Section 7 (Batch 5 step 5, Task 4): Optimize's sized trials with the shipped switch, on SIZED66 of `plan-search.test.js`: the
  card's Search wins on endValue, Apply stores a plan carrying `conv`, the dashboard rows are its `apply` run, and the year table's
  status tooltip names a sized conversion (`Conversion: `).
  `test_conversion_start_search.js` (US: the Off / Quick / Thorough select and its Quick default, household H's conversions differ between Off and Quick (H: `tests/unit/helpers/start-search-household.json`, the made-up household `tests/unit/us/conversion-start-search.test.js` also reads), the summary sentence and, with a start kept, the per-age list and no "Conversions: none", autosave across a reload, 390 px).
  `test_conversion_schedule.js` (US, Batch 5 step 5 Task 5) checks the conversion schedule on the bracket card against
  `window.fireProjectionRows`: the CA couple at life 100 in real and future dollars (ages, amounts and the why cells are the
  converting rows'), a spending `input` (the card is dimmed, then the flush redraws the table), the heading after an Apply and a
  Clear, a sized plan (TX single: `convChoice` cells), a household that converts nothing (the line, the table hidden),
  conversions off (the card hidden) and 390 px. S4 Task 11 adds the over-the-line line (`#rothOptimizerOverLine`), checked against an
  in-page formatting from the rows and `__test_rothOptimizerCard()`: the Dana and Chris fixture (exact text), 390x844, a spending
  `input` (stale with the card, then the new run's line), the fixture at $125,000 spending (one row named: the singular), and a run
  held by nothing (hidden). The schedule-why plan (V155) rebuilds the expected table in the page from the rows (every window year,
  converting or held rows outside it, the collapse, the why order) with no app code, and checks on every read that no row reaches
  the "No conversion" fallback: the fixture (59 held, 60-61 no room, 62-66 stayed under, 67 no room), the held line gone, the
  `'aca'` couple (the ACA line, the balance, then nothing left), the NY gap household (the sizing's $0 years, the IRMAA tier), a run
  that holds but converts nothing (the line and the rows), nothing shown (a window before the first year), a frozen-results render
  (`__test_freezeSimResults`), the owner's screenshot household (24% setting, the plan's 22%, the ladder 59-71), a 72(t) household
  ('locked'), and the table fitting the card at 1280 and 390 px.
  `test_bracket_search.js` (US, Batch 5 step 3a) checks the cliff plan's bracket search in the deferred pass, with the search on
  (`__test_setBracketSearch(true)`) on the gap table's CA couple at life 100: a full render searches at once; a spending `input`
  leaves the search pending (`__test_cliffPlanState()`), plans once with no other planning (`__test_cliffPlanComputes()`,
  `__test_planForStateComputes()`) and shows the user's-bracket plan's `apply` rows; the `change` event, and
  without it the idle pause, run the search and redraw the rows with the kept plan (24%, not 22%). Task 5: the plan summary's
  conversion clause (none while pending; "the cliff plan uses the 24% bracket, not your 22%, within your conversion ages"; at
  $120k "your 22% bracket (no other flat bracket does better)"); a full refresh between the input and the flush
  (`__test_simulate()`) still leaves the kept plan's rows; the flat-bracket card shows seven rows, the first "No conversions", whose end value and run-out age are the
  dashboard's own run once the box is off (checked after the toggle); its 22% row (`__test_rothOptimizerCard()`) is the
  22% run with the kept intents and its 24% row the kept plan (and, on the TX single at $60k, whose plan keeps 10% sized by year,
  the "(cliff plan)" row is the dashboard's sized run, R5 review I-A); the card's wording (its 24% row "(cliff plan)", the 22% "(your
  setting)", the summary against the cliff plan's 24%) and at $120k it is worded against "your current 22%" as before; the convert goal's answer names the plan's bracket;
  conversions off drops the clause and changes `fireProjectionRows`; no horizontal scroll at 390x844. With a scenario comparison
  open (a saved scenario, its compare box checked), a spending `input` runs no `planForState` planning and the comparison's
  "Current (live inputs)" end assets equal the dashboard's (the user's-bracket plan); `change` and the idle pause move that row to
  the kept plan, still with no `planForState` planning (final review item 1); on those steps (a Comfortable household, no goal) the
  goal answers' job plans nothing (`__test_ownPlanComputes()` unchanged) and evicts nothing from the plan cache
  (`__test_cliffPlanCacheKeys()`; dashboard guidance PR 3).
- `tests/unit/shared/spending-room.test.js` (both projects; the six hand-computed room cases are US only: room to spare, cut needed, tiers shifted with base spending, a tier above base spending, the cap, unfixable, each within 20 runs; the room is the edge on the default household (the next step depletes); `deepestGuardrailCut`, `displayRoom`, `planVerdict` and `historySetsWord` tables: which measure set the word at 0.79 / 0.80 historical and 10% room, scenario, null rate, depleted, guardrail cut 10 / 11).
- `tests/unit/shared/history-text.test.js` (both projects): `successPercent` rounds down (0.796 is 79, 0.995 is 99, 0.29 is 29) and `failedYearsText` gives the exact count ("every one of the 70" when all ran out).
- `tests/unit/shared/projection-verdict.test.js` (both projects; `comfortableThreshold` table and its edge, US only: the room steps drain to `findSpendingRoom` with one `'run'` per run, `projectionVerdict` on the draw household incl. the Comfortable edge at 330,000 vs 329,000; the word-only check agrees with the full verdict in at most 2 runs).
- `tests/unit/shared/moves.test.js` (both projects, 75 checks counted in the US; dashboard guidance PR 3) — the moves (`src/shared/core/analysis/moves.js`): `retireShiftRange` on the default couple (-7 / 15), a partner near retirement, the age-70 cap and a single person, a partner already retired (not shifted, not bounding the range) and both retired (an empty range), `retireLaterSteps` null at the cap, with nobody working or on a Comfortable plan; `firstTrueSteps`'s bisection order (8, 4, 6, 5), its null and a `known` shift that narrows it; `cutSpendingDelta` (Short: the shown cut; Tight: the smallest $500 cut reading Comfortable; null under guardrails or unfixable); `moveOutcome` and `rankMoves` on hand-built verdicts (the $500 gain floor, fixers first by room or cut, the guardrails move last or dropped, at most 4); a move's verdict under `ownPlanContextFor` equals the card's verdict once its inputs are the state (the conversions / meltdown lever and a two-year delay on the Short default); guardrail-judged moves (US 64,000, Canada 60,000: no cut move, the delay's gain in cut points); the move levers and their `when`; US only, the own plan: the kept plan for the state or an equal copy, one searched plan per new JSON held for every variant and cached (`ownPlanComputes()`), never touching `cliffPlanStore.stateComputes` or `cliffPlanCache`, equal to the plan a fresh world keeps.
- `tests/unit/shared/goal-answers.test.js` (both projects, 101 checks counted in the US; dashboard guidance PR 3) — the goal answers (`src/shared/core/analysis/goal-answers.js`) and every sentence of `src/shared/core/format/answer-text.js`: the retirement-age answer on the draw household (US only: already retired, so the range is empty) and its boundaries against `projectionWord` on the default and Short households, its edges (single person, a partner already retired: only the other is shifted and named, the age-70 cap; everyone retired and working past 70: an empty range and its sentence), `roomChangeSteps` (US only), the house and survivor variants, the legacy value and phrase through the `legacyValue` seam, and the retire, spend (tiers, cap, unfixable, guardrails), house, survivor, legacy and move sentences on literal inputs.
- `tests/unit/us/conversion-answer.test.js` (US; 36 checks) — `src/us/core/analysis/conversion-answer.js`: conversions on against off with each run's own plan (gain, bracket, ages, ACA holds, sized), `stripAcaIntents`, the ACA answer on the early household (it keeps no ACA intent today, so the empty answer is checked; a later engine change that keeps one runs the other branch), and the conversion and ACA sentences.
- `tests/unit/canada/meltdown-answer.test.js` (Canada; 30 checks) — `src/canada/core/analysis/meltdown-answer.js`: six runs (five brackets and none), the best bracket by the card's rule, and the sentences.
- `tests/unit/us/income-changes.test.js` (Vitest, US, in `npm test`; PR 5) — the income changes list: the normalizer, `activeIncomeChange` / `basePayAt` / `unemploymentBenefitAt` (latest start wins, ties, a missing list), the engine's pay, payroll premium, coverage and benefit reads, the earnings-test window (`paidBetween`; couple survivor PR A: a modeled death ends it, as the engine ends work) and the IRMAA appeal's last-working-year pay, hand-computed. `tests/unit/canada/income-changes-absent.test.js` (Canada) checks Canada keeps no such key. `test_dynamic_lists.js` (Playwright) covers the Income changes rows: the title, defaults, the Unemployed box hiding the pay box, the exact benefit against the same row at $0 pay, the after-retirement note, the single-person owner select, and the 390x844 overflow check with two rows open.
- `tests/unit/shared/field-impact.test.js` (both projects; the seven hand-computed edge cases are US only: the setup's edge slope on a plan with room, one that runs out and an unfixable one, a balance, spending, a life expectancy and a zero balance through `fieldImpact`; `nudgedInputs` (exact money nudge, null when clamped, linked age keys, shares and rates) and `shownImpact` tables; on the default household the edge method keeps the exact order of fields and stays within a factor of two of the exact room change where that is $1,000 or more).
- Plan start month (Months PR 1, US V223 / Canada V105; [engine.md](engine.md), "Plan start month"):
  `tests/unit/shared/plan-start-fields.test.js` (both projects: the set-only keys' stored-value rule, `prunePlanStartKeys` in both
  normalizers, the other country's keys dropped, the Monte Carlo seed unchanged by the keys), `tests/unit/shared/year-share.test.js`
  (`planStartMonthOf`, `planYearShare`, `stubReturn`, `uiWeeksAfterStart`), `tests/unit/shared/stub-label.test.js` (`yearLabel`),
  `tests/unit/us/plan-start-stub.test.js` (the US stub year: flows, the stub return, prorated contributions, the loans' month
  counting and `fullYear0`, unemployment weeks, the RMD and the FI number whole, the `share` key only on a stub row), `tests/unit/us/pre-start-income.test.js` (the
  income before the start on the return and not in the cash, `preStartTaxPaid` by kind and withheld box, Social Security only when
  collected before the start, side-income streams, payroll on both sides, single-person, survivor and marry-later plans, the
  reserve sizing and the return's mortgage interest whole-year, a year-0 home purchase's mortgage from the start month), `tests/unit/canada/plan-start.test.js` (the Canada stub year and
  income before the start: flows, CPP / OAS collected before, the benefits' cash share), `tests/unit/{us,canada}/plan-start-records.test.js`
  (the stub year records no guardrail baseline; `firstWithdrawal` is year 1's), `tests/unit/{us,canada}/plan-start-display.test.js`
  (a stub row's Sankey columns and cash-flow parts balance to the row) and the Playwright script `test_plan_start_month.js` (both
  planners: "Not set" and January store nothing, the before-start group and withheld boxes show only with a month, an absent box shows
  its default, November gives `share` 2/12 and the tooltip's `(Nov–Dec)`, the before-start amount changes the tax and not the wages,
  export and import keep the keys, no sideways scroll at 390 x 844). `tests/field_registry.js` checks that the keys are outside
  `FIELDS` and listed after the fields in the MCP schema.
- Row months (Months PR 2, US V224 / Canada V106; [lists.md](lists.md), "Row months"): `tests/unit/shared/row-months.test.js` (the
  `year-share.js` helpers and the normalizer keys), `tests/unit/shared/deposit-timing.test.js` (`windowDepositFraction`),
  `tests/unit/us/income-change-months.test.js` and `income-change-month-keys.test.js` (`basePayAt` / `basePayWhole` / `basePayMonths`, the
  month-aware pick, unemployment weeks and the spill), `tests/unit/us/row-months-engine.test.js` (the engine, with and without a stub
  year), `tests/unit/us/row-months-timing.test.js` (the deposit fractions), `tests/unit/{us,canada}/row-months-sankey.test.js` (the
  Sankey balances to the row), `tests/unit/canada/row-months.test.js` (the Canada engine) and the Playwright script `test_row_months.js`
  (both planners: the blank start and end selects store no key, a month writes the number and changes the start year's row, blank again
  deletes it, the end select's December is blank, the US income change's warning note, no sideways scroll at 390 x 844).
- Loan start months and the purchase month (Months PR 3, US V225 / Canada V107; [lists.md](lists.md), "Loan schedules";
  [engine.md](engine.md), "Loan start months and the purchase month"): `tests/unit/shared/loan-month-keys.test.js` (a loan's
  `startMonth` and the top-level `buyMonth`: `normalizeLists`, `planStartValue` / `prunePlanStartKeys`, the `withoutInertListKeys`
  hash rules), `tests/unit/shared/loan-months.test.js` (the schedules with a start month and a buy month, the last payment
  `lastPayYear` / `lastPayMonth`, `loanPayoffOf`, `loanPayoffFor`, `projectionLastYear`, `mortgageResultAges`, the one schedule
  shape, `monthYear` and the row's payoff line `loanPayoffNote`), `tests/unit/{us,canada}/loan-months-run.test.js` (the purchase
  year's housing split by the buy month and a later loan's start month in the run rows), the revolving note's date in
  `tests/unit/shared/revolving-loan.test.js` and `test_revolving_debt.js`, and the Playwright script `test_loan_months.js` (both
  planners: the loan month select shows only on a fixed-term row with a later start age, July stores 7 and halves a 0% loan's start
  year, the payoff line's month and its move with extra principal, the buy month select stores `buyMonth` and changes the purchase
  year's housing, the mortgage hints, export and import keep both keys, no sideways scroll at 390 x 844).
