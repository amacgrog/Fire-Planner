# Undo history and the single write path — design

Status: approved by the owner 2026-12-07 (with the designer calls listed below). Both planners. Four PRs; the last one closes roadmap item 6 ("Centralized state writes"). Plans: PR 1 first.

## Intent

Today the planner has one undo slot: the nine big actions (removing a list row, Keep on a move preview, Reset, loading a
scenario, the US benefit-cut and federal-rate buttons, applying claiming ages, applying or clearing a plan) each call
`snapshotForUndo(label)`, which deep-copies `state` into the slot and shows a toast with an Undo button for ten seconds.
Field edits cannot be undone at all, and once the toast is gone the undo is out of sight.

The owner wants the undo button to show **a list of the changes it can undo** and step back through them. The owner also
chose to build it on **one write function from the first PR**, so the same code grows into the single write path for
`state` (roadmap item 6) and nothing built early has to be replaced later: **no ordering traps**. The approach is
**snapshots** (approach A below): every recorded edit keeps a copy of the state from before it.

## Goals

- A **history of up to 50 labelled entries**, newest first, behind a permanent **Undo control in the topbar** of both planners:
  the button undoes the newest entry; its menu lists the entries ("Applied claiming ages", "Retirement age (A): 55 → 58",
  "Removed side income: Consulting") and clicking one undoes it and every newer entry.
- **Redo** of what was undone, until a new edit is made (owner to confirm; see "Calls made by the designer").
- **Every user edit is recorded:** the nine actions, every sidebar field, list rows (add, remove, each box), the button
  groups, the plan start inputs, the survivor start selects, the headline tiles, the guidance goal chips, the estimate and
  unusual-assumption dismissals, and the MCP tool.
- **One write path:** at the end of PR 4, only the edit module writes `state` (plus start-up and the temporary state swaps it
  provides), enforced by a static guard and a runtime check in the UI tests. The "sanctioned writes" paragraph of CLAUDE.md
  becomes one line.
- **No ordering traps:** each PR leaves numbers, rows and (outside the new control) the UI unchanged, and each later PR only
  moves more writers onto the function the first PR introduced. Nothing from an earlier PR is rewritten by a later one. The
  traps are listed, each with how this design avoids it, under "Ordering traps".

## Non-goals

- **No history across reloads.** The history lives in memory for the page's life; the plan itself still autosaves.
  (Possible later: `sessionStorage`.)
- **No selective undo** of one entry from the middle of the list. History is linear: undoing an entry undoes everything
  newer, as in every editor. A later change can depend on an earlier one (a plan applied for the claiming ages before it).
- **No change to rendering, autosave or the engine.** `applyEdit` records and writes; each caller keeps its own render
  (`scheduleRender` / `flushRender` / `render()`) and `saveInputs()` calls exactly as today. Folding those into the write path
  is a possible later step, not part of this work (it would change render timing, which the debounced light render tuned).
- **No undo of view preferences on their own** (dollar mode, log scale, chart view): they are not edits. An entry restores them
  only when its own action changed them (Reset does).
- **No change to the browser's own undo inside a text box.** Ctrl+Z while typing in a field stays the browser's.

## Anti-goals

- An undo that restores a state the planner never showed (a pre-clamp value). If an edit's `fn` throws, the entry still closes
  normally (what it changed is recorded and can be undone) and the error propagates; there is no silent rollback.
- A migration PR that moves any number, row, snapshot baseline or golden figure.
- A guard that passes while some module still writes `state` behind it (a write through an alias such as a list `item`).

## Approaches considered

- **A. Snapshots (chosen).** `applyEdit(label, fn)` copies the state before the edit, runs `fn` on the live state, and pushes
  `{ label, before }`. Undo assigns the copy back, as today's undo does. A state is a few KB of settings, so 50 entries cost
  little. It cannot be wrong about what changed, because it never needs to know; writers keep their code and move it inside
  `fn`, so each migration step is behavior-identical.
