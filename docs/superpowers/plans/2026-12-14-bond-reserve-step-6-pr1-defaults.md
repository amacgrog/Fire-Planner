# Bond reserve Step 6, PR 1: the US defaults — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new US plan (and Reset) starts with the bond reserve the measurement chose (D6), while every saved plan keeps reading the
values it was made with, and an old save is offered the new shape in a short note.

**Architecture:** Four defaults change in `src/us/core/inputs/defaults.js`. A save migration fills the four keys with their pre-Step-6
values when a loaded save lacks them; it runs only on the load paths, through a second argument to the existing `normalizeState`
seam (`{ save: true }`), so no Canada file changes. Tests that exist to check something else pin the old values first (commit 1, all
green, nothing moves), then the defaults change (commit 2). The note is a small US UI module fed by a flag the plan-load paths set.

**Tech Stack:** plain ES modules under `src/`, esbuild build, Vitest (`tests/unit/`), Playwright (root `test_*.js`, `tests/*.js`),
plain-Node guards.

**Spec:** `docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md` (D1-D6, "PR 1: the US defaults", "What the
build changes", "PR 1 acceptance criteria", "The checks at the pick"). Read the spec's PR 1 section and `CLAUDE.md` before any task.

## Global Constraints

- The new US defaults (D6): `bondYears` 4, `bondGlideYears` 5, `bondDrawdownPct` 10, `bondSizing` `'gross'` (unchanged), `bondCapPct` 20.
- The pre-Step-6 values (the migration's and the pins'): `bondYears` 2, `bondGlideYears` 0, `bondDrawdownPct` 0, `bondCapPct` 0
  (`bondSizing` `'gross'` is the default before and after, so it is neither migrated nor pinned).
- D2: a saved plan never moves. Only an **absent** key reads the old value; a present value (including one equal to the new default)
  is kept. A new plan, Reset and a test's `w.setState` partial patch get the new defaults.
- No Canada file changes (D4); Canada's badge stays V111. US badge V241 → **V242** (`src/us/index.html` `<h1>`).
- Synthetic households only; never the owner's figures (public repo).
- Never run `npm run snapshot:update`, `node tests/snapshot.js --update` or `node tests/legacy_state.js --update` without the owner's OK
  (asked once, with the go). `legacy_state.json` and `us.json` must not move except `us.json`'s one new scenario (Task 4).
- A bug found in `src/` is reported, not fixed in passing (CLAUDE.md rule 7).
- Exact comparisons only; never re-record a literal from an engine run (CLAUDE.md, Vitest rules 2 and 6).
- Copy (verbatim, from the spec): the tip sentence "New plans start with this reserve because it held up across market history,
  other countries' markets and simulations. It is a general starting point, not fitted to your plan." Never "optimal", "best for
  you" or "recommended".
- No push and no PR without the owner's go.

## Review Focus

1. **A save from V238-V241 with explicit old values** (`bondGlideYears: 0` present): must keep them and show no note. Pinned in Task 2
   (Vitest "explicit values kept") and Task 5 (UI script, "explicit save: no note").
2. **A save with some keys and not others** (a V239 save has `bondGlideYears` but no `bondDrawdownPct` / `bondCapPct`): only the absent
   keys read old values. Pinned in Task 2 (Vitest "partial save").
3. **A stored cliff plan or history plan in an old save:** its fingerprint (`madeFor`) must stay fresh after load, since the migrated
   values equal what it was made for. Pinned by `tests/legacy_state.js` not moving (Task 4) and a Vitest case in Task 2 comparing
   `planFingerprintJson(normalizeState(save, { save: true }))` with the same save given the old values explicitly.
4. **A future load site that forgets `{ save: true }`:** caught by the guard (Task 2).
5. **The scenario comparison** must not set the note: a stored old scenario compared side by side shows its own old-value figures and no
   note. Pinned in Task 5 (UI script: compare an old scenario, no note).

---

### Task 1: the countries' data, reproducible (measurement tooling)

The 18 stretch files the measurement used were built in Step 3's scratch from the JST Macrohistory Database R6 (`JSTdatasetR6.dta`,
CC BY-NC-SA 4.0); the converter was not kept. The spec requires a committed script that rebuilds them, with checksums. The data
stays out of the repository.

