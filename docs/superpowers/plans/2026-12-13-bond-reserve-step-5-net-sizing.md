# Bond reserve Step 5 (PR B): net sizing and the cap — implementation plan

Spec: `docs/superpowers/specs/2026-12-13-bond-reserve-step-5-net-sizing-design.md`. Written 2026-12-13 with the spec. It assumes the
recommendations of decisions 1-10; **not to be built until the owner gives the go**. The table at the end says what changes under
another decision.

Branch: a new `claude/bond-step5-net-*` from `main` at `1a7c4267` or later (#167 merged; US V240, Canada V111). One PR. US badge V241
(the next free number; check `main` before the bump). Canada unchanged.

Standing rules: Opus for the reviews and for Tasks 2, 3 and 6 (engine, engine tests, measurement); Sonnet may do Tasks 1, 4 and 5 from
this plan. Synthetic households only. A bug found in `src/` is reported, not fixed in passing. No push, no PR without the owner's go.
Baselines only with the owner's OK, **asked for with the go**: `legacy_state.json` (every US hash: two new keys; `legacy_state` runs
early in `npm test`, where a failed group stops the run) and `ui_us.json` (two fields, the MCP schema). `us.json` and golden must not
move (AC1). With the OK, Task 1's commit carries `node tests/legacy_state.js --update` and Task 4's `npm run snapshot:update` (then
`git diff tests/snapshots/us.json` is empty), so every commit passes `npm test`. Docs, README and the badge go in the commit of the
change they describe; every commit passes `npm run analyze`'s module-map check. Each commit ends with the implementer's
`Co-Authored-By` line.

The line numbers below are `main` at `1a7c4267`; find each site by its text.

## Task 1: the inputs, without the sidebar fields

**Files:** `src/us/core/inputs/defaults.js`, `src/shared/core/projection/year-factors.js`, `src/us/ui/inputs/normalize-state.js`,
`src/us/core/cliff-plan/plan-fingerprint.js`, `src/shared/core/projection/simulate.js`, `docs/architecture/test-inventory.md`. The
`FIELDS` entries are **not** here (`field-listeners.js` binds every field by id; an entry without its element breaks the page on load):
Task 4.

- `defaults.js`: `bondSizing: 'gross',` and `bondCapPct: 0,` after `bondDrawdownPct` (US only).
- `year-factors.js`, after `getBondDrawdownPct`:
  ```js
  // The retirement reserve's cap (US, bond reserve Step 5): whole percent 0-50 of the investable portfolio at the start of the year,
  // 0 (off) when blank or not a number.
  export function getBondCapPct(inputs) {
    const v = Number(inputs.bondCapPct);
    return Number.isFinite(v) ? clamp(Math.round(v), 0, 50) : 0;
  }
  // The reserve's sizing (US, Step 5): 'net' (spending less Social Security and pensions) or 'gross' (anything else, Canada's inputs).
  export const bondSizingNet = (inputs) => inputs.bondSizing === 'net';
  ```
- `normalize-state.js`: `bondCapPct` as the `bondDrawdownPct` line (clamp 0-50, else the default). `bondSizing` is a `FIELDS` choice
  (as `bondStart`: `{ key: 'bondSizing', type: 'choice', manual: true, values: ['gross', 'net'], fallback: 'gross', mcp: true }`), whose
  `values` / `fallback` guard it in `normalizeState`. A `manual` choice is wired by its own module, not bound by id, so its entry goes
  here if `field-listeners.js` confirms that (otherwise in Task 4 with an explicit guard line here meanwhile).
- `plan-fingerprint.js`: destructure both with the bond keys; after the `bondDrawdownPct` line:
  ```js
  // Step 5: the reserve's sizing and cap count only away from their defaults and only with a retirement reserve, in both fingerprints
  // (every run mode reads them). Appended after bondDrawdownPct, so no saved plan goes stale.
  if (bondSizing === 'net' && rest.bondYears > 0) out.bondSizing = bondSizing;
  if (bondCapPct !== 0 && rest.bondYears > 0) out.bondCapPct = bondCapPct;
  ```
