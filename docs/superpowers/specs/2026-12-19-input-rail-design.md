# Design: an icon rail with a docked section panel for data entry, then arrangeable result cards

Date: 2026-12-19 (revised the same day after the owner's decisions and two reviews). Sources looked at: US V255 / Canada V120
(`src/us/index.html`, `src/canada/index.html`, the partials in `src/shared/partials/`, `src/shared/styles/styles.css`,
`src/shared/ui/inputs/category-rail.js` and every caller of `setActiveCategory`), the two brainstorms outside the repo
(`ui2/brainstorm.md`, ideas I1 to I24, and `ui2/brainstorm-v2.md`, ideas R, C and X),
`docs/superpowers/specs/2026-12-18-ui-brainstorm.md` (Q, M, B), and the mockups the owner reacted to
(`.superpowers/brainstorm/364918-1797710513/content/icon-rail-v3.html` for the colours, `rail-docked-phone.html` for the docked
panel and phone option 1). Plan: `docs/superpowers/plans/2026-12-19-input-rail.md`. File and line references are to the
sources at V255 / V120.

Every decision below carries one of four marks:

- **[owner]**: decided by the owner, fixed.
- **[call, owner-approved]**: a call made while writing this, which the owner then accepted ("yes all your
  recommendations"), fixed.
- **[proposal]**: proposed, not yet confirmed by the owner; open to change in the PR's own plan.
- **[call]**: decided while writing this document and not yet seen by the owner.

Section 12 repeats them in one place.

## 1. Intent

Data entry in the planner is one list. The US sidebar is about 9,300 px tall in a 673 px window: fourteen screens. The
category pills above it filter the list, but every jump (search, the review walk, a guidance link) resets the filter to
"All", so the long list is what a person actually works in. The owner finds the field search unhelpful ("rarely clear what
to even search for").

The redesign replaces the list with **eleven named sections on a dark icon rail**. Clicking a section opens only that
section's fields in a panel docked beside the results; the results narrow but are never covered, so a number can be watched
while it is typed. A second part of the series lets the result cards (charts, the market scenario tool, the analysis cards)
be hidden, pinned, shrunk and reordered.

## 2. Goals, non-goals, anti-goals

**Goals**
- No input screen is fourteen screens tall: a person picks one of eleven named sections and sees only its groups.
- The results stay visible and live while a field is edited (desktop).
- Every link that jumps to a field lands on it, whichever section is open.
- The phone gets the same sections through one "Edit inputs" button, a grid of sections and one full-screen section, in the
  same PR as the desktop rail, so no in-between phone state ships **[owner]**.
- Result cards can be hidden, pinned to the top, collapsed to a compact row, sized in steps and reordered from a list.
- Each PR ships alone and leaves the planner usable.

**Non-goals (this series)**
- Dragging cards on the page and free resizing: PR 4, later.
- A search overhaul (keywords, a command palette, "recent fields"): search is kept as it works today and moved, nothing more.
- A basic / all split of fields inside a section (brainstorm-v2 X3), an impact readout in the panel (X1), "was" lines (X4),
  a compare bench in Scenarios (X6), "try changes" (X7).
- Any change to the engine or to a number on the page.
- A resizable panel edge.

**Anti-goals**
- The panel never covers the results on desktop.
- No marks on the rail icons that say "changed from default" **[owner]**.
- Layout preferences never enter `state`, the undo history, the autosave blob or a scenario export.
- No second copy of the groups in the DOM, and no network fetch for an icon.

## 3. Constraints

- **Offline single file.** Icons are inline SVG (`<symbol>` definitions in one shared partial, used with `<use>`, drawn with
  `stroke="currentColor"`); no icon font, no fetch. The starting set is the symbols in the two mockups (`i-profile`, `i-time`,
  `i-income`, `i-spend`, `i-home`, `i-save`, `i-market` / `i-chart`, `i-health`, `i-sliders` / `i-strategy`, `i-plans`, the
  last one for Scenarios).
- **Both planners.** The rail, the panel and the phone chooser are shared code and shared partials
  (`src/shared/partials/`, `src/shared/ui/`); the two shells differ only in their own groups.
- **Print.** The print rule hides `.app` and shows only `#printReport` (`styles.css:275-276`). The new wrapper and the rail
  stay inside `.app`, so the printed report needs no new rule.
- **CLAUDE.md invariants that apply:**
  - State writes: opening a section, a card layout change and the remembered section are not edits. They never call
    `applyEdit`, and never touch `state` (`tests/state_writes.js`, the runtime check in `npm run test:ui`).
  - The render scheduler: nothing new in the light render. Opening or closing the panel changes the results' width; the
    charts redraw once at the end of the grid transition (the `transitionend` listener in
    `src/shared/ui/layout/layout-listeners.js` already does this for the sidebar collapse).
  - UI state is a module-level `let`, written only in its own module, exposed through an `assign<Name>` function.
  - A module-level initializer that computes needs a `// load-time:` comment; DOM reads go inside a wiring function.
  - Test hooks are installed only from `src/shared/ui/install-test-hooks.js` / `src/<country>/ui/install-test-hooks.js`.
  - A new module gets a line-1 purpose comment and `npm run analyze`.
  - `overflow-x:hidden` on an ancestor breaks `position:sticky`: the rail and the panel are sticky, so sticky behaviour is
    verified with `page.mouse.wheel`, not `window.scrollTo()`.
  - The 390x844 overflow check for every new piece of chrome; a new root `test_*.js` per UI feature; no fixed waits.
  - The version badge of each shell is bumped in every PR; README, `docs/architecture/inputs-and-ui.md` and
    `docs/reference.md` are updated in the same commit (this series is outside the batch plan, so the reference log is
    updated per PR) **[call, owner-approved]**.
- **Money fields** are untouched: inputs of closed sections stay in the DOM (not displayed), so `syncControls`, the money
  previews and `mainLabelText()` keep working.

## 4. Approaches

1. **Evolve the category filter (chosen) [owner].** `#categoryRail` and `setActiveCategory()` become the rail. The groups
   stay one list in `#categoryFields` and keep their ids; a section is the set of groups that share a `data-cat`. The "All"
   view goes. Cost: the jump sites and the UI tests that fill fields in sections that are no longer displayed.
2. **Rebuild the sidebar into ten or eleven panel containers (rejected).** Each section becomes its own element holding its
   groups. It moves most of the markup of both shells and the partials (the partials today open and close groups across
   file boundaries), churns every test that reads `#categoryFields > details.group`, and changes nothing a user can see
   compared with approach 1.
3. **Staged delivery (how approach 1 is shipped) [owner].** The owner chose "approach 1 built in those steps": the section
   names first on today's pills, then the rail, then the cards, then drag and resize. The owner also fixed that the phone
   ships with the desktop rail in one PR. What each PR holds beyond that is **[proposal]** (section 8).

## 5. The design

### 5.1 Sections

**The list [owner].** Eleven sections, in rail order: **Profile, Timeline, Income, Spending, Housing, Assets, Markets,
Benefits, Strategy, Survivor**, then, apart at the bottom of the rail as a utility, **Scenarios**. The owner approved the
regrouping and the names; the group-by-group mapping is in section 6. PR 3 adds one more utility item, **Layout**, beside
Scenarios.

**"Scenarios", not "Plans" [call, owner-approved].** The rail item carries the title of the group under it, and the app's own
word: "plan" already means the plan optimizer, the plan verdict and "your plan".

**Keys.** The `data-cat` keys are the section names in lower case **[call, owner-approved]**: `profile`, `timeline`, `income`,
`spending`, `housing`, `assets`, `markets`, `benefits`, `strategy`, `survivor`, `scenarios`. Three are renames (`healthcare`
to `benefits`, `advanced` to `strategy`, `extra` to `survivor`), one is new (`markets`), and `scenarios` is kept, so the
stylesheet's `.group[data-cat="scenarios"] .btn-card:disabled` rule (`styles.css:253`) needs no edit. Renaming in PR 1 means
the key that PR 2 saves in the browser never has to migrate.

**Ids and order.** Every group keeps its id: that is part of approach 1 **[owner]**. The order is no longer frozen: a group
may move in the markup so that each section reads naturally **[call, owner-approved]**. Two groups move, in PR 1, in both
planners:

- **Children becomes the first group of Profile** (today it sits after Other loans, in the shared `spendingTiersGroup`
  partial, lines 18-21).
- **The pre-retirement healthcare group goes after the Social Security / CPP and pensions group in Benefits** (US
  "Healthcare before Medicare", `src/us/index.html:100-113`, today before Household spending; Canada "Pre-retirement
  healthcare", `src/canada/index.html:76-81`, today after Children).

Section 6 has the order before and after; the plan has the markup steps and what depends on DOM order.

### 5.2 The rail (desktop, wider than 820 px)

- **Look [owner].** A dark vertical rail at the far left, dark in both themes. Each item is a thin monochrome line icon
  (20 px, stroke about 1.7, `currentColor`) with its name in small text under it (the mockup's style 1). Colours from
  `icon-rail-v3.html`:

  | | Light theme | Dark theme |
  |---|---|---|
  | Rail background | `#1e293b` | `#0a1018` |
  | Idle icon and name | `#94a3b8` | `#6b7a8f` |
  | Hover | `#cbd5e1` | `#9aa8bb` |
  | Open item | `#ffffff` on `rgba(255,255,255,.12)` | `#5b8def` (the dark palette's `--blue`) on `rgba(91,141,239,.14)` |

  The open item is marked by the tint behind it as well as its colour, and by `aria-expanded`, so it does not rest on colour
  alone. The builder measures the idle name's contrast on the rail (4.5:1 is the target; the dark theme's `#6b7a8f` on
  `#0a1018` is close to the line, and the name is 10 px): the idle grey is lightened if it measures under 4.5:1 **[call]**.
- **Place [call].** Today's structure (`src/us/index.html:14-34`, the same in Canada): `.app` holds the disclaimer strip, the
  sticky top bar, then `<main>`; `<main>` holds the plan status bar, the first-run card and `#workspace`, and has the page
  padding, `24px clamp(16px,2.5vw,38px) 54px` (`styles.css:12`). The new structure adds one wrapper inside `.app`, after the
  top bar, with two children: the rail, then `<main>`.
  - **The rail** is flush with the window's left edge and starts at the top bar's bottom edge: it is beside `<main>`, so
    none of `<main>`'s padding, the status bar or the first-run card is above it or to its left. It is sticky at
    `top:var(--topbar-h)` and as tall as the window below that edge. At scroll 0 the disclaimer strip is still on screen
    above the top bar, so the rail's height follows its live top edge the way `syncPanelMaxHeight()` sizes the panel; the
    bottom items are then on screen before any scroll.
  - **`<main>`** keeps its padding and starts to the right of the rail. The builder may reduce its left padding beside the
    rail; the width table in 5.3 assumes it is kept.
  - **The status bar** stays the first child of `<main>`, sticky under the top bar, placed over the results column by
    `--status-left` / `--status-w` (measured from `.content`). With the panel open it spans the results only; it never sits
    over the rail. `syncStatusBarPlace()` is checked with the wrapper in place, since its left offset is measured.
  - **The first-run card** stays in `<main>` above the workspace and spans the panel and the results, to the right of the
    rail.
  - **The panel** is the first column of `.workspace`, as `.panel` is today. Its top edge is therefore below `<main>`'s
    24 px top padding, and below the first-run card while that card shows (today the panel's top is at 203 px at scroll 0
    with the card, measured). It keeps today's sticky rule, `top:calc(var(--topbar-h) + var(--plan-status-h) + 22px)`
    (`styles.css:14`), so when stuck its top is level with the results under the status bar, about 70 px below the rail's
    top. The rail and the panel do not share a top edge; the sketch in section 7 shows this.
- **Fit: names down to about 600 px of viewport height [owner].** Measured on the built V255 / V120 files at 1280 to
  1440 px wide (Playwright, 2026-12-19): the disclaimer strip is 27 px and the top bar 80 px (one row), so at scroll 0 the
  rail has the viewport height minus 107 px, and minus 80 px once the strip has scrolled away. A 1366x768 laptop has a
  viewport of about 630 to 660 px after the browser's own chrome, so 523 to 553 px for the rail at scroll 0; a 600 px
  viewport leaves 493 px.

  The rail is tightened to fit that. One item is **38 px** tall: 3 px padding, the 20 px icon, 1 px, an 11 px line for the
  10 px name, 3 px padding; no gap between items (the whole 64 x 38 px cell is the button).

  | | PR 2 | PR 3 (with Layout) |
  |---|---|---|
  | Ten section items, 10 x 38 | 380 px | 380 px |
  | Scenarios at the bottom | 38 px | 38 px |
  | Layout at the bottom | | 38 px |
  | Rail padding, 6 px top and bottom | 12 px | 12 px |
  | Least space between the sections and the utilities | 8 px | 8 px |
  | **Total** | **438 px** | **476 px** |

  476 px fits the 493 px of a 600 px viewport with 17 px to spare, and the 523 to 553 px of a real 1366x768 laptop with
  47 to 77 px. **Under 600 px of viewport height the names are dropped** (`@media (max-height:599px)`): icons only at 32 px
  per item (6 + 20 + 6), 12 x 32 + 20 = 404 px, which fits a viewport down to about 510 px. Below that the rail scrolls
  inside itself as a last resort **[call]**. The builder confirms the figures by measurement; the test asserts every item is
  on screen at scroll 0 in a 1351x640 viewport with names and in a 1351x560 viewport without.
- **Tooltip [proposal].** Hovering or focusing an item shows the section's name and the one-line state of each of its groups
  (the text of the `.group-state` spans the group summaries already carry: "Housing: own, mortgage to 2041"). Built when the
  pointer enters or the item takes focus, so it costs nothing in a render. No marks on the icon. It is **a custom tooltip,
  not the native `title`**: a `title` shows on neither keyboard focus nor touch, and under 600 px of height the tooltip is
  the only visible name. One shared element (`role="tooltip"`, named by the item's `aria-describedby`), placed to the right
  of the item, shown on pointer enter and on keyboard focus (`:focus-visible`), hidden on pointer leave, blur, a click and
  Esc. Each button also keeps its `aria-label`. The phone grid always shows the names, so it needs no tooltip.
- **Semantics [proposal].** `<nav id="categoryRail" aria-label="Input sections">` of real `<button data-cat>` elements, each
  with `aria-expanded` and `aria-controls` naming the panel. A disclosure, not a tab list: a tab list cannot have nothing
  selected, and this panel can be closed. The `id` and the `button[data-cat]` selector are today's, so the tests that click
  `#categoryRail button[data-cat="housing"]` keep working.

### 5.3 The docked panel (desktop)

- **Docked [owner].** Clicking a rail item opens that section's groups in the panel between the rail and the results. The
  results narrow; nothing covers them. One section at a time. The panel stays open until the user closes it.
- **Closing [proposal].** Click the open rail item again, or the × in the panel's header. Clicking the results does not
  close it. **Esc does not close it** on desktop: Esc belongs to things that sit on top (the info bubble, the undo menu, the
  wizard, the expanded chart, the rail tooltip), and a person typing in a field presses Esc for those. **Ctrl+B** toggles
  the panel (reopening the section that was open last; Profile if none). `preventDefault` on the shortcut, since Firefox
  uses it for its bookmarks sidebar.
- **Header.** The section's name as a heading (`tabindex="-1"`, focused when the section is opened by keyboard; closing
  returns focus to its rail button), the ×, and under it the search box (5.5). The sub-line "2026 starting dollars" stays.
  Today's two header buttons go: `#sidebarCollapseBtn` (closing the panel replaces collapsing the sidebar) and
  `#searchCollapseBtn` (the pills it folded are gone and the search is one row) **[call]**.
- **Groups [proposal].** Groups keep their fold-open headers and state lines. A section with one group opens it
  (`openLoneGroup()`, already there). A group's open state stays page-only, never saved.
- **First visit and memory [proposal].** With no saved layout the panel opens on Profile. After that the planner remembers
  the last open section, or that the panel was closed.
  - **[call]** "No saved layout" includes a returning user's first load after the update. One exception: a browser whose
    old `fireCouplePlanner.sidebarCollapsed.v1` is `'1'` starts with the panel closed, since that user had chosen a hidden
    sidebar. The old keys (`sidebarCollapsed.v1` and `searchCollapsed.v1`) carry no country in their names
    (`src/shared/ui/layout/sidebar.js:23`, `:47`, `:52-53`), so both planners read the same value: each planner reads it
    once, on its first load without its own `.layout` key, and neither deletes it (the other planner may not have loaded
    yet). After that the old keys are not read or written.
- **Storage [proposal].** One layout-preferences key per planner, `storageKey + '.layout'` (the pattern
  `market-scenario-card.js` uses; `storageKey` already differs by country, which matters because the two built files can
  share a `file://` origin). A small JSON object with a version, the open section (or `null`) and, from PR 3, the card
  layout. Read once at start-up inside a wiring function; a missing or corrupt value falls back to the defaults without an
  error. Outside `state`, the undo history, the autosave gate and the scenario export.
- **Width [call].** The panel is about `clamp(340px, 25vw, 400px)` wide, not resizable in this series **[proposal]**. The
  rail is 64 px.

  The baseline is a real laptop, where the classic Windows scrollbar takes about 15 px of the window. The headline tiles
  switch to 2x2 when their row is under 860 px wide (`src/shared/ui/results/headline-tiles.js:17`), and the row is as wide
  as the results column (measured: 865.7 px in a 1366 px layout with no scrollbar, one row). With the scrollbar, the same
  window gives about 851 px: **on a 1366x768 Windows laptop the tiles are already 2x2 today**, and one row starts at a
  window of about 1,376 px. So the rule for the panel's width is not "keep one row at 1366" but "do not move that switch":

  | Window | Layout width (window - 15) | Results today | Panel | Results, panel open | Results, panel closed |
  |---|---|---|---|---|---|
  | 1280 px | 1,265 px | about 769 px (2x2) | 340 px | about 775 px (2x2) | about 1,137 px |
  | 1366 px | 1,351 px | about 851 px (2x2) | 342 px | about 855 px (2x2) | about 1,219 px |
  | 1440 px | 1,425 px | about 921 px (one row) | 360 px | about 907 px (one row) | about 1,289 px |

  Arithmetic, to be confirmed by measurement: today, layout width - 2 x page padding - 410 px sidebar - 22 px gap; with the
  rail, layout width - 64 - 2 x page padding - panel - 22 (open) or - 64 - 2 x page padding (closed). The page padding is
  `clamp(16px,2.5vw,38px)` a side, and `vw` counts the scrollbar. With a 25vw panel the tiles go to one row at a window of
  about 1,373 px with the panel open (1,376 px today), and from about 990 px with it closed. A 27vw panel, the first
  draft's figure, would have moved the switch to about 1,413 px. With an overlay scrollbar (macOS) every results figure is
  15 px larger, on both sides of the comparison. Between 821 and 1100 px the panel still docks at its 340 px floor; an
  overlay mode for narrow desktop windows is not in this series.
- **Opening and closing.** The grid column animates as the sidebar collapse does today (about 0.2 s, none under
  `prefers-reduced-motion`); the charts redraw once on `transitionend`; `syncPanelMaxHeight()` and the status bar's
  `--status-left` / `--status-w` (a ResizeObserver on `.content`) follow as they do for the collapse.

### 5.4 One reveal helper for every jump [proposal]

Today three pieces of code show a sidebar field, each its own copy: `revealField()` in
`src/shared/ui/inputs/estimate-review.js:21` (the review walk, the goal answers' links in
`src/shared/ui/results/guidance-answers.js`, US `claiming-card.js` and `roth-optimizer-controls.js`), `jumpToSearchField()`
in `src/shared/ui/inputs/field-search.js:72`, and `jumpToUnusualField()` in `src/shared/ui/results/unusual-warnings.js:31`.
The first two reset the filter to "All"; the third does not touch it. They also differ in what they open:
`estimate-review.js:30-31` and `unusual-warnings.js` open only the field's nearest group, `field-search.js:77-81` every
ancestor group.

From PR 2 there is one `revealField(idOrElement)` that every jump calls: it finds the field's top-level group, opens that
group's section (and the panel, if closed), opens **every** ancestor group, switches the phone to that section's screen,
flashes the field, lands it in the upper third (`fieldLandingTop()`) and focuses it. A test hook
`window.__test_revealField(id)` calls the same function. Nothing resets to "All" any more; the "All" button goes.

Every site that shows a field, or changes one out of sight, is handled in PR 2:

| Site | Today | From PR 2 |
|---|---|---|
| Review walk and goal-answer links (`estimate-review.js:21`) | resets to "All", opens the nearest group | the helper |
| Search result (`field-search.js:72`) | resets to "All", opens every ancestor | the helper |
| Unusual-assumption link (`unusual-warnings.js:31`) | no filter change: lands nowhere when another pill is on | the helper |
| US claiming and Roth links | call `revealField()` | import the helper |
| Search's first-match scroll (`field-search.js:250`, `scrollIntoView` on the first match while typing) | scrolls the list | kept; the match is displayed because a query suspends the section filter (5.5); checked that it scrolls the panel, not the page, on desktop |
| `#changeAssumptionsBtn` (`src/shared/ui/results/plan-status-bar.js:105-108`: `setMobileView('inputs')`, then `scrollTo` the top) | the Inputs tab | phone: opens the section grid; desktop, if it shows there: opens the panel on the last section |
| The resize listener (`src/shared/ui/layout/layout-listeners.js:34`) | reapplies the filter across 820 px | reapplies the open section (5.6); its comment at `:28-33` ("on mobile this always shows every group") is already stale and is rewritten |
| Undo and redo (`afterRestore()`, `src/shared/ui/plans/undo.js:35-47`) | redraws; restores focus only inside a list | see below |
| Plan Apply, claiming Apply and the other `toast: true` edits | change fields wherever they are | see below |

**Changes in a closed section [proposal].** An undo, a redo or an Apply can change a field in a section that is not open,
so nothing in the panel moves. The panel is not switched for the user: an edit they did not type should not take the
fields they are looking at away. Instead, where a toast already shows (the edits recorded with `toast: true`, such as plan
Apply and claiming Apply, `undo.js:140`), its text gains the section's name ("... in Strategy") when the changed fields are
not in the open section. A topbar undo or redo shows no toast today, and that is accepted: the undo menu's entry already
names the change, and the results show it. No mark is left on the rail (the anti-goal in section 2). If the owner wants
more, a "Show" link in the toast that calls `revealField()` is the next step.

The walk test in PR 2 opens another section first, then follows every row of the table, and includes a nested field (one
under Spending changes, `#spendingTierFields` inside `#spendingTiersGroup` inside Household spending), which only lands if
every ancestor group is opened.

### 5.5 Search [owner: the row stays; the behaviour below is a proposal]

The search box moves to the top of the open panel and keeps today's behaviour: it searches every section, filters the
panel to the matching fields, and on desktop lists them in its dropdown. While a query is typed the panel shows matches
from all sections (the section filter is suspended, which is today's "All" state kept as an internal mode with no button);
picking a result calls `revealField()`, which opens that field's section; clearing the query returns to the open section.
With the panel closed there is no search: opening any section brings it back. No keyword work, no palette. The owner is
lukewarm on search but chose to keep the row (2026-12-19); removing it later would be a small follow-up.

### 5.6 Phone (820 px and narrower), in PR 2

- **[owner]** One "Edit inputs" button opens a grid of the section icons (option 1 in `rail-docked-phone.html`: four
  columns, icon in a rounded square, name beneath). Tapping one fills the screen with that section's fields, with a back
  arrow to the grid.
- **[owner]** It ships in the same PR as the desktop rail. There is no release where the desktop has the rail and the
  phone still has the tabs and the pills.
- **[owner] The Inputs / Dashboard tabs go.** The phone shows the dashboard; "Edit inputs" is a fixed button at the bottom
  edge, in thumb reach. The grid and the section are the old Inputs view under a new entrance: `data-mobile-view` on
  `#workspace` and `setMobileView('inputs' | 'dashboard')` stay as the internal switch, so `revealField()`, the wizard's
  finish and `#changeAssumptionsBtn` keep working, and "inputs" shows either the grid or one section. The section screen's
  header has the back arrow (to the grid), the section name and a "Results" button (to the dashboard).
- **[proposal] The fixed button and the other things at the bottom edge.** Three fixed elements already live there:
  `.review-nav` (the review walk's pill, centred, `bottom:calc(16px + var(--keyboard-inset))`, z-index 40, `styles.css:107`;
  at 820 px and under, above the safe-area inset, `styles.css:255`), `.undo-toast` (centred, `bottom:26px`, z-index 70,
  `styles.css:251`; full width at `bottom:16px` under 520 px, `styles.css:252`) and `#unusualToast` (`bottom:86px` under
  520 px, `styles.css:252`). The rules:
  - "Edit inputs" shows on the dashboard view only, never on the grid or a section screen.
  - It is hidden while `.review-nav` shows: the walk's own "Next" already leads back to the fields, and the two would sit
    on the same spot.
  - While it shows, the two toasts are raised by its height (a CSS variable set from the button's measured height, added
    to their `bottom`), so a toast is never drawn over it or under it.
  - It sits above `env(safe-area-inset-bottom)`, with a z-index under the review pill's 40.
  - It does not ride up with the on-screen keyboard. While `--keyboard-inset` (set by `syncKeyboardInset()`,
    `src/shared/ui/layout/layout-metrics.js:15-20`) is above zero, a dashboard field is being typed in (a tile's withdrawal
    rate, the market scenario card), and the button is hidden so it cannot cover that field.
  - The dashboard gets bottom padding of the button's height, so the last card's last line can scroll clear of it.
- **[call]** The system back gesture follows the same path (section, grid, dashboard) through `history.pushState`, which
  works on `file://`; `popstate` is ignored while the wizard is open.
- **[call]** The one-line plan status bar stays stuck to the top of a section screen: on a phone it is the only trace of
  "watch the numbers change".
- **[owner]** A first visit on a phone lands on the dashboard with the example card, as a returning visit does; the card's
  "Enter your numbers" starts the wizard as today. (Today a first visit lands on the Inputs tab.)
- **Sticky measurements.** `syncPlanStatusOffsets()` measures three things besides the status bar: `.mobile-tabs`,
  `.panel-title` and `.field-search-wrap` (`layout-metrics.js:69-104`), which feed `--mobile-sticky-h`, `--panel-title-h`
  and `--field-search-h`. All three change in PR 2: the tabs go (their term leaves `--mobile-sticky-h`), `.panel-title` is
  hidden at 820 px and under today (`styles.css:255`) and becomes the section screen's header, and the search wrap sticks
  under that header.
- **Crossing 820 px.** The open section is one value for both widths. Today the resize listener reapplies the filter
  (`layout-listeners.js:34`) and `test_mobile_category_rail.js:127-134` checks that a filter chosen on a phone survives
  widening the window. The rule stays, restated: the open section survives a resize in both directions, and no width is
  left with groups hidden and no control on screen that shows them. Which phone screen a narrowed desktop window lands on
  (the dashboard, or the open section's screen) is settled in PR 2's plan; that check is rewritten for it.
- The grid shows no state lines and no marks: the owner chose the icon grid over a list with state lines.
- The mobile header toggle (`#mobileHeaderToggle`, which hides the tabs and the search) goes with the tabs.
- This takes the place of the "phone top bar" PR that was next in the earlier UI series
  (`docs/superpowers/specs/2026-12-18-ui-brainstorm.md`, M1 and M2); what is left of M1 (the wrapping top bar) is decided
  in PR 2's plan.

### 5.7 The wizard and the first-run card [proposal]

Unchanged in what they do. The example card sits above the workspace as today, with the panel open on Profile beside the
example's results. "Enter your numbers" opens the wizard, which overlays everything; finishing it scrolls to the guidance
card and leaves the panel as it was. The "Review" walk moves through sections by calling `revealField()`.

One existing fault matters here. `wireFirstRunBanner()` (`src/shared/ui/plans/saved-plan.js:92-101`) puts two listeners on
`.panel`, for `input` and for `change`, each `{ once: true, capture: true }`, and either one ends example mode. So typing in
the search box ends example mode, which also lifts the autosave gate and saves the untouched example. With the search box
in the panel header this stays true, and from PR 3 the Layout list's controls are inside `.panel` too.

The fix is a target check, and `once` cannot stay as it is: a listener that fires once and then ignores a search keystroke
would be spent. The two listeners stay attached until the first event whose target is a plan field, and are removed then;
they ignore events whose target is the search box (PR 2) or inside the Layout list (PR 3). The same pair of exclusions is
checked for the scroll-compensation listener (`src/shared/ui/inputs/input-gestures.js:21-27`, a document-level `change`
listener that acts on any checkbox, radio or select inside `.panel` and adjusts `panel.scrollTop`, or the page's scroll at
820 px and under): the search box is not one of its control types, the Layout list's checkboxes are, and its two scroll
containers must still be the right ones for the docked panel and for the phone's section screen. Scheduled: the search
box and the scroll containers in PR 2, the Layout list in PR 3.

### 5.8 An impact readout in the panel: not in this series [call]

Brainstorm-v2 X1 proposes a strip at the top of the panel with the verdict and a delta after each edit. Left out because the
verdict and the historical rate arrive in the deferred pass and after the backtest's 500 ms wait, so a delta needs its own
"measured before and after" bookkeeping; and because on desktop the docked panel already keeps the results in view, and on
the phone the status bar stays stuck above the fields. It can follow the series.

### 5.9 Result cards (PR 3) [proposal]

From brainstorm-v2 C1 to C5, cut to what needs no drag:

- **A card registry.** Every result card has a stable id (the timeline table's card in `sankeyCard.html` has none today) and
  one entry: title, whether it can be hidden, its size options, its default order. Per country: the US has the claiming,
  Roth bracket search and plan optimizer cards, Canada the meltdown search.
- **Hide (C1, I19).** A user's hide is its own class, never the `hidden` attribute, which the renderers own. A link that
  targets a hidden card (a goal answer, a move) shows it again. Methodology can collapse but not hide (it holds the
  limitations). A hidden or closed card is not drawn (`renderOpenCards()` already skips closed ones).
- **Pin to top (C2).** A pin on each card's header moves it directly under the headline tiles, in the order pinned; unpin
  returns it. A real DOM move, so reading and tab order follow.
- **The tool shelf (C3).** Closed analysis cards (bracket search, when to claim, plan optimizer, market scenario, cash flow
  diagram, methodology) render as compact tiles in one wrapping row, each with its title and a state line, instead of
  full-width one-line bars. Opening one makes it full width below the shelf. They stay `<details>` elements, so scripts
  that set `details.open` do not change. This needs no user setting, so it helps everyone.
- **Stepped sizes (C4).** Width Full or Half, Half only when the results column is at least about 1,100 px (in practice with
  the input panel closed); the main chart's height Compact, Standard or Tall. A `data-size` attribute, no free resize.
- **The Layout list (C1).** A Layout item at the bottom of the rail (beside Scenarios) opens the docked panel with every
  card as a row: show or hide, pin, up and down buttons, the size step. Conditional cards are listed greyed with the
  reason. "Reset layout" at the foot. On the phone it is one more tile in the grid. Its controls are excluded from the
  example-mode listener (5.7).
- **[call] C5 (expand a card into the results column) is not in PR 3.** The chart's existing full-window expand stays; C5
  replaces two expand implementations and is better done with PR 4.
- **[call] PR 3 may ship as two PRs** if it grows: 3a the registry, the shelf, hide and pin; 3b the Layout list, reorder
  and sizes.

## 6. Section mapping

"Group" is the group's title; "where" is the file that opens the `<details>`; "#" is today's DOM order. The last column is
the group's place in the DOM after PR 1's two moves.

### US (`src/us/index.html`)

| # | Group | Where | `data-cat` now | Section | Key | After PR 1 |
|---|---|---|---|---|---|---|
| 1 | Scenarios | `fieldSearch.html` | `scenarios` | Scenarios | `scenarios` | 1 |
| 2 | Tax filing status | US shell | `profile` | Profile | `profile` | 3 |
| 3 | State income tax | US shell | `profile` | Profile | `profile` | 4 |
| 4 | Timeline | `timelineGroupState.html` | `timeline` | Timeline | `timeline` | 5 |
| 5 | Income | `timelineGroupState.html` | `income` | Income | `income` | 6 |
| 6 | Retirement contributions | US shell | `income` | Income | `income` | 7 |
| 7 | Additional income | US shell | `income` | Income | `income` | 8 |
| 8 | Healthcare before Medicare | US shell | `spending` | **Benefits** | `benefits` | **19** (after today's group 19) |
| 9 | Household spending (holds the nested Spending changes) | US shell, `spendingTiersGroup.html` | `spending` | Spending | `spending` | 9 |
| 10 | Additional expenses | `spendingTiersGroup.html` | `spending` | Spending | `spending` | 10 |
| 11 | One-time expenses | `spendingTiersGroup.html` | `spending` | Spending | `spending` | 11 |
| 12 | Other loans | `spendingTiersGroup.html` | `spending` | Spending | `spending` | 12 |
| 13 | Children | `spendingTiersGroup.html` | `profile` | Profile | `profile` | **2** (first in Profile) |
| 14 | Assets | US shell | `assets` | Assets | `assets` | 13 |
| 15 | Retirement accounts | US shell | `assets` | Assets | `assets` | 14 |
| 16 | Market assumptions | US shell (closed in `medicalInflation.html`) | `assets` | **Markets** | `markets` | 15 |
| 17 | Housing | `medicalInflation.html` | `housing` | Housing | `housing` | 16 |
| 18 | Other assets | US shell | `assets` | Assets | `assets` | 17 |
| 19 | Retirement income & healthcare (Social Security, pensions) | US shell (closed in `ltcEnabled.html`) | `healthcare` | Benefits | `benefits` | 18 |
| 20 | Survivor planning | `ltcEnabled.html` | `extra` | Survivor | `survivor` | 20 |
| 21 | Withdrawal & tax strategy | US shell | `advanced` | Strategy | `strategy` | 21 |

Rows 20 and 21 correct the first draft, which had them the other way round: in the shell, Survivor planning
(`ltcEnabled.html:9`, closed at `src/us/index.html:250`) comes before Withdrawal & tax strategy (`src/us/index.html:251`).
The Canada table's rows 17 and 18 are corrected the same way (`src/canada/index.html:151`, `:159`).

The owner's list matches the source: every US group is in it. Groups per section: Profile 3, Timeline 1, Income 3,
Spending 4, Housing 1, Assets 3, Markets 1, Benefits 2, Strategy 1, Survivor 1, Scenarios 1. Notes:
- "Healthcare cost growth above inflation" is a field of Market assumptions (`medicalInflation.html`), so it is in Markets,
  not Benefits. The long-term care fields are inside group 19 (`ltcEnabled.html`), so they are in Benefits.
- Group 19's title "Retirement income & healthcare (Social Security, pensions)" becomes plain **"Benefits"** in PR 1
  **[owner]** (no "Medicare" in it). Canada's group 16 "Retirement income & healthcare (CPP, OAS, pensions)" becomes
  "Benefits" too **[call]**, so the two planners match.
- Three groups have a plain-text `<summary>` with no `.group-title` span: Scenarios (`fieldSearch.html:22`), State income
  tax (`src/us/index.html:53`) and Canada's Province of residence (`src/canada/index.html:40`). PR 1 gives them the span
  (the plan, Part 4), so the rail's tooltip and the tests read one selector.

### Canada (`src/canada/index.html`)

| # | Group | Where | `data-cat` now | Section | Key | After PR 1 |
|---|---|---|---|---|---|---|
| 1 | Scenarios | `fieldSearch.html` | `scenarios` | Scenarios | `scenarios` | 1 |
| 2 | Province of residence | Canada shell | `profile` | Profile | `profile` | 3 |
| 3 | Timeline | `timelineGroupState.html` | `timeline` | Timeline | `timeline` | 4 |
| 4 | Income | `timelineGroupState.html` | `income` | Income | `income` | 5 |
| 5 | Retirement contributions | Canada shell | `income` | Income | `income` | 6 |
| 6 | Additional income | Canada shell | `income` | Income | `income` | 7 |
| 7 | Household spending (holds Spending changes) | Canada shell, `spendingTiersGroup.html` | `spending` | Spending | `spending` | 8 |
| 8 | Additional expenses | `spendingTiersGroup.html` | `spending` | Spending | `spending` | 9 |
| 9 | One-time expenses | `spendingTiersGroup.html` | `spending` | Spending | `spending` | 10 |
| 10 | Other loans | `spendingTiersGroup.html` | `spending` | Spending | `spending` | 11 |
| 11 | Children | `spendingTiersGroup.html` | `profile` | Profile | `profile` | **2** (first in Profile) |
| 12 | Pre-retirement healthcare | Canada shell | `spending` | **Benefits** | `benefits` | **16** (after today's group 16) |
| 13 | Assets | Canada shell | `assets` | Assets | `assets` | 12 |
| 14 | Market assumptions | Canada shell (closed in `medicalInflation.html`) | `assets` | **Markets** | `markets` | 13 |
| 15 | Housing (with the FHSA fields) | `medicalInflation.html` | `housing` | Housing | `housing` | 14 |
| 16 | Retirement income & healthcare (CPP, OAS, pensions) | Canada shell (closed in `ltcEnabled.html`) | `healthcare` | Benefits | `benefits` | 15 |
| 17 | Survivor planning | `ltcEnabled.html` | `extra` | Survivor | `survivor` | 17 |
| 18 | Withdrawal & tax strategy | Canada shell | `advanced` | Strategy | `strategy` | 18 |

Canada has the same eleven sections and no group that does not map. Differences from the US:
- No Tax filing status and no State income tax: Profile is Children and Province of residence.
- No Retirement accounts and no Other assets group: **Assets is one group** in Canada, so the section opens it.
- No Canada-only group. The Canada-only fields sit inside shared-named groups: the FHSA fields in Housing, pension income
  splitting and the meltdown in Withdrawal & tax strategy, CPP and OAS in group 16.
- **[call, owner-approved]** "Pre-retirement healthcare" goes to Benefits, like the US group ("all healthcare in one
  place"), although its three fields are payroll health and dental premiums and the pay frequency.

## 7. Sketches

Desktop, panel open, scrolled so the status bar shows (the results narrow). The rail starts at the top bar's bottom edge
and runs to the window's bottom; the panel is a card inside the page padding, level with the results under the status bar:

```
+-----------------------------------------------------------------------------------+
| F  FIRE Planner V257                  Get started  Dark  Print  CSV  Undo  Reset  |  top bar (sticky)
+------+----------------------------------------------------------------------------+
| (o)  |                         +------------------------------------------------+ |
|Profil|                         | Comfortable: money lasts to 100             v  | |  status bar: over the
| [#]  |                         +------------------------------------------------+ |  results column only
|Timeln| +---------------------+ +----------+ +----------+ +----------+ +---------+ |
|>[$]< | | Income           x  | |   tile   | |   tile   | |   tile   | |  tile   | |
|Income| | [ search fields   ] | +----------+ +----------+ +----------+ +---------+ |
| [=]  | |---------------------| +------------------------------------------------+ |
|Spend | | v Income            | |                                                | |
| [^]  | |   Partner A pay [ ] | |                   main chart                   | |
|Housng| |   Partner B pay [ ] | |                                                | |
| ...  | | > Retirement contrib| +------------------------------------------------+ |
|      | |   15% each          | [Bracket search] [When to claim] [Optimizer] ...   |
|      | | > Additional income |                                                    |
|Scenar| |   none              |                                                    |
+------+-+---------------------+----------------------------------------------------+
  rail    docked panel             results (never covered)
  64 px   340-400 px, inside main's padding
```

At scroll 0 the disclaimer strip is above the top bar, and in example mode the first-run card lies across the panel and the
results (to the right of the rail), above both. Desktop, panel closed: the rail, then the results across the rest of the
window. No item on the rail is marked open.

Phone, three screens:

```
 Dashboard                  Grid ("Edit inputs")         One section
+----------------------+   +----------------------+   +----------------------+
| Comfortable - to 100 |   | <  Edit inputs       |   | Comfortable - to 100 |  status bar, stuck
| +------+ +------+    |   |                      |   | <  Income    Results |
| | tile | | tile |    |   | [o]   [#]  [$]  [=]  |   | [ search fields    ] |
| +------+ +------+    |   | Prof  Time Inc  Spnd |   |----------------------|
| +------------------+ |   | [^]   [B]  [~]  [+]  |   | v Income             |
| |      chart       | |   | Hous  Aset Mkts Bene |   |   Partner A pay  [ ] |
| +------------------+ |   | [%]   [u]  [L]       |   |   Partner B pay  [ ] |
|                      |   | Strat Surv Scen      |   | > Retirement contrib |
| [   Edit inputs    ] |   |                      |   | > Additional income  |
+----------------------+   +----------------------+   +----------------------+
  fixed button: hidden during the review walk and while the keyboard is up
```

## 8. Delivery: scope of each PR

The staging is the owner's **[owner]**, and so is the phone shipping with the desktop rail **[owner]**; the rest of each
scope is **[proposal]**.

| PR | Scope | Ships alone because |
|---|---|---|
| 1 | Regroup and rename the categories on today's pill row: the `data-cat` keys, the pill labels and order, the two group moves, the wizard's "Other items" sentence. "All" stays, every jump still resets to it. | It is today's sidebar with clearer names; a cheap test of the section list before any icon is drawn. |
| 2 | The rail and the docked panel on desktop, and on the phone "Edit inputs", the grid, the section screen and the back path; the reveal helper and every jump site; search into the panel header; the layout-preferences store; the collapse buttons, the tabs, the pills, the mobile header toggle and "All" removed. | Data entry is complete at every width; there is no in-between phone state. |
| 3 | Result cards: the registry, the tool shelf, hide, pin, stepped sizes, the Layout list (may split into 3a and 3b). | It wants the rail of PR 2 for the Layout item, and nothing else. |
| 4 | Later: drag cards on the page, resize by dragging, and expand a card in place (C5). | Optional once the Layout list can reorder. |

The plan document gives one paragraph per PR (files, tests, badges, docs) and the full plan of PR 1.

## 9. Risks

1. **Jump links.** A jump that is not moved to `revealField()` silently does nothing when its field is in a closed section.
   `jumpToUnusualField()` already has this fault today with a pill selected. PR 2's test walks every row of the table in
   5.4 with a different section open, a nested field included.
2. **UI tests that fill fields.** There are 60 root `test_*.js` scripts and 108 scripts under `tests/` (many of them
   Playwright). A Playwright action on an element that is not displayed waits its full 30 s. After PR 2 a field outside
   the open section is not displayed. Proposed answer **[call]**: a test-only global, read when the rail is wired, that
   shows every section in the panel (the internal "All" state search uses), preloaded for every root script by
   `tests/ui_scripts.js` the way `tests/helpers/hold-guidance.js` is, with the rail's own scripts on an opt-out list; the
   Playwright scripts under `tests/` that fill sidebar fields set it themselves. The alternative is a
   `__test_revealField` call before each fill in every script.

   **`tests/snapshot_ui.js` is a named consumer of that global.** It records two things a section filter would change.
   Its hidden list (`:78`) holds the ids whose `hidden` property is true; a closed section is hidden with
   `style.display`, not the `hidden` attribute, so that list does not see sections at all. Its text (`:269`) is
   `main.innerText`, which leaves out anything under `display:none`: with one section open, the baselines would hold the
   labels and state lines of that section only, and a change to a field's label in any other section would pass
   unnoticed. So `snapshot_ui.js` sets the show-every-section global before the page loads, and its baselines keep covering
   the text of all sections. The baselines still change in PR 2 (the rail's names, the removed pills and tabs) and in PR 1
   (the pill labels and the two moves), intended both times: `npm run snapshot:update`, said in the commit.
3. **The sidebar collapse.** `#sidebarCollapseBtn`, `#searchCollapseBtn`, the `sidebar-collapsed` and `search-collapsed`
   classes, their two saved keys and the `transitionend` redraw are all replaced by the panel's open and closed states.
   `test_collapsible_banners.js` and `test_first_screen.js` read them. The status bar's `--status-left` / `--status-w`
   follow `.content` through a ResizeObserver and should need nothing, but are checked.
4. **Sticky offsets.** The rail and the panel are sticky under the top bar, at different offsets (5.2); the panel's header
   (title, search) is sticky inside the panel (`--panel-title-h`, `--field-search-h`; the pills' own sticky rule goes). On
   the phone the stack is the status bar, the section header and the search; `syncPlanStatusOffsets()` loses the tabs and
   re-measures the other two (5.6). All verified with a wheel gesture. No ancestor of the rail or the panel may get
   `overflow-x:hidden`.
5. **Width changes.** Opening and closing the panel redraws every canvas and can flip the tiles between one row and 2x2;
   one redraw at the end of the transition, and the reader's place in the page should not jump. The panel's width must not
   move the window width at which the tiles switch (5.3).
6. **Example mode.** Typing in the search box ends example mode today (5.7); the fix needs the target check and the
   removal of `once`. The Reset path and the first-run card are checked again with the panel open.
7. **Version badges.** Three PRs each bump both badges (PR 4 later). If another PR merges in between, the numbers in the
   plan shift: each PR takes the next free number at build time.
8. **Rail colours and size.** The idle grey in the dark theme is near the contrast line, and the names are 10 px (5.2).
9. **The two group moves (PR 1).** The review walk and the ties in "Fill these in next" follow DOM order
   (`computeCountedEstimateIds()` sorts by document position, `src/shared/ui/inputs/estimate-badges.js:58-63`), and so do
   the tab order and the order of search results. All three change for the fields of the moved groups; intended, and a
   test that encodes the old order is updated. One Canada info bubble says "the post-retirement line below"
   (`src/canada/index.html:78`); after the move that line is above. The plan lists what was checked.
10. **The phone's bottom edge.** Four fixed things can want the same spot: "Edit inputs", the review pill and the two
    toasts (5.6). PR 2's test shows each pair together at 390x844 and checks that no two rectangles overlap.
11. **Changes out of sight.** An Apply or an undo can change a field in a closed section (5.4). The toast names the
    section; a topbar undo does not, which is accepted for now.
12. **PR 2 is large.** It now holds the desktop and the phone. Its plan may build it as two commits or two stacked
    branches, as long as one PR merges: the owner's rule is that no release has the rail without the phone.

## 10. What is left to the builder

- The icon drawings: the mockups' symbols are the starting set; Survivor (two people, one faded) and Strategy (a knight) are
  picked by the owner and drawn in section 11. The owner sees the final set before PR 2 merges.
- The exact panel clamp and the rail's item size, by measurement at 1280, 1366 and 1440 px of window width less the 15 px
  scrollbar, and at viewport heights of 560, 600 and 640 px.
- The rail's height rule at scroll 0 (the same live-top measurement as the panel, or a simpler one that passes the test).
- `<main>`'s left padding beside the rail (kept, or reduced).
- The module split for PR 2 (a `reveal-field` module, a layout-preferences module in `src/shared/ui/layout/`), kept free of
  import cycles (`tests/ui_cycles.js`).
- Which scripts go on the opt-out list of the show-all-sections preload, found by running `npm run test:ui`.
- Which phone screen a narrowed desktop window lands on (5.6).
- The state line of each closed card on the tool shelf (PR 3), and the registry's fields.

## 11. Open questions for the owner (none left) and the icons

None left for the owner: the icons are picked (below).

Resolved since the first draft: the rail item is "Scenarios"; Canada's Pre-retirement healthcare is in Benefits; groups
may move in the markup (Children first in Profile, pre-retirement healthcare after the pensions group);
`docs/reference.md` is updated in each PR. Resolved 2026-12-19 **[owner]**: the US benefits group is titled just
"Benefits" (no "Medicare"; done in PR 1); the search row stays in the panel (5.5); on the phone a first visit lands on
the dashboard, and the Inputs / Dashboard tabs give way to the "Edit inputs" button (5.6); Strategy's icon is a chess
piece, the **knight**; Survivor's icon is **two people, one faded** (dashed). Their drawings (24 x 24 viewBox,
stroke style like the rest of the set):

```html
<symbol id="i-strategy" viewBox="0 0 24 24"><path d="M7 20h11"/><path d="M8 20c0-3 1.5-4.5 3-6l-3.5-1.5L9 9l3-5 1.5 2C17 7 18 11 17 20"/><circle cx="12.2" cy="8.6" r=".6"/></symbol>
<symbol id="i-survivor" viewBox="0 0 24 24"><circle cx="8.5" cy="8" r="3"/><path d="M3 20a5.5 5.5 0 0 1 11 0"/><circle cx="16.5" cy="8" r="2.6" stroke-dasharray="2 2"/><path d="M14.5 14a5 5 0 0 1 6.5 6" stroke-dasharray="2 2"/></symbol>
```

The builder may refine the knight's outline at 20 px, keeping it recognisably a knight.

## 12. The decisions in one place

**Owner decisions (fixed)**
1. Approach 1: the category filter becomes the rail, one list of groups, ids kept.
2. Staged delivery, in the order names, rail, cards, drag.
3. The eleven sections, their names, the regrouping, the rail's look and colours, the docked panel that never covers the
   results, no "changed" marks on the icons, the phone's "Edit inputs" grid.
4. The phone chooser ships in PR 2 with the desktop rail; the series is four PRs.
5. The rail keeps its names down to about 600 px of viewport height (38 px items) and drops to icons under that.
5a. (2026-12-19) The US benefits group is titled just "Benefits", in PR 1 (Canada's follows as a call); the search row
   stays; a phone's first visit lands on the dashboard and the Inputs / Dashboard tabs go; Strategy's icon is a chess
   piece (the knight); Survivor's is two people, one faded.

**Calls the owner approved (fixed)**
6. The rail item is "Scenarios"; its key stays `scenarios`. The other keys are the section names (`benefits`, `strategy`,
   `survivor`, new `markets`).
7. Canada's Pre-retirement healthcare goes to Benefits.
8. Groups move in the markup in PR 1: Children first in Profile; pre-retirement healthcare after the Social Security /
   CPP and pensions group.
9. Each PR updates `docs/reference.md`.

**Proposals (open to change in the PR's plan)**
10. One reveal helper for every jump, opening every ancestor group (5.4).
11. An Apply's toast names the section it changed when that section is closed; a topbar undo shows nothing extra (5.4).
12. The panel opens on Profile on a first visit and then remembers the last open section, or that it was closed (5.3).
13. Closing: the open item again or the ×; not Esc, not a click on the results; Ctrl+B toggles (5.3).
14. One `storageKey + '.layout'` key per planner (5.3); the panel is not resizable.
15. A custom tooltip with the groups' state lines, shown on hover and on keyboard focus (5.2); disclosure semantics.
16. Search: today's behaviour, moved; a query suspends the section filter; no search while the panel is closed (5.5).
17. The phone's fixed button: dashboard only, hidden during the review walk and while the keyboard is up, toasts raised
    above it (5.6).
18. The scope of each PR beyond the owner's staging (section 8); the result cards as described in 5.9.

**Calls not yet seen by the owner (to check)**
19. Group titles are not changed in PR 1, except that three plain summaries gain a `.group-title` span around the same
    text; the "All" pill stays until PR 2, and the Scenarios pill is last.
20. The rail is flush left under the top bar (a wrapper around the rail and `<main>`), not a column inside the workspace
    grid, and not full window height with the "F" mark on it; the panel stays a card inside `<main>`'s padding with
    today's sticky offset (5.2).
21. Under about 510 px of viewport height the icon-only rail scrolls inside itself.
22. The idle grey is lightened if it measures under 4.5:1.
23. Panel width about `clamp(340px, 25vw, 400px)`, chosen so the tiles' one-row switch stays at about the same window
    width as today; no overlay mode for narrow desktop windows.
24. `#sidebarCollapseBtn` and `#searchCollapseBtn` are removed; an old "sidebar collapsed" choice starts the panel closed,
    read from the shared old key by each planner once.
25. A returning user's first load after the update opens on Profile.
26. Keyboard: Tab order and Ctrl+B only; no arrow-key movement along the rail and no Alt+number shortcuts.
27. The search box no longer ends example mode (a fix of an existing fault, in PR 2); the Layout list likewise in PR 3.
28. Phone: the tabs and the header toggle go; "Edit inputs" is fixed at the bottom; back gesture through
    `history.pushState`; the status bar stays on the section screen; a first visit lands on the dashboard.
29. Tests: a preloaded test-only "show every section" global rather than editing every script; `tests/snapshot_ui.js` sets
    it too.
30. No impact readout in this series; C5 (expand in place) moves to PR 4; PR 3 may split in two.
31. Badges: one bump of both shells per PR, taking the next free number.
