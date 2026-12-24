# FIRE Planner: UI and visual-design brainstorm

Date: 2026-12-18. Build looked at: US V235, Canada V111 (branch `bond-model-check`, `npm run build`, opened over `file://` in Playwright Chromium). Read-only pass: nothing under `src/` was changed.

How to read this: each idea gives the problem (with a screenshot or `file:line`), the change, why it helps someone planning early retirement, a rough effort, and the risk under CLAUDE.md's rules. Within each group the ideas are ranked by value against effort, best first. "Snapshot" means `tests/snapshot_ui.js` baselines would need `npm run snapshot:update` (an intended behaviour change, said in the commit); every user-facing change also bumps the version badge and the README.

What was not checked: no real phone or touch device, no screen reader, no measured contrast ratios (contrast remarks are by eye), no Tight / Short plan state (the default example is Comfortable, so the moves card was never on screen), no print report, and the US claiming and plan-optimizer cards were seen only before a search ran.

## The design system as it stands

- **Tokens** (`src/shared/styles/styles.css:1-2`): one set of CSS variables for light and one for `[data-theme="dark"]`; ink / ink2 / muted / hint text, paper / card / surface backgrounds, blue (action), cyan, amber, red, green. Dark mode is complete and follows `prefers-color-scheme` on first load (`src/shared/ui/layout/theme.js:13`).
- **Type**: Inter falling back to the system font, base 16 px, but 33 distinct `font-size` values in the stylesheet, most between .66 and .86 rem. Uppercase letter-spaced labels are used for group titles, tile kickers and table headers.
- **Shape**: 13 distinct border radii (9 px and 999 px dominate; 5, 6, 7, 8, 10, 11, 12, 14, 16, 18 px also appear).
- **Components**: `.field` (label + 116 px input column, `styles.css:104`), `.range-field`, `.choice` segmented buttons, `details.group` sidebar sections with a summary line, `.callout` banners with a coloured left border, `.metric` dark tiles, `.result-card`, `.btn-card`, pill toggles (`.chart-view-toggle`, `.category-rail`), `.info-tip` + shared `#infoBubble`.
- **Charts**: hand-drawn canvas; colours are hex literals in the chart modules (`src/shared/ui/charts/chart-colors.js`, `projection-chart.js:127-132`, `monte-carlo-chart.js:113`), not the CSS tokens.
- **Markup debt**: 53 inline `style="…"` attributes in `src/us/index.html` and 9 in `src/canada/index.html`; every result-card `<summary>` repeats `style="cursor:pointer;font-weight:800;font-size:1.05rem;color:var(--ink2)"` (for example `src/us/index.html:291`, `:310`).

## Quick wins (CSS or copy only, under a day each)

### Q1. Fix the landing page's stale Canada copy
- **Status**: Done: UI quick wins (US V253, Canada V118).
- **Now**: `index.html:45-46` says "Federal + Ontario/BC taxes" and tags "Ontario & BC"; the Canada planner's province select lists ten provinces. Line 50 says "bond-ladder bucket strategy", which the planner itself calls a bond reserve. (`shots/landing-desk.png`)
- **Change**: "Federal + provincial tax (10 provinces)", tag "10 provinces", "bond reserve".
- **Why**: a Canadian outside Ontario or BC reads the landing page and leaves. This is the first trust signal on the hosted site.
- **Effort**: 10 minutes. **Risk**: none (the landing page has no badge; README unaffected).

### Q2. Round the chart axis ticks
- **Status**: Done: UI quick wins (US V253, Canada V118).
- **Now**: the y axis divides the range into equal parts (`src/shared/ui/charts/projection-chart.js:46`, `:58`), so labels read $1.2M / $2.3M / $3.5M / $4.6M / $5.8M, $44.5K / $89K / $133.4K / $177.9K / $222.4K on cash flow, and $869.9K / $245.1K / $69K on the log scale (`shots/us-desk-05-chart-0.png`, `-1.png`, `-3.png`). The x axis shows ages 48, 58, 67, 77, 86, 96, 105.
- **Change**: a "nice number" tick step (1 / 2 / 2.5 / 5 x 10^n) on linear axes, decade ticks ($10K, $100K, $1M, $10M) on log, and age ticks on multiples of 5 or 10.
- **Why**: people read a chart by its gridlines ("when do we cross $2M?"). Odd labels make every reading an interpolation.
- **Effort**: half a day (JS in the chart modules, not CSS; listed here because it is small and self-contained). **Risk**: snapshot baselines for every chart view change; the print report embeds the chart image. The same helper should serve the cash-flow and market-scenario mini charts so they do not drift.

