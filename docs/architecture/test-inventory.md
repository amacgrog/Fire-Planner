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
  comparison, on fixture trees), `tests/closure_analyzer.js` (the analyzer), `tests/assemble_html.js` (`assembleHtml`), `tests/build_info.js` (the "Last updated" date, and that the register refuses a bad row, heading or to-do number),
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
  no Partner B columns for a single person (both), the US per-account traditional columns adding up to the household column, the Canada
  RRSP/TFSA labels; the report's two tables, the cash-flow table balancing within $1 a row on its cells' unrounded values,
  lifetime taxes and today's balances; no sideways scroll at 390 px).
- Guidance goals (dashboard guidance PR 2, task 1): `tests/unit/shared/guidance-goals.test.js` (both projects: the `guidanceGoals` default and guard, the seed and fingerprint leaving it out, the goal tables naming real fields, the scope rules (single drops the survivor goal and partner B, gated fields wait for their feature), `criticalRows`, a goal making its fields countable estimates).
- Bond reserve default (Step 0b): `tests/unit/shared/bond-default.test.js` (both projects: `defaults.bondYears` is 4 (US, Step 6) and 5 (Canada), a state with no `bondYears` reads that default, a US save with no `bondYears` loads at the pre-Step-6 2, and `getBondYears` falls back to 5 for a non-number in both).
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
  block `capPick`); and the counts are the table's (15 sites, 5 literals, 7 replay blocks, 1 declaration, 2 updates); `tests/replay_check.js [--root DIR] [--sets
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
  `tests/helpers/plan-households.js` (its property households pin withdrawal timing `'end'`; `households()` runs PLAN_G58 and PLAN_G62 at the default `'mid'`; since bond reserve Step 6 it also pins `bondGlideYears`, `bondDrawdownPct` and `bondCapPct` at their pre-Step-6 values (`tests/helpers/pre-step6-bond.js`) but NOT `bondYears`: the Step 0b suites set their own `bondYears` (5) through `setState`, so a consumer that sets none pins `bondYears` 2 itself, or runs a hybrid of the old glide / trigger / cap and the new 4-year length). `__test_analysisBundle` (the guidance list's field impacts (`impacts`), the verdict and the moves (`verdict`, `moves`), the CAGR
  sweep, the unusual-assumption impacts, `us.planEndValue` (the after-tax end value on one historical path), the flat-bracket card, in both display modes; it throws if the state changed)
  and `__test_replaceState` (replace the state as load / undo / reset do, without `render()`) are installed by
  `src/shared/ui/install-test-hooks.js`; each country installer registers its part with `assignCountryAnalysis`.
- `tests/npm_test.js [--jobs N] [--group name[,name]] [--shard i/n] [--list]` — `npm test` itself (2026-12-04; it replaced the `&&` chain in `package.json`, same 88
  steps in the same order): the build, then five groups one after another, and a failed group stops the run once all of its steps
  have finished: `build`, `guards` (the generator checks, the module-map check and the structural guards, `assemble_html` through
  `ci_shards`), `vitest` (alone: it keeps every core busy), `checks` (`golden` through `help_page`) and `snapshot_ui` (alone: 8 pages
  of its own and wall-clock waits). A pool group runs N steps at a time (default half the logical CPUs, at most 4; `--jobs 1` is the
  old one-at-a-time order) and prints each step's whole output when it ends, then the slowest five. While a pool runs more than one
  step it sets `FIRE_TEST_WORKERS=2` for the page-pool guards. A new check is added to its group's list in `tests/npm_test.js`, not
  to `package.json`. `tests/helpers/page-pool.js` — `runChunked({ items, chunk, workers, open, run })` runs a guard's households
  on several browser processes at once (one Chromium per worker, so the pages cannot share a renderer), a chunk per `page.evaluate`,
  and returns the results in item order; `workerCount()` reads `--workers N`, else `FIRE_TEST_WORKERS`, else half the logical CPUs,
  at most 4. Used by `bracket_search.js` and `conversion_sizing.js`.
- CI's parallel jobs (2026-12-27; one serial job took 25-44 minutes): `.github/workflows/test.yml` builds once (with the guards), then
  runs the other groups and the root UI scripts in nine jobs against that build. `--group` / `--shard i/n` (`tests/npm_test.js`) and
  `--shard i/n` (`tests/ui_scripts.js`) pick a job's part through `tests/helpers/shard.js`, which balances by the seconds in each
  runner's `SECS` table: a new step or script needs no entry, and a stale figure costs balance, never coverage. Vitest uses its own
  `--shard`. `tests/ci_shards.js` (a guard) checks that the workflow's `run:` lines cover every group and shard and that the
  shards are a partition; a new group in `GROUPS` needs a job in the workflow.
- `tests/golden.js` — hand-verified year-by-year drawdown/compounding math
  checks, run via `npm test` along with the other `tests/*.js` files listed in
  `tests/npm_test.js` (all wired into CI). `tests/unit/us/tax-brackets.test.js` and
  `tests/unit/canada/tax-brackets.test.js` (Vitest, in `npm test`) cover every tax
  schedule (federal, each state/province, NIIT, OAS clawback) against hand-computed
  literals and per-bracket reference sums; run them whenever a bracket or tax function changes.
