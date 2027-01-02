# Inputs, the field registry and the UI

Read before touching `defaults`, `normalizeState`, `FIELDS`, the sync functions, `render()`, the charts, the MCP tools, the wizard or the dashboard tiles.

Related: [lists.md](lists.md), [module-system.md](module-system.md), [test-inventory.md](test-inventory.md).

## Defaults, normalization and the field registry

- **Whole ages (fractional-age series PR 1, US V248 / Canada V116; owner 2026-12-16).** Every age but the retirement ages
  (`retireAgeA/B`, which may be fractional, 60.5) is a whole number; a part-year of a job, an income, an expense, a loan or a home
  purchase is its month picker. `wholeAge(v, how)` (`shared/core/inputs/clamps.js`; 'round', 'up' or 'down'; a finite numeric
  string is read as its number, anything else returned as is) applies it everywhere a value lands: `normalizeState` rounds each
  FIELDS entry with `int: true` (both planners, before the retirement and life-expectancy clamps), `normalizeLists` the list ages
  (a range row's `startAge` up and `endAge` / `untilAge` down, the engine's own reading, so a saved plan's projection does not
  move; `oneTimeIncome.age` and `lumpExpenses.age` to the nearest; the legacy-bridge migration's start up), the number-field
  listener writes `wholeAge(value)` for an `int` field and rewrites its box on `change` (the `resync` fields are rewritten by
  `syncControls`), a dyn spec's `int` rounds through `wholeAge(n, f.intHow)` (floored at 0, as before) and its box is rewritten on
  `change`, and the MCP tool writes an `int` field whole (its schema stays `number`, so `snapshot_ui`'s hash is unchanged).
  `int` on FIELDS means rounding only; on a dyn spec it also floors at 0. The month-precision claim factors (`ssClaimFactor`, the
  CPP / OAS factors) no longer see a fractional start age. A saved plan with a fractional age (other than retirement) is rounded
  on load, and an applied plan in it reads as stale (its fingerprint changes). Loans, income changes, other assets and the
  market scenario's ages were already whole.

- `defaults` — the full default state object (every input field's default
  value, including nested arrays like `loans`, `spendingTiers`,
  `incomeSources`, `oneTimeIncome`).
- `marketScenario` has no `defaults` value and no `FIELDS` entry. It is absent when off, and `normalizeMarketScenario` owns it
  ([market-scenarios.md](market-scenarios.md)).
- The market scenario card's settings are a separate UI preference in `storageKey + '.marketScenarioCard'` (per country; see
  [market-scenarios.md](market-scenarios.md)). It holds `crashes`, a list of rows (a PR 3 save held one `crash` object; it loads as
  a one-row list and is never rewritten as `crash`): loading never writes the key, and card edits never call `render()`,
  `scheduleRender()` or `saveInputs()`; only the preview (debounced 250 ms) and the card's own repaint follow.
- `#saveStatus` is shown only while it carries `data-notice` (something the user must know, such as a failed save). Its everyday text is
  hidden, so the first autosave's change of text cannot wrap the top bar and move the page (`test_input_rail.js` check 20).
- While a market scenario is on (`scenarioSnapshot` non-null): autosave writes the snapshot (the real settings) and `#saveStatus` reads
  "Market scenario on: changes here are not saved"; boot load strips `marketScenario`; Run stashes the undo history and Revert restores it; Reset reverts
  first, then resets (its Undo returns to the real settings); the saved-scenario controls are locked.
- `normalizeState(raw)` — merges a raw/partial state (autosave, imported
  scenario file, hand-edited) over `defaults`, so old exported scenarios keep
  loading correctly: missing fields fall back to defaults, unknown fields are
  dropped. Any new enum-like field needs a guard here (see the
  `filingStatus`/`tenure`/`province` pattern) or a bad value can silently
  corrupt the simulation.
- **Limits of the number boxes** (`src/shared/core/inputs/field-limits.js`): `FIELD_LIMITS` holds the fields whose box refuses a value outside a range
  (and refuses an empty box: an empty age or term is not 0); a field not listed there reads an empty box as 0, and the box then shows 0. A dollar box takes up to
  `MONEY_MAX`. While a box holds a refused text the state keeps the prior value, and on `change` or blur the box shows that value again with a
  note under it saying what was refused and why (`src/shared/ui/inputs/field-note.js`; the wizard's copy shows the same note through `copyNote`). Never clamp a typed value without that
  note. A list spec's `limit` (the loans' `term`, `LOAN_TERM_LIMIT`) does the same for a row. `normalizeState` calls `repairNumbers` for a stored
  plan: text that reads as a number or as dollars becomes it, a loan term in months its years, a number out of range the nearest limit, and
  anything else the default; the caller's `problems` option collects `{ key, was, now }` for the note.
- **Reading a plan file** (`src/shared/core/inputs/plan-file.js`, `readPlanFile`): the plans in it, or one sentence saying why it is not one (not JSON,
  the other country's plan, no plan). On a blank page a one-plan file opens as the plan, as one undo entry; otherwise the plans join the scenario
  list and the note (`#planNote`, `src/shared/ui/plans/plan-note.js`) has an "Open it" button. A failed import changes nothing
  and stores nothing.
- **Canada's save migration** (V196): `normalizeState(raw, { save: true })` reads the four reserve keys a save lacks at 5 / 0 / 0 / 0 (`OLD_BOND_DEFAULTS_CA`, `src/canada/core/inputs/bond-defaults-migration.js`; the rule is `src/shared/core/inputs/old-bond-defaults.js`, which the US uses too). A new plan starts at 4 / 5 / 10 / 20, the US shape. There is no note offering it to an old plan, as the US has.
- The save migration (bond reserve Step 6, US): `normalizeState(raw, { save: true })` first runs `migrateSaveBondDefaults(raw)`
  (`src/us/core/inputs/bond-defaults-migration.js`), a shallow copy in which each bond reserve key the save lacks reads its value
  from before Step 6 (`PRE_STEP6_BOND`: `bondYears` 2, `bondGlideYears`, `bondDrawdownPct` and `bondCapPct` 0). A new plan, Reset and a test's `setState` patch read the new `defaults` instead: `bondYears` 4, `bondGlideYears` 5, `bondDrawdownPct` 10, `bondCapPct` 20 (`bondSizing` `'gross'`); the Retirement bonds tip opens with a sentence built from them (`insertBondDefaultsTip`, `bond-buy-buttons.js`). `bondYears` lacks
  only when the key is absent; each other key also when junk (`undefined`, `null`, `''` or a non-number). Every load path passes
  the option: the boot load (`saved-plan.js`, `plan: 'boot'`), a scenario's Load (`scenarios.js`, `plan: 'load'`), the file import
  into the scenario list and the scenario comparison (which also passes the live state through the migration when it compares it,
  a no-op for a normalized state, which holds all four keys); Canada's `normalizeState(raw)` ignores it. Every other call (a new plan from
  `null`, the test hooks, the current state with a patch) is on the exception list of `tests/normalize_state_sites.js`.
- The note offering an old save the new defaults (bond reserve Step 6, US; `#bondDefaultsNote` above Retirement bonds,
  `src/us/ui/inputs/bond-defaults-note.js`): the two plan-load sites set the offer in `normalizeState`, from `bondKeysLacking(raw)`
  before the migration, and only when the migrated save has a reserve (`getBondYears` above 0: a save at 0 years is never offered
  anything; `plan: 'load'` sets it either way, false at 0 years; `plan: 'boot'` only sets it, since the first autosave makes the save
  complete). The flag (`bondOfferPending`, `src/us/ui/inputs/bond-defaults-flag.js`) is persisted under `storageKey +
  '.bondDefaultsOffer'` so a reload made before choosing keeps the offer; that module imports only the storage wrapper (null
  storage in Node, every call in a `try`). `render()` calls `syncBondDefaultsNote(state)`: shown while the flag is set and
  `bondOfferKeys(state)` (each key still at its `PRE_STEP6_BOND` value through its getter, and differing from `defaults`; none at
  0 years, where the engine reads neither the glide nor the cap) is non-empty; hidden during a market scenario, a move preview or at
  0 years (the flag kept: the years box writes 0 while it is cleared or retyped, and the note comes back with the reserve); a set
  flag with a reserve and nothing left to offer (Reset, which sets the new defaults, or each value changed by hand) is cleared. The note adds that Use marks the applied plan as made for other inputs only when it would: the state's fingerprint with
  and without the offered keys differs (`historyPlanFingerprint` for a history plan, `storedPlanFingerprint` (`plan-optimizer.js`, the
  status line's stale test) for an end-value one; a trigger-only offer leaves an end-value plan fresh). Use the new defaults is one `applyEdit` with the toast setting only the offered keys (an explicit
  3 years stays); Keep mine clears the flag and writes nothing. The offer is made once: Undo after Use, a scenario Load or Reset
  restores the values but not the note. Opening a complete saved scenario while the note is pending drops the offer (`plan: 'load'`
  sets the flag from what that scenario lacked). The import and the comparison pass no `plan`, so they never set it.
- `state.storedPlan` (US, Batch 5 4a; default `null`) is the saved cliff plan. `normalizeState` keeps the very object when
  `isValidStoredPlan` (`src/us/core/cliff-plan/plan-shape.js`) accepts it, else `null`; `monteCarloSeed` leaves it out by name.
  A v1 plan saved before `conv` (Batch 5 step 5b piece 3: its plan has exactly the nine earlier keys) is first migrated by
  `migrateStoredPlan` to a copy (envelope and plan) ending with `conv: null`; the raw input is never written, and a plan that
  already has `conv` keeps its identity.
  "Search deeper" (`#planSearchDeeper`, V270) is a choice for the next search, not an input: it is never stored and is off after a reload.
  Only the plan card writes it (`src/us/ui/results/plan-optimizer.js`, which replaced the multi-lever card in V140): Apply stores a
  JSON copy of the found plan (one undo snapshot), Clear sets `null`. `madeFor` is
  `storedPlanFingerprint(state)` (`fnv1a32` of `normalizeState(state)`'s JSON without `storedPlan`, the two dismissal lists and `guidanceGoals`),
  taken over the live state. The card's status line (`renderPlanOptimizerStatus`, in every `renderBody`, so the light
  render too, and in the deferred pass) reads `cliffPlanStore.report.stored` for the verdict and compares the fingerprint (memoized
  on the JSON it hashes, never on `cliffPlanStore.key`) and `taxYear` for staleness. The with / without success rates run on
  Optimize's working copy (`storeRunContext(copy, { plan, planMode: 'apply' })` through `runHistoricalCyclesWith` /
  `monteCarloSummaryWith`), so the "with" Monte Carlo rate is the dashboard's after Apply.
  A used plan stored under `lifetimeCost` (the goal left the card in V234) gets its own status line, "Applied for lowest lifetime tax + healthcare (no longer offered); Clear to use the automatic plan." (plus the stale sentence and the bracket clause as for any plan); a plan the guard does not use keeps the common "no longer beats" lines, and a market scenario keeps its "made for the normal market" lines. In the card's result, an end-value search with a used legacy plan that the automatic plan matches or beats (`winner === 'base'`) says so instead of "already the best".
  The guard (`isValidStoredPlan`) drops the whole plan to `null`, never a part, unless it is exactly `{ v: 1, plan, objective, mult,
  madeFor, taxYear, summary }` (`STORED_PLAN_KEYS`, in that order) with a plan of exactly `PLAN_KEYS` in order: intent ages
  string keys with `String(Number(k)) === k`, integers 0-120; each intent exactly `{ kind, line, ret }` from `PLAN_KINDS` /
  `PLAN_LINE_IDS` / `PLAN_RETS`; `family` in `PLAN_FAMILIES`; `bracket` and `bracketFrom` in `BRACKET_CANDIDATES`; `orders` /
  `splits` null or an age map of `'traditional'` / `'A'` and `'B'`; `levers` null or exactly `{ order, split }` (booleans, in that
  order); `orderPhases` null or a non-empty, strictly ascending list of 0 / 1 / 2, null exactly when `orders` is (Batch 5 step 4c;
  a 4a / 4b plan, all three null, stays valid); both
  `mult`s null or three `MULT_GRID` values; `objective` in `STORED_OBJECTIVE_IDS` (inlined; a Vitest check keeps it equal to the
  registry's ids); `madeFor` a string; `taxYear` an integer; `summary` exactly `{ gain, success: { hist: [a, b], mc: [a, b] } }`
  with finite numbers (a rate may be null). Objects are checked with `Object.prototype.toString` (`[object Object]`, not an array), which a class instance also passes; a
  plan read from JSON is always a plain object. The card's states (spec 4.4): "Applied
  plan in use." (fresh, used); in use but stale (computed for different inputs, or another tax year; a guard 'tie' says it
  "still does at least as well as" the automatic plan, a win that it "still beats" it); stale and not used, with
  the reason (runs out earlier / draws on the house earlier / scores lower); the guard off ("The cliff plan is off, so the applied
  plan is not used."); and, after a bracket-setting change while conversions apply (`report.stored.converts`), that the plan's
  intents now run at the setting. An applied plan not in use that wins the search (on another objective) is offered again: "Your
  applied plan is not in use now (the automatic plan is). ..., re-applying it under this objective would put it in use." Search with nothing
  better (no search win, or a gain of at most $1 with no later depletion or home draw) shows no Apply button ("The automatic plan
  is already the best this search found.", or "Your applied plan is ..." only while an applied plan is in use). `appliedRothSchedule` / `appliedMixSchedule` (the old optimizer's per-year schedules) are retired fields
  (Batch 5 step 5, owner decision 2026-10-29): `normalizeState` deletes both on every load, with no note and no migration, so a file
  saved with them runs the automatic plan. A stored plan saved before step 5 still loads and is judged by the guard, but its `madeFor`
  was taken over a state that held the two keys, so it reads "computed for different inputs" until it is re-applied (accepted by the
  owner, no fingerprint compatibility code; pinned by `tests/legacy_state.js`'s "stored plan across step 5").
  The same holds for the per-partner contribution types: a stored plan applied before them shows "computed for different inputs" after the upgrade, because its fingerprint (`fingerprintJson` in `src/us/ui/results/plan-optimizer.js`) hashed the household `k401Type` / `iraType` keys. Its numbers are unaffected, and no compatibility code was added (the step 5 precedent).
  `rothConvStartSearch` (`'off'` | `'quick'` | `'thorough'`, default `'quick'`, a select after `rothConvBracket`, `FIELDS` `values` with the default as `fallback`) is the conversion start-age search's mode ([cliff-plan.md](cliff-plan.md), "Then the start-age search"); it is left out of `monteCarloSeed`.
  `rothConvBracket` has a `FIELDS` guard since 4a (`values: [10, 12, 22, 24, 32, 35]`, `fallback: 22`; a field with
  `valueAs: 'number'` and a fallback reads a finite numeric string as its number first, so `"24"` stays 24 and `"x"` gives 22).
- **`guidanceGoals`** (dashboard guidance PR 2; spec `docs/superpowers/specs/2026-11-12-dashboard-guidance-design.md`) is the list of
  goal keys the person chose (`retire spend convert aca house survivor legacy`; `aca` is US only, `survivor` couples only). Default `[]`.
  `normalizeState` keeps known keys once each in `GOAL_KEYS` order (`normalizeGoals`), anything but an array gives `[]`, and a couple's
  `survivor` is kept when the plan turns single and ignored while single (`chosenGoals`). The goal tables (`GOALS`, `BASIC_IDS`, `CRITICAL`,
  `IMPACT_KIND`, `IMPACT_BOUNDS`, `NO_FIGURE`, `CHOICE_ESTIMATE_IDS`) are per country in `core/inputs/guidance-fields.js`, read by the shared
  `core/inputs/guidance-scope.js` through `#country/core/seam-GUIDANCE_FIELDS`; the scope functions take the state as an argument and import
  no store (each `ESTIMATE_GATED_GROUPS` `gate` takes `(s = state)`). A chosen goal makes its fields countable as estimates
  (`isEstimateCountable(id, brought)`; a loop passes one `goalBroughtIds(state)` set). It has no `FIELDS` entry (it is a list, not a sidebar
  control, so it is not in the MCP schema either), as `dismissedEstimates` has none. The engine never reads it, and it is left out of
  `monteCarloSeed` and the stored plan's `fingerprintJson` by name, or every seed and every applied plan would change; it stays in the
  cliff-plan and result-cache keys.
- **`FIELDS` — the field registry** (`src/us/ui/inputs/fields.js`, `src/canada/core/inputs/fields.js`). Every sidebar
  control that maps straight onto a `state` key is declared once; the input
  listeners, the DOM sync, `ids`, `normalizeState`'s enum guards and the MCP
  `update_fire_assumptions` schema/allow-list are all derived from it. Entry
  types: `number` (plain numeric input/slider; `ids` is the list of these, in
  registry order, which is also the MCP property order), `bool` (checkbox) and
  `choice` (select, or a button group marked `manual`). Per-entry options:
  `out` + `outSync` (the `<key>Out` slider label and which sync function writes
  it), `inlineOut`, `resync`, `syncAfter`, `onInput` (clamps/side effects), `onChange` (a bool or
  choice's clamp, run by its `change` listener before the resyncs),
  `sync` + `resync` (below), `reveals` (elements shown/hidden by the value),
  `values`/`fallback` (enum list and
  the `normalizeState` fallback), `trueUnlessFalse`, `valueAs: 'number'`, and
  `mcp: true` (expose through the MCP tool). **To add a field: the markup, the
  `defaults` value, and one `FIELDS` entry** (plus an `onInput` hook only if it
  has a side effect). `tests/field_registry.js` fails if a sidebar control is not
  registered or a registry entry points at a missing element/key.

### The setup record (fresh start PR 1)

What a new plan's owner has answered (`docs/superpowers/specs/2026-12-26-fresh-start-design.md`; what the page does with it is in the next
section). `src/shared/core/inputs/setup-record.js` holds every question about the record and every change to it; no other module reads
its lists.

- **The key.** `state.setupRecord = { open, skipped, typical }`: the unanswered state keys, the ids of the left-out items (`pension`, `matchA`,
  `matchB`), and the keys filled with a typical amount. **No key** means a plan from before the record: it counts as fully answered and every
  change is a no-op. **An empty record** is a new plan that is fully answered. The key is not in `defaults` and is never `null`. The engine never
  reads it, and the Monte Carlo seed, the plan fingerprints and `impactKey` leave it out by name.
- **The items.** `SETUP_ITEMS` (each country's `core/inputs/setup-items.js`, built with `setup-common-items.js`) and `LEFT_OUT_ITEMS` (shared). An
  item is needed when it applies to the plan now and one of its keys is open, or its value cannot stand (an original mortgage below what is
  owed). `isReady(s)` is "nothing is needed".
- **Without pay** (US V328 / Canada V181). The retirement age and the yearly saving apply only to somebody `everPaid(p, s, isOpen)`: a main pay, an income
  change or a second job with pay, or a pay not answered yet. Both engines work every contribution out from the saver's own main pay, so the answers changed
  nothing. The retirement age does count without pay: a partner left "working" gets an employer's health cover nobody has. So while it is open
  and there is no pay, `restRetireAges` (in `answerKeys`) keeps it at the age now, which is "retired" (on a load too, `reopenUnread`); pay given later puts it back where a new
  plan's rests and asks again. The setup hides the saving boxes and says why (`matchNote`, `[data-retire-note]`).
- **Benefits.** The amount alone does not answer Social Security, CPP or OAS. "None" answers only the amount, so an amount given later asks for
  the start age.
- **Two boxes, one question (US V326 / Canada V180).** An item with `by` = `{ mode, kind, key }` (the 401(k), IRA and RRSP savings) can be answered as
  a share of the limit (its own key) or as people know it (`by.key`: percent of pay, or dollars a year), which is in use while `s[by.mode]`
  is `by.kind`. Only its own key is in `open`; `src/shared/core/inputs/saving-kind.js` maps either box to it (`askedKey`) and says which box shows
  (`shownKey`). "The maximum" and "None" write the share, 100 or 0. `mode` is `'limit'` by default, so an old plan keeps its share and every
  result. An edit of either box puts it in use (its `onInput`), over MCP too, so the mode keys are not offered there. The sidebar's two
  buttons (`saving-kinds.js`) convert the value so this year's dollars stay about the same. The new keys are left out of the seed by name and
  counted in the fingerprints only while in use. An older build opening such a plan ignores them and reads the share.
- **A usual start age.** `benefitItems` gives each benefit a `usualAge` (Social Security 67, CPP 65, OAS 65). `usualAgeFor` offers it while the
  amount is given, the start age is open and the person is younger; `usualAgeAnswer` is its button, in the setup (`[data-setup-age]`) and in
  the panel's row. It is never filled in by itself.
- **A refused text** (`field-note.js`). `held` / `settle` refuse what a box cannot use: outside its limits, or words. `reformat` wipes words from a dollar box, so
  its capture listener marks the box first (`data-letters`), and `lettersIn` reads that or a number box's `validity.badInput`; before 2026-12-31 "abc" over
  $90,000 stored $0. A box emptied by the script may send no `change`, so every settle also runs on `blur` / `focusout`. Sidebar fields, list rows and the
  plan-start amounts all go through them; the setup's own boxes use `refuse` (`wizard.js`), which also refuses what the slider behind a box cannot hold
  (`sliderProblem`; a retirement age may be the age now for somebody past the slider's 70). The note keeps the answer it was written beside
  (`data-answer`, `answerOf`), and `dropOldNotes` takes it off at the next control sync once that changed (None, Undo, Start over).
- **The costs in all** (`#spendingTotalNote`, `renderTotalCosts`, `retiredCosts` in `core/analysis/retired-costs.js`). Read from the shown run's first usual retired
  row: a whole year (`share`), no home bought in it (`housing` holds that year's purchase cash), nobody dead yet (a death year's `loanPayment` holds the
  payoffs). `extraExpense` already holds the other assets' carrying costs: never add `assetCarry`.
- **None in the ones left blank** (`blankIn`, `wizard.js`) leaves out an item whose setup box refused the typed text (`.field-note[data-refused]`), so a
  401(k) typed as 12000 stays open and is not recorded as none. Opening the setup clears old refusals.
- **An offered estimate.** An item's `estimate(s)` gives `{ amount, set, needs }` or null; `estimateFor` hides it until the `needs` are answered, and
  `answerEstimate` writes `set` and marks the amount typical ("Estimated"). It is only ever a button. Social Security is the one item that has it.
- **Pensions** leave the left-out list when everyone the coverage names has an amount above 0 (the engine ignores the others'), or at "None".
  They are named again when the plan stops counting one: a coverage with no amount, an amount the coverage ignores, or one person becoming a
  couple.
- **The catch-up share (US)** follows the 401(k) share until it is answered itself, on a ready plan too. It sits in `open` but is never asked
  for: mark boxes with `isOpenKey`, never from `open`. An original mortgage below what is owed is needed without being open, so its mark
  reads `neededItems`.
- **The fresh plan** (`fresh-plan.js`) holds a real value for every item, never a blank, which a load would turn into the example's number:
  amounts and percents 0, the choices at their default, and both ages 18. A load lifts a retirement age to the age, so a higher placeholder
  would change a retirement age typed first.
- **On load**, `normalizeSetupRecord` reads a damaged record as unanswered, and `reopenUnread` asks again for each value the file lacks or that
  could not be used as saved (a loan row or a state code it cannot read included); a left-out amount like that is named again. An unread age goes
  back to 18, so it does not lift the retirement age. Two damaged numbers still pass: a mortgage length saved with no mortgage, and an age of 0. So a must-answer key that is added or renamed is asked for on every plan saved with a record before it.

### A blank first visit (fresh start PR 2)

With no stored plan the page starts on `startPlan()` (`src/shared/ui/plans/start-plan.js`): the fresh plan, or, under the test-only global
`globalThis.__testExampleStart`, `defaults` (`tests/helpers/example-start.js`, preloaded into every root script but the `test_fresh_*.js`
ones). **An unfinished plan shows no result anywhere.**

- **One question:** `planReady()` (`plans/plan-ready.js`); `answersToGo()`, `missingAnswers()` and `notReadyText()` beside it. Every place that
  draws, prints, exports or returns a result asks it: both `render()`s and `renderDeferred()`s through `gateResults()`
  (`plans/setup-panel.js`), the guidance, goal, claiming, CPP and plan-search jobs, the verdict's backtest, the status bar, Print, Export, the
  scenario comparison and Save, `revealCard`, the phone's Explore and card screens, and both MCP tools (which return
  `status: 'needs answers'` with the list).
- **Results taken back.** A finished plan can become unfinished (an undo, an emptied box). `clearResults()` (`plans/clear-results.js`) empties
  every result left in the page by id, empties the canvases, sets `window.fireProjection` and `fireProjectionRows` to null, and fires
  `plan-unfinished`; a module that caches what it painted, or has a job pending, drops both on that event. **A new result element goes in that
  list**, and a new job listens to the event: `test_fresh_first_visit.js` fails on any text with a digit left behind.
- **The panel** (`#setupPanel`, `setup-panel.js`): the welcome while nothing is answered (`nothingAnswered`), then the list of what is missing,
  by group, each row with Enter (`revealField(controlFor(key))`) and the quick answers of `quickAnswers(item)`: None, "Use typical: $X", Full amount.
  Every `render()` of an unfinished plan draws the list again, so `paintPanel()` leaves each row that has not changed in place (`updateChildren`: a
  focused button keeps the focus) and waits while one of the panel's buttons is pressed (`wirePress`): a button replaced between the press and the
  release gets no click, and the answer was lost (None pressed straight after typing in a box, or as the input panel finished closing). A row's
  button reads the plan when it is pressed, never what it was drawn with.
- **Writing an answer.** A control that writes a must-answer key calls `answerInput(label, keys, fn, opts)` (`inputs/answer-input.js`), not
  `applyEdit`: the value and the record change in one undo entry. On an old plan it is `applyEdit`. An age typed past an answered retirement
  age asks for that one again, with a note; on a finished plan it moves it and says so.
- **A loan with no amounts is not an answer** (`finished` on the loans item, `loanMissing(inputs, i)` in `core/income/spending-and-loans.js`): the
  question stays open until every row has what the projection needs to pay it (a term and a balance, or the principal for a loan that starts
  later; a card, its balance). `controlFor('loans')` goes to the first box missing. On a plan that is ready, adding a loan takes no result
  away (`settleFinished`). An asset that names the loan, or Partner A's age, can finish it or undo it too (`recheck`). While a loan
  is in the list there is no None (it would delete the row).
- **The employer match in dollars** (`inputs/match-note.js`, `core/format/match-text.js`, `yearlyMatch`): a line under the sidebar's and the setup's
  box, with a warning past 15% of pay ("50% up to 6%" is 3, not 50). Drawn beside `renderSetupMarks()`, on old plans too.
- **A yearly cost per month** (`renderMonthlyNotes`, same file; `core/format/budget-text.js`): under yearly spending, home insurance and home upkeep, in
  the sidebar and the setup. Spending under a tenth of the pay still earned and under $15,000 also gets a warning, "This box is for a whole
  year: …". Both lines are the planner's own, not sourced figures. No pay, no warning.
  Pay still earned gets the month's figure too, and under $15,000 the same offer without the amber (`payText`: it may be part-time work). A monthly
  benefit above what its program can pay (`benefitLimits(s)`, `#country/core/seam-benefitLimits`, worked out from the year tables: a whole career at
  the top pay at the last start age, above the published maxima) gets "This box is for one month: …" (`benefitText`).
- **The rent an owner compares with** (`inputs/rent-box.js`). While the housing goal is chosen, an owner's Housing section shows `#rent`, relabelled "Monthly
  rent … Only compared". `syncRentBox()` runs in `syncControls()` and on `guidance-change`, and touches only that box: that event also comes when a measuring
  job ends, and a whole `syncControls()` would rewrite a box being typed in. The engine reads no rent for an owner, but `rent` is a plan input, so changing it
  makes a kept plan's fingerprint stale ("computed for different inputs").
- **A later home's mortgage rate** is a must-answer key only for an owner who owes. While it is open, a financed Rent → Buy plan lists it under "Assumptions we
  chose" (`assumptionKeys`) and `syncSetup` shows its value in the box; choosing Own still asks for it.
- **A press that moves its own button** (`inputs/press-then-leave.js`, wired to `#wizardModal`). Leaving a box runs its `change`, which can show a row
  or a note and push the button below it away between press and release, so the click fell on nothing. The press now keeps the box, and the click
  leaves it before the button's own listener runs. Test such a button with a tap at fixed coordinates: Playwright's `tap()` waits for it to rest.
- **The marks** (`inputs/setup-marks.js`): an open box is blank and says Needed; an open slider says "Not set" with a button for where it rests ("Retire at 55", "None"); a left-out one
  says "Not included"; the group line counts what it needs. `syncSetup()` runs at the end of both sync functions, `renderSetupMarks()` in both
  `render()`s. On an old plan both do nothing. The phone's Edit inputs tiles count what each section needs (`countTiles`, `.tile-count`), once the
  household question is answered (it raises the total). The count is the tile's description: its `aria-label` stays the section's name (`sectionLabel` reads it).
- **Typical amounts** are the `typical` of an item (US insurance before 65 and Medicare; sources in `docs/help/sources.json`). They follow the household until typed over
  or confirmed, and stay on the "Estimated" list.
- **Under the verdict** of a new plan (`results/plan-basis-lines.js`): what is left out, with Add and None for each, and the closed "Assumptions we chose" list
  (`assumptionKeys(state)`), each with its link. Canada adds that GIS may show too high, and the plan search's and the CPP card's Apply ask about
  a left-out pension first (`askPensionFirst`, `src/canada/ui/results/left-out-note.js`). A new plan has no example dots and no example line: `freshEstimateIds(state)` is
  its whole "Estimated" list.
- **The example** (`plans/example-mode.js`, `example-snapshot.js`): "See an example" swaps in `exampleHousehold()` (US: `defaults` with
  `scripts/landing-example.json` over it, so the landing page's figures) and keeps the person's state and undo history in `exampleVisit`, as
  market-scenario mode does. One temporary view at a time. In it nothing is stored, Start over, saving, importing and scenarios are off, the MCP update tool refuses,
  and Print and Export say "Example household, not your plan". `#exampleBanner` stays on every phone screen but the grid, the card screen included.
- **What is stored** (`plans/autosave.js`): nothing until an answer; then the plan with its open questions. An untouched plan never writes over what is stored, and
  Start over removes only the text this page wrote or loaded, so a blank second tab takes nothing away. A save that cannot be read is left
  alone, with a note, until something is entered (`saved-plan.js`).

**Only the person's own answer counts** (review findings, `test_fresh_typing.js`; `fill()` in a test hides most of these, so type):
- A slider is answered by a press that began on it. The browser also sends it a click when its label is clicked, which does not count.
- "Choose" picked again answers nothing: the listener syncs the list back.
- While a first answer is half typed the plan holds a placeholder, and `syncControls()` never leaves that in the box (`field-listeners.js`).
- An edit that only restores what a refused text replaced passes `restores: true` to `answerInput`, so no retirement age counts as moved.
- The note about a moved retirement age shows under the sidebar's and the setup's box, and `dropOldNotes()` takes it off once the plan
  holds something else.
- An emptied percent or age in the setup goes back to the answer given (a range input set to '' jumps to its middle).

An original mortgage below what is owed keeps its value and stays needed, with a note under both boxes. Canada's TFSA slider is a share
of pay, the other saving sliders a share of the yearly maximum, and the setup's labels say which. CPP and OAS default to the amount at 65
(`data-wizard-basis` writes the hint from the plan's own setting). Start over clears whatever is stored, by any tab (`claimStoredPlan`).
The example keeps the dollar view and the log scale of the person's plan in `exampleVisit`.

**On a phone** (fresh start PR 3, `test_fresh_phone.js`):
- A setup field's name is in a `<span class="wizard-name">`; at 600 px and under it stands beside its box, with the hint and the quick answers below at
  full width. A new setup field with a box needs that span, or it stacks.
- With a touch screen the sidebar's, the setup's, the search's, the market scenario's and the withdrawal-rate boxes are 16 px: an iPhone zooms the page
  into a smaller one.
- **The setup has history entries** (`pushSetupEntry`, `mobile-view.js`): one when it opens and one for each Next, so the back gesture goes back a step, or closes it from
  the first or the one it was opened at (`stepThroughHistory`, `wizard.js`). Closing takes them away (`dropSetupEntries`). A touch screen gets them at every width. A step
  forward onto a setup entry while the setup is closed, or past its last one while it is open, is refused. `history.go()` lands later, so every change goes through `run()`,
  which does them in order. A reload steps back over the entries of the page before it.
- A pension typed in the setup sets `pensionCoverage` from the amounts (`coverPension`); a 0 where no pension is covered answers nothing for the other partner.
  A one-person plan's pension stays covered when the plan becomes a couple's (`answerHousehold`), unless it was a couple's with that cover before. While one partner's
  pension is paid and the other's is not answered, the left-out lines name only the other (`pensionLeftOutFor`), and None there keeps the first.
- Explore is dimmed (`aria-disabled`) until the plan is finished. A tap shows `refuseUnfinished`'s note, as Print and Export do; that note keeps its
  count, and goes with the last answer or a change of screen.
- **One name for a box:** the home value, the mortgage boxes and Canada's non-registered account have the same name in the setup, the missing list and the
  sidebar (other boxes still differ, as Yearly pay and Partner A income). A renamed sidebar field keeps its old name in the label's
  `data-search`, which only the field search reads.

### Set-only keys: the plan start month (Months PR 1) and the buy month (Months PR 3)

`planStartMonth` and the before-start keys (`preStartIncomeX`, `preStartKindX`, `preStartWithheldX`, `pensionWithheldX`, US
`ssWithheldX`, Canada `cppOasWithheldX`) are **written only when set**: a missing key means off, and no default holds them. They
are **not in `FIELDS`**: `tests/field_registry.js` requires every field key in the state, `wireFieldListeners` / `syncControls` wire
every `type: 'number'` entry even when `manual`, and `normalizeState` writes a choice's `fallback`. Instead:

- `src/shared/core/inputs/plan-start-keys.js` holds the tables (`PLAN_START_KEYS`, shared; `US_PLAN_START_KEYS` /
  `CANADA_PLAN_START_KEYS`, each country's own, which the country seam `#country/core/seam-PLAN_START_COUNTRY_KEYS` hands to shared
  code), the stored-value rule `planStartValue(kind, v)` (the month an integer 2..12, January not stored; money > 0; the kind only
  `'other'`; a withheld box only at its off value: `false` for the before-start and pension boxes, `true` for Social Security /
  CPP-OAS) and `prunePlanStartKeys(state, countryKeys)`, which every normalizer calls: invalid values go, and without a month every
  dependent key goes (the engine ignores them then, so they must not change a fingerprint), as do the other country's keys.
- `src/shared/ui/inputs/plan-start-inputs.js` is the one hand-written module that writes them (through `applyEdit`, see "Undo history"):
  `setPlanStartKey(s, key, value)` (the state first; the MCP tool passes `state`) stores the key's value or deletes it at its off value, coerces a numeric-string amount to a number,
  and prunes; `syncPlanStartInputs()` (called at the end of each `syncControls`) shows an absent key's default (an empty amount, the
  wages kind, a 'false' box ticked, a 'true' box unticked) and shows every `data-plan-start` element (the `#preStartFields` group, the
  withheld boxes beside Social Security / CPP-OAS and each pension) only while a month is set; `wirePlanStartInputs()` (from each
  `main.js`) wires the controls, each control's id being its key (the amount box is a typed `.money` box: `scheduleRender` /
  `flushRender`; the select and boxes render on `change`; a dependent control's listener re-syncs the controls after its write, so a
  key the prune dropped shows its default). The month select has no January option: its blank option, "Not set / January (full
  year)", stores nothing.
- The MCP tool lists the keys after the fields (`planStartSchemaFor`; `tests/field_registry.js` checks the order and that no key is
  in `FIELDS`) and routes their writes through `setPlanStartKey`, the month first (`planStartAccepts` ignores a value of the wrong
  type). `window.__test_planStartKeys()` lists the planner's keys. Tests: `tests/unit/shared/plan-start-fields.test.js`,
  `test_plan_start_month.js`. The engine side: [engine.md](engine.md), "Plan start month".
- **`buyMonth` (Months PR 3, US V225 / Canada V107).** The rent-then-buy purchase month is a set-only key of `PLAN_START_KEYS`
  (kind `'month'`, 2..12; January, the whole buy year, stores nothing) but not a dependent one: `prunePlanStartKeys` validates it
  on its own, keeps it without a plan start month and whatever the tenure (as `buyAge`), and `withoutInertListKeys` drops it from
  the hashes unless `tenure === 'rentThenBuy'`. Its control is `#buyMonth` beside `#buyAge` ("Buy month", blank option
  "January"), wired by the generic `change` branch of `wirePlanStartInputs` and set by `syncPlanStartInputs` (every `'month'`
  key's select by its id); the MCP schema lists it through `planStartKeys()`. The engine side: [engine.md](engine.md), "Loan
  start months and the purchase month".
- **The loan rows' month and payoff line (Months PR 3).** A loan row's `startMonth` is a list-row select (`DYN_LOAN_MONTH_FIELD`,
  `numeric` and `blank`), not a set-only key. The payoff line (`DYN_LOAN_PAYOFF_NOTE`) and a card's note depend on the whole plan
  (the plan start month, Partner A's age, inflation, an asset's sale age), so besides the list edits each planner's `render()`
  calls `dynApplyVisibility('loans')` where it writes `#payoffHint`; the mortgage hints read the run's `payoffYearIdx` /
  `payoffCalMonth` / `buyCalMonth` / `buyYearIdx` ([lists.md](lists.md), "Loan schedules").

### The list renderer's opt-in options (PR 8)

`renderDynList` / `dynApplyVisibility` (`src/shared/ui/inputs/dynamic-lists.js`), `dynFieldHtml` / `listRowLabel` / `dynOptionsHtml`
(`src/shared/core/inputs/dyn-fields.js`) and the edit handlers (`dynamic-list-editing.js`) gained options no existing list uses, so every
other list draws and edits as before (Other assets, [lists.md](lists.md), is the first user):

- A field's `label` and `short` may be a function of the row, read at draw time (the list redraws when an `onSet` returns true).
- A select's `options` may be a function `(item, i) => [[value, label], ...]`. Option values are compared as strings
  (`String(item[key]) === String(v)`), so a numeric value is selected. `dynApplyVisibility` rebuilds such a select's `<option>`s in place
  and keeps its value, so a linked list's options follow without a redraw (the focused select is left alone).
- A select field `numeric: true` stores `Number(el.value)`.
- A spec `clampTyped: true` holds a typed `num` to the field's `min` / `max` when it is stored; the box keeps what was typed until its
  `change`, which rewrites it to the stored value.
- A spec `rowStatus(item)` is appended to the row header (`Asset 1 · Lake house · Sold at 72`).
- A spec `linked: [list names]`: after an add or remove the other lists are redrawn (`renderDynList(name, true)`), after any other edit
  (typed or not, a name's `change` too) they are refreshed with `dynApplyVisibility` (a forced redraw on a `change` would rebuild a list
  while a click lands in it).
- A spec `onRemove(i)` runs after the splice and before the redraw (the undo snapshot is taken before the splice, so Undo restores both lists).
- A number box under `blank` or `blankTo` shows an empty box for a value that is not a number (`'keep'`); an existing `blank` / `blankTo`
  field holds a number or nothing, so its box is unchanged.
- A select under `blank: true` (the row month selects, `dynRowMonthField`) has a `''` option that deletes the key (checked before
  `numeric`); an absent key selects it (`dynOptionsHtml` compares `item[key] ?? ''`). The start select's blank option is January and the
  end select's is December, so only 2..12 and 1..11 are ever stored. The warning note `DYN_ROW_MONTHS_NOTE` is evaluated per row.

## Syncing, rendering and the charts

- `syncControls()` and `syncContributionControls()` — **two separate**
  functions that both push `state` back into the DOM, and the split is
  deliberate (the contribution sync must not reformat money fields while the
  user types in another field). The registry removes the "wired into the wrong
  one" bug: each `bool`/`choice` entry says which function owns it (`sync:
  'controls' | 'contrib'`), and each function loops over its entries
  (`syncFieldDom`), so the owner is explicit data, not a place you have to
  remember. Hand-written lines remain only for effects that are not a single
  control (singlePerson's partner-B hiding and headings, the tenure/choice
  button groups, the wizard's numeric mirrors, the safe-withdrawal-rate boxes).
  Button groups (`tenure`, `buyCash`, `buyPriceBasis`, `bondStart`, `withdrawalTiming`, `k401TypeA/B`, `iraTypeA/B`, `pensionCoverage`,
  `filingStatus`) are still wired by hand (`manual: true`) but registered so
  MCP and `normalizeState` share their value lists.
  The `pensionCoverage` row (`#pensionCoverageField`) carries `data-partner-b`: a single person never sees it, and the engine pays
  Partner A's pension for a single person whatever the stored value (`pension-income.js`, the US cliff-plan solver).
- **The lower-return rates** (`src/shared/ui/charts/lower-returns.js`, US V330 / Canada V183) under the Historical and Monte Carlo rates: the
  same starting years or paths with 1, 2 and 3 points off each year's stock return (`lowerReturnSteps`, `simulate.js`; the plan, bonds and
  inflation stay). A sliced job (30 ms), started by `renderChartView`, held by `__testHoldGuidance` and run to its end by
  `__test_flushLowerReturns()`; it stops when its card goes stale, the view changes or the plan is unfinished. Finished rates are kept by the
  identity of the view's own cached result, so a changed plan never shows an old rate; the job
  runs on its own copy of the inputs, because an edit writes the store's in place before any render.
- `render()` — the "redraw everything" function called after every input
  change. Expensive collapsible results (Roth/RRSP bracket
  optimizer, cash-flow Sankey) are only computed when their card is open,
  gated in `renderOpenCards()` (each country's `results/render.js`) with a matching `toggle` listener. The US claiming card
  (`claimingCard`, [us-social-security.md](us-social-security.md)) is painted there too, but its search is a third sliced job
  beside the two guidance jobs (`scheduleClaimSearch()` after them in the full render and the deferred pass, held by
  `__testHoldGuidance` like them, run to its end by `__test_flushClaimSearch()`); its `toggle` paints and schedules without
  `render()`. `DEFERRED_CARDS` (`render-scheduler.js`) lists every country's cards, `claimingCard` US-only.
  The US bracket card also holds the conversion schedule (Batch 5 step 5, Task 5: `renderConversionSchedule(selected)` in
  `roth-optimizer.js`, called right after `annotateRothOptimizer()`): a read-only table of the dashboard's own run (V155): every
  year of the ladder window and any other year that converts or was held, adjacent $0 years with one why collapsed, each amount in
  the dashboard's dollars (`displayValue`), the why from existing row fields only (`scheduleRows` / `scheduleWhy`, pure and
  exported for `tests/unit/us/roth-optimizer-ages.test.js`; they only read `selected.rows`). It draws with the open cards
  (`renderOpenCards`: the full render and the deferred pass, not the light render, which
  dims the card): the rows it reads can change in the deferred pass, when the bracket search keeps another plan. With the cliff
  plan off the heading says "your plan". The table has the class `conversion-schedule-table` (no minimum width, the Why column
  wraps). Above the schedule, under the bracket table, sits the card's S4 line `#rothOptimizerOverLine` (drawn by
  `annotateRothOptimizer` from each card row's `overAca` map; `hidden` when empty, inside the card, so the light render dims it
  with it). S4's held line `#rothOptimizerHeld` was removed in V155 ([cliff-plan.md](cliff-plan.md) has the copy).
- **The plan verdict** (`src/shared/ui/results/plan-verdict.js`, dashboard guidance PR 1) replaced the "On track" headline
  (`render-plan-headline.js`, removed): the `#planVerdict` block (`data-verdict` comfortable / tight / short, word, sentence,
  historical line) beside the retirement chip. `renderPlanVerdict(selected)` calls `projectionVerdict` (`core/analysis/projection-verdict.js`, shared with the moves: word, room or guardrail cut, `projectionWord` for the cheap word-only check; `spendingRoomSteps` is the resumable room search and `comfortableThreshold` the smallest room that reads Comfortable), which runs the spending-room search
  (`core/analysis/spending-room.js`, through `stateContextFor()`; with guardrails on and a plan that lasts, the
  guardrails-off comparison instead) in the full `render()` and in `renderDeferred()`, never the light render, which dims
  the block through `markDeferredStale()`. It keeps `lastVerdict` (hook `__test_planVerdict`); `paintPlanVerdict()` paints
  from it and computes nothing. The word's room share is the shown room over `retiredSpending(selected, state)` (the
  average retired-year spending in today's dollars, spending tiers included; `lastVerdict.shareBase`), not over the base
  spending field. `wirePlanVerdict()` (once from each `main.js`) holds its click listeners. The run-out banner and the
  decision card were removed in dashboard guidance PR 3 (the moves card and the goal answers replace them): the verdict owns
  the spending figure.
  **When the home pays (US V276 / Canada V136).** Home equity is the engine's last resort, so a run's `homeDrawAge` (both engines) is the age the
  savings ran out. `investmentsEnd(sim, s)` (`answer-text.js`) turns `homeDrawAge` / `depletedAge` into the tile's label, age and note, the report's
  row and the scenario comparison's cell. The verdict passes `{ withoutHome: true }` to `projectionVerdict`: `spendingRoomSteps` then also returns
  `roomWithoutHome` (the most spending that never draws on the home; null when no cut avoids it), searched between levels the first search ran, about
  ten more runs. Only the verdict asks for it; the guidance searches do not. The home still counts as money that
  lasts (owner's recorded last resort: never Short for it), but a plan that lasts only by spending it is **Tight at best** (owner, 2026-12-25; US V297 /
  Canada V143): `onHome` in `planVerdict` and `historySetsWord`, a one-run Tight in `projectionWordSteps`. The moves' spending cut is then at least
  `-roomWithoutHome` (`cutSpendingDelta`; `movesSteps` measures it when the card's seed does not carry it), and the moves head and the survivor
  answer say the home pays.
  **The sentence leads with it** (owner, 2026-12-28; US V332 / Canada V185): "your savings run out at age 65. From then on you live off your home's
  value, through age 100. To keep your home, spend about $10K less a year". The room is not offered (it would come out of the home too), in
  the sentence or in the bar ("savings run out at age 65, then the home"); `keepHome` says the cut, or that none is enough. The gauge hangs
  off that cut and names "most that keeps your home"; the history line adds "counting your home" (`historyLine`'s `onHome`), since a
  starting year that lasted on the home counts as held up. `homeDrawAge` is only the first year the home pays: when it pays nothing in some later year
  (an inheritance, a late benefit), when the home pays under a third of the average year's costs and tax (both `homeOnlyFillsGaps`), or with pay still coming in (`whileWorking`) or Canada's locked-in money left (`locked`; together `homeGaps`), the bar says "home fills the gaps" and the middle reads "Your home's value then fills the gaps, and your plan lasts through age 95". Savings that end in the last year: "run out during the plan's last year, age 95. Your home's value covers the rest" (bar: "home covers the rest"). A plan that is Short anyway keeps its own sentence. `HOME_RULE`
  (`plan-basis-lines.js`) puts what `takeHomeEquity` does in "Assumptions we chose" for an owner or a buyer: no field, so no link. The word is unchanged.
  The status bar (`plan-status-bar.js`, `paintPlanStatusBar(text)`) shows the verdict: `Comfortable · +$12.3K/yr room · 94% historical` (`runs out at <age>`, `no room to spare` or the guardrail cut instead of the room; the historical clause is left out under a market scenario, and for a Short plan with a history rate of 80% or more, below). Every render calls `refreshPlanStatusBar()`, which queues the backtest and repaints the bar from `lastVerdict`. `verdictHistRate` is never reset after its first arrival, so the word does not flicker; `#planVerdictHist` carries `.stale` until the next one lands, and on arrival the word is re-decided (the only way history makes it Tight). **When history alone sets the word**
  (feedback B4, US V184 / Canada V88; `historySetsWord` in `spending-room.js`: the plan lasts, the margin reads Comfortable, no
  scenario, the rate landed and under 80%), `lastVerdict.byHistory` is true: the sentence adds "in an average market" after the
  end age and a bold `.verdict-hist-reason` span, "But [even with guardrails] it runs out in 13 of the 41 historical starting
  years with a full record." (`failedYearsText` in `core/format/history-text.js`, the exact count, never rounded; the counts are
  `verdictHistFailed` / `verdictHistTotal`, kept with the rate), and the bar's word reads `Tight (history)`. Small room with weak
  history, or a run-out plan, keeps its sentence (the margin explains it). The span takes `.stale` with `#planVerdictHist`. The
  moves card stays hidden for it (owner, 2026-11-16). **Debt left at the end** (feedback B5, US V189 / Canada V91):
  `debtAtEndOf(sim, inputs)` (`spending-room.js`) reads the last row's `loanBalance` (other loans; the mortgage is not in it)
  in today's dollars, `{ debtLeft (0 under $1), debtExceedsAssets (the row's total < 0) }`. `projectionVerdictSteps` returns
  both and passes `debtAtEnd: debtLeft > 0` to `planVerdict`, which caps the word at Tight (depleted is still Short first);
  `historySetsWord` is false with it; `projectionWordSteps` returns Tight after one run; `renderPlanVerdict` and
  `landVerdictHistRate` pass it from `lastVerdict.debtLeft`. The sentence appends a `.verdict-debt` span ("But $2.4K (today's
  dollars) of debt is still owed at age 100: the plan never pays it off.", or ", more than everything you own then."), the
  bar adds `debt left at end`, and on a Tight plan with debt `movesSteps` returns no moves and `movesHeadText` names the debt
  (a spending cut or a later retirement never clears it; a Short plan's moves are unchanged). `debtText` (`answer-text.js`)
  formats the amount: compact from $1,000, whole dollars under it. The loans never read spending or the retirement ages, so
  the room search is unchanged; with survivor modeling on, the death year pays every loan off. Every displayed success percent (this line, the bar, the
  `#dashHistSuccess` tile, both chart views' rates, the US plan card's `rateText`) is `successPercent(rate)`: rounded down, never
  100 after a failure. Those three figures (the tile and both chart views' rates) take their colour from `successTone(rate)`
  (`history-text.js`, UI quick wins, US V253 / Canada V118): green only when every run lasts, amber at or over the verdict's
  `minHistSuccess` line (80%), red under it, so a tile never disagrees with the word (the chart views used a 90% line before).
  **Axis ticks** (same PR): the projection, Monte Carlo and cash-flow charts place their gridlines at round values
  (`niceTicks`: steps of 1, 2, 2.5 or 5 x 10^n inside the range; `logTicks`: the decades, with 2x and 5x when fewer than four
  fit) and the projection and Monte Carlo x axes label round ages or years in the axis's own units (`ageAxisTicks`), all in
  `core/format/charts.js`; the y range itself is unchanged, so hover and `lastChart.y` are untouched. `__test_flushVerdictHist()` (`flushVerdictHistRate`) runs a pending backtest now: a test that changes a
  field and reads the word, the history sentence or the bar calls it after `__test_flushRender()`, since the historical line
  keeps the previous rate's text while the next is pending. **The sentence's ages** (review copy fixes, US V185 / Canada V89)
  are on one partner's scale: the partner whose life expectancy ends the run (B when `lifeExpectancyB - ageB` is larger, else A,
  and A alone), named for a couple ("lasts through B's age 100", "runs out at B's age 98", the bar's `runs out at B's age 98`).
  `lastVerdict.depletedAge` stays Partner A's age (the engine's); `lastVerdict.scale` is `ageScale(state)` (`core/format/answer-text.js`:
  `{ who, end, shift }`), and `endAgeText` / `scaledAgeText` print the ages. The moves card uses the same scale (the heading's
  "Runs out at B's age 98", "fixes it: lasts through B's age 100", the guardrails move), as does the legacy answer; the memo keeps
  the scale of its key (`memo.scale`, copied to `shown`). The survivor answer gives the survivor's own age. Before, these printed
  A's run-out age beside the other partner's end age. The `#dashHistSuccess` tile
  is green at 100%, amber (`warning`) from 80% and red only under 80%, the verdict word's history line (owner, 2026-11-16;
  `VERDICT_RULES` unchanged, Monte Carlo stays out of the word). `lastVerdict.retiring` holds the "Retiring at ..." text so a repaint never reads the live ages. Between a light render and the deferred pass the bar keeps the previous verdict's text, undimmed (accepted, at most ~250 ms).
  **Sentences that agree with each other** (first-time user fixes W1-W4). `historyLine` (`history-text.js`) gives the history line's text and link:
  "Held up in all 41 past starting years (1928–1968) · see them on the chart" when none failed, else the percent and "see the bad ones". When a
  Short plan held up in half or more of them (`shortButHeldUp`, the one condition; 80% until 2026-12-28, which left "Short" beside "Held up in 78%" unexplained), the line adds "These runs use what markets actually returned, not the
  7% you entered." (`lastVerdict.returnRate`) and the status bar leaves its rate out. `lastVerdict.whileWorking` (`stillWorkingAt`: the run's row
  at the first run-out age, savings or money, has `working`) adds "That is while you are still working: what comes in doesn't cover what goes
  out." right after the sentence that says when the savings run out. The retirement tile says "you have 15% today", the one for today's lifestyle "You have 18% of it today".
  **What keeps a plan Comfortable** (US V340 / Canada V196; `core/analysis/comfortable-room.js`): a Comfortable, room-judged plan leads with `lastVerdict.comfortable`,
  "You could spend about $6K more a year (today's dollars) and stay Comfortable, or $15K at most.", because spending the
  whole room left the plan Tight. `comfortableGuess(v)` is arithmetic on the verdict's own room (no run, so the first paint has it): the largest shown
  amount that leaves `displayRoom` of the rest at 10% of the higher spending, the home unspent. The guidance job then checks it as typed in
  (`comfortableRoomSteps`: that spending's own plan in the US, its room as typed, and its history, stopping as soon as 80% is settled) and
  `lowerComfortableRoom` lowers it, by a few thousand dollars in about half of the US plans tried and none of the Canadian ones. `null`: history makes the plan Tight already.
  The bar says `+$6K/yr comfortably` (`+$9K/yr at most` when nothing more stays Comfortable), the spend goal's answer leads with it too, and the gauge's green ends there. Tight, Short, home-spending and guardrail plans read as before.
  **The yearly budget** (US V328 / Canada V181; `yearlyBudget(rows, inputs)`, `core/analysis/yearly-budget.js`, worded by `budgetText`): the line
  `#planVerdictBudget` above the next one, "While you work, about $12,000 a year is left over, and the plan invests it." or "Your
  tax, costs and saving come to about $27,000 a year more than your pay, and the plan takes it from your savings. …"; it names the yearly saving beside the spending when
  the saving is at least half the gap. It is money in less
  money out of the first full working year, read from the run's own row (what goes into cash and the taxable account, or comes out of the
  savings), in today's dollars, under $500 not said. The tax is the row's own, with what a short year's draws cost. A stub year, a year with a one-off, the year
  a partner's pay stops, and a year whose tax is not only the pay's (an RMD, an inherited account's payout, a Roth conversion, an RRSP meltdown, stock sold to build bonds: `taxedBesidesPay`) are passed over; past
  the third row there is no line. "Your income" when something besides pay comes in. When it says the pay falls short, the contributions'
  line below says only what that costs in penalties. Both are hidden under a market scenario. `setupWarning(run)` gives the same two lines to the setup, the budget only once `planReady()`.
  **Contributions paid for by withdrawals** (W6; `contributionDraws(rows, inputs)`, `core/analysis/contribution-draws.js`): the line
  `#planVerdictContrib` under the history line, "From age 36 to 59 you pay into retirement accounts and draw on them in the same year, because
  pay doesn't cover both. Early-withdrawal penalties in those years come to about $42K. Try lower contributions." (the penalty over $500 in
  today's dollars, US only). The last two sentences come together or not at all (owner, 2026-12-27): without a penalty, so always in Canada,
  lower contributions often leave less. `renderPlanVerdict` passes only the rows up to and including the first run-out age, savings or money (the age
  `whileWorking` reads), so its last age and its penalties never go past the age the sentence names; no such year before it, no line.
  It is painted from `lastVerdict.contributions` (`{ from, to, penalty }` or null), for saved plans too, and hidden under
  a market scenario. A year counts when nobody has retired (the row's age is below the whole part of each retirement age; from a modeled
  death on only the survivor is asked, and `inputs` keeps the dead partner's age), over $1 goes into retirement accounts (an FHSA is not one) and over $1 is
  drawn from traditional or Roth money. `rmd` (RMDs, 72(t), RRIF and LIF minimums) and `inheritedDraw`, both inside `traditionalWithdrawn`, are
  forced and come off first; an inherited account drawn as the last resort counts. A year with a one-time expense (Canada's RESP
  contributions, inside `lumpExpense`, are not one), another asset bought, the rent-then-buy purchase or a death does not count.
  The spending gauge (`#planVerdictGauge`, built in `paintVerdictGauge`) hangs off the room figure `.verdict-room`: hover or focus shows it, a click pins it (`gaugePinned`, module-level, toggled only while a gauge exists); the delegated listeners are in `wirePlanVerdict`. It is absent, and the pin and hover reset, with guardrails, the unfixable case, a room at the search cap, no room to spend (a plan that lasts on the home: no cut that keeps it, its room being beside the point), or any spending tier (`lastVerdict.tiers`: a tier replaces the base spending the marker shows). A runs-out plan with a cut that fixes it has one too: its cut figure is `.verdict-room`, the axis runs to 1.15 times the larger of the most and today's spending, and the marker sits in the red. When the run-out age is the plan's end age the sentence says it "runs out during the plan's last year" (the plan runs through that age).
- **Partner A in a one-person plan** (US V328 / Canada V181; `core/format/partner-text.js`): a field's label goes through `ownName(label, singlePerson)` where
  a result, the guidance, a warning or an undo entry shows it ("Your Social Security / month"), a CSV column or report row through `bareName`
  ("Age"). A new place that prints a field's label does the same (`test_fresh_budget.js` scans the results, the report and the CSV).
- **Deferred rendering** (`src/shared/ui/results/render-scheduler.js`, responsiveness PR B). A typed field's `input` event
  (number fields in `field-listeners.js`, list-row boxes in `dynamic-list-editing.js`, the safe-withdrawal-rate box in
  `headline-tiles.js`) calls `scheduleRender(el)`, which waits for a pause (150 ms still for a range slider, 400 ms without a
  keystroke for a typed box, each restarted by the next input), then `render({ light: true })` draws everything except the historical and Monte
  Carlo chart views and the open analysis cards, and `markDeferredStale()` dims those and the plan verdict `#planVerdict` (class `stale`, `aria-busy`; the CSS
  dims a card's body, not its summary). The skipped panels are drawn by `renderDeferred()` (each country, through the
  `seam-renderDeferred` facade) on the field's `change` event (`flushRender()`: a slider released, a text box committed; it runs a
  pending light render first) or 250 ms after the last input, and at least 50 ms after the light render so its picture paints
  first (a slider: 100 ms after; a typed box: 50 ms after). The timer is only armed when something is stale or (US) the cliff plan's bracket search is pending
  (`searchPending()`, through `#country/core/seam-searchPending`; Canada's is always false). The US cliff plan (Batch 5 step 3a,
  spec section A7): the light render plans with `refreshCliffPlan({ light: true })`, the user's-bracket plan with the bracket
  search skipped, and sets `cliffPlanStore.searchPending` when the search applies; `renderDeferred()` first runs the full
  refresh and, when the kept plan's JSON differs from the one the rows were drawn with (`renderBody` records it, so a full
  refresh in between, a test hook's `ensureTestPlan`, cannot leave stale rows), redraws the light panels with it
  (`renderBody(selected, { light: true, deferredPass: true })`, nothing marked stale), else redraws only the plan summary line
  (it gains its conversion clause), so the rows can change once in the deferred pass. A full
  `render()` searches at once. `cliffPlanStore.searched` says the stored plan needs no more planning for its key;
  `planForState`'s identity branch serves the stored plan searched or not, its JSON branch the stored plan when it is searched or
  its search is pending (the light render's user's-bracket plan, so a normalized copy of the live state runs no search on a
  keystroke), and its cache only searched plans (see [cliff-plan.md](cliff-plan.md)). Every other caller (buttons, selects,
  checkboxes, card and view toggles, load, undo, reset, MCP, scenario swaps) calls the full `render()`, which cancels a
  pending pass (light or deferred) and clears the marks. The light render was synchronous in the `input` event until V174 / V80
  (owner decision, 2026-10-23); the owner reversed it on 2026-11-08: on a real plan the light render costs well over a frame, so
  a drag queued redraws and a typed 120000 redrew per digit. The historical backtest keeps its own 500 ms debounce, now in `plan-verdict.js` (`scheduleVerdictHistRate`; it feeds the verdict word, the historical line, the `#dashHistSuccess` tile and the status bar). When it lands after
  load, the mobile bar wraps onto a second line and pulses "Updated just now" for 3 s, so for about 3.5 s the inputs below
  it move: a Playwright click caught by that move is retried with a scroll, and a scroll closes an open info bubble. A
  mobile test that clicks in the sidebar right after load waits for the bar to settle first (`test_info_tips.js`). Tests flush with
  `window.__test_flushRender()` (both passes) or `window.__test_flushLightRender()` (the light one only, arming the deferred timer). Design: `docs/superpowers/specs/2026-10-23-responsiveness-b-design.md`.

## Field impacts, chart preferences, Sankey, MCP and mobile

- **Typed fields are `type="search"` on Android** (`src/shared/ui/inputs/autofill-bar.js`, called from `refreshMoneyPreviews()`). Chrome for
  Android draws its passwords / cards / addresses bar above the keyboard for every ordinary text or number box, whatever
  `autocomplete` says, and leaves out search boxes. The markup stays `type="number"`: code that looks for typed fields by
  type (a selector, `el.type`, a CSS rule) must accept `search` too. A box added outside a sync or a list rebuild calls `keepAutofillBarOff(root)`.
- `impactSetup()` / `fieldImpact()` (`src/shared/core/analysis/field-impact.js`) — the guidance card's "moves your room ±$X/yr"
  figure, described under "The guidance card" below. They replaced the sensitivity (tornado) card and its lever checkboxes
  (removed in dashboard guidance PR 2): a field's realistic error is nudged both ways and the larger move in spending room is the figure. A nudged `ageA` or `buyAge` keeps the
  home moves: one whose age it passes happens at the first age it can (`keepHomeMoves`).
- `chartView`/`mode`/`logScale`/`mcPathCount`/`chartShiftMode`/
  `chartGapPartner` (live bindings exported by `src/shared/core/chart-prefs.js`
  and `store.js`; assign them through `assign<Name>`) are all
  plain module variables, not `state` fields — chart-display preferences
  that reset on reload and never round-trip through scenario
  export/import. `chartShiftMode` ('together'/'gap') controls whether the
  ±1yr/±3yr comparison chart shifts both partners' retirement ages
  together, or ("Fix one partner") only one partner's, the full 1 or 3 years
  each way whatever the other's date (`partnerShift` in
  `src/shared/core/format/chart-labels.js`; the limits are today's age and 70).
  The switch shows for every couple with a date to move, partners with the
  same retirement age included. Both modes take their ages from `shiftedAges`;
  a household with no other date (retired without pay, or everyone at the
  70 / today's-age limit, `canShiftDates`) gets the plan's line alone. `chartGapPartner` (`null`/'A'/'B')
  is *which* partner moves: `null` is the one still working, or whoever
  retires first by date (`movingPartner`, which the Vary buttons read too); an
  explicit pick sticks. Both variables' dependent UI (`#chartShiftModeRow`,
  `#chartGapPartnerRow`, button active/disabled states) is recomputed on
  every `renderChartView()` call, not just on a button click, so it stays
  correct as retirement-age sliders or single-person mode change live.
- **The projection's lines** (UI ideas Q11, Q12). The ±1 / ±3 yr views pass `renderChart` the series `{ sim, color, label, highlight,
  dash, endLabel }` in the key's order: the plan (`planLineLabel`, "Your plan (55 / 55)"; the readout says "Your plan"), then the later
  and the earlier dates (`shiftLineLabel`, which counts the years the ages really moved: "Up to 3 years earlier" when a limit cuts the
  partners' moves short, "No later date possible"); with one partner fixed the key names who moves, "Partner A at 58 (3 years later)". The plan is solid, heavier and drawn
  last (on top, in the CAGR view too); the others have their own dash patterns, which `.swatch.late` / `.swatch.early` repeat: change
  both together. Above 820 px, with the chart at least 640 px wide, each `endLabel` is drawn at its line's end in a right pad widened
  to fit (`lastChart.p.r`, no longer 18 in these two views), kept 16 px apart by `spreadLabels`.
- **The retirement markers** (`drawRetirementMarkers`, `src/shared/ui/charts/retirement-markers.js`): the one drawing both
  `renderChart` (projection, historical) and `renderMonteCarloChart` call. `placeMarkerLabels` (`core/format/chart-labels.js`) puts
  each label beside its own line, off the other lines and labels where there is room (the earlier partner's to the left when the
  lines are close), on a further row where there is not (two rows for two marks, three for three), over a card-colored box;
  partners who retire at the same moment get one "Both retire". `__test_chartMarks()` returns the markers, line-end labels and
  dashes last drawn.
- **"Savings run out"** (W5): a third marker, amber, at the first year the home pays after the savings, so a line held up by home
  equity is not read as money left. `renderChart` takes it from `opts.plan`, the plan's own run that the tile and the verdict read,
  through `investmentsEnd` (`byHome`, the "Investments last through" tile's rule; no second copy), so it shows on the Projection
  views only: ±1 yr, ±3 yr and CAGR. There the highlighted line is a run at the return rounded to a tenth of a percent, whose
  savings can end a year away: the mark keeps the plan's age. Historical passes no `plan`; Monte Carlo passes no `runOut`. A plan
  that runs short with no home to draw on has no marker (its line falls to zero). In Canada, with money still locked in then, it
  reads "Available savings run out" (`investmentsEnd`'s `mark`, on the condition of the tile's heading). When it falls on a
  retirement age the lines coincide, and the amber one's dashes fall in the other's gaps (`lineDashOffset`), so both show.
- **The chart card on the phone** (820 px and under; phone first-screen A7; `src/shared/ui/charts/chart-toolbar.js`, the phone
  block at the end of `styles.css`). `chartToolbarCollapsed` (folds `#chartToolbar`'s rows and `#chartXAxisRow`) has two buttons:
  the chevron `#chartToolbarToggleBtn`, shown in the expanded view at every width (no longer at 520 px and under outside it), and
  `#chartOptionsBtn` ("Chart options ▾" / "▴", `aria-expanded`, `aria-controls="chartToolbar"`), right after `#chartGroupRow`
  inside `#chartToolbar`, shown at every width outside the expanded view (since US V303, Canada V147); there it folds everything in the toolbar but the view
  toggle, and the x-axis row. Both call `setChartToolbarCollapsed(next, { redraw })`. The card starts folded: `wireChartToolbar()` applies it at start-up (`redraw: false`), and it is **never saved** (`chart-prefs.js`'s default stays
  `false`). Expanding unfolds (the expanded view shows its options); closing the expanded view folds again, and crossing
  820 px changes nothing. The head's tools are one row,
  `#chartLegendBtn` ("Key ▾" / "▴") at the left and the move, expand and pin buttons at the right, with the key under it; the button
  folds the key (`chart-legend-folded`, `wireLegendFold()`; kept in `localStorage`, `fireCouplePlanner.chartKeyFolded.v1`), apart
  from the expanded view's own Key state. The subtitle
  `#chartSub` is one line (ellipsis) on the phone, a phone toggle (`phoneToggle`) whose tap flips `chart-sub-open` (the full text);
  crossing 820 px drops the class. Between 521 and 820 px `.result-head` is still a flex row, so its text column gets
  `min-width:0`, or the one line's min-content width pushes `#chartExpandBtn` out of the window. The view toggle
  `#chartGroupToggle` stays one row (`nowrap`, `overflow-x:auto`, tighter buttons): it fits at 390 px; narrower it scrolls, and
  `syncGroupFade()` sets `more-right` (a mask fading the right edge) while more buttons lie to the right (on its `scroll`, on
  `resize`, from a `ResizeObserver` on the toggle so it follows a card shown later, at wiring); a clicked view button scrolls itself into view (phone only). `scroll-padding-inline:4px` makes the last
  button's `scrollIntoView` reach the scroll end (without it the toggle's 4 px padding keeps `more-right` on). **The plot's pads**
  (`plotPad(ctx, labels)`, `src/shared/ui/charts/plot-pad.js`): above 820 px the fixed `{ l: 66, r: 18, t: 16, b: 40 }` (the
  right one is widened for the line-end labels of the ±1 / ±3 yr views); on the phone the left pad is the widest y label's width + 13 (the labels are drawn
  right-aligned at `p.l - 9`) and the right pad 10. The projection (and the historical view, through `renderChart`), Monte Carlo
  and cash-flow charts set the font and compute their y ticks and labels before the pads; the market scenario's mini chart and the
  Sankey are unchanged. On the phone `.chart-wrap` also bleeds into the card's padding (−10 px each side, −8 px at 520 px and
  under). `__test_chartPads()` returns `{ projection, mc, cashFlow }`, each pad with the y `labels` drawn (`lastChart.p` with its
  `w` and `view`, the `chartView` it was drawn for; `lastMcDraw` from `monte-carlo-chart.js`; `lastCashFlow.pad`).