- `simulate.js` (`monteCarloSeed`): both left out by name, and in the comment's list.
- `npm run analyze` (new exports). With the owner's OK: `node tests/legacy_state.js --update` (US hashes only; Canada 0 moves).
- `test-inventory.md`: the new `tests/unit/us/bond-net-sizing.test.js`.

**Tests** (`tests/unit/us/bond-net-sizing.test.js`, new; Task 3 adds the engine cases; counted, `makeCounter`):
- `normalizeState`: `bondSizing` missing / `'x'` / `null` → `'gross'`, `'net'` → `'net'`; `bondCapPct` missing → 0, `'22.6'` → 23,
  `-3` → 0, `80` → 50, `'x'` → 0, `''` → 0.
- `getBondCapPct`: `{}` → 0, `{ bondCapPct: 25 }` → 25; `bondSizingNet({})` false.
- Fingerprints: at the defaults both equal the object without the keys; `'net'` and 25 each change both, with `bondYears: 2`; with
  `bondYears: 0` neither changes.
- `monteCarloSeed`: the same at the defaults and at net / 25.

Run alone and shuffled, plus `tests/unit/us/plan-fingerprint.test.js`. Commit.

## Task 2: the engine (Opus)

**Files:** `src/us/core/withdrawals/reserve-size.js` (new), `src/shared/core/withdrawals/bond-ladder.js`,
`src/us/core/projection/run-projection.js`, `tests/engine-purity.json`, `docs/architecture/engine.md`. Nothing in Canada's engine.

