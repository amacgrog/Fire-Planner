# Remove "Lifetime tax + healthcare" from the plan optimizer card: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The US plan optimizer card stops offering "Lifetime tax + healthcare"; it searches for the after-tax end value only, and a
plan already applied under `lifetimeCost` keeps working with its own status line. The spec records the owner's new order.

**Architecture:** UI and docs only. The engine keeps `US_OBJECTIVES.lifetimeCost` (reports, `objectiveBreakdown`, the candidates'
`cost`, the stored-plan guard) and `STORED_OBJECTIVE_IDS` keeps `'lifetimeCost'`. The card loses its radio group; Search runs
`DEFAULT_OBJECTIVE_ID` (`'endValue'`). `renderPlanOptimizerStatus` gets a legacy branch for a used plan stored under `lifetimeCost`.
No projection number moves.

**Tech stack:** plain ES modules, esbuild, Playwright root scripts, Vitest (unchanged here).

**Spec:** `docs/superpowers/specs/2026-12-08-history-ranking-design.md`, Part 3 "Removing 'Lifetime tax + healthcare'" (and "The card").

## Global constraints

- US badge `V233` -> `V234` in `src/us/index.html` (one bump for the PR). Canada untouched.
- README and `docs/architecture/` updated in the same commit as the code.
- `snapshot:update` only with the owner's OK (Task 1 needs it: see Step 1.7). The UI snapshot hashes the DOM's id'd inputs and
  `main`'s text, so removing the radios and rewording the intro move every `domHash` / `reloadDomHash` and every `textHash` /
  `textLength` in `tests/snapshots/ui_us.json`; no projection figure may move.
