# Bond reserve Step 6, PR 1: the US defaults — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new US plan (and Reset) starts with the bond reserve the measurement chose (D6), while every saved plan keeps reading the
values it was made with, and an old save is offered the new shape in a short note.

**Architecture:** Four defaults change in `src/us/core/inputs/defaults.js`. A save migration fills each bond key a loaded save lacks
with its pre-Step-6 value; it runs only on the load paths, through a second argument to the existing `normalizeState` seam
(`{ save: true }`), so no Canada file changes. Tests that exist to check something else pin the old values first (commit 1: all
green, nothing moves), then the defaults change (commit 2). The note is a small US UI module fed by a persisted "offer pending" flag
that a migrating plan load sets.

**Tech Stack:** plain ES modules under `src/`, esbuild build, Vitest (`tests/unit/`), Playwright (root `test_*.js`, `tests/*.js`),
plain-Node guards; Task 1 only: Python 3.7.4 with pandas 1.3.5 (measurement tooling, not in `npm test`).

**Spec:** `docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md` (D1-D6, "PR 1: the US defaults", "What the
build changes", "PR 1 acceptance criteria", "The checks at the pick"). Read the spec's PR 1 section and `CLAUDE.md` before any task.
Reviews: Opus (2 blocking, 9 should-fix, 7 minor) and Fable (1 blocking, 4 should-fix, 4 minor, 2 suggestions, a Vitest trial),
2026-12-14, all folded in; the owner's decisions are listed at the end.

## Global Constraints

- The new US defaults (D6): `bondYears` 4, `bondGlideYears` 5, `bondDrawdownPct` 10, `bondSizing` `'gross'` (unchanged), `bondCapPct` 20.
- The pre-Step-6 values (the migration's, the pins' and the note's): `bondYears` 2, `bondGlideYears` 0, `bondDrawdownPct` 0,
  `bondCapPct` 0 (`bondSizing` `'gross'` is the default before and after, so it is neither migrated nor pinned).
- D2: a saved plan never moves. Only a key the save lacks reads the old value: `bondYears` only when the key is absent (a present
  value is left to `getBondYears` exactly as today); each of the other three when absent or junk by the predicate already in
  `normalize-state.js:57-61` (`v === undefined || v === null || v === '' || !Number.isFinite(Number(v))`). A new plan, Reset and a
  test's `w.setState` partial patch get the new defaults.
- No Canada file changes and no change to a shared partial's text (D4); Canada's badge stays V111, `ui_canada.json` does not move.
  US badge V241 → **V242** (`src/us/index.html` `<h1>`).
- Synthetic households only; never the owner's figures (public repo).
- Never run `npm run snapshot:update`, `node tests/snapshot.js --update` or `node tests/legacy_state.js --update` without the owner's OK
  (asked once, in Task 8). `legacy_state.json` must not move; `us.json` moves only by its one new scenario (Task 5).
- A bug found in `src/` is reported, not fixed in passing (CLAUDE.md rule 7).
- Exact comparisons only; never re-record a literal from an engine run; never edit a check count (`makeCounter` totals): a count that
  moves means a household to pin (CLAUDE.md, Vitest rules 2, 3 and 6).
- Copy: never "optimal", "best for you" or "recommended". The tip sentence (owner, 2026-12-14, replacing the spec's): "New plans start
  with 4 years of expenses in bonds, moved to stocks over 5 years after retirement, spent first when stocks are 10% below their peak
  and capped at 20% of savings: it held up across market history, other countries' markets and simulations. It is a general starting
  point, not fitted to your plan." (built from `defaults`, so a later default change updates it).
- The measurement has 31 source files.
- Models (the spec's Process): Opus for Tasks 2, 3a and 6 (the migration, the pin rules, the note); Sonnet for 1, 3b, 3c, 4, 5 and 7.
- No push and no PR without the owner's go.

## Review Focus

1. **A real old save** has `bondYears: 2` explicitly (the key has been in `defaults` for months and the autosave writes the whole
   state) and lacks the glide (before V238), the trigger (before V240) or the cap (before V241). Its offer must name and set the new
   default shape. Pinned in Task 6 (UI cases `{ bondYears: 2 }`, `{ bondYears: 2, bondGlideYears: 0 }`, and the same plus
   `bondDrawdownPct: 0`).
2. **An old save reloaded without a choice:** start-up autosaves at once (`setMode` → `saveInputs`, `us/main.js:135`), so the save is
   complete after the first load; the note must still show on the next reload. Pinned in Task 6.
3. **Junk in a save:** `bondYears: null / '' / 'x'` keeps today's reading; junk in the other three reads the old value. Pinned in
   Task 2.
4. **A market scenario or move preview active:** the note is hidden (its buttons would write the preview). Pinned in Task 6.
5. **The flag module in plain Node** (Vitest worlds and `engine-node.mjs` import `normalize-state.js`): no bare `localStorage`, never
   throws (it runs inside `loadSavedState`'s `try`, where a throw drops the user's plan). Pinned in Task 6 (Vitest: a world loads
   `normalize-state.js` and normalizes a save with `{ save: true, plan: 'boot' }` without error).

---

### Task 1: the countries' data, reproducible (measurement tooling; Sonnet; runs in parallel, time-boxed)

Independent of Tasks 2-8: it must not block them. Time box: if the 18 files are not matched byte for byte within a working session,
stop and report what differs.

**Files:**
- Create: `scripts/measurement/jst_stretches.py` (header: purpose, licence, Python 3.7.4 / pandas 1.3.5)
- Create: `scripts/measurement/jst_stretches.sha256` (SHA-256 of the source file and of each output file)
- Modify: `docs/architecture/test-inventory.md` (an entry beside `history_draw_scan.mjs`'s `--hist`)

**Interfaces:**
- Produces: `python scripts/measurement/jst_stretches.py JSTdatasetR6.dta OUT_DIR [--check]` writes `OUT_DIR/<Country>_<first>-<last>.json`,
  each a JSON array of rows `[year, equityTotalReturnPct, inflationPct, bondTotalReturnPct, priorYearLongRatePct]` (the shape the scan's
  `--hist` reads), one file per unbroken stretch of 50+ years with all four series. `--check` compares against the `.sha256` file and
  exits 1 on any difference.

- [ ] **Step 1:** Copy the source `.dta` from `D:\Users\Alex\AppData\Local\Temp\claude\s\235524230018\scratchpad\jst-data\` (another
  session's scratch) into `side-session-notes/local_602fb7cb-.../step6-scratch/jst-data/`. Read "Other countries' history" in
  `docs/superpowers/specs/2026-12-13-bond-reserve-step-3-trigger-design.md` and the 18 files in `step6-scratch/jst-hist/` (Python
  `json.dumps` output). Work out the JST columns, units and each column's rounding.
- [ ] **Step 2:** Write the script; run it into a scratch directory; compare byte for byte with the 18 files (all identical, no extra
  file; Canada and Ireland have none). Never change the measured files.
- [ ] **Step 3:** Write the `.sha256`; `--check` passes, and fails on a one-byte edit of a copy.
- [ ] **Step 4:** Test-inventory entry (what, licence, data not in the repository, versions, `--check`).
- [ ] **Step 5:** Commit: "Bond reserve Step 6: the countries' stretch builder (JST R6, measurement only)".

---

### Task 2: the save migration and its guard (no behavior change yet; Opus)

**Files:**
- Create: `src/us/core/inputs/bond-defaults-migration.js`
- Modify: `src/us/ui/inputs/normalize-state.js:15` (second parameter)
- Modify: `src/shared/ui/plans/saved-plan.js:51`, `src/shared/ui/plans/scenarios.js:43`, `:71`,
  `src/shared/ui/plans/scenario-comparison.js:14`, `:36`
- Create: `tests/normalize_state_sites.js` (plain-Node guard; add it to the guards group in `tests/npm_test.js`)
- Modify: `CLAUDE.md` (one line under "Inputs" in "Invariants that cause silent bugs")
- Test: `tests/unit/us/bond-defaults-migration.test.js`

**Interfaces:**
- Produces (core, DOM-free, line-1 purpose comment):
  - `export const PRE_STEP6_BOND = Object.freeze({ bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 })`
  - `export function bondKeysLacking(raw)`: `[]` when `raw` is not a plain object; else, in `PRE_STEP6_BOND`'s order, `bondYears` if
    the key is absent, and each other key if absent or junk by the Global Constraints predicate.
  - `export function migrateSaveBondDefaults(raw)`: `raw` not a plain object → returned as is; else a shallow copy with each key of
    `bondKeysLacking(raw)` set to its old value. Never writes `raw`.
- Produces (US seam): `normalizeState(raw, opts = {})`; `opts.save === true` runs `migrateSaveBondDefaults(raw)` first. `opts.plan`
  (`'boot'` or `'load'`) is passed by the two plan-load sites now and read in Task 6.
- Load sites: `saved-plan.js:51` `{ save: true, plan: 'boot' }`; `scenarios.js:43` `{ save: true, plan: 'load' }`; `scenarios.js:71`
  (file import into the list) and `scenario-comparison.js:14`, `:36` `{ save: true }`. Canada's `normalizeState(raw)` ignores the
  argument. In the product `scenarios` lives in memory (`store.js:9`) and holds clones of the live state or imports already
  normalized at `:71`, so `:43` and the comparison only ever see complete states; they are migrating sites per the spec (C9) and for
  the test hook `__test_scenarioMetrics`, which passes bare patches.

- [ ] **Step 1: Write the failing Vitest suite** (through `world()`; `toStrictEqual` / `toBe`; literal expectations):
  - "save without the keys reads the old values": `normalizeState({ ageA: 40 }, { save: true })` → 2, 0, 0, 0.
  - "explicit values kept": `{ bondYears: 3, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 }` and
    `{ bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 }` come back unchanged.
  - "the real old save": `{ bondYears: 2 }` → 2, 0, 0, 0; `bondKeysLacking` → `['bondGlideYears', 'bondDrawdownPct', 'bondCapPct']`.
  - "partial save": `{ bondGlideYears: 7 }` → 2, 7, 0, 0; `bondKeysLacking` → `['bondYears', 'bondDrawdownPct', 'bondCapPct']`.
  - "junk in the three is lacking": `{ bondYears: 3, bondGlideYears: null, bondDrawdownPct: 'x', bondCapPct: '' }` → 3, 0, 0, 0.
  - "junk bondYears is left alone": `bondKeysLacking({ bondYears: null })`, `({ bondYears: '' })` and `({ bondYears: 'x' })` do not
    contain `'bondYears'`, and `normalizeState({ bondYears: v }, { save: true }).bondYears` is the same as `normalizeState({ bondYears: v
    }).bondYears` for each of the three (today's reading is kept).
  - "no option, no migration": `normalizeState({ ageA: 40 })`'s four values equal `defaults`' four (read from the world: this case
    changes meaning in Task 5).
  - "raw not written": the input is unchanged afterwards; `migrateSaveBondDefaults(null)` is `null`; `bondKeysLacking(null)` is `[]`.
  - "the fingerprint holds the old values": for `{ bondYears: 2 }`, `JSON.parse(planFingerprintJson(normalizeState(save, { save: true })))`
    has `bondYears` 2 and no `bondGlideYears`, `bondDrawdownPct` or `bondCapPct` key (omitted at 0, `plan-fingerprint.js:48,71,75`). Note
    in the suite that `tests/legacy_state.js`'s stored-plan cases (expected fresh) cover the end-to-end path.
- [ ] **Step 2:** Run → FAIL (module not found).
- [ ] **Step 3:** Implement the module and the option; change the five load sites as listed.
- [ ] **Step 4: The guard** `tests/normalize_state_sites.js`: every `normalizeState(` call under `src/` (strip `//` and `/* */`
  comments, including trailing comments on code lines such as `store.js:7`; skip the two declarations and
  `window.__test_normalizeState = normalizeState`) passes `{ save: true` or is on an exception list keyed by file and call snippet,
  each with its reason: `src/us/main.js`, `src/canada/main.js` (`normalizeState(null)`: a new plan); `src/shared/ui/install-test-hooks.js`,
  `src/us/ui/install-test-hooks.js` (test hooks: bare patches); `src/shared/ui/plans/move-preview.js`, `market-scenario-mode.js` (the
  current state); `src/shared/ui/results/guidance-answers.js`, `src/us/ui/results/country-answers.js`, `src/us/ui/results/plan-optimizer.js`
  (two calls) (the current state with a patch). It fails on a stale exception. Prove it: drop the option at `scenarios.js:71`, run,
  expect exit 1 naming the line; restore.
- [ ] **Step 5:** CLAUDE.md, "Inputs": "A load path (a stored state becoming the plan or being simulated) calls
  `normalizeState(raw, { save: true })` (US: the save migration, `bond-defaults-migration.js`); every other call is on the exception
  list in `tests/normalize_state_sites.js`."
- [ ] **Step 6:** Suite → PASS; `node tests/normalize_state_sites.js` → pass; `npm run analyze`; `npm test` → all pass, no baseline
  moves (the defaults still equal the old values).
- [ ] **Step 7:** Commit: "Bond reserve Step 6: the save migration on the load paths, and its guard".

---

### Task 3: pin the old bond settings (commit 1 of the spec, in three commits; the defaults do not change)

Everything stays green and no baseline moves (AC1). Method: PR 0b's (`docs/superpowers/plans/2026-12-10-bond-reserve-steps-0-1.md`,
Tasks b.1-b.2).

**The rules** (every failing test falls under exactly one):
- **R1, not about the reserve:** pin the four old values in the household's own patch (spread first: `{ ...PRE_STEP6_BOND, ...own }`, so
  a household at `bondYears: 5` keeps 5), with the comment "the bond settings before Step 6; a household recorded or picked at them pins
  them (bond reserve Step 6)".
- **R2, about the reserve's mechanics** (a test that sets `bondYears` and runs a reserve, assuming the other three are off): pin the
  three it does not set.
- **R3, a "missing or junk key reads 0 / off" normalization check:** it becomes "reads `defaults.X`" (read from the world), and gains a
  `{ save: true }` twin expecting the old value. The statement "X 0, the normalized default and a state without the key run the same"
  (`bond-trigger` and its siblings) becomes "X 0 and a save without the key run the same".
- **R4, about the default household's own figures:** listed (file, test, figure) for Task 5, not pinned.
- Under `tests/unit/shared/` (both projects) a pin is `country === 'us' ? PRE_STEP6_BOND : {}` (as `bond-default.test.js:6`), so
  Canada's households never change.
- Never change an expected figure or a check count.

**The Fable trial** (US Vitest only, the four new defaults, no migration, 2026-12-14): 101 tests failed in 34 files.
- About the reserve (R2/R3, about 58 tests): `us/bond-net-sizing` 13, `us/bond-trigger` 12, `shared/maintained-reserve` 8,
  `us/bond-glide` 4, `us/bond-held-now` 3, `us/bond-split` 2, `us/bridge` 2, `shared/bond-default` 2, `us/bond-refill` 1,
  `shared/bond-held` 1.
- The rest (R1/R4): `shared/projection-verdict`, `us/bracket-search`, `cash-flow-balance`, `conv-held-by`, `conv-zero-by`,
  `conversion-answer` (its count moves 36 → 37), `conversion-apply`, `conversion-choose` (count 158 → 153), `conversion-fill-draw`,
  `conversion-none`, `conversion-plan`, `conversion-start-search`, `gains-capped`, `history-search`, `objectives`, `order-lever`,
  `plan-fingerprint`, `plan-search`, `plan-superset`, `split-order-floor`, `ss-claim-basis`, `ss-survivor`, `two-return-split`,
  `withdrawal-timing`.
- A failing file not on this list is new: look at why before pinning. The Playwright and plain-Node checks were not trialled.

#### Task 3a: the trial, the helpers, the scenario grid, legacy_state (Opus)

**Files:**
- Create: `tests/helpers/pre-step6-bond.js` (CommonJS like `tests/helpers/plan-households.js`: `module.exports = { PRE_STEP6_BOND }`,
  frozen literals; `.mjs` helpers load it with `createRequire`; not an import of `src/`)
- Modify: the shared helpers, `tests/snapshot_scenarios.js`, `tests/legacy_state.js`

- [ ] **Step 1: The trial.** Temporarily set the four new values in `defaults.js` (never committed). `npm run build`, then run every check
  **separately** (`npm test` stops at the first failed group): `npm run test:unit`, then each name from `node tests/npm_test.js --list`,
  then `node tests/ui_scripts.js`. Save the failure lists to the scratchpad and compare the Vitest one with the list above. Revert
  `defaults.js` (`git diff --stat` shows no `src/` change).
- [ ] **Step 2: Pin the shared helpers** (R1): `tests/unit/helpers/scan-grid.mjs` (`patchOf`, `GAP_CASES`); `tests/helpers/plan-households.js`
  (`PLAN_G58`, `ORDER_*`, `SPLIT_*`); `tests/helpers/engine-node.mjs` (`inputsOf`, ~line 135); `tests/unit/helpers/start-search-household.json`
  (the four literals); `draw-households.mjs`, `income-households.mjs`, `early-brokerage-households.mjs` (the scan pins all five per key
  already; pin the base for any other user).
- [ ] **Step 3: `tests/snapshot_scenarios.js`:** pin every US source object: `US_R`, `D` in `usStd` (~line 44), `GUARD_CONV` (~281),
  `SPLIT_H1` (~340) and the history and Monte Carlo entries; pin the trigger even at `bondYears: 0` (`'R bondYears0'`: it also decides
  when cash goes first). At the trial defaults, `node tests/snapshot.js`: no diff.
- [ ] **Step 4: `tests/legacy_state.js`:** the `'retired schedules'` case compares the migrated autosave with
  `window.__test_replaceState(clean)`, which is not migrated: add the four old literals to `clean`, with the pin comment.
- [ ] **Step 5:** At the old defaults: `npm test` passes, no baseline diff. Commit: "Bond reserve Step 6: the shared test households and
  the scenario grid pin the pre-Step-6 bond settings".

#### Task 3b: the Vitest suites (Sonnet, with the rules above)

- [ ] **Step 1:** At the trial defaults (not committed), pin each failing suite by R1-R4; list every R4 case. Then at the old defaults:
  `npm run test:unit` (Canada unchanged), `npx vitest run --sequence.shuffle` pass; at the trial defaults again only the R4 tests fail.
  Revert.
- [ ] **Step 2:** Commit: "Bond reserve Step 6: Vitest suites pin or restate the pre-Step-6 bond settings".

#### Task 3c: golden, the plain-Node checks, the root UI scripts (Sonnet)

- [ ] **Step 1:** At the trial defaults (`npm run build` after each switch), fix each failure by R1-R4. Playwright pins write the four
  values with one `window.__test_editState((s) => Object.assign(s, PRE))` call where the scenario's inputs are set (one render, not
  four `setInput` calls). Expect `tests/cliff_plan.js:461-466` (`__test_scenarioMetrics(raw(R) / raw(Q))`: the metrics now migrate, the
  replaced state does not): pin `R` and `Q`. At the old defaults: `npm test` and `node tests/ui_scripts.js` pass, no baseline diff.
- [ ] **Step 2:** Commit: "Bond reserve Step 6: golden, checks and UI scripts pin the pre-Step-6 bond settings".

---

### Task 4: US-only copy that the new defaults would contradict (Sonnet; before the defaults change)

The shared partials say the reserve is "kept at that size" with "no glide path" and is refilled in a falling year
(`src/shared/partials/methodAssumptions.html:4,6`, `src/shared/partials/marketScenarioCard.html:7`). A shared partial's text must not
change (Canada). Use the existing US-only clause pattern (`.bond-glide-clause` / `.bond-drawdown-clause` spans, shown by
`src/us/ui/results/render.js:186-187`).

- [ ] **Step 1:** For each of the three statements, add a hidden US-only clause (a new class or the existing ones), placed by the US
  shell or the US render, that the US shows while the glide, the trigger or the cap is on, saying what the plan does instead. If a
  statement cannot be qualified without editing the shared text, report it (do not edit the partial).
- [ ] **Step 2:** A root UI script check (extend the existing glide clause test, or `test_bond_defaults_note.js` in Task 6): the clauses
  are visible on a US plan with the glide, trigger or cap on and hidden at 0; Canada's page text is unchanged (`ui_canada.json` does
  not move).
- [ ] **Step 3:** Commit: "Bond reserve Step 6: US clauses for the method notes and the scenario card".

---

### Task 5: the new defaults (commit 2 of the spec; Sonnet)

**Files:**
- Modify: `src/us/core/inputs/defaults.js:65,67,77,79` (the four values)
- Modify: `src/us/index.html` (badge V242; the tip sentence, built from `defaults` by the US render or sync if the tip cannot hold a
  computed value, at the start of `#bondYears`'s `data-tip`; line ~128 the trigger's `<small>` "0: any year stocks fall (today's rule)"
  and "as before" in its tip, reworded so 0 is not "today's" rule)
- Modify: `src/us/core/cliff-plan/plan-fingerprint.js:47,70,72` (comments only: "away from its default (0)" → "away from 0")
- Modify: `tests/snapshot_scenarios.js` (one new US scenario `'std default bond reserve (Step 6)'` at the new defaults, no pins)
- Modify: the R4 tests from Task 3; `tests/unit/shared/bond-default.test.js` (US expects 4; its comments: Step 6 set the US default,
  Canada keeps 5 until the Canada series, D4; "a save with no bondYears loads at the country default" becomes the US old value 2 with
  `{ save: true }`)
- Modify: `README.md:68,71,140`; `docs/architecture/engine.md:250,253,267,287`; `docs/architecture/inputs-and-ui.md:452` and the glide
  and trigger entries; `docs/architecture/cliff-plan.md:300`; `docs/architecture/test-inventory.md:37,572,573`
- Test: `tests/unit/us/bond-defaults-migration.test.js` (add cases)

- [ ] **Step 1: Failing tests.** "a new plan reads the new defaults": `normalizeState(null)` → 4, 5, 10, `'gross'`, 20; "a partial patch is
  not migrated": `w.setState({ ageA: 45 })` → 4, 5, 10, 20; "Reset's source": `defaults` has the four literals. Run → FAIL.
- [ ] **Step 2:** Change the four defaults; the tip sentence (Global Constraints); the trigger's `<small>` and tip; the badge; the comments.
- [ ] **Step 3:** Suite → PASS. Each R4 test: update an expectation only if it is hand-computable from the default and the comment says
  so; a figure recorded from an engine run is pinned instead (rule 6). Record each case for the PR notes.
- [ ] **Step 4: Stated defaults.** `grep -rn -i "default 0\|off by default\|default (0)\|missing 0\|2 years\|kept for life\|lifelong reserve stays" README.md docs/architecture src/us src/shared/partials`
  and fix each US statement the change makes false (the files above; a shared partial only through Task 4's clauses).
- [ ] **Step 5:** `npm run test:unit`, `npx vitest run --sequence.shuffle`: pass. `npm run build`; `node tests/golden.js`: pass, no
  expected-figure change. `node tests/snapshot.js`: only the new scenario differs. `node tests/legacy_state.js`: **no** hash moves (if one
  does, stop and report). `node tests/snapshot_ui.js`: `ui_us.json` moves (default figures, tip, badge, clauses); `ui_canada.json` does not;
  list what moved.
- [ ] **Step 6:** README and engine.md: a new US plan starts with 4 years of expenses in bonds, moved to stocks over 5 years after
  retirement, spent first when stocks are 10% below their peak, capped at 20% of savings; saved plans keep their settings.
- [ ] **Step 7:** Commit (baselines not yet updated): "US defaults: bond reserve 4 years, glide 5, trigger 10, cap 20 (Step 6, D6)
  (US V242)".

---

### Task 6: the note for an old save (Opus)

**Files:**
- Create: `src/us/ui/inputs/bond-defaults-flag.js` (imports only `storage` and `storageKey` from `src/shared/ui/plans/storage.js`, which
  imports only `#country/storage-key`, is probed once and is null in Node; nothing else, so `normalize-state.js` stays out of the UI
  cycle and a Vitest world does not load the UI)
- Create: `src/us/ui/inputs/bond-defaults-note.js` (the note's sync and wiring)
- Modify: `src/us/ui/inputs/normalize-state.js` (calls the flag module when `opts.save && opts.plan`)
- Modify: `src/us/index.html` (the markup, inside the assets group directly above the `#bondYears` field)
- Modify: `src/us/ui/results/render.js` (call the sync beside the `#bondNowGroup` block, ~line 144)
- Modify: `src/us/main.js` (call `wireBondDefaultsNote()` once in the IIFE, beside the other input wiring)
- Create: `test_bond_defaults_note.js` (root Playwright script); a Vitest case in `tests/unit/us/bond-defaults-migration.test.js`

**Interfaces:**
- `bond-defaults-flag.js`: `export let bondOfferPending` (a boolean, initialized at load from `storage?.getItem(storageKey +
  '.bondDefaultsOffer') === '1'` inside a `try`; mark the initializer `// load-time:`), `export function assignBondOfferPending(on)`
  (sets it and persists it: `'1'`, or removes the item; never throws: every storage call in a `try`).
- `normalizeState(raw, { save: true, plan })`: `plan === 'load'` calls `assignBondOfferPending(bondKeysLacking(raw).length > 0)`;
  `plan === 'boot'` calls `assignBondOfferPending(true)` only when that list is non-empty (after the first autosave the save is
  complete; the persisted flag keeps the offer, Review Focus 2). Computed on the raw input, before the migration.
- `bond-defaults-note.js`: `bondOfferKeys(s)` (the four keys whose value, read through the getters `getBondYears`,
  `getBondGlideYears` and the trigger's and cap's, equals its `PRE_STEP6_BOND` value and differs from `defaults`),
  `syncBondDefaultsNote(s)`, `wireBondDefaultsNote()`.

Behavior (owner, 2026-12-14: the old values move):
- **Shown** when `bondOfferPending`, `bondOfferKeys(state)` is non-empty, and no market scenario or move preview is active
  (`scenarioSnapshot`, `movePreview`): hidden during a preview, the flag kept. When the flag is set but the list is empty (Reset, or the
  user changed every one of them), the sync clears the flag.
- **Text:** "New plans now start with a different bond reserve: [new shape]. Yours: [current shape]. Use the new defaults to change
  [the offered keys, in words]." Both shapes are built from values (`defaults` and the state), in the tip's words: for example "Yours:
  2 years, kept for life, no down-market rule, no cap." The change list names only the offered keys, so an explicit 3 years is not
  named and not changed. When `s.storedPlan` or an applied history plan is present, add: "Using it marks your applied plan as made for
  other inputs."
- **Use the new defaults** (`#bondDefaultsUse`): one `applyEdit('Use the new bond reserve defaults', (s) => { each offered key from
  defaults }, { toast: true })`, clear the flag, then sync controls, render, `saveInputs()`. A typical old save goes 2 / 0 / 0 / 0 →
  4 / 5 / 10 / 20; `{ bondYears: 3 }` with the rest at 0 → 3 / 5 / 10 / 20.
- **Keep mine** (`#bondDefaultsKeep`): clear the flag and hide the note. No state write (the values are explicit and autosaved).
- **Undo** after Use, a scenario load or Reset restores the values but not the flag: the offer is made once (said in
  `inputs-and-ui.md`).
- Imports: no note (owner).

- [ ] **Step 1: Write `test_bond_defaults_note.js`** (exit 1 on failure; locator waits, no fixed sleeps; `__test_flushRender()` before
  reading). Synthetic saves injected into `localStorage` before load. Cases:
  - The real shapes: `{ bondYears: 2 }`, `{ bondYears: 2, bondGlideYears: 0 }`, `{ bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0 }`:
    each loads 2 / 0 / 0 / 0, the note visible, its text naming 4 years, 5 years, 10% and 20%; Use → 4 / 5 / 10 / 20, a toast.
  - **Reload without choosing:** the note is still visible.
  - Undo after Use restores 2 / 0 / 0 / 0, and the note stays hidden.
  - **Keep mine**, then reload: 2 / 0 / 0 / 0, no note.
  - `{ bondYears: 3 }` (no other keys): 3 / 0 / 0 / 0; the text does not name the years; Use → 3 / 5 / 10 / 20.
  - Explicit save (all four keys at the old values): no note. A complete save at the new values: no note.
  - Reset with the note shown: 4 / 5 / 10 / 20, no note; reload: no note.
  - Typing a new value into the glide box with the note shown: the glide is no longer offered (the text changes).
  - A market scenario turned on with the note pending: hidden; off: shown again.
  - An imported old file (no bond keys), then opened: 2 / 0 / 0 / 0, no note.
  - `__test_scenarioMetrics` on a bare old patch: no change to the note.
  - Mobile 390×844 with the note shown: `scrollWidth > clientWidth` is false.
- [ ] **Step 2: Vitest** (Review Focus 5): a world loads `normalize-state.js` and runs `normalizeState({ bondYears: 2 }, { save: true,
  plan: 'boot' })` with no error and the old values.
- [ ] **Step 3:** `npm run build && node test_bond_defaults_note.js` → FAIL.
- [ ] **Step 4:** Implement; `npm run analyze`.
- [ ] **Step 5:** `node test_bond_defaults_note.js` → PASS; the Vitest case passes; `npm test` guards (`ui_cycles`, `closure_names`,
  `state_writes`, the module map) pass, only the pending baselines fail; `node tests/ui_scripts.js` → all pass (runtime state-write
  check included). Scripts that inject partial autosaves now show the note and write the extra storage key (`test_undo_history.js`,
  `test_move_preview.js`, `test_market_scenario_mode.js`, `test_bond_*.js`, `tests/child_dependents.js`, `tests/aca_coverage.js`):
  a layout or key-count failure there is fixed in the test (pin complete saves, or expect the key), never by hiding the note.
- [ ] **Step 6:** Commit: "Bond reserve Step 6: the note offering an old save the new defaults (US)".

---

### Task 7: the measurement reproduced, the bench, the docs (Sonnet)

**Files:**
- Modify: `docs/architecture/engine.md` ("The bond reserve": the US defaults and why), `docs/architecture/inputs-and-ui.md` (the
  migration, `save` / `plan`, the guard, the note, its persisted flag and the one-time offer), `docs/architecture/test-inventory.md`
  (`normalize_state_sites.js`, `test_bond_defaults_note.js`, `tests/helpers/pre-step6-bond.js`), `docs/reference.md` (new section "Bond
  reserve Step 6 (PR 1): the US defaults"), `docs/roadmap.md` (Step 6 PR 1 done; PR 2 next)

- [ ] **Step 1: AC1 and AC3.** `node <notes>/step6-scratch/run-all.mjs <worktree> --out out-ac3 --keys 0g0,2g0,4g5t10-c20` (31 sources).
  Compare every `--summary-defaults` field: `0g0` and `4g5t10-c20` with `out-checks/`, `2g0` with `out/`. Expected identical (the scan pins
  all five settings). Any difference: stop and report.
- [ ] **Step 2: The bench.** A `git worktree` of `main`, built; `node tests/bench_runs_interleaved.js --base <main tree> --warm-analysis`
  and `node tests/bench_heavy.js` on both trees (a slider move and Monte Carlo). Record the medians and the change, and say that it is
  main's defaults against the new defaults, so it measures the default change (Fable's rough Node figure: standard run about +4%,
  historical about +7%), not code overhead. No gate can fail on time; report it.
- [ ] **Step 3: `docs/reference.md`:** D1-D6 briefly; the full run's tables and the checks (copied from the spec's "The measurement");
  what moved (`ui_us.json`, the R4 tests) and what did not (`legacy_state.json`, golden, `us.json` but the new scenario,
  `ui_canada.json`); that 1,700-odd unpinned Vitest tests now run at the new reserve shape; the note's behavior; the bench; the measuring
  tools: with `engine-node.mjs`'s `inputsOf` pinned, `yardstick.mjs` and `fill_probe.mjs` stay on the old reserve, and `bench_optimize.js`
  / `bench_planning.js` inject partial autosaves, which migrate, so they stay old too (name any that does measure the new defaults); the
  countries' builder and checksums.
- [ ] **Step 4:** The topic files and the roadmap; `node tests/doc_paths.js` passes.
- [ ] **Step 5:** Commit: "Bond reserve Step 6 PR 1: measurement reproduced, bench, docs".

---

### Task 8: verification and the owner's OK

- [ ] **The example household's tile and table.** With the new defaults the default household's reserve target at retirement is about
  $565,000 and the cap brings it to about $277,000 (about 2.6 reserve years; Fable's run): the build before retirement is not capped
  (`src/us/index.html:126`), so the tile can show the uncapped amount above "Capped at 20% of savings: 2.6 years …" (`render.js:101-106`,
  `216-220`) and the table's bonds column falls in the first retired year. Screenshot the tile and the table for the owner; any copy
  change is the owner's decision (report, do not change).
- [ ] `npm test` and `npm run test:ui`: pass except the pending baselines (`ui_us.json`, the new `us.json` scenario); the snapshot diffs
  contain only those.
- [ ] Ask the owner for the snapshot OK (what moved and why). On OK: `npm run snapshot:update`; confirm `legacy_state.json`,
  `canada.json` and `ui_canada.json` unchanged and `us.json` gains only the new scenario; commit "Snapshots: the US defaults at the
  Step 6 reserve (owner OK)"; `npm test` again: all pass.
- [ ] Opus final review of the branch against the spec and this plan.
- [ ] Report to the owner: AC1-AC4, the bench, the pinned and restated tests, the plan's calls, the tile. Wait for the go before any push
  or PR.

---

## Decided by the owner (2026-12-14)

- **Importing an old exported file: no note.** An import is converted when it is added to the scenario list (`scenarios.js:71`), so it
  keeps its old values and shows no note (an import adds a scenario, not the plan). Narrows the spec's AC2.
- **"Use the new defaults" moves every old value:** each of the four still at its pre-Step-6 value (and not the new default) takes the
  new default; a value the user changed (for example 3 years) is kept. The note names exactly what it will change.
- **The tip sentence names the shape** (Global Constraints), replacing the spec's "New plans start with this reserve ...".
- **The shared method notes and scenario card get US-only clauses** (Task 4); the shared text is unchanged.

## The plan's calls (the owner checks these)

- A junk `bondYears` in a save keeps today's reading; junk in the other three reads the old value.
- "Keep mine" writes no state (the spec said a `record: false` write; the values are already explicit and autosaved).
- The offer is made once: it persists in its own storage key until the user chooses, Resets or changes every offered value; Undo does
  not bring it back.
- The note is hidden while a market scenario or move preview is active.