1. **`reserve-size.js`** (US, `core/withdrawals/`; line 1 its purpose; engine rules: context first, no store import):
   - `export function guaranteedIncomeAt(ctx, y, { factor, singlePerson, deathYear, deceasedIsA })`: the household's Social Security
     (`socialSecurityIncome(ctx, { year: y, age: ctx.inputs.ageA + y, ageB: ctx.inputs.ageB + y, singlePerson, factor, isSurvivorPeriod:
     y >= deathYear, deceasedIsA, deathYear }).ss`) plus pensions (`pensionIncome(ctx, { ... }).pension`) in year `y` at price level
     `factor`. Both helpers return a fresh object today: read the sum and keep nothing. If the allocation shows in Task 6's cost
     check, add non-allocating siblings in their own modules (no formula copy; the scans in `ss-claim-basis.test.js`,
     `ss-survivor.test.js`, `ss-spousal.test.js` must still pass).
   - `export const RESERVE_G = new Float64Array(16)` (module scratch: the benefits of the window's years, at most 16 for N ≤ 15 with a
     fraction), and `export function fillReserveWindow(ctx, year, bondYears, opts)` writing `RESERVE_G[k] = guaranteedIncomeAt(ctx, year +
     k, opts)` for `k = 0 .. ceil(bondYears) - 1`. Registered in `tests/engine-purity.json` as a scratch (`SOURCES_*`'s kind).
   - `export function netReserveTarget(spend, bondYears)`: when every `RESERVE_G[k]` of the window is 0, `spend * bondYears` (today's
     expression: so a window with no benefit is the gross target to the bit, AC2); otherwise `Σ_{k<⌊N⌋} max(0, spend - RESERVE_G[k]) +
     (N - ⌊N⌋) × max(0, spend - RESERVE_G[⌊N⌋])`. Under `'gross'` the engine never calls it (today's expressions verbatim). The build's
     tranches likewise: `planBondLadder`'s ladder already sums tranches, so with `reserveExpense` equal to `projectedExpense` (no
     benefit) the sum is today's to the bit.
2. **`bond-ladder.js`** (`planBondLadder`): an optional `reserveExpense = projectedExpense` parameter read by the ladder's tranches only
   (the bridge's tranches keep `projectedExpense`). Canada passes none: its call is unchanged and bit-identical.
3. **`run-projection.js`**, before the year loop, beside `glideYears`:
   ```js
   // Bond reserve Step 5: the reserve's sizing (net: spending less the Social Security and pensions of each of the reserve's years) and
   // its cap (a share of the investable portfolio at the year's start, maintained target only; 0 off).
   const sizeNet = bondYears > 0 && bondSizingNet(ctx.inputs),
     capF = bondYears > 0 ? getBondCapPct(ctx.inputs) / 100 : 0;
   ```
   `planBondLadder` gets, under `sizeNet`, `reserveExpense: (y) => Math.max(0, projectedExpense(y) - guaranteedIncomeAt(ctx, y, { factor:
   Math.pow(1 + source.inflation, y), singlePerson, deathYear, deceasedIsA }))` (the projected price level, as `projectedExpense`'s
   own; the death fields as the run resolved them before the ladder: check they are set by then, else move the ladder's call after
   them without changing its inputs). Gross: the call is unchanged.
4. At the year top, before the passes (after `factor`, `deathYear` and `singlePerson` are known for the year), under `sizeNet` only:
   `fillReserveWindow(ctx, year, bondYears, { factor, singlePerson, deathYear, deceasedIsA })`. The investable at the start of the year
   for the cap is read at the target sites (below), not here.
5. The two targets (find by their text):
   ```js
   const bondBase = mode.bucketStrategy ? (sizeNet ? netReserveTarget(expensesFull - lumpExpense, bondYears) : (expensesFull - lumpExpense) * bondYears) : 0;
   let bondTarget = mode.bucketStrategy ? (glideYears > 0 ? bondBase * glideF : bondBase) : null;
   ```
   Keep the gross expression's evaluation order: today's `(expensesFull - lumpExpense) * bondYears * glideF` is `(a × N) × g`, which the
   split form preserves. The standard target likewise with `reserveSpend`. Then the cap, from the first maintained year:
   ```js
   if (capF > 0 && year > ladder.rotationEndYear) {
     const capNow = capF * (bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash + (inh === null ? 0 : bal.inheritedTrad + bal.inheritedRoth));
     if (bondTarget !== null && bondTarget > capNow) bondTarget = capNow;
     if (stdBondTarget !== null && stdBondTarget > capNow) stdBondTarget = capNow;
   }
   ```
   (`let` instead of `const`: a per-pass local, not a year-loop `let` the snapshot must rewind, because it is recomputed every pass.)
   With both settings off the code takes today's expressions, so the off case is bit-identical by construction.
6. Every reader of the two targets already takes them (the trims, `surplusBondTarget`, both `refillBondReserve` calls, `wopts.bondTarget`).
   Grep `bondYears` in the year body: any other reserve-size read (the readout's `reserveYearToday` reads `ladder.ladderTarget`, which is
   now net under `'net'`: intended) is listed in the commit message.
7. `node tests/engine_purity.js`, `node tests/estimate_sites.js` (no estimate site), `npm run analyze` (the new module).
8. `engine.md`: a bullet "Net sizing and the cap (bond reserve Step 5, US; `bondSizing`, `bondCapPct`)" after the trigger's: `G(y)`, the
   window, the build's tranches, the floor at 0, the cap's portfolio and its sites, the build uncapped, the bridge untouched, the
   scratch `RESERVE_G`; the "Known limits" bullet's "the target is gross expenses times the years" gains "(opt-in remedy: Step 5)".

**Check:** `npm run build`, `node tests/golden.js`, `node tests/snapshot.js` (`us.json` must not move), `npm run test:unit:us` and
`npm run test:unit:canada` (no suite may fail: AC1). AC2 by a throwaway scan of the draw singles. Commit.

## Task 3: the engine tests (Opus; `tests/unit/us/bond-net-sizing.test.js`)

Through `world()`; exact comparisons; hand-computed figures (CLAUDE.md rule 6): the household's inputs chosen so each target is a sum
of round numbers (inflation 0 where the case allows, `medicalInflation` equal to it, no LTC, renters with a flat rent, no loans).

1. **Off is today:** `'gross'` / 0 set explicitly `toStrictEqual` the untouched default household's rows (standard and one history
   start year).
2. **A single person with no benefits is a fixed point (AC2):** `'net'` rows `toStrictEqual` `'gross'` rows, standard and history.
3. **The window** (a couple, inflation 0, spending $80,000, A's Social Security $24,000 from 67, B's $12,000 from 67, retiring at 64,
   `bondYears: 5`, bucket mode via a history row function or the standard mode's `stdBondTarget` read through the trace): the target
   at 64 is 3 × 80,000 + 2 × 44,000 = 328,000; at 66, 80,000 + 4 × 44,000 = 256,000; from 67, 5 × 44,000 = 220,000 (read through the
   trim: a held reserve above the target falls to it). A fractional `bondYears: 2.5` at 66: 80,000 + 44,000 + 0.5 × 44,000.
4. **Pensions and the cut:** a pension from 65 nets from its year; `ssBenefitCutPct` from a year inside the window raises that
   year's net draw by the cut.
5. **The survivor:** a modeled death of A inside the window: from the death year on the window reads the survivor's benefit (the
   higher of the two at `'atClaim'`) and B's pension alone; before it, both.
6. **The floor:** benefits above spending in every reserve year: the target 0, nothing bought at the build, the readout's
   `ladderTarget` 0.
7. **The build:** the ladder target equals the hand sum of the net tranches (projected at the plan's inflation, 2% in this case,
   hand-computed with `Math.pow` written out as the literal factors); the bridge target is unchanged against `'gross'`.
8. **The cap:** a portfolio of $1,000,000 at the start of a maintained year, `bondCapPct: 20`, a gross 5-year target of $400,000:
   the target is 200,000; the trim moves the excess to stocks in the same account (traditional bonds down, traditional stocks up, no
   tax, no brokerage sale); at a target below the cap nothing changes; before the first maintained year (the ramp) the ramp's buys are
   uncapped; the bridge's bonds are counted in the portfolio and not trimmed.
9. **The glide and the trigger compose:** glide 5 × the net target in year 2 of the glide; with `bondDrawdownPct: 10` a triggered year
   keeps the lifelong reserve above its (capped) target untrimmed, as Step 3 does.
10. **A stub year:** a plan start month: the window and the cap read the whole year's figures (`expensesFull`).
11. **The standard projection moves** under `'net'` for a couple with benefits (the end value differs), and the cliff plan made with
    it set fingerprints differently.

Run alone, shuffled, and `npm run test:unit:us`. Commit.

## Task 4: the sidebar fields, the copy, the UI test, README and badge

**Files:** `src/us/ui/inputs/fields.js`, `src/us/index.html`, `src/us/ui/results/render.js` (the readout), `src/us/ui/plans/print-report.js`,
`test_bond_reserve.js` (or a new root `test_bond_net.js`), `README.md`.

- `fields.js`: `{ key: 'bondCapPct', type: 'number', min: 0, max: 50 }` after `bondYears`' entry (and `bondSizing`'s choice entry if
  Task 1 could not add it). The sizing control is a two-button group like Bond reserve start (`bondStart`), wired the same way.