- **B. Commands with hand-written inverses** (Excel's model). Tiny entries, but about 35 write sites would each need a
  correct inverse; list splices, clamps that touch other fields and multi-key applies make a wrong inverse easy and silent.
  Rejected: risk for memory the planner does not need to save.
- **C. Copy-on-write** (each edit replaces `state` with a new object). Clean on paper, but code caches on the state object's
  identity (`cliffPlanStore.forState` in `src/us/core/cliff-plan/planning.js`, the guidance jobs in
  `src/shared/ui/results/guidance-answers.js`) and the list editors hold row references; every keystroke would discard that work.
  Rejected: a behavior change hidden in a refactor.
- **Later option, not built:** store per-entry diffs (the changed keys only) instead of whole copies. It changes only the
  history module, never the writers, so it stays open.

## The design

### The edit module (DOM-free)

A new state module at the top of shared `core/` (next to `store.js`; my call on the name: `src/shared/core/edits.js`), so
Vitest can test it without a DOM. It holds the history and the one write function:

- `applyEdit(label, fn, opts)` — the write path. Runs `fn(state)` on the live state object (no identity change), inside an
  **open entry**:
  - If no entry is open, or the open entry's `opts.merge` key differs from this call's, it closes the open entry (below) and
    opens a new one: `{ label, merge, before: cloneState(state), view }`, where `view` is the view preferences at that moment.
  - If the open entry has the same `merge` key, `fn` runs in it: no new copy. This is how a run of keystrokes or a slider drag
    becomes one entry.
  - A call without `merge` opens, runs and closes at once (the nine actions, buttons, list add/remove).
  - `label` is a string or a function `(before, after) => string`, evaluated when the entry closes, so "55 → 58" reads the final
    value (after clamps).
  - `opts.record === false`: no entry of its own. If an entry or a group is open, the write joins it (so undoing that entry
    undoes this write too); otherwise it writes with no entry. Either way the runtime check's fingerprint is updated. For writes
    that are not user edits: the render-time pruning of the unusual-assumption dismissals, the test hooks.
  - An `applyEdit` called while another `applyEdit`'s `fn` is running, or while a group is open (below), joins that entry: no
    new copy, no new entry. This is what lets a caller that fires the real fields' events (the wizard) or calls another writer
    produce one entry.
  - Starting any recorded edit clears the redo list.
- `beginGroup(label)` / `endGroup()` — an entry that stays open across several user events, for the setup wizard: opened when
  the wizard opens, closed by every way it closes (Close, ✕, Escape, the overlay click). Every edit while it is open joins it; an
  empty group (nothing changed) records nothing. One wizard run is one entry, "Setup wizard", so it cannot push most of the
  50-entry history out.
- **Whole-state replacements** (a new object, as today; identity caches recompute as they do now):
  - `replaceState(label, next, opts)` — recorded: `before` is the current state, then `next` is assigned. Reset and loading a
    scenario.
  - `recordEntry(label, before, opts)` — records an entry whose `before` is given, without writing: Keep, whose state is already
    the previewed one and whose `before` is the real settings.
  - `swapState(next)` — not recorded: the preview modes' Run, Try and Revert, and the start-up load (`saved-plan.js`).
  - `undoTo(index)` and `redo()` assign the restored state themselves and return the view preferences to restore.

  So the edit module is the only caller of `assignState` besides the two `main.js` start-up lines, and every writer, recorded or
  not, goes through a function of this module from the PR that migrates it.
- `closeEdit(mergeKey)` — closes the open entry if its `merge` key is `mergeKey` (a no-op otherwise, and always a no-op inside a running `fn` or an open group, so the wizard's own `change` events cannot split its group): if `before` and the current state are equal (by their JSON), the entry is dropped
  (typing 55, then back to 55, records nothing); otherwise it is pushed and the oldest entry beyond 50 is dropped.
- `withTemporaryState(tempState, fn)` — assigns a temporary state, runs `fn`, and restores the same state object in a
  `finally`. Not recorded. For the scenario comparison's metric runs and the test hooks' save-and-restore.
- `history()` (labels and times, newest first), `redoList()`, `clearHistory()`, `stashHistory()` /
  `restoreHistory(stash)` (for the preview modes below). After an undo or redo the UI side (below) re-syncs the controls.
- The **view preferences** (`mode`, `logScale` and anything else today's undo restores) are captured in `view` when an entry
  opens and compared when it closes; the entry restores them only if they differed. Today's undo restores them always,
  because only the nine big actions record; with field edits recorded, restoring the dollar mode on every undo would be wrong.

Clamps that write `state` today become functions of the state they are given (`clampRetireAgeA(s)`), called inside `fn`, as
`clampSsStartAges(s)` already is. They stay in `core/` and stop importing the store for writing.

### Writes made outside the edit module: "Other changes" (owner decision, 2026-12-07, after the PR 1 plan review)

Until PR 4, some modules still write `state` directly (in PR 1, every field edit). A whole-state undo would silently throw those
writes away: remove a row, type for twenty minutes, press Ctrl+Z, and the typing is gone; redo would do the same. So the edit module
keeps the JSON of the state as it last left it. Before every edit-module action that is not part of an open edit (opening an
edit, a replace, a swap, an undo, a redo, a stash), if the state differs from that JSON, it first records an entry labelled
**"Other changes"** whose `before` is that JSON. An undo then takes the typing back first, never loses it, and a new change clears the
redo list as any edit does. The UI undoes menu rows by entry id, so an "Other changes" entry recorded at the moment of a click does
not shift which entry the click undoes. The check also runs at every render: the menu, the button and the redo list are current as
soon as the page redraws, and a run of typing between two actions is one "Other changes" entry (extended while nothing else is
recorded, undone or redone). Comparisons use key-sorted JSON, so a key deleted and re-added with the same value is not a change.
(Fable review, 2026-12-07.)

The entries fade out as PRs 2-4 move the writers onto `applyEdit`; after PR 4 none can occur. The same comparison is the runtime
check: in the UI tests it reports in PRs 1-3 and throws in PR 4. Users see some "Other changes" entries between PR 1 and PR 4.

### The UI side

- `src/shared/ui/plans/undo.js` keeps the toast and gains the topbar control. One `afterRestore(view)` function does what
  today's Undo click does after the assign (view prefs when given, `syncControls`, `syncContributionControls`, `setMode`,
  `render`, `saveInputs`) and is used after undo, redo and the menu.
- **The topbar control** (both planners, in `.topbar-actions`): a split button, "↶ Undo" plus "▾". Disabled when the history is
  empty; its title names the newest entry ("Undo: Applied claiming ages"). The menu lists the entries newest first, each with
  its label and a relative time ("2 min ago"), and a Redo section when there is something to redo. Scrolls when long; fits a
  390 px viewport (no horizontal overflow).

  ```
  [↶ Undo ▾]
   ┌──────────────────────────────────────────┐
   │ Retirement age (A): 55 → 58     just now │
   │ Applied claiming ages            2 min   │
   │ Removed side income: Consulting  5 min   │
   │ Loaded "Early retire"           12 min   │
   │ ─── Redo ───                             │
   │ Annual spending: $80,000 → $72,000       │
   └──────────────────────────────────────────┘
  ```
- **The toast stays** for the nine big actions (`opts.toast: true`), as today: their label, an Undo button that undoes the
  newest entry, ten seconds. Field edits do not toast.
- **Keyboard:** Ctrl+Z / Cmd+Z undoes and Ctrl+Y / Cmd+Shift+Z redoes, only when focus is not in a text input, textarea, select or
  contenteditable (there the browser's own undo applies).
- **Reset's confirm text** says it "can't be undone" although it already records an undo; it changes to say Reset can be undone
  from the Undo menu (the saved plan in the browser is still replaced).

### Field edits: open on the first keystroke, close on `change`

The number fields write `state` on every `input` (`src/shared/ui/inputs/field-listeners.js`); by the time `change` fires, the old
value is gone. So the `input` listener wraps its write in `applyEdit(label, fn, { merge: 'field:<key>' })`: the first keystroke
opens the entry with the old state, later keystrokes reuse it, and the existing `change` listener calls `closeEdit('field:<key>')` before its
`flushRender`. A slider drag is the same (`change` on release). The DOM-wired fields (selects, checkboxes) write on `change` and
use a non-merging `applyEdit`. List-row boxes use `merge: 'list:<listKey>:<rowIndex>:<field>'`. Any other edit closes an open
entry first, so an unfinished typed edit is never lost or merged into something else.

**Labels:** the field's visible label (the text `mainLabelText()` reads for the field search), the partner where the field is
per partner, and the old and new values through the formatters the field's display already uses (money, percent, age, year).
List rows use `spec.rowTitle`. The exact wording is the builder's, within: what changed, and from what to what where a value
fits on one line.

### Preview modes

- **Market scenario Run** and **move preview Try** replace the state with a modified copy and today call `clearUndo()`. Instead
  they `stashHistory()` and start an empty history: edits during the mode can be undone within it. **Revert** restores the real
  settings and `restoreHistory(stash)`: the main history is back, unchanged, because the state is back to what it was.
- **Keep** (move preview) restores the stash and records one entry, "Kept: <move>", whose `before` is the real settings (as
  today's `snapshotForUndo('Kept: …', real)`); the in-preview entries are dropped (Keep keeps their result).
- **Reset** reverts any preview first (as today), then records its entry in the main history. **Loading a scenario** keeps
  today's rule: it does nothing while a preview is on (`scenarios.js`, and the import paths likewise), so it always records
  into the main history. No behavior change.

### Ordering traps, and how this design avoids each

1. **A history built on `snapshotForUndo`, replaced later by `applyEdit`.** PR 1 introduces `applyEdit` and moves the nine
   callers onto it; `snapshotForUndo` is deleted in PR 1. Later PRs only add callers.
2. **Snapshot taken at `change`, after `input` already wrote.** Entries open on the first write, with the `merge` key.
3. **Clamps counted as writers, or run outside the edit.** Clamps run inside `fn` and take the state as an argument (PR 4 for
   the core ones; their callers move earlier, so a clamp always runs inside an open entry from PR 2 on).
4. **Temporary swaps that look like edits** (scenario comparison, test hooks). `withTemporaryState`, not recorded, restores the
   same object (identity caches keep working).
5. **Writes through an alias** (`item[f.key] = …` in the list editor, `s[k] = …` in a clamp) that a static scan cannot see. A
   runtime check ships in PR 1 in **report mode** and is enforced only in PR 4 (below), so a hidden writer shows up in PR 1's test
   runs, not at the end.
6. **Render and autosave changed by the migration.** `applyEdit` does neither; callers keep theirs. No PR changes render timing.
7. **View preferences restored by every undo.** Restored only when the entry's own action changed them.
8. **Preview modes wiping the history** (they call `clearUndo` today). Stash and restore, above, from PR 1.
9. **Identity changes on edit.** `applyEdit` mutates the live object; only `replaceState`, `swapState`, undo and redo assign a
   new one, exactly where today's code assigns one. All of them exist from PR 1, so no later PR adds an API for a writer.
11. **Writes made during render.** `computeUnusualAssumptions` (`src/shared/core/inputs/estimates.js`) removes a dismissal when
    its value returns to range, while the page draws (called from `unusual-warnings.js`). It goes through `applyEdit` with
    `record: false` in **PR 1** (in PR 1 it would otherwise make an "Other changes" entry after any action that clears a dismissed
    warning, and the Undo button would undo only that, again and again): it joins the open field entry when one is open (undoing that field edit restores the dismissal too)
    and otherwise updates the fingerprint, so the runtime check never flags it.
12. **Many entries from one action.** Writers that fire other writers (the wizard driving the real fields) would record one
    entry per field once PR 2 lands. Nesting and groups (above) exist from PR 1, and the wizard's group lands in PR 2, with the
    fields it drives.
10. **Snapshot baselines.** Only PR 1 changes the UI everyone sees (the topbar control); `npm run snapshot:update` runs there,
    said in the commit. PRs 2-4 leave the baselines untouched.

### The guards

- **Static guard (`tests/state_writes.js`, a plain-Node structural guard in `tests/npm_test.js`'s guard group):** scans `src/` for
  writes to the store's `state` binding: assignment or compound assignment to `state.x` / `state[...]` (any depth), `delete state…`,
  mutating calls on `state.x` (`push`, `splice`, `pop`, `shift`, `unshift`, `sort`, `reverse`, `fill`, `copyWithin`),
  `Object.assign(state, …)`, and `assignState(` calls. A file may contain these only if it is listed in an allow-list
  (`tests/state-writes.json`, file → count). PR 1 creates the list with every current writer and its count (the inventory below);
  each PR lowers or removes entries and the guard fails if a count rises or an unlisted file writes. At the end of PR 4 the list
  holds only `src/shared/core/edits.js`, `src/shared/core/store.js` and the two `main.js` start-up calls. Writes inside `fn`
  bodies passed to `applyEdit` count as the edit module's (the guard accepts a write lexically inside an `applyEdit(` or
  `withTemporaryState(` call's function argument; the builder decides how to detect that robustly, e.g. a small AST pass with
  esbuild's or acorn's parser if a regex is too loose).
- **Runtime check (test-only):** when the test-only global `globalThis.__testCheckStateWrites === true` is set (read at load;
  production never sets it), the edit module keeps the JSON of the state at the end of each edit, and `render()` / the deferred
  render compare the current state's JSON with it. A difference means something wrote `state` outside `applyEdit`. In report mode
  (PR 1-3) it logs once per page `state written outside applyEdit: <changed keys>` with `console.warn`; in PR 4 it throws.
  `tests/ui_scripts.js` sets the global in every root script's pages through the same preload mechanism as
  `tests/helpers/hold-guidance.js`, and in report mode prints the collected keys at the end of the run, so each PR's notes can list
  what is left. In PR 4 it must make the script fail.
- **Vitest (`tests/unit/shared/edits.test.js`):** open, merge, close, the no-op drop, the 50 cap, undo to an index, redo, redo
  cleared by a new edit, view preferences restored only when changed, stash and restore, `withTemporaryState` restoring the same
  object on a throw.
- **Playwright (`test_undo_history.js`, root):** a field edit by typing and by slider appears as one entry with old → new; undo
  restores the field and `window.fireProjectionRows`; undo to the third entry; redo; Ctrl+Z inside a text box does not trigger the
  app undo; the market-scenario and move-preview stash; mobile 390 px has no horizontal overflow with the menu open.

### Writer inventory and the PR it moves in

From a scan of `src/` at 3a262fbf (the builder re-scans at the start of each PR):

| Writer | Writes | PR |
|---|---|---|
| `shared/ui/plans/undo.js` | restore | 1 (becomes the UI side) |
| `shared/ui/inputs/dynamic-list-editing.js` (remove row) | splice | 1 (one of the nine) |
| `shared/ui/plans/move-preview.js` | Try, Keep, Revert | 1 |
| `shared/ui/plans/market-scenario-mode.js` | Run, Revert | 1 |
| `shared/ui/plans/reset-plan.js` | Reset | 1 |
| `shared/ui/plans/scenarios.js` | load scenario | 1 |
| `us/ui/inputs/fed-rate-change-button.js`, `ss-benefit-cut-button.js` | button + start-year rule | 1 (button); 3 (the start-year capture `change` listener; the report-mode check lists it in PR 2) |
| `us/ui/results/claiming-card.js` | Apply | 1 |
| `us/ui/results/plan-optimizer.js` | Apply, Clear | 1 |
| `shared/ui/inputs/field-listeners.js` | number fields, DOM-wired fields, estimate un-dismiss | 2 |
| `us/ui/inputs/fields.js` profit-sharing clamp | in a field hook | 2 |
| `us/ui/inputs/fields.js` start-year `onChange`s (`ssBenefitCutStartYear`, `fedRateChangeYear`) | reached only from the MCP tool | 4 |
| `shared/ui/wizard.js` (and each country's `wizard.js` single-person box) | fires the real fields' events | 2 (`beginGroup` / `endGroup`) |
| button groups: `shared/ui/inputs/bond-start-buttons.js`, `housing-buttons.js`; US `pension-buttons.js`, `filing-status-buttons.js`, `contribution-buttons.js`, `withdrawal-timing-buttons.js`; Canada `pension-buttons.js` | one field each | 2 |
| `shared/ui/inputs/dynamic-list-editing.js` (row boxes, add row) | `item[f.key]`, push | 3 |
| US `list-rules.js` (`remapAssetLoans`, `unlinkAssetLoan`, life-expectancy clamps) | via list hooks | 3 (callers); 4 (signature) |
| `shared/ui/inputs/plan-start-inputs.js` (`setPlanStartKey`) | set / delete | 3 |
| `us/ui/inputs/ss-survivor-inputs.js` | two selects | 3 |
| `shared/ui/results/headline-tiles.js` | `fiWithdrawalRate` | 3 |
| `shared/ui/results/guidance.js` (goal chips, wizard goal step) | `guidanceGoals` | 3 |
| `shared/ui/inputs/estimate-badges.js`, `shared/ui/results/unusual-warnings.js` | dismissal lists (user clicks) | 3 |
| `shared/core/inputs/estimates.js` (`computeUnusualAssumptions`) | render-time dismissal pruning | 1 (`record: false`) |
| `shared/ui/mcp-tools.js` | MCP set-fields tool | 4 (one entry per call: "Assistant changed: <labels>") |
| `shared/ui/plans/scenario-comparison.js` | temporary swaps | 4 (`withTemporaryState`) |
| `shared/ui/install-test-hooks.js`, `us/ui/install-test-hooks.js` | set-state hooks, save-and-restore | 4 (`applyEdit` with `record: false`, `withTemporaryState`) |
| `shared/ui/plans/saved-plan.js` (load at start-up) | load | 4 (`swapState`, not recorded; the history starts empty) |
| `shared/core/inputs/clamps.js`, Canada `core/inputs/fields.js`, US `list-rules.js` clamps | clamps | 4 (take the state as an argument) |
| `us/main.js`, `canada/main.js` | start-up `assignState(normalizeState(null))` | stays (allowed) |

### The PRs

1. **History, the control and the nine actions.** The edit module, the UI side, the topbar control, the toast on `applyEdit`, the
   preview-mode stash, Reset's confirm copy, the static guard with the full allow-list, the runtime check in report mode, the
   Vitest suite, the Playwright script (with the nine actions; field cases added in PR 2), snapshot update. Version badges bump
   (user-facing). README feature list.
2. **Fields, button groups and the wizard.** The merge keys, `closeEdit` on `change`, labels and formatting, the button groups,
   the wizard's group. Allow-list shrinks. Playwright field cases. Badges bump (field edits become undoable).
3. **Lists and the other inputs.** List rows (boxes, add; remove moved in PR 1), plan start inputs, survivor selects, headline tiles,
   goal chips, dismissals, the start-year `change` rules. Badges bump.
4. **The rest and the enforcement.** MCP tool, temporary swaps, test hooks, start-up load, clamps taking the state. Moving the start-up load onto
   `swapState` sets the baseline at load rather than at the first render: before turning the check into a throw, confirm with a
   one-off run that nothing writes `state` between the two (report mode cannot see it). The allow-list
   reaches its final form; the runtime check throws. CLAUDE.md's sanctioned-writes paragraph becomes one line ("only
   `src/shared/core/edits.js` writes `state`: call `applyEdit`; `tests/state_writes.js`"); `module-system.md`, `inputs-and-ui.md`,
   `test-inventory.md` and roadmap item 6 updated. No user-facing change, so no badge bump unless the MCP entry label counts
   (it does: the MCP tool's changes appear in the menu; bump).

Every PR: `npm test` exact, the relevant UI scripts, and no golden or engine change. Docs updated in each PR for what it moves
(`docs/reference.md` gets its entry in the same batch of work, per CLAUDE.md).

## Constraints

- Single-file offline build; no new runtime dependency. A parser for the static guard is a dev dependency only, if used.
- `core/` stays DOM-free; the edit module imports the store and `cloneState`, nothing from `ui/`.
- The engine never imports the edit module (it is a store-layer module; `tests/engine_purity.js` lists it with the store modules).
- Hot paths are untouched: `applyEdit` runs on user events, never in the year loop.

## Calls made by the designer (owner to check)

- **Redo is included** (a Redo section in the menu, Ctrl+Y / Cmd+Shift+Z). Cheap with snapshots; drop it if unwanted.
- **50 entries**, memory only, no persistence across reloads.
- **Keyboard shortcuts** only outside text boxes.
- **The toast stays** for the nine big actions; field edits do not toast.
- **The edit module lives in `src/shared/core/edits.js`** as a state module; the UI stays in `src/shared/ui/plans/undo.js`.
- **The MCP tool records one entry per call.**
- **Estimate and unusual-assumption dismissals are recorded** when the user clicks them (they change what the page shows); the
  automatic pruning during render is not.
- **One setup-wizard run is one entry**, "Setup wizard" (a group from open to close).
- **Loading a scenario during a preview stays refused**, as today, rather than reverting the preview first.
- **Whole-state replacements get their own functions** (`replaceState`, `recordEntry`, `swapState`) in PR 1, rather than letting
  `fn` assign or return a new state, so the guard can keep `assignState` to the edit module alone.

## Left to the builder

- Exact label wording and the relative-time format.
- The static guard's detection method (regex or AST), within the rules above.
- The control's styling, within the existing topbar button styles and both themes.
- How `afterRestore` orders its re-sync calls, as long as it matches today's Undo click.
