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
move (AC1). With the OK, Task 1's commit carries `node tests/legacy_state.js --update` and `npm run snapshot:update` (the two new
`defaults` keys change `ui_us.json`'s `executeStateHash`, `tests/snapshot_ui.js` ~235, which hashes the state after the MCP execute:
only that hash moves in Task 1), and Task 4's `npm run snapshot:update` again (the fields, the MCP schema); each time
`git diff tests/snapshots/us.json` is empty, so every commit passes `npm test`. Docs, README and the badge go in the commit of the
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
- `normalize-state.js`: `bondCapPct` as the `bondDrawdownPct` line (clamp 0-50, else the default), and an explicit guard for the
  enum: `s.bondSizing = s.bondSizing === 'net' ? 'net' : 'gross';` (with a comment). The `FIELDS` choice entry is Task 4's: with
  `mcp: true` it enters the `update_fire_assumptions` schema, which `field_registry.js` checks and `ui_us.json` snapshots, so it goes
  in the commit that updates that snapshot. Task 4 keeps the explicit line or removes it if the `FIELDS` guard covers it.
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
`src/shared/core/income/pension-income.js` (the non-allocating sibling), `src/us/core/projection/run-projection.js`,
`tests/snapshot.js` (the new result field left out by name), `docs/architecture/engine.md`, `docs/architecture/cliff-plan.md`. Nothing in
Canada's engine. (No `engine-purity.json` entry: no module state.)

