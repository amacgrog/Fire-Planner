# Bond reserve Step 4 (PR A): the reserve in place on day one, and the bonds you own now — implementation plan

Spec: `docs/superpowers/specs/2026-12-12-bond-reserve-step-4-held-now-design.md` (revision 3). The owner decided H1-H13 on
2026-12-12; N1-N6 as the spec recommends (owner, 2026-12-12). **The owner gave the go on 2026-12-12**, with the OK for the
`us.json`, `ui_us.json` and `legacy_state.json` updates.

Branch: `claude/bond-step4-held-20efa6`, from `main` at `d0d65fd9` (#165 merged; US V238, Canada V111). One PR. US badge V239 (the
next free number; check `main` before the bump). Canada unchanged.

Standing rules: Opus for the reviews and for Tasks 1, 2, 4b and 6; Sonnet may do Tasks 3 and 4 from this plan. Synthetic households only.
A bug found in `src/` is reported, not fixed in passing. No push, no PR without the owner's go. Baselines only with the owner's OK,
**asked for with the go**: `us.json` (H5, about 420 US scenarios), `ui_us.json`, `legacy_state.json` (N4, every US hash: three new
keys). Docs, README and the badge go in the commit of the change they describe; every commit passes `npm run analyze`'s module-map
check.

**Commit order.** The engine change is user-visible and moves about 60 tests and three baselines, so **Tasks 1-4 land as one
commit** (engine, inputs, switch, tests, copy, README, badge, docs, baselines). Working commits inside them are squashed before
Task 5, so no commit fails `npm test` or ships stale copy. Task 4b's new household helper and scan options are kept out of that
commit and land with Task 6's (the measurement commit). Task 6 and Task 7 are their own commits.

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
`src/shared/core/projection/run-context.js`, `src/us/core/test-hooks.js`, `src/us/core/cliff-plan/planning.js`, `src/us/core/accounts/account-ledger.js`, `src/us/ui/results/render.js` (Task 3), `tests/state_modules.js`,
`src/us/ui/install-test-hooks.js`, `tests/helpers/engine-node.mjs`, `src/us/core/optimizer/history-search.js`,
`src/shared/core/withdrawals/bucket-order.js`, `src/us/core/withdrawals/strategies.js`, `docs/architecture/engine.md`,
`docs/architecture/inputs-and-ui.md`, `docs/architecture/cliff-plan.md`.

1. **The inputs.** `defaults.js`: `bondNowTradPct: 0, bondNowRothPct: 0, bondNowTaxablePct: 0` after `bondGlideYears`.
   `normalize-state.js`: each as the `bondTradPct` / `bondGlideYears` lines (round, clamp 0-100, a non-number reads the default).
   `plan-fingerprint.js`: destructure the three; append each only when not 0 and `bondStart === 'build'` with a reserve or a bridge
   (as `bondGlideYears` is gated, ~48), after `bondGlideYears`, with a comment (no saved plan goes stale). `simulate.js` (`monteCarloSeed`): leave the three out by name, and name them in the comment.
