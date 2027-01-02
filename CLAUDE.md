# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Offline, single-file HTML FIRE (Financial Independence, Retire Early) calculators
for a couple or single person — one for the US, one for Canada. The source lives
in `src/<country>/` (`index.html` markup shell, `main.js`, and modules) and `src/shared/` (modules, the stylesheet and HTML partials);
`npm run build` (esbuild, `scripts/build.js`) assembles each into one
self-contained `dist/Planner_US.html` / `dist/Planner_Canada.html` with the CSS and
JS inlined. The built file needs no server and no network: opening it in a browser
is the whole runtime. `dist/` is gitignored (CI keeps each run's build as an artifact and publishes `main`'s to GitHub Pages);
**edit `src/`, never `dist/`**. Code both planners use is one module under `src/shared/`
that each planner imports (see [module-system.md](docs/architecture/module-system.md) and
`docs/superpowers/specs/2026-10-10-modular-build-design.md`). See `README.md` for the full user-facing feature list.

This file holds the rules and the invariants. The feature write-ups are in `docs/architecture/` (list at the end):
read the topic file before touching its area.

## Layout

- `src/us/` and `src/canada/` — each planner's source: `index.html` (markup shell with
  `{{css}}` and `{{js}}` placeholders and `<!-- @@include name -->` lines) and `main.js`
  (the entry point: an import block and one IIFE of start-up calls, no declarations). All the
  code lives in modules: `src/<country>/core|ui/` for country code and `src/shared/core|ui/`
  for code both planners use (see [module-system.md](docs/architecture/module-system.md)).
  `docs/superpowers/inventory/module-map.md` lists every module with its exports and purpose.
- `scripts/build.js` + `scripts/lib/assemble-html.js` — the build. `dist/Planner_US.html`
  and `dist/Planner_Canada.html` are its output (gitignored). **Stable filenames**:
  never rename these or create version-numbered copies — every update is a `git commit`
  to `src/`, and the built names never change.
- `src/shared/` — code both planners import. `src/shared/core/` is DOM-free and importable in plain Node (the state modules
  `store.js` and `chart-prefs.js` at its top, every other module in a topic folder); `src/shared/ui/` holds the rest (DOM code and what it imports). `src/package.json`
  makes `src/` ES modules and defines the `#country/*` alias. Details: [module-system.md](docs/architecture/module-system.md).
- `src/shared/styles/styles.css`, `src/shared/styles/fonts/` and `src/shared/partials/*.html` — the stylesheet, the two typefaces (inlined by the build) and the shared HTML partials. Edit them there:
  `scripts/build.js` reads them, and `assembleHtml` splices each partial in at the `<!-- @@include name -->` line of a shell.
- `docs/help/` + `scripts/lib/help/` — the help's text (Markdown, worked examples, glossary, sources) and its generator; the build
  writes `dist/Help.html`. A new input, control or result card needs a line on a help page (`tests/help_content.js` fails without
  one). Details: [help.md](docs/architecture/help.md).
- `index.html` — a small landing page linking to both tools and the help. It is the landing page *template*: the build copies it
  into `dist/`, where its relative links to the two planners resolve; at the repo root those links point at files that do not exist.
- `tests/` — the Vitest unit tests (`tests/unit/`), the Playwright and plain-Node checks (`tests/*.js`), and the Playwright UI
  scripts at the repo root (`test_*.js`, CI: `npm run test:ui`); what each covers is in [test-inventory.md](docs/architecture/test-inventory.md).
- `docs/reference.md` — a much longer, chronological architecture/gotcha log
  (bug postmortems, CSS traps, the full history of specific features). Consult
  it for the deep detail behind anything summarized here before touching that
  area of the code.

## Commands

