# Bond reserve Step 3 (PR N1): the drawdown trigger — implementation plan

Spec: `docs/superpowers/specs/2026-12-13-bond-reserve-step-3-trigger-design.md`. Written 2026-12-13 for the owner's review with the
spec; **not to be built until the owner has decided A-N and given the go**. The table at the end says what changes under another
decision.

Branch: a new `claude/bond-step3-trigger-*` from `main` at `ab5f2fc9` or later (#166 merged; US V239, Canada V111). One PR. US badge
V240 (the next free number; check `main` before the bump). Canada unchanged.

Standing rules: Opus for the reviews and for Tasks 2, 3 and 6 (engine, engine tests, measurement); Sonnet may do Tasks 1, 4 and 5
from this plan. Synthetic households only. A bug found in `src/` is reported, not fixed in passing. No push, no PR without the owner's
go. Baselines only with the owner's OK, **asked for with the go**: `legacy_state.json` (every US hash: the normalized state gains a
key; `legacy_state` runs early in `npm test`, where a failed group stops the run) and `ui_us.json` (the new field, the MCP schema).
`us.json` must not move (AC1, AC2). With the OK, Task 1's commit carries `node tests/legacy_state.js --update` and Task 4's `npm run
snapshot:update` (then `git diff tests/snapshots/us.json` is empty), so every commit passes `npm test`. Docs, README and the badge go
in the commit of the change they describe; every commit passes `npm run analyze`'s module-map check. Each commit ends with the
implementer's `Co-Authored-By` line.

The line numbers below are `main` at `ab5f2fc9`; find each site by its text.

## Task 1: the input, without the sidebar field

**Files:** `src/us/core/inputs/defaults.js`, `src/shared/core/projection/year-factors.js`, `src/us/ui/inputs/normalize-state.js`,
`src/us/core/cliff-plan/plan-fingerprint.js`, `src/shared/core/projection/simulate.js`, `docs/architecture/test-inventory.md`. The
`FIELDS` entry is **not** here: `field-listeners.js` binds every number field by id, so an entry without its element breaks the page
on load. It goes in Task 4 with the markup.

- `defaults.js`: `bondDrawdownPct: 0,` after `bondBuyYears` (US only).
- `year-factors.js`, after `getBondGlideYears`:
  ```js
  // The bucket strategy's down-market threshold (US, bond reserve Step 3): whole percent 0-50 of the real drawdown from the peak,
  // 0 (off: a year is down when its own stock return is below 0) when blank or not a number.
  export function getBondDrawdownPct(inputs) {
    const v = Number(inputs.bondDrawdownPct);
    return Number.isFinite(v) ? clamp(Math.round(v), 0, 50) : 0;
  }
  ```
- `normalize-state.js`, after the `bondGlideYears` line, the same form (`Math.min(50, Math.max(0, Math.round(Number(...))))`, else
  `defaults.bondDrawdownPct`), with a one-line comment.
- `plan-fingerprint.js`: destructure `bondDrawdownPct` with the bond keys; `fingerprintBody(inputs, history)` (rename the second
  parameter from `keepLateStart`, both callers unchanged in meaning); **after** the `otherAssets` line, before the `ssLateStartEnabled`
  line:
  ```js
  // Step 3: the down-market threshold counts only away from 0, with no reserve gate (it also decides when cash goes first): always in
  // the history fingerprint (the history runs read it), and in the end-value plan's only under a market scenario in the bucket order
  // (the only standard-side run that reads it), so setting it stales no saved plan it cannot change. Appended after otherAssets.
  if (bondDrawdownPct !== 0 && (history || (rest.marketScenario !== undefined && rest.marketScenario.order !== 'standard'))) out.bondDrawdownPct = bondDrawdownPct;
  ```
- `simulate.js` (`monteCarloSeed`): add `bondDrawdownPct` to the names left out and to the comment's list.
- `npm run analyze` (a new export). With the owner's OK: `node tests/legacy_state.js --update` (US hashes only; Canada 0 moves).
- `test-inventory.md`: the new `tests/unit/us/bond-trigger.test.js`.

