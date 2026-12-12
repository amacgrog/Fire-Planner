# Bond reserve Step 2 (PR C): the glide to stocks — implementation plan

Spec: `docs/superpowers/specs/2026-12-12-bond-reserve-step-2-glide-design.md`. The owner took the spec's recommendations for G1-G9
and gave the go and the baseline OK on 2026-12-12; the table at the end says what would have changed under another decision.
Revised 2026-12-12 after an Opus review and a Fable review.

Branch: `claude/bond-step2-glide-cbe5b6`, from `main` at `995b6cc6` (#164 merged; US V237, Canada V111). One PR. US badge V238 (the
next free number; check `main` before the bump). Canada unchanged (badge stays V111).

Standing rules: Opus for the reviews and for Tasks 2, 3 and 7 (engine wiring, engine tests, measurement); Sonnet may do Tasks 1,
4 and 5 from this plan, and Task 6 with its explicit list. Synthetic households only. A bug found in `src/` is reported, not fixed
in passing. Never push or open the PR without the owner's go. `npm run snapshot:update` / `node tests/legacy_state.js --update`
only with the owner's OK, **asked for before the build starts** (the go): Task 1 moves every US `legacy_state.json` hash (the
normalized state gains a key) and Task 5 moves `ui_us.json`, and `legacy_state` runs early in `npm test` (`tests/npm_test.js:49`),
where a failed group stops the run. With the OK, Task 1's commit carries `node tests/legacy_state.js --update` and Task 5's
`npm run snapshot:update` (then `git diff tests/snapshots/us.json` is empty), so every commit passes `npm test`. Without it, Tasks
1-6 run the individual checks they name and `npm test` waits for Task 7. Each commit ends with the implementer's `Co-Authored-By` line. Docs, README and the badge go in the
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
  `// Step 2: the glide counts only away from its default (0) and with a reserve (the engine ignores it at 0 years), appended after bridgeBondYears.`
  `if (bondGlideYears !== 0 && rest.bondYears > 0) out.bondGlideYears = bondGlideYears;` (check how `bondYears` is reached in
  `fingerprintBody`: it is in `rest` unless destructured).
- `simulate.js` (`monteCarloSeed`): add `bondGlideYears` to the names left out and to the comment ("bondTradPct (PR 2),
  bridgeBondYears (PR 3) and bondGlideYears (Step 2)").
- `npm run analyze` (new export).
- With the owner's OK: `node tests/legacy_state.js --update` (US hashes only; Canada 0 moves; check the diff).
- `docs/architecture/test-inventory.md`: the new `tests/unit/us/bond-glide.test.js`.

**Tests** (`tests/unit/us/bond-glide.test.js`, new; Task 3 adds the engine cases):
- `normalizeState`: missing → 0; `'7.6'` → 8; `-3` → 0; `40` → 15; `'x'` → 0; `''` → 0; `null` → 0.
- `getBondGlideYears`: `{}` → 0; `{ bondGlideYears: 5 }` → 5.
- Fingerprint: a state at 0 hashes as the same state with the key deleted; 5 hashes differently; 5 with `bondYears: 0` hashes as 0.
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
life to 90, `withdrawalTiming: 'end'`, `stateTax: 'tx'`, `acaEnabled: false` (pinned: a forced-pass refund lowers the row's
`expenses`, run-projection.js ~2279, so it would stop being the target's base), no plan start month, **`bondReturn: 0`** (year-end bonds then equal the post-trim reserve, as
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
   the target: at G0 the build's `ladderTarget`, `proj(R) + proj(R+1)`, is above `2 × expenses(R)`, so the trim binds; the standard
   draw spends stocks first). The target's base is `reserveSpend` (`expensesFull - lumpExpense - purchaseCash`, ~1653), which equals
   the row's `expenses` only with the pins above. From R+5 to the end:
   `rows[y].bonds <= 1e-9`. Glide 0: `rows[R+5].bonds > 0` (the lifelong reserve).
3. **Not rebuilt above the target.** (a) A surplus year **during** the glide (a pension above spending starting at R+2): that year's
   `bonds` equals the glided target within the tolerance, not above it, and the rest of the surplus lands in taxable. (b) A surplus
   year after G0 + N: `bonds` is 0 and the surplus lands in taxable.
4. **`G0` by start.** `'held'`, retiring now: year 0 full, year 1 at 4/5 of the target. `'build'`, retiring now, `bondYears` 2: years
   0-1 build, year 2 full, year 3 at 4/5. Retire in 3 years, either start: year 3 full, year 4 at 4/5.
5. **No tax event.** A household whose reserve reaches the brokerage account: `'held'`, with almost nothing in the retirement
   accounts, so `placeHeldReserve`'s last resort relabels from taxable (`bond-ladder.js` ~138); and a surplus in the first glide year
   (a pension above spending, so no draw). Against the glide-0 run, in that year: `trace[y].gainRealized === 0` in both; `bondTaxable`
   falls and `taxable` rises by the same amount (within a written tolerance); `taxableBasis + bondTaxableBasis` is the same in both
   runs; the year's `tax` is equal. (A draw year is not comparable: the relabel changes the brokerage account's basis ratio, and the
   glide-0 refill may sell.)