### Q3. One colour rule for the historical success figure
- **Status**: Done: UI quick wins (US V253, Canada V118).
- **Now**: the same 87% is pink-red on the Historical view's tile (`shots/us-desk-05-chart-1.png`), amber on the "More results" tile (`shots/us-desk-09-card-moreResultsCard.png`), and the verdict card beside it says "Comfortable" with a green border.
- **Change**: one threshold function shared by both tiles and the verdict border (for example green at or above the Comfortable line, amber between, red below), with the thresholds stated in the tile's info bubble.
- **Why**: a red 87% next to a green "Comfortable" makes the person doubt both.
- **Effort**: 1-2 hours. **Risk**: snapshot; the thresholds must match the verdict's own rule (`inputs-and-ui.md`, "Dashboard tiles") or it creates a third opinion.

### Q4. Give the four headline tiles meaning instead of four arbitrary colours
- **Status**: Done: PR 2 of the UI series (US V255, Canada V120).
- **Now**: `.metric:nth-child(2..4)` are navy, teal and brown by position (`styles.css:135`); the brown "Investments last through" tile looks like a warning though it reports good news, and the tiles are about 170 px tall with two lines of content (`shots/us-desk-01-first.png`).
- **Change**: one neutral tile surface for all four; colour only the figure, and only when it carries status (green "Age 100+", amber or red when the money runs out). Tighten the padding so the four fit one row at 1440 px.
- **Why**: colour then says something, and the chart moves up roughly 180 px onto the first screen.
- **Effort**: 2-3 hours. **Risk**: snapshot; check the 1100 px and 520 px breakpoints (`styles.css:245-247`) and the withdrawal-rate input inside two tiles, which is a typed field with its own render path.

### Q5. Stop the "Current filing status" buttons wrapping to three lines
- **Status**: Done: PR 1 of the UI series (2026-12-19).
- **Now**: the MFJ / "Two single filers" choice sits in the 116 px input column, so the second button wraps to three lines (`shots/us-desk-06-dark-first.png`, lower left; `src/us/index.html:43`).
- **Change**: put this field in the block layout the income-type choice already uses (`style="display:block"` at `src/us/index.html:57`), preferably as a `.field-block` class.
- **Effort**: 15 minutes. **Risk**: snapshot only. Check 390 px width.

### Q6. Do not land on an empty sidebar when a category has only closed groups
- **Status**: Done: PR 1 of the UI series (2026-12-19); the input rail then replaced the category pills.
- **Now**: clicking "Advanced" shows one collapsed heading and a blank panel (`shots/us-desk-03-sidebar-advanced.png`).
- **Change**: when the active category filter leaves a single group, open it (or open every group in a category of three or fewer).
- **Why**: the pill reads as a navigation target; an empty result reads as broken.
- **Effort**: 1 hour (small JS in the category-rail code). **Risk**: `test_mobile_category_rail.js`; do not write the open state to the saved plan.

### Q7. Remove the duplicated verdict on the first screen
- **Status**: Done in part: PR 2 of the UI series (US V255, Canada V120): the status bar appears once the verdict has scrolled away (above 820 px), and the retire chip is restyled; folding the ages into the verdict heading was left out.
- **Now**: the status bar ("Comfortable · +$8K/yr room · 87% historical") and the verdict card's first line say the same thing 100 px apart, and "Retire at A 55 / B 55" is a third dark chip (`shots/us-desk-01-first.png`).
- **Change**: hide the status bar until the verdict card has scrolled out of view (an IntersectionObserver toggling a class; the bar keeps its sticky slot), and fold the retire ages into the verdict sentence's heading ("Comfortable · retire at 55 / 55").
- **Why**: about 70 px back at the top, and the bar gains meaning: it appears when the verdict is no longer visible.
- **Effort**: half a day. **Risk**: this is the sticky area. `--plan-status-h` feeds the sidebar's `top` and `max-height` (`styles.css:13`), so the bar should keep its height or the variable must be re-measured; verify with `page.mouse.wheel`, not `scrollTo` (testing checklist item 5). `test_plan_verdict.js` reads the bar.

