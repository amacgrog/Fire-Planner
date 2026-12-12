# Bond reserve Step 2 (PR C): the glide to stocks — implementation plan

Spec: `docs/superpowers/specs/2026-12-12-bond-reserve-step-2-glide-design.md`. **Build nothing until the owner has decided G1-G8
and given the go.** This plan assumes the spec's recommendations; the table at the end says what changes under another decision.
Revised 2026-12-12 after an Opus review.

Branch: `claude/bond-step2-glide-cbe5b6`, from `main` at `995b6cc6` (#164 merged; US V237, Canada V111). One PR. US badge V238 (the
next free number; check `main` before the bump). Canada unchanged (badge stays V111).

Standing rules: Opus for the reviews and for Tasks 2, 3 and 7 (engine wiring, engine tests, measurement); Sonnet may do Tasks 1,
4 and 5 from this plan, and Task 6 with its explicit list. Synthetic households only. A bug found in `src/` is reported, not fixed
in passing. Never push or open the PR without the owner's go. `npm run snapshot:update` / `node tests/legacy_state.js --update`
only with the owner's OK. Each commit ends with the implementer's `Co-Authored-By` line. Docs, README and the badge go in the
commit of the change they describe (CLAUDE.md), and every commit passes `npm run analyze`'s module-map check.

## Task 1: the input, without the sidebar field

**Files:** `src/us/core/inputs/defaults.js`, `src/shared/core/projection/year-factors.js`, `src/us/ui/inputs/normalize-state.js`,
`src/us/core/cliff-plan/plan-fingerprint.js`, `src/shared/core/projection/simulate.js`. The `FIELDS` entry is **not** here: it
needs the markup (`field-listeners.js:18` binds every number field by id, so a `FIELDS` entry without its element breaks the page
on load). It goes in Task 5 with the markup.

- `defaults.js`: `bondGlideYears: 0,` after `bridgeBondYears` (US only).
- `year-factors.js`, after `getBridgeYears`:
  ```js
  // The retirement reserve's glide to stocks (US, bond reserve Step 2): whole years 0-15, 0 (off) when blank or not a number.
  export function getBondGlideYears(inputs) {
    const v = Number(inputs.bondGlideYears);
    return Number.isFinite(v) ? clamp(Math.round(v), 0, 15) : 0;
  }
  ```
  (`Number(undefined)` is NaN, so a Canada input or a hand-built one reads 0.)
- `normalize-state.js`, after the `bondTradPct` line, the same form, with a one-line comment:
  `s.bondGlideYears = s.bondGlideYears !== '' && s.bondGlideYears !== null && Number.isFinite(Number(s.bondGlideYears)) ? Math.min(15, Math.max(0, Math.round(Number(s.bondGlideYears)))) : defaults.bondGlideYears;`
  (FIELDS `min`/`max` only gate MCP input, `field-meta.js:43`; nothing else clamps a typed value.)
- `plan-fingerprint.js`: destructure `bondGlideYears` with the bond keys; after the `bridgeBondYears` line:
  `// Step 2: the glide counts only away from its default (0), appended after bridgeBondYears.`
  `if (bondGlideYears !== 0) out.bondGlideYears = bondGlideYears;`