**Tests** (`tests/unit/us/bond-trigger.test.js`, new; Task 3 adds the engine cases; a counted suite, `makeCounter`):
- `normalizeState`: missing → 0; `'12.4'` → 12; `-3` → 0; `80` → 50; `'x'` → 0; `''` → 0; `null` → 0.
- `getBondDrawdownPct`: `{}` → 0; `{ bondDrawdownPct: 10 }` → 10.
- Fingerprint (on normalized input objects; here deleting the key is fine): at 0 both fingerprints equal the same object without the
  key. At 10 with no scenario `planFingerprintJson` is unchanged and `historyPlanFingerprint` changes, **also with `bondYears: 0` and
  no bridge** (no reserve gate). At 10 with a crash scenario in the bucket order both change; in the standard order only the history
  one does.
- `monteCarloSeed`: the same for 0 and 10.

Run the file alone and with `--sequence.shuffle`, plus `tests/unit/us/plan-fingerprint.test.js`. Commit.

## Task 2: the engine (Opus)

**Files:** `src/us/core/projection/run-projection.js`, `src/shared/core/withdrawals/bucket-order.js`,
`src/us/core/withdrawals/strategies.js`, `docs/architecture/engine.md`. Nothing in Canada's engine.

1. `bucket-order.js` (`withdrawBucket`) and `strategies.js` (`withdrawBucketPenaltyAware`): read the down year from the options when
   given, today's test otherwise (Canada passes no `down`):
   ```js
   const { yearReturn, bondTarget } = opts;
   // Bond reserve Step 3: the US passes `down` (its drawdown trigger, or yearReturn < 0 with the trigger off); absent, the year's own return.
   const down = opts.down === undefined ? yearReturn < 0 : opts.down;
   for (const step of down ? BUCKET_DOWN_YEAR_ORDER : BUCKET_UP_YEAR_ORDER) if (wd.need > 0) step(wd, opts);
   if (!down) refillBondReserve(...as today...);
   ```
   The doc comment above each says what `down` is.
2. `run-projection.js`, import `getBondDrawdownPct` beside `getBondGlideYears`. Before the year loop, beside `glideYears`:
   ```js
   // Bond reserve Step 3: the bucket mode's down-market threshold (0: off, a year is down when its own stock return is below 0) and
   // the real level of the run's stock series, which the year end advances after the passes (never inside them: no snapshot entry).
   const ddX = mode.bucketStrategy ? getBondDrawdownPct(ctx.inputs) / 100 : 0;
   let mktLevel = 1, mktPeak = 1;
   ```
