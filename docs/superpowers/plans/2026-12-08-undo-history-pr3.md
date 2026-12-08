# Undo history PR 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The add-as-you-go lists and the remaining hand-wired inputs write `state` through `applyEdit` with their own labels, so
none of them shows as "Other changes": list rows (add, every row box, the row name), the plan start inputs, the survivor start
selects, the headline withdrawal-rate boxes, the start-year `change` rules, the guidance goal chips, and the estimate and
unusual-assumption dismissal clicks.

**Architecture:** Each writer moves its writes into an `applyEdit` `fn` (PR 1's API, unchanged). Typed boxes open a merge entry on
their first `input` and close it on `change` (then flush, PR 2's order) or on `blur` / `focusout`; selects, checkboxes, buttons and
clicks are one non-merging `applyEdit`, then their redraw. DOM work (redraws, focus, event dispatch) stays outside `fn`. Labels are
`(before, after) => string` functions; the list-row one is a new export of `src/shared/ui/inputs/field-edit.js`. The asset-loan link
repairs (`unlinkAssetLoan` from a row's `onSet`, `remapAssetLoans` from `onRemove`) need no change of their own: their callers run
inside the row's `fn` once Task 1 lands (their signatures move in PR 4 with the clamps, per the spec's table).

**Review round 1 (Opus, 2026-12-08):** applied: the list row head is titled from the before row (a retyped loan stays `Loan 1`), the
list label never throws when a row is gone, every list case opens its closed group and clicks through the DOM, the chip pin tests the
lock, the dismissals use `domClick`, the income-stream case sets `wages` first, a literal asset seed, `let redraw`, the US `FIELDS`
import, the module-map check in each task, the extra UI scripts and the two docs passages (`module-system.md`, `inputs-and-ui.md`).

**Review round 2 (Fable, 2026-12-08):** applied: undo and redo force-redraw the lists (a focused row kept stale boxes), the
plan start toggles get unique names, the name box's `el.value` rewrite and tail stay outside `fn`, a Canada plan-start case, the
warning label from the card's own text, the MCP alias write noted for PR 4, the report-mode caveat, the stale `lists.md` / README
sentences, `fieldEditLabel({ key })` without a `FIELDS` import, and the estimate and survivor test preconditions.

**Tech Stack:** Plain ES modules bundled by esbuild; Playwright UI scripts at the repo root; plain-Node structural guards.

**Spec:** `docs/superpowers/specs/2026-12-07-undo-history-design.md` (approved 2026-12-07): "The PRs" (PR 3), "Field edits",
"Writer inventory", "Ordering traps". PR 1's plan (`docs/superpowers/plans/2026-12-07-undo-history-pr1.md`) gives the edit module's
semantics; PR 2's plan (`docs/superpowers/plans/2026-12-08-undo-history-pr2.md`) the field pattern this PR repeats.

**Base:** this branch is cut from PR 2's branch (`claude/undo-history-pr2-1f8f97`, amacgrog/Fire-Planner#155, open). When #155
merges, rebase onto `main` before opening the PR; if it is still open then, ask the owner whether to base the PR on PR 2's branch.

## Global Constraints

- PR 1's API in `src/shared/core/edits.js` is not changed: PR 3 only adds callers. If a task seems to need an edit-module change, stop
  and report it.
- No engine, golden, row, `tests/snapshot.js` or `tests/snapshot_ui.js` baseline change. No render-timing change: every caller keeps its
  `scheduleRender` / `flushRender` / `render()` / `saveInputs()` calls; only `closeEdit` is inserted before a `flushRender`.
- `applyEdit` neither renders nor autosaves. No DOM event is dispatched and no focus moved inside an `fn`.
- `endGroup()` and `closeEdit()` throw inside a `withTemporaryState` scope: never put either in a `finally` that can run inside one, and
  never wrap a `withTemporaryState` call in `try { … } finally { endGroup() }` (none of this PR's writers runs inside one).
- Merge keys: list-row typed boxes (`text`, `num`, `money`) `list:<listKey>:<rowIndex>:<fieldKey>` (spec); the hand-wired typed boxes
  `field:<key>` (`preStartIncomeA` etc., `fiWithdrawalRate`, and the start-year rules, which join their field's own entry). Selects,
  checkboxes, buttons and clicks do not merge.
- Label format (builder may polish wording, not shape): `<name>: <old> → <new>`; just `<name>` when the two shown values are equal.
  List rows: name = `<row head>, <field label>`. Fixed labels: add `Added <rowTitle lower-cased>` (mirrors PR 1's `Removed …`), goal
  chip `Goal on: <goal label>` / `Goal off: <goal label>`, estimate `Confirmed estimate: <field name>`, unusual assumption
  `Dismissed warning: <the warning's own label on the card>`. No new toast (the toast stays for PR 1's nine actions).
- Version badges: US `V227` → `V228`, Canada `V109` → `V110` (re-check the base and bump by one from what it holds).
- `tests/state-writes.json` is lowered in the task that moves each writer; `node tests/state_writes.js` passes after every task.
- Project rules from CLAUDE.md: two-space module indentation, `npm run analyze` after an export changes (Task 1), Playwright cases
  avoid fixed waits, a test that dispatches `input` and reads a render calls `__test_flushRender()` first.
- Never commit the owner's real scenario figures (public repo): test values are made up.

## Review Focus

1. **A row name typed and committed with no render** (the cash-flow card closed, so `change` draws nothing; PR 1's deferred note: the
   Undo button stayed disabled until the next edit call). The entry is pushed at `change`, so the button enables at once. Test: Task 1
   `US: a row name enables Undo with no render`.
2. **A row box typed, then the row's × clicked** (the click's `focusout` closes the box entry, then the removal): two entries, the
   removal newest; one undo brings the row back with the typed value, the next restores the old value. Test: Task 1 `US: typing in
   a row, then removing it, is two entries`.
3. **A loan an asset pays with, retyped to a card** (`unlinkAssetLoan` in the type field's `onSet`): one entry; undo restores both
   the loan type and the asset's link. Test: Task 1 `US: retyping a linked loan is one entry; undo restores the link`.
4. **The plan start month cleared while before-start keys are set** (`setPlanStartKey` prunes them): one entry; undo brings back the
   month and every pruned key. Test: Task 2 `US: clearing the plan start month is one entry; undo restores the pruned keys`.
5. **A row box typed back to its old value, then focus leaves** (no `change` fires): nothing recorded, and a later outside write is
   its own "Other changes" entry. Test: Task 1 `US: a row box typed back records nothing`.

---

### Task 1: List rows through `applyEdit`, with labels

**Files:**
- Modify: `src/shared/ui/inputs/field-edit.js` (new export `listEditLabel`)
- Modify: `src/shared/ui/plans/undo.js` (`afterRestore` force-redraws the lists)
- Modify: `src/shared/ui/inputs/dynamic-list-editing.js`
- Modify: `tests/state-writes.json` (remove `src/shared/ui/inputs/dynamic-list-editing.js`)
- Test: `test_undo_history.js`
- Regenerate: `docs/superpowers/inventory/` (`npm run analyze`)

**Interfaces:**
- Consumes: `applyEdit`, `closeEdit` (`src/shared/core/edits.js`); `mainLabelText` (`field-edit.js`).
- Produces: `listEditLabel(spec, i: number, f, el: HTMLElement) → (before, after) => string` in `field-edit.js`. Captured when called
  (the row may be redrawn before the entry closes): the field label `mainLabelText(label[for=el.id])` (else `f.label` when a string,
  else `f.key`) and, for a select, a map option value → trimmed option text. At close it reads `before[spec.key][i]` and
  `after[spec.key][i]`:
  - row head = `spec.rowTitle(i, beforeItem)` (the row as the user knew it, as add and remove title it: a loan retyped to a card is
    still `Loan 1`), plus ` · <name>` when the before row has a non-empty trimmed `name` and `f.key !== 'name'`;
  - when `before[spec.key][i]` or `after[spec.key][i]` is missing (a direct write folded into the open entry removed the row: the MCP
    tool and the test hooks still write `state` until PR 4), the label is `<rowTitle(i, null)>, <field label>`: the label function never
    throws (a throw at close would break `closeEdit`, `undoTo` and `redo`);
  - value text by `f.kind`: `money` → `'$' + Number(v || 0).toLocaleString('en-US')`; `check` → `on` / `off`; `select` → the map's text
    for `v === undefined ? '' : String(v)` (else `String(v)`); `text` → the value, or `(none)` when empty; otherwise `String(v)`, or
    `(blank)` when `v` is `undefined`;
  - result: `<head>, <field label>: <old> → <new>`, or `<head>, <field label>` when the two texts are equal.
- Merge key helper (local to `dynamic-list-editing.js`): `const mergeKey = (el) => 'list:' + spec.key + ':' + el.dataset.dynI + ':' + el.dataset.dynK`.

- [ ] **Step 1: Replace the test's outside writer.** In `test_undo_history.js`, `writeListRowBox` becomes `writeOutside(page)`: in one
  `evaluate`, `window.__test_getState().spending += 1000` (a test-hook write: PR 4), then `flush`. Every case that used
  `writeListRowBox` uses it; the case `US: a list-row box edit is recorded as Other changes` becomes `US: a write outside applyEdit is
  recorded as Other changes`. Update the header comment. Run `npm run build && node test_undo_history.js` — Expected: PASS (this step
  changes only the test's writer).

- [ ] **Step 2: Write the failing Playwright cases** (US unless noted; made-up values; `ADD = 'Added expense 1'` etc. computed from the
  row count before the add):
  - Update `US: three actions listed newest first` and its follow-ups (`the menu lists the labels`, `menu click on the third row…`,
    `redo(2) from the menu`): the add is now its own entry, so `OTHER` becomes `'Added expense <n>'` in each expected list.
  - `US: adding a row is one entry`: click `[data-dyn-add="extraExpenses"]`; `hist().undo[0] === 'Added expense <n>'`; Undo → the list
    length is back and `#extraExpenseFields .dyn-row` count matches.
  - `US: a typed row box is one entry`: add a row (one entry), `fill` its amount box (`input.money` of the new row) with 12000, Tab;
    `hist().undo[0]` is `'Expense <n>, <label>: $0 → $12,000'` (read `<label>` from the box's `label[for]` text in the test, no
    hard-coding); Undo → amount `0`, the box shows `$0` or empty as the list draws it today (compare with the value read before the edit).
  - `US: a row name enables Undo with no render` (Review Focus 1): on a seeded row (`extraExpenses: [{ name: '', amount: 1000, startAge: 65, endAge: 75,
    followGrowth: true, growth: 3 }]`, a fresh history), `fill` the row's name box `Consulting`, press Tab, and **without** `flush`, read: `#undoBtn` not
    disabled, its title `'Undo: Expense <n>, <name label>: (none) → Consulting'`. Undo → the name box is empty and the row header has
    no ` · Consulting`.
  - `US: a row box typed back records nothing` (Review Focus 5): add a row; focus its amount box, `fill` 5000, `fill` 0, blur;
    `hist().undo` is `[ADD]`; `writeOutside`; `hist().undo` is `[OTHER, ADD]`.
  - `US: typing in a row, then removing it, is two entries` (Review Focus 2): add a row, `fill` its amount 3000 (no Tab), then
    `page.click` its `[data-dyn-remove]` (a real click, so focus leaves the box first); `hist().undo` is `[<Removed …>, <the amount
    label>, ADD]`; Undo → the row is back with amount 3000; Undo → amount 0.
  - `US: a row select and a row checkbox are one entry each`: on a new income stream row (`incomeSources`), set its kind select to
    `wages` (dispatch `change`; an entry of its own), then change its owner select (A → B) and tick its `contribute` box (dispatch `change`); three entries, the newest two ending `: Partner A → Partner B` and `: off → on`
    (read the option texts from the select).
  - `US: retyping a linked loan is one entry; undo restores the link` (Review Focus 3): seed `loans: [{ name: 'Car', principal: 20000, balance: 15000,
    rate: 5, term: 5, type: 'amortized' }]` and `otherAssets: [{ name: 'Van', type: 'vehicle', owned: true, price: 20000, loan: 0 }]`
    (the link survives normalization: a fixed-term loan named by one asset); check `otherAssets[0].loan === 0` after load; change the loan's type select to `revolving` (dispatch `change`); one entry
    whose label starts `Loan 1 · Car, `; `otherAssets[0].loan === -1`; Undo → `loans[0].type === 'amortized'` and `otherAssets[0].loan === 0`.
  - `Canada: a typed row box is one entry`: the US typed-row shape on a Canada `extraExpenses` row.

  - `US: Ctrl+Z on a focused row checkbox redraws it`: on a new income stream row with kind `wages`, focus its `contribute` checkbox and
    `page.check` it (one entry), then press Control+Z with the focus still on it; the state's `contribute` is `false` and the checkbox
    is unticked.

  In the list cases Undo is `page.click('#undoBtn')` unless stated (the focus-in-list path is covered by the case above).
  Every list case opens the row's group first (`el.closest('details').open = true`, as `typeInto` does: `#extraExpensesGroup`,
  `#otherLoansGroup` and `#otherIncomeGroup` are closed by default, and a hidden element makes a Playwright action wait 30 s). Adds and
  selects go through `domClick` / `evaluate` + `dispatchEvent`; `page.click` is used only for the remove in Review Focus 2 (it needs the
  real focus change).

  Run: `npm run build && node test_undo_history.js` — Expected: the new and updated cases FAIL (`Other changes`).

- [ ] **Step 3: Add `listEditLabel`** to `field-edit.js` as specified above. In `undo.js`, `afterRestore` first force-redraws every
  list: `Object.keys(DYN).forEach((n) => renderDynList(n, true))` (`DYN` from `#country/core/seam-DYN`, `renderDynList` from
  `../inputs/dynamic-lists.js`), then its calls as today. Without it, `renderDynList`'s unforced path skips the rebuild while focus is in
  the list and the row count is unchanged, so after Ctrl+Z on a focused row checkbox (or an undo right after `fill` + Tab, which leaves
  focus in the next box) the boxes show the undone values. Run `node tests/ui_cycles.js` after the import.

- [ ] **Step 4: Move the writes in `dynamic-list-editing.js` into `applyEdit`.**
  - `apply(el, typed)`: compute `label = listEditLabel(spec, i, f, el)` and the options as now; declare `let redraw = false;`; then
    `applyEdit(label, (s) => { const item = s[spec.key][i]; <today's item[...] writes only>; if (f.kind !== 'text') redraw = !typed && f.onSet && item[f.key] !== prev && f.onSet(item, prev); }, typed || f.kind === 'text' ? { merge: mergeKey(el) } : {})`,
    with `prev = item[f.key]` read before the call. `fn` holds only the `item[...]` writes and `onSet`: the name box's `change` rewrite
    `el.value = item[f.key]` (the trimmed value) runs after `applyEdit`, and the text kind keeps its own tail and early return (title,
    `refreshLinked`, `saveInputs`, the render only while `#sankeyCard` is open) while the other kinds keep theirs.
    The name box's non-typed (`change`) write joins its own merge entry, and the `change` handler closes it right after (below). Every
    DOM step (title text, `renderDynList` / `dynApplyVisibility`, focus, `refreshLinked`, `scheduleRender` / `render`, `saveInputs`)
    stays after the `applyEdit`, in today's order. `item` for the early return is still read from `state` (a read).
  - `change` handler: the name box calls `apply(e.target)` then `closeEdit(mergeKey(e.target))`; the number / money branch does its box
    rewrites, then `closeEdit(mergeKey(e.target))`, then `flushRender()`.
  - New `focusout` listener on the container: for a `input[data-dyn-k]` that is not a checkbox, `closeEdit(mergeKey(e.target))` (a no-op
    after `change`).
  - Add: `if (state[spec.key].length >= LIST_MAX) return;` then
    `applyEdit('Added ' + spec.rowTitle(state[spec.key].length, null).toLowerCase(), (s) => { s[spec.key].push(spec.fresh()); })`, then
    today's redraw, render, save and focus.
  - The file keeps importing `state` for reads only.

- [ ] **Step 5: Lower the ratchet:** delete the `dynamic-list-editing.js` entry; `node tests/state_writes.js` — Expected: PASS.

- [ ] **Step 6: Verify.** `npm run analyze`; `npm run build && node test_undo_history.js` and `node tests/ui_scripts.js test_dynamic_lists.js test_other_assets.js test_cash_flow_chart.js test_revolving_debt.js test_children.js test_income_streams.js`
  — Expected: all PASS, no `pageerror`.

- [ ] **Step 7: Commit** — `git add` the files above plus `docs/superpowers/inventory/`; message `Undo PR 3: list rows through applyEdit, with labels`.

---

### Task 2: The hand-wired inputs: plan start, survivor selects, withdrawal-rate boxes, start-year rules

**Files:**
- Modify: `src/shared/ui/inputs/plan-start-inputs.js`, `src/shared/ui/mcp-tools.js` (one call),
  `src/us/ui/inputs/ss-survivor-inputs.js`, `src/shared/ui/results/headline-tiles.js`,
  `src/us/ui/inputs/ss-benefit-cut-button.js`, `src/us/ui/inputs/fed-rate-change-button.js`
- Modify: `tests/state-writes.json` (remove the five `src/` files above other than `mcp-tools.js`; `mcp-tools.js` keeps its count)
- Test: `test_undo_history.js`

**Interfaces:**
- Consumes: `applyEdit`, `closeEdit`; `fieldName`, `fieldEditLabel` (`field-edit.js`).
- Changes: `setPlanStartKey(s, key, value) → boolean` takes the state first (it writes `s` and prunes `s`); the wiring calls it inside
  `fn`, and `mcp-tools.js` passes `state` (the MCP tool stays a direct writer until PR 4).
- Produces: `planStartEditLabel(key) → (before, after) => string` (module-local): name `fieldName(key)` for the month and the money and
  `other` boxes; for the `false` / `true` kinds (the `Tax withheld` boxes: `preStartWithheldA/B`, `pensionWithheldA/B`, `ssWithheldA/B`,
  Canada `cppOasWithheldA/B`, eight with the same label) the label text plus its `<small>` text, `<label>, <small>` (unique; the test
  `plan start names are unique` checks it); value text by kind: `month` →
  the `#planStartMonth` / `#buyMonth` option text for `v === undefined ? '' : String(v)`; `money` → `'$' + (v ?? 0).toLocaleString('en-US')`;
  `other` → the select's option text for `v === 'other' ? 'other' : 'wages'`; `false` kind → `v !== false ? 'on' : 'off'`; `true` kind
  → `v === true ? 'on' : 'off'`.

- [ ] **Step 1: Write the failing Playwright cases** (US; made-up values):
  - `US: the plan start month is one entry`: select March on `#planStartMonth` (dispatch `change`); `hist().undo[0]` is
    `'Plan start month: Not set / January (full year) → March'`; Undo → `planStartMonth` absent.
  - `US: a before-start income box is one entry`: with `planStartMonth: 4` seeded, `typeInto('preStartIncomeA', 30000)`; one entry
    `'<fieldName>: $0 → $30,000'` (name read from the label in the test); Undo → the key absent.
  - `US: clearing the plan start month is one entry; undo restores the pruned keys` (Review Focus 4): seed `planStartMonth: 4,
    preStartIncomeA: 30000, pensionWithheldA: false`; set `#planStartMonth` to `''` (dispatch `change`); one entry, and the three keys
    are absent; Undo → all three back with their values.
  - `US: a withheld box has its own name`: seed `planStartMonth: 4`; untick `#pensionWithheldA` (dispatch `change`); one entry whose name
    differs from the label of `#preStartWithheldA` / `#ssWithheldA` (`plan start names are unique`: the names of all eight boxes differ),
    ending `: on → off`.
  - `Canada: the plan start month is one entry`, and `Canada: a before-start income box is one entry`: the two US shapes on Canada.
  - `US: a survivor start select is one entry`: with the widowed group visible (seed `singlePerson: true, ssWidowed: true, ageA: 55`), set
    `#ssSurvivorStartAge` to `62` (dispatch `change`); one entry ending `→ 62` (the option text, read in the test); Undo → `null`.
    Same for `#ssSurvivorCoupleStartAge` on a couple seed (`ageA: 55, ageB: 53`).
  - `US: the withdrawal-rate box is one entry`: `fill` the first `.swr-input` with `3.5`, Tab; one entry `'Withdrawal rate: 4% → 3.5%'`;
    Undo → `fiWithdrawalRate === 4` and both boxes show `4`.
  - `US: a start year committed without typing is one entry`: seed `ssBenefitCutPct: 22, ssBenefitCutStartYear: 2040`; set
    `#ssBenefitCutStartYear`'s value to `''` and dispatch only `change`; `hist().undo` is one entry named by the field (not `OTHER`),
    and the year is the default. Same for `#fedRateChangeYear`.

  Run: `npm run build && node test_undo_history.js` — Expected: the new cases FAIL.

- [ ] **Step 2: Plan start.** `setPlanStartKey(s, key, value)`; the month and non-money `change` listeners call
  `applyEdit(planStartEditLabel(key), (s) => setPlanStartKey(s, key, <value>))`; the money `input` listener the same with
  `{ merge: 'field:' + key }`; its `change` becomes `closeEdit('field:' + key)` then `flushRender()`, plus a `blur` listener
  `closeEdit('field:' + key)`. Redraws, render and save stay after, as today. `mcp-tools.js`: `setPlanStartKey(state, k, input[k])` (its write is now an alias the static guard cannot see: list it in the
  reference section's "left for PR 4" so PR 4 wraps that loop).

- [ ] **Step 3: Survivor selects.** Each `change` listener: `applyEdit(label, (s) => { s[id] = <value>; })`, then `render(); saveInputs();`.
  `label = fieldEditLabel({ key: id, out: (v) => <the select's option text for v === null ? '' : String(v)> })`.

- [ ] **Step 4: Withdrawal-rate boxes.** The `input` listener's write becomes
  `applyEdit(swrLabel, (s) => { s.fiWithdrawalRate = v; }, { merge: 'field:fiWithdrawalRate' })` (still only for a valid `v`); `change`
  becomes `closeEdit('field:fiWithdrawalRate')` then `flushRender()`; the `blur` listener calls `closeEdit('field:fiWithdrawalRate')`
  before its box rewrite. `swrLabel` = `(b, a) => b.fiWithdrawalRate === a.fiWithdrawalRate ? 'Withdrawal rate' : \`Withdrawal rate: ${b.fiWithdrawalRate}% → ${a.fiWithdrawalRate}%\``.

- [ ] **Step 5: Start-year rules.** In both `settleStartYear`s the write becomes
  `applyEdit(fieldEditLabel({ key: '<key>' }), (s) => { s.<key> = v; }, { merge: 'field:<key>' })` for `ssBenefitCutStartYear` /
  `fedRateChangeYear` (`fieldEditLabel` reads only `key`, `out` and `type`; no `FIELDS` import): inside the typed edit it joins the field's own open entry (the capture listener runs
  before the field listener's `change` closes it); with none open it opens one that the field's `change` closes.

- [ ] **Step 6: Lower the ratchet** and run `node tests/state_writes.js` — Expected: PASS.

- [ ] **Step 7: Verify.** `npm run build && node test_undo_history.js`; `node tests/ui_scripts.js test_plan_start_month.js test_ss_survivor.js
  test_ss_benefit_cut.js test_fed_rate_change.js test_spending_and_fi_widgets.js`; `node scripts/module-map.js --check` (or `npm run analyze`) (and any MCP script that sets plan start keys: `grep -l planStart test_*.js`) — Expected: PASS.

- [ ] **Step 8: Commit** — `Undo PR 3: plan start, survivor selects, withdrawal rate and start years through applyEdit`.

---

### Task 3: Goal chips and the dismissal clicks

**Files:**
- Modify: `src/shared/ui/results/guidance.js` (`setGoal`), `src/shared/ui/inputs/estimate-badges.js` (`dismissEstimateField`),
  `src/shared/ui/results/unusual-warnings.js` (`dismissUnusualAssumption`)
- Modify: `tests/state-writes.json` (remove the three files)
- Test: `test_undo_history.js`

**Interfaces:**
- Consumes: `applyEdit`; `fieldName`; the country `GOALS` (already imported by `guidance.js`).

- [ ] **Step 1: Write the failing Playwright cases** (US unless noted):
  - `US: a goal chip is one entry`: `domClick` the chip `[data-goal="spend"]` (read its text in the test); `hist().undo[0] === 'Goal on: <text>'`;
    click it again → `'Goal off: <text>'`; Undo twice → `guidanceGoals` as before.
  - `US: a goal chip is locked during a market scenario` (*pin*): run a market scenario the way the existing stash case does; the
    chip is `disabled` (`paintChips`), `domClick` on it dispatches nothing, and the in-mode history is unchanged.
  - `US: confirming an estimate is one entry`: after `flush`, `domClick` the first `.estimate-dismiss:not(.unusual-dismiss)` (badges sit in labels inside closed groups); the case
    first asserts one exists and must not pass vacuously: if a fresh page shows none, the implementer finds a seed that shows one and
    writes it into the test; one entry
    `'Confirmed estimate: <fieldName of its data-field>'` (read the name through `__test_fieldNames()` when the id is a field, else
    the label text); Undo → the id is not in `dismissedEstimates` and its badge shows again (after `flush`).
  - `US: dismissing an unusual-assumption warning is one entry`: seed `returnRate: 15`; `domClick` its `.unusual-dismiss` button in the warnings card (after `flush`; precedent: `test_ss_before_retirement_warning.js`);
    exactly one entry `'Dismissed warning: ' + <the row's .unusual-jump b text>`; the state after the click has `returnRate` in both
    `dismissedUnusualAssumptions` and `dismissedEstimates` (today's behavior, pinned); Undo → neither list holds it.
  - `Canada: a goal chip is one entry`.

  Run: `npm run build && node test_undo_history.js` — Expected: the new non-pin cases FAIL.

- [ ] **Step 2: Implement.**
  - `setGoal`: after the preview guard, `applyEdit((b, a) => …, (s) => { s.guidanceGoals = normalizeGoals(…as today, from s…); })`,
    the label `Goal on: <label>` when `key` is in the after list and not the before list, `Goal off: <label>` in the reverse case, and
    the goal label alone otherwise (`GOALS.find(g => g.key === key)?.label ?? key`). The `fromSetup` feature-box dispatch stays after the
    `applyEdit`, outside `fn` (inside the wizard's group both join it). Update the comment above `setGoal` ("takes no undo snapshot" →
    "one undo entry, or part of the wizard's group").
  - `dismissEstimateField(id)`: the guard as today, then `applyEdit('Confirmed estimate: ' + fieldName(id), (s) => { s.dismissedEstimates.push(id); })`,
    then the banner dismissal and save as today. One entry per call, so the guided review's Next is one entry per field.
  - The unusual-assumption ✓ (`.unusual-dismiss`) also carries the class `estimate-dismiss`, so today one click runs **both** document
    click handlers: it dismisses the warning and, when the id is not yet in `dismissedEstimates`, confirms the estimate too (with the
    first-run banner dismissal). Moved as is, that would be two entries per click. Keep the resulting state exactly, as one entry: the
    estimate-badges handler returns early for a button that also has `unusual-dismiss`; `dismissUnusualAssumption(id)` becomes one
    `applyEdit('Dismissed warning: ' + name, (s) => { <push id into dismissedUnusualAssumptions if absent>; <push id into
    dismissedEstimates if absent> })`, then `dismissFirstRunBanner()` when the estimate push happened, `saveInputs()`, and it returns
    true when either push happened (its caller then renders, as both handlers did). Whether the double dismissal is intended is a
    question for the owner (reported in the PR notes), not changed here. `name` is the warning's own label: the click handler passes
    `dismissBtn.closest('li')?.querySelector('.unusual-jump b')?.textContent` (the card shows condition warnings such as "Partner A Social
    Security starts while working", which `fieldName` would name as the start-age field), falling back to `fieldName(id)`;
    `dismissUnusualAssumption(id, name)`.

- [ ] **Step 3: Lower the ratchet** and run `node tests/state_writes.js` — Expected: PASS.

- [ ] **Step 4: Verify.** `npm run build && node test_undo_history.js`; `node tests/ui_scripts.js test_guidance.js test_guidance_answers.js
  test_ss_before_retirement_warning.js`; `node scripts/module-map.js --check` — Expected: PASS.

- [ ] **Step 5: Commit** — `Undo PR 3: goal chips and dismissal clicks through applyEdit`.

---

### Task 4: Docs, badges and the full check

**Files:**
- Modify: `src/us/index.html`, `src/canada/index.html` (badges), `README.md`, `CLAUDE.md`, `docs/architecture/inputs-and-ui.md`,
  `docs/architecture/module-system.md`,
  `docs/architecture/lists.md`, `docs/architecture/test-inventory.md`, `docs/reference.md`, `docs/roadmap.md` (item 6 progress)

- [ ] **Step 1: Docs.**
  - `README.md` feature list: list rows (add, each box, the name), the plan start inputs, the survivor selects, the withdrawal rate,
    goal chips and dismissals are undoable with their own labels.
  - `CLAUDE.md`, "State and the sanctioned writes": remove the writers this PR moved from the direct-writer list (`headline-tiles.js`,
    the survivor selects' listeners and `ss-survivor-inputs.js`, `plan-start-inputs.js`, the guidance goal chips, the start-year
    `change` rules of the two button modules, the asset-loan link repairs' "sanctioned" wording: they now run inside a list row's
    `applyEdit`); add the list rows (`list:<listKey>:<i>:<field>` merge entries), the hand-wired inputs and the clicks to the sentence
    about what writes through `edits.js`. The Inputs bullet: list-row boxes now write through `applyEdit` (drop "still direct writes
    until PR 3"), and the row `name` box's `input` opens its merge entry without rendering.
  - `inputs-and-ui.md`, "Undo history": the list merge keys and `focusout` close, `listEditLabel`, the fixed labels, `setPlanStartKey(s, …)`.
  - `module-system.md` (the sanctioned-writers passage, about lines 70-75): drop `headline-tiles.js`, the start-year `change` rules and
    the other writers this PR moved. `inputs-and-ui.md` (about lines 109-110): `plan-start-inputs.js` is no longer "a sanctioned write";
    `setPlanStartKey(s, key, value)`.
  - `lists.md` line ~181 (the retype "takes no undo entry of its own … 'Other changes'" and "sanctioned state writes") and README line
    ~85 ("other edits show as 'Other changes' until a later update labels them"): rewrite both.
  - `lists.md`: a row edit is one undo entry (merge key), add and remove are entries; `onSet` / `onRemove` run inside the row's `fn`.
  - `test-inventory.md`: the new cases in `test_undo_history.js`.
  - `docs/reference.md`: `## Undo history, PR 3 of 4 (<date>; V228 US, V110 Canada)` — what moved, the Review Focus items, the
    report-mode summary (Step 3) and what is left for PR 4.
- [ ] **Step 2: Badges** US `V228`, Canada `V110`.
- [ ] **Step 3: Full check.** `npm test` (exact); `npm run test:ui` — Expected: PASS. Copy the report-mode summary of writes outside
  `applyEdit` into the reference section. Expected keys: only those written by root test scripts through the MCP tool or
  `__test_getState()` (PR 4) and the clamps' sanctioned writes reached from them; a key written by an app handler is a finding to
  report, not to fix here. Caveat (as PR 2's notes said for fields): a root script that dispatches only `input` on a list box now leaves
  a merge entry open, and while one is open `absorbOutsideWrites` records nothing, so later test-hook writes in that page go unreported.
- [ ] **Step 4: Mobile.** At 390×844, with the undo menu open after a list-row edit, `scrollWidth > clientWidth` is `false` (extend the
  existing mobile case; long list labels must wrap or ellipsize inside the panel).
- [ ] **Step 5: Commit** — `Undo PR 3: docs, version badges (US V228, Canada V110)`.