- **The expanded chart's parts** (`chart-toolbar.js`; every rule is scoped to `#mainChartCard.chart-expanded`, so a choice made there
  never hides anything in the normal view). `#chartKeyBtn` and `#chartNotesBtn` (`aria-pressed`) set `chart-key-hidden` and
  `chart-notes-hidden` for `#chartLegend` and `#chartNotes`; the notes start hidden when `isPhoneViewport()` (sideways a phone is
  wider than 820 px, so `isPhone()` would miss it). A double-tap (`wireDoubleTap`, touch only) toggles `chart-plain`, which hides
  both, the toolbar, the x-axis row and the rotate hint; it is its own class, so a second double-tap restores what was showing. A
  header button used while plain leaves it with only its own part showing. Choices last until reload; `plain` ends with the
  expanded view. The expand, chevron and close icons are inline SVGs (`.chart-icon`), not font glyphs, which sit off center.
- **The charts' readout** (`src/shared/ui/charts/chart-readout.js`, used by `chart-hover.js` and `cash-flow-chart.js`):
  `wireReadout(canvas, { show(point, touch), hide })` shows it for a mouse move or while one finger is down, and hides it on
  release, a second finger or a page scroll (the document's `scroll` event once the finger has moved up or down, as the page also shifts by itself: Chrome sends no `touchcancel` for a passive touch that
  turns into a scroll). Mouse events within a second of a touch are a tap's leftovers and are dropped.
  `placeTouchReadout(tip, box)` puts it at the chart's edge away from the finger, wrapped to the room beside the touched bar, never
  over it. The mouse's tooltip sits `MOUSE_GAP` px from it, so the neighboring bars show. `#cashFlowMark` outlines the bar under the finger or the mouse, no taller than it (`lastCashFlow.barSpan(i)`), without a redraw. The Sankey keeps its own tap behavior.