3. At the year top, right after `hysaY` (before the MAGI passes), the per-year const (decision C: last year's close, whatever the
   withdrawal timing; year 0 reads 0):
   ```js
   // Step 3: the year is down when stocks ended last year more than ddX below their real peak since the plan start (no peek at
   // this year's return); with the trigger off, when the year's own return is below 0 (today's test).
   const bucketDown = ddX > 0 ? 1 - mktLevel / mktPeak > ddX : stockReturn < 0;
   ```
   `stockReturn < 0` in the off case is today's expression, so the off case is bit-identical. `bucketDown` is never read in the
   standard mode (`ddX` is 0 there, so it is just today's expression, unread).
4. The three bucket sites read it (find each by its text):
   - the lifelong trim: `(stockReturn >= 0 || glideYears > 0)` → `(!bucketDown || glideYears > 0)` (decision G: the glide's every-year
     trim stays).
   - `surplusBondTarget`: `stockReturn >= 0 && !nowGap` → `!bucketDown && !nowGap`.
   - `wopts` (bucket branch): add `down: bucketDown` right after `yearReturn: stockReturn` (keep that: other readers may use it), so
     the literal still ends `refillTaxable: !retireNowBuy }` (the scan's V5 patch anchors on that text; `tests/refill_taxable.js` checks the literal names `refillTaxable`). The standard branch
     `{ age, yearReturn: stockReturn }` is unchanged (decision F: `withdrawStandard`'s down-year bridge keeps `yearReturn < 0`).
5. At the year end, right before `source.endOfYear();` (after the pass loop):
   ```js
   // Step 3: the real level advances by the return the balances grew at and the year's inflation over the same share (a stub's).
   if (ddX > 0) {
     mktLevel = (mktLevel * (1 + stockReturn)) / (1 + (stub ? stubReturn(yearInflation, share) : yearInflation));
     if (mktLevel > mktPeak) mktPeak = mktLevel;
   }
   ```
   Confirm by reading that no `continue` of the year loop skips this line in a year that runs (a depleted run that ends the loop
   early needs no level). `mktLevel` and `mktPeak` are run-local `let`s, not module state: no `engine-purity.json` entry; run
   `node tests/engine_purity.js` and `node tests/estimate_sites.js` (no estimate site added).
6. Grep `stockReturn < 0`, `stockReturn >= 0` and `yearReturn` in `src/us/core` and `src/shared/core`: every bucket-mode reader of the
   year's sign now reads `bucketDown`; list any other in the commit message (the standard order's bridge, the inherited accounts'
   `INH_CTX.stockReturn` and the growth reads are returns, not the test, and stay).
7. `engine.md`: a bullet "The down-market trigger (bond reserve Step 3, US; `bondDrawdownPct`, 0-50, default 0 = off)" after the
   glide's bullet: the level and peak (run-local, advanced after the passes), the read point (last year's close at every timing; the
   first fall from a peak is drawn stocks first), `bucketDown` and its three
   sites, `opts.down` in the two bucket orders (absent: Canada, today's test), the glide's trim unchanged, cash and the bridge's spending
   follow it, the bridge's surplus top-up and the build ramp do not (decision M),
   the standard mode never reads it, a scenario in the bucket order does (so its plan can move), the off case's expression. The
   "Known limits" bullet: the crude down-year test is now an opt-in remedy.

**Check:** `npm run build`, `node tests/golden.js`, `node tests/snapshot.js` (`us.json` must not move), `npm run test:unit:us` and
`npm run test:unit:canada` (no suite may fail: AC1). **AC2's scan** (a throwaway script, not committed, in the scratchpad): every
`us.json` US scenario (`tests/snapshot_scenarios.js`) run in the standard mode with `bondDrawdownPct` 10 and 20 equals its run at 0,
`toStrictEqual` on the rows; and each historical-grid scenario at 0 equals the snapshot (it is). Record the count in the commit
message. Commit.

## Task 3: the engine tests (Opus; `tests/unit/us/bond-trigger.test.js`)

Through `world()`; exact comparisons; hand-computed figures where possible (CLAUDE.md rule 6). The household: single, 60, retires at
62, $1.5M mostly traditional, `bondYears: 2`, `bondStart: 'build'`, life to 90, `stateTax: 'tx'`, `acaEnabled: false`, no plan start
month, `rothConvEnabled: false`, `cliffGuardEnabled: false`, `cash` equal to `cashReserve` (so the cash step is known), no lumps. A
history run on a **hand-made row path** (a `rowFn` returning synthetic rows `[year, stock%, infl%, bond%, yield%]`), so every
drawdown is hand-computed: for example stocks +10, -30, +20, +15, +10 with inflation 0, bonds 0. The trace: `accountTrace(undefined,
undefined, rowFn)` from `tests/unit/helpers/engine.js` (bucket mode: `bondTaxable`, `bondTraditional`, `bondRoth`, `cash`), and
`simulateHistoricalRaw(rowFn)` for rows.

1. **Off is today.** `setState` normalizes, so a state never lacks the key: the check is behavioural. X 0 on the hand path follows
   the year's own sign (year 3, +15%, draws stocks first and refills; a -5% year draws cash and bonds), and X 0 set explicitly
   `toStrictEqual` the untouched default household's rows on the hand path and on one real history start year (1929). The bit-identity
   against the code before the change is AC1's (golden, `us.json`, the scan).
2. **The level and the read point** (through the behaviour below, the drawdowns hand-computed): on the path above (years 0-4: +10,
   -30, +20, +15, +10) the drawdown read in year 2 is 0.30 (the close of year 1: 1 - 1.1 × 0.7 / 1.1), in year 3 it is 1 - 0.924 / 1.1
   = 0.16, in year 4 1 - 1.0626 / 1.1 = 0.034; year 0 and year 1 read 0. In floating point these are 0.30000000000000004,
   0.16000000000000003 and 0.03400000000000014, so each threshold tested stays at least a whole point from a hand value: year 2 down
   at X 25, not at X 35; year 3 down at X 15, not at X 17; year 4 down at X 3, not at X 4. The same at `'end'`, `'mid'` and `'start'` timing (the
   read point does not depend on it). With inflation: +5% stocks and +10% inflation in year 0 makes year 1 read `1 - 1.05 / 1.1`
   (the plan start is the peak). Year 0 with a -30% return is not down at X 10 (stocks first): **the lag's price**, and the same for
   the first fall after any later peak (a path +10, +10, -30: the -30 year reads 0 and draws stocks first; the year after it is down).
   A **stub first year** (a plan start month, so year 0 is a part year): the level after year 0 is
   `(1 + stubReturn(stock, share)) / (1 + stubReturn(infl, share))`, hand-computed with the stub's share, read in year 1.
3. **An up year inside a drawdown spends the reserve.** X 10: in year 3 (+15%, reading 16% below the peak) the year's
   draw comes from cash and bonds first (the trace's bond buckets fall by the draw, the stock accounts by none of it) and nothing is
   refilled; the same year with X 0 draws stocks first and refills (bonds up).
4. **A down year within X draws stocks.** A path with a -5% year after a peak year: X 10, the draw comes from stocks and the reserve
   is refilled; X 0, from cash and bonds. And the first year after a fall of more than X (year 2 above, itself +20%) is down.
5. **The trim.** Glide 0: a triggered year leaves a reserve above its target untrimmed (a held reserve of 3 years against 2), the next
   untriggered year trims it. Glide 5: the triggered year trims to the glided target (G3 kept).
6. **The surplus** (a working year with a surplus, bucket mode, `bridgeBondYears: 0` so the bridge's top-up does not mix in): while
   triggered, nothing is routed into the reserve (`cfToBonds` 0); at X 0 in an up year it is. Then the same with `bridgeBondYears: 3`
   and a bridge below its target: a triggered year still routes the surplus into the bridge (decision M, ungated).
7. **Cash with no reserve.** `bondYears: 0`, no bridge, cash above the reserve: X 10 changes the year cash is spent (a triggered up
   year spends cash first; an untriggered down year spends stocks first).
8. **The standard mode never reads it.** The standard run with X 0, 10 and 50 `toStrictEqual`; and a household with `returnRate`
   below `inflation` (real level falling every year), the same.
9. **A market scenario in the bucket order** (`marketScenario` a crash of 30% at retirement, recovering over 4 years, set with
   `setState`): run through `simulateRaw` (it goes through `runSourceFor`, so the scenario applies; `accountTrace` takes a history row
   function, not a scenario), reading the rows' bond balances. With X 10 the years from the year after the crash until the level is
   back within 10% are down years (bonds fall, no refill); the crash year itself draws stocks first (the lag); the scenario in the
   standard order with X 10 `toStrictEqual` X 0.
10. **Monte Carlo** (`monteCarloSummaryWith`, 20 paths, a fixed seed): X 10 and X 0 run the same paths (the seed leaves the key out)
    and their success rates are reported, not asserted.
11. **A stored history plan goes stale** (spec AC2's exception): a state with an applied history plan made at X 0; at X 10
    `historyPlanFingerprint` differs from `madeFor`, and the standard rows `toStrictEqual` those of the same state with no stored
    plan (the automatic plan); `planFingerprintJson` is unchanged (no scenario).

Run alone, shuffled, and `npm run test:unit:us`. Commit.

## Task 4: the sidebar field, the copy, the UI test, README and badge

**Files:** `src/us/ui/inputs/fields.js`, `src/us/index.html`, `src/us/ui/plans/print-report.js`, `src/us/ui/charts/chart-view.js`,
the US wiring that inserts the scenario card's clause, `test_bond_reserve.js` (or a new root `test_bond_trigger.js`), `README.md`.

- `fields.js`: `{ key: 'bondDrawdownPct', type: 'number', min: 0, max: 50 },` right after `bondGlideYears` (MCP takes every number
  field; `min`/`max` make it refuse an out-of-range value).
- `index.html`: the field right after `bondGlideYears`, before `bridgeBondYears` (the spec's copy; `id="bondDrawdownPct"
  type="number" min="0" max="50" step="1"`; the `<small>` under ~70 characters; the tip a `button.info-tip` inside `<span
  class="info-nw">` with the label's last word, `preventDefault()` already handled by the shared handler).
- The conditional copy (the spec's list), each shown only while `getBondDrawdownPct(state) > 0`, read through the getter (a typed
  value stays raw in the state until the next load): the `bondYears` tip, the bridge tip, the mix-mode note (~249), the historical
  method note (~402), `chart-view.js` (~80, ~115), the print report's row, and the scenario card's order sentence through a US-only
  clause inserted by the US wiring (as `insertBondBuyMethodClause()`), so `marketScenarioCard.html` and Canada's DOM do not change.
  Static tips that cannot be conditional gain a neutral clause ("a down year, or with the setting below a down market, ...").
- README: the bond reserve feature lines (~68-74) gain the trigger (one sentence: history and Monte Carlo only, off by default). US
  badge V239 → V240.
- With the owner's OK: `npm run snapshot:update` (`ui_us.json` only; `git diff tests/snapshots/us.json` empty).
- The UI test: the field exists and reads 0; fill 10 + `change`, `__test_flushRender()`, then `__test_flushVerdictHist()`;
  `window.fireProjectionRows` (the standard rows) is unchanged against 0 (CLAUDE.md checklist 4: the toggle must change what it should
  and only that), and the history view's figure the page shows (the historical success or the plan verdict's history sentence) is read
  at 0 and at 10 on a household where they differ (pick one from Task 3's or the 48's: a 4.5% renter single retiring now differs at
  `2g0`); Undo restores 0. Mobile at 390×844: `scrollWidth > clientWidth` stays false. The printed report shows the row at 10 and not
  at 0.

Run `npm run build`, the UI script, `node tests/field_registry.js`. Commit.

## Task 5: the measuring script (`tests/history_draw_scan.mjs`, still a bench)

- `--trigger <list>` (default `0`): every plain key gains a suffix `t<X>` for X > 0 (`0g0t10`, `2g5t10`, ...), beside the plain keys
  (X 0 is the plain key itself); forwarded to the workers (the pool's spawn args), as `--glide` is.
- With `--std-mc` the trigger keys carry the standard end value (must equal the plain key's: AC2's check in the scan) and Monte Carlo.
- `--timing <end|mid|start>` (decision K): every household's `withdrawalTiming` set by the scan (the balances as calibrated), forwarded
  to the workers.
- `--set early-brokerage --variant V1` takes `--trigger` too (AC6).
- The summary: per trigger key the sums (all 48, retires now, retires later, 4.5-5% renters, the medians) and the better / worse counts
  against the same key at X 0 and against `0g0`, listing the worse households.
- The header comment and `test-inventory.md`: the new option.

Check: `--jobs 2 --glide 0,5 --trigger 10 --plain-only --only "4.5% renter retires now"` reproduces the scratch's figures for those two
households (the spec's per-household table, or `.superpowers/sdd/.../scratch/` if the spec's tables do not list them). Commit.

## Task 6: the full test run and the measurement (Opus)

1. `npm test` (builds first): everything passes, the two baselines having been updated in Tasks 1 and 4 with the owner's OK.
2. `npm run test:ui` (all root scripts).
3. The scan (files to `.superpowers/sdd/2026-12-13-bond-reserve-step-3/scan/`, not tracked):
   - base (`main` with Step 4, in a scratch worktree with the head's script copied in): `--jobs 4 --glide 0,5 --plain-only --std-mc
     --json base.json`;
   - head: `--jobs 4 --glide 0,5 --trigger 0,5,10,20 --std-mc --json head.json` (plain only), then a search run at X 10
     (`--trigger 10`, searches on: what the search picks when the trigger is set; the trigger itself is not searched), then
     `--compare base.json head.json`;
   - the base and head plain runs again with `--timing mid` (`base-mid.json`, `head-mid.json`; decision K), and their `--compare`;
   - AC6: `--set early-brokerage --variant V1 --glide 5 --bridge 0,3,5 --trigger 0,X` on head.
   - AC8 (reported): the spec's stress grid on the build, X 0 against 10 and 20: copy the scratch script (`_scratch_stress_grid.mjs`,
     in the session notes folder `step3-scratch/`) into `tests/` uncommitted, drop its `TRIG_PATCHES` and set `bondDrawdownPct` in the
     inputs instead; its sums and counts must equal the spec's table. Then the bucket-order `us.json` scenarios at X 0 and 10.
4. The acceptance criteria (spec): AC1 (the compare: no plain difference at X 0 at any key; golden, `us.json`, the suites), AC2
   (Task 2's scan; the scan's std end values equal across X), AC3 (the build's figures equal the spec's scratch rows at the chosen X,
   read point and trim rule, per household), AC4 if AC3 misses, AC5 (the medians, MC), AC6 reported, AC7 (Task 3). If AC3 and AC4
   both fail: **stop and report** to the owner with the figures.
5. `docs/reference.md`, a section "Bond reserve Step 3 (PR N1): the drawdown trigger": the commits measured, the plain table at X 0,
   5, 10, 20 for each key, the better / worse counts, the timing check, MC, AC6, the search winners at the chosen X against Step 4's
   table, the cost. `docs/roadmap.md`: Step 3 marked built, with a pointer; `cliff-plan.md` only if the scenario plan's note needs it
   (a scenario plan reads the trigger).
6. Commit.

## Task 7: the final review (Opus) and the report

An Opus review of the whole diff against the spec (the off case's bit identity, the level's place outside the passes, the three sites,
`opts.down` and Canada, the standard mode untouched, the copy, the docs). Address it, re-run what it touches, commit. Then stop and
report to the owner: the commits, the AC figures, the two baseline updates and anything left open. No push, no PR without the
owner's go.

## If the owner decides otherwise

| Decision | Change |
|---|---|
| A nominal drawdown | Task 2 step 5: the level divides by nothing (nominal); Task 3 case 2's inflation example inverts; re-measure (AC3 no longer applies: no scratch row). |
| A "either" (a down year or a drawdown) | `bucketDown = ddX > 0 ? (1 - mktLevel / mktPeak > ddX \|\| stockReturn < 0) : stockReturn < 0`; Task 3 case 4 inverts and the lag's first-fall case becomes down; AC3 uses the spec's "last close or the year's return below 0" rows. |
| B a non-zero default | A separate PR after this one, by 0b's process: pin every test household and every `snapshot_scenarios.js` base at `bondDrawdownPct: 0`; `us.json`'s historical grid moves otherwise; the owner's OK for `ui_us.json`. |
| C the year's own close, or by the timing | `bucketDown` reads the level after this year's return (`mktLevel × (1 + stockReturn) / (1 + inflY)`, the peak including it), or that ratio to the power `1 - timingF`; the inflation over the share is computed at the year top; Task 3 case 2 changes; AC3 uses the matching scratch rows (the year's close at `'end'`; the mid-year level at `'mid'`). |
| D the peak from the history before the start year | History only: `historicalYearSource` would supply a starting peak from the dataset (Monte Carlo and scenarios keep 1); a new source field and an engine read; re-plan before building. |
| E refill only at a new peak | Task 2: a second per-year const `bucketRefill = ddX > 0 ? mktLevel >= mktPeak : !bucketDown` gates the trim, the surplus and the refill (`wopts.bondTarget` 0 when it is false); Task 3 cases 3-6 change; re-measure at last year's close (the scratch measured it at the year's close). |
| F the standard order reads it too | Task 2: the standard branch of `wopts` passes `yearReturn: bucketDown ? -1 : stockReturn` (only the bridge pre-step reads it), computed in the standard mode too; AC2 is restated (the standard projection moves with a bridge); `us.json` moves; re-plan. |
| G pause the glide's trim while down | Task 2 step 4: the trim's condition becomes `ddX > 0 ? !bucketDown : (stockReturn >= 0 \|\| glideYears > 0)` (the off case bit-identical); Task 3 case 5's glide half inverts; AC3 uses the scratch's "paused" row. |
| H cash keeps today's test | The down order splits: cash first only in a down year by the old test. A new order pair in both bucket orders (shared and US), Canada unaffected; re-plan before building. |
| I search the trigger now | A Task 4b: `SEARCH_VALUES.bondDrawdownPct = [0, 10]` plus the inputs' own, as its own coordinate after the (size, glide) pair, behind `HISTORY_BOND_SEARCH` (still off); `history-search.test.js` cases with `bonds: true`; the card's wording (`plan-optimizer.js` ~231) and the `from` record; the cost measured. |
| An X other than 10 for AC3 | AC3 uses the spec's row for that X at last year's close (5, 15 or 20; both timings measured). |
| M gate the bridge's surplus top-up by the trigger | Task 2: `routeSurplus`'s `bridgeTarget` read 0 while `bucketDown` (bucket mode only); Task 3 case 6's bridge half inverts; AC6 re-measured, no scratch row. |
| N the trigger only with a glide | Task 2: `ddX = mode.bucketStrategy && glideYears > 0 ? getBondDrawdownPct(ctx.inputs) / 100 : 0` (cash then follows today's rule without a glide: decision H changes for `0g0` and every lifelong reserve); the field shows only with a glide; the fingerprint gates on `bondGlideYears > 0`; AC3's `0g0`, `2g0`, `5g0` rows become X 0's. |
| J other values in the field | The `max`, the getter's clamp, the FIELDS entry and Task 1's tests. |