2. **The placement** (`bond-ladder.js`): a new exported `placeOwnedReserve(bal, { target, tradShare, bridgeTarget, owned,
   retirementOnly, cashFree })`, beside `placeHeldReserve` (which is not touched):
   - `owned = { trad, roth, taxable }` in dollars (the engine computes them from the opened `bal` and the sliders). Every relabel is
     clamped to the account's balance (`min(x, bal.traditional)` and so on), so no account goes negative.
   - The bridge first (N5): `fromB = min(bridgeTarget, owned.taxable)`, relabelled from `taxable` into `bondTaxable` with its basis
     share, and `bal.bridgeBonds += fromB`.
   - The retirement reserve's owned part, retirement accounts first (N1): `r = owned.trad + owned.roth`; if `r > target`, scale both
     by `target / r`; then the brokerage remainder `min(owned.taxable - fromB, target - (scaled trad + roth))`. Relabel `trad` from
     `traditional` into `bondTraditional`, `roth` from `roth` into `bondRoth`, the brokerage part from `taxable` into `bondTaxable`
     with its basis share.
   - `retirementOnly` (a plan retiring now): then `fillSplit(bal, target - held, max(0, target * tradShare - bal.bondTraditional))`
     buys the rest inside traditional and Roth (a reallocation, no tax); the brokerage last resort is not used. The bridge's rest
     takes spare cash (H13): `fromCash = min(cashFree, bridgeTarget - bridge held, bal.cash)`, `cashFree` passed by the caller as the
     held line passes it (`Math.max(0, inputs.cash - inputs.cashReserve)`, `run-projection.js` ~383; `placeHeldReserve` applies the
     same `min`), moved from `cash` into `bondTaxable` at full basis and counted in `bridgeBonds`. Returns `{ reserveShort,
     bridgeShort, bridgeFromCash, ownedAbove: { trad, roth, taxable } }` (the shortfalls 0 when not `retirementOnly`; `ownedAbove`
     what the cap left as stocks).
   - Hand-computed Vitest cases on a small balance (as `maintained-reserve.test.js`'s `BAL()`), in Task 2.
3. **The engine** (`run-projection.js`, ~369-395):
   ```js
   // Bond reserve Step 4 (US): a 'build' plan that retires in year 0 has no build window: its reserve is bought on day one inside
   // the retirement accounts (a swap, no tax), never in brokerage, and the bonds the user owns now (the three bondNow sliders) are
   // counted from day one. retirementYear < 1 is planBondLadder's own retire-now test (the ages are not rounded).
   // Test-only ctx.test.retireNowBuild: the pre-Step 4 retire-now ramp (the suites picked at it).
   const retireNowBuy = !heldStart && retirementYear < 1 && ctx.test.retireNowBuild !== true,
     owned = heldStart ? null : ownedBonds(inputs, bal); // { trad, roth, taxable } dollars, or null when every slider is 0
   const ladder = planBondLadder({ retirementYear, bondYears, bridgeYears, held: heldStart || retireNowBuy, projectedExpense });
   ```
   then, after the existing `placeHeldReserve` line, when `!heldStart && (bondYears > 0 || bridgeYears > 0) && (retireNowBuy || owned
   !== null)`: `placeOwnedReserve(bal, { target: ladder.ladderTarget, tradShare, bridgeTarget: ladder.bridgeTarget, owned: owned ??
   NO_OWNED, retirementOnly: retireNowBuy, cashFree: Math.max(0, inputs.cash - inputs.cashReserve) })`, keeping what it returns.
   - `ownedBonds(inputs, bal)` (a US helper beside `openingAccounts`, `src/us/core/accounts/account-ledger.js`; US-only keys, not the shared
     `year-factors.js`): `bal.traditional`, `bal.roth`, `bal.taxable` (as opened: a single person's B slots are already 0) times the
     sliders / 100; `null` when all three are 0, so a default plan takes no new branch (bit-identical).
   - New results `reserveShortNow`, `bridgeFromCash`, `ownedAbove` (whole dollars; consts before the loop, no `scalarSnapshot` entry;
     left out of `tests/snapshot.js` as `bridgeShortfall` is), for the note and the readout.
   - The ramp: `rotateIntoBondLadder` is skipped when `heldStart || retireNowBuy` (`ladderGain` 0, `cfLadderTax` 0); with owned
     bonds and a later retirement it runs as today and counts them (its `remaining` subtracts what is held).
   - `bondSplitHeld`, `bridgeFilled`, `bridgeShortfall`: set right after the placement when `retireNowBuy` (as for held); for a later
     retirement with owned bonds, at the window's end as today.
   - **The top-up (H11):** `refillBondReserve`'s brokerage last resort is off for a retire-now Build plan, for its life:
     `run-projection.js` ~1826 passes `taxable: !retireNowBuy`; the bucket options object (~1819) gains `refillTaxable: !retireNowBuy`,
     which `withdrawBucket` (`bucket-order.js` ~25) and `withdrawBucketPenaltyAware` (`us/core/withdrawals/strategies.js` ~136) pass
     on as `taxable: opts.refillTaxable !== false` (Canada's options have no field: `true`, today's). The surplus-year call (~1781)
     already passes `false`. No cap on the target; `routeSurplus` unchanged.
   - Grep: no other US engine site reads `bondStart`, and no other site calls `refillBondReserve` (`grep -rn "refillBondReserve(" src`
     lists the two Canada calls, the test hook and these four); every reader of `ladder.rotationEndYear` behaves as for `'held'` when the window
     is empty (the review of revision 1 checked the gates).
4. **The switch (H9)**, wired as `acaBrakeOff`: `NO_TEST` gains `retireNowBuild: false` (last); `test-hooks.js`
   `testRetireNowBuild` + `assignRetireNowBuild`; `planning.js:37`'s literal gains it after `startCheck`; `engine-node.mjs` spreads
   `NO_TEST` and its `loadEngine` gains `{ retireNowBuild = false }`; `run-context.test.js` (~44, ~193) lists the key;
   `tests/state_modules.js` (~73-80, its `deepStrictEqual` of the whole `testHooks` object) gains `testRetireNowBuild: false`.
   `window.__test_setRetireNowBuild(v)` in `install-test-hooks.js` (US) is modelled on `__test_setBracketSearch` (~94-101): it also
   resets `cliffPlanStore.key` / `forState` and clears `cliffPlanCache` and `ownPlanCache` (the switch changes planned runs; the
   caches key on year and inputs only).
5. **The search (H7):** `searchedFields`: for `'held'` (with `bonds`) and `bondYears > 0`, push `'bondGlideYears'` alone (no
   `bondYears`, split or bridge); update the comment at ~41-45 ("nor while the bonds are already held").
   The pass loop already runs `bondGlideYears` as a single setting when `bondYears` is not searched (Step 2, Task 4); confirm, and the
   card's `settingsSentence` already names it. `history-search.test.js`: the held expectations gain it; a case that a held plan's
   search can pick glide 5 (a draw household with `bondStart: 'held'` at glide 0, `bonds: true`, `fields: ['bondGlideYears']`; the expected
   winner found by running that search during Task 2 and written into the squashed commit, re-picked if needed). `test_plan_optimizer_history.js`: the production default (switch off) unchanged.
6. **Docs:** `engine.md`: the "reserve held from the start" bullet (~149 says Build changes no year-0 plan: now false for the US), a
   new bullet "The bonds you own now and the retire-now purchase (Step 4)", "Known limits" (the retire-now buy is Canada's only), the
   glide's `G0` list (~186), the bridge's "Fill, once"; `inputs-and-ui.md` (the three fields, normalize, fingerprint, seed);
   `cliff-plan.md` ("The history goals": a held plan's glide is searched, behind the switch).
7. `npm run analyze`; `node tests/engine_purity.js`.

## Task 2: the tests (Opus)

**2a. `tests/unit/us/bond-held-now.test.js`** (new; through `world()`; CLAUDE.md rules 1-6; `makeCounter` and the `afterAll` count).
Base: a single person at 60 retiring now, traditional 900k, Roth 200k, brokerage 400k (basis 250k), cash 50k, `bondYears: 2`, life to
90, `withdrawalTiming: 'end'`, `stateTax: 'tx'`, `acaEnabled: false`, `cliffGuardEnabled: false` unless a case needs the plan.
1. **Fits: Build equals Held**, given that the held run never sells brokerage in a top-up (asserted: its reserve's `bondTaxable` is 0
   in every year of each run; a household picked so). Standard mode, one historical start year (1973, a down year 0, `accountTrace` and
   `simulateHistoricalRaw` from `helpers/engine.js`), glide 5, a stub year 0, a couple both retiring now, and the death clamp (a couple
   whose clamped retirement lands on year 0): the Build run's rows and result fields `toStrictEqual` the Held run's.
2. **The accounts are too small.** Traditional 60k, Roth 20k, the rest brokerage, `bondYears: 2`: `placeOwnedReserve` on a small
   `BAL()` gives `bondTraditional + bondRoth` = 80k, `bondTaxable` 0, `taxable` and `taxableBasis` unchanged (hand figures), and the
   engine's `reserveShortNow` equals a hand-computed literal (spending at 0 inflation and 0 growth to retirement so `ladderTarget` is
   `2 × spending`; within a written tolerance). Held, by contrast, has `bondTaxable > 0`.
   The all-years check is case 7.
3. **The bridge: owned bonds, then spare cash, no sale.** Retiring now at 55, `bridgeBondYears: 3`, cash 50k, `cashReserve` 20k,
   brokerage slider 0: the bridge holds `min(bridgeTarget, 30000)` from cash at full basis, `taxable` unchanged, `bridgeShortfall`
   the rest (hand figures). With the brokerage slider at 25: the owned bonds first (`min(bridgeTarget, 0.25 × taxable)`, carrying
   `0.25 × taxableBasis`), then cash for what is left. With cash at or below `cashReserve`: no cash moves.
4. **The sliders, retiring later** (retire in 3 years, `bondYears: 2`): traditional slider 10 → `placeOwnedReserve` relabels
   `0.1 × traditional` when below the target (checked on the balances right after the call); in the run, the ramp then buys nothing
   while `ladderTarget × progress` is below what is held, and reaches `ladderTarget` by the year before retirement; above the target
   (slider 100) the relabel stops at `ladderTarget` and the rest stays in `traditional` (N1); traditional and Roth sliders that
   together exceed the target are scaled by the same fraction, and a brokerage slider then adds nothing (retirement accounts first);
   all hand figures on `BAL()`.
5. **Sliders at 0 and a later retirement: nothing moves.** Retire in 3 years, `'build'`: the run `toStrictEqual`s the same run under
   `assignRetireNowBuild(true)` (the switch touches only retire-now plans), and the ramp's steps are today's (hand: with a window
   starting in year 1, year 0 holds no bonds and year 1 holds `ladderTarget / 2`).
6. **The switch restores the old build, with a hand anchor:** retiring now, sliders 0, `assignRetireNowBuild(true)`: the reserve
   at year 0's year-end (`accountTrace`'s `bondTraditional + bondRoth`; the ramp runs after `growBalances`, and under the switch year 0
   has no refill or trim while the draw takes brokerage first, so the year-end reserve is the ramp's step; the test says so) equals
   `ladderTarget / 2`, the first step of a two-year window, within a written tolerance.
7. **No brokerage sale in any year (H11):** case 2's household (no surplus year: `flow < 0` in every year, RMD and Social Security
   years included, asserted), in the standard projection and in a history run with up years (a start year whose first decade has
   several up years): the reserve's brokerage bonds (`bondTaxable - min(bridgeBonds, bondTaxable)`, `bridgeHeld`'s rule, from
   `accountTrace`) are 0 in every year. (Not `cfLadderTax`, which is 0 whenever the
   ramp is skipped, nor the sale tax, which is 0 in the 0% gains bracket even when a sale happens.) The contrast, on the top-up
   itself: `refillBondReserve` called on a `wd` stub (small retirement accounts, all in bonds) with `taxable: true` sells brokerage
   and with `taxable: false` does not; and the same household as `'held'` and as a plan retiring in 3 years, in a fixed-return
   standard run, has a draw year after retirement in which the reserve's brokerage bonds grow by more than one year of bond growth (a
   top-up sale), as today. (Not "brokerage bonds above 0 in some year": Held's placement and the later retiree's ramp produce that.)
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
`docs/architecture/test-inventory.md`: the new suite, the switch, the changed `test_bond_reserve.js` entry (~544 quotes the old
`#bondStartNote` and `#bridgeShortNote` texts).

