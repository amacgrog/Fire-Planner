# Phone first screen, PR A: the declutter — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a phone (820 px and under) the verdict is the first thing on the dashboard and the main chart card starts on the
first screen: a one-row top bar with a ⋯ menu, a status bar that hides while the verdict shows, the retire ages folded into
the verdict, the goal chips moved into a pop-up, "Fill these in next" folded to one line, 2×2 compact metric tiles and the
chart's secondary controls behind "Chart options". Above 820 px nothing changes.

**Architecture:** Mostly markup and CSS (one appended `@media(max-width:820px)` block at the end of `styles.css`, so it
wins over the older 520 px rules by source order), plus four small behaviours: the ⋯ menu (new
`src/shared/ui/layout/topbar-menu.js`), the goals pop-up (new `src/shared/ui/results/goals-dialog.js`), the tile and
guidance-list taps (in their own modules), and a tiny shared helper for "phone only" toggles (new
`src/shared/ui/layout/phone-only.js`). No engine, `state`, undo or autosave change; every open state is UI state.

**Tech Stack:** plain ES modules under `src/`, esbuild, Playwright root scripts.

**Spec:** `docs/superpowers/specs/2026-12-20-phone-first-screen-design.md` (PR A: A1-A8, Tests, Docs, and the owner's answers
at the end: phone only, retire ages in the verdict, the chart subtitle one line with a tap for the rest). PR B (Explore) is
not in this plan. Background: `docs/architecture/inputs-and-ui.md` ("The phone's screens", "The first screen", "Dashboard
tiles and the safe withdrawal rate", "Goal answers and moves"), and the previous phone plan
`docs/superpowers/plans/2026-12-20-mobile-cleanup.md` (`syncPhoneBar`, `--phone-bar-h`, the section bar).

**Status:** plan only, to be reviewed on Opus before it is built.

---

## Owner questions

None block the plan. The decisions the design left open, or where the plan departs from its letter, are listed under
"Decisions" below with a one-line reason each; the owner may overrule any of them at review.

## Measured before (main 3752b1e2 + the design commits, US V260 / Canada V125, Chromium on Windows, built with `node scripts/build.js`)

The dashboard at scroll 0 after one edit (spending −1000 through the field's own `input` and `change` events, which ends
example mode and keeps both example households "Comfortable", so no moves card), verdict expanded, no goal chosen. Top / height in px.

| Element | US 390×844 | Canada 390×844 | US 320×640 |
|---|---|---|---|
| Disclaimer strip | 0 / 27 | 0 / 27 | 0 / 27 |
| Top bar (`.topbar`) | 27 / 212 | 27 / 212 | 27 / 212 |
| Status bar (with "Updated just now") | 263 / 63, visible | 263 / 63 | 263 / 80 |
| Verdict / `#planVerdictWord` top | 334 / 149, word 347 | 334 / 149, word 347 | 351 / 169, word 364 |
| Retire-at chip, own row | 495 / 61 | 495 / 61 | 532 / 61 |
| Guidance card (chips / head / list) | 568 / 582 (237 / 41 / 209) | 568 / 547 (202 / 41 / 209) | 605 / 582 |
| Metric tiles, one column (each) | 1162 / 549 (102) | 1127 / 549 | 1198 / 549 |
| More results | 1723 / 56 | 1688 / 56 | 1759 / 56 |
| `#mainChartCard` | **1791** / 783 | **1757** / 783 | 1828 / 875 |
| Card top to canvas (`.chart-wrap`) | 348 | 348 | 408 |

`main` has 24 px top padding at 820 px and under; the status bar has an 8 px bottom margin there. With +1000 instead of −1000
the Canada household is no longer Comfortable and shows a 140 px moves card (chart card 1908), so the tests use −1000.

## Estimated after (US 390×844, cumulative)

| After task | `#planVerdictWord` top | `#mainChartCard` top |
|---|---|---|
| Before | 347 | 1791 |
| 1. One-row top bar (212 → 48) | 183 | 1627 |
| 2. Status bar no flow space (−71), dashboard `main` top padding 24 → 10, chip row gone (−73), retire line (+20) | 98 | 1489 |
| 3. Goals pop-up (chips −247, "Goals ✎" row +50) | 98 | 1292 |
| 4. "Fill these in next" one line (335 → about 48) | 98 | 1005 |
| 5. Tiles 2×2 compact (549 → about 166) | 98 | about 622 |
| 6. Chart options (card head above the canvas 348 → about 200) | 98 | about 622 |

The target (spec): `#planVerdictWord` top ≤ 110 at 390×844 and 320×640, `#mainChartCard` top < `innerHeight` at 390×844.

## Decisions (the design left these to the plan, or the plan departs from its letter)

- **A1, how the buttons move into the menu:** `.topbar-actions` itself is the menu on the phone, and the only element that
  moves is `#undoDd`: `topbar-menu.js` moves it out to the bar (before `#topbarMoreBtn`) when the 820 px query matches and
  back before `#resetBtn` when it stops matching. Why: one element moves, every other id stays in its parent, and a desktop
  load never touches the DOM (a `display:contents` wrapper cannot hold the five buttons without moving Undo in the tab order).
- **A1, roles:** `role="menu"` / `menuitem` / `menuitemradio` are set by script on the phone only and removed above 820 px,
  so the desktop's accessibility tree is unchanged.
- **A2, the grid:** the status bar is inside `<main>`, which the grid screen hides; it does not show on the grid today and
  still will not (the design's "On the grid it shows too" does not hold; nothing to change).
- **A2, where the bar takes no flow space:** the dashboard screen only. On a section screen the verdict is not displayed, the
  bar shows, and the sticky section header sits under it in flow as today.
- **A3, the text:** "Retire at 55 · 53" (couple, A then B) / "Retire at 55" (single), from the same state the chip reads; it
  stays visible when the verdict is collapsed (it is part of the headline).
- **A4, "Goals ✎" placement:** its own one-line row (`#goalsEditRow`) directly above `#goalAnswers`, not inside the box: the
  answers' painter replaces the box's children on every paint. One button, two labels ("Pick your goals ✎" with no goal
  chosen, "Goals ✎" with one or more). Hidden in example mode, as the chips are today (the guidance card is hidden there).
- **A4, the chips:** the one chip box `#guidanceGoals` moves into the pop-up while it is open and back into the card on close
  (the chip listener moves from the card onto the box). One writer (`setGoal`), one painter (`paintChips`), one set of chips.
- **A5, A6, A7, the tap targets:** the focusable control is a part, not the whole: `#guidanceHeadText` (a new span around
  "Fill these in next (N of M estimated)"), each tile's `.kicker`, and `#chartSub`. On the phone only they get
  `role="button"`, `tabindex="0"`, `aria-expanded` and Enter/Space (`phoneToggle`); a tap anywhere on the tile still toggles
  it (the open detail, with the rate input, is outside the tile: below). Why: keep the focusable control the label a screen
  reader announces, and the tile free of nested controls.
- **A6, the short kickers:** a `data-short` attribute on each `.kicker`, shown on the phone by `::before`
  (`content: attr(data-short) / ""`, after a plain `content: attr(data-short)` fallback) while the kicker's own text is
  `font-size:0`. Why: the kicker's `textContent` and accessible name stay the full text (tests read it), and no second copy of
  the text is in the DOM.
- **A6, the figure line:** the share saved shows as the sub line's first part ("23% funded", a new `#fiNumberFunded` /
  `#fireNumberFunded` span) under the figure, not on the figure's line: `#fiNumber`'s text stays the figure alone (tests parse it).
- **A7, the toggle:** a second, labelled button `#chartOptionsBtn` ("Chart options ▾" / "▴") inside `#chartToolbar` right
  after `#chartGroupRow`, shown on the phone outside the expanded view; it drives the same `chartToolbarCollapsed` through
  `setChartToolbarCollapsed`. `#chartToolbarToggleBtn` (the chevron) stays where it is for the expanded view at every width.
  Why: moving the chevron would move it in the desktop's expanded view too. The phone default (collapsed) is applied at
  start-up and when the expanded view closes; it is never saved and `chart-prefs.js`'s default stays `false`.
- **Docs:** the design names `docs/reference.md`'s C3 row, but C3 is `#changeAssumptionsBtn` (already closed by the clean-up
  PR). The row PR A answers is **C12** ("The phone's wrapping top bar (M1) … Not in this PR; the top bar is untouched").
- **The disclaimer strip at 320 px:** its horizontal padding drops to 8 px at 360 px and under, so on Ubuntu's wider font it
  stays one line (its text is unchanged; A8): 304 px for a 43-character line that is about 272-297 px in DejaVu Sans at
  .72rem. Check 7.1 asserts the strip is one line on its own, so a wrap fails with its own message, not as a verdict a few px low.
