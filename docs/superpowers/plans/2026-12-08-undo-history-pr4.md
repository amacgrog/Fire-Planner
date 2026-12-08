# Undo history PR 4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish roadmap item 6: after this PR only `src/shared/core/edits.js` writes `state` (plus the two `main.js` start-up
lines). The clamps take the state they are given, the MCP tool records one labelled entry per call, the scenario comparison and
the test hooks' save-and-restore use `withTemporaryState`, the start-up load uses `swapState`, the root UI scripts write through a
test hook that calls `applyEdit` with `record: false`, and the runtime state-writes check fails a UI script instead of reporting.

**Architecture:** PR 1's API in `src/shared/core/edits.js` is used as it is; the one change to the module is the runtime check's
report turning into a `console.error` plus a throw (Task 5). Writers move their writes into an `applyEdit` `fn` or a
`withTemporaryState` scope; clamps become functions of the state argument they already receive. The root UI scripts stop
writing the live state through `window.__test_getState()` and call a new hook `window.__test_editState(fn)`
(`applyEdit('Test edit', fn, { record: false })`). The runner (`tests/ui_scripts.js`) fails a script whose page wrote outside
`applyEdit`.

**Review round 1 (Opus, 2026-12-08):** applied: the start-up check is Task 4 Step 1's report run (a throw experiment at Task 3 would
fail on the scripts' own writes) plus a Canada saved-plan case; Task 5 rewrites the three report-mode Vitest cases; the MCP label uses
an exported `planStartEditLabel` for plan start keys and the tests assert exact labels; the comparison case draws inside the open
entry; `writeOutside` is the only direct write on opted-out pages; a Canada clamp case; `tests/ui_scripts.js`'s top level moves under
`require.main`; an MCP call with nothing accepted returns before `applyEdit`; `onSet` / `onRemove` gain `s` only in the loans spec;
the CLAUDE.md wording scoped to the root scripts; the `edits.js` comments.

**Review round 2 (Fable, 2026-12-08):** applied: `tests/unit/us/other-assets-ui.test.js` passes the state to the loan hooks (it calls
them with the old arity); the comparison case starts from a saved scenario with no typed edit; the preload and runner fail closed (a
missing or unreadable writes file fails the script); the backstop proof swallows the page's throw so it proves the exit-0 path; the
MCP clamp case asserts its label; the MCP retire-age clamps no longer run on a call that accepts nothing (accepted, documented); the
Vitest clamp cases seed the store; more verify scripts; the open-entry blindness stays after Task 5 (only the dedup goes); the
`__test_withState` swap documented; an MCP call during a preview lands in the preview's history (documented).

**Tech Stack:** Plain ES modules bundled by esbuild; Vitest; Playwright UI scripts at the repo root; plain-Node structural guards.

**Spec:** `docs/superpowers/specs/2026-12-07-undo-history-design.md` (approved 2026-12-07): "The PRs" (PR 4), "Writer inventory",
"Ordering traps" (3, 4, 5), "The guards". PR 1's plan (`docs/superpowers/plans/2026-12-07-undo-history-pr1.md`) gives the edit
module's semantics; PR 3's notes in `docs/reference.md` ("Undo history, PR 3 of 4") list what was left for this PR.

**Base:** this branch is cut from PR 3's branch (`claude/undo-history-pr3-e36e34`, amacgrog/Fire-Planner#156, open, stacked on
#155). Open the PR against PR 3's branch while #155 and #156 are open; retarget to `main` as they merge.

## Global Constraints

- PR 1's API is not changed (no new export, no new parameter, no changed semantics) except Task 5's check mode. If a task seems to
  need more, stop and report it.
- No engine, golden, row, `tests/snapshot.js` or `tests/snapshot_ui.js` baseline change. No render-timing change: every caller keeps
  its `syncControls` / `render()` / `saveInputs()` calls, after the `applyEdit`.
- `applyEdit` neither renders nor autosaves. No DOM event, focus move or render inside an `fn` or a `withTemporaryState` scope that
  could move focus (a blur would call `closeEdit`, which throws inside `withTemporaryState`).
- Inside `withTemporaryState` only `applyEdit(..., { record: false })` is allowed; never put `endGroup()` / `closeEdit()` in a
  `finally` that can run inside one.