- **The Cash flow view** (`chartView === 'cashflow'`): a yearly stacked-bar chart of money in and money out, drawn by
  `renderCashFlowChart(rows)` in `src/shared/ui/charts/cash-flow-chart.js` (`wireCashFlowControls()` wires the Style row and
  `initCashFlowHover()` the tooltip, both called from start-up). The bars come from `cashFlowParts(row, prevInvestable)`
  (`src/shared/core/format/cash-flow-parts.js`), which reads the projection row's cash-flow fields (see engine.md, "Cash-flow
  fields on the row"); the part names come from `CASH_FLOW_LABELS` (`src/<country>/ui/charts/cash-flow-labels.js`, reached through
  `#country/ui/seam-CASH_FLOW_LABELS`) and the colors from `CASH_FLOW_COLORS` (`src/shared/core/format/charts.js`). The Style row
  (`#cashFlowStyleRow`, shown only in this view by `chart-view.js`) picks `bars`, `inout` or `simple`.
  `cashFlowStyle` (`chart-prefs.js`, `assignCashFlowStyle`) is the one chart preference **kept across reloads**: the UI writes it
  to localStorage key `fireCouplePlanner.cashFlowStyle.v1` (read and written in try/catch; the chart renders without storage) and
  reads it back at start-up. It is still not in `state` and never in a scenario export. The hover is its own
  (`#cashFlowTooltip`, positioned by `cash-flow-chart.js`), not `chart-hover.js`: a bar's tooltip lists the year's parts, with an
  asterisk on a Roth conversion (Canada: RRSP meltdown) year. The spending lines and the
  asterisks are drawn in the page's ink (`chartInkColor`, `--ink`) over a wider outline in the card color (`chartHaloColor`,
  `--card`), all outlines before any ink, so they read on the bars and the card in both themes; account draws are labelled
  "From ..." and money into an account "Into ...". **Spending bands:** `cashFlowParts(...).spendingBands` is
  `spendingBands(row)`: the year's spending in five bands, in the order housing, healthcare (`row.healthcare + row.ltc`, plus the US `row.medicalCare`),
  loans, everyday and other (extra and lump expenses), colored by `SPENDING_BAND_COLORS` (a dark-to-light slate run, all distinct
  from `CASH_FLOW_COLORS`) and named by `SPENDING_BAND_LABELS`. Payroll premiums are left out of Healthcare on purpose (the chart's
  money in is wages net of them; the Sankey shows them as their own Essentials item, Payroll health premiums). In / out draws the bands in
  place of the one Spending segment (the legend lists them); Bars + lines and Simple are unchanged. The In / out and Bars + lines
  tooltips list the bands as `.cf-band` lines (`data-key="band:<key>"`, `data-value` in display dollars) under the Spending
  `.cf-item`, which stays the one `.cf-item` for spending (bands are not `.cf-item`); a band's sub line names its items (one
  loan or expense by name; several as `label $X` folded at five; Healthcare both parts; Everyday the tier name) and is dropped
  when the chart is under 520 px wide or 360 px tall (the 330 px tablet chart would overflow `.chart-wrap`). The names come from `spendingBandItems(row)` (`src/<country>/ui/charts/compute-sankey-flow.js`,
  through `#country/ui/seam-spendingBandItems`), which re-runs `sankeyColumns` for the row (its unfolded `spendItems`) and is
  cached per (rows, bar) and cleared whenever the tooltip hides (a list row's name box does not render, so a rename would otherwise show the old name on the next hover). During the light render's debounce a hover can pair the new state's item names with the old rows;
  harmless, it settles at the render. A rent-then-buy buy year's Housing band holds the purchase cash with no sub line (the Sankey
  shows it the same way). The test hook `window.__test_cashFlowParts`
  (`src/shared/ui/install-test-hooks.js`) exposes the parts function to Playwright. Copy is descriptive ("drawn"), never advice.
- **The HSA and medical care on the results (US).** The row keys exist only in a run that uses them, and so does everything drawn from
  them: the table's HSA column (`th[data-col="hsa"]`, in the shared partial, hidden like `otherAssets`), the CSV and report columns, the
  chart's `hsa` part (`From the HSA`) and the diagram's items. `row.wages` is net of the own contributions, so `cashFlowParts` adds
  `row.hsaContrib` to both the income and the contributions part; `cashFlowLabelsFor(labels, rows)` then names that part "401(k) / IRA /
  HSA contributions" (and the RMD with the 72(t) payments). The employer's money is in the diagram only, on both sides, as the employer's
  401(k) money is. The withdrawal rate in the tooltip counts what the HSA paid, since the savings it is divided by hold the HSA. Today's
  savings (the nest egg tiles, the report) add `hsaToday(state)` (`src/us/core/inputs/hsa-inputs.js`), which also holds the line under the
  fields (`#hsaNote`: over the 2026 limit, or never made). `tests/unit/us/hsa-display.test.js` holds money in equal to money out.
