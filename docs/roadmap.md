# Roadmap

Planned work, in priority order. Sources: the earlier modeling-refinement list
(what is done / not done is folded in below) and an external review of the US
engine's ACA / IRMAA / payroll-tax handling.

**Status (as of 2026-12-31):** US V346 / Canada V200. What is still open, with a proposed order, is in
"Open work" just below; the sections after it are the record of the earlier plan. Every PR goes to `main`. The batch
details, the owner's decisions and the per-batch notes stay in `docs/next-batches-plan.md`.

## Open work (2026-12-31)

First collected on 2026-12-24 from the UI brainstorm, the first-user feedback plan, the cliff-plan validation and the batch plan; checked again against the
code, the merged pull requests and the newer documents on 2026-12-31. The big feature batches are done. The order under "Next" is the one the owner took up on 2026-12-31.

### Next
1. **State tax of high incomes in Rhode Island and Colorado:** built as US V346, to merge
   ([plan](superpowers/plans/2026-12-31-rhode-island-colorado-deductions.md)). What other states leave out is under "Accuracy" below.
2. **Flexible guardrails, C5** (2-4 days): today's 20% trigger, 10% step and 0.5x to 1.5x band are fixed in code (`src/shared/core/projection/guardrails.js`). Put before
   the cash rate, against the order of 2026-11-16, because the first user called the rule too rigid.
3. **The cash rate over time, C1** (2-4 days): cash earns one fixed rate, in past-market and Monte Carlo years too.
4. **The historical view, M8** (about 2 days): a band and a median, with the failed runs labelled by starting year.

Beside these, by date: the official 2027 amounts as they are published (next section). Before any of the bigger UI ideas: five first-time users on their own
phones ([validation](validation/README.md), row 10), since that can change which ideas matter.