### Q8. Shorten the first-run stack
- **Status**: Done in part: PR 2 of the UI series (US V255, Canada V120): one example-household card, the guidance card hidden until the first change; the verdict stays.
- **Now**: before any result a new visitor passes the disclaimer strip, the top bar with "Get started", the status bar, the "New here?" banner with a second "Get started", and the guidance card with five "Still the example value" lines (`shots/us-desk-01-first.png`). Three elements say "this is an example".
- **Change**: while the plan is still the untouched example, replace the verdict + guidance block with one "This is an example household" card (who they are in one line, a primary "Enter your numbers" button, "Import a scenario" as a link) and show the guidance list only after the first real edit or wizard run.
- **Why**: the first screen should answer "what is this and what do I do", not grade a household that is not theirs as "Comfortable".
- **Effort**: half a day (mostly markup and copy; the "untouched example" test already exists for the autosave gate). **Risk**: `test_guidance.js`, `test_plan_verdict.js`, snapshot. The Tier A trust copy must stay reachable.

### Q9. Wizard: a step indicator and a pinned footer
- **Status**: Done (US V266, Canada V131; the step bar and the close button pinned too in US V267, Canada V132).
- **Now**: "Step 1 of 3" is small grey text, and Back / Next sit at the end of a scrolling modal, off screen on step 1 at 1440x900 and on every step on a phone (`shots/us-desk-10-wizard-1.png`, `shots/us-phone-11-wizard-2.png`).
- **Change**: three labelled dots or a segmented bar at the top (Basics · Balances · Goals), and `position:sticky; bottom:0` on `.wizard-actions` with the card background.
- **Why**: people abandon forms whose length and exit they cannot see.
- **Effort**: 2 hours. **Risk**: sticky inside `#wizardModal` works because the modal itself is the scroller (`styles.css:241`, `overflow:auto`); check the on-screen keyboard on a phone (`--keyboard-inset` is already tracked for the review nav).

### Q10. Move the wizard's long spending help into an info bubble
- **Status**: Done (US V266, Canada V131).
- **Now**: "Annual household spending" carries a seven-line paragraph beside its input (`shots/us-desk-10-wizard-1.png`), against CLAUDE.md's own rule that a `<small>` is one line under about 70 characters.
- **Change**: one-line descriptor ("Everyday costs from your last 12 months; not rent, mortgage or premiums") plus an `.info-tip` with the rest.
- **Effort**: 30 minutes. **Risk**: follow the info-bubble rules exactly (`info-nw` span, `preventDefault` on the click); `test_info_tips.js`; field search reads `mainLabelText()`.

### Q11. Label the retirement markers so they do not sit on their own lines
- **Status**: Done (US V266, Canada V131).
- **Now**: "A retires" and "B retires" are drawn across the dashed lines and collide when the dates are close (`shots/us-desk-05-chart-0.png`); on a phone they overlap completely (`shots/us-phone-04-dashboard-full.png`).
- **Change**: draw each label to one side of its line with a card-coloured backing, stack them when within about 60 px, and merge to "Both retire" when equal.
- **Effort**: 2 hours. **Risk**: snapshot; three charts share `drawRetirementMarker`.

### Q12. Projection legend: say what the lines are, in order
- **Status**: Done (US V266, Canada V131).
- **Now**: the legend reads "Both +3 yrs", "Selected dates", "Both -3 yrs" in teal, blue and amber (`shots/us-desk-05-chart-0.png`); the selected plan is the middle item and the amber line that hits zero is not called out.
- **Change**: order as "Your plan (55 / 55)", "3 years later", "3 years earlier"; make the plan line heavier (it already is) and the other two dashed, so the three differ by more than hue. Label the line ends directly on wide screens.
- **Why**: colour-blind readers cannot tell teal from amber reliably at 2 px, and "Selected dates" is not the user's word for their plan.
- **Effort**: 2-3 hours. **Risk**: snapshot; legend text is also used in the expanded and print views.