6. **The bridge is untouched.** Retires at 55, `bridgeBondYears: 3`, glide 5, conversions and the cliff plan off: the trace's
   `bridgeBonds` series equals the glide-0 run's through the year the bridge ends (standard projection; no down year). If indirect
   effects make it differ, assert the trim instead: `trimBondReserve` on a balance with `bridgeBonds` leaves the counter and its
   basis share (the existing `maintained-reserve.test.js` bridge case covers this; cite it).
7. **The bucket mode glides in a down year.** Start year 1970 (`HIST.findIndex((h) => h[0] === 1970)`, as
   `cash-flow-balance.test.js:219` does), so with R = 2 year G0 + 1 = 3 is 1973, a down year. The discriminating check is against the
   glide-0 run in that year: the glide-0 retirement reserve (`bondTaxable - bridgeBonds + bondTraditional + bondRoth`, from the trace)
   less the glide-5 one is about 0.4 years of spending (2 years × 1/5), with a written tolerance (both runs spend a year of bonds in the
   down year and grow at the year's bond return, so an absolute bound against the target alone would hold without the trim). No
   equality to the target here.
7b. **The bucket schedule, exactly (spec AC5).** The same start year, a glide year that is an up year with no draw from bonds (a
   surplus year: a pension above spending from G0 on): the year-end retirement reserve equals `(expensesFull - lump) × 2 × glideF`
   (growth runs before the trim, so not grown; corrected in the build), within a written tolerance; `expensesFull` is the row's `expenses` under the pins above. This checks
   the schedule independently of the scratch.
8. **A market scenario.** A crash scenario in the bucket order ("bonds first") and the same in the `'standard'` order, through
   `runSourceFor` (the pattern: `tests/unit/us/bridge.test.js`; `helpers/engine.js` has no scenario runner): with glide 5, retirement bonds at G0 + 5 are 0 in both; with glide 0, above 0.
9. **Canada untouched** goes in a shared file with a country branch (as `tests/unit/shared/bond-default.test.js` does), or
   `tests/unit/canada/`: a Canada run with `bondGlideYears: 5` patched into its inputs `toStrictEqual` one without. (The US project
   runs only `tests/unit/us/**`.)

Use the counter (`makeCounter`, the `afterAll` count) for more than a handful of checks. Run alone, then with
`--sequence.shuffle`; on Node 22 and 24 if available. Commit.

## Task 4: the history search, the size and glide as one coordinate (behind `HISTORY_BOND_SEARCH`, still false)

**Files:** `src/us/core/optimizer/history-search.js`, `src/us/ui/results/plan-optimizer.js`, `tests/unit/us/history-search.test.js`,
`test_plan_optimizer_history.js`, `docs/architecture/cliff-plan.md` ("The history goals").

- `SEARCH_VALUES`: add `bondGlideYears: [0, 5]` (G2). `SETTINGS`: `bondGlideYears` after `bondYears`. `settingsOf`: add it.
- `searchedFields`: inside `if (bonds && inputs.bondStart !== 'held')`, push `'bondGlideYears'` right after `'bondYears'`; update the
  comment.
- **The pair.** An exported function `bondPairsFor(inputs, at)` (beside `valuesFor`; `at` is the incumbent's settings): the pair
  `{ bondYears: 0, bondGlideYears: inputs.bondGlideYears }` (a 0-year reserve keeps the user's glide (revised in the build, 2026-12-12: the incumbent's glide could apply one the user never set), so a win at 0 years changes
  and reports only the size, and Apply leaves the user's glide alone) and `{ bondYears: s, bondGlideYears: g }` for every `s > 0` in
  `SEARCH_VALUES.bondYears` plus `inputs.bondYears`, every `g` in `SEARCH_VALUES.bondGlideYears` plus `inputs.bondGlideYears`,
  ascending by size then glide, without the incumbent's own pair. `npm run analyze` (new export).
- **The pass loop** (`history-search.js` ~188-205): move the body of the inner loop (the `ranked >= budget` check with `break passes`,
  `tried++`, `point(...)`, the eligible / `historyBetter` replace) into one local step used by both branches, so neither loses the
  budget check. When `f === 'bondYears'` and `searched` includes `'bondGlideYears'`, the step runs on each pair (`point({
  ...inc.settings, ...pair })`); `f === 'bondGlideYears'` is skipped when `searched` includes `'bondYears'` (done as the pair), and
  otherwise (a tests-only `fields: ['bondGlideYears']`) runs as a single-value setting through `valuesFor`. When `'bondGlideYears'` is
  not searched, `bondYears` keeps its single-value loop. `perPass` (~161) counts `bondPairsFor(orig, cur).length` for `bondYears`
  when paired and 0 for `bondGlideYears` then. The per-candidate skip of `bondTradPct` at 0 years stays.
- `changed` names `bondYears` and/or `bondGlideYears` as either moved (the existing `changed` computation compares settings; check
  it).
- The file's top comment and the `HISTORY_BOND_SEARCH` comment name the glide and the pair.
- `plan-optimizer.js`: `settingsSentence` gains `if (f === 'bondGlideYears') return \`bonds moved to stocks over ${a} → ${years(b)}\`;`
  (0 → "0 → 5 years" is acceptable; one style for both ends); the `from` record (~628) gains `bondGlideYears: j.copy.bondGlideYears`.
- Tests (`history-search.test.js`): every `searchedFields(…, true)` expectation for a non-held plan gains `bondGlideYears` after
  `bondYears`; settings objects in `toStrictEqual` gain the key; use normalized state (`valuesFor` / `bondPairsFor` read
  `inputs.bondGlideYears`). New cases: `bondPairsFor` lists the pairs (no `(0, g > 0)`, no incumbent, the inputs' own values
  added, the 0-year pair keeping the user's glide, an incumbent at 0 years not re-tried); and **the pair path**: the draw
  household "4.5% renter retires now single" (`drawHouseholds()` index 24) at `bondYears: 2` (its pin is 5), called with
  `{ ranking: 'histSurvive', bonds: true, reRank: false, fields: ['bondYears', 'bondGlideYears'], budget: 3 }`: candidate 0 is
  (2, 0), then (0, 0), then (2, 5). Scratch figures (automatic plans, plain view): (2, 0) 59/68 lasting, 77 failed years; (0, 0)
  62/68, 56 (wins on survived and becomes the incumbent); (2, 5) 63/68, 51 (wins over (0, 0) on survived). Expected: `settings`
  (2, 5), `changed` `['bondGlideYears']` (the size is back at 2). A separate glide coordinate would stop at (0, 0), so this
  discriminates. About three plannings and three history runs: a few seconds. If the build's figures differ from the scratch,
  re-pick from Task 6's scan and record why. The top comment and `NEW_COUNT` change. Confirm the existing `bonds: true` cases' `ranked` and winners: a change is explained
  in the commit (the pair changes the trial order).
- `test_plan_optimizer_history.js`: the production default still lists `searched: ['rothConvEnabled']`; cases with `bonds: true`
  checked for their `ranked` counts and wall time (note before and after in the commit message).
- `cliff-plan.md`: the glide is among the switched-off bond settings, searched as a pair with the size, values `[0, 5]`, and the
  outcome depends on the pair order (spec, "The history search").

Run both. Commit.

## Task 5: the sidebar field, the copy, the UI test, README and badge

**Files:** `src/us/ui/inputs/fields.js`, `src/us/index.html`, the method panel (below), `src/us/ui/plans/print-report.js`,
`src/us/ui/charts/chart-view.js` (optional), `test_bond_reserve.js`, `README.md`.

- `fields.js`: `{ key: 'bondGlideYears', type: 'number', min: 0, max: 15 },` right after `bondYears` (the sidebar order; MCP takes
  every number field, `mcp-tools.js:19`, so no `mcp` flag; `min`/`max` make MCP refuse an out-of-range value).
- `index.html`: the field right after `bondYears`, before `bridgeBondYears` (the spec's copy; `id="bondGlideYears" type="number"
  min="0" max="15" step="1"`). The `<small>` under ~70 characters; the tip is a `button.info-tip` inside `<span class="info-nw">`
  with the label's last word. The `bondYears` tip: both sentences named in the spec ("keeps it at that size each year"; "the same way
  in up-market years") gain the glide clause.
- The method panel: `src/shared/partials/methodAssumptions.html` is one shared `<ul>` (its `:4`, `:6` describe a lifelong reserve
  and "no glide path"), and the Canada file must not change. So a US-only paragraph goes in `src/us/index.html` right after the
  `methodAssumptions` include (~342), `hidden` by default and shown by the US render while `getBondGlideYears(state) > 0`: "Your
  retirement bonds move into stocks over N years after the reserve is complete (see Retirement bonds)." No seam, no partial.
- `print-report.js` (~135): a row "Bonds moved to stocks over: N years" only when N > 0.
- `chart-view.js` (~80, ~115): "(or moved to stocks over N years)" while the glide is on.
- `src/us/index.html` ~360 ("kept at that size afterwards") and ~390 (the historical method note): the same clause, in an element the
  US render shows while the glide is on.
- `render.js` ~113 (`#bondStartNote`, the retire-now build note): with the glide on, it adds that the bought reserve then moves to
  stocks over N years.
- Every display reads `getBondGlideYears(state)`, not `state.bondGlideYears` (a typed 7.6 stays raw in the state until the next
  load, `field-listeners.js:23`).
- README: the bond reserve feature line (~68) gains the glide (one sentence), and line ~136 ("no rebalancing or glide path") gains
  "unless you set the bonds to move to stocks". US badge V237 → V238.
- With the owner's OK: `npm run snapshot:update` (`ui_us.json` only; `git diff tests/snapshots/us.json` empty).
- `test_bond_reserve.js`, a new case, on a household that retires in a later year with the bridge at 0 (`rows.bonds` counts the
  bridge): the field exists and reads 0; fill 5 + `change`, `__test_flushRender()`; `window.fireProjectionRows` shows `bonds <=
  1e-9` from year G0 + 5 on (G0 the retirement year), where 0 shows bonds > 0 (CLAUDE.md checklist
  4); Undo restores 0. Mobile at 390×844: `scrollWidth > clientWidth` stays false. The printed report shows the row at 5 and not at
  0 (if the script already opens the report; otherwise a Vitest check of the report's row builder, if it is DOM-free).

Run `npm run build`, `node test_bond_reserve.js`, `node tests/field_registry.js`. Commit.

## Task 6: the measuring script (`tests/history_draw_scan.mjs`, still a bench)

- `--glide <list>` (default `0`): the plain view runs every `bondYears` of `[0, 2, 5]` × every glide value, keyed `"<by>g<gl>"`;
  at size 0 only `0g0` (a glide of no reserve is the same run).
- `--plain-only`: `scanOne` skips the `for (const ranking of RANKINGS)` loop (the base run for AC1 and AC4 needs only the plain view;
  `--rankings ''` throws today).
- **Forward `--glide` and `--plain-only` to the worker processes** (the pool's `spawn` args, ~193, today pass only `--one`,
  `--rankings` and `--at`), or every worker silently scans glide 0 and runs the searches.
- **The JSON keeps the plain figures in every mode:** today it writes only `{ lines }` (~217), with `plain` attached to each search
  line, so a `--plain-only` file would be `{ lines: [] }`. Write `{ households: records.map(({ idx, name, g, plain }) => ({ idx, name,
  g, plain })), lines }`; the summary and `--compare` read the plain figures from `households`. The `runsOut` line (~214) reads the new
  keys (`0g0`, `2g0`, `5g0`).
- The plain figures carry the worst 10% and the median too (`statsOf(r.outcomes, r.survived, r.failedYears)`), printed beside the
  counts.
- `printRecord` and the summary read whichever plain keys are there. A summary block: per plain key, the sums of survived, n and
  failed years over all households, the renters and the 4.5-5% renters (the spec's table shape); and per-household better/worse
  counts (lasting first, then failed years) of every `Xg5` key against `Xg0` and against `0g0`, listing the worse households.
- `--compare BASE HEAD`: also diff the plain figures per household for every key both files hold (AC1: `0g0`, `2g0`, `5g0` must
  match), and print the differing households. `winLine`, `sets` and the search line print `glide ${settings.bondGlideYears ?? '-'}y`.
- The header comment: the script runs on a base without the field (the base `normalizeState` keeps the unknown key and its engine
  ignores it).
- `docs/architecture/test-inventory.md`: the new options, in this commit.

Check with `--jobs 2 --glide 0,5 --plain-only --only "5.0% renter retires now" --json out.json` (two households, single and couple,
in two workers): the single's `0g0` and `5g0` equal PR D's (56/68, 120; 49/68, 200), its `5g5` equals the scratch (56/68, 138), and
`out.json` holds both households' plain figures. Commit.

## Task 7: the full test run and the measurement (Opus)

1. `npm test` (builds first): everything passes, the two baselines having been updated in Tasks 1 and 5 with the owner's OK. If
   the OK was not given up front, ask now, then `node tests/legacy_state.js --update` first, re-run `npm test`, then `npm run
   snapshot:update` (`ui_us.json` only; `git diff tests/snapshots/us.json` empty) and re-run. Only the planned
   `history-search.test.js` edits besides (AC1).
2. `npm run test:ui` (all root scripts).
3. The scan:
   - base (`main` at `995b6cc6`, in a scratch worktree, the head's script copied in): `node --conditions=us
     tests/history_draw_scan.mjs --jobs 4 --plain-only --json base.json`.
   - head: `node --conditions=us tests/history_draw_scan.mjs --jobs 4 --glide 0,3,5,10 --json head.json` (searches included), then
     `--compare base.json head.json`.
   - The files go to `.superpowers/sdd/2026-12-12-bond-reserve-step-2/scan/` (not tracked), as PR D's did.
4. The acceptance criteria (spec):
   - AC1: the compare shows no plain difference at `0g0`, `2g0`, `5g0`; golden, `us.json` and the engine suites unchanged.
   - The base run records the 48-household baselines (`0g0`, `2g0`, `5g0`: the scratch's 2,985 / 699, 2,958 / 944, 2,878 / 1,787); they
     go in the PR and in `reference.md`.
   - AC2: at `2g5`: survived ≥ 2,958; failed years ≤ 915; no household below its `2g0` survived. Against `0g0` reported only.
   - AC3: at `5g5`: failed years ≤ 893.
   - AC4 (governs): `2g5` = 2,994 / 660 and `5g5` = 2,980 / 796. Explain any difference.
   - AC5: Task 3's cases 2 and 7b pass. The scratch ran both trim orders (brokerage first,
     and today's pro rata through a switch on the same patch; their counts were identical); a miss is first checked against the
     brokerage-first order, then against the bucket trim's condition.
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
| G2 other search values | `SEARCH_VALUES.bondGlideYears` (Task 4), the cost figures in the spec; the scan's `--glide` list (Task 7). |
| G3 pause in a down year | Task 2 step 4 is dropped (the bucket trim stays up-year only); Task 3 case 7 inverts; AC4 becomes the scratch's "up" rows (2,991 / 687; 2,970 / 912). |
| G4 a non-zero default | A separate PR after this one, by 0b's process: pin every test household and every `snapshot_scenarios.js` base at `bondGlideYears: 0`, a `bond-default.test.js` case, the owner's OK for `ui_us.json`. |
| G5 a taxed sale | Only matters with brokerage bonds moving. The trim returns the realized gain on its brokerage part; Task 2 adds it to `wd.taxableGainGross` as `ladderGain` is, and to the cash-flow chart's sale tax; Task 3 case 5 inverts. Re-plan before building. |
| G6 brokerage first | A Task 1b, before Task 2: `trimBondReserve(bal, target, taxableFirst = false)` in `bond-ladder.js`, a boolean (no allocation on the hot path); with it false the body is today's, byte for byte. With it true, after the existing `if (!(total > target)) return;`: move `min(excess, retTaxable)` from `bondTaxable` to `taxable` with the basis share `bondTaxableBasis * (moved / bondTaxable)`, then the rest from `bondTraditional` and `bondRoth` pro rata (`f = min(1, rest / (bondTraditional + bondRoth))`). Hand-computed tests on `maintained-reserve.test.js`'s `BAL()` (bondTaxable 200 / basis 100, bondTraditional 500, bondRoth 300): target 900 → bondTaxable 100, basis 50, taxable 1100, basis 650; target 600 → brokerage 0, taxable 1200 / 700, then f 0.25: bondTraditional 375, traditional 3125, bondRoth 225, roth 475; with `bridgeBonds: 80` and target 700 → 120 from brokerage (basis 60), bondTaxable 80 / 40, counter 80, taxable 1120 / 660, then f 0.125: 437.5 / 3062.5 / 262.5 / 437.5. Task 2 passes `glideYears > 0` as the third argument at both trim sites. Run `npm run test:unit:canada` too (shared module). |
| G7 not in the search now | Drop Task 4. |
| G8 glide from year 0 for a retire-now `'build'` plan | Re-plan before building: `glideStart` becomes `retirementYear`, and the trim must not fight the ramp. |
| G9 stop refilling once gliding | Task 2: a per-year `const glideRefill = glideYears > 0 && year > glideStart` sets the refill targets to 0 (both standard `refillBondReserve` calls skipped, the bucket `wopts.bondTarget` 0, `surplusBondTarget` 0 in an up year) while the trim keeps the glided target; Task 3 case 3 expects a spent reserve not refilled; the tip's copy changes (spec). AC4's figures become the scratch's no-refill rows (2,993 / 655; 2,981 / 793). |