- Node: Vitest 5 needs Node 22.12 or newer (CI's `node-version: 22` resolves to the latest 22.x).
- `npm test` — the full run belongs on GitHub ("Testing checklist" below). `tests/npm_test.js`: builds `dist/` first, then runs the generator checks (`gen-*-rules.js --check`),
  the module-map check (`module-map.js --check --require-purpose`), the build and tool tests and
  the structural guards (`assemble_html` through `ci_shards`), then `vitest run` alone, then
  `tests/golden.js` and the rest of the checks, then `tests/snapshot_ui.js` alone (requires `playwright`; `npm install` first if
  `node_modules` isn't present). Must stay exact-to-the-cent. The steps of a group run several at a time (`--jobs N`, default
  half the CPUs, at most 4; `node tests/npm_test.js --jobs 1` runs them one at a time; `--group name[,name]` runs only the named groups, `--shard i/n` one part of a pool group), and a failed group stops the run. A new
  check goes in its group's list in `tests/npm_test.js`, not in `package.json` ([test-inventory.md](docs/architecture/test-inventory.md)).
- `npm run test:unit` — all Vitest unit tests (`vitest run`, both planners, about 2½ minutes (the US project about 150 s); the slowest files (plan-search, order-lever, engine-ratchet, gains-capped, bracket-search, ...) take 10-50 s each). `npm run test:unit:us` and
  `npm run test:unit:canada` run one project (`vitest run --project us|canada`); `npm run test:unit:watch` is
  `vitest --project us` (a single file reruns in well under a second, except the slowest ones named above, which take 10-50 s each). One file: `npx vitest run tests/unit/us/qbi.test.js`;
  one case: add `-t "<name>"` (a filtered run skips the file's check-count assertion). The order must not matter:
  `npx vitest run --sequence.shuffle` passes, and a new suite is run alone and shuffled before it is committed. Unit tests
  read `src/`, never `dist/`, so they need no build.
- `npm run analyze` — rewrites `docs/superpowers/inventory/closure-*.md` and `module-map.md`.
  Run it after adding, renaming or removing a module (or changing a module's exports or line-1
  purpose comment): `npm test` fails while the module map is stale.
- `npm run build` — writes `dist/`. `npm run dev` rebuilds on every change under `src/`
  with inline source maps: edit, save, refresh the browser. The built script carries a
  `"use strict";` banner (the app runs in strict mode), and esbuild renames identifiers in
  the bundled output, so tests must never regex-match source text in `dist/*.html`; read
  `src/` instead, as `tests/unit/helpers/historical-parity.js` (used by `tests/unit/us/historical-parity.test.js`) does.
- `npm run test:ui` — builds, then runs every root `test_*.js` Playwright UI script (`tests/ui_scripts.js`, all of them: about 6 minutes on GitHub, in three parallel jobs; locally about 18, or 12 with `--jobs 4`;
  `node tests/ui_scripts.js test_foo.js test_bar.js` runs some, `--jobs N` sets the parallelism, default 2, and `--shard i/n` runs one part). Not part of `npm test`.
- `node test_foo.js` — run one Playwright UI script (repo root, committed; CI runs them all through `tests/ui_scripts.js`). Add/extend one
  of these when you add a UI feature: a new root `test_*.js` is picked up by the runner by its name, so it must pass and exit 1
  on a failure, and it should earn its run time (no fixed waits a locator wait could replace; a hidden element makes a Playwright
  action wait its full 30 s timeout). Single-script runs (`node tests/x.js`, `node test_foo.js`) read whatever
  `dist/` currently holds, so run `npm run build` first (or keep `npm run dev` running); only `npm test` rebuilds for you.
  The runner also starts every root script but the `test_fresh_*.js` ones on the finished example plan (`tests/helpers/example-start.js`; the real
  page starts blank), so a single-script run adds `-r ./tests/helpers/example-start.js`; each `tests/*.js` browser check requires it at its top.
  The runner shows every input section to every root script but `test_input_rail.js`, `test_phone_inputs.js`,
  `test_card_layout.js`, `test_phone_first_screen.js` and six of the `test_fresh_*.js`; a
  single-script run of another one that touches a sidebar field is `node -r ./tests/helpers/show-all-sections.js test_foo.js`
  (the Inputs invariant below).
- Syntax-check without a browser: `node --check src/us/ui/results/render.js` (any module; `src/` is plain
  ESM), or `npm run build` (esbuild fails on a syntax error in any module), or load the built file
  in Playwright and watch `page.on('pageerror')`.
- There is no lint step. The only build step is the esbuild bundle; the delivered file
  is still a single self-contained HTML file that needs no server.
- CI: `.github/workflows/test.yml` runs everything in `npm test` and the root UI scripts on every push/PR to `main`, split into parallel jobs: `build` (the build and the guards) uploads the built `dist/` as the `fire-planner-dist` artifact (14 days; download it from any run to open the exact files the tests ran against, even from a run whose tests failed), then nine `tests` jobs run against it (Vitest 1-2, Checks 1-2, UI snapshot US / Canada, UI scripts 1-3). `tests/ci_shards.js` fails when a group or shard is missing from the workflow. To repeat one job: its `run:` line, after `npm run build`. On pushes to `main` the `deploy` job publishes that same artifact to GitHub Pages (https://amacgrog.github.io/Fire-Planner/) instead of rebuilding; the repository's Settings > Pages > Source must be "GitHub Actions" (restored 2026-11-04 when the repository went public; removed 2026-10-22 while it was private). A failed deploy is redone by running the whole workflow on `main` by hand (Actions > Tests > Run workflow, `workflow_dispatch`); re-running only the deploy job always fails, since it uploads a second `github-pages` artifact to the same run.

## Invariants that cause silent bugs

One line each; the topic file named holds the background.

**Engine and run context** ([engine.md](docs/architecture/engine.md)):

- The engine (`runProjection` and its import closure, `computeCliffPlan`, the `core/analysis/` and `core/optimizer/` modules) reads
  only its run context: `ctx.inputs` (never `state.x`), `ctx.taxYear`, `ctx.taxFactors`, `ctx.overrides`, `ctx.plan` / `ctx.planMode`,
  `ctx.test`, and bumps only `ctx.stats`. It never writes its inputs and never imports a store module or the store layer
  (`tests/engine_purity.js`). A new engine function takes the context first, `fn(ctx, ...)`.
- **One context shape.** Every context that reaches an engine function is built by `newRunContext` (US: through `storeRunContext`;
  Vitest: `w.ctx()` / `w.ctxBuilder()`), never a hand-built literal, and is passed as an argument, never held in a module-level
  binding. A second shape on a hot path made the US gate 10-14% slower; `tests/bench_runs_interleaved.js --warm-analysis` catches it.
- The store wrappers `simulate`, `runHistoricalCycles` and `monteCarloSummary` (`src/shared/core/projection/simulate.js`)
  cache their results: the key must cover every context field a run reads (a `Map` is keyed by its entries); results
  are shared, so never write to one (`__test_freezeSimResults`); a test that reads engine counters or changes module
  state (compiled rule flags, synthetic rule rows) uses the uncached functions (`simulateFresh`, the `__test_*` hooks,
  the Vitest helper's `*Raw`).
- Variants run on shallow copies (`{ ...base, field: value }`) through a `contextFor` factory from the caller, never by mutating
  `state`; never deep-copy or normalize a variant (nested arrays are shared, safe because the engine never writes its inputs).
- A new module-level mutable in an engine module is registered by kind in `tests/engine-purity.json` in the same commit. A memo is
  keyed on every input it reads, never cleared, and gives the very double the uncached path gives.
- Hot paths (`taxFor`, the year loop, the per-year helpers) allocate nothing a year does not need. Module scratch objects
  (`SOURCES_*`, `STREAM_OUT`, `LUMP_OUT`, `INH_OUT`, `SE_OUT`, `ROOM_OUT`, `AMT_OUT`, `BEN`, `PAY`, `OAS_RECOVERY`, `PROV_TAX`, ...) are overwritten by the
  next call: read them right after the call that fills them, and keep nothing from them. `dependentsInYear` returns a shared frozen
  empty array: never mutate it; a profile without `dependents` has none.
- No historical-only fork of the year loop: add a mode switch. A new per-year rule goes in the matching per-year helper, a shared
  one when it is identical in both countries (the two `runProjection` year loops are deliberately not shared).
- A new guardrail, `firstWithdrawal` or lambda record reads `flowOwn` (the flow before the 162(l) carry), never `flow`: a carry can
  tip a year across zero and is not a yearly draw ([engine.md](docs/architecture/engine.md), "The 162(l) carry").
- `hcArgs.recon` is 0 outside the settlement block: only the settlement prices the return (-1 captures the kinds, 1 the return's
  price), and it resets to 0 before the block ends ([magi-iteration.md](docs/architecture/magi-iteration.md)).
- A US Social Security amount is read through `paidBenefitYearly` (a living partner: own plus any spousal excess, or a widowed
  person's higher of own and survivor) / `survivorBenefitYearly` (after a death) (`src/us/core/income/social-security.js`), never a
  copy of the formula and never `ownBenefitYearly` outside that file, which misses the spousal excess (`tests/unit/us/ss-claim-basis.test.js`,
  `ss-survivor.test.js` and `ss-spousal.test.js` scan `src/us/core/`; [us-social-security.md](docs/architecture/us-social-security.md)).
- A year-end balance shown in today's dollars goes through `balanceValue(n, row)` / `balanceValueOf` (the price when the year ends), a yearly flow through
  `displayValue` ([market-scenarios.md](docs/architecture/market-scenarios.md), "Two prices per year"; `tests/unit/shared/year-end-prices.test.js`).
- A new run site of the normal projection goes through `runSourceFor` (`src/shared/core/projection/run-source.js`), or that run silently
  ignores a market scenario (`tests/unit/shared/run-source.test.js`; [market-scenarios.md](docs/architecture/market-scenarios.md)).
- The US premium before 65 is read through `premiumBase` / `retireePremium` (`src/us/core/healthcare/premium-by-age.js`), never `inputs.healthcare`, or a plan that estimates it by state and age uses a typed amount nobody sees ([us-health.md](docs/architecture/us-health.md)).
- A US `refillBondReserve` call names `taxable`, and a US bucket options literal names `refillTaxable` (`!retireNowBuy` after retirement), or a retire-now Build plan silently sells brokerage stock for bonds (bond reserve Step 4, H11; `tests/refill_taxable.js`).
- A base-pay read (both planners) goes through `basePayAt` (the year's month-weighted base pay) / `basePayWhole` (the yearly pick, for the yearly rules such as the IRMAA appeal) / `activeIncomeChange` (`src/shared/core/income/income-changes.js`), never `inputs.incomeA` / `incomeB` directly. The input side stays direct: the field, the summary, the report, the wizard and the guidance read `state.incomeA` / `incomeB` themselves.

**MAGI iteration** ([magi-iteration.md](docs/architecture/magi-iteration.md)):

- Anything a year body mutates before the convergence check is in the snapshot: `bal` fields are rewound automatically, a new
  scalar `let` goes into `scalarSnapshot`, and a new mutable ledger into the clone/restore pairs (`accountsClone/Restore`,
  `rothLedgerClone/Restore`, `inheritedClone/Restore`) in the same commit. A new estimate the passes converge on (as `estShareA`)
  goes everywhere `estTrad` goes: `passLog`, the forced pick, the `seHeld` seeding, every phase record and every replay. Never add
  a `continue` / `break` meant for the year loop.
- The conversion ceiling's IRMAA holds (`irmaaHold`, `irmaaHoldA`, `irmaaHoldB`; US) are carried like an estimate, not snapshotted:
  every record, the forced pick and the cap pick, every replay and every phase seeded from a record take them; the `seHeld` switch and the order
  phase start keep them (`// hold: kept`); the sized phase resets them to Infinity. `tests/estimate_sites.js` checks every
  `estTrad =` site, record literal and replay block against the site table in [magi-iteration.md](docs/architecture/magi-iteration.md).
- A new reader of the year's MAGI inside the loop uses `magiBase`, not `magiBase0`.
- **`seOn`:** every profile that reaches `taxFor` carries `seOn`; `taxFor` reads the self-employment fields only when it is true (a
  test profile with self-employment keys needs `seOn: true`). A new E1c term on a hot path is skipped, not added as a zero, for a
  household without self-employment ([self-employment.md](docs/architecture/self-employment.md)). Every E1e term in the year loop sits
  behind `inh === null` (or `inh !== null`) ([inherited-accounts.md](docs/architecture/inherited-accounts.md)).

**Yearly figures** ([us-federal-tax.md](docs/architecture/us-federal-tax.md), "The year tables"): a US federal, contribution-limit, premium-credit or
Medicare amount is read through `figures(ctx)` (`src/us/core/tax/year-tables.js`, one set per tax year, picked by the plan's first year), never a
constant in the function; page text writes it as `[[name]]` (`wireYearText`), never as a typed figure.

**Tax code** ([us-state-tax.md](docs/architecture/us-state-tax.md), [us-federal-tax.md](docs/architecture/us-federal-tax.md)):

- **`needsPerPerson`:** a state mechanism that reads a per-person `sources` field (`pensionA/B`, `retirementA/B`,
  `ssBenefitsA/B`, `taxableSSA/B`, `retirement401kA/B`) must set the row's flag in `compileRow`, or it reads a stale scratch
  value (`tests/unit/us/tax-caches.test.js`). `stateIncomeTax` and its credit helpers keep nothing from `sources`.
- **A state's rule is read for its year** through `stateCodeAt(inputs, yearIndex)` (`src/us/core/tax/resident-state.js`; the plan can move to another state), never from `inputs.stateTax`
  (`tests/state_reads.js`).
- State first, federal second: a state base never reads a federal deduction or federal tax (a state that deducts federal tax gets
  one lagged pass).
- Never write `filing === 'mfj'`: read `filingKey` / `filingRow`, and add a row or a family.
- Survivor modeling remaps the survivor into the `A` slot, with everything summed into slot A for the household (see "US vs.
  Canada" below; `tests/survivor_symmetry.js`).

**Cliff plan** ([cliff-plan.md](docs/architecture/cliff-plan.md)):

- A new draw path that honours `magiCapLeft` adds to `cappableTraditional`, or the plan never offers a stay-under for that mode.
- A new stock-account taxable sale goes through `takeStockTaxable`, or the plan never offers a gains-capped stay-under for that mode.
- A code path that swaps `state` needs nothing; one that mutates it in place without restoring must call `render()`.

**Inputs** ([inputs-and-ui.md](docs/architecture/inputs-and-ui.md), [lists.md](docs/architecture/lists.md)):

- A new enum-like field needs a guard in `normalizeState` (its `FIELDS` entry's `values` / `fallback`) or, for a list row, in the
  list normalizer (`normalizeLists`, US `normalizeUsStreams` / `normalizeUsLumps`), or a bad value silently
  corrupts the simulation. A retired field is deleted explicitly in `normalizeState` / `normalizeLists`, or it re-migrates on
  every load.
- **An unfinished plan shows no result.** Anything that draws, prints, exports or returns a result asks `planReady()` (`src/shared/ui/plans/plan-ready.js`)
  first; a new result element goes in the list of `clear-results.js`, and a background job or a "already painted" cache is dropped on the
  `plan-unfinished` event. A control that writes a must-answer key calls `answerInput` (`src/shared/ui/inputs/answer-input.js`), not `applyEdit`, or the
  answer is never recorded (`test_fresh_first_visit.js`; [inputs-and-ui.md](docs/architecture/inputs-and-ui.md), "A blank first visit").
- To add a field: the markup, the `defaults` value and one `FIELDS` entry (plus an `onInput` hook only for a side effect). An age
  field also gets `int: true` (a list row's age `int: true`, with `intHow: 'up'` for a range start, `'down'` for an end): every age
  but the retirement ages is whole, rounded on load, typing and the MCP tool; a part-year is a month picker
  (`tests/unit/shared/whole-ages.test.js` holds the list). A new personal input is also an item in `SETUP_ITEMS` (with a placeholder in
  `freshPlan`), or a stated assumption, or a new plan counts its default as the person's answer ([inputs-and-ui.md](docs/architecture/inputs-and-ui.md), "The setup record").
- A load path (a stored state becoming the plan or being simulated) calls `normalizeState(raw, { save: true })` (the save
  migration, each country's `bond-defaults-migration.js`); every other call is on the exception list in `tests/normalize_state_sites.js`.
- Loan payments come from the original principal and term (`mortgagePayment`), never the current balance; downstream code reads
  `schedule.payments[year]` / `schedule.balances[year]`, never `state.mortgage*` / `loan.term`.
- A typed field's `input` listener (number fields, list-row boxes) writes through `applyEdit` with merge key `field:<key>` (number
  fields; a list-row box has `list:<listKey>:<i>:<field>`, closed by `change` and the container's `focusout`; the row `name` box's `input` opens its entry without rendering) and calls `scheduleRender(el)`; its `change` calls `closeEdit` then `flushRender()`
  (`src/shared/ui/results/render-scheduler.js`), and `blur` closes the entry too. A test that dispatches only `input` leaves the field's entry open, and while it is open no "Other
  changes" entry is recorded (later direct writes join it): dispatch `change` (or blur the field) to close it. Every other caller calls the full `render()`. The light render
  itself waits for a pause (150 ms for a range slider, 400 ms for a typed box), so nothing on the page moves in the `input`
  event: a test that dispatches `input` (or `fill`s a field) and reads anything it draws calls `__test_flushRender()` first,
  or `__test_flushLightRender()` to look between the light and the deferred pass. A new expensive
  panel goes in `renderDeferred()` and `markDeferredStale()`, not the light render. A test that dispatches `input` and reads a
  deferred panel (historical or Monte Carlo view, an open analysis card, the plan verdict `#planVerdict` and the status bar's
  verdict text, which the light render only dims and repaints unchanged) calls `__test_flushRender()` first, then `__test_flushVerdictHist()` for what the historical backtest sets
  (the word, the history sentence, the bar's rate and `(history)`; the backtest waits 500 ms, and the line keeps the old rate meanwhile); in the US the guidance job can then lower the room (`__test_flushGuidance()`). A test that reads the
  guidance list (`#guidanceCard`, `__test_guidance()`), the moves card or the goal answers (`#movesCard`, `#goalAnswers`,
  `__test_guidanceAnswers()`) calls `__test_flushGuidance()` after `__test_flushRender()`: their measuring jobs run in timer slices
  after the full or deferred render, and the hook runs both to their end. Under the test-only global
  `globalThis.__testHoldGuidance === true` (read at schedule time; production never sets it) both jobs start no timer and wait
  for that flush: `tests/ui_scripts.js` sets it in every root script's pages (`tests/helpers/hold-guidance.js`, preloaded) except
  its `HOLD_OFF` scripts (`test_guidance.js`, `test_guidance_answers.js`, `test_part_year_retirement.js`, two of the `test_fresh_*.js`), so a held script that reads guidance without the flush
  reads it unmeasured. The US claiming card (`#claimingCard`) is a third job under the same hold: a test that reads it calls
  `__test_flushClaimSearch()` after `__test_flushRender()`. The Canada plan optimizer and start-age searches are held too (`__test_flushPlanSearch()`, `__test_flushCppClaiming()`), and so are both planners' lower-return rates under the Historical and Monte Carlo rates (`__test_flushLowerReturns()`). The US rows can change
  in the deferred pass too (the cliff plan's bracket search runs there: `searchPending()`), so a test that dispatches `input` and
  reads rows calls `__test_flushRender()` first. The one exception is a list row's `name` box (a `text` field): its `input` listener
  writes the state, the row header and the autosave without rendering, and its `change` renders only while `#sankeyCard` is open,
  because a name changes no number, seed or fingerprint (`withoutListNames`).
- **One input section is displayed at a time** (the input rail; [inputs-and-ui.md](docs/architecture/inputs-and-ui.md), "The input rail and the docked panel"): a field outside the open section is not displayed, so a Playwright action on it waits its full 30 s timeout. The root scripts run with every section shown (`tests/helpers/show-all-sections.js`, preloaded by `tests/ui_scripts.js` except into its `SHOW_ALL_OFF` scripts; a single-script run needs `node -r ./tests/helpers/show-all-sections.js test_foo.js`), and a `tests/` Playwright script that acts on a sidebar field requires the helper at its top. A jump to a field goes through `revealField()` (`src/shared/ui/inputs/reveal-field.js`), never its own copy: it opens the field's section and every ancestor group and shows the phone's section screen. A link that shows a result card goes through `revealCard()` (`src/shared/ui/layout/card-layout.js`), never its own `open = true` and scroll. At 820 px and under, Get started, Light/Dark, Print, Export, See an example, Start over and the dollar view are inside the ⋯ menu (`#topbarMoreBtn` first) and so a phone-width Playwright click on one opens it first; the chart's secondary controls are folded behind `#chartOptionsBtn` at every width (click it first); the tool shelf is not displayed (a closed shelf card is reached through Explore, `#exploreBtn`, or `__test_revealCard(id)`), and Layout is not shown on the phone.
- **A result card's parent is `.content`, a `.card-col` or a `.tool-shelf`** (the dashboard's columns): never select `.content > .result-card`; only `placeCards()` moves a card ([inputs-and-ui.md](docs/architecture/inputs-and-ui.md), "Columns, dragging and resizing").
- **A user's hide of a result card is the class `card-user-hidden`**, never the `hidden` attribute, which the renderers own (a conditional
  card's `hidden` follows its data). The card preferences (hide, pin, order, size) live under the `cards` member of the layout value
  (`card-layout.js`), never in `state`, the undo history, the autosave or an export ([inputs-and-ui.md](docs/architecture/inputs-and-ui.md), "The card preferences").

## State and the sanctioned writes

Cross-module state lives in the state modules (`src/shared/core/store.js`, `chart-prefs.js`, `edits.js` (the undo history, below); US `src/us/core/tax-year.js`,
`cliff-plan-store.js`, `optimizer-state.js`, `test-hooks.js`). To change one, call its `assign<Name>` function (`assignState`,
`assignMode`, ...): assigning to an import is a build error. **The single write path for `state`** is `src/shared/core/edits.js` (the 50-entry undo
history behind the topbar Undo control and the toast, `src/shared/ui/plans/undo.js`), plus the two `main.js` start-up lines: a user edit calls `applyEdit(label, fn, { merge })` (a `merge` key `field:<key>` or `list:<listKey>:<i>:<field>` for a typed box, named by `src/shared/ui/inputs/field-edit.js`; load is `replaceState`, Reset an `applyEdit` around `replaceState(null, …)`, Keep `recordEntry`, plan Apply and Clear and claiming Apply an `applyEdit` with `toast: true`, and the wizard `beginGroup` / `endGroup`), a non-user write (the estimate prunes) `applyEdit(…, { record: false })`, a preview or the start-up load `swapState`, a temporary swap (the scenario comparison, `__test_withState`, `__test_retirementContributions`) `withTemporaryState`. The clamps and the field and list hooks take the state (`clampRetireAgeA(s)`, `onSet(item, prev, s)`, `onRemove(i, s)`) and run inside the edit's `fn`. The MCP tool (`update_fire_assumptions`) is one `applyEdit` per call (`Assistant changed: …`). `tests/state_writes.js` (with `tests/state-writes.json`, only the two `main.js` entries) enforces the static side; the runtime check in `npm run test:ui` (`checkStateWrites`, `tests/state_writes_runner.js`) throws on a direct write and fails the root script. The root UI scripts write the state through `window.__test_editState(fn)` (the `tests/*.js` Playwright checks are not under the runtime check: a direct write there becomes a silent "Other changes" entry). Known gap: a direct write while a merge entry or a group (the wizard) is open joins it and is not flagged. Details: [module-system.md](docs/architecture/module-system.md), [inputs-and-ui.md](docs/architecture/inputs-and-ui.md) ("Undo history"). Item 6 of `docs/roadmap.md` is closed.

## Where new code goes

Code is placed by topic, in the topic folders of `core/` and `ui/` (one line per folder under "Where new code goes: the topic
folders" in [module-system.md](docs/architecture/module-system.md); read it before adding a module; list them with `find src/*/core src/*/ui -mindepth 1 -maxdepth 1 -type d`).
At the top of `ui/` stay the seam facades, `install-test-hooks.js`, `wizard.js` and (shared) `mcp-tools.js`.

Rules: the state modules (above) and the seam facades stay at the top of `core/`; a new topic gets a new folder only when no
existing one fits; there is no `core` or `ui` folder inside a side's tree (`tests/src_paths.js`). After adding or moving a module,
run `npm run analyze`. **A new engine function** (anything `runProjection`, `computeCliffPlan` or an `analysis/` / `optimizer/`
module calls) takes the run context first (`fn(ctx, ...)`), reads the inputs as `ctx.inputs`, and never imports a store module
(`store.js`, `chart-prefs.js`, `tax-year.js`, `optimizer-state.js`, `cliff-plan-store.js`, `test-hooks.js`) or the store layer
(`store-context.js`, `simulate.js`, `planning.js`); a function that runs variants takes a `contextFor` factory from its caller;
a new module-level mutable is registered in `tests/engine-purity.json`. `tests/engine_purity.js` fails otherwise.

## Adding UI code

- **Markup:** `src/<country>/index.html`, or a shared partial in `src/shared/partials/`, as before.
- **Behavior on an existing topic:** a function in that topic's module (find it in `docs/superpowers/inventory/module-map.md`). A
  listener that belongs at an existing point of start-up goes inside the module's wiring function; one that needs its own point gets a
  new exported wiring function, called once from `main.js` where it should run.
- **UI state:** a module-level `let`, assigned only in its own module; another module that must write it calls an `assign<Name>`
  function the module exports. Reading it elsewhere is a live import.
- **A new topic:** a new module in its topic folder (`charts/`, `inputs/`, `results/`, `plans/` or, shared only, `layout/`) under `src/shared/ui/` (both planners) or `src/<country>/ui/`, whose line 1 is a one-line purpose
  comment followed by a blank line (the module map reads it), then `npm run analyze` to update the module map.
- **A country name in shared UI code:** import it from `#country/ui/seam-<name>` (or `#country/core/seam-<name>` for a `core/` name);
  a new name needs a facade in both countries (see "The country seam" in [module-system.md](docs/architecture/module-system.md)).
- **Initializers:** in a `ui/` module, a module-level initializer that computes something (anything but literals, functions, arrows,
  classes, and object or array literals of those) runs when the module loads. It needs a comment block directly above it that starts
  with `// load-time: <reason>`, saying why it reads nothing a statement or another function writes; otherwise compute it inside a
  wiring function. In a module that is part of an import cycle, a marked initializer may use only global names and literals
  (`tests/ui_cycles.js` checks both). The same rule applies to a `core/` module (it is not in a cycle, so the marked initializer may also read
  earlier constants of its own file and imports).
- **Test hooks and MCP tools:** in `src/<country>/ui/install-test-hooks.js` / `src/shared/ui/install-test-hooks.js` and
  `src/shared/ui/mcp-tools.js` (rule 3, below), never in `core/`.
- **The guards:** `tests/closure_names.js` (undeclared names), `tests/ui_cycles.js`, `tests/no_bare_imports.js`, `tests/module_names.js`,
  `tests/main_entry.js`, `tests/doc_paths.js`, the module-map check, all in `npm test`. The ordered build comparison is for refactors only; a feature changes the statements on purpose.
- **The entry point and rule 3:** each `main.js` holds only an import block and one IIFE of calls; `window.__test_*` hooks and
  the MCP tools are installed only from it (`registerMcpTools()`, `installSharedTestHooks()`, `installTestHooks()`, in that order).
- **Purpose comment:** line 1 of every `core/` and `ui/` module (not a facade) is a one-line `//` purpose, then a blank line.
  Module files keep their two-space indentation; never reformat a module in a commit that also changes it.
- **A pure move** (no behavior change): run `node scripts/compare-builds.js --base <dir>` and `--ordered` against the previous tree.

## US vs. Canada: same shape, different names, not a find-and-replace

The two planners share overall structure but diverge in ways that make blind
copy-paste silently wrong — always read both files' relevant sections side by
side before porting a feature:

- US: `ssMonthlyA/B` (Social Security) + `filingStatus` (`mfj`/`single`, with
  a `marryLater` transition age) + `rmdDivisor(age)`. Canada: `cppMonthlyA/B` +
  `oasMonthlyA/B` (the recovery tax, `oasClawback()`, is charged inside `personTaxCA`, 7N N1) + `rrifMinPct(age)`; no MFJ/single
  distinction — Canada always taxes spouses as two individual returns.
- `taxFor(ctx, profile, gains, traditionalExtra)` has **3 branches** in US (`mfj` /
  `singlePerson` / a two-separate-filers branch for pre-marriage
  `marryLater`) but only **2** in Canada (`singlePerson` / two individual
  `personTaxCA` calls; Canada's `taxFor` is `incomeTaxCA` minus the income-tested benefits, see [canada-benefits.md](docs/architecture/canada-benefits.md)).
- Canada has pension income splitting (`pensionSplitEnabled`,
  `solvePensionSplit()`) with no US equivalent; US has ACA subsidies, IRMAA,
  and Roth-conversion-ladder MAGI gating with no Canada equivalent (Canada's
  closest analog is the RRSP meltdown ladder, with no income-tested
  healthcare cliff to gate against).
- Both `taxFor()`'s `singlePerson` branch reads **only** the `A`-slot profile
  fields — survivor modeling has to actively remap the surviving partner's
  data into the `A` slot when Partner A died, rather than just flipping
  `profile.singlePerson = true` in place.
  Anything summed into the A slot for the household (US: not-earned income streams, now `extraA` / `extraB`, each on its
  owner's slot) must be re-attributed to the survivor in that remap too, and the Canada
  `totalA`/`totalB`/OAS-clawback block keys off `aliveA`/`aliveB`, never off
  `effectiveSingle` alone. `tests/survivor_symmetry.js` (identical partners,
  A-dies must equal B-dies) guards both.
- Canada-only write-ups: [canada-tax.md](docs/architecture/canada-tax.md), [canada-benefits.md](docs/architecture/canada-benefits.md).
  US-only: the penalty and per-partner shares ([us-accounts.md](docs/architecture/us-accounts.md)), ACA / Medicare
  ([us-health.md](docs/architecture/us-health.md)); don't port these to Canada.

## UI traps

- `overflow-x:hidden` on an ancestor silently breaks `position:sticky` everywhere on the page: use `overflow-x:clip`, and verify
  sticky behavior with a real scroll gesture, not `window.scrollTo()`.

## Money-field formatting

Every dollar field has `class="money"` and is runtime-converted from
`type="number"` to `type="text"` so it can show `"$1,850,000"` in place as you
type (`attachMoneyPreview`/`refreshMoneyPreviews`). Any code reading a
`.money` field's `.value` calls `parseMoney` (`src/shared/core/format/money-text.js`),
never its own character stripping: it reads commas, cents and `120k` / `1.5m`
(stripping non-digits read `$120,000.00` as $12,000,000). Write a stored amount as
text with `moneyText`. A new dollar field needs both: the `class="money"`
attribute, and `parseMoney` at every call site that reads it.

## Field descriptors and info bubbles

A field's `<small>` is a one-line descriptor (aim for under ~70 characters);
anything longer goes in a `<button class="info-tip" data-tip="…">` placed in
the label, which opens the shared `#infoBubble`. Wrap the label's last word
and the button together in `<span class="info-nw">` so the button can't wrap
alone — and note `mainLabelText()` (field search) reads that span's text too.
The button lives inside `<label for>`, so its click handler must
`preventDefault()`. Write tooltip copy from what `simulate()` actually does,
not from older blurbs (see `docs/reference.md`, "Sidebar info bubbles").

## Versioning

Stable filenames (`Planner_US.html`, `Planner_Canada.html`), no
version-numbered copies. Full history lives in `git log`, not in old files;
the built names in `dist/` never change, so the copied `index.html`'s links never go stale.

Each planner's topbar also carries a small hand-maintained version badge
(the `<span>V19</span>`/`<span>V4</span>` inside the `<h1>` of `src/<country>/index.html`) — bump the
relevant file's badge in the same commit as any other user-facing change to
that file. It's the one piece of on-page provenance a person (or a
screenshot sent to Claude) can use to tell which build they're looking at,
and it only stays trustworthy if every batch bumps it, not just some.

## Where a new test goes

- **Vitest** (`tests/unit/{shared,us,canada}/`): anything that calls `core/` functions or the engines and asserts numbers or
  structure with no DOM. This is the default for a new engine or tax test.
- **Playwright** (`tests/` or root `test_*.js`): anything that needs the DOM (controls, rendering, mobile layout, field wiring),
  the built artifact, or `snapshot_ui`.
- **Plain Node** (`tests/*.js`): the structural guards and the build and tool tests.

Writing a Vitest test (`tests/unit/shared/guard-imports.test.js` and `guard-exact.test.js` fail rules 1 and 2 if you forget):
1. Never import `src/` yourself (static `import`, `import()`, `vi.importActual`, `require`): go through `world()` from
   `tests/unit/helpers/world.js` in each `it` and `await w.load('<path under src/>')`. A world is a fresh module graph, so no
   state leaks between tests; `load` and `setTaxYear` on an older world throw, and so does any function of a helper (`engine`, `usPlan`, `usContributions`) built from a superseded world. Read a state binding from the namespace each
   time (`assignState` replaces it); do not cache a loaded module in a helper. Set the plan with `w.setState(patch)` (it
   normalizes); the US tax year is 2026 and `w.setTaxYear(y)` changes it. An engine function takes a run context first: build it
   with `await w.ctx(opts)` (`storeContext({ withPlan: false, ...opts })`: it captures the store's state object and tax year when
   called, so build it after the last `setState` / `setTaxYear` the call depends on) or, for a wrapper that keeps a function's old
   signature across `setState` / `setTaxYear`, `const now = await w.ctxBuilder()` and pass `now()` at each call. Never hand-build a
   context literal (one context shape). A function that runs variants (`impactSetup` / `fieldImpact`, `projectionVerdict`,
   the optimizers, ...) takes a `contextFor` factory: pass `stateContextFor()` from `w.load('shared/ui/results/state-context.js')`,
   called after the last `setState` (its base is the store's state object at that moment).
2. Exact comparisons only (the rules of `npm test`): `toBe` for numbers (`Object.is`), `toStrictEqual` for objects, never
   `toBeCloseTo` (scanned). An old tolerance (`Math.abs(a - b) <= tol`, including a tolerance of 0, which accepts `-0`) is
   written out, not turned into `toBe`. Hand-computed expected values stay literals; never compute them from the code under test.
3. A suite converted from a script, or one with many checks, counts them: `const c = makeCounter()` (`helpers/count.js`),
   a check helper ticks first and then reports with `expect.soft` (so every failure shows), a direct comparison is
   `c.expect(x).toBe(y)`, and `afterAll(({}, suite) => { if (suite.tasks.some((t) => t.mode === 'skip')) return;
   expect(c.total).toBe(NEW_COUNT); })` asserts the total. Assert the count in `afterAll`, never from the last `it` (shuffle);
   the first `afterAll` argument must be a destructuring pattern.
4. A synthetic rule row (a jurisdiction `zz`) goes through `withRuleRow(table, code, row, fn)` (`helpers/rules.js`): a code is
   registered once per table per world (the compiled caches are keyed by code), it throws on a code that is already a row
   (a real jurisdiction is never overwritten), and the row is removed afterwards. `withCompiledFlags` sets a flag on compiled
   rules and restores it.
5. No `it.concurrent` (module state is shared inside a file). Files run in forks, one module graph per test.
6. Engine output can differ in the last bit between Node 22 (CI) and Node 24: `Math.pow` does (for example
   `Math.pow(1.025, 14)`). So an expected value is a hand-computed figure or a comparison of two runs in one process, never a
   literal copied from an engine run. Run a new suite on both Node versions if it compares engine output.
7. A bug that a test exposes in `src/` is reported, not fixed in the same commit as the test.

## Testing checklist for any change

**The full suite runs on GitHub, not locally** (owner, 2026-12-27): everything in `npm test` plus every root UI script takes about
6½ minutes there and half an hour or more on the owner's computer. Locally run steps 1 to 3 below; then push and let CI run the rest.
- A pull request to `main` starts the full run by itself (it tests the branch merged with `main`). For a branch without one:
  `gh workflow run test.yml --ref <branch>`, then `gh run list --workflow test.yml --branch <branch>`.
- A session may push its own branch for this without asking. Opening a pull request and merging still need the owner's OK. The
  repository is public: a pushed branch is visible to everyone.
- Nothing is merged, or called done, until the full run has passed on the final commit (read the result; do not assume it). A
  failure is reproduced locally with that job's `run:` line, after `npm run build`.
- Run the full suite locally only when GitHub cannot (no network, Actions down) or the owner asks. A plan or spec that asks for
  `npm test` or `npm run test:ui` on the final commit is met by a passed full run on GitHub.

1. `npm run build`, then `node tests/npm_test.js --group guards` (under a minute), and the Vitest files and `tests/*.js` checks of the
   area you changed. For a change to `core/` or an engine, also `npm run test:unit` (and `npx vitest run --sequence.shuffle` for a
   new suite). For a change to the page's text or controls, also `node tests/snapshot_ui.js`: baselines are updated locally (item 6).
2. Run the specific `test_*.js` file(s) relevant to what changed (`node tests/ui_scripts.js test_foo.js`; CI runs all of them), plus a
   broader sweep if the change touches `simulate()`/`simulateHistorical()`,
   `syncControls()`/`syncContributionControls()`, or the shared per-year loop. Single-script runs read whatever
   `dist/` currently holds, so run `npm run build` first (or keep `npm run dev` running); only `npm test` rebuilds for you.
3. Mobile-width check for any new sidebar field or result card (390×844
   viewport): `document.documentElement.scrollWidth >
   document.documentElement.clientWidth` should stay `false`. A check of a sidebar field needs that field's section
   screen showing (under the show-all preload a first visit shows the inputs view; without it, call
   `__test_openSection(key)` first), or it measures the dashboard only.
4. If the feature has a UI toggle, verify with Playwright that toggling it
   actually changes `window.fireProjectionRows`/the relevant DOM output — not
   just that the checkbox's own `.checked` state is correct.
5. If the feature touches anything `position:sticky`, verify with an actual
   scroll gesture (`page.mouse.wheel(...)`), not `window.scrollTo()`.
6. A pure refactor leaves the snapshot baselines untouched: **only run `npm run snapshot:update` for an intended behavior
   change**, and say so in the commit.

## Docs are updated with the code change (reference.md excepted during the batch plan)

- User-facing change → update `README.md`'s feature list in the same commit.
- Architectural change (new shared helper, new US/Canada divergence, new
  gotcha) → update this file or the area's topic file in the same batch of work, not as a later pass.
- `docs/reference.md`: Batch 1 was consolidated into it early (2026-10-03, at the
  owner's request; see its "Batch 1" section). For the remaining batches in
  `docs/next-batches-plan.md`, do **not** edit it per batch unless the owner asks.
  Append findings (decisions, verified
  figures with primary-source citations and dates, gotchas, before/after
  tables) to that batch's "Batch notes" section in `docs/next-batches-plan.md`
  in the same PR; one consolidation PR moves them into `docs/reference.md`
  after the last batch. Outside that plan, update `docs/reference.md` in the
  same batch of work as before.
- The repo may exist as multiple independent local clones with no shared
  remote, so these docs — kept current in the repo itself — are what let a
  future session with no memory of this conversation pick up accurately from
  the repo contents alone.
- A change to an area updates its `docs/architecture/` topic file in the same commit; a new area gets a new topic file and a
  line in the list below (`tests/doc_paths.js` checks that every topic file is listed there and every listed file exists).

## Topic files

Read the one for the area you are touching. Each lists its related topics.

- [engine.md](docs/architecture/engine.md) — `runProjection`, the run context and its shape, year sources and modes, per-year helpers, `bal`, withdrawals, the hot-path rules, the death clamp.
- [magi-iteration.md](docs/architecture/magi-iteration.md) — the MAGI iteration, two-return years, the 162(l) estimate, the IRMAA lookback and appeal.
- [cliff-plan.md](docs/architecture/cliff-plan.md) — the per-year solver, the run modes, planning, the cliff-plan test hooks (US).
- [us-federal-tax.md](docs/architecture/us-federal-tax.md) — federal deductions, QBI, the filing-status table, the IRA deduction phase-out, child credits.
- [us-state-tax.md](docs/architecture/us-state-tax.md) — `STATE_RULES`, `stateIncomeTax`, the mechanisms and the `sources` scratch objects.
- [us-health.md](docs/architecture/us-health.md) — Medicaid and the premium-credit floor, ACA eligibility, Medicare and IRMAA gating.
- [us-accounts.md](docs/architecture/us-accounts.md) — the eight accounts and the ledger, workplace-plan coverage, traditional IRA basis, contribution limits, the early-withdrawal penalty, per-partner shares.
- [self-employment.md](docs/architecture/self-employment.md) — self-employment tax, the Solo 401(k), 162(l), `self` streams (US, E1c).
- [inherited-accounts.md](docs/architecture/inherited-accounts.md) — inherited IRAs and Roths: the ledger, the draws, state kinds, the last resort (US, E1e).
- [lists.md](docs/architecture/lists.md) — the add-as-you-go lists, income streams, one-time income, spending tiers, children, loan schedules.
- [canada-accounts.md](docs/architecture/canada-accounts.md) — Canada's RRSP and TFSA per partner: the pooled balances and Partner A's share, contribution room, the meltdown, the locked-in accounts (LIRA, LIF).
- [canada-draw-plan.md](docs/architecture/canada-draw-plan.md) — Canada's draw order and income lines, the yearly draw plan (`drawPlan`), the plan search and its card.
- [canada-tax.md](docs/architecture/canada-tax.md) — Canada federal and provincial tax, credits, OAS recovery, payroll items, the after-tax estate.
- [canada-benefits.md](docs/architecture/canada-benefits.md) — `BENEFIT_RULES`, `benefitsFor`, GIS and the provincial programs.
- [inputs-and-ui.md](docs/architecture/inputs-and-ui.md) — `defaults`, `normalizeState`, `FIELDS`, the sync functions, `render()`, charts, MCP, the wizard, the dashboard tiles, the input rail, the docked panel and the phone's screens.
- [module-system.md](docs/architecture/module-system.md) — the `core/` and `ui/` topic folders, modules, seams, state modules, `main.js` and wiring functions, the load-time guard, the extraction, regroup and comparison tools.
- [us-social-security.md](docs/architecture/us-social-security.md) — the US Social Security inputs, the benefit basis and the claim-age factors, the one benefit formula (`social-security.js`), claims now and collecting.
- [help.md](docs/architecture/help.md) — the help file: its pages, blocks, figures, worked examples, the register of checks, coverage, the links from the planners.
- [market-scenarios.md](docs/architecture/market-scenarios.md) — the marketScenario input, the scenario year source, runSourceFor (the run choke point), pricing under a scenario, scenario mode (snapshot, banner, autosave, undo, reset).
- [test-inventory.md](docs/architecture/test-inventory.md) — every test, bench and scan script and what it covers.
- [overview-diagrams.md](docs/architecture/overview-diagrams.md) — Mermaid diagrams of the whole project: build and delivery, the source tree and seams, start-up, one input change, the engine's year, the analyses above the engine.
