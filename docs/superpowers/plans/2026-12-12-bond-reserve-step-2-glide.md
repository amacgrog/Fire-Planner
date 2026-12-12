# Bond reserve Step 2 (PR C): the glide to stocks — implementation plan

Spec: `docs/superpowers/specs/2026-12-12-bond-reserve-step-2-glide-design.md`. **Build nothing until the owner has decided G1-G8
and given the go.** This plan assumes the spec's recommendations; a different decision changes the task named beside it in the
table at the end.

Branch: `claude/bond-step2-glide-cbe5b6`, from `main` at `995b6cc6` (#164 merged; US V237, Canada V111). One PR. US badge V238
(the next free number; check `main` before the bump). Canada unchanged (badge stays V111).

Standing rules: Opus for the reviews and for Tasks 3 and 9 (engine wiring, measurement); Sonnet may do the mechanical Tasks 2, 5,
6, 7 and 8 from this plan. Synthetic households only. A bug found in `src/` is reported, not fixed in passing. Never push or open
the PR without the owner's go. `npm run snapshot:update` / `legacy_state.js --update` only with the owner's OK. Commits end with
`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (the implementer's own model line).

## Task 1: the brokerage-first trim (shared `bond-ladder.js`)

**File:** `src/shared/core/withdrawals/bond-ladder.js`.

`trimBondReserve(bal, target, taxableFirst = false)`. With `taxableFirst` false the body is today's, unchanged (the pro-rata
code stays byte for byte, so Canada and every glide-off run are untouched). With it true:

```js
    if (taxableFirst) {
      let excess = total - target;
      const fromTaxable = Math.min(excess, retTaxable);
      if (fromTaxable > 0) {
        const basisMoved = bal.bondTaxableBasis * (fromTaxable / bal.bondTaxable);
        bal.bondTaxable -= fromTaxable;
        bal.bondTaxableBasis -= basisMoved;
        bal.taxable += fromTaxable;
        bal.taxableBasis += basisMoved;
        excess -= fromTaxable;
      }
      const inAccounts = bal.bondTraditional + bal.bondRoth;
      if (excess > 0 && inAccounts > 0) {
        const f = Math.min(1, excess / inAccounts),
          fromTrad = bal.bondTraditional * f,
          fromRoth = bal.bondRoth * f;
        bal.bondTraditional -= fromTrad;
        bal.traditional += fromTrad;
        bal.bondRoth -= fromRoth;
        bal.roth += fromRoth;
      }
      return;
    }
```

placed after the existing `if (!(total > target)) return;`. The basis share is of all of `bondTaxable` (the bridge's dollars carry
the same average basis, as `endBridge` and today's trim assume). Update the function's comment: the glide's order, why brokerage
first (one line, pointing to the spec), no tax event in either branch.

**Tests** (`tests/unit/shared/maintained-reserve.test.js`, part 1, beside the existing trim cases; new check count if it counts):
with `BAL()` (bondTaxable 200 / basis 100, bondTraditional 500, bondRoth 300; no bridge), hand-computed:
- target 900 (excess 100, inside brokerage): bondTaxable 100, basis 50; taxable 1100, basis 650; the rest unchanged.
- target 600 (excess 400): bondTaxable 0, basis 0; taxable 1200, basis 700; then 200 of 800 pro rata (f 0.25): bondTraditional
  375, traditional 3125, bondRoth 225, roth 475.
- with `bridgeBonds: 80` (retirement part of `bondTaxable` 120) and target 700: 120 from brokerage (basis 60), bondTaxable 80,
  basis 40, `bridgeBonds` 80 untouched; taxable 1120, basis 660; 100 of 800 pro rata (f 0.125): bondTraditional 437.5,
  traditional 3062.5, bondRoth 262.5, roth 437.5.
- target at or above the reserve: unchanged; target 0: everything moves (same result as the pro-rata branch at 0).
- `taxableFirst` omitted: the existing expectations, unchanged (they are the regression check).

Run: `npx vitest run tests/unit/shared/maintained-reserve.test.js`. Commit.

## Task 2: the input

**Files:** `src/us/core/inputs/defaults.js`, `src/shared/core/projection/year-factors.js`, `src/us/ui/inputs/fields.js`,
`src/us/ui/inputs/normalize-state.js`, `src/us/core/cliff-plan/plan-fingerprint.js`, `src/shared/core/projection/simulate.js`.

- `defaults.js`: `bondGlideYears: 0,` after `bridgeBondYears` (US only; Canada's defaults do not get it).
- `year-factors.js`, after `getBridgeYears`:
  ```js
  // The retirement reserve's glide to stocks (US, bond reserve Step 2): whole years 0-15, 0 (off) when blank or not a number.
  export function getBondGlideYears(inputs) {
    const v = Number(inputs.bondGlideYears);
    return Number.isFinite(v) ? clamp(Math.round(v), 0, 15) : 0;
  }
  ```
  (`Number(undefined)` is NaN, so a Canada input or a hand-built one reads 0.)
- `fields.js`: `{ key: 'bondGlideYears', type: 'number', mcp: true, min: 0, max: 15 },` after `bridgeBondYears`. Check what `min`/
  `max` do for a `type: 'number'` entry (they are on `bondTradPct`); if they clamp, keep them, else the normalize line does it.
- `normalize-state.js`, after the `bondTradPct` line, the same form:
  `s.bondGlideYears = s.bondGlideYears !== '' && s.bondGlideYears !== null && Number.isFinite(Number(s.bondGlideYears)) ? Math.min(15, Math.max(0, Math.round(Number(s.bondGlideYears)))) : defaults.bondGlideYears;`
  with a one-line comment.
- `plan-fingerprint.js`: destructure `bondGlideYears` with the bond keys, and after the `bridgeBondYears` line:
  `// Step 2: the glide counts only away from its default (0), appended after bridgeBondYears.`
  `if (bondGlideYears !== 0) out.bondGlideYears = bondGlideYears;`
- `simulate.js` (`monteCarloSeed`): add `bondGlideYears` to the names left out, and to the comment's list ("bondTradPct (PR 2),
  bridgeBondYears (PR 3) and bondGlideYears (Step 2)").

**Tests:** a new `tests/unit/us/bond-glide.test.js` (Task 4 fills it; start it here):
- `normalizeState`: missing → 0; `'7.6'` → 8; `-3` → 0; `40` → 15; `'x'` → 0; `''` → 0; `null` → 0.
- `getBondGlideYears`: `{}` → 0; `{ bondGlideYears: 5 }` → 5.
- Fingerprint: a state at 0 hashes as the same state with the key deleted (the stored plans stay fresh); 5 hashes differently.
- `monteCarloSeed`: the same for 0 and 5.

Run the new file and `tests/unit/shared/bond-default.test.js`. Commit.

## Task 3: the engine (Opus)

**File:** `src/us/core/projection/run-projection.js` (US only).

1. Import `getBondGlideYears` beside `getBondYears`/`getBridgeYears`.
2. After `const ladder = planBondLadder(...)` (line ~378):
   ```js
   // Bond reserve Step 2: the retirement reserve's glide to stocks. From the first maintained year (G0, the year after the build,
   // or year 0 for a held plan retiring now) its target falls evenly to 0 over glideYears years; 0 is off (a lifelong reserve).
   const glideYears = bondYears > 0 ? getBondGlideYears(ctx.inputs) : 0,
     glideStart = ladder.rotationEndYear + 1;
   ```
3. In the year body, right before `const bondTarget = ...` (line ~1647):
   ```js
   // The glide's share of the reserve this year (1 before G0; 0 from G0 + glideYears on). A const per year: no snapshot entry.
   const glideF = glideYears > 0 && year > glideStart ? Math.max(0, 1 - (year - glideStart) / glideYears) : 1;
   ```
   and the two targets take it only when gliding (the off case is today's expression, not `* 1`):
   ```js
   const bondTarget = mode.bucketStrategy ? (glideYears > 0 ? (expensesFull - lumpExpense) * bondYears * glideF : (expensesFull - lumpExpense) * bondYears) : null;
   ...
   const stdBondTarget = !mode.bucketStrategy && bondYears > 0 && year > ladder.rotationEndYear ? (glideYears > 0 ? reserveSpend * bondYears * glideF : reserveSpend * bondYears) : null;
   ```
   Check the indentation of the `bondTarget` line (it is two spaces short today; leave it as it is: no reformatting in a change commit).
4. The trims (line ~1734):
   ```js
   if (stdBondTarget !== null) trimBondReserve(bal, stdBondTarget, glideYears > 0);
   // ... existing comment ...
   // Step 2: while gliding the bucket mode trims in a down year too (the glide is a schedule, spec G3).
   else if (mode.bucketStrategy && (stockReturn >= 0 || glideYears > 0) && bondYears > 0 && year > ladder.rotationEndYear) trimBondReserve(bal, bondTarget, glideYears > 0);
   ```
   With `glideYears` 0 the call is `trimBondReserve(bal, target, false)`: today's branch.
5. Nothing else: `surplusBondTarget`, both `refillBondReserve` calls, the surplus-year reallocation and the bucket `wopts.bondTarget`
   already read the two targets. Confirm by grep that no other site multiplies `bondYears` into a target inside the year loop
   (line 1718's `bondSplitHeld` and the ladder are before G0).
6. `tests/engine-purity.json`: no new module-level mutable (the two consts are inside `runProjection`). Run `node tests/engine_purity.js`.
7. Year-0 stub (Months PR 1): `glideStart` is a year index; a stub year 0 changes nothing here (the targets already use
   `expensesFull`).

**Check, before the tests:** `npm run build`, `node tests/golden.js`, `node tests/snapshot.js` (us.json must not move),
`npm run test:unit:us` (no suite may fail: AC1). Commit.

## Task 4: the engine tests (`tests/unit/us/bond-glide.test.js`)

Through `world()`; `withdrawalTiming: 'end'`, `stateTax: 'tx'`, no lumps, no home purchase, `cliffGuardEnabled: false` unless a
case needs the plan. A household (single, 60, retires at 62, $1.5M mostly traditional, `bondYears: 2`, `bondStart: 'build'`,
life to 90) is the base; cases patch it. Compare engine runs to each other or to hand-computed figures (CLAUDE.md rule 6); a
written-out tolerance where doubles are compared to a formula.

1. **Off is today.** Rows at `bondGlideYears: 0` `toStrictEqual` rows of the same inputs with the key deleted (after
   `normalizeState`, delete it from the inputs object passed to the engine), both modes (`simulate`-level standard run and one
   historical start year).
2. **The schedule (standard mode).** Glide 5, retire in year R = 2 (so G0 = 2). For y in R..R+4:
   `|rows[y].bonds - rows[y].expenses * 2 * (1 - (y - R) / 5)| <= 1e-6 * rows[y].expenses` (the trim brings the reserve to the
   target, the standard draw spends stocks first, the refill has nothing to do). From R+5 to the end: `rows[y].bonds === 0`.
   And glide 0: `rows[R+5].bonds > 0` (the lifelong reserve).
3. **Nothing buys it back.** A household with a surplus year after G0 + N (a pension or a lump income larger than spending, set
   after the glide ends): that year's `bonds` is 0 and the surplus lands in taxable.
4. **`G0` by start.** `'held'`, retiring now: year 0 full (the placement), year 1 at 4/5 of the target. `'build'`, retiring now,
   `bondYears` 2: years 0-1 build, year 2 full, year 3 at 4/5. Retire in 3 years, either start: year 3 full, year 4 at 4/5.
5. **Brokerage first in the engine.** A `'held'` household with a small traditional balance, so the placement reaches the
   brokerage account (`bondTaxable > 0` after placement): through the US `trace` records (`bondTaxable`, `bondTraditional`), in the
   first glide year the brokerage bonds fall and `bondTraditional` does not, while the brokerage bonds exceed the step.
   And the year's `tax` equals the glide-0 run's in that year minus nothing from a sale (no gain: compare `taxableGainGross` /
   the row's capital gains field to the glide-0 run's).
6. **The bridge is untouched.** Retires at 55, `bridgeBondYears: 3`, glide 5: the trace's `bridgeBonds` series equals the glide-0
   run's through the year the bridge ends (standard projection; no down year).
7. **The bucket mode glides in a down year.** One historical start year whose year G0 + 1 has a negative stock return (pick it
   from `HIST` in the test, with a comment): with glide 5, the year-end retirement reserve (`bondTaxable - bridgeBonds +
   bondTraditional + bondRoth`, from the trace) is at most `(expenses - lump) * bondYears * 4/5` plus a written-out tolerance;
   with glide 0 the same year holds more (the up-year-only trim did not run).
8. **Canada untouched.** A Canada run with `bondGlideYears: 5` patched into its inputs equals one without (the Canada engine never
   reads it).

Use the counter (`makeCounter`, `afterAll` count) if the suite has more than a handful of checks. Run alone, then
`npx vitest run tests/unit/us/bond-glide.test.js --sequence.shuffle`, on Node 22 and 24 if available. Commit.

## Task 5: the history search (behind `HISTORY_BOND_SEARCH`, still false)

**Files:** `src/us/core/optimizer/history-search.js`, `src/us/ui/results/plan-optimizer.js`, `tests/unit/us/history-search.test.js`,
`test_plan_optimizer_history.js`.

- `SEARCH_VALUES`: add `bondGlideYears: [0, 5, 10]`.
- `SETTINGS`: `['bondYears', 'bondGlideYears', 'bondTradPct', 'bridgeBondYears', 'rothConvEnabled']`.
- `settingsOf`: add `bondGlideYears: ins.bondGlideYears`.
- `searchedFields`: inside `if (bonds && inputs.bondStart !== 'held')`, push `'bondGlideYears'` right after `'bondYears'`; update the
  comment (D19, D22 list).
- The per-candidate skip next to `bondTradPct`'s (line ~193): `if (f === 'bondGlideYears' && inc.settings.bondYears === 0) break;`
  with the same comment form.
- The file's top comment and the `HISTORY_BOND_SEARCH` comment name the glide among the bond settings.
- `plan-optimizer.js`: `settingsSentence` gains `if (f === 'bondGlideYears') return \`bonds moved to stocks over ${a} → ${years(b)}\`;`
  (a 0 reads "0 → 5 years"; acceptable, or "kept for life → over 5 years" at 0: the builder's call, one style for both ends);
  the `from` record (line ~628) gains `bondGlideYears: j.copy.bondGlideYears`.
- Tests: `history-search.test.js`'s `searchedFields` case with `bonds: true` expects `bondGlideYears` after `bondYears`; a case
  that the glide is not tried while the incumbent's `bondYears` is 0; `toStrictEqual` settings objects gain the key; new check
  count. `test_plan_optimizer_history.js`: the production default still lists `searched: ['rothConvEnabled']`; the cases with
  `bonds: true` may now take longer (one more field): note the wall time before and after in the commit message.

Run both. Commit.

## Task 6: the sidebar field and the UI test

**Files:** `src/us/index.html` (the field after `bondYears`, before `bridgeBondYears`, spec "The input" for the copy;
`id="bondGlideYears" type="number" min="0" max="15" step="1"`), the sync (check `syncControls` handles a plain `FIELDS` number
entry with no extra code, as `bridgeBondYears`), `test_bond_reserve.js`.

- The `<small>` stays under ~70 characters; the tip is a `button.info-tip` inside `<span class="info-nw">` with the label's last
  word (CLAUDE.md "Field descriptors and info bubbles"); its click handler already exists for every `.info-tip`.
- The `bondYears` tip's sentence "The main projection then keeps it at that size each year" gains ", unless you move it to stocks
  over the years below" (or the builder's equivalent).
- `test_bond_reserve.js`: a new case: the field exists and reads 0; setting it to 5 (fill + `change`, then `__test_flushRender()`)
  makes `window.fireProjectionRows` show `bonds === 0` from the retirement year + 5 on, where 0 shows bonds > 0 (CLAUDE.md
  checklist 4); undo restores 0. Mobile check at 390×844: `scrollWidth > clientWidth` stays false.

Run `npm run build` then `node test_bond_reserve.js`. Commit.

## Task 7: the measuring script

**File:** `tests/history_draw_scan.mjs` (still a bench, not in `npm test`).

- `--glide <list>` (default `0`): the plain view runs every `bondYears` of `[0, 2, 5]` × every glide value, keyed `"<by>g<gl>"`
  (`"0g0"`, `"2g5"`, ...). With the default list the keys are `"0g0"`, `"2g0"`, `"5g0"`; `printRecord` and the summary read
  whichever keys are there. The run on a base without the field still works (an unknown key is ignored by the base engine; say so
  in the header comment).
- A summary block: per plain key, the sums over the households of survived, n and failed years, and the same for the renters
  and for the 4.5-5% renters (the spec's table shape).
- `winLine`, `sets` (in `--compare`) and the per-line print show `glide ${settings.bondGlideYears ?? '-'}y`.
- The search lines are unchanged except for printing the glide.

Check on two households with `--only "5.0% renter retires now single" --glide 0,5 --jobs 1`: the plain `0g0` and `5g0` equal PR D's
(56/68, 120; 49/68, 200). Commit.

## Task 8: docs, README, badge

- `docs/architecture/engine.md`: a bullet "The glide to stocks (bond reserve Step 2, US; `bondGlideYears`, 0-15, default 0 = off)"
  after "Known limits of the retirement reserve": `G0`, `glideF`, the two targets, the trim every year in both modes while gliding,
  the brokerage-first branch (no tax event, the basis share), the bridge untouched, the off case's expression. "Known limits" now
  says the lifelong reserve is the default and the glide is the opt-in remedy (Step 2), with the bucket-mode down-year trim.
- `docs/architecture/cliff-plan.md`, "The history goals": the glide is among the switched-off bond settings (values `[0, 5, 10]`).
- `docs/architecture/inputs-and-ui.md`: only if it lists the bond fields; then one line.
- `docs/architecture/test-inventory.md`: `tests/unit/us/bond-glide.test.js`, the scan's `--glide`.
- `README.md`: the bond reserve feature line gains the glide (one sentence).
- `docs/reference.md`: a section "Bond reserve Step 2 (PR C): the glide to stocks" (Task 9 fills the figures).
- `docs/roadmap.md`: Step 2's line marked done with the PR number when known.
- US badge V237 → V238 in `src/us/index.html`.
- `npm run analyze` (the new export `getBondGlideYears`, the trim's signature): the module map and closures update.

Commit.

## Task 9: the full test run and the measurement (Opus)

1. `npm test` (builds first). Expected moves, and only these: `tests/snapshots/legacy_state.json` (every US hash: the normalized
   state gains `bondGlideYears: 0`; Canada 0 moves) and `tests/snapshots/ui_us.json` (the new field). **Stop and ask the owner**
   before `node tests/legacy_state.js --update` and `npm run snapshot:update`; after the update, `git diff tests/snapshots/us.json`
   must be empty. Everything else passes unchanged (AC1).
2. `npm run test:ui` (all root scripts).
3. The scan, on the base and on the head:
   - base (`main` at `995b6cc6`, in a scratch worktree): `node --conditions=us tests/history_draw_scan.mjs --jobs 4 --json base.json`
     (the head's script copied in, so the plain keys match; `--glide 0`).
   - head: `node --conditions=us tests/history_draw_scan.mjs --jobs 4 --glide 0,3,5,10 --json head.json`, then `--compare base.json head.json`.
   - The scan files go to `.superpowers/sdd/2026-12-12-bond-reserve-step-2/scan/` (not tracked), as PR D's did.
4. Check the acceptance criteria (spec, "Acceptance criteria"):
   - AC1: the head's `0g0`, `2g0`, `5g0` equal the base's for every household; golden, `us.json` and Vitest unchanged.
   - AC2: at `2g5` (or the owner's N): survived sum ≥ 2,985 (and ≥ 2,958), failed years ≤ 699 and ≤ 915; no household with fewer
     survived than its `2g0`.
   - AC3: at `5g5`: failed years ≤ 893.
   - AC4: `2g5` = 2,994 / 660 and `5g5` = 2,980 / 796 (the scratch). Explain any difference.
   - If AC2 or AC3 fails: **stop and report** to the owner with the figures.
5. `docs/reference.md`'s Step 2 section: the commits measured, the plain table (the spec's shape) for N 0/3/5/10 at 2 and 5 years,
   the per-household better/worse counts against `2g0` and `0g0`, the search winners' `bondYears` and `bondGlideYears` counts by
   rate against PR D's table, the cost (wall time, per-search median and max, ranked counts, budget hits).
6. Commit.

## Task 10: the final review (Opus) and the report

An Opus review of the whole diff against the spec (engine wiring, the off case's bit identity, the snapshot/iteration rules, the
copy, the docs). Address it, re-run what it touches, commit. Then stop and report to the owner: the commit, the AC figures, the
two baseline updates and anything the review left open. No push, no PR without the owner's go.

## If the owner decides otherwise

| Decision | Change |
|---|---|
| G1 front-loaded | Task 3's `glideF` formula and Task 4 case 2's expected values; re-measure in Task 9. |
| G2 other values | `SEARCH_VALUES` (Task 5), the scan's `--glide` list (Task 9), the field's `max` (Tasks 2, 6). |
| G3 pause in a down year | Task 3 step 4 keeps `stockReturn >= 0` in the bucket branch; Task 4 case 7 inverts; AC4's figures become the scratch's "up" rows (2,991 / 687; 2,970 / 912). |
| G4 a non-zero default | Task 2's default; then 0b's process: pin every test household and every `snapshot_scenarios.js` base at `bondGlideYears: 0`, a `bond-default.test.js` case, owner's OK for `ui_us.json`. A separate PR is better (as 0b). |
| G5 a taxed sale | Task 1's brokerage branch returns the realized gain; Task 3 adds it to `wd.taxableGainGross` as `ladderGain` is (the trim then runs where its gain can reach `wd`), and to the cash-flow chart's sale tax; Task 4 case 5 inverts. Re-plan before building. |
| G6 Roth before traditional | Task 1's second step and its hand-computed values. |
| G7 not in the search now | Drop Task 5. |
| G8 glide from year 0 for retire-now `'build'` | Task 3's `glideStart` becomes `retirementYear` and the trim must not fight the ramp (`year > rotationEndYear` gate stays for the trim, so the glide's first steps are skipped during the build); Task 4 case 4. Re-plan before building. |