- **The cash-flow diagram** (`#sankeyCard`, a `<details>` drawn only while open) shows one year in five columns: items in →
  groups in (Earned income, Other inflows, Retirement income, From savings, Shortfall) → the year's total → groups out (Taxes,
  Essentials, Everyday spending, Extra & one-time, Savings) → items out. The modules, data to pixels:
  `sankeyColumns(ctx, row)` (`src/<country>/core/income/sankey-columns.js`, raw nominal dollars, list items recomputed from the
  inputs, labels from each row's `name`); `computeSankeyFlow(row)` (`src/<country>/ui/charts/compute-sankey-flow.js`, the seam
  `#country/ui/seam-computeSankeyFlow`: builds the context with the country's `storeContext` (US `withPlan: false`) and calls
  `sankeyModel(cols, dv, dark, notes)` (`src/shared/core/format/sankey-model.js`), which converts every value with
  `displayValue(n, row.year)`, drops items under one display dollar (their group and the hub shrink by them, so every node is
  the sum of its links), gives node ids `in:<item>` / `g:<group>` / `hub` / `out:<item>` (`in:<group>:<item>` when a key repeats
  in a column) and colors (accounts keep `CASH_FLOW_COLORS`, so the bar chart and the diagram agree; other items take their
  group's `SANKEY_GROUP_COLORS` hue in alternating shades; the shortfall keeps its red), or null when the year is empty; Canada adds
  "OAS recovery tax" to the Retirement income tooltip whenever `row.oasClawback >= 1`); `layoutSankey` / `sankeyColumnXs` /
  `fitLabel` (`src/shared/core/format/sankey-layout.js`: one scale, centred columns, label nudging); and `drawSankey(svg, model,
  opts)` / `renderSankey(selected)` (`src/shared/ui/charts/sankey.js`). `drawSankey` takes `{ width, height, cols: 'five' |
  'in' | 'out', fontPx, nodeW, gap, minBand? }`: square 6 px bars (`rect[data-col][data-node]`; no band thinner than `minBand`,
  default 4 px, through `layoutSankey`'s `box.minBand`, so a small amount such as a year's taxes stays visible; a bar under
  14 px gets a transparent 14 px `rect[data-hit-node]` target that hovers and taps as the bar; `minLabelBand` is
  `min(6, minBand)`, so a thin band such as Taxes keeps its label, nudged if it must be, instead of losing it to the tooltip), ribbons filled with a per-drawing
  `linearGradient` from the source to the target color at 0.4 opacity (ids `sk<drawing>-<n>`, unique in the document), labels
  as a name (font `fontPx`, weight 600, full ink) over a bold `compact` amount with a 3.5 px halo in the card color (cut to the room beside the bar by `fitLabel`'s character
  estimate, never by measuring, so the text, and the UI snapshot's textHash, which includes it, is the same on every machine; a
  " · Partner A" suffix is kept and the head cut; hidden labels are skipped), the total over the hub (`text.sankey-total`). Hover, focus or a tap on
  a ribbon or bar raises it (other ribbons to 0.15) and opens a tooltip (`.sankey-tooltip`, one per `.chart-wrap`, remembering the SVG that showed it so only that SVG hides it: the
  upright phone's two SVGs share one wrap, and one's tap-outside handler must not hide the other's tooltip; filled with
  `textContent` only, as every label is: names are user text) with the label, `money()`, its share of the year's money, the
  item's lines and a group's items; a tap's tooltip stays until a tap outside (the cash-flow chart's pattern), and is placed across the screen from the finger, at the top, or at the
  bottom when the finger is near there (`awayFromFinger`; the mouse's sits beside it). In the card the
  height is `clamp(60 + 16n, 300, 480)` (n: the busiest column's bands), the font 12 px, the gap `clamp(height * 0.035, 6, 14)`,
  the label room outside each outer column is its widest label's estimate plus 8 px, clamped to 110 px and the larger of 220 px
  and 16% of the width (`sankeyColumnXs` takes a number or `{ left, right }`); when the even spread leaves an inner gap too
  narrow for its widest group label, the inner gaps take what they need and the outer gaps (at least 40 px) and then the item
  label rooms (not below 60 px) give way; under 660 px the SVG keeps 660 px and `.chart-wrap` scrolls sideways (the page
  never does). **One source:** `renderSankey(selected)` keeps `selected` (`currentSankeySelection()` reads it) and the year
  slider (`wireSankeyAge`) and a window resize redraw from it, never from a fresh `simulate()` (a redraw
  reads list names and item splits from the live inputs, through `storeContext`; every input change renders, so they agree with
  the run); the SVG carries `data-year`
  (calendar year) and `data-total` (the drawn total, rounded) for tests. The readout is "Age 69 · 2038" / "Ages 69 / 67 · 2038"
  (`CURRENT_YEAR + row.year`, as the cash-flow chart's tooltip header). `test_sankey.js` covers it.
- **Sankey full screen and phones** (`src/shared/ui/charts/sankey-fullscreen.js`, `wireSankeyFullscreen()` called from each
  `main.js` after `wireSankeyAge()`). **Phone rule:** `isPhoneViewport()` is
  `matchMedia('(max-width: 820px), (max-height: 500px) and (pointer: coarse)')`, so a phone turned sideways (844x390) is
  still a phone. On a phone `renderSankey` toggles `#sankeyCard.sankey-phone` (at every render, which a window resize
  triggers while the card is open), skips drawing `#sankeySvg` (`clearSankey` empties it) and the card shows only the
  slider and `#sankeyPhoneBtn` ("View full screen"); elsewhere the card has `#sankeyExpandBtn` (⤢) in the
  `.sankey-year-head` row, drawn in the card's top-right corner (`#sankeyCard` is `position:relative`). **The overlay** `#sankeyOverlay` (`role="dialog" aria-modal`, inside the card) is the card's own
  copy of the main chart's overlay pattern, sharing none of its code or its `chartExpanded` preference: opening unhides it
  (fixed, z-index 85), sets `body.chart-scroll-locked`, moves the whole `.sankey-year` block (with the slider's
  `.range-touch-wrap` and catcher) into its header, calls `tryEnterFullscreen(overlay)` (`landscape-fullscreen.js`:
  best-effort Fullscreen API, never `screen.orientation.lock`, so a phone can be held either way), draws, and focuses ✕.
  ✕, Escape and a `fullscreenchange` out of fullscreen close it (its own listeners, guarded by its own `open` flag);
  closing hides it, unlocks the page, puts the year block back, redraws the card and returns focus to the button that
  opened it, after the fullscreen exit resolves (while the overlay is the fullscreen element the rest of the page is
  inert and `focus()` there does nothing). A phone turned across 820 px with it open keeps the card screen under it (`expandedNow`,
  `layout-listeners.js`), or the overlay would vanish with its card while the page stayed locked; closed over 820 px, the card is shown on the
  dashboard instead (`revealCard`). Tab is kept inside the dialog. The layout is read from the overlay's own size
  at every draw (`redrawSankeyOverlay()`, which `renderSankey` calls after the card, so the slider, a render and the card's rAF-throttled `resize` redraw reach it: turning a phone re-lays it out without
  closing): a desktop draws `#sankeyFullSvg` in five columns at the wrap's size up to 2600 x 1400 px (centred; font
  `clamp(round(width / 120), 14, 18)`, `nodeW` three quarters of it, `minBand` 5) and fans it out (`spread: 0.65`, `layoutSankey`'s `box.spread` / `box.hubCol`: the scale is cut
  so the largest column (the total) fills 65% of the height, and each column's gaps grow so it reaches a height rising from 65% at the hub to the
  whole height at the outer columns, each gap between the plain gap, `clamp(3.5% of the height, 6, 14)`, and 9% of the height), so large bands stay moderate as
  in the reference tool; the year block in the overlay header is at most 720 px wide, centred; a
  phone held sideways (overlay wider than tall) draws five columns at the card's sizes and at least 900 px wide (the
  `#sankeyFullWrap` scrolls sideways, the page never does); a phone held upright (`#sankeyOverlay.sankey-upright`, the
  overlay scrolls down) draws `#sankeyInSvg` (`cols: 'in'`, "Money in") above `#sankeyOutSvg` (`cols: 'out'`, "Money
  out"), each at the wrap's width and its own height (`clamp(60 + 34n, 240, 1200)`, n: its busiest column's bands). In these three-column layouts the total sits 10 px from the edge and the group column is placed so its widest label
  (`fitLabel`'s estimate plus 2 px) fits between it and the total; the items keep their label room on the outer side, less
  when the groups need it, with at least 40 px of ribbon between item and group bars ("Retirement income" shows in full at 390 px). The
  SVGs not in use carry the `hidden` attribute (an SVG element has no `.hidden` property) and are emptied; all three carry
  `data-year`. `test_sankey.js` covers the desktop overlay and a phone (`isMobile` + `hasTouch`, which makes
  `(pointer: coarse)` true in headless Chromium) upright, turned and sideways.
- **Social Security start age past 70 (US, feedback B1).** `ssLateStartEnabled` (default false) raises the start ages'
  limit from 70 to 75 (`src/us/core/inputs/ss-start-age.js`: `ssStartAgeMax`, `clampSsStartAges`, which lowers only the
  top). The clamp runs in `normalizeState`, the start ages' `onInput`, the switch's `onChange` (off lowers a start past 70
  to 70) and the MCP hook pass; `syncControls` sets the boxes' `max`. A save from before the switch (no key) with an age
  past 70 opens with it on, so its projection keeps its start age. The engine never reads the key (the ages carry its
  effect), so it is left out of `monteCarloSeed` and of the stored plan's `fingerprintJson` by name, or every US seed and
  every saved plan's fingerprint would move.
- **Social Security basis and collecting (US, SS claiming optimizer PR 1).** `ssBenefitBasisA/B` (a FIELDS choice, a
  `<select>`: `'atClaim'`, the default, or `'pia'`) and `ssCollectingA/B` (bools, true only when `=== true` in `normalizeState`);
  both shown in both bases. The check line under each choice is `renderSsBasisNotes()` (`src/us/ui/inputs/ss-basis-notes.js`),
  called by `render()` beside `renderGroupSummaries()`; the collapsed guided-entry panel `#ssGuide` (SSA's Quick Calculator) is
  plain markup with its own summary styles (`details.group details.ss-guide summary`). The four keys are left out of
  `monteCarloSeed` by name and of `fingerprintJson` while at their defaults ([us-social-security.md](us-social-security.md)).
- **Widowed survivor inputs (US, SS claiming optimizer PR 2).** `ssWidowed` (a FIELDS bool whose `reveals` hide its own field
  `#ssWidowedField` outside single-person mode and the group `#ssWidowedFields` unless it is on; `singlePerson`'s `controls`
  resync re-runs them), `ssSurvivorMonthlyFra` and `ssSurvivorQuoteMonthly` (money), `ssSurvivorQuoteAge` (a number, 60-67,
  clamped on load), `ssSurvivorCollecting` (a bool) and `ssSurvivorStartAge`: a FIELDS choice with `manual: true`, `valueAs:
  'number'` and `values` `[null, 60, ..., 70]`, a `<select>` wired by hand in `src/us/ui/inputs/ss-survivor-inputs.js`
  (`wireSsSurvivorInputs`, from `main.js`), because the shared listener would write `Number('') = 0` for the null option ("at
  full retirement age"). `syncControls` calls its `syncSsSurvivorStart()` (the value and the first option's label, which names
  the survivor FRA from the tax year), and `render()` its `renderSsSurvivorNotes()` beside `renderSsBasisNotes()` (the paid-from
  line and the quote check). Not MCP-exposed (`MCP_FIELDS` is numbers plus `mcp` fields); the other five are. The six keys are
  left out of `monteCarloSeed` by name and appended to `fingerprintJson` only for a widowed single person, each away from its
  default. `ssSurvivorMonthlyFra` is an estimate field gated on `singlePerson && ssWidowed` (`ESTIMATE_GATED_GROUPS`) and in the
  `retire`, `spend` and `convert` goals' fields.
- **A couple's survivor start (US, couple survivor PR B).** `ssSurvivorCoupleStartAge`: a FIELDS choice with `manual: true`,
  `valueAs: 'number'` and `values` `[null, 60, ..., 67]` (`null`, "As soon as it can start", the default), the select
  `#ssSurvivorCoupleStartAge` in `#survivorFields`, wired by hand beside the widowed select in `ss-survivor-inputs.js` (one
  listener per select; `syncSsSurvivorStart()` sets both), with its note `#ssSurvivorCoupleNote` (`renderSsSurvivorNotes()`).
  Not MCP-exposed. Left out of `monteCarloSeed` by name; appended to `fingerprintJson` only for a couple with `survivorEnabled`
  and a value other than `null`. The claiming card's Apply (`claiming-card.js`) writes it for a couple's survivor axis
  ([us-social-security.md](us-social-security.md), "The card and Apply").
- **Federal rate what-if (US, feedback C2).** `fedRateChangePct` (default 0, -50 to 50), `fedRateChangeYear` (default 2030) and
  `fedRateChangeGains` (default true, a `trueUnlessFalse` bool, MCP-exposed): the engine side is in
  [us-federal-tax.md](us-federal-tax.md), "The federal rate what-if". The input rules, the preset constants
  (`FED_RATE_PRESET_PCT` 20, `FED_RATE_PRESET_YEAR` 2030) and `fedRateChangeText` (the summary and print wording) are in
  `src/shared/core/inputs/fed-rate-change.js`; the percent is clamped on typing and on load, the year follows B2's rule (`fedRateYear`:
  used as typed, rounded up into 2000-2200 on `change`, after MCP and on load, a blank is 2030). `src/shared/ui/inputs/fed-rate-change-button.js`
  wires the "Rates rise 20% from 2030" button, B2's toggle (any change on, a negative one too, reads "Remove the rate change" and
  sets the percent to 0; an undo entry; the banner dismissed) and the year's `change` rule; `syncControls` draws its label and
  note. The fields sit at the end of `#taxFilingGroup`, whose summary gained the `group-summary-text` wrapper and
  `#incomeTaxGroupState` ("Federal rates +20% from 2030", ", not gains" with the box clear). The print report adds a line while
  it is on, and its disclaimer says federal rates follow the what-if. The three keys are left out of `monteCarloSeed` by name and
  appended to `fingerprintJson` only while the percent is not 0. The bubbles: the percent's (a what-if; what is and is not
  scaled; brackets named by today's rate), the filing-status bubble's closing sentence and the `#rothConvBracket` bubble's
  sentence on bracket names; the method card's Taxes bullet, the footer note and a new first "Not modeled" item (other tax law
  changes). Tier A's shared partials say nothing about tax law and are unchanged.
- **Plan for heirs (US).** `heirsEnabled` (default false) reveals `heirsTaxPct` (default 24, whole, 0 to 50; `clampHeirsTaxPct`
  on typing and on load), after the Cliff plan box in the strategy group. The clamp and the wording (`heirsText`: the group status,
  "Heirs at 24%"; `heirsValueNote` and `heirsOptimizerNote`: the line on the bracket, claiming and optimizer cards, drawn by `syncControls`) are in
  `src/us/core/inputs/heirs.js`. The "What I leave behind" answer adds the figure after the heirs' tax (`legacyExtra`, through
  `seam-legacyValue`; '' in Canada and while the box is off, and dropped when the money runs out or no tax is due). The print report adds a line
  while it is on. The rate counts as an estimate for the conversion and legacy goals only while the box is on (a gated group). Both
  keys are left out of `monteCarloSeed` and are in the two plan fingerprints only while the box is on. The engine side is in
  [cliff-plan.md](cliff-plan.md), "Plan for heirs".
- **Social Security benefit cut (US, feedback B2).** `ssBenefitCutPct` (default 0) and `ssBenefitCutStartYear` (default
  2033): a what-if cut of every Social Security benefit from January of a calendar year on, applied by the engine's
  `ssPaidShare` (engine.md). The input rules and the Trustees' preset constants (`SS_TRUSTEES_CUT_PCT`,
  `SS_TRUSTEES_CUT_START_YEAR`, `SS_TRUSTEES_REPORT_YEAR`; revisit with every annual Trustees Report, and the bubble with them)
  are in `src/us/core/inputs/ss-benefit-cut.js`: the percent is clamped 0-100 on typing (`onInput`) and on load; the year is
  used as typed, then rounded up into 2000-2200 on `change` (a capture listener, before the field listener's flush), after an
  MCP write (the entry's `onChange`) and on load; a blank box is 2033 (on load, a blank, `null` or non-number), so the live run
  and a reload agree with the engine's `>=`. `src/us/ui/inputs/ss-benefit-cut-button.js` wires the Trustees button and the year's `change`
  rule. The button toggles on the percent: at 0 it reads "Use the Trustees' projection" and sets 22% from 2033; with any cut
  on (set by it, typed, loaded or by MCP) it reads "Remove the benefit cut" and sets the percent to 0, leaving the start year
  (inert at 0); so a typed cut reaches the preset in two clicks. Each click takes an undo entry (`applyEdit`, like the
  plan card's Apply/Clear), then `syncControls`, `render`, `saveInputs`. US `syncControls` draws the button's label
  and the note under it (from the constants), so every path that changes the percent relabels it. Both keys are left out of `monteCarloSeed` by name (the
  same paths with and without a cut), and `fingerprintJson` drops them while the percent is 0, so no saved plan goes stale
  until a cut is set. The group summary and the printed report show the cut while it is on.
- **Bond reserve sizing and cap (US, bond reserve Step 5).** `bondSizing` (`'gross'` default | `'net'`; a `FIELDS` choice, `manual`,
  `mcp`, so the choice guard in `normalizeState` covers it with no explicit line) and `bondCapPct` (whole percent 0-50, default 20 since Step 6, 0 = no cap; a
  `FIELDS` number with `min` / `max`, rounded and clamped in `normalizeState`), both after `bondYears` and before the glide, visible at
  `bondYears` 0. The sizing is a two-button group (`#bondSizeGrossBtn` / `#bondSizeNetBtn`, `wireBondBuyButtons`, active / `aria-checked`
  in `syncControls`). The readout (`#bondLadderSub`, `render.js`) says "projected net costs" under net, "Your Social Security and
  pensions cover your spending in the reserve's years from retirement: no reserve is bought at retirement (a later rise in spending
  or fall in benefits can still bring one)." when the net ladder is 0. Only the window from retirement is covered: the maintained
  target is recomputed each year, so long-term care, a death or a benefit cut later can still buy bonds (Fable review M1). The owned
  sliders then say the owned bonds are counted as stocks (`reserveYearToday` is 0, no division), and "Capped at X% of savings: N years ..." when `reserveCappedAt`
  (nominal, that year's price level, deflated at the plan's inflation) is below the fill. The printed report adds "Bonds sized on" and
  "Bond cap" rows only when set. [engine.md](engine.md) has the engine side.
- **The bonds tile when the cap binds (US, bond reserve Step 6 PR 2, V243; owner's choice O1 a).** `#bondLadder` shows what the reserve holds once capped (`reserveCappedAt`, nominal at the cap's first year, through `balanceValue`: it is that year's closing bonds in the table with that year's row: the first retired row, below) instead of the uncapped build, and `#bondLadderSub` reads "Capped at X% of savings: N of Y years funded; $B is built before retirement and the rest moves to stocks at retirement" ("is held until retirement" for a held plan retiring later; no clause for a plan retiring now; "of net costs" after the years under net sizing). With the cap off or not binding the tile is unchanged. The default household reads $277.3K capped (today's dollars) where it read $430.9K built. With a fractional retirement age (retireAgeA 60.5) the tile showed $0 (also on main before PR 2): it looked its row up at `retirementYear - 1` (4.5), which no row carries, and fell back to year 0. Fixed in US V244 / Canada V112: both renders read the row at `reserveReadoutYear(retirementYear)` (`floor(retirementYear) - 1`, year 0 for a plan retiring now; `bond-ladder.js`), the year the US engine records `bridgeAtRetirement` in (it had the same strict comparison, so a fractional age never recorded the bridge). The "at retirement" figures (the retirement assets and net worth tiles, the printed report, the scenario comparison) read `retirementRow(rows, retirementYear)` (`src/shared/core/projection/retirement-row.js`: the row of `floor(retirementYear)`, row 0 when there is none; US V245 / Canada V113): never look a row up at `retirementYear` itself, which a fractional age (5.5) never matches. The cap's row (fractional-age PR 2, V249)
  is the engine's `capFirstYear`, the first fully retired row (`rows.find((r) => !r.working) ?? rows[0]`): 6 at 5.5, where year 5 still
  works. The key-years projection table (`renderTable`, `projection-table.js`) lists `keyTableYears(state, lastYear)`
  (`retirement-row.js`): today, each partner's first retired year (`firstRetiredYear`: a fractional retirement age has no row of its
  own, so the table showed no retirement row), the ages 55, 62, 67, 75, 82, 90 and the life expectancy.
- **Bonds you own now (US, bond reserve Step 4).** `bondNowTradPct`, `bondNowRothPct`, `bondNowTaxablePct` (whole percent, 0-100,
  default 0): the share of the traditional, Roth and brokerage balances that is in bonds today, read by the engine only under
  `bondStart: 'build'` with a reserve or a bridge ([engine.md](engine.md), "The bonds you own now and the retire-now purchase").
  Three range sliders (`FIELDS` `type: 'number'`, `min` 0, `max` 100, so MCP takes them) in `#bondNowGroup` under the bond start
  buttons, each with a readout `<small id="<key>Readout">`. `normalizeState` rounds and clamps each to 0-100 (a blank, `null` or
  non-number reads 0, as `bondTradPct`), and each `FIELDS` entry's `onInput` hook (`roundBondNowPct`) does the same to an MCP or
  typed value (2.5 becomes 3), so the state, the readout and the engine agree. The plan fingerprint appends each, after `bondGlideYears`, only away from 0 and only under
  `'build'` with `bondYears > 0` or `bridgeBondYears > 0` (sliders left behind under Held stale nothing; no saved plan goes stale);
  `monteCarloSeed` leaves all three out by name. Not in the wizard, not an estimate.
  The render (`render.js`, beside `#bondStartNote`) fills each readout from the selected run: "$X in bonds (about N years of your
  reserve)" ("of your bridge" with no reserve), X = the slider's percent times the opened balance (`openingAccounts` sums, single-aware,
  and `state.taxable`), N = X / `reserveYearToday` (one reserve year in today's dollars, the unit of the engine's cap, so a slider at the
  reserve's years shows exactly that many and no "above" line; Task 4a, N1; one decimal); the traditional and Roth readouts add "; it moves to stocks over N years" under a glide; when
  `ownedAbove` for the kind is above 0 it adds "$Y of it above your reserve (your bridge, with no reserve), counted as stocks" and what
  to do, and under a glide the glide sentence follows it as "The rest moves to stocks over N years." (the part above is stocks
  already). Each slider has a `range-value` percent output (`inlineOut`). Hiding (N3): `#bondNowGroup` hidden under Held and with no
  reserve and no bridge; with a bridge and no reserve only the brokerage slider shows. For a retire-now Build plan (`retirementYear < 1`,
  Build, a reserve or a bridge) `#bondStartNote` says the reserve is bought today inside the retirement accounts, or (Task 4a, from
  `reserveBoughtNow`) that it is already in bonds (nothing bought) or "$X of the reserve is already in bonds, and $Y is bought today", what they hold of the
  target (`reserveShortNow`), the spare cash in the bridge (`bridgeFromCash`) and what is not bought (`bridgeShortfall`); it is hidden
  when empty. `#bridgeShortNote` is hidden for that plan (its sentence is in `#bondStartNote`); Held and later retirees keep "the
  brokerage account is too small". `#bondSplitNote` (the split held at the fill, off the slider by 1 point or more) says the split
  reflects where the user holds the bonds now when the run's `splitFromOwned` is true (the owned relabel alone put a kind past its
  share), and otherwise names the account that fell short (Task 4a).