- `tests/unit/canada/cpp-estimate.test.js` (Vitest, in `npm test`) — the rough CPP estimate: the published maximums and Retraite Québec's table to 2065, the months left out, what an early start gains by hand, when it is offered, its effect on the projection and the start-age card, and that a saved plan's rows, random paths and applied draw plan stay as they were.
- `tests/unit/canada/split-after-draws.test.js` (Vitest, in `npm test`) — V208: the pension split with the year's draws: the legal half, the put-back before a redraw (to the last bit), attributed spousal draws, and nothing moved where there is nothing to split.
- `tests/unit/canada/split-memo.test.js` (Vitest, in `npm test`) — the pension split's memo: a solve after one that differs in a single value of the key gives the double a new solve gives, and `incomeTaxCA` reads nothing from the profile or the context that the key lacks.
- `tests/unit/canada/split-one-price.test.js` (Vitest, in `npm test`) — V211: the split against the best of 400 transfers priced with `incomeTaxCA` on hand-written profiles (`tests/unit/helpers/canada-split.js`), in every province, before and with the draws; ties, swapped partners, and the profile left as found.
- `tests/unit/canada/year-tables.test.js` (Vitest, in `npm test`) — the Canadian 2027 figures: the pick, the shapes of the change blocks, federal tax, all ten provinces at 100,000, payroll, limits, CCB, CGEB, Quebec family allowance, by hand.
- `tests/unit/shared/basis-after-fall.test.js` (Vitest, in `npm test`, both projects) — the brokerage cost basis after a market fall, by hand: growth, a sale at a loss, moves and deposits, the withdrawal timing up and down, a charged timing loss, and a whole plan that halves and doubles without a taxed gain.
- `tests/unit/us/state-2027.test.js` (Vitest, in `npm test`) — the state rows that change in 2027 (MN, MO, NC, KY, CO, RI, ME), by hand, North Carolina's cuts of 2030 and 2033, and a 2026 plan reading the 2027 dollars in its second year.
- `tests/unit/us/year-tables.test.js` (Vitest, in `npm test`) — the 2027 figures: which set a first year reads, the sets' shapes, the brackets against the cumulative tax column of Rev. Proc. 2026-35, deductions, gains, QBI, child credits, payroll, the premium credit, IRMAA and the contribution limits (hand-computed).
- `tests/unit/shared/year-text.test.js` (Vitest, in `npm test`) — the `[[token]]` text and the chart caption's year.
- `tests/unit/us/aca-ptc-benchmark.test.js` (Vitest, in `npm test`) — the 2026 premium tax credit (`acaExpectedPct`, `acaNetCost`) against Rev. Proc. 2025-25's table at nine MAGI levels and the band edges (hand-computed), and two rows of Form 8962's method (line 5 truncated, line 7 to four decimals, 8a to the dollar) with FP's difference from them (cliff plan validation, 2026-12-20).
- `tests/unit/us/cliff-plan-validation.test.js` (Vitest, in `npm test`) — the cliff plan with the start search off against no conversions and the 10-24% bracket fills on two ACA households (NY, MA), by the plan's own ranking (depletion, home draw, then M1 within max($1, 0.1%)), and a regression pin of the plan run's early-withdrawal penalty at 0 (cliff plan validation, 2026-12-20).
- `tests/cliff_plan_validation.mjs` (plain Node through `tests/helpers/engine-node.mjs`, not in `npm test`, about 20 s) — the cliff plan validation's measuring script: four households against no conversions, FP's bracket fills and a naive fill (a patched copy of `src/` without the ACA and IRMAA conversion ceilings), with the after-tax end value, a flat-rate discount and lifetime cost; one stay-under year's rows; the plan's shape under ten input nudges; the penalties; FP against Form 8962 across MAGI. Exits 1 if the plan with the start search off loses the ranking to a fixed fill. Report: `docs/validation/2026-12-20-cliff-plan-validation.md`.
- Checks against outside software and sources, and what is still unchecked: the register `docs/validation/README.md` (none of them runs in `npm test`).
- `tests/unit/us/aca-enhanced.test.js` (Vitest, in `npm test`) — the ACA applicable percentage: the enhanced banded table (IRC 36B(b)(3)(A)(iii)) and the regular one, and `acaNetCost` at 200%, 300%, 305% and 500% of FPL (hand-computed).
- `tests/unit/us/medicaid-work-rule.test.js` (Vitest, in `npm test`, 32 checks) — the income that meets Medicaid's work requirement from 2027 ($6,960 a year, not indexed): the cost and its kind on both sides, the exemptions, the cliff plan's fill to it the conversions that bring it, and the plan's sentence naming every year on Medicaid.
- `tests/unit/us/aca-reconcile.test.js` (Vitest, in `npm test`) — the return's price: `acaCoverageKind` for each branch, `acaNetCost` with `recon` 1/2/3 (Medicaid stays 0 over the line), and `healthcareCost` capturing `ACA_KIND` (hand-computed); a drift sweep (counted) checks that the in-year price matches `acaCoverageKind` over a MAGI grid crossing the Medicaid line, 100%, 133%, 150% and 400%, in an expansion and a non-expansion state, with the Medicaid box and the enhanced credit on and off, and the 2027 work requirement and its child exemption.
- `tests/unit/us/se-settlement.test.js` (Vitest, in `npm test`) — the 162(l) settlement of a held phase: the identity and the next year's `seSettlementIn`, the settled MAGI against the `ctx.test.seNoSettle` run, the return's price (`acaNetCost` with the paid kind), the legal bound, `settleChoice` (pure), the 400% jump claiming `lo`, the reconciliation price under the Medicaid line and under 133%, an uncredited year claiming the credit, a forced unheld year with no deduction, two returns, the year-0 IRMAA stand-in (step 1 at the premium paid, not the top tier), IRMAA two years on and the appeal at the settled MAGI, the forced pass under a carry in both directions (and an inherited-path re-record net of the refund under a tipping balance due), historical / Monte Carlo determinism, and the Task 5 probe households (5.02 chosen on an exact tie with the year-0 stand-in at the chosen return's MAGI, a forced held year's kind from its realized pricing, an itemizer's settled medical expense, the kinds reset before the capture) (hand-computed or two runs in one process; the cases not constructible are listed in its header).
- `tests/unit/us/se-carry.test.js` (Vitest, in `npm test`) — the 162(l) carry through the test switch `ctx.test.seCarryAt`: a zero carry changes nothing, a refund lowers next year's draw, a refund that tips a draw year into a surplus and a balance due that tips a surplus year into a draw keep the year's guardrail record and `firstWithdrawal` (read from `flowOwn`), and the last year's carry goes to the estate's cash (two runs compared in one world).
- `tests/unit/us/row-cost.test.js` (Vitest, in `npm test`) — `rowCost` / `rowTax` (hand values: the paid figures, or a settled row's return) and the registry's `lifetimeCost` scoring a settled run on its return (the FP 82,000 household).
- `tests/unit/us/se-settlement-plan.test.js` (Vitest, in `npm test`) — the cliff plan judges a held phase on its settled return: the natural record's `realized` and `cliffCost` (the return's premium, IRMAA at the settled MAGI), a kept trial's `cliffCost` at the moved return premium, the natural score as the unsettled score plus `seSettlement` (`ctx.test.seNoSettle`), a stay-under the return breaks is not `ok` and not chosen, `lambdaNeed` unchanged by a carry (`ctx.test.seCarryAt`), and `computeCliffPlan`'s candidate cost from the settled rows (every run through `runPlanMode` with an explicit plan mode; the cases not constructible are listed in its header).
- `tests/unit/us/bracket-search.test.js` (Vitest, in `npm test`, 181 checks) — the cliff plan's bracket search (Batch 5 step 3a, spec A2-A3, the search switched on per test): `bracketCandidateBetter`'s every branch (depletion, the first home draw, the 0.1% threshold edge and the $1 floor; a richer plan drawing on the house sooner never wins), the search's order and report (the CA gap case at 100: brackets 22, 10, 12, 24, 32, 35; the kept bracket owns `candidates` / `kept`; it keeps a higher bracket), skipped for conversions off, no window age, `bracketSearchOff`, the guard off and `search: false`, and the scan grid's first 24 converting households never deplete or first draw on the house earlier than the user's bracket. And the user bracket's sized plan (Bond reserve follow-ups PR B: an RI held couple keeps the user's bracket, the swap's plan and candidate equal search off's, the build household runs no user pass, `rankEvenly` runs none, the `report.sized` key list, `userBracketStands` on hand-written measures). And the conversion bracket in the engine (spec A4): a plan carrying `bracket` 24 made for the 22% setting runs as the 24% setting row for row (the CA gap case, and a `marryLater` couple across the marriage), a plan whose `bracketFrom` is not the setting is ignored, the override map wins over the plan's bracket, `apply` reproduces `choose` with the bracket held (the CA and NY gap cases), and `sim.homeDrawAge` (an owner with only home equity draws on it in year 0 and depletes later; a renter and a funded owner `null`; not enumerable). Every run through `runPlanMode` with an explicit plan mode (the engine and plan tests). (The two checks of the old optimizers against the searched plan, Task 5, went with them in Batch 5 step 5.) And `computeCliffPlan`'s step 4a options: `rankEvenly` with `tieBracket` 22 keeps the same bracket and the same per-bracket entries at the settings 12 and 22 (CA, TX and a named grid household where the strict-win default differs), `objective: 'lifetimeCost'` scores every entry `-cost` and keeps the cheapest at equal ages, a zero cost scores `+0`, `offMemo` (six keys, reused, equal with and without a memo, also under a `mult`), and `bracketEvenBest`'s tie rules on synthetic entries.
- Batch 5 step 4a suites (Vitest, in `npm test`; spec `docs/superpowers/specs/2026-10-25-b5-stored-plan-design.md`): `tests/unit/us/plan-shape.test.js` (30 checks: `makePlan`'s key order, defaults, unknown-field throw and frozen lists; `PLAN_LEVERS` (4d; `ORDER_LEVERS` in 4c) and `orderPhasesOf` (4c); the plans `computeCliffPlan` returns carry `PLAN_KEYS`; every intent `choose` records over every bracket on the gap households and 48 scan households is in the id lists); `tests/unit/us/plan-mult.test.js` (20 checks: `phaseOf` at `rmdStartAge` 73 and 75, the multiplier in the `choose` trace's `lambda`, `[1, 1, 1]` byte-identical to no `mult`, a non-unit `mult` reaching the plan); `tests/unit/us/guard-normalize.test.js` (the stored plan's guard: a valid plan kept as the same object and JSON, the default `null`, a 4a / 4b plan (levers, orders, orderPhases null) and a two-phase `orderPhases` kept (4c), 33 malformed kinds each dropping the whole plan, the `rothConvBracket` fallback and its numeric strings, the inlined objective ids equal the registry's); `tests/unit/us/stored-plan.test.js` (130 checks: `storedPlanVerdict`'s table; the automatic plan stored as is is used on a tie and the rest of the report is unchanged; no stored plan, no `stored` key; the `score`, `depletes`, `home` and `lifetimeCost` verdicts; a changed bracket setting; `stored.converts` (no bracket clause with the ladder off or its ages before the plan); another tax year (repriced, the verdict the measures imply); the guard off; the summary of an applied plan); `tests/unit/shared/success-with.test.js` (both projects: `monteCarloSeed` leaves out `storedPlan`; `runHistoricalCyclesWith` / `monteCarloSummaryWith` equal the fresh functions on US and Canada households, the wrappers return the With entry, another plan has its own entry, the key leaves out `storedPlan`); `tests/unit/us/plan-search.test.js` (274 checks: with per-year conversion sizing on (Batch 5 step 5b piece 3, revision 2 Task R2), NY at 75 on endValue: the trials' unsized measures equal the switch-off search's, the sized base wins carrying `conv`, passes `isValidStoredPlan` and is the plan used once stored, and on lifetimeCost the search's winner, a sized trial (Batch 5 step 5, Task 4), carries `conv`; the sized trials (Task 4): SIZED66 (two single returns, 66) wins with a sized trial carrying `conv`, reproduced through `apply`, the sized trials being the first `SIZED_TRIALS` distinct plans of the rank's order, each no earlier than its unsized self, the winner their best; sizing off or conversions off sizes nothing and equals `sizedTrials: 0`; `k = 0` (the option or `testHooks.sizedTrials`) is the unsized search, its winner recomputed from the trials; `optimizePlan` on the gap households at 100 and 75 never earlier than base, at least base's score, its winner reproduced through `apply`, deterministic; the depleting household; a stored search winner (SINGLE52, `lifetimeCost`) used with `'better'` and kept by a second search; a win by later depletion (MFJ58); a stored plan the guard does not use that wins on another objective (MFJ62: `winner` 'current', the gain against base, used once re-stored); 4c's `levers`: `{ order: false }` is the 4b search on SINGLE52, the default keeps the properties there and on H1 with the toggle on).
- History search suites (Optimizer plan quality Part 3, US V235; Vitest, in `npm test`; spec `docs/superpowers/specs/2026-12-08-history-ranking-design.md`): `tests/unit/us/history-rank.test.js` (94 checks, 60 before bond reserve Step 1; `historyDecidingKey`, which `historyBetter` is built on, has its own case: the outcome summary of a set of start years, `statsOf`, `historyBetter` and `historyFloorOk` with both rankings, the material and fine tolerances at their boundaries (D10), `failedYears` in both rankings (its key position, the max(1, 3%) material margin and the any-difference fine rule), the floor against candidate 0 (D11), negative end values (D26)); `tests/unit/us/history-search.test.js` (91 checks, 85 before bond reserve Step 4, 71 before Step 2 and 69 before Step 1: a held plan's glide searched alone, picking glide 5 on "4.5% renter retires now single" held at its 5 years (Step 4, H7); `bondPairsFor`'s order (the 0-year pair carrying the inputs' own glide, the incumbent's pair left out) and the pair path on the draw household "4.5% renter retires now single" reaching (2, 5) past (0, 0) (Step 2); the early statuses and `searched`, candidate 0 and 1, the coordinate passes and which fields are searched (D19, D22; the bond settings are on by default since bond reserve Step 6 PR 2, V243, and the cases that must not search them pass `bonds: false` explicitly; Step 6 PR 2 added the owned-bonds floor `bondFloorOf`, the near phase's `shapes` / `near` / `next` / `nearRef` (kinds `'winner'` and `'auto'`), O6, the budget-hit skip and the early statuses' empty near list), the budget and the re-rank that always finishes (D12), the winner kinds, the `step` / `plan-next` yields and the `done` / `estimate` counts (D7)); `tests/unit/us/plan-fingerprint.test.js` (the legacy fingerprint keeps its stored values; `historyPlanFingerprint` sorts keys at every depth, reads the inputs raw, and includes `marketScenario` and `ssLateStartEnabled`); additions to `stored-plan.test.js` (183 checks, 133 before: a history plan's `madeFor`, `historyPlanVerdict`, the stale block, a variant dropping the plan), `plan-search.test.js` (`optimizePlanSteps` drained equals `optimizePlan`; trials carry `plan` and `report`), `plan-shape.test.js` and `shared/monte-carlo.test.js` (`fnv1a32` from its new module). `test_plan_optimizer_history.js` (root, `npm run test:ui`, about 30 s) drives the card: the three goal radios, progress and Stop, an edit during the search, Apply with settings as one Undo step, a stale plan after an edit and its return after reverting, a reload, a market scenario, the D25 refusal, the end-value Search with a history plan applied, the claiming card's line (D17) and a 390 px width, and a cleared applied plan marking the result stale (during a search and after it).
- `tests/unit/us/order-draw.test.js` (Vitest, in `npm test`, 65 checks; Batch 5 step 4c) — the draw step's order intent: `drawMixedStockAccounts` with `wd.taxAwareOrder === 'traditional'` draws penalty-free traditional before taxable (hand formulas for the draw solver's answers: at zero tax a sale is exactly the need), the explicit mix wins and leaves `wd.orderable` false, smoothing still runs with the toggle on (A1), and the bucket path's stock step.
- `tests/unit/us/plan-met.test.js` (Vitest, in `npm test`, 34 checks; Batch 5 step 4d, R1 (a)) — the per-return met guard: in a two-return year a stay-under or fill on Partner A's or B's line is met only when the household MAGI is on its side of the plan's line and the intent's own return MAGI is on its side of the return's own line (`plan.own`; plans carry own - 1 or own + 1).
- `tests/unit/us/penalized-drain.test.js` (Vitest, in `npm test`, 18 checks) — `takePenalized` drains the penalized source it picks: two early Roth IRAs holding both buckets, and a penalized IRA beside a SEPP 401(k), each emptied in one pass per candidate (room `min(bucket, share x pool)`, `groupRoom`), not halved over the 40 passes; a candidate that covers the need stops there.
- `tests/unit/us/free-room.test.js` (Vitest, in `npm test`, 43 checks) — the penalty-free draws drain the free money they may use (room `min(bucket, share x pool)`, `groupRoom`): `takeTraditional` and `fillTraditional` beside a SEPP account, the split draw and its fill across both partners, `takeRoth` beside a penalized Roth IRA, each a stock call then a bond call with nothing stranded; an early Roth IRA's basis is free room in either bucket, and an early Roth IRA whose basis is less than its dollars has its whole basis as room in the stock bucket; the Roth rooms' sum never draws more than the bucket while the draw stays pro rata to the rooms.
- `tests/unit/us/split-draw.test.js` (Vitest, in `npm test`, 49 checks; Batch 5 step 4d) — the split draw: with `wd.splitFirst` set, `takeTraditional` and `fillTraditional` draw one partner's penalty-free accounts first (`wd.onlyPartner`), then the other's, and `profile.ownerShareA` is the realized share (A first, B first, A running out, a fill, a MAGI cap across both partners); `splitFirst` -1 is the pro-rata solver to the bit; `solveSplitForNet`'s probe share equals the pro-rata solvers priced at share 1 (A) and 0 (B).
- `tests/unit/us/two-return-split.test.js` (Vitest, in `npm test`, 180 checks (158 before bond reserve Step 4 Task 4a's switch-off replay and symmetry); Batch 5 step 4d) — the split stage of the phased year on `tests/helpers/plan-households.js`'s `SPLIT_H1`, `SPLIT_ML` and `SPLIT_CONV` and three scan-grid two-return rows, the lever passed explicitly (`levers: { order: true, split: true }`): `SPLIT_H1`'s A-first at 60 (`magiB` the pension alone, `magiA` the whole draw, the trace's `shareA` 1, no lines); under ACA both phases ran with their own lines (A's non-empty, B's empty) and `apply` replays whatever is kept; survivor symmetry with identical partners filing single and the lever on (A-dies equals B-dies, no split kept); an order rejected then a split kept at the same age (C2); no split in a conversion year, after a marry-later wedding, or filing jointly; the lever off is the lever-free `choose` row for row; `apply` of `choose`'s intents, orders and splits reproduces `choose` (including a kept stay-under on A's own ACA line in a split year); a partner under 59.5 without Rule of 55 is never split and the years are the lever-free run's; `apply` skips a split the year cannot carry (`splitSkipped`) with the rows of the plan without it; the counters (`splitYears = splitApplied + splitSkipped`); `apply`'s B-first; the estate's end-tax profile at the start-of-year share in a last-year split; and the per-return met guard at the trial and `apply` call sites (at 65, with A drawing first, a stay-under on A's IRMAA line that meets the household line but not A's return: trial not ok, `apply` falls back).
- `tests/unit/us/split-order-floor.test.js` (Vitest, in `npm test`, 46 checks, 48 with the sweep; Batch 5 step 4d, Task 8) — the order-only floor of the both-levers plan: on two scan-grid two-return households where the order lever alone keeps more (Task 7's worst, smooth 52 SEPP converting, and smooth 62) the toggle-on plan and report are the order-only planning's (`levers` the caller's, `leverTrack` 'order'); on default 58 Rule of 55 the joint plan stands (`leverTrack` 'joint', splits kept; since S3 on smooth two returns 58 / 750k+750k / 300k / 130k / SEPP, better by a later depletion, where it was better by more than 80,000 on another household); with no split recorded at any bracket (conversions off and on), one return (MFJ), toggle off and either single lever, no second track runs (`planStats.orderTracks`) and the plan is the order-only one; the order-only track reads the caller's `offMemo` (a sentinel entry reaches the winning report); a tie goes to the order-only track; stage 2 never re-runs a splits-only top as its own no-orders try (a joint win on smooth 58 Rule of 55). With `FIRE_SPLIT_FLOOR_SWEEP=1`, the sweep over the grid's 192 two-return households x 2 modes: the order-only plan never beats the toggle-on plan (0 of 384; about 51-54 s alone).
- Batch 5 step 5b piece 3, Task 3 and revision 2 Task R2 (Vitest, in `npm test`): `tests/unit/us/conversion-plan.test.js` (222 checks since the ACA settlement, which also removed the TX@100 known exception below; 225 at S3, 230 at S2; S3 Task 8e restated the gap-households checks for the all-none candidate (`SIZED_KEYS` gains `allNoneTried` / `allNoneAges`, the kept conv counts `accepted + allNoneAges.length`, the block removed whole fails `greedyAccepts`, each walk age removed alone; the TX@100 known exception is 70 since S3, NY@100 keeps 4 walk `'none'` ages) and the run-budget case, and added `leverPassStands` by hand (9 checks); the whole-run sizing pass in `computeCliffPlan` with sizing on, runs in one process against sizing off: `greedyAccepts` by hand; on the gap households and the two-return couple at 75 and 100, `report.sized`'s shape and counts (`tried` less `noneTried` is the shortlist up to 24 (S2), `accepted` the ages accepted, `convIntents` the kept conv's targets by kind, zero when not kept), never an earlier depletion or first home draw, a kept pass wins by `bracketCandidateBetter` and is reproduced through `apply`, each kept age removed alone would not be accepted back, and at least one keeps (NY at 75; 5 of 8 do since the surplus-year refill and B0.11.10); a kept pass on NY at 75 (the candidate appended, `keptIndex` and the kept bracket's `brackets` entry, the plan the unsized one plus `conv`, the summary's clause); the run budget at the seam (`ctx.test.convRunBudget` 1: one run, `budgetHit`; null is the full budget); the CA couple not kept at both lengths (the plan and report the unsized ones apart from `report.sized`); the light refresh (`search: false`) never runs it (no `report.sized`, the same engine counters as the unsized call); a partly scheduled window sizes, a fully scheduled one does not; a stored plan carrying `conv` passes the guard and survives `normalizeState` (TX at 75: the automatic plan's own targets tie and are used; every window age `'none'` loses on the score and the automatic plan runs); the summary's conversion clause on hand-built plans, merged with the bracket clause into one "Conversions:" clause, R5 I-3).
- S2 Task 6 (Vitest, in `npm test`): `tests/unit/us/conversion-none.test.js` (11 cases: PR 1 of the history ranking spec adds four, the full no-conversion candidate on the grid's MFJ 58 / 500k / 300k / 60k (the automatic plan ends no lower than its conversions-off planning and holds its stay-unders), a stored plan not reaching the nested planning, `samePlanShape`, and the toggle on never ending below toggle off on MFJ 52 / 1500k / 2M / 60k (the conversions-off lever planning's orders kept); S3 item 3 adds two, the no-conversion candidate kept on the scan grid's single 62 / 500k / 2M / 130k (the none family, 'none' at every window age, every window row converting 0, the same run at every flat bracket, the summary's one sentence) and not kept on the snapshot household; S3 Task 8e adds two, the all-none candidate turning a depleting household's over-the-line block off at once and only ever replacing the walk's plan by a better one, accepted and refused; 'a full budget tries no none age' restated: every `'none'` in the plan is the candidate's; Batch 5 follow-ups spec 4.2) — "convert nothing" in the whole-run sizing pass, on the snapshot's `std G two returns 62 aca smooth`: `cliffConvNone` is the proposal run's trace ages whose winner is `'none'` (ascending, non-enumerable, absent on a `conv: null` choose and on apply); the kept plan's `'none'` ages convert 0 through `apply` (and convert without them), `report.sized.convIntents.none` above 0; with `ctx.test.convRunBudget` equal to the shortlist's length no `'none'` age is tried (`noneTried` 0, `budgetHit`, no kept `'none'`) and `noneProposed` is the proposal run's `cliffConvNone` length.
- Conversion refinement sweep, Tasks 1 to 4 (Vitest, in `npm test`): `tests/unit/us/conversion-refine.test.js` (277 checks; plan `docs/superpowers/plans/2026-12-16-conversion-refine-sweep.md`) — `refineTargets`' try order for each kind of current entry (a table), and over it only the plan's own line targets, never the current entry, `null` exactly when the age holds one, no duplicates; on the first scan-grid household with the mix off (Quick) and `refine: true`, the sweep runs and keeps nothing, the plan that of `refine: false`; on household R45 (household R, `tests/unit/helpers/refine-household.json`, made up, with conversions from 45) with the mix on (the levers) it keeps a plan (`via: 'on'`) with a different `conv`, never worse by the `via` rule (against `refine: false`, or with `'off'` the levers-off planning with `refine: true`), and the plan's own `apply` run reproduces the kept candidate; a budget of 3 runs one sweep of 3 and hits it; the identity rule (one sweep, the levers-off planning's runs, when both toggle ends are one object: the first scan-grid household, and R under a crash at 50, kept, `via: 'on'`; R itself runs two); with the levers, R and household H are no earlier than toggle off on either age with `refine` true and false; H through the toggle check's fallback (`startCheck: 'revert'`) reaches it, `refine` follows `starts` and `kept` matches a changed `conv`; R under a crash at 50 reproduces the kept candidate through `runSourceFor`; the 6 scan-grid households and H with the mix off, Quick, are never worse than `refine: false`; the `ctx.test.refineCheck` seam on R45 with the mix on gives `via: 'unrefined'` (not kept, the plan of `refine: false`) with `'unrefined'` and, since toggle off's sweep keeps nothing there, with `'off'` too; household W (R's fields with the 401(k) A at $300,000, spending $40,000 and conversions from 45; found by `tests/conversion_refine.js`) reaches `via: 'off'` without the seam: `report.sized` is the levers-off planning's (but for the keys toggle on's planning sets), `noConvKept` false, the plan's `conv` the levers-off refined plan's, the `brackets` entry at the kept bracket and the plan's own `apply` run reproduce the kept candidate; `refine: false` gives the default `report.sized.refine` and the plan of the option left out; the default (the option left out) runs the sweep with a Thorough start search (R made Thorough: the planning of `refine: true`) and not with Quick (runs 0, `via: 'none'`); with the start search off no sweep runs; `report.sized`'s keys are the same with `refine` true, false and the search off (ending `starts`, `refine`); on every planning, a kept sweep never leaves `noConvKept` set and the summary never reads "Conversions: none" for a converting plan; household Q (R's fields with the 401(k) A at $700,000, spending $70,000, MA, conversions from 45, Thorough) keeps no line target whose year falls back to the bracket fill (the rows' `convChoice`); the start sentence after a kept sweep (constructed plans, and W made Thorough); W through the toggle check's fallback followed by a kept sweep (`via: 'on'`, `noConvKept` false, reproduced); W on `lifetimeCost` never worse than `refine: false` by that objective's order and reproduced.
- No fallen line targets (Vitest, in `npm test`): `tests/unit/us/conversion-line-fell.test.js` (plan `docs/superpowers/plans/2026-12-17-no-fallen-line-targets.md`) — on household N (R's fields with NY, the 401(k) A at $700,000, spending $70,000, conversions from 45; made up), with the start search off (mix off and on) and Quick, `refine: false`: the plan still sizes to a line, no line entry of its `conv` falls back in the plan's own `apply` run (the rows' `convChoice`), age 58 (the Medicaid line the sized pass kept before the fix) holds no entry, and that run reproduces the kept candidate's measure.
- Conversion refinement sweep, Task 3 (Playwright, by hand, not in `npm test`): `tests/conversion_refine.js [--sets scan,work,rh] [--budgets 48,64,128] [--scan-budgets 128] [--every N] [--workers N] [--out FILE.json] [--root DIR]` (page pool) — through the US hook `window.__test_planWithRefine(on, budget = null, { levers, refineCheck } = {})` (`src/us/ui/install-test-hooks.js`: a JSON copy of `computeCliffPlan` on the state with `storedPlan` nulled and `refine: on`, `budget` as `ctx.test.refineRunBudget`; the third argument, the script's, passes `levers` and the `refineCheck` seam; no store write), each household planned with the sweep off and on: per household and per set and budget the end value difference (in % and today's dollars), run-out and first home draw, `report.sized.refine`'s runs (median, p90, max), kept, `budgetHit` and `via`, and the planning's wall time; exits 1 when the sweep-on plan is worse by the `via` rule, or (mix-on households) toggle on is not `noWorse` than the levers-off planning with the sweep on (unless the `refine: false` pair fails the same way); lists every household reaching `via` `'off'` or `'unrefined'`, or whose toggle-off sweep kept a plan (the `refineCheck: 'off'` seam tells). The sets: the scan grid's 384 conversions-on, default-order households with Quick; a 64-household working-years grid (household R's fields, 32 combinations, Quick and Thorough); R and H. `--optimize OFFDIR,ONDIR` counts the working-years households whose Optimize (`endValue`) winner changes between two builds; `--callers NAME=DIR,...` times the guidance flush, the scenario comparison, the claiming search and one history search on `bench_planning.js`'s households per build. Results: the plan's "Task 3 results".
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
- `tests/aca_settlement_scan.mjs` (not in `npm test`): the under-the-line try off against on over the scan grid, the validation
  households under 11 input sets, history and Monte Carlo, and the years it does not reach (`--part plain|plans|inputs|paths|reach`).
- `tests/unit/us/aca-settlement.test.js` (Vitest, in `npm test`): the under-the-line try ([magi-iteration.md](magi-iteration.md)): the
  cases it was built for, a try that runs out of passes, the year after a large conversion, the dry mode against the off mode (rows,
  counters, passes) on seven households, the order phase and the historical path, a year that needs no try, and the replay check. The test-only
  switch `ctx.test.acaRetryMode` (null, `'off'`, `'dry'`; `assignAcaRetryMode`, in the browser `window.__test_setAcaRetryMode`) sits beside `acaBrakeOff`; suites whose household was
  picked for an over-the-line year pin `'off'`.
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
  `tests/unit/us/conv-zero-by.test.js` (Vitest, in `npm test`, 9 cases, 35 counted checks (Task 4a of bond reserve Step 4: its replay-check case also with the switch off); the schedule-why plan, revision 2) — the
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
- `tests/unit/us/order-lever.test.js` (Vitest, in `npm test`, 507 checks (492 before bond reserve Step 4 Task 4a's switch-off replay); Batch 5 step 4c) — the order phase of `choose` / `apply` on `tests/helpers/plan-households.js`'s `ORDER_H1` ... `ORDER_H4` and `ORDER_DROP` (Task 2's H1, whose single order the whole-run keep rule drops; the order-year specifics below are its): with the lever off (`levers` null or `{ order: false }`) `choose` is the 4b run row for row with no `orderIntents`; a `choose` with the lever that keeps nothing is `off` row for row; `apply` of `choose`'s intents and orders reproduces it (rows, `depletedAge`, `homeDrawAge`) with an order phase on both traces, including a combined order + cliff year (H2), a two-return year before a marry-later wedding (H3) and a kept order year with no lines (H4); the `drawOrder` label and the larger traditional draw in H1's order year; `apply` skips an order the year cannot carry (an age after taxable is gone, a bucket down year on the 1973 path) with `planStats.orderSkipped` and the rows of the plan without it (A7, A13); an explicit mix year gets no order (A6); every kept order is a strict win with `ok`, and ORDER_DROP's order year re-scored by hand (`afterTaxValue` of `natBal` / `orderBal` less the IRMAA) to the bit. The keep rule (Task 3): on H1 with the toggle on the plan keeps a subset of `choose`'s orders, `orderPhases` is `orderPhasesOf` of them, `levers` a copy of `PLAN_LEVERS` (4d), the `apply` run no earlier than `off`, `keptIndex` and the lever's report fields; toggle off (and `levers: { order: false }`) the 4b plan and report; ORDER_DROP drops its order (a lever candidate lost on depletion); a grid household whose orders span three phases keeps phase 2's alone (stage 2); the summary's order clause; the whole-plan check (`keptBracketOf` / `leverPlanStands` on a synthetic brackets pair: a lifted 22% best that moves the kept bracket to an earlier home draw does not stand); and A2 over the scan sample (`i % 16 === 0`), H1 and the gap households: the kept toggle-on plan is never earlier than the kept toggle-off plan on either age, nor lower by more than $1 at equal ages. And the user bracket's sized plan with the levers (Bond reserve follow-ups PR B): an RI held couple whose user's 22% sized replaces toggle off's plan through the one pass (no `offPass`; the start check's `'revert'` seam leaves the swapped plan), and the TX single 58 (build) where it replaces toggle off's own pass (`offPass`) and toggle on's lever pass falls back to it; both never earlier than toggle off.
- `test_live_withdrawal_mix.js` (Playwright, root, `npm run test:ui`; Batch 5 step 4c, 17 checks with 4d's) — the "Tax-aware withdrawal order" checkbox is now the order lever: on `ORDER_H1` (MFJ 62) the plan keeps orders at 65-67 and the rows carry `drawOrder: 'traditional'`, the light and deferred plans agree on `orders`, the toggle with the cliff plan off changes no row (A9), and the info tip opens. Batch 5 step 4d adds a split check on `SPLIT_H1` (a couple filing single): toggle on, `fireProjectionRows[0].drawSplit === 'A'`, toggle off, no row carries `drawSplit`, and no horizontal scroll at 390x844.
- `tests/unit/us/irmaa-next-tier.test.js` (Vitest, in `npm test`, 4 cases; 2026-11-09) — `apply` of an IRMAA stay-under whose tier is under the year's floor: a single 75-year-old (TX, inflation 0) whose RMD and Social Security are over tier 1 and whose natural draw is over tier 2; a tier-1 plan stays under tier 2 (`planStats.nextTier` 1, `absent` 0, a Roth draw replaces gains), row for row the tier-2 plan's run; a tier-5 plan (above the reach) and an absent `aca400` intent still count `absent` and keep `off`'s rows.
- `tests/unit/us/gains-capped.test.js` (Vitest, in `npm test`, 823 checks (814 since S3, 9 more for bond reserve Step 4 Task 4a's switch-off replay); Batch 5 step 4b) — `takeStockTaxable` is `takeTaxable` to the bit without a cap and holds every stock-account taxable sale to the room under one, counted in `wd.cappableGain` (the ladder gain, the bond reserve and the release not counted; each strategy capped); `underEligible`'s gains-capped term (household lines only, no free-money bound, owner ruling R0 (c); a `c` with no `natGain` reads the old answer); the TX gap household's ages 62-63 kept as `aca400` stay-unders on the kept bracket, met and cheaper than `off`, never earlier than `off`; its year 0 at 22% offering a gains-driven stay-under that meets the line (also with `cash: 0`); `apply` of `choose` row for row on it and two gains-driven scan households; `magiStats.planMissed` 0 over its planning and historical cycles. And `planCandidateBetter`'s home-aware rule (decision 9): pure cases (an earlier depletion or first home draw never kept, a later one on either wins, then the $1 score test, then fewer intents; T5.1's cases without `homeDrawAge` unchanged); a property over 96 scan households (every 16th, both withdrawal modes, `search: false`; since S3 plus the grid's entry 11, the one household that moves, since none of the sample does: 814 checks) and the gap households (at 75 and 100, plus one searched planning each) that the kept candidate is no earlier on either age than `none` and the plan's run no earlier than `off`; the old rule replayed over each report never kept an earlier home draw (0), and the household whose kept family the rule moves (`none` -> `all`, a later home draw at equal depletion and value) is pinned.
- `tests/unit/us/state-spouses-apart.test.js` (Vitest, in `npm test`; US V296) — spouses taxed separately on one state return (DC, DE, AR, MS, MO, KY)
  and Nebraska's cap at the federal tax, through `taxFor` with hand-computed figures, and the row shapes the calculation covers.
- `tests/unit/us/state-delaware-investment.test.js` (Vitest, in `npm test`; 4 cases; US V300) — Delaware's $12,500 exclusion from 60 over interest, dividends
  and gains: under 60 nothing, half to each spouse, no spill to the other spouse, and the state's own worked example (hand-computed).
- `tests/unit/us/state-rules.test.js` (Vitest, in `npm test`; US only, the Canada table is covered by `tests/unit/canada/province-rules.test.js`) — the state-tax table: every jurisdiction present, every field explicit, schema ranges.
  `tests/unit/us/state-mechanisms.test.js` — each mechanism on a synthetic jurisdiction `zz` (hand-computed): recapture, step tables,
  every credit kind, per-person exclusions, columns, indexing, and the `taxFor` per-person plumbing.
  `tests/unit/us/state-primary-sources.test.js` (Vitest, in `npm test`; V1, 2026-11-16) — one case per state rule figure
  corrected against the state's own forms or statute, on the real row at projection year 0 (hand-computed, form line
  cited).
  `tests/unit/us/state-audit-2026.test.js` (Vitest, in `npm test`; V288-V294, 2026-12-25) — hand-computed cases for the state
  findings of the first-user audit: dividends outside the gains breaks, income measures, shared retirement caps, the corrected
  2026 rows, and PA / NJ / MA contributions taxed now and their state basis coming out untaxed.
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
  and the planning gate is spec 5's 150 ms). (`tests/solver_gap.js`, the gap table against a slow `optimizeMultiLever` reference, was deleted in Batch 5 step 5: the yardstick replaces it.) `tests/yardstick.mjs` (since bond reserve Step 6 its "defaults" household, `inputsOf({})` of `engine-node.mjs`, means the pre-Step-6 bond settings (`bondYears` 2, glide, trigger and cap 0): `inputsOf` spreads `PRE_STEP6_BOND` under every patch, so the yardstick, `fill_probe.mjs` and the other scripts' figures stay comparable with their recorded ones; a patch's own bond keys win) `[--lengths L] [--objectives endValue,lifetimeCost] [--cases 0,1,2,3] [--jobs N] [--budget N] [--hold-bonds] [--levers all|conv] [--sizing | --no-sizing] [--json OUT]` — the gap yardstick (Batch 5 step 5a; plain Node through `tests/helpers/engine-node.mjs`, no browser, no build): the automatic plan and Optimize against reference A (a capless per-year coordinate ascent over the conversion amount, through the test-only `ctx.overrides.rothAmountByAge`, the withdrawal mix and smoothing; the automatic plan pinned, Optimize's plan pinned and no plan) and reference C (coordinate ascent over the plan's own per-age intents, orders, splits and bracket), on the three gap households and a two-return couple, on both objectives; `--hold-bonds` (the headline) also holds every reference run to the automatic plan's bond-reserve share (within 0.5 points); `--sizing` / `--no-sizing` (Batch 5 step 5b piece 3, Task 4; `--no-sizing` revision 2) plans, optimizes and runs every reference with the per-year conversion sizing on / off (neither flag: the shipped switch, `testConvSizingOff` of `src/us/core/test-hooks.js`, sizing on since the switch-on commit, V148; Fable I-1; independent of the other two flags); `--levers conv` (Batch 5 step 5b piece 3, Task 0) searches the conversion amount alone and reports, per changed age, A's MAGI and the local marginal cost just below and above its amount (where it sits against the lines and bracket tops; about 40 s); every run also reports, per plan (automatic / Optimize / A / C), the reserve-to-target ratio after the ladder build (spec B0.11.7, 2026-10-28: the columns "Min reserve ratio" and "Years < 95%", `reserve` in the JSON; reported, not gated); measurement only, about 11 minutes on 4 jobs. `tests/fill_probe.mjs [--mode default|smooth|both] [--jobs N] [--from N] [--limit N] [--sizing | --no-sizing] [--json OUT]` (and `--winners IN.json [--pick best|held] [--mc N]`, the risk pass) — the fill probe (Batch 5 step 5a): on the 768-household scan grid, the automatic plan plus one fill intent (to $1 over a line, shipped; to $1 under it, through a patched copy of `src/` the helper makes in a temp folder) per year or phase, at `aca400` before 65 and `irmaa1..5` from 63; wins, gains, profiles, Rule A, the engine's carried / absent / skipped counts, the bond-held wins, and per winner the greedy accumulation and three routes (the order toggle, the explicit traditional mix, a conversion to the same MAGI) and Optimize; the risk pass re-runs the winners for the bond share, every historical start year and seeded Monte Carlo; `--sizing` / `--no-sizing` (Batch 5 step 5b piece 3) makes the automatic plan, and so every trial's base, with sizing on / off (neither: the shipped switch); measurement only, about 25 minutes on 4 jobs (the risk pass about 6). `tests/helpers/engine-node.mjs` — the US engine in plain Node for those two (pinned clock, `normalizeState`, `newRunContext` + `runProjection`, `computeCliffPlan`, `optimizePlan`, the registry's measures; `{ sizing }` turns the cliff plan's conversion sizing on or off, and left out is the shipped switch (`!testHooks.testConvSizingOff`, read through the helper's own loader; Fable I-1), `sizingArg(args)` reads the scripts' `--sizing` / `--no-sizing` and `shippedSizing()` the switch; `{ fillUnder: true }` loads the patched copy, whose three anchored replacements stop the script if `src/` moves; `{ patches }` (bond reserve Step 4, Task 4b) loads a copy with a script's own anchored replacements, and the returned `src(rel)` imports from the loaded tree, so the script's other engine imports share its module graph; `{ retireNowBuild }` sets the Step 4 test switch). `tests/plan_mult_table.js [--root DIR] [--objective endValue|lifetimeCost] [--sample every16|conv] [--no-gap] [--limit N] [--levers on|off]` — the lambda table (Batch 5 step 4a, spec section 9; `--levers off`, Batch 5 step 5, searches with `{ order: false, split: false }` through the second argument of `__test_optimizePlan(objective, levers)`, so the multiplier acts alone; default `on` is the card's search): on the gap households at 75 and 100 and a 48-household scan sample, the plan card's search per phase (before 65, 65 to the RMD start, RMD years): the multiplier kept, the gain over the `[1, 1, 1]` start and over the automatic plan, the share of the phase's plan years with `movedSample` (`__test_planTrace()`), and per-phase counts; measurement only, about 2 minutes.
  `tests/unit/us/tax-caches.test.js` (Vitest, in `npm test`) — the
  guard for the tax-code memos and the per-row `needsPerPerson` flag: identical doubles (`Object.is`), never a tolerance.
- `tests/unit/canada/benefit-rules.test.js` / `tests/unit/canada/gis-tables.test.js` / `tests/unit/canada/benefits.test.js` (Vitest, in `npm test` through `vitest run`) — the Canada income-tested benefit table coverage, every row of the ESDC GIS tables against the fitted knots, and hand-computed benefit cases (see [canada-benefits.md](canada-benefits.md)); `docs/sources/` holds the ESDC tables (October 2026 and January 2027) and the extraction script.
- `tests/unit/canada/low-income-pay.test.js` (Vitest) — the Canada Workers Benefit (the federal, Alberta and Quebec versions), `oasShort`, the GIS of a partial OAS, and the CPP and EI contributions the GIS leaves out, by hand, and one whole plan.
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
- `tests/help_content.js` (plain Node; reads `docs/help/`, `src/` and `dist/Help.html`): the help has no dead link, unknown label, stale
  worked example or untrue claim, and every input, control, result card and abbreviation of the planners has its place in it
  ([help.md](help.md)). `tests/help_page.js` (Playwright, `file://`): every page at 390 and 1280 px, light and dark, the search, the
  contents list, no network. `test_help.js` (root, both planners): the Help links, the note for a missing file, the ⋯ menu, the verdict's "Checked" line, that Canada's trust links open on the Canadian part, and that `trust/fixed`, `trust/canada` and `checks/todo` open on their heading.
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
- `tests/unit/canada/amt-share.test.js` (Vitest, Canada, in `npm test`) — BC's and Newfoundland and Labrador's share of the minimum tax is their lowest rate over the lowest federal one, for both table years.
- `tests/unit/us/fed-rate-change.test.js` (Vitest, US, in `npm test`; feedback C2, 57 checks) — the federal rate what-if:
  one MFJ household (150,000 ordinary, 90,000 gains) hand-computed from the 2026 tables at 2026 law (28,840), at +20% (34,608)
  and with the gains box clear (31,908), and -20%; the two-return branch (15,340 and 18,408); Alabama's federal-tax deduction lowers its state tax under a rise; the change starts in its year and not before; the top rate at +50 is 55.5%; a cut of 50% with the gains' rates left alone (the cap of IRC 1(h)(1) on a joint and on two returns, no minimum tax);
  the input clamps, the year rule and the box; the preset constants and the bubble; 0% is row for row a run whose inputs lack
  the keys (and the cached store run is unchanged at 0 with another year and the box clear); the bracket ceilings and a year-0
  conversion are unchanged while its tax rises; a rise from 2030 leaves 2026-2029 alone; `lambdaEstimate` from 2026 sees a 2030
  rise and is the same double for a change past every sample; `endTaxUS` prices at the scaled rates; the Monte Carlo seed and
  (at 0) the stored-plan fingerprint do not move.
- `tests/unit/us/heirs.test.js` (Vitest, US, in `npm test`; 99 checks) — Plan for heirs: the flat price in `endTaxUS`,
  the plan moving on a household chosen for it (`helpers/heirs-household.json`), the never-worse check (its rule by hand, the caller's options passed on) and its summary, the box off
  leaving plans, fingerprints and the Monte Carlo seed alone, a stored plan across on / a new rate / off, the answer's clause, the goals' gate.
- `tests/heirs_scan.mjs` (not in `npm test`): random households (`tests/helpers/random-households.mjs`) with the box on against off at
  five rates: worse, earlier and better counts, and the planning time.
- `tests/unit/us/deep-search.test.js` (Vitest, US, in `npm test`; 165 checks): Search deeper's engine: the refusals (spending, unmet
  stay-unders, a fallen line target, a gain too small to offer; the exemption for a target Optimize's plan already misses and the last re-run's
  check have no household where they decide), `historyHolds` by hand, the result's shape, the run budget, Optimize's own result unchanged.
- `tests/deep_search_scan.mjs` (not in `npm test`): Search deeper on 160 random households (`--shard K/N`, `--guardrails`, `--rates now,24,12`;
  `--sum <files>` adds shards up): how many plans are offered, the gains, the wait, and every offered plan measured again by its own runs.
- `tests/unit/us/spend-floor.test.js` (Vitest, US, in `npm test`; 44 checks): the guardrails rule: every rank by hand, the floor and the mark, and one
  household whose old plan won by spending less (the automatic plan, Optimize, the old plan applied, guardrails off unchanged).
- `test_guardrail_note.js` (US, root UI script): the guardrails note under the cliff plan summary and in the Plan optimizer's result: on, off, the
  light render, 390 px. Its text and threshold: `tests/unit/us/guardrail-note.test.js` (which also covers the summary's Medicaid sentence).
- `test_plan_optimizer_deeper.js` (US, root UI script): the "Search deeper" box: shown for the end-value goal only, the phases, Stop, each
  outcome's sentence, Apply and Undo, a stale result, and the box off giving the plain search.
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
- `tests/unit/us/hsa-rules.test.js` and `hsa-engine.test.js` (Vitest, US, in `npm test`) — the HSA's limits, contributions and payment by hand;
  then the engine: zero-return plans followed by hand in both strategies, conservation, the same dollars as a premium, self-employment, CA and NJ,
  ACA and conversion years, the medical deduction, a death, a stub year, two returns, the estate. `tests/survivor_symmetry.js` (`runHsa`)
  adds identical partners with an HSA in California.
- `tests/unit/us/hsa-display.test.js` (Vitest, US, in `npm test`; 52 checks) — the HSA and medical care on the results: in every row of
  twelve runs (couple, single, unmarried, self-employed, surplus, deficit, long-term care, a death, a stub year, no HSA, historical) the
  cash-flow chart and the diagram take in what they pay out; the contributions part and its label; today's balance, the limit line, the report's rows.
- `test_premium_by_age.js` (root Playwright, in `npm run test:ui`) — the premium before 65 estimated by state and age: the choice, the table, the projection, a move,
  undo, a reload, the setup, a phone; Canada has none. `tests/unit/us/premium-by-age.test.js` (Vitest) — its prices by hand, every reader, the nest egg, the bridge.
- `test_hsa.js` (root Playwright, in `npm run test:ui`) — the "Medical costs and HSA" group: the fields and the change list (add, edit,
  remove, undo) move the rows, the table column, the diagram, the CSV and the report, an unused feature adds nothing, a reload keeps it,
  Partner B's and a self-employed partner's employer boxes hide, no sideways scroll at 390 px, and Canada has none of it.
- `tests/unit/us/ss-spousal.test.js` (Vitest, US, in `npm test`; SS claiming optimizer PR 5, 105 checks) — the spousal benefit:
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
  text (`src/us/core/format/claim-text.js`) on hand-built results (250 checks since bond reserve Step 5's review fixes): a choice's names, the headline's four cases, the difference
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
  Bond reserve Step 5 (decision 15): `claimLines` with `bondNet` ends with the net-sizing note, and without it is unchanged.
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
  answers keep their toggle across a repaint, the choice survives a reload, no overflow at 390x844 on the dashboard (the search
  and pills' collapse button went with input rail PR 2).
- `test_ss_basis.js` (root Playwright, US, in `npm run test:ui`; SS claiming optimizer PR 1) — the basis choice moves the rows
  (70% at 62, a claim now at 65, collecting since 62) and the check line, the collecting box changes nothing in the start-age
  basis, the group summary, the guided-entry panel's link, the MCP tool (an off-list basis ignored), the spousal check line (PR 5:
  unreduced, reduced, alone for no own benefit, the `atClaim` hint, none), no overflow at 390x844 with the guide open.
- `test_whole_ages.js` (root Playwright, both planners, in `npm run test:ui`; fractional-age series PR 1, US V248 / Canada V116) —
  typing 54.5 into `#ageA` (a resync field), 74.5 into `#survivorDeathAge` (not one) and 63.4 into `#rothConvStartAge` (US) /
  `#cppStartAgeA` (Canada) stores 55 / 75 / 63 and the boxes read so after
  `change`; an extra expense's start typed 56.3 stores 57 and its end 64.7 stores 64 (the boxes too); the MCP tool writes `ageB`
  52.5 as 53 and keeps `retireAgeB` 60.5; a plan saved with `ageA` 70.5 loads as 71 (and the retirement age with it).
- `test_part_year_retirement.js` (root Playwright, both planners, in `npm run test:ui`; US V315 / Canada V169) — an invented plan with retireAgeA 60.5 that no
  later retirement fixes loads and reloads, its measuring jobs on their own timers (in the runner's `HOLD_OFF`): the retire answer and the "Retire 5 years later (at
  65.5)" move are read. Every wait is limited to 20 s, so a frozen page fails the script.
- `test_fractional_retirement.js` (root Playwright, both planners, in `npm run test:ui`; US V245 / Canada V113, the build note
  V246 / V114) — with retireAgeA 60.5
  (a retirement year of 5.5) and 60 the "at retirement" figures read row 5 (`retirementRow`): the retirement assets and net worth
  tiles (to the tile's rounding) and "when you retire at age 60", the printed report's two rows (to the dollar) and, US, the scenario
  comparison's metrics (`__test_scenarioMetrics`, to a cent). At 55.5 (a retirement year of 0.5) `#bondStartNote` shows the
  retire-now build note (Canada tested `retirementYear === 0` and hid it); at 56 it is hidden.
- `test_heirs.js` (root Playwright, US, in `npm run test:ui`) — Plan for heirs: the box reveals the rate and moves the rows, the group
  status, the three card lines, the bracket table's end value rising at a lower rate, the answer's clause and the printed row come and go, 72.4 reads 50, an applied plan's status line across
  another rate and back, one undo, no overflow at 390x844.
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
- `tests/unit/shared/nest-egg.test.js` (Vitest, in `npm test`, both projects, 24 checks each; V265 / V130) — `nestEggs`: hand-computed totals with no debt, a
  0% mortgage, a Loans-list loan, both, a home bought in, before and after the retirement year, a plan retired now, a couple, and today's dollars at 10% inflation.
- `tests/unit/us/retirement-expense.test.js` and `tests/unit/canada/retirement-expense.test.js` (Vitest, in `npm test`; V210 / V98) — `result.retirementExpense` (the nest egg tile's yearly retirement spending) is a full year at `bondYears` 0, 0.5 and 3, against the `bondYears` 1 run's single tranche. `test_spending_and_fi_widgets.js` checks the tile is not $0 at `bondYears` 0.
- `test_spending_and_fi_widgets.js`, `healthGroupUS` (V214; feedback 2026-11-29 piece 3) — on a fresh US page at 1280 and 390 px:
  "Healthcare before Medicare" is a Benefits group between the "Benefits" group and Survivor planning, open on load, and holds the pre-65 premium, the ACA / Medicaid switches
  and the payroll premiums; its summary names the pre-65 premium and follows the ACA switch, which the Retirement income summary
  no longer names; no overflow at 390 px.
- `tests/unit/us/end-value-loans.test.js` (Vitest, in `npm test`; V210) — `afterTaxEndValueUS` subtracts `estate.loans` exactly (hand-built estate); a loan outliving a short plan leaves its last-row `loanBalance` in `estate.loans`; a paid-off loan and a survivor run (loans paid in the death year) leave 0.
- `tests/unit/us/state-maine.test.js`, `state-nj-vt-va.test.js`, `state-ri-co.test.js` (Vitest) — the corrections of V333, V336 and V346, hand-computed on the real rows.
- `tests/unit/us/outside-answers.test.js` (Vitest, in `npm test`) — frozen answers of outside programs (`tests/fixtures/outside-answers/`, made by `docs/validation/outside-check/freeze.py`, 2026 and 2027 amounts; seven states are compared with PolicyEngine's forecasts held at 2026): federal tax against PolicyEngine and Tax-Calculator (1,224 and 3,480 households), state tax (a couple's investments half each since 2026-12-28, with limits per state) and the insurance credit against PolicyEngine as minimum counts, and the end balance of 28 whole plans against Owl (each with its own allowed gap), and the age at which two more run out.
- `tests/unit/us/roth-ira-limit.test.js` (Vitest, in `npm test`; V307) — the Roth IRA income limit: Pub 590-A's worksheet example, the 2026
  ranges and their indexing, a single person under, inside, at the $200 floor and over the range, the box off (the run that never
  contributed), the box on (clean, pro rata with and without basis, a 401(k) left out, inside the range), couples partner by partner
  (one box, one of each IRA type, two returns), Social Security at 85%, a year whose draws move the MAGI, and a 72(t) IRA.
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
  a fully phased-out one would tax like a Roth), the buttons hide for a single person. Then the line under the verdict for contributions paid for
  by withdrawals (first-time user fixes, W6, both planners), on invented early retirees at 390 px: the whole text with and without the penalty
  sentence, on Partner B's ages for a couple, collapsed with the verdict, hidden at lower contributions, with a $60,000 expense at 40 and under a market scenario;
  when the money or the savings run out at work, the line's last age and penalties stop there, at the age the sentence, the tile and the mark name.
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
  vocabulary through it. `test_wizard_accounts.js` — both planners' six-step setup on a finished plan (the step bar, the home step, the example-values line under the verdict,
  the pinned footer on every step, the spending bubble and its Escape, a faked on-screen keyboard at 390 px) and the
  Retirement accounts group.
- `tests/unit/{us,canada}/bond-refill.test.js` (Vitest, in `npm test`, one file per planner) — the cases are in `tests/unit/helpers/bond-refill.js`: hand-computed unit tests of `refillBondReserve` (cap, order,
  realized gain, never home/cash) and of `rotateIntoBondLadder`, plus engine checks of the cap and the surplus path (the US engine
  cases run under the retire-now build switch, bond reserve Step 4: their households retire now and refill from the brokerage).
- `tests/unit/{us,canada}/bond-working-years.test.js` (Vitest, in `npm test`, 525 / 490 counted checks; first-time user fixes) — the bucket
  order buys no reserve bonds before `retiredFrom` outside the build window, from every historical starting year: a young saver at several
  contribution rates (and saving more never survives fewer starts), a couple retiring years apart, a partner's death while both work (the
  window follows the survivor), which runs the rule changed (Held yes, Build from now no), a
  fractional retirement (the partly worked year included), a held reserve (no working year grows it by more than the bond return, one
  household for the surplus and one for the refill), a retired household bit-identical under `ctx.test.workingYearBonds`; US: that switch;
  the `bondsFromRetirement` key of the plan fingerprints (US: both; Canada: a history goal's, the form before V158 too).
- `tests/unit/shared/year-end-prices.test.js` (Vitest, in `npm test`, both projects; US V295 / Canada V142) — a balance in today's dollars is divided by
  the price at the end of its year and a flow by the year's price, on standard and historical rows, in the tiles' helpers, the CSV and the analyses.
- `tests/unit/shared/contribution-draws.test.js` (Vitest, in `npm test`, both projects, counted: 57 US / 55 Canada; first-time user fixes, W6) —
  `contributionDraws` on hand-made rows: the ages and the summed penalty, today's dollars, a dollar or less, retirement (part-way too, either
  partner), one-off costs, forced payouts, a LIF, the FHSA, a death; and on engine rows the rent-then-buy year and (US) an inherited IRA.
- `tests/unit/shared/house-comparison.test.js` (Vitest, in `npm test`, both projects, counted: 59) — the housing goal: what counts as entered on a new and on an
  old plan, the sale's proceeds and basis, buying unaffected by an old mortgage, a purchase the savings do not cover, every sentence of `houseAnswerText`.
- `tests/unit/shared/typed-hints.test.js` (Vitest, in `npm test`, both projects, counted: 19 US / 21 Canada) — the largest monthly benefits worked out by hand, and the
  hints under a benefit and a pay (`benefitText`, `payText`).
- `tests/unit/shared/yearly-budget.test.js` (Vitest, in `npm test`, both projects, counted: 60 US / 58 Canada) — `yearlyBudget` on the engines' own rows (left over is what
  goes into savings, missing is what comes out of them; the years passed over, one taxed on more than pay included; one earner; other income), the sentences and thresholds of
  `budget-text.js`, and `partner-text.js`.
- `tests/unit/shared/retirement-row.test.js` (Vitest, in `npm test`, both projects; US V245 / Canada V113) — `retirementRow`: the row of
  `floor(retirementYear)` for whole and fractional years, row 0 for a plan retiring now and past the last row.
- `tests/unit/shared/retirement-year-lookups.test.js` (Vitest, in `npm test`, both projects, counted: 43 US / 25 Canada; fractional-age
  series PR 2, US V249 / Canada V117) — `firstRetiredYear` and `keyTableYears` (the key-years table's retirement row at 57.5 is year
  8); on synthetic households with every growth source zeroed and a 0% loan of 6,000 a year: the reserve and the FIRE number count the
  loan at 55.5 as at 55 (92,000 / 46,000, hand-computed), the 55.5 sizing with inflation equals a retirement at 56, the last working
  year (5) keeps the built 112,000 (no maintained trim), and in the US the glide (112,000 x 1, 0.75, 0.5, 0.25 from year 6) and the
  cap (`reserveCappedAt` 17,240 at 55.5 and 56 with no pay, hand-computed, year 5 uncapped; with inflation `reserveCappedToday` and `reserveYearToday` as at 56) start in the
  first retired year, and the bridge is over there (none at 59.25 from 50; 3 x 46,000 at 59); a retirement within the year (50.5,
  3% inflation) buys the nominal reserve on day one (`reserveBoughtNow` the target, no bridge shortfall).
- `tests/unit/shared/whole-ages.test.js` (Vitest, in `npm test`, both projects, counted: 113 US / 97 Canada; fractional-age series
  PR 1) — `wholeAge` (nearest, up, down, a numeric string, the rest unchanged); the `int` FIELDS keys equal a literal list per
  planner, and every number field named like an age but the retirement ages is among them; the list age specs' `int` and
  `intHow`, and a scan of every list spec for an age box without `int`; US, the late-start switch read from the whole start age; `normalizeState` rounds each `int` field (x.4 down, x.5 up) and keeps a 60.5 retirement age; a fractional current age
  above the retirement age loads both whole; `normalizeLists` rounds each list age in its direction.
- `tests/unit/shared/bond-held.test.js` (Vitest, in `npm test`, both projects; bond reserve split PR 1) — `planBondLadder`'s year-0 window (built: start 0, end 4 for 5 bond years, as before; held: `rotationEndYear` -1, start 0) and `bridgeTarget` (its own sum over `bridgeYears`, the window as long as the longer reserve), `reserveReadoutYear` (`floor(retirementYear) - 1`, year 0 below 1, whole and fractional), `rotateIntoBondLadder` at a fractional
  retirement year (the window's last whole year fills the target: 0.5-4.5 gives 0, 300, 700, then 1000 in year 4; a 4.5-4.5 window
  fills in year 4; a whole window as before; US V247 / Canada V115), `fillSplit` (traditional to the want, Roth, traditional again, the unplaced rest returned) and `placeHeldReserve` (a relabel with no tax: the retirement accounts first, the guarded bridge step from taxable then free cash, the last-resort taxable relabel with its basis share; `bridgeBonds` untouched without a bridge), hand-computed literals. The engine cases (Task 1.3; held is opt-in): a `'held'` year-0 retiree holds the reserve at its maintained target from row 0; under a crash at retirement (bucket order) year 0 keeps at least three of its four reserve years and no fall year raises the bonds; a `'held'` plan retiring in 10 years holds `ladderTarget` unchanged through its working years (bonds 0%); a `'build'` plan retiring in 3 years holds a third of `ladderTarget` in year 0, and a `'build'` plan retiring in year 0 a fifth (bondYears 5: the ramp; Canada, and the US under the retire-now build switch); US (Step 4): the same plan buys the reserve on day one, its year-0 row the held plan's. A no-tax check: a held plan with no traditional or Roth (the taxable last resort), basis 0%, no dividends, interest or cash sweep, has year 0's tax, income and draws equal to the same plan with no reserve (only the balances differ).
- `tests/unit/us/bond-held-now.test.js` (Vitest, in `npm test`, US project, 188 counted checks; bond reserve Step 4, spec AC3) — the
  retire-now purchase and the bonds owned now: a retire-now `'build'` plan whose reserve fits is the `'held'` run, rows and result
  (standard, history from 1973, glide 5, a stub year 0, a couple, the death clamp), given the held run never holds brokerage bonds
  (asserted); `placeOwnedReserve` by hand on a small balance (small retirement accounts: no brokerage, the rest short; the bridge from
  the owned brokerage bonds with their basis share, then spare cash at full basis, none at or below the cash reserve; the sliders below
  and above the target, traditional and Roth scaled together, retirement accounts first); the engine's `reserveShortNow` (40,000),
  `bridgeFromCash` / `bridgeFilled` / `bridgeShortfall` (30,000 / 150,000; slider 25: 130,000 / 50,000) and `ownedAbove` on hand
  figures (no inflation, no healthcare, rent 0); a later retiree's ramp counting owned bonds (90,000 held, nothing bought in year 1,
  120,000 by year 2); sliders 0 and a later retirement unchanged by the switch; the switch's year-0 ramp step (`ladderTarget / 2`); no
  brokerage sale in any year for a household with no surplus year (standard and history from 1982, at 0% and 3% inflation), with the
  contrast on `refillBondReserve` (`taxable` true sells, false does not) and the held and later-retiring twins still selling in a
  top-up; the same on the penalty-aware bucket path (Task 4a: retiring at 50, history from 1950, 1975 and 1982, the run's
  `testHooks.bucketPenaltyAwareCalls` above 0, the reserve's brokerage bonds 0 every year; the held twin sells in an up year); the cap in
  today's dollars (Task 4a, N1: 40 retiring at 60 at 2% inflation, `ownedAbove` 90,627 / 67,131 and 312,242 relabelled, hand literals;
  `reserveYearToday`; a retire-now plan keeps the nominal cap); `placeOwnedReserve`'s `bought`, `splitFromOwned` and a bridge-only
  target's `ownedAbove`; the three inputs (`normalizeState`, the fingerprint, `monteCarloSeed`).
- `tests/unit/us/bond-buy-start.test.js` (Vitest, in `npm test`, US project, 259 counted checks; bond reserve Step 4, Task 4c,
  H14-H17, H16 option (b)) — when a Build plan buys, on hand figures (single, 45 retiring at 55, R = 10, a 2-year reserve in
  traditional, spending 60,000, no inflation unless set, no healthcare, rent 0: target 120,000): 'retire' with X = the reserve's length
  equals the default run (single, a couple retiring years apart with a bridge, history from 1975; `toStrictEqual`); the default window
  (years 8-9: 60,000, 120,000); 'retire' with X = 2 on a 5-year reserve (0 through year 7, 150,000, 300,000) and X = 8 (37,500 from
  year 2); 'now' with X = 3 at 5% bonds (a third a year to 120,000 by year 2, then the previous year x 1.05 through year 9, no top-up,
  no sale); at 5% bonds and 2% inflation (the window's-end target 60,000 x (1.02^3 + 1.02^4) = 128,618.4096 by year 2, then x 1.05,
  no top-up; nominal target 147,742.12); at 0% bonds and 2% inflation (the window's-end target by year 2, flat in years 3-8, topped up
  to the nominal target in year 9 (19,123.71), as 'retire'); X >= R (X = 10 and 12) bit-identical (`toStrictEqual`, result and reserve
  trace) to 'retire' with X = R, both rate pairs; a fractional retirement (55.5, R = 10.5): X = 3 at 2% bonds and 2% inflation reaches
  60,000 x (1.02^3.5 + 1.02^4.5) by year 2 and the nominal 149,212.23 at year 9 with no top-up, and X = 12 at 0% bonds buys a tenth of
  the nominal target a year; 'now' at X = 0; the bucket gate (history from 1975, X = 1: no `toBondReserve` and no brokerage bonds in a
  working year, the bonds the previous year x (1 + the year's bond return); 'retire' buys none before its window either; the 'now' runs
  use `ctx.test.workingYearBonds`, so they test the 'now' half alone); the withdrawal-year refill gate (history from 1975, income
  20,000: up years 0-1 that draw hold only the ramp, 12,000 and 24,000, and 'retire' nothing); a couple retiring years apart; a bridge only (sales in years 0-2 only, grown after); the sliders at the cap (nothing bought);
  a death before retirement (the bridge is over at retirement, nothing bought or reported for it); retire-now Build, held later and
  held now ignore both fields; `normalizeState`, the fingerprint (`planFingerprintJson`, `historyPlanFingerprint`) and
  `monteCarloSeed`; the `bondBuyYears` FIELDS hook rounds an MCP value (2.5 to 3, 2.4 to 2, 0.4 to 0); the `bondNowTradPct` /
  `bondNowRothPct` / `bondNowTaxablePct` FIELDS hooks round and clamp as `normalizeState` does (7 values each); the Buy over readout
  (`bondBuyYearsText`: "1 year", "the reserve's length (1 year)", and a window longer than the years before retirement reads "N
  years (until you retire)"). Growth is compared year to year in the same process with a written cent tolerance (rule 6).
- **The retire-now build switch** (bond reserve Step 4, H9): `ctx.test.retireNowBuild` (`assignRetireNowBuild` in
  `src/us/core/test-hooks.js`; in the browser `window.__test_setRetireNowBuild(on)`, which drops the plan caches; in plain Node
  `loadEngine({ retireNowBuild })` of `tests/helpers/engine-node.mjs`) restores the pre-Step 4 retire-now ramp. The suites whose
  households were picked at that build set it before anything is planned ("picked at the retire-now build (bond reserve Step 4)", figures
  unchanged): Vitest `us/bracket-search`, `cash-flow-balance`, `conv-held-by`, `conv-zero-by`, `conversion-apply`, `conversion-fill-draw`,
  `conversion-none`, `conversion-plan`, `gains-capped`, `order-lever`, `plan-search`, `plan-superset`, `scenario-plan`, `se-settlement`,
  `spending-bands`, `split-order-floor`, `stored-plan`, `two-return-split` (every world of the file, through a local `pickedWorld()`), and
  one runner or case each in `shared/maintained-reserve`, `helpers/bond-refill.js` (US), `us/bond-glide` and `us/bridge`; the plain-Node
  checks `tests/cliff_plan.js`, `tests/se_health.js`, `tests/survivor_symmetry.js` (its self-employed case) and
  `tests/historical_bond_yield.js` (US: a retire-now, all-brokerage household, which buys no brokerage bonds under Step 4); the root UI scripts
  `test_conversion_schedule.js` and `test_plan_optimizer.js` (after every load and reload, then a full render). Task 4a: the identity
  checks also run with the switch off (the production path; each `pickedWorld(on)` / `setup(..., on)`, `it.each([true, false])`), their
  not-vacuous premises with the switch on only: every `cash-flow-balance` scenario (the balance; its features on only), the replays of
  `order-lever`, `two-return-split` (and its survivor symmetry), `gains-capped` and `scenario-plan`, `conversion-fill-draw`'s replay
  checks (the probed year, the tier and release households) and its holds' gate, `conv-zero-by`'s replay check and `conv-held-by`'s
  held test as a direct fill (every ceiling-held year); `tests/survivor_symmetry.js` runs its self-employed pair again with the switch
  off (the symmetry alone). `se-settlement`'s matches are its "balance due" households (picked, not identities): unchanged.
- `tests/refill_taxable.js` (plain Node, in `npm test`'s guards group; bond reserve Step 4 Task 4a, H11) — every `refillBondReserve(`
  call under `src/` names a `taxable:` key (Canada's two calls known by count; the test hook's pass-through in
  `src/shared/ui/install-test-hooks.js` excluded), and the US bucket options literal (`const wopts = mode.bucketStrategy ? { ... }`)
  names `refillTaxable`; `--root DIR` checks another tree.
- `tests/unit/us/state-moves.test.js` (Vitest, US) — moving to another state: the state of each year, a stored list cleaned, state tax and the state basis by hand, a move today equal
  to living there and no move equal to a move past the end (standard and historical), Medicaid and the poverty line, `lambdaEstimate`, conversions waiting for the move, fingerprints and seed, the labels and notes.
- `test_state_moves.js` (root Playwright, in `npm run test:ui`) — the moves list on the page: an unfinished row, the tax from the move on, summary, notes, CSV, report, an emptied age, undo, reload, one person, a phone.
- `tests/unit/us/home-moves.test.js` (Vitest, US) — moving house: the sale, purchase and money left over by hand, a like-for-like move equal to none, the exclusion by filing and for a survivor, the state that
  taxes it, a purchase savings can't cover, a part first year, the last year, fingerprints and seed, the diagram's balance, the notes.
- `tests/unit/canada/home-moves.test.js` (Vitest, Canada) — the same by hand without a tax, GIS unchanged by a sale, Manitoba's credits on the home lived in, the home buyers' amount and FHSA with the first purchase, the draw plan's fingerprint, the warning for a sale within a year.
- `test_home_moves.js` (root Playwright, both planners, in `npm run test:ui`) — the list on the page: an unfinished row, the notes, the cost box that stays blank, CSV, report, renting, undo, reload, a phone.
- `tests/unit/shared/asset-costs.test.js` (Vitest, both) — the buying and selling costs of a property under Other assets by hand, and rows without them unchanged.
- `tests/state_reads.js` (plain Node, guards group) — no `inputs.stateTax` read in `src/us/core` outside `resident-state.js` and `inputs/`.
- `tests/normalize_state_sites.js` (plain Node, in `npm test`'s guards group; bond reserve Step 6 PR 1, Task 2) — every
  `normalizeState(` call under `src/` (parsed with espree, so comments and strings are not calls) passes an options object literal
  with `save: true` (the save migration on a load path; 5 such calls, counted) or is on its exception list, keyed by file and the
  call's source text, each with its reason (a new plan from `null`, the test hooks, the current state or the current state with a
  patch); a stale exception fails.
- `tests/unit/us/bond-defaults-migration.test.js` (Vitest, in `npm test`, US project; bond reserve Step 6 PR 1, Task 2) — the save
  migration: a save without the four keys reads 2 / 0 / 0 / 0, explicit values are kept, the real old save (`{ bondYears: 2 }`) and a
  partial one (`{ bondGlideYears: 7 }`) with their `bondKeysLacking` lists, junk in the three is lacking, a junk `bondYears` (null,
  '' and 'x') is left alone and reads as without the option, no option means no migration, the raw input is never written
  (`migrateSaveBondDefaults(null)` is `null`, `bondKeysLacking(null)` is `[]`), and the plan fingerprint of the migrated old save
  holds `bondYears` 2 and none of the three keys (omitted at 0); Task 5 adds the new defaults (`normalizeState(null)`, a `setState({ ageA: 45 })` patch and `defaults` itself read 4 / 5 / 10 / 20); Task 6 adds the note's flag in plain Node (`plan: 'boot'` on
  `{ bondYears: 2 }` loads 2 / 0 / 0 / 0 and sets `bondOfferPending` with no storage and no error; a complete 'boot' leaves it, a complete
  'load' clears it, no `plan` leaves it). The end-to-end path is `tests/legacy_state.js`'s stored-plan cases.
- `test_bond_defaults_note.js` (root Playwright, US, in `npm run test:ui`; bond reserve Step 6 PR 1, Task 6) — the note offering an old
  save the new defaults: the three real old shapes (`{ bondYears: 2 }`, plus the glide 0, plus the trigger 0) load 2 / 0 / 0 / 0 with the
  note's exact text; a reload without a choice keeps it (the autosave is complete by then); Use moves to 4 / 5 / 10 / 20 with the toast,
  and Undo restores the values but not the note (also after a reload); Keep mine sticks across a reload; `{ bondYears: 3 }` is not named
  and stays 3; complete saves (old or new values) show none; Reset clears it; a typed glide leaves the offer; a market scenario hides it
  with the flag kept, and so does a move preview; an imported old file, opened, shows none; `__test_scenarioMetrics` changes nothing;
  `{ bondYears: 0 }` shows none; with an applied plan (SINGLE52, `lifetimeCost`) the old save's note ends with the applied-plan sentence
  and a trigger-only offer (3 years, glide 3, cap 30) has none; no overflow at 390x844. Its `reload()` carries the page's save and flag
  across the reload in `window.name` and the init script writes them back (US V245): a reload right after the flush could read the
  value from before it, and waiting for a second page to see the write timed out on CI.
- `tests/helpers/pre-step6-bond.js` (a CommonJS helper, no suite; bond reserve Step 6 PR 1, Task 3) — `PRE_STEP6_BOND`, the four US bond settings
  before Step 6 written out as literals (`bondYears` 2, `bondGlideYears` 0, `bondDrawdownPct` 0, `bondCapPct` 0; tests never import `src/`,
  so it repeats `bond-defaults-migration.js`'s). A test household recorded or picked at the old reserve spreads it first
  (`{ ...PRE_STEP6_BOND, ...own }`, the household's own value wins): `plan-households.js` (without `bondYears`, above), `engine-node.mjs`'s
  `inputsOf`, the Vitest helpers and the Playwright scripts that load a partial state. A test about the new default household does not.
- `tests/unit/helpers/start-search-household.json` carries `bondYears` 5 and, since Step 6, three bond zeros (`bondGlideYears`,
  `bondDrawdownPct`, `bondCapPct`): JSON holds no comment, so the pins are explained here. Household H of the conversion start search
  was recorded at the old reserve shape (no glide, trigger or cap; the length 5 is its own), and `conversion-start-search.test.js` and
  `test_conversion_start_search.js` read the same file, so the zeros keep its figures from moving with the new defaults.
- `tests/unit/us/bond-glide.test.js` (Vitest, in `npm test`, US project; bond reserve Step 2, Tasks 1 and 3) — `normalizeState` of `bondGlideYears` (missing, '', null and 'x' read the default, 5 since Step 6, while a save, `{ save: true }`, reads 0; '7.6' 8, -3 0, 40 15), `getBondGlideYears` (no key 0, 5 stays 5), the plan fingerprint (0 hashes as the key deleted, 5 differs, 5 with `bondYears` 0 hashes as 0) and `monteCarloSeed` (the same for 0 and 5); then the engine's glide (`runProjection`, 101 counted checks): the gates (`bondYears` 0 with a glide is the glide-0 run, rows 0..G0 unchanged, standard and bucket), the standard schedule (`expenses × 2 × glideF` from G0, 0 from G0 + 5), surplus years during and after the glide (the reserve held at the glided target or 0, the rest in taxable), G0 by start (held now, build now (Step 4: G0 0, the held run; under the retire-now build switch G0 2), either start in three years), no tax event for a brokerage reserve (no gain, the same tax, the moved bonds land in taxable, the basis sum kept), the bridge counter untouched (its retire-now household under the switch), the bucket mode's down-year trim (1973) and its exact schedule with no draw (the year-end reserve is the target: the balances grow before the trim), and a crash scenario in both orders.
- `tests/unit/us/bond-net-sizing.test.js` (Vitest, in `npm test`, US project; bond reserve Step 5, Task 1) — `normalizeState` of `bondSizing` (missing, 'x' and null 'gross', 'net' stays) and `bondCapPct` (a missing key, 'x' and '' read the default, 20 since Step 6, while a save, `{ save: true }`, reads 0 for each; '22.6' 23, -3 0, 80 50), `getBondCapPct` and `bondSizingNet`, the plan fingerprints (the defaults hash as the keys deleted; 'net' and 25 each move both fingerprints with a reserve and neither with `bondYears` 0) and `monteCarloSeed` (the same at the defaults and at net / 25); and the engine cases (net and capped sizing, the bridge, the zero-ladder and owned-bond cases). The Fable review's I1 added hand-computed runs: case 3 in the bucket mode (322,000 / 283,000 / 244,000 / 205,000 on a flat +5% path), the window at 3% inflation (G at the year's own price level: 322,000, 291,490, 258,859.6, 224,009.035, 230,729.30605 within a millionth), the build's survivor tranches (both 62 retiring at 64, A dying at 67: 312,000, gross 400,000), `reserveCappedToday` of a Build plan retiring in 2 years at 3% (`reserveCappedAt / 1.0609`), Partner B dying inside the window with A's pension kept (262,000 down to 120,000), a `pia` couple with a spousal excess (Social Security 36,000 a year; 328,000 / 292,000 / 256,000 / 220,000) and the cap's inherited-account term (an inherited Roth in the base: 200,000, 150,000 without it). 198 counted checks.
- `tests/unit/us/bond-trigger.test.js` (Vitest, in `npm test`, US project; bond reserve Step 3, Task 1) — `normalizeState` of `bondDrawdownPct` (a missing key reads the default, 10 since Step 6, while a save without the key, `{ save: true }`, reads 0; '12.4' 12, -3 0, 80 50; 'x', '' and null read the default too, and 0 in a save), `getBondDrawdownPct` (no key 0, 10 stays 10), the plan fingerprints (0 hashes as the key deleted; 10 leaves the end-value plan's alone and moves the history one, also with no reserve and no bridge; 10 under a bucket-order crash scenario moves both, under the standard order only the history one) and `monteCarloSeed` (the same for 0 and 10); Task 3's engine cases on hand-made row paths (bonds at 0%, every drawdown hand-computed): X 0 follows each year's own sign and equals a save without the key and a state whose key was deleted (the hand path and 1929); each threshold flips its own year and no earlier one at `'end'`, `'mid'` and `'start'` (the read point is last year's close; years 0 and 1 read 0); the level is real (a +5% year under +10% inflation) and a stub year 0 advances it by the stub's return and inflation; the lag (a first fall from the plan start or a later peak draws stocks first, the year after is down); an up year inside a drawdown spends the reserve and refills nothing; a down year within X draws stocks and refills; the lifelong trim skips a triggered year, the glide's trim does not; no surplus into the reserve while triggered, the bridge still topped up (decision M); cash moves with no reserve; the standard mode equal at X 0, 10 and 50 (also with the return below inflation); a bucket-order crash scenario down until the recovery is within X, the standard order unchanged; Monte Carlo on the same seed at X 0 and 10 (the rates logged); a stored history plan stale at X 10 (the standard rows the automatic plan's, the end-value fingerprint unchanged). 134 counted checks.
- `tests/unit/us/bond-split.test.js` (Vitest, in `npm test`, US project; bond reserve split PR 2) — `fillSplit` where Roth covers the rest (traditional 300, Roth 400, 500 with a want of 100), `refillBondReserve`'s `tradShare` (0.8: 400 traditional and 100 Roth; the overflow to traditional when Roth is short; the taxable last resort unchanged; the default 1 the old order), a held year-0 retiree at `bondTradPct` 80 whose trace buckets keep four parts traditional to one part Roth through the same-year trim, `bondSplitHeld` (80 with ample Roth, 100 with none, null with no reserve; the build plan's fill at `rotationEndYear` and its 4:1 trace; the withdrawal-year refills at 4:1), no Roth money in the reserve until a conversion makes some, and `bondTradPct`'s normalization ('' / null / non-number 100, rounded, clamped).
- `tests/unit/us/bridge.test.js` (Vitest, in `npm test`, US project; bond reserve split PR 3, Task 3.1) — the bridge counter `bal.bridgeBonds` in the shared moves, hand-computed: `trimBondReserve` (the retirement part trimmed by its own total, the bridge's dollars and basis share left; no key without a bridge), `refillBondReserve`'s deficit counting only the retirement part, `takeBondTaxable` (the bridge goes first, to 0 at the least, no key written without one), `takeBridgeOnly` (the bridge's pool with its basis share, never more than the bridge), `endBridge` (dollars and basis share to the brokerage, no tax), `routeSurplus` (retirement deficit first, then the bridge, both in `toBonds`; null `bondTarget` goes straight to the bridge; no `bridgeTarget` the old body), `rotateIntoBondLadder`'s bridge ramp (brokerage only, beside the retirement fill) and `growBalances` growing the counter only when held. Tasks 3.2-3.3 (runProjection): `bridgeBondYears` clamps, `bridgeOverAt` (single, couple, a dead partner), the held and build fills and `bridgeShortfall`, `bridgeAtRetirement` (also at a fractional retirement age, 55.5: recorded at row 4, the build's last whole year; and the build fill's `bondSplitHeld`, `bridgeFilled` and `bridgeShortfall` recorded at 55.5, with a well-funded bridge's shortfall 0, US V245; since V247 the ramp fills the bridge in row 4); a bucket-order and a standard-order crash at 52 (the fall years spend the bridge, not brokerage stocks; up years leave it), never refilled by a sale, the plain projection's relabel at 60 (rows `bonds` fall and `taxable` rises by the moved amount), a couple's end by the living partner (A dies at 62, B dies at 55), the surplus top-up of a held plan retiring now, and a build plan that turns 59 and a half inside its ramp (the retire-now ramp cases,
  `bridgeAtRetirement`'s retire-now case among them, run under the retire-now build switch since bond reserve Step 4; a Step 4 case: the
  same plan retiring now sells nothing for the bridge, slider 0 shows the whole target short, the brokerage slider at 100 fills it). Task A2 (the follow-ups): the standard order's down-year bridge sale under a MAGI cap (`takeBridgeBonds`, hand-computed: a binding cap sells only the room and cash pays the rest, with no cash the reserve step sells the rest uncapped, no room, a zero-gain bridge identical capped or not, no cap or `off` bit-identical to `takeBridgeOnly` with `cappableGain` counting the gain, an up year leaves the bridge). Task A4: the bridge dollars a cap held back are released last (penalty-aware with Roth room enough or too small, the non-penalty-aware reserve step, no cap unchanged, a zero-gain bridge at room 0, and a run-level crash-at-52 `choose` year whose ACA stay-under trial holds with a held bridge as without one).
- `tests/unit/canada/bond-reserve.test.js` (Vitest, in `npm test`, Canada, 64 checks; parity roadmap PR 3) — the reserve's settings against hand-computed
  balances at zero returns: the guards and the Monte Carlo seed, net sizing (CPP, OAS with its 75-plus step, a pension, a half year, a death of
  either partner), the cap, the glide (in a down year too), the split, the buy start, the bonds owned now, the down-market trigger.
- `tests/unit/us/official-examples.test.js` (Vitest, US, 118 checks) — the worked examples printed in IRS publications and instructions and in federal regulations, expected
  figures typed from the documents: 46 that match and, in the `DISAGREES` cases, 8 pinned with both figures. The full list: `docs/validation/2026-12-28-official-examples.md`.
- `tests/unit/canada/cra-payroll-examples.test.js` (Vitest, Canada, 47 checks) — income tax, CPP and EI against the worked examples in the CRA's 2026 payroll guides for the nine
  provinces outside Quebec (British Columbia and Newfoundland and Labrador: the average of the January and July guides), the federal constants, and the spring's changes.
- `tests/unit/canada/widowed.test.js` (Vitest, Canada, 18 checks) — already widowed: the survivor's pension by hand at 58, 62 and 65, the Allowance for the Survivor, a plan start month, the start-age search, the guards.
- `tests/unit/shared/pension-survivor.test.js` (Vitest, both projects) — the share of a pension that goes on after a modeled death: either partner, not started yet, the tax, the reserve, the fingerprints.
- `tests/unit/canada/cpp-survivor.test.js` (Vitest, Canada, 23 checks) — the CPP survivor's pension by hand: ESDC's 2026 maxima, both age rules, the offset, the maximum, early and late starts, both amount bases, either partner.
- `tests/unit/canada/claiming-what-ifs.test.js` (Vitest, Canada, 42 checks) — the benefit cut and the rate change by hand, their ranges and the seed, the amount-basis default, which ages are
  compared, the single search against trying all 66 pairs, a couple's result against each partner's grid.
- `test_canada_claiming.js` (root Playwright, Canada, in `npm run test:ui`) — both what-ifs, the start-age card's grids, Apply, Undo, its explanations, real timers and 390 px.
- `tests/unit/canada/draw-plan.test.js` (Vitest, in `npm test`, Canada, 81 checks; parity roadmap PR 4) — the draw order and income lines against hand-computed draws in both
  strategies and for a couple, the yearly plan's guard and precedence, money conserved under random plans, the searches' promises, the plan in words and its fingerprint.
- `test_canada_plan_optimizer.js` (root Playwright, Canada, in `npm run test:ui`) — the two settings, the three goals, Apply, a stale result, reload, Clear, Undo, the sliced job on real timers, 390 px.
- `test_canada_bonds.js` (root Playwright, Canada, in `npm run test:ui`) — each bond setting at its default, changing the projection (the down-market
  setting: a historical run), its readout, method clause or report row, Undo, a plan retiring now, and no overflow at 390 px.
- `tests/unit/canada/locked-in.test.js` (Vitest, in `npm test`, Canada) — the LIF maximum and minimum by hand, unlocking, small balances, deaths, the draw order, timing, conservation of money, and what the verdict and tile say while money is locked.
- `tests/unit/canada/partner-accounts.test.js` (Vitest, in `npm test`, Canada, 81 checks; parity roadmap PR 2) — the split of an old save, RRSP and TFSA room, the RRIF minimum on its
  owner's age, swapped partners give the same plan, the meltdown per partner and its TFSA room, Schedule 8 and form T691 against hand-computed figures,
  the minimum tax carryover.
- `tests/unit/canada/life-events.test.js` (Vitest, in `npm test`, Canada; parity roadmap PR 1) — the CPP / OAS start-age factors and the amount at 65, normalization
  of the new keys, income changes and EI (the spill, the health plan, retirement), stream owners and kinds, one-time income by tax treatment, a cottage kept or sold, survivor
  symmetry, stub years, no CPP from 70, and the flat FHSA cap.
- `tests/unit/canada/withdrawal-timing.test.js` (Vitest, in `npm test`, Canada; parity roadmap PR 1) — `applyWithdrawalTimingCA` on hand-built balances, the three values in
  the engine (tax, benefits and draws of year 0 unchanged), deposits, the meltdown, an emptied plan's shortfall, the seed and the historical runs.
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
- `tests/unit/us/emptied-account.test.js` (Vitest, in `npm test`, US project; 10 cases; US V301) — an account emptied by a draw: its missed growth
  charged to the next account that paid, then to the others in order, bonds and cash included; a down year's credit; what no account
  holds taken back out of the draws and left as the shortfall (hand-computed, unit and engine); and no NaN and no speck below zero
  once inherited accounts are used up.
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
- `test_withdrawal_timing.js` (root Playwright, both planners (a Canadian save without the key reads End of year; a new plan starts on Through the year), in `npm run test:ui`) — each timing button changes `fireProjectionRows`
  (Through the year is the default and checked on load, `timingGrowth` negative in year 0; End of year has no timing field and ends
  higher, start of year lower), Through the year gives back the default rows exactly, the choice survives a reload, and the timing and bond-reserve start buttons sit inside their sidebar group and the
  viewport at 1280x900 and 390x844 (inputs view) with no horizontal overflow.
- `test_bond_trigger.js` (root Playwright, US, in `npm run test:ui`; bond reserve Step 3) — the `bondDrawdownPct` field: the method-note and history-note clauses and the scenario tip sentence show only when it is above 0, the chart notes name the threshold, and the clauses stay shown at 390x844.
- `test_history_bond_range.js` (root Playwright, US, in `npm run test:ui`; bond reserve Step 6 PR 2, Task 3) — the plan optimizer card's reserve-shape lines on the draw scan's synthetic households at the new defaults: a multi-shape result (the shapes sentence with the goal and every near shape, "Your current reserve is one of them.", the next line's count against the winner's stats, the Apply note), a single shape that is the user's own reserve, a winner of no reserve from 4 years (the general-shape line) and Apply then Undo, an automatic-plan reference (the next line's count from the reference, ending "(each shape checked with the automatic plan at these settings)."; the 'winner' kind keeps the bare period), a held plan's glide shapes, the owned-bonds floor (household 28 at its own 2 years with `bondNowTradPct` 40: `floor` above 0, the winner and every shape but the user's own at or above it), no "optimal" / "best for you" / "recommended", one click of Search with no options run to its end (bonds on, budget 100), and 390 px with no sideways scroll.
- `test_bond_net.js` (root Playwright, US, in `npm run test:ui`; bond reserve Step 5) — "Size the bonds on" (`#bondSizeGrossBtn` / `#bondSizeNetBtn`) and `#bondCapPct` exist at gross and 0 and stay visible at a reserve of 0 years; net sizing changes `fireProjectionRows` and the `#bondLadderSub` readout says "net", and the printed report gains its sizing row only then; a binding 10% cap changes the rows, the readout starts "Capped at 10% of savings" with fewer funded years than uncapped, and the report shows the cap row; Undo restores gross, 0 and the rows; a net ladder of 0 reads "cover your spending in the reserve's years from retirement: no reserve is bought at retirement"; the claiming card (a single `pia` person, the search flushed) ends its lines with the net-sizing note under net with a reserve, and not under gross (its other lines the same) or with `bondYears` 0 (decision 15); bridge-held owned bonds are not called stocks; no overflow at 390x844 and no page errors.
- `test_bond_reserve.js` (root Playwright, both planners, in `npm run test:ui`; bond reserve split PRs 1-3; its 390 px `reportText` opens the ⋯ menu (`#topbarMoreBtn`) before Print report, phone first screen A1; Step 6 PR 2 added the US bonds tile cases: the default household's figure is the first retired year's capped reserve and the line "Capped at 20% of savings: N of 4 years funded; $B is built before retirement and the rest moves to stocks at retirement" at 390 px with no overflow, the cap at 0 giving today's tile, a held plan retiring later ("is held until retirement"), a plan retiring now, and the future-dollars view, each figure read from the rows; the fractional-age fix (US V244 / Canada V112) added a retirement age of 60.5 in both planners: the figure is row 4's (the build's last whole year) and the line is "5.0 years" (the last whole year fills the target, V247 / V115), and in the US with the cap at 20 the figure is row 5's capped reserve and the line's build figure row 4's; `test_bond_net.js`'s cap case reads the new "N of Y years" wording) — on a plan retiring in 5 years "Start with it held" raises `fireProjectionRows[0].bonds` from the ramp's first step to the whole reserve and Build restores it exactly; a plan retiring now with Build shows the `#bondStartNote` hint with Build enabled and checked, and the hint hides once Held is picked; no horizontal scroll at 390x844, and both start buttons inside their group and the screen there (inputs view). Canada: the hint reads "You retire this year: the reserve is built over your first 5 years..." and at bondYears 1 "your first year". US (bond reserve Step 4): the note reads "You retire this year, so the reserve is bought today inside your retirement accounts (a swap, no tax).", year 0's bonds with Build equal Held's (the reserve fits), `#bondNowGroup` shows with Build and hides with Held, and a small-accounts household's note adds "The reserve holds $150,000 of $...; the planner does not sell brokerage stocks to buy the rest, now or later."; on a plan retiring in 10 years the `bondNowTradPct` slider at 10 raises `fireProjectionRows[0].bonds` from 0, its readout reads "$80,000 in bonds (about N years of your reserve)", the three sliders sit inside their group at 390x844 with no overflow, and Undo restores 0 and the rows; at 80 with the glide at 5 the readout adds the above-the-reserve line and "The rest moves to stocks over 5 years."; on a plan retiring now, Roth bonds owned with the split at 100 give `#bondSplitNote` "Held N/M at retirement: the split reflects where you hold your bonds now."; H14: the first start button reads "Build it up", `#bondBuyGroup` shows for a Build plan retiring in 5 years and hides for Held, a plan retiring now and a plan with no reserve and no bridge, "Now" changes year 0's bonds and Undo restores "Before retirement" and the rows, "Buy over" at 2 leaves year 0 with no bonds, and no overflow at 390x844 with the group shown. US (PR 2): moving the `bondTradPct` slider from 100 to 80 changes the rows, the `#bondSplitNote` line is empty when the split was held and reads "Held 100/0 at retirement: not enough in Roth." with no Roth money, and the page does not overflow at 390x844 with the slider shown. US (PR 3): setting `bridgeBondYears` to 3 on a 52-year-old retiring now with a held reserve raises `fireProjectionRows[0].bonds`, a small brokerage shows `#bridgeShortNote` ("Bridge short by $...: the brokerage account is too small.") and it clears at 0, a large one shows none, and the page does not overflow at 390x844 with the field shown.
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
  plus `assetCarry`, `assetDeadShare` and `assetGain`. `tests/unit/us/asset-months.test.js` (US; fractional-age PR 3) — the buy and sell months: the carry by month, the linked loan's start and stop, the stub clamp, the survivor rules and the hashes. `tests/unit/us/other-assets-run.test.js` (US) — the year loop:
  an owned property's sale gives the same `tax` and `magi` as the same plan with a one-time gain row, a vehicle sale adds no tax, the purchase
  in `lumpExpense`, the carrying cost in `extraExpense`, `total`, `estate.otherAssets` and `afterTaxEndValueUS`, a named loan's cash, its
  payoff taken from the sale and the rest the sale's tax-free part cannot cover (an underwater sale or a low basis) in `lumpExpense`, a death before and in the sale year (the balance paid once), a purchase
  after the death (full price, no `loanCash`), the survivor's basis step-up to the value in the death year, a market scenario's price level and
  `projectedExpense` (carry, no purchase). `tests/unit/us/named-loan.test.js` (US) — a loan an asset names: the start from the asset (its own
  `startAge` ignored), year-0 borrowing, `endYear` / `payoff` and zeroed tails, `loanYearPayment` with a death before, at and after the sale
  (the balance paid once at most), an unnamed row beside a named one keeping its old schedule, `withoutInertListKeys` (an asset's loan loses its start age, an unnamed row's keeps it) and the year loop's rows.
- Extended in PR 7: `tests/survivor_symmetry.js` (a joint asset: identical partners, a sale after the death, growth not 0), the US
  `sankey-columns.test.js` (an asset plan with a sale, carrying cost, purchase and named-loan payoff has no `issues`, standard and scenario run),
  the US `cash-flow-balance.test.js` (an asset scenario, asserting some row's `assetSale > 0` and an `assetSales` rest > 0) and `revolving-loan.test.js` (the schedule's key
  list now has `endYear` and `payoff`).
- `tests/unit/us/other-assets-ui.test.js` (Vitest, US, in `npm test`; PR 8) — the Other assets list's UI rules through the DYN spec:
  `remapAssetLoans` / `unlinkAssetLoan` and the loans spec's `onRemove` and retype hooks, `loanStartsLater` for a named loan, the named loan's
  hidden start box, started note and balance box, the type switch's `onSet`, `fresh`, `rowStatus` (kept, sold, a sale at the buy age, an
  owned row sold at today's age, a sale past the plan's end), `assetLoanOptions`, `assetNote` and `assetLoanNote`.
- `test_other_assets.js` (root Playwright, US, in `npm run test:ui`; PR 8) — the sidebar list in the built file: no asset changes nothing
  (67 CSV columns, no table column, the old subtitle and caption); a fresh row reads Kept, a blank sell box stores `keep`, a sale age reads
  Sold at N; the table column, the 73 CSV columns with the six asset headers, the print report's column and line, the chart subtitle, the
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
- The setup record (fresh start PR 1; Vitest, both projects): `tests/unit/shared/setup-record.test.js` (the items in order, what is needed as answers
  come in any order, "None", typical amounts, the left-out list, moved retirement ages), `fresh-plan.test.js` (every placeholder, no example amount
  left, the example's answers give the example) and `setup-record-load.test.js` (loading, damaged records and values, the seed, the fingerprints
  and every run the same with a record). `test_guidance.js` holds that the measuring jobs' key leaves the record out.
- `tests/unit/shared/retired-costs.test.js` — the retired year's costs under the spending box: the year read (part-year start and retirement, a home bought, a partner's
  death), the parts, their sum (both countries). `test_spending_and_fi_widgets.js` checks the line, `test_input_checks.js` the refused words and slider ranges.
- `test_fresh_savings.js` — contributions as people know them (both planners): "Part of it" as a percent of pay or dollars in the setup, the line
  with the most allowed, an old plan's share, the sidebar's two buttons with undo; the Social Security estimate button, and its two boxes for the best earning years (US); a retirement age in the
  past reads the same before and after a reload. With it: `tests/unit/shared/saving-kind.test.js` (old plans keep their share, seed and
  fingerprint), `retired-age.test.js`, `tests/unit/us/percent-of-pay.test.js` (the amounts, the benefit formula) and
  `tests/unit/canada/rrsp-percent-of-pay.test.js`.
- `test_fresh_typing.js` — a new plan filled in key by key (both planners): typos, emptied boxes, a label clicked instead of its slider,
  "Choose" picked again, a refused age; the notes and words the setup, the sidebar and the assumptions list show; and what must not stay
  after an undo, Start over or an example visit (a note, a step, the cash flow diagram, the dollar view, a plan saved by another tab);
  a blank loan that answers nothing, the match in dollars, the verdict clear of the top bar after Done, the timeline table's account names.
- `test_fresh_budget.js` — what a first-time user is told about a plan that does not add up (both planners, at 390 and 1280 px): a year's benefit or a month's pay in the wrong box, the housing goal with and without the other side entered (the rent box included), a later home's rate, the yearly budget line under the
  verdict and on the setup's last step, against the projection's own row; the amounts per month and the warning; a press at fixed coordinates, by
  finger and mouse, on a button that leaving the box above it moves; no retirement age or saving asked without pay, until pay is given; no
  "Partner A" in a one-person plan's results, guidance, report or CSV. In `SHOW_ALL_OFF` and `EXAMPLE_START_OFF`.
- `test_fresh_goals.js` — somebody already retired, paid or not, is not offered the retirement-age goal (nor, past 65, the US cover-before-Medicare one), on the page or in the setup, and without pay the date chart draws the plan alone; a partner still working brings them back (both planners).
- `test_fresh_phone.js` — a first visit by touch (both planners, 390 x 844, 360 x 640 and 320 x 568): 16 px boxes in every section and setup step, Explore
  waiting with its reason, Enter on every missing answer landing clear of the bars with the focus on its control, the tiles' counts, a scroll and a tap on an
  unset slider, the setup's rows and the height of its long steps, no counts and a working Explore on an old plan, at 740 x 360 Enter on every box, and the setup by touch: the back gesture through its steps, the way back from the loans, the pension boxes, the match line and
  which Social Security amount was entered. `HEIGHTS=1` prints the step heights.
- A blank first visit (fresh start PR 2), both planners: `test_fresh_first_visit.js` (at 390 and 1280 px every setup question left open alone, on a household that uses it: no result in
  the page, on `window`, in print, CSV or the assistant tools, then answered from its row; results taken back by an undo with every job pending, and brought back by a redo;
  what is stored and when, two tabs, Start over, an unreadable save, an old plan with nothing new, one name for the five renamed boxes in the setup, the list, the sidebar and its search, Canada's CSV line about a left-out pension), `test_fresh_setup.js` (a couple through the six steps, with the keyboard
  and with taps, to the verdict and the two lines under it) and `test_fresh_example.js` (the example from a blank, a half-answered and a finished plan: state, history and stored text
  as they were; the landing page's 49 of 59). They share `tests/helpers/fresh-page.js` and run without the example start. Vitest, both projects:
  `tests/unit/shared/fresh-start-pr2.test.js` (typical amounts, the assumption list, the example household) and `fresh-start-verdicts.test.js` (five invented
  households in each country: the setup's answers alone give the full plan's verdict word, one named exception).
- `tests/example_start.js` (plain Node, a guard): every browser check starts on the example plan or is on the list of those that do not.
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
- `test_money_entry.js` (root Playwright, both planners, in `npm run test:ui`) — dollar boxes by real clicks, taps and keystrokes: a click or tap then
  typing replaces the amount, a second click or tap places the caret, `120k` / `1.5m`, commas, cents, paste, the caret in the middle of an amount, and the
  wizard's copy of a box (whose value reaches the sidebar field). `tests/unit/shared/money-text.test.js` (Vitest) holds the parser's cases.
- `test_input_checks.js` (root Playwright, both planners, in `npm run test:ui`) — refused and empty boxes (a term of 360, an empty or early start age), their
  notes, and importing a file: opened from the example card with Undo, added to the list later, repaired numbers listed, a bad file leaving the
  example card; and the contrast of the panel's links in both themes. `tests/unit/shared/example-values.test.js` (Vitest) holds which example values are left; `tests/unit/shared/field-limits.test.js` (Vitest) holds `typedProblem`, `repairNumbers` and `readPlanFile`.
- `test_input_rail.js` (root Playwright, both planners, above 820 px, in `npm run test:ui`; input rail PR 2; in `SHOW_ALL_OFF`,
  so it runs against the real section filter; it replaced `test_mobile_category_rail.js` with `test_phone_inputs.js`) — numbered
  checks 1-26: the rail's twelve buttons in order (the eleven sections, then Layout) with their ARIA and no leftover of the pills, tabs or collapse buttons; each
  section's groups and their order (literal tables per planner) and that opening a section displays exactly those; the
  lone-group rule with nothing saved for it; close (the ×, the open item) and reopen changing `.content`'s width; focus; the
  chart redraw after a close and an open, also under reduced motion; the rail's colours and contrast in both themes; the
  tooltip; the saved `.layout` key, the legacy collapsed key and bad values; Ctrl+B; every jump to a field through
  `revealField` from every other section (the review walk, a nested Spending-change field, the goal answers, the unusual
  links, the US claiming and Roth links, with the panel closed too); search (matches from every section, the first-match
  scroll moving the panel and not the page, a rail click clearing the query); example mode (the search box, sections and
  Ctrl+B do not end it, a plan field does); the undo toast's "Changed in …" sentence; sticky by `page.mouse.wheel` (the rail,
  the panel, the status bar over the results only, panel open and closed); the rail's fit at 640, 600 and 560 px of height;
  the tiles' one-row switch; the scroll compensation in the docked panel; the US filing choice on one line; no overflow; a saved one-group section
  and the Ctrl+B reopen open the lone group (23); a section with nothing to show, Survivor for a single person: no rail
  button, Profile in its place on a change, a reload and Ctrl+B, the button back for a couple (24); a reload keeps the
  scroll position, `history.scrollRestoration` `auto` (25); a render, a resize and a viewport scroll above 820 px do not
  write `--phone-bar-h` (26; it reads the bar's container, `#dashBar.hidden`, since PR B).
- `test_autofill_bar.js` (root Playwright, both planners at 915x412 with an Android user agent, in `npm run test:ui`) — the typed fields are search boxes on
  Android (type, keypad, role, same look as the desktop's), still write the state (comma as point, stray letters, minus, money, names, added list rows), and stay number boxes on a desktop.
- `test_phone_inputs.js` (root Playwright, both planners at 390x844, checks 13-15 also at 320 and 375 px, in `npm run test:ui`; input rail PR 2, phone clean-up; in `SHOW_ALL_OFF`)
  — numbered checks 1-17: a first visit lands on the dashboard; "Edit inputs" opens the grid (eleven tiles, rows of 4, 4 and 3, the displayed ones by `getClientRects()`: the
  CSS-hidden Layout button is still in the query; no `<main>`); a tile shows its section; the back path by the buttons and by the system back gesture (`page.goBack()`), a
  reload on a section screen (detected by a marker, so `history.go(0)` would fail it), the sticky stack by wheel on a long
  section (the status bar, the section header, the search bar); a jump from the dashboard and the review walk crossing
  sections; the bottom edge (the toasts above the button, the button hidden under the review pill and the keyboard); the
  scroll compensation; crossing 820 px in both directions (`history.scrollRestoration` `manual` under, `auto` above; no
  tile `aria-expanded` on the grid); no overflow on the dashboard, the grid and each of the eleven section screens (the Layout screen: `test_card_layout.js`
  15); a
  single person has no Survivor tile, and becoming single on the Survivor screen goes back to the grid (11); a search
  query left typed is cleared by the back arrow to the grid and by a tile tap (12); there is no "Change assumptions" button
  (1); the example card's two actions stay inside the card's content box at 320, 375 and 390 px on the dashboard and a
  section screen and are 38 px or taller, and stay on one line at 1280 px (13); "‹ All sections" and the grid's
  "‹ Results" are labelled, 38 px or taller, inside the header at 320 and 390 px, every section's name fits, and the header
  has no Results button (14); the section bar (15): a) its place, 44 px buttons and labels, no Previous on Profile, no Next on
  the last tile (Scenarios: checks 15a and 17 pick the tiles by `!b.hidden && b.dataset.cat !== 'layout'`), not on the dashboard, the grid or at 1280 px, `--phone-bar-h` its measured height; b) three Nexts from
  Profile reach Spending with the window at the top, the name focused and no history entry, one back the grid, another the
  dashboard; c) hidden under the keyboard (the panel's bottom space unchanged, also at 390x480, a keyboard-resized layout viewport) and the review pill and at 667x375, the toasts
  above it; d) the order follows the household (no Survivor for a single person, the labels repainted without a screen
  change); e) Next clears a typed query; f) the last field of Spending clears the bar; g) Results goes to the dashboard,
  trims the history and clears a query; h) at 320 px the header, the bar and every field stay inside the panel; in a touch context (`hasTouch`, `pointer:coarse`)
  every info button and estimate tick on the Income screen has a hit area of at least 32x26 reaching above and to both
  sides, not below, a tap at the top edge of a field's input focuses it, and on no section screen does a hit area cover
  another control's own box, also with the US Rule-of-55 labels forced to wrap as on CI (16); every nested group heading is 38 px or taller (17).
  Check 7 opens the ⋯ menu (`#topbarMoreBtn`) before Reset (phone first screen A1); since PR B it measures the toasts against
  the bar's container `#dashBar` and asserts `#exploreBtn` displayed exactly when `#editInputsBtn` is (the keyboard, the review pill).
- `test_phone_first_screen.js` (root Playwright, both planners, in `npm run test:ui`; phone first-screen declutter, PR A; in
  `SHOW_ALL_OFF`, since it tests the real first visit; not in `HOLD_OFF`) — `checkN(browser, file)` functions on shared helpers
  (`openPhone`, `endExample`, `settle`, `until`, `shown`, `rect`, `overflow`, `inside`, `openMenu`). Check 1 (A1, the top bar):
  at 390 and 320 px the bar is one row (64 px or less), ⋯ 44×44 with `aria-haspopup="menu"`, Undo in the bar (`#undoDd` a child
  of `.topbar`), the menu's buttons and the save status not displayed, the title one line with its badge inside (1.1); the open
  menu's `role="menu"`, its items in visual order, 44 px and inside the window, the first focused, ArrowDown / ArrowUp (wrapping)
  and Escape (1.2); each item does its job and closes the menu (theme, Future and Real dollars against `#viewCaption` and
  `#retireAssets`, Reset's confirm, Print, an Export CSV download, Get started and the focus back on ⋯), and a scripted theme
  click with the menu closed leaves a typed field focused (1.3); a phone-screen change, a tap outside and Tab close it, and a
  real tap on Print report still lands (1.4); in example mode no Get started (1.5); Undo in the bar undoes (1.6); crossing to
  1280 px gives back the desktop's children order, roles and displayed set, and a 1280 px load has them untouched (1.7); no
  overflow and the menu inside at 320, 360, 375, 390, 600 and 768 px (1.8); the Undo panel inside the window at 320, 360, 375,
  600 and 768 px (1.9); at 667×375 the menu fits and its last item scrolls into view and takes a tap (1.10). Every page the
  script opens asserts it had no page errors before it closes (`closePage`). Check 2 (A2, A3, the verdict first; every read of
  the verdict or the bar's visibility after `__test_flushRender()` and `__test_flushVerdictHist()`, the bar's computed
  visibility waited for, since it switches at the end of a 0.2 s fade): at scroll 0 the bar has `verdict-in-view` and is
  hidden, the verdict word's top 110 px or less (2.1); the bar's bottom margin is minus its `offsetHeight` (2.2); wheeled past
  the verdict the bar shows at the top, wheeled back it hides (2.3); with the verdict's bottom 1 px below the bar's height the
  bar's class changes at most once over 30 frames, and the phone's root margin is the bar alone (`verdict-in-view` set at the
  bar's height + 1, absent at − 1) (2.4); a tap on the shown bar lands the tiles in the window (2.5); on a
  section screen the bar is shown with its 8 px margin and the sticky header under it (2.6); `#planVerdictRetire` reads
  "Retire at A · B", single "Retire at A", displayed only while the verdict is collapsed (2.7); at 320×640
  the verdict word's top 110 px or less (2.8); at 1280 no such line, the desktop margin, and the root margin
  counts the stuck top bar (the verdict 1 px under the top bar and the bar hides it, 1 px under the top bar only shows it)
  (2.9); back from a section the bar's opacity is 0 in the first frame (2.10); the inputs view set by hand keeps the bar in
  flow and shown (2.11); the verdict word 27.2 px in `--green`, and with `data-verdict` set by hand each verdict's word in its
  variable (`--green`, `--amber-text`, `--red`) with a contrast of 3:1 or more, in both themes (the two passes asserted to be
  different themes), 32 px in the status colour at 1280 (2.12); Results and the back gesture from the longest section scrolled 900 land at scroll 0 with the
  verdict first and the bar hidden, then shown once scrolled past (2.13); the status bar tap from a scrolled section lands on
  the tiles (2.14). Check 3 (A4, the goals pop-up; at 390 after `endExample` unless said): the chips not displayed on the
  dashboard, `#goalsEditRow` displayed, "Pick your goals ✎" 38 px or taller (3.1); "Goals ✎" opens `#goalsDialog`
  (`role="dialog"`, `aria-modal="true"`), inside the window at 320, 375 and 390 with no overflow, the chip box in
  `#goalsDialogBody`, the focus in it and kept there after (chips + 2) Tabs (3.2); a chip in it adds `spend`, its answer shows,
  the button reads "Goals ✎" (3.3); Escape (the focus back on the button, the box back in the card), the overlay and × close it
  (3.4); under a market scenario every chip disabled, the focus on × and kept there by Tab, a DOM click changes nothing (3.5);
  single: no survivor chip (3.6); example mode: no row (3.7); crossing to 1280 with it open closes it and the card has its chips,
  and a 1280 load shows the chips and no row (3.8); the button 13.12 px, smaller than the verdict word, ending in ✎ U+FE0E (3.9);
  three goals chosen in it: three one-line answers (content height under 1.5 line heights), each question `role="button"`
  `aria-expanded="false"`, no chevron; a tap on the second answer's text opens it, a render keeps it open, a second tap folds it;
  the chart's top at scroll 0 is printed, not asserted (it reaches the window only with Tasks 4-5) (3.10); a collapse made at 1280
  does not lock the phone (one line each, a tap opens one) and is still on back at 1280, with no phone toggle left (3.11).
  Checks 4.x (A5, "Fill these in next" in one line): at 390 the list, "Show more" and "Everything else" are not displayed, the card is
  90 px or less and the head text is a collapsed button (4.1); a tap opens and closes the list (4.2); Enter opens, Space closes (4.3);
  Review → starts the walk with the list shut (4.4); the head is one line reading "Fill in next (N of M)" before " · Review →" with
  Review → inside the window at 390, 360 and 320, no chevron, and a collapse saved at 1280 does not lock the phone (4.5); at 1280
  the list shows with no click and the head text has no role or tabindex (4.6); with nothing ranked the head is hidden and the list's
  line shows (`data-none`, 4.7). `test_guidance.js` taps `#guidanceHeadText` before its phone "Show N more" click.
  Checks 5.x (A6, the metric tiles; at 390 after `endExample` unless said): the two tiles in one row, `.metrics-primary` 200 px or
  less, the same height; a closed tile hides its sub line; each kicker `font-size:0` with its `::before` (the `data-short` name) not, its
  `textContent` the full name; each tile's `::after` "▾" (5.1); a tap on `#lastsTo` opens `#metricDetail` under the row with the full kicker and the
  sub line, and moves no tile, also after `__test_flushRender()` (5.2); a click inside keeps it open (5.3); the other tile opens and this one closes with
  its line back, a second tap closes (5.4); Enter opens, Space closes (5.5); no overflow at 320, 360, 375 and 390 (5.6); a 1280 load has no
  detail and a click opens nothing, and crossing to 1280 closes an open one (5.7); the rule-of-thumb nest egg shows whole, with its rate box, in More results (5.8).
  Checks 6.x (A7, the chart card; at 390 after `endExample` unless said): `#chartOptionsBtn` displayed, 38 px or taller, "Chart
  options ▾", `aria-expanded="false"`, the chevron not displayed, the four view buttons on one top, `#projectionSubToggle`,
  `#chartLogScaleRow` and `#chartXAxisRow` not displayed (6.1); a click shows them ("▴"), a second hides them (6.2); Historical
  works folded (6.3); `#chartSub` one line (under 1.6 line heights; whether it is cut prints as info), a tap opens it (`chart-sub-open`, `aria-expanded`, taller), a second folds it (6.4);
  the expanded view shows the chevron and the options open, closing it folds them (6.5); a reload after opening starts folded
  (6.6); at 1280 neither button, every row shown, the subtitle `white-space:normal` with no role (6.7); at 600×844, 768×1024 and
  667×375 the subtitle one line, `#chartExpandBtn` and `#chartOptionsBtn` inside the window, no overflow (6.8); at 390 the four view
  buttons share one top, `more-right` is set exactly when the toggle overflows, its right edge is inside the window with no
  overflow (whether it fits prints as info: CI's fonts are wider), at 320 it scrolls with `more-right`, and Cash flow scrolled into view is inside it with the
  class gone (6.9); with 2× pixels, at 390 `__test_chartPads()`: for the projection, historical (its record tagged `view: 'hist'`,
  so it redrew), Monte Carlo and cash flow views `l` is the widest drawn label + 13 measured in the page, under 66, and `r` 10
  (`l` prints as info), `.chart-wrap` 8 px into the card's padding each side; at 1280 every
  pad `{ l: 66, r: 18, t: 16, b: 40 }` and the wrap's margins 0 (6.10); at 1280 the options start folded and a press shows them (6.7, 6.11). Check 7 (the sum of Tasks 1-6): at 390×844 after `endExample`, with no goal and with three, the verdict word's top is 110 px or less and `#mainChartCard`'s top is inside the window; at 320×640 the word's top, the title and the disclaimer strip (one line, height under 1.5 line heights) each asserted on its own, the measured tops printed as `info` lines (7.1); no page overflow and the ⋯, Undo, the expand button, Goals and the four tiles inside the window at 320×640, 320, 360, 375, 390, 600×844, 768×1024 and 667×375, in example mode and after `endExample` (7.2); at 1280×900 the top bar children in the desktop order and the same controls displayed as at load, no ⋯, the chips in the card, three full tiles (kickers not 0px), `#chartOptionsBtn` displayed (7.3; the desktop bar is not asserted to be one row, it wraps on some fonts, its rects are printed).
  Checks 8.x (PR B's B1, the two-button bar and the Explore screen; two helpers, `screenIs(page, s)` waits on
  `__test_inputSection().phone` and `entryIs(page, s)` on `history.state.fp`, asserted only on a path made by the screens' own
  buttons and the back gesture; `tiles(page)` reads `#exploreTiles .explore-tile`): at 390 and 320×844 after `endExample`,
  `#dashBar` displayed, `#editInputsBtn` and `#exploreBtn` on one top, widths within 1 px, 44 px or taller, inside the window,
  each label on one line and not cut (the label's width and the room left print as info), `--phone-bar-h` measured from
  `#dashBar` (8.1); Explore shows its screen, `data-phone-screen="explore"`, the entry `{ fp: 'explore', depth: 1 }`,
  `#exploreScreen` displayed and not `main`, `#dashBar` or the rail, the focus on `#exploreTitle`, "‹ Results" 38 px or taller,
  scroll 0, no overflow (8.2); "‹ Results" back to the dashboard and its entry, the focus on `#exploreBtn` (8.3); on a fresh page
  the back gesture from Explore (the dashboard entry, `depth` 0, the focus on `#exploreBtn`), then a second round by the buttons leaves `history.length`
  unchanged (8.4); the review walk's pill, back on the dashboard, hides `#dashBar` (`hidden`) and both buttons, its close shows
  them (8.5); on Explore a crossing to 1280 shows `main` and not the screen or the bar (`#dashBar.hidden`), back at 390 the
  dashboard with the bar; a 1280 load has an empty `#exploreTiles` and no bar (8.6).
  Checks 9.x (PR B's B2, Explore's tiles; `clickTile` clicks a dimmed tile with `force`, since Playwright counts `aria-disabled` as
  not enabled): after `endExample`, the tile keys in order (US eleven, Canada nine: no claiming card or plan optimizer; no Layout tile, the addendum's E5), each card
  tile dimmed exactly when its card's `hidden` is set and a dimmed tile's line its `data-card-when`, the names (Goals, Fill these in
  next, the bracket search per country, Methodology & assumptions last), two columns, at most two a row, 44 px or taller, inside the window, no
  overflow at 390 and 320 (9.1); the lines (the cash flow diagram, the timeline table, "Pick what you want answered", "N of M
  estimated") (9.2); the dimmed overlay tile (`aria-disabled`) changes nothing on a tap and keeps the focus, and
  the Market scenario tile's accessible name is its name alone, its description its line (9.3); the ladder's real checkbox
  clicked while Explore shows: the bracket search's tile follows `#rothOptimizerCard.hidden`, still Explore, the focus kept (9.3b);
  the Goals tile's pop-up over Explore, a chip and Escape: still Explore, the focus on the tile, its line "1 chosen", and back (9.4);
  a card tile (the cash flow diagram: the card screen and its entry, the card open off the shelf, displayed, not flashed,
  `#cardScreenTitle` focused, and `#cardBackBtn` back to Explore with the focus on the tile; the timeline table the same) (9.5,
  retargeted by the addendum: before it a tile went to the dashboard, scrolled and flashed); Fill these in next: the card screen,
  `data-open`, the list displayed, `#cardScreenTitle` ("Fill these in next") focused, back on Explore the focus on the `fill`
  tile (9.6, retargeted the same way); a card the person hid by the preference (the cash flow diagram) is still a tile, its tap shows it on the card screen,
  back on Explore `cards.hidden` still holds it and the card is closed, and on the dashboard it is not displayed (9.7, E6); two scenarios compared
  (saved and checked through the DOM) and the overlay hidden by the preference: its tile opens its card screen, displayed, and
  the overlay draw count goes up, then un-compared the overlay and the comparison are absent again (9.7b); Market scenario
  pinned and hidden by the hooks, shown from Explore and left: closed (9.7c); the pop-up
  crossing to 1280 closes, back at 390 the dashboard (9.8); in example mode Goals and Fill these in next are dimmed ("Once you
  enter your numbers") and a tap opens nothing; a goal then Reset from the ⋯ menu while Explore shows: still Explore, the Goals
  line back to "Pick what you want answered" (9.9).
  Checks 10.x (PR B's B2.4 as narrowed by the addendum's E5: Layout is not on the phone): the grid's displayed tiles are the
  eleven sections in rows of 4, 4 and 3, no Layout, no overflow, and `#gridBackBtn` back to the dashboard entry (10.1); Explore
  has no `layout` tile (10.2'); Income from the grid reads "‹ All sections" and goes back to the grid, and Scenarios, the last
  tile, has no Next (10.6); at 1280 the rail's Layout item is displayed and opens `#layoutList` in the docked panel (10.7); on a
  fresh page a jump to a Spending field (`__test_revealField`) while Explore shows: the Spending screen (depth 2, "‹ Explore"),
  whose back returns to Explore (depth 1) with the focus on `#exploreTitle`, `.panel-back-name` at `#panelBackBtn`'s font size (10.8). Check 11 (B2, D11, the tool shelf leaves the
  phone; one page at 390): no `.content > .tool-shelf` and no closed shelf card displayed, the main chart, the timeline table
  and More results displayed (11.1); `__test_revealCard('marketScenarioCard')` opens it, displayed, off the shelf (11.2); closed
  by a click on its summary it is not displayed and the focus goes to `#exploreBtn`; closed by script with the focus on the
  verdict's toggle, the focus stays; Explore still lists it and its tile opens it again, on its card screen (then `#cardBackBtn`
  and "‹ Results" back to the dashboard) (11.3); a pinned shelf card, closed, is
  displayed on the dashboard (11.4); at 1280 the shelf and its closed tiles are displayed (11.5); with `#dashBar` hidden by the
  on-screen keyboard (a mocked `visualViewport` height, as `test_phone_inputs.js` check 7), a card closed by its summary gives
  the focus to `#planVerdict .banner-toggle` (11.6). Check 12 (B2, the sweep; 12.1 and 12.2 on one page, widths 320×640, 360, 375,
  390, 600×844, 768×1024 and 667×375): at 390×844 after `endExample` the verdict word's top is 110 or less and `#mainChartCard`'s
  top is inside the window, and at the page's end the last displayed child of `.content` clears `#dashBar`'s top (12.1); no
  overflow on the dashboard and on Explore at each width, every tile inside the window and `#exploreBackBtn` displayed, the last
  tile Methodology & assumptions, and at 667×375 the last tile scrolls into view and `elementFromPoint` at its centre is the tile (12.2); at 1280×900 `#dashBar`,
  `#exploreBtn` and `#exploreScreen` are not displayed, the shelf and the rail's Layout item are, and `#exploreTiles` is empty (12.3).
  Checks 13.x (the addendum, E1-E4: a card opens on its own screen from Explore; one page at 390 after `endExample`, a fresh
  page in example mode for 13.12 and 13.3, one at 320×844 for 13.8): the Cash flow diagram tile shows the card screen, its entry `{ fp: 'card', depth:
  2 }`, the card open and displayed with `#sankeyPhoneBtn`, `#cardScreenHead` displayed and `#cardScreenTitle` the tile's name,
  no other child of `.content` displayed (not the verdict, the headline tiles or the main chart), nor
  `#planStatusBar`, `#dashBar` displayed, at scroll 0, the focus on `#cardScreenTitle`, no overflow (13.1); `#cardBackBtn`: Explore and its entry, the
  focus on the tile, the card closed and not displayed, no `.phone-card-shown` (13.2); the back gesture twice from Market
  scenario's screen: Explore (the focus on its tile), then the dashboard, `history.length` the same after a second round (13.3);
  the forward gesture twice: Explore, then the stale card entry is skipped (`history.back()`) and Explore and its entry stay,
  and back gives the dashboard (13.3b);
  Market scenario's two canvases drawn at their displayed width (wider than 200 px; `canvas.width` the rounded or truncated
  `max(200, width) * min(2, dpr)`) (13.4); the timeline table alone on its screen and still displayed on the dashboard after
  "‹ Explore" and "‹ Results", and a pinned Methodology the same (13.5); Fill these in next: `#guidanceCard` and its list
  displayed, `#guidanceHeadText` displayed with no `role`, `tabindex`, `aria-expanded` or `aria-controls` there, a click and an
  Enter (a dispatched `keydown`) leave `data-open` and the list displayed, and back on the dashboard the head is a toggle again
  (`role="button"`, `tabindex="0"`, `aria-expanded="true"`, `aria-controls="guidanceList"`) (13.6); a card closed by
  its own summary on its screen goes to Explore and its entry (13.7); at 320×844 the plan optimizer's (US) / Market scenario's
  (Canada) screen has no overflow, `#cardBackBtn` and `#cardScreenTitle` on one line (vertical centres within 2 px; the button is
  taller than the title) and the title not cut or ellipsised, and on the Methodology screen (taller than the window: the US
  plan optimizer's card is not) a `page.mouse.wheel(0, 1500)` leaves the head at its sticky offset (13.8); a jump to a field
  from the Fill screen: the section screen (depth 2, the card's entry replaced), "‹ Explore" back to Explore and its entry,
  and again with Results: the dashboard, depth 0, the focus on `#exploreBtn` (13.9); the ladder switched off by a scripted click on the bracket search's
  screen: Explore (13.10); widening to 1280 on the card screen: the card closed and `scrollY` unchanged from right after the
  crossing to after it settles (no `keepInView` scroll), `#cardScreenHead` not displayed, no `.phone-card-shown`, the shelf
  displayed, and back at 390 the dashboard (13.11); in the example `#exampleBanner` is displayed on the dashboard and on
  the card screen (13.12).
  Checks 14.x (owner's phone feedback, 2026-12-21; one page at 390 after `endExample`): on Methodology's card screen `#dashBar`
  and both its buttons are displayed, `--phone-bar-h` is measured from it, and at the page's end the card clears the bar's top
  (14.1); its Explore goes back to Explore (`{ fp: 'explore', depth: 1 }`), the focus on the card's tile, the card closed, and
  the back gesture to the dashboard (14.2); its Edit inputs shows the grid on `{ fp: 'grid', depth: 2 }` with the card closed,
  a section from it is depth 3, "‹ All sections" back to the grid (depth 2), Results the dashboard and its entry, and the back
  gesture from such a grid Explore, then "‹ Results" the dashboard, and that grid's own "‹ Results" the dashboard (depth 0,
  the focus on `#editInputsBtn`) (14.3); Methodology pinned on its card screen is open and
  displayed on the dashboard, and its pin there unpins it: closed, not displayed, the focus on `#exploreBtn`, and Explore
  still lists it (14.4); pinned then unpinned on its card screen it stays open and displayed there, and "‹ Explore" closes it
  (14.5); after a crossing to 1280 and back from the card screen, a `revealField('spending')` from the dashboard, then
  "‹ All sections" gives the grid and its entry (not Explore: the `over` field) and "‹ Results" the dashboard (14.6).
  Checks 15.x (owner's pick, 2026-12-21: ↑ ↓ beside each pin; one page at 390 after `endExample`, pins made on the card
  screens): one card pinned shows no ↑ ↓ (15.1); two pinned (Methodology, then the cash flow diagram) both show them in pin
  order, the first's ↑ and the last's ↓ `aria-disabled`, the ↑ labelled "Move … up", ↑, ↓ and the pin one row left to right,
  38 px, inside the card, the summary's text clear of ↑, no overflow, and the other card's `hidden` set and cleared by a
  script (a renderer's write, no render) takes Methodology's pair away and back (15.2); ↓ moves Methodology below with the focus kept on
  it (now `aria-disabled`), a forced tap on a disabled one changes nothing, ↑ moves it back (15.3); the order survives a
  reload (15.4); none displayed on the card screen or at 1280 (15.5); at 320 the main chart pinned too shows its pair with
  every head button inside the window and no overflow, and none of its pair displayed while it is expanded (15.6); unpinned back to one: none (15.7).
  `test_cash_flow_chart.js` opens Chart options (`openChartOptions`, which waits out the redraw it schedules) after its phone
  pages' Cash flow click, and its `barPoint` reads the chart's pads from `__test_chartPads()`.
- `test_chart_fullscreen.js` (root Playwright, both planners, touch at 390x844 and 915x412): the expanded view's Key and Notes, their
  phone defaults, the double-tap and its restore, closing from the bare chart, the drawn icons; the touch readout at six places
  across the plot (inside the chart, clear of the finger and the marked bar, gone on release), after a tap, a second finger and a
  page scroll; the mark no taller than its bar; the phone's folding Key and the head's buttons at the right. `SHOTS_DIR=<dir>` saves screenshots.
- `test_chart_lines.js` (root Playwright, both planners at 390 and 1280 px): the retirement markers in the projection, historical and
  Monte Carlo views (58 and 60: labels off both lines and each other; the same date: one "Both retire"; next to the axis: two rows), the
  key's words, order and swatches, the dashes, the line-end labels (desktop only), the readout's order, a shift cut short by a limit;
  "Savings run out" (W5: at the tile's age, three labels apart, on ±1 / ±3 yr and CAGR only, none when the savings last;
  CAGR keeps the plan's age where the rounded line's differs; Canada's "Available savings run out" with money locked in; one age with a
  retirement, both lines show).
- `test_result_cards.js` (root Playwright, both planners, in `npm run test:ui`; input rail PR 3a; runs under the show-all preload) —
  numbered checks: the registry ids in order (eleven in the US, nine in Canada) and `#timelineTableCard` (1); the default page at
  1400x900, `placed` equal to the ids, every closed tool in one `.tool-shelf`, the bracket search shown by its real checkbox (2);
  the tiles, each no taller than a bound computed from its own padding, a two-line title and a two-line state line (so a wider
  font does not fail it), narrower than half of `.content`, with its line shown, at most two rows (3); a tile opened by a click
  leaves the shelf for the place right after it, full width, with the Cash flow diagram's paths drawn, and returns when closed
  (4); the same when opened by a script (5); the claiming tile's dynamic line (US) and every static line (6); a goal answer's
  link and the disclaimer link land open, out of the shelf, below the status bar once the smooth scroll has moved and settled,
  the disclaimer link flashing the limitations callout, and on a phone `__test_revealCard` from a section screen (7); focus kept
  on a tile's summary through the move (8); every tool open: no shelf displayed and only the grid's 12 px gap (9); 390x844: no
  `.content > .tool-shelf` and no closed shelf card displayed (its cards are on Explore) and no horizontal overflow (10); in light and dark, the text links of the opening
  page and the open Methodology card at 4.5:1 or more, `color-scheme` the theme's, and light in print from dark mode, the report's table headings black and not sticky (12); no page errors.
- `test_card_columns.js` (root Playwright, both planners, in `npm run test:ui`; input rail PR 4) — the dashboard's columns with a real
  mouse: the grip (beside a full card, into a stack, Esc), the edges (width, a chart's height), the grip's arrow keys, a placed tool kept and
  reopened by a reload, back to the shelf, the column buttons, narrower windows and the phone, bad saved values.
- `tests/unit/shared/card-bands.test.js` (Vitest) — `buildBands` and `resizeTrack`, the pure part of the columns.
- `test_card_layout.js` (root Playwright, both planners, in `npm run test:ui`; input rail PR 3b; in `SHOW_ALL_OFF`, since it tests the real
  sections) — numbered checks as the plan's: the Layout item (twelve rail buttons at 1400 px, the list shown in place of the fields, a reload reopening it,
  Ctrl+B reopening the last input section, never Layout) (1); the rows in page order, the cards that cannot hide, the absent ones greyed (2);
  hide by the hook and the list, saved under `<storageKey>.layout`, kept by a reload (3); a hidden card stops drawing (the Cash flow
  diagram's SVG, the claiming card's search count in the US, the overlay's draw count) while `hidden` stays right (4); pins from the list and
  a header in step, overlapping no other button, a closed tile carrying none (the closed-tile list is asserted not empty), the header pin
  scrolling its card below the status bar (5); Up and Down with the focus kept (6); sizes: Half side by side only while `.content` is at
  least 880 px, the main chart's canvas redrawn at its wrap's width after each width change, three heights with the canvas following
  (7); the expanded chart and the Sankey full screen covering the window with a pinned Half card (8); a hidden card a goal answer links to
  shown for good (9); Reset layout (10); not the plan: no undo entry, nothing under the autosave key, the example banner kept (11; the
  plan side is read once the autosave's 250 ms debounce has landed, or a late save would rewrite the text after the first read); bad
  saved values (12); the scroll compensation docked and on the phone (13); the tooltip line (14); 390x844: eleven grid tiles (rows of 4, 4 and 3, no Layout) and no Layout
  tile on Explore, the Layout screen reached by `__test_openSection('layout')` and `__test_phoneScreen('section')` (Layout is not
  on the phone; its phone-only code is still checked: Results, no Previous or Next, no size selects, the phone intro), no overflow (15).
- `tests/helpers/show-all-sections.js` (a preload, not a test) — wraps Playwright's `launch` so every context a script opens
  sets `globalThis.__testShowAllSections = true` before the page runs: every input section is displayed while the panel is
  open, the undo toast names no section, and at 820 px and under a first visit starts on the inputs view and a resize does
  not switch to the dashboard (inputs-and-ui.md, "The test global"). Preloaded by `tests/ui_scripts.js` into every root
  script but its `SHOW_ALL_OFF` ones; required at the top of `tests/snapshot_ui.js`, `conversion_refine.js`, `deductions.js`,
  `oas_recovery.js` and `survivor_symmetry.js`.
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
  bucket mode trims in an up year and never in a down year, that `bondYears` 0 holds nothing, `refillBondReserve` with `taxable: false` (order, caps, never a taxable sale), and the surplus-year refill (its US household
  runs under the retire-now build switch, bond reserve Step 4: its ladder is built over years 0-3).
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
  add-as-you-go lists, income streams, one-time income, inherited accounts, self-employment, the plan optimizer card, the input rail and the phone's screens, info bubbles, ...). `tests/ui_scripts.js` runs every root `test_*.js` (found by name, two
  at a time; a script that asserts a wall-clock limit would go in the `SERIAL` set and run alone afterwards, none does now) and fails if any fails: `npm run
  test:ui` (builds first, about 2½ minutes); CI splits it over three jobs. Run one with `node test_foo.js`. The runner preloads
  `tests/helpers/hold-guidance.js` (`node -r`) into every script but its `HOLD_OFF` ones (`test_guidance.js`,
  `test_guidance_answers.js`, `test_part_year_retirement.js` and two `test_fresh_*.js`, whose checks are about the jobs themselves): it wraps Playwright's `launch` so every context the
  script opens sets `globalThis.__testHoldGuidance = true` before the page runs, and the two guidance jobs wait for the script's
  `__test_flushGuidance()` instead of running on their timers. In the same way it preloads `tests/helpers/show-all-sections.js` into every script but its `SHOW_ALL_OFF` ones (`test_input_rail.js`, `test_phone_inputs.js`, `test_card_layout.js`, `test_phone_first_screen.js` and six `test_fresh_*.js`, which test the real section filter and the phone's real start): every input section is displayed, so a fill or click on a field outside the open section does not wait its 30 s timeout; a single-script run of any other root script needs `node -r ./tests/helpers/show-all-sections.js test_foo.js`. A script that fails with a 30 s timeout on a sidebar field is fixed in the script, not by adding it to `SHOW_ALL_OFF`. The runner also preloads `tests/helpers/check-state-writes.js` into every
  script (the `HOLD_OFF` ones too): it sets `globalThis.__testCheckStateWrites = true` in each context, so the edit module's
  `absorbOutsideWrites` logs and throws `state written outside applyEdit: <keys>` (after absorbing it), counts the keys, and writes
  `$STATE_WRITES_DIR/<script>.json`; after the run the runner prints `state writes outside applyEdit:` with one line
  per key (total and scripts). A script whose report lists any key (or has none) fails even with exit code 0 (`verdict` in `tests/ui_scripts.js`; `tests/state_writes_runner.js` (in the `npm test` guards group) checks the rule). A single-script run (`node test_foo.js`) is not held; every
  script passes both ways. The root scripts write the state through `window.__test_editState(fn)` (`applyEdit('Test edit', fn, { record: false })`); `test_undo_history.js`'s `writeOutside` pages opt out of the check with `open(..., { outsideWrites: true })`. Detection timing: a direct write is caught only at the next render or edit-module call, so one made just before the page exits goes undetected; a direct write while a merge entry or a group (the wizard) is open joins it and is not flagged. The `tests/*.js` Playwright checks are not under the runtime check. New `test_undo_history.js` cases (undo PR 4): the MCP tool (one entry, three keys, four keys with `and 1 more`, a clamp joining its entry, a call while typing, a call that changes nothing, a plan start key, a call with nothing accepted), `__test_editState` (alone and joining an open entry), the load and comparison hooks, and the mobile case with the longest (MCP) label.
  `test_result_cache.js` (both planners) freezes every cached simulation result (`window.__test_freezeSimResults`), visits every view, dollar display, path count and card, and asserts no page error (no caller writes to a cached result) and a stable Monte Carlo success figure across view, card and slider round trips (flushing the deferred render after the slider).
  `test_first_screen.js` (both planners; UI series PR 2, US V255, Canada V120) checks the first screen: the example card's
  household line, the guidance card hidden until the first recorded edit (a click-only sidebar button and the withdrawal-rate
  box end it; Reset does not, and saves nothing), the two tiles in one row at 1440 px on the card surface with colour only
  on a status figure (light and dark), the status bar hidden while the verdict shows and shown over the content column only
  once it scrolls behind the bar (real `page.mouse.wheel` scrolls; the docked panel lined up at the top and not moved; at 2000 px;
  the panel closed is `test_input_rail.js` check 19), the two tiles in one row at 1000 px, and at 390x844 the card, the tiles in one row (phone first-screen A6), the bar visible on the section
  screen (the show-all start; the phone's dashboard hides it while the verdict shows: `test_phone_first_screen.js` check 2) and
  no overflow.
  `test_plan_verdict.js` (both planners) checks the plan verdict card: the word and its colour attribute, that the spending
  room is the edge of what lasts (base + room lasts, base + room + 1000 does not), the Short sentence, the unfixable case
  (US, no gauge), the retirement ages wording, the guardrails sentence (and the bar's guardrail text), the historical line and
  the status bar, a market scenario (no history in the verdict), the spending gauge (pin, labels, mobile width), no gauge with a
  spending tier, a plan that lasts on the home (the savings' end first, the cut that keeps the home, no room offered, the bar, the history
  line, the gauge's label; savings that come back; Canada: locked-in money), the Tight that history alone sets (feedback B4: `returnRate` 10 and `spending` 66000 give the "in an average
  market ... runs out in N of the T" sentence and `Tight (history)` in the bar, the sentence dimmed while a newer backtest is
  pending, mobile width; `returnRate` 7 gives small room with weak history, which keeps the plain sentence), the gauge pin not
  leaking from a Short plan, no `#shortfallBanner` left (the moves card replaced it), a card at its minimum that outlives the
  plan (feedback B5: Tight with the debt sentence, `debt left at end` in the bar, the moves head naming the debt with no moves,
  mobile width, and no sentence once the balance is 0), the future-dollar view and mobile width. The first-time user wording (W1-W4):
  the example's history line and nest-egg share, and the invented early retirees loaded at 390 px (Short beside a good history, a
  run-out in a working year with and without a home, the near miss at the retirement age, already retired).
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
  `test_lower_returns.js` (both planners) checks the rates at 1, 2 and 3 points less a year under the Historical and Monte Carlo rates against
  runs made in the test, that a changed plan or path count keeps no old rate, the job's own timers, an unfinished plan and 390 px;
  `tests/unit/shared/lower-returns.test.js` checks `lowerReturnSteps` itself, and that with nothing taken off it gives the views' own rates.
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
- `tests/unit/shared/chart-labels.test.js` (both projects): `planLineLabel`, `shiftLineLabel`, `placeMarkerLabels` (sides, rows, edges) and `spreadLabels`.
- `tests/unit/shared/axis-ticks.test.js` (both projects): the round chart ticks (`niceTicks` steps and the integer axis, `logTicks` decades and 1-2-5, `ageAxisTicks` in Partner B's units) and `successTone` on the 80% verdict line.
- `tests/unit/shared/history-text.test.js` (both projects): `successPercent` rounds down (0.796 is 79, 0.995 is 99, 0.29 is 29) and `failedYearsText` gives the exact count ("every one of the 70" when all ran out); `historyLine` (all, or the percent: 40 of 41 is 97), its Short sentence at and under a half (`shortButHeldUp`), and `stillWorkingAt`.
- `tests/unit/shared/comfortable-room.test.js` (both projects) — `comfortableGuess` by hand, `comfortableRoomSteps` against the word and the history rate at the figure and one step past it, null when history makes the plan Tight, and the spend answer's wording.
- `tests/bond_defaults_scan_ca.mjs` (measurement only, not in `npm test`; about 2 minutes) — 96 made-up Canadian households at 16 reserve shapes over every historical start year, both withdrawal timings, and Monte Carlo: what Canada's bond reserve defaults (V196) rest on.
- `tests/unit/shared/projection-verdict.test.js` (both projects; `comfortableThreshold` table and its edge, US only: the room steps drain to `findSpendingRoom` with one `'run'` per run, `projectionVerdict` on the draw household incl. the Comfortable edge at 330,000 vs 329,000; the word-only check agrees with the full verdict in at most 2 runs).
- `tests/unit/shared/moves.test.js` (both projects, 75 checks counted in the US; dashboard guidance PR 3) — the moves (`src/shared/core/analysis/moves.js`): `retireShiftRange` on the default couple (-7 / 15), a partner near retirement, the age-70 cap and a single person, a partner already retired (not shifted, not bounding the range) and both retired (an empty range), `retireLaterSteps` null at the cap, with nobody working or on a Comfortable plan; `firstTrueSteps`'s bisection order (8, 4, 6, 5), its null and a `known` shift that narrows it; `cutSpendingDelta` (Short: the shown cut; Tight: the smallest $500 cut reading Comfortable; null under guardrails or unfixable); `moveOutcome` and `rankMoves` on hand-built verdicts (the $500 gain floor, fixers first by room or cut, the guardrails move last or dropped, at most 4); a move's verdict under `ownPlanContextFor` equals the card's verdict once its inputs are the state (the conversions / meltdown lever and a two-year delay on the Short default); guardrail-judged moves (US 64,000, Canada 60,000: no cut move, the delay's gain in cut points); the move levers and their `when`; US only, the own plan: the kept plan for the state or an equal copy, one searched plan per new JSON held for every variant and cached (`ownPlanComputes()`), never touching `cliffPlanStore.stateComputes` or `cliffPlanCache`, equal to the plan a fresh world keeps.
- `tests/unit/shared/goal-answers.test.js` (both projects, 96 checks counted in the US; dashboard guidance PR 3) — the goal answers (`src/shared/core/analysis/goal-answers.js`) and every sentence of `src/shared/core/format/answer-text.js`: the retirement-age answer on the draw household (US only: already retired, so the range is empty) and its boundaries against `projectionWord` on the default and Short households, its edges (single person, a partner already retired: only the other is shifted and named, the age-70 cap; everyone retired and working past 70: an empty range and its sentence), `roomChangeSteps` (US only), the survivor variants, the legacy value and phrase through the `legacyValue` seam, and the retire, spend (tiers, cap, unfixable, guardrails), house, survivor, legacy and move sentences on literal inputs.
- `tests/unit/shared/part-year-retirement.test.js` (both projects, 113 checks counted; US V315 / Canada V169) — part-year retirement ages in the retirement scans: `retireShiftRange` in whole years (single, a couple with different fractions, the age-70 and plan-end limits, never `-0`), `firstTrueSteps` ending on fractional bounds and on known shifts that are not whole, plans that no retirement age fixes (the endless loop: `retireLaterSteps` and `retireAnswerSteps` end), the whole-year fallback delay, each boundary checked against `projectionWord`, no age already past, and the sentences' ages without rounding noise. Its scans run through `drainWatched` (`tests/unit/helpers/endless-loop.js`), which throws where a stuck bisection would hang the run.
- `tests/unit/us/conversion-answer.test.js` (US; 36 checks) — `src/us/core/analysis/conversion-answer.js`: conversions on against off with each run's own plan (gain, bracket, ages, ACA holds, sized), `stripAcaIntents`, the ACA answer on the early household (it keeps no ACA intent today, so the empty answer is checked; a later engine change that keeps one runs the other branch), and the conversion and ACA sentences.
- `tests/unit/canada/meltdown-answer.test.js` (Canada; 30 checks) — `src/canada/core/analysis/meltdown-answer.js`: six runs (five brackets and none), the best bracket by the card's rule, and the sentences.
- `tests/unit/us/income-changes.test.js` (Vitest, US, in `npm test`; PR 5) — the income changes list: the normalizer, `activeIncomeChange` / `basePayAt` / `unemploymentBenefitAt` (latest start wins, ties, a missing list), the engine's pay, payroll premium, coverage and benefit reads, the earnings-test window (`paidBetween`; couple survivor PR A: a modeled death ends it, as the engine ends work) and the IRMAA appeal's last-working-year pay (fractional-age PR 2: at 65.5 from 60 the event is year 6, at 64.5 from 64 year 1, and an Unemployed change at 65 leaves none), hand-computed. `tests/unit/canada/income-changes-absent.test.js` (Canada) checks Canada keeps no such key. `test_dynamic_lists.js` (Playwright) covers the Income changes rows: the title, defaults, the Unemployed box hiding the pay box, the exact benefit against the same row at $0 pay, the after-retirement note, the single-person owner select, and the 390x844 overflow check with two rows open.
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
  (the stub year records no guardrail baseline; `firstWithdrawal` is year 1's; at a fractional retirement age it is the first
  whole retired year, and US, a fractional current age loads whole, V248), `tests/unit/{us,canada}/plan-start-display.test.js`
  (a stub row's Sankey columns and cash-flow parts balance to the row) and the Playwright script `test_plan_start_month.js` (both
  planners: "Not set" and January store nothing, the before-start group and withheld boxes show only with a month, an absent box shows
  its default, November gives `share` 2/12 and the tooltip's `(Nov–Dec)`, the before-start amount changes the tax and not the wages,
  export and import keep the keys, no sideways scroll at 390 x 844). `tests/field_registry.js` checks that the keys are outside
  `FIELDS` and listed after the fields in the MCP schema.
- `test_year_table.js` (root Playwright script, both planners at 1100 and 390 px; roadmap M5): the year table's age column stays at the
  left edge, on top and opaque in both themes under a real sideways wheel gesture, the right-edge fade shows only while columns are cut
  off (at the start, not at the end, not when the card fits every column), amounts over $10 million are in full, and the page does not scroll sideways. `tests/unit/shared/money-format.test.js` pins the format.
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
- `tests/unit/helpers/draw-households.mjs` + `tests/unit/us/draw-households.test.js` (Vitest, in `npm test`, 98 checks; bond reserve Step 1) — the 48 measuring households (draw rates 3.5, 4, 4.5 and 5%; renters and owners; retiring now, in 3 and in 5 years; single and couple; the bond reserve pinned at 5 years) with their calibrated balances as literals; the suite checks each household's first retired year draws its labelled rate within 0.0005 on the standard projection with no plan, that renters hold no home equity and owners do, and that there are 48 unique names. `tests/history_draw_scan.mjs [--only S] [--jobs N] [--json OUT] [--at BASE.json] [--glide 0,5] [--plain-only]`, `--calibrate`, `--compare BASE.json HEAD.json` — the history draw scan (plain Node through `tests/helpers/engine-node.mjs`): every household through `historySearchSteps` with the bond settings on, under both rankings (the winner's settings, now and winner survived and failed years, worst 10%, median), the plain history view of the automatic plan at 0, 2 and 5 bond years (keys `<bondYears>g<glide>`, one per `--glide` value, `0g0` alone at size 0; counts, failed years, worst 10%, median), a summary of winners by `bondYears` and of the plain figures (sums, better/worse of each glide key against its glide-0 key and `0g0`); `--plain-only` skips the searches; the JSON holds `households` (the plain figures) and `lines`, and `--compare` also diffs the plain figures per household; `--calibrate` prints the helper's balances literals; `--retire-now-build` runs everything with the Step 4 test switch (`ctx.test.retireNowBuild`, forwarded to the workers); bond reserve Step 4, Task 6, on the plain view: `--own-years 1,2` (AC5) adds keys `<bondYears>g<glide>o<Y>` with the bondNow sliders set to own about Y years of the reserve (traditional first, then Roth, in `reserveYearToday`'s unit), `--buy-now 0,2,5` (AC7) adds `<bondYears>g<glide>n<X>` (`bondBuyStart` 'now', `bondBuyYears` X) on a patched temp copy of `src/` that counts the last-working-year top-up's purchase on each row (figures unchanged), `--std-mc [--mc-paths 500]` adds the standard projection's real end value and depletion age and seeded Monte Carlo (seed 1000 + household index) per key (implied by `--buy-now`), `--start held` runs every household as Held (the held glide coordinate in the search); the summary adds the "retires now" and "retires later" groups, the sums of the medians and each `o`/`n` key against its plain key; bond reserve Step 3, on the plain view and the early set: `--trigger 10,20` (the drawdown trigger, `bondDrawdownPct` X) adds a key `<key>t<X>` beside every plain key (`0g0t10`, `2g5o1t10`; early set `2g5b3t10`), with `--std-mc` checking its standard end value equals the X 0 key's, and the summary compares each `t` key with the same key at X 0 and with `0g0`; `--timing end|mid|start` sets every household's `withdrawalTiming`; `--search-trigger X` (0-50, default 0) runs the history searches and the `--at` re-run with `bondDrawdownPct` X (the plain keys take theirs from `--trigger`; a non-zero `--trigger` with the searches on and no `--search-trigger` stops the scan, so a search never ranks at X 0 unnoticed) (all three forwarded to the workers); bond reserve Step 5, on the plain view of the draw and income sets: `--sizing gross,net` (`bondSizing`) and `--cap 0,25` (`bondCapPct`) add keys `<key>-net`, `<key>-c<X>`, `<key>-net-c<X>` (after any `t<X>`; the gross, uncapped keys keep their names, size 0 has none; forwarded to the workers), and the summary compares each with its gross, uncapped twin (the early set takes both too: keys `<by>g<gl>b<br>[t<X>][-net][-c<X>]`); `--search-sizing gross|net` and `--search-cap X` run the history searches (and the `--at` re-run) with `bondSizing` / `bondCapPct`, as `--search-trigger` does (forwarded to the workers); with the searches on, a net `--sizing` or non-zero `--cap` without them stops the scan, as `--trigger` without `--search-trigger` does (this guard now covers the income set too); `--set income` runs the income households below (every draw-set flag works on them; `--calibrate --set income` calibrates the net rate); measurement only, not in `npm test`.
- `tests/unit/helpers/income-households.mjs` + `tests/unit/us/income-households.test.js` (Vitest, in `npm test`, 146 checks; bond reserve Step 5) — the 48 income households: the draw set's grid (rates 3.5-5%, renters and owners, retiring now / in 3 / in 5 years, single and couple) with Social Security (a single person retires at 67 on $2,000 a month from 67 and spends $60,000; a couple retires at 65, A $2,200 from 65, B $1,400 from 67, spends $90,000, converts 65-72), named "<rate> net <housing> ..." because the rate is the draw net of Social Security (in the first year all of it is paid), with the calibrated balances as literals and `g.netRate` / `g.grossRate`; it exports the draw helper's names (`drawHouseholds`, `drawSpecs`, `balancesAt`, `patchWith`) so `tests/history_draw_scan.mjs --set income` takes either module. The suite checks each household's realized net rate is within 0.0005 of its label, its gross rate within 0.0005 of the recorded one, that its Social Security is paid in that year, and that there are 48 unique names.
- `tests/unit/helpers/early-brokerage-households.mjs` (bond reserve Step 4, AC6, H12; no suite) — the 24 brokerage-heavy early retirees (single retiring at 50, couple at 52; retiring now, in 1 and in 3 years; traditional / Roth / brokerage 20/10/70 and 5/0/95; draw rates 4 and 5%; spending $40,000 / $70,000 all-in (renters with no rent); basis 50%; ACA on; Texas; Social Security from 67; no conversions; no reserve in the template), calibrated as the 48 are (`node tests/history_draw_scan.mjs --set early-brokerage --calibrate`); `opts` `{ basisRatio, stateTax }` for the sensitivity runs. `tests/history_draw_scan.mjs --set early-brokerage --variant V0|V1|V1c|V2|V3|V5 [--glide 5] [--bridge 0,3,5] [--mc-paths 500] [--basis PCT] [--state XX] [--json OUT]` runs them, plain view only, at keys `<bondYears>g<glide>b<bridgeYears>` (V0: `0g0b0`): V0 no reserve or bridge, V1 the engine as built, V1c V1 without the retire-now bridge's spare cash, V2 `bondStart: 'held'`, V3 the test switch, V5 V1 with the retire-now top-up's brokerage sale on (V1c and V5 through scratch patches on a temp copy of `src/`, never shipped; every run of the set on a copy with a counting patch that adds the top-up sale and its gain to each row, figures unchanged); per key the history figures (with top-up sale years and gain), the standard projection's real end value, depletion age and real lifetime tax + healthcare (and its top-up sale years), and seeded Monte Carlo (500 paths, the same seed for every variant and key); measurement only, not in `npm test`, about 30 s a variant on 4 jobs.
- Bond reserve Step 6's measuring tools (measurement only, not in `npm test`; spec `2026-12-14-bond-reserve-step-6-defaults-design.md`, "The measuring tools"): `tests/history_draw_scan.mjs` (Step 6 PR 2 added `--search-bond <size>g<glide>`, the searches' starting size and glide (the draw households pin `bondYears` 5 and no glide, so `4g5` is not otherwise candidate 0), `--search-bonds-off` (`bonds: false`, main's old default), and per search line the owned-bonds `floor`, `near`, `next`, the winner's kind and `nearRef`, with `budgetHit`, `nearRefStats` and `nextDecide` (`historyDecidingKey` of the reference against `next`) in the JSON; a base commit without them prints `-`) takes `--sizes 1,2,3,4,5` (default `0,2,5`, the early set's `2,5`), `--keys LIST` (exactly these plain keys; the early set inserts `b<br>`), `--mc-block N|random` and `--hist FILE` (load-time patches of a temporary copy of `src/` through `engine-node.mjs`'s `patches`, values in `SCAN_MC_BLOCK` / `SCAN_HIST`; without them `src/` loads as is, and `--mc-block 5` equals no option to the bit) and `--summary-defaults [--summary-out FILE]` (per key: failed histories and years summed, each household's worst 10%, the sum of the medians, and with Monte Carlo the summed standard real end value, the mean failure rate and each household's 10th percentile); every key pins all five reserve settings (`bondYears`, `bondGlideYears`, `bondDrawdownPct`, `bondSizing`, `bondCapPct`) and the searches pin the trigger, sizing and cap, so a key means the same whatever the defaults. `tests/step6_defaults_rule.mjs DIR` applies the spec's selection rule (D1, D5) to those summary files: the range on the four US-history sources, the guards against `0g0` (Monte Carlo per chunk length and set, the early set at bridge 0, the countries at most 2 of 18) and against `2g0` (medians and standard end value, 3%), the pick, and what 5% and 15% margins admit.
- `scripts/measurement/jst_stretches.py JSTdatasetR6.dta OUT_DIR [--check]` (measurement only, not in `npm test`; bond reserve Step 6, the other-countries history of the Step 3 spec) — builds the `--hist` files from the Jordà-Schularick-Taylor Macrohistory Database release R6 (macrohistory.net; CC BY-NC-SA 4.0, so the `.dta` is not in the repository): one `OUT_DIR/<Country>_<first>-<last>.json` per unbroken stretch of 50+ years with the four series and a year of 100% inflation or less (a hyperinflation year is dropped, not filled), each a JSON array of rows `[year, equityPct, inflationPct, bondPct, priorYearLongRatePct]` (percent, 4 decimals; inflation from the CPI level, the yield from the prior year's `ltrate`); the 18 files are byte-for-byte those the Step 3 measurement used. `jst_stretches.sha256` holds the SHA-256 of the source and of each output; `--check` compares and exits 1 on any difference. The 100% cutoff was inferred to reproduce the Step 3 files (dropped years are 145% and above, the highest kept is 97%; any value from 97 to 145 gives the same 18 files). Run with Python 3.7.4 and pandas 0.24.2 (Anaconda; `Library/bin` must be on PATH for numpy), as `python -I`.
- `test_landing.js` checks the landing page at 320, 390, 768 and 1280 px (both planner links point at built files, no text under 16 px, no sideways overflow, no
  page errors, nothing missing on the sheet), that it says who wrote the planner and what the Canadian one covers, links to the trust page, names the home and what the stated spending leaves out, that the planner charges the example's
  property tax and home insurance, and that its example plan equals the built US planner's own result for the same inputs. `test_info_tips.js` checks that the limitations callout and the printed report of both planners say an AI wrote the planner, and the callout's link to the trust page.
