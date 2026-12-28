# Fresh Start PR 3 (Help Pages And Phone Fixes) Implementation Plan

Status: **approved by the owner on 2026-12-28 with the revised recommendations; built.** Reviewed twice on 2026-12-28, by Opus and then by Fable; what changed is at the end.

**Goal:** The help describes the blank first visit everywhere, and the first visit works well by touch on a phone.

**Spec:** `docs/superpowers/specs/2026-12-26-fresh-start-design.md` ("Size and order", item 3). **Before it:** `2026-12-27-fresh-start-pr2.md` (merged, #235, US V318 / Canada V172).

**Limits:** `defaults`, the engines and every figure stay as they are. An old save gets no new prompt, mark or note. It does get the phone fixes to the layout, Get started's included, and the new names (decision 3). No setup step is split without the owner's yes.

## What the phone test found

Both planners' whole first visit (welcome, six steps, list, Edit inputs, example, menu, Start over, Undo), with touch in emulated Chromium: 390 px and 320 px, light and dark between them. No sideways scroll and no script error. **Not a real phone:** the on-screen keyboard, Safari and its zoom cannot be seen here.

| # | Found | Fix |
|---|---|---|
| 1 | The drop-down lists (state or province, your home, and the sidebar's) and the field search have text of about 13 px. Safari on an iPhone zooms the page in when a box under 16 px takes the focus; this was read from the styles, not seen. The withdrawal-rate boxes in the tiles and More results are about 11 px. The sidebar's and setup's number boxes are already 16 px | 16 px at 820 px and under, and on any touch screen (`pointer: coarse`: a phone on its side is wider than 820 px) |
| 2 | **Explore** on an unfinished plan does nothing one can see when the list is already on screen | Explore is dimmed with its reason, as Print and Export are, until the plan is finished |
| 3 | At 320 x 568, **Enter** in the list lands the box behind the section's sticky header (it lands at 171 px, the header ends at 204). At 360 x 640 it clears it by 11 px, and any screen under about 600 px high fails | The landing point on the phone is never above the header's stuck position: the heights of the status bar, the section title and the search box added up, because the page has just been scrolled to 0 and the header may not be stuck yet. At least 10 px of space below it |
| 7 | **Enter** at "Own or rent" and "Other loans" leaves the focus nowhere: `revealField` focuses only text boxes and lists | It focuses the first button there |
| 4 | **Edit inputs** shows eleven tiles and does not say which ones still need answers | A small count on each tile ("2 needed"), on the phone's grid only; nothing on a finished or old plan |
| 5 | "28 answers to go" sits at the top of its bar with an empty line below | Centered while the bar has one line |
| 6 | Long steps, measured with every box showing: next table | Owner's decision 1 |

Checked and left alone:
- **Tapping an unset retirement-age slider answers it with the age under the finger** (a tap at 80% of the width gave 60), as on any slider. The number shows at once, and Undo makes it unset again. Scrolling with a finger that starts on the slider changes nothing and answers nothing.
- Dragging, "Keep", the step bar, the example's banner on the grid and dashboard, and Start over with its Undo all work.

Step heights in px, a couple who own a home, every box and every "Part of it" open. "Row" is the name and the box on one row, with the hint and the quick buttons at full width below; tried in the page, not built:

| Width | Step | Now | Row |
|---|---|---|---|
| 390 | US 2 / Canada 5 | 1,726 / 1,780 | 1,314 / 1,518 |
| 360 | US 2 / US 5 / Canada 5 | 1,814 / 1,591 / 1,841 | 1,428 / 1,470 / 1,582 |
| 320 | US 2 / Canada 5 | 1,897 / 1,981 | 1,641 / 1,914 |

The first draft kept the hint in the narrow name column. That was longer than today at 360 px on step 5 and read worse.

## For the owner to decide

Each has a recommendation, which the plan assumes.

1. **Long steps: the "Row" layout on phones, split nothing.** Shorter at every width measured, and both planners keep six steps. The target of about 1,400 is still missed where everything is open.
2. **"Keep Age 55" becomes "Retire at 55"**, and the undo entry with it. "Use" would sound like a suggestion, and the number is only where the slider rests (it follows the age typed). A saving slider at 0% already says "None".
3. **One set of names, the setup's**, in the sidebar and in the list of missing answers: Home value, Mortgage still owed, Original mortgage, Mortgage length, and in the list also Yearly pay, "Age when you buy" and "State you live in". Someone who rents now and will buy keeps "Home value if bought today". In Canada the account is the "Non-registered account" everywhere (the setup says "savings", the sidebar "Taxable brokerage"), with its cost basis, the tooltips and the printed report's column. Labels change for old plans too.
4. **The GIS note goes into Canada's CSV** as a line at the top, as the example and a market scenario already have, only while a pension is left out. Not into the year table, which stands under the verdict that says it.
5. **Landing page:** under the buttons, "Each planner starts blank: six short steps, and rough figures are fine. Or open its example household first." It joins the line about the Canadian planner and the American example, so the two examples are not confused. No "ten minutes" there: nobody has timed it.

## Task 1: Phone fixes

**Files:** `src/shared/styles/styles.css`, `src/shared/ui/layout/layout-metrics.js`, `src/shared/ui/layout/mobile-view.js`, `src/shared/ui/plans/setup-panel.js`, `src/shared/ui/inputs/setup-marks.js`. New `test_fresh_phone.js`, listed with the other `test_fresh_*.js` in the runner's `EXAMPLE_START_OFF`, `SHOW_ALL_OFF` and `HOLD_OFF` sets as each needs.

- [ ] Write `test_fresh_phone.js` first (both planners, 390, 360 and 320 px, a touch context, real taps and typed keys) and see each check fail: every text box and list of the setup, the search, the tiles and **every sidebar section, each opened,** is at least 16 px, on a blank and on a finished plan; Explore is dimmed and says why; Enter lands every needed item below the sticky header and on the focused control, buttons included, also at 360 x 640; each tile's count equals the rows of the missing list that belong to it, the sum equals the status bar, and they go with the last answer; no sideways scroll.
- [ ] In the same script, checks that pass today and must stay: a tap on an unset slider answers with the age shown; a vertical swipe that starts on it answers nothing.
- [ ] Fixes 1 to 5. The counts come from the same `neededItems` pass that writes the group lines. An old plan shows none. The count is an element of its own, tied to the tile with `aria-describedby`: the tile's `aria-label` is also the section's name in the panel title, the Previous / Next buttons, the Undo text and the tooltip. No count until the household question is answered: "A couple" raises the total from 20 to 29 (Canada 17 to 25). The 4 / 4 / 3 grid stays (`test_phone_inputs.js`).
- [ ] The "Row" layout (decision 1): a `<span>` around each name in the setup's labels, a narrower box at 320 px, the state and home lists under their names. The check: no step is taller than the old layout at 320, 360 and 390 px, and none scrolls sideways.
- [ ] The 16 px rule names the sidebar, the setup, the search and the withdrawal-rate boxes only, so an iPad's layout editor does not grow.

## Task 2: Names

- [ ] Decisions 2 and 3: "Real estate value" is in `medicalInflation.html` and rewritten by both `sync-controls.js`; "Original loan amount" is split by a `<span>`, so search for "Original loan"; "Mortgage owed" is in `setup-common-items.js`. Then every reader: help labels, guidance texts, print, tests. The class `.keep-btn` stays.
- [ ] Failing check first: the field search finds each box by its new and its old name. The search has no way to do that today: a small `data-search` attribute is new.
- [ ] The CSV line (decision 4), checked with a pension left out, answered, and on an old plan.

## Task 3: The help and the landing page

- [ ] Failing check first, in `tests/help_content.js`: a page that covers a top bar button (`resetBtn`, `exampleBtn`, `printReportBtn`, `exportCsvBtn`, `undoBtn`, `wizardBtn`) quotes the button's own text, read from the markup without its symbol. It fails today on Reset. The label check takes both planners' words together, so a wrong name for one country passes: the Canadian names are read by hand after the rename.
- [ ] The pages. All 83 were read; these are wrong or incomplete:

| Page | Change |
|---|---|
| `save-print-undo` | "Reset" becomes "Start over": a blank plan, what is saved here is cleared, scenarios stay, Undo until you reload. Print and Export need a finished plan. A half-filled plan is kept too |
| `finding-your-way` | The ⋯ menu's list (See an example, Start over). The marks: Needed, Not set, Not included, Estimated; the dot is on plans from before. The tiles' counts. "It keeps the old number": a box never answered stays empty |
| `contributions` | "Leaving every slider at 100%: that is how the example is set, and a new plan keeps it" is no longer true. The setup's three answers |
| `savings` | "Leaving the example's balances in place" becomes "Leaving out an account" |
| `reading-results` | "Still example values" is for older plans. Adds Left out for now and Assumptions we chose. "Fill these in next" holds typical amounts |
| `household` | A new plan asks "Who is this plan for?" with two buttons |
| `timeline` | "The example uses 100" becomes "A new plan starts at 100" (the two examples differ). An unset slider |
| `health` | Use typical, half for one person: insurance before 65 is before any subsidy; Medicare is Part B, a drug plan and a supplement |
| `hsa` | "Leave this box at 0": on a new plan it is blank and needs an answer, so press None |
| `housing` | Nothing is chosen at first, None is an answer for the costs, an original mortgage below what is owed is asked again |
| `income` | Already retired: None for pay |
| `ca-locked-in` | "Open Savings" names a section that does not exist: it is Assets (an older mistake) |
| `benefits`, `loans` | None is an answer; an amount also needs its start age |
| `canada` | It starts blank too, CPP and OAS need an answer, Full amount for OAS, a left-out pension can make GIS look too high |
| `estimates` | "The OAS field starts at …": it is blank now; the figure is what Full amount fills in |
| `scenarios`, `market-scenario`, `searches`, `charts`, `more-cards` | One sentence each where the page would otherwise puzzle: these need a finished plan |
| `scenarios` | "Gets the planner's starting value" holds for an older file; a newer file asks again for a missing answer |
| `assistant` | On an unfinished plan it gets the list of what is missing; it can't set the US state; it can't change the example |
| `problems` | New entry: "I see no results". "It keeps the old number", as above |

- [ ] `index.html` (decision 5), with a check in `test_landing.js`, at 320, 390 and 1280 px.

## Task 4: Docs, the full run and the review

- [ ] Both badges to the next free number. README, `inputs-and-ui.md` ("A blank first visit"), `help.md`, `test-inventory.md`, the PR 3 notes in `docs/next-batches-plan.md`, `npm run analyze`.
- [ ] In the container: build, guards, `help_content`, `help_page`, the scripts touched, `snapshot_ui` once per planner in the background. Only the renamed labels may differ. A changed projection, row or historical figure stops the work.
- [ ] Push `claude/fresh-start-pr3`, start the full run on GitHub, read its result. Two reviews of the diff, one by Opus and one by Fable (owner, 2026-12-28), findings handled, full run passed on the final commit.
- [ ] Ask the owner before opening the pull request. Never merge it.

## Review focus

1. An old plan that shows a count, a mark or new behavior.
2. A help sentence that is true for a new plan and false for an old one, or for one country only.
3. The "Row" layout at 360 px with long names and a refused-value note under the box.
4. The landing point change moving other jumps (field search, the review walk) on a phone.

## The reviews

- **Opus:** the tiles' counts would have shown in every section's name; the landing point would have been measured too early; the withdrawal-rate boxes and four help pages were missing.
- **Fable:** the first compact layout was longer than today's at 360 px; the CSV note was wrongly turned down; the names needed a wider change; Enter lost the focus on two rows; three checks would have proved nothing.
- Not taken: a note for the US like Canada's GIS one. A left-out US pension can also raise the insurance credit before 65, but only once the subsidy is ticked, and no figure was measured. It is recorded in the PR 3 notes.
- Not checked by anyone: a real phone, its keyboard and Safari's zoom.
