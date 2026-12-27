# Fresh Start PR 2 (The Blank First Visit) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Status: **waiting for the owner's approval.** Nothing is built. Reviewed by Fable on 2026-12-27; what changed is at the end.

**Goal:** A first visit opens blank, and no result shows until every must-answer item is answered by the person.

**Architecture:** `render()` in each country stops early while the plan is unfinished and draws one shared panel instead (a welcome, or the list of what is missing). Every way of answering goes through one helper around `applyEdit`. The example becomes a temporary view, built like market scenario mode. The calculations do not change.

**Tech Stack:** plain ES modules, esbuild, Vitest 5, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-fresh-start-design.md`. **PR 1:** `2026-12-27-fresh-start-pr1.md` (merged; its "For PR 2's plan" is answered below).

**Scope:** PR 2 of 3, both planners. PR 3 (help pages beyond `start.md`, phone test fixes, the landing page's sentence about a blank first visit) is not started here.

## For the owner to decide

Each has a recommendation, which the plan assumes.

1. **US "Use typical" for insurance before 65: $32,000 a couple, $16,000 for one** (the spec had $18,000). KFF gives the 2026 average premium of a 60-year-old for the benchmark silver plan, before any subsidy: $15,914. Two people: $31,828. The $18,000 is less than two of the cheapest bronze plans at 60 ($11,625 each).
   - The planner subtracts a subsidy only when "Model ACA premium subsidy" is ticked, and it starts unticked. So the button charges the full premium. The row says "before any subsidy", and the assumptions line lists "ACA subsidy: not counted" with a link to the tick box.
   - Premiums rise with age, so $32,000 is high for someone who retires in their forties or early fifties. The row says "average at age 60".
2. **The US example keeps $18,000**, so it still matches the landing page. At $32,000 the same household lasts in 46 of 59 starting years, not 49. Recommended: leave it now, and change the example and the landing page together later if you want them to use the sourced figure.
3. **Canada: no "Use typical" button for extra health and dental.** I found no source for what a bought plan costs, and your rule is no source, no button. Statistics Canada's figure for a couple's whole health spending ($3,580) does not fit this box: the box is charged only once both have retired, while what people pay for prescriptions and dental themselves belongs in yearly spending in all years. The box keeps **None** and a typed amount. Canada's example keeps its $3,000.
4. **Canada's example household: property tax $3,500, home insurance $1,600, upkeep $1,700 a year.** All three are Statistics Canada's 2023 averages for owners with a mortgage. Today's example has no property tax or insurance, and $6,000 of upkeep that has no source.
   - It lasts in 37 of 41 starting years, against 36 of 41 today. That depends on the lower upkeep: with $6,000 it would be 34 of 41.
   - $1,700 is what owners spend on repairs in an average year. It is light for a $450,000 home over decades, because it leaves out a new roof or furnace. The alternative is to keep $6,000, unsourced.
5. **Six setup steps, where the spec implied five:** You; Savings; Yearly saving; Home; Later (income later and health); Goals. Yearly saving with the match is the added one.
6. **"Medicare costs" keeps $10,000 a couple, $5,000 for one.** The sum of its three parts is $5,172 a person.

`defaults` changes for none of these: they live in the item table and in the example's own patch.

## Sources

Read on the page or in the data file itself on 2026-12-27.

| Figure | Source | Value |
|---|---|---|
| Benchmark silver, age 60, 2026, unsubsidized national average | KFF, [How Will the Loss of Enhanced Premium Tax Credits Affect Older Adults?](https://www.kff.org/affordable-care-act/how-will-the-loss-of-enhanced-premium-tax-credits-affect-older-adults/) | $15,914 a year (lowest bronze $11,625) |
| Medicare Part B, 2026 | CMS fact sheet, 2025-11-14 | $202.90 a month: $2,434.80 a year |
| Medicare Part D, 2026, average stand-alone plan, projected | CMS, [press release](https://www.cms.gov/newsroom/press-releases/medicare-advantage-medicare-prescription-drug-programs-expected-remain-stable-2026) | $34.50 a month: $414 a year |
| Medigap Plan G, 2025 average | KFF, [Key Facts About Medigap](https://www.kff.org/medicare/key-facts-about-medigap-enrollment-and-premiums-for-medicare-beneficiaries/) | $2,323 a year (all policies: $244 a month) |
| Canada, health care spending, 2023 | Statistics Canada, table 11-10-0224 (household type) | couple without children $3,580; one person $1,910 |
| Canada, home costs, 2023, owners with a mortgage | Statistics Canada, table 11-10-0225 (tenure) | property and school taxes $3,518; homeowners' insurance $1,595; repairs and maintenance $1,667 |

- The Canada health figure is recorded only to show why it is not used.
- `rates.ca` and `london.ca` refuse automated reads. Neither is needed.
- Medical care you pay yourself (US), extra health and dental (Canada), property tax, insurance and upkeep have no "Use typical" button, as in the spec.
- Task 2 adds these to `docs/help/sources.json`. The builder reads the Part B fact sheet's address again and records it.

## Global Constraints

- `defaults` does not change. Results for the same inputs do not move. An old save, file or scenario (no `setupRecord`) opens and calculates as today, with no new prompt.
- The engine never reads `setupRecord`. No `core/` engine module changes, apart from new functions nobody in the engine calls.
- Stop and report if a projection, row or historical figure in a snapshot moves. Only text and control differences may be updated, each one explained in the commit.
- Every state write goes through `applyEdit`, `replaceState`, `swapState` or a group. The runtime write check stays on.
- Ask `neededItems` / `isReady` / `isOpenKey` / `leftOutItems`. No screen reads `setupRecord.open` itself.
- New shared code that needs a country name uses a seam, with a facade in both countries.
- Invented households only, in tests and screenshots.
- Failing check first in each task. The Playwright start workaround and the browser are not committed.
- Badges: the next free numbers at the merge (US V317, Canada V171 are taken).
- The first visit switches over in Task 8 only, after every exit for results is closed and the example works. Commits before it leave the shipped page as it is.
- Each task adds its own help lines and runs `npm run analyze`, so the guards pass on every commit.

## Review Focus

1. A result that escapes an unfinished plan: a tile, chart, open card, Explore, the phone's card screens, print, CSV, an assistant reply, a job that finishes after an undo made the plan unfinished (Task 3).
2. An old save that shows a new line, or a returning visitor who lands on the blank plan (Tasks 4, 7, 8).
3. Saving: a visit with no answers, a second tab, the example view or an unreadable save must never delete or replace a stored plan (Tasks 6, 8).
4. A box counted as answered when the person did not answer it: a refused value, an emptied box, an age moved by a rule, a mirrored box (Task 4).
5. The example view built over the fresh plan's placeholders instead of `defaults`: its figures would differ from the landing page (Tasks 2, 6).
6. Focus and undo: answering the last item swaps the panel for the results while a box has focus (Task 4).

## Files

New (names are the builder's call):

| File | What it holds |
|---|---|
| `tests/helpers/example-start.js` | the test-only start |
| `src/shared/core/inputs/assumption-lines.js` + a seam per country | which assumptions are listed, with their values |
| `src/{us,canada}/ui/plans/example-household.js` + facade | `exampleHousehold()` |
| `src/shared/partials/setup-panel.html`, `src/shared/ui/plans/setup-panel.js` | the welcome and the "needs answers" list |
| `src/shared/ui/inputs/answer-input.js` | the one way to answer from the page or a tool |
| `src/shared/ui/inputs/setup-marks.js` | "Needed", "Not included", "Not set", blank boxes |
| `src/shared/ui/plans/plan-ready.js` | `planReady()`, `requireReady(...)` |
| `src/shared/ui/plans/example-mode.js`, `example-snapshot.js` | the example view and its set-aside plan |
| `src/shared/ui/results/fresh-lines.js` | the "Left out" and "Assumptions" lines |
| `test_fresh_first_visit.js`, `test_fresh_setup.js`, `test_fresh_example.js` | the new screens |

Main changes: both `render.js`, both `index.html`, both `wizard.js`, `saved-plan.js`, `autosave.js`, `reset-plan.js`, `plan-status-bar.js`, `estimate-badges.js`, `estimates.js`, `field-listeners.js`, `sync-controls.js`, `mcp-tools.js`, `export-and-print.js`, `scenarios.js`, the four search cards, `setup-record.js`, both `setup-items.js`, `styles.css`.

---

### Task 1: The test-only example start

The existing Playwright scripts open the page and expect the example. They must keep doing so after Task 8.

**Interface:** `globalThis.__testExampleStart === true`, read once at start-up. One function, `startPlan()`, gives the plan a page starts from and Reset returns to: `defaults` with no record under the switch, `freshPlan()` without it. Under the switch nothing else changes from today's first visit: `hadSavedState` stays false (the phone's start view under show-all depends on it), and autosave writes from the first edit. Production never sets it. `tests/helpers/example-start.js` sets it in every page, the way `show-all-sections.js` does.

- [ ] `tests/ui_scripts.js` preloads it into every root script but an `EXAMPLE_START_OFF` set (the three new scripts). `test_fresh_first_visit.js` is also in `SHOW_ALL_OFF` and `HOLD_OFF`, so it sees the real first screen and the real background jobs.
- [ ] Every `tests/*.js` that launches a browser requires it on its first lines (73 files launch one today).
- [ ] A guard in `npm test`'s guards group fails when a `tests/*.js` launches a browser without the helper and is not on its short exception list.
- [ ] The benches get it too, so their timings still measure a full plan.
- [ ] Scripts about today's first visit (`test_first_screen.js`, `test_guidance.js`, `test_input_rail.js`, `test_phone_first_screen.js`, `test_card_layout.js`, `test_input_checks.js`, `test_phone_inputs.js`, `test_wizard_accounts.js`), and about Reset or the setup's buttons (`test_undo_history.js`, `test_market_scenario.js`, `test_market_scenario_mode.js`, `test_move_preview.js`, `test_bond_defaults_note.js`, `test_money_entry.js`), are listed here and rewritten in the task that changes what they check. No check is deleted without its replacement named in the commit.

### Task 2: Figures, lists and the example household (no screen)

**Files:** `setup-record.js`, both `setup-items.js`, `assumption-lines.js`, both `example-household.js`. Tests in `tests/unit/`.

- [ ] **Typical amounts:** US 32000 and 10000 on the items; Canada's `healthcare` item loses its typical amount. Help sources added.
- [ ] **A typical amount follows the household.** While a key is still marked typical, a switch between one person and a couple rewrites it to the right size and keeps the mark. Edited or confirmed, it stays. (PR 1 left this to PR 2.)
- [ ] **Estimated on a fresh plan:** the countable estimates of a plan with a record are its typical keys, plus the amounts of features turned on since (`ESTIMATE_GATED_GROUPS`) that still equal their default. An added pension counts as a feature turned on: its start age is badged and listed while it is still the default 67. A plan without a record keeps today's rule, shown by a test on the same households.
- [ ] **Assumptions list:** `assumptionLines(s)` gives `{ key, label, value text }` for returns, inflation, pay growth, home and rent growth (by tenure), life expectancy (Partner B only for a couple), the bond reserve, filing status (US couple), the other purchase terms (rent then buy), the cash reserve, the brokerage cost basis, the Roth basis (US, only with a Roth balance), "ACA subsidy: not counted" (US, someone under 65, box unticked), and turned-on feature amounts. A test holds that every key has a box to link to and is not a must-answer key.
- [ ] **`exampleHousehold()`** returns `normalizeState(patch)`: the US patch is `scripts/landing-example.json`, imported at build; Canada's is `{ propertyTax: 3500, homeInsurance: 1600, maintenance: 1700 }`. No record. A test holds that Canada's differs from `defaults` in those three keys only. The build and module-map tools must accept the JSON import; if one does not, the build passes the patch in, never a copy.
- [ ] Unit test: the US household gives the landing page's figures, compared as `test_landing.js` does (49 of 59; $1,150,225; $189,873; $32,400 then $57,600; $9,925; $44,075). A difference stops the work and is reported.
- [ ] **Contribution in dollars:** a seam function `savingThisYear(ctx)` gives each partner's yearly amounts at 100% and at the current percent, from the engine's own `retirementContributions`, for a full year at the typed pay. The test compares with the first row of a whole-year run. `null` until the age and the pay are answered.
- [ ] **What is missing, for tools:** `missingAnswers(s)` lists id, label and keys, and says which need the page (computed from the tool's own schema: today the US state and every list).

### Task 3: The gate and the panel

- [ ] `planReady()` is `isReady(state)`. Always true for an old plan.
- [ ] While false, each country's `render()` runs only the sidebar part (summaries, marks, notes about an input) and the panel. It runs no projection, sets `window.fireProjection` and `window.fireProjectionRows` to `null`, and clears the print report.
- [ ] `renderDeferred()` has the same check in both countries, and the scheduler's `flushLight` arms no deferred pass while the plan is not ready: today it arms one after the light render.
- [ ] The render that takes a plan from unfinished to ready is a full one. A light render does not draw the verdict or the open cards.
- [ ] Guidance, goal answers, field impacts, the claiming and plan searches and the historical rate each check at scheduling, in every slice and before they write, and drop their job.
- [ ] `.content` gets a class that hides every child but the panel, the toast and notes about the save. Phone card screens, Explore and `revealCard()` open the panel instead. The tool shelf is not shown.
- [ ] **The panel**, a shared partial, has two states:
  - **Welcome**, when nothing has been answered: "Enter your numbers" is the one prominent button. "See an example" and "Import a saved plan" are plain links, with the line that the boxes at the side work too.
  - **The list**: "Your plan needs N more answers", **Continue setup**, one line naming the finished groups, one row per needed item in the setup's order with **Enter**, **None** and **Use typical: $X** where the item has them, then "Left out for now" with **Add**. An OAS row also has **Full amount**, which leaves the start age to answer.
- [ ] A couple's row names the partner. A row's buttons say the item in their accessible names. The count is announced politely; focus moves to the next row after None or Use typical.
- [ ] The status bar, at every width, reads "3 answers to go" and opens the panel. It sits outside `.content` and shows whenever the verdict is out of sight, so it would otherwise keep the old word.
- [ ] **Unfinished plan:** Print, CSV, save scenario, compare, market scenarios and the optimizers are disabled, with a reason a keyboard and a screen reader reach. Opening a saved plan, importing and exporting the plan file stay. A saved scenario that is itself unfinished cannot be compared.
- [ ] **Assistant tools:** reading results, and the reply to an update, return the missing list. An update that answers the last item returns results.
- [ ] Results showing, then `isReady` turned false by an undo or by renting becoming owning: the panel comes back and no old result stays in the page.

**Checks** (`test_fresh_first_visit.js`, both planners, 390 and 1280 px; the start is stored as a tracked plan until Task 8):
- For each must-answer item of the table, leave only that one open and find no result, then answer it and the results show. Each item runs on a household that uses it (a renter, an owner with a mortgage, rent then buy, a couple under 65). The loop reads `SETUP_ITEMS` and fails if an item was never exercised.
- "No result" means no text in the result nodes, not only that they are hidden: also `window`, print, CSV, the status bar and both assistant tools.
- A ready plan is made unfinished by an undo while guidance, searches and the backtest are pending. All are then run to their end, and nothing is written.

### Task 4: Answering, and the sidebar

- [ ] **One helper**, `answerInput(label, keys, fn, opts)`: one `applyEdit` whose `fn` writes the values, runs the hooks and clamps, calls `answerKeys` and then `settleMovedAges`. On a plan without a record it is `applyEdit`. Used by typed boxes, sliders, selects, the housing buttons, list rows and their Add and Remove, the setup, None, Use typical, Full amount and the assistant's update.
- [ ] Only an allowed value answers. A refused one does not. An emptied box that was never answered stays unanswered; one answered earlier in the same typing entry and then emptied goes back to unanswered; one answered before follows today's rule. Today an emptied box is refilled on leaving it, with "This box is empty. Still using $0": an open box skips both. The rule needs to know which keys were open when the typing entry began, so the helper keeps that per entry.
- [ ] Typing 0, or the very value the example has, answers.
- [ ] An age that pushes a retirement age: not ready, that retirement age goes back to "Not set" with a note; ready, it keeps the moved value with a note.
- [ ] **Blank while open:** `syncControls`, the setup's mirrors and money previews show an open box empty. The state and province lists get a "Choose" entry, present only while open. No housing button is pressed. The household question is two buttons while open and today's checkbox after. Sliders are dimmed and read "Not set"; moving one answers it, and so does a click or a key press on it without moving (someone who does retire at the age it rests on), or its "Keep 55" button.
- [ ] **Marks:** "Needed" from `neededItems`, "Not included" from `leftOutItems`. The original mortgage can be needed while filled in: its mark and a note say it is below what is owed.
- [ ] The rail's group lines count what is needed in the group.
- [ ] **State or province** moves above the federal tax rate what-if in the Profile section.
- [ ] An undo makes the item open again. When the last answer brings the results in, a box that has focus keeps it.
- [ ] On a plan with a record, the example-value line is hidden, and the amber "Still the generic example value" dot (`markDefaultFields`) and the setup's own `isExampleValue` checks follow the record. An old plan keeps today's behavior.

### Task 5: Get started

| Step | US | Canada |
|---|---|---|
| 1 You | one person or a couple, ages, pay, retirement ages, spending | the same |
| 2 Savings | brokerage, cash, 401(k) and IRA balances, the Roth basis where that balance is above 0; "None in the ones left blank" | non-registered, cash, RRSP, TFSA; the same button |
| 3 Yearly saving | per partner and account: The maximum, Part of it, None; employer match | the same, RRSP and TFSA |
| 4 Home | state; own, rent or rent then buy, and its costs; purchase age; other loans | province; the same |
| 5 Later | Social Security amount and start age, pensions, insurance before 65, Medicare, medical care you pay yourself | CPP and OAS amount and start age, pensions, extra health and dental |
| 6 Goals | as today | as today |

- [ ] The boxes keep driving the sidebar's own controls, so there is one write path.
- [ ] The household question comes first and is a choice. Partner B's boxes wait for "A couple".
- [ ] Under spending, US: "Leave out housing and healthcare: the next steps ask for them." Canada: "Leave out housing and health premiums", since what people pay themselves stays in spending there.
- [ ] **Yearly saving:** The maximum writes 100, None 0, Part of it opens the stored percent with its amount in dollars beside it. The US 401(k) answer also sets the catch-up share through the item's `follow`.
- [ ] **Contribution warning:** `contributionDraws(rows, inputs)` once the ages, retirement ages, pay, spending and the home are answered. The home comes after saving, so the warning shows on step 3 when one goes back, and on the last step. It runs one projection on the plan as typed and shows the warning text only, no other figure.
- [ ] **Other loans and pensions:** None, or Add, which closes the setup at that list or section of the sidebar with its first box focused. The panel's **Continue setup** comes back to the same step.
- [ ] Social Security, CPP and OAS each: amount, start age, None, and where to find the figure. Canada's setup has no start ages today; they are added. OAS has Full amount.
- [ ] **Buttons:** Next is prominent on steps 1 to 5, beside a quiet "Save and close". Only step 6 shows Done, prominent. Next is never blocked. The step bar marks a step with gaps, in words for a screen reader too.
- [ ] Done with gaps lands on the list. The first time the results show, it lands on the verdict. Later runs land as today.
- [ ] One run is one undo entry, as now.
- [ ] No step is taller than about 1,400 px at 390 px wide with a couple who own a home (today's two longest are about 2,060). Measure and report; split no further without asking.

**Checks** (`test_fresh_setup.js`): a couple in each country goes through every step with the keyboard and then with taps; every rule above.

**Unit check, from the spec:** for at least four invented households in each country (one person renting; a couple with a mortgage; rent then buy; already retired), only the setup's answers give the same verdict word as the fully entered plan. The full plan also holds things the setup does not ask for (a cost basis, a cash reserve, a paycheck premium, its own return figures near the defaults), or the check proves nothing. A household that differs is reported with what caused it, not adjusted.

### Task 6: See an example

- [ ] `enterExample()` sets the plan and its undo history aside in the snapshot module and swaps in `exampleHousehold()`. `leaveExample()` puts both back exactly.
- [ ] It opens from the welcome and from the top bar's menu, on any plan, but not while a market scenario or a Try preview is on (it says so).
- [ ] Get started inside the example does what the banner's button does. It never runs the setup on the example, where the typed numbers would be thrown away.
- [ ] The banner stays the whole visit, whatever is edited: "This is an example household, not your plan", with **Back to my plan**, or **Enter your numbers** when the person's plan is blank (it leaves the example and opens the setup).
- [ ] Autosave writes the set-aside plan, as in a market scenario. Closing the tab in the example loses nothing.
- [ ] One temporary mode at a time: market scenarios, Try and saving, loading or importing are disabled inside it with the reason. "Start over" is disabled too: someone who meant to clear the example would lose their own plan. The assistant's update writes nothing and says why; its read says the figures are an example's.
- [ ] CSV and print carry "Example household, not your plan".

**Checks** (`test_fresh_example.js`): the US view shows the landing page's figures; edit, undo, reload and leave, then compare the person's state, history and stored text byte for byte, from a blank plan, a half-answered one and a finished one.

### Task 7: The lines by the verdict, and the searches

- [ ] After `#planVerdictContrib`: "Left out for now: pensions, employer match. Leaving out income makes these results look worse than they are", with **Add** and a **None** for each.
- [ ] Below it, closed: "Assumptions we chose". It opens to each value with a link through `revealField()`.
- [ ] Both only on a plan with a record. The badges, their count and the review follow Task 2's rule.
- [ ] **Searches:** the four staleness checks behind Apply compare without `setupRecord`. A pension amount added there is a real change and still asks for a new search.
- [ ] **Canada:** while pensions are left out, the GIS and benefit figures say so, and Apply in the plan and CPP searches asks for the pension or "None" first, in place.

### Task 8: The first visit switches over

- [ ] With no stored plan, `startPlan()` gives `freshPlan()`, except under Task 1's switch. This is the last change of the task.
- [ ] **Blank** means equal to `freshPlan()`. A blank plan is never written. It removes the stored key only when this page itself loaded or wrote the plan there, and the key still holds what this page last wrote. So a second blank tab deletes nothing.
- [ ] From the first answer on, everything is saved, open items included, and a reload continues at the list.
- [ ] A stored plan that cannot be read is left alone, with a note, until the person gives a real answer. Today's behavior there is checked first and kept where it is safer.
- [ ] The welcome replaces `#firstRunBanner`. Its callers (`dismissFirstRunBanner` in ten places) and `plan-note.js`'s anchor move to the new panel.
- [ ] **Reset** reads "Start over with a blank plan", asks as today, and can be undone.
- [ ] Import from the welcome opens the file; an old file opens as a finished plan.
- [ ] Any seeding for the first screen (hidden sections, the phone's first view, card order) still behaves for a blank plan.

**Checks:** open the page, open and close the setup, switch the dollar view, visit the example, answer nothing: no storage key exists. Reload at each stage; two tabs; Reset, undo, reload; a stored old plan in both countries with no new line, mark or button.

### Task 9: Docs, the full run and the reviews

- [ ] README, `CLAUDE.md` (the gate, the answer helper, the test start), `inputs-and-ui.md`, `module-system.md`, `test-inventory.md`, `docs/help/pages/using/start.md` and the help `covers` lines, the notes in `docs/next-batches-plan.md`, both badges, `npm run analyze`.
- [ ] A link added to the open Methodology card changes the count in `test_result_cards.js` (3 US, 1 Canada). None is planned.
- [ ] Measured again, reported beside the spec's old figures (its exact households are not on record, so these are near matches, and inputs are not tuned to reach an old number). So far:

| Case | Spec | Now |
|---|---|---|
| US start age 62 / 67, same amount | 95% / 80% | 41 of 41 / 34 of 41 |
| US rent then buy, purchase age 50 / 60 | 68% / 73% | 88% / 83% (the direction turned) |
| US couple on $100,000, early-withdrawal penalties | $124,000 | $104,972 with two earners, $65,238 with one, whole plan, today's dollars |

  Still to measure: the original mortgage at 0, Canada's GIS with CPP left out, and the match that moved Comfortable to Tight.
- [ ] Every new screen looked at, 320, 390 and 1280 px, light and dark, both planners: welcome, list, each setup step, sidebar with open boxes, both verdict lines, the example banner. No sideways scroll.
- [ ] Locally: build, the guards group, `npm run test:unit`, the UI scripts touched, `tests/snapshot_ui.js` once per planner in the background.
- [ ] The full run on GitHub on `claude/fresh-start-pr2`. Then two independent reviews, one Opus and one Fable, of the diff and not of a summary. Findings handled, full run passed on the final commit.
- [ ] Ask the owner before opening the pull request. Never merge it.

## Decisions made here

- Loans and pensions are added in the sidebar, not inside the setup. The review suggested it: moving the list into the dialog and back was the riskier way.
- One panel with two states, so there is one place that stands in for the results.
- An unfinished plan runs no projection, though the spec allows it: nothing to leak, and typing stays fast. The one exception is the contribution warning.
- Nothing is kept from the placeholder plan: the example is always `normalizeState(patch)`.
- A typical amount follows the household until it is edited.
- "Start over" is unavailable inside the example.
- Exporting the plan file of an unfinished plan stays possible: it holds answers, not results.
- The two lines and the gate key off the record, so old plans need no check of their own.

## Risk

- **Size.** Tasks 3 to 8 ship together by the spec. Each is committed on its own with the shipped page unchanged until Task 8.
- **Hidden readers of results.** `window.fireProjection` is `null` on an unfinished plan. Task 3 begins by listing every reader (`git grep`) and settling each.
- **Test start.** With the switch, old scripts no longer see the real first visit. The three new scripts are the only cover for it, so they run in both countries at both widths.
- **Older copies of the planner.** A build from before PR 1 that opens a half-answered plan file likely shows results from the zeros in it, and may drop the record when it saves (not tried). Nothing here can stop that. The help's import line says to use the current version.
- **Snapshots.** `tests/snapshot_ui.js` runs under the test start, so only the banner and button texts should differ at Task 8.

## The Fable review

Handled: all eleven high and medium findings, and the low ones that change behavior. The largest corrections:

- The US subsidy is off unless ticked. The first draft said the planner works it out.
- Canada's health box is charged only in retirement, so the $3,600 button in the first draft would have double counted or dropped costs. It is gone.
- The first visit now switches over last. Before, three commits would have had a blank start with print, CSV and the assistant still open.
- The deferred pass, the status bar at desktop width, and the amber example dots were missing.

Not taken: dropping the contribution warning from the setup. The spec asks for it.
