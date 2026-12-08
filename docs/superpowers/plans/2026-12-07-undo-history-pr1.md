# Undo history PR 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A labelled, 50-entry undo history with redo behind a topbar Undo control in both planners, built on the edit module
(`applyEdit` and friends) that PRs 2-4 extend into the single write path for `state`. The nine existing undo actions move onto it,
`snapshotForUndo` is deleted, and two guards (static and runtime, the runtime one in report mode) start tracking every other
writer.

**Architecture:** A DOM-free state module `src/shared/core/edits.js` holds the history (whole-state snapshots) and every
function that writes or replaces `state`. It tells the UI about changes through `onHistoryChange` listeners. `src/shared/ui/plans/undo.js`
keeps the toast and adds the topbar control, the menu and the keyboard shortcuts. A static AST guard (`tests/state_writes.js`)
ratchets the files that still write `state` directly; a test-only runtime check reports writes made outside the edit module.

**Tech Stack:** Plain ES modules bundled by esbuild into the single-file planners; Vitest 5 (`tests/unit/`); Playwright UI scripts at the
repo root; espree + eslint-scope (already dev dependencies) for the static guard.

**Spec:** `docs/superpowers/specs/2026-12-07-undo-history-design.md` (approved 2026-12-07). Read it first. This plan builds the
spec's PR 1 only.

## Global Constraints

- Before Task 1: `git fetch` and rebase this branch on `origin/main` (other PRs may have merged), then `npm install` (the worktree
  has no `node_modules`).
- Behavior-identical outside the new control: no engine, golden, row or `tests/snapshot.js` change. Only `tests/snapshot_ui.js`
  baselines change (the topbar), updated in Task 6 with `node tests/snapshot_ui.js --update`, said in the commit.
- History limit: 50 entries. Memory only; nothing persists across reloads.
- The nine labels stay exactly as today: `Removed <row title lower-cased>`, `Kept: <move label>`, `Reset to example data`,
  `Loaded "<name or scenario>"`, `Removed the federal rate change`, `Applied the federal rate rise`, `Removed the benefit cut`,
  `Applied the Trustees' benefit cut`, `Applied claiming ages`, `Applied plan`, `Cleared applied plan`.
- `applyEdit` neither renders nor autosaves; every caller keeps its own `render()` / `scheduleRender` / `flushRender` /
  `saveInputs()` calls exactly as today.
- The view preferences an entry carries are `{ mode, logScale }` (store `mode`, chart-prefs `logScale`): captured when an entry
  opens, restored by undo only if they differed when it closed.
- History entries are never the live state: undo and redo assign a `cloneState` copy.
- Project rules from CLAUDE.md apply: line-1 purpose comment on every new module, two-space indentation inside modules, the
  `// load-time:` comment rule for module-level initializers, `npm run analyze` after adding a module, exact comparisons in
  Vitest (`toBe` / `toStrictEqual`), Vitest loads `src/` only through `world()`.
- Version badges bump by one in each planner (`src/us/index.html`, `src/canada/index.html`, the `<span>V…</span>` in the `<h1>`)
  from whatever `main` holds after the rebase.

## Review Focus

1. **A write made while the page draws** (the unusual-assumption dismissal that clears itself when a value comes back into range):
   it must never become an "Other changes" entry, or the Undo button would undo only that, forever. Tests: Task 4 Vitest
   `the render-time prune records nothing`, Task 5 `dismissed warning, then an action that clears it, then Undo twice`.
2. **Undo with nothing to undo** (double-click on the last entry, Ctrl+Z on an empty history): no throw, no state change.
   Tests: Task 1 `undoTo on an empty history returns false`, Task 5 `double-click Undo on one entry`.
3. **Reload:** the history is empty and the control disabled after a reload, while the plan itself is restored by autosave.
   Test: Task 5 `after reload: control disabled, plan kept`.
4. **Preview round trip:** entries made before Run / Try are back, unchanged, after Revert; Keep adds exactly one entry,
   `Kept: …`, on top of them. Tests: Task 4 (Vitest stash) and Task 5 (`market scenario: history stashed and restored`,
   `move preview: Keep adds one entry`).
5. **Edits typed after an action, while field edits are not yet recorded (PRs 1-3):** an undo or redo never throws them away; they
   become an "Other changes" entry first. Tests: Task 1 `an outside write becomes "Other changes" before the next undo`, Task 5
   `typing after an action is not lost`. (The 50-entry cap stays covered by Task 1 `history keeps the newest 50`.)

---

### Task 1: The edit module

**Files:**
- Create: `src/shared/core/edits.js`
- Create: `tests/unit/shared/edits.test.js`
- Modify: `tests/state_modules.js` (a block for `edits.js`)
- Modify: `tests/engine-purity.json` (add `src/shared/core/edits.js` to `storeModules`)
- Regenerate: `docs/superpowers/inventory/*` (`npm run analyze`)

**Interfaces:**
- Consumes: `state`, `assignState`, `mode`, `assignMode` from `src/shared/core/store.js`; `logScale`, `assignLogScale` from
  `src/shared/core/chart-prefs.js`; `cloneState` from `src/shared/core/analysis/scenario-helpers.js`.
