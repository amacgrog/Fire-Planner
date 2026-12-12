# Bond reserve Step 4 (PR A): the reserve in place on day one, and the bonds you own now — implementation plan

Spec: `docs/superpowers/specs/2026-12-12-bond-reserve-step-4-held-now-design.md` (revision 2). The owner decided H1-H10 on
2026-12-12; N1-N5 follow the spec's recommendations unless the owner says otherwise (table at the end). **Nothing is built before
the owner's go.**

Branch: `claude/bond-step4-held-20efa6`, from `main` at `d0d65fd9` (#165 merged; US V238, Canada V111). One PR. US badge V239 (the
next free number; check `main` before the bump). Canada unchanged.

Standing rules: Opus for the reviews and for Tasks 1, 2 and 6; Sonnet may do Tasks 3 and 4 from this plan. Synthetic households only.
A bug found in `src/` is reported, not fixed in passing. No push, no PR without the owner's go. Baselines only with the owner's OK,
**asked for with the go**: `us.json` (H5, about 420 US scenarios), `ui_us.json`, `legacy_state.json` (N4, every US hash: three new
keys). Docs, README and the badge go in the commit of the change they describe; every commit passes `npm run analyze`'s module-map
check.

**Commit order.** The engine change is user-visible and moves about 60 tests and three baselines, so **Tasks 1-4 land as one
commit** (engine, inputs, switch, tests, copy, README, badge, docs, baselines). Working commits inside them are squashed before
Task 5, so no commit fails `npm test` or ships stale copy. Task 6 and Task 7 are their own commits.