- `US_OBJECTIVES.lifetimeCost`, `objectiveById('lifetimeCost')`, `STORED_OBJECTIVE_IDS` (`['endValue', 'lifetimeCost']`),
  `isValidStoredPlan`, the guard (`storedPlanVerdict` on the stored plan's own objective) and `optimizePlan`'s `objective` option
  are unchanged.
- Never commit the owner's real figures. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Verification is `npm test` **and** `node tests/ui_scripts.js` (all root UI scripts).

## Decisions (the readers of the card's chosen objective)

| Reader | Today | After this PR |
|---|---|---|
| The radio group `#planObjectiveEndValue` / `#planObjectiveLifetimeCost` (`src/us/index.html:314-317`) | two radios | **Removed, no choice shown** (a single radio is a control that does nothing). The intro says what the search optimizes for. Part 3 brings back a radio group with its three goals. |
| Search click (`plan-optimizer.js:338-339`) | the checked radio, else `DEFAULT_OBJECTIVE_ID` | `DEFAULT_OBJECTIVE_ID` always. |
| `searchPlan(objective, levers)` / `searchPlanAndRender` | any registry id | Unchanged (test hook path). |
| `__test_optimizePlan(objective, levers)` | any registry id | Unchanged: still accepts `'lifetimeCost'` (test-only; it is how the UI scripts make a legacy stored plan). `cliff-plan.md` says so. |
| `renderPlanSearch`'s `r.objective === 'lifetimeCost'` gain wording (`plan-optimizer.js:174-176`) | card or hook | Kept: reachable through the hook only. |
| Re-apply copy "On this objective ... under this objective" | | Unchanged (still true with one goal; `test_plan_optimizer.js` pins it). |
| `renderPlanSearch`'s "no offer" copy with a **legacy plan in use** | "Your applied plan is already the best this search found." | `optimizePlan` measures the legacy plan (`current`, in use on its cost goal) on the end value; when the automatic plan ranks at least as well (`r.winner === 'base'`), today's line is false. New line, when `!offer && inUse && r.winner === 'base' && state.storedPlan && state.storedPlan.objective === 'lifetimeCost'`: `The automatic plan does at least as well on after-tax end value as your applied plan, which was applied for lowest lifetime tax + healthcare (no longer offered). Clear the applied plan to use the automatic plan.` When the legacy plan wins (`'current'`), today's "already the best" line is true and stays; the plan stays stored under `lifetimeCost` (accepted: re-storing it would need an Apply for a plan that is already in use). A `'search'` win offers Apply as today, storing under `endValue`. |
| `claim-text.js:447` "Re-run Plan search after applying." | shown with any stored plan | Unchanged: still true (the re-run searches the end value). |
| `renderPlanOptimizerStatus` | one set of lines | New branch for a **used** plan with `objective === 'lifetimeCost'` (below). Not-used lines, the guard-off line, the not-computed line and the market-scenario lines are unchanged for every objective. |
| MCP tool, wizard, guidance, claiming card | read no objective | Nothing to change (checked: `grep -rn "objective\|planObjective" src/shared/ui src/us/ui` finds only the files above and `install-test-hooks.js`'s `__test_objectiveScore` / `__test_objectiveBreakdown`, which take an id and stay). |
| `tests/field_registry.js` `UI_ONLY` | lists both radio ids | Both ids removed. |
| Benches and scans (`tests/bench_optimize.js`, `plan_mult_table.js`, `yardstick.mjs`, `solver_scan.js`), Vitest suites on `lifetimeCost` | engine objective | Unchanged: the engine objective stays. |
| README "objective you choose" | | Reworded (Step 1.6). |

### The legacy status line (exact copy)

When `sp.objective === 'lifetimeCost'`, the guard is on, `stored` is computed, the market-scenario branch did not return, and
`stored.used`:

- fresh: `Applied for lowest lifetime tax + healthcare (no longer offered); Clear to use the automatic plan.` (the spec's line)
- stale, `reason === 'tie'`: that line + ` It was computed for different inputs; it still does at least as well as the automatic plan on these inputs.`
- stale, otherwise: that line + ` It was computed for different inputs; it still beats the automatic plan on these inputs.`
- then, as today, ` Your conversion bracket changed since this plan was applied; it now converts at your ${state.rothConvBracket}%.`
  when `stored.bracketHonoured === false && stored.converts`.

("Re-run Optimize to refine it." is left out: Optimize no longer searches this goal.) A legacy plan the guard does not use gets
today's "no longer beats / does not beat ... Re-run Optimize." lines unchanged: the automatic plan is in use, and re-running
searches the end value.

## Review focus

1. A legacy `lifetimeCost` plan that is used but stale: the stale sentence follows the legacy line (Task 1, section 1's stale check).
2. A legacy plan the guard stops using: today's "no longer beats" line with its reason (section 1's losing checks, unchanged).
3. A legacy plan under a market scenario: the "made for the normal market" lines, not the legacy line (`test_market_scenario_mode.js`, unchanged, makes its plan with `__test_optimizePlan('lifetimeCost')`).
4. Search with a legacy plan stored: the card searches the end value; a legacy plan the guard does not use can be re-applied under `endValue` (section 4, unchanged).
5. A saved file or autosave carrying a `lifetimeCost` plan still loads it (`test_plan_optimizer.js` section 4 loads one through the autosave; `tests/unit/us/stored-plan.test.js` "lifetimeCost: ..." guards it; `STORED_OBJECTIVE_IDS` unchanged).
6. A legacy plan in use, then Search on the card: the copy is never "already the best" when the automatic plan won (new check in section 3, Step 1.1).

---

### Task 1: The card without the lifetime-cost goal (code, UI script, docs, badge)

**Files:**
- Modify: `src/us/index.html` (radio group removed; intro paragraph; badge `V234`)
- Modify: `src/us/ui/results/plan-optimizer.js` (Search click; legacy status branch)
- Modify: `tests/field_registry.js` (`UI_ONLY`)
- Modify: `test_plan_optimizer.js`
- Modify: `README.md`, `docs/reference.md`, `docs/architecture/cliff-plan.md`, `docs/architecture/inputs-and-ui.md`, `docs/architecture/test-inventory.md`
- Modify (owner's OK first): `tests/snapshots/ui_us.json`

**Interfaces:** consumes `DEFAULT_OBJECTIVE_ID` from `src/us/core/optimizer/objectives.js` (already imported). Produces no new export.

- [ ] **Step 1.1: Change the UI script first (it must fail on today's build).** In `test_plan_optimizer.js`:
  - New constants beside `IN_USE`:
    `const LEGACY_IN_USE = 'Applied for lowest lifetime tax + healthcare (no longer offered); Clear to use the automatic plan.';`
    `const LEGACY_STILL_BEATS = LEGACY_IN_USE + ' It was computed for different inputs; it still beats the automatic plan on these inputs.';`
  - `search(page, objective)`: `'endValue'` opens the card, hides the result, clicks `#planOptimizerSearchBtn` and waits as today
    (no `page.check`); `'lifetimeCost'` opens the card, hides the result, then `page.evaluate(() => window.__test_optimizePlan('lifetimeCost'))`
    (it draws into the card) and returns `card(page)`. Update its comment.
  - Sections 1 (SINGLE52) and 3 (applied), which store `lifetimeCost` plans: every status comparison with `IN_USE` becomes
    `LEGACY_IN_USE`, and `STILL_BEATS` becomes `LEGACY_STILL_BEATS` (lines about 181, 198, 206, 214, 222, 228, 240, 294, 301, 345,
    376). `NO_LONGER` checks stay. Sections 4, 5, 7 (endValue) keep `IN_USE` / `STILL_BEATS`. If `STILL_BEATS` is then unused, delete it.
  - New checks in section 1 right after `hooksExist`: `ok('the card offers no goal choice', await page.evaluate(() => document.querySelectorAll('#planOptimizerCard input[name="planObjective"]').length === 0))`;
    and in section 4, after its first `search(first.page, 'endValue')` + Apply: `ok('Search on the card stores an endValue plan', applied.objective === 'endValue', applied.objective)`.
  - Section 3, after its second (`lifetimeCost`) search and before the scenario comparison: `const ev = await search(page, 'endValue')`
    (the card's button, the legacy plan in use); `ok('legacy plan, end-value search: no Apply, the copy fits the winner', !ev.applyShown === (ev.winner !== 'search') && (ev.winner === 'base' ? ev.summary === LEGACY_BASE_BEST : ev.winner === 'current' ? ev.summary === APPLIED_BEST : true), ev)`,
    with `const LEGACY_BASE_BEST = 'The automatic plan does at least as well on after-tax end value as your applied plan, which was applied for lowest lifetime tax + healthcare (no longer offered). Clear the applied plan to use the automatic plan.';`
    and log `ev.winner` (`console.log`) so the run shows which branch SINGLE52 takes. Then `await page.evaluate(() => window.__test_flushRender())`
    and re-check the status is still `LEGACY_IN_USE` (a search writes no state). If `winner === 'search'` it would show Apply; do not
    click it (the following comparison needs the legacy plan stored).
  - Update the header comment (sections 1 and 3 make their plan through the hook under `lifetimeCost`, the legacy goal).

- [ ] **Step 1.2: Run it on today's build and see it fail.**
  `npm run build` then `node test_plan_optimizer.js`. Expected: FAIL on "the card offers no goal choice" and on every
  `LEGACY_IN_USE` comparison (today's line is "Applied plan in use.").

- [ ] **Step 1.3: Markup.** In `src/us/index.html` delete the `<div role="radiogroup" aria-label="Optimize for" ...>` and its two labels.
  Replace the intro paragraph's first sentence ("Searches for a tax-efficient plan on your own assumptions; a better one may exist.")
  with: `Searches for the plan that leaves the most after-tax end value (what your accounts are worth at the end of the plan, less the tax still owed on them, in today's dollars) on your own assumptions; a better one may exist.`
  The rest of the paragraph is unchanged. Bump the badge `V233` -> `V234`. Keep the Search button's wrapper `margin-top:14px`.

- [ ] **Step 1.4: `plan-optimizer.js`.**
  - Search click: drop the `querySelector('input[name="planObjective"]:checked')` lines; call `searchPlan(DEFAULT_OBJECTIVE_ID)`.
    Update the comment above `searchPlan` if it names the radios.
  - `renderPlanSearch`, the `if (!offer)` copy: the legacy "automatic plan does at least as well" line from the Decisions table
    (its condition reads `state.storedPlan`; `state` is already imported).
  - `renderPlanOptimizerStatus`, the `if (stored.used)` block: when `sp.objective === 'lifetimeCost'`, build the text from the
    "legacy status line" table above (the bracket clause appended as today); otherwise today's text. Add a one-line comment:
    the lifetime-cost goal left the card (V234); a plan applied under it keeps its guard, and its line says it is no longer offered.

- [ ] **Step 1.5: `tests/field_registry.js`.** Remove `'planObjectiveEndValue', 'planObjectiveLifetimeCost'` from `UI_ONLY`.

- [ ] **Step 1.6: Docs.**
  - `README.md` (US list, "A Plan optimizer card ..."): `A Plan optimizer card that searches whole cliff plans for the most after-tax end value and can apply the plan it finds; an applied plan is used only while it still beats the automatic plan on your current inputs (a plan applied earlier for lowest lifetime tax + healthcare, no longer offered, keeps working until you clear it).`
  - `docs/architecture/cliff-plan.md`, "The plan card": the card has no goal choice since V234 and searches `DEFAULT_OBJECTIVE_ID`;
    `searchPlan(objective)` keeps the parameter for the hook. "Hooks": `__test_optimizePlan(objective)` still takes `'lifetimeCost'`
    (tests make a legacy stored plan with it).
  - `docs/architecture/inputs-and-ui.md`, the status-line paragraph (about line 35): one sentence on the legacy line for a used
    `lifetimeCost` plan.
  - `docs/architecture/test-inventory.md`, the `test_plan_optimizer.js` entry: the card has no goal radios; sections 1 and 3 store
    a legacy `lifetimeCost` plan through the hook and check its status line and the card's end-value search with it in use.
  - `docs/reference.md` (CLAUDE.md: outside the batch plan it is updated with the work): a short dated entry, "Plan optimizer: the
    lifetime-cost goal removed (V234)": why (the spec's 192-household table: it ignores the tax left in traditional accounts and with
    conversions on lowers the worst 10% in 34 of 96), what stays (the registry objective, the stored id, the legacy guard and line).

- [ ] **Step 1.7: Build, run the script, and the snapshot.**
  `npm run build`, `node test_plan_optimizer.js`: expected `N passed, 0 failed`. Then `node tests/snapshot_ui.js`: expected to fail
  on `ui_us.json` only. **Ask the owner** before `npm run snapshot:update`, describing the expected diff: the two radio entries
  (`planObjectiveEndValue`, `planObjectiveLifetimeCost`) removed; every wiring entry's `domHash` / `reloadDomHash` changed; every
  scenario's `textHash` / `textLength` changed. After it, check `git diff tests/snapshots` with a script: stop and report if any
  `projectionHash`, `rowsHash`, `histSuccess` or `stateDiff` value changed, or if `canada.json`, `us.json`, `ui_canada.json` or
  `legacy_state.json` changed.

- [ ] **Step 1.8: Full verification.** `npm test` (expected: all groups pass) and `node tests/ui_scripts.js` (expected: every
  root script passes; `test_market_scenario_mode.js` and `test_conversion_schedule.js` included). Mobile: section 3's 390x844 check
  covers the card.

- [ ] **Step 1.9: Commit** (one commit: code, UI script, field registry, docs, badge, snapshot):
  `git commit -m "Plan optimizer: drop the lifetime tax + healthcare goal; a plan applied under it keeps working (US V234)"`.

### Task 2: The spec's new order and the re-measure (docs only)

**Files:** Modify `docs/superpowers/specs/2026-12-08-history-ranking-design.md`.

**Precondition:** PR #160 (which edits this spec's Status line and Part 2 section) is open. If it is merged by now, `git merge origin/main`
first. If it is still open, the owner decides (asked with this plan) whether to wait for it or to edit only lines outside its two
hunks (the Status line and the Part 2 section stay untouched here; a later merge then has no overlap). Either way #160's inserted
paragraph ends "Part 2b is next.", which contradicts the new order: once #160 is in this branch (merged first, or merged into this
branch later before the PR), change it to "Part 3 is next (owner's order of 2026-12-10)." in this PR; if this PR goes first, the owner
may instead fix that sentence on #160. The title's "and two conversion fixes" (line 1, next to #160's hunk) becomes "and a conversion
fix" in the same post-merge edit.

- [ ] **Step 2.1: Order.** After the Goals list, before "## Non-goals", add a short "## Order (owner, 2026-12-10)" section:
  1. Remove "Lifetime tax + healthcare" (Goal 3; plan `docs/superpowers/plans/2026-12-10-remove-lifetime-cost-goal.md`).
  2. Part 3, the history search, on the existing bond settings (`bondYears`, `bondTradPct`, `bridgeBondYears`) and conversions
     on / off, without `bondStart: 'now'`.
  3. Part 2b ("buy the bonds now") last, and only if the history search shows bond timing matters; it would then be one more
     value for the search.
  Part 1 is merged (#158); Part 2 was dropped (#160).
- [ ] **Step 2.2: Remove Part 2 from Part 3's text and the goals.**
  - Goal 5: replace its text with `(Dropped, 2026-12-09: Part 2.)` keeping the number, so Goals 1-6 keep their numbers.
  - Constraints, "Snapshots:": `Part 1 moved projection numbers (merged as #158); Part 3 changes no number until a plan is applied.`
  - Part 3, "Each settings variant gets its own automatic plan (... Part 1 and Part 2 included)" -> `(... Part 1 included)`.
  - Part 3's searched settings: the `bondStart` line says it joins the search only if Part 2b is built (order item 3); the
    Review resolutions' I8 budget line drops "buy now / closer 1, caps 4" (a pass is then about 14 values) with a note that Part 2b
    would add them; Apply's field list keeps `bondStart` / `bondNowMaxPct` only "if Part 2b is built"; the "Held is not searched"
    paragraph's last sentence points at Part 2b as conditional.
  - Goal 6 and Part 2b's own section: one sentence each that it comes last and only if Part 3 shows bond timing matters; Part 2b's
    heading "(its own PR, third; both countries)" -> "(last, only if Part 3 shows bond timing matters; both countries)"; its
    "Search (Part 3)" bullet gains "if Part 2b is built".
  - Part 3's "Budget:" paragraph ("about 13 settings values ... about 40") and the I8 line agree on about 14 values a pass; I8 keeps
    the default of 100 candidates as a safety stop (the PR for Part 3 measures it), saying so.
- [ ] **Step 2.3: The re-measure.** In "## Why", after the scratch-check bullet, add a bullet "Re-measure (2026-12-10)": 99 households
  (every 4th conversions-on `scanHouseholds` household plus the 3 gap cases at 95), the automatic plan against the conversions-off
  plan over every historical start year, 0.1% tolerance; old main `1189d8ae` -> PR 1 (#158) -> PR 1 + #159 (current main) as a table:

  | | old main | PR 1 | PR 1 + #159 |
  |---|---|---|---|
  | Worst 10% lower than conversions off (households) | 24 | 23 | 19 |
  | Total worst-10% shortfall, real | $3.67M | $3.64M | $2.99M |
  | Success rate lower than conversions off (households; in each, by one start year) | 11 | 11 | 9 |

  then two lines, written as measured (two figures each, not mapped to the three columns): "Largest shortfall: $386k -> $364k real
  (single person, 58, 401(k) $1,500k, taxable $2,000k)." and "Median better / worse: 50 / 14 -> 49 / 11.", and the note that
  PR 1 + #159 narrowed the gap but did not close it, which is the case for Part 3. Say that this sample (99) differs from the scratch
  check's (69), so its counts are not comparable with that bullet's 25.
- [ ] **Step 2.4:** `node tests/doc_paths.js` (plan and spec paths resolve) and commit:
  `git commit -m "History-ranking spec: the owner's order of 2026-12-10, Part 2 out of Part 3, the re-measure"`.

### Task 3: Memory and hand-over

- [ ] Record the PR's state in the memory file `optimizer-plan-quality.md` (built, V234, not pushed). Ask the owner before pushing or
  opening the pull request.