- The final `tests/state-writes.json` is exactly `{ "src/canada/main.js": 1, "src/us/main.js": 1 }` (spec: "the list holds only
  edits.js, store.js and the two main.js start-up calls"; `edits.js` and `store.js` are exempt in the guard).
- `tests/state-writes.json` is lowered in the task that moves each writer; `node tests/state_writes.js` passes after every task.
- MCP label: one changed key → `Assistant changed: <fieldEditLabel text>` (`<name>: <old> → <new>`); several →
  `Assistant changed: <name 1>, <name 2>, <name 3>` plus ` and <n> more` past three; names by `fieldName(key)`, in the tool's
  write order (fields in `MCP_FIELDS` order, then the plan start keys in `planStartKeys()` order); a call that changes nothing
  records nothing. No toast.
- The runtime check's message prefix stays `state written outside applyEdit: ` (the preload and the runner match it).
- Version badges: US `V228` → `V229`, Canada `V110` → `V111` (re-check the base and bump by one from what it holds).
- Project rules from CLAUDE.md: two-space module indentation, `npm run analyze` when an export or a purpose line changes, Playwright
  cases avoid fixed waits, a test that dispatches `input` and reads a render calls `__test_flushRender()` first. Never commit the
  owner's real scenario figures (public repo): test values are made up.

## Review Focus

1. **An MCP call while a typed field's entry is open** (the person typed in `#spending`, no `change` yet, then the assistant sets
   `returnRate`). The MCP edit is not a merge, so it closes the field entry first: two entries, the MCP one newest; one undo takes back
   only the assistant's change and keeps the typing. Test: Task 2 `US: an MCP call while typing is its own entry`.
2. **An MCP call that changes nothing** (every value rejected, or each equal to the current one): no entry, Undo stays as it was.
   Test: Task 2 `US: an MCP call that changes nothing records nothing`.
3. **The scenario comparison drawn while a field entry is open** (a saved scenario ticked for comparison, then typing in a field: the
   light render draws the comparison inside the typing). `withTemporaryState` absorbs nothing while an entry is open and restores the
   same object, so the typing is still one entry and the live state object is unchanged. Test: Task 3 `US: typing with a comparison
   shown is one entry`.
4. **A returning visitor's page** (a saved plan in `localStorage`): the history starts empty, the first render records no "Other
   changes", Undo is disabled. Test: Task 3 `US: a saved plan loads with an empty history`.
5. **A root script that writes the live state through `__test_getState()`** after this PR: the page throws at the next render or
   edit-module call and the runner marks the script FAIL naming the keys, even when the script itself exits 0. Test: Task 5
   `tests/ui_scripts.js` self-check `state_writes_runner` (below).

---

### Task 1: Clamps and registry hooks take the state