**The trial run** (revision 1's patch, 2026-12-12, reverted; the input to Task 2; the build re-runs it):
- Vitest (US): 59 cases in 22 files: `shared/bond-held` 1, `shared/maintained-reserve` 1, `us/bond-glide` 1, `us/bracket-search` 1,
  `us/bridge` 1, `us/cash-flow-balance` 2, `us/conv-held-by` 3, `us/conv-zero-by` 3, `us/conversion-apply` 2,
  `us/conversion-fill-draw` 12, `us/conversion-none` 3, `us/conversion-plan` 1, `us/gains-capped` 1, `us/order-lever` 5,
  `us/plan-search` 3, `us/plan-superset` 2, `us/scenario-plan` 1, `us/se-settlement` 7, `us/spending-bands` 1, `us/split-order-floor` 3,
  `us/stored-plan` 1, `us/two-return-split` 4 (six files also fail their count `afterAll`, which clears when their cases pass).
- Plain-Node checks: `cliff_plan`, `conversion_sizing`, `survivor_symmetry` (its self-employed precondition, not the symmetry),
  `se_health` (a rows hash). `golden.js` unchanged.
- `tests/snapshot.js`: US 420 of 564; Canada 0.
- Root UI scripts: `test_bond_reserve.js`, `test_conversion_schedule.js` (5 checks, a picked household), `test_plan_optimizer.js` (6
  checks, a picked household); 49 of 52 pass.

## Task 1: the inputs, the engine and the test switch (Opus)

**Files:** `src/us/core/inputs/defaults.js`, `src/us/ui/inputs/normalize-state.js`, `src/us/ui/inputs/fields.js` (with the markup,
Task 3: a `FIELDS` entry without its element breaks the page on load), `src/us/core/cliff-plan/plan-fingerprint.js`,
`src/shared/core/projection/simulate.js`, `src/shared/core/withdrawals/bond-ladder.js`, `src/us/core/projection/run-projection.js`,
`src/shared/core/projection/run-context.js`, `src/us/core/test-hooks.js`, `src/us/core/cliff-plan/planning.js`,
`src/us/ui/install-test-hooks.js`, `tests/helpers/engine-node.mjs`, `src/us/core/optimizer/history-search.js`, `docs/architecture/engine.md`,
`docs/architecture/inputs-and-ui.md`, `docs/architecture/cliff-plan.md`.

1. **The inputs.** `defaults.js`: `bondNowTradPct: 0, bondNowRothPct: 0, bondNowTaxablePct: 0` after `bondGlideYears`.
   `normalize-state.js`: each as the `bondTradPct` / `bondGlideYears` lines (round, clamp 0-100, a non-number reads the default).
   `plan-fingerprint.js`: destructure the three; append each only when not 0, after `bondGlideYears`, with a comment (no saved plan
   goes stale). `simulate.js` (`monteCarloSeed`): leave the three out by name, and name them in the comment.
2. **The placement** (`bond-ladder.js`): a new exported `placeOwnedReserve(bal, { target, tradShare, bridgeTarget, owned,
   retirementOnly })`, beside `placeHeldReserve` (which is not touched):
   - `owned = { trad, roth, taxable }` in dollars (the engine computes them from the opening balances and the sliders).
   - The bridge first (N5): `fromB = min(bridgeTarget, owned.taxable)`, relabelled from `taxable` into `bondTaxable` with its basis
     share, and `bal.bridgeBonds += fromB`.
   - The retirement reserve's owned part: `want = owned.trad + owned.roth + (owned.taxable - fromB)`; if `want > target`, scale each by
     `target / want` (N1). Relabel `trad` from `traditional` into `bondTraditional`, `roth` from `roth` into `bondRoth`, the brokerage
     part from `taxable` into `bondTaxable` with its basis share.
   - `retirementOnly` (a plan retiring now): then `fillSplit(bal, target - held, max(0, target * tradShare - bal.bondTraditional))`
     buys the rest inside traditional and Roth (a reallocation, no tax); the brokerage last resort and the bridge's rest are not
     bought. Returns `{ reserveShort, bridgeShort }` (dollars left unbought; 0 when not `retirementOnly`).
   - Hand-computed Vitest cases on a small balance (as `maintained-reserve.test.js`'s `BAL()`), in Task 2.
3. **The engine** (`run-projection.js`, ~369-395):
   ```js
   // Bond reserve Step 4 (US): a 'build' plan that retires in year 0 has no build window: its reserve is bought on day one inside
   // the retirement accounts (a swap, no tax), never in brokerage, and the bonds the user owns now (the three bondNow sliders) are
   // counted from day one. retirementYear < 1 is planBondLadder's own retire-now test (the ages are not rounded).
   // Test-only ctx.test.retireNowBuild: the pre-Step 4 retire-now ramp (the suites picked at it).
   const retireNowBuy = !heldStart && retirementYear < 1 && ctx.test.retireNowBuild !== true,
     owned = heldStart ? null : ownedBonds(inputs); // { trad, roth, taxable } dollars, or null when every slider is 0
   const ladder = planBondLadder({ retirementYear, bondYears, bridgeYears, held: heldStart || retireNowBuy, projectedExpense });
   ```
   then, after the existing `placeHeldReserve` line, when `!heldStart && (bondYears > 0 || bridgeYears > 0) && (retireNowBuy || owned
   !== null)`: `placeOwnedReserve(bal, { target: ladder.ladderTarget, tradShare, bridgeTarget: ladder.bridgeTarget, owned: owned ??
   NO_OWNED, retirementOnly: retireNowBuy })`, keeping its two shortfalls.
   - `ownedBonds(inputs)` (a small US helper beside the engine, or in `year-factors.js`): the three household totals times the
     sliders / 100; `null` when all three are 0, so a default plan takes no new branch (bit-identical).
   - The ramp: `rotateIntoBondLadder` is skipped when `heldStart || retireNowBuy` (`ladderGain` 0, `cfLadderTax` 0); with owned
     bonds and a later retirement it runs as today and counts them (its `remaining` subtracts what is held).
   - `bondSplitHeld`, `bridgeFilled`, `bridgeShortfall`: set right after the placement when `retireNowBuy` (as for held); for a later
     retirement with owned bonds, at the window's end as today.
   - New result `reserveShortNow` (whole dollars, 0 unless `retireNowBuy`), a const after the placement (no `scalarSnapshot` entry: it
     is set once before the loop). The snapshot baselines leave it out, as `bridgeShortfall`.
   - Grep: no other US engine site reads `bondStart`; every reader of `ladder.rotationEndYear` behaves as for `'held'` when the window
     is empty (the review of revision 1 checked the gates).
4. **The switch (H9)**, wired as `acaBrakeOff`: `NO_TEST` gains `retireNowBuild: false` (last); `test-hooks.js`
   `testRetireNowBuild` + `assignRetireNowBuild`; `planning.js:37`'s literal gains it after `startCheck`; `engine-node.mjs` spreads
   `NO_TEST` and its `loadEngine` gains `{ retireNowBuild = false }`; `run-context.test.js` (~44, ~193) lists the key.
   `window.__test_setRetireNowBuild(v)` in `install-test-hooks.js` (US) is modelled on `__test_setBracketSearch` (~94-101): it also
   resets `cliffPlanStore.key` / `forState` and clears `cliffPlanCache` and `ownPlanCache` (the switch changes planned runs; the
   caches key on year and inputs only).
5. **The search (H7):** `searchedFields`: for `'held'` (with `bonds`), push `'bondGlideYears'` alone (no `bondYears`, split or bridge).
   The pass loop already runs `bondGlideYears` as a single setting when `bondYears` is not searched (Step 2, Task 4); confirm, and the
   card's `settingsSentence` already names it. `history-search.test.js`: the held expectations gain it; a case that a held plan's
   search can pick glide 5 (a draw household with `bondStart: 'held'` at glide 0, `bonds: true`, `fields: ['bondGlideYears']`; expected
   winner from Task 6's scan, re-picked if needed). `test_plan_optimizer_history.js`: the production default (switch off) unchanged.
6. **Docs:** `engine.md`: the "reserve held from the start" bullet (~149 says Build changes no year-0 plan: now false for the US), a
   new bullet "The bonds you own now and the retire-now purchase (Step 4)", "Known limits" (the retire-now buy is Canada's only), the
   glide's `G0` list (~186), the bridge's "Fill, once"; `inputs-and-ui.md` (the three fields, normalize, fingerprint, seed);
   `cliff-plan.md` ("The history goals": a held plan's glide is searched, behind the switch).
7. `npm run analyze`; `node tests/engine_purity.js`.

## Task 2: the tests (Opus)

**2a. `tests/unit/us/bond-held-now.test.js`** (new; through `world()`; CLAUDE.md rules 1-6; `makeCounter` and the `afterAll` count).
Base: a single person at 60 retiring now, traditional 900k, Roth 200k, brokerage 400k (basis 250k), cash 50k, `bondYears: 2`, life to
90, `withdrawalTiming: 'end'`, `stateTax: 'tx'`, `acaEnabled: false`, `cliffGuardEnabled: false` unless a case needs the plan.
1. **Fits: Build equals Held.** Standard mode, one historical start year (1973, a down year 0, `accountTrace` and
   `simulateHistoricalRaw` from `helpers/engine.js`), glide 5, a stub year 0, a couple both retiring now, and the death clamp (a couple
   whose clamped retirement lands on year 0): the Build run's rows and result fields `toStrictEqual` the Held run's.
2. **The accounts are too small.** Traditional 60k, Roth 20k, the rest brokerage, `bondYears: 2`: year 0's trace `bondTraditional +
   bondRoth` equals 80k (hand figure), `bondTaxable` is 0, the placement realizes no gain (year 0's `gainRealized` equals a
   `bondYears: 0` run's), and `reserveShortNow` equals `ladderTarget - 80000` (within a written tolerance). Held, by contrast, has
   `bondTaxable > 0`.
3. **The bridge is not bought.** Retiring now at 55, `bridgeBondYears: 3`, brokerage slider 0: `bridgeFilled` 0, `bridgeShortfall`
   equals `bridgeTarget`. With the brokerage slider at 25: the bridge holds `min(bridgeTarget, 0.25 × taxable)`, carrying the basis
   share `0.25 × taxableBasis` (hand figures).
4. **The sliders, retiring later** (retire in 3 years, `bondYears: 2`): traditional slider 10 → year 0's `bondTraditional` before any
   ramp step is `0.1 × traditional` when below the target; the ramp then buys nothing while `ladderTarget × progress` is below what is
   held, and reaches `ladderTarget` by the year before retirement; above the target (slider 100) the relabel stops at `ladderTarget`
   and the rest stays in `traditional` (N1); with traditional and Roth sliders that together exceed the target, each is scaled by the
   same fraction (hand figures).
5. **Sliders at 0 and a later retirement: nothing moves.** Retire in 3 years, `'build'`: the run `toStrictEqual`s the same run under
   `assignRetireNowBuild(true)` (the switch touches only retire-now plans), and the ramp's steps are today's (hand: with a window
   starting in year 1, year 0 holds no bonds and year 1 holds `ladderTarget / 2`).
6. **The switch restores the old build, with a hand anchor:** retiring now, sliders 0, `assignRetireNowBuild(true)`: year 0's
   `bondTraditional` equals `ladderTarget / 2` (the first step of a two-year window) within a written tolerance.
7. **No sale after retirement:** case 2's run and a bridge run: no year's ladder sale (`cfLadderTax`, the cash-flow chart's sale tax
   field on the rows) is above 0.
8. **Canada untouched** (`tests/unit/canada/` or a shared file with a country branch): a Canada retire-now `'build'` run still ramps
   (differs from its `'held'` run); a Canada input with the three keys patched in equals one without.
9. **Inputs:** `normalizeState` for the three (missing → 0, `'12.6'` → 13, -5 → 0, 140 → 100, `'x'` → 0); the fingerprint (0 hashes
   as the key deleted, 10 differs); `monteCarloSeed` equal for 0 and 10.
Run alone and with `--sequence.shuffle`; Node 22 and 24 if available.

**2b. The moved tests: triage.** Re-run `npm run test:unit:us`, the four checks and the three UI scripts; sort each failure:
- **About the retire-now build itself** (`shared/bond-held` "bondStart 'build', retiring in year 0", `us/bond-glide` "G0 by start",
  `us/bridge` "a build plan retiring now at 57 with an empty brokerage and a 5-year bridge", `shared/maintained-reserve`'s case if it
  is about the build, `test_bond_reserve.js`'s retire-now case): rewritten for Step 4, the old meaning kept under the switch where it
  still has value.
- **A household picked for another property:** the suite sets the switch before any plan is computed (`assignRetireNowBuild(true)` in
  its world; `window.__test_setRetireNowBuild(true)` in a Playwright check), with a one-line comment "picked at the retire-now build
  (bond reserve Step 4)". Figures unchanged; nothing re-recorded.
- A case that fits neither: stop and ask.
`docs/architecture/test-inventory.md`: the new suite, the switch, the changed `test_bond_reserve.js` entry (~544 quotes the old note).

## Task 3: the sidebar, the copy, README and badge (Sonnet)

- `src/us/index.html`: a group "Bonds you own now" right under the start buttons, three range sliders (`id="bondNowTradPct"`,
  `bondNowRothPct`, `bondNowTaxablePct`, 0-100, step 1) labelled "Traditional", "Roth", "Brokerage", a descriptor ("Share of each
  balance above that is in bonds today: part of it, not in addition"), and per slider a readout line (`<small>`) filled by the render.
  An info tip: the owned bonds count as bonds from day one; the rest of the reserve is bought before retirement, or on day one inside
  the retirement accounts if you retire now; brokerage bonds fill the bridge first; above the reserve they are counted as stocks.
  Hidden with Held (N3). `fields.js`: three entries as `bondTradPct`'s (check how a range slider is registered there and follow it).
- The render (`src/us/ui/results/render.js` ~107-125): each readout "$X in bonds (about N years of retirement spending)", N =
  `X / (ladderTarget / bondYears)` from the selected run (one decimal), plus "$Y of it above your reserve, counted as stocks" when over
  (N1); the group hidden while Held. `#bondStartNote` (condition `retirementYear < 1`, Build, a reserve or a bridge): the spec's text,
  with the shortfall sentences from `reserveShortNow` and `bridgeShortfall`. Never "nothing sold"; the window count `n` removed.
- The tips (`index.html:124-127`) and the method note (`:362`): per the spec.
- README: `:70` keeps Canada's sentence and gains a "US:" clause; the bridge bullet; a new bullet for the sliders; the main projection
  a little lower with a lifelong reserve held from day one. US badge V238 → V239.
- Canada: untouched.

## Task 4: the UI test and the baselines

- `test_bond_reserve.js`: the retire-now case splits by country (Canada as today). US: the note's new text; year-0 bonds with Build
  equal Held's when the reserve fits; a small-accounts household shows the shortfall sentence; the sliders hidden with Held and shown
  with Build; on a later-retirement household, the traditional slider at 10 + `change` + `__test_flushRender()`:
  `fireProjectionRows[0].bonds` rises (CLAUDE.md checklist 4) and the readout shows dollars and years; Undo restores 0; 390x844: no
  horizontal overflow, the sliders inside their group.
- The two picked UI scripts: the switch (Task 2b).
- With the owner's OK: `node tests/legacy_state.js --update` (US hashes only; Canada 0 moves), then `npm run snapshot:update`. The
  `us.json` check (a scratch script, not committed): for every changed scenario, the run's retirement year as `tests/snapshot.js:204`
  runs it (`max(0, retireAgeA + shift - ageA, retireAgeB + shift - ageB)`, single A only, the survivor clamp first, from the normalized
  state); a changed scenario whose run does not retire in year 0 with `'build'` and a reserve or bridge stops the PR, and so does an
  unchanged one that does. Every "held" scenario unchanged; `ca.json` unchanged; `ui_us.json`: "std R", "std R everything" and the
  default page's text (the sliders' markup and readouts).
- Then squash Tasks 1-4 into one commit.

## Task 5: the full test run

`npm test`, `npm run test:ui`, `npx vitest run --sequence.shuffle`.

## Task 6: the measurement (Opus)

1. `tests/history_draw_scan.mjs`: `--retire-now-build` (passes `retireNowBuild: true` to `loadEngine`, forwarded to the workers as
   `--glide` is), and `--own-years Y` (each household's plain runs with the sliders set so it owns about Y years of its reserve:
   traditional first, `bondNowTradPct = round(100 × min(1, Y × (ladderTarget / bondYears) / traditional))`, then Roth for any rest; keys
   `<by>g<gl>o<Y>`). Header comment and `test-inventory.md`.
2. Runs (files in `.superpowers/sdd/2026-12-12-bond-reserve-step-4/scan/`, not tracked): base on `main` at `d0d65fd9` in a scratch
   worktree with the head's script, `--glide 0,3,5,10 --plain-only`; head with the searches; `--compare`; head `--own-years 1` and
   `--own-years 2`, `--plain-only --glide 0,5`.
3. AC1-AC4 as the spec; AC5 reported. If AC2 or AC4 fails: stop and report.
4. Also reported: the search winners (and, for the held glide, the 16 retire-now households run with `bondStart: 'held'` and `bonds:
   true`), the cost; the standard-projection and Monte Carlo table re-run on the build.
5. `docs/reference.md`: a section "Bond reserve Step 4 (PR A)" with the tables, lists, cost, the baselines moved and the triage.
   `docs/roadmap.md`: Step 4 built; two new items: **moving held brokerage bonds into the retirement accounts** (an asset-location
   swap; measured on households with real brokerage bonds; ships only if it adds benefit) and **"Buy the bonds over (years)"**.
   Commit.

## Task 7: the final review (Opus) and the report

An Opus review of the whole diff against the spec. Address it, re-run what it touches, commit, report to the owner. No push, no PR
without the owner's go.

## If the owner decides otherwise

| Decision | Change |
|---|---|
| N1 count all owned bonds | The engine has no bond holding outside the reserve: re-plan (a new `bal` field, or a reserve target raised to the owned amount until retirement). |
| N2 buy the rest evenly over the years left | `rotateIntoBondLadder`'s target per year starts from the owned share: `owned0 + (target - owned0) × (year - start + 1) / windowLen`, `owned0` passed in; Task 2a case 4 changes. |
| N3 sliders with Held | Re-plan: Held then needs a meaning for a slider below the reserve. |
| N4 no `legacy_state.json` update | Not possible with new keys in the normalized state; the alternative is set-only keys (left out of the state until set, as the plan start month: `inputs-and-ui.md` "Set-only keys"); re-plan. |
| N5 retirement reserve first | `placeOwnedReserve` takes the retirement reserve's brokerage need first and the bridge from the rest; Task 2a case 3 changes. |