- **When a Build plan buys (US, bond reserve Step 4, Task 4c, H14).** `bondBuyStart` (`'retire'` default | `'now'`; a `FIELDS` choice,
  `manual`, `mcp`, so `normalizeState` guards it through its `values` / `fallback`) and `bondBuyYears` (whole years 0-15, default 0 =
  the reserve's length; `normalizeState` rounds and clamps it, a blank, `null` or non-number reads 0; a range slider, `FIELDS`
  `min` 0 / `max` 15 for MCP), read by the engine only for a Build plan retiring later ([engine.md](engine.md), "When a Build plan
  buys"). The first start button reads "Build it up" (its value stays `'build'`). Under the start buttons `#bondBuyGroup` holds the
  pair `#bondBuyRetireBtn` / `#bondBuyNowBtn` ("Before retirement" / "Now", `role="radio"`, wired by `wireBondBuyButtons`
  (`src/shared/ui/inputs/bond-buy-buttons.js`, both planners: one `applyEdit` per click with a `choiceEditLabel`, then `syncControls`, `render`,
  `saveInputs`; `syncControls` sets `active` / `aria-checked`) and the slider "Buy over (years)", whose output reads "N years" ("1 year") or, at
  0, "the reserve's length (N years)" (`bondBuyYearsText` in `src/shared/core/inputs/bond-fields.js`, which also holds the reserve fields' guards, `normalizeBondFields`; from the state's reserve and bridge years; the render
  rewrites it with the run's `bridgeYearsEff`, so N matches the engine's window and a new reserve size updates it). A window longer
  than the whole years before retirement (`floor(retirementYear)`, the engine's `lastBuy + 1`; the render passes the run's, typing
  uses the state's ages) reads what is used, "M years (until you retire)". Its `onInput`
  hook rounds and clamps (an MCP value such as 2.5 becomes 3, as `normalizeState` would), so the state, the readout, the fingerprint
  and the engine agree. The group is hidden for Held, for a plan retiring now (`selected.retirementYear < 1`,
  the engine's test after the death clamp) and with no reserve and no bridge. The plan fingerprint appends each after the bondNow
  sliders, only away from its default and only under `'build'` with a reserve or a bridge; `monteCarloSeed` leaves both out by name.
  The wiring also inserts `#bondBuyMethodClause` (" (or from now, if you choose)") into the bond reserve line of the shared
  `methodAssumptions.html` partial (`insertBondBuyMethodClause`, in `wireBondBuyButtons`; it throws if the sentence is gone), so the
  clause is US-only and Canada's page (text and DOM) is unchanged. The insertion is coupled to that partial's wording: it finds the
  `<li>` starting "The bond reserve is sized" and splits its text node right after "built in the years before retirement", so
  rewording either phrase in the partial breaks the US page at start-up (the throw); `test_bond_reserve.js` (H14 block) asserts the
  clause's text and the whole line around it. Not in the wizard, not an estimate, not searched.
- MCP tool hooks (`read_fire_projection`, `update_fire_assumptions`) in
  `src/shared/ui/mcp-tools.js`, registered by `registerMcpTools()` (called near the end of
  `main.js`) if `document.modelContext` exists. The input
  schema and the `execute` allow-list are derived from `FIELDS` (every numeric
  field plus each `mcp: true` entry), so a new field needs no MCP edit. A number entry's `min` / `max` are its MCP limits
  (`mcpAccepts`). After its writes the tool runs the `onInput` / `onChange` hook of each field it wrote (a rejected value
  runs none), after all the writes, so MCP goes through the same clamps as typing.
- The phone layout (820 px and under) is five screens, the dashboard, the section grid, one section, Explore and one result
  card (`#appBody[data-phone-screen]`, with `#workspace[data-mobile-view]` as the switch the CSS reads; "The phone's screens"
  below): not part of `state` or a scenario export, and not saved. Canvas-based charts measure their container via
  `getBoundingClientRect()`, which is zero/stale while hidden, so showing the dashboard always calls `render()` again to
  get a correctly-sized redraw.

## CSV export and the printed report

- **The CSV** (`exportCsv`, `src/shared/ui/plans/export-and-print.js`) writes one row per projection year. Its columns come from
  each country's `csvColumns()` (`src/<country>/ui/plans/csv-columns.js`, through `#country/ui/seam-csvColumns`): an array of
  `{ label, value(row, i), money }`. The writer runs `flushRender()` first (a pending deferred pass can change the US rows),
  converts every `money` column to the dollar view on screen (`displayValue`), rounds it to the cent, quotes every header, and
  names the file for the view (`...-todays-dollars.csv` / `...-future-dollars.csv`; Canada's stem starts `fire-planner-canada-`).
  A single-person plan has no Partner B columns and no "Any partner working" (V331 / V184; blank before); an optional row field the row lacks is 0. Under a market scenario the
  first line is `Market scenario on: ...`; while a move is previewed (Try), a line `Previewing a change: <label>. Not saved.`
  follows it, and the print report carries the same note as a `pr-meta` line under the scenario's.
- **US per-account balances** come from one extra run, `simulateWithAccountLog(storeContext())` (the `accountLog` option in
  [engine.md](engine.md)), whose rows equal `simulate()`'s. Each account column is by original owner (after a death the
  deceased's columns hold what the survivor inherited) and includes its share of that account type's bond reserve, so the four
  traditional accounts add up to traditional stocks plus traditional bonds; the household "Traditional (all ...)" column is
  stocks only and includes the inherited IRA. Canada's engine pools RRSP and TFSA, so its CSV has household totals.
- **Labels that are easy to misread.** "Income before deductions (est.)" is the row's `income` (US) / `grossIncome` (Canada):
  full benefits, traditional draws and realized gains, nothing deducted. US "RMD" includes the 72(t) payments, and
  "From traditional" includes the RMD, the 72(t) payments and the inherited IRA draw. Canada "Taxes" is before the
  income-tested benefits and excludes the OAS recovery tax, which is netted out of "CPP / OAS"; Canada "Cash" includes the
  FHSA. "Total spending" is exactly base spending, housing, healthcare, medical care (US, when entered), long-term care, loan payments, other recurring and
  one-time expenses; the payroll health premiums are outside it. "Into brokerage" / "Into non-registered" (`reinvested`)
  includes the surplus sent to the bond reserve, which "Into bond reserve" shows again on its own; the US 162(l) carry column is
  signed (a negative is a balance paid).
- **The printed report** (`buildPrintReport`, `src/<country>/ui/plans/print-report.js`) follows the dollar view too. Below the
  balances table, a year-by-year cash-flow table is built from `cashFlowParts` with the cash-flow chart's labels
  (`CASH_FLOW_LABELS`), dropping any part under $1 in every row; each cell carries its unrounded value in `data-value`, so
  money in equals money out within $1 per row (`test_export_report.js`). Key results add lifetime taxes (the sum of
  `row.tax`, which can differ from the table's Taxes column in a US 162(l) carry year), and key assumptions add today's
  balances.

## The first screen: tiles, the status bar above 820 px, the example card

(UI brainstorm Q4, Q7, Q8; US V255, Canada V120; plan `docs/superpowers/plans/2026-12-19-first-screen.md`.)

**Tiles.** Every `.metric` is the card surface (`var(--card)`, no visible border, ink text); there are no colours by
position. Colour is only on a figure that carries a status: `.metric .positive` / `.warning` / `.negative` are `var(--green)`,
`var(--amber-text)` and `var(--red)` (both themes), set on `#lastsTo` (each `render.js`) and through `successTone` on the
success-rate figures. The two primary tiles always share a row.

**The tiles on the phone** (820 px and under; phone first-screen A6). The two tiles share a row, so opening one never moves the other,
and are compact: the kicker shows its short name (`data-short`: "At retirement", "Lasts to") through `::before` (one line: `nowrap` with an
ellipsis) while its own text is `font-size:0`, so its `textContent` and accessible name stay the full name (an open tile keeps the short
name: the full one is the detail's heading, and a full kicker would wrap and grow the row). The sub line is not displayed, and a small "▾"
(`::after`) says a tile opens. Each kicker is a `phoneToggle` (Enter / Space). A tap
anywhere on a tile (a delegated click on `.metrics-primary`, phone only) runs `setTileOpen`: it builds `#metricDetail` (no
markup, so the desktop DOM and the snapshot's hidden-id map are unchanged), a full-width `role="region"` row placed right after
the row of tiles, and moves into it, under a `.metric-detail-title` with the full kicker, what follows the tile's `strong` (its sub
line). **The tiles never move.** The open tile (`metric-open`, its kicker `aria-expanded="true"`, `aria-controls="metricDetail"`, "▴") and
the row share a `var(--blue)` border, and a notch on the row's top edge points at the tile's centre (`--notch-x`, set at open
and on `resize`). One tile is open at a time; closing (a second tap, the other tile, or crossing 820 px) moves the line back
after the `strong` and removes the row. The painters write by id, so a render repaints the moved line in
place; a click inside the row is not on a tile and never closes it.

**The status bar above 820 px** (`plan-status-bar.js`). It takes no flow space (`margin-bottom` minus `--plan-status-h`) and
sits over the content column only: `--status-left` / `--status-w` are `.content`'s offset and width, measured by
`syncStatusBarPlace()` from a ResizeObserver on `.content` (the docked panel opening and closing) and the window `resize`
listener (a move with no resize). So the docked panel's sticky `top`, `max-height` and fallback `height` above 820 px leave out
`--plan-status-h`, and the docked panel lines up with the content column at the top of the page. The bar carries
`.verdict-in-view` (in the markup, so it does not flash at load) while any of `#planVerdict` shows below the stuck top bar
and bar: an IntersectionObserver (`syncStatusBarObserver()`, root margin minus the top bar's and the bar's heights, rebuilt
when that sum changes: on resize, after each `paintPlanStatusBar`, and on a crossing of 820 px (`onPhoneChange`), since the
cache key is the margin alone). The top bar counts only while its computed `position` is `sticky` (above 820 px); on the
phone it is `position:relative` and scrolls away, so the margin is the bar's height alone. The class is `visibility:hidden` plus an opacity fade,
which keeps `offsetHeight` (so `--plan-status-h` stays measured), takes the button out of the tab order and blocks clicks.
Showing the bar moves nothing (it has no flow space), so the observer cannot flip back and forth; a layout change above the
verdict (a banner, the example card going, the verdict folding) fires it without a scroll.

**The phone's dashboard: the verdict first** (phone first screen A2, A3). On the dashboard screen (every rule scoped to
`.app-body[data-phone-screen="dashboard"]:has(.workspace[data-mobile-view="dashboard"])`, each in a selector of its own) the
bar behaves as above 820 px: it takes no flow space (`margin-bottom` minus `--plan-status-h`), `main`'s top padding is 10 px,
and `.verdict-in-view` hides it, so the verdict word sits about 98 px from the top at 390 and 320 px. Scrolled past the
verdict the bar shows at the top. A page that sets `data-mobile-view="inputs"` by hand (about a dozen scripts do, with
`phoneScreen` on the dashboard) shows the panel, the verdict is not displayed, and the bar keeps its 8 px margin and stays
shown; so does a section screen, where the class has no effect. Coming back to the dashboard (Results, the back gesture, the
status bar tap), `showPhoneScreen` has scrolled to the top and the class is stale (the verdict was not displayed, and an
observer reports changes only: not displayed → displayed but out of view is no change). So on `phone-screen-change` to the
dashboard `wirePlanStatusBar`'s listener sets the class from the verdict's geometry (`bottom > bar.offsetHeight && top <
innerHeight`) with the bar's transition off for that frame (one reflow, the inline style cleared in the next animation
frame: no flash of the bar over the verdict), then rebuilds the observer (`observedMargin = null`), whose first callback
reports the real state and catches a caller that scrolls to a card next. The retire ages are in the verdict's text ("Retiring at A 55 / B 53"); the line
`#planVerdictRetire` ("Retire at 55 · 53", A then B; "Retire at 55" single; written by each `render.js`) shows only while the verdict is
collapsed, when that text is hidden. The verdict word is 2rem in the slab (1.7rem on the phone), at every width in the verdict's
colour from `data-verdict`: `--green` (Comfortable), `--amber-text` (Tight: `--amber` is 2.93:1 on the light
verdict background, under the floor) and `--red` (Short); bold text that size is large text, 3:1 contrast, checked for all three in
both themes. On a section screen the phone keeps the bar pinned at the
top, with the section's header and search bar stuck under it
(`syncPlanStatusOffsets`, `--mobile-sticky-h`; the bar has a ResizeObserver that re-runs it, because its "Updated just now"
line changes its height). The observer runs after layout and before paint, so every painted frame of that line's 0.3 s
transition lines up, but a script that reads layout between a height change and that frame's observers sees the old
variable: a test that compares the boxes waits for the bar to be at rest and reads them in one evaluate (`test_phone_inputs.js`
check 5, `stackBoxes()`).

## The result cards: the registry, the tool shelf and `revealCard()`

Input rail PR 3a. `src/shared/ui/layout/card-layout.js` holds every result card below the headline tiles in one list,
`CARD_REGISTRY` (id, title, whether it is a shelf card, and, for the later layout list, whether it can hide and its width and
height options). The array order is the page order: More results, Scenario comparison, the main chart, Scenario overlay, the
timeline table (`#timelineTableCard`, new), then the six tools (the bracket search `#rothOptimizerCard`, `#claimingCard`,
`#planOptimizerCard`, `#marketScenarioCard`, `#sankeyCard`, `#methodologyCard`). `cardEntries()` keeps the entries whose element is
in the page (Canada has no claiming or plan optimizer card) and resolves `title: null` from the card's `<summary>` once. The
verdict row, the moves card, the goal answers, the guidance card, the banners and the tiles are not cards and never move.

**The year table's sideways scroll** (roadmap M5): the first column of `.year-table` (the age; partner A's for a couple) is
`position:sticky` inside `.table-wrap`, which is the scroller. Its cells need an opaque background in both themes and separate
borders (a collapsed border does not travel with a sticky cell). `src/shared/ui/results/table-scroll-hint.js` sets `.more-right` (the
edge fade, while columns are cut off) and `.scrolled` (the frozen column's shadow) on the wrapper `#timelineTableScroll`, from the
scroll event and a `ResizeObserver` on the scroller and the table. The fade is an overlay, not a mask, which would clip the focus ring.

**`placeCards()`** puts every card in its place by real DOM moves, so reading and tab order follow the page. A **run** is a
maximal sequence of consecutive shelf cards. Each run becomes one `.tool-shelf` element (a grid, `role="group"`,
`aria-label="Tools"`) holding the run's closed members as tiles in run order, followed by the run's open members, each full width.
It moves only what is out of place (a longest increasing subsequence of the current order stays put), so an unchanged layout
moves nothing and a moved `.table-wrap` loses its inner scroll only when it really moved. It sets `aria-live="off"` on `.content`
before the first move and gives `polite` back in the next animation frame (`quietContent()`), because a re-inserted card counts as
an addition and a screen reader could read a whole card. `setCardHidden(id, false)` and a `resetCardLayout()` that shows or resizes
a card call the same helper before they show it (PR 3 Fable review). It gives back the focus a move took away (`preventScroll`). It returns at once while the
main chart is expanded, while the browser's fullscreen element is inside a card, or while the Sankey overlay is up (moving the
fullscreen element exits fullscreen); the chart's collapse (after `tryExitLandscapeFullscreen()` settles) and the overlay's close
each call it once to catch up.

After `placeCards()` the card's own `toggle` (a nested `<details>`'s is ignored) calls `keepInView()`: an opened card whose top is
above the sticky bars or below the window is scrolled to (`block:'start'`; the scroll margin clears the bars), and a closed card,
now a tile again, that is out of the window is scrolled to `block:'nearest'`, so a tile that opens below a long open card (or
closes above one) never vanishes off-screen. The D4 order is kept; nothing moves when the card is in view or the chart is expanded.

It runs once from `wireCardLayout()` (called from both `main.js`, after `wireMarketScenarioCard()`), on every shelf card's `toggle`,
from `revealCard()` and (PR 3b) from every card preference setter (`commitCardPrefs()`). The `toggle` listener is a **capture** listener: at the target, capture listeners run before the others,
so the card is moved before the card's own `toggle` handler renders it, whichever module added its handler first, and a canvas
sized from its box (Market scenario's) is drawn at its final width. An opened card is full width inside the shelf already
(`.tool-shelf>details[open]{grid-column:1/-1}`), so the frame before the `toggle` event never shows a tile with a body in it; that
rule is load-bearing.

**The tiles.** A closed shelf card is a small tile (`.tool-shelf>details.result-card:not([open])`); a `<span class="shelf-line">`
appended to its summary holds a short state line (up to two lines). `refreshShelfLines()` writes it (only when the text changed): the claiming
card's `#claimingStatusLine` text while `#claimingStatus` is shown and the plan optimizer's `#planOptimizerStatusText` while an
applied plan shows; every other tile, and these two otherwise, show the summary's `data-shelf-line`. The line is one reader,
`cardLine(e)` (exported; a div card's line is its own `data-shelf-line`), and `cardWhen(e)` reads `data-card-when` (the Layout
list's when-line and Explore's dimmed tiles). It is called from the full
render and `renderDeferred()` of both planners, never from the light render, and ends every call with `card-lines-change` on
`document` (Explore rewrites its tiles' lines from it, as from the same event at the end of `renderScenarioComparison()`). Markup attributes: `data-shelf-line` on a shelf
card's summary and on the three div cards Explore shows (the overlay, the scenario comparison, the timeline table), `data-card-when` (why a conditional card is absent) on the summary or the element of a conditional card.

**No shelf on the phone (PR B, D11).** At 820 px and under no tool shelf is displayed (`.content>.tool-shelf{display:none}`,
in an appended phone block; it beats `.tool-shelf{display:grid}` and the 520 px rule by specificity): Explore (`#exploreBtn`,
`explore.js`) lists the shelf cards as tiles, and a tile (on its own card screen, "The card screen" below), a link or
`__test_revealCard(id)` opens one, which leaves the shelf and shows full width as above. Closing it puts it back on the hidden shelf, so it leaves the page. The shelf card's capture `toggle`
listener then moves the focus (`closedOffPage`): when `isPhone()`, `phoneScreen === 'dashboard'`, the card is closed and has no
client rects, and the focus was inside it (`document.activeElement`, read before `placeCards()`), it focuses the first
displayed of `#exploreBtn` (where the card is found again), `#planVerdict .banner-toggle` (the review pill or the keyboard
hides the bar) and `#planVerdict` itself (given `tabindex="-1"` when it has none), with `preventScroll`, so the focus never
falls to `<body>`; `keepInView` is skipped for a card with no client rects. No other close moves the focus (one closed by script with the focus elsewhere
keeps it). A pinned card is never on a shelf and is unchanged; above 820 px the shelf shows and the card has rects, so nothing
changes. `test_phone_first_screen.js` checks 11.x cover it.

**`revealCard(id, { flash })`** is the one way a link shows a card: it shows the dashboard on a phone (`setMobileView`), opens a
closed `<details>`, calls `placeCards()` (synchronously) and scrolls to the card with `block:'start'`, then flashes it for
2600 ms. It returns the element, or `null` for a card that is not in the page or has `hidden` set (an absent conditional card);
that check comes first, so such a link changes nothing, the phone's screen included.
`.result-card` and `.tool-shelf` have the main chart's `scroll-margin-top`, so the card lands below the top bar and the status
bar. Its three callers are the goal answers' `card:` links (`guidance-answers.js`), the disclaimer link (`disclaimer-link.js`,
`flash: false`, then the limitations callout flashes) and the history line's link in the verdict (`plan-verdict.js`, after
`setChartView('hist')`). A new link to a card calls it, never its own `open = true` and scroll.

Nothing here touches `state`, the undo history, the autosave or an export. Test hooks: `__test_cardLayout()` (`ids`, `placed`
in DOM order, `shelves` as the ids in each shelf) and `__test_revealCard(id)`. `test_result_cards.js` covers it.

### The card preferences, the Layout list, pins and sizes (input rail PR 3b)

Input rail PR 3b adds what a person can change about the cards. The preferences are a layout choice, not the plan: they live
under the `cards` member of the `<storageKey>.layout` value (`layout-prefs.js`, `saveLayoutPrefs({ cards })` merges), never in
`state`, the undo history, the autosave or a scenario export. No card change calls `applyEdit`. A hide, a pin or a size
is saved on a blank page and in the example too.

**The value.** `{ order, pinned, hidden, size }`: `order` is every card in order (the slot of a pinned card kept), `pinned` the
pinned ids in pin order, `hidden` an array of ids (a `Set` in memory: `JSON.stringify` of a `Set` is `{}`), `size` only what differs
from the defaults (`{ id: { w: 'half', h: 'tall' } }`; Full and Standard are not stored). A layout with nothing changed is saved as
`cards: null`, which keeps the value small. `cardPrefs` is the module-level `let` in `card-layout.js`.

**Validation** (`loadCardPrefs()`, from `wireCardLayout()`, before the first `placeCards()`). It builds new arrays and objects and
never writes into `layoutPrefs().cards` (the stored object behind a shallow copy). A `cards` value that is missing, not an object
or an array gives the defaults. `order` keeps the strings that are ids of `cardEntries()` (first occurrence), and every entry
missing from it is inserted right after the nearest entry before it in registry order that is present (an inserted one counts), or
first. `pinned` keeps valid ids with no repeats. `hidden` keeps valid ids whose entry has `hide: true` (the main chart and
Methodology cannot hide). `size` keeps, per valid id, a `w` in the entry's `widths` and an `h` in its `heights` that is not the
default. A US-only id in a Canada value is not an entry there and is dropped. What is bad takes its default, the rest is kept, and no
error is thrown or logged (`test_card_layout.js` check 12).

**The setters** (`setCardHidden`, `setCardPinned`, `moveCard`, `setCardSize`, `resetCardLayout`) update `cardPrefs`, save, apply
(`applyCardPrefs()`: the class and attributes), call `placeCards()` and dispatch `card-layout-change` on `document`. Showing a hidden
card, a size change and a Reset that un-hid or un-sized something then call `render()` once. A setter that changes nothing saves
nothing and fires no event (`resetCardLayout()` on an already default layout included: no save, no event, no render).

- **Hide** is the class `card-user-hidden` (`display:none!important`, so it also beats `#mainChartCard`'s rules), never the `hidden`
  attribute, which the renderers own. Hiding an open `<details>` closes it first, so every existing `open` check (the renderers, the
  claiming search, the stale marks) stops drawing it with no new check. The timeline table is cheap and is still drawn while hidden.
  The scenario comparison and overlay run one projection per compared scenario, so `renderScenarioComparison()` and
  `renderOverlayChart()` skip that work while their card is user-hidden. Their `hidden` writes still run: the attribute has to stay
  current, because the Layout list's absent rows and `revealCard` read it. A link to a hidden card (`revealCard`) un-hides it for good.
- **Order** (D12): the page shows the pinned cards first, then the rest of `order`. `moveCard(id, dir)` moves a card within its group
  (among the pinned, or among the rest) past the next **displayed** card of the group (D12; `isCardDisplayed()`: in the page, its
  `hidden` attribute not set, not user-hidden). A card that is not displayed, an absent conditional card or a hidden one, is passed
  over and keeps its place relative to the others. `canMoveCard()` is the same test without the move, and the Layout list disables
  Up and Down by it. Unpinning returns a card to its kept slot.

**The rail key.** The Layout item is a twelfth panel key (`button[data-cat="layout"]` after Scenarios). On the phone it is not
a grid tile (hidden there by CSS) and Explore has no Layout tile: Layout is desktop-only (the addendum to PR B, E5; "The phone's
screens"). Its phone-only code in `layout-list.js` (the phone intro, the hidden size selects) stays, reachable only by
`__test_openSection('layout')` (`test_card_layout.js`).
`category-rail.js` has `SECTION_KEYS` (the eleven input sections) and `isPanelKey(key)`, a function (`key === 'layout' ||
SECTION_KEYS.includes(key)`). It is a function and not a second list, `[...SECTION_KEYS, 'layout']`, because `category-rail.js` is outside the render cycle but the load-time guard
(`tests/ui_cycles.js`) refuses any unmarked computed initializer in a `ui/` module (and a second list could drift).
`setOpenSection` and the start-up validate against `isPanelKey` (`last` too). **`lastSection` may be Layout** (D19 as changed by the
owner, 2026-12-20, in the Fable review): it is the last panel key opened, so Ctrl+B and a reload with the panel closed reopen Layout
when Layout was the last thing open; a reload with Layout open reopens Layout (`section` is saved as is). A jump to a field (the
field search, `revealField()`) still opens the field's own section, which it names. Nothing else reads `lastSection` (the phone's
screens read `openSection`). `applySections()` also writes `#inputPanel.dataset.open` (the open key, or
empty), and the stylesheet does the rest: `#layoutList` is `display:none` except under `[data-open="layout"]`, where the groups,
the search box and "2026 starting dollars" (the clock's year) are not displayed (also under the test global). With Layout open the panel's
`aria-label` keeps its name ("Projection assumptions") and the × its label ("Close the inputs panel"); the visible heading reads
"Layout". The tooltip adds one line from
`cardLayoutSummary()` ("2 hidden, 1 pinned", "Custom layout" for a moved or sized layout, or "Default layout").

**The Layout list** (`src/shared/ui/layout/layout-list.js`, `wireLayoutList()`; markup `#layoutList`, a sibling of
`#categoryFields` in `.panel-body`, not a group, so a search never displays it). One `.layout-row` per entry of `cardEntries()` (not
`.field`, so the field search never matches a row): a checkbox with the title, a pin button, Up and Down, and Width and Height
selects where the entry has more than one option. A card that cannot hide has its checkbox disabled with its reason
("Always shown", Methodology's "Always shown: it holds the limitations"). An absent conditional card (its `hidden` attribute is set)
has the row class `is-absent` (greyed) and its `data-card-when` text; its controls keep working. The foot has `#layoutResetBtn` and a
visually hidden `aria-live="polite"` line saying what the last action did. A move says where the card went ("More results moved
down, 3 of 11"), so a second move the same way is a new text; the same text twice in a row (a second Reset) is cleared and set
again in the next frame, so it is announced again.

- **The list's order** is the stored order (the pinned cards, then the rest of `order`; `listOrder()`), not always the page's:
  an open tool sits after the closed tiles of its shelf on the page and keeps its stored place in the list.
- **The rows' notes**, each a `<small>` in the row's text, and the descriptions: the checkbox's `aria-describedby` names the
  shown ones among its reason (a card that cannot hide), its absent line (`layoutWhen-<id>`, while the card's `hidden` attribute
  is set) and its hint; the width select's names its Half note while shown. `syncNotes(r)` sets them.
- **The column buttons** (`#layoutColumns`) and their note (`#layoutColumnsNote`: why fewer columns show than were chosen).
- **The width note** (`layoutHalf-<id>`): a narrow card's row while `.content` is not `cards-wide` says it is shown at full width for now.
  A MutationObserver on `.content`'s `class` updates the notes when the class flips, open or not. A placed tool's row has a "Back to
  the tools" button (`.layout-shelf`).
- **The applied-plan hint** (US, owner 2026-12-20): while the plan optimizer is hidden by the person and a plan is applied
  (`#planOptimizerStatus` shown: `renderPlanOptimizerStatus()` writes its `hidden` on every render), its row says "A plan is
  applied — show this card to clear it" (`layoutHint-planOptimizerCard`; the card holds the only Clear button). `HIDDEN_HINTS` in
  `layout-list.js` maps the card to the status box; the box's `hidden` attribute is observed like the cards' (only while Layout is
  open).
- **A mouse click on Up or Down** (`detail > 0`) keeps the pressed button under the pointer: after the move the list's scroll
  container (the docked `.panel`; the window at 820 px and under) scrolls by the button's change in top, where the scroll range
  allows, so repeated clicks at one point keep moving the same card (owner, 2026-12-20; no drag in PR 3). Enter and Space scroll
  nothing.

- **The rows are built once and updated in place**, never rebuilt. The scroll compensation (`input-gestures.js`) reads the changed
  checkbox's or select's rect in the capture phase and again two frames later: a rebuilt row would leave it a detached element with an
  all-zero rect, and the panel would scroll by minus its old top. `syncRows()` sets each row's checked, pressed, disabled and
  selected values and moves the existing row elements into the list's order, moving only a row whose previous sibling is wrong. The arrows
  and the pin are buttons, which the compensation ignores.
- It runs on `card-layout-change`, when the Layout section opens (`input-section-change` with `to: 'layout'`) and after every action
  in the list. A MutationObserver on each card's `hidden` attribute also runs it, but **only while Layout is open**: every render
  writes `hidden` (the light one too, and a write of the same value still makes a record), so the observer returns early when
  `#inputPanel`'s `data-open` is not `layout`, and opening the list syncs anyway.
- **Focus** stays on the pressed button (the row moved with it; `syncRows()` gives it back with `preventScroll`). An arrow that became
  disabled hands the focus to the other arrow of its row, or to its pin when both are disabled.
- The list is built with `textContent` and `createElement`, never `innerHTML` with a title in it.
- Reset layout clears the `cards` member only; the open section is kept. It is not an edit (no undo entry, no toast). **Ctrl+Z
  undoes the last plan edit, never a layout change**, even while the Layout list has focus (the README says so).
- At 820 px and under the size selects, the width notes, the column buttons and the intro's "and size" are not displayed: no size step applies on a phone, and the intro promises none.

**Header pins.** `wireCardLayout()` adds a `button.card-pin` (`aria-pressed`, constant `aria-label` "Pin <card title> to the top", the `title` tooltip says "Unpin <title>" while pinned, an inline
icon) to every registered card, kept in step with `cardPrefs.pinned` by `applyCardPrefs()`. In a div card it is last in the
`.result-head`'s right-hand box (the main chart's, with its toolbar buttons); in a `<details>` card it is the first child after the
`<summary>`, absolutely placed at the top right (`details.result-card[open]>summary` has `padding-right`). A closed `<details>` does
not render it, so a tile and a closed bar carry no control, and `#mainChartCard.chart-expanded .card-pin` is not displayed. The Cash
flow diagram's expand button moved left (`right:58px`, summary padding 92 px) to leave the corner. At 520 px and under the pin is
38 x 38 px, as the chart's own phone buttons are, and the title padding grows to clear it (the main chart's pin sits inline with its 38 px buttons, so its head needs no padding). `details.result-card.stale>:not(summary)`
excludes the pin, so it is not dimmed while a card waits for the deferred pass. A click pins or unpins, keeps the focus on the
button (`placeCards()` gives it back after the move) and scrolls the card into view with `block:'nearest'` (the scroll margin keeps
it below the sticky bars); a pin from the Layout list does not scroll the page.

**Stacking.** `.result-card` is `position:relative` (for the pin) with `z-index:auto`, so it creates no stacking context. The
status bar (14), the rail (13) and the top bar (20) still paint above it, and the chart's tooltip (z-index 6) still paints above the
next card, which is now positioned too (a positioned `z-index:auto` card paints at layer 0, under the tooltip's 6).

### Columns, dragging and resizing (input rail PR 4, US V308 / Canada V163)

Owner, 2026-12-25: a dashboard of one, two or three columns, like Boldin's, that the person arranges. Width snaps to columns, only
charts have a free height, the handles show on hover, and it works with the inputs panel open on a 1,440 px screen.

**The value** (`cardPrefs`, the `cards` member). `size[id]` is `{ w, c, h }`: `w` `'half'` (one column; the name saved before) or
`'wide'` (two), `c` the first column (0 to 2; missing: it follows from the order), `h` a step name or a number of pixels (260 to 800,
`CHART_H`). `cols` is the most columns asked for (1 or 3; missing: two), `placed` the tools taken off the shelf, `open` the tools off
the shelf (placed or pinned) that were left open, reopened at start-up above 820 px. The three new members are saved only when set,
so a layout without them is byte for byte what it was, and an old Half card still works.

**Bands** (`src/shared/ui/layout/card-bands.js`, pure; `tests/unit/shared/card-bands.test.js`). `buildBands(items, cols)` turns the ordered
cards into full-width cards and bands; a band has tracks (`c`, span `s`), each a stack. `placeCards()` makes a `.card-band` grid holding one
`.card-col` per track, so stacks grow independently and nothing is measured. **With every card full, or one column, there is no wrapper**:
the cards are direct children of `.content`, as before. A card that is not displayed (`hidden`, user-hidden) never splits a band; the
`hidden` observer in `wireCardLayout()` places the cards again when one comes or goes, and renders when one that came is in a column (it was drawn before it had that width). A result card's parent is therefore
`.content`, `.card-col` or `.tool-shelf`: never select `.content > .result-card`.

**How many columns.** `fitCols` from `.content`'s width: 2 from 880 px, 3 from 1,350 px (`TWO_MIN`, `THREE_MIN`); `columnsNow()` is the lesser of it and
`cols ?? 2`, and 1 on the phone. A narrower window changes what is shown, never what is saved. `.content.cards-wide` means two or more now;
`.cards-tight` that a column is under 560 px (the main chart's head stacks); `.cards-three` raises `.content`'s 1,400 px limit to 2,100.
The classes come from a `ResizeObserver`, not a container query: that implies layout containment, which would make `.content` the containing
block of the expanded chart and the Sankey overlay, both `position:fixed`. A change of the count places the cards in the next frame and
renders once if a narrow card is displayed. `syncCardsWideNow()` does the first measurement from `main.js`, after `wireInputRail()`.

**The setters.** `setColumns(n)` (the Layout list's buttons: 1 keeps the arrangement for later; 2 and 3 bring back the one left at that count, kept until
the page is closed, else keep one that reaches the last column, else lay out `READY_MADE`), `dropCard`, `setCardSpan` (an edge: the whole stack goes along and the neighbouring stack gives way,
`resizeTrack()`; one it covers whole joins the stack that is left), `moveCardSideways` (a card alone in its column changes places with the stack beside it), `returnToShelf`. Each first calls `holdColumns()`,
which writes the current column of every narrow card that has none, so only the moved card moves; `wantColumns()` also gives up "1 column"
where the move needs more. `dropCard` writes no width for a card that keeps the columns it is shown at, so a move in a narrow window is a
change of order only. `moveCard` passes over cards of the band's other stacks. A tool dropped on the page is
`placed` (`offShelf()`): it keeps its place open or closed; the phone ignores `placed` and keeps the tool in Explore.

**The mouse** (`src/shared/ui/layout/card-drag.js`, `wireCardDrag()`, right after `wireCardLayout()`): a `.card-grip` in each head and `.card-edge`
handles, above 820 px only. The handles lie inside the card: over its side they left stale pixels when a card opened (Chromium). A drag moves nothing: a fixed mark shows the place, the drop calls one setter, Esc or a lost pointer
changes nothing. `findDrop()` holds the rules (left or right third of a full card: side by side; a stacked card: above or below in its
stack; the empty part of a band: one column there; the shelf: back to it). While More results is joined to the figures, the CSS `order` shows the
moves, goals and notes below it, so a mark at it is drawn under those (`notesBelow()`), where the card lands. An open tool let go where it stands stays on the shelf. The chart's height is read from its top on the screen, and
`html.card-dragging` switches scroll anchoring off: with it, a growing chart scrolls the page, which grew the chart again. The
handles are mouse-only (`aria-hidden`, not displayed without hover, a touch ignored); the grip's arrow keys and the Layout list are the keyboard's way.

**Charts.** A canvas is drawn at least 600 px wide, squeezed to fit, except in a column, where it is drawn at its own width
(`canvasWidth()`, `src/shared/ui/charts/canvas-width.js`). The Cash flow diagram keeps its 660 px minimum and scrolls sideways in a narrow column.
Heights are 300 / 390 / 560 px or `--card-h` on `.chart-wrap`, above 820 px and never while expanded. The printed report copies the on-screen
canvas, so a narrow or low chart prints at that size.

**Test note.** A Playwright init script that touches `localStorage` on a `file://` page can lose it at a later reload (seen on a blank page), so
`test_card_columns.js` seeds that way only where it does not reload.

**The D10 skips and the D20 rule.** The two skips are in "Hide" above. `placeCards()` still never runs while the chart is expanded, a
card holds the fullscreen element, or the Sankey overlay is up (3a); the next placement catches up.

**Hooks.** `__test_cardLayout()` also returns `prefs` (a copy of `cardPrefs`, `hidden` a sorted array), `wide` (`.content.cards-wide`)
and `overlayDraws` (how many times the scenario overlay was drawn: a hidden overlay's count must not move);
`__test_cardLayoutSet(name, ...args)` calls one of the setters (`setCardHidden`, `setCardPinned`, `moveCard`, `setCardSize`, `resetCardLayout`, `setColumns`, `setCardSpan`,
`dropCard`, `returnToShelf`); `__test_cardLayout()` also has `columns` and `bands`
(the list's tests use it for set-up too). `test_card_layout.js` covers all of it.

`aria-live`: a card that moves inside `.content`'s live region is silenced for the move (`aria-live="off"`, 3a), but a screen
reader pass over the Layout list is not planned.

## More in docs/reference.md

See `docs/reference.md` for the full write-ups of the Plan Status Bar, the
sidebar field search, money-field in-place formatting, the "Estimated" field
badges/guided review, the unusual-assumption warnings, and several
`position:sticky` / mobile-viewport bugs (a recurring trap: `overflow-x:hidden`
on an ancestor silently breaks `position:sticky` everywhere on the page — use
`overflow-x:clip` instead, and verify sticky behavior with a real scroll
gesture, not `window.scrollTo()` + an overflow-width check).

**The input rail and the docked panel** (input rail PR 2, US V257 / Canada V122; design:
`docs/superpowers/specs/2026-12-19-input-rail-design.md`). `.app-body` (`#appBody`, inside `.app` after the top bar) is a flex
row of the rail and `<main>`; it has **no `overflow` of any kind**, because it is an ancestor of every sticky element below
the top bar (the rail, the status bar, the panel). The rail (`<nav id="categoryRail" class="input-rail">`, the partial
`inputRail.html`: eleven section `button[data-cat]` and, last, the Layout item (input rail PR 3b, below), each its name (above 820 px the words alone; on the phone's grid with an icon from the partial's SVG sprite) and
`aria-label`, `aria-expanded` and `aria-controls="inputPanel"`; Scenarios sits at the bottom after `.rail-gap`) is one
element at every width: above 820 px a 64 px column, sticky under the top bar and `--rail-h` tall; at 820 px and under the
same `<nav>` laid out as the phone's four-column grid. The panel's header is the partial `panelHeader.html` (the open
section's name in `#panelSectionTitle`, the close button `#panelCloseBtn`, and on the phone a back arrow and a Results
button), with the search bar (`fieldSearch.html`) under it.

*The state model* (`src/shared/ui/inputs/category-rail.js`). Three module-level values, assigned only there:

- `openSection`: a section key, or `null` when the panel is closed. One value for both widths.
- `lastSection`: the last non-null `openSection`, Layout included (Ctrl+B and a reload with the panel closed reopen it).
- `showAll`: the section filter is suspended, so every group is displayed: while a search query is typed
  (`setShowAll()`, called by `field-search.js`), or always under the test-only global (below). Never saved.

`applySections()` is the one function that paints them: it sets `style.display` on each `#categoryFields > details.group`
(shown when `showAll` or its `data-cat` is `openSection`; never the `hidden` attribute, which the renderers own), marks the
open rail button (`.active`; `aria-expanded="true"` only while the panel is docked, above 820 px: the phone's grid shows
nothing expanded, and the resize listener re-applies it across 820 px), hides the button of an empty section (below),
writes the section's name into the panel's header and toggles
`#workspace.panel-closed` (the panel's column goes to 0 and `.panel` is `display:none`). `setOpenSection(key, { save, focus,
openLone })` is the one writer: it validates the key (`SECTION_KEYS`; an empty section becomes Profile), scrolls the docked
panel to its top on a change, opens a lone closed group when `openLone` is passed (`openLoneGroup()`: a section of exactly
one group, so the panel is never one collapsed heading; a group's open state is page-only, never saved): a rail click, a
tile tap, **the start-up** (a saved Strategy, Markets or Survivor section, whose group has no `open` in the markup) and
the Ctrl+B reopen pass it, and `revealField` opens the field's groups itself. It then saves, dispatches the document event
`input-section-change` (`detail: { from, to }`) and calls `syncPanelMaxHeight()`. It never touches `state`, the undo history
or `render()`, so opening a section writes no autosave. `sectionOf(el)` gives the section of the
top-level group an element is in, `sectionLabel(key)` its name (the rail button's `aria-label`).

*A section with nothing to show.* A section is empty while every one of its top-level groups carries the `hidden`
attribute (`sectionEmpty(key)`; today only Survivor, whose one group `syncContributionControls()` hides for a single
person, but the rule reads the groups, not the key). `applySections()` hides its rail button, which is also the phone's
tile (`.input-rail button[data-cat][hidden]{display:none}`: the button's own `display:flex` would otherwise win), and
`setOpenSection` opens Profile in its place (a saved `section` or `last`, `__test_openSection`, Ctrl+B). The renderers set
`hidden` after `wireInputRail()` ran and on every later household change, so `wireInputRail()` puts one
`MutationObserver` on each top-level group's `hidden` attribute; its callback (`onGroupHidden()`, after the task that
changed the attribute) repaints the buttons and, when the open section was left empty, opens Profile, saves that, and
dispatches `input-section-empty` (`detail: { from }`), on which `mobile-view.js` takes the phone's section screen back to
the grid. The button comes back when a group is shown again; the open section stays where it is.

`wireInputRail()` (start-up): above 820 px a click on the open item closes the panel and any other
item opens its section (a click from Enter or Space, `detail === 0`, also moves the focus: to the panel's heading on open,
to the rail button on close); `#panelCloseBtn` closes; **Ctrl+B / Cmd+B** toggles the panel (reopening `lastSection`; ignored
at 820 px and under and while a modal dialog shows; `preventDefault`, for Firefox's bookmarks sidebar). At 820 px and under
the tile tap is `mobile-view.js`'s own listener on the same element. There is no "All" item: the state it stood for is
`showAll`.

*What is saved* (`src/shared/ui/layout/layout-prefs.js`). One JSON value per planner under `<storageKey>.layout`:
`{ v: 1, section, last, cards }` (`section` is `openSection` (an input section or `'layout'`), `last` is `lastSection` (an input section or
`'layout'`), `cards` the result cards' preferences (see "The card preferences" above); `saveLayoutPrefs(patch)` merges, so a member
a later PR adds is kept). It is a layout choice, not the plan: outside `state`, the undo history, the autosave gate and a
scenario export, and written in example mode too. `loadLayoutPrefs()` runs once at start-up (`main.js`, before the wiring);
a missing or unparseable value gives Profile open. With **no** `.layout` value, the old shared key
`fireCouplePlanner.sidebarCollapsed.v1` is read: `'1'` starts with the panel closed. That key has no country in its name, so
both planners read it and neither writes or deletes it. A saved key that is no longer a section falls back to Profile.

*Sizes and sticky offsets* (`syncPanelMaxHeight()`, `src/shared/ui/layout/layout-metrics.js`, on load, resize, every scroll
frame and after the status bar repaints). `--rail-h` is the window's height less the larger of the rail's live top and the
top bar's height: at scroll 0 the disclaimer strip is above the top bar, so the rail is shorter and Scenarios is on screen
before any scroll. The docked panel (`.panel`) is sticky at `--topbar-h + 22px` and `--panel-max-h` tall (the window below
its live top, clamped to its sticky offset, less a 22 px gap); the panel's part is skipped while the panel is closed, the
rail's is not. Inside the panel the title sticks at 0 and the search bar at `--panel-title-h` (`--field-search-h` is gone
with the pills). Under `max-height:599px` the rail's items keep their names and are 26 px high, so all twelve fit a 560 px
window. The panel's open and close animate `#workspace`'s `grid-template-columns` (0.22 s); the `transitionend` listener
(`layout-listeners.js`) redraws the charts at the new width, and under `prefers-reduced-motion` (no transition, so no
`transitionend`) the `input-section-change` listener does the same redraw when the panel went between closed and open.
A switch between two sections changes no width and redraws nothing.

*The tooltip* (`src/shared/ui/inputs/rail-tooltip.js`, `#railTooltip`, `role="tooltip"`): the section's name and one line
per group, "title: state" from the group summary's `.group-state`, built when it shows. Shown for a mouse or pen pointer
and on keyboard focus (`:focus-visible`), named by the item's `aria-describedby` while it shows; hidden on leave, blur, a
rail click, a window scroll and Esc (which does nothing else). Not on touch and not at 820 px and under. Never the native
`title`.

*Showing a field* (`revealField(target)`, `src/shared/ui/inputs/reveal-field.js`): **the one way to jump to a sidebar
field**; never write a second copy. `target` is an element id or an element. In order: a search query that hides the field
is cleared (an `input` event on `#fieldSearch`); the field's section becomes `openSection` (saved); **every** ancestor
`details.group` is opened (a field under Spending changes needs two); `setMobileView('inputs')` (the phone's section
screen); the field flashes (`flash-highlight`, 2.6 s), lands at `fieldLandingTop()` (30% of the way down the panel below
the search bar; on the phone 30% of the viewport, or 10 px below the status bar, the section's header and the search bar when that is lower) and takes the focus (`preventScroll`), a button too (Own, the loans' Add). The landing waits one frame, or,
when the jump opened a closed docked panel, for the column's `transitionend` (300 ms at most); it is an absolute
`scrollTo`, not `scrollBy` (a relative scroll during another smooth scroll adds to that scroll's destination), and it is
skipped when the field is no longer displayed a frame later (a card link left its screen). Callers: the review walk
(`jumpToEstimateField()` in `estimate-review.js`), a search result (`field-search.js`), the goal answers' field links
(`guidance-answers.js`), the unusual-assumption links (`unusual-warnings.js`; before PR 2 its own copy never changed the
filter, so a link to a field outside the chosen pill focused a hidden field), the US claiming card and Roth card links
(`claiming-card.js`, `roth-optimizer-controls.js`) and the hook `__test_revealField(id)`. The module is a member of the
render cycle (no computed initializer).

*Search* (`field-search.js`). The box is in the panel, so there is no search with the panel closed. A query sets
`showAll` (matches from every section show); clearing it puts back the open section. Picking a result keeps the query and
calls `revealField`. The first match is scrolled into view by moving `.panel` by hand above 820 px (`scrollBy`, instant:
`scrollIntoView` also scrolled the page while the panel was not yet stuck, and a smooth scroll still running swallowed
`revealField`'s landing); on the phone the page scrolls. A rail click while a query is typed clears the query first (a
capture-phase listener on `#categoryRail`, so the groups' pre-search open state is back before the rail's own listener
opens a lone group) and opens that section; a click on the open item only clears the query (`stopPropagation`), the panel
stays open. At 820 px and under the same listener clears the query on a tile tap (never `stopPropagation`: the tap always
shows its section), and the section screen's "‹ All sections" (`#panelBackBtn`) clears it too: the grid has no search box,
and a query left typed kept `showAll` on, so the next section's screen showed every section's matches under its own name.
The bottom bar's three buttons (`#sectionNav`: Previous, Results, Next) clear it the same way, from a capture-phase
listener on the bar, so the pre-search open state is back before a step opens the next section's lone group.

*A change you cannot see.* The undo toast names the section: see "Undo history" below.

*The test global.* `globalThis.__testShowAllSections === true` (set by `tests/helpers/show-all-sections.js` in every browser
context a script opens, before the page's script runs; production never sets it) keeps `showAll` true, so every group is
displayed while the panel is open and a fill or click on any sidebar field works without opening its section. Under it the
toast names no section, a first visit at 820 px and under starts on the inputs view (as before the rail) and a resize
across 820 px does not switch to the dashboard. Everything else (the rail, the close button, Ctrl+B, the saved key, "Edit
inputs" and the grid) works as in production. `tests/ui_scripts.js` preloads the helper into every root script but its
`SHOW_ALL_OFF` ones (`test_input_rail.js`, `test_phone_inputs.js`, `test_card_layout.js`, `test_phone_first_screen.js` and four `test_fresh_*.js`, which test the real filter and start); `tests/snapshot_ui.js`
and the `tests/*.js` Playwright checks that act on a sidebar field `require` it at the top (`snapshot_ui` so its text hash
keeps covering every section). A single-script run of another root script needs
`node -r ./tests/helpers/show-all-sections.js test_foo.js`. Without the global, a Playwright action on a field outside the
open section waits its full 30 s timeout: open the section first (`__test_openSection(key)`) or go through
`__test_revealField(id)`.

*Hooks* (`src/shared/ui/install-test-hooks.js`): `__test_revealField(id)`; `__test_openSection(key | null)` (opens a
section or closes the panel; on the phone also shows the section's screen, or the dashboard for `null`);
`__test_inputSection()` (`{ open, last, showAll, phone }`); `__test_phoneScreen('dashboard' | 'grid' | 'section' | 'explore' | 'card')` (`'card'` with no card shown is Explore).

**The phone's screens** (`src/shared/ui/layout/mobile-view.js`, 820 px and under). The page is one of five screens,
`phoneScreen`, written to `#appBody[data-phone-screen]`: the **dashboard** (the results, with a fixed bottom bar, `#dashBar`
(`class="dash-bar phone-bar"`), of two equal buttons: "Edit inputs", `#editInputsBtn`, blue, and "Explore", `#exploreBtn`, the
card colour with a blue border and text; PR B, D1), the **grid** (the rail as eleven tiles, one per section, under a header with "‹ Results" (`#gridBackBtn`, back to the
dashboard) and "Edit inputs"; it replaces `<main>`, so no status bar and no example card) and one **section** (the panel:
a back button (`#panelBackBtn`: "‹ All sections", back to the grid, or "‹ Explore", back to Explore, for a section screen
shown from Explore (a `revealField()` from Explore or the card screen; E1)), the section's name, the search bar, and a fixed bottom bar,
`#sectionNav`: the previous section, Results, the next section) and **Explore** (`#exploreScreen`, the partial
`exploreScreen.html`, a `<nav>` after the rail inside `.app-body`: "‹ Results" (`#exploreBackBtn`, back to the dashboard), the
title `#exploreTitle` and a two-column grid of tiles, `#exploreTiles`, filled by `src/shared/ui/layout/explore.js`
(`wireExplore()`, wired right after `wirePhoneInputs()`); it replaces `<main>` as the grid does; the partial's sprite holds
`i-explore` and the tiles' icons; `#dashBar` and `#exploreScreen` are `display:none` above 820 px) and one **card** (a card
tile's screen over Explore: one result card alone under a sticky "‹ Explore" head, `#cardScreenHead`; the addendum, E1, below). The three back buttons (`#gridBackBtn`, `#panelBackBtn`, `#exploreBackBtn`) are labelled and 40 px tall (the phone
clean-up, 2026-12-20; before it they were a bare 34 px "‹", and the header held a Results button); the card screen's `#cardBackBtn` is a fourth. `#workspace[data-mobile-view]` stays the switch the CSS reads (`dashboard` for the dashboard and the card screen, or
`inputs` for the grid, a section and Explore: PR B, D2), so code or a test that sets it by hand still shows the panel. `phoneScreen` is not
saved: every load starts on the dashboard, a first visit included.

- `showPhoneScreen(screen, { push, focus })` shows a screen **synchronously** (the callers that go to the dashboard scroll
  to a card in the same tick) and returns at once when it is already showing. Showing the dashboard or the card screen calls
  `render()` (the charts measure 0 while `.content` is hidden); every switch re-measures the sticky offsets and scrolls the window to the
  top, the dashboard included (phone first screen, owner: Results, the back gesture and the status bar tap land on the
  verdict; the status bar tap's `scrollIntoView` and `revealCard`'s scroll run after it). So a window narrowed across 820 px
  from a section (`layout-listeners.js` shows the dashboard) also lands at scroll 0. On the way back to the dashboard
  `plan-status-bar.js` corrects the bar's stale `.verdict-in-view` and rebuilds its observer (the first screen, above). `'section'` with no open section shows the grid. Once the screen changed (after
  `data-phone-screen` is written, above 820 px too) it dispatches `phone-screen-change` on `document`, `detail: { screen,
  from, card }` (`card`: the id of the card shown on the card screen being entered or left, else null; the ⋯ menu closes on
  it, `card-layout.js` closes a shelf card the card screen showed; the back gesture changes the screen with no click).
- **The phone-only helpers** (`src/shared/ui/layout/phone-only.js`): `PHONE_QUERY` (`'(max-width:820px)'`), `isPhone()` and
  `onPhoneChange(fn)` (one `change` listener on a query list made in the call, so nothing runs at load).
- **The one-row top bar and the ⋯ menu** (`src/shared/ui/layout/topbar-menu.js`, `wireTopbarMenu()`, wired right after
  `wireUndoButton()`; phone first screen A1). At 820 px and under `.topbar` is one row, 48 px or so: the mark, the title (its
  name in `.brand-name` ellipsizes, the version badge never does; the save status is not displayed), Undo and **⋯** (`#topbarMoreBtn`, 44×44, `aria-haspopup="menu"`, `aria-controls="topbarActions"`; `display:none`
  above 820 px). `.topbar-actions` (`#topbarActions`) itself is the menu, displayed while `.topbar` has `more-open`, a column
  in the visual order Get started, Light/Dark, the dollar view (its two rows always shown under a "Dollar view" heading, labels
  only; `#dollarModeBtn` not displayed), Print report, Export CSV, See an example, Start over (CSS `order`, so the tab order stays the DOM's).
  Get started is not displayed while the example shows (`.app:has(#workspace.example-mode) #wizardBtn`: the banner has the
  way in). The only node that moves is `#undoDd`: `place(phone)` puts it before ⋯ on the phone and back before `#resetBtn`
  above 820 px, and sets the roles on the phone only (`role="menu"` and `aria-label` on `.topbar-actions`, `menuitem` on the
  five buttons, `menuitemradio` on `#realBtn` / `#nominalBtn`, `group` on `#dollarModePanel`; back to `radio` /
  `radiogroup` above). It acts **only when the placement changes** (`placedPhone` starts `false`: the markup is the desktop
  placement), so a desktop load touches no node and no attribute; it runs at wiring and on `onPhoneChange`, and closes the
  menu either way. ⋯ toggles the menu (opening focuses the first displayed item; `aria-expanded` follows); inside it
  ArrowDown / ArrowUp move among the displayed items in visual order (wrapping), Home / End go to the ends, Escape closes and
  focuses ⋯, Tab / Shift+Tab close it with no `preventDefault()`. An item's click closes it (a delegated listener on
  `.topbar-actions`, so the item's own listener has run first) **only while it is open and `isPhone()`**, then focuses ⋯
  unless a modal shows: a scripted `.click()` on `#themeToggleBtn` or `#wizardBtn` with the menu closed moves no focus. It
  also closes on a document `pointerdown` outside the menu and ⋯ (iOS sends no `click` for a tap on a plain area) and on
  `phone-screen-change`; there is no `focusout` close (Safari focuses no button on a tap, so the menu would close before the
  item's click landed). The wizard keeps the element focused when `#wizardBtn` opened it; closing the wizard on the phone with
  that opener inside `.topbar-actions` (now hidden) focuses ⋯. Between 521 and 820 px the Undo panel hangs from `.topbar`
  (8 px from its right); at 520 px and under it stays fixed 12 px from both edges. On a short screen (667×375) the open menu
  is `max-height:calc(100dvh - 90px)` and scrolls, above the dashboard's bar (`#dashBar`) (`.topbar.more-open` z-index 40).
- `setMobileView('dashboard' | 'inputs')` is the internal switch the other modules call (`'inputs'`: the open section's
  screen, else the grid). `switchToDashboardTab()` leaves the grid or a section for the dashboard.
- **Explore** is a history entry one above the dashboard's, `{ fp: 'explore', depth: 1, over: 'dashboard' }` (deeper only over
  entries a crossing left), like the grid (PR B, D3): `#exploreBtn` shows it and
  focuses `#exploreTitle`; `#exploreBackBtn` and the back gesture return to the dashboard and focus `#exploreBtn` (D4: a
  return to the dashboard from Explore, from the card screen, or from a section screen opened from Explore, focuses `#exploreBtn`; every other return `#editInputsBtn`). `back(target)` serves both
  screens alike: from a screen shown over the target (`over`) it steps the history back one entry, else it rewrites the entry in place. Every
  listener in `explore.js` acts only while `isPhone()`: `showPhoneScreen` dispatches `phone-screen-change` above 820 px too
  (`__test_phoneScreen('explore')` at 1280). A window widened across 820 px on Explore gives the desktop back unchanged;
  narrowed again it lands on the dashboard (`layout-listeners.js`, `push: false`, so the history entry stays `explore`: known).
- **Explore's tiles** (`explore.js`, PR B, D5-D9, D12-D14, and the addendum's E5 and E6). `paintExplore()` rebuilds `#exploreTiles` on every arrival (a
  `phone-screen-change` to `explore` while `isPhone()`; never above 820 px, so the desktop DOM holds only the empty grid), in this
  order: **Goals**, **Fill these in next**, then every `cardEntries()` card in registry order but the main chart and More results,
  a card the person hid by the card preferences included (E6: its tap shows it on the card screen without changing the
  preference). There is no Layout tile (E5). Each tile is a `<button class="explore-tile"
  data-explore="<key>">` (the key: `goals`, `fill` or the card id) holding a sprite icon (D9; a card with no icon gets
  `i-layout`), `#exploreName-<key>` and `#exploreLine-<key>`; its accessible name is the name alone (`aria-labelledby`), the line
  its description (`aria-describedby`). The lines (D8): a card's `cardLine(e)`; Goals "Pick what you want answered" or "N chosen"
  (`chosenGoals(state)`); Fill these in next `#guidanceCount` without its brackets ("23 of 47 estimated"), the list's one line
  under `data-none`, or "Fields still on an estimate" before the guidance job wrote the count. A
  **dimmed** tile (D7: a card whose `hidden` attribute is set, read from the attribute, never from client rects, since `main` is not
  displayed on Explore) has `aria-disabled="true"` and `.explore-tile-off`, its card's `cardWhen(e)` as its line ("Not shown
  with your current inputs" with none) and stays focusable; in the example (`#workspace.example-mode`)
  Fill these in next is dimmed with "Once you enter your numbers" (Goals works there). A tap on a dimmed tile says why in a line under its
  row (`sayWhyOff`), with a button to the section that turns the card on. While Explore shows, `refreshExploreLines()`
  rewrites each tile's line and dimmed state **in place** (no rebuild: the focused tile and the pop-up's opener stay connected)
  on `card-lines-change` (the end of `refreshShelfLines()` and of `renderScenarioComparison()`), `guidance-change` and
  `goals-dialog-close` (`closeGoalsDialog()` dispatches it after the focus is back on the opener); the card preferences change
  no tile, so `card-layout-change` is not listened to. A tap (one delegated `click` on `#exploreTiles`, phone only): Goals
  calls `openGoalsDialog(tile)` (the pop-up over Explore; Escape returns to the tile; E4); Fill these in next calls
  `setGuidanceListOpen(true)` then `showCardScreen('guidanceCard', 'Fill these in next', 'fill')` (E3); a card tile opens a `<details>`
  card (`el.open = true`) and calls `placeCards()` at once, as `revealCard` does, so the card is a direct child of `.content`
  before `showCardScreen(id, title)` (E2: no `revealCard`, no scroll, no flash, no change of the card preferences; while the
  chart is expanded `placeCards()` does nothing, but Explore cannot be reached then). The addendum replaced PR B's D12 and D13
  (a tile went to the dashboard, scrolled to its card and flashed it), and E5 replaced D10 (a Layout tile opened the Layout
  section's screen).
- **The card screen** (the addendum, E1-E3; owner, 2026-12-21: a card opens as a scrollable pop-up, not by scrolling the
  dashboard). `phoneScreen` `'card'`, a history entry above Explore's (depth 2, `over: 'explore'`). The markup is `#cardScreenHead` (both shells, the
  first child of `<section class="content">`, before the banners: `placeCards` touches only what follows `.metrics-primary`;
  a sticky grid item of `.workspace` would not stick): `#cardBackBtn` ("‹ Explore", `aria-label="Back to Explore"`) and the
  title `#cardScreenTitle` (`tabindex="-1"`). It is `display:none` everywhere (a base rule) but the card screen. The card is
  **not moved**: `showCardScreen(id, name)` (`mobile-view.js`) sets `cardShown`, writes the title, adds the class
  `phone-card-shown` to the card and shows the screen; the CSS (the appended 820 px block) shows the dashboard view and hides
  every other child of `.content`, the status bar
  and Explore; `#dashBar` stays displayed (owner, 2026-12-21: Edit inputs and Explore are there with a card open; `.content`'s
  bottom padding clears it); the head is a sticky flex row (`top:
  var(--mobile-sticky-h)`, which is 0 there: the status bar is hidden) whose title ellipsizes. Arriving renders (a card hidden
  until now draws at its width), scrolls to the top and focuses `#cardScreenTitle`; entering and leaving call `quietContent()`
  (`.content` is `aria-live`). `cardScreenId()` reads `cardShown`; `closeCardScreen()` is `back('explore')` while the card
  screen shows. `'card'` with no card shown becomes `'explore'` (`__test_phoneScreen('card')`); a forward `popstate` onto this
  load's own `card` entry with no card shown (the entry left behind by a step back) calls `history.back()`, so the stale entry
  is skipped and the history stays on Explore's.
  **Leaving** (`from === 'card'`, above 820 px too): the class goes, `cardShown` becomes null, and the `phone-screen-change`
  detail names the card; `card-layout.js` then closes a `<details>` shelf card that is not pinned, or that the person hid (pinned or not; `el.open = false`), which
  puts it back on the hidden shelf (its `toggle` places it; by then `phoneScreen` is no longer `'card'`; the card is marked in
  a `WeakSet`, `closedByCardScreen`, so that `toggle` skips `keepInView` once and a window widened past 820 px keeps its scroll
  position); the timeline table
  and a pinned card are left as they are. Back on Explore the focus goes to the tile that opened it (`showCardScreen`'s third argument, the card's id or `fill`); back on the dashboard (a status
  bar tap, a toast, a `revealCard` link: `back('dashboard')`, `history.go(-2)`) to `#exploreBtn`. **History:** `#cardBackBtn`
  and the back gesture go to Explore (one step), a second back gesture to the dashboard. **A section opened from the card
  screen** (a guidance row, Review, the claiming card's "Go to the field →", the bracket search's reveal buttons:
  `revealField()` → `setMobileView('inputs')`) **replaces** the card's entry (`replaceState`, no push), so the stack is
  dashboard, Explore, section: `sectionFrom` is `'explore'`, "‹ Explore" goes back one step and Results two. **The bar on the
  card screen:** Explore is `back('explore')`, as "‹ Explore" is; **Edit inputs** shows the grid, which replaces the card's
  entry the same way and keeps its depth and `over` (`{ fp: 'grid', depth: 2, over: 'explore' }`): its "‹ Results" goes back two
  steps, the back gesture to Explore, and a section opened from it is depth 3 over the grid. **A pin on the phone:**
  `setCardPinned(id, false)` outside the card screen closes an open `<details>` shelf card (the phone shows no shelf, so an
  unpinned card left open stayed on the dashboard with no way off: owner, 2026-12-21); its `toggle` puts it on the hidden
  shelf and `closedOffPage` moves the focus to `#exploreBtn`, and the header pin's click skips its `scrollIntoView` for a
  card that closed. On the card screen an unpin leaves the card open; leaving the screen closes it. **The pinned order on the
  phone** (owner, 2026-12-21, after Layout left the phone): `addHeaderPin` puts **↑ ↓** (`.card-move-up`, `.card-move-down`,
  labelled "Move <title> up / down") just before every header pin. `syncMoveButtons()` (from `applyCardPrefs()`,
  `placeCards()`, `refreshShelfLines()` and a `MutationObserver` on every registered card's `hidden`, for a renderer's write
  outside a render such as the scenario comparison's checkboxes) gives a pinned card the class `card-movable` while two or more pinned cards are
  displayed, and sets each button's `aria-disabled` from `canMoveCard` (not `disabled`, so a button that reaches an end keeps
  the focus); the CSS displays the pair only on the phone's dashboard (`[data-phone-screen="dashboard"] .card-movable`), never
  on the card screen, in the expanded chart (as the pin) or above 820 px; a stale card does not dim them. A tap is `moveCard(id, ±1)` (saved like any card preference; the focus stays, the card
  scrolled into view); an aria-disabled one does nothing. On a `<details>` card, and on a div card's head at 520 px and
  under, they sit absolutely to the pin's left, 6 px apart, and the title's right padding grows to clear all three; elsewhere
  (the main chart's toolbar, a div card's head between 521 and 820 px) they are flex items before the pin. **The card closed
  by its own summary** on the card screen (`card-layout.js`'s `toggle` listener) calls `closeCardScreen()`. **The card going
  away** (Undo or Reset flip its `hidden`, or the example hides the guidance card): `explore.js`'s `card-lines-change` /
  `guidance-change` listener calls `closeCardScreen()`. **Fill these in next** on its screen shows the list (`data-open`); the
  head is not a toggle there (`guidance.js`'s click listener skips it while `phoneScreen === 'card'`; CSS hides its ▾; its
  `phone-screen-change` listener removes the head's `role`, `tabindex`, `aria-expanded` and `aria-controls` on entering with
  the guidance card and re-applies them on leaving, `phoneToggle` then `setToggleExpanded` from `data-open`), and leaving keeps
  `data-open`. **Hidden cards** (E6): `.app-body[data-phone-screen="card"] .phone-card-shown.card-user-hidden`
  is `display:block!important` (it beats `.card-user-hidden`), so a card the person hid is shown without a change of the
  preference, and the scenario comparison's two renderers draw a hidden card while it is `phone-card-shown` (set before the
  render). **The crossing:** a window widened past 820 px on the card screen shows the dashboard (`layout-listeners.js`,
  `push: false, focus: false`; the leaving clean-up runs, so the desktop is unchanged; the stale history entry is the known
  crossing hole). Above 820 px nothing of it is displayed or called (E7). The top disclaimer link stays visible: with
  Methodology shown, its tap leaves the card screen (the card closes) and `revealCard` reopens it on the dashboard (accepted).
- **Layout is not on the phone** (the addendum's E5, replacing PR B's D10: Layout from Explore). The grid's Layout tile (the rail's `button[data-cat="layout"]`) is
  `display:none` at 820 px and under by CSS (`.input-rail button[data-cat="layout"]`, appended after the 820 px block: the same
  specificity as `.input-rail button[data-cat]{display:flex}`, so it wins by its later place; its `hidden` attribute stays
  `category-rail.js`'s), so the grid shows eleven tiles in rows of 4, 4 and 3, and Explore has no Layout tile. Above 820 px the
  rail's Layout item is unchanged.
  `mobile-view.js` keeps `sectionFrom` (`'grid'` or `'explore'`), written by `showPhoneScreen` when a section screen is shown
  (`'explore'` when it came from Explore or the card screen: a `revealField()` while either shows; else `'grid'`). The back
  button's name (`#panelBackBtn .panel-back-name`, a span beside the `aria-hidden` arrow, the arrow's size rule narrowed to
  `span[aria-hidden]` and `.panel-title .panel-back-name` taking the button's size and colour over `.panel-title span`) reads
  "Explore" or "All sections" accordingly, and the button and the `input-section-empty` handler call `back(sectionFrom)`.
  Back on Explore from a section screen shown from Explore (a `revealField()` while Explore showed) the focus goes to
  `#exploreTitle`, as on every other arrival but the one from the card screen; back on the dashboard from a section screen opened from Explore (Results) it goes
  to `#exploreBtn`. Known, not handled: after the known stale-entry holes (a crossing of 820 px, `__test_phoneScreen`), a
  forward `popstate` onto a depth-2 section entry takes `sectionFrom` from the screen being left, so its back button may name
  the wrong screen.
- "Edit inputs" always opens the grid, never the last section (the dashboard's "Change assumptions →" button, which did the
  same, went in the phone clean-up). A tile tap opens its section's screen and never closes a section. "‹ All sections"
  goes to the grid and keeps `openSection` ("‹ Explore", for a section screen shown from Explore, goes to Explore).
- **The section bar** (`#sectionNav`, the partial `sectionNav.html`, inside `.panel` after the fields, so it is in the
  panel's tab order and is never displayed when the panel is not): `‹ <previous>` · **Results** · `<next> ›`. The order
  is the grid's tiles as shown (`sectionOrder()`: the rail's buttons in DOM order, less Layout, which is not a step on the
  phone (it is not on the phone; on its screen, reached only by the test hooks, both steps hide), and less the sections that
  `sectionEmpty()` finds empty: it reads the groups' own `hidden`, which is current, not the buttons' `hidden`, which
  `category-rail.js` updates later from its MutationObserver callback). The first section has no Previous, the last no
  Next (their grid slots stay empty). `paintSectionNav()` names the neighbours (and the `aria-label`s "Previous section:
  ..." / "Next section: ..."), writing only what changed; it runs on the phone's section screen only, from
  `syncPhoneBar()` (every render, so a household change repaints it), on `input-section-change` (a jump, the review walk)
  and on `input-section-shown-change` (`category-rail.js`'s `onGroupHidden()` dispatches it when a tile appears or goes
  without emptying the open section). Previous / Next (`stepSection(±1)`) open the neighbour with
  `setOpenSection(key, { openLone: true })`, scroll the window to the top and focus the section's name; they **add no
  history entry**, so one back still lands on the grid. Results goes to the dashboard (`back('dashboard')`, trimming the
  history). The bar is not displayed under `max-height:500px` (a phone on its side: the sticky stack leaves little room;
  "‹ All sections" and the grid's "‹ Results" still lead back; that query hides the bar only and keeps the bottom space
  below, because a browser that resizes the layout viewport for the keyboard drops under 500 px while a field is typed in) nor under the test-only show-all global (its root scripts
  load at 390 px on a section screen). The panel keeps a **constant** 84 px bottom margin on a section screen (and
  `scroll-padding-bottom` on `html`), not the live `--phone-bar-h`, so the last field scrolls clear of the bar and the
  page does not jump while the keyboard is up (when the bar is hidden).
- **The back gesture.** A forward step pushes a history entry `{ fp: screen, depth, over, load }` (`depth`: this module's entries
  under and including it, the dashboard 0, one more than the entry it is pushed over; `over`: the screen it was shown over; `load`: a token made once per page load, because `history.state` survives a
  reload and `phoneScreen` does not; no URL argument, so it works on `file://`). A step back by a button or by code shows
  the target first and then trims the history (`history.go(-depth)` to the dashboard; to the grid or Explore `history.go(-1)`
  when the entry's `over` is that screen, else `replaceState` keeping the depth, as for a section reached by a jump from the
  dashboard, perhaps over entries a crossing of 820 px left behind). **`history.go(0)` is never called** (it reloads the page). `popstate` shows the entry's
  screen (an entry of another load means the dashboard) and does nothing above 820 px or while a modal dialog shows.
  `history.scrollRestoration` is `manual` at 820 px and under, or a step back would put back a scroll position after the
  caller scrolled to a card; above 820 px, where this module pushes no entry, it is `auto` (a desktop reload keeps the
  page's scroll position, as before the rail). `syncScrollRestoration()` sets it at start-up and on every `resize`.
- **The bottom edge.** `syncPhoneBar()` hides the dashboard's bar `#dashBar` (the container, so Edit inputs and Explore always
  hide together; before PR B it was `#editInputsBtn` itself) and the section bar (both carry the class `phone-bar`; the CSS
  shows each on its own screen) while the review pill (`#reviewNav`) shows, while the on-screen keyboard is up
  (`--keyboard-inset` above 0, or `keyboardUp()` in `layout-metrics.js`: scrolling with the keyboard up pans the visual viewport to
  the layout viewport's bottom, where the inset is 0, so it compares the two heights alone) and above 820 px, and sets `--phone-bar-h` from whichever `.phone-bar` is displayed
  (`Math.ceil(innerHeight - top)`, or 0; for the dashboard the container's top), so a later second bar or button needs no change here: the undo toast, the
  unusual toast and the dashboard's bottom padding rise by it, so nothing sits under the bar. Every render calls it (`syncReviewNav()`), and so does every viewport
  resize and scroll: above 820 px it returns before any layout read, and the property is written only when its value
  changes (as `syncPanelMaxHeight()` does).
- **Touch sizes** (the phone clean-up's O1 and O2): under `pointer:coarse` the info buttons (`.info-tip`, 16 px) and the
  estimate ticks (`.estimate-dismiss`, 20 px) get a transparent `::after` hit area (32x26 and 36x28: 8 px to each side,
  10 and 8 px up), centred horizontally and reaching up from the button's bottom, never down (a centred square reached
  into the field under the label and took taps meant for it; the old `inset:-12px` stays for a mouse). The sizes are what
  fits: a group heading's 12 px bottom margin is the room above a tip in an intro line (a 38x30 area took taps at the
  bottom of "Spending changes"), and `.info-tip` is lifted (`z-index:1`) over a tick's area beside it (Canada's RRSP
  balance, US Medicare), so a tap on the visible tip never dismisses the estimate; a checkbox or radio inside a label is lifted above both
  (`z-index:2`): where a label wraps ("Partner A Rule of 55 ⓘ" on CI's wider Linux fonts) the tip starts the next line right
  under the checkbox; at 820 px and under the nested group headings
  (`details.group details > summary`: Spending changes, the claiming guide, ...) are at least 38 px tall.
- **The sticky stack** on a section screen: the status bar at 0 (the top bar scrolls away), the section header at
  `--mobile-sticky-h` (the bar's height) and the search bar at that plus `--panel-title-h`, all measured
  (`syncPlanStatusOffsets()`).
- **Crossing 820 px** (the `resize` listener in `layout-listeners.js`): `openSection` is one value for both widths. A window
  narrowed across 820 px lands on the dashboard; the open section is kept and is the panel's again when it widens.

The eleven sections (the rail's order; input rail PR 1 set the keys and names). The rail's order is independent of the
groups' DOM order. Each section's groups, in DOM order:

| Key | Rail item | US groups | Canada groups |
|---|---|---|---|
| `profile` | Profile | Children, Tax filing status, State income tax | Children, Province of residence |
| `timeline` | Timeline | Timeline | Timeline |
| `income` | Income | Income, Retirement contributions, Additional income | the same three |
| `spending` | Spending | Household spending, Additional expenses, One-time expenses, Other loans | the same four |
| `housing` | Housing | Housing | Housing |
| `assets` | Assets | Assets, Retirement accounts, Other assets | Assets |
| `markets` | Markets | Market assumptions | Market assumptions |
| `benefits` | Benefits | Benefits, Healthcare before Medicare, Medical costs and HSA | Benefits, Pre-retirement healthcare |
| `strategy` | Strategy | Withdrawal & tax strategy | Withdrawal & tax strategy |
| `survivor` | Survivor | Survivor planning | Survivor planning |
| `scenarios` | Scenarios | Scenarios | Scenarios |

The lone sections (one group, opened when closed by the click, the tile tap, the start-up or Ctrl+B) are Timeline, Housing, Scenarios, Markets, Strategy and
Survivor in both planners, and Assets in Canada; Profile and Benefits hold several groups, so Children and Canada's
Pre-retirement healthcare stay closed until opened. Two partials exist for the order: `childrenGroup.html` (included right
after `fieldSearch`, so Children is the first Profile group) and `survivorGroup.html` (the opening tag and summary of
`#survivorGroup`, included after the pre-retirement healthcare group, which follows the `ltcEnabled` include that closes
the Benefits group). Every top-level group's `<summary>` holds a `.group-title` span. `test_input_rail.js` (above 820 px)
and `test_phone_inputs.js` (390x844) pin the rail, each section's groups and everything above.

**The banners.** (The search bar and pills' collapse button and the sidebar's collapse button went with input rail PR 2: the
panel closes instead, see "The input rail" above.) `wireCollapsibleBanners()` (`src/shared/ui/layout/collapsible-banners.js`)
appends a `.banner-toggle` to `#planVerdict`, `#movesCard`, `#goalAnswers`, `#guidanceCard` and `#unusualAssumptionsBanner`;
`.banner-collapsed` shrinks each to its headline in CSS only, so the renderers paint as before. `#goalAnswers` is
repainted with `replaceChildren`, so `paintAnswers` keeps the toggle. A layout preference with its own localStorage key
(`fireCouplePlanner.collapsedBanners.v1`), like the open input section, outside `state` and the autosave.

## Unusual-assumption warnings

(Shared warnings: `UNUSUAL_RANGES` lives in `src/shared/core/inputs/estimates.js` and accepts an item with `check()` and `message()` instead of a
range; the US pushes its Social Security-before-retirement items onto it in `addSocialSecurityWarnings()` (`src/us/ui/results/unusual-warnings.js`,
called from `main.js` right after the shared `wireUnusualWarnings()`; 7O O5), so the shared module stays the same for both planners.)

## The setup (the wizard)

**The trust copy (feedback Tier A, 2026-11-15).** Two shared partials and one per-shell section hold it, so each statement has one home:
`beforeYouRely.html` (a class-only callout, right after `#limitationsCallout` in both shells; the setup's first step has one line instead,
`#wizardTrustNote`, and its loans question the card balance, since 2026-12-31) and `methodAssumptions.html` (the "Assumptions: what stays fixed" section of both methodology cards). The
guidance card's spending row adds a `.guidance-tip` line from `ROW_TIPS` in `src/shared/ui/results/guidance.js`. The copy
describes today's engine: a change to what it states updates it in the same PR. B3 (revolving debt) updated the callout's card
sentence, the method cards' "Not modeled" item and "Spending and housing" line, both spending bubbles and the guidance spending
tip (US V182, Canada V86). The review copy fixes (US V185, Canada V89) added the 12-months advice to both wizards'
`wizardSpending` help (since US V266, Canada V131 a one-line descriptor and an info bubble with the rest) and, in the US `#ssBenefitCutPct` bubble, the Trustees' payable share falling to about 62% by 2100
(so a flat 22% cut is optimistic late in a long plan). C2 (the federal rate what-if, US V200) added the method card's
"Not modeled" item for other tax law changes and the Taxes bullet's what-if clause; the shared partials needed nothing. C3 (the inflation spell, US V191, Canada V93) added the spell to the
`#inflation`, `#returnRate` and `#bondReturn` bubbles of both shells (the inflation bubble's "It is the same every year unless
a Market scenario sets its own"). Still to come: C1 (the cash rate), C5 (the
guardrail rule, also the `#guardrailsEnabled` bubble), D2 (allocation, rebalancing, the bond reserve) and D4 (responses
to markets); see `docs/superpowers/specs/2026-11-15-first-user-feedback-plan.md`. **How this was checked** (review F6,
US V190, Canada V92; rewritten US V337, Canada V193): an `<h3>` section of each methodology card, right before "Not modeled", written in each shell because
the checks differ. **The line in the verdict** (`#planVerdictChecked`, US V337, Canada V193) is static markup too, last in `#planVerdict`: what was
checked, what is an estimate, and a link to `Help.html#trust`; a collapsed verdict hides it, and the phone shows a one-line version (`.checked-short`), so the chart stays on the first screen. Every figure in both comes from a row of
`docs/validation/README.md`: change them together (`tests/help_content.js` checks the line's figures, and the landing page's, against the register). The blank start screen shows the same sentence (`#setupChecked`, copied by `wireSetupPanel`). `#limitationsCallout` ends with where to report a mistake and `#buildLine` (version and date, filled by the build; `tests/snapshot_ui.js` blanks it). `test_info_tips.js` 6d checks its place and its limits.

`#wizardModal` is a list of `[data-wizard-step]` panels in document order, each carrying its own
`data-title`, `data-note` (`renderWizardStep` in `src/shared/ui/wizard.js` adds "Step i of N") and `data-label`, its name in the step bar
`#wizardSteps` (filled by `wireWizard()`; the current step has `aria-current="step"`, a step passed is `done`, or `gaps` while it still misses something, said
in words for a screen reader too; not clickable). Both planners have six steps: you and your pay (one person or a couple first), what you have saved ("None for the rest"; the basis
of an account that holds something), what you put away each year (`[data-setup-saving]`: the maximum, a part, none), where you live, income and costs later, and
"What are you trying to decide?". Loans are entered in the sidebar: Add leaves the setup, and the panel's Continue setup, the phone's Back to setup (`offerSetupReturn`) and its back gesture come back to
that step (`continueWizard`). `[data-setup-quick]` holds an item's quick answers. Next is never blocked; steps 1 to 5 offer a quiet "Save and close", step 6 "Done",
which lands on the list while something is missing, on the verdict the first time the results show, and else as below. The one figure it works out is the
budget and contribution lines (`paintWarning`, `setupWarning(run)`). Every input names the sidebar control
it proxies in `data-wizard-mirror`, so the mirrors, the value sync in `syncControls` and the step count are all markup, not lists in code.
On the home step `#wizardTenure` clicks the real Own / Rent / Buy later button, a field with `data-wizard-when` shows only for the
housing it names (`loan`: an owner with a mortgage left), and the state or province list opens on a "Choose (the example: ...)" line while
it still holds the example's value (`syncWizardChoices`); choosing or typing the example's own value confirms it (`dismissEstimateField`).
**The example-values line** (`#planVerdictExamples` under the verdict, `src/shared/ui/results/example-note.js`) names the groups of inputs that still
hold the example's value (`EXAMPLE_GROUPS`, `src/shared/core/inputs/example-values.js`): shown fields only, not one the person confirmed, and not a default
of 0, except property tax and home insurance, which every home has. "Enter yours" opens the setup at the first of them (`openWizardAt`), "They are
right" confirms them all as one undo entry. It is independent of the goals and of the "Fill in next" list, and never shows on a plan with a setup record or in the example.
Step grids use `.wizard-grid`. The goals step is an empty `#wizardGoalList` that `wireWizard()` fills once from `GOALS`
(`#country/core/seam-GUIDANCE_FIELDS`), one `[data-wizard-goal]` checkbox per goal (the survivor row carries `data-partner-b`); the
labels exist only in the tables. Opening the wizard calls `resetSetupFeatures()` and ticks the boxes from `state.guidanceGoals`; a box's
`change` is `setGoal(key, checked, { fromSetup: true })` (`results/guidance.js`), which also turns the goal's feature on (`rothConvEnabled`,
`meltdownEnabled`, `acaEnabled`) and, on an untick in the same opening, back off only if the wizard turned it on. While a market scenario is
on the boxes are disabled, as the chips are. Done (`wireWizardClose`) closes the overlay, calls `setMobileView('dashboard')` (on the phone: the dashboard screen, from the grid or a section) and scrolls to
`#guidanceCard` with a `flash-highlight`; on the phone, where that card is one folded line without the chips, it scrolls to and
flashes `#goalAnswers` when shown, else `#goalsEditRow` (both have the phone's `scroll-margin-top` under the sticky status bar),
and opens no goals pop-up. The wizard
is in the `snapshot_ui` captures. `test_wizard_accounts.js` covers it on a finished plan, `test_fresh_setup.js` on a new one.

The header `.wizard-head` (the step bar and `#wizardXBtn`; US V267, Canada V132) and the footer `.wizard-actions` are
`position:sticky` at the top and bottom of `#wizardModal`, the scroller, which therefore has no top or bottom padding (a sticky child
stops at the padding's edge) and a `scroll-padding` that keeps a tabbed-to field clear of both. While the on-screen
keyboard is up, `syncWizardToKeyboard()` gives the open overlay the visual viewport's top and height (class `wizard-keyboard`), on the
viewport's `resize` and `scroll`: `--keyboard-inset` is no use here, since it falls to 0 when the page pans under the keyboard. On
`resize` it also scrolls the focused box clear of both. An Escape that closes an info bubble is `preventDefault()`ed
(`info-bubble.js`), and the wizard ignores a prevented one, so the bubble closes alone; this relies on `wireInfoBubble()` running
before `wireWizardDismiss()` in both `main.js` files.

## Dashboard tiles and the safe withdrawal rate

The two `.metrics-primary` tiles are Investable at retirement and Investments last through. Both nest eggs, `#fireNumber` (the rule of thumb,
moved there by the owner on 2026-12-31: beside the verdict it competed with the real answer) and `#fiNumber` (today's lifestyle), and
`#dashHistSuccess` are in More results.
`state.fiWithdrawalRate` (default 4, clamped 0.5–15 in `normalizeState`) feeds
`fiMultiple()` (= 100 / rate). It is edited via two `.swr-input` boxes (one
per tile) that are synced by hand in `syncControls()` — it is deliberately not
in `ids`, since there is no sidebar element with that id. **The nest eggs** (`nestEggs(ctx, sim)`, `src/shared/core/analysis/nest-egg.js`; painted by
`src/shared/ui/results/nest-egg-tiles.js`, both planners; read by both printed reports) are the year's `currentExpense` /
`retirementExpense` less its mortgage and Loans-list payments, times `fiMultiple`, plus the balances owed as that year opens: a
payment that ends is never multiplied. A home or a loan that starts after the year is in neither part. `nestEggs` returns
today's dollars (the engine's two figures are nominal: showing `retirementExpense` undeflated beside real figures was the bug);
`nestEggShown` converts to the display mode. Funded % compares
`currentInvestable` (liquid accounts only, no home equity) to the number, today's dollars on both sides, so it does not change
with the display mode; `#fiRetireAge` deflates each year's balance before comparing it with the nest egg.
The retirement tile is titled "Rule-of-thumb nest egg" and says what it leaves out, because beside "Comfortable" it read as a target missed (owner,
2026-12-28). `#fiRetireAge` is a run that keeps working (`simulate(110, 110)`) against that same figure, so it can be later than the age the
verdict supports: its title and sub line say so (that run puts a partner already retired back to work, so the line then says "if you both worked"), and the tile (`#fiRetireAgeTile`) is hidden when nobody works any more.
**Which year a figure is of (V286 / V140).** Rows are end-of-year. "Investable at retirement" is the last working year's end balance, the
day work stops (`retirementDay`, `retirement-row.js`), at the retirement year's prices; its sub line says "before that year's costs" and the timeline
card says "at the end of each year, after its costs", because the two differ for the same age; `#fiRetireAge` is the age after the first year
whose end balance covers the nest egg (`nestEggAge`). The verdict's history line names the starting years it ran
(`verdictHistSpan`), not all of 1928-2025.

**The guidance card** (`src/shared/ui/results/guidance.js`, `#guidanceCard`, dashboard guidance PR 2) replaced the "N of your numbers
are still estimated" rollup banner. Goal chips (`setGoal`, the only writer of `state.guidanceGoals`) sit over a ranked "Fill these in
next" list (the first 5 rows, then "Show N more") and an "Everything else" list. The rows come from the counted estimate ids
(`computeCountedEstimateIds`, which now also covers the choice ids `CHOICE_ESTIMATE_IDS`, `stateTax` / `province`, countable only when a
goal brings them in) that have no `[hidden]` ancestor; with goals chosen, only those in `scopeIds` (the basics plus each goal's fields
and critical ids) are candidates, and the start ages (`NO_FIGURE`) never are. A basic (`BASIC_IDS`: ages, retirement ages, income,
spending, the balances) still at its example value is a placeholder, not an estimate, so a ±10% error says nothing about it: it is
never measured, reads "Still the example value: enter yours." and sorts first, in sidebar order (owner decision, 2026-11-15; under the
plain rule a default balance moved the room by under $500 and dropped into "Everything else"). A goal-critical id (`criticalRows`: the US Roth basis
and state, the Canada province) gets its reason and sorts at `IMPACT_RULES.criticalRank`; a measured id sorts by its figure and goes to
"Everything else" under `minShown` ($500); an unmeasured one sorts last (`measuring…`, `not measured yet`, or `effect not measured`
under a null setup); ties keep sidebar order. The figure (`core/analysis/field-impact.js`) is an edge slope: `impactSetup` finds the
spending room and the end measure's slope per dollar of spending there, and `fieldImpact` nudges the field one realistic error each
way (money ±10%, ages and terms ±2 years, rates ±1 point, shares ±10 points) and divides the larger move of the end measure by that
slope. The larger direction is usually the compounding one, which the probe showed overstates; that is accepted for a ranking figure.
With guardrails on, it is measured on `{ ...state, guardrailsEnabled: false }` (the fixed-spending room the verdict uses).
The measuring runs only as a background job: `scheduleFieldImpacts()` is called by the full `render()` and at the end of
`renderDeferred()` (never by the light render, and it returns at once while the US bracket search is pending, `searchPending()`, so
no figure is measured under the unsearched plan). Its memo is keyed by `impactKey`: the tax year and the state's JSON without
`guidanceGoals`, the two dismissal lists and the list-row names (`withoutListNames`, as `monteCarloSeed`), so a chip, a dismissal or a
rename keeps every figure. The job builds `stateContextFor()` once; its
first slice measures the setup (one room search, about 20-95 ms), each later slice measures fields for up to 40 ms and yields with
`setTimeout(…, 0)`. A slice that finds `state` replaced or the key changed stops the job without committing (the next full or
deferred render starts a new one); an emptied queue repaints the card and dispatches `document` `guidance-change`. `renderGuidance`
runs on every render and only paints what is measured, from a display memo (`shown`): a copy of the working memo taken when a job
commits, or when `scheduleFieldImpacts` finds nothing left to measure (a job starts only for a non-empty queue; its first slice measures
the setup when needed). A change therefore keeps the last committed figures and their order, dimmed, until the next job commits, and
`rankedFieldIds()` follows the same rows; the working memo the job fills is never painted mid-job. `#guidanceList` carries `.measuring`
(its own class, not the scheduler's `.stale`) while a job runs or the inputs changed since the display memo. A repaint gives a focused
row button its focus back. The heading's " · Review →" is one `#guidanceReviewWrap`, hidden with no ranked row. **On the phone** (820 px and under; phone first-screen A5) the card is one line, "Fill in next (23 of 47) ▾ · Review →": the head's text is `#guidanceHeadText` (its "these" and " estimated" are `display:none` spans), a phone toggle (`phoneToggle` in `layout/phone-only.js`: `role="button"`, `tabindex`, `aria-expanded`, Enter/Space) whose tap flips the card's `data-open`; the list, "Show N more" and "Everything else" show only while `data-open` is set. `setGuidanceListOpen(open)` (exported; the hook for PR B's Explore tile) sets `data-open` and `aria-expanded` (on the phone only), and crossing 820 px either way removes `data-open` outright and closes it (going up, `isPhone()` is already false when the query's listener runs). The card's own banner chevron is hidden on the phone and its collapse rule sits in a `min-width:821px` block, so a collapse saved on the desktop never locks the phone. `renderGuidance` sets `data-none` when nothing is ranked: the head is then hidden and the list's one line ("All your numbers are filled in.") shows without a tap. `renderGuidance` writes the count as two text nodes and the `.guidance-count-rest` span, so `textContent` still reads "(23 of 47 estimated)". `__test_flushGuidance()` runs the job to its end with no timer. The
job keeps the memos of the last four keys (`keptMemo`, the most recently used last), so a Try and its Revert each find their own
figures: after Revert nothing is re-measured. The test hold: while `globalThis.__testHoldGuidance === true` (a test-only global,
read when a job is scheduled and when a slice would schedule the next; production never sets it) both guidance jobs, this one and
the goal answers', are created but start no timer and run no step until `__test_flushGuidance()` runs them to their end
(`guidanceHeld()`). `tests/ui_scripts.js` turns it on for every root script but its `HOLD_OFF` ones (see test-inventory.md). A
chip never calls `render()`: it writes the goals, calls `saveInputs()`, repaints the badges, schedules the job
and then the card. The chips are disabled under a market scenario (autosave writes the revert snapshot then). The review walk
(`estimate-review.js`) follows `rankedFieldIds()`: a row click starts it at that field, `render()` auto-advances when the reviewed
field was edited or dismissed, and the `guidance-change` listener only refreshes the label and pill (ending the review if the field
left the list), never jumping or switching the phone's screen. Each step is `jumpToEstimateField()`, which calls `revealField()`
(`inputs/reveal-field.js`), so the walk moves the panel (or the phone's section screen) from section to section.

### Goal answers and moves

`src/shared/ui/results/guidance-answers.js` (dashboard guidance PR 3) answers "What should I change?" under the verdict:
`#goalAnswers` holds one answer per chosen goal (`chosenGoals`, in `GOALS` order, without those `goalApplies` (`core/inputs/guidance-scope.js`) rules out: a couple's goal for one person, `retire` once nobody has a retirement age later than today (or one the setup still asks for), US `aca` once every partner is 65; the chips and the setup's goal step hide the same ones, the saved list keeps them, and for a household `retiredWithoutPay` (`setup-record.js`) the ±1/±3 chart draws the plan alone as "Total assets by age"; the goal's label as the question, `Working it
out…` until measured, and a link: `field:<id>` calls `revealField(id)` from `inputs/reveal-field.js`, `card:<id>` switches to the
dashboard view, opens the card, scrolls to it and flashes it), and `#movesCard` (it replaced the old `#shortfallBanner`) lists up
to four tested moves with Try, only when the base projection word is Tight or Short (no move is tested against history, so a plan
Tight only by its historical line gets none). A background job measures them in units, each a generator of steps: the base
(`projectionVerdictSteps`, the projection word, never the historical rate: every answer and move says "in the projection"); the base's room as
typed in (US V336, only under a kept plan: `typedRoomSteps` plans anew at the shown amount and steps back until it lasts, since the verdict's search holds the plan on
screen; a lower room goes into the memo's base through `withRoom` (as `shown`; `room` stays the measured one, which differences use) and onto the card through `lowerVerdictRoom`; not under guardrails, at the search's cap or when the plan draws the home); the moves
(`retireLaterSteps` under the held plan, then the cut-spending move `cutSpendingDelta` and the country's `MOVE_LEVERS`; each move's
verdict is measured on `normalizeState({ ...cloneState(state), ...patch })` with its own plan, `ownPlanContextFor`, the plan Try will
keep, so after Try the verdict shows exactly the move's word and room, unless the
typed-in check lowers that room; then `rankMoves`); then each chosen goal not yet measured:
`retire` (`retireAnswerSteps`), `spend` (the base verdict; under guardrails one room search with them off), `house`
(`roomChangeSteps` per `houseVariants` against the room base, the state or under guardrails the state with them off, its room
measured once; `houseVariants(s)`, `core/inputs/house-comparison.js`, returns `{ variants, missing }`: only a side somebody entered is measured, an owner's
renting sells the home into the taxable account, a renter's buying is `rentThenBuy`; the answer keeps `rests`, what was entered, because `impactKey` holds the
numbers alone and an answer of $0 changes none; a purchase the savings do not cover, `purchaseProblem`, gets a sentence and no figure, since the engine then draws the rest
from the home it has just bought), `survivor` (`projectionVerdictSteps` per `survivorVariants`), `legacy` (`legacyValue` of the base's dashboard run,
no run), and the country units of `COUNTRY_ANSWERS` (`#country/ui/seam-COUNTRY_ANSWERS`: US `convert`, conversions toggled with
their own plan against the dashboard run, `conversionAnswer`, the plan named by `planName()`; US `aca`, one run of the kept plan
without its ACA intents through `contextWithPlan`; Canada `convert`, `meltdownAnswerSteps` over `#meltdownBracket`'s options). Only
the moves and the conversion answer's toggled run get their own plan: the plan's probe (2026-11-14) found that with the kept plan
held "turn on conversions" read as a loss where its own searched plan made it a gain, while every other comparison agreed with the
kept plan held within $700/yr, so the answers hold it, as the verdict does. The retirement scans (`retireShift`, `retireShiftRange`, `workingPartners` in `moves.js`) move only a partner
still working (`retireAge > age`; `normalizeState` sets a retired partner's retireAge to their age), and the labels name only
the partners moved (`Retire 3 years later (at A 63)`); with no partner still working the range is empty, so there is no
retire-later move and the retire answer reads `you have already retired, so no retirement age is tested`. The shifts are whole
years: a retirement age may be a part-year (60.5) and keeps it when it moves, so `retireShiftRange` returns the whole shifts inside the limits (`lo` rounded up, `hi`
down; the plan-end limit goes by the age's whole part, so a plan to 65 allows 64.5) and `firstTrueSteps` takes any bounds inward to whole ones. Until US V315 / Canada V169 the
bounds were fractional: with no shift that fixed the plan the bisection never ended and froze the page at load, and an age already past could be named. `shiftAge`
drops a sum's last bits (60.1 + 5). The job is PR 2's: keyed by `impactKey` (exported from
`guidance.js`; a chip keeps every answer, a newly chosen goal is measured), started by the full `render()` and the end of
`renderDeferred()` beside `scheduleFieldImpacts()` and by a `guidance-change` listener (a chip renders no projection), never while
`searchPending()`; a slice runs steps for up to 40 ms or 8 steps, and a cliff search runs alone in its slice (a unit yields
`'plan-next'` before it plans and `'plan'` after); a replaced state or a changed key stops it without committing. Unlike PR 2, the
display memo is committed when each unit finishes, so each answer shows as soon as it is measured; after the last unit the job
dispatches its own `guidance-answers-change` (never `guidance-change`, which would re-trigger it). The light render repaints from
the display memo only, both containers dimmed (`.measuring`) while the job runs or the key changed. Try is disabled while a market
scenario or another move is previewed (the titles of the Try section below) and, `Still measuring this change…`, while the moves are
being measured or dimmed (a move's patch holds absolute values made from the inputs it was measured on). Measured in the built
planners (2026-11-15, Task 5): the job with every goal on takes about 0.86 s (US default) and 0.9-1.1 s (US Short) of wall time,
0.23-0.34 s in Canada; the longest slice without a cliff search is 56 ms, the longest search slice 146 ms (the conversion answer's
toggled plan on the US default). `__test_guidanceAnswers()` reads the display memo, `__test_projectionVerdict()` the state's
projection verdict, and `__test_flushGuidance()` runs this job to its end too. Like the field-impact job it keeps the memos of the
last four keys (`keptMemo`, shared with `guidance.js`): after Try then Revert the real plan's base, moves and answers are committed
by the Revert's own render, undimmed and with no step run (Try is enabled at once, by the same rule: no job and the shown key
current); a kept memo that is only partly measured is shown at once, dimmed, while the job measures the rest. The base unit reuses
the verdict card's result: `renderPlanVerdict` records `verdictRun` (`{ state, key, plan, verdict }`: the state object, its
`impactKey`, `ctxFor(state).plan`, the `projectionVerdict` result) and a job whose memo has no base takes it when it is the same
state object, the same key and (US) the same kept plan as the job's `stateContextFor()(state).plan`; otherwise the job measures it
(the memo's `baseFrom`, `'verdict'` or `'job'`, is in `__test_guidanceAnswers()` with `steps`, the count of unit steps run). The
card's verdict starts from `simulate()`, the job's from its own `simulateWith(ctxFor(state))`: equal runs, and
`test_guidance_answers.js` checks the reused base equals `__test_jobBaseVerdict()` (the job's own path) exactly.

**The phone's goals (phone first-screen declutter A4).** At 820 px and under the goal chips are not on the dashboard: a one-line row
`#goalsEditRow` between `#movesCard` and `#goalAnswers` holds "Goals ✎" (`#goalsEditBtn`, `aria-haspopup="dialog"`; "Pick your
goals ✎" with no goal chosen; `paintChips` writes the label, with U+FE0E for the text pencil), hidden above 820 px and in example
mode. It opens the pop-up (`src/shared/partials/goalsDialog.html`, `src/shared/ui/results/goals-dialog.js`: `#goalsOverlay` /
`#goalsDialog`, `role="dialog"` `aria-modal="true"`, styled like the wizard, 480 px wide at most). There is one chip box:
`openGoalsDialog(opener?)` moves `#guidanceGoals` into `#goalsDialogBody` and `closeGoalsDialog()` moves it back as
`#guidanceCard`'s first child, each after `quietContent()` (exported by `card-layout.js`) so the move is not announced as new
content. The chip click listener is on `#guidanceGoals` itself (no longer on the card), so the chips work in both places through
the one `setGoal`. The pop-up focuses the first enabled chip, or × when every chip is locked (a market scenario or a move
preview); Tab and Shift+Tab cycle among its displayed, enabled buttons; Escape, × and a click on the overlay close it and the focus
returns to the opener; crossing above 820 px closes it. `mobile-view.js`'s `modalShowing()` sees it (`aria-modal="true"`), so the
back gesture changes no screen while it is open. `openGoalsDialog` is the hook for PR B's Explore Goals tile.

**One line each (phone).** On the phone each goal answer is one line (`white-space:nowrap`, ellipsis) until tapped: the answers'
click listener flips the answer's key in `openAnswers` (module-level, so an open answer survives the repaint) and its
`goal-answer-open` class; each `.goal-answer-q` is a phone toggle (`phoneToggle` / `setToggleExpanded` in
`src/shared/ui/layout/phone-only.js`: `role="button"`, `tabindex="0"`, `aria-expanded`, Enter/Space, at 820 px and under only,
re-applied when the page crosses 820 px). A link in an answer still follows the link; focusing a link in a folded answer
(a tab stop cut off behind the ellipsis) opens that answer (`focusin`, phone only, not on the question). Crossing 820 px clears the open set. The
answers' banner chevron is hidden on the phone, and the box's `.banner-collapsed` rule applies above 820 px only (a
`min-width:821px` block), so a collapse saved on the desktop never locks the phone's answers and still applies on the desktop.

### Undo history (undo PR 1 of 4)

- **The edit module** `src/shared/core/edits.js` (a state module, DOM-free) keeps up to 50 labelled whole-state snapshots (`HISTORY_LIMIT`) plus a redo list, in memory only (no history across a reload). `applyEdit(label, fn, { merge, record, toast })` snapshots the state before `fn` writes it in place; `merge` joins later writes with the same key into one entry until `closeEdit(mergeKey)`; `beginGroup` / `endGroup` make one entry of several; `record: false` writes without an entry (the estimate prune in `estimates.js`). `replaceState`, `recordEntry` and `swapState` assign a new state object (Reset, load, Keep, undo); `withTemporaryState` swaps and restores the same object and records nothing: inside it an `applyEdit` with `record: false` writes the temporary state without moving the baseline, and a recorded edit or any history call (`replaceState`, `recordEntry`, `swapState`, `undoTo`, `undoThrough`, `redo`, `clearHistory`, `stashHistory` / `restoreHistory`, `closeEdit`, `beginGroup` / `endGroup`) throws, so the temporary state never becomes the baseline or an entry's `before`. `undoTo`, `undoThrough(id)`, `redo(count)`, `history`, `redoList`, `indexOfEntry`, `clearHistory`, `stashHistory` / `restoreHistory` and `onHistoryChange` are the rest of the surface. A new edit empties the redo list. `undoTo` and `redo` compare an entry's `view` with its `viewAfter`, so view preferences are restored only when the entry's own action changed them.
- **Outside writes.** `checkStateWrites` (the first statement of `render` and `renderDeferred` in both `render.js`) compares the state against its fingerprint; a direct write found there becomes an "Other changes" entry (`OTHER_CHANGES_LABEL`) so it can still be undone. After PR 4 only `edits.js` and the two `main.js` start-up lines write `state` (`tests/state_writes.js`, `tests/state-writes.json` holds just those two). In check mode (`CHECK_WRITES`, the test-only global `__testCheckStateWrites`, set by the `tests/ui_scripts.js` preload `tests/helpers/check-state-writes.js`, a script run outside the runner has no check) an outside write is absorbed, then `console.error` and a throw; the runner (`verdict` in `tests/ui_scripts.js`) fails a script that wrote outside `applyEdit` even at exit 0, or that has no writes report (the runner fails closed). The root UI scripts write through `window.__test_editState(fn)` (`applyEdit('Test edit', fn, { record: false })`); `test_undo_history.js`'s `writeOutside` pages opt out with `open(..., { outsideWrites: true })`. The `tests/*.js` Playwright checks are not under the runtime check. Known gap: a direct write while a merge entry or a group (the wizard) is open joins it and is not flagged; a write is caught only at the next render or edit-module call (a write just before exit goes undetected). `loadSavedState` uses `swapState` then `checkStateWrites()`, which sets the baseline at load: start-up code after `loadSavedState` must not write `state` (the write would show as "Other changes" at page open and throws in the UI scripts).
- **The MCP tool and clamps (undo PR 4).** The clamps take the state (`clampRetireAgeA(s)` / `B(s)`, the US `clampLifeExpectancyA(s)` / `B(s)`, Canada's local ones; the start-year `onChange(s)`s; the loans list's `onRemove(i, s)` / `onSet(it, prev, s)`). `update_fire_assumptions` is one `applyEdit` per call, labelled `Assistant changed: <name>: <old> → <new>` for one key or the names joined by `, ` (` and <n> more` past three), `Assistant changed settings` when only a clamp moved; the plan start keys are named by `planStartEditLabel` / `planStartEditName`; writes run in `MCP_FIELDS` order; a call that accepts nothing makes no edit and does not run the retire-age clamps. Inside the wizard's group the call joins the group; during a preview it records into the preview's history. `__test_withState` swaps in `{ ...cloneState(state), ...patch }` (the function sees a copy, so a nested write cannot reach the live rows; it must not make a recorded edit).
- **The control** `src/shared/ui/plans/undo.js` `wireUndoButton()` wires the topbar Undo control (partial `src/shared/partials/undoMenu.html`: the Undo button, a menu button and the panel with the undo list and a redo section). Clicking a listed entry calls `undoThrough(id)`. Ctrl/Cmd+Z undoes; Ctrl+Y, Ctrl+Shift+Z and Cmd+Shift+Z redo; the shortcuts have guards (see "Shortcut guards" below). `afterRestore()` re-syncs the controls and renders after every undo or redo.
- **The toast** (`#undoToast`, ten seconds) is driven by `onHistoryChange` for an entry made with `toast: true` and undoes by entry id. `snapshotForUndo` and `clearUndo` no longer exist; the nine actions call `applyEdit` / `replaceState` / `recordEntry` with `toast: true`. Reset's confirm text says it can be undone from the Undo menu until the page reloads. **A change in a section that is not on screen** (input rail PR 2): the toast's text gains a second sentence, "Changed in Strategy. " (`changedSectionsText(id)` in `undo.js`). The changed fields are the top-level state keys whose JSON differs between the entry's `before` and `state`; `entryBefore(id)` (`src/shared/core/edits.js`) returns that `before` (the stored object: never write to it; `null` for an unknown id), added as its own export so `history()` and the record event keep their shapes. A key maps to the element with that id, or a list's `DYN[key].container`, and `sectionOf()` gives its section; a key with no such element is skipped (`storedPlan`, which is all the plan optimizer's plain Apply writes, and a field drawn as a button group): an accepted limit. The sentence is added when one or two sections changed (three or more, as after a load or a reset, name none), `showAll` is false (so never under the tests' show-all global, and the five scripts that read `#undoToastText` are unchanged) and none of them is on screen (the open section in the docked panel, or on the phone's section screen). A topbar undo or redo shows no toast and never switches the panel. `test_input_rail.js` (check 15) covers it.
- **Dollar text.** `parseMoney` / `moneyText` (`src/shared/core/format/money-text.js`) are the only reader and writer of a `.money` box: commas, cents, `k` / `m` / `b`. `attachMoneyPreview` reformats while typing (decimals kept as typed, a suffix multiplied out at once) and selects the whole amount on the click or tap that focuses the box (`click`, not `focus`: the browser places the caret after the focus event); a later click places the caret. A wizard box that mirrors a sidebar box writes its text into it, so the real control must be a `.money` box too (Canada's income was a slider, and every "Get started" pay became its midpoint, $175,000, until V135).
- **Field edits (undo PR 2).** A number field's `input` listener writes through `applyEdit(fieldEditLabel(field), fn, { merge: 'field:<key>' })`, so typing is one entry: `input` opens it, `change` closes it (`closeEdit`) and then calls `flushRender()` (the render the typing scheduled on a pause runs while the entry is open, so its `record: false` estimate prune joins the entry and is undone with it; a prune made by the flush at `change` comes after the close), and `blur` closes it too (a box typed back to its old value fires no `change`). DOM-wired choice fields write one `applyEdit` per change (labelled by `fieldEditLabel`), and so do the seven button-group modules (labelled by `choiceEditLabel`). Registry hooks get the state: `onInput(s)` / `onChange(s)`. `src/shared/ui/inputs/field-edit.js` names fields (`fieldName`: the label text, made unique by a comma suffix: the group breadcrumb without its trailing parenthetical, then the partner, then a `.tenure-fields` suffix, e.g. "Mortgage length (years), home you own" / "home to buy") and labels edits `name: old → new` (`fieldValueText`); equal formatted values give the bare name. `window.__test_fieldNames()` lists every name (a test asserts they are unique). Gotcha: a test that dispatches only `input` leaves the entry open, and while it is open no "Other changes" entry is recorded (later direct writes join it): dispatch `change` or blur the field.
- **List rows, plan start inputs and clicks (undo PR 3).** A list-row box writes through `applyEdit(listEditLabel(spec, i, f, el), fn, { merge: 'list:<listKey>:<i>:<fieldKey>' })` (the name box too; selects and checks one entry each, no merge); the item writes and the field's `onSet` / `onRemove` run inside `fn` (so the US asset-loan unlink joins the entry), every DOM step and render stay after it. `input` opens the entry (the row name box without rendering), `change` closes it (`closeEdit`) before `flushRender()` for a number or money box, while the row name box's `change` runs `apply` then `closeEdit` with no flush and renders only while `#sankeyCard` is open, and the list container's `focusout` closes the entry of a non-checkbox row input; `focusout` also fires when the browser window loses focus, so typing more in the same box after coming back starts a second entry. Add is `Added <row title>` and remove `Removed <row title>`, lower-cased (`Added expense 3`). `listEditLabel` gives `<row title> · <row name>, <field name>: old → new` (the field name from the box's label, the row as it was before the edit; no ` · name` for the name box). `afterRestore` in `undo.js` force-redraws every list (`renderDynList(n, true)`) after an undo or redo, so a focused row never keeps stale boxes; the focused element's id is remembered when it is inside a list and focused again after the redraw. The plan start controls write through `applyEdit` (`planStartEditLabel`: the withheld boxes (the `'false'` / `'true'` kinds) are named `<label>, <small>`, plus `, Partner A/B` from the key when the small text names no partner, the two `preStartWithheldA/B` boxes sharing their label and small; the month, money and `other` keys use `fieldName(key)`); the money box is a `field:<key>` merge entry closed by `change` and `blur`. The survivor selects, the headline withdrawal-rate boxes and the start-year `change` rules (`settleStartYear`, merge `field:<key>`) use the field labels. Goal chips: `Goal on: <goal>` / `Goal off: <goal>`. A confirmed estimate is `Confirmed estimate: <field>`; a dismissed unusual-assumption warning is one entry `Dismissed warning: <the card's label>` and also confirms that field's estimate (a double dismissal through a shared class that predates the undo history, kept; an open question for the owner).
- **The wizard** is one `Setup` group: `beginGroup` when it opens, and every way out calls `closeWizard()` (blur a focused wizard control so its `change` closes its entry inside the group, remove `open`, `endGroup`).
- **Shortcut guards** (`undo.js`): Ctrl/Cmd+Z and the redo keys are ignored when `defaultPrevented`, while `isComposing`, in text-editable inputs, and while `modalOpen()` (any rendered `[aria-modal="true"]`: the wizard and the cash-flow dialog; not the info bubble). The toast is hidden when the wizard opens (`hideUndoToast`, called from the wizard button) and its Undo button does nothing while `modalOpen()`; the topbar Undo, redo and menu (button and rows) are guarded the same way, so a keyboard user who Tabs past the wizard cannot end its group early. The menu returns focus to `#undoMenuBtn` after a row click or Escape when focus was in the panel, and carries roles (`role="none"` on the list and items, `#redoSection` `role="group"` labelled Redo, the separator `aria-hidden`).
- **The preview stash.** Move preview (Try / Keep / Revert) and market scenario mode (Run / Revert) stash the history on entry and restore it on exit (`market-scenario-snapshot.js` holds `scenarioHistory` / `assignScenarioHistory`), so a preview neither wipes nor pollutes it.

### Try: the held move preview

`src/shared/ui/plans/move-preview.js` holds one tested move (the dashboard moves card's Try) the way market-scenario mode holds a scenario. `tryMove({ label, patch })` keeps `{ real, label }` in `move-preview-snapshot.js` (`movePreview`, which imports nothing so autosave can read it), replaces `state` with `normalizeState({ ...state, ...patch })`, stashes the undo history (`stashHistory`) and renders. One preview at a time: `tryMove` refuses while a market scenario or a move is on, and `runMarketScenario` refuses while a move is on (the card's Run button is disabled with a title). Autosave writes `movePreview?.real ?? scenarioSnapshot ?? state`, so a reload comes back to the real plan, and `#saveStatus` reads "Previewing a change: Keep it to save". Edits made during the preview apply to it; Revert discards them. Keep drops the snapshot, restores the stashed history and records an undo entry of the real settings (`recordEntry`), so Undo returns to them. Locks while previewing: the scenario list (Save, Load, Import, Export; `#scenarioLockNote` names the preview), the guidance goal chips and the wizard's goal checkboxes (`setGoal` does nothing). Reset calls `revertMove()` before `revertMarketScenario()`. Test hooks: `__test_tryMove`, `__test_keepMove`, `__test_revertMove`, `__test_movePreview`; both `__test_replaceState`s clear the preview and the history (so they hide the undo toast).

## The look (the Outlast brand)

The product is called Outlast (the built file names, the repository, the Pages URL and the local-storage keys keep their old names,
so saved plans and links still work). The look is Pine: a deep green top bar, grey-green paper and pale sheets that are never
pure white, and a green-black dark theme, with no borders, shadows, gradients, pills or decorative icons. Both themes are kept dim on
purpose (the owner found a white card, a light blue bar and a mid-tone dark theme too bright). The plan's line is the ink (`--plan`), so
it is never taken for the green "later" line. Text is 4.5:1 or more on its card, chart fills 3:1.

- **The results sheet** (the end of `styles.css`): the verdict, the two figures and, while it is the first card and not Half, More
  results read as one white sheet. CSS `order` on `.content`'s children puts `.metrics-primary` (and that More results) straight after
  `.headline-row`, with the moves, goals and notes under them, and a negative margin closes the grid's `--gap`. The DOM order is
  unchanged: `placeCards()` still places the cards after `.metrics-primary`, so the card preferences (pin, move, hide, size) know
  nothing of it. A new block between the verdict and the cards needs an `order` too (`-1`).
- View toggles (`.chart-view-toggle`) are words with the chosen one underlined; statuses in tables are plain words, coloured only for a
  warning. The date comparison's heading comes from `shiftTitle()` (`chart-labels.js`); its key is hidden above 820 px only while
  `renderChart()` drew the lines' names at their ends (`chart-lines-named`).
- The top bar has one solid button and underlined words. `#saveStatus` shows there only with `data-notice` (`autosave.js`: a preview, a
  market scenario, storage unavailable); the everyday "works offline" and "saves in this browser" are in the footer note.

- Colours are the variables at the top of `styles.css`, light and dark. `--btn` / `--btn-fg` are for solid buttons and chosen options,
  `--blue` (a teal; the name is old) for links, `--plan` for the plan's line, `--green` / `--amber` / `--red` only for a result's status. A canvas reads the matching
  functions in `src/shared/ui/charts/chart-colors.js`; change both together.
- Links and native controls: the base rule `a{color:var(--blue)}` colours a link nothing else colours (the browser's blue is 1.8:1 on
  the dark card); it is an element rule, so any class wins. Each `:root` block sets `color-scheme`, which gives unticked checkboxes,
  open select lists and scrollbars the theme's look. The help takes both `:root` blocks from this stylesheet, so its controls follow too.
  `@media print` sets it back to light, so the planners' report prints on white from dark mode (its `th` is black
  and not sticky for the same reason). The report's chart is a picture of the canvas, so from dark mode it has the dark theme's pale lines.
  `test_result_cards.js` (12) measures the links and the report's headings.
- Type: Besley for the name, card headings and the headline figures, Libre Franklin for the rest. The files are in
  `src/shared/styles/fonts/` and `scripts/build.js` inlines them (`inlineFonts`), so the built file still loads nothing. A canvas drawn
  before they decode has the fallback font: `wireWebFonts` (`src/shared/ui/layout/web-fonts.js`) renders once more when they are ready.
- New UI keeps to it: 3 px corners, a 1 px border instead of a shadow (`--shadow` is for things that float), no gradients, no emoji,
  no coloured left stripe on a box, labels in sentence case.
- The landing page (`index.html`) shows an example plan on one sheet: the inputs as sentences, the results as notes on the chart (no margin line, no rows of label and figure, no black frame: together they read as a nutrition label). Its inputs are `scripts/landing-example.json`; at each build
  `scripts/lib/landing-example.js` runs them through the US planner's own engine (normal projection and historical runs) and
  `scripts/build.js` puts the result at the page's `{{example}}`, so the figures follow every engine change. Never type a figure into the
  page, and keep its text at 16 px or more (many readers are 55-75). `test_landing.js` loads the same inputs into the built planner and compares every year. To change the example, edit the JSON (a plain patch of planner inputs).
  The household owns its home, so the patch has a property tax and a home insurance bill beside its spending. `spending` leaves out housing and healthcare, so the sheet names the home and its
  mortgage, says that each puts 9% of pay into a 401(k) and the employers add 3% (half of the first 6%; its pay covers that, and `test_landing.js` checks it) and gives what the plan pays besides in the first retired year (`besides`, from the engine). The page, the limitations callout (`#limitationsCallout`, which links to `Help.html#trust`) and the printed reports all say that an AI wrote the planner: change one, change all.