### Done since the list of 2026-12-24
The 2027 refresh (#226), the year table M5 (V273 / V133), moving to another state (E4, V341), moving house in both planners (US V342, Canada V198), buying and selling
costs of a second home, Canada's parity and next roadmaps, Canada's bond defaults (V196), the comfortable-spending line (V340), and the first-time-user and usability fixes (to #271).

### Accuracy (`docs/validation/README.md`, "Still to do")
- **State rules left out or approximate**, in the order of `docs/validation/2026-12-28-state-tax-by-state.md`: Hawaii's ceiling on gains, Medicare premiums (Idaho, Missouri, Wisconsin, New Jersey), the credits
  for two earners. These are too high, so a plan looks worse than it is. Too low, so a plan looks better than it is: DC with itemized deductions (up to $1,388 a year), Minnesota's standard deduction from $244,400 of income ($405), Ohio's joint credit ($389), 
  Illinois's exemptions ($194) and West Virginia ($115).
- **Colorado's step at $300,000 of federal income as a line the conversion plan can stay under.** Today a plan can sit a few hundred dollars over it and pay about $1,000 to $2,000 more tax that year
  (Fable review of V346; `docs/architecture/us-state-tax.md`).
- **Rhode Island's retirement income limits for 2027:** the row repeats 2026's $110,500 and $138,100; replace them when the state publishes 2027's.
- **Small federal findings** 4, 5, 6 and 8 of the veracity report: the owner decides. Finding 2 (California's amounts of 2025) goes with the refresh.
- **The ACA floor gap** and the **bond reserve** follow-ups: "Loose ends" below. Canada still lacks the rule that buys the reserve on day one for somebody who retires now.
- **Only people can do:** a tax professional reads five to ten sample years; the eleven households in a paid planner; five first-time users.

### The 2027 tax-year refresh
**Merged as #226 (2026-12-26).** The 2027
figures are a second set beside 2026's, picked by the plan's first year, so US federal and Canadian income tax for a plan starting in 2026 change only
where a 2026 figure was wrong; some state and province rows were corrected.
- **Where each figure comes from:** `docs/help/figure-sources.js` (document, page, date), shown in the help.
- **What is left to read:** [canada-figures-to-check.md](canada-figures-to-check.md) (two rows), and what the notes of single states call second-hand.
- **Estimated amounts to replace (US V312 / Canada V166):** the help page "Estimated amounts for 2027" lists them; `grep -rn "estimated:" src` finds them.
  Expected: CPP maxima and the GIS tables in January, the states' forms from January, Michigan's and Idaho's after the price index of December (mid-January),
  the provincial benefits in July.
- An applied US plan stores the tax year it was made for, so every applied plan reads as made for different inputs from 1 January, and one
  made for a market-history goal stops being used until it is searched again.
- Some states and provinces publish late; the notes above list what was not found.

### UI ideas still open (`docs/superpowers/specs/2026-12-18-ui-brainstorm.md` has each write-up)
Q1 to Q12, M1, M2, M5 and M6 are done, or done apart from a part left out on purpose (see each idea's Status line). M4 was
replaced by the input rail.
- **Small:** Q13 inline card styles into classes (US 63, Canada 9 inline styles; makes later restyles cheaper);
  Q14 a type and radius scale (41 font sizes, 19 radii).
- **Medium:** M3's remaining part, the two partners side by side in the input groups; M7 the desktop chart toolbar (the phone's folds since V261 / V126); M8 the historical view as a band with
  labelled failures; M9 the cash-flow palette in three families; M10 chart colors from the CSS tokens; M11 quieter
  example-value markers; M12 the market scenario card's result beside its controls.
- **Bigger:** B1 a plan-at-a-glance age strip; B2 balances by account as a chart view; B3 a tax and bracket view by year; B4
  side-by-side scenario comparison; B5 results-first onboarding; B6's remaining part, named dashboard sections (the tool
  shelf and Explore cover some of it); B7 "what changed" after an edit; B8's remaining part, a table behind every chart (the
  touch readout is done).
- **Input rail PR 4**'s remaining part: expand a card in place (C5). Dragging, resizing and the one to three columns are done
  (US V308 / Canada V163; `docs/architecture/inputs-and-ui.md`, "Columns, dragging and resizing").

### First-user feedback still open (`docs/superpowers/specs/2026-11-15-first-user-feedback-plan.md`)
- **C1** the cash rate over time, **C5** flexible guardrails, **C4** the Social Security means test: C5 first, then C1 (see "Next"), then C4.
- **D1** is E4 (built). **D2** asset allocation by age, **D3** Monte Carlo shocks beyond returns (lower returns are shown since #242) and **D4** responses to
  markets wait for the owner to pick them.
- **V1 follow-ups:** the state figures not final or not modeled when read (New York, Ohio, Louisiana, Michigan, DC); do them
  with the 2027 refresh. **V2** a worked household for each remaining state and province (MA, CA, MN and ON are done).

### Cliff plan (`docs/validation/2026-12-20-cliff-plan-validation.md`, "Findings", and the work after it)
Done since the validation:
- **V268** a year that fits under the ACA 400% line keeps its credit. **V269** Plan for heirs, with the heirs' own tax rate (finding 8).
  **V270** Search deeper on the Plan optimizer.
- **V271** the summary marks a planned year the projection did not follow, and says when it counts on Medicaid; the ACA help mentions Form
  8962's rounding (findings 4 to 7).
- **V272** with guardrails on, a plan cannot win by spending less than having no cliff plan
  (`docs/superpowers/specs/2026-12-24-guardrails-plan-spending-design.md`).

Decided, not to build:
- Offering the previous plan as a candidate in each planning (finding 3): dropped 2026-12-24.
- The conversion fine-tuning step in the Quick search: it stays in Thorough only (owner, 2026-12-17 and again 2026-12-24).

Open, neither one planned:
- A "close call" line when a very different conversion ladder scores almost the same (finding 2). Recommendation: skip it unless asked for.
- The two market-history goals do not use V272's spending rule, so with guardrails on a plan picked under them can still spend less (the note says so).

### Batches still open (`docs/next-batches-plan.md`)
- None as a batch. **E4** is built (V341), and **Batch 8** was replaced by the claiming card. The Canada items (**4A / 4B**, the CPP / OAS claim-age basis, withdrawal timing, the
  bond reserve rules) were built through [canada-parity-roadmap.md](canada-parity-roadmap.md) (V151 to V156) and [canada-next-roadmap.md](canada-next-roadmap.md) (V157 to V162).
  Left out there: an automatic yearly tax choice (measured, not built) and a province move.
- Small: living costs from an HSA from 65. The bond reserve follow-ups and the backlog items under "Loose ends" below are still open.

## Current plan (revised 2026-10-22; supersedes the Phase 3 and "After Phase 2" lists where they differ)

**What changed (owner, 2026-10-22, after an assessment of the whole project):** the
refactor queue (TypeScript, centralized state writes, Vite, merging the engines) is
no longer a gate in front of feature work. It was ordered by technical dependency,
not by value, and the code is already modular, stateless, exact to the cent and well
tested. Instead: a short prep phase that lowers the cost and risk of everything after
it, then real users on the US planner, then the feature batches in an order their use
informs, with each remaining refactor pulled in only when a feature needs it.

Each batch (or sub-batch) is one PR into `main`, reviewed by the owner before the
next starts. The batch specs are the sections of `docs/next-batches-plan.md` named
below.

### Done
- **1. Historical parity (2B)** and gradual bond refill.
- **2. US tax and Medicare:** Medicare delayed while working, age-based and senior
  deductions, simplified itemizing.
- **3. Retirement accounts and early-withdrawal rules:** 3A per-partner account
  model, 3B penalty-aware withdrawals, 72(t) per account and Rule of 55; 3C
  redesigned as the cliff plan
  (`docs/superpowers/specs/2026-10-07-cliff-plan-design.md`).
- **7. Dependents and the tax update** (7A-7O): children, US federal credits, the
  state rules table (50 states and DC), the Canadian federal credits, the
  provincial rules table, the income-tested benefits.
- **IRMAA MAGI fix.**
- **E1-E3 (life events):** income character (E1a-E1e: contribution limits, income
  streams, self-employment, one-time income, inherited accounts), E2 adoption, E3
  the IRMAA appeal.
- **Modular build, stages 0-4** (below).
- **Core regroup** (`docs/superpowers/specs/2026-10-21-core-regroup-design.md`,
  `docs/superpowers/plans/2026-10-21-core-regroup.md`): `core/` and `ui/` are topic folders.
- **Vitest** (`docs/superpowers/specs/2026-10-21-vitest-design.md`, `docs/superpowers/plans/2026-10-21-vitest.md`):
  `tests/unit/` holds the `core/` suites, per planner, in a fresh module graph per test, run by `npm test`.
  Further conversions are follow-up, not a prerequisite.
- **Stateless engine** (`docs/superpowers/specs/2026-10-22-stateless-engine-design.md`,
  `docs/superpowers/plans/2026-10-22-stateless-engine.md`, PRs #28-31): `runProjection(ctx, ...)` and every engine module
  (its import closure, `computeCliffPlan`, `core/analysis/`, `core/optimizer/`) read a run context passed first and never
  the store; variants run on shallow copies through `variantContext` / a `contextFor` factory. Guarded by
  `tests/engine_purity.js` and `tests/unit/shared/engine-ratchet.test.js`; every stage was exact, parity-identical
  (`tests/analysis_parity.js`) and within the +5% timing gate.

### Next, in order

**Prep (about a week; nothing new reaches users, but every later step gets cheaper or safer):**

1. **Slim CLAUDE.md** (about a day; this is also the docs refresh). CLAUDE.md is about 175 KB, and every
   Claude session on the repo pays for it. Most of it is feature write-ups ("Architecture, per planner
   file" about 67 KB, "US vs. Canada" about 29 KB, "Files" about 22 KB, "Add-as-you-go lists" about 18 KB),
   while the rules every task needs (Commands, Where new code goes, Where a new test goes, Adding UI code,
   the testing checklist) are about 15 KB together. Target: CLAUDE.md at about 15-20 KB, holding the rules,
   the invariants that cause silent bugs (one context shape, the MAGI-iteration snapshot rules, `seOn`, the
   `needsPerPerson` flag, money-field parsing) and one pointer line per topic. Each feature write-up moves to
   `docs/architecture/<topic>.md` (MAGI iteration, the cliff plan, state tax, Canada benefits,
   self-employment, inherited accounts, ...), read only when touching that area. `tests/doc_paths.js` and the
   regroup tool (`scripts/lib/regroup.js`) check and rewrite the `src/` paths in CLAUDE.md: point both at the
   new folder too, and check that every topic file CLAUDE.md links to exists. A proposed outline of the new
   files goes to the owner before anything moves.
2. **Triage the root `test_*.js` scripts** (a few hours). The 19 Playwright scripts at the repo root have
   been through the module split, the core regroup and the stateless engine without CI running them. Run
   each once; fix and wire into CI (one Playwright step; each script must earn its run time) the ones that
   guard real UI behavior (the wizard, children, income streams, inherited accounts, ...); delete the rest.
   **Done (2026-10-23):** all 19 passed and each covers something `npm test` does not, so none was deleted (owner
   decision). `tests/ui_scripts.js` runs every root `test_*.js`, two at a time (`npm run test:ui`, about 4 minutes), as its
   own CI step after `npm test`. The three optimizer scripts check the engine through hooks: moving them to Vitest is a
   later task.
3. **Responsiveness** (one to two days; two PRs; proposal
   `docs/superpowers/specs/2026-10-22-responsiveness-proposal.md`). Each slider step runs `render()` synchronously:
   about 30 ms in the default view, but about 1.25 s in the Monte Carlo view (1,000 paths re-run per step), and
   Monte Carlo is unseeded, so its success rate changes on any re-render. PR A: seed Monte Carlo from the inputs
   (mulberry32, as `tests/historical_rates.js`), and add a bounded result cache for `simulate` /
   `runHistoricalCycles` / `runMonteCarlo` in the store layer, keyed on the tax year, the state JSON, the plan, the
   overrides and the call's arguments (safe since the stateless engine; same pattern as `cliffPlanCache`);
   `snapshot_ui` moves for the Monte Carlo figures only, stated. PR B: field listeners call `scheduleRender()`: the
   cheap part once per frame, the Monte Carlo and historical views and the open analysis cards on release or after
   about 250 ms idle (dimmed while stale); programmatic callers keep a synchronous `render()`; tests flush with
   `__test_flushRender()`; timing script `tests/bench_input.js`. After item 2 because the root UI scripts are what
   catch a control that stops refreshing; before real users because a frozen slider and a jittering success rate
   are first-impression problems.
   **PR A done (2026-10-23, #37):** seeded Monte Carlo, the Monte Carlo summary and the bounded result cache
   (`docs/superpowers/specs/2026-10-23-responsiveness-a-design.md`). **PR B** (deferred rendering):
   `docs/superpowers/specs/2026-10-23-responsiveness-b-design.md`.
4. **Correctness spot-check** (a day or two), before real people make decisions with it: run 4-6 households
   (a single person, a couple, an ACA-cliff case, an RMD and IRMAA case, one Canada household) against the
   IRS and state worksheets, the CRA calculator or a second calculator, one tax year at a time (a year's
   federal and state tax, the ACA premium credit, the IRMAA tier), since no outside tool models a whole
   projection the same way. It catches the errors where a test and the code share one misunderstanding.
   Record the households and the sources in the verification backlog of `docs/next-batches-plan.md`.
5. **Optimizer wording** (about an hour; the wording item of Batch 5, pulled forward): the UI says the
   optimizer "searches for a tax-efficient strategy", not that it finds the best one (coordinate ascent over
   a discontinuous objective is not a global optimum), so nobody treats its output as the single right
   answer for a real conversion decision.
   **Done (2026-10-23, branch `claude/optimizer-wording`):** the cards are now the "Roth conversion bracket
   search", the "RRSP meltdown bracket search" and the "Withdrawal & conversion strategy search" (buttons
   "Search →"); "Recommended" became "Suggested"; the per-year and multi-lever results say the search can miss
   a better schedule; the live toggle is the "Tax-aware withdrawal order". Text only (`snapshot_ui` text
   hashes moved; projections identical).

**Then real users (in parallel with the next batch):** hand the US planner to its first real users (family
members around 60 whose questions are Roth conversions and a bond bucket, both already built). What they
trip over decides the feature order below: anything that stops them getting an answer they trust (a
confusing input, a missing account type, a result they cannot interpret) jumps to the front, even if it is
not on this list. The alternative (owner's call): do Batch 5 first so they see a more finished optimizer; the
cost is about two weeks before learning how they use the tool, and guessing which objectives matter.

**Then the feature batches** (default order; the users' feedback reorders it):
- **5. Optimizer** (`docs/next-batches-plan.md`, "Batch 5: optimizer"): a selectable objective (lifetime tax,
  healthcare cost, ending net worth, legacy, IRMAA, ACA subsidy, RMDs, balanced; the users' questions decide
  which matter and how to word the choice). **Done (2026-10-30; the last piece, step 5, is US V149):** the old per-year search and its
  30-year cap (`ROTH_PER_YEAR_MAX_WINDOW`) were deleted in Batch 5 step 5, so the cap is moot; the follow-ups are listed in the Batch 5 status line of
  `docs/next-batches-plan.md`. First because the optimizer is the US planner's headline value and where the Roth-conversion question lives.
- **E4. State relocation (US)**: built (US V341; `docs/next-batches-plan.md`, "Batch E: life events", E4).
- **6. Social Security and others** (**the US Social Security items are built, V181-V197, and so is the HSA, 2026-12-26;
  the CPP/OAS basis (Canada V151 to V156)**; `docs/next-batches-plan.md`, "Batch 6"): guided PIA estimate, claim-age
  rules, spousal and survivor benefits, trust-fund benefit-cut what-if; HSA; CPP/OAS claim-age basis; loose
  ends. Its first task is unit tests for the Social Security module (about 42% covered today). E4 and 6 may
  swap if the users' questions are about Social Security first.
- **4. Canada** (**done through the parity roadmap, V151 to V156**; `docs/next-batches-plan.md`, "Batch 4"): 4A mixed withdrawals, 4B the optimizer port. The
  engine merge is decided here (below). After the US work because the US planner has the real users.
- **8. Social Security survivor-claim optimizer** (**replaced by the claiming card**,
  `docs/superpowers/specs/2026-11-21-ss-claiming-optimizer-design.md` section 3; `docs/next-batches-plan.md`, "Batch 8"): when a surviving
  spouse should start the survivor benefit and their own benefit, and when to switch, in both orders.

Withdrawal timing follow-ups (US shipped opt-in 2026-11-28, `docs/superpowers/specs/2026-11-28-withdrawal-timing-design.md`):
the US default flipped from `end` to `mid` (follow-up A, 2026-11-28, V207, plan
`docs/superpowers/plans/2026-11-28-withdrawal-timing-default-mid.md`). The Canada port is planned and reviewed, on hold for later
(owner, 2026-11-28): `docs/superpowers/plans/2026-11-28-withdrawal-timing-canada.md` (default `'end'`, so Canada's results do not
move). **Built in Canada V151** (parity roadmap PR 1), and new Canadian plans start at mid-year since V160. As first written: after it, flip Canada's default to `'mid'` in its own small PR; the US-only `'end'` pins that would then need a Canada pin:
`tests/unit/shared/moves.test.js`, `tests/unit/shared/maintained-reserve.test.js`, `tests/helpers/plan-households.js`.

Later, not scheduled: E5 (real assets), the Canada province move, and Monte Carlo in a Web Worker (the engine is
DOM-free and context-driven, so it can run off the main thread; the single-file build would need the worker inlined
from a Blob URL, to check in Safari and Firefox; only if prep item 3's deferral and cache are not enough).

### The remaining refactors: pulled in on demand, never a gate

The rest of section 11 of `docs/superpowers/specs/2026-10-10-modular-build-design.md` no longer has its own
slots (the earlier order, by dependency, was TypeScript, centralized state writes, Vite, merging the engines):
- **Centralized state writes:** done as item 6 (2026-12-08), through the undo history (`docs/superpowers/specs/2026-12-07-undo-history-design.md`, four PRs): PR 1 (#154) added the edit module `src/shared/core/edits.js`, the Undo menu and the nine actions, with a static ratchet (`tests/state_writes.js`) and a report-mode runtime check; PR 2 (#155) moved the field listeners, the button groups and the wizard; PR 3 (#156) moved the list rows, the plan start inputs, the survivor selects, the withdrawal-rate boxes, the goal chips and the dismissal clicks; PR 4 (this PR) moved the clamps, the MCP tool and the test hooks, and made the runtime check fail a root UI script. Only `edits.js` and the two `main.js` start-up lines write `state` now.
  CLAUDE.md ("State and the sanctioned writes") describes the single write path. Dependency-tracked recomputation (re-running
  only what an input affects), if it is ever wanted, belongs here too.
- **TypeScript:** no conversion. Add `// @ts-check` with JSDoc types on `core/`, checked by `tsc --noEmit` in
  `npm test`; no change to the build or the single-file output. Start with the run context (one `RunContext`
  typedef would have caught the stateless engine's context-shape slip) and the modules a batch is already
  editing; expand only if it earns its keep. The convention differences the stateless engine left (functions
  taking `inputs` rather than `ctx`, `lambdaEstimate({ ..., ctx })`, `wd.ctx`) are listed in CLAUDE.md for it.
- **Vite:** dropped. `npm run dev` already rebuilds on save, and the unit tests need no build; a second
  toolchain is not worth a seconds-level gain.
- **Merging the US and Canada engines:** decided at Batch 4. If porting the optimizer to Canada would mean
  writing it twice, merge then; otherwise leave the two year loops separate, as they were kept on purpose
  (`docs/phase2-refactor-plan.md` section 7, step 4.5). The largest and riskiest refactor, so it happens only
  for a concrete payoff.

Documentation: `docs/reference.md` is updated once, after the last batch, from
the per-batch "Batch notes" kept in `docs/next-batches-plan.md` (the one exception
so far: the modular-build refresh of its layout sections, 2026-10-21). The
CLAUDE.md split (prep item 1) moves feature write-ups to `docs/architecture/`; it
does not replace that consolidation.

Not modeled by decision: charitable itemized deductions, Medicare late-enrollment
penalties, the Social Security earnings test, WEP/GPO (repealed), territories
(Canada), local income taxes (except a flat county rate for MD and IN, 7D).
Medical expenses over 7.5% of AGI are deducted since 7O.

## Phase 0: baseline
- `npm test` green (golden, historical_tax_indexing, dividend_income,
  medical_inflation, irmaa_gating, roth_early_access, tax-brackets (Vitest),
  historical_bond_yield, rmd_age).
- Confirm CI is green on `main` (Actions tab).

## Phase 1: bug fixes (US unless noted) — done
Each item is its own commit with its own test; docs and the version badge are
updated in the same commit.

1. **IRMAA startup MAGI.** Inputs for MAGI one and two years before plan start;
   used for the 2-year lookback in years 0 and 1, simulated MAGI afterward.
   Blank inputs keep the old behavior (year-0 MAGI stand-in).
2. **IRMAA boundaries.** Exact CMS thresholds with `<` comparisons instead of
   `749999` / `499999`.
3. **Additional Medicare Tax.** 0.9% of wages above $250k (MFJ) / $200k (single);
   statutory, not indexed.
4. **ACA coverage model.** Explicit per-partner coverage (employer / ACA /
   other) and whether a working partner's employer plan covers the spouse;
   default reproduces the old "ACA only once both have stopped working" rule.
5. **ACA MAGI iteration.** Compute ACA MAGI including this year's discretionary
   withdrawals and conversions by iterating to convergence; applies to the
   subsidy, the displayed healthcare cost, and the 400%-FPL cliff guard the
   Roth-conversion sizing uses.

Canada has no ACA, IRMAA, or Additional Medicare Tax equivalent. The Canada
survivor-income loose end was checked in this phase and was a real bug (fixed,
with the US extra-income variant; see `docs/reference.md`).

## Phase 2: refactor (separate branch, not merged back) — done
All four items are complete (see `docs/phase2-refactor-plan.md`; item 4 was shared regions kept in sync by `scripts/sync-shared.js`, later replaced by the modular build (below), with the two `runProjection` year loops deliberately left per-country). Deferred follow-ups are listed under "After Phase 2".
No behavior change; `npm test` must stay identical throughout.
1. Merge `simulate()` and `simulateHistorical()` into one engine; only the
   per-year return/inflation source differs.
2. Extract per-year helpers (coverage/ACA eligibility, MAGI, healthcare cost,
   withdrawal cascade).
3. Consolidate the `ids` / `syncControls` / `syncContributionControls` wiring
   into a single field registry.
4. Share structure between the US and Canada planners (files stay
   self-contained; no build step). (Superseded by the modular build.)

## Modular build (stages 0-4) — done
The source moved to `src/` as ES modules, with an esbuild build to one
self-contained file per planner in `dist/` (CI keeps the build as an artifact and publishes `main`'s to GitHub Pages; the deploy
was removed on 2026-10-22 while the repository was private and restored on 2026-11-04); no
behavior change. Specs: `docs/superpowers/specs/2026-10-10-modular-build-design.md`
and `docs/superpowers/specs/2026-10-15-stage4-ui-design.md`. Stage 4 was merged by
PR #24. The follow-ups are in "Current plan".

## Phase 3: remaining items (a branch per group)
- **Done (Batch 2).** **Medicare enrollment:** configurable (still working at 65, employer
  coverage, delayed Part B).
- **Done (2026-10-30, step 5 retired the old search; the follow-ups are in `docs/next-batches-plan.md`): Batch 5.** **Optimizer:** user-selectable objective (lifetime tax, healthcare cost,
  ending net worth, legacy, IRMAA, ACA subsidy, RMDs, balanced); raise or remove
  the 30-year cap (`ROTH_PER_YEAR_MAX_WINDOW`; moot, the search and the cap were deleted in Batch 5 step 5); reword UI
  as "searches for a tax-efficient strategy" (coordinate ascent over a
  discontinuous objective is not a global optimum). The wording is pulled forward into the
  prep phase (Current plan, prep item 5).
- **Done (Batch 2; medical in 7O).** **Itemized deductions** (mortgage interest, charity/QCD, medical, SALT) and
  **age-based deductions** (65+ additional standard deduction, the temporary
  senior deduction with phase-out). Build together; verify current IRS rules
  and the SALT cap first.
- **Done in part (7C/7D: each state's notes show under the selector; local taxes only for MD and IN).** **State-tax scope:** state clearly in the UI that the state model is
  simplified (no local taxes, some credits, state itemizing, pension exclusions,
  after-tax IRA basis (federal: done in the IRA deduction PR 2, 2026-11-04, the Form 8606 pro-rata recovery; the state
  treatment stays open), some capital-gain rules, phase-outs).
- **Done (US V181-V197).** **Social Security:** ssa.gov estimate assumes earnings continue to claiming
  (too high for an early retiree); no trust-fund benefit-cut scenario; spousal
  and survivor rules simplified.
- **Done (2026-12-26, US).** **HSA** account type, with medical care costs of their own and changes to them by age
  (`docs/next-batches-plan.md`, "Batch 6 notes"). Open from it: living costs from the HSA from 65.
- **Done (7J; the claim ages with the parity roadmap).** **Canada:** federal age amount and pension income credits (verify current
  amounts); CPP/OAS claim-age adjustments (a design decision, since it changes
  saved scenarios).

## After Phase 2 (decided, not yet scheduled)
Done in a follow-up branch started once the exact refactor (2A) is green, in
this order, each its own commit with a before/after on the default scenario's
historical and Monte Carlo success rates:
- **Done (Batch 1).** **Historical parity (2B):** the backtest/Monte Carlo engine gains what the
  standard engine already has: pre-retirement bond ladder (sized from plan
  inflation), smooth withdrawals, applied/override and live withdrawal mix,
  MAGI safe room, the `age` argument to `solveRothConversion`, and the extra
  row columns (US all; Canada ladder, smooth, columns only).
- **Done (Batch 1).** **Gradual bond refill (historical only):** in up years move at most one year
  of that year's expenses from stocks into the bond bucket until it reaches its
  target (today it refills all at once). The standard projection never refills.
  Down years: cash, then bond buckets, then stocks via the mix modes.
- **Done (3B).** **Penalty-aware mixed withdrawals (US, both engines):** when the 10% early
  penalty applies, draw taxable first, honor Rule of 55 / 72(t), and apply the
  mix (smooth/applied/live) only where no penalty is owed. Changes standard
  and historical numbers together; see `docs/phase2-refactor-plan.md` A.5.
- **Superseded (3C, by the cliff plan).** **Use the safe-MAGI room wherever withdrawals are chosen (US):** today
  `magiSafeRoom` (the headroom under the ACA 400%-FPL cliff and the next IRMAA
  tier) caps only the Roth conversion and the live withdrawal mix. The default
  draw, smooth withdrawals, and the applied/optimizer mix schedules ignore it, so
  they can push MAGI over a cliff that the engine then merely charges for.
  Make every withdrawal path respect the remaining room (prefer drawing taxable
  gains or Roth when traditional would cross a cliff, within the same
  penalty-aware rules), in both engines, with the ceiling computed every year
  (`usesMagiRoom` on for the bucket mode). Lands with or right after the
  penalty-aware mixing change; it changes standard and historical numbers, so a
  before/after on the default scenario is required. See
  `docs/phase2-refactor-plan.md` A.7.
- **Done (Canada's yearly draw plan, parity roadmap).** **Canada mixed withdrawals:** taxable / RRSP / TFSA mix, with the OAS
  clawback threshold as the income-room limit and no penalty gating; needs the
  shared withdrawal module from Phase 2 first (A.6).

## Loose ends
- **Bond reserve roadmap (owner, 2026-12-10).** The history search ships with the bond settings off (Step 0). Next: a
  default of 2 retirement bond years (US, 0b); draw-rate test households and a failed-years ranking key (Step 1); then the
  reserve converts to stocks over N retired years (Step 2), a drawdown trigger (Step 3), a retire-now household holds its
  reserve from day one (Step 4), net sizing with a cap (Step 5), and defaults, the bond settings back in the search and the
  Canada port (Step 6). Spec: `docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`. **Step 2 built
  (2026-12-12, PR C, US V238):** `bondGlideYears` (default 0, off), the search's (size, glide) pair behind the still-off
  `HISTORY_BOND_SEARCH`; spec `docs/superpowers/specs/2026-12-12-bond-reserve-step-2-glide-design.md`, measurement in
  `docs/reference.md` ("Bond reserve Step 2 (PR C)"). **Step 4 built (2026-12-12, PR A, US V239):** a retire-now Build plan buys its
  reserve on day one inside the retirement accounts and its top-up never sells brokerage stock; three sliders for the bonds owned now;
  `bondBuyStart` / `bondBuyYears` (when a later retiree buys, "buy over X years", H14); the held glide coordinate in the search; spec
  `docs/superpowers/specs/2026-12-12-bond-reserve-step-4-held-now-design.md`, measurement in `docs/reference.md` ("Bond reserve Step 4
  (PR A)"). **Step 3 built (2026-12-13, PR N1, US V240):** `bondDrawdownPct` (default 0, off), the drawdown trigger: in the bucket
  mode a year is down when stocks, after inflation, ended last year more than X below their peak since the plan began; the standard
  projection never reads it; not searched; spec `docs/superpowers/specs/2026-12-13-bond-reserve-step-3-trigger-design.md`,
  measurement in `docs/reference.md` ("Bond reserve Step 3 (PR N1)"; the scratch reproduced exactly; X 10 cuts failed years at
  every key). **Step 5 built (2026-12-13, PR B, US V241):** `bondSizing` (`'gross'` | `'net'`, default `'gross'`: each reserve year
  net of the Social Security and pensions the plan pays in it) and `bondCapPct` (0-50, default 0: the maintained reserve capped at a
  share of the investable portfolio), both off and not searched; spec
  `docs/superpowers/specs/2026-12-13-bond-reserve-step-5-net-sizing-design.md`, measurement in `docs/reference.md` ("Bond reserve
  Step 5 (PR B)"; the scratch reproduced exactly; the cap at 25% is the clear gain, net sizing's gain is mostly a smaller reserve).
  **Step 6 PR 1 built (2026-12-15, US V242):** the US defaults are 4 years, a 5-year glide, trigger 10, cap 20 (gross) for a new plan
  and Reset; a saved plan keeps its own settings (the save migration, with a note offering the new defaults); spec
  `docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md`, measurement in `docs/reference.md` ("Bond reserve Step 6
  (PR 1): the US defaults").
  **Step 6 PR 2 merged (#170, 2026-12-15, US V243):** the US history search searches the reserve's size and glide again
  (`HISTORY_BOND_SEARCH` true), never below the bonds a Build plan owns, the card names the reserve shapes that held up about as well
  on the chosen goal (the near shapes, measured against the automatic plan at the winner's settings; the next shape's distance), and
  the bonds tile shows the capped reserve once retired; plan `docs/superpowers/plans/2026-12-15-bond-reserve-step-6-pr2-search.md`,
  measurement in `docs/reference.md` ("Bond reserve Step 6 (PR 2): the US search and card"; the search is +1.78 s median over main's
  bonds-off default, the same as main with bonds on). The Canada reserve series after it is done too (below).
  - **Fixed: the bonds tile showed $0 with a fractional retirement age** (found 2026-12-15 in PR 2's tile work; also on origin/main,
    so not from PR 2; fixed 2026-12-15, US V244 / Canada V112): with `retireAgeA` 60.5 the tile looked its row up at
    `retirementYear - 1` (4.5), which no row carries, and fell back to year 0's $0. Both planners' renders now read the row at
    `reserveReadoutYear(retirementYear)` (`floor(retirementYear) - 1`), and so does the US engine's `bridgeAtRetirement`, which had
    the same strict comparison (a fractional age never recorded the bridge, so the tile would have counted it as reserve).
  - **Fixed (US V245 / Canada V113): the other fractional-age lookups found with that fix.** The retirement-assets tiles
    (`#retireAssets`, `#retireNW`, "when retired at age N"), the printed report's and the scenario comparison's retirement row looked
    up `r.year === retirementYear` and read year 0 at a fractional age ("when retired at age 55"; both planners): they read
    `retirementRow` (`src/shared/core/projection/retirement-row.js`, the row of `floor(retirementYear)`). The US engine's fill records
    (`bondSplitHeld`, `bridgeFilled`, `bridgeShortfall`) tested `year === ladder.rotationEndYear` (4.5, never met), so
    `#bondSplitNote` and `#bridgeShortNote` stayed silent: they record in `lastBuy` (its floor), and the shortfall counts against
    the share the ramp asks for there (`lastBuyProgress`: 1 for a whole-year retirement, 0.9 at 60.5), so a well-funded bridge shows
    none. The same PR made
    `test_bond_defaults_note.js`'s reload carry the save in `window.name` (the probe-page wait timed out on CI).
  - **Fixed (US V247 / Canada V115; owner 2026-12-16: "fill the remainder up to 100% for that year"): the build ramp at a fractional
    retirement age.** The ramp reached only part of its target by the last whole year before a fractional retirement (60.5: the
    window is 0.5-4.5, so row 4 held 90% and the tile read "4.5 years funded"), and with "Buy over" 1 year (a 4.5-4.5 window) it bought
    nothing before retirement. `rotateIntoBondLadder` now asks for the whole target in the window's last whole year
    (`floor(rotationEndYear)`), in both planners; the US `lastBuyProgress` (the fill records' share) went with it.
  - **Fixed (US V249 / Canada V117, fractional-age PR 2): the reserve's size at a fractional retirement age left out loan payments.** The tranches
    are priced at `retirementYear + i` (5.5, 6.5, ...), and `makeProjectedExpense` reads the mortgage through `housingForYear`
    (`schedule.payments[year]`, `schedule.interest?.[year]`) and the loans through `l.payments[year]`, which hold whole years only,
    so a mortgage or loan counted as $0 in every tranche (US 60.5 with the defaults: a reserve of about $403K against $500K at 60). The
    sizing and the FIRE number now read the first retired year (`retiredFrom`, 6 at 5.5), see the series item.
  - **Fractional-age series (owner 2026-12-16): only the retirement ages may be fractional; a job, an income, an expense, a loan and
    a home purchase take a part-year through their month pickers; every other age is whole.** A Fable audit (2026-12-16) found
    exact year and table lookups that a fractional age broke. PR 1 (US V248 / Canada V116, `docs/superpowers/plans/2026-12-16-whole-ages.md`)
    makes the ages whole on load, typing and the MCP tool, which fixes: the RMD divisor / RRIF minimum (`table[age]` fell to the
    fallback rate, US $2M at 72.5: 170,940 against 75,472), the one-time items that never fired at a fractional current age, the
    death-year rules (loans vanished unpaid, no joint return in the death year, no basis step-up), and the key-years table's missing
    rows. PR 2 (US V249 / Canada V117, `docs/superpowers/plans/2026-12-16-retirement-year-lookups.md`): the fractional retirement-year lookups: the reserve and retirement-expense sizing (below), the IRMAA appeal's
    retirement event (`ev[E]` on an Int8Array, lost at 65.5), the maintained-reserve rules and glide starting in the last working
    year, the key-years table's retirement row; all to the first whole retired year (`retiredFrom`; `maintainFrom` for the maintained rules,
    `firstRetiredYear` per person; the build window is unchanged, so at 5.5 the last working year holds the built reserve). PR 3 (done, US V252): buy and sell months for the US
    other assets (the carry and a linked loan follow the months; the price, the sale and its tax stay the year's). Optional hardening once the inputs are whole: `Math.floor` in the RMD / RRIF lookups, a whole `deathYear`.
  - **Not reachable (checked 2026-12-16): the bridge's `prevProgress` at a fractional window start (US).** On paper the bridge-over
    block's `prevProgress` counts year 0 of a 0.5-4.5 window (0.1 in year 1) though the ramp never ran there, but the block cannot
    run in production: a bridge over inside the window is over at retirement too, which sets the bridge target to 0. Only the
    `retireNowBuild` test switch reaches it, with a whole window. `Math.ceil(rotationStartYear)` there would harden it.
  - **Fixed (US V246 / Canada V114): the loose ends found in that PR's review.** `year === firstYear` (US and Canada
    `runProjection`; `firstYear` was the retirement year) never matched at a fractional age, so `firstWithdrawal` stayed 0: `firstYear`
    is now the first year the loop counts as not working (counted up as the loop counts ages, not `Math.ceil(retirementYear)`, which
    a fractional current age can push a year late) (`plan-start-records.test.js`, both planners). Canada's
    `#bondStartNote` tested `retirementYear === 0` where the US tests `< 1`, so a Canada plan retiring within the year at a fractional
    age showed no build note: it tests `< 1` now (`test_fractional_retirement.js`).
  - **Loose ends known from PR 2's measurement:** the owned-bonds floor ignores the cap and the bridge, and no scan household sets the
    bond sliders (only the unit cases exercise it); `next` is often absent on `histWorst` because of its eligibility rules (the worst-10% floor against the current plan).
- **Done (V153, V196): the Canada bond reserve.** The rules were ported in V153 and the defaults measured and set in V196 (`docs/superpowers/specs/2026-12-30-comfortable-spending-and-canada-bonds-design.md`); still not ported: the retire-now day-one placement. As first written: **The Canada bond reserve (later, its own series; owner, 2026-12-14).** Taken out of Step 6: Canada has the basic reserve (5 years,
  held for life, Build / held, the bucket mode) but none of Steps 2-5 (the glide, the trigger, net sizing with CPP / OAS / pensions,
  the cap, the retire-now day-one placement in the RRSP / RRIF and TFSA) and no history search. The series ports those rules, builds
  a synthetic Canada measuring set, and sets Canada's defaults by Step 6's rule with the US default as the prior. What Step 6 found
  and the open questions (the day-one placement, OAS gross of the recovery tax, taking the US default) are in
  `docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md`, "Later: the Canada reserve series".
- **Inputs for Step 6 (owner, 2026-12-13).** When Step 6 sets the defaults and turns the bond search back on:
  - **The optimum is flat, so name a range, not one number.** A 3-year and a 5-year glide land within a few failed years of each
    other, and 10 against 20 for the trigger is within noise. The search and the card show the settings that hold up across
    history, the countries and Monte Carlo at several chunk lengths, and say how close the next ones are. A winner is never
    shown with precision the evidence lacks.
  - **The objective decides the winner.** The two rankings (`histSurvive`, `histWorst`) pick different reserves. The card says
    which one a recommendation serves, and the default is chosen on the measure the owner names.
  - **The framing.** Copy says "these reserve shapes held up in history and simulation", never "your optimal reserve": the
    planner informs, it does not advise.
  - **Later ideas, outside Step 6:**
    - **A real-yield (TIPS) ladder.** The reserve earns historical nominal bond returns. A ladder bought at today's real yield
      and held to maturity behaves like neither, and it protects better when stocks and nominal bonds fall together (2022).
      This needs a new input and a new return series.
    - **A valuation signal.** The trigger reads the drawdown only, by design. A tent sized by starting valuations (CAPE) is a
      different design, with its own out-of-sample test.
- **Moving held brokerage bonds into the retirement accounts** (bond reserve, after Step 4; an asset-location swap). Framed at spend
  time: in a down year before 59 and a half, sell brokerage stocks for the year's spending and move the same amount inside the IRA from
  bonds to stocks, so the reserve ends up in the retirement accounts without a taxed purchase. Measured first and weighed against AC6
  (`docs/reference.md`, "Bond reserve Step 4 (PR A)"); ships only if it adds benefit. The later PR's tests: V4 (a taxed day-one
  brokerage purchase) with its cost measured against V2 (Held, the upper bound) and its benefit against V1 (Step 4 as built); a V4 sale
  capped under the ACA 400% line or split over two tax years (AC6's main driver is the subsidy lost in sale years); full recalibrated
  runs with ACA off and in a Medicaid-expansion state; a size control (V2 with the reserve cut to what V1 holds, since V2's win is
  holding the reserve where V1 cannot); the spend-time swap itself; glide 0; full-premium years as a metric. AC6's evidence rests on
  3-4 households, and V2's own standard end-value cost (-0.7% to -29%) means the spec's 1-2% end-value test cannot be passed by any
  purchase that delivers V2's gain: restate it.
- **The brokerage rule after AC6.** Step 4's "no brokerage sale" applies only to retire-now Build plans. Per AC6's decision rule (V2
  materially better than V1, and the retire-in-1 twins differ: in-1 V2 beats in-1 V1 at all 6 keys), either widen the no-sale rule to
  later retirees and held plans, or adopt a taxed purchase (V4 over V5, which failed), measured as the item above.
- **The ACA floor gap.** In a non-expansion state (Texas) a brokerage-heavy early retiree's income falls under 100% FPL in about 13% of
  pre-65 history years (AC6's households), where no premium credit applies, and no gain harvest lifts it. Investigate why, and
  how the page should show it.
- ~~Canada survivor period: partner B's income zeroed when partner A dies
  first.~~ Confirmed and fixed in Phase 1 (V33 Canada, V74 US for the
  extra-income variant); see `docs/reference.md`.
- The standard projection (not the historical one) taxes bond interest at the
  `Bond return` input, a total return used as a proxy for the coupon.
- The 2024 Treasury yield uses January 2024 (4.06%) because no December 2023
  value was supplied. Decided: keep the recorded 2023-2025 yields as they are.
- The CPI column's source is not recorded (matches Dec-to-Dec CPI-U through
  2022; 2023-2025 unchecked).
- Backlog (owner, 2026-10-24: negligible, not scheduled): in the US
  `withdrawStandard` tail used when no penalized money exists, a taxable
  bisection overshoot leaves `wd.need` slightly negative and
  `takeRoth(wd, 'roth', wd.need)` returns that fraction of a cent to Roth, even
  a Roth of 0 (0.00787 in year 0 of the `roth-empty equals no-mix` household of
  `tests/unit/us/mix-fallthrough.test.js`, whose 5-cent tolerance it causes). The
  penalty-aware tail clamps first and the bucket step guards `need > 0`. A fix
  (clamp before the tail, or `rothDraw` ignoring a non-positive target) moves
  cents in many snapshot scenarios; check Canada's cascade for the same pattern;
  then make that test exact.
- **Done: each partner now fills their own bracket from their own RRSP** (`solveMeltdown`). As first written: the Canada RRSP meltdown's sizing.
  `solveMeltdown` (`src/canada/core/withdrawals/rrsp-meltdown.js`) sizes the
  withdrawal to fill the chosen federal bracket on Partner A's income
  (`profile.otherA`), but in couple mode `incomeTaxCA`
  (`src/canada/core/tax/tax.js`, `tradA = traditionalExtra / 2`) taxes it half on
  each return, so neither partner reaches the bracket top. Decide the intended
  behavior first (fill each partner's bracket on their own half, or size on the
  household); a fix moves the Canada meltdown snapshots. Found by the
  methodology-card audit (`docs/reference.md`, "Methodology card rewrite").
- **Done: the cap is a flat $8,000 a year from the year tables, and the Ontario note is corrected.** As first written: the Canada
  FHSA annual cap is indexed. `retirementContributions`
  (`src/canada/core/income/year-stages.js`) sets `fhsaAnnualCap = 8000 *
  limitFactor`, but the $8,000 cap is fixed in law (the $40,000 lifetime cap is
  already flat). Confirm against CRA, then fix. In the same pass, the Ontario
  row's `notes` in `src/canada/core/tax/province-rules.js` still calls its
  low-income reduction "not yet modeled" (it is; canada-tax.md N6). Found by the
  methodology-card audit.
- Backlog (owner, 2026-12-08: not scheduled): the conversion sizing gap on the
  yardstick's CA couple at 75. Re-measured on main `1189d8ae` (US V229, Node 24,
  `node tests/yardstick.mjs --objectives endValue [--hold-bonds] --jobs 4`; free
  and held identical): the automatic plan ends at 3,713,546 real, reference A
  (per-year conversion amounts and withdrawal mix) at 3,904,027, a gap of 4.88%,
  unchanged since Batch 5 step 5b; the plan's own vocabulary (reference C) reaches
  only 0.83% of it. A converts about 1.67M against the plan's 1.24M (real). The
  other seven yardstick runs are within 0.1-2.4%. Find which per-year amounts
  carry the gain (`--levers conv` reports A's MAGI against the lines and bracket
  tops per changed age) before deciding whether a new sizing target closes it.
  Read it beside the historical paths: the same review found larger conversions
  often lower the worst-10% historical outcome.

## Verified as not needing changes
2026 ACA FPL values (the subsidy uses the prior-year FPL); the two-year IRMAA
lookback itself; federal brackets and standard deduction; LTCG thresholds;
Social Security taxation; NIIT; RMD ages/divisors.
