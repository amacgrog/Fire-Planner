# Bond reserve Step 4 (PR A): a retire-now household holds its reserve from day one — implementation plan

Spec: `docs/superpowers/specs/2026-12-12-bond-reserve-step-4-held-now-design.md`. This plan follows the spec's recommendations for
H1-H9; the table at the end says what changes under another decision. **Nothing is built before the owner's go.**

Branch: `claude/bond-step4-held-20efa6`, from `main` at `d0d65fd9` (#165 merged; US V238, Canada V111). One PR. US badge V239 (the
next free number; check `main` before the bump). Canada unchanged (badge stays V111).

Standing rules: Opus for the reviews and for Tasks 1, 2 and 6 (engine, the moved tests' triage, measurement); Sonnet may do Tasks 3
and 4 from this plan. Synthetic households only. A bug found in `src/` is reported, not fixed in passing. Never push or open the PR
without the owner's go. `npm run snapshot:update` only with the owner's OK, **asked for with the go** (H4, H5): `us.json` (420 US
scenarios, the "R" family) and `ui_us.json` ("std R", "std R everything") move. `legacy_state.json` does not move (no state
change), so `node tests/legacy_state.js --update` is not run. Docs, README and the badge go in the commit of the change they
describe (CLAUDE.md); every commit passes `npm run analyze`'s module-map check.

**The trial run** (2026-12-12, the one-line engine change patched in and reverted; it is the input to Task 2):
- Vitest (US project): 59 cases fail in 22 files: `shared/bond-held` (1), `shared/maintained-reserve` (1), `us/bond-glide` (3),
  `us/bracket-search` (2), `us/bridge` (1), `us/cash-flow-balance` (4), `us/conv-held-by` (6), `us/conv-zero-by` (5),
  `us/conversion-apply` (4), `us/conversion-fill-draw` (12), `us/conversion-none` (3), `us/conversion-plan` (1, plus its count),
  `us/gains-capped` (3, plus its count), `us/order-lever` (10), `us/plan-search` (7, plus its count), `us/plan-superset` (2),
  `us/scenario-plan` (1), `us/se-settlement` (7), `us/spending-bands` (1), `us/split-order-floor` (6, plus its count),
  `us/stored-plan` (2, plus its count), `us/two-return-split` (11, plus its count). (Counts per file are the trial log's; the build
  re-runs and lists them.) Canada: not run in the trial (no Canada code changes); the build runs it.
- Plain-Node checks: `cliff_plan`, `conversion_sizing`, `survivor_symmetry` (its self-employed case's precondition "the year before
  the death year settles", not the symmetry itself), `se_health` (a pinned rows hash). The other 45 of the "checks" group pass, and
  `golden.js` passes unchanged.
- `tests/snapshot.js`: US 420 of 564 move; Canada 399 of 399 unchanged.
- Root UI scripts: see Task 4 (the trial's list is recorded there).

## Task 1: the engine and the test switch (Opus)

**Files:** `src/us/core/projection/run-projection.js`, `src/shared/core/projection/run-context.js`, `src/us/core/test-hooks.js`,
`src/us/core/cliff-plan/planning.js` (the context's `test` object), `src/us/ui/install-test-hooks.js`,
`src/shared/core/withdrawals/bond-ladder.js` (comment only), `tests/helpers/engine-node.mjs`, `docs/architecture/engine.md`.

1. `run-projection.js` (~369-373):
   ```js
   // A reserve held from the start: bondStart 'held' (opt-in), or a plan that retires in year 0 (bond reserve Step 4, US): its
   // build window would fall after retirement, so it holds the reserve from day one whatever bondStart says (the user's setting is
   // kept). The opening balances are relabelled into bonds before year 0's growth (no sale, no tax), and the build window never
   // runs (rotateIntoBondLadder is skipped). 'build' builds it over the window before a later retirement.
   // Test-only ctx.test.retireNowBuild: a retire-now 'build' plan builds over its first retired years again (the pre-Step 4 run).
   const heldStart = inputs.bondStart === 'held' || (retirementYear === 0 && ctx.test.retireNowBuild !== true),
   ```
   Nothing else in the engine changes: every `heldStart` reader (`planBondLadder`'s `held`, `placeHeldReserve`, the skipped
   `rotateIntoBondLadder`, `bondSplitHeld`, `bridgeFilled` / `bridgeShortfall`) already gives the held run. Confirm by grep that no
   other US engine site reads `inputs.bondStart` (the trial found none: the other readers are the fingerprint, the seed, the search's
   `searchedFields`, the sync and the render, none of which changes).
2. The switch, as `acaBrakeOff` / `iraPhaseoutOff` are wired: `NO_TEST` gains `retireNowBuild: false` (appended last, one key
   order); `test-hooks.js` gains `testRetireNowBuild: false` with a comment and `assignRetireNowBuild(v)`; `planning.js`'s `test`
   object gains `retireNowBuild: testHooks.testRetireNowBuild` (appended last); `install-test-hooks.js` (US) gains
   `window.__test_setRetireNowBuild(v)` beside the others; `engine-node.mjs`'s `loadEngine` gains `{ retireNowBuild = false }`, put
   into `TEST`. Check every other place a `test` object literal is built (`grep -rn "iraPhaseoutOff" src tests`) and append the key in
   the same position: one context shape (`tests/unit/shared/run-context.test.js` lists the keys; update it). `node
   tests/engine_purity.js` (no new module-level mutable in an engine module; `test-hooks.js` is a store module).
3. `bond-ladder.js`: the `planBondLadder` comment says the retire-now window is Canada's, and the US engine's only under the test
   switch. No code change in the shared module.
4. `engine.md`: the "reserve held from the start" bullet gains the Step 4 rule (US: `heldStart` is also true for `retirementYear ===
   0`, the switch, Canada unchanged); "Known limits" drops the retire-now buy for the US (still Canada's until Step 6); the glide
   bullet's `G0` list: a retire-now plan's `G0` is 0 in either start (the build-window and longer-bridge cases remain Canada's only,
   and the US's under the switch); the bridge "Fill, once" bullet: a retire-now plan's bridge is held.
5. `npm run analyze` (new export `assignRetireNowBuild`).

**Check:** `npm run build`, `node tests/golden.js` (unchanged), `node tests/snapshot.js` (expect the US "R" family to move;
Canada none; record the list for Task 5). Commit.

## Task 2: the tests (Opus)

**2a. A new suite, `tests/unit/us/bond-held-now.test.js`** (through `world()`, CLAUDE.md rules 1-6). The base: a single person at
60 retiring now, $1.5M (traditional 900k, Roth 200k, brokerage 400k with basis 250k, cash 50k), `bondYears: 2`, life to 90,
`withdrawalTiming: 'end'`, `stateTax: 'tx'`, `acaEnabled: false`, `cliffGuardEnabled: false` unless a case needs the plan.
1. **Built equals held (spec AC3).** For each of: standard mode; one historical start year (1973, a down year 0:
   `HIST.findIndex((h) => h[0] === 1973)`, through `simulateHistoricalRaw` and `accountTrace` from `tests/unit/helpers/engine.js`);
   `bridgeBondYears: 3` with retirement at 55 (the bridge held from brokerage and spare cash); `bondGlideYears: 5`; a plan start month
   (a stub year 0); a couple where both retire now: the `'build'` run's rows and its result fields `toStrictEqual` the `'held'` run's
   (compare `rows`, `depletedAge`, `ladderTarget`, `bondSplitHeld`, `bridgeFilled`, `bridgeShortfall`, `bridgeAtRetirement`; and the
   trace, in the historical case).
2. **The switch restores the build.** The same base with `assignRetireNowBuild(true)`: year 0's `bonds` is below the held run's
   (the ramp's first step) and the build window's `rotateIntoBondLadder` runs (`rows[0]` differs); the run `toStrictEqual`s a later
   retire-now-build reference computed the same way (two runs in one process, rule 6).
3. **Nothing else moves.** A plan retiring in year 3 with `'build'`: year 0's bonds are the ramp's first step (below the held run's),
   so the build window is untouched; a couple where one partner retires now and the other in 4 years: the same. A plan with
   `bondYears: 0` and no bridge: `'build'` and `'held'` give the same run (nothing to hold), as today.
4. **The glide starts at year 0.** `bondGlideYears: 5`, retiring now, standard mode: `rows[1].bonds` is 4/5 of the target as Step 2's
   held case (`bond-glide.test.js` "G0 by start" has the formula and tolerance; reuse it).
5. **No tax event in year 0.** The brokerage-heavy base with traditional and Roth emptied (so the reserve's last resort is the
   brokerage account): year 0's `tax` and the trace's `gainRealized` equal the `'held'` run's (they are the same run) and are below
   the switched build run's (which sells): a direct check that the relabel replaced the sale.
6. **Canada untouched** (a shared file with a country branch, as `tests/unit/shared/bond-default.test.js`, or in
   `tests/unit/canada/`): a Canada retire-now `'build'` run still differs from its `'held'` run (the ramp runs there).
Use `makeCounter` and the `afterAll` count. Run alone and with `--sequence.shuffle`; on Node 22 and 24 if available.

**2b. The moved suites and checks: triage, one rule (spec "Baselines that move", H9).** Re-run `npm run test:unit:us` and the four
checks, then sort every failure into one of two kinds:
- **About the retire-now build itself** (it tests what the build did for a plan retiring now): `shared/bond-held` ("bondStart
  'build', retiring in year 0: year 0 holds the first step of the ramp"), `us/bond-glide` ("G0 by start"), `us/bridge` ("a build
  plan retiring now at 57 with an empty brokerage and a 5-year bridge"), `shared/maintained-reserve` (the RMD-years refill case;
  check whether it is about the build), and any other case whose title or comment names the retire-now build. These are rewritten
  for Step 4: the expectation becomes the held run's (built equals held), with the old meaning kept under the switch where the
  case still has value (for example the bridge gap case: its gap with the switch; held, the bridge is filled from the brokerage
  account and spare cash, so "unfunded" needs an empty account and no spare cash).
- **A household picked for another property** (a forced year, a cap pick, a split, a kept stay-under, a hash pin) that happens to
  retire now with the default build: the suite sets the switch (`assignRetireNowBuild(true)` in the world before its context;
  `window.__test_setRetireNowBuild(true)` in a Playwright check) with a one-line comment "picked at the retire-now build (bond reserve
  Step 4)". Its expected figures stay as they are. No expected value is re-recorded.
- The count assertions (`NEW_COUNT`) change only where a case was added.
- Every suite edited runs alone and with `--sequence.shuffle`.
Record the triage (file, case, kind) in the commit message and in the PR notes. If a case fits neither kind, stop and ask.

**Check:** `npm run test:unit` (both projects), the four checks. Commit (2a and 2b may be two commits).

## Task 3: the copy, README and badge (Sonnet)

**Files:** `src/us/ui/results/render.js`, `src/us/index.html`, `README.md`.

- `render.js` ~107-117 (`#bondStartNote`, same condition): the spec's text (H6): "You retire this year, so the reserve is in bonds
  from today: moved inside your accounts (traditional first, then Roth, then brokerage), with nothing sold and no tax. Build and
  held work the same way when you retire this year." plus " It then moves to stocks over N years." while the glide is on with a
  reserve. With a bridge and no retirement reserve the note names the bridge ("the bridge bonds are in bonds from today ..."); the
  builder's wording. The window count `n` is no longer used: remove it. The comment above names Step 4.
- `index.html`: the start tip (`:127`), the bridge tip (`:126`), the glide tip (`:125`) and the method note (`:362`), per the spec.
- README `:70` and the bridge bullet (`:72`): the same facts. US badge V238 → V239.
- Canada's `render.js`, `index.html` and the shared partials: unchanged.

Run `npm run build`. Commit with Task 4.

## Task 4: the UI test and the snapshots

- `test_bond_reserve.js`: the retire-now case (`:59-99`) splits by country. Canada as today. US: the note shows with Build, with
  the new text (both the plural and the `bondYears: 1` cases become one text, since there is no window: keep one exact-text check and
  drop the singular one, or check the glide clause at `bondGlideYears: 5` instead); year-0 bonds with Build **equal** year-0 bonds with
  Held (was `held > built * 2`); Held hides the note; the 390x844 overflow and button-fit checks unchanged. The later-retirement case
  (`:42-57`) is unchanged in both countries (it is AC1 in the browser).
- The other root UI scripts that fail on the build (the trial's list, below): the same triage as Task 2b, through
  `window.__test_setRetireNowBuild(true)` for a page picked at the build.
- With the owner's OK: `npm run snapshot:update`. Then check the diffs: `tests/snapshots/us.json` changes only in scenarios whose
  household retires now with a reserve or a bridge and `'build'` (a small script lists every changed scenario name with its
  `retireAgeA - ageA` and `retireAgeB - ageB` and `bondStart`, and any line that is not retire-now `'build'` stops the PR); every
  "held" scenario ("R held", ...) and every later-retirement one is unchanged; `ca.json` unchanged; `ui_us.json` changes only in "std
  R" and "std R everything" (and the start note's text, inside them).

Trial list of root UI scripts failing on the patched build: _filled in from the trial run_ (`node tests/ui_scripts.js`, 2026-12-12).

Run `npm run build`, `node test_bond_reserve.js`, the triaged scripts. Commit.

## Task 5: the full test run

1. `npm test` (builds first): everything passes, with the two snapshot baselines updated in Task 4 (OK given). Only the triaged test
   edits besides.
2. `npm run test:ui` (all root scripts).
3. `npx vitest run --sequence.shuffle`.

## Task 6: the measurement (Opus)

1. `tests/history_draw_scan.mjs`: an option `--retire-now-build` passes `retireNowBuild: true` to `loadEngine` (and to the worker
   processes' arguments, as `--glide` is forwarded), so the base and the head can run in one tree. The header comment and
   `test-inventory.md` name it. (A base run on `main` in a scratch worktree, as Step 2 did, is still the AC1 check: the option only
   saves a second tree for the A/B tables.)
2. Runs, files in `.superpowers/sdd/2026-12-12-bond-reserve-step-4/scan/` (not tracked):
   - base: `main` at `d0d65fd9` in a scratch worktree with the head's script copied in: `--jobs 4 --glide 0,3,5,10 --plain-only --json base.json`.
   - head: `--jobs 4 --glide 0,3,5,10 --json head.json` (the searches included), then `--compare base.json head.json`.
3. The acceptance criteria (spec):
   - AC1: the compare shows exactly the 16 retire-now households with different plain figures, none at `0g0`; the other 32 identical
     at every key. `golden.js` unchanged; Task 4's `us.json` check; Canada unchanged.
   - AC2 (governs): the 16 at `2g0` 1,023 / 317, `2g3` 1,033 / 274, `2g5` 1,032 / 267, `2g10` 1,033 / 261, `5g0` 1,016 / 342, `5g3`
     1,038 / 183, `5g5` 1,043 / 158, `5g10` 1,043 / 152; the 48 totals 2,960 / 880, 2,992 / 639, 2,993 / 622, 2,993 / 616, 2,905 /
     1,396, 2,998 / 511, 3,001 / 482, 3,000 / 510. Explain any difference.
   - AC3: Task 2a's cases 1-3 pass.
   - AC4: on the 16, held against built: no household worse at `5g0` and `5g5`; failed years lower by at least max(1, 3%) at every key.
   - If AC2 or AC4 fails: **stop and report** to the owner with the figures.
4. Also reported (no criterion): the search winners with the search on (`bondYears` x `bondGlideYears` by rate, against Step 2's
   table), its cost; the standard-projection and Monte Carlo figures of the spec's H4 table re-run on the build (the scratch
   script's method: the 16 retire-now households at 0, 2 and 5 years, glide 0 and 5, plan off, real end value and 500-path
   success).
5. `docs/reference.md`, a section "Bond reserve Step 4 (PR A): a retire-now household holds its reserve from day one": the commits
   measured, the tables, the per-household better/worse lists, the search winners and the cost, the standard-projection cost, the
   baselines moved and the triage summary. `docs/roadmap.md`: Step 4 marked built. Commit.

## Task 7: the final review (Opus) and the report

An Opus review of the whole diff against the spec (the one condition and its readers, the switch's one context shape, the triage's
two kinds, the copy, the snapshot diffs, the docs). Address it, re-run what it touches, commit. Then stop and report to the owner:
the commit, the AC figures, the baselines updated, the triage, anything left open. No push, no PR without the owner's go.

## If the owner decides otherwise

| Decision | Change |
|---|---|
| H1 any squeezed window | Re-plan: the condition becomes `ladder window shorter than the reserve` (`retirementYear < ceil(max(bondYears, bridgeYears))`), which moves plans retiring in 1-4 years; the scan's 3- and 5-year households move at 5 bond years; AC1 and AC2 are re-measured first (a new scratch run). |
| H2 taxed sale of the brokerage part | Task 1 adds: `placeHeldReserve` returns the brokerage relabel's gain (`moved - basisMoved`) when called for a retire-now build (an option, `sale: true`; with it the moved dollars get full basis), and year 0 adds it to `wd.taxableGainGross` where `ladderGain` is (and to the surplus branch's `taxFor` recompute and `totalIncome`, and the cash-flow chart's sale tax). Built no longer equals held when there is a brokerage part: AC3 becomes "equal when the reserve fits in traditional and Roth", plus a case that year 0's tax rises by the gain's tax. Re-plan before building. |
| H2 retirement accounts now, brokerage by the ramp | Re-plan: a new placement mode (`fillSplit` only, no brokerage last resort, no bridge) before the loop, the ramp kept for the brokerage part (`rotateIntoBondLadder` not skipped), `G0` still the window's end; AC2 no longer applies (a new scratch run). |
| H3 the bridge still built | Falls out of H2's ramp variant; with the held path the bridge cannot be separated without that variant. |
| H4 only while gliding | The condition gains `&& glideYears > 0` (computed before `heldStart`: move the `glideYears` line up, it reads only `bondYears` and the inputs); AC2 keeps only the glide keys; `us.json` moves only in glide scenarios (none today), so H5 is moot; the note's text applies only with the glide on. |
| H4 mark applied plans stale | `fingerprintBody` appends `retireNowHeld: true` for a retire-now `'build'` plan with a reserve or bridge (computed from the ages as the engine does, before the death clamp is an open point: re-plan), last; `plan-fingerprint.test.js` cases. |
| H5 keep the old `us.json` figures | No input restores them (`bondStart: 'held'` is the new run). The snapshot runner would set the test switch for the US scenarios (`tests/snapshot.js`, `__test_setRetireNowBuild(true)`), which keeps `us.json` but leaves the new path covered only by "R held". Re-plan. |
| H6 disable Build for a retire-now plan | Task 3: `sync-controls.js` disables `#bondBuildBtn` while `retirementYear === 0` (read from the last run); the note says why; `test_bond_reserve.js` checks the disabled state. |
| H7 stop searching a retire-now plan's bond fields | `searchedFields` treats a retire-now plan as `'held'` (needs the ages); `history-search.test.js` cases. |
| H8 Canada now | Re-plan with the Canada engine's own `heldStart` and its tests (no glide there yet). |
| H9 re-pick instead of the switch | Task 1 drops the switch (step 2); Task 2b re-derives each picked household's property on the held run (each case: find a household where the property holds, or re-derive the figure by hand), Task 4 the same for the UI scripts. Larger: about 60 cases. |
