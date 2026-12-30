# The MAGI iteration

Read before editing a year body of either engine, anything that reads or changes this year's MAGI, two-return years, the 162(l) estimate, or the IRMAA lookback and appeal.

Related: [engine.md](engine.md), [self-employment.md](self-employment.md), [us-health.md](us-health.md), [inherited-accounts.md](inherited-accounts.md), [cliff-plan.md](cliff-plan.md), [us-federal-tax.md](us-federal-tax.md), [lists.md](lists.md).

## MAGI iteration (both engines)

- **MAGI iteration (both engines).** ACA subsidy, the ACA/IRMAA
  Roth-conversion ceilings and the IRMAA lookback need THIS year's MAGI,
  which includes this year's discretionary withdrawals, which depend on
  the premium that MAGI sets. Inside each engine's year loop the body is
  wrapped in `for (let iter = 0; ; iter++)`: it snapshots every mutated
  balance (and the Roth and account ledgers) before the first mutation, and if
  `estUsed` (an ACA premium or a finite MAGI ceiling consumed
  `estTrad`/`estGain`) and the realized discretionary traditional
  withdrawals + taxable gains differ from the estimate by more than
  `MAGI_ITER_TOL`, it restores the snapshot, updates the estimate, and
  `continue`s (max `MAGI_ITER_MAX` passes, damped after pass 3, except a pass charged the same premium as the one before it, within `PREMIUM_SAME_TOL` ($0.01, `engine-state.js`; S3 Task 8c); a year whose conversion read the draw steps by a secant, below). Rules for
  editing a year body: anything that mutates closure state before the
  convergence check must be in the snapshot (`bal` fields are rewound
  automatically; add new scalar `let`s to `scalarSnapshot`, which also holds the traditional IRA basis pair `iraBasis[0]` / `[1]`
  (PR 2, restored by index); the guardrail state is the `guardrails` object, copied as `guardrailSnapshot`), and never add a `continue`/`break` that is meant for the year
  loop. `prevDiscTraditional`/`prevTaxableGainGross` only seed pass 0.
  `row.magiProxy` is the realized MAGI and `irmaaMagiHistory[year]` is
  overwritten with its Medicare MAGI after convergence; the in-body assignment is
  provisional and only read by the plan's first-year IRMAA stand-in. That stand-in leaves out year 0's one-time gains (`irmaaOneTime`, set once at
  the year top: a home sale, a one-time gain): they are on year 0's return alone, which IRMAA reads in year 2.
  The engine's MAGI is the ACA definition (all of Social Security); IRMAA amounts convert with
  `irmaaMagiOf(magi, ss, filing)` (Medicare's MAGI: only the taxable part of Social Security, this year's
  return's benefit and filing status, `irmaaSsOf` / `returnStatusA`), and IRMAA lines and caps translate
  into the engine's MAGI with its exact inverse `magiForIrmaaLine` (one MAGI scale for steering).
  **The forced pass's pick (US).** A year that has not converged after `MAGI_ITER_MAX` passes re-runs, once, the logged pass that
  overpaid the least (`passLog`; its realized cost is at most its charge) with that pass's logged estimates, so it repeats exactly.
  With no premium step in play every pass ties at an overpay of 0 and the strict `<` keeps the first, the seed pass. In a year whose
  conversion read `estTrad` (a sized year, `convTarget !== null`, any target, `'none'` included, Batch 5 step 5b piece 3, spec
  B0.11.10; and since Batch 5 follow-ups S1, spec 4.1 review M3, any year with `convReadEst`: the plain or fallback fill too) an
  exact tie goes to the pass with the smallest `drift` (each `passLog` entry records its pass's drift, the convergence test's own
  measure: the 162(l) terms are in it when `seLive`): the conversion is the fill less `estTrad` and moves against the draw, so the
  seed pass is the least consistent one (`std R everything` at 60 converted the whole 22% fill on top of a 184k draw). Other years
  keep the first pass, byte for byte. Tests: `conversion-apply.test.js` (k) (since S3 a constructed `'b24'` target at 60 on
  `std R everything`'s automatic plan, forced on real 1961: S3 left that plan no sized year and the boom path's year converges; since
  S1's secant step the standard run's year converges), `conversion-fill-draw.test.js` (the plain-fill tie).
  The forced pass is an ACA-branch device (`usesMagiEstimate`): S1 left a year with no ACA premium that reaches the cap on
  whatever pass ran last, converged or not (94 such years over $1 from converged in the 960-household scan grid, 20 over $1,000,
  against main's 1,137 and 77; worst a smooth slack-fill period-4 cycle at $50,461).
  **The cap pick (US, Batch 5 follow-ups S2, Task 4b).** Beside the forced pick: a year whose conversion read `estTrad`
  (`convReadEst`; a sized `'none'` target sets it too, though it converts 0 whatever the draw, so S2's kept `'none'` ages are in this
  class and can take extra passes or be cap-picked) and that priced no premium off an estimate (`!usesMagiEstimate`), still unconverged at the cap, re-runs once the
  logged pass with the smallest `drift` (the first logged on a tie), its estimates and holds restored exactly as the forced pick
  restores them (R1b in the site table), so it repeats exactly. Such a year logs its passes too (the `passLog` push reads
  `(usesMagiEstimate || convReadEst) && !forcedPass && !capPass && !replaying`; with no premium priced off the estimate the entry's
  `realized` is its `charged`, no `costAt` call); no other year logs or allocates anything. The re-run is the kept pass: it takes no
  convergence decision (every guard that skips one on `!forcedPass` reads `!forcedPass && !capPass`: the probe release, the update,
  the 162(l) search and switch, the forced block), charges what it computes (the refund block stays `forcedPass && flow < 0`: no
  premium was estimated, nothing to refund), and is counted in `magiStats.capPicked`, never `forced` or `unresolved`. `capPass` is a
  distinct flag so `magiStats.forced` keeps its meaning: reset with `forcedPass` at every phase start, carried on `natRec` /
  `trialRecs` as `capPicked` and restored with `forcedPass = r.forced` at every replay; like `forcedPass` it is not in
  `scalarSnapshot`. The trace row gains `capPicked`, and its `picked` index also names the cap pick's entry. ACA years keep the forced
  pick unchanged; a year without `convReadEst` is unchanged. A pass that released a hold (rule 2) is marked on its entry
  (`released`) and skipped: re-running it would restore the lower hold and keep the held-at-0 conversion the release exists to undo
  (review I1); the release never fires on the cap pass, so an unreleased entry always exists. (The ACA forced pick does not skip it: recorded as a
  follow-up.) The re-run happens even when the pick is the last pass (one pass; the replay check then verifies every cap pick).
  The two picks never mix entries: `usesMagiEstimate` is fixed within a year (`healthcareCost` reads only year-fixed inputs for
  it), so a year's log is all ACA entries or all non-ACA ones. `forcedPick` / `capPick` (test-only reads) reset at each phase
  start, so the trace's `picked` is -1 when a phase cleared the log; a record replay restores `capPass` but neither resets
  `capPick` nor clears the log (as with `forcedPick`), so after a replay the trace's `picked` and `passLog` may name the last phase's
  entry: test reads only. The worst case above (smooth `HoH 62; 1500k; 300k; 130k` at 70) now
  keeps its $20,161-drift pass converting $29,281 (was the last pass: drift $50,461, converting 0). Tests:
  `conversion-fill-draw.test.js` (the cap-pick cases).
  **Pass counts are per phase.** Each phase of a year (the natural phase, a stay-under trial, an order or split trial, the sized
  phase) starts its own `MAGI_ITER_MAX` budget (`phasePass = -1` at each trial start), and the trace's `passes` (`iter + 1`) sums
  every phase of the year. So "a year at the 8-pass cap" read from the trace includes phased years whose phases each converged (a
  natural phase of 6 passes plus a 2-pass stay-under trial reads 8); a convergence gate counts kept phases accepted unconverged
  (drift over $1, not forced), not years at 8 (S1 Task 4, the gate restatement in the follow-ups spec section 5).
  **The fill reads the draw (US, Batch 5 follow-ups S1, spec 4.1).** The plain bracket fill (and the sized path's fallback) converts
  only the room above the pass's own draw estimate (`solveRothConversion(..., estTrad)`), so the conversion and the draw depend on
  each other inside a year. Since V232 the fill also reads the pass's `estGain` (the gains raise the provisional income that sets
  taxable Social Security) and the year's `invOrd`; `estGain` keeps its plain step (the secant pair is `estTrad`'s alone), and a
  year whose fill moves with the gain converges on it (`conversion-fill-income.test.js`). `convReadEst` (reset at each pass start)
  says this pass's conversion was resolved from `estTrad`; the
  plain fill also sets `estUsed` whenever it runs (a non-zero bracket, something to convert), so such a year iterates even with no
  ACA premium and no finite ceiling. The update of `estTrad` in such a year:
  - *No ACA premium* (`!usesMagiEstimate`): the secant step. From the second pass, `estTrad` moves to the fixed point of the line
    through the last two (estimate, realized draw) pairs (`secEst`, `secReal`); the other estimates take the plain undamped step.
  - *The kink jump (Task 2c).* The line holds only while the conversion moves: between `hi = estTrad + conversion` (where a fill
    giving back at most a dollar per dollar of draw reaches 0) and `lo = max(0, estTrad - (convertible - conversion))` (where it
    would reach the convertible balance). A unit slope (within 1e-3: the year's traditional total is fixed, a smooth draw or a draw
    held to a MAGI cap, so the draw takes back each dollar the fill gives up) has no fixed point, and a line fixed point past `hi`
    or `lo` is on the flat side: either steps to that kink (at least the plain step; along a unit slope the MAGI estimate, base +
    `estTrad` + conversion, does not move up to the kink; past it, where the conversion is 0 or at its cap, it moves with the
    estimate) and drops the pair, so the next pass takes the plain step, exact on the flat side. A slope
    above 1 + 1e-3 keeps the plain step (noisy pairs of tiny steps reached slopes near 7).
  - *An ACA year* (option Y, owner 2026-10-31): the damped step, except the kink jump on a unit slope (any premium: up to the kink
    the MAGI estimate does not move) and the clamped secant while the two paired passes were charged the same premium: `healthcare`
    (the pass's charged cost, the `passLog`'s `charged`) within `PREMIUM_SAME_TOL` ($0.01) of the previous pass's (`secHc`), so the
    estimates between them crossed no step of the ACA schedule the damping guards against. S3 Task 8c (ruling 17) made it a tolerance
    (it was `===`) and gave the damping the same test: the fill's `estTrad + conversion` is the bracket top only to rounding, so passes
    charged one premium differ in the last bits (up to about $0.0004), `===` failed, and such a year ran 8 damped passes; and a pass
    of a `usesMagiEstimate` year charged within the tolerance of the pass before it (the `passLog`'s last two entries: every pass that
    takes the update is logged there, and a phase start clears the log) steps with weight 1, not 0.5. Why a cent: no step of the
    premium schedule is that small (the 400% cliff, the Medicaid and 100% lines and the 133% step are tens to thousands of dollars),
    and the continuous part moves at most about $0.20 per dollar of MAGI per return, so two charges within a cent crossed no step;
    the cent is far above the rounding noise. One definition of "the same premium" for both. The weight is computed at each update
    from the phase's own log (no carried value, no snapshot entry, no site-table row). Here a kink exit goes at least to the kink and never
    further than `next` (`max(estTrad + w * (realized - estTrad), hi)` and the `min` twin with `lo`): the damped step, since past
    the kink the MAGI estimate moves and a full plain step there could cross a premium step; the plain step when the paired passes
    were charged the same premium (S3 Task 8c, ruling 17: a step that then crosses a premium step charges the next pass
    differently, and that pass is damped again). A kink already passed bounds nothing: with the
    conversion at 0 (or at the convertible balance) the same-premium secant runs on the flat side unclamped (else the clamp would
    cut every step to the damped one and drop the pair each pass).
  - A pass whose conversion did not read the draw clears the pair (`secEst = secReal = NaN`), so a later pass never pairs with a
    stale point; so do the `seHeld` switch and every phase start (wherever `passLog` / `phasePass` reset).
  `secEst`, `secReal` and `secHc` are iteration bookkeeping like `passLog`, not year state: they are not in `scalarSnapshot`
  (rewinding them each pass would lose the pair the step needs). `passLog` entries also carry the pass's `realizedTrad` (test-only
  reads). Test: `conversion-fill-draw.test.js`.
  **The IRMAA tier holds within a year (US, Batch 5 follow-ups S1 Task 2f, spec 4.1 "The IRMAA tier within a year", owner
  2026-11-01).** The conversion ceiling's IRMAA cap is the top of the tier the pass's `preConvMagi` sits in, and `preConvMagi`
  carries the previous pass's realized gains, which include the sale that paid the previous conversion's tax (about 17-20 cents a
  dollar converted). A seed about 4x the margin under a tier line too low crosses the line on the pass-0 -> 1 step, the year converts
  up to the next tier's line and confirms it; no estimate-update rule can tell that from a real tier change (the Fable path report,
  `.superpowers/sdd/2026-10-31-b5-followups/fable-path-report.md`). The one honest test of the year's tier is a pass that converts
  nothing: its realized MAGI is the year's no-conversion MAGI. So:
  - *The holds.* `irmaaHold` (household) and `irmaaHoldA` / `irmaaHoldB` (per return, the lines `irmaaRoomFor` computes, each in
    its return's MAGI), Infinity at each year's start: the lowest IRMAA line a pass of the phase read. `conversionMagiCeiling` takes
    them and caps at `min(line, hold)` less `MAGI_ITER_TOL` (V232, as the ACA cap: a converged pass realizes at most `MAGI_ITER_TOL`
    over its estimate, so a capped year stays in its tier; before it a year could land cents over its line) (Infinity: the very
    double of the ceiling before them) and reports the lines it computed in
    the scratch `CEIL_OUT` (`line`, `lineA`, `lineB`; NaN where none applied), read right after the call (`ceilLine` ...).
  - *The gate (rule 0).* The holds act only on a pass whose conversion is solved under the ceiling (`ceilRead`, reset at each pass
    start): the plain fill (`convertsThisYear`, not a stay-under trial, no `rothAmountByAge` age, something to convert, a non-zero
    bracket; decided before the ceiling call) and the sized path's fallback (`amount < 0`). The ceiling gets the holds on those passes
    and on every sized pass (whose held ceiling only the fallback reads); every other pass gets Infinity, so a year converting
    nothing, a split phase, a stay-under trial, bracket 0 and a conversions-off household compute today's doubles
    (`ctx.test.irmaaHoldOff` turns the holds off for the gate test). The ACA probe's `acaShown` (below) has the same gate: those
    passes get 3 (S3's doubles), except with the guard off, where every pass gets 0 (the brake, below).
  - *Rule 1.* After the conversion of a `ceilRead` pass, each hold takes the line if lower (a down-move is always taken; a NaN line
    compares false).
  - *Rule 2, the probe release.* A `ceilRead` pass that converted nothing while its hold set the ceiling (Task 2g, owner 2026-11-01:
    `conversionMagiCeiling` reports it in `CEIL_OUT.held`, `irmaaHold < line && irmaaHold <= magiCeiling`, so no lower cap, the ACA
    400% line, set it; per return `CEIL_OUT.heldA` / `heldB`, the hold below its line and that return's held room the final room, a
    tie counting for both; the year loop reads them right after the call as `ceilHeld` / `ceilHeldA` / `ceilHeldB`) realized the
    no-conversion MAGI: `realizedPre`, the pre-settlement realized MAGI (the terms of `realizedMagi`, which a
    held phase's settlement rewrites; two returns: `returnMagis` of the realized draws, the one allocation, only when a per-return
    hold bound). Above the held line the year sits in the higher tier: the hold is released (Infinity) and the pass takes the update
    even when it converged (`released`), so the year converts to the higher line instead of ending at 0. Never on the cap pass, a
    forced pass or a replay. The cost is one pass in a year whose no-conversion MAGI sits a tier above an earlier pass's estimate.
    Before Task 2g "the hold bound" read the IRMAA line only (`irmaaHold < ceilLine`), so a year whose ACA 400% line was the tighter
    cap (an ACA year at 63-64; 74 of 100 converged releases in the Task 4 re-measure) released and re-ran once for nothing; the
    held flags skip that pass and change no row (`conversion-fill-draw.test.js`, "keeps a hold that did not set the ceiling").
    Rule 1 still reads the lines.
  - *The ACA probe (S3, Task 8d, ruling 19: the ruling-11 probe).* S3 lifts the ACA 400% line's cap in a year whose `preConvMagi`
    is over the line (the credit is lost already). But `preConvMagi` carries the previous pass's draw, which pays the conversion's own
    tax (and, over the line, the full premium), so a year whose no-conversion MAGI is under the line could sit over it only because it
    converts, and keep that state (ruling 11). As for the IRMAA tier, the honest test is a pass that converts nothing.
    - *The signal.* `acaShown`, one integer per phase (bit 1: the household's line, or return A's on two returns; bit 2: return B's;
      0 at the year's start: not shown). `conversionMagiCeiling(ctx, { ..., acaShown = 3 })` caps at the line less `MAGI_ITER_TOL`
      when `preConvMagi <= line` **or** the bit is clear; per return a return over its line has no ACA room (Infinity) only when it is
      over **and** its bit is set. So a not-shown pass over the line is capped (it converts 0, or on two returns the other return's
      room). `CEIL_OUT` reports `acaLine` / `acaLineA` / `acaLineB` (NaN: none applied) and `acaProbe` / `acaProbeA` / `acaProbeB`
      (the MAGI over the line with the bit clear; per return only for a return with a share of the conversion, since a return
      whose share is 0 is not capped by its line at all, Task 8d review I1), read right after the call (`ceilAcaLine` ... `ceilAcaProbeB`). The year loop passes
      `acaShown` behind the holds' gate (`holdsIn`), else 3; `ctx.test.acaProbeOff` (test-only, `assignAcaProbeOff` in
      `test-hooks.js`) passes 3 always: S3's behaviour.
    - *The ceiling's kind (S4 Task 10, ruling 3).* `CEIL_OUT.kind` says which limit is the final ceiling: `'aca'` when an ACA cap is
      (household: the line less `MAGI_ITER_TOL`, the brake included; two returns: a return's ACA room is the final minimum room),
      `'irmaa'` when an IRMAA line or hold is, `''` when the ceiling is Infinity; a tie goes to `'aca'` (applied first in both
      branches). Reset with the other fields at the top of every call, read right after it (`ceilKind`), and read only by the row's
      card-only `convHeldBy` ([engine.md](engine.md), "The card-only conversion fields"): it changes no double. `convHeldBy`,
      `convOverAca` and `convZeroBy` (V155: 'full' / 'locked' / 'empty', from the per-pass `zeroKind`; never at an amount-map age)
      are decided from per-pass `let`s inside the pass, not year-scope state, so they need no `scalarSnapshot` entry and no record
      field: a kept pass, a forced or cap pick and a replay each re-run the pass body.
    - *The measurement pass.* A `ceilRead` pass that converted nothing and was capped only because a bit is clear, not on the cap
      pass, a forced pass, a replay or a releasing pass (rule 2 keeps priority), realized the year's
      no-conversion MAGI (`realizedPre`; per return `returnMagis` of the realized draws, as the release). Over the line, the bit is
      set ("shown") and the pass is a measurement: its `passLog` entry is popped, `phasePass` is given back, the year's `acaProbes`
      counts it, and it `continue`s before the update, so the estimates and the secant pair are untouched and the next pass repeats
      it with the cap lifted. At or under the line nothing is set: the pass is an ordinary pass of the under regime and takes the
      update, so the year can settle capped at the line, the credit kept. The holds' rule-1 down-move on the probe pass needs no
      restore: the repeat computes the same line from the same estimates and caps at `min(line, min(hold, line)) = min(line, hold)`.
      A probe pass is never logged, so neither the forced pick nor the cap pick can re-run it. Unlike the release, the probe also
      runs on the phase's last pass (review M1): it gives `phasePass` back, so its repeat runs at the same index inside the budget,
      and each probe sets a clear bit, so a phase probes at most twice; a year whose estimate first crosses the line on its last
      pass is therefore not left capped at 0 while truly over, nor forced with a probe pass in its log. At 63-64 the ACA cap usually
      sits under the IRMAA holds (for a household of up to three, every grid household: 4 x the FPL is under the single first-tier
      line), so a probe pass has `CEIL_OUT.held` false; where a hold sits under the ACA cap (four or more) a not-shown pass can be
      held, the release has priority and the next pass probes (review M2).
    - *The exactness.* A year truly over the line (its no-conversion pass realizes over it) computes S3's doubles after one extra pass:
      the pass before the probe and the repeat are S3's own pair (when no kept-cap pass precedes the probe: else `secKept`, below,
      drops that pair). `conversion-fill-draw.test.js`, "a year truly over the line
      computes the S3 row after one probe pass": every row identical to the probe-off run's, each year's `passes` the probe-off
      year's plus its `acaProbes`.
    - *`secKept`.* A secant pair never spans a pass that kept the cap over its line with the bit clear: the pair update stores
      `secKept = ceilRead && (ceilAcaProbe || ceilAcaProbeA || ceilAcaProbeB)` beside `secHold`, `secKept = false` resets beside every
      `secEst = NaN` (kinks and phase starts), and both secant blocks use the pair only when `!secKept` (such a pass and a later
      shown pass can both pay the full premium, so option Y would take a secant across a change of the cap, the case rule 3 drops for
      the holds). `ceilRead` keeps a sized pass that is not the fallback (it gets `acaShown`, but its conversion does not read the
      ceiling) from dropping its pair. Iteration bookkeeping like `secHold`: not carried, not snapshotted, no site. The trace counts
      the pairs it dropped (`secKeptDrops`).
    - *The residual (for the owner).* The probe pass is charged off an over-the-line estimate (the full premium), so it measures the
      no-conversion MAGI at the full premium. A year whose no-conversion year itself has two states (over at the full premium, under
      at the credit price) shows over and converts as in S3 (planning: `HoH 52; 1500k; 2000k; 60k` at 52 and its 58 / rule55 / 500k
      twins). Counted, not fixed, and accepted by the owner (2026-11-02, PR 3 ruling 29): guard on, 9 scan-grid years (4 in
      `conversion_sizing`'s grid), each losing $9,884-$9,983 of credit (a lower bound: smooth `single 58; 500k; 300k; 60k` is the
      same class outside that list), every one with a stay-under or a `'none'` elsewhere in its plan; guard off 0 (the brake, below).
      Since the ACA settlement (2026-12-23) such a year is tried under the line first, below; what is left is a year the try cannot
      reach (two returns, the guard off).
    - *The under-the-line try (ACA settlement, owner 2026-12-23; `docs/superpowers/specs/2026-12-23-aca-settlement-design.md`).* A year
      converting nothing can settle both over the household's line at the full premium and under it at the credited one. Where the
      engine would accept "over" (the probe about to set the bit, or a phase about to end: `canTryUnder`), the phase runs again once
      from estimates $2 under the line (gains down first, then the traditional draw), `acaShown` 0 and 8 passes of its own. Kept: it
      converges with a realized MAGI at or under the line, or runs out of passes there with no 162(l) search due (the forced pick then
      takes the best pass of the try's own log). Failed: a pass converting nothing realizes over the line, or any other end; the saved
      estimates, holds, `acaShown`, secant pair, log and pass index go back, so the year gives the doubles it gives without the try. A
      try that started at the probe goes back to the state after the probe; one that started at a phase's end repeats that pass.
      The bound on starting (realized MAGI over the line by less than the healthcare charged, twice it on an unconverged pass) only
      saves time: found by measurement (a wider one changed no result). `acaRetry` (0 / 1 / 2) is reset at every phase start but
      the `seHeld` switch and is not carried by the records: a record holds the kept pass's estimates and `acaShown`, and a replay never
      tries. Not tried: two returns, the guard off (the brake), the probe off, a held 162(l) deduction. `ctx.test.acaRetryMode` `'off'`
      never tries, `'dry'` fails every try (its rows are the off run's); the trace counts `acaTries`, `acaTryFails`, `acaTryPasses`.
    - *Guard off: the brake (S3 Task 8f, rulings 25-27).* With the cliff guard off (`acaBrake = !ctx.inputs.cliffGuardEnabled &&
      ctx.test.acaBrakeOff !== true`, a `const` of the run beside `probeOff`) the ceiling gets `acaShown: 0` on every pass, before
      the holds' gate and `acaProbeOff`, and the three probe flags are read as false (`ceilAcaProbe = !acaBrake && CEIL_OUT.acaProbe`,
      likewise A and B), so neither the probe nor `secKept` fires: the ACA line caps at the line less `MAGI_ITER_TOL` whatever the
      year's MAGI, household and per return, and a marketplace year over the line converts 0, as before S3 (the owner kept main's
      brake on the planless path). Both halves are needed: 0 alone would probe every pass (the bit it sets is never read) and
      `secKept` would drop secant pairs the old run used. The condition is the guard setting, not `ctx.plan === null`: the planning's
      own runs at the user's bracket (stage 0's `choose` and the off anchor) are planless with the guard on, and braking them alone
      would measure a kept candidate on a run that does not apply it. The planner never runs with the guard off, so the brake reaches
      exactly the user's guard-off runs, their historical and Monte Carlo cycles and Optimize's trials of such a state. `acaShown`
      stays 0 all year, so every record and replay carries 0: no carried value, no site, no module-level mutable. Exact against
      `2fc43c7` but for the $1 margin (Task 8b) and the damping fix (Task 8c): with those two switched off in scratch, the 384 x 2
      guard-off grid rows are identical. On the tip (Task 9r) the run-out and first home draw are main's in 768 / 768 guard-off grid
      rows and 541 / 541 `plan_off_anchor` scenarios. So with the guard off "never earlier" holds against main, not against S3
      before the brake: 12 grid rows and 1 historical scenario run out or first draw on the house a year earlier than at `9fb1163`,
      each exactly at main's ages (S3's over-the-line conversion had helped them; the brake gives back main's result, the owner's
      intended outcome, 2026-11-03). `ctx.test.acaBrakeOff` (test-only, `assignAcaBrakeOff` in `test-hooks.js`) turns it off:
      the guard-off run as S3 left it, which is the planning's planless run at the user's bracket (`conversion-fill-draw.test.js`,
      "the brake-off switch is the planning's planless run"); the guard-off cases that test S3's over-the-line behaviour take it. In the browser `window.__test_setAcaBrakeOff(bool)`
      (`src/us/ui/install-test-hooks.js`) sets it: `tests/cliff_plan.js` case 1 compares the guard-on `off` run with the guard-off
      default run with the brake off.
  - *The second jump at the line (S3, PR 3 ruling 4).* With the guard on, the ACA cap jumps between the line (less `MAGI_ITER_TOL`)
    and Infinity as a pass's `preConvMagi` crosses the line, and since Task 8d only once the probe has shown the year over it. After
    S1 the conversion itself jumps only between 0 and the fill's room above the draw, so a year whose passes straddle the line needs
    no new mechanism: the ACA branch's damped step (undamped while the paired passes were charged the same premium, Task 8c), option
    Y's secant (dropped across the line: the paired passes are charged different premiums) with its unit-slope kink jump, and the
    forced pick (never a pass charged under its realized price) settle it. Both regimes reinforce themselves (over the line the
    conversion's tax and the full premium raise the draw; under it the credit lowers it), so a year settles in one regime, the
    seed's. Measured at `9fb1163` (Task 9's re-run; 8e and 8f add none with the guard on): 499 straddle years in the 960-household
    scan grid, 156 forced, 0 unresolved, 89 two-return years; with the guard off the brake caps every pass at the line, so no year
    straddles. *The knife-edge margin* (Task 8b): a year capped at the line converges with its realized MAGI up to
    `MAGI_ITER_TOL` over its estimate, so the cap is the line less `MAGI_ITER_TOL` ($1, household and per return; the over-the-line
    test still reads the line itself, so a year within $1 under it converts $0): 0 knife-edge years in every set.
  - *The release at 63-64 over the line (S3, ruling 3).* In a year shown over the line the ACA cap no longer competes, so a hold
    under the IRMAA line sets the ceiling (`CEIL_OUT.held` true where `2fc43c7` read false) and rule 2 can release it after the
    probe has shown the year over (the not-shown pass is capped at the line, and the release has priority over the probe). Before
    S3 no release fired in an ACA year; follow-up 13 (the ACA forced pick does not skip a `released` pass) is now reachable: Task 9
    counted 43 releases in ACA years in the scan grid, 0 forced picks that re-ran a released pass.
  - *The unresolved year (accepted, PR 3 ruling 29).* `hist R rothConv+aca | crashFirst` at 59 (snapshot) ends unresolved (drift
    $277.10 on pass 8): after a unit-slope kink to conversion 0 its premium moves by dollars a pass, so the passes are never "the
    same premium" and stay damped. The one unresolved year in every set (the grids 0). Follow-up: the step-free secant (no damping
    while the paired passes' MAGI estimates sit in one band of the ACA schedule).
  - *Rule 3, the secant pair.* Each update that sets the pair also stores the holds (`secHold`, `secHoldA`, `secHoldB`, reset with
    `secEst`); the secant and the kink logic use the pair only while the holds are the same (`Object.is`): a release or a down-move
    moves the cap and drops the pair (a first binding does not: the cap is `min(line, hold)` on both sides of it). The pair is not
    used either across a kept-cap pass (`secKept`, S3 Task 8d, above); no `secShown` is needed: a probe pass never reaches the
    update, so the pair across a probe is the pass before it and the repeat.
  - *Rule 4.* The non-draw estimates in a non-ACA secant year take the plain step (weight 1; 90f9e8b's damping from pass 3 is
    gone: it tripled the converting cap years and protected the tier only through one seed path).
  - *Why the holds are carried like an estimate, and not in `scalarSnapshot`.* They are iteration bookkeeping (a rewind each pass
    would erase the line the previous pass found), but an input to the pass (they set the ceiling), so they go everywhere `estTrad`
    goes. The replay argument: a record stores the holds after its final pass's rule 1 (`holdOut = min(holdIn, line)`); a replay
    computes the same line from the same estimates and caps at `min(line, holdOut) = min(line, holdIn)`, the recorded pass's cap. A
    releasing pass always takes the update, so it is never a phase's final pass, nor a record's.
  - *The site table* (every place the estimates are saved, restored or re-seeded; the holds' handling, and `acaShown`'s, S3 Task 8d,
    which goes with the holds at every site: 0 where they are Infinity): the records `passLog` (W1, the pass's input `acaShown`),
    `natRec` (W2), `trialRecs` (W3) and the test-only trace row (W4) carry them; the exact replays restore them from the record they
    repeat: the forced pick (R1, `pick`), the cap pick (R1b, `pick`; S2 Task 4b), apply's split pass that drew nothing (R2, `r`), the rejected order phase with no trials (R3,
    `naturalRec`), the split stage's kept non-last record (R4, `best`), apply's fallback (R5, `naturalRec`) and the trial winner (R6,
    `best`); the phases seeded from a record's realized values take its holds (P2 split partner B, P3 split stage start, P5 trial
    start: `naturalRec`); the sized phase (P1, a fresh start from the year's seeds) resets them to Infinity (choose/apply parity:
    apply's first phase of a sized year has no hold); the `seHeld` switch (S1) and the order phase start (P4) keep them (`// hold:
    kept`: the switch continues the phase from realized values that include the conversion's tax; in apply the order start builds no
    `naturalRec`, so a record's holds would be stale). The under-the-line try adds the record `underSaved` (W5), its
    seed (T1: the holds kept, `// hold: kept`, `acaShown` 0) and its restore (T2, from `underSaved`). The year start (Y0) declares them; the update (U1) releases them; the probe
    sets `acaShown`'s bits (it is not a site: it changes no estimate and continues before the update).
  - *The guard and the replay check.* `tests/estimate_sites.js` (in `npm test`) parses `run-projection.js`: every `estTrad = ...`
    site assigns the three holds and `acaShown` (its `HOLDS`) or says `// hold: kept`, every object literal keyed `estTrad` lists
    them, every replay block sets
    `replayRec` (the forced block `forcedPick`, the cap block `capPick`), and the counts are the table's (15 sites, 5 literals, 7
    replay blocks): a new site
    fails until the table and the guard change together. `ctx.test.replayCheck` (test-only, `window.__test_replayCheck`,
    `tests/replay_check.js`, not in `npm test`) compares, with `Object.is`, the holds and `acaShown` (against `seedShown` for a seed,
    set at every seed site: 0 at P1, the record's at P2, P3 and P5, the current one at S1 and P4) entering every replayed and forced
    pass with
    its record's and every seeded phase's first pass with its seed's, and every replayed pass's conversion and settled MAGI (the
    forced pass and the cap pick: conversion and `realizedPre`) with its record's, counting `testHooks.replayMismatch` and
    `replayChecked*` per kind (Forced, CapPick, R2-R6, SeedP1-P5, SeedS1). The trace row carries the kept pass's `estGain`, `gainRealized`, the holds, and the year's
    `holdReleases` / `holdReleasesConverged`; with S3 Task 8d the kept pass's `acaShown` (its input) and the year's `acaProbes`
    (probe passes, every phase) and `secKeptDrops`. Tests: `conversion-fill-draw.test.js`, `conversion-aca-ceiling.test.js`.
  **Two-return years (US, 3C B1):** `twoReturns = !profile.singlePerson && !filingRow(filing).joint` (an
  unmarried couple, or before a marry-later wedding; never the survivor period or single-person mode).
  `returnMagis(profile, trad, gain)` splits the MAGI into `[magiA, magiB]` (each partner's `other` and
  Social Security, half the investment income and gains, `trad` = discretionary draw + conversion by
  `profile.ownerShareA`; the two sum to the household figure) and allocates its 2-array only in those
  years. The year loop keeps `magiHistoryA/B` (rows keep this ACA per-return MAGI), their Medicare MAGIs
  `irmaaMagiHistoryA/B` (A on `returnStatusA`, B single; what `healthcareCost`'s IRMAA reads) and
  `twoReturnHistory` beside `irmaaMagiHistory` (written per pass like it, overwritten with the realized split
  after convergence; rows carry `magiA`/`magiB` in two-return years only). `healthcareCost` prices the ACA premium per tax household (A's includes the
  children, half the premium each, own poverty line) and IRMAA per person on the single tiers whenever
  the lookback year had two returns (`irmaaLookbackSplit`; the entered first-two-years prior MAGI is
  split evenly), else the household rule. `conversionMagiCeiling` keeps each return under its own ACA
  400% line and IRMAA tier, dividing each return's room by its share of the conversion. The forced pass
  prices other draws through `costAt(trad, gain)` (which re-splits the MAGI). Test: `tests/two_return_magi.js`.
  **The split share estimate (US, Batch 5 step 4d).** A split pass (`yearSplit` 0 or 1, [engine.md](engine.md)) draws one partner's
  traditional accounts first, so the share of the year's traditional income on A's return is not the start-of-year ownership share:
  it is realized by the draw. The pass prices each return's premium and conversion ceiling before it draws (`returnMagis` at the
  pass start), so a split pass starts with `profile.ownerShareA = estShareA` (outside a split pass the start-of-year `ownerShareA0`,
  unchanged) and the withdrawal block sets it back to `ownerShareA0` before the draws. `estShareA` converges like `estTrad`: the
  drift gains `|realizedTrad * shareEnd - estTrad * estShareA|` (A's traditional dollars against the estimate), the update is the
  same damped step, under the same `MAGI_ITER_MAX`. It is seeded 1 for A-first and 0 for B-first; a trial from a kept split is
  seeded with the record's realized share (`shareA`). It goes wherever the other estimates go: the `passLog` entries and the forced
  pass's pick (a forced pass repeats the picked pass exactly), the `seHeld` switch's seeding (to the realized share), every record
  (`estShareA`) and every replay (which takes the record's `estShareA`, so it repeats the same pass). A forced pass may end with the
  realized share off its estimate; its lines are then placed with that mixed share (recorded, not corrected).
  **Third estimate (US, E1c).** The self-employed health insurance deduction (162(l)) depends on the year's premium, which depends
  on the MAGI the deduction lowers, so the iteration carries a THIRD estimate beside `estTrad`/`estGain`: `estSeA`/`estSeB` (seeded from
  `prevSeHealthA/B`, the realized deductions of the previous year, written only after convergence, so there is no `scalarSnapshot` entry).
  `magiBase0` is the MAGI before the deduction and `magiBase = magiBase0 - estSeA - estSeB` is rebuilt every pass; each pass puts
  `profile.seHealthA/B` on the profile, prices the premium with `costAt(trad, gain, sa, sb)` (the deduction pair rides as arguments, and
  `lastCost` remembers the pass's cost), and `returnMagis` subtracts `seHealthA/B` from each return's other income. After `healthcareCost`
  the pass runs `seHealthDeduction` (`seRealA/B`), sets `estUsed` when the deduction moved, and removes the realized deduction from the
  medical expense (no double count). The convergence test, the pass log (realized cost on the realized pair), the damped update, the pick
  restore, the forced pass (realized-pair `costAt`, the deduction re-run on `lastCost`), the recorded MAGI (`realizedMagi = magiBase0 -
  (seRealA + seRealB) + draws`) and the cliff plan's phases (natural, fallback replay, trial records, winner replay, trial seed) all carry
  it. A year whose damped iteration does not converge, with a 162(l) deduction allowed (`seAllowA || seAllowB`; 8b, owner
  decision A, refined by decisions 10 and 12), holds a deduction chosen once, as Rev. Proc. 2014-41 section 5 allows: the consistent
  deduction when one exists (a bisection, below), else the alternative calculation (the deduction at the full premiums, `costAt` at a
  MAGI of 1e12, then at the premium after the credit the step-1 MAGI allows). It sets `estSeA/B` to it and `seHeld = true`, and re-runs
  the phase: while `seHeld`, site 7 takes the held pair as the realized pair (the deduction term of the convergence test is 0) and the
  forced pass does not re-price it, so the premium, the draws and the MAGI follow the held deduction. The two methods are one closure,
  `seSearch(trad, gain)` (built on first use in a pass: a pass that never searches allocates nothing), which prices the draws it is
  handed. **Decision 12 (Task 11):** a hold is the year's working estimate, priced on the draws of the pass that failed to converge, and
  is not re-checked inside the year (decision 11's in-year re-hold flipped across the 400% line and deducted more than the premium
  paid). **The settlement (Batch 5 step 1, spec `docs/superpowers/specs/2026-10-23-b5-162l-settlement-design.md`):** every phase whose
  final pass holds a deduction (`seHeld`, forced afterwards or not; a replay recomputes it) files its return at its final draws, in a
  block after `realizedMagi` and before the phase-end block, gated on `seHeld && !ctx.test.seNoSettle`. (1) The coverage kinds the
  pass paid for are captured with `hcArgs.recon = -1` (`ACA_KIND`, reset first: it is filled only on the ACA branch) from the very
  pricing it was charged (the forced pass's realized `costAt`, else `healthcareCost` on the pass's own `hcArgs`); then `recon = 1`
  prices every probe at the return's price (`acaNetCost`'s reconciliation mode: a credited year keeps a credit below 100% and under
  the Medicaid line, a Medicaid year stays $0, an uncredited year claims the credit in 100-400%) until the block resets it to 0.
  (2) `seSearch(trad, gain, true)` runs at the final draws and also records each part's left end (`seLoA/B`), whether it is
  consistent (`seConsA/B`) and section 5.02's (`se502A/B`). (3) A consistent part takes its deduction; otherwise its candidates are
  5.02's (only when it passes the legal bound: D at most the deduction the return's premium at D's MAGI allows, plus $1) and `lo`
  (always legal), each combination priced as its return (`costAt` plus the tax with its own medical deduction) and the lowest
  tax plus premium taken by `settleChoice` (5.02's first, so an exact tie takes it; decision 5); the combinations and the pick are
  the pure `settleCombos` / `settleDecide`. A step-1 deduction of 0 at the return's price settles to 0. In year 0 without entered
  prior MAGIs (IRMAA's lookback stand-in is the year's own MAGI) the pass-local `seStand0` makes every `costAt` of the settlement
  (the search's probes, the bound check, the candidates) write its own MAGI to the year-0 histories first, so a deduction is
  judged at the IRMAA its own MAGI sets (otherwise it could exceed the return's premium). The search's step 1 (the premiums paid,
  priced at a MAGI above every line) is not a return pricing: it never writes the stand-in and reads the pass's own, as the hold does
  (written, it charged the top tier). (4) The settled pair goes on the profile, `realizedMagi` and the histories (`irmaaMagiHistory[year]`,
  two-return `magiHistoryA/B` / `irmaaMagiHistoryA/B`) are written before the final pricing (year 0's IRMAA stand-in is the return's
  MAGI), `healthcareSettled` is `costAt` at the pair, and the appeal fields follow it. (5) `taxSettled` repeats the year's `totalTax`
  expression exactly (an unmoved deduction gives the same double). (6) `seSettle = (healthcare - healthcareSettled) + (totalTax -
  taxSettled)`; `seRealA/B` become the settled pair. The year keeps its draws, paid premium and paid tax (decision 1); the row gains
  `seDeductionA/B`, `healthcareSettled`, `taxSettled` and `seSettlement`, the trace `seSettle`; the kept phase's `seSettle` becomes
  the loop-level `seCarry` (next year's cash, `engine.md`), and next year's seed is the settled pair. The invariant grid in
  `tests/se_health.js` asserts, per settled year, the legal bound, the return's price, the search at the final draws (0 understated:
  before the settlement 422 of 2,310 grid years were, worst $12,699.56), the best candidate, the identity and the carry; base-pinned
  hashes there pin the unheld households and the held year's paid figures against `d8e3cee`. Nothing is held when the
  step-1 deduction is 0 (the Solo plan took the whole net): the pass falls through to the forced pass as it did before the switch.
  `magiStats.seFixed` / `seAlternative` count the kept phase only, through `seKind` (1 consistent, 2 alternative), like `forced` /
  `unresolved` / `capPicked`. `seHeld` and `seKind` are reset at a trial start and carried in `naturalRec` / the trial records with
  `estSeA/B`, so the plan's replays restore them. A new reader of the year's MAGI inside the loop must use `magiBase`, not
  `magiBase0`. **`seOn` (8a):** `buildTaxProfile` sets `profile.seOn = seA > 0 || seB > 0`, and `taxFor` reads the self-employment
  fields (`seNet*`, `sePlanNet*`, `seHealth*`, ...) only when it is true (exact zeros otherwise, no number changes), so EVERY profile
  that reaches `taxFor` must carry `seOn` (the lambda, Roth solver and optimizer literals carry `seOn: false`; a test profile with
  self-employment keys needs `seOn: true`, or the keys are ignored). **Decision 10 (9a):** before the alternative calculation the
  block searches for the consistent deduction (D equal to the deduction the premium at D's MAGI allows, within $1) by bisection, holding the
  pass's draws: the deduction the premium allows falls as D rises, so `g(D) = allowed(D) - D` is decreasing on `[0, step-1 deduction]` and
  has at most one crossing (one search on the total on one return, one per return on two; a return's slot of `seHealthDeduction` reads only
  its own MAGI). Found: held (`seHeld`), counted in `magiStats.seFixed`; not found (a jump in `g`, or a non-monotone `g` below 100% of the
  poverty line in a non-expansion state, with `medicaidWhenEligible` off, or from 2027 under the $6,960 Medicaid's work rule asks for): section 5.02's alternative calculation for that part, counted in
  `magiStats.seAlternative`. The damped 8-pass iteration alone zigzags across the 400% line just below the band, so without the search the
  year charged a premium up to $11,800 too high (single, $18,000 premium, profits 72,750 to 74,000). **9c (speed):** every E1c term is
  skipped, not added as a zero, for a household without self-employment: `taxFor` tests `seOn` once and builds each self-employment term
  inside `if (seOn)` / `seOn ? ... : ...`; the year loop's `seLive` (`profile.seOn` or a deduction carried in from last year) gates the
  162(l) terms of the pass (`magiBase`, the `estUsed` line, the medical expense, the convergence test, `realizedMagi`); the Solo terms of
  `retirementContributions` are added only when `so !== NO_SOLO`; the stream premium factor and the IRMAA cover bits are computed only when
  `ctx.inputs.incomeSources` is not empty. A new E1c term in a hot path must follow the same rule. Tests: `tests/se_health.js` (Task 9a and 10a blocks),
  `tests/unit/us/tax-caches.test.js`.
  **The IRA deduction add-back (US, PR 2, IRC 219(g)).** A year with traditional IRA dollars (`iraTradA/B`, from
  `retirementContributions`) and someone covered by a workplace plan (`coveredA/B`) sets the year constant `iraOn`; with it each
  partner's range (`iraRange`: the joint covered range, the single one on two returns, the spouse range only on a joint row; null
  when that partner put nothing in a traditional IRA) is fixed for the year. At each pass start, after `magiBase` is final for the
  pass (the 162(l) and last-resort estimates in it), the pass computes the 219(g) MAGI: `magiBase + iraTradA + iraTradB + estTrad +
  estGain` (the household's), or on two returns each partner's own `returnMagis(profile, estTrad, estGain, estInhA, estInhB)` plus
  their own `iraTrad` (the profile's `otherA/B` reset to `otherA0/B0` first). The conversion is left out (deviation 1 of the plan).
  `iraNdA/B = iraTrad - min(iraTrad, iraDeductionLimit(iraLimit, magi, range))` are the nondeductible dollars; the profile's `wageA/B`
  and `otherA/B` become `wageA0/B0` / `otherA0/B0` (`buildTaxProfile`'s slots before any add-back, remapped for a survivor, whose
  add-back goes on slot A) plus them, and `magiBase += iraAdd` (the IRA dollars added back to income: `iraNdA + iraNdB`, plus
  `bdTaxA + bdTaxB` in a backdoor year). **The backdoor (PR 3):** `bdA/B` and `bdTaxA/B` are per pass, set like `iraNdA/B` at
  the pass start from the pass's `iraNd` and the year's start basis (`iraBasis` is restored from `scalarSnapshot` before), so they
  are not snapshotted; the profile's `otherA/B` and `rmdA/B` are rebuilt from the `*0` values each pass (nothing else writes
  `profile.rmdA/B`), so a repeated pass never adds the taxable part twice. `iraAdd` takes it after the 219(g) MAGI is computed,
  which leaves conversions out (deviation 1). Every `iraAdd` reader is right with it included; `iraDeducted` and
  `iraNondeductible` read `iraNdA/B`. With both boxes off (`bdOn` false) the old branch runs unchanged. Every in-pass read of `magiBase0` (`costAt`, the
  settled-return MAGI, `realizedPre`, `realizedMagi`, the settlement's `realizedMagi`) is written `magiBase0 + iraAdd`, and the
  display `totalIncome` appends `iraAdd`. **Nothing new is converged:** `iraAdd` is a pure function of the pass's estimates and the
  year's constants, rebuilt at every pass start, so no record, replay, `passLog` entry or snapshot carries it (`tests/estimate_sites.js`
  counts are unchanged); a pass where some partner has a range sets `estUsed`, so a year with no ACA and no ceiling still iterates
  the draw the deduction depends on (no extra pass when the drift is 0). The row carries `iraDeducted`, `iraNondeductible` and (when
  `iraOn`) `iraMagi`, the final pass's 219(g) MAGI (A's on two returns), in every year with traditional IRA dollars. Test-only
  `ctx.test.iraPhaseoutOff` forces `iraOn` false (the comparison run). Every term is behind `iraOn` (the `magiBase0 + iraAdd` reads
  add an exact 0 without it). Test: `tests/unit/us/ira-deduction-engine.test.js`.
  **The Roth IRA income limit (US, V307, IRC 408A(c)(3)).** A year with Roth IRA dollars (`rothOn`: `rothAskA/B`, the contributions'
  Roth IRA slots) runs the same pass-start block (`iraPass = iraOn || rothOn`) and reads the same MAGI less 15% of Social Security.
  `rothOverA/B`, the part over the limit, is a pure function of the pass's estimates like `iraNdA/B`, so nothing new is converged, recorded or
  replayed. **The step:** with the box off, over-limit money stays in the flow and pays part of the draw, so for a couple a dollar more of
  estimated MAGI lowers the realized one by over $2 and the plain and half-damped steps overshoot (found in review: up to $8,700 of
  contributions off). A `rothOn` year whose fill does not read the draw moves both estimates by the secant weight `1 / (1 - slope)` of the last two passes
  when the slope is under -0.5 (`rothSecEst/Real/Pass`, valid only for the phase's next pass, so no phase start resets them). The $10 rounding
  is a small jump, so the last pass can sit a few steps off (about $60 for a couple; up to about $700 in the range's last $1,000, where the contribution itself would push the income over the top). Unlike the deduction it changes the year's contributions: each pass start rebuilds `rothContrib`, `traditionalContrib` and
  the IRA slots of `acctContrib` from the year's constants (`rothContribFull`, `traditionalContribFull`, `rothAskA/B`, `iraTradA/B`)
  before the flow reads them, so a repeated pass never subtracts twice. A `rothOn` year sets `estUsed`. `iraAdd` gets only
  the backdoor's taxable part from it (Roth dollars were never deducted). A clean backdoor has `iraAdd` 0, so the basis year end
  also tests `bdA + bdB > 0`. Test-only `ctx.test.rothLimitOff` forces `rothOn` false.
  **IRMAA appeal and the lookback's filing status (US, E3).** The household lookback charges on the tiers of the lookback
  return's filing status (`irmaaFilingHistory`, written once per year before `hcArgs`; `irmaaLookbackFiling`: years 0 and 1
  read year 0's status, except an entered prior return from before a married partner's death, which is joint), so a survivor's
  D+1 and D+2 are on the joint tiers. `irmaaAppealTable` (per run; `null` for most runs) records each person's usable events by
  first post-event year E (a main-job retirement, the end of a W-2 or self-employed stream, a married spouse's death; covered:
  the owner, the spouse when married in E; kept for a covered person alive in E and 65 by E+1). In `healthcareCost`, a partner
  on Medicare whose window is open (`irmaaAppealWindow`) and whose normal charge is above 0 is charged the lowest of the normal
  charge, this year's MAGI (the pass's estimate, so it sets `usesMagiEstimate` and converges within `MAGI_ITER_TOL`; `costAt`,
  the forced pass, the 162(l) search and the inherited need adjustment price it unchanged) and, in year E+1, last year's
  realized MAGI; year 0 without entered prior MAGIs is skipped. At Medicare ages the IRMAA Roth-conversion ceiling is finite
  and already sets `estUsed`, so the appeal's own `usesMagiEstimate` matters only where that ceiling is infinite. The year loop keeps `appealYrA/B` (set from `hcOut`, and again
  after the forced pass's `costAt`; never read from `lastCost`) for the row's `irmaaAppealYearA/B` / `irmaaAppealKindA/B`, and
  `inYrA/B` for the cliff plan, whose IRMAA lines sit on this year's edges (growth 1, per return through
  `c.irmaaGrowthA/B`) in a year with an in-year candidate. The plan's `irmaaAt`, lines and `irmaaChecks` use this year's
  filing status (the return SSA will read). Test: `tests/irmaa_appeal.js`.
  Test: `tests/aca_magi_iteration.js`. Test: `tests/unit/us/irmaa-magi.test.js` (Vitest, in `npm test`). See `docs/reference.md`.