1. **`reserve-size.js`** (US, `core/withdrawals/`; line 1 its purpose; engine rules: context first, no store import; nothing on the
   hot path allocates: positional arguments, no option literals, no result objects):
   - `export function guaranteedIncomeAt(ctx, y, ageA, ageB, factor, singlePerson, deathYear, deceasedIsA)`: the household's Social
     Security plus pensions in year `y` at price level `factor`, with the partners' ages in that year passed in (the year loop's `age +
     k` / `ageB + k`, so fractional ages match the engine's own `age++` exactly). Social Security through the sanctioned functions
     called directly, as `socialSecurityIncome` does: `y >= deathYear` → `survivorBenefitYearly(ctx, deceasedIsA, deathYear, ageA, ageB,
     factor, paid)`, else `paidBenefitYearly(ctx, 'A', ageA, factor, paid) + (singlePerson ? 0 : paidBenefitYearly(ctx, 'B', ageB,
     factor, paid))`, with `paid = ssPaidShare(ctx, y)` (calling these is not a formula copy; `ss-claim-basis.test.js`,
     `ss-survivor.test.js` and `ss-spousal.test.js` must still pass). Pensions through a non-allocating sibling added beside
     `pensionIncome` in `src/shared/core/income/pension-income.js` (`pensionTotal(ctx, age, ageB, singlePerson, factor, isSurvivorPeriod,
     deceasedIsA)`, the same expression, returning the sum; `pensionIncome` itself unchanged). The sum is `ss + pension` in that order.
     Check against `socialSecurityIncome(...).ss + pensionIncome(...).pension` in Task 3 (`toBe`).
   - `export function fillReserveWindow(ctx, G, F, year, bondYears, age, ageB, factor, singlePerson, deathYear, deceasedIsA)`, returning
     `true` when any `G[k]` is above 0 (so the engine branches once, below), writing `G[k] =
     guaranteedIncomeAt(ctx, year + k, age + k, ageB + k, ...)` for `k = 0 .. ceil(bondYears) - 1`, where `G` is a **per-run**
     `Float64Array(16)` that `runProjection` allocates once, only under net sizing (at most 16 entries: N ≤ 15 with a fraction), and
     passes explicitly. No module state, so no `engine-purity.json` entry.
   - **The survivor's spending (spec decision 11, recommended "apply"):** `fillReserveWindow` also writes `F[k]`, the spending factor of
     window year `year + k`: `pct(inputs.survivorSpendingPct)` when that year is at or after `deathYear` and this year is not yet in the
     survivor period (where `S` already carries the cut), else 1. `F` is a second per-run `Float64Array(16)` beside `G`; a window with a
     death counts as "not all zero" (return `true`) so the net path runs. `netReserveTarget` reads `max(0, spend * F[k] - G[k])`, and the
     build's `reserveExpense` closure multiplies `projectedExpense(y)` by the same factor for `y >= deathYear`. If the owner rules
     "accept", drop `F` (the reopen table).
   - `export function netReserveTarget(G, F, spend, bondYears)`, called only when `fillReserveWindow` returned `true` (a window with no
     benefit takes today's gross expression at the call site, so AC2 holds by construction): `Σ_{k<⌊N⌋} max(0, spend - G[k]) + (N - ⌊N⌋)
     × max(0, spend - G[⌊N⌋])`, summed in `k` order. Under `'gross'` the engine never calls it (today's expressions verbatim). The build's tranches likewise:
     `planBondLadder`'s ladder already sums tranches, so with no benefit the sum is today's to the bit.
2. **`bond-ladder.js`** (`planBondLadder`): an optional `reserveExpense = projectedExpense` parameter read by the ladder's tranches only
   (the bridge's tranches keep `projectedExpense`). Canada passes none: its call is unchanged and bit-identical.
3. **`run-projection.js`**, before the year loop, beside `glideYears`:
   ```js
   // Bond reserve Step 5: the reserve's sizing (net: spending less the Social Security and pensions of each of the reserve's years) and
   // its cap (a share of the investable portfolio at the year's start, maintained target only; 0 off).
   const sizeNet = bondYears > 0 && bondSizingNet(ctx.inputs),
     capF = bondYears > 0 ? getBondCapPct(ctx.inputs) / 100 : 0;
   ```
   `planBondLadder` gets, under `sizeNet`, `reserveExpense: (y) => Math.max(0, projectedExpense(y) - guaranteedIncomeAt(ctx, y,
   inputs.ageA + y, inputs.ageB + y, Math.pow(1 + source.inflation, y), singlePerson, deathYear, deceasedIsA))` (the projected price
   level, as `projectedExpense`'s own, which also reads `ageA + year`; a closure built once per run, not on the hot path). The death
   fields are resolved before the ladder today (`bridgeOverAt` reads them just above it). Gross: the call is unchanged. Under
   `sizeNet`, also `const reserveG = sizeNet ? new Float64Array(16) : null, reserveF = sizeNet ? new Float64Array(16) : null;` here (once per run). A single person's `inputs.ageB` / the
   loop's `ageB` is `null`, so `ageB + k` passes a number the single branch never reads (say so in a comment). B's age in the loop is
   `inputs.ageB + year`, not incremented; the window passes `ageB + k` as the engine's own expression would give in year `year + k`.
4. At the year top, before the passes (after `factor`, `deathYear` and `singlePerson` are known for the year), under `sizeNet` only:
   `const windowG = sizeNet && fillReserveWindow(ctx, reserveG, reserveF, year, bondYears, age, ageB, factor, singlePerson, deathYear, deceasedIsA);`
   (a year-top `const`, read by every pass; not pass-dependent, so no snapshot). The investable at the start of the year
   for the cap is read at the target sites (below), not here.
5. The two targets (find by their text):
   ```js
   const bondBase = mode.bucketStrategy ? (windowG ? netReserveTarget(reserveG, reserveF, expensesFull - lumpExpense, bondYears) : (expensesFull - lumpExpense) * bondYears) : 0;
   let bondTarget = mode.bucketStrategy ? (glideYears > 0 ? bondBase * glideF : bondBase) : null;
   ```
   Keep the gross expression's evaluation order: today's `(expensesFull - lumpExpense) * bondYears * glideF` is `(a × N) × g`, which the
   split form preserves. The standard target likewise with `reserveSpend`. Then the cap, from the first maintained year:
   ```js
   if (capF > 0 && year > ladder.rotationEndYear) {
     const capNow = capF * (bal.taxable + bal.bondTaxable + bal.traditional + bal.bondTraditional + bal.roth + bal.bondRoth + bal.cash + (inh === null ? 0 : bal.inheritedTrad + bal.inheritedRoth));
     // the bridge's bonds are in the portfolio (bondTaxable), not in the reserve the capped target is compared with (the refill and
     // the trim count bondTaxable - bridgeHeld), so the bridge is never trimmed by the cap
     if (bondTarget !== null && bondTarget > capNow) bondTarget = capNow;
     if (stdBondTarget !== null && stdBondTarget > capNow) stdBondTarget = capNow;
   }
   ```
   (`let` instead of `const`: a per-pass local, not a year-loop `let` the snapshot must rewind, because it is recomputed every pass.)
   With both settings off the code takes today's expressions, so the off case is bit-identical by construction.
5b. **The capped size for the readout** (a new result field, `reserveCappedAt`: the first retired year's capped target when the cap
   binds in it, else `null`). It is known only inside the year body, so it is a year-loop `let` written at the cap block in the first
   maintained year, and it goes in `scalarSnapshot` / its restore (as `bridgeFilled` does) or is written once after the year's
   convergence; the implementer picks one and says which. `tests/snapshot.js` leaves it out by name beside `reserveYearToday` (a
   display-only report: `us.json` must not move, AC1). Task 3 tests it.
6. Every reader of the two targets already takes them (the trims, `surplusBondTarget`, both `refillBondReserve` calls, `wopts.bondTarget`).
   Grep `bondYears` in the year body: any other reserve-size read (the readout's `reserveYearToday` reads `ladder.ladderTarget`, which is
   now net under `'net'`: intended) is listed in the commit message.
7. `node tests/engine_purity.js`, `node tests/estimate_sites.js` (no estimate site), `npm run analyze` (the new module).
8. `cliff-plan.md`: one line that the plan's standard run reads the two settings (so a plan made with them set differs, the
   fingerprints cover it). `engine.md`: a bullet "Net sizing and the cap (bond reserve Step 5, US; `bondSizing`, `bondCapPct`)" after the trigger's: `G(y)`, the
   window, the build's tranches, the floor at 0, the cap's portfolio and its sites, the build uncapped, the bridge untouched, the
   per-run window array, the bucket mode's down-year trim (none without a glide, so the cap binds there only through the refill and
   the surplus); the "Known limits" bullet's "the target is gross expenses times the years" gains "(opt-in remedy: Step 5)".

**Check:** `npm run build`, `node tests/golden.js`, `node tests/snapshot.js` (`us.json` must not move), `npm run test:unit:us` and
`npm run test:unit:canada` (no suite may fail: AC1). AC2 by a throwaway scan of the draw singles. Commit.

## Task 3: the engine tests (Opus; `tests/unit/us/bond-net-sizing.test.js`)

Through `world()`; exact comparisons; hand-computed figures (CLAUDE.md rule 6). The households are chosen so every target is a sum of
round numbers: inflation 0 where the case allows (`medicalInflation` equal to it), **healthcare 0** (`healthcare: 0`,
`medicareYearly: 0`, `acaEnabled: false`, IRMAA off: so `expensesFull` is the spending alone; check one row's `expenses` equals the
spending before relying on it), no LTC, renters with a flat rent or rent 0, no loans, no lumps.

**One account where exact.** The trim splits the excess pro rata across accounts, so where a case can use a household whose
investable is all in one account (traditional only, no brokerage, no Roth, no cash beyond the engine's own), the trimmed bonds are
compared with `toBe`; the written-out tolerance below is only for a case that needs several accounts. The partners are the same age in
every couple case.

**How a target is observed.** No row carries `bondTarget` / `stdBondTarget`. Observe it through the trim, as
`tests/unit/us/bond-glide.test.js` does: a held reserve above the target (`bondStart: 'held'`), a surplus household (income above
spending, so no draw mixes in: the surplus comes from a not-earned income-list stream, which `G` does not count), `bondReturn: 0` and stock and bond returns that keep the arithmetic exact; the reserve's bonds after
the year's trim equal the target. The trim splits the excess pro rata across the accounts, so the sum of the per-account bonds is
compared with a written-out tolerance of 1e-6 (`Math.abs(a - b) <= 1e-6`, as `bond-glide.test.js`), not `toBe`. Where a case can read
a target with no trim (the floor at 0: nothing bought), it is exact.

1. **Off is today:** `'gross'` / 0 set explicitly `toStrictEqual` the untouched default household's rows (standard and one history
   start year).
2. **A single person with no benefits is a fixed point (AC2):** `'net'` rows `toStrictEqual` `'gross'` rows, standard and history.
3. **The window** (a couple, inflation 0, spending $80,000, A's Social Security $24,000 a year from 67 and B's $15,000 from 67, both
   `'atClaim'` with B's own benefit above half of A's so no spousal excess enters; retiring at 64, `bondYears: 5`, held): the target at
   64 is 3 × 80,000 + 2 × 41,000 = 322,000; at 66, 80,000 + 4 × 41,000 = 244,000; from 67, 5 × 41,000 = 205,000. A fractional
   `bondYears: 2.5` at 66: 80,000 + 41,000 + 0.5 × 41,000 = 141,500. The `guaranteedIncomeAt` check: equal (`toBe`) to
   `socialSecurityIncome(...).ss + pensionIncome(...).pension` at each window year.
4. **Pensions and the cut** (case 3's couple, plus A's pension $12,000 a year from 65 and `ssBenefitCutPct: 20` from the year A is
   68): at 64 the target is 80,000 + 2 × 68,000 + 29,000 + (80,000 - 12,000 - 0.8 × 39,000 =) 36,800 = 281,800 (64: no benefit; 65-66: the
   pension; 67: both benefits and the pension; 68: the cut); check the cut's start
   year against `ssPaidShare` and restate the figure if the cut starts in another year of the window.
5. **The survivor** (case 3's couple, no pension, A dies at 69, `survivorSpendingPct` as decision 11 rules): at 67 the target is
   2 × 41,000 + 3 × (S' - 24,000), where `S'` is 80,000 if the window keeps today's spending (decision 11 "accept") or 80,000 × the
   survivor percentage if the window applies the survivor cut to its years from the death (decision 11 "apply"). Hand-compute the
   chosen one; the survivor's benefit is A's 24,000 (the higher at `'atClaim'`).
6. **The floor:** benefits above spending in every reserve year: the target 0, nothing bought at the build, the readout's
   `ladderTarget` 0.
7. **The build:** the ladder target equals the hand sum of the net tranches (projected at the plan's inflation, 2% in this case,
   hand-computed with `Math.pow` written out as the literal factors); the bridge target is unchanged against `'gross'`.
8. **The cap** (year 0 of a held plan retiring now, the only year whose opening portfolio is hand-known): a portfolio of $1,000,000, `bondCapPct: 20`, a gross 5-year target of $400,000:
   the target is 200,000; the trim moves the excess to stocks in the same account (traditional bonds down, traditional stocks up, no
   tax, no brokerage sale); at a target below the cap nothing changes; before the first maintained year (the ramp) the ramp's buys are
   uncapped; the bridge's bonds are counted in the portfolio and not trimmed.
9. **The glide and the trigger compose:** glide 5 × the net target in year 2 of the glide (case 3's couple at 66, `bondGlideYears:
   5`: 244,000 × the glide factor the glide's own test writes out for year 2); with `bondDrawdownPct: 10` a triggered year
   keeps the lifelong reserve above its (capped) target untrimmed, as Step 3 does.
10. **A stub year:** a plan start month: the window reads the whole year's spending (`expensesFull`), so the target equals case 3's
    at the same age; the cap reads the portfolio at the start of the stub year (not pro-rated).
12. **The readout field:** `reserveCappedAt` is the capped target in case 8, `null` with the cap off and when it does not bind.
11. **The standard projection moves** under `'net'` for a couple with benefits (the end value differs), and the cliff plan made with
    it set fingerprints differently.

Run alone, shuffled, and `npm run test:unit:us`. Commit.

## Task 4: the sidebar fields, the copy, the UI test, README and badge

**Files:** `src/us/ui/inputs/fields.js`, `src/us/index.html`, the sizing buttons' module, `src/us/main.js`,
`src/us/ui/inputs/sync-controls.js`, `src/us/ui/results/render.js` (the readout), `src/us/ui/plans/print-report.js`,
`docs/architecture/inputs-and-ui.md` (the two fields),
`test_bond_reserve.js` (or a new root `test_bond_net.js`), `README.md`.

- `fields.js`: `{ key: 'bondCapPct', type: 'number', min: 0, max: 50 }` after `bondYears`' entry, and the `bondSizing` choice
  (`{ key: 'bondSizing', type: 'choice', manual: true, values: ['gross', 'net'], fallback: 'gross', mcp: true }`).
- The sizing control is a two-button group like Bond reserve start (`bondStart`), wired the same way: a click handler (in
  `src/us/ui/inputs/bond-buy-buttons.js` beside the buy buttons, or a new `bond-sizing-buttons.js` with its line-1 purpose) that calls
  `applyEdit(choiceEditLabel(...))`, `syncControls`, `render` and `saveInputs` as those do; its `wire…()` call in `src/us/main.js` where
  the others are wired; the active / `aria-checked` block in `src/us/ui/inputs/sync-controls.js`; `npm run analyze` for a new module.
  Both fields stay visible at `bondYears` 0, as the glide's and the trigger's do (no UI module hides them).
- `index.html`: the two fields right after `bondYears`, before `bondGlideYears` (the spec's copy; `<small>` under ~70 characters; tips
  as `button.info-tip` inside `<span class="info-nw">`). The `bondYears` tip's added clause.
- `render.js`: the readout's unit under net, the zero-target sentence (owned bonds counted as stocks when the net target is 0,
  instead of "about 0.0 years of your reserve" at the sliders' readout, ~160), and the capped size when the first retired year's
  capped target is below the fill (reads Task 2's `reserveCappedAt`). The owned sliders' cap (`reserveYearToday`) guards a net ladder
  of 0 as `render.js` ~160 already guards its division.
- The print report's two rows (only when set).
- README: the bond reserve lines gain one sentence. US badge V240 → V241.
- With the owner's OK: `npm run snapshot:update` (`ui_us.json` only, its second move; `git diff tests/snapshots/us.json` empty).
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

Check: `--set income --jobs 2 --glide 0 --sizing gross,net --cap 0,25 --trigger 10 --plain-only --only "4.5% net renter retires now"`
(the helper keeps the scratch's names, "<rate> net <housing> ...")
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
   (`cliff-plan.md`'s line that the plan's standard run reads the two settings goes in Task 2's commit, with `engine.md`.)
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
| 11 accept the survivor asymmetry instead | Drop `F` and the build closure's factor; `netReserveTarget(G, spend, bondYears)`; a death alone no longer makes the window "not all zero"; Task 3 case 5 takes `S' = 80,000`. |
| 5b trim to the cap in a down year too | The bucket mode's lifelong trim runs when `!bucketDown || glideYears > 0 || (capF > 0 && bondTarget < the reserve)`; Task 3 adds the case; re-measure (no scratch row). |
| 5 cap the build too | The ladder target capped at the day-one placement against the opening portfolio (measured: no material change) and the ramp's yearly goal at the ramp year's portfolio (unmeasured); re-measure. |
| 6 net the bridge too | `planBondLadder`'s bridge tranches and the surplus's `bridgeTarget` read the net draw; `bridgeNeed` likewise; re-measure AC7. |