**Files:**
- Modify: `src/shared/core/inputs/clamps.js` (`clampRetireAgeA(s)`, `clampRetireAgeB(s)`; no store import; purpose line: "Input clamps
  run by the field registries' onInput hooks (each writes the state it is given)")
- Modify: `src/canada/core/inputs/fields.js` (local `clampLifeExpectancyA(s)` / `B(s)`; every `onInput: (s) => { …(s) }`; drop the store
  import if no read remains)
- Modify: `src/us/core/inputs/list-rules.js` (`clampLifeExpectancyA(s)` / `B(s)`; `revealHidden` keeps its store read)
- Modify: `src/us/ui/inputs/fields.js` (the `onInput`s pass `s`; the two start-year `onChange`s become
  `onChange: (s) => { s.ssBenefitCutStartYear = ssBenefitCutYear(s.ssBenefitCutStartYear, defaults.ssBenefitCutStartYear); }` and the
  same for `fedRateChangeYear`; drop the store import if no read remains)
- Modify: `src/us/core/inputs/dyn.js` and `src/shared/ui/inputs/dynamic-list-editing.js`: the list hooks get the state:
  `spec.onRemove(i, s)` and `f.onSet(item, prev, s)` are called with the `fn`'s `s`; the loans spec uses
  `onRemove: (i, s) => remapAssetLoans(s.otherAssets, i)` and `onSet: (it, prev, s) => { if (it.type === 'revolving') unlinkAssetLoan(s.otherAssets, s.loans.indexOf(it)); return false; }`
  (only the loans spec uses the new argument; no other spec changes)
- Modify: `src/shared/ui/mcp-tools.js` (only `(field.onInput || field.onChange)?.(state)` stays as is; Task 2 moves it)
- Modify: `tests/state-writes.json` (remove `clamps.js`, Canada `fields.js`, `list-rules.js`, US `ui/inputs/fields.js`)
- Modify: `tests/unit/us/other-assets-ui.test.js` (about lines 88, 91 and 97 call the loans `type.onSet(l, prev)` and
  `DYN.loans.onRemove(1)` with the old arity: pass the loaded store's `state` as the new last argument; its `afterAll` count unchanged)
- Test: `tests/unit/shared/clamps.test.js` (new), `tests/unit/us/list-rules-clamps.test.js` (new)
- Regenerate: `docs/superpowers/inventory/` (`npm run analyze`)

**Interfaces:**
- Produces: `clampRetireAgeA(s) → number`, `clampRetireAgeB(s) → number` (`src/shared/core/inputs/clamps.js`); US
  `clampLifeExpectancyA(s)` / `clampLifeExpectancyB(s)` (`list-rules.js`); each writes only `s` and returns the clamped value.
- Hook signatures: `onInput(s)` / `onChange(s)` (unchanged from PR 2), `onSet(item, prev, s)`, `onRemove(i, s)`.

- [ ] **Step 1: Write the failing Vitest cases.**
  - `clampRetireAgeA writes only the state it is given`: `const st = { ageA: 60, retireAgeA: 55 }`; `clampRetireAgeA(st)` → `st.retireAgeA`
    `toBe(60)`; the store is untouched: first `await w.setState({ ageA: 60, retireAgeA: 55 })` (the store's `state` is `null` until
    then; values the clamp would change), then after the call the loaded `store.js`'s `state.retireAgeA` is still `55`. Same shape for
    `clampRetireAgeB` (`ageB: 50, retireAgeB: 75` → `70`).
  - US `clampLifeExpectancyA writes only the state it is given`: `{ ageA: 109, lifeExpectancyA: 90 }` → `110`; `{ ageA: 60, lifeExpectancyA: 80 }`
    → `80`; the store untouched (seeded the same way with `{ ageA: 109, lifeExpectancyA: 90 }`, still `90` after).
  - Canada's clamps are module-local, so a Playwright case in `test_undo_history.js`: `Canada: a clamped edit is one entry`: seed
    `{ ageA: 50, retireAgeA: 55, lifeExpectancyA: 60 }`, `typeInto(page, 'ageA', 62)`; one entry; `retireAgeA === 62` and
    `lifeExpectancyA === 63`; one Undo → `ageA === 50 && retireAgeA === 55 && lifeExpectancyA === 60`. (Fails today only through the
    static guard; it pins the behavior.)
  Run: `npx vitest run tests/unit/shared/clamps.test.js tests/unit/us/list-rules-clamps.test.js` — Expected: FAIL (the clamps write the store).
- [ ] **Step 2: Implement** the signatures above; update every caller (`grep -rn "clampRetireAge\|clampLifeExpectancy\|onRemove\|onSet" src`).
- [ ] **Step 3: Lower the ratchet**; `node tests/state_writes.js` — Expected: PASS.
- [ ] **Step 4: Verify.** `npm run analyze`; `npx vitest run --sequence.shuffle tests/unit/shared/clamps.test.js tests/unit/us/list-rules-clamps.test.js tests/unit/us/other-assets-ui.test.js`;
  `npm run test:unit` (every suite: a caller of a changed signature may hide elsewhere);
  `npm run build && node tests/ui_scripts.js test_undo_history.js test_other_assets.js test_ss_late_start.js test_dynamic_lists.js`
  — Expected: PASS.
- [ ] **Step 5: Commit** — `Undo PR 4: clamps and list hooks take the state`.

---

### Task 2: The MCP tool through `applyEdit`

**Files:**
- Modify: `src/shared/ui/mcp-tools.js`
- Modify: `src/shared/ui/inputs/plan-start-inputs.js` (export `planStartEditLabel`, and a new export `planStartEditName(key)`, the name
  part it already computes)
- Modify: `tests/state-writes.json` (remove `src/shared/ui/mcp-tools.js`)
- Regenerate: `docs/superpowers/inventory/` (`npm run analyze`)
- Test: `test_undo_history.js`

**Interfaces:**
- Consumes: `applyEdit` (`edits.js`); `fieldName`, `fieldEditLabel` (`field-edit.js`); `clampRetireAgeA(s)` / `B(s)` (Task 1);
  `setPlanStartKey(s, key, value)` (PR 3).
- Produces: `mcpEditLabel(keys: string[]) → (before, after) => string` (module-local): `keys` is the tool's write order (accepted field
  keys, then accepted plan start keys); at close it keeps the keys whose `JSON.stringify(before[k]) !== JSON.stringify(after[k])`; one →
  `'Assistant changed: ' + <its edit label>(before, after)`, where a field's edit label is `fieldEditLabel(<the MCP_FIELDS field>)` and
  a plan start key's is `planStartEditLabel(key)` (`fieldValueText` cannot show an unset month or tell the eight withheld boxes apart);
  two or three → the names joined by `, ` (a field by `fieldName(key)`, a plan start key by `planStartEditName(key)`); more → the first
  three, then ` and <n> more`; none (only a clamp moved another key) → `'Assistant changed settings'`.
- `planStartEditLabel(key) → (before, after) => string` and `planStartEditName(key) → string`, exported from `plan-start-inputs.js`
  (PR 3's module-local label, unchanged in output).

- [ ] **Step 1: Write the failing Playwright cases** (US; the MCP stub as `test_ss_late_start.js` installs it: an init script
  `document.modelContext = { registerTool: (t) => (window.__tools ||= []).push(t) }` on the page's context before `goto`; add an
  `open()` option `{ mcp: true }` for it, and a helper `mcp(page, input)` that awaits the tool's `execute(input)` then `flush`):
  - `US: an MCP call is one entry`: `mcp(page, { spending: 72000 })`; `hist().undo` is `['Assistant changed: <fieldName spending>: $<old> → $72,000']`
    (the name and the old value read in the test); Undo → `spending` is back and `#spending` shows it.
  - `US: an MCP call with three keys names them`: `{ spending: 72000, returnRate: 6, retireAgeA: 58 }` (assert first, in the test, that
    each differs from the page's current value and that `ageA <= 58`, so no clamp moves `retireAgeA` and all three names appear); the label is `'Assistant changed: ' + [names].join(', ')` in `MCP_FIELDS` order (read the order from `window.__test_FIELDS`
    filtered as `mcp-tools.js` filters it).
  - `US: an MCP clamp joins its entry`: seed `{ ageA: 50, retireAgeA: 55 }`; `mcp(page, { ageA: 60 })`; `hist().undo` is exactly
    `['Assistant changed: ' + <fieldName ageA> + ': 50 → 60']` (only `ageA` is in `keys`; the clamp moved `retireAgeA`; the name read in
    the test); `retireAgeA === 60`; one Undo → `ageA === 50 && retireAgeA === 55`.
  - `US: an MCP call while typing is its own entry` (Review Focus 1): open `#spending`'s group, `page.fill('#spending', '61000')` (no
    Tab, no `change`), then `mcp(page, { returnRate: 6 })`; `hist().undo` is `[<the MCP label>, <the spending label>]`; Undo →
    `returnRate` back, `spending === 61000`.
  - `US: an MCP call that changes nothing records nothing` (Review Focus 2; passes today, pins the behavior): `mcp(page, { spending: 'x' })` and
    `mcp(page, { spending: <the current value> })`; `hist().undo` is `[]` and `#undoBtn` is disabled.
  - `US: an MCP plan start key is in the label`: `mcp(page, { planStartMonth: 4 })`; `hist().undo` is exactly
    `['Assistant changed: Plan start month: Not set / January (full year) → April']` (the option texts read from `#planStartMonth` in the
    test); Undo → `planStartMonth` absent.
  - `US: an MCP call with nothing accepted leaves a typed entry open` (passes today, pins Step 2's early skip): `page.fill('#spending', '61000')` (no Tab), `mcp(page, { spending: 'x' })`,
    then Tab; `hist().undo` is one entry, the spending label.
  Run: `npm run build && node test_undo_history.js` — Expected: the new cases FAIL ("Other changes"), except the two marked as pins.
- [ ] **Step 2: Implement.** In `execute`: collect the accepted field keys and plan start keys first (the same `mcpAccepts` /
  `planStartAccepts` tests, no write); when none is accepted, skip the `applyEdit` (an empty non-merge edit would close an open typed
  entry) and go on to the sync, render and save as today. So a call that accepts nothing no longer runs the two retire-age clamps:
  accepted (every write path already clamps, and `normalizeState` clamps a loaded state), and noted in the reference section; otherwise one `applyEdit(mcpEditLabel(keys), (s) => { <the field writes into s>; <the plan start
  writes through setPlanStartKey(s, …), the month first>; <each written field's onInput || onChange with s>; clampRetireAgeA(s);
  clampRetireAgeB(s); })` (no options: not a merge, so an open typed entry closes first; MCP adds, removes or reorders no list row, so
  the index-based `list:` merge keys stay safe), then `syncControls(); syncContributionControls(); render(); saveInputs();` and the
  return as today. The file stops importing `state` if nothing reads it. An MCP call while the wizard's group is open joins the group
  (`joining()`), so it has no entry of its own there; a call during a market scenario or a move preview records into the preview's
  history, as a field edit does (Revert drops it, Keep keeps its result): both accepted, documented in Task 6.
- [ ] **Step 3: Lower the ratchet**; `node tests/state_writes.js` — Expected: PASS.
- [ ] **Step 4: Verify.** `npm run build && node tests/ui_scripts.js test_undo_history.js test_fed_rate_change.js test_plan_start_month.js test_ss_basis.js test_ss_benefit_cut.js test_ss_late_start.js test_ss_survivor.js`;
  `node tests/field_registry.js`; `node tests/snapshot_ui.js` — Expected: PASS.
- [ ] **Step 5: Commit** — `Undo PR 4: the MCP tool records one labelled entry per call`.

---

### Task 3: The temporary swaps, the test hooks and the start-up load

**Files:**
- Modify: `src/shared/ui/plans/scenario-comparison.js` (`computeScenarioMetrics`, `computeOverlaySeriesFor`)
- Modify: `src/us/ui/install-test-hooks.js` (`__test_withState`, `__test_retirementContributions`)
- Modify: `src/shared/ui/install-test-hooks.js` (new `__test_editState`)
- Modify: `src/shared/ui/plans/saved-plan.js` (`loadSavedState`)
- Modify: `tests/state-writes.json` (remove the three files above that are listed)
- Test: `test_undo_history.js`, `tests/inherited_accounts.js` (existing users of `__test_withState`)

**Interfaces:**
- Consumes: `withTemporaryState(temp, fn)`, `swapState(next)`, `applyEdit`, `checkStateWrites` (`edits.js`); `cloneState`.
- Produces: `window.__test_editState(fn)` → `applyEdit('Test edit', fn, { record: false })`: `fn(s)` writes the live state; inside an
  open entry it joins it, otherwise it records nothing and moves the baseline. Returns nothing.

- [ ] **Step 1: Write the failing Playwright cases** (US):
  - `US: a saved plan loads with an empty history` (Review Focus 4): `open(browser, US, { seed: { spending: 61000 } })`, then `flush`;
    `hist()` is `{ undo: [], redo: [] }` and `#undoBtn` is disabled. `Canada: a saved plan loads with an empty history`: the same on
    Canada. (Both pass today if nothing writes between load and the first render; they pin it.)
  - `US: __test_editState writes without an entry`: `page.evaluate(() => window.__test_editState((s) => { s.spending += 1000; }))`, then
    click the active dollar-view button (`#realBtn.active, #nominalBtn.active`, a render that changes no view) and `flush`; `hist().undo` is `[]` and `spending` is the old value + 1000.
  - `US: typing with a comparison shown is one entry` (Review Focus 3; no root script covers the comparison yet): save the current plan
    as a scenario through the save control `scenarios.js` wires (no typed edit: a scenario saved from the same state still draws the
    comparison), then tick the saved row's
    `[data-compare]` checkbox (dispatch `change`) and `flush`; confirm `#overlayCard` is not hidden; keep a reference
    `window.__keep = window.__test_getState()` and `const h0 = (await hist(page)).undo`; `page.fill('#spending', '70000')` (no Tab: the entry stays open), then
    `__test_flushRender()` (the comparison is drawn inside the open entry; `open()` installs a fake clock, so the 400 ms pause never
    fires on its own); `hist().undo` is still `h0`; then Tab and `flush`; `hist().undo` is `[<the spending label>, ...h0]`; `window.__keep === window.__test_getState()`.
  Run: `npm run build && node test_undo_history.js` — Expected: `__test_editState` FAILS (no such hook); the others may pass.
- [ ] **Step 2: Scenario comparison.** Each function: `return withTemporaryState(normalizeState(scenarioState), () => { …today's
  body, returning out / rows… })`; no `assignState`, no `state` write. The bodies read the temporary state through the live
  `state` binding, as today.
- [ ] **Step 3: Test hooks.**
  - `__test_withState(patch, fn)` → `withTemporaryState({ ...state, ...patch }, fn)` (a shallow variant, CLAUDE.md "Variants": nested
    arrays are shared). It changes from an in-place patch to an object swap: the hook's comment says `fn` sees a new state object,
    must not write nested rows, and must not make a recorded edit (it throws inside `withTemporaryState`); Task 6 documents it.
  - `__test_retirementContributions(patch, args)` → `withTemporaryState({ ...cloneState(state), ...patch }, () => { …today's call… })`.
  - `__test_editState` in the shared installer (the US installer keeps it: it redefines only `__test_replaceState`).
  - `__test_getState()` still returns the live state (for reads; a write through it is an outside write, which Task 5 makes fail).
- [ ] **Step 4: Start-up load.** `loadSavedState`: `swapState(loaded)` instead of `assignState(loaded)` (not recorded; it sets the
  baseline at load). After the `try` / `catch`, call `checkStateWrites()` so the baseline is set at load on the no-saved-plan path too
  (with no baseline it commits; after a `swapState` it finds nothing). The spec's one-off check (nothing writes `state`
  between the load and the first render) is Task 4 Step 1's report run: with the baseline set at load, report mode reports such a
  write at the first render; plus the two saved-plan cases above.
- [ ] **Step 5: Lower the ratchet**; `node tests/state_writes.js` — Expected: PASS; the JSON now lists only the two `main.js` files and
  `src/shared/ui/plans/saved-plan.js` is gone.
- [ ] **Step 6: Verify.** `npm run analyze` (if an import list changed a closure); `npm run build && node tests/ui_scripts.js test_undo_history.js test_market_scenario_mode.js test_move_preview.js test_export_report.js`; `node tests/inherited_accounts.js`; `node tests/ri_ira_exclusion.js`; `node tests/stream_contributions.js` (`__test_retirementContributions`);
  `node tests/cliff_plan.js` (`__test_scenarioMetrics` → `computeScenarioMetrics`) — Expected: PASS.
- [ ] **Step 7: Commit** — `Undo PR 4: temporary swaps, test hooks and the start-up load through the edit module`.

---

### Task 4: The root UI scripts write through `__test_editState`

**Files:**
- Modify: every root `test_*.js` that the report-mode summary lists (run it first, Step 1)
- Modify: `test_undo_history.js` (`open()` option `outsideWrites`; the "Other changes" cases)

- [ ] **Step 1: Get the list** (this is also the spec's one-off start-up check). `npm run test:ui` (report mode, after Tasks 1-3). The
  summary's "state writes outside applyEdit" lines name each key and the scripts that wrote it. Expected: only test-script writes through
  `window.__test_getState()` (the MCP keys are gone after Task 2). A key no script writes directly is a start-up or app writer: stop and
  report it. At the base (PR 3, 2026-12-08) the summary named these scripts (some through the MCP tool, gone after Task 2):
  `test_children.js`, `test_claiming_card.js`, `test_contribution_limits.js`, `test_contribution_types.js`, `test_fed_rate_change.js`,
  `test_income_streams.js`, `test_ira_basis.js`, `test_plan_start_month.js`, `test_rule55_sepp_fields.js`, `test_ss_basis.js`,
  `test_ss_benefit_cut.js`, `test_ss_late_start.js`, `test_ss_survivor.js`, `test_undo_history.js`. Report mode warns once per key set,
  which hides repeat sites (not scripts or keys); the check is blind while an entry is open in either mode. So Step 2 moves every direct
  write in a listed script, not only the sites the summary counted; a site Task 5's run still finds is moved the same way.
- [ ] **Step 2: Move each write.** In each listed script, every write through the live state becomes a `window.__test_editState((s) => { … })`
  call in the same `page.evaluate` (for example `Object.assign(window.__test_getState(), patch)` →
  `window.__test_editState((s) => Object.assign(s, patch))`; `const s = window.__test_getState(); s.x = 1; s.list.push(r);` → the same
  statements inside the `fn`). Reads stay on `__test_getState()`. No other change to a script.
- [ ] **Step 3: The deliberate outside writes.** `test_undo_history.js` tests the "Other changes" safety net, which stays in the app:
  `open()` gains `{ outsideWrites: true }`, which adds `await context.addInitScript(() => { globalThis.__testCheckStateWrites = false; })`
  right after `newContext` (it runs after the preload's init script, which the runner registers inside `newContext`, so it wins). Every
  case that calls `writeOutside` opens its page with it; `writeOutside` keeps its direct write and is the only direct write on an
  opted-out page: every other write in the file (setup included) goes through `__test_editState`. Update the comment above `writeOutside`
  ("a deliberate outside write; its page opts out of the runtime check").
- [ ] **Step 4: Verify.** `npm run test:ui` — Expected: every script passes and the summary prints `none`.
- [ ] **Step 5: Commit** — `Undo PR 4: root UI scripts write the state through __test_editState`.

---

### Task 5: The runtime check throws

**Files:**
- Modify: `src/shared/core/edits.js` (check mode; the header comment, lines 3-7, and the load-time comments of `REPORT_WRITES` /
  `reported` follow)
- Modify: `tests/unit/shared/edits.test.js` (the three "checkStateWrites report" cases, about lines 550-591: two spy on `console.warn`,
  one runs with the global set and would now throw; rewrite them for check mode — `console.error` once, then the throw — or delete the
  ones the new case covers)
- Modify: `tests/helpers/check-state-writes.js`, `tests/ui_scripts.js`
- Test: `tests/unit/shared/edits.test.js`, `tests/state_writes_runner.js` (new, plain Node; added to the `guards` group's list in
  `tests/npm_test.js`, after `state_writes`)

**Interfaces:**
- `edits.js`: `REPORT_WRITES` becomes `CHECK_WRITES` (same load-time read of `globalThis.__testCheckStateWrites === true`). In
  `absorbOutsideWrites`, when `CHECK_WRITES` and a write is found: compute the line as `reportOutsideWrite` does today (rename it
  `outsideWriteLine(now)`, which returns the line and no longer keeps the `reported` set), absorb exactly as today (the entry and the
  new baseline), then `console.error(line)` and `throw new Error(line)`. The throw comes after the absorb, so one outside write throws
  once and the page's later renders do not repeat it.
- Preload (its listener already counts every console type): the header comment says check mode, and the `catch` around
  `addInitScript` goes (a failure there must fail the script, not turn the check off).
- Runner: `runOne` reads `<WRITES_DIR>/<script>.json` at `close` and passes it to `verdict` as `writes` (`null` when the file is
  missing or unparseable). A script whose `writes` lists any key is a failure even with exit code 0 (`FAIL test_x.js (state written
  outside applyEdit: <keys>)`); `writes: null` is a failure too (`no state-writes report`). The summary heading drops "(report mode)",
  and the `try` / `catch` that only warns when the summary fails goes.

- [ ] **Step 1: Write the failing tests.**
  - Vitest `edits.test.js`, `check mode: an outside write throws once, after it is absorbed`: in the `it`, set
    `globalThis.__testCheckStateWrites = true` before the world loads `shared/core/edits.js` and delete it in a `finally`; spy
    `console.error` with `vi.spyOn(console, 'error').mockImplementation(() => {})` (restored in the `finally`); set the
    baseline (`checkStateWrites()`), write `store.state.spending = 1` directly, then `expect(() => E.checkStateWrites()).toThrow('state written outside applyEdit: spending')`;
    the spy was called once with exactly `'state written outside applyEdit: spending'`;
    `E.history()` has one entry labelled `OTHER_CHANGES_LABEL`; a second `checkStateWrites()` does not throw. Also: inside an open
    merge entry a direct write does not throw (it joins the entry; the known gap, pinned).
  - `tests/state_writes_runner.js` tests the runner's rule without a browser (a fixture script at the repo root would join every run):
    `tests/ui_scripts.js` keeps its whole top level (argv parsing, the `process.exit`s, `fs.mkdtempSync` and `WRITES_DIR`) under
    `require.main === module`, so requiring it creates nothing, and exports a pure `verdict({ code, signal, writes })` → `{ ok, reason }`,
    which `runOne` uses (a killed run, `signal` set and `code` null, is a failure naming the signal); assert `verdict({ code: 0, writes: {} }).ok === true`,
    `verdict({ code: 0, writes: { spending: 1 } })` → `ok: false`, reason contains `spending`, `verdict({ code: 1, writes: {} }).ok === false`, `verdict({ code: null, signal: 'SIGKILL', writes: {} }).ok === false`, `verdict({ code: 0, writes: null }).ok === false`.
  Run: `npx vitest run tests/unit/shared/edits.test.js -t "check mode"`; `node tests/state_writes_runner.js` — Expected: FAIL.
- [ ] **Step 2: Implement** the three changes above.
- [ ] **Step 3: Verify.** `npx vitest run --sequence.shuffle tests/unit/shared/edits.test.js`; `node tests/state_writes_runner.js`;
  `npm run test:ui` — Expected: every script passes, the summary prints `none`. Then the backstop proof, not committed: in a short
  script (`test_export_report.js`) add one `page.evaluate(() => { window.__test_getState().spending += 1; try { document.querySelector('#realBtn.active, #nominalBtn.active').click(); } catch {} })`
  (the write comes before a render, and the page's throw is swallowed, so the script itself still passes); run
  `node tests/ui_scripts.js test_export_report.js` — Expected: `FAIL test_export_report.js (state written outside applyEdit: spending)`
  while the script's own output shows a pass. Revert.
- [ ] **Step 4: Commit** — `Undo PR 4: the runtime state-writes check fails a UI script`.

---

### Task 6: Docs, badges and the full check

**Files:**
- Modify: `src/us/index.html`, `src/canada/index.html` (badges), `README.md`, `CLAUDE.md`, `docs/roadmap.md`,
  `docs/architecture/module-system.md`, `docs/architecture/inputs-and-ui.md`, `docs/architecture/test-inventory.md`,
  `docs/architecture/lists.md` (the hook signatures), `docs/reference.md`, `test_undo_history.js` (Step 4)

- [ ] **Step 1: Docs.**
  - `CLAUDE.md`, "State and the sanctioned writes": the whole paragraph becomes the single write path, in about four lines: only
    `src/shared/core/edits.js` writes `state` (plus the two `main.js` start-up lines): a user edit calls `applyEdit` (with a `merge` key
    for typed boxes; `replaceState` / `recordEntry` for whole-state actions), a non-user write `applyEdit(…, { record: false })`, a
    preview or start-up load `swapState`, a temporary swap `withTemporaryState`; `tests/state_writes.js` (static) and the runtime check
    in `npm run test:ui` (a direct write fails the root script) enforce it; the root UI scripts write through
    `window.__test_editState(fn)` (the `tests/*.js` Playwright checks are not under the runtime check: a direct write there becomes a silent
    "Other changes" entry). Keep the
    state-modules sentence. In "Inputs", drop the "absorbed as Other changes" wording where it describes a normal path. In the
    cliff-plan bullet "A code path that swaps `state` needs nothing; one that mutates it in place without restoring must call
    `render()`" — keep, it is about rendering.
  - `docs/roadmap.md` item 6 (line ~149): done, with the four PR links (#154, #155, #156 and this PR) and the date.
  - `module-system.md` (the sanctioned-writers passage, about lines 70-75) and `inputs-and-ui.md` ("Outside writes"): the single write
    path; the check throws in the UI scripts; the MCP label (an MCP call inside the wizard's group joins it; one during a preview records into the preview's history); `__test_editState`; clamps take `s`; the known gap (a direct write while a
    merge entry is open joins it and is not flagged).
  - `lists.md`: `onSet(item, prev, s)`, `onRemove(i, s)`.
  - `test-inventory.md`: the new cases, `tests/state_writes_runner.js`, the runner's failure rule, the opt-out in `test_undo_history.js`,
    `__test_editState`.
  - `README.md` feature list: a change made by the in-page assistant tool (`update_fire_assumptions`) is one undoable change named
    "Assistant changed: …".
  - `docs/reference.md`: `## Undo history, PR 4 of 4 (<date>; V229 US, V111 Canada)` — what moved, the Review Focus items, the one-off
    start-up check's result (Task 3 Step 4), the scripts moved to `__test_editState`, and that item 6 is closed.
- [ ] **Step 2: Badges** US `V229`, Canada `V111`.
- [ ] **Step 3: Full check.** `npm test` (exact); `npm run test:ui` — Expected: PASS, summary `none`.
- [ ] **Step 4: Mobile.** At 390×844 with the undo menu open after an MCP call (the longest label), `scrollWidth > clientWidth` is
  `false` (extend the existing mobile case in `test_undo_history.js`; its page opens with `{ mcp: true }`).
- [ ] **Step 5: Commit** — `Undo PR 4: docs, version badges (US V229, Canada V111)`.