- Produces (all named exports of `src/shared/core/edits.js`):
  - `HISTORY_LIMIT = 50`
  - `applyEdit(label, fn, opts = {})` → `void`. `label`: `string | ((before, after) => string) | null`; `fn(s)` gets the live
    state; `opts`: `{ merge?: string, record?: boolean, toast?: boolean }`.
  - `closeEdit(mergeKey: string)` → `void`: closes the open entry only if its `merge` key is `mergeKey`; a no-op otherwise, and
    always a no-op inside a running `fn` or an open group (so the wizard's `change` events in PR 2 cannot split its group)
  - `beginGroup(label: string)` / `endGroup()` → `void`
  - `replaceState(label: string | null, next: object, opts = {})` → `void` (`opts.toast`)
  - `recordEntry(label: string, before: object, opts = {})` → `void` (`opts.toast`)
  - `swapState(next: object)` → `void`
  - `withTemporaryState(temp: object, fn: () => T)` → `T`
  - `undoTo(index: number)` → `boolean` (0 = newest; undoes entries 0..index; assigns the state and, where recorded, the view)
  - `redo(count = 1)` → `boolean`
  - `history()` → `Array<{ id: number, label: string, time: number }>` newest first; `redoList()` → same shape, next redo first
  - `clearHistory()` → `void`
  - `stashHistory()` → `object` (opaque); `restoreHistory(stash: object | null)` → `void` (null leaves both lists empty)
  - `onHistoryChange(listener)` → `() => void` (unsubscribe). `listener({ kind, label, toast })`, `kind` one of
    `'record' | 'undo' | 'redo' | 'clear' | 'restore'`; `id`, `label` and `toast` only on `'record'`.
  - `checkStateWrites()` → `void`: sets the baseline (below) when it is still null, otherwise runs `absorbOutsideWrites()`; Task 3
    adds the test-mode report. Each country's `render()` and `renderDeferred()` call it first.
  - `absorbOutsideWrites()` → `boolean` (true when it recorded or extended an "Other changes" entry)
  - `undoThrough(id: number)` → `boolean`: absorbs first, then undoes every entry from the newest through the one with that `id`
    (false if it is gone). The UI undoes by id; `undoTo(index)` stays for tests and for "undo the newest".
  - `OTHER_CHANGES_LABEL = 'Other changes'`
  - `indexOfEntry(id: number)` → `number` (the entry's current index in `history()`, -1 once undone or dropped)

**Semantics the tests pin** (the implementer writes the bodies):
- An entry is `{ id, label, before, view, viewAfter, merge, toast, time }`: `id` a module counter (never reused), `before` is
  `cloneState(state)` taken when it opens, `view` is `{ mode, logScale }` at open and `viewAfter` the same at close.
- **One push path.** Every recorded entry, whether from a close, `replaceState` or `recordEntry`, goes through one internal `push`: it
  sets `viewAfter` and `time = Date.now()`, pushes, drops the oldest beyond 50, clears the redo list, and notifies
  `{ kind: 'record', id, label, toast }`.
- **Open/join/close:** `applyEdit` with no open entry opens one, runs `fn(state)`, and closes it unless `opts.merge` is set. With
  an open entry of the same `merge` key, it only runs `fn`. With a different key, or with no key while a merge entry is open, it
  closes the open entry first. A call made while another `applyEdit`'s `fn` is running, or while a group is open, joins: no new
  entry, its own `merge` and `label` ignored. `replaceState` and `recordEntry` called inside an `fn` or a group join in the same way
  (`replaceState`'s write happens; neither records an entry of its own). `swapState` never joins (below).
- **Comparisons use a key-sorted JSON** (`stableJson(x)`, a small module helper): `setPlanStartKey` deletes and re-adds keys, and a
  plain `JSON.stringify` would see a reordering as a change. `committedJson` and every equality test below use it.
- **Close:** evaluate a function label as `label(before, state)`. Drop the entry when `stableJson(before) === stableJson(state)`
  and `view` equals the current view, **unless the entry has `toast: true`** (the nine actions toast today even when they change nothing;
  that stays). Otherwise `push`.
- **`record: false`:** joins an open entry or group if there is one; otherwise writes with no entry and does not touch the redo list.
- **Throw:** no rollback. If `fn` throws, the entry it is in is closed as usual (recorded if anything changed, so the user can undo
  it; joined calls stay in their outer entry) and the error is rethrown. Defined the same way for a first call, a merged keystroke and a
  joined call.
- **`replaceState(label, next)`:** outside a join `label` must be a string (throw a `TypeError` for null); it closes any open entry,
  opens one, `assignState(next)`, closes it. **`recordEntry(label, before)`:** inside an `fn` or a group it joins (records nothing, like
  `replaceState`); otherwise it closes any open entry, then `push`es `{ label, before: cloneState(before), view: current view }`
  without writing.
- **`clearHistory()`** empties both lists and re-baselines `committedJson` to the current state.
- **`swapState(next)`:** throws if called inside an `fn` or a group (a swap is never part of an edit). Otherwise it closes any open
  entry, then `assignState(next)`; no entry.
- **`stashHistory()` / `restoreHistory(stash)`:** each first closes any open entry or group (into the history that is current at
  that moment), then swaps the lists, and notifies `'clear'` / `'restore'`.
- **Undo:** close any open entry or group first. For each entry undone (newest first) push `{ ...entry, after: cloneState(state) }`
  onto the redo list, then `assignState(cloneState(entry.before))`, and, if `entry.view` differs from `entry.viewAfter`, assign
  `entry.view`. Notify `'undo'`. **Redo** is the mirror image: assign `cloneState(r.after)`, assign `r.viewAfter` if it differs from
  `r.view`, move the entry back to the history (same `id`), notify `'redo'`.
- `indexOfEntry(id)` → `number` (-1 if gone): added to the exports, for the toast.
- **Outside writes ("Other changes"; owner decision 2026-12-07).** Until PR 4, some modules still write `state` directly. A whole-state
  undo would silently throw those writes away, so the module keeps `committedJson`, the JSON of the state as the edit module last
  left it. It is set at the end of **every** edit-module call that writes or restores: every `applyEdit` (joined and `record: false`
  included), a close, `replaceState`, `swapState`, an undo, a redo, `restoreHistory`, `clearHistory`; and by `checkStateWrites()` when
  it is still null (the first render after start-up sets the baseline). `absorbOutsideWrites()`: when no entry or group is open and
  `committedJson` is set and differs from `stableJson(state)`:
  - if the newest entry is an "Other changes" entry that this function recorded and nothing has been pushed, undone or redone since,
    it **extends** it (keeps its `before`, sets `viewAfter` and `time` to now, notifies `'record'` again with the same `id`);
  - otherwise it `push`es `{ label: OTHER_CHANGES_LABEL, before: JSON.parse(committedJson), view: current view }` (so it clears the
    redo list like any new change);
  - either way it updates `committedJson`.

  It runs in `checkStateWrites()`, so **at every render**: the menu, the button's title and the redo list are current as soon as the
  page redraws after a direct write, and a run of typing between two actions is one "Other changes" entry with the time of its last
  change. It also runs first in every edit-module entry point that is not a join (opening an entry, `beginGroup`, `replaceState`,
  `recordEntry`, `swapState`, `undoTo`, `undoThrough`, `redo`, `stashHistory`, `restoreHistory`, `withTemporaryState`), for a write
  made after the last render. While an entry or group is open, an outside write simply belongs to it (its `before` predates it).
  Cost: one key-sorted stringify of a few KB per render and per user action, next to a full projection.
- **Deviation from the spec, on purpose:** `undoTo` / `redo` assign the view themselves and return a boolean, instead of returning the
  view for the UI to assign. `afterRestore()` (Task 4) reads the live `mode` / `logScale`, so the result is the same.
- **`withTemporaryState`:** keeps the current state object, assigns `temp`, runs `fn`, and in `finally` assigns the kept object back
  (same identity); records nothing.

- [ ] **Step 1: Write the failing tests** in `tests/unit/shared/edits.test.js` (one world per `it`; `const w = await world(); await w.setState({...}); const E = await w.load('shared/core/edits.js'); const store = await w.load('shared/core/store.js');` and read `store.state` fresh each time):

```js
it('applyEdit records one entry with the before state', ...)
  // setState({ retireAgeA: 55 }); E.applyEdit('A', (s) => { s.retireAgeA = 58; });
  expect(E.history().map((h) => h.label)).toStrictEqual(['A']);
  E.undoTo(0); expect(store.state.retireAgeA).toBe(55);
it('merge: three keystrokes are one entry; the function label sees the final value', ...)
  // applyEdit((b, a) => `${b.retireAgeA} → ${a.retireAgeA}`, set 5 / 56 / 58, { merge: 'field:retireAgeA' }) x3, closeEdit('field:retireAgeA')
  expect(E.history().map((h) => h.label)).toStrictEqual(['55 → 58']);
it('a different merge key closes the open entry first', ...)        // two entries, newest first
it('a no-op edit is dropped, unless it toasts', ...)                    // 55 → 58 → 55 (merge 'field:retireAgeA') then closeEdit('field:retireAgeA'): history() is []; applyEdit('T', () => {}, { toast: true }): ['T']
it('recordEntry clears the redo list', ...)                            // edit, undoTo(0), recordEntry('K', before): redoList() is [], redo() returns false
it('stashHistory closes an open merge entry into the main history', ...)  // open merge entry, stashHistory(), restoreHistory(stash): labels include it
it('swapState inside an fn throws; replaceState(null) outside a join throws', ...)
it('indexOfEntry follows an entry as newer ones are added', ...)       // id of 'A'; after 'B', indexOfEntry(idA) is 1
it('an outside write becomes "Other changes" before the next undo', ...)
  // checkStateWrites(); applyEdit('A', s => s.retireAgeA = 58); store.state.spending = 1 (direct); undoTo(0):
  // spending is back to its old value, retireAgeA is still 58, history() labels are ['A'], redoList() labels are ['Other changes']
it('undoThrough(id) undoes through that entry even after an outside write', ...)
  // edit 'A' (keep its id), direct write, undoThrough(idA): both undone; state equals the one before 'A'
it('an outside write clears the redo list', ...)                       // edit, undoTo(0), direct write, redo(): returns false, the direct write kept
it('no "Other changes" before the baseline is set, or while an entry is open', ...)
it('checkStateWrites records "Other changes", and extends it while nothing else happens', ...)
  // baseline; direct write 1; checkStateWrites(); direct write 2; checkStateWrites(): one entry, its before is the pre-write-1 state
it('a key reordering is not a change', ...)                           // delete then re-add a key with the same value: checkStateWrites() records nothing
it('closeEdit(key) closes only its own merge entry, and is a no-op inside a group', ...)
  // merge 'field:a' open, closeEdit('field:b'): still open; beginGroup('G'), applyEdit(.., { merge: 'field:a' }), closeEdit('field:a'),
  // another edit, endGroup(): labels ['G']
it('a joined edit inside a group moves the baseline', ...)            // beginGroup, joined applyEdit, checkStateWrites(): no "Other changes"; endGroup(): one entry
it('recordEntry inside a group joins', ...)
it('clearHistory re-baselines', ...)                                   // direct write, clearHistory(), checkStateWrites(): history() is []
it('a nested applyEdit joins the outer entry', ...)                    // outer 'Outer' calls applyEdit('Inner', ...): labels ['Outer']
it('a group is one entry; an empty group records nothing', ...)
it('record:false joins an open entry, and writes with no entry otherwise', ...)
it('applyEdit: a throwing fn rethrows and records what it changed', ...)
  // expect(() => E.applyEdit('X', (s) => { s.retireAgeA = 99; throw new Error('boom'); })).toThrow('boom');
  expect(store.state.retireAgeA).toBe(99); expect(E.history().map((h) => h.label)).toStrictEqual(['X']);
  E.undoTo(0); expect(store.state.retireAgeA).toBe(55);
it('history keeps the newest 50', ...)                                 // 51 edits labelled '1'..'51': length 50, newest '51', oldest '2'; undoTo(49) restores the value before edit '2'
it('undoTo(2) undoes the three newest entries; redo(2) redoes two', ...)
it('a new recorded edit clears the redo list', ...)
it('undoTo on an empty history returns false', ...)                    // returns false; state object identity unchanged
it('undo never makes an entry the live state', ...)                    // undo, mutate store.state, redo, undo: the value is the original before
it('view is restored only when the entry changed it', ...)
  // assignMode('nominal') between two edits: undoing an edit that did not change the view keeps 'nominal';
  // an edit whose fn calls assignMode('real') is undone back to 'nominal', even after a later assignMode('real') toggle;
  // redo of that edit assigns 'real'
it('replaceState records; inside an applyEdit it joins', ...)
it('recordEntry records a given before without writing', ...)
it('swapState and withTemporaryState record nothing; withTemporaryState restores the same object on a throw', ...)
it('stash and restore: the stashed lists come back unchanged; restoreHistory(null) empties both', ...)
it('onHistoryChange: record carries label and toast; unsubscribe stops calls', ...)
```

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run tests/unit/shared/edits.test.js`
Expected: FAIL (cannot load `shared/core/edits.js`).

- [ ] **Step 3: Implement `src/shared/core/edits.js`** to the interfaces and semantics above. Line 1: `// The edit module: the undo history and the functions that write or replace state`. Module-level `let`s for the history,
  the redo list, the open entry, the nesting depth, the group and the listeners; the empty `Set`/array initializers need the
  `// load-time:` comment.

- [ ] **Step 4: Run the tests, then shuffled, then both projects**

Run: `npx vitest run tests/unit/shared/edits.test.js` → PASS. Then `npx vitest run tests/unit/shared/edits.test.js --sequence.shuffle` → PASS, and
`npm run test:unit` → PASS.

- [ ] **Step 5: Register the module.** Add `src/shared/core/edits.js` to `storeModules` in `tests/engine-purity.json`; add a block to
  `tests/state_modules.js` that loads it in plain Node and checks `HISTORY_LIMIT === 50`, `history()` is `[]`, and one
  `applyEdit` on a stub state (`store.assignState({ a: 1 })`) records one entry. Run `npm run analyze`.

Run: `node tests/state_modules.js && node tests/engine_purity.js && node scripts/module-map.js --check --require-purpose` → all pass.

- [ ] **Step 6: Commit** — `Undo PR 1: the edit module (history, applyEdit, replace/swap, stash)`.

---

### Task 2: The static guard

**Files:**
- Create: `tests/state_writes.js`, `tests/state-writes.json`
- Modify: `tests/npm_test.js` (add `'state_writes'` to the structural-guard group, after `'engine_purity'`)
- Modify: `docs/architecture/test-inventory.md`

**Interfaces:**
- Consumes: the export names of Task 1 (`applyEdit`, `withTemporaryState`).
- Produces: `node tests/state_writes.js` (check) and `node tests/state_writes.js --write` (rewrite the JSON from the current tree);
  `tests/state-writes.json` = `{ "<path from repo root>": <count>, ... }`, sorted by path.

**What counts as one write** (parse every `.js` under `src/` with espree, `ecmaVersion: 'latest', sourceType: 'module'`, and
resolve references with eslint-scope; a reference counts only when it resolves to an import binding whose imported name
(`imported.name`, not the local alias) is `state` or `assignState` and whose source resolves, relative to the importing file, to
`src/shared/core/store.js` (core files import it as `'../store.js'`), so a parameter or local called `state` does not count):
- an `AssignmentExpression` (any operator) or `UpdateExpression` whose target is that `state` or a member chain rooted at it;
- `delete` of such a member chain;
- a call of a member chain rooted at `state` whose last property is one of `push splice pop shift unshift sort reverse fill copyWithin`;
- `Object.assign(<chain rooted at state>, …)`;
- a call of `assignState`.

Not counted: a write lexically inside a function passed as an argument to a call of `applyEdit` or `withTemporaryState` imported
from `edits.js`, and every write inside `src/shared/core/edits.js` and `src/shared/core/store.js`.

**Failures:** a file with writes that is not in the JSON; a count above its JSON count; a count below it (message: `lower
<file> to <n> in tests/state-writes.json`); a JSON entry for a file with no writes (`remove <file>`).

- [ ] **Step 1: Write the guard's self-test cases** at the bottom of `tests/state_writes.js` as an in-memory check run before the
  scan (parse literal sources, assert counts): `state.a = 1` → 1; `state.list.push(x)` → 1; `delete state[k]` → 1;
  `Object.assign(state, p)` → 1; `assignState(x)` → 1; `applyEdit('L', (s) => { state.a = 1; })` → 0; a function with a
  parameter `state` writing `state.a = 1` → 0; `item.a = 1` → 0.
- [ ] **Step 2: Run it** — `node tests/state_writes.js` → fails (no JSON yet).
- [ ] **Step 3: Implement** the scan and the self-test; run `node tests/state_writes.js --write`.
- [ ] **Step 4: Check the JSON against the spec's inventory.** It must list every file of the spec's writer table except
  `edits.js` / `store.js` (the nine callers are still unmigrated here). The list-row alias writes (`item[f.key] = …`) and the
  clamps' `s[k] = …` are not in it (the runtime check, Task 3, covers them). Run `node tests/state_writes.js` → passes.
- [ ] **Step 5: Register and document.** Add it to `tests/npm_test.js`; add its line to `test-inventory.md`. Run `npm test` → passes.
- [ ] **Step 6: Commit** — `Undo PR 1: the state-writes guard (ratchet of direct writers)`.

---

### Task 3: The runtime check (report mode)

**Files:**
- Modify: `src/shared/core/edits.js` (`checkStateWrites`)
- Modify: `src/us/ui/results/render.js`, `src/canada/ui/results/render.js` (call it first in `render` and `renderDeferred`)
- Create: `tests/helpers/check-state-writes.js`
- Modify: `tests/ui_scripts.js`, `docs/architecture/test-inventory.md`
- Test: `tests/unit/shared/edits.test.js` (two more cases)

**Interfaces:**
- Consumes: Task 1's edit module.
- Produces: the page console line `state written outside applyEdit: <comma-separated top-level keys>`; the env var
  `STATE_WRITES_DIR` (set by `tests/ui_scripts.js`) where the preload writes `<script>.json` (`{ "<key>": <count> }`).

**Behavior:** the report runs only when `globalThis.__testCheckStateWrites === true`, read once when the module loads (`// load-time:`
comment). One report point: `absorbOutsideWrites()`, just before it records or extends an "Other changes" entry. It lists the
top-level keys whose JSON differs from `committedJson`, and `console.warn`s the line above once per distinct key set (a module-level
`Set` of reported sets). The absorb itself is unchanged. PR 4 turns the report into a throw at the same point.

- [ ] **Step 1: Failing Vitest cases** — `checkStateWrites reports a write made outside applyEdit` (set
  `globalThis.__testCheckStateWrites = true` before `w.load`, spy on `console.warn` with `vi.spyOn`, call `checkStateWrites()` once (baseline), write `store.state.retireAgeA = 60`
  directly, call `checkStateWrites()`; expect one warn with `'state written outside applyEdit: retireAgeA'`) and `checkStateWrites is
  silent after applyEdit writes`, and `the report does not change what is recorded` (with and without the global, the same
  `history()` labels after the same sequence). Delete the global in `afterEach`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/shared/edits.test.js` → the new cases FAIL.
- [ ] **Step 3: Implement** the report; call `checkStateWrites()` as the first statement of both `render()` and both `renderDeferred()`
  (this is also what makes Task 1's render-time absorb happen in the page).
- [ ] **Step 4: The preload.** `tests/helpers/check-state-writes.js`, patterned on `tests/helpers/hold-guidance.js`: adds the init
  script `globalThis.__testCheckStateWrites = true;` to every context and page, listens to each context's `console` events, counts the
  keys of the lines above, and on process exit writes `<STATE_WRITES_DIR>/<script basename>.json` when the env var is set.
  `tests/ui_scripts.js` preloads it for every script (HOLD_OFF ones too: a second `-r`), creates a fresh temp dir for
  `STATE_WRITES_DIR`, and after the run prints `state writes outside applyEdit (report mode):` then one line per key with its total
  count and the scripts that hit it. Report mode never fails the run.
- [ ] **Step 5: Verify.** `npm run test:unit` → PASS. `npm run build && node tests/ui_scripts.js test_dynamic_lists.js test_move_preview.js`
  → both `ok`, and the report lists keys (field and list writes are expected at this point). Note the full report in the PR
  description later (Task 6).
- [ ] **Step 6: Commit** — `Undo PR 1: the runtime state-writes check, report mode`.

---

### Task 4: The nine actions and the preview modes on the edit module

**Files:**
- Modify: `src/shared/ui/plans/undo.js` (toast driven by `onHistoryChange`; `snapshotForUndo` and `clearUndo` deleted;
  `afterRestore()` added)
- Modify: `src/shared/ui/inputs/dynamic-list-editing.js`, `src/shared/ui/plans/move-preview.js`,
  `src/shared/ui/plans/move-preview-snapshot.js`, `src/shared/ui/plans/market-scenario-mode.js`,
  `src/shared/ui/plans/market-scenario-snapshot.js`, `src/shared/ui/plans/reset-plan.js`, `src/shared/ui/plans/scenarios.js`,
  `src/us/ui/inputs/fed-rate-change-button.js`, `src/us/ui/inputs/ss-benefit-cut-button.js`, `src/us/ui/results/claiming-card.js`,
  `src/us/ui/results/plan-optimizer.js`
- Modify: `tests/state-writes.json` (lower or remove each migrated file)
- Test: `tests/unit/shared/edits.test.js` (preview sequences), existing UI scripts

**Interfaces:**
- Consumes: Task 1 exports.
- Produces: `afterRestore()` in `undo.js` (exported; Task 5 calls it): `document.getElementById('logScaleToggle').checked = logScale;
  syncControls(); syncContributionControls(); setMode(mode); render(); saveInputs();` (today's Undo click after its assigns);
  `movePreview.history` (the stash, a new field of the preview object); `scenarioHistory` / `assignScenarioHistory` in
  `market-scenario-snapshot.js`.

**The moves** (each caller keeps its render / save / sync / banner calls, in the same order, after the write):
- **Remove a list row:** `applyEdit(label, (s) => { s[spec.key].splice(i, 1); if (spec.onRemove) spec.onRemove(i); }, { toast: true })`.
- **Benefit-cut and federal-rate buttons:** their writes inside `applyEdit(label, fn, { toast: true })`. Their start-year `change`
  rules stay as they are (PR 3).
- **Claiming card Apply, plan Apply, plan Clear:** their writes inside `applyEdit(label, fn, { toast: true })`. In
  plan-optimizer, `candidate.madeFor = storedPlanFingerprint(state)` stays before the call (it reads the pre-edit state, as today).
- **Load scenario:** `replaceState(label, withoutMarketScenario(normalizeState(sc.state)), { toast: true })`; the `if (scenarioSnapshot || movePreview) return;` guard stays.
- **Reset:** after `revertMove(); revertMarketScenario();`, `applyEdit('Reset to example data', () => { replaceState(null, <the
  defaults copy, unchanged>); assignMode('real'); assignLogScale(false); }, { toast: true })`, then the rest unchanged. Confirm text
  becomes exactly: `Reset all inputs to the generic example data? This replaces what's saved in this browser. You can undo it from
  the Undo menu until you reload the page.`
- **Try:** `assignMovePreview({ real: cloneState(state), label, history: stashHistory() })`, then `swapState(normalizeState(...))`
  in place of `assignState`; hide the toast (the notify of `'clear'` from a stash does it, see below).
- **Keep:** `restoreHistory(movePreview.history)` then `recordEntry('Kept: ' + label, real, { toast: true })`, before
  `assignMovePreview(null)`.
- **Revert (move):** `swapState(movePreview.real)`, `restoreHistory(movePreview.history)`.
- **Run (market scenario):** `assignScenarioHistory(stashHistory())`, `swapState(...)`. **Revert:** `swapState(scenarioSnapshot)`,
  `restoreHistory(scenarioHistory)`, `assignScenarioHistory(null)`.
- `stashHistory()` and `restoreHistory()` notify `'clear'` and `'restore'`; `undo.js` hides the toast on both, so the toast
  behaves as `clearUndo` made it behave.
- **Toast:** `undo.js` subscribes once in `wireUndoButton()`: on `'record'` with `toast: true` it shows the label (today's markup,
  text and 10 s timer) and keeps the event's `id`; on `'undo'`, `'clear'` and `'restore'` it hides. The toast's Undo button calls
  `undoThrough(id)` (hiding and doing nothing more if it returns false), then `afterRestore()`. So from PR 2 on, an edit made while the toast
  is up does not change what the toast's button undoes.
- **`__test_replaceState`** (both `install-test-hooks.js` files) replaces its `assignState(normalizeState(raw))` with
  `swapState(normalizeState(raw))`, then calls `clearHistory()` and drops the stashes (`movePreview.history` goes with `movePreview`;
  `assignScenarioHistory(null)`), so a test that seeds a state starts with an empty history and a fresh baseline.
- **The render-time prune** (`computeUnusualAssumptions`, `src/shared/core/inputs/estimates.js`): its two `splice`s go inside
  `applyEdit(null, (s) => …, { record: false })` (moved here from the spec's PR 3: in PR 1 it would otherwise make a phantom
  "Other changes" entry after any action that clears a dismissed warning).

- [ ] **Step 1: Failing Vitest cases** for the preview sequences, with the edit module alone: `move preview: Try stashes, Keep restores
  and adds one entry` (two entries, `stashHistory`, an edit, `restoreHistory(stash)`, `recordEntry('Kept: x', real)`: labels
  `['Kept: x', 'B', 'A']`), `market scenario: Revert restores the stash unchanged`, and `the render-time prune records nothing`
  (load `shared/core/inputs/estimates.js` too: dismiss an out-of-range assumption in the state, `checkStateWrites()` for the baseline,
  an edit that brings the value into range, `computeUnusualAssumptions()`, `checkStateWrites()`: `history()` is that one edit, and
  `undoTo(0)` restores the value and the dismissal).
- [ ] **Step 2: Run** → they pass already if Task 1 is right (they pin the sequence for Task 4's callers); if one fails, fix Task 1's module.
- [ ] **Step 3: Move the nine callers and the preview modes** as listed. Delete `snapshotForUndo` and `clearUndo`.
- [ ] **Step 4: Ratchet.** `node tests/state_writes.js` → fails with `lower …` / `remove …` lines; apply them to the JSON. Expect
  `undo.js`, `move-preview.js`, `market-scenario-mode.js`, `reset-plan.js`, `scenarios.js`, `claiming-card.js` and `plan-optimizer.js`
  removed, the two US button files lowered 4 → 1 (their start-year rule), and `dynamic-list-editing.js` lowered 2 → 1 (the add row's `push` stays until PR 3), and `src/shared/core/inputs/estimates.js` removed (the prune). Run again → passes.
- [ ] **Step 5: Verify.** `npm test` → passes (exact). `npm run build && node tests/ui_scripts.js test_dynamic_lists.js test_move_preview.js
  test_market_scenario_mode.js test_market_scenario.js test_claiming_card.js test_plan_optimizer.js test_ss_benefit_cut.js
  test_fed_rate_change.js test_other_assets.js test_spending_and_fi_widgets.js` → all `ok` (they exercise the toast and its Undo).
- [ ] **Step 6: Commit** — `Undo PR 1: the nine undo actions and the preview modes on the edit module`.

---

### Task 5: The topbar control, the menu, redo and the keyboard

**Files:**
- Create: `src/shared/partials/undoMenu.html`
- Modify: `src/us/index.html`, `src/canada/index.html` (include the partial inside `.topbar-actions`, just before `#resetBtn`;
  split the line so the `<!-- @@include undoMenu -->` is on its own line)
- Modify: `src/shared/styles/styles.css`, `src/shared/ui/plans/undo.js`, `src/shared/ui/install-test-hooks.js`
- Create: `test_undo_history.js` (root)

**Interfaces:**
- Consumes: Task 1 exports; `afterRestore()` from Task 4.
- Produces: the test hook `window.__test_undoHistory()` → `{ undo: string[], redo: string[] }` (labels, newest / next first);
  element ids `undoDd`, `undoBtn`, `undoMenuBtn`, `undoPanel`, `undoList`, `redoSection`, `redoList`.

**The markup** (the partial):
```html
<div class="undo-dd" id="undoDd"><button type="button" class="btn-card" id="undoBtn" disabled>↶ Undo</button><button type="button" class="btn-card" id="undoMenuBtn" aria-haspopup="true" aria-expanded="false" aria-label="Undo history" disabled>▾</button><div class="undo-panel" id="undoPanel" hidden role="menu" aria-label="Undo history"><ol id="undoList"></ol><div id="redoSection" hidden><div class="undo-sep">Redo</div><ol id="redoList"></ol></div></div></div>
```
- `#undoBtn`: disabled when `history()` is empty; its `title` is `Undo: <newest label>` or `Nothing to undo`. Click: `undoTo(0)`,
  `afterRestore()`.
- `#undoMenuBtn`: disabled when both lists are empty; toggles `#undoPanel` and `aria-expanded`. Closes on an outside click and on Escape,
  like `#dollarModePanel`. The panel is rebuilt on every `onHistoryChange` and on open.
- Each undo row: `<li><button type="button" role="menuitem" data-undo-id="<entry id>">label<span class="undo-time">time</span></button></li>`;
  click: `undoThrough(id)`, `afterRestore()`, close the panel. Each redo row: `data-redo-index="i"`; click: `redo(i + 1)`, then
  `afterRestore()`, close the panel.
- **Every** undo or redo path (the button, a menu row, the toast, both shortcuts) calls `afterRestore()`, and only when the edit-module
  call returned true.
- No absorb on hover, focus or menu open: the render-time absorb (Task 1) keeps the lists current.
- Times: `just now` under 60 s, `N min ago` under 60 min, `N h ago` after.
- `.undo-dd{position:relative}` like `.dollar-mode-dd`. Panel CSS follows `.dollar-mode-panel` (`position:absolute; right:0;
  z-index:30`, card colours, both themes) with `max-height: 60vh; overflow-y: auto;` and `width: min(320px, calc(100vw - 24px))`;
  at `max-width: 520px` the panel is `position:fixed; left:12px; right:12px; width:auto; top:<below the topbar>` (the control can wrap
  to the left of a row there, where a right-anchored panel would run off-screen).
- **Keyboard:** a `keydown` listener on `document`: Ctrl+Z / Cmd+Z (no Shift) → undo; Ctrl+Y or Ctrl+Shift+Z / Cmd+Shift+Z → redo; ignored
  when `e.target` is a text-editable `input` (type `text`, `number`, `search`, `email`, `tel`, `url`, `password`, `date`, `month`,
  or no type), a `textarea`, a `select` or `[contenteditable]`, or the wizard overlay is open. A focused slider, checkbox or radio does
  not block it (after a drag or a click, focus stays there). Calls `preventDefault()`
  only when it acts.

- [ ] **Step 1: Write `test_undo_history.js`** (US and Canada pages from `dist/`, standard script shape of the other root scripts:
  `ok(name, cond)` and exit 1 on a failure; `__test_flushRender()` before reading rows):
  - `US: control disabled on a fresh page`;
  - `US: three actions listed newest first` (first add a row to a list through its Add button, which PR 1 does not record directly,
    `__test_flushRender()`, and capture the state and rows after it; then the benefit-cut button, the federal-rate button, remove
    that row: `__test_undoHistory().undo` equals the three labels newest first followed by `Other changes` (the add), and
    `#undoList li` has 4 rows);
  - `US: dismissed warning, then an action that clears it, then Undo twice` (dismiss the "Social Security before retirement" warning,
    apply claiming ages that clear its condition, click `#undoBtn`: the claiming ages are back and `history()` is empty, so the second
    click finds the button disabled; no "Other changes" entry at any point);
  - `US: Reset, then undo from the menu, view restored` (switch to future dollars and turn log scale on, Reset, open the menu, click
    `Reset to example data`: the state, `#nominalBtn`'s active class and `#logScaleToggle.checked` are back);
  - `US: load a scenario, undo from the menu` (save a scenario through the scenario UI, change a field, load it, undo: the field's value
    from before the load);
  - `US: menu click on the third row restores the state before all three` (deep-equal to the state captured before the first action;
    `window.fireProjectionRows` equal to the rows captured then);
  - `US: redo(2) from the menu`;
  - `US: Ctrl+Z on the page undoes; Ctrl+Z inside #retireAgeA does not` (after the in-field key, `__test_undoHistory().redo` is
    still empty: no app undo ran);
  - `US: Ctrl+Z after a slider drag undoes` (focus left on a range input does not block it);
  - `US: Ctrl+Shift+Z redoes`;
  - `US: typing after an action is not lost` (benefit-cut button, then type a new value into `#retireAgeA` and press Tab, then click
    `#undoBtn`: `retireAgeA` is back to its old value and the benefit cut is still on; `__test_undoHistory().undo[0]` is the cut's label
    and `.redo[0]` is `Other changes`);
  - `US: the menu row undoes its own entry after typing` (an action, type into a field, `__test_flushRender()`, open the menu: the top
    row is `Other changes`; click the action's row: both undone);
  - `US: typing on a fresh page enables Undo` (type into a field, press Tab, `__test_flushRender()`: `#undoBtn` is enabled with title
    `Undo: Other changes`; Ctrl+Z restores the value; Ctrl+Y brings it back);
  - `US: double-click Undo on one entry` (no page error, state equals the before-state, control disabled);
  - `US: market scenario: history stashed and restored` (one entry, Run → control disabled, Revert → the one entry back);
  - `US: move preview: Keep adds one entry` (one entry, Try, Keep → labels `['Kept: …', <first>]`);
  - `US: after reload: control disabled, plan kept` (an edit that autosaves, reload, `#undoBtn` disabled, the field keeps its value);
  - `Canada: remove a list row, undo from the menu`;
  - `mobile 390×844: no horizontal overflow with the menu open` (`scrollWidth > clientWidth` is false, and `#undoPanel`'s bounding
    rect has `left >= 0` and `right <= innerWidth`).
  Count `pageerror` events and assert 0 at the end.
- [ ] **Step 2: Run it** — `npm run build && node test_undo_history.js` → FAIL (no control).
- [ ] **Step 3: Implement** the partial, the includes, the CSS, the control, the menu, redo, the keyboard and the test hook.
- [ ] **Step 4: Run** — `npm run build && node test_undo_history.js` → PASS; then `node tests/ui_scripts.js test_undo_history.js` → `ok`.
- [ ] **Step 5: Commit** — `Undo PR 1: the topbar Undo control, menu, redo and shortcuts`.

---

### Task 6: Docs, badges, snapshots, full run

**Files:**
- Modify: `README.md` (feature list: the Undo menu, its 50 entries, redo, shortcuts; the nine actions; field edits come in a later PR),
  `CLAUDE.md` (state modules: add `src/shared/core/edits.js`; in "State and the sanctioned writes", one sentence: the nine undo
  actions and the preview modes write through `edits.js`, and `tests/state_writes.js` ratchets the direct writers; the toast/undo
  mention follows), `docs/architecture/module-system.md` (the edit module beside the state modules; the guard),
  `docs/architecture/inputs-and-ui.md` (the undo section: history, the control, the toast, the preview stash),
  `docs/architecture/test-inventory.md` (`test_undo_history.js`, `edits.test.js`), `docs/reference.md` (a dated entry: the undo
  history, PR 1 of 4, and the spec's ordering traps 1-12 in one line each), `docs/roadmap.md` (item 6: in progress, the spec's path)
- Modify: `src/us/index.html`, `src/canada/index.html` (badges +1)
- Update: `tests/snapshot_ui.js` baselines

- [ ] **Step 1: Write the docs and bump the badges.**
- [ ] **Step 2: Snapshots** — `npm run build && node tests/snapshot_ui.js --update`; then `node tests/snapshot.js` → passes with no
  update (engine unchanged).
- [ ] **Step 3: Full run** — `npm test` → passes; `npm run test:ui` → every script `ok`; copy the report-mode summary it prints.
- [ ] **Step 4: Commit** — `Undo PR 1: docs, version badges (US V<n>, Canada V<m>), UI snapshots updated for the topbar control`.
- [ ] **Step 5: PR** — open against `main`, titled `Undo history PR 1: the edit module, the Undo menu and the nine actions`; the body
  lists the six tasks, the badges, the snapshot update, and the report-mode summary of writes still outside `applyEdit` (PRs 2-4 move them).
