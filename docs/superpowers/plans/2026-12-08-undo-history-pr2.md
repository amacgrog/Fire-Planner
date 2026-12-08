# Undo history PR 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Field edits become labelled undo entries: the registered sidebar fields (typed boxes, sliders, selects, checkboxes), the
button groups and one "Setup wizard" entry per wizard run all write `state` through `applyEdit`, so they no longer show as
"Other changes". Plus the topbar control's deferred polish from PR 1's reviews.

**Architecture:** Every writer moves its writes into an `applyEdit` `fn` (PR 1's API, unchanged). A typed box or slider opens a
merge entry (`field:<key>`) on its first `input` and closes it on `change` (then flushes the render, in the spec's order) or on `blur`
(a value typed back to its original fires no `change`); a select, checkbox or button is one non-merging `applyEdit`, then its
redraw. The wizard is one `beginGroup('Setup wizard')` / `endGroup()` from open to close. Labels are `(before, after) => string`
functions built by one new UI module, `src/shared/ui/inputs/field-edit.js`.

A render-time write after a field's entry closed (the unusual-assumption prune, `record: false`) records nothing and moves the
baseline; undoing the field still brings the pruned dismissal back, because the entry's `before` is a whole-state copy from before
the edit. So there is no need to hold an entry open across a render, and report mode keeps seeing any direct writer that runs during
a render (spec trap 5).

**Review round 1 (Opus, 2026-12-08):** applied: the spec's close-then-flush order (no `editAndRender`), the wizard's Escape blur,
unique field names, pins marked as pins, CLAUDE.md's typed-field bullet, the slider seed, boolean button keys, the test listener
cleanup. Accepted as is: each keyboard step on a focused slider is its own entry (Chromium fires `input` + `change` per arrow
press, like a committed typed value); values are shown as the field displays them, with no `%` added to percent boxes (the label
names the field; FIELDS carries no unit). Deferred to PR 4 (added to its notes): no `withTemporaryState` `fn` may move focus or
hide a focused field, since the `blur` / `change` it fires would call `closeEdit`, which throws there.

**Tech Stack:** Plain ES modules bundled by esbuild; Vitest 5 (`tests/unit/`); Playwright UI scripts at the repo root.

**Spec:** `docs/superpowers/specs/2026-12-07-undo-history-design.md` (approved 2026-12-07), sections "The PRs" (PR 2), "Field
edits", "Ordering traps" and "Writer inventory". PR 1's plan, `docs/superpowers/plans/2026-12-07-undo-history-pr1.md`, describes the
edit module's semantics; PR 1 is merged (#154).

## Global Constraints

- PR 1's API in `src/shared/core/edits.js` is not changed: PR 2 only adds callers. If a task seems to need an edit-module change,
  stop and report it.
- No engine, golden, row, `tests/snapshot.js` or `tests/snapshot_ui.js` baseline change. No render-timing change: every caller keeps
  its `scheduleRender` / `flushRender` / `render()` / `saveInputs()` calls; only their order relative to `closeEdit` is set below.
- `applyEdit` neither renders nor autosaves.
- `endGroup()` and `closeEdit()` throw inside a `withTemporaryState` scope: never put either in a `finally` that can run inside one,
  and never wrap a `withTemporaryState` call in a `try { … } finally { endGroup() }`.
- Merge keys: `field:<FIELDS key>` for the typed boxes and sliders (list rows are PR 3: `list:<listKey>:<rowIndex>:<field>`). Selects,
  checkboxes and buttons do not merge.
- Field names in labels are unique within a planner (spec: "the partner where the field is per partner").
- Label format (builder's wording within it): `<field name>: <old> → <new>`; just `<field name>` when the two formatted values are
  equal (a clamp changed another field). The group's label is exactly `Setup wizard`.
- Version badges: US `V226` → `V227`, Canada `V108` → `V109` (the `<span>V…</span>` in each `src/<country>/index.html` `<h1>`; re-check
  `main` first and bump by one from whatever it holds).
- Project rules from CLAUDE.md: line-1 purpose comment on the new module, two-space indentation, `// load-time:` comments,
  `npm run analyze` after adding a module, exact comparisons in Vitest, Vitest loads `src/` only through `world()`.
- Never commit the owner's real scenario figures (public repo): test values are made up.

## Review Focus

1. **A value typed and then typed back, then focus leaves** (no `change` event fires, since the value equals the value at focus):
   the entry must close on `blur` and be dropped, so a later outside write is its own "Other changes" entry and never mislabelled as
   this field. Test: Task 1 `US: typed back to the old value records nothing`.
2. **A dismissed warning whose value an edit brings back into range** (spec trap 11), both when the debounced render runs while
   the entry is open (a slow typist) and when it runs only in the flush after `change` (fast typing then Tab): one entry with the
   field's label, no "Other changes", and undo brings the dismissal back. Tests: Task 1 Vitest `a prune during an open field entry is
   undone with it` (a pin of PR 1's join), Playwright `US: undoing a typed field restores a dismissal the edit pruned`.
3. **A clamp that moves another field** (Partner A starting age typed above the retirement age): one entry; undo restores both.
   Test: Task 1 `US: a clamped edit is one entry; undo restores both fields`.
4. **Clicking the button that is already selected:** no entry. Test: Task 2 `US: re-clicking the active button records nothing`.
5. **Every way out of the wizard** (Close, ✕, Escape, overlay click) ends its group; Escape with the wizard closed ends nothing; a
   run that changes nothing records nothing. Tests: Task 3 `wizard: one entry per run, every way out`, `wizard: an empty run
   records nothing`.

---

### Task 1: Registered fields through `applyEdit`, with labels

**Files:**
- Create: `src/shared/ui/inputs/field-edit.js`
- Modify: `src/shared/ui/inputs/field-search.js` (import `mainLabelText` and `groupBreadcrumb` from the new module; delete its nested copies)
- Modify: `src/shared/ui/install-test-hooks.js` (`window.__test_fieldNames()`)
- Modify: `src/shared/ui/inputs/field-listeners.js`
- Modify: `src/us/ui/inputs/fields.js` (the profit-sharing clamp; hooks that take a state argument)
- Modify: `src/shared/ui/mcp-tools.js` (one call: pass `state` to the hook)
- Modify: `tests/state-writes.json` (remove `field-listeners.js`; `src/us/ui/inputs/fields.js` 3 → 2)
- Test: `tests/unit/shared/edits.test.js`, `test_undo_history.js`

**Interfaces:**
- Consumes: `applyEdit`, `closeEdit` from `src/shared/core/edits.js`.
- Produces (named exports of `src/shared/ui/inputs/field-edit.js`):
  - `mainLabelText(label: HTMLLabelElement) → string` and `groupBreadcrumb(fieldEl: Element) → string` — moved unchanged from
    `field-search.js`.
  - `fieldName(id: string) → string` — the base name: `mainLabelText` of `label[for=id]`; else the element's `aria-label`; else the
    label inside the element's closest `.field` / `.range-field`; else `id`. When another FIELDS key of the planner has the same base
    name, append ` (<groupBreadcrumb>)`; if that still collides and the key ends in `A` / `B` with its sibling in FIELDS, append
    ` (Partner A)` / ` (Partner B)` instead. Known collisions: `mortgageYears` / `buyTerm`, `extraPrincipal` / `buyExtraPrincipal`
    (both planners), `iraBackdoorA` / `iraBackdoorB`. Names are computed on first use and cached per key.
  - `fieldValueText(field, v) → string` — `field.out(v)` when the field has `out`; a `.money` element → `'$' + Number(v).toLocaleString('en-US')`;
    `type: 'bool'` → `'on'` / `'off'`; a `<select>` → the text of its option whose value is `String(v)` (else `String(v)`); else `String(v)`.
  - `fieldEditLabel(field) → (before, after) => string` — the label format above, from `fieldName(field.key)` and `fieldValueText`.
  - `choiceEditLabel(name: string, key: string, idByValue: Record<string, string>) → (before, after) => string` — values shown as
    the trimmed text of the button `idByValue[String(v)]` (else `String(v)`); a boolean key is keyed `'true'` / `'false'`
    (`buyCash`). Used by Task 2.
  - `window.__test_fieldNames() → Record<string, string>` (test hook): `fieldName` of every FIELDS key that has an element.
- The registry hooks get the state: `field.onInput(s)` and `field.onChange(s)` are called with the state object (`s` inside `fn`;
  the MCP tool passes `state`). Hooks that ignore arguments (Canada's clamps, `clamps.js`) are unchanged.

- [ ] **Step 1: Write the failing Vitest case** in `tests/unit/shared/edits.test.js`:

```js
it('a prune during an open field entry is undone with it', async () => {
  const { w, E, store } = await setup({ returnRate: 15, dismissedUnusualAssumptions: ['returnRate'] });
  const est = await w.load('shared/core/inputs/estimates.js');
  E.checkStateWrites(); // the baseline
  E.applyEdit('R', (s) => { s.returnRate = 7; }, { merge: 'field:returnRate' });
  est.computeUnusualAssumptions(); // the render: 7 is in range, so the dismissal is pruned (record: false joins)
  expect(store.state.dismissedUnusualAssumptions).toStrictEqual([]);
  E.closeEdit('field:returnRate');
  expect(labels(E.history())).toStrictEqual(['R']);
  expect(E.undoTo(0)).toBe(true);
  expect(store.state.returnRate).toBe(15);
  expect(store.state.dismissedUnusualAssumptions).toStrictEqual(['returnRate']);
});
```

This pins PR 1's join rule (the slow-typist path, a render while the entry is open); it passes already. Run
`npx vitest run tests/unit/shared/edits.test.js` and confirm it passes on both projects (if it fails, stop and report: the edit
module is not to be changed here).

- [ ] **Step 2: Write the Playwright cases** in `test_undo_history.js` (US unless noted; values are made up). The cases marked
  *pin* pass on today's code and guard a PR 2 detail; the rest must fail first.
  - `US: a typed field is one entry with old → new`: seed `spending: 60000`, `typeInto('spending', 72000)` (fill + Tab, no wait);
    `hist().undo[0]` is `'Annual household spending: $60,000 → $72,000'`; Undo restores `spending === 60000`, the box shows
    `$60,000`, and `fireProjectionRows` equals the rows before the edit.
  - `US: a slider drag is one entry`: open with `{ seed: SEED }` (`retireAgeA: 55`); in one `evaluate`, set `#retireAgeA`'s `.value`
    to 56, 57, 58, dispatching a bubbling `input` after each, then one `change`; one entry `'Partner A retirement age: Age 55 → Age 58'`.
  - `US: typed back to the old value records nothing` (*pin* for the `blur` close; it fails if Step 4 leaves out the `blur`
    listener): seed `spending: 60000`; focus `#spending`, `page.fill` 61000, `page.fill` 60000, then `blur`; `hist().undo` is empty;
    then, in an `evaluate` that does not move focus, write a list-row box (set its value and dispatch `input`, a PR 3 writer) and
    flush; `hist().undo` equals `[OTHER]`.
  - `US: a clamped edit is one entry; undo restores both fields`: seed `ageA: 50, retireAgeA: 55`; `typeInto('ageA', 60)`; one
    entry `'Partner A starting age: 50 → 60'`, `retireAgeA === 60`; Undo → `ageA === 50 && retireAgeA === 55`.
  - `US: undoing a typed field restores a dismissal the edit pruned`: seed `returnRate: 15, dismissedUnusualAssumptions: ['returnRate']`;
    `typeInto('returnRate', 7)` (fill + Tab, no pause); the state's dismissals are `[]`; `hist().undo` equals
    `['Investment return: 15 → 7']` (no `OTHER`); Undo → `returnRate === 15` and the dismissals are `['returnRate']`.
  - `US: a checkbox is one entry`: click `#ltcEnabled`; one entry `'Model long-term care costs: off → on'`; Undo restores it.
  - `field names are unique` (both planners): the values of `__test_fieldNames()` have no duplicates, and
    `mortgageYears` and `buyTerm` differ.
  - `Canada: a typed field is one entry`: the first case's shape on a Canada money field.
  - Update the PR 1 cases that used a typed field to produce `OTHER` (`Ctrl+Z after a slider drag`, `typing after an action is not
    lost`, `the toast hides when typing records a newer entry`, `the menu row undoes its own entry after typing`, `typing on a fresh
    page enables Undo`): expect the field's new label instead of `OTHER`. Keep at least one `OTHER` case, driven by a list-row box
    (a PR 3 writer) instead of a sidebar field, so the absorb path stays covered.

Run: `npm run build && node test_undo_history.js` — Expected: the non-pin cases FAIL (entries read `Other changes`; no hook).

- [ ] **Step 3: Create `src/shared/ui/inputs/field-edit.js`** with the exports above, switch `field-search.js` to the imported
  `mainLabelText` and `groupBreadcrumb`, and add the `__test_fieldNames` hook.

- [ ] **Step 4: Move the writes in `field-listeners.js` into `applyEdit`.**
  - Number fields, `input`: `applyEdit(fieldEditLabel(field), (s) => { <the value write>; <the dismissal splice>; field.onInput?.(s); }, { merge: 'field:' + id })`;
    the DOM syncs, `scheduleRender`, `saveInputs` and `syncAfter` stay after it, as today.
  - Number fields, `change`: `closeEdit('field:' + id)` then `flushRender()` (the spec's order). Add a `blur` listener:
    `closeEdit('field:' + id)` (`change` fires before `blur`, so this is a no-op after a committed value).
  - DOM-wired fields, `change`: `applyEdit(fieldEditLabel(field), (s) => { <the value write>; <the choice dismissal splice>; field.onChange?.(s); })`
    (no merge), then the resyncs, `render()` and `saveInputs()` as today.
  - The file no longer imports `state` for writing (it may still read it nowhere; drop the import if unused).

- [ ] **Step 5: The US hooks.** In `src/us/ui/inputs/fields.js`: `clampProfitSharing(s, key)` writes `s[key]`, and both profit-sharing
  entries are `onInput: (s) => clampProfitSharing(s, '<key>')`; the hooks already passing `state` (`clampSsStartAges`,
  `clampSsBenefitCutPct`, `clampFedRateChangePct`, the `ssLateStartEnabled` `onChange`) take `s` and pass it. The two start-year
  `onChange`s stay as they are (PR 4). In `src/shared/ui/mcp-tools.js` the hook call becomes `(field.onInput || field.onChange)?.(state)`.

- [ ] **Step 6: Lower the ratchet.** `tests/state-writes.json`: delete `src/shared/ui/inputs/field-listeners.js`; set
  `src/us/ui/inputs/fields.js` to 2. Run `node tests/state_writes.js` — Expected: PASS.

- [ ] **Step 7: Verify.** `npm run analyze`; `npx vitest run tests/unit/shared/edits.test.js`; `npm run build && node test_undo_history.js`
  — Expected: all PASS, no `pageerror`.

- [ ] **Step 8: Commit** — `git add` the files above plus `docs/superpowers/inventory/`; message `Undo PR 2: field edits through applyEdit, with labels`.

---

### Task 2: The button groups

**Files:**
- Modify: `src/shared/ui/inputs/bond-start-buttons.js`, `src/shared/ui/inputs/housing-buttons.js`, `src/us/ui/inputs/pension-buttons.js`,
  `src/us/ui/inputs/filing-status-buttons.js`, `src/us/ui/inputs/contribution-buttons.js`, `src/us/ui/inputs/withdrawal-timing-buttons.js`,
  `src/canada/ui/inputs/pension-buttons.js`
- Modify: `tests/state-writes.json` (remove all seven files)
- Test: `test_undo_history.js`

**Interfaces:**
- Consumes: `applyEdit` (`src/shared/core/edits.js`), `choiceEditLabel` (Task 1).

- [ ] **Step 1: Write the Playwright cases** (all fail first except the *pin*):
  - `US: a button group is one entry`: click `#rentBtn` (tenure `own` → `rent`); `hist().undo[0]` is `'Housing: Own → Rent'`; Undo
    restores `tenure === 'own'` and `#ownBtn` has class `active`.
  - `US: home purchase, a boolean key`: with `tenure: 'rentThenBuy'`, click `#buyCashBtn`; label `'Home purchase: Mortgage → Cash'`.
  - `US: re-clicking the active button records nothing` (*pin*): click `#ownBtn` while `tenure === 'own'`; `hist().undo` is unchanged.
  - `US: a per-partner type button`: `#k401RothBtnA`; label `'Partner A 401(k): Traditional → Roth'`.
  - `Canada: the pension buttons`: `#pensionABtn`; one entry; Undo restores `pensionCoverage`.

Run: `npm run build && node test_undo_history.js` — Expected: the new cases FAIL (`Other changes`).

- [ ] **Step 2: Each setter becomes** `applyEdit(choiceEditLabel(NAME, key, IDS), (s) => { s[key] = value; })` followed by
  `syncControls(); render(); saveInputs();` as today, where `IDS` maps each value (as `String(value)`) to its button id (the ids the
  module already wires). Names (builder may
  polish): `Bond reserve start`, `Housing`, `Home price basis`, `Home purchase` (mortgage / cash), `Pension coverage`,
  `Filing status`, `Partner A income type` / `Partner B …`, `Partner A 401(k)` / `Partner A IRA` / `Partner B …`, `Withdrawal timing`.
  No module imports `state` for writing afterwards.

- [ ] **Step 3: Lower the ratchet** (remove the seven entries) and run `node tests/state_writes.js` — Expected: PASS.

- [ ] **Step 4: Verify** `npm run build && node test_undo_history.js` — Expected: PASS.

- [ ] **Step 5: Commit** — `Undo PR 2: the button groups through applyEdit`.

---

### Task 3: The setup wizard as one entry

**Files:**
- Modify: `src/shared/ui/wizard.js`
- Test: `test_undo_history.js`

**Interfaces:**
- Consumes: `beginGroup`, `endGroup` from `src/shared/core/edits.js`.

- [ ] **Step 1: Write the failing Playwright cases:**
  - `wizard: one entry per run, every way out`: for each of Close (`#wizardCloseBtn`, after Next to step 2), ✕ (`#wizardXBtn`),
    Escape (keyboard, focus on a wizard button), and an overlay click (`#wizardOverlay` at its corner): open with `#wizardBtn`,
    change one mirrored wizard input (dispatch `change` on a `[data-wizard-mirror]` element with a new value) and, in one of the runs,
    the single-person checkbox and a goal checkbox; close. After each run `hist().undo[0]` is `'Setup wizard'` and the history grew
    by exactly one; Undo restores the state from before that run (goal list included).
  - `wizard: Escape from a typed box is one entry`: open, `page.fill` a mirrored wizard box (no Tab, so its `change` is still
    pending), press Escape; the history grew by exactly one, `'Setup wizard'`, and the real field holds the typed value.
  - `wizard: an empty run records nothing`: open, close with ✕; history unchanged.
  - `wizard: Escape with the wizard closed ends nothing`: open the wizard, change a field, close; then press Escape twice with the
    wizard closed and type into `#spending`; the newest entry is the spending edit, the one before it `Setup wizard`.

Run: `npm run build && node test_undo_history.js` — Expected: the new cases FAIL (one entry per mirrored field).

- [ ] **Step 2: Implement in `src/shared/ui/wizard.js`:** the `#wizardBtn` handler calls `beginGroup('Setup wizard')` just before
  adding `open` (only if the overlay is not already open). One module function `closeWizard()` replaces every
  `wizardOverlay.classList.remove('open')`: it returns at once when the overlay is not open; otherwise it blurs
  `document.activeElement` when that is inside `#wizardModal` (so a typed box's pending `change` drives the real field inside the
  group), then removes `open` and calls `endGroup()`. Close, ✕, Escape and the overlay click call it (Close keeps its after-close steps). No `try/finally` around either call.

- [ ] **Step 3: Verify** `npm run build && node test_undo_history.js` and `node tests/ui_scripts.js test_wizard*.js` (whichever root
  wizard scripts exist) — Expected: PASS.

- [ ] **Step 4: Commit** — `Undo PR 2: the setup wizard is one undo entry`.

---

### Task 4: The Undo control: focus, roles, shortcuts

**Files:**
- Modify: `src/shared/ui/plans/undo.js`, `src/shared/partials/undoMenu.html`
- Test: `test_undo_history.js`

- [ ] **Step 1: Write the Playwright cases** (all fail first except the *pin*):
  - `menu: focus returns to the menu button`: open the menu, focus the first row (`Tab` / `focus()`), press Enter → after the undo
    `document.activeElement.id === 'undoMenuBtn'`; open again, focus a row, press Escape → the panel is hidden and focus is on
    `#undoMenuBtn`. A mouse click outside the panel does not move focus to the button.
  - `menu: roles`: every `#undoPanel ol` and `#undoPanel li` has `role="none"`; `#redoSection` has `role="group"` and
    `aria-label="Redo"`; `.undo-sep` has `aria-hidden="true"`.
  - `shortcuts: wizard open blocks Ctrl+Z` (*pin*: PR 1's guard, now through `modalOpen`): record one entry, open the wizard, focus `#wizardNextBtn`, press Control+Z → history
    and state unchanged.
  - `shortcuts: the cash-flow dialog blocks Ctrl+Z`: same with `#sankeyOverlay` shown (open it the way `test_sankey*.js` does).
  - `shortcuts: a handled or composing key is ignored`: dispatch a `keydown` `{ key: 'z', ctrlKey: true, bubbles: true, cancelable: true }`
    on `document.body` after a capture-phase listener that calls `preventDefault()` on it → history unchanged; remove that listener
    in the same `evaluate`; dispatch one with `isComposing: true` → unchanged.

Run: `npm run build && node test_undo_history.js` — Expected: the new cases FAIL.

- [ ] **Step 2: Implement.**
  - Panel row click and Escape: note `panel.contains(document.activeElement)` before closing; if true, `menuBtn.focus()` after the
    undo / redo (the row is gone after the redraw).
  - `menuRow` sets `role="none"` on its `li`; the partial gives both `ol`s `role="none"`, `#redoSection` `role="group" aria-label="Redo"`,
    `.undo-sep` `aria-hidden="true"`.
  - `onUndoKey` returns early on `e.defaultPrevented || e.isComposing`. The wizard check becomes `modalOpen()`: true when any
    `[aria-modal="true"]` element is rendered (`getClientRects().length > 0`), which covers the wizard and the cash-flow dialog. The
    info bubble does not block (it is a tip, not a modal).

- [ ] **Step 3: Verify** `npm run build && node test_undo_history.js` — Expected: PASS. Snapshot baselines unaffected: `node tests/snapshot_ui.js` PASS.

- [ ] **Step 4: Commit** — `Undo PR 2: menu focus return, menu roles, shortcut guards`.

---

### Task 5: Docs, badges and the full check

**Files:**
- Modify: `src/us/index.html`, `src/canada/index.html` (badges), `README.md`, `CLAUDE.md`, `docs/architecture/inputs-and-ui.md`,
  `docs/architecture/test-inventory.md`, `docs/reference.md`, `docs/roadmap.md` (item 6 progress)

- [ ] **Step 1: Docs.**
  - `README.md` feature list: field edits, the button groups and a wizard run are undoable with their own labels.
  - `CLAUDE.md`, "State and the sanctioned writes": the field listeners, the button groups and the wizard now write through
    `src/shared/core/edits.js` (remove them from the direct-writer list; add "the field listeners and button groups (`field:<key>`
    merge entries) and the wizard (one `Setup wizard` group)" to the sentence about the undo actions); keep the rest.
  - `CLAUDE.md`, the Inputs bullet on typed fields: the `input` listener writes through `applyEdit` with merge key `field:<key>`,
    `change` calls `closeEdit` then `flushRender()`, and `blur` closes too. Gotcha, there and in `inputs-and-ui.md`: a test that
    dispatches only `input` leaves the field's entry open, and while it is open no "Other changes" entry is recorded (later direct
    writes join it); dispatch `change` (or blur the field) to close it.
  - `inputs-and-ui.md`, "Undo history": the field merge entries (`input` opens, `change` flushes then closes, `blur` closes),
    `field-edit.js` and the unique names, the wizard group (and its Escape blur), the shortcut guards (`modalOpen`, `defaultPrevented`, `isComposing`).
  - `test-inventory.md`: the new cases in `test_undo_history.js` and the Vitest case.
  - `docs/reference.md`: a section `## Undo history, PR 2 of 4 (2026-12-08; V227 US, V109 Canada)` — what moved, the close-then-flush order and why the dismissal is still restored (trap 11)
    and the blur close (Review Focus 1), and the writers the report-mode check still lists (Step 3).
- [ ] **Step 2: Badges** US `V227`, Canada `V109`.
- [ ] **Step 3: Full check.** `npm test` (exact; the structural guards include `state_writes.js` and the module map);
  `npm run test:ui` — Expected: PASS; copy the report-mode summary of writes still made outside `applyEdit` into the reference
  section (expected: list rows, plan start keys, survivor selects, headline tiles, goal chips, dismissal clicks — PR 3 — and MCP /
  test hooks — PR 4; any other key is a finding to report, not to fix here). The start-year `change` rules
  (`ss-benefit-cut-button.js`, `fed-rate-change-button.js`) are capture listeners on the box, so they run before the field's
  `change` closes its entry and join it: they are not expected in the report (the spec's table says they would be); say so in the
  reference section. They still move to `applyEdit` in PR 3.
- [ ] **Step 4: Mobile.** At 390×844, with the undo menu open after a field edit, `scrollWidth > clientWidth` is `false` (extend the
  existing mobile case in `test_undo_history.js`).
- [ ] **Step 5: Commit** — `Undo PR 2: docs, version badges (US V227, Canada V109)`.
