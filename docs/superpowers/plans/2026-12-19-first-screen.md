# Plan: a shorter first screen (UI brainstorm Q4 + Q7 + Q8)

Date: 2026-12-19. Source: `docs/superpowers/specs/2026-12-18-ui-brainstorm.md`, ideas Q4, Q7 and Q8. One PR against `main`,
badges US V255 / Canada V120. Both planners: the code is shared (`src/shared/`); the shells change only where noted.

## Goal

At 1440x900 a first-time visitor sees what the tool is and what to do, the verdict once, and the four headline tiles in
one row, with the chart closer to the first screen. Nothing in the engine changes; no number on the page changes.

## Part 1 (Q4): neutral headline tiles, colour only on a status figure

**Now.** `.metric` (`src/shared/styles/styles.css:135`) is a dark tile (`var(--topbar-fg)`), and `.metric:nth-child(2..4)` are
navy, teal and brown by position. The brown "Investments last through" tile reads as a warning even when it reports age 100.
The tone classes `.positive` / `.warning` / `.negative` are pastel with `!important`, made for the dark surface. They are
used only on `.metric strong` figures: `#lastsTo` (US and Canada `ui/results/render.js`), `#dashHistSuccess`
(`plan-verdict.js`), `#histSuccessRate` / `#mcSuccessRate` (both `ui/charts/chart-view.js`, via `successTone`). The four
primary tiles go 2x2 when their row is under 1000 px wide (`headline-tiles.js`, a ResizeObserver), which at 1440 px (row
about 936 px) is always.

**Change (CSS only, plus the threshold).**
1. `.metric`: `background:var(--card); border:1px solid var(--line); color:var(--ink); padding:14px`. Remove the three
   `nth-child` backgrounds. Kicker `var(--muted)`, `small` `var(--muted)`, `.metric .info-tip` the normal info-tip colours,
   `.metric strong` `var(--ink2)`. Every `.metric` gets this, not only the four primary ones: the second row
   (`retireAssets.html`) and the chart's success cards (`chartRotateHint.html`) stay consistent with them.
2. Tone classes: replace the three global pastel rules with `.metric .positive{color:var(--green)}`,
   `.metric .warning{color:var(--amber-text)}`, `.metric .negative{color:var(--red)}`, no `!important` (`.metric .positive`,
   0-2-0, beats `.metric strong`, 0-1-1). Before deleting the global rules, grep `src/` once more for any other element
   given these classes (including template strings); keep a global rule only if one exists.
   Contrast: the figures are 1.25-1.8 rem bold (WCAG large text, 3:1): `#16a34a` on white is about 3.3:1, `#dc4c64` about
   4.0:1, `#9a5209` about 6:1; the dark theme's `--green` / `--red` / `--amber-text` on `--card` are lighter tones and
   pass too. Report the measured ratios in the PR.
3. The withdrawal-rate boxes (`.swr-input`, `.swr-field`, `.swr-row`) are styled for white-on-dark: restyle them as a normal
   field (`var(--field-bg)`, `var(--field-border)`, `var(--ink)`, focus outline `var(--blue)`). Their typed-field render path
   (`headline-tiles.js`) is untouched.
4. The retire chip (`#dashRetireChip`, `#12344d`) becomes the same neutral surface (border, `var(--card)`, ink text), so it
   is not the only dark box left. Folding the ages into the verdict heading (the rest of brainstorm Q7) is **not** in this
   PR: the verdict word is read by several tests and it is a separate copy decision.
5. One row of four: lower the `two-col` threshold in `headline-tiles.js` from 1000 to the narrowest row width at which no
   primary tile overflows (no `strong` with `scrollWidth > clientWidth`, the swr row wraps rather than overflowing). Find it by
   measurement in Playwright with the example plan and with a plan whose figures are long ("$10.2M", "Age 100+" and
   "Runs out at 61"); expect about 860 px. At 1440x900 the four tiles are then in one row; at 1100 px and below they stay
   2x2, at 520 px and below one column, as now.

## Part 2 (Q7): the status bar appears only once the verdict has scrolled away (desktop)

**Now.** `#planStatusBar` (both shells, in `<main>` above `#firstRunBanner` and `#workspace`) is sticky at
`top:var(--topbar-h)`, takes about 62 px of flow plus a 16 px margin, and repeats the verdict about 100 px above it.
`--plan-status-h` (its `offsetHeight`, `syncPlanStatusOffsets()` in `layout-metrics.js`) feeds the sidebar's sticky `top`
and height, `#mainChartCard` and `.metrics` `scroll-margin-top`, and on mobile the tabs' sticky `top`.

**Change, above 820 px only.** Mobile keeps today's bar: on the phone the bar and the tabs are one sticky header, the Inputs
tab never shows the verdict, and PR 3 of this series reworks the phone top anyway.
1. The bar takes no flow space: `margin-bottom:calc(-1 * var(--plan-status-h,0px))` in a `min-width:821px` rule, so
   `#firstRunBanner` / `#workspace` start where the bar starts. It stays `position:sticky` at the same `top`.