- `index.html`: the two fields right after `bondYears`, before `bondGlideYears` (the spec's copy; `<small>` under ~70 characters; tips
  as `button.info-tip` inside `<span class="info-nw">`). The `bondYears` tip's added clause.
- `render.js`: the readout's unit under net and the zero-target sentence.
- The print report's two rows (only when set).
- README: the bond reserve lines gain one sentence. US badge V240 → V241.
- With the owner's OK: `npm run snapshot:update` (`ui_us.json` only; `git diff tests/snapshots/us.json` empty).
- The UI test: both fields exist at their defaults; set `'net'` + `change` on an income-set couple: `__test_flushRender()`, the standard
  rows (`window.fireProjectionRows`) differ from gross and the readout says "net"; set 25 on a household where the cap binds in the
  standard run: the rows differ; Undo restores each. Mobile 390×844: no horizontal scroll.

Run `npm run build`, the UI script, `node tests/field_registry.js`. Commit.

## Task 5: the income households and the scan

- `tests/unit/helpers/income-households.mjs` (new): the spec's income set (the template, the names, the calibrated balances from the
  scratch's `income_cal.json` as literals, `netRate` and `grossRate` in `g`), beside `draw-households.mjs`, reusing its `balancesAt` /
  `patchWith`. A Vitest check in `tests/unit/us/draw-households.test.js` (or a sibling): each household's realized net rate within 0.05
  points of its label, gross rate recorded.
