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

**Order (revised 2026-12-12):** 1, 2, 3, 4a, 4c, 4b, 4, 5, 6, 7.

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
- Also in Task 4 (carried from earlier reviews): the H14 controls in `test_bond_reserve.js` (hidden for Held, a retire-now plan and no
  reserve/bridge, shown for a later Build plan; "Now" + `change` + `__test_flushRender()` changes `fireProjectionRows` bonds; Undo
  restores; the renamed "Build it up" button; 390x844 no overflow) and the split note (`#bondSplitNote`); Task 3's two parked Minors
  (the comment indent in `render.js` ~177; the glide clause's wording when `over > 0`); Task 4c's two Minors (the
  `#bondBuyMethodClause` sentence in `inputs-and-ui.md`; the `bond-buy-start` test comment: 24,000 is the ramp's year-1 target);
  `tests/historical_bond_yield.js` (a retire-now, all-brokerage household: no brokerage bonds under Step 4) sets the switch
  (`__test_setRetireNowBuild(true)`) with the picking comment, figures unchanged.
- Then the squash (owner's go, 2026-12-12, on the Fable review of Task 4b): the working commits of Tasks 1, 2, 3, 4a and 4 become one
  commit; the docs-only commits stay; Task 4c's two commits (74a39c24, 35639189) follow as one commit; Task 4b's WIP (511fd814) last,
  outside both. Rebuild by cherry-picking/reapplying in that order onto `d0d65fd9` (the final tree must equal today's tip exactly:
  `git diff <old tip> <new tip>` empty); the old tip is kept as a local branch `claude/bond-step4-held-pre-squash` until the PR merges.

## Task 4a: fixes from the Fable review of 973c7ae0 (Opus; before Task 4b restarts)

The owner (2026-12-12): resume, with these fixes before the measurement; item 4 decided ("the sliders describe today's
bond bucket, only with Build, not the start of a build years from now"); item 5 yes, including the `CLAUDE.md` line. Revised after
an Opus review of this task (same day).

1. **Owned bonds are capped in today's dollars (item 4, owner).** In `run-projection.js` (~398) compute
   `defl = retireNowBuy ? 1 : Math.pow(1 + source.inflation, retirementYear)` and pass `target: ladder.ladderTarget / defl,
   bridgeTarget: ladder.bridgeTarget / defl` to the unchanged `placeOwnedReserve` (`retirementOnly` is only true when `retireNowBuy`,
   so the day-one purchase still fills the nominal target; the forced 1 keeps a retire-now plan bit-identical with fractional
   ages; `source.inflation` is the plan's inflation in every year source). `ownedAbove` is then in today's dollars. **What follows,
   stated in the spec (N1) and `engine.md`:** owned bonds at the cap earn the bond return, so at the defaults (bonds 4%, inflation 2.5%)
   they reach (1.04/1.025)^R of the target at retirement: 1.16x at R = 10, 1.34x at R = 20. The ramp buys nothing while they are ahead
   (N2); the excess is trimmed back to stocks at the first maintained year (standard projection: the year after the window; bucket
   mode: the first up year, or the glide). Bridge bonds above the bridge target are not trimmed and stay in the bridge until 59 1/2.
   Worked example for the report: age 40 retiring at 60, 5-year reserve: the sliders count up to 5 years of retirement spending in
   today's dollars; those bonds earn the bond return for 20 years, the ramp buys nothing, and at 60 about a quarter go back to stocks.
   **The readout's years** use the same unit as the cap: the run exports `reserveYearToday` (the today's-dollar target divided by
   `bondYears`; for a bridge-only plan the today's-dollar bridge target divided by the bridge years), and the readout divides by it
   instead of `currentExpense`, so "5.0 years" against a 5-year reserve never shows an "above" line and 5.1 always does. README's slider
   bullet says "years of your reserve" if its wording changes. Vitest (HAND-style pins: healthcare 0, rent 0, `medicalInflation` equal
   to inflation, `bondReturn` 0, inflation 2%): age 40 retiring at 60, the reviewer's case (traditional 30%, Roth 100%): rounded
   `ownedAbove` and `Math.round(trace[0].bondTraditional + trace[0].bondRoth)` against hand literals (target = spending x the sum of
   1.02^(20+i), deflated by 1.02^20); a retire-now case unchanged. When `target === 0` (a bridge and no reserve) `placeOwnedReserve`
   reports `ownedAbove.trad` and `.roth` as 0 (the sliders are hidden).
2. **H11 on the penalty-aware path (item 1).** Add `bucketPenaltyAwareCalls: 0` to `testHooks` (`src/us/core/test-hooks.js`, and
   `tests/state_modules.js`'s literal), bumped through `hookStats` inside `runWithdraw` when `mode.bucketStrategy && w.penaltyAware`
   (as `splitCheckCalls` is, ~1833; register nothing new in `engine-purity.json` unless the purity check asks). `bond-held-now.test.js`
   case 7 gains a variant at age 50 (traditional money, so `hasPenalizedMoney` is true; Rule of 55 needs separation at 55 or later):
   small retirement accounts, no surplus year (asserted), history starts 1950, 1975 and 1982 (check 1982 + 40 is inside the history
   table; the trace has 41 years): the counter is above 0 on each start, and the reserve's brokerage bonds are 0 in every year. The
   contrast as `'held'`: Held already holds brokerage bonds from day one, so detect a top-up sale as the reserve's brokerage bonds
   (less the bridge) rising in an up year by more than that year's bond growth, on 1950 or 1975.
3. **`#bondSplitNote` (item 2).** The engine reports `splitFromOwned` (boolean result, set when `placeOwnedReserve` ran): true when
   the owned relabel alone put a kind past its share (placed traditional above `cap x tradShare`, or placed Roth above `cap x (1 -
   tradShare)`). Only then the note says the split reflects where the user holds the bonds (and never "not enough in traditional");
   otherwise today's text. The split tip (`index.html` ~134) matches. Task 4's UI test covers it.
4. **Identity checks on the production path (item 3).** Enumerate the switched suites' identity cases by grepping `pickedWorld()`
   with `reproduc|replay|balance|symmetr` (the review found `cash-flow-balance`, `two-return-split`, `se-settlement`, `order-lever`
   ~72, `gains-capped` ~300, `scenario-plan` ~93, `conversion-fill-draw` ~848 and ~929, `conv-held-by`, `conv-zero-by`; not
   `plan-superset`, which holds only picked figures). Each identity `it` runs with the switch on and off (parametrize `[true,
   false]`, a picker per `it`); picked-figure checks stay switched only. `tests/survivor_symmetry.js`: the symmetry pairs also run
   with the switch off; its self-employed precondition stays switched. A check that fails with the switch off is a real finding: stop
   and report. The counts' `afterAll` totals change accordingly.
5. **The guard (item 5).** `CLAUDE.md`, "Engine and run context", one line: a US `refillBondReserve` call names `taxable`, and a US
   bucket options literal names `refillTaxable` (`!retireNowBuy` after retirement), or a retire-now Build plan silently sells
   brokerage stock for bonds (bond reserve Step 4, H11). `tests/refill_taxable.js` (modelled on `tests/estimate_sites.js` /
   `no_markers.js`: read, regex, exit 1), in the first group's array of `tests/npm_test.js`: every `refillBondReserve(` call under
   `src/` (today `run-projection.js` ~1805 and ~1852, `strategies.js` ~136, `bucket-order.js` ~26; Canada's two calls listed as
   known, `src/shared/ui/install-test-hooks.js` ~189 excluded by name) has a `taxable:` key, and the US bucket `wopts` literal
   (~1845) has `refillTaxable`. Listed in `test-inventory.md`.
6. **Minor items.**
   - Tips: `src/us/index.html` ~124 and the method list ~368 ("a shortfall is refilled from stocks") and the split tip ~134 gain the
     retire-now Build exception.
   - `placeOwnedReserve` returns `bought` (what `fillSplit` placed under `retirementOnly`); the run exports it rounded
     (`reserveBoughtNow`); `#bondStartNote` says "already in bonds" (bought 0), "$X already in bonds, $Y bought today" or "bought
     today" from it.
   - README (or `docs/reference.md`): one line that an applied plan should be re-optimized after Step 4 (H4: it stays fresh but its
     run moved).
   - `tests/snapshot_scenarios.js` 'std' list, next to `'R bondYears3 working'`: `['R bondNow', { ...R, bondNowTradPct: 15,
     bondNowRothPct: 20, bondNowTaxablePct: 10 }]` and `['R bondYears3 working bondNow', { ...R, ageA: 45, ageB: 44, retireAgeA: 55,
     retireAgeB: 53, bondYears: 3, bondNowTradPct: 30 }]` (R keeps inflation 2.5, so the cap is exercised). Task 4's `us.json` rule:
     scenario names absent from the old `us.json` are listed separately, not checked; an unchanged retire-now Build scenario is
     explained (no retirement-account money, ...), not a stop.
   - Task 6.2's base run uses the head's `tests/helpers/engine-node.mjs` as well as the head's scan script; Task 6.1's `--own-years`
     sizes the sliders on `reserveYearToday`, not `currentExpense`.
   - `test_plan_optimizer.js`'s theme-toggle render keeps its comment (no full-render hook exists).
7. Docs: `engine.md` (the cap's unit and what follows, the guard, the counter), `inputs-and-ui.md` (the readout unit, the split note,
   the start note), `test-inventory.md`, README if its copy changes (badge stays V239). Run `npm run test:unit`, the changed plain-Node
   checks, `node tests/survivor_symmetry.js`, `node tests/refill_taxable.js`, `node tests/engine_purity.js`,
   `node tests/state_modules.js`, `npm run analyze`, and the UI scripts touched. Working commits.

**The squash and Task 4b after 4a.** The docs-only commits (08a1c7cc, 30ca1e66, 958c6d00, a3ad7cdb, 5748f331 and the H16/H17 revision) stay as their own commits; the squash
folds only the working commits of Tasks 1-4 (`git reset --soft` onto the last docs commit's parent chain is not possible across the
docs commits in between, so rebuild: create the squashed commit from the final tree minus the docs commits, by `git reset --soft
958c6d00` after first moving 958c6d00's two doc edits into the squashed tree — or keep 958c6d00 inside the squash and say so in its
message; the builder picks the simpler, recorded in the ledger). Task 4b's WIP is reapplied after Task 4a with `git apply --3way`
(a hand merge expected in `test-inventory.md` only); 4a changes only runs with sliders set or a later retirement with sliders, so the
4b households (sliders 0) are unaffected and their calibration stands.

## Task 4c: when a Build plan buys (H14-H17) (Opus; after 4a, before 4b)

Spec: "When a Build plan buys (H14-H17)" (revised after a Fable review; H16, H17 owner-decided).
1. **Inputs (US):** `bondBuyStart` (`'retire'` | `'now'`, default `'retire'`; guarded through its `FIELDS` choice as `bondStart`),
   `bondBuyYears` (0-15, default 0; round and clamp). `defaults.js`, `normalize-state.js`, `fields.js` (MCP description), the
   markup: rename the first start button ("Build it up"); under the start buttons a radio pair and a range slider with a years output
   that reads "the reserve's length (N years)" at 0; descriptor under ~70 characters; info tip per the spec (what "Now" does and
   costs). Hidden for Held, for a plan retiring now (the engine's test, the same the 4a sliders use) and with no reserve and no bridge.
   Fingerprint (each away from its default, under Build with a reserve or a bridge), `monteCarloSeed` (left out by name). Copy fixes:
   `src/us/index.html` ~124, ~126, ~127, ~129, ~368 and a US-only clause in `src/shared/partials/methodAssumptions.html` ~4 (Canada's
   built page text unchanged: check the built Canada file).
2. **Engine (US only; `planBondLadder` and `rotateIntoBondLadder` unchanged in signature and result):** in `run-projection.js`
   compute R = `ceil(retirementYear)`, X, and the buy window: before retirement `[max(0, R - X), R - 1]`; now `[0, min(X, R) - 1]`
   plus the top-up year R - 1. Pass to `rotateIntoBondLadder` per year: in the buy window, `rotationStartYear` / `rotationEndYear` =
   the buy window and (now) the targets / `defl` (Task 4a's deflator); in year R - 1 under "now" (when outside the buy window),
   `progress` 1 toward the nominal targets (pass a window of that single year); in the gap years no call. Under "now" in bucket mode,
   gate the surplus routing (~1792, `year-modes.js` ~19-25) and the withdrawal-year refill to `year > rotationEndYear` (defaults
   bit-identical). The bridge-ends-in-ramp report (~1770-1774): under "now", `prevProgress = min(1, (year - buyStart) / buyLen)` on the
   today's-dollar bridge target, gap years included. `bondSplitHeld` / `bridgeFilled` / `bridgeShortfall` stay at R - 1 against the
   nominal targets. No new year-body mutable (or `scalarSnapshot` if one is needed). Check every `ladder.rotationStartYear` reader.
3. **Vitest** (`tests/unit/us/bond-buy-start.test.js`, HAND-style pins; the reserve in one account kind: `bondTradPct` 100 with enough
   traditional; compare growth year to year as previous x 1.05 in the same process or with a written tolerance, never a `Math.pow`
   literal): defaults `toStrictEqual` today's run for a later retiree (single and couple); "before" with X = 2 on a 5-year reserve
   buys in the last 2 years only; "now" with X = 3 retiring in 10 years: the bonds reach the today's-dollar target at the end of year 2,
   then grow untouched in years 3-8 (k = year - 2), and year 9 tops up to the nominal target only if short (a case where it buys: bond
   return 0 and inflation 2%; a case where it buys nothing: bond return 5%, inflation 0); X >= R gives the same reserve at retirement
   as "before"; bucket mode under "now": no bond purchase in a working surplus year; a couple retiring years apart; a bridge-only plan
   under "now"; "now" with the sliders at the cap (the ramp buys nothing); a death in a gap year (the bridge report); a retire-now plan
   and Held ignore both fields; Canada untouched (keys patched in give an equal run); `normalizeState` and fingerprint cases.
4. **UI** (`test_bond_reserve.js`, Task 4): the controls hidden for Held and retire-now, shown for a later Build plan; "Now" + `change`
   + `__test_flushRender()` changes the rows' bonds (CLAUDE.md checklist 4); Undo restores; the renamed button; 390x844 no overflow.
5. **Docs:** `engine.md` (the buy window, the top-up, the bucket gate), `inputs-and-ui.md` (the fields), `cliff-plan.md` (ramp sales
   in more working years, ACA for staggered couples), `market-scenarios.md` (a scenario before retirement hits bonds bought early),
   README (a bullet), `test-inventory.md`. Badge stays V239. `npm run analyze`, `node tests/engine_purity.js`,
   `node tests/estimate_sites.js`, `npm run test:unit`, a scratch bit-identity comparison at the defaults (later retirees, held,
   retire-now, Canada), `npm run build`.
6. **Task 6 gains AC7:** `history_draw_scan.mjs --buy-now [X]` on the 32 later-retiring households, per the spec; results in
   `docs/reference.md`.
7. **Commits:** Task 4c stays its own commit after the Tasks 1-4 squash (bit-identical at defaults, easier to review and bisect).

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
   traditional first, `bondNowTradPct = round(100 × min(1, Y × reserveYearToday / traditional))` (Task 4a: the readout's unit, not `currentExpense`), then Roth for any rest; keys
   `<by>g<gl>o<Y>`). Header comment and `test-inventory.md`.
2. Runs (files in `.superpowers/sdd/2026-12-12-bond-reserve-step-4/scan/`, not tracked): base on `main` at `d0d65fd9` in a scratch
   worktree with the head's script and the head's `tests/helpers/engine-node.mjs` (Task 4a), `--glide 0,3,5,10 --plain-only`; head with the searches; `--compare`; head `--own-years 1` and
   `--own-years 2`, `--plain-only --glide 0,5`.
3. AC1-AC4 as the spec; AC5 reported. If AC2 or AC4 fails: stop and report.
4. Also reported: the search winners (and, for the held glide, the 16 retire-now households run with `bondStart: 'held'` and `bonds:
   true`), the cost; the standard-projection and Monte Carlo table re-run on the build.
5. `docs/reference.md`: a section "Bond reserve Step 4 (PR A)" with the tables, lists, cost, the baselines moved and the triage.
   `docs/roadmap.md`: Step 4 built; two new items: **moving held brokerage bonds into the retirement accounts** (an asset-location
   swap, framed at spend time: in a down year before 59 and a half, sell brokerage stocks for spending and move the same amount from
   IRA bonds to IRA stocks; measured first, weighed against AC6; ships only if it adds benefit), and **the brokerage rule after AC6**
   (widen the no-sale rule to later retirees and held plans, or a taxed purchase, per the decision rule). ("Buy over X years" was
   built in Step 4 as H14.) The AC6 write-up takes the Fable review of Task 4b (owner, 2026-12-12): the stop condition did not fire on
   AC4's failed-years margin (only on the stricter "any lasting history lost"); the main driver is ACA subsidy loss in the ramp's sale
   years, not capital-gains tax; V2's win is having the reserve where V1 cannot hold it (V1 = V2 where the reserve fits); V2's
   standard end-value cost is -0.7% to -29% across the six keys, the cost of holding the reserve, so the decision rule's 1-2% test
   cannot be passed by any purchase that delivers it; the twins example compares different holdings (the clean figure is in-1 V1 vs
   in-1 V2); the evidence rests on 3-4 households. The swap's roadmap item lists the later PR's tests: V4 with its cost measured
   against V2 and its benefit against V1; a V4 sale capped under the ACA 400% line or split over two tax years; full recalibrated runs
   with ACA off and in a Medicaid-expansion state; a size control (V2 with the reserve cut to what V1 holds); the spend-time swap;
   glide 0; full-premium years as a metric. A further roadmap item: **the ACA floor gap** (in a non-expansion state a brokerage-heavy
   early retiree's income falls under 100% FPL in about 13% of pre-65 history years, no gain harvest lifts it; investigate).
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