2. The bar covers the content column only, not the sidebar: `margin-left:var(--status-left,0px); width:var(--status-w,100%)`
   (min-width 821px), where `--status-left` is `.content`'s left edge minus `main`'s content-box left edge and `--status-w`
   is `.content`'s width (`.content` has `max-width:1400px`, so on wide windows it is narrower than its track). Measured by
   a ResizeObserver on `.content` (it follows the sidebar's collapse transition) and in the existing `resize` listener
   (`layout-listeners.js`; a padding change can move `.content` without resizing it). Wired in `wirePlanStatusBar()`.
3. So the sidebar no longer needs to clear the bar: above 820 px, `.panel`'s sticky `top`, its fallback `max-height`
   (`styles.css:14`) and its fallback `height` (`styles.css:90`) drop `--plan-status-h` (`calc(var(--topbar-h) + 22px)`), and the panel lines up with the content column at scroll 0 as
   it does today when no bar sits above it. `syncPanelMaxHeight()` already reads the panel's live top. Mobile rules, and
   the other `--plan-status-h` users (`#mainChartCard` and `.metrics` `scroll-margin-top`, which the bar can cover), are
   unchanged. `--plan-status-h` is measured as today (`visibility:hidden` keeps `offsetHeight`).
4. Hidden while the verdict is in view: a class `verdict-in-view` on the bar sets `visibility:hidden; opacity:0;
   transition:opacity .2s, visibility 0s linear .2s` (shown: `transition:opacity .2s`), so it fades both ways.
   `visibility:hidden` takes the button out of the tab order and the accessibility tree and blocks clicks.
5. The rule, by an IntersectionObserver on `#planVerdict` in `plan-status-bar.js` (`wireStatusBarObserver()`, or inside
   `wirePlanStatusBar()`), `rootMargin` top `-(topbarH + barH)px`, rebuilt on resize and when `syncTopbarHeight()` changes
   the top bar's height: the bar is hidden only when the window is wider than 820 px and the verdict intersects that
   root. A layout change above the verdict (the first-run card dismissed, the market-scenario or move-preview banner, the
   verdict folding, the top bar wrapping) fires the observer without a scroll. At 820 px and below, or when `#planVerdict`
   has no box (no intersection), the bar shows. Since the bar takes no flow space, showing it moves nothing: no flip-flop.
   No module-level DOM reads (CLAUDE.md load-time rule); nothing added to the light render.
6. The bar's click (scroll to the tiles and flash them) and the "Updated just now" pulse are unchanged.
7. Print needs nothing: `@media print{.app{display:none}}` already hides it.

## Part 3 (Q8): one "example household" card on a first visit

**Now.** A first visit (no saved plan, `hasPersonalizedData === false` in `saved-plan.js`) shows the "New here?" banner
(`#firstRunBanner`, above `#workspace`, full width) with a second "Get started", and the guidance card's "Fill these in
next" lists five rows saying "Still the example value: enter yours." The banner goes away on the first sidebar `input` /
`change`, the wizard, an import or a goal chip (`dismissFirstRunBanner()`), which also lifts the autosave gate.

**Change.**
1. Keep `#firstRunBanner` where it is (above `#workspace`, so it shows on the phone's Inputs tab too, where `.content` is
   `display:none`), with its id and its two button ids, so `dismissFirstRunBanner()` and its wiring keep working. New copy:
   **This is an example household**, not your numbers: *who*. Then a primary button **Enter your numbers** (the existing
   `#firstRunGetStartedBtn`: dismiss + open the wizard) and a link button **import a saved scenario**
   (`#firstRunImportBtn`). Style: the `.callout` with the blue left rule, the start button a filled `--blue` button.
2. *Who* is one line built from the inputs as typed (not dollar-mode display values) when the banner is wired, after
   `loadSavedState()`, inside the wiring function, shared code; the same field names exist with the same defaults in both
   countries (`singlePerson`, `ageA`, `ageB`, `incomeA`, `incomeB`, `spending`, `retireAgeA`, `retireAgeB`):
   "a couple aged 48 and 43 earning $100K each, spending $60K a year, both retiring at 55" (single: "one person aged 48
   earning $100K, spending $60K a year, retiring at 55"; different incomes "earning $100K and $80K"; different retire ages
   "retiring at 55 and 57", formatted as `render.js` formats a fractional retirement age). `compact()` for money.
3. While the card shows, the guidance card is hidden: a class `example-mode` on `#workspace`, added at start-up when the
   banner is shown and removed by `dismissFirstRunBanner()`; CSS `#workspace.example-mode #guidanceCard{display:none}`.
   The goal chips (inside the guidance card) are then reachable only through the wizard until the first edit. The guidance
   jobs still run (deferred, timer-sliced).
4. The verdict stays: with the card above it, it reads as the example's verdict and shows what the tool produces. The
   brainstorm proposed replacing it too; the owner can ask for that later.
5. **What ends example mode.** Today: a sidebar `input` / `change`, the wizard opened from the banner, an import or scenario
   load, a goal chip, and a few buttons that call `dismissFirstRunBanner()` themselves (claiming Apply, estimate and
   unusual-warning ticks, Keep on a previewed move, the fed-rate and Social Security cut buttons). Many recorded edits do
   not: about 13 click-only sidebar buttons (housing, bond start, pension, US filing status, contribution type, withdrawal
   timing, bond buying, the bond-defaults note, list add / remove), the withdrawal-rate box, the MCP tool, the US plan card's
   Apply and Clear. So one mechanism covers them all: `wireFirstRunBanner()` subscribes with `onHistoryChange`
   (`src/shared/core/edits.js`) and dismisses on the first event with `kind === 'record'` whose `label` is not Reset's
   (`reset-plan.js` exports its label as a constant, `RESET_LABEL = 'Reset to example data'`, used by its `applyEdit`), then
   unsubscribes (the function `onHistoryChange` returns). `undo`, `redo`, `clear` and `restore` are not edits. Start-up
   records nothing (`swapState`; the estimate prunes are `record:false`). Reset must not end it: ending example mode lifts
   the autosave gate, which would save the untouched example (the bug `saved-plan.js` warns about). Also the wizard's Done
   (`wizard.js`) calls `dismissFirstRunBanner()`: it scrolls to the guidance card, and opened from the top bar's button with
   nothing changed it records nothing.
6. The trust copy (`beforeYouRely.html`, `methodAssumptions.html`) is untouched and stays reachable.

## Tests

- New root script `test_first_screen.js` (both planners, exits 1 on a failure):
  - 1440x900, first visit: the example card is shown, its *who* line names the example ages; `#guidanceCard` is not
    displayed; the four primary tiles are in one row (equal `top`), no tile figure overflows; the tiles' background is the
    card colour, `#lastsTo` is green and a non-status figure is not coloured.
  - Status bar: at the top it is `visibility:hidden`, and `.panel`'s top equals `.content`'s top (±1 px); scroll with
    `page.mouse.wheel` until `#planVerdict` is behind the bar: the bar is visible, its top equals the top bar's bottom
    (±1 px), its left edge equals `.content`'s left (±1 px), it does not overlap `.panel`; the panel's top did not change
    when the bar appeared (stuck); wheel back to the top: hidden again. Clicking it still scrolls to the tiles.
  - Sidebar collapsed (`#sidebarCollapseBtn`): after the transition the bar's left follows `.content`.
  - Bar width: its right edge equals `.content`'s right edge (±1 px) at 1440 px and at 2000 px.
  - Ending example mode through recorded paths that had no dismiss before, each on a fresh page: a click-only sidebar
    button (a housing button), and the withdrawal-rate box (type, then `change`): card hidden, guidance card shown. Reset
    on a first visit (`page.on('dialog', d => d.accept())`): card still shown, and the planner's localStorage key is
    still absent.
  - 1100 px: tiles 2x2; 390x844: the card is visible on the Inputs tab, the bar is visible at the top (mobile unchanged), no
    horizontal overflow, tiles one column.
  - Dark theme: tiles use the dark card colour, no figure has an old pastel colour.
- `__test_editState` is `record:false` and does not end example mode (unchanged). Known breakage to fix:
  `test_guidance.js` (clicks a goal chip in the hidden card on a fresh page, `:102`; its first-run row checks `:65-91`):
  end example mode first through the banner's real path, keeping its "Still the example value" checks meaningful;
  `test_spending_and_fi_widgets.js:148` (the chip's `rgb(18, 52, 77)`) and `:171` (`colsAt(1400) === 2` becomes 4, with
  its comment and `headline-tiles.js:9-15`). Then the full `npm run test:ui`, fixing any other script that read the
  guidance card visibly on a fresh page.
- `npm run analyze` (new exports), then `npm test`. Fresh-page snapshot text hashes move with the new copy (intended; say
  so in the commit).

## Docs

- README feature list: the example-household card, the bar that appears once the verdict scrolls away (desktop).
- `docs/architecture/inputs-and-ui.md`: the status bar section (above 820 px: no flow space, over the content column only,
  `--status-left`, the panel's `top` without `--plan-status-h`, the observer and why it cannot flip-flop); the first-run
  section (the card's copy, `example-mode`, the full list of what ends it and why Reset does not).
- Mark Q4, Q7 (partly: the chip fold left) and Q8 as done in the brainstorm file.

## Screenshots

Before and after at 1440x900 (first screen, light and dark), 1100 px, and 390x844, plus one scrolled frame with the bar
shown; sent to the owner and listed in the PR.

## Out of scope

The retire-age fold into the verdict heading; hiding the verdict on a first visit; the phone top bar (PR 3); any change to
the guidance card's content.