- **The title in one line:** each h1's name is wrapped in `<span class="brand-name">` (the badge span stays its sibling, the
  space between them kept, so the h1's `textContent` and the desktop rendering are unchanged); on the phone the h1 is a
  one-line flex row, the name ellipsizes and the badge never does. With every row of the bar a fixed height (the 44 px ⋯ sets
  it), the verdict word's top at 390 and at 320 is 27 + 48 + 10 + 13 = 98: the 12 px under the 110 target come from fixed
  heights, not from text that may wrap.
- **A6, the open detail (owner's ruling at review: the four tiles never move or reorder):** a tap opens a full-width detail row,
  `#metricDetail` (built by the script on open, removed on close: no markup), placed directly after the
  tapped tile's row (after the second tile for row 1, after the fourth for row 2); the open tile's detail children (its
  `small`s and `.swr-row`, the real input with its listeners) move into it, and back into the tile (in their original order,
  after the `strong`) on close. The tiles stay in their cells; the grid's auto placement puts the detail between the rows; the
  tab order runs tile, tile, detail. Why: a tile spanning both columns would leave a hole or, with `dense`, reorder the tiles.
- **Returning to the dashboard from a section:** the bar's `verdict-in-view` is stale there (the verdict was not displayed), so
  `plan-status-bar.js` sets it at once, with transitions off for that frame, when `phone-screen-change` reports the dashboard;
  the observer corrects it within a frame if the verdict is in fact out of view. No flash over the verdict.
- **B1 at review (the Undo panel):** not reproduced at 520 px and under, where `styles.css:9` already makes `.undo-panel`
  `position:fixed` 12 px from both edges (measured with Undo moved to the bar: 12 / 308 at 320, 12 / 363 at 375); between 521 and
  820 px it is anchored to `.topbar` anyway (Task 1), and check 1.9 pins 320, 360, 375, 600 and 768.

## Global Constraints

- Phone means `max-width:820px`. Above 820 px the behaviour, the tab order, the roles and the layout are byte-identical:
  every new element is `display:none` there by CSS (no `hidden` attribute, so `tests/snapshot_ui.js`'s `domMap()` hidden list
  does not change), and every new attribute is set by script only while the query matches.
- Every existing id is kept, one element per id; no listener is rebound (a moved element keeps its listeners).
- No `state` field is added. The open states (the ⋯ menu, the pop-up, a tile, the guidance list, the subtitle, Chart options)
  are UI state; Chart options' phone default is not saved.
- Touch targets this PR adds: at least 44 px for ⋯, at least 38 px for the rest (the menu items 44 px).
- Widths checked: 320, 360, 375, 390 (844 tall; 640 for the 320 verdict check), the phone's middle range 600×844 and
  768×1024, a phone on its side 667×375, and 1280×900; both planners everywhere. `html`/`body` are `overflow-x:clip`, so
  every width check also asserts the edges of the controls that can be pushed out (`inside(...)`), not only `scrollWidth`.
- Docs: each task updates the docs its change affects in its own commit (CLAUDE.md: the same commit); the badges stay in Task 7.
- Root UI scripts wait on conditions (`waitForFunction`, locator waits), never fixed times; no assertion depends on a few px
  of slack (CI is Ubuntu, whose fonts are wider). Containment is asserted as edges (`right <= innerWidth`), not exact widths.
- Never commit real personal financial figures (public repo): the tests use the example households and edits of them.
- Version badges: the next free numbers at build time (main is US V260 / Canada V125 now: so US V261 / Canada V126 unless
  taken), both planners, in Task 7.
- Implementers on Sonnet or Opus, never Fable; every review on Opus.
- The engine, the undo history and `applyEdit` are untouched; the only writes are the existing ones (`setGoal`, the rate box).

## Review Focus

1. **The status bar's observer on the phone.** The bar used to sit in flow; now it takes no space on the dashboard and its
   root margin must be the bar's height alone (the phone's top bar is `position:relative`, not stuck). A margin that still
   counts the top bar, or a bar that still takes space, flips `.verdict-in-view` back and forth at the verdict's edge.
   Pinned in Task 2 (check 2.4: no flip over 30 frames at the edge; 2.2: the margin equals the bar's negative height).
2. **The phone's middle and short widths** (360, 600, 768, and 667×375 on its side): a tablet or a large phone still gets the
   phone layout. The one-line chart subtitle can push the expand button off a flex row there, the Undo panel must stay inside
   the window, and the ⋯ menu must fit above "Edit inputs" on a 375 px tall screen. Pinned in Tasks 1 and 6 (checks 1.9,
   1.10, 6.8) and 7.2.
3. **The ⋯ menu across a phone-screen change and the back gesture.** The back gesture changes the screen with no click, so
   no outside tap closes the menu. Pinned in Task 1 (check 1.4, via `__test_phoneScreen`, which goes through
   `showPhoneScreen` and its new `phone-screen-change` event).
4. **A tap inside an open tile** (the rate input, its info button) must not close it, and a typed rate must reach the tile's
   figure. Pinned in Task 5 (check 5.3).
5. **The goals pop-up while a market scenario locks the chips.** Every chip is disabled, so the focus trap has only ×; a click
   changes nothing. Pinned in Task 3 (check 3.5).

Also pinned, lower risk: crossing 820 px with the menu, the pop-up or a tile open gives the desktop back its exact DOM order,
roles and chips (checks 1.7, 3.8, 5.7).

---

## Files

- Create: `src/shared/ui/layout/phone-only.js`, `src/shared/ui/layout/topbar-menu.js`, `src/shared/ui/results/goals-dialog.js`,
  `src/shared/partials/goalsDialog.html` (the build reads every file in the partials folder), `test_phone_first_screen.js`
- Modify: `src/us/index.html`, `src/canada/index.html` (top bar, verdict, goals row, guidance head, chart sub-line stays,
  include `goalsDialog`, badges), `src/shared/partials/retireAssets.html`, `src/shared/partials/chartRotateHint.html`
- Modify: `src/shared/styles/styles.css` (one appended phone block; edits at lines 188-214 and 240)
- Modify: `src/shared/ui/layout/mobile-view.js` (the `phone-screen-change` event), `src/shared/ui/results/plan-status-bar.js`
  (the root margin), `src/shared/ui/results/guidance.js`, `src/shared/ui/results/headline-tiles.js`,
  `src/shared/ui/charts/chart-toolbar.js`, `src/us/ui/results/render.js`, `src/canada/ui/results/render.js`,
  `src/us/main.js`, `src/canada/main.js`
- Modify (retargets): `test_bond_reserve.js`, `test_phone_inputs.js`, `test_guidance.js`, `test_first_screen.js`,
  `test_cash_flow_chart.js`; `tests/ui_scripts.js` (`SHOW_ALL_OFF`)
- Modify (docs): `docs/architecture/inputs-and-ui.md`, `docs/architecture/test-inventory.md`, `README.md`, `docs/reference.md`
  (row C12), `docs/superpowers/inventory/*` (`npm run analyze`)

## The test script (`test_phone_first_screen.js`), shared by every task

Task 1 creates it; each later task adds its numbered checks. Both planners for every check. It goes in `SHOW_ALL_OFF`
(`tests/ui_scripts.js:25`): it tests the real first visit. It is not in `HOLD_OFF`, so it calls `__test_flushGuidance()`
after `__test_flushRender()` before reading the guidance card, the answers or the chips. A single run is
`npm run build && node test_phone_first_screen.js`. Helpers (Task 1), modelled on `test_phone_inputs.js`:

- `ok(desc, cond, detail)` — counts and prints; the script exits 1 when any failed.
- `openPhone(browser, file, viewport = { width: 390, height: 844 }, { acceptDownloads } = {})` → `{ context, page, errors }`:
  a fresh context (empty localStorage), `pageerror` collected, waits for `window.__test_flushRender`.
- `endExample(page)` — spending −1000 through `#spending`'s own `input` and `change` events, then `__test_flushRender()`,
  `__test_flushGuidance()`, `scrollTo(0, 0)`, `settle(page)`. Leaves the page on the dashboard (no screen change: a first
  visit without the show-all global starts there).
- `settle(page)` and `until(page, fn, arg)` — copied from `test_phone_inputs.js` (lines 57-72).
- `shown(page, sel)` — `checkVisibility()`; `rect(page, sel)`; `overflow(page)` — `scrollWidth > clientWidth`;
  `inside(page, sel)` — the element's rect has `left >= 0 && right <= innerWidth`.

---

### Task 1: The top bar in one row, and the ⋯ menu (A1)

**Files:** both shells (lines 16-21: the top bar), `styles.css` (appended block; line 240's `.save-status` hide moves to the
phone block), create `phone-only.js` and `topbar-menu.js`, `mobile-view.js` (`showPhoneScreen`, lines 36-64), both `main.js`
(call `wireTopbarMenu()` right after `wireUndoButton()`: US line 110, Canada 86), `src/shared/ui/wizard.js` (the opener and
the focus return, lines 23-29 and 77), `test_phone_first_screen.js`,
`tests/ui_scripts.js`, `test_bond_reserve.js`, `test_phone_inputs.js`.

**Interfaces:**
- Produces `src/shared/ui/layout/phone-only.js` (line 1: `// The phone's 820 px query and the phone-only toggles (a role, a tab stop and aria-expanded at 820 px and under only)`):
  - `export const PHONE_QUERY = '(max-width:820px)'`
  - `export function isPhone(): boolean` — `window.matchMedia(PHONE_QUERY).matches`.
  - `export function onPhoneChange(fn: (phone: boolean) => void): void` — adds one `change` listener on a
    `matchMedia(PHONE_QUERY)` list made inside the call (no module-level initializer, so no load-time comment).
  - Task 4 adds `phoneToggle` and `setToggleExpanded` here.
- Produces `src/shared/ui/layout/topbar-menu.js` (line 1: `// The phone's one-row top bar: the ⋯ menu that holds the top bar's buttons, and Undo kept in the bar`):
  `export function wireTopbarMenu(): void`. Internal: `place(phone)` (moves `#undoDd`, sets or removes the roles, closes the
  menu), `setMenuOpen(open, { focus })`, `menuItems()` (the displayed buttons inside `.topbar-actions` but `#dollarModeBtn`,
  sorted by their rect's top: the visual order, which CSS `order` makes differ from the DOM's).
- Produces in `mobile-view.js`: `showPhoneScreen` dispatches `document.dispatchEvent(new CustomEvent('phone-screen-change',
  { detail: { screen, from } }))` once the screen changed (after `data-phone-screen` is written, in both the phone and the
  `!phone()` branch). PR B listens to it too.

Markup (both shells): `<button type="button" class="topbar-more-btn" id="topbarMoreBtn" aria-haspopup="menu"
aria-expanded="false" aria-controls="topbarActions" aria-label="More">⋯</button>` as the last child of `<header
class="topbar">`, after `.topbar-actions`; `.topbar-actions` gets `id="topbarActions"`; each h1's name is wrapped:
`<h1><span class="brand-name">FIRE Planner</span> <span style="…">V260</span></h1>` (Canada `FIRE Planner · Canada`).
Nothing else moves in the markup.

Behaviour (`wireTopbarMenu`):
- `place(phone)` runs at wiring and on every `onPhoneChange`, and acts **only when the placement changes**: a module-level
  `let placedPhone = false` (the markup is the desktop placement), so a desktop load touches no node and no attribute. Into
  the phone: `topbarMoreBtn.before(undoDd)`; `.topbar-actions` `role="menu"`, `aria-label="More"`; `#wizardBtn`,
  `#themeToggleBtn`, `#printReportBtn`, `#exportCsvBtn`, `#resetBtn` `role="menuitem"`; `#realBtn` / `#nominalBtn`
  `role="menuitemradio"`; `#dollarModePanel` `role="group"`. Back to the desktop: `resetBtn.before(undoDd)`, the added roles
  removed, `#realBtn` / `#nominalBtn` back to `role="radio"` and the panel to `role="radiogroup"`. Either way the menu closes.
- `#topbarMoreBtn` click toggles; opening focuses the first item; `aria-expanded` follows; the open state is the class
  `more-open` on `.topbar`.
- Inside the open menu: ArrowDown / ArrowUp move the focus among `menuItems()` (wrapping), Home / End to the ends, Escape
  closes and focuses ⋯. A `focusout` on `.topbar-actions` whose `relatedTarget` is outside it and is not ⋯ closes the menu
  without moving the focus (Tab, or a tap elsewhere that takes the focus).
- An item click closes it, **only while the menu is open and `isPhone()`** (a delegated `click` on `.topbar-actions`, target
  inside a `button` but `#dollarModeBtn`, and `.topbar` has `more-open`; the item's own listener has already run: the dollar
  rows change the mode first): then the focus goes to ⋯ unless a modal is showing (the wizard). A scripted `.click()` on
  `#realBtn`, `#themeToggleBtn` or `#wizardBtn` with the menu closed (about 20 test sites, `#firstRunGetStartedBtn`) does
  nothing here: no focus move, no blur of a typed field.
- It also closes on a document `pointerdown` outside `.topbar-actions` and ⋯ (iOS sends no `click` for a tap on a plain
  area), and on `phone-screen-change`.
- The wizard opened from the menu: `wizard.js`'s `#wizardBtn` click handler keeps `document.activeElement` as the opener;
  `closeWizard()`, while `isPhone()` and the opener is inside `.topbar-actions` (now hidden), focuses `#topbarMoreBtn`
  (`preventScroll`). Above 820 px nothing changes (no focus return there today).

CSS: base (outside any media) `.topbar-more-btn{display:none}`. Appended phone block:
- `.topbar{flex-wrap:nowrap;align-items:center;gap:8px;padding:2px 8px 2px 12px;min-height:48px}` (beats the 520 px
  `align-items:flex-start`), `.brand{flex:1 1 auto;min-width:0;gap:8px}`, `.brand>div{min-width:0}`,
  `.brand h1{display:flex;align-items:baseline;gap:.3em;min-width:0;white-space:nowrap;font-size:.95rem}`,
  `.brand-name{min-width:0;overflow:hidden;text-overflow:ellipsis}`, `.brand h1>span:last-child{flex:none}` (one line: the
  name ellipsizes, the badge never does), `.mark{width:30px;height:30px}`, `.brand small,.save-status{display:none}`.
- `.topbar>.undo-dd{flex:none;position:static}`, `.topbar>.undo-dd .btn-card{min-height:40px}`,
  `.topbar>.undo-dd .undo-panel{right:8px}` (between 521 and 820 px the panel is anchored to `.topbar`, which is
  `position:relative` there; at 520 and under `styles.css:9` keeps it fixed 12 px from both edges).
- `.topbar.more-open{z-index:40}` (above "Edit inputs", z 35, on a short screen) and the open menu
  `max-height:calc(100vh - 90px);max-height:calc(100dvh - 90px);overflow-y:auto` (about 420 px of items).
- `.topbar-more-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:44px;height:44px}` styled
  like `.reset` (the dark bar's outline button) with a larger glyph.
- `.topbar-actions{display:none}`; `.topbar.more-open .topbar-actions{display:flex;flex-direction:column;align-items:stretch;
  gap:2px;position:absolute;top:calc(100% + 4px);right:8px;width:min(280px,calc(100vw - 16px));z-index:40;padding:6px;
  background:var(--card);color:var(--ink2);border:1px solid var(--surface-border);border-radius:12px;box-shadow:var(--shadow)}`.
- Items: `.topbar-actions>button,.topbar-actions .dollar-mode-panel button{min-height:44px;text-align:left;background:transparent;
  border:0;box-shadow:none;color:var(--ink2);border-radius:8px;padding:10px 12px;font-size:.88rem;font-weight:700}` with a
  hover/focus background `var(--surface-hover)`; order `#wizardBtn{order:1}`, `#themeToggleBtn{order:2}`,
  `.dollar-mode-dd{order:3}`, `#printReportBtn{order:4}`, `#exportCsvBtn{order:5}`, `#resetBtn{order:9;border-top:1px solid
  var(--line);border-radius:0 0 8px 8px}`.
- The dollar rows: `.topbar-actions #dollarModeBtn{display:none}`, `.topbar-actions .dollar-mode-panel,
  .topbar-actions .dollar-mode-panel[hidden]{display:block;position:static;width:auto;box-shadow:none;border:0;padding:0}`,
  and a small muted heading `.topbar-actions .dollar-mode-panel::before{content:"Dollar view";content:"Dollar view" / ""}`.
- `.app:has(#workspace.example-mode) #wizardBtn{display:none}` (Get started only for a returning visitor; "Enter your
  numbers" in the first-run card is the way in).
- `@media(max-width:360px){.top-disclaimer.quiet{padding-left:8px;padding-right:8px}}` (appended, after the phone block).

- [ ] **Step 1: The script and checks 1.x.** Create `test_phone_first_screen.js` with the helpers above and
  `check1(browser, file)`; add it to `SHOW_ALL_OFF`.
  - 1.1 (390, after `endExample`): `.topbar` height `<= 64` (it was 212); `#topbarMoreBtn` displayed, 44×44 or larger,
    `aria-haspopup="menu"`, `aria-expanded="false"`; `#undoBtn` displayed with its rect's vertical centre inside `.topbar`'s
    rect; `#undoDd.parentElement` is `.topbar`; none of `#wizardBtn, #themeToggleBtn, #printReportBtn, #exportCsvBtn,
    #resetBtn, #dollarModeDd, #saveStatus` displayed; the h1 is one line (height under 1.5× its computed line height), and
    its badge span (`V\d+`) is displayed with its rect inside the h1's and the window's (checked at 320 too, both planners).
  - 1.2 Click ⋯: `.topbar-actions` displayed with `role="menu"`; `aria-expanded="true"`; the displayed items in visual order
    are `['wizardBtn','themeToggleBtn','realBtn','nominalBtn','printReportBtn','exportCsvBtn','resetBtn']`, each 44 px or
    taller and inside the window; `document.activeElement.id === 'wizardBtn'`; ArrowDown → `themeToggleBtn`; ArrowUp twice →
    `resetBtn` (wraps); Escape → menu not displayed, focus on `topbarMoreBtn`.
  - 1.3 Each item does its button's job, the menu closed after each: Light/Dark flips `documentElement.dataset.theme`; Future
    dollars sets `#nominalBtn` `aria-checked="true"`, `#dollarModeBtn` text `Future dollars ▾`, and after
    `__test_flushRender()` the text of `#viewCaption` and of `#retireAssets` differs from before (`fireProjectionRows` does
    not change with the dollar view), then Real dollars restores both;
    Reset opens the confirm (`page.once('dialog')`: the message includes `Reset all inputs`; dismiss it); Print report with
    `window.print` stubbed leaves `#printReport` non-empty; Export CSV yields a `download` (context with `acceptDownloads`);
    Get started opens the wizard (`#wizardModal` displayed); Escape closes it and the focus is on `#topbarMoreBtn`.
    A scripted `document.getElementById('themeToggleBtn').click()` with the menu closed, while `#spending` has the focus,
    leaves the focus on `#spending` (open its section with `__test_openSection('spending')` and focus it first; back to the
    dashboard after).
  - 1.4 Open ⋯, then `__test_phoneScreen('grid')`: the menu is not displayed; back on the dashboard
    (`__test_phoneScreen('dashboard')`), open ⋯ and tap at (5, 700) (`page.mouse.click`): closed; open ⋯ and press Tab from
    the last item: closed, the focus where Tab took it.
  - 1.5 Example mode (a fresh page, no edit): in the open menu `#wizardBtn` is not displayed and the first focused item is
    `themeToggleBtn`; `#firstRunGetStartedBtn` still opens the wizard.
  - 1.6 Undo in the bar: after `endExample`, `#undoBtn` is enabled; a click puts spending back (`__test_getState().spending`).
  - 1.7 Crossing: a page loaded at 390, then `setViewportSize(1280×900)`: `#topbarMoreBtn` not displayed; the ids of
    `.topbar-actions`' element children in order are `['saveStatus','wizardBtn','themeToggleBtn','printReportBtn',
    'exportCsvBtn','undoDd','resetBtn','dollarModeDd']`; `.topbar-actions` has no `role`; `#realBtn` has `role="radio"`;
    each of the eight is displayed exactly when it is on a page loaded at 1280. And a page loaded at 1280: the same child
    order, and no `role` on `.topbar-actions` (the desktop load touched nothing).
  - 1.8 Overflow at 320, 360, 375, 390, 600 and 768 with the menu open: `!overflow(page)` and `inside(page, '.topbar-actions')`.
  - 1.9 The Undo panel (`#undoMenuBtn` after an edit) is inside the window at 320, 360, 375, 600 and 768.
  - 1.10 667×375: the open menu's bottom is at or above `innerHeight`, its last item can be scrolled into view inside it, and
    `document.elementFromPoint` at that item's centre is the item (not "Edit inputs").
- [ ] **Step 2:** `npm run build`, `node test_phone_first_screen.js`. Must fail: 1.1-1.5, 1.8, 1.10. Pass before and after
  (guards): 1.6, 1.7, 1.9.
- [ ] **Step 3:** Implement as above; `npm run analyze` (two new modules).
- [ ] **Step 4: Retarget** the two scripts that click a moved control at phone width with Playwright: `test_bond_reserve.js:392`
  (inside `reportText`, a 390 px page: `await page.click('#topbarMoreBtn')` before `page.click('#printReportBtn')`) and
  `test_phone_inputs.js:583` (`await page.click('#topbarMoreBtn')` before `page.click('#resetBtn')`, after the
  `page.once('dialog')`). Every other click on these ids is at 1280-1440 px or a DOM `.click()` in `evaluate` (checked: the
  grep of `page.click|locator(...)` on the eight ids against each file's viewport).
- [ ] **Step 5:** Build; `node test_phone_first_screen.js`, `node test_phone_inputs.js`,
  `node -r ./tests/helpers/show-all-sections.js test_bond_reserve.js`, `node -r ./tests/helpers/show-all-sections.js
  test_undo_history.js` (its 390 px block opens the undo menu from the bar), `node test_input_rail.js`: pass.
- [ ] **Step 6: Docs (this commit).** `inputs-and-ui.md`, "The phone's screens" (around line 990): the one-row top bar and ⋯
  (`topbar-menu.js`: Undo moved only when the placement changes, the roles on the phone only, what opens and closes it, the
  wizard's focus return), `phone-screen-change`, `phone-only.js`. `test-inventory.md`: the new script (both planners, the
  widths, `SHOW_ALL_OFF`, checks 1.x so far), the `SHOW_ALL_OFF` list (line 873), the retargeted lines in
  `test_bond_reserve.js` and `test_phone_inputs.js`. `README.md` (the phone line, around 149): the one-row top bar and its ⋯
  menu (Get started, Light/Dark, the dollar view, Print, Export, Reset). `docs/reference.md`, the input-rail table's row
  **C12** (around line 8706): append "Done in the phone first-screen PR A: one row, the ⋯ menu." (Task 7 adds the badge numbers.)
- [ ] **Step 7:** Commit ("Phone first screen A1: the top bar in one row, the ⋯ menu").

### Task 2: The verdict first: the status bar hides, the retire ages join the verdict (A2, A3)

**Files:** `plan-status-bar.js` (`syncStatusBarObserver`, lines 26-40, and its comment lines 22-25), both shells' verdict line
(US 282, Canada 177), both `render.js` (beside `#dashRetireAge`: US 86-88, Canada 56-58), `styles.css`, the test.

**Interfaces:**
- `syncStatusBarObserver()`: `margin = (topbar && getComputedStyle(topbar).position === 'sticky' ? topbar.offsetHeight : 0) +
  bar.offsetHeight` (above 820 px the top bar is sticky, so the desktop value is unchanged; on the phone it is
  `position:relative` and only the bar is stuck). The rest unchanged. `wirePlanStatusBar` adds
  `onPhoneChange(() => { observedMargin = null; syncStatusBarObserver(); })` (the cache key is the margin alone, and crossing
  820 px changes what the margin means).
- `wirePlanStatusBar` also listens for `phone-screen-change`: when `detail.screen === 'dashboard'` and `isPhone()`, it sets
  `bar.style.transition = 'none'`, adds `verdict-in-view`, reads `bar.offsetHeight` (one reflow) and clears the inline style in
  the next animation frame. The class was stale (false) while the verdict was not displayed, which made the bar show over the
  verdict and then fade; the observer corrects the class within a frame when the verdict is in fact out of view (a card
  revealed further down).
- Markup: `<div class="verdict-retire" id="planVerdictRetire"></div>` right after `#planVerdictWord` inside `#planVerdict`.
- Each `render.js` writes `#planVerdictRetire`'s `textContent`: `state.singlePerson ? 'Retire at ' + state.retireAgeA :
  'Retire at ' + state.retireAgeA + ' · ' + state.retireAgeB`.

CSS: base `.verdict-retire{display:none}`. Phone block, every rule scoped with
`D = .app-body[data-phone-screen="dashboard"]:has(.workspace[data-mobile-view="dashboard"])` (about a dozen scripts set
`data-mobile-view="inputs"` by hand while `phoneScreen` stays `dashboard`; the verdict is then not displayed and the bar must
stay in flow):
- `D main{padding-top:10px}`
- `D .plan-status-bar{margin-bottom:calc(-1 * var(--plan-status-h,0px));transition:opacity .2s}`
- `D .plan-status-bar.verdict-in-view{visibility:hidden;opacity:0;transition:opacity .2s,visibility 0s linear .2s}`
  (so a stale class never hides the bar on a section screen, where it keeps its 8 px margin and flow).
- `#dashRetireChip{display:none}`, `.verdict-retire{display:block;font-weight:700;color:var(--ink2);margin-top:2px}`.

- [ ] **Step 1: Checks 2.x** (390 after `endExample` unless said):
  - 2.1 At scroll 0, wait for `#planStatusBar` to have `verdict-in-view`: its computed `visibility` is `hidden`;
    `#planVerdictWord` top `<= 110`.
  - 2.2 The bar takes no flow space: `parseFloat(getComputedStyle(bar).marginBottom) === -bar.offsetHeight`.
  - 2.3 Wheel down until `#planVerdict`'s bottom is above 0 (`page.mouse.wheel`, then `settle`): wait for the bar's
    visibility `visible`; its rect top is 0. Wheel back to 0: hidden again.
  - 2.4 No flip: `scrollTo` so the verdict's bottom is 1 px below the bar's height (the observer's line), `settle`, then count
    the bar's `class` mutations with a `MutationObserver` over 30 animation frames: at most 1.
  - 2.5 A tap on the shown bar (scrolled as in 2.3) lands `.metrics-primary` inside the window (wait for it).
  - 2.6 Section screen (`#editInputsBtn`, then the Income tile): the bar is visible, its bottom margin is `8px`, and
    `.panel-title`'s top is at or below the bar's bottom − 1 once scrolled (`stackBoxes` as in `test_phone_inputs.js`).
  - 2.7 `#planVerdictRetire` reads `Retire at ${retireAgeA} · ${retireAgeB}` from `__test_getState()`; `#dashRetireChip`
    not displayed. Made single by setting `#singlePerson` and dispatching its `input` and `change` in `evaluate` (the field
    is not displayed in a `SHOW_ALL_OFF` script), then `__test_flushRender()`: `Retire at ${retireAgeA}`.
    Collapsed (the verdict's `.banner-toggle`): the line still displayed; expand it again.
  - 2.8 320×640: `#planVerdictWord` top `<= 110`.
  - 2.9 1280×900: `#dashRetireChip` displayed, `#planVerdictRetire` not; the bar's bottom margin is
    `-offsetHeight` as before (desktop rule) and its root margin includes the top bar (a verdict scrolled to 1 px under the
    top bar's bottom still hides the bar).
  - 2.10 No flash coming back: on a section screen, scroll to 0, click `#sectionResultsBtn`; in the first animation frame after
    the click, with the verdict in the window, the bar's computed `opacity` is `0`.
  - 2.11 Hand-set inputs view: with `phoneScreen` on the dashboard, set `#workspace`'s `data-mobile-view="inputs"` by hand: the
    bar's bottom margin is `8px` (in flow) and it is visible.
- [ ] **Step 2:** Build, run. Must fail: 2.1, 2.2, 2.3, 2.7, 2.8, 2.10. Pass before and after (guards): 2.4, 2.5, 2.6, 2.9, 2.11.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `test_first_screen.js` check 6's label "390: status bar visible (phone unchanged)" becomes "390: status bar
  visible on the section screen (the show-all start)" (the check is unchanged: under the preload a first visit starts on a
  section screen). Build; `node test_phone_first_screen.js`, `node test_phone_inputs.js` (its checks 5 and 6 read the
  sticky stack and the status bar's tap), `node -r ./tests/helpers/show-all-sections.js test_first_screen.js` (as CI runs it),
  `node -r ./tests/helpers/show-all-sections.js test_result_cards.js` and `node test_card_layout.js`
  (in `SHOW_ALL_OFF`; in both a card revealed on the phone lands under the bar), `node -r ./tests/helpers/show-all-sections.js test_spending_and_fi_widgets.js`
  (the chip at 1280), `node -r ./tests/helpers/show-all-sections.js test_info_tips.js` (it sets the inputs view by hand): pass.
- [ ] **Step 5: Docs (this commit).** `inputs-and-ui.md`: "The first screen" (around 601: the status bar on the phone's
  dashboard takes no space and hides while the verdict shows, the root margin's stuck top bar, the return without a flash;
  the retire line in the verdict and the chip above 820 px only). `test-inventory.md`: checks 2.x, the relabelled
  `test_first_screen.js` check. `README.md` (the phone line): the verdict first, with the retirement ages in it.
- [ ] **Step 6:** Commit ("Phone first screen A2-A3: the status bar hides while the verdict shows; the retire ages in the verdict").

### Task 3: Goals leave the dashboard: "Goals ✎" and the pop-up (A4)

**Files:** create `goals-dialog.js` and `src/shared/partials/goalsDialog.html`; both shells (include `<!-- @@include
goalsDialog -->` immediately before `<div id="wizardOverlay">`: US 438, Canada 275; the `#goalsEditRow` markup between
`#movesCard` and `#goalAnswers`: US 283, Canada 178); `guidance.js` (`paintChips` 197-217, `wireGuidance` 351-364);
both `main.js` (`wireGoalsDialog()` right after `wireGuidance()`: US 79, Canada 65); `styles.css`; the test.

**Interfaces:**
- Produces `src/shared/ui/results/goals-dialog.js` (line 1: `// The goals pop-up: the goal chips in a modal, opened by "Goals ✎" on the phone (and by Explore's Goals tile)`):
  - `export function openGoalsDialog(opener?: HTMLElement): void` — **the PR B hook**: Explore's Goals tile calls it. Moves
    `#guidanceGoals` into `#goalsDialogBody`, adds `open` to `#goalsOverlay`, remembers the opener (default
    `document.activeElement`), focuses the first enabled displayed chip or else `#goalsCloseBtn`. Does nothing if already open.
  - `export function closeGoalsDialog(): void` — moves `#guidanceGoals` back as `#guidanceCard`'s first child, removes `open`,
    focuses the opener (`preventScroll`). Does nothing if closed.
  - `export function wireGoalsDialog(): void` — `#goalsEditBtn` click → `openGoalsDialog(btn)`; `#goalsCloseBtn` → close; a click
    whose target is `#goalsOverlay` itself → close; a document `keydown` while open: Escape → close, Tab / Shift+Tab cycle among
    the dialog's displayed, enabled buttons (chips and ×); `onPhoneChange((phone) => { if (!phone) closeGoalsDialog(); })`.
- `guidance.js`: the chip `click` listener moves from `#guidanceCard` onto `#guidanceGoals` (same body: `setGoal(key,
  !pressed)` for an enabled chip), so a chip works in the card and in the pop-up. `paintChips()` also writes
  `#goalsEditBtn`'s text: `'Goals ✎'` when `on.size > 0`, else `'Pick your goals ✎'`.
- `card-layout.js` exports its private `quietContent()` (line 161: `.content`'s `aria-live` off for a frame), and
  `openGoalsDialog` / `closeGoalsDialog` call it before moving `#guidanceGoals` out of or back into `.content`, so a screen
  reader does not announce the chips as new content. (`npm run analyze` for the new export.)

Markup:
- `goalsDialog.html`: `<div id="goalsOverlay"><div id="goalsDialog" role="dialog" aria-modal="true"
  aria-labelledby="goalsDialogTitle"><button type="button" id="goalsCloseBtn" aria-label="Close">×</button><h2
  id="goalsDialogTitle">Your goals</h2><p class="goals-dialog-note">Pick what you want answered; the answers show on the
  dashboard.</p><div id="goalsDialogBody"></div></div></div>`.
- `<div class="goals-edit-row" id="goalsEditRow"><button type="button" class="link-btn" id="goalsEditBtn"
  aria-haspopup="dialog">Pick your goals ✎</button></div>`.

CSS: base `.goals-edit-row{display:none}`; `#goalsOverlay` / `#goalsDialog` / `#goalsCloseBtn` copy the wizard's rules
(`styles.css:230`: `#wizardOverlay`, `#wizardModal`, `#wizardXBtn`) with `max-width:480px` and a 38×38 ×; `#goalsDialog
.guidance-goals-label{display:none}`; `#goalsDialog .guidance-chip{min-height:38px}`. Phone block: `.goals-edit-row{display:flex;
align-items:center}`, `#goalsEditBtn{min-height:38px}`, `#workspace.example-mode .goals-edit-row{display:none}`,
`#guidanceCard>#guidanceGoals{display:none}`.

`mobile-view.js`'s `modalShowing()` already sees the pop-up (`aria-modal="true"` with client rects), so the back gesture
changes no screen while it is open, as with the wizard.

- [ ] **Step 1: Checks 3.x** (390 after `endExample` unless said):
  - 3.1 `#guidanceGoals` not displayed; `#goalsEditRow` displayed; `#goalsEditBtn` text `Pick your goals ✎`, 38 px or taller.
  - 3.2 Click it: `#goalsDialog` displayed, `role="dialog"`, `aria-modal="true"`, inside the window at 320, 375 and 390 with
    no page overflow; `#guidanceGoals.parentElement.id === 'goalsDialogBody'`; the active element is inside `#goalsDialog`;
    after Tab pressed (chips + 2) times the active element is still inside it.
  - 3.3 Click `[data-goal="spend"]` in the pop-up: `__test_getState().guidanceGoals` includes `spend`; after
    `__test_flushRender()` + `__test_flushGuidance()`, `#goalAnswers` is not hidden and holds `[data-goal-answer="spend"]`;
    `#goalsEditBtn` reads `Goals ✎`.
  - 3.4 Escape: the pop-up is not displayed, `document.activeElement.id === 'goalsEditBtn'`,
    `#guidanceGoals.parentElement.id === 'guidanceCard'`. Reopen, click the overlay at (5, 5): closed. Reopen, click `#goalsCloseBtn`: closed.
  - 3.5 Under a market scenario (`__test_runMarketScenario({ kind: 'crash', crashes: [{ age: ageA + 3, drop: 40,
    fallYears: 2, recoverPct: 50, recoverYears: 3, inflation: 9, bondReturn: 2 }] })`, `ageA` from the state), then
    `__test_flushRender()` and `__test_flushGuidance()` (the chips' lock is painted by the render): open the
    pop-up: every chip is disabled, the focus is on `#goalsCloseBtn`, a Tab keeps it there; a DOM click on a chip leaves
    `guidanceGoals` unchanged. `__test_revertMarketScenario()` after.
  - 3.6 Single (`#singlePerson` set and its `input` and `change` dispatched in `evaluate`, then `__test_flushRender()`):
    no couples-only chip displayed in the pop-up (`[data-goal="survivor"]` hidden in the US).
  - 3.7 Example mode (fresh page, no edit): `#goalsEditRow` not displayed.
  - 3.8 Crossing with the pop-up open (390 → 1280): it closes and `#guidanceGoals` is back in `#guidanceCard` and displayed;
    at 1280 from the start `#goalsEditRow` is not displayed and the chips are.
- [ ] **Step 2:** Build, run. Must fail: 3.1-3.6 and 3.8's crossing half (nothing opens). Pass before and after (guards): 3.7,
  3.8's 1280 half.
- [ ] **Step 3:** Implement; `npm run analyze`.
- [ ] **Step 4:** Build; `node test_phone_first_screen.js`, `node test_guidance.js` and `node test_guidance_answers.js`
  (both in `HOLD_OFF`; their chip clicks at 390 px are DOM `.click()`s, which reach the box's listener while it is hidden in
  the card), `node -r ./tests/helpers/show-all-sections.js test_collapsible_banners.js`, `node test_phone_inputs.js`
  (check 4's DOM click on `[data-goal="legacy"]`), `node test_input_rail.js` (its goal chip at 1400 px): pass.
- [ ] **Step 5: Docs (this commit).** `inputs-and-ui.md`, "Goal answers and moves" (around 1186): "Goals ✎", the pop-up, the
  chip box moving (and `quietContent`), the listener on the box, `openGoalsDialog` for PR B. `test-inventory.md`: checks 3.x.
  `README.md` (the phone line): goals are picked in a pop-up from "Goals ✎".
- [ ] **Step 6:** Commit ("Phone first screen A4: the goal chips in a pop-up, Goals ✎ on the dashboard").

### Task 4: "Fill these in next" in one line (A5)

**Files:** `phone-only.js` (add the toggle), both shells' guidance head (US 284, Canada 179), `guidance.js`
(`renderGuidance` 111-188, `wireGuidance`), `styles.css`, the test, `test_guidance.js`.

**Interfaces:**
- `phone-only.js` adds:
  - `export function phoneToggle(el: HTMLElement, { controls }: { controls?: string } = {}): void` — while `isPhone()`:
    `role="button"`, `tabindex="0"`, `aria-expanded="false"` (and `aria-controls` when given); above 820 px removes all four.
    Re-applied on every `onPhoneChange`. A `keydown` on `el`: Enter or Space while `isPhone()` → `preventDefault()` and
    `el.click()`.
  - `export function setToggleExpanded(el: HTMLElement, open: boolean): void` — writes `aria-expanded` only while `isPhone()`.
- `guidance.js` produces `export function setGuidanceListOpen(open: boolean): void` (**a PR B hook**: Explore's "Fill these
  in next" tile opens the list in place): `#guidanceCard.toggleAttribute('data-open', open)` and
  `setToggleExpanded(#guidanceHeadText, open)`. In `wireGuidance`: `phoneToggle(#guidanceHeadText, { controls: 'guidanceList' })`;
  a card click whose target is inside `#guidanceHeadText` (never inside `#guidanceReviewWrap`), while `isPhone()`, flips it;
  `onPhoneChange(() => setGuidanceListOpen(false))`. `renderGuidance` sets `card.toggleAttribute('data-none',
  lastRanked.length === 0)`.

Markup: `<h3 class="guidance-head"><span class="guidance-head-text" id="guidanceHeadText">Fill these in next <span
id="guidanceCount"></span></span><span id="guidanceReviewWrap"> · <button type="button" id="reviewEstimatesBtn">Review
→</button></span></h3>` (the h3's `textContent` is unchanged).

CSS (phone block): `#guidanceCard:not([data-open])>:not(.guidance-head):not(.banner-toggle){display:none}`;
`#guidanceHeadText{cursor:pointer}` with a small `▾` / `▴` after it from `[aria-expanded]`; nothing ranked (`[data-none]`):
`#guidanceCard[data-none]>.guidance-head{display:none}`,
`#guidanceCard[data-none]:not([data-open]):not(.banner-collapsed)>.guidance-list.guidance-list{display:block}` (the one line
"All your numbers are filled in." or "Nothing in scope is still estimated."). Specificity: the fold rule is (1,3,0); this one
is (1,5,0) (`#id`, two attribute/`:not` pseudo-classes, the `.banner-collapsed` `:not`, the doubled class), so it wins, and it
still yields to the banner collapse because it excludes `.banner-collapsed`. The banner collapse (`styles.css:56`) still wins
over `data-open`.

- [ ] **Step 1: Checks 4.x** (390 after `endExample`):
  - 4.1 `#guidanceList`, `#guidanceMoreBtn`, `#guidanceOther` not displayed; `.guidance-head` and `#reviewEstimatesBtn`
    displayed; `#guidanceCard` height `<= 90`; `#guidanceHeadText` has `role="button"` and `aria-expanded="false"`.
  - 4.2 Click `#guidanceHeadText`: the list displayed, `data-open` set, `aria-expanded="true"`; click again: closed.
  - 4.3 Keyboard: focus `#guidanceHeadText`, Enter opens, Space closes.
  - 4.4 `#reviewEstimatesBtn` starts the walk (`#reviewNav` displayed, screen `section`) and the card has no `data-open`;
    `#reviewNavClose` after.
  - 4.5 Collapsed by its `.banner-toggle` with the list open: the list is not displayed; expand again.
  - 4.6 1280: the list displayed with no click, and `#guidanceHeadText` has no `role` and no `tabindex`.
  - 4.7 Nothing ranked: a field counts while it equals its default and is not in `dismissedEstimates`
    (`computeCountedEstimateIds`, `estimate-badges.js:49`), so `__test_editState((s) => { s.dismissedEstimates = [...ids] })`
    with the ids of `__test_guidance()`'s `ranked` and `other` added, then `__test_flushRender()` + `__test_flushGuidance()`,
    repeated until the card has `data-none` (at most 3 rounds): `#guidanceCard` has `data-none`, `.guidance-head` is not displayed,
    `#guidanceList` is displayed with a non-empty text and a height over 0; collapsed by its `.banner-toggle`, the list is not
    displayed.
- [ ] **Step 2:** Build, run. Must fail: 4.1-4.4, 4.7. Pass before and after (guards): 4.5, 4.6.
- [ ] **Step 3:** Implement; `npm run analyze` (new exports).
- [ ] **Step 4: Retarget** `test_guidance.js:356-360` (390 px, on the dashboard): before `more.click()`, `await
  fresh.click('#guidanceHeadText')` (the "Show N more" button is inside the folded list now). Build; `node
  test_phone_first_screen.js`, `node test_guidance.js`, `node test_phone_inputs.js` (its Review clicks at 390 px, lines 283
  and 604), `node test_input_rail.js` (it clicks `#guidanceList` rows at 1400 px): pass.
- [ ] **Step 5: Docs (this commit).** `inputs-and-ui.md`, the guidance list (around 1186): one line on the phone,
  `setGuidanceListOpen` for PR B, `data-none`, `phone-only.js`'s `phoneToggle`. `test-inventory.md`: checks 4.x and the
  `test_guidance.js` retarget. `README.md` (the phone line): "Fill these in next" in one line, tap to open.
- [ ] **Step 6:** Commit ("Phone first screen A5: Fill these in next folds to one line").

### Task 5: The metric tiles, 2×2 and compact (A6)

**Files:** `src/shared/partials/retireAssets.html` (lines 2-5), both `render.js` (the two "funded" lines: US 281-282 and
286-287, Canada 134-135 and 139-140), `headline-tiles.js` (`wireHeadlineTiles`), `styles.css`, the test, `test_first_screen.js`.

**Interfaces:**
- Markup: the four kickers get `data-short`: `At retirement`, `Today's lifestyle`, `Your retirement`, `Lasts to`.
  `#fiNumberSub` becomes `<small id="fiNumberSub"><span id="fiNumberFunded"></span><span class="metric-rest"> · liquid assets
  only</span></small>`, `#fireNumberSub` the same with `#fireNumberFunded`. Their `textContent` is unchanged
  (`test_spending_and_fi_widgets.js:178-206` parses it).
- Each `render.js` writes `#fiNumberFunded` / `#fireNumberFunded` `textContent` to `${pct}% funded` (the same expression as
  today) instead of the whole sub line.
- `headline-tiles.js`: in `wireHeadlineTiles`, `phoneToggle(kicker)` for each `.metrics-primary > .metric > .kicker`; a
  delegated `click` on `.metrics-primary`: while `isPhone()`, a click on a `.metric` (never inside the detail row) toggles that
  tile (one open at a time: opening one closes another) by `setTileOpen(tile, open)`; `onPhoneChange` closes any open tile.
- **The open detail is its own full-width row; the tiles never move.** `setTileOpen(tile, true)` creates (once per open, in
  script; no markup, so the 1280 DOM and the snapshot's hidden-id map are unchanged) `<div class="metric-detail"
  id="metricDetail" role="region" aria-label="<the tile's full kicker> details">`, inserts it directly after the tapped tile's
  row (after the second tile for tiles 1-2, after the fourth for tiles 3-4), and moves into it, in order, the tile's children
  after its `strong` but `#fiNumberSub` / `#fireNumberSub` (the `.metric-basis` small, the `#retireAssetsSub` / `#lastsSub`
  small, the `.swr-row` with its input, whose listeners are on the input and move with it). The tile gets `metric-open` and
  its kicker `aria-expanded="true"`, `aria-controls="metricDetail"`. Closing moves the children back after the tile's
  `#…Sub` (or `strong`) in their original order, removes the detail and the class, and sets `aria-expanded="false"`. The
  painters write by id, so a render repaints the moved smalls in place and the class and the row survive it. Grid auto
  placement puts the detail between the two rows with no hole and no reorder; the tab order is tile, tile, detail, tile, tile.

CSS (phone block, after the 520 px rules by source order):
- `.metrics.metrics-primary,.metrics.metrics-primary.two-col{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}`
- `.metrics-primary>.metric{padding:10px 12px;cursor:pointer}`, `.metrics-primary>.metric strong{margin:4px 0 2px}`
- closed tile: `.metrics-primary>.metric>small:not(#fiNumberSub):not(#fireNumberSub),.metrics-primary>.metric>.swr-row,
  .metrics-primary>.metric:not(.metric-open) .metric-rest{display:none}` (while a tile is open its smalls and `.swr-row` are in
  the detail, so inside a tile they are always hidden; the open tile shows its `.metric-rest`)
- short kicker: `.metrics-primary>.metric:not(.metric-open)>.kicker[data-short]{font-size:0;letter-spacing:0}` and its
  `::before{content:attr(data-short);content:attr(data-short) / "";font-size:.72rem;letter-spacing:.08em}`
- open tile: `.metrics-primary>.metric.metric-open{outline:2px solid var(--accent);outline-offset:-2px}`; the detail:
  `.metrics-primary>.metric-detail{grid-column:1/-1;padding:10px 12px;border-radius:12px;background:var(--card);
  border:1px solid var(--surface-border)}`, its `small`s `display:block`.

- [ ] **Step 1: Checks 5.x** (390 after `endExample` unless said):
  - 5.1 The four tiles have two distinct lefts and two per row; `.metrics-primary` height `<= 260`; in each closed tile
    `.swr-row`, `.metric-basis`, `#retireAssetsSub`, `#lastsSub` and `.metric-rest` are not displayed, `#fiNumberFunded` and
    `#fireNumberFunded` are and match `/^\d+% funded$/`; each kicker's computed `font-size` is `0px`, its `::before`
    `font-size` is not, its `textContent` is the full kicker and its `data-short` the short one.
  - 5.2 Record the four tiles' rects; click `#fiNumber` (tile 2, the right column): the tile has `metric-open`, its kicker
    `aria-expanded="true"`; the four tiles' DOM order and each one's left and width are unchanged, tiles 1-2 keep their top;
    `#metricDetail` is the element right after tile 2, its top is below tiles 1-2's bottom and above tiles 3-4's top, it spans
    the grid's width, it is inside the window, and it holds `.swr-row` and `#fiNumberBasis` (displayed);
    `__test_flushRender()` keeps all of it.
  - 5.3 Click the detail's `.swr-input`, its `.info-tip` (then Escape): still open. `fill('5')` the input and dispatch
    `change`, `__test_flushRender()`: `__test_getState().fiWithdrawalRate === 5`, `#fiNumber`'s compact figure is smaller
    than before, the tile still open.
  - 5.4 Click `#fireNumber` (tile 3): it opens, the fi tile closes and its `.swr-row` and `#fiNumberBasis` are back inside
    it, after `#fiNumberSub`; `#metricDetail` is now right after tile 4, below tiles 3-4; the tiles' order and lefts
    unchanged. Click it again: closed, no `#metricDetail`.
  - 5.5 Keyboard: focus `#retireAssets`'s kicker, Enter opens, Space closes.
  - 5.6 No page overflow and the open detail inside the window at 320, 360, 375 and 390.
  - 5.7 Crossing with a tile open (390 → 1280): no `metric-open` and no `#metricDetail` left, each tile's children in the
    markup's order; at 1280 a click on `#fiNumber` opens nothing, the kickers have no `role`, their `font-size` is not
    `0px`, every `.swr-row` is displayed. A page loaded at 1280 has no `#metricDetail`.
- [ ] **Step 2:** Build, run. Must fail: 5.1-5.6, and 5.7's crossing half. Pass before and after (guards): 5.7's 1280 half.
- [ ] **Step 3:** Implement.
- [ ] **Step 4: Retarget** `test_first_screen.js` check 6 (lines 192-194, "390: tiles in one column"): the tiles are two to
  a row (two distinct lefts, and the first two share a top); label `390: tiles two to a row`. Build; `node -r
  ./tests/helpers/show-all-sections.js test_first_screen.js`, `... test_spending_and_fi_widgets.js` (kickers, sub lines and
  the rate boxes at 1280), `... test_undo_history.js` (the rate box at 1280), `node test_phone_first_screen.js`: pass.
- [ ] **Step 5: Docs (this commit).** `inputs-and-ui.md`, the dashboard tiles (around 640): the phone's 2×2, the short
  kickers, the detail row (built in script, the tiles never move). `test-inventory.md`: checks 5.x and the
  `test_first_screen.js` relabel. `README.md` (the phone line): the four tiles two to a row, a tap shows the detail.
- [ ] **Step 6:** Commit ("Phone first screen A6: the metric tiles 2×2, the detail behind a tap").

### Task 6: The chart card: "Chart options" and a one-line subtitle (A7)

**Files:** `src/shared/partials/chartRotateHint.html` (after `#chartGroupRow`, line 6), `chart-toolbar.js`
(`setChartExpanded` 21-40, `setChartToolbarCollapsed` 41-51, `wireChartToolbar` 76-99), `styles.css` (the comment block
189-211 and the rules at 212 and 214; the appended block), the test, `test_cash_flow_chart.js`.

**Interfaces:**
- Markup: `<button type="button" id="chartOptionsBtn" class="btn-card chart-options-btn" aria-controls="chartToolbar"
  aria-expanded="true">Chart options ▴</button>` inside `#chartToolbar`, right after `#chartGroupRow`.
- `setChartToolbarCollapsed(next: boolean, { redraw = true } = {}): void` — as today, plus `#chartOptionsBtn`: text
  `Chart options ▾` when collapsed, `Chart options ▴` when not, `aria-expanded` `String(!next)`; the double-rAF `render` only
  when `redraw`.
- `wireChartToolbar`: `#chartOptionsBtn` click → `setChartToolbarCollapsed(!chartToolbarCollapsed)`; at start-up
  `if (isPhone()) setChartToolbarCollapsed(true, { redraw: false })` (the phone default, never saved; `chart-prefs.js`'s
  default stays `false`, which `tests/state_modules.js` reads). `setChartExpanded(false)` resets to `isPhone()` instead of
  `false` (the toggle that undoes it is shown in both contexts). `phoneToggle(#chartSub, …)`; a `#chartSub` click while
  `isPhone()` flips the class `chart-sub-open` and `setToggleExpanded`; `onPhoneChange` removes the class.
- The design's `#chartGroupRow` staying visible needs no script: the phone rule below hides the rest of the toolbar only.

CSS:
- Delete `@media(max-width:520px){#chartToolbarToggleBtn{display:flex}}` (line 212) and
  `@media(max-width:520px){#mainChartCard.chart-toolbar-collapsed #chartToolbar,...{display:none!important}}` (line 214);
  rewrite the comment block (189-211) to say: the chevron shows in the expanded view at every width; on the phone, outside
  it, `#chartOptionsBtn` collapses everything in the toolbar but the view toggle, and `#chartXAxisRow`.
- Base: `#chartOptionsBtn{display:none}`.
- Phone block: `#mainChartCard:not(.chart-expanded) #chartToolbarToggleBtn{display:none}`;
  `#mainChartCard:not(.chart-expanded) #chartOptionsBtn{display:inline-flex;align-items:center;min-height:38px;margin:0 0 10px}`;
  `#mainChartCard.chart-toolbar-collapsed:not(.chart-expanded) #chartToolbar>:not(#chartGroupRow):not(#chartOptionsBtn),
  #mainChartCard.chart-toolbar-collapsed:not(.chart-expanded) #chartXAxisRow{display:none!important}` (beats the rows'
  inline `display:flex`); `#chartGroupToggle{flex-wrap:nowrap;overflow-x:auto}`, `#chartGroupToggle button{flex:1 0 auto}`
  (one row, sideways scroll inside the toggle if it must); `#chartSub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}`,
  `#chartSub.chart-sub-open{white-space:normal}`; `#mainChartCard .result-head>div:first-child{min-width:0}` (between 521
  and 820 px `.result-head` is still a flex row, and without it the one-line subtitle's min-content width pushes
  `#chartExpandBtn` out: measured with the nowrap applied, its right edge is at 772 in a 600 px window, 775 at 768 and 773
  at 667×375; with the rule 521, 686 and 587).
- The expanded-view rule (line 213) is unchanged at every width.

- [ ] **Step 1: Checks 6.x** (390, fresh page then `endExample`):
  - 6.1 `#chartOptionsBtn` displayed, 38 px or taller, text `Chart options ▾`, `aria-expanded="false"`;
    `#chartToolbarToggleBtn` not displayed; `#chartGroupRow` displayed and the four `#chartGroupToggle` buttons share one
    top; `#projectionSubToggle`, `#chartLogScaleRow` and `#chartXAxisRow` not displayed.
  - 6.2 Click it: those three displayed, text `Chart options ▴`, `aria-expanded="true"`; click again: hidden.
  - 6.3 The view toggle still works collapsed: click `#chartGroupHistBtn`: `aria-checked="true"`, and after
    `__test_flushRender()` `#histSuccessCard` is not hidden; back to Projection.
  - 6.4 `#chartSub`: one line (`scrollWidth > clientWidth` and its height under 1.6× its computed line height); click:
    `chart-sub-open`, `aria-expanded="true"`, taller; click again: one line.
  - 6.5 `#chartExpandBtn`: `#chartToolbarToggleBtn` displayed, `#chartOptionsBtn` not; `#chartCollapseBtn`: the options
    are collapsed again (`Chart options ▾`).
  - 6.6 A reload after expanding the options starts collapsed.
  - 6.7 1280: `#chartOptionsBtn` and `#chartToolbarToggleBtn` not displayed; `#projectionSubToggle`, `#chartLogScaleRow`,
    `#chartXAxisRow` displayed; `#chartSub`'s `white-space` is `normal` and it has no `role`.
  - 6.8 At 600×844, 768×1024 and 667×375 (fresh page, `endExample`): `#chartSub` is one line, `inside(page,
    '#chartExpandBtn')`, `inside(page, '#chartOptionsBtn')`, and no page overflow.
- [ ] **Step 2:** Build, run. Must fail: 6.1, 6.2, 6.4, 6.5, 6.6, 6.8's one line. Pass before and after (guards): 6.3, 6.7,
  6.8's `inside` (the subtitle wraps today).
- [ ] **Step 3:** Implement.
- [ ] **Step 4: Retarget** `test_cash_flow_chart.js`, whose three phone pages click a style button that is now folded:
  `tp` at 390 (before line 215, `#cashFlowStyleSimpleBtn`), `mp` at 390 (before line 379, `#cashFlowStyleInOutBtn`) and
  `tp` at 768 (before line 397): `await X.click('#chartOptionsBtn')` right after the `#chartGroupCashFlowBtn` click. Its
  1280 px clicks and the 390 px click at line 56 (the view toggle, still shown) stay. Build; `node
  -r ./tests/helpers/show-all-sections.js test_cash_flow_chart.js`, `... test_plan_start_month.js`,
  `... test_market_scenario_mode.js`, `... test_bond_trigger.js`, `node test_phone_first_screen.js`: pass.
- [ ] **Step 5: Docs (this commit).** `inputs-and-ui.md`, the chart section: `#chartOptionsBtn`, the phone default (never
  saved), the one-line subtitle and its tap, the `min-width:0` for 521-820 px. `test-inventory.md`: checks 6.x and the
  `test_cash_flow_chart.js` retargets. `README.md` (the phone line): the chart's options fold behind "Chart options".
- [ ] **Step 6:** Commit ("Phone first screen A7: Chart options folds the chart's secondary controls; the subtitle in one line").

### Task 7: The target, the sweep, docs, badges, snapshots, the full runs

**Files:** the test, both shells (badges), `docs/architecture/test-inventory.md`, `docs/reference.md`, `tests/snapshots/ui_*.json` only if they change.

- [ ] **Step 1: Checks 7.x**, both planners:
  - 7.1 The target at 390×844 after `endExample`, scroll 0: `#planVerdictWord` top `<= 110` and `#mainChartCard` top
    `< innerHeight`. At 320×640: the word's top `<= 110`, the h1 one line, and `.top-disclaimer` one line (its height under
    1.5× its line height), each asserted on its own so a wrap fails by name (the 12 px margin is the fixed-height budget in
    Decisions, not slack).
  - 7.2 No page overflow on the dashboard at 320, 360, 375, 390, 600×844, 768×1024 and 667×375, after `endExample` and in
    example mode; at each, `inside()` holds for `#topbarMoreBtn`, `#undoBtn`, `#chartExpandBtn`, `#goalsEditBtn` and the
    four tiles.
  - 7.3 At 1280×900 (fresh page, `endExample`): the displayed top bar controls (the eight, `#saveStatus` as at load) in one
    row: every pair's vertical ranges overlap (`a.top < b.bottom && b.top < a.bottom`; their tops differ by up to 10 px, 59 /
    49 / 50 measured, so a shared top is not the test), no `#topbarMoreBtn`,
    the chips in the card, four full tiles (kickers not `0px`), the chip `#dashRetireChip` displayed, `#chartOptionsBtn` not.
- [ ] **Step 2:** Build, run the whole script. Must fail first: none (7.x pin the sum of Tasks 1-6); run it once on the
  Task 6 tree before adding 7.x to confirm 7.1-7.3 pass. Then pass (7.1's numbers are recorded in the PR: the word's top and the card's top at
  390, both planners, local and from the CI log).
- [ ] **Step 3: Docs.** Tasks 1-6 each updated their docs in their own commit. Here: `test-inventory.md` (checks 7.x and the
  full width list); `docs/reference.md` row **C12**: add the badge numbers (US V…, Canada V…) to the line Task 1 appended
  (C3 is the Change assumptions button, closed by the clean-up PR); read `README.md`'s phone line once whole.
- [ ] **Step 4: Badges:** the next free numbers on `main` at build time, both shells (`V260` → `V261`, `V125` → `V126`
  unless taken).
- [ ] **Step 5: Snapshots.** `node tests/snapshot_ui.js`. Expected: no change (its wiring and surface passes run at
  1280 px, where every new element is `display:none` with no `hidden` attribute and every new text is outside `innerText`; the
  390 px pass checks errors and overflow only). If it differs, update with `npm run snapshot:update` only for an intended
  difference, and say in the commit which keys changed and why.
- [ ] **Step 6:** `npm run analyze` (clean), `npm test`, `npm run test:ui`: green. The 390×844 overflow check of the testing
  checklist holds on the dashboard, the grid and a section screen (7.2 and `test_phone_inputs.js`).
- [ ] **Step 7:** On a real phone (Android Chrome; iOS Safari if available): ⋯ opens and closes, the back gesture with the menu
  open, the pop-up, a tile's rate box with the on-screen keyboard (the tile stays open), Chart options. Note what was seen
  in the PR, with 320 / 390 px screenshots of the dashboard before and after.
- [ ] **Step 8:** Commit ("Phone first screen PR A: the target check, docs, badges US V… / Canada V…"); open the PR against
  `main`.

---

## What PR B builds on

- `openGoalsDialog(opener)` (`goals-dialog.js`): the Goals tile opens the same pop-up over the Explore screen.
- `setGuidanceListOpen(true)` (`guidance.js`): the "Fill these in next" tile opens the list in place on the dashboard.
- `phone-screen-change` (`mobile-view.js`): the ⋯ menu already closes on it; Explore's screen is a new `phoneScreen` value.
- `isPhone()` / `onPhoneChange()` / `phoneToggle()` (`phone-only.js`).