## Task 3: the sidebar, the copy, README and badge (Sonnet)

- `src/us/index.html`: a group "Bonds you own now" right under the start buttons, three range sliders (`id="bondNowTradPct"`,
  `bondNowRothPct`, `bondNowTaxablePct`, 0-100, step 1) labelled "Bonds now: traditional", "Bonds now: Roth", "Bonds now: brokerage"
  (not "Traditional", which field search would confuse with the balance fields), a descriptor ("Share of each
  balance above that is in bonds today: part of it, not in addition"), and per slider a readout line (`<small>`) filled by the render.
  An info tip: the owned bonds count as bonds from day one; the rest of the reserve is bought before retirement, or on day one inside
  the retirement accounts if you retire now; brokerage bonds fill the bridge first; above the reserve they are counted as stocks.
  Hidden with Held and with no reserve and no bridge; with a bridge and no reserve only the brokerage slider shows (N3). The tip also says the split setting (`bondTradPct`) governs where the
  reserve sits after day one. `fields.js`: three entries as `bondTradPct`'s (check how a range slider is registered there and follow it).
- The render (`src/us/ui/results/render.js` ~107-125): each readout "$X in bonds (about N years of spending)", X from the same
  totals the engine uses (single-aware), N = `X / currentExpense` from the selected run (today's dollars both; one decimal; never
  `ladderTarget / bondYears`, nominal and 0 with only a bridge), plus "$Y of it above your reserve, counted as stocks" from
  `ownedAbove` when above 0 (N1) and what to do about it (lower the stock return or raise the reserve years); the group hidden as N3. `#bondStartNote` (condition `retirementYear < 1`, Build, a reserve or a bridge): the spec's text,
  with the shortfall sentences from `reserveShortNow` and `bridgeShortfall` and the spare cash from `bridgeFromCash`.
  `#bridgeShortNote` (~136-139): for a retire-now Build plan, the spec's "not bought" text instead of "the brokerage account is too
  small"; Held and later retirees keep today's. It says no
  brokerage stock is sold "now or later", and never invites a user who owns no bonds to set the slider or pick Held. Never "nothing
  sold"; the window count `n` removed.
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
  state); a changed scenario whose run does not have `retirementYear < 1` (unrounded ages) with `'build'` and a reserve or an effective
  bridge (`bridgeOverAt`: a bridge already over at retirement does not count) stops the PR, and so does an
  unchanged one that does. Every "held" scenario unchanged; `ca.json` unchanged; `ui_us.json`: "std R", "std R everything" and the
  default page's text (the sliders' markup and readouts).