### Q13. Replace the inline styles on result cards with classes
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: 53 inline styles in the US shell, 9 in Canada; the plan-optimizer and claiming cards are styled almost entirely inline (`src/us/index.html:291-335`), which is why the stylesheet needs `!important` overrides (`styles.css:186-190`).
- **Change**: `.card-summary`, `.card-lede`, `.card-actions`, `.card-note` classes; no visual change intended.
- **Why**: not user-visible by itself, but every later restyle (Q4, M3, M6) is cheaper and the two planners stop drifting.
- **Effort**: half a day. **Risk**: must be pixel-identical: leave the snapshot baselines untouched and treat any diff as a bug (checklist item 6). No badge bump if truly invisible.

### Q14. A small type and radius scale
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: 33 font sizes and 13 radii (see "design system" above). Sidebar descriptors are .72-.76 rem (about 11.5-12 px) in the hint grey.
- **Change**: define `--fs-1..6` and `--r-1..4` tokens and map the existing values onto the nearest step; raise the smallest step to .78 rem.
- **Why**: the audience skews 40-60 and reads long descriptors; 11.5 px grey text is the most common thing on the page.
- **Effort**: about a day done carefully. **Risk**: broad snapshot churn; slightly larger text can re-wrap labels, so re-run the 390 px overflow check on both planners and both tabs.

## Medium (layout or component changes)

### M1. Phone: collapse the top bar to one row
- **Status**: Done (US V261, Canada V126): one row and the ⋯ menu.
- **Now**: at 390 px the top bar wraps to four rows and takes about 215 px; with the status bar, banner and tabs the first input starts near y=530 of 844, and on the Dashboard tab the verdict starts at y=500 (`shots/us-phone-01-first.png`, `shots/us-phone-03-dashboard-first.png`). A collapse button exists but starts expanded.
- **Change**: one row: mark, title, Undo, and a "⋯" menu holding Dark, Print report, Export CSV, Reset and the dollar mode. "Get started" lives in the first-run banner only.
- **Why**: on a phone the planner's first screen is all controls and no plan.
- **Effort**: 1-2 days. **Risk**: `.topbar` is `position:relative` under 820 px (`styles.css:246`) and `--topbar-h` / `--mobile-sticky-h` feed sticky offsets: measure after the change and scroll-test with a real wheel or touch gesture. The undo panel has its own phone positioning (`styles.css:9`). Many root UI scripts click these buttons by id; keep the ids.

### M2. Phone: open on the Dashboard once the plan is the user's own
- **Status**: Done with the input rail (US V257, Canada V122): the phone always opens on the dashboard.
- **Now**: the phone always opens on Inputs (`src/us/index.html:30-31`), so a returning user sees the Scenarios group, not their verdict.
- **Change**: if the autosave holds a real plan, open on Dashboard; first-run stays on Inputs (or on the example card of Q8).
- **Effort**: 2 hours. **Risk**: tests that assume the Inputs tab at load on a phone viewport (`test_mobile_category_rail.js`).

