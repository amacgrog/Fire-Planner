# Bond reserve Step 6, PR 1: the US defaults — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new US plan (and Reset) starts with the bond reserve the measurement chose (D6), while every saved plan keeps reading the
values it was made with, and an old save is offered the new shape in a short note.

**Architecture:** Four defaults change in `src/us/core/inputs/defaults.js`. A save migration fills each of the four keys a loaded save
lacks (absent, or present but not a finite number) with its pre-Step-6 value; it runs only on the load paths, through a second
argument to the existing `normalizeState` seam (`{ save: true }`), so no Canada file changes. Tests that exist to check something else
pin the old values first (commit 1: all green, nothing moves), then the defaults change (commit 2). The note is a small US UI module
fed by a persisted list of the keys a plan load migrated.

**Tech Stack:** plain ES modules under `src/`, esbuild build, Vitest (`tests/unit/`), Playwright (root `test_*.js`, `tests/*.js`),
plain-Node guards; Task 1 only: Python 3 with pandas (measurement tooling, not in `npm test`).

**Spec:** `docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md` (D1-D6, "PR 1: the US defaults", "What the
build changes", "PR 1 acceptance criteria", "The checks at the pick"). Read the spec's PR 1 section and `CLAUDE.md` before any task.
Plan review (Opus, 2026-12-14): 2 blocking, 9 should-fix, 7 minor, all folded in below.

## Global Constraints

- The new US defaults (D6): `bondYears` 4, `bondGlideYears` 5, `bondDrawdownPct` 10, `bondSizing` `'gross'` (unchanged), `bondCapPct` 20.
- The pre-Step-6 values (the migration's and the pins'): `bondYears` 2, `bondGlideYears` 0, `bondDrawdownPct` 0, `bondCapPct` 0
  (`bondSizing` `'gross'` is the default before and after, so it is neither migrated nor pinned).
- D2: a saved plan never moves. Only a key the save lacks (absent, or present as `null`, `''` or anything not a finite number) reads
  the old value; a present number (including one equal to the new default) is kept. A new plan, Reset and a test's `w.setState`
  partial patch get the new defaults.
- No Canada file changes (D4); Canada's badge stays V111. US badge V241 → **V242** (`src/us/index.html` `<h1>`).
- Synthetic households only; never the owner's figures (public repo).
- Never run `npm run snapshot:update`, `node tests/snapshot.js --update` or `node tests/legacy_state.js --update` without the owner's OK
  (asked once, in Task 7). `legacy_state.json` must not move; `us.json` moves only by its one new scenario (Task 4).
- A bug found in `src/` is reported, not fixed in passing (CLAUDE.md rule 7).
- Exact comparisons only; never re-record a literal from an engine run (CLAUDE.md, Vitest rules 2 and 6).
- Copy (verbatim, from the spec): the tip sentence "New plans start with this reserve because it held up across market history,
  other countries' markets and simulations. It is a general starting point, not fitted to your plan." Never "optimal", "best for
  you" or "recommended".
- The measurement has 31 source files (the spec's "32" at the checks counts the early set's bridges separately).
- No push and no PR without the owner's go.

## Review Focus

1. **A save with some keys and not others** (a V239 save has `bondGlideYears` but no `bondDrawdownPct` / `bondCapPct`, or an explicit
   `bondYears` of 3): only the lacking keys read old values; the note offers only those, and "Use the new defaults" sets only those.
   Pinned in Task 2 (Vitest "partial save") and Task 5 (UI "partial save").
2. **An old save reloaded without a choice:** start-up autosaves at once (`setMode` → `saveInputs`, `us/main.js:135`), so the save is
   complete after the first load; the note must still show on the next reload. Pinned in Task 5 (UI "reload without choosing").
3. **A hand-edited or exported old file with junk bond values** (`null`, `''`): reads the old values, not the new defaults. Pinned in
   Task 2 (Vitest "junk is lacking").
4. **A market scenario or move preview active:** the note is hidden (its buttons would write the preview). Pinned in Task 5.
5. **The scenario comparison of an old stored scenario:** shows that scenario's old-value figures and never touches the note. Pinned
   in Task 5.

---

### Task 1: the countries' data, reproducible (measurement tooling)

The 18 stretch files were built in Step 3's scratch from the JST Macrohistory Database R6 (`JSTdatasetR6.dta`, CC BY-NC-SA 4.0); the
converter was not kept. The spec requires a committed script that rebuilds them, with checksums. The data stays out of the repository.
Python is used because there is no Stata reader in Node and this is measurement-only (CLAUDE.md has no Node-only rule).

**Files:**
- Create: `scripts/measurement/jst_stretches.py` (header: purpose, licence, the Python and pandas versions it was run with)
- Create: `scripts/measurement/jst_stretches.sha256` (SHA-256 of the source file and of each output file)
- Modify: `docs/architecture/test-inventory.md` (an entry beside `history_draw_scan.mjs`'s `--hist`)

**Interfaces:**
- Produces: `python scripts/measurement/jst_stretches.py JSTdatasetR6.dta OUT_DIR [--check]` writes `OUT_DIR/<Country>_<first>-<last>.json`,
  each a JSON array of rows `[year, equityTotalReturnPct, inflationPct, bondTotalReturnPct, priorYearLongRatePct]` (the shape the scan's
  `--hist` reads), one file per unbroken stretch of 50+ years with all four series. `--check` compares against the `.sha256` file and
  exits 1 on any difference.

- [ ] **Step 1:** Copy the source `.dta` from `D:\Users\Alex\AppData\Local\Temp\claude\s\235524230018\scratchpad\jst-data\` (another
  session's scratch, which may be cleaned) into the notes folder `side-session-notes/local_602fb7cb-.../step6-scratch/jst-data/`.
  Read the "Other countries' history" section of `docs/superpowers/specs/2026-12-13-bond-reserve-step-3-trigger-design.md` and the 18
  files in `step6-scratch/jst-hist/` (Python `json.dumps` output: `0.0`, `", "` separators). Work out the JST columns, the units and
  each column's rounding.
- [ ] **Step 2:** Write the script; run it into a scratch directory; compare byte for byte with the 18 files. Expected: all 18
  identical, no extra files (Canada and Ireland have none). If a file cannot be matched exactly, stop and report; never change the
  measured files.
- [ ] **Step 3:** Write the `.sha256`; `--check` passes, and fails on a one-byte edit of a copy.
- [ ] **Step 4:** Test-inventory entry (what, licence, data not in the repository, versions, `--check`).
- [ ] **Step 5:** Commit: "Bond reserve Step 6: the countries' stretch builder (JST R6, measurement only)".

---

### Task 2: the save migration and its guard (no behavior change yet)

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
  - `export function bondKeysLacking(raw)`: `[]` when `raw` is not a plain object; else the `PRE_STEP6_BOND` keys (in that object's
    order) that are absent from `raw` or whose value is not a finite number after `Number()` (so `null`, `''`, `'x'` lack; `'3'` does not).
  - `export function migrateSaveBondDefaults(raw)`: `raw` not a plain object → returned as is; else a shallow copy with each key of
    `bondKeysLacking(raw)` set to its old value. Never writes `raw`.
- Produces (US seam): `normalizeState(raw, opts = {})`; `opts.save === true` runs `migrateSaveBondDefaults(raw)` first. `opts.plan`
  (`'boot'` or `'load'`) is passed by the two plan-load sites now and read in Task 5.
- Load sites: `saved-plan.js:51` passes `{ save: true, plan: 'boot' }`; `scenarios.js:43` `{ save: true, plan: 'load' }`;
  `scenarios.js:71` (file import into the list) and `scenario-comparison.js:14`, `:36` `{ save: true }`. Canada's `normalizeState(raw)`
  ignores the argument.

- [ ] **Step 1: Write the failing Vitest suite** (through `world()`; `toStrictEqual` / `toBe`; literal expectations):
  - "save without the keys reads the old values": `normalizeState({ ageA: 40 }, { save: true })` → 2, 0, 0, 0.
  - "explicit values kept": `{ bondYears: 3, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 }` and
    `{ bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20 }` come back unchanged.
  - "partial save": `{ bondGlideYears: 7 }` → years 2, glide 7, trigger 0, cap 0; `bondKeysLacking` →
    `['bondYears', 'bondDrawdownPct', 'bondCapPct']`.
  - "junk is lacking": `{ bondGlideYears: null, bondCapPct: '' , bondDrawdownPct: 'x', bondYears: '3' }` → years 3, glide 0, trigger 0,
    cap 0.
  - "no option, no migration": `normalizeState({ ageA: 40 })`'s four values equal `defaults`' four (read from the world: this case
    changes meaning in Task 4).
  - "raw not written": the input object is unchanged afterwards; `migrateSaveBondDefaults(null)` is `null`; `bondKeysLacking(null)` is `[]`.
  - "the fingerprint holds the old values": for a save with no bond keys, `JSON.parse(planFingerprintJson(normalizeState(save,
    { save: true })))` has `bondYears` 2 and no `bondGlideYears`, `bondDrawdownPct` or `bondCapPct` key (the fingerprint omits them at 0,
    `plan-fingerprint.js:48,71,75`), so a stored plan stays fresh. Also say in the suite that `tests/legacy_state.js`'s stored-plan cases
    (expected fresh) cover the end-to-end path.
- [ ] **Step 2:** Run → FAIL (module not found).
- [ ] **Step 3:** Implement the module and the option; change the five load sites as listed.
- [ ] **Step 4: The guard** `tests/normalize_state_sites.js`: every `normalizeState(` call under `src/` (skip comments, the two
  declarations, and `window.__test_normalizeState = normalizeState` with no parenthesis) passes `{ save: true` or is on an exception
  list keyed by file and call snippet, each with its reason: `src/us/main.js` and `src/canada/main.js` (`normalizeState(null)`: a new
  plan); `src/shared/ui/install-test-hooks.js` and `src/us/ui/install-test-hooks.js` (test hooks: bare patches);
  `src/shared/ui/plans/move-preview.js` and `market-scenario-mode.js` (the current state); `src/shared/ui/results/guidance-answers.js`,
  `src/us/ui/results/country-answers.js`, `src/us/ui/results/plan-optimizer.js` (two calls) (the current state with a patch). It fails
  on a stale exception. Prove it: drop the option at `scenarios.js:71`, run, expect exit 1 naming the line; restore.
- [ ] **Step 5:** CLAUDE.md, "Inputs": "A load path (a stored state becoming the plan or being simulated) calls
  `normalizeState(raw, { save: true })` (US: the save migration, `bond-defaults-migration.js`); every other call is on the exception
  list in `tests/normalize_state_sites.js`."
- [ ] **Step 6:** Suite → PASS; `node tests/normalize_state_sites.js` → pass; `npm run analyze`; `npm test` → all pass, no baseline
  moves (the defaults still equal the old values).
- [ ] **Step 7:** Commit: "Bond reserve Step 6: the save migration on the load paths, and its guard".

---

### Task 3: pin the old bond settings where a test is not about the reserve (commit 1 of the spec)

The defaults do not change in this commit; everything stays green and no baseline moves (AC1). Method: PR 0b's
(`docs/superpowers/plans/2026-12-10-bond-reserve-steps-0-1.md`, Tasks b.1-b.2).

**Files:**
- Create: `tests/helpers/pre-step6-bond.js` (CommonJS, like `tests/helpers/plan-households.js`: `module.exports = { PRE_STEP6_BOND }`,
  the four literals, frozen, with the comment "the bond settings before Step 6; a household recorded or picked at them pins them (bond
  reserve Step 6)"). `.mjs` helpers load it with `createRequire`. Not an import of `src/`.
- Modify: the failing tests found in Step 1.

- [ ] **Step 1: The trial.** Temporarily set the four new values in `defaults.js` (never committed). `npm run build`, then run every
  check **separately** (`npm test` stops at the first failed group): `npm run test:unit`, then each name from
  `node tests/npm_test.js --list` one by one, then `node tests/ui_scripts.js`. Save the failure lists to the scratchpad. Revert
  `defaults.js` (`git diff --stat` shows no `src/` change).
- [ ] **Step 2: Pin the shared helpers first**, spreading `PRE_STEP6_BOND` before each household's own fields
  (`{ ...PRE_STEP6_BOND, ...own }`, so a household at `bondYears: 5` keeps 5):
  `tests/unit/helpers/scan-grid.mjs` (`patchOf`, `GAP_CASES`); `tests/helpers/plan-households.js` (`PLAN_G58`, `ORDER_*`, `SPLIT_*`);
  `tests/helpers/engine-node.mjs` (`inputsOf`, ~line 135); `tests/unit/helpers/start-search-household.json` (the four literals);
  `draw-households.mjs`, `income-households.mjs`, `early-brokerage-households.mjs` (the scan pins all five per key already; pin the
  base for any other user).
- [ ] **Step 3: `tests/snapshot_scenarios.js`:** pin every US source object, not only the default scenarios: `US_R`, `D` in `usStd`
  (~line 44), `GUARD_CONV` (~281), `SPLIT_H1` (~340) and the history and Monte Carlo entries. Pin the trigger even where
  `bondYears: 0` (`'R bondYears0'`): it also decides when cash goes first. `node tests/snapshot.js` at the new trial defaults: no diff.
- [ ] **Step 4: `tests/legacy_state.js`**: the `'retired schedules'` case compares the migrated autosave with
  `window.__test_replaceState(clean)`, which is not migrated: add the four old literals to `clean`, with the pin comment.
- [ ] **Step 5: Pin by the spec's rule**, file by file, in the household's own patch with the helper's comment: a test that checks
  something other than the reserve pins the old values; a test whose subject is the default household's own figures is listed (file,
  test, figure) for Task 4, not pinned. Playwright: `setInput(page, '<key>', <old value>)` for each of the four where the scenario's
  inputs are set. Expect `tests/cliff_plan.js:461-466` (`__test_scenarioMetrics(raw(R) / raw(Q))`: the metrics now migrate, the replaced
  state does not): pin `R` and `Q`. Never change an expected figure.
- [ ] **Step 6: Prove the pins.** Set the new values again (not committed): every pinned test passes; only the listed tests and the
  baselines named in Task 4 fail. Revert.
- [ ] **Step 7:** `npm run test:unit` (Canada must not change), `npx vitest run --sequence.shuffle`, `npm test`,
  `npm run build && node tests/ui_scripts.js`: all pass at the old defaults, no baseline diff.
- [ ] **Step 8:** Commit: "Bond reserve Step 6: tests not about the reserve pin the pre-Step-6 bond settings".

---

### Task 4: the new defaults (commit 2 of the spec)

**Files:**
- Modify: `src/us/core/inputs/defaults.js:65,67,77,79` (the four values)
- Modify: `src/us/index.html` (badge V242; the tip sentence at the start of `#bondYears`'s `data-tip`; line ~128 the trigger's
  `<small>` "0: any year stocks fall (today's rule)" and "as before" in its tip, reworded so 0 is not "today's" rule)
- Modify: `src/us/core/cliff-plan/plan-fingerprint.js:47,70,72` (comments only: "away from its default (0)" → "away from 0")
- Modify: `tests/snapshot_scenarios.js` (one new US scenario `'std default bond reserve (Step 6)'` at the new defaults, no pins)
- Modify: the tests listed in Task 3 Step 5
- Modify: `README.md:68,71,140` (the starting reserve; the glide and the cap are on by default; "no … glide path unless you set")
- Modify: `docs/architecture/engine.md:250,253,267,287` ("the lifelong reserve stays the default", each "default 0 = off")
- Test: `tests/unit/us/bond-defaults-migration.test.js` (add cases)

- [ ] **Step 1: Failing tests.** "a new plan reads the new defaults": `normalizeState(null)` → 4, 5, 10, `'gross'`, 20; "a partial patch
  is not migrated": `w.setState({ ageA: 45 })` → 4, 5, 10, 20; "Reset's source": `defaults` has the four literals. Run → FAIL.
- [ ] **Step 2:** Change the four defaults; the tip sentence verbatim; the trigger's `<small>` and tip; the badge; the comments.
- [ ] **Step 3:** Suite → PASS. Each test listed in Task 3: update an expectation only if it is hand-computable from the default and the
  comment says so; a figure recorded from an engine run is pinned instead (rule 6). Record each case for the PR notes.
- [ ] **Step 4:** `npm run test:unit`, `npx vitest run --sequence.shuffle`: pass. `npm run build`; `node tests/golden.js`: pass, no
  expected-figure change. `node tests/snapshot.js`: only the new scenario differs (absent from the baseline). `node tests/legacy_state.js`:
  **no** hash moves (if one does, stop and report). `node tests/snapshot_ui.js`: `ui_us.json` moves (default figures, tip text, badge);
  list what moved.
- [ ] **Step 5:** README and engine.md as listed: a new US plan starts with 4 years of expenses in bonds, moved to stocks over 5 years,
  spent first when stocks are 10% below their peak, capped at 20% of savings; saved plans keep their settings. No "optimal" /
  "recommended".
- [ ] **Step 6:** Commit (baselines not yet updated): "US defaults: bond reserve 4 years, glide 5, trigger 10, cap 20 (Step 6, D6)
  (US V242)".

---

### Task 5: the note for an old save

**Files:**
- Create: `src/us/ui/inputs/bond-defaults-flag.js` (imports only `src/us/storage-key.js`; no other import, so `normalize-state.js` stays
  out of the UI cycle and a Vitest world does not load the UI)
- Create: `src/us/ui/inputs/bond-defaults-note.js` (the note's sync and wiring)
- Modify: `src/us/ui/inputs/normalize-state.js` (calls the flag module when `opts.save && opts.plan`)
- Modify: `src/us/index.html` (the markup, inside the assets group directly above the `#bondYears` field)
- Modify: `src/us/ui/results/render.js` (call the sync beside the `#bondNowGroup` block, ~line 144)
- Modify: `src/us/main.js` (call `wireBondDefaultsNote()` once in the IIFE, beside the other input wiring)
- Create: `test_bond_defaults_note.js` (root Playwright script)

**Interfaces:**
- `bond-defaults-flag.js`: `export let bondNoteKeys` (initialized at load from `localStorage[storageKey + '.bondDefaultsNote']`, a JSON
  array of key names, `[]` when absent or invalid; mark the initializer `// load-time:`), `export function assignBondNoteKeys(keys)`
  (sets it and persists it; `[]` removes the item; storage errors ignored).
- `normalizeState(raw, { save: true, plan })`: `plan === 'load'` (a scenario becomes the plan) calls
  `assignBondNoteKeys(bondKeysLacking(raw))`; `plan === 'boot'` calls it only when that list is non-empty (after the first autosave the
  save is complete; the persisted list keeps the offer, Review Focus 2). Computed on the raw input, before the migration.
- `bond-defaults-note.js`: `syncBondDefaultsNote(s)` and `wireBondDefaultsNote()`.

Behavior:
- **Shown** when `bondNoteKeys` is non-empty, every listed key in `s` still holds its `PRE_STEP6_BOND` value and differs from
  `defaults`, and no market scenario or move preview is active (`scenarioSnapshot`, `movePreview`). While a preview is active it is
  hidden and the list is kept. Otherwise (the user changed one of those values, Reset, Use, Keep) the sync clears the list.
- **Text:** "New plans now start with a different bond reserve: [shape]. Your plan keeps its own." The shape is built from `defaults`:
  "4 years of expenses, moved to stocks over 5 years, spent first when stocks are 10% below their peak, capped at 20% of savings". When
  `s.storedPlan` or an applied history plan is present, add: "Using it marks your applied plan as made for other inputs."
- **Use the new defaults** (`#bondDefaultsUse`): one `applyEdit('Use the new bond reserve defaults', (s) => { each listed key from
  defaults }, { toast: true })`, then sync controls, render, `saveInputs()`. Only the listed keys change: an explicit `bondYears` of 3 in
  a save that lacked the trigger keeps its 3. Undo restores the values (the list was cleared, so the note does not return).
- **Keep mine** (`#bondDefaultsKeep`): clear the list and hide the note. No state write: the state already holds the values
  explicitly and the autosave has written them.
- Imports: no note (the owner's decision, below).

- [ ] **Step 1: Write `test_bond_defaults_note.js`** (exit 1 on failure; locator waits, no fixed sleeps; `__test_flushRender()` before
  reading). Synthetic saves injected into `localStorage` before load. Cases:
  - Old autosave (no bond keys): 2 / 0 / 0 / 0; the note is visible.
  - **Reload without choosing:** the note is still visible (Review Focus 2).
  - **Use the new defaults**: 4 / 5 / 10 / 20; note hidden; a toast; Undo restores 2 / 0 / 0 / 0.
  - **Keep mine**, then reload: 2 / 0 / 0 / 0, no note.
  - Partial save (`bondYears: 3`, `bondGlideYears: 0`, no trigger or cap): 3 / 0 / 0 / 0, note visible; Use → 3 / 0 / 10 / 20.
  - Explicit save (all four keys at the old values): no note.
  - Reset: 4 / 5 / 10 / 20, no note.
  - A market scenario turned on with the note pending: the note is hidden; turned off: shown again.
  - Scenario comparison of a stored old scenario: the comparison renders; the note's state does not change.
  - An imported old file (no bond keys), then opened: 2 / 0 / 0 / 0, no note.
  - Mobile 390×844 with the note shown: `scrollWidth > clientWidth` is false.
- [ ] **Step 2:** `npm run build && node test_bond_defaults_note.js` → FAIL.
- [ ] **Step 3:** Implement; `npm run analyze`.
- [ ] **Step 4:** `node test_bond_defaults_note.js` → PASS; `npm test` guards (`ui_cycles`, `closure_names`, `state_writes`, the module
  map) pass, only the pending baselines fail; `node tests/ui_scripts.js` → all pass (runtime state-write check included).
- [ ] **Step 5:** Commit: "Bond reserve Step 6: the note offering an old save the new defaults (US)".

---

### Task 6: the measurement reproduced, the bench, the docs

**Files:**
- Modify: `docs/architecture/engine.md` ("The bond reserve": the US defaults and why), `docs/architecture/inputs-and-ui.md` (the
  migration, `save` / `plan`, the guard, the note and its persisted list), `docs/architecture/test-inventory.md`
  (`normalize_state_sites.js`, `test_bond_defaults_note.js`, `tests/helpers/pre-step6-bond.js`), `docs/reference.md` (new section
  "Bond reserve Step 6 (PR 1): the US defaults"), `docs/roadmap.md` (Step 6 PR 1 done; PR 2 next)

- [ ] **Step 1: AC1 and AC3.** `node <notes>/step6-scratch/run-all.mjs <worktree> --out out-ac3 --keys 0g0,2g0,4g5t10-c20` (31 sources).
  Compare every `--summary-defaults` field: `0g0` and `4g5t10-c20` with `out-checks/`, `2g0` with `out/`. Expected identical (the scan
  pins all five settings). Any difference: stop and report.
- [ ] **Step 2: The bench.** A `git worktree` of `main`, built; `node tests/bench_runs_interleaved.js --base <main tree> --warm-analysis`;
  record both medians and the change (the default plan now runs the glide, the trigger and the cap).
- [ ] **Step 3: `docs/reference.md`:** D1-D6 briefly; the full run's tables and the checks (copied from the spec's "The measurement");
  what moved (`ui_us.json`, the default-household tests from Task 4) and what did not (`legacy_state.json`, golden, `us.json` but the
  new scenario); the note's behavior; the bench; that the scripts built on the defaults (`tests/yardstick.mjs`, `plan_mult_table.js`,
  `bench_*`) now measure the new reserve, so earlier recorded figures are not comparable; the countries' builder and checksums.
- [ ] **Step 4:** The topic files and the roadmap; `node tests/doc_paths.js` passes.
- [ ] **Step 5:** Commit: "Bond reserve Step 6 PR 1: measurement reproduced, bench, docs".

---

### Task 7: verification and the owner's OK

- [ ] `npm test` and `npm run test:ui`: pass except the pending baselines (`ui_us.json`, the new `us.json` scenario); the snapshot diffs
  contain only those.
- [ ] Ask the owner for the snapshot OK (what moved and why). On OK: `npm run snapshot:update`; confirm `legacy_state.json`,
  `canada.json` and `ui_canada.json` unchanged and `us.json` gains only the new scenario; commit "Snapshots: the US defaults at the
  Step 6 reserve (owner OK)"; `npm test` again: all pass.
- [ ] Opus final review of the branch against the spec and this plan.
- [ ] Report to the owner: AC1-AC4, the bench, the pinned and updated tests, the plan's calls. Wait for the go before any push or PR.

---

## The plan's calls (the owner checks these)

- The note offers and sets only the keys the save lacked; "Use the new defaults" never overwrites a value the user saved.
- "Keep mine" writes no state (the spec said `record: false` writes; the values are already explicit and autosaved).
- The offer persists in its own storage key until the user chooses, changes one of those values, or resets.
- A save's junk bond value (`null`, `''`, text) counts as lacking and reads the old value.

## Decided by the owner (2026-12-14)

- **Importing an old exported file: no note.** An import is converted when it is added to the scenario list (`scenarios.js:71`), so
  opening it later finds every key present: it keeps its old values and shows no note (an import adds a scenario, not the plan). This
  narrows the spec's AC2 ("an imported file ... shows the note"): the UI script checks that an imported old file loads with the old
  values and no note.