**Files:**
- Create: `scripts/measurement/jst_stretches.py` (Python 3 with pandas; measurement only, not in `npm test`: the repository has no
  Stata reader in Node, and this is a one-off conversion)
- Create: `scripts/measurement/jst_stretches.sha256` (the source file's and each output file's SHA-256)
- Modify: `docs/architecture/test-inventory.md` (an entry beside `history_draw_scan.mjs`'s `--hist`)

**Interfaces:**
- Produces: `python scripts/measurement/jst_stretches.py JSTdatasetR6.dta OUT_DIR [--check]` writes `OUT_DIR/<Country>_<first>-<last>.json`,
  each a JSON array of rows `[year, equityTotalReturnPct, inflationPct, bondTotalReturnPct, priorYearLongRatePct]` (the shape the scan's
  `--hist` reads; match `HIST`'s row shape), one file per unbroken stretch of 50+ years with all four series. `--check` compares
  against `jst_stretches.sha256` and exits 1 on any difference.

- [ ] **Step 1:** Read the spec's "Other countries' history" in `docs/superpowers/specs/2026-12-13-bond-reserve-step-3-trigger-design.md`
  (series, stretches, prior-year rate) and the existing files in the notes folder
  (`side-session-notes/local_602fb7cb-.../step6-scratch/jst-hist/`, 18 files; source `.dta` at
  `D:\Users\Alex\AppData\Local\Temp\claude\s\235524230018\scratchpad\jst-data\JSTdatasetR6.dta`). Work out from the files the JST
  columns used (`eq_tr`, `bond_tr`, CPI inflation from `cpi`, `ltrate`), the units and the rounding per column.
- [ ] **Step 2:** Write the script; run it into a scratch directory; compare every output byte for byte with the 18 existing files.
  Expected: all 18 identical, no extra files (Canada and Ireland have no stretch). If any file cannot be matched exactly, stop and
  report the difference; do not change the measured files.
- [ ] **Step 3:** Write `jst_stretches.sha256` (source + 18 files) and confirm `--check` passes and fails on a one-byte edit of a copy.
- [ ] **Step 4:** Test-inventory entry: what the script does, the licence, that the data is not in the repository, `--check`.
- [ ] **Step 5:** Commit: "Bond reserve Step 6: the countries' stretch builder (JST R6, measurement only)".

---

### Task 2: the save migration and its guard (no behavior change yet)

**Files:**
- Create: `src/us/core/inputs/bond-defaults-migration.js`
- Modify: `src/us/ui/inputs/normalize-state.js:15` (second parameter)
- Modify: `src/shared/ui/plans/saved-plan.js:51`, `src/shared/ui/plans/scenarios.js:43`, `:71`,
  `src/shared/ui/plans/scenario-comparison.js:14`, `:36`
- Create: `tests/normalize_state_sites.js` (plain Node guard; add to the guards group in `tests/npm_test.js`)
- Test: `tests/unit/us/bond-defaults-migration.test.js`

**Interfaces:**
- Produces (core, DOM-free, line-1 purpose comment):
  - `export const PRE_STEP6_BOND = Object.freeze({ bondYears: 2, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 })`
  - `export function migrateSaveBondDefaults(raw)`: `raw` not a plain object → returned as is; else a shallow copy with each
    `PRE_STEP6_BOND` key that is **absent** (`!(key in raw)`) set to its old value. Never writes `raw`.
  - `export function saveLacksBondDefaults(raw)`: true when `raw` is a plain object missing at least one `PRE_STEP6_BOND` key.
- Produces (US seam): `normalizeState(raw, opts = {})`; `opts.save === true` runs `migrateSaveBondDefaults(raw)` first. `opts.plan`
  is accepted here and used in Task 5 (the note); Task 2 only passes it.
- Load sites: `saved-plan.js:51` and `scenarios.js:43` (they make the result the current plan) pass `{ save: true, plan: true }`;
  `scenarios.js:71` (file import into the list) and `scenario-comparison.js:14`, `:36` pass `{ save: true }`. Canada's
  `normalizeState(raw)` ignores the argument (no Canada file change).

- [ ] **Step 1: Write the failing Vitest suite** `tests/unit/us/bond-defaults-migration.test.js` (through `world()`, `load` the two
  modules; `toStrictEqual` / `toBe` only). Cases, with literal expectations:
  - "save without the keys reads the old values": `normalizeState({ ageA: 40 }, { save: true })` → `bondYears` 2, `bondGlideYears` 0,
    `bondDrawdownPct` 0, `bondCapPct` 0.
  - "explicit values kept": a save with `bondYears: 3, bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0` and one with
    `bondYears: 4, bondGlideYears: 5, bondDrawdownPct: 10, bondCapPct: 20` each come back unchanged.
  - "partial save": `{ bondGlideYears: 7 }` → glide 7, trigger 0, cap 0, years 2.
  - "no option, no migration": `migrateSaveBondDefaults` is not applied by `normalizeState({ ageA: 40 })`: its four values equal
    `defaults`' four (read `defaults` from the world; this is the line that moves meaning in Task 4).
  - "raw not written": the input object has no new keys afterwards; `migrateSaveBondDefaults(null)` is `null`.
  - "the fingerprint stays fresh": `planFingerprintJson(normalizeState(save, { save: true }))` equals
    `planFingerprintJson(normalizeState({ ...save, ...PRE_STEP6_BOND }))` for a save with no bond keys.
  - `saveLacksBondDefaults`: true for `{}` and `{ bondGlideYears: 0, bondDrawdownPct: 0, bondCapPct: 0 }` (no `bondYears`), false when all
    four are present, false for `null`.
- [ ] **Step 2:** `npx vitest run tests/unit/us/bond-defaults-migration.test.js` → FAIL (module not found).
- [ ] **Step 3:** Implement the module and the `normalizeState` option; change the five load sites as listed.
- [ ] **Step 4:** Write `tests/normalize_state_sites.js`: scan every `.js` under `src/` for `normalizeState(` calls (skip comments and the
  two declarations); each must pass `{ save: true` or be on an exception list keyed by file and a snippet of the call, each with its
  reason: `src/us/main.js` (`normalizeState(null)`: a new plan), `src/canada/main.js` (same), `src/shared/ui/install-test-hooks.js`
  and `src/us/ui/install-test-hooks.js` (test hooks: bare patches), `src/shared/ui/plans/move-preview.js` and
  `market-scenario-mode.js` (normalize the current state), `src/shared/ui/results/guidance-answers.js:122`,
  `src/us/ui/results/country-answers.js:17`, `src/us/ui/results/plan-optimizer.js:69` and `:360` (the current state with a patch).
  It also fails when an exception no longer matches a call (stale list). Prove it fails: temporarily drop the option at
  `scenarios.js:71`, run, expect exit 1 naming that line; restore.
- [ ] **Step 5:** `npx vitest run tests/unit/us/bond-defaults-migration.test.js` → PASS; `node tests/normalize_state_sites.js` → pass;
  `npm run analyze` (new module); `npm test` → all pass, no baseline moves (the defaults still equal the old values).
- [ ] **Step 6:** Commit: "Bond reserve Step 6: the save migration on the load paths, and its guard".

---

### Task 3: pin the old bond settings where a test is not about the reserve (commit 1 of the spec)

The defaults do not change in this commit; everything stays green and no baseline moves (AC1). This follows PR 0b's method
(`docs/superpowers/plans/2026-12-10-bond-reserve-steps-0-1.md`, Tasks b.1-b.2).

**Files:**
- Create: `tests/unit/helpers/pre-step6-bond.js` exporting `PRE_STEP6_BOND` (the same four literals; a test helper, not an import of
  `src/`), with the comment "the bond settings before Step 6; a household recorded or picked at them pins them (bond reserve Step 6)".
- Modify: whichever tests fail in Step 1 below (Vitest suites, `tests/unit/helpers/scan-grid.mjs` and the other shared household
  helpers, `tests/golden.js`, `tests/snapshot_scenarios.js`, plain-Node checks, root `test_*.js`).

- [ ] **Step 1: The trial.** Temporarily set the four new values in `defaults.js` (do not commit). Run `npm run test:unit:us`, then
  `npm run build` and `npm test`, then `node tests/ui_scripts.js`; save each failure list to the scratchpad. Revert `defaults.js`
  (`git diff --stat` shows no `src/` change).
- [ ] **Step 2: Pin the shared helpers first** (`scan-grid.mjs` `patchOf` and `GAP_CASES`, any helper that builds households on the
  defaults): spread `PRE_STEP6_BOND` before the household's own fields (`{ ...PRE_STEP6_BOND, ...own }`), so a household already at
  `bondYears: 5` keeps its 5.
- [ ] **Step 3: Pin by the spec's rule**, file by file, in the household's own patch with the helper's comment: a test that exists to
  check something other than the reserve pins the old values; a test whose subject is the default household's own figures is
  listed (file, test, figure) for Task 4, not pinned. Playwright: `setInput(page, '<key>', <old value>)` for each of the four where the
  scenario's inputs are set. `tests/snapshot_scenarios.js`: `US_R` and every US default scenario get the four old values (O7: all
  pinned). Never change an expected figure.
- [ ] **Step 4: Prove the pins.** Set the new values in `defaults.js` again (not committed): every pinned test now passes; only the
  tests listed in Step 3 and the baselines named in Task 4 fail. Revert.
- [ ] **Step 5:** `npm run test:unit` (both projects; Canada must not change), `npx vitest run --sequence.shuffle`, `npm test`,
  `npm run build && node tests/ui_scripts.js`: all pass at the old defaults, no baseline diff.
- [ ] **Step 6:** Commit: "Bond reserve Step 6: tests not about the reserve pin the pre-Step-6 bond settings".

---

### Task 4: the new defaults (commit 2 of the spec)

**Files:**
- Modify: `src/us/core/inputs/defaults.js:65,67,77,79` (the four values)
- Modify: `src/us/index.html` (badge V242; the tip sentence at the start of `#bondYears`'s `data-tip`)
- Modify: `tests/snapshot_scenarios.js` (one new US scenario at the new defaults: `'std default bond reserve (Step 6)'`, no bond pins)
- Modify: the tests listed in Task 3 Step 3 (default-household figures)
- Modify: `README.md` (the bond reserve line names the new starting reserve)
- Test: `tests/unit/us/bond-defaults-migration.test.js` (add cases)

- [ ] **Step 1: Failing tests.** Add: "a new plan reads the new defaults": `normalizeState(null)` → 4, 5, 10, `'gross'`, 20; "a partial
  patch is not migrated": `w.setState({ ageA: 45 })` then the state reads 4, 5, 10, 20; "Reset's source": `defaults` has the four
  values (literals). Run → FAIL.
- [ ] **Step 2:** Change the four defaults; add the tip sentence verbatim; bump the badge.
- [ ] **Step 3:** The migration suite → PASS. For each test listed in Task 3 Step 3: read it; update an expectation only if it is
  hand-computable from the default and the comment says so; a figure recorded from an engine run is pinned instead (rule 6). Record
  each case for the PR notes.
- [ ] **Step 4:** `npm run test:unit`, `npx vitest run --sequence.shuffle`: pass. `npm run build`, `node tests/golden.js`: pass with no
  expected-figure change. `node tests/snapshot.js`: the only difference is the new scenario (missing from the baseline).
  `node tests/legacy_state.js`: **no** US or Canada hash moves (every case loads as an autosave and is migrated); if one moves, stop
  and report. `node tests/snapshot_ui.js`: `ui_us.json` moves (the default household's figures, the tip text, the badge); list what moved.
- [ ] **Step 5:** `README.md`: in the bond reserve line, say a new plan starts with 4 years of expenses in bonds moved to stocks over
  5 years, spent first when stocks are 10% below their peak, capped at 20% of savings, and that saved plans keep their settings.
  No "optimal" / "recommended".
- [ ] **Step 6:** Commit (baselines not yet updated): "US defaults: bond reserve 4 years, glide 5, trigger 10, cap 20 (Step 6, D6)
  (US V242)". The owner's OK for `ui_us.json` and the new `us.json` scenario is asked in Task 7.

---

### Task 5: the note for an old save

**Files:**
- Create: `src/us/ui/inputs/bond-defaults-note.js` (line-1 purpose comment; `npm run analyze`)
- Modify: `src/us/ui/inputs/normalize-state.js` (set the flag when `opts.save && opts.plan`)
- Modify: `src/us/index.html` (the note's markup, inside the assets group directly above the `#bondYears` field)
- Modify: `src/us/ui/results/render.js` (call the sync beside the `#bondNowGroup` block, ~line 144)
- Modify: `src/us/main.js` (call the wiring function once, in the IIFE, beside the other input wiring)
- Create: `test_bond_defaults_note.js` (root Playwright script)

**Interfaces:**
- `bond-defaults-note.js` exports: `let bondDefaultsNotePending = false` (live import); `assignBondDefaultsNotePending(v)`;
  `syncBondDefaultsNote(s)` (shows `#bondDefaultsNote` iff pending, and `s`'s four values equal `PRE_STEP6_BOND`'s, and they differ
  from `defaults`' four; otherwise hides it); `wireBondDefaultsNote()`.
- `normalizeState(raw, { save: true, plan: true })` calls `assignBondDefaultsNotePending(saveLacksBondDefaults(raw))` (on the raw
  input, before the migration). Other calls leave the flag alone, so the comparison and the import never set it (Review Focus 5).

Behavior (the plan's calls, within the spec): the flag lives for the page session. **Use the new defaults**: one
`applyEdit('Use the new bond reserve defaults', (s) => { the four keys from defaults }, { toast: true })`, then sync controls, render,
`saveInputs()`. Undo restores the old values, and the note shows again (the plan is back to the migrated one). **Keep mine**: clear the
flag, hide the note, `saveInputs()`: the autosave then writes the four keys explicitly, so the next load does not migrate and the
note does not return. No state write is needed (spec's "writes the old values with `record: false`": the state already holds them
explicitly; only the save lacked them). Reset brings the new defaults, so the sync hides the note. Any other edit autosaves the
explicit keys too, so an ignored note is shown until the plan is next saved (said in the PR notes). An imported file's scenarios are
normalized when imported, so loading one later shows its old values without the note (a deviation from the spec's AC2 wording
"an imported file ... shows the note"; flagged for the plan review).

Markup: a `div#bondDefaultsNote` (hidden by default; reuse an existing sidebar note style, no new CSS unless none fits) with the text
"New plans now start with a different bond reserve: 4 years of expenses, moved to stocks over 5 years, spent first when stocks are
10% below their peak, capped at 20% of savings. Your plan keeps its own." and two buttons, `#bondDefaultsUse` "Use the new defaults"
and `#bondDefaultsKeep` "Keep mine". The shape sentence is built from `defaults` (not hard-coded), so a later default change
updates it.

- [ ] **Step 1: Write `test_bond_defaults_note.js`** (exit 1 on failure; locator waits, no fixed sleeps; `__test_flushRender()` before
  reading). Cases:
  - Old autosave (a synthetic state with no bond keys, injected into `localStorage` before load): `bondYears`, glide, trigger and
    cap read 2 / 0 / 0 / 0; the note is visible.
  - **Use the new defaults**: fields 4 / 5 / 10 / 20; note hidden; a toast; `__test_undo()` (or the Undo control) restores 2 / 0 / 0 / 0.
  - Reload after **Keep mine**: values 2 / 0 / 0 / 0, no note.
  - Explicit save (all four keys present at the old values): no note.
  - Reset: values 4 / 5 / 10 / 20, no note.
  - Scenario comparison of a stored old scenario: no note appears, the comparison renders.
  - Mobile width 390×844: `scrollWidth > clientWidth` is false with the note shown.
- [ ] **Step 2:** `npm run build && node test_bond_defaults_note.js` → FAIL (no note).
- [ ] **Step 3:** Implement the module, the markup, the flag in `normalizeState`, the render call and the wiring.
- [ ] **Step 4:** `npm run build && node test_bond_defaults_note.js` → PASS; `npm test` (guards: `ui_cycles`, `closure_names`,
  `state_writes`, the module map) pass except the baselines pending the owner's OK; `node tests/ui_scripts.js` → all pass (the runtime
  state-write check included).
- [ ] **Step 5:** Commit: "Bond reserve Step 6: the note offering an old save the new defaults (US)".

---

### Task 6: the measurement reproduced, the bench, the docs

**Files:**
- Modify: `docs/architecture/engine.md` ("The bond reserve": the US defaults and why, in two lines)
- Modify: `docs/architecture/inputs-and-ui.md` (the migration, `{ save: true }` / `plan`, the guard, the note)
- Modify: `docs/architecture/test-inventory.md` (`normalize_state_sites.js`, `test_bond_defaults_note.js`)
- Modify: `docs/reference.md` (new section "Bond reserve Step 6 (PR 1): the US defaults")
- Modify: `docs/roadmap.md` (Step 6 PR 1 done; PR 2 next)

- [ ] **Step 1: AC3.** Re-run the scan at the chosen default on every source with the notes folder's runner:
  `node <notes>/step6-scratch/run-all.mjs <worktree> --out out-ac3 --keys 0g0,4g5t10-c20`, then compare each source's `4g5t10-c20` and
  `0g0` figures with `out-checks/` (every field of `--summary-defaults` equal). Expected: identical on all 32 sources (the scan pins
  all five settings, so the default change cannot move it). Any difference: stop and report.
- [ ] **Step 2: The bench.** A `git worktree` of `main` built in its own folder; `node tests/bench_runs_interleaved.js --base <main tree>
  --warm-analysis`; record both medians and the change for the PR (the default plan now runs the glide, the trigger and the cap).
- [ ] **Step 3: `docs/reference.md`**: the decision table D1-D6 in one paragraph each at most; the full run's tables and the checks
  (copied from the spec's "The measurement", not re-derived); what moved (`ui_us.json`, the default-household tests listed in Task 4)
  and what did not (`legacy_state.json`, golden, `us.json` but the new scenario); the note's behavior; the bench; that the measuring
  scripts built on the defaults (`tests/yardstick.mjs`, `plan_mult_table.js`, `bench_*`) now measure the new reserve, so their earlier
  recorded figures are not comparable; the countries' builder and checksums.
- [ ] **Step 4:** The topic files and the roadmap as listed. `node tests/doc_paths.js` passes.
- [ ] **Step 5:** Commit: "Bond reserve Step 6 PR 1: measurement reproduced, bench, docs".

---

### Task 7: verification and the owner's OK

- [ ] `npm test` and `npm run test:ui`: pass except the two pending baselines (`ui_us.json`, the new `us.json` scenario). Check that the
  snapshot diffs contain only those.
- [ ] Ask the owner for the snapshot OK (what moved and why, from Task 4 Step 4). On OK: `npm run snapshot:update`; confirm
  `legacy_state.json` and `canada.json` / `ui_canada.json` unchanged and `us.json` gains only the new scenario; commit
  "Snapshots: the US defaults at the Step 6 reserve (owner OK)". Run `npm test` again: all pass.
- [ ] Opus final review of the branch against the spec and this plan.
- [ ] Report to the owner: AC1-AC4, the bench, the pinned and updated tests, the deviations (Keep mine, the import). Wait for the go
  before any push or PR.