### M3. Sidebar order and density: put the plan's core first
- **Status**: Done in part: the input rail's sections replaced the sidebar order. Open: the two partners side by side.
- **Now**: the sidebar opens with Scenarios (empty for a new user), then Tax filing status with a federal-rate what-if, before age, income or spending (`shots/us-desk-01-first.png`; `src/us/index.html:36-50`). A partner's block in Retirement contributions is eight controls, repeated for B (`src/us/index.html:79-94`).
- **Change**: (a) order the groups Timeline, Income, Spending, Assets, Housing, then tax and the rest; move Scenarios to the bottom or to the top bar next to Undo. (b) In two-partner groups, show A and B as two columns of one row at desktop width (label once, two inputs), which halves the height of Income, Contributions, Social Security and the pre-start block. (c) Move the federal-rate what-if into the Advanced category.
- **Why**: the fields that move the answer most (the guidance card's own ranking says ages, income, spending, balances) are currently below a what-if most people never touch.
- **Effort**: (a) and (c) half a day; (b) 2-3 days. **Risk**: (b) touches `.field`'s 116 px grid and `[data-partner-b]` hiding for single plans; the money fields keep `class="money"` and their parsing; field search, the review walk and "Go to the field" scroll to fields by id, so ids must not change. Group order is part of the print report and snapshot.

### M4. Show collapsed-group summaries as the navigation
- **Status**: Replaced by the input rail (one section shown at a time, US V257, Canada V122).
- **Now**: closed groups already carry a one-line state ("$100K each · 3%/yr growth", `shots/us-desk-03-sidebar-income.png`), but most groups start open, so the sidebar is one long scroll and the summaries are rarely seen.
- **Change**: start with only Timeline, Income, Spending and Assets open; everything else closed with its summary, and an "is-on" green dot for features that are active. Add "Expand all / Collapse all".
- **Why**: a closed sidebar that reads as a one-screen summary of the plan is both an overview and an index.
- **Effort**: 1 day. **Risk**: many root UI scripts type into fields in groups that are open today; a hidden element makes a Playwright action wait 30 s (CLAUDE.md, Commands), so the scripts need an "open all groups" helper first. Remember the open state per browser, not in the plan.

### M5. Year table: freeze the age columns and show the right-hand cut
- **Status**: Done in part: the frozen age column (partner A's for a couple) and the edge fade (US V273, Canada V133). Not built: the phone's compact columns with an "All columns" toggle.
- **Now**: "Selected retirement timeline" is wider than its card at 1440 px (the last header is cut at "LOA", `shots/us-desk-02-full.png`) and on a phone only three columns show with no hint that it scrolls (`shots/us-phone-04-dashboard-full.png`).
- **Change**: sticky first column(s) inside `.table-wrap`, a fade on the scrolling edge, and on phones a compact default (Age, Status, Total, Spending) with "All columns" as a toggle.
- **Why**: the table is where people check a specific year ("what do we have at 62?"); losing the age while scrolling sideways defeats it.
- **Effort**: 1 day. **Risk**: sticky columns need the scroller to be `.table-wrap` itself (it is: `overflow:auto`, `styles.css:236`) and an opaque cell background in both themes; the claiming grid already does this (`styles.css:235`). Verify with a real horizontal scroll gesture.

### M6. One card header pattern, with a status line when closed
- **Status**: Done: the tool shelf's state lines (US V258, Canada V123).
- **Now**: the analysis cards are bare `<details>` with a native triangle (`shots/us-desk-02-full.png`): "When to claim Social Security", "Plan optimizer", "Market scenario", "Cash flow diagram" give no hint of what is inside or whether anything is applied, while "More results" uses a different caret on the right.
- **Change**: a shared summary row: title, a one-line state on the right ("Claiming at 67 / 67 · best found: 70 / 67", "No plan applied", "Scenario off", "4 more figures"), and the same chevron as the sidebar groups.
- **Why**: the cards hold the planner's most valuable answers and currently look like footnotes.
- **Effort**: 1-2 days (the state strings exist for the sidebar groups; the cards need their own). **Risk**: some states come from deferred jobs (claiming search, optimizer): show them only once measured, and tests reading them need `__test_flushClaimSearch()` / `__test_flushRender()`.

### M7. Chart toolbar: fewer rows, clearer grouping
- **Status**: Done in part: Chart options folds the controls on the phone (US V261, Canada V126). Open: the desktop toolbar.
- **Now**: the chart card has a view toggle, a sub-toggle (±1 yr / ±3 yrs / CAGR), a log-scale box, an x-axis toggle under the chart, a two-column note, and on Monte Carlo a four-line explanation above the chart (`shots/us-desk-05-chart-2.png`). On a phone the controls take more height than the chart (`shots/us-phone-04-dashboard-full.png`).
- **Change**: keep the four views as tabs; move x-axis and log scale into a single "Options" popover; cut each view's lede to one sentence with the rest in an info bubble; drop the "Values shown in inflation-adjusted 2026 dollars" note in favour of a unit in the axis title ("2026 dollars").
- **Effort**: 1-2 days. **Risk**: the toolbar has expanded-mode and phone-collapsed rules with `!important` (`styles.css:186-229`); chart preferences are persisted; `test_cash_flow_chart.js` and others click these buttons.

### M8. Historical view: show the distribution, not the spaghetti
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: roughly 40 overlapping teal lines and a handful of red ones (`shots/us-desk-05-chart-1.png`); the eye cannot tell where most outcomes sit, and red against teal is the only failure cue.
- **Change**: draw survivors as a light band (10th-90th percentile) with the median, keep the failed paths as individual lines labelled by start year at their end ("1966", "1929"), dashed as well as red.
- **Why**: the question is "which years broke the plan and when did the money run out". The labels answer it without hovering, which matters on touch.
- **Effort**: 2 days. **Risk**: snapshot; the hover code (`chart-hover.js`) picks lines by start year.

### M9. Cash-flow chart palette and gap
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: eight series with blue wages, pink "from brokerage", purple "from traditional", green RMD, orange Social Security and a blue hatch (`shots/us-desk-05-chart-3.png`). Hue alone separates them, bars touch, and green/orange are a common confusion pair.
- **Change**: group by kind: earned income in one blue, guaranteed income (Social Security, pension) in a second hue, and all portfolio draws as tints of a third; 1-2 px gaps between bars; legend ordered as the stack is drawn. Validate the set for the common colour-vision deficiencies and in dark mode.
- **Why**: the story is "work, then the bridge from savings, then guaranteed income". Three families make that visible at a glance.
- **Effort**: 1 day. **Risk**: the Sankey uses its own related colours; change both or they disagree. Snapshot and the printed report.

### M10. Chart colours from the CSS tokens
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: chart hex literals live in JS (`chart-colors.js:7-20`, `projection-chart.js:127-132`, `monte-carlo-chart.js:113`) apart from the stylesheet tokens; the marker greys `#475569` / `#0e7490` are the same in both themes and are low-contrast in dark (`shots/us-desk-06-dark-first.png`).
- **Change**: read the series and marker colours from CSS custom properties once per theme change (`getComputedStyle`), with dark-mode values tuned separately.
- **Effort**: 1 day. **Risk**: a `ui/` module-level initializer that computes needs the `// load-time:` comment or must run in a wiring function (CLAUDE.md, "Initializers"); read the properties in the draw path or on theme change instead.

### M11. Make the "example value" markers quieter and more useful
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: each untouched field gets an amber dot, and some an "Estimated ✓" chip beside the label (`shots/us-desk-03-sidebar-income.png`); with 25 of 48 fields flagged the sidebar is dotted amber throughout, and amber is also the warning colour.
- **Change**: a per-group count in the summary ("3 example values"), a neutral outline on the input rather than a dot on the label, and a single "Confirm all in this group" action.
- **Effort**: 1 day. **Risk**: confirming an estimate is an undoable edit (`applyEdit`), so a group confirm must be one entry; `test_guidance.js` and the review walk depend on `.is-default`.

### M12. Market scenario card: lay the result beside the controls
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: the card is one tall column: controls, then "The market" chart, then "Your portfolio" chart, then the outcome sentence, then "Run this scenario" at the very bottom (`shots/us-desk-09-card-marketScenarioCard.png`); the market chart's y axis reads "47.3×" and "0.0×".
- **Change**: at desktop width, controls left and the two previews right, with the outcome sentence and the Run button pinned under the previews; nice ticks (Q2) and an index base of 1.0.
- **Effort**: 1-2 days. **Risk**: `.ms-fields` is an auto-fit grid that must still collapse to one column at 390 px; `test_market_scenario.js`.

## Bigger ideas (new visual features, onboarding, information architecture)

### B1. A "plan at a glance" timeline strip
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: the life events that define the plan (each retirement, the bridge years before 59½, Medicare at 65, Social Security or CPP/OAS start, mortgage payoff, RMD / RRIF start, a home purchase, the survivor year) are spread over sidebar fields and hint lines; the only visual trace is two dashed lines on the chart.
- **Change**: a horizontal age strip under the verdict with labelled markers and shaded phases (working, bridge, guaranteed income), sharing the chart's x scale; clicking a marker scrolls to its field.
- **Why**: early retirees plan in phases. Seeing "7 bridge years funded from the brokerage account, then Medicare, then Social Security at 67" is the mental model the rest of the page assumes.
- **Effort**: 3-5 days. **Risk**: a new shared `ui/charts/` module with country names through the seam (`#country/ui/seam-*`); must fit 390 px without horizontal overflow; it is a light-render panel, so it must not run anything expensive.

### B2. Account balances as a stacked area view
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: the projection chart shows total assets only; the split by account (taxable, traditional, Roth, bonds, cash, home equity) is in the milestone table.
- **Change**: a fifth chart view, "By account", stacked areas from the rows already computed.
- **Why**: it shows the Roth conversion ladder, the bond reserve build and spend-down, and the traditional balance shrinking before RMDs, which are the planner's distinctive features and today are numbers in a table.
- **Effort**: 3-4 days. **Risk**: palette shared with the cash-flow chart and Sankey (M9); the stale-dimming and deferred-render rules for a new view.

### B3. A tax and bracket view by year
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: taxes appear as one band in the cash-flow chart and columns in the CSV; the bracket the plan fills, the ACA line and the IRMAA tiers (US) or the OAS recovery threshold (Canada) are described in text.
- **Change**: per-year taxable income or MAGI as bars against horizontal threshold lines for the brackets and cliffs, with conversions as a distinct segment.
- **Why**: "am I under the ACA line in the bridge years, and how much room is left in the 12% bracket" is the core of early-retirement tax planning.
- **Effort**: about a week; US and Canada differ and must not be ported blindly (CLAUDE.md, "US vs. Canada"). **Risk**: it needs per-year figures the rows may not expose; read rows only, and any new engine output follows the run-context rules.

### B4. Side-by-side scenario comparison as a first-class view
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: saved scenarios produce a comparison table and overlay chart, reached from a sidebar group that shows "No saved scenarios yet" (`shots/us-desk-01-first.png`).
- **Change**: a "Compare" mode in the top bar: pick two or three scenarios, see their verdicts, headline tiles and lines side by side with differences highlighted, and a "Save this as…" prompt after a Try / Keep.
- **Why**: the real decision is rarely one plan; it is "55 against 57" or "rent against buy".
- **Effort**: 1-2 weeks. **Risk**: the comparison uses `withTemporaryState`; it must stay off the single write path for `state`.

### B5. A results-first onboarding flow
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: the wizard is a modal over a fully populated example dashboard (`shots/us-desk-10-wizard-1.png`); its result appears only after closing it.
- **Change**: a full-page first-run flow of the same three steps with a live mini verdict and a small chart on the right that update as each number is typed, ending on "Here is your plan" with the top three guidance items.
- **Why**: the moment a number the person typed moves the answer is the moment they trust the tool.
- **Effort**: 1-2 weeks. **Risk**: the wizard is one undo group (`beginGroup` / `endGroup`); a live preview must render through the scheduler, not write state on its own; `test_wizard_accounts.js`.

### B6. Dashboard sections with a small sticky nav
- **Status**: Done in part: the tool shelf (US V258, Canada V123) and the phone's Explore screen (US V262, Canada V127). Open: named sections.
- **Now**: the dashboard is a single column of twelve or so blocks; the analysis cards sit between the chart and the table (`shots/us-desk-02-full.png`).
- **Change**: three labelled sections, "Your plan" (verdict, tiles, chart, table), "Improve it" (moves, claiming, optimizer, conversions), "Stress it" (historical, Monte Carlo, market scenario), with anchor links in the status bar.
- **Effort**: 3-5 days. **Risk**: the status bar is sticky and its height feeds other offsets; anchors need `scroll-margin-top` as `#mainChartCard` has (`styles.css:12`).

### B7. A "what changed" delta after each edit
- **Status**: Open; on the roadmap (`docs/roadmap.md`, "Open work").
- **Now**: after an edit the status bar flashes "Updated just now" in green and panels dim briefly; the person has to remember the previous figure.
- **Change**: for a few seconds show the change on the verdict and tiles ("+$3K/yr room", "lasts 2 years longer"), using the undo history's before/after.
- **Why**: sensitivity is what people are exploring; showing it removes the need to remember.
- **Effort**: 3-4 days. **Risk**: the verdict and history figures arrive in the deferred pass and the 500 ms backtest; the delta must wait for them and tests need the flush hooks.

### B8. An accessible data table behind every chart
- **Status**: Done in part: the touch readout (US V263, Canada V128). Open: the table.
- **Now**: the charts are canvas with hover tooltips; there is no text alternative, and hover does not exist on touch.
- **Change**: a "Show as table" toggle per chart view, and a tap-to-pin tooltip on touch.
- **Effort**: 3-4 days. **Risk**: table width on phones (use M5's pattern).

## Cross-cutting notes

- **US and Canada consistency**: the two shells are visibly the same product (`shots/ca-desk-01-first.png` against `shots/us-desk-01-first.png`). Differences worth a look: the US has two analysis cards Canada lacks (expected); the US shell carries almost six times the inline styles (Q13); the first sidebar group differs ("Tax filing status" against "Province of residence"), which M3's reorder would align.
- **Dark mode** is in good shape; the weak points are the chart marker colours (M10) and the top disclaimer strip, which is a fixed brown in both themes (`.top-disclaimer`, `styles.css`).
- **Mobile width**: `scrollWidth > clientWidth` was `false` on both planners at 390x844 on first load. It was not re-measured after switching tabs or opening the wizard.
- **Trust and polish**: the disclaimer strip, "Runs entirely offline", the autosave note and the methodology card are all present. The cheapest trust gains are Q1 (stale landing copy), Q3 (one colour rule) and Q2 (round axes).

## Suggested order

Q1, Q5, Q3, Q2 (an afternoon and a day), then Q4 + Q7 + Q8 together as one "first screen" change, then M1 + M2 for phones, then M3 / M4 for the sidebar. Q13 before any of the medium items makes them cheaper.

## Screenshots

The screenshots were taken into a temporary folder (`shots/`) by a Playwright script and are not kept in the repo; the names below are the ones the ideas above cite. `us-` and `ca-` prefixes are the two planners; each name below exists for both unless marked.

Desktop (1440x900):
- `us-desk-01-first.png`, `ca-desk-01-first.png`: first screen
- `us-desk-02-full.png`, `ca-desk-02-full.png`: full page
- `*-desk-03-sidebar-income.png`, `-spending.png`, `-assets.png`, `-advanced.png`: sidebar filtered by category
- `*-desk-04-info-bubble.png`: an info bubble open
- `*-desk-05-chart-0.png` .. `-3.png`: chart card in Projection, Historical, Monte Carlo, Cash flow
- `*-desk-06-dark-first.png`, `*-desk-07-dark-full.png`: dark theme
- `*-desk-08-all-cards-open.png`: full page with every analysis card open
- `*-desk-09-card-moreResultsCard.png`, `-marketScenarioCard.png`, `-sankeyCard.png`, `-methodologyCard.png`; US only: `-claimingCard.png`, `-planOptimizerCard.png`
- `*-desk-10-wizard-1.png`, `-11-wizard-2.png`, `-12-wizard-3.png`: the setup wizard

Phone (390x844):
- `*-phone-01-first.png`, `*-phone-02-full.png`: Inputs tab
- `*-phone-03-dashboard-first.png`, `*-phone-04-dashboard-full.png`: Dashboard tab
- `*-phone-10-wizard-1.png` .. `-12-wizard-3.png`: the wizard

Landing page: `landing-desk.png`, `landing-phone.png`.

Not captured: the undo menu on a phone (the button was not clickable while the mobile header state hid it), the Tight / Short verdict with the moves card, the Sankey full-screen overlay, and the print report.