- `simulate.js` (`monteCarloSeed`): add `bondGlideYears` to the names left out and to the comment ("bondTradPct (PR 2),
  bridgeBondYears (PR 3) and bondGlideYears (Step 2)").
- `npm run analyze` (new export).

**Tests** (`tests/unit/us/bond-glide.test.js`, new; Task 3 adds the engine cases):
- `normalizeState`: missing → 0; `'7.6'` → 8; `-3` → 0; `40` → 15; `'x'` → 0; `''` → 0; `null` → 0.
- `getBondGlideYears`: `{}` → 0; `{ bondGlideYears: 5 }` → 5.
- Fingerprint: a state at 0 hashes as the same state with the key deleted; 5 hashes differently.
- `monteCarloSeed`: the same for 0 and 5.

Run the file alone and with `--sequence.shuffle`, plus `tests/unit/shared/bond-default.test.js` and
`tests/unit/us/plan-fingerprint.test.js`. Commit.

## Task 2: the engine (Opus)

**File:** `src/us/core/projection/run-projection.js` (US only). Plus `docs/architecture/engine.md` in the same commit.

1. Import `getBondGlideYears` beside `getBondYears` / `getBridgeYears`.
2. After `const ladder = planBondLadder(...)` (~378):
   ```js
   // Bond reserve Step 2: the retirement reserve's glide to stocks. From the first maintained year (G0, the year after the build,
   // or year 0 for a held plan retiring now) its target falls evenly to 0 over glideYears years; 0 is off (a lifelong reserve).
   const glideYears = bondYears > 0 ? getBondGlideYears(ctx.inputs) : 0,
     glideStart = ladder.rotationEndYear + 1;
   ```
3. In the year body, right before `const bondTarget = ...` (~1647):
   ```js
   // The glide's share of the reserve this year (1 up to G0; 0 from G0 + glideYears on). A const per year: no snapshot entry.
   const glideF = glideYears > 0 && year > glideStart ? Math.max(0, 1 - (year - glideStart) / glideYears) : 1;
   ```
   and the two targets take it only when gliding (the off case is today's expression, not `* 1`):
   ```js
   const bondTarget = mode.bucketStrategy ? (glideYears > 0 ? (expensesFull - lumpExpense) * bondYears * glideF : (expensesFull - lumpExpense) * bondYears) : null;
   ...
   const stdBondTarget = !mode.bucketStrategy && bondYears > 0 && year > ladder.rotationEndYear ? (glideYears > 0 ? reserveSpend * bondYears * glideF : reserveSpend * bondYears) : null;
   ```
   The `bondTarget` line's indentation is two spaces short today; leave it (no reformatting in a change commit).
4. The bucket trim (~1737) also runs in a down year while gliding (G3); the standard trim (~1734) is unchanged (pro rata, G6):
   ```js
   // Step 2: while gliding the bucket mode trims in a down year too (the glide is a schedule, spec G3).
   else if (mode.bucketStrategy && (stockReturn >= 0 || glideYears > 0) && bondYears > 0 && year > ladder.rotationEndYear) trimBondReserve(bal, bondTarget);
   ```
5. Nothing else: `surplusBondTarget`, both `refillBondReserve` calls (~1774, ~1819), the surplus-year reallocation and the bucket
   orders' `wopts.bondTarget` (`bucket-order.js`, `strategies.js` ~134) already read the two targets. Confirm by grep that no other
   site multiplies `bondYears` into a target in the year loop (~1718's `bondSplitHeld` and the ladder are before G0).
6. `tests/engine-purity.json`: no new module-level mutable. Run `node tests/engine_purity.js`.
7. `engine.md`: a bullet "The glide to stocks (bond reserve Step 2, US; `bondGlideYears`, 0-15, default 0 = off)" after "Known limits
   of the retirement reserve": `G0` (with the build-window and bridge-window cases), `glideF`, the two targets and their readers, the
   bucket mode's down-year trim while gliding (from G0), the pro-rata trim and no tax event, the bridge untouched, a market scenario's
   mode (`run-source.js:18`), the off case's expression. "Known limits" says the lifelong reserve is the default and the glide is the
   opt-in remedy.

**Check:** `npm run build`, `node tests/golden.js`, `node tests/snapshot.js` (us.json must not move), `npm run test:unit:us` and
`npm run test:unit:canada` (no suite may fail: AC1). Commit.

## Task 3: the engine tests (Opus; `tests/unit/us/bond-glide.test.js`)

Through `world()`. The base household: single, 60, retires at 62, $1.5M mostly traditional, `bondYears: 2`, `bondStart: 'build'`,
life to 90, `withdrawalTiming: 'end'`, `stateTax: 'tx'`, **`bondReturn: 0`** (year-end bonds then equal the post-trim reserve, as
`maintained-reserve.test.js`'s `atTarget` relies on), no lumps, no home purchase, `rothConvEnabled: false`, `cliffGuardEnabled:
false` unless a case needs the plan. Compare engine runs to each other or to hand-computed figures (CLAUDE.md rule 6), with a
written-out tolerance where a double meets a formula. One historical start year in Vitest: `accountTrace(undefined, undefined, (y)
=> HIST[i + y])` from `tests/unit/helpers/engine.js` (bucket-mode trace: `bondTaxable`, `bondTraditional`, `bondRoth`,
`bridgeBonds`, `gainRealized`) and `simulateHistoricalRaw(rowFn)` for rows.

1. **The gates can fail.** (a) `bondYears: 0` with glide 5 `toStrictEqual` glide 0 (the `bondYears > 0` gate). (b) With glide 5, rows
   `0..G0` `toStrictEqual` the glide-0 run's (nothing moves before the first step). Off-equals-today itself is AC1's job (golden,
   `us.json`, the untouched suites, the base/head scan).
2. **The schedule (standard mode).** Glide 5, retire in year R = 2 (G0 = 2). For y in R..R+4:
   `Math.abs(rows[y].bonds - rows[y].expenses * 2 * (1 - (y - R) / 5)) <= 1e-6 * rows[y].expenses` (the trim brings the reserve to
   the target; the standard draw spends stocks first; at G0 the refill tops up the inflated target). From R+5 to the end:
   `rows[y].bonds <= 1e-9`. Glide 0: `rows[R+5].bonds > 0` (the lifelong reserve).
3. **Not rebuilt above the target.** (a) A surplus year **during** the glide (a pension above spending starting at R+2): that year's
   `bonds` equals the glided target within the tolerance, not above it, and the rest of the surplus lands in taxable. (b) A surplus
   year after G0 + N: `bonds` is 0 and the surplus lands in taxable.
4. **`G0` by start.** `'held'`, retiring now: year 0 full, year 1 at 4/5 of the target. `'build'`, retiring now, `bondYears` 2: years
   0-1 build, year 2 full, year 3 at 4/5. Retire in 3 years, either start: year 3 full, year 4 at 4/5.
5. **No tax event.** A household with a surplus in the first glide year (Social Security or a pension above spending, so no draw):
   `trace[y].gainRealized === 0` in the glide-5 and glide-0 runs, and the two years' `tax` are equal. (A draw year is not
   comparable: the relabel changes the brokerage account's basis ratio, and the glide-0 refill may sell. The pro-rata trim's own
   behaviour is `maintained-reserve.test.js`'s.)
6. **The bridge is untouched.** Retires at 55, `bridgeBondYears: 3`, glide 5, conversions and the cliff plan off: the trace's
   `bridgeBonds` series equals the glide-0 run's through the year the bridge ends (standard projection; no down year). If indirect
   effects make it differ, assert the trim instead: `trimBondReserve` on a balance with `bridgeBonds` leaves the counter and its
   basis share (the existing `maintained-reserve.test.js` bridge case covers this; cite it).
7. **The bucket mode glides in a down year.** One historical start year whose year G0 + 1 has a negative stock return (picked from
   `HIST` in the test, with a comment naming the year): with glide 5 the year-end retirement reserve (`bondTaxable - bridgeBonds +
   bondTraditional + bondRoth` from the trace) is at most `(expenses - lump) × 2 × 4/5` plus the tolerance; with glide 0 the same year
   holds more.
8. **A market scenario.** A crash scenario in the bucket order ("bonds first") and the same in the `'standard'` order, through
   `runSourceFor`: with glide 5, retirement bonds at G0 + 5 are 0 in both; with glide 0, above 0.
9. **Canada untouched** goes in a shared file with a country branch (as `tests/unit/shared/bond-default.test.js` does), or
   `tests/unit/canada/`: a Canada run with `bondGlideYears: 5` patched into its inputs `toStrictEqual` one without. (The US project
   runs only `tests/unit/us/**`.)

Use the counter (`makeCounter`, the `afterAll` count) for more than a handful of checks. Run alone, then with
`--sequence.shuffle`; on Node 22 and 24 if available. `docs/architecture/test-inventory.md` names the file in the same commit.
Commit.

## Task 4: the history search, the size and glide as one coordinate (behind `HISTORY_BOND_SEARCH`, still false)

**Files:** `src/us/core/optimizer/history-search.js`, `src/us/ui/results/plan-optimizer.js`, `tests/unit/us/history-search.test.js`,
`test_plan_optimizer_history.js`, `docs/architecture/cliff-plan.md` ("The history goals").

- `SEARCH_VALUES`: add `bondGlideYears: [0, 5, 10]`. `SETTINGS`: `bondGlideYears` after `bondYears`. `settingsOf`: add it.
- `searchedFields`: inside `if (bonds && inputs.bondStart !== 'held')`, push `'bondGlideYears'` right after `'bondYears'`; update the
  comment.
- **The pair.** A function `bondPairsFor(inputs, at)` (beside `valuesFor`): the pairs `{ bondYears: 0, bondGlideYears: 0 }` and
  `{ bondYears: s, bondGlideYears: g }` for every `s > 0` in `SEARCH_VALUES.bondYears` plus `inputs.bondYears`, every `g` in
  `SEARCH_VALUES.bondGlideYears` plus `inputs.bondGlideYears`, ascending by size then glide, without the pair equal to `at` (the
  incumbent's). In the pass loop, when `f === 'bondYears'` and `searched` includes `'bondGlideYears'`, iterate the pairs and run
  `point({ ...inc.settings, ...pair })`; skip `f === 'bondGlideYears'` (done with the size). When `'bondGlideYears'` is not searched
  (a `fields` option without it), `bondYears` keeps its single-value loop. `perPass` counts the pairs. The per-candidate skip of
  `bondTradPct` at 0 years stays. The option `fields` (tests only) still filters.
- `changed` names `bondYears` and/or `bondGlideYears` as either moved (the existing `changed` computation compares settings; check
  it).
- The file's top comment and the `HISTORY_BOND_SEARCH` comment name the glide and the pair.
- `plan-optimizer.js`: `settingsSentence` gains `if (f === 'bondGlideYears') return \`bonds moved to stocks over ${a} → ${years(b)}\`;`
  (0 → "0 → 5 years" is acceptable; one style for both ends); the `from` record (~628) gains `bondGlideYears: j.copy.bondGlideYears`.
- Tests (`history-search.test.js`): every `searchedFields(…, true)` expectation for a non-held plan gains `bondGlideYears` after
  `bondYears`; settings objects in `toStrictEqual` gain the key; use normalized state (`valuesFor` / `bondPairsFor` read
  `inputs.bondGlideYears`). New cases: `bondPairsFor` lists the pairs (no `(0, g > 0)`, no incumbent, the inputs' own values
  added); and **an incumbent at 2 years / glide 0 finds a glided pair** when one ranks best (a small budget and a household where
  the measurement shows it, e.g. one of the draw households at 2 years where `2g5` beats `2g0` and `0g0`; or a stubbed ranking if the
  suite already has one). New check count. Confirm the existing `bonds: true` cases' `ranked` and winners: a change is explained
  in the commit (the pair changes the trial order).
- `test_plan_optimizer_history.js`: the production default still lists `searched: ['rothConvEnabled']`; cases with `bonds: true`
  checked for their `ranked` counts and wall time (note before and after in the commit message).
- `cliff-plan.md`: the glide is among the switched-off bond settings, searched as a pair with the size, values `[0, 5, 10]`.

Run both. Commit.

## Task 5: the sidebar field, the copy, the UI test, README and badge

**Files:** `src/us/ui/inputs/fields.js`, `src/us/index.html`, the method panel (below), `src/us/ui/plans/print-report.js`,
`src/us/ui/charts/chart-view.js` (optional), `test_bond_reserve.js`, `README.md`.

- `fields.js`: `{ key: 'bondGlideYears', type: 'number' },` right after `bondYears` (the sidebar order; MCP takes every number
  field, `mcp-tools.js:19`, so no `mcp` flag).
- `index.html`: the field right after `bondYears`, before `bridgeBondYears` (the spec's copy; `id="bondGlideYears" type="number"
  min="0" max="15" step="1"`). The `<small>` under ~70 characters; the tip is a `button.info-tip` inside `<span class="info-nw">`
  with the label's last word. The `bondYears` tip: both sentences named in the spec ("keeps it at that size each year"; "the same way
  in up-market years") gain the glide clause.
- The method panel (`src/shared/partials/methodAssumptions.html:4`, `:6`): the Canada text stays. Add the US sentence (for example
  "Optionally the reserve moves to stocks over a set number of years after retirement.") through a US-only element: a US partial
  included in the US shell next to the shared one, or a `hidden` span the US render shows while the glide is on. Pick the one that
  needs no seam; say which in the commit.
- `print-report.js` (~135): a row "Bonds moved to stocks over: N years" only when N > 0.
- `chart-view.js` (~80, ~115), optional: "(or moved to stocks over N years)" while the glide is on.
- README: the bond reserve feature line gains the glide (one sentence). US badge V237 → V238.
- `test_bond_reserve.js`, a new case: the field exists and reads 0; fill 5 + `change`, `__test_flushRender()`;
  `window.fireProjectionRows` shows `bonds <= 1e-9` from the retirement year + 5 on, where 0 shows bonds > 0 (CLAUDE.md checklist
  4); Undo restores 0. Mobile at 390×844: `scrollWidth > clientWidth` stays false. The printed report shows the row at 5 and not at
  0 (if the script already opens the report; otherwise a Vitest check of the report's row builder, if it is DOM-free).

Run `npm run build`, `node test_bond_reserve.js`, `node tests/field_registry.js`. Commit.

## Task 6: the measuring script (`tests/history_draw_scan.mjs`, still a bench)

- `--glide <list>` (default `0`): the plain view runs every `bondYears` of `[0, 2, 5]` × every glide value, keyed `"<by>g<gl>"`.
  **Forward `--glide` to the worker processes** (the pool's `spawn` args, ~190, today pass only `--one`, `--rankings` and `--at`).
- `--plain-only`: skip the searches (the base run for AC1 and AC4 needs only the plain view; `--rankings ''` throws today).
- `printRecord` and the summary read whichever plain keys are there. A summary block: per plain key, the sums of survived, n and
  failed years over all households, the renters and the 4.5-5% renters (the spec's table shape); and per-household better/worse
  counts (lasting first, then failed years) of every `Xg5` key against `Xg0` and against `0g0`, listing the worse households.
- `--compare BASE HEAD`: also diff the plain figures per household for every key both files hold (AC1: `0g0`, `2g0`, `5g0` must
  match), and print the differing households. `winLine`, `sets` and the search line print `glide ${settings.bondGlideYears ?? '-'}y`.
- The header comment: the script runs on a base without the field (the base `normalizeState` keeps the unknown key and its engine
  ignores it).
- `docs/architecture/test-inventory.md`: the new options, in this commit.

Check with `--jobs 2 --glide 0,5 --plain-only --only "5.0% renter retires now"` (two households, single and couple): the single's
`0g0` and `5g0` equal PR D's (56/68, 120; 49/68, 200), its `5g5` equals the scratch (56/68, 138). Commit.

## Task 7: the full test run and the measurement (Opus)

1. `npm test` (builds first). Expected moves, and only these: `tests/snapshots/legacy_state.json` (every US hash: the normalized
   state gains `bondGlideYears: 0`; Canada none) and `tests/snapshots/ui_us.json` (the new field and tip text). **Stop and ask the
   owner** before `node tests/legacy_state.js --update` and `npm run snapshot:update`; after the update, `git diff
   tests/snapshots/us.json` must be empty. Everything else passes, with only the planned `history-search.test.js` edits (AC1).
2. `npm run test:ui` (all root scripts).
3. The scan:
   - base (`main` at `995b6cc6`, in a scratch worktree, the head's script copied in): `node --conditions=us
     tests/history_draw_scan.mjs --jobs 4 --plain-only --json base.json`.
   - head: `node --conditions=us tests/history_draw_scan.mjs --jobs 4 --glide 0,3,5,10 --json head.json` (searches included), then
     `--compare base.json head.json`.
   - The files go to `.superpowers/sdd/2026-12-12-bond-reserve-step-2/scan/` (not tracked), as PR D's did.
4. The acceptance criteria (spec):
   - AC1: the compare shows no plain difference at `0g0`, `2g0`, `5g0`; golden, `us.json` and the engine suites unchanged.
   - AC2: at `2g5`: survived ≥ 2,985 (and ≥ 2,958); failed years ≤ 699 (and ≤ 915); no household below its `2g0` survived.
   - AC3: at `5g5`: failed years ≤ 893.
   - AC4: `2g5` = 2,994 / 660 and `5g5` = 2,980 / 796. Explain any difference.
   - If AC2 or AC3 fails: **stop and report** to the owner with the figures.
5. `docs/reference.md`, a section "Bond reserve Step 2 (PR C): the glide to stocks": the commits measured, the plain table for N 0
   (lifetime), 3, 5 and 10 at 0, 2 and 5 years, the better/worse counts, the search winners' `bondYears` × `bondGlideYears` by rate
   against PR D's table, the cost (wall time, per-search median and max, ranked counts, budget hits). `docs/roadmap.md`: Step 2
   marked built.
6. Commit.

## Task 8: the final review (Opus) and the report

An Opus review of the whole diff against the spec (engine wiring, the off case's bit identity, the snapshot and iteration rules,
the pair search, the copy, the docs). Address it, re-run what it touches, commit. Then stop and report to the owner: the commit,
the AC figures, the two baseline updates and anything the review left open. No push, no PR without the owner's go.

## If the owner decides otherwise

| Decision | Change |
|---|---|
| G1 front-loaded | Task 2's `glideF` and Task 3 cases 2, 4 and 7; re-measure in Task 7 (AC4 no longer applies). |
| G2 other search values | `SEARCH_VALUES.bondGlideYears` (Task 4); the scan's `--glide` list (Task 7). |
| G3 pause in a down year | Task 2 step 4 is dropped (the bucket trim stays up-year only); Task 3 case 7 inverts; AC4 becomes the scratch's "up" rows (2,991 / 687; 2,970 / 912). |
| G4 a non-zero default | A separate PR after this one, by 0b's process: pin every test household and every `snapshot_scenarios.js` base at `bondGlideYears: 0`, a `bond-default.test.js` case, the owner's OK for `ui_us.json`. |
| G5 a taxed sale | Only matters with brokerage bonds moving. The trim returns the realized gain on its brokerage part; Task 2 adds it to `wd.taxableGainGross` as `ladderGain` is, and to the cash-flow chart's sale tax; Task 3 case 5 inverts. Re-plan before building. |
| G6 brokerage first | A Task 1b, before Task 2: `trimBondReserve(bal, target, taxableFirst = false)` in `bond-ladder.js`, a boolean (no allocation on the hot path); with it false the body is today's, byte for byte. With it true, after the existing `if (!(total > target)) return;`: move `min(excess, retTaxable)` from `bondTaxable` to `taxable` with the basis share `bondTaxableBasis * (moved / bondTaxable)`, then the rest from `bondTraditional` and `bondRoth` pro rata (`f = min(1, rest / (bondTraditional + bondRoth))`). Hand-computed tests on `maintained-reserve.test.js`'s `BAL()` (bondTaxable 200 / basis 100, bondTraditional 500, bondRoth 300): target 900 → bondTaxable 100, basis 50, taxable 1100, basis 650; target 600 → brokerage 0, taxable 1200 / 700, then f 0.25: bondTraditional 375, traditional 3125, bondRoth 225, roth 475; with `bridgeBonds: 80` and target 700 → 120 from brokerage (basis 60), bondTaxable 80 / 40, counter 80, taxable 1120 / 660, then f 0.125: 437.5 / 3062.5 / 262.5 / 437.5. Task 2 passes `glideYears > 0` as the third argument at both trim sites. Run `npm run test:unit:canada` too (shared module). |
| G7 not in the search now | Drop Task 4. |
| G8 glide from year 0 for a retire-now `'build'` plan | Re-plan before building: `glideStart` becomes `retirementYear`, and the trim must not fight the ramp. |