- `tests/history_draw_scan.mjs`: `--set income`; `--sizing gross,net` and `--cap 0,25` (keys `<key>-net`, `<key>-c<X>`, composed with
  `t<X>`); with `--std-mc` the standard end value and Monte Carlo per key; `--calibrate` for the income set (net rate). Forwarded to
  the workers. The summary compares each key with its gross, uncapped twin. Header comment and `test-inventory.md`.

Check: `--set income --jobs 2 --glide 0 --sizing gross,net --cap 0,25 --trigger 10 --plain-only --only "4.5% renter retires now"`
reproduces the scratch's per-household figures (session notes `step5-scratch/`). Commit.

## Task 6: the full test run and the measurement (Opus)

1. `npm test` (builds first): everything passes, the two baselines updated in Tasks 1 and 4 with the owner's OK.
2. `npm run test:ui`.
3. The scan (files to `.superpowers/sdd/2026-12-13-bond-reserve-step-5/scan/`, not tracked): base (`main`, Step 3, in a scratch worktree
   with the head's script and the income helper copied in) and head, both sets, `'end'` and `'mid'`, `--glide 0,5 --trigger 0,10
   --plain-only --std-mc` (head also `--sizing gross,net --cap 0,25`); `--compare` for AC1; AC7 on the early set; the search at the
   chosen settings with `--search-trigger 10` (reported: what the search picks when net sizing and the cap are set; neither is searched).
4. The acceptance criteria (spec AC1-AC7). If AC3 and AC4 both fail: **stop and report** with the figures.
5. The cost: the plain runs' wall time with net on against off; per-year allocations if `guaranteedIncomeAt` allocates (the
   `tests/bench_runs_interleaved.js` run on the default household, `'gross'`, must not move: the off path adds one boolean test).
6. `docs/reference.md`, a section "Bond reserve Step 5 (PR B): net sizing and the cap"; `docs/roadmap.md`: Step 5 built, with a pointer;
   `cliff-plan.md` a line that the plan's standard run reads the two settings.
7. Commit.

## Task 7: the final review (Opus) and the report

An Opus review of the whole diff against the spec (the off case's bit identity, the window's benefits and the survivor, the cap's
portfolio and sites, the build uncapped, the bridge untouched, Canada untouched, the copy, the docs). Address it, re-run what it
touches, commit. Then stop and report to the owner. No push, no PR without the owner's go.

## If a decision is reopened

| Decision | Change |
|---|---|
| 1 count income streams too | `guaranteedIncomeAt` adds the not-earned streams of the year (`streamAmountsForYear`'s scratch, read right after the call); a per-stream "guaranteed" flag is the better form (a list field, its normalizer, its copy); re-measure. |
| 2 this year's net × N | `netReserveTarget` reads `RESERVE_G[0]` only (`max(0, spend - G(t)) × N`); the build's tranches likewise from the first retired year; Task 3 case 3's figures change; AC3 uses the scratch's "this year's × N" columns. |
| 3 another cap level, or a cap relative to something else | The level: the default, the clamp and AC3's column. A cap in years of the net draw or relative to the gross reserve: re-plan. |
| 4 net sizing as the behaviour for everyone (no setting) | No `bondSizing` input; the engine always nets; every plan with a reserve and benefits moves (golden, `us.json`, the suites' picked households need `'gross'`-equivalent pins that no longer exist): a separate, larger PR with 0b's process and the owner's OK for every baseline. |
| 5 cap the build too | The ladder target capped at the day-one placement against the opening portfolio (measured: no material change) and the ramp's yearly goal at the ramp year's portfolio (unmeasured); re-measure. |
| 6 net the bridge too | `planBondLadder`'s bridge tranches and the surplus's `bridgeTarget` read the net draw; `bridgeNeed` likewise; re-measure AC7. |