- Then squash Tasks 1-4 into one commit.

## Task 4b: the brokerage-heavy measurement (Opus; H12, AC6) — before the baselines

Runs after Task 1 and Task 2a pass and **before** Task 4's baseline updates, so `us.json` is recorded once.
1. `tests/unit/helpers/early-brokerage-households.mjs` (new; the 48's helper untouched): the 24 households of the spec's AC6 table,
   calibrated to their draw rates as the 48 are (`--calibrate`).
2. `tests/history_draw_scan.mjs` gains `--retire-now-build` (moved here from Task 6.1: V3 needs it; passes `retireNowBuild: true` to
   `loadEngine`, forwarded to the workers as `--glide` is), `--set early-brokerage` (the household set) and `--variant V0|V1|V1c|V2|V3|V5` (V1c: the
   spare-cash bridge off, through a scratch patch or a test-only option, not shipped; V2: `bondStart: 'held'`; V3: the switch;
   V5: the top-up's brokerage sale on, a scratch patch, not shipped), with keys `<by>g5b<bridge>`; plus the standard projection's end
   value and depletion age, Monte Carlo success (500 paths), lifetime tax plus ACA premiums, and the years with a top-up sale.
3. Files under `.superpowers/sdd/2026-12-12-bond-reserve-step-4/scan/early/`, not tracked. The spec's decision rule applied and
   reported in the PR and in `docs/reference.md` (Task 6); it decides the later PR, not this one. If V1 makes a household **worse
   than V3** (today's ramp) by the material margin at any key, stop and report to the owner before the baselines.
4. The scratch patches are reverted. The helper and the scan options go on a WIP commit (never a stash: the stash stack is shared
   with other worktrees), kept out of Task 4's squash and rebased onto the squashed commit; Task 6 extends the same script on top.

## Task 5: the full test run

`npm test`, `npm run test:ui`, `npx vitest run --sequence.shuffle`.

## Task 6: the measurement (Opus)

1. `tests/history_draw_scan.mjs` (on Task 4b's WIP commit): `--own-years Y` (each household's plain runs with the sliders set so it owns about Y years of its reserve:
   traditional first, `bondNowTradPct = round(100 × min(1, Y × currentExpense / traditional))`, then Roth for any rest; keys
   `<by>g<gl>o<Y>`). Header comment and `test-inventory.md`.
2. Runs (files in `.superpowers/sdd/2026-12-12-bond-reserve-step-4/scan/`, not tracked): base on `main` at `d0d65fd9` in a scratch
   worktree with the head's script, `--glide 0,3,5,10 --plain-only`; head with the searches; `--compare`; head `--own-years 1` and
   `--own-years 2`, `--plain-only --glide 0,5`.
3. AC1-AC4 as the spec; AC5 reported. If AC2 or AC4 fails: stop and report.
4. Also reported: the search winners (and, for the held glide, the 16 retire-now households run with `bondStart: 'held'` and `bonds:
   true`), the cost; the standard-projection and Monte Carlo table re-run on the build.
5. `docs/reference.md`: a section "Bond reserve Step 4 (PR A)" with the tables, lists, cost, the baselines moved and the triage.
   `docs/roadmap.md`: Step 4 built; two new items: **moving held brokerage bonds into the retirement accounts** (an asset-location
   swap, framed at spend time: in a down year before 59 and a half, sell brokerage stocks for spending and move the same amount from
   IRA bonds to IRA stocks; measured first, weighed against AC6; ships only if it adds benefit), **"Buy the bonds over (years)"**
   (before retirement only), and **the brokerage rule after AC6** (widen the no-sale rule to later retirees and held plans, or a
   taxed purchase, per the decision rule).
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
