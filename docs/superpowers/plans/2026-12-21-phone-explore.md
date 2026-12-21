# Phone first screen, PR B: Explore — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a phone (820 px and under) the dashboard's bottom bar holds two buttons, **Edit inputs** and **Explore**; Explore
opens a full-screen grid of tiles (Goals, Fill these in next, every result card but the main chart and More results, then
Layout) that replaces the page's tool shelf, and Layout leaves the inputs grid for it. Above 820 px nothing changes.

**Architecture:** A fourth phone screen, `phoneScreen === 'explore'`, in `mobile-view.js` (the same `showPhoneScreen` / `back()`
/ history / back-gesture path as the inputs grid), a new module `src/shared/ui/layout/explore.js` that builds the tiles from
`cardEntries()` on every arrival and acts on a tap (`openGoalsDialog`, `setGuidanceListOpen` + `revealCard`, `revealCard`,
the Layout section), a new partial for the screen and its icons, and CSS appended to the phone block. No engine, `state`, undo
or autosave change; Explore is UI state only (`phoneScreen` is not saved).

**Tech Stack:** plain ES modules under `src/`, esbuild, Playwright root scripts.

**Spec:** `docs/superpowers/specs/2026-12-20-phone-first-screen-design.md`, "PR B: Explore" (B1-B3), the PR B test bullet, and
the owner's answers (2026-12-20, every default taken: phone only; Explore's tiles are Goals, Fill these in next, every result
card but the main chart and More results, then Layout; More results is not a tile; Layout's back returns to Explore). PR A's
plan `docs/superpowers/plans/2026-12-20-phone-declutter.md` (merged as #190, US V261 / Canada V126) built the hooks this PR
uses ("What PR B builds on" at its end) and its Decisions bind here. Background: `docs/architecture/inputs-and-ui.md`, "The
phone's screens" (around line 1058), "The result cards: the registry, the tool shelf and `revealCard()`" (around 718) and
"The card preferences, the Layout list, pins and sizes" (around 771).

**Status:** plan only, reviewed on Opus twice and on Fable once (History, at the end); to be approved by the owner, then built.

---

## Owner questions

Answered 2026-12-21: keep the scenario comparison tile (D6); Explore replaces the shelf, and a closed tool card leaves the
page on the phone (D11). None block the plan. The choices the design left open are under "Decisions" with a one-line reason each; the owner may
overrule any of them at review.

## Rulings from PR A that bind this PR

(From PR A's Decisions and its build ledger, `phone-declutter-build-ledger.md`.)

- CI runs on Ubuntu, whose fonts are 8-15% wider: a check asserts behaviour (one line, inside the window, two columns), never a
  few px of slack; a fit that depends on the font is printed as info.
- A test waits on the state a listener writes (`__test_inputSection().phone`, `history.state.fp`, a class), never only on a
  media query's `matches` or a fixed time.
- No `checkVisibility()` in `src/` (Safari); `src/` tests "displayed" with `getClientRects().length > 0`. The test script may
  use `checkVisibility()`.
- `phone-screen-change` (`document`, `detail: { screen, from }`) is dispatched by `showPhoneScreen` once the screen changed;
  `showPhoneScreen` scrolls to the top for every screen before it dispatches, and a caller that shows a card scrolls after it.
- Phone means `max-width:820px`; above 820 px the layout, the tab order and the roles are unchanged, every new element is
  `display:none` there by CSS (no `hidden` attribute of its own), and every phone-only attribute is set by script only on the
  phone.
- `test_phone_first_screen.js` already takes about 160 s alone: the new checks reuse one page per planner where the check is
  not about the load path (`setViewportSize`, `__test_phoneScreen`), and never wait on a non-displayed element.

## Decisions (the design left these to the plan)

- **D1, the bar:** one fixed container `#dashBar` (`class="dash-bar phone-bar"`) holds `#editInputsBtn` and `#exploreBtn`, two
  equal columns. `syncPhoneBar()` writes `hidden` on the container (the review pill, the on-screen keyboard, above 820 px) in
  place of `#editInputsBtn`, so the two buttons always hide together and `--phone-bar-h` is measured from the container (the
  `.phone-bar` it already finds). Edit inputs keeps its blue look; Explore is the card colour with a blue border and blue text
  (one primary action, one secondary). Why: the spec's "one `.phone-bar` container". The `hidden` write above 820 px is
  today's `#editInputsBtn` behaviour moved to the container, a named exception to PR A's "no `hidden` attribute of its own"
  (it is why the snapshot's hidden list changes, Task 5).
- **D2, `data-mobile-view` on Explore:** `inputs`, as for the grid (`showPhoneScreen` writes `'dashboard'` for the dashboard and
  `'inputs'` for every other screen, unchanged). Explore hides `<main>` the way the grid does, so the value has no visible
  effect; keeping the one rule leaves the two JS readers (`plan-status-bar.js`, `wizard.js`) as they are.
- **D3, history:** Explore is a depth-1 entry, `{ fp: 'explore', depth: 1 }`, like the grid. Any section screen shown from Explore
  (in practice Layout; also a `revealField()` while Explore shows, such as the unusual-value toast's button) is depth 2 and goes
  back to Explore; never narrow this to `openSection === 'layout'`. `back('explore')` from it steps the history back one entry (`history.go(-1)`), the grid's rule, now shared
  by both depth-1 screens.
- **D4, focus:** arriving on Explore focuses `#exploreTitle`, or the Layout tile when coming back from the Layout screen (as the
  grid focuses the section's tile). Leaving Explore, or the Layout screen opened from it, for the dashboard focuses `#exploreBtn`
  (today `#editInputsBtn` for every return).
- **D5, the tiles are built on every arrival** (a `phone-screen-change` to `explore` while `isPhone()`), never above 820 px, so
  the 1280 DOM holds only the empty `#exploreTiles`. Things change while Explore shows: the top bar stays on screen (it is
  outside `.app-body`), so Undo or the ⋯ menu's Reset can flip a card's `hidden` (conversions, a comparison, a claim) and change the
  goals (Reset never returns to example mode: the `example-mode` class is added only at start-up, `saved-plan.js:93`); the goals
  pop-up opens over Explore; and the renders and the guidance job rewrite the shelf lines and the guidance count.
  So, while `phoneScreen === 'explore'` and `isPhone()`, Explore **updates the existing tiles in place** (each line and dimmed
  state; no rebuild, so the focused tile, and the pop-up's opener, stay connected) on three events: `card-lines-change`
  (dispatched by `refreshShelfLines()` at its end: the full render, the deferred pass, and once at start-up; and by
  `renderScenarioComparison()` at its end, which writes the overlay and comparison cards' `hidden` after `refreshShelfLines()` in
  `render()` (US render.js 330 / 344, Canada 173 / 187) and is called alone from `scenarios.js` 32, 53, 77, 118), `guidance-change`
  (dispatched by `guidance.js` after `renderGuidance` writes the count, lines 254, 286, 333: the guidance job's slices and
  `setGoal`, so the Goals line follows a chip picked in the pop-up and the Fill count follows an Undo) and
  `goals-dialog-close` (dispatched by `closeGoalsDialog`). It **rebuilds** only on `card-layout-change` (a hide changes the list of
  tiles; it cannot happen on Explore today, but the hook is cheap), keeping the focus on the tile with the focused tile's key
  when it is still there. Every "absent" read is the `hidden` attribute, never client rects (`main` is `display:none` on
  Explore, so no card has rects there); example mode is `#workspace.example-mode` (the guidance card is hidden there by CSS,
  not by its attribute). The back gesture while the goals pop-up is open over Explore: `popstate` is ignored under a modal
  (`mobile-view.js`'s `modalShowing()`), so the history is at the dashboard entry while Explore shows; `ownState('explore')` is
  then null, `#exploreBackBtn` shows the dashboard without a history step (as with the wizard today). Known hole, not fixed
  (the grid has the same today): after that gesture the Layout tile pushes its depth-2 entry right above the dashboard entry,
  so "‹ Explore" (`go(-1)`) lands on the dashboard (Review Focus 1).
- **D6, which cards:** `cardEntries()` in registry order (the default order, stable whatever the person's Layout order), less
  `mainChartCard` and `moreResultsCard` (spec, Q4), less a card the person hid (`isCardHidden(id)`: the hide is theirs, and the
  Layout tile's line says "N hidden"; a tile would undo the hide for good through `revealCard`). The spec's list omits the
  scenario comparison (`scenarioCompareCard`); it is a registry card like the overlay, so it is a tile too (dimmed while no
  scenarios are compared). A card the country does not have is absent from `cardEntries()` (Canada: the claiming card and the
  plan optimizer).
- **D7, a dimmed tile** (a card whose `hidden` attribute is set: the overlay and the comparison while nothing is compared, the
  bracket search while conversions / the meltdown are off, the claiming card with nothing to claim): `aria-disabled="true"`, its
  line is the card's `data-card-when` (as the Layout list shows it), a tap does nothing. It stays focusable (a screen reader hears
  why it is off). In example mode the Goals and Fill these in next tiles are dimmed the same way with the line "Once you enter
  your numbers" (the guidance card, the chips' and answers' home, is hidden in example mode).
- **D8, the lines:** one reader each, exported from `card-layout.js` and used by the Layout list and Explore alike:
  `cardWhen(entry)` (moved from `layout-list.js:46-48`'s `whenOf`: the `data-card-when` of the element or its summary) and
  `cardLine(entry)` (the line `refreshShelfLines()` computes for a shelf card: the dynamic claiming / optimizer status while
  there is one, else the summary's `data-shelf-line`; for a div card its own `data-shelf-line`; `refreshShelfLines()` then
  writes `cardLine(e)`). A dimmed card with no `data-card-when` shows "Not shown with your current inputs". A div card's line is
  a new `data-shelf-line` on its element
  (overlay: "Your saved scenarios on one chart"; comparison: "Your saved scenarios side by side"; timeline table: "Account
  balances at milestone ages"). Goals: "Pick what you want answered" with no goal chosen, else "N chosen", N =
  `chosenGoals(state).length` (`src/shared/core/inputs/guidance-scope.js`: a couples goal does not count for a single person).
  Fill these in next: `#guidanceCount`'s text without its brackets ("23 of 47 estimated"), or, while the card has `data-none`,
  `#guidanceList`'s own one line ("All your numbers are filled in." or "Nothing in scope is still estimated.", `guidance.js:154`);
  while the count is still empty (the guidance job has not written it), "Fields still on an estimate". Layout: `cardLayoutSummary()` ("Default layout", "1 hidden,
  2 pinned").
- **D9, the icons:** new 24×24 stroke symbols in the rail's style (`fill="none"`, `stroke="currentColor"`, 1.7 stroke, round
  caps) in the new partial's sprite: `i-explore` (a compass), `i-goals` (a target), `i-fill` (a checklist), `i-overlay` (two
  crossing lines), `i-compare` (two columns), `i-table` (a grid), `i-bracket` (steps), `i-claim` (a calendar with a tick),
  `i-optimizer` (a dial), `i-flow` (bands from left to right), `i-method` (a book). Market scenario reuses `i-markets`, Layout
  `i-layout` (both in the rail's sprite). The implementer draws them; the owner approves them at the PR's real-phone step.
- **D10, the Layout screen from Explore:** the same section screen as today (`setOpenSection('layout', { openLone: true })`,
  `showPhoneScreen('section')`), with the back button reading "‹ Explore" and going back to Explore; the bottom bar shows Results
  only (Layout leaves the Previous / Next order on the phone: `sectionOrder()` drops `layout`, so its index is -1 and both steps
  hide). The grid's Layout tile is hidden on the phone by CSS (not by its `hidden` attribute, which `category-rail.js` owns); the rule
  has the same specificity as `.input-rail button[data-cat]{display:flex}` (styles.css:24, (0,2,1)) and wins by source order, so
  it sits in the appended phone block.
  Above 820 px the rail's Layout item is unchanged.
- **D11, the shelf on the phone:** `.content>.tool-shelf{display:none}`. A shelf card the person opens (from Explore or a link)
  leaves the shelf and shows full width as today; closing it puts it back on the hidden shelf, so it leaves the page. If the
  focus was inside it (its summary) and the dashboard shows, it moves to `#exploreBtn` (`preventScroll`), where the card is
  found again, or to `#planVerdict`'s toggle (`#planVerdict .banner-toggle`) when the bar is hidden (the review pill, the
  keyboard). No other close moves the focus. A pinned card is
  never on a shelf and is unchanged.
- **D12, Fill these in next:** the tile calls `setGuidanceListOpen(true)` then `revealCard('guidanceCard')` (the shared "show a
  thing on the dashboard" path: it switches to the dashboard, scrolls and flashes); `#guidanceCard` joins the phone's
  scroll-margin rule beside `.metrics` (its flash already shows: it is a `.callout`, and styles.css:91 has
  `.callout.flash-highlight`). The
  focus then goes to `#guidanceHeadText`, or, with `data-none` (the head is hidden), to `#guidanceList` given `tabindex="-1"`
  by script on the phone only.
- **D13, the focus after a card tile:** `revealCard(id)` leaves the focus where `showPhoneScreen('dashboard')` put it
  (`#exploreBtn`, D4); Explore then focuses the card's `<summary>` (a `<details>` card) or its `.result-head h2` given
  `tabindex="-1"` by script on the phone only (a div card), with `preventScroll` (the smooth scroll is `revealCard`'s), so a
  keyboard or screen-reader user lands in the card. The Fill tile focuses `#guidanceHeadText`.
- **D14, a tile's accessible name** is its name only: `aria-labelledby="exploreName-<key>"` (the name span) and
  `aria-describedby="exploreLine-<key>"` (the line span; a child's text would otherwise join the name), so a screen reader hears
  "Market scenario, button, Try a crash…" and a dimmed tile is announced unavailable via `aria-disabled`.
- **Owner one-liners** (not blocking; the defaults are built unless the owner says otherwise at review): D6, the scenario
  comparison is a tile though the spec's list omits it (**owner, 2026-12-21: keep it**); D11, closing a tool card on the phone takes it off the page (Explore
  opens it again) (**owner, 2026-12-21: Explore replaces the shelf; keep it**).

## Global Constraints

- Phone means `max-width:820px`. Above 820 px the behaviour, the tab order, the roles and the layout are unchanged: `#dashBar`
  and `#exploreScreen` are `display:none` there by CSS and the tiles are never built.
- Every existing id is kept, one element per id; no listener is rebound. `#editInputsBtn` keeps its id, label and click.
- No `state` field is added; nothing is saved but what `setOpenSection('layout')` already saves (the open section, as the grid's
  Layout tile does today).
- Touch targets: 44 px for the two bar buttons and each tile, 38 px or more for `#exploreBackBtn` (the grid's back is 40).
- Widths checked: 320, 360, 375, 390 (844 tall), 600×844, 768×1024, 667×375, and 1280×900; both planners everywhere.
- Root UI scripts wait on conditions, never fixed times; no assertion depends on a few px of slack.
- Never commit real personal financial figures (public repo): the tests use the example households and edits of them.
- Version badges: US V262 / Canada V127 (main is V261 / V126 on 2026-12-21 and no branch holds V262; take the next free pair
  if a merge takes these first), both shells, in Task 5.
- Implementers on Sonnet or Opus, never Fable or Haiku; every review on Opus.
- Docs: each task updates the docs its change affects in its own commit (CLAUDE.md: the same commit); the badges stay in Task 5.

## Review Focus

1. **The history across Explore and Layout.** Dashboard → Explore → Layout → back → Explore → back → dashboard, by the buttons,
   by the back gesture and mixed, and Results from the Layout screen (two entries back): a wrong depth leaves a stale entry, so
   one more back gesture leaves the page or lands on a screen twice. Pinned in Task 3 (checks 10.3-10.5). Known, not changed: a 820 px crossing (`layout-listeners.js:49`, `push: false`) and the
   test hook `__test_phoneScreen` show a screen without trimming the history, so after either a stale entry stays; the checks
   below never assert `history.state` after one, and the history checks reach every screen by its own buttons.
2. **A card closed on the phone leaves the page** (its tile goes back to the hidden shelf). The focus must not be lost to
   `<body>` and nothing must throw. Pinned in Task 4 (check 11.3).
3. **Conditional, hidden and missing cards.** A dimmed tile must not reveal anything (`revealCard` of a `hidden` card returns
   null, and the phone must stay on Explore), a card the person hid has no tile, and Canada has no claiming or optimizer tile.
   Pinned in Task 2 (checks 9.1, 9.3, 9.7).
4. **The goals pop-up over Explore.** Closing it stays on Explore with the focus on the Goals tile and the tile's line current;
   crossing to 1280 px with it open closes it. Pinned in Task 2 (checks 9.4, 9.8).
5. **The two-button bar at 320 px and when it must hide.** Both labels on one line, not cut; the review pill and the on-screen
   keyboard hide both buttons; `--phone-bar-h` follows the container. Pinned in Task 1 (checks 8.1, 8.5) and the retargeted
   `test_phone_inputs.js` check 7.

Also pinned, lower risk: a window widened across 820 px while Explore shows gives the desktop back unchanged and narrowing
again lands on the dashboard (check 8.6); the Explore screen has no horizontal overflow at every width (check 12.2).

---

## Files

- Create: `src/shared/ui/layout/explore.js`, `src/shared/partials/exploreScreen.html`
- Modify: `src/us/index.html`, `src/canada/index.html` (the bar, the include, badges), `src/shared/partials/panelHeader.html`
  (the back button's name span), `src/shared/partials/overlayCard.html`, `src/shared/partials/retireAssets.html` (the
  comparison card), `src/shared/partials/sankeyCard.html` (the timeline table) (`data-shelf-line` on each)
- Modify: `src/shared/styles/styles.css` (line 230's `.edit-inputs-btn` rules; the appended phone block)
- Modify: `src/shared/ui/layout/mobile-view.js`, `src/shared/ui/layout/card-layout.js` (`cardWhen`, `cardLine`, the
  `card-lines-change` dispatch, D11's focus move), `src/shared/ui/layout/layout-list.js` (`whenOf` → `cardWhen`),
  `src/shared/ui/plans/scenario-comparison.js` (the `card-lines-change` dispatch),
  `src/shared/ui/results/goals-dialog.js` (the close event), `src/us/main.js`, `src/canada/main.js`
- Modify (tests): `test_phone_first_screen.js`, `test_phone_inputs.js`, `test_card_layout.js`, `test_input_rail.js`,
  `test_result_cards.js`, and any script the Task 4 audit finds
- Modify (docs): `docs/architecture/inputs-and-ui.md`, `docs/architecture/test-inventory.md`, `README.md`, `CLAUDE.md`,
  `docs/reference.md`, `docs/superpowers/inventory/*` (`npm run analyze`)

## The test script

`test_phone_first_screen.js` (in `SHOW_ALL_OFF`, not in `HOLD_OFF`) gets `check8` … `check12`, one per task, each run for both
planners from the main loop after `check7`. They use the script's helpers (`openPhone`, `endExample`, `settle`, `until`,
`shown`, `rect`, `overflow`, `inside`, `closePage`, `flushGuidance`, `openGoals`) and two new ones (Task 1):

- `screenIs(page, s)` — `until(page, (x) => window.__test_inputSection().phone === x, s)`; and `entryIs(page, s)` —
  `until(page, (x) => history.state && history.state.fp === x, s)` (the back steps are asynchronous). A check asserts
  `entryIs` only on a path made by the screens' own buttons and the back gesture, never after a crossing or
  `__test_phoneScreen` (Review Focus 1).
- `tiles(page)` → `[{ key, off, name, line, left, top, height }]` for each `#exploreTiles .explore-tile` (`key` its
  `data-explore`, `off` its `aria-disabled === 'true'`).

---

### Task 1: The two-button bar and the Explore screen (B1, B2's screen)

**Files:** both shells (the `#editInputsBtn` line: US 432, Canada 269; `<!-- @@include exploreScreen -->` right after `<!--
@@include inputRail -->`: US 23 and the same line in Canada), create `src/shared/partials/exploreScreen.html`, `mobile-view.js`,
`styles.css`, create `explore.js` (the wiring only; tiles in Task 2), both `main.js` (`wireExplore()` right after
`wirePhoneInputs()`: US 142, Canada 116), `test_phone_first_screen.js`, `test_input_rail.js`, `test_phone_inputs.js`.

**Interfaces:**
- Markup, both shells: `<div class="dash-bar phone-bar" id="dashBar"><button type="button" class="edit-inputs-btn"
  id="editInputsBtn"><svg class="rail-icon" …><use href="#i-edit"/></svg>Edit inputs</button><button type="button"
  class="explore-btn" id="exploreBtn"><svg class="rail-icon" …><use href="#i-explore"/></svg>Explore</button></div>` (the svg
  attributes as `#editInputsBtn`'s today; `phone-bar` moves from the button to the container).
- `exploreScreen.html`: a hidden sprite (`<svg width="0" height="0" style="position:absolute" aria-hidden="true"
  focusable="false">` with the D9 symbols) and `<nav class="explore-screen" id="exploreScreen" aria-labelledby="exploreTitle"><div
  class="rail-grid-head explore-head"><button type="button" id="exploreBackBtn" class="rail-back"><span aria-hidden="true">‹</span>
  Results</button><h2 id="exploreTitle" tabindex="-1">Explore</h2></div><div class="explore-tiles" id="exploreTiles"></div></nav>`.
- `mobile-view.js`:
  - `phoneScreen` takes `'explore'` too; the header comment says four screens.
  - `showPhoneScreen`: the pushed depth is `screen === 'grid' || screen === 'explore' || from === 'dashboard' ? 1 : 2`. Focus:
    `'explore'` → `#exploreTitle` (Task 3 adds the Layout tile case); `'dashboard'` → `#exploreBtn` when `from === 'explore'`
    (Task 3 adds the Layout screen), else `#editInputsBtn`.
  - `back(target)`: the grid branch serves both depth-1 screens: `if (target === 'grid' || target === 'explore') { if (st.depth
    === 2) history.go(-1); else history.replaceState({ fp: target, depth: 1, load: loadToken }, ''); }`.
  - `syncPhoneBar()`: reads `#dashBar` where it read `#editInputsBtn` (the `hidden` writes, the early return, the comments);
    `#sectionNav` unchanged.
  - `wirePhoneInputs()`: `#exploreBtn` click → `showPhoneScreen('explore')`; `#exploreBackBtn` click → `back('dashboard')`.
- Produces `src/shared/ui/layout/explore.js` (line 1: `// Explore, the phone's results menu: a full-screen grid of tiles for the goals, "Fill these in next", the result cards and Layout`):
  `export function wireExplore(): void` (Task 1: nothing yet but the module and its call; Task 2 fills it). Every listener in
  it acts only while `isPhone()` (`phone-only.js`): `showPhoneScreen` dispatches `phone-screen-change` above 820 px too (for
  example `__test_phoneScreen('explore')` at 1280).

CSS:
- Line 230 (the 820 px block): the `.edit-inputs-btn{position:fixed;…;box-shadow:…}` rule, `.workspace[data-mobile-view="dashboard"]
  .edit-inputs-btn{display:flex}` and `.edit-inputs-btn[hidden]{display:none!important}` are replaced by
  `.dash-bar{position:fixed;left:16px;right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px);z-index:35;
  grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}`, `.workspace[data-mobile-view="dashboard"] .dash-bar{display:grid}`,
  `.dash-bar[hidden]{display:none!important}`, `.edit-inputs-btn,.explore-btn{display:flex;align-items:center;
  justify-content:center;gap:8px;min-width:0;min-height:44px;border-radius:12px;padding:12px 10px;font-family:inherit;
  font-weight:800;font-size:.95rem;white-space:nowrap;box-shadow:0 10px 26px rgba(0,0,0,.25)}`, `.edit-inputs-btn{background:
  var(--blue);color:#fff;border:0}`, `.explore-btn{background:var(--card);color:var(--blue);border:1px solid var(--blue)}`,
  `.dash-bar .rail-icon{width:20px;height:20px;flex:none}`; and in the appended block `@media(max-width:360px){.edit-inputs-btn,
  .explore-btn{padding:12px 6px;gap:5px;font-size:.88rem}.dash-bar .rail-icon{width:18px;height:18px}}`. The space at 320: the
  bar is 320 − 32 = 288 px, each column (288 − 8) / 2 = 140 px; less 12 px of padding, an 18 px icon and a 5 px gap leaves
  105 px for "Edit inputs" at .88rem (14.1 px) bold, about 80 px in Inter and about 88 px in DejaVu Sans Bold (CI); at 390 the
  column is 175 px with 20 + 20 + 8 taken, 127 px for .95rem (about 95 px in DejaVu).
- Base (outside any media): `.dash-bar,.explore-screen{display:none}` (line 12 keeps `.edit-inputs-btn{display:none}`).
- Appended phone block: `.app-body[data-phone-screen="explore"] main{display:none}`,
  `.app-body[data-phone-screen="explore"] .explore-screen{display:block;padding:16px}`, `.explore-head{margin-bottom:14px}`,
  `.explore-head h2{margin:0;font-size:1.05rem;color:var(--ink2)}`, `.explore-head h2:focus{outline:none}`,
  `.explore-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}`.

- [ ] **Step 1: Checks 8.x** in a new `check8(browser, file)` (one page at 390 after `endExample` unless said), plus the two
  helpers above:
  - 8.1 `#dashBar` displayed; `#editInputsBtn` and `#exploreBtn` displayed, the same top, widths within 1 px of each other,
    each 44 px or taller, each inside the window, each label on one line and not cut (`scrollWidth <= clientWidth` of the
    button; the label's width and the room left print as info at each width); `--phone-bar-h` is `Math.ceil(innerHeight - dashBar.top) + 'px'`. The same at 320×844 (`setViewportSize`, then
    `settle`).
  - 8.2 Click `#exploreBtn`: `screenIs('explore')`, `entryIs('explore')`; `#appBody` `data-phone-screen="explore"`; `history.state` is `{ fp:
    'explore', depth: 1 }` (the `load` token aside); `#exploreScreen` displayed, `main` not, `#dashBar` not, `#categoryRail` not;
    `document.activeElement.id === 'exploreTitle'`, its text `Explore`; `#exploreBackBtn`'s text `‹ Results` (whitespace
    collapsed) and 38 px or taller; `scrollY === 0`; no overflow.
  - 8.3 Click `#exploreBackBtn`: `screenIs('dashboard')`, `entryIs('dashboard')`, focus on `#exploreBtn`, `#dashBar` displayed.
  - 8.4 The back gesture: Explore again, `page.goBack()`: `screenIs('dashboard')`, focus on `#exploreBtn`; a second Explore and
    `#exploreBackBtn`, then `entryIs('dashboard')` and `history.length` is the same as after the first round (no stale entry
    piles up). This check runs on a fresh page (no earlier `__test_phoneScreen` or crossing on it).
  - 8.5 Covered: `#reviewEstimatesBtn` starts the walk (it goes to a section screen and shows `#reviewNav`); back on the
    dashboard with the walk open by `page.goBack()` (as `test_phone_inputs.js:612` does; wait `screenIs('dashboard')`):
    `#dashBar.hidden === true` and neither button displayed; `#reviewNavClose`: both displayed again.
  - 8.6 Crossing: on Explore, `setViewportSize(1280×900)`: `#exploreScreen` and `#dashBar` not displayed, `main` displayed,
    `#dashBar.hidden === true`; back to 390×844: `screenIs('dashboard')` only (`layout-listeners.js` shows it with `push: false`,
    so `history.state.fp` stays `'explore'`: known, Review Focus 1) and `#dashBar` displayed. This page is not used for a
    history check afterwards. A page loaded at 1280: `#exploreTiles` has no children, `#dashBar` not displayed.
- [ ] **Step 2:** `npm run build`, `node test_phone_first_screen.js`. Must fail: 8.1-8.6 (no `#exploreBtn`). The earlier checks
  pass.
- [ ] **Step 3:** Implement as above; `npm run analyze` (the new module).
- [ ] **Step 4: Retarget:** `test_input_rail.js:857` reads `document.getElementById('dashBar').hidden` (check 26's label says
  "the bar hidden"); `test_phone_inputs.js` check 7 (lines 595, 600, 606, 618) also asserts `#exploreBtn` is displayed exactly
  when `#editInputsBtn` is; check 7's toast check (line 581) measures `btnBox` from `#dashBar`, not `#editInputsBtn`. Build; `node test_phone_first_screen.js`, `node test_phone_inputs.js`, `node test_input_rail.js`,
  `node test_card_layout.js`: pass.
- [ ] **Step 5: Docs (this commit).** `inputs-and-ui.md`, "The phone's screens": four screens; the dashboard's bar `#dashBar`
  with Edit inputs and Explore (D1); the Explore screen (`#exploreScreen`, `#exploreBackBtn`, `#exploreTitle`, depth 1, D3, D4);
  `syncPhoneBar` measures the container. `test-inventory.md`: checks 8.x; the two retargets.
- [ ] **Step 6:** Commit ("Phone first screen B1: Edit inputs and Explore on the dashboard's bar; the Explore screen").

### Task 2: Explore's tiles (B2)

**Files:** `explore.js`, `card-layout.js` (`cardWhen`, `cardLine`, the dispatch), `layout-list.js` (`whenOf` replaced),
`scenario-comparison.js` (the dispatch), `goals-dialog.js` (`closeGoalsDialog`), the three partials with a div card
(`data-shelf-line`), `styles.css`, the test.

**Interfaces:**
- Consumes: `cardEntries()`, `isCardHidden(id)`, `revealCard(id)`, `cardLayoutSummary()` (`card-layout.js`);
  `openGoalsDialog(opener)` (`goals-dialog.js`); `setGuidanceListOpen(open)` (`guidance.js`); `phoneScreen` (`mobile-view.js`);
  the `phone-screen-change` event.
- `goals-dialog.js`: `closeGoalsDialog()` dispatches `document.dispatchEvent(new CustomEvent('goals-dialog-close'))` after the
  focus returns to the opener.
- `card-layout.js` produces `export function cardWhen(entry): string` and `export function cardLine(entry): string` (D8);
  `layout-list.js`'s `whenOf` is replaced by `cardWhen`; `refreshShelfLines()` writes `cardLine(e)` and ends with
  `document.dispatchEvent(new CustomEvent('card-lines-change'))` (every call: the full render, the deferred pass, and once from
  `wireCardLayout` at start-up). `renderScenarioComparison()` (`scenario-comparison.js`) ends with the same dispatch (D5).
- `explore.js` produces:
  - `export function paintExplore(): void` — rebuilds `#exploreTiles`' children (`replaceChildren`) from the D6 list in this
    order: `goals`, `fill`, the cards, `layout`. Each tile: `<button type="button" class="explore-tile" data-explore="<key>"><svg
    class="rail-icon" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><use href="#<icon>"/></svg><span
    class="explore-name">Name</span><span class="explore-line">Line</span></button>` (built with `createElement` /
    `createElementNS`, no `innerHTML`). A dimmed tile (D7) also has `aria-disabled="true"` and the class `explore-tile-off`.
    Names: "Goals", "Fill these in next", the entry's `title`, "Layout". Lines: D8. The name span has
    `id="exploreName-<key>"`, the line span `id="exploreLine-<key>"`, and the tile `aria-labelledby` / `aria-describedby` at them
    (D14). Icons: D9, by key (`goals`, `fill`,
    `layout`) or card id; an id with no icon gets `i-layout` (a future registry card still gets a tile).
  - `export function refreshExploreLines(): void` — rewrites each existing tile's line and dimmed state (`aria-disabled`, the
    class) in place, a write only when it changed.
  - `wireExplore()` (each listener only while `isPhone()`): `phone-screen-change` with `detail.screen === 'explore'` →
    `paintExplore()`; `card-lines-change`, `guidance-change` and `goals-dialog-close` while `phoneScreen === 'explore'` →
    `refreshExploreLines()`;
    `card-layout-change` while `phoneScreen === 'explore'` → `paintExplore()`, then the focus back on the tile with the
    previously focused tile's key if there is one (`preventScroll`); a delegated `click` on `#exploreTiles`: the tile under the
    target, ignored when `aria-disabled="true"`; `goals` → `openGoalsDialog(tile)`; `fill` → `setGuidanceListOpen(true)`,
    `revealCard('guidanceCard')`, then D12's focus (`preventScroll`); a card id → `revealCard(id)`, then D13's
    focus; `layout` → Task 3.

Markup: `data-shelf-line` on `#overlayCard`, `#scenarioCompareCard` and `#timelineTableCard` (D8's texts).

CSS (appended phone block): `.explore-tile{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0;
min-height:44px;padding:12px;text-align:left;background:var(--card);border:1px solid var(--line);border-radius:14px;
color:var(--ink2);font-family:inherit;cursor:pointer}`, `.explore-tile .rail-icon{width:24px;height:24px;flex:none}`,
`.explore-name{font-weight:800;font-size:.9rem;line-height:1.2;overflow-wrap:anywhere}`, `.explore-line{font-size:.76rem;
line-height:1.25;color:var(--muted);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}`,
`.explore-tile-off{opacity:.55;cursor:default}` (a disabled control: WCAG 1.4.3 does not apply), and `#guidanceCard` added to
the phone's `.metrics,.goal-answers,.goals-edit-row{scroll-margin-top:…}` rule (D12).

- [ ] **Step 1: Checks 9.x** in `check9` (one page at 390 after `endExample`, on Explore through `#exploreBtn`, unless said):
  - 9.1 The keys in order are, US: `['goals','fill','scenarioCompareCard','overlayCard','timelineTableCard','rothOptimizerCard',
    'claimingCard','planOptimizerCard','marketScenarioCard','sankeyCard','methodologyCard','layout']`; Canada: the same without
    `claimingCard` and `planOptimizerCard`. For each card tile `off` equals `document.getElementById(key).hidden`, and an `off`
    tile's line equals the card's `data-card-when` (on the element or its summary). Names: `Goals`, `Fill these in next`, the
    bracket search `Roth conversion bracket search` (US) / `RRSP meltdown bracket search` (Canada), `Layout` last. Two distinct
    lefts, at most two tiles per row, every tile 44 px or taller and inside the window, no overflow; the same at 320×844.
  - 9.2 Lines (after `flushGuidance(page)`; the script holds the guidance jobs): `sankeyCard`'s is `One year's money in and where it goes`; `timelineTableCard`'s `Account balances at milestone
    ages`; `goals` `Pick what you want answered`; `fill` matches `/^\d+ of \d+ estimated$/`; `layout` `Default layout`.
  - 9.3 A dimmed tile: `overlayCard` (`off`, `aria-disabled="true"`); click it: still `screenIs('explore')`, `#overlayCard`
    still `hidden`, focus on the tile. The computed name is the name alone:
    `page.getByRole('button', { name: 'Market scenario', exact: true })` has count 1 (on Explore), and the tile's
    `aria-describedby` element's text is its line.
  - 9.3b A change while Explore shows: the tiles' state comes from the attribute, so flip the real control inside
    `page.evaluate`: `document.getElementById('rothConvEnabled').click()` (US; Canada `meltdownEnabled`: the flags `render.js`
    reads for `#rothOptimizerCard.hidden`, US 323 / Canada 169; its `change` runs the full `render()`, as
    `test_card_layout.js:415` does; never `__test_editState`, which does not render, `test_result_cards.js:184`), then
    `__test_flushRender()`: the bracket search's tile `off` equals `#rothOptimizerCard.hidden` again (it
    flipped) without leaving Explore, the focus (put on that tile first, and back on it after the click) on the tile with its
    key; put the flag back by a second click.
  - 9.4 Goals: click the tile: `#goalsDialog` displayed, the screen still `explore`, `#exploreScreen` displayed behind it; click
    the first enabled chip, press Escape: the pop-up closed, `screenIs('explore')`, `document.activeElement.dataset.explore ===
    'goals'`, the Goals line `1 chosen`, and `__test_getState().guidanceGoals.length === 1`. Undo it through the pop-up again (the
    chip, Escape): `Pick what you want answered`.
  - 9.5 A card tile: click `sankeyCard`'s: `screenIs('dashboard')` and `entryIs('dashboard')` (the tile's `history.go(-1)`
    lands later than the screen change; every check that reopens Explore after a card or Fill tile waits `entryIs('dashboard')`
    first, or the late `popstate` pulls the page back to the dashboard: 9.5, 9.6, 11.3); `#sankeyCard` is open, its parent not a `.tool-shelf`, and
    (wait) its top within `[0, innerHeight)`; `document.activeElement` is `#sankeyCard > summary` (D13); it has `flash-highlight`, read in the same `waitForFunction` that sees it (as
    `test_wizard_accounts.js:76` captures the flash before its 2.6 s timer ends it). Back to Explore, click `timelineTableCard`'s: the dashboard with `#timelineTableCard`'s
    top within the window and the focus on its `.result-head h2`.
  - 9.6 Fill these in next: click its tile: `screenIs('dashboard')`, `entryIs('dashboard')`; `#guidanceCard` has `data-open`, `#guidanceList` displayed,
    the card's top within `[0, innerHeight)` (wait), the focus on `#guidanceHeadText`.
  - 9.7 A card the person hid: `__test_cardLayoutSet('setCardHidden', 'sankeyCard', true)`, Explore: no `sankeyCard` tile, the
    Layout line `1 hidden`; `__test_cardLayoutSet('resetCardLayout')` after.
  - 9.8 The pop-up across 820 px: open it from the Goals tile, `setViewportSize(1280×900)`: the pop-up closed, `#guidanceGoals`
    back in `#guidanceCard`; back to 390: `screenIs('dashboard')` only (a crossing does not trim the
    history: Review Focus 1).
  - 9.9 Example mode (a fresh page, no edit; `#workspace` has `example-mode`): `goals` and `fill` `off`, each line `Once you
    enter your numbers`; a click on `goals` opens nothing; the card tiles as in 9.1. Then, on a page that ended example mode, choose a
    goal (the Goals tile's pop-up), then Reset through the ⋯ menu while Explore shows (accept the confirm): the screen stays
    `explore` and the Goals line goes back to `Pick what you want answered` (through `card-lines-change` / `guidance-change`,
    after `flushGuidance`).
- [ ] **Step 2:** Build, run. Must fail: 9.1-9.9 and 9.3b (no tiles).
- [ ] **Step 3:** Implement; `npm run analyze` (the new exports).
- [ ] **Step 4:** Build; `node test_phone_first_screen.js`, `node test_card_layout.js` (the div cards' attributes and the
  Layout list's when-lines through `cardWhen`), `node -r ./tests/helpers/show-all-sections.js test_result_cards.js` (the shelf
  lines through `cardLine`), `node test_guidance.js`: pass.
- [ ] **Step 5: Docs (this commit).** `inputs-and-ui.md`, "The phone's screens": the tiles (D5-D9, D12), `paintExplore` /
  `refreshExploreLines`, `goals-dialog-close`; "The result cards": the div cards' `data-shelf-line` and that Explore reads the
  lines `refreshShelfLines()` writes. `README.md` (the phone paragraph, around line 149): the bar's Explore button and its grid
  (Goals, Fill these in next, each result card, a dimmed tile says when its card shows). `test-inventory.md`: checks 9.x.
- [ ] **Step 6:** Commit ("Phone first screen B2: Explore's tiles: goals, fill these in next, the result cards").

### Task 3: Layout moves to Explore (B2.4, decision 9, Q5)

**Files:** `mobile-view.js`, `explore.js`, `panelHeader.html`, `styles.css`, the test, `test_card_layout.js`,
`test_phone_inputs.js`.

**Interfaces:**
- `panelHeader.html`: the back button's text becomes `<span aria-hidden="true">‹</span> <span class="panel-back-name">All
  sections</span>` (its `textContent` unchanged). styles.css:230's `.rail-back>span,.panel-title .panel-back>span{font-size:1.3rem;
  line-height:1;…}` (the arrow's size) narrows to `.rail-back>span[aria-hidden],.panel-title .panel-back>span[aria-hidden]`, so the
  name keeps the button's .85rem.
- `mobile-view.js`:
  - A module-level `let sectionFrom = 'grid'` (the screen a section screen was opened from, `'grid'` or `'explore'`): written in
    `showPhoneScreen` when `screen === 'section'` (`from === 'explore' ? 'explore' : 'grid'`), right after `phoneScreen` is
    written and before the `!phone()` early return, before anything reads it; the
    `.panel-back-name` text then is `Explore` when `sectionFrom === 'explore'`, else `All sections` (a write only when it
    changed).
  - `#panelBackBtn` click → `back(sectionFrom)` (was `back('grid')`), and the `input-section-empty` handler's `back('grid')`
    (mobile-view.js:205-207) the same. The comments follow: the module header (four screens, the dashboard's two-button bar),
    `sectionOrder()`'s ("Layout last" goes: Layout is not a step on the phone). `field-search.js`'s own listener on it (it clears a typed
    query) is unchanged.
  - Focus: `'explore'` with `from === 'section'` → the Layout tile (`#exploreTiles [data-explore="layout"]`, built by the
    arrival's `paintExplore` in the dispatch that runs before the focus); `'dashboard'` with `from === 'section' && sectionFrom ===
    'explore'` → `#exploreBtn`.
  - `sectionOrder()` drops `layout` (`.filter((key) => key !== 'layout' && !sectionEmpty(key))`): on the phone Layout is not a
    step of Previous / Next, and on the Layout screen both steps hide (index -1).
  - `popstate`: unchanged (an entry's `fp` of `'explore'` shows Explore; the Layout section's entry is depth 2 above it).
- `explore.js`: the `layout` tile → `setOpenSection('layout', { openLone: true })` (`category-rail.js`), then
  `showPhoneScreen('section')`.
- CSS (appended phone block): `.input-rail button[data-cat="layout"]{display:none}` (the grid; the same specificity as
  `.input-rail button[data-cat]{display:flex}` at styles.css:24, so it wins by its later place, D10).

- [ ] **Step 1: Checks 10.x** in `check10` (one page at 390 after `endExample`):
  - 10.1 The grid (`#editInputsBtn`): eleven tiles displayed (filtered by `getClientRects().length`), in rows of 4, 4 and 3,
    no `layout`; no overflow; then `#gridBackBtn` (never `__test_phoneScreen`, which leaves a stale entry), `entryIs('dashboard')`.
  - 10.2 Explore → the Layout tile: `screenIs('section')`, `__test_inputSection().open === 'layout'`, `history.state` `{ fp:
    'section', depth: 2 }`; the `.panel-back-name`'s computed `font-size` equals `#panelBackBtn`'s; `#layoutList` displayed; `#panelBackBtn` text `‹ Explore`; `#sectionResultsBtn` displayed,
    `#sectionPrevBtn` and `#sectionNextBtn` not; focus on `#panelSectionTitle`; no overflow. Then the same screen at 320×844 (it
    lost the 320 px coverage of `test_phone_inputs.js` checks 14 and 15h, which walk the grid's tiles): no overflow,
    `#panelBackBtn` and `#panelSectionTitle` inside `.panel-title`, no `#layoutList .field` past the panel's content edge.
  - 10.3 `#panelBackBtn`: `screenIs('explore')`, `entryIs('explore')`, focus on the Layout tile; then `#exploreBackBtn`:
    `screenIs('dashboard')`, `entryIs('dashboard')`, focus on `#exploreBtn`.
  - 10.4 The back gesture twice from the Layout screen (Explore → Layout, `goBack()`, `goBack()`): Explore, then the dashboard;
    `history.length` is its value right after the page loaded plus 2 (Explore's entry and the Layout section's: forward
    entries stay until a new push replaces them), the same after a second round (the page is fresh: no crossing or
    `__test_phoneScreen` on it before).
  - 10.5 Results from the Layout screen (Explore → Layout → `#sectionResultsBtn`): `screenIs('dashboard')`, `entryIs('dashboard')`,
    `history.state.depth === 0` (two entries back in one step), focus on `#exploreBtn`.
  - 10.6 A section from the grid after Layout from Explore: Edit inputs → Income: `#panelBackBtn` text `‹ All sections`, its
    click goes to the grid (`screenIs('grid')`); on Scenarios (the last tile) `#sectionNextBtn` is not displayed.
  - 10.7 1280: the rail's Layout item displayed; a click on it opens `#layoutList` in the docked panel (as today).
- [ ] **Step 2:** Build, run. Must fail: 10.1-10.5 (Layout still on the grid, no tile action). Pass before and after (guards):
  10.6's grid half, 10.7.
- [ ] **Step 3:** Implement.
- [ ] **Step 4: Retarget:**
  - `test_card_layout.js` `checkPhone` (lines 451-499): check 15's grid is eleven tiles (filtered by `getClientRects().length`, as its line 458 already does) in rows of 4, 4 and 3 with no `layout`
    (label: "the grid: eleven tiles in rows of 4, 4 and 3, no Layout (it is on Explore)"); Layout is opened by `#exploreBtn`
    then `#exploreTiles [data-explore="layout"]` (in place of `railClick(page, 'layout')`, back from the grid first by `#gridBackBtn`, then wait for `history.state.fp === 'dashboard'`); the screen check's back text is `‹ Explore` and its label says so ("with ‹ Explore and
    Results on the bottom bar (no Previous or Next)"), asserting `#sectionPrevBtn` not displayed too.
  - `test_phone_inputs.js`: the phone grid's tiles are `KEYS` (line 18, the eleven sections; `RAIL_KEYS` and its comment on line 19-20 are removed if nothing else reads them); check 2
    (line 498-506) filters the tiles by `getClientRects().length` (the CSS-hidden Layout button is still in the query) and is
    eleven tiles, rows `[4,4,3]`, keys `KEYS`; check 10 (line 705) loops over `KEYS` and its label
    says "the eleven section screens" (the Layout screen's overflow is check 10.2 of the new script); check 11 (line 725)
    reads `KEYS` ("the other ten sections show"); check 15a (line 214) and check 17 (line 416) pick the tiles by
    `!b.hidden && b.dataset.cat !== 'layout'` (as `test_phone_first_screen.js:569` does; no screen change, so no stale
    history entry), so the last tile is Scenarios and Layout is not opened from the grid.
  Build; `node test_phone_first_screen.js`, `node test_card_layout.js`, `node test_phone_inputs.js`, `node test_input_rail.js`:
  pass.
- [ ] **Step 5: Docs (this commit).** `inputs-and-ui.md`, "The phone's screens" (the grid of eleven tiles; Layout from Explore,
  `sectionFrom`, "‹ Explore", Previous / Next without Layout) and "The card preferences, the Layout list" (on the phone it opens
  from Explore). `README.md`: "a grid of twelve tiles (the eleven sections and Layout)" becomes "a grid of eleven tiles, one per
  section", and Layout is under Explore. `test-inventory.md`: checks 10.x and the retargets.
- [ ] **Step 6:** Commit ("Phone first screen B2: Layout moves from the inputs grid to Explore").

### Task 4: The tool shelf leaves the phone (B2, decision 9)

**Files:** `styles.css`, `card-layout.js` (the `toggle` listener in `wireCardLayout`), the test, `test_result_cards.js`, and
the scripts the audit finds.

**Interfaces:**
- CSS (appended phone block): `.content>.tool-shelf{display:none}` (beats `.tool-shelf{display:grid}` and the 520 px rule by
  specificity).
- `card-layout.js`, the shelf card's capture `toggle` listener: after `placeCards()` and `keepInView(e.el)`, when
  `isPhone()` (`phone-only.js`) and `phoneScreen === 'dashboard'` (imported from `mobile-view.js`, which `card-layout.js` already imports), the card is closed, it
  has no client rects (it went back to the hidden shelf), and the focus was inside it (`e.el.contains(active)`, `active` read
  **before** `placeCards()`), focus `#exploreBtn` when `#dashBar` is displayed, else `#planVerdict .banner-toggle`
  (`preventScroll`, D11). Above 820 px the shelf shows, the card has rects, and nothing changes.

- [ ] **Step 1: Checks 11.x** in `check11` (one page at 390 after `endExample`):
  - 11.1 No `.content > .tool-shelf` displayed; each closed shelf card not displayed; `#mainChartCard`, `#timelineTableCard` and
    `#moreResultsCard` displayed.
  - 11.2 `__test_revealCard('marketScenarioCard')`: the card open, displayed, outside any `.tool-shelf`.
  - 11.3 Close it by a click on its summary (`page.click('#marketScenarioCard > summary')`; it is displayed): it is not displayed,
    then (wait: the `toggle` event is asynchronous) `document.activeElement.id === 'exploreBtn'`, no page error. A card closed
    by script with the focus elsewhere (`#marketScenarioCard.open = false` after reopening it, the focus on
    `#planVerdict > .banner-toggle`): wait until the card has no client rects, then the focus is still on that toggle. Explore still lists it (open again from its tile, after `entryIs('dashboard')`: displayed).
  - 11.4 A pinned shelf card (`__test_cardLayoutSet('setCardPinned', 'sankeyCard', true)`, closed): it is displayed on the
    dashboard (pinned cards are never on a shelf); reset after.
  - 11.5 1280 (`setViewportSize`): the shelf displayed with its closed tiles, as today.
- [ ] **Step 2:** Build, run. Must fail: 11.1, 11.3's focus. Pass before and after (guards): 11.2, 11.4, 11.5.
- [ ] **Step 3:** Implement.
- [ ] **Step 4: Retarget and audit.**
  - `test_result_cards.js` `phoneChecks` check 10 (lines 329-338): at 390 no `.content > .tool-shelf` is displayed and every
    closed shelf card is not displayed (label "10. 390x844: no tool shelf (its cards are on Explore)"); the overflow half stays.
  - **Audit:** every Playwright `click` / `locator` / `tap` on a shelf card's `summary` (`rothOptimizerCard`, `claimingCard`,
    `planOptimizerCard`, `marketScenarioCard`, `sankeyCard`, `methodologyCard`) in a root `test_*.js` or `tests/*.js`, checked
    against the page's width at that line. Found on 2026-12-21: `test_bracket_search.js` 216-384, `test_card_layout.js` 538, 550,
    `test_conversion_schedule.js` 149, `test_history_bond_range.js` 123, `test_market_scenario.js` 58, `test_plan_optimizer.js`
    86, 555, `test_plan_optimizer_history.js` 90, 223, 366, 369, `test_result_cards.js` 209, 221, `tests/conversion_refine.js`
    309; each looked like a 1280-1400 px page at a glance, and the scripts with phone excursions (`test_bracket_search.js` 312
    and 401, `test_conversion_schedule.js` 266, 346, 457, `test_history_bond_range.js` 176, 282, `test_market_scenario.js` 135 and
    514, `test_plan_optimizer.js` 404, `test_plan_optimizer_history.js` 388) must be read: one that clicks or waits for a closed
    shelf card at 820 px or under is retargeted to `__test_revealCard(id)` (or the click moved to the desktop width), and the
    list of what was changed goes in the commit message. An excursion that only reads an open card needs nothing. Widen the
    grep to `.open = ` and to visibility waits (`waitForSelector`, `toBeVisible`, `checkVisibility`) on a shelf card: the 390 px
    `test_sankey.js` (isMobile) and `test_claiming_card.js` open their cards with `.open = true` (they leave the shelf, so they
    pass), but a wait on a closed card's visibility at 390 would now time out.
  Build; `npm run test:ui` (the whole runner, since the audit spans it) and every audited `tests/*.js` script
  (`node tests/conversion_refine.js`, and any other the audit names; they run under `npm test`, not `test:ui`): pass.
- [ ] **Step 5: Docs (this commit).** `inputs-and-ui.md`, "The result cards": on the phone no shelf is displayed (D11), Explore
  lists its cards, a closed card leaves the page and the focus goes to `#exploreBtn`. `CLAUDE.md`, the Inputs invariant's phone
  sentence ("At 820 px and under, Get started, …"): add "the tool shelf is not displayed (a closed shelf card is reached through
  Explore, `#exploreBtn`, or `__test_revealCard(id)`), and Layout is not on the inputs grid (Explore's Layout tile)".
  `README.md`: the shelf paragraph (around line 162) says that on a phone the tools are on Explore, and the mobile line
  (around line 197, "a mobile layout … 'Edit inputs' button") names Explore beside Edit inputs. `test-inventory.md`: checks
  11.x, the retargets.
- [ ] **Step 6:** Commit ("Phone first screen B2: the tool shelf is not shown on the phone; its cards are on Explore").

### Task 5: The sweep, docs, badges, snapshots, the full runs

**Files:** the test, both shells (badges), `docs/architecture/test-inventory.md`, `docs/reference.md`,
`tests/snapshots/ui_*.json` if they change.

- [ ] **Step 1: Checks 12.x**, both planners:
  - 12.1 The PR A target still holds with the new bar: at 390×844 after `endExample`, scroll 0, `#planVerdictWord` top `<= 110`
    and `#mainChartCard` top `< innerHeight`; at the page's end the last displayed child of `.content` clears `#dashBar`'s top.
  - 12.2 No overflow on the dashboard and on Explore at 320, 360, 375, 390, 600×844, 768×1024 and 667×375; on Explore every
    tile inside the window and `#exploreBackBtn` displayed. At 667×375 the last tile can be scrolled into view and
    `document.elementFromPoint` at its centre is the tile.
  - 12.3 At 1280×900 (fresh page, `endExample`): `#dashBar`, `#exploreBtn`, `#exploreScreen` not displayed; the shelf displayed;
    the rail's Layout item displayed; `#exploreTiles` empty.
- [ ] **Step 2:** Build, run the whole script once on the Task 4 tree before adding 12.x (they pin the sum of Tasks 1-4: expect
  them to pass), then with them. Record the script's run time alone in the PR (it was about 160 s after PR A; the new checks
  should add well under a minute).
- [ ] **Step 3: Docs.** `test-inventory.md`: checks 12.x and the script's widths. `docs/reference.md`: the input-rail table's row
  **C4** ("The grid screen") gets "Since the phone first-screen PR B (US V262, Canada V127) the grid has eleven tiles; Layout is
  on Explore."; the PR 3a section ("Input rail PR 3a: the result cards, the tool shelf", around line 8812) gets one line: "On the
  phone the shelf is not shown since the phone first-screen PR B; Explore lists its cards." Read `README.md`'s phone paragraph
  once whole.
- [ ] **Step 4: Badges:** both shells, `V261` → `V262` and `V126` → `V127` (or the next free pair on `main` at build time; then
  C4's numbers follow).
- [ ] **Step 5: Snapshots.** `node tests/snapshot_ui.js`. Expected change: the 1280 `domMap()` hidden list has `dashBar` in
  place of `editInputsBtn` (D1 moves the `hidden` write to the container), so `domHash` changes in both planners; the 390 pass
  (errors and overflow only) does not. Update with `npm run snapshot:update` only for that difference, and say in the commit
  which keys changed and why. Any other difference is a bug to find first.
- [ ] **Step 6:** `npm run analyze` (clean), `npm test`, `npm run test:ui`: green.
- [ ] **Step 7:** On a real phone (Android Chrome; iOS Safari if available): Explore and back by the button and the gesture, a
  card tile, the Goals tile and its pop-up, Fill these in next, Layout and its back to Explore, Results from Layout, closing an
  opened tool card, the bar with the on-screen keyboard up. Screenshots at 320 and 390 px of the dashboard's bar and Explore in
  the PR, with the icons for the owner's approval (D9).
- [ ] **Step 8:** Commit ("Phone first screen PR B: the sweep, docs, badges US V262 / Canada V127"); open the PR against `main`.

---

## History

- 2026-12-21: written from the design's "PR B" and PR A's plan, rulings and ledger; reviewed on Opus (15 findings, verdict
  "approve with fixes", all applied: the history checks split from the screen checks, D5 rewritten as in-place updates, the
  shared `cardWhen` / `cardLine`, the 320 px bar, D13 / D14); re-reviewed on Opus (10 findings, all applied: `guidance-change`,
  `aria-labelledby`, the waits after a tile's history step, Reset never returns to example mode, the guidance card's flash).
- 2026-12-21: reviewed on Fable at the owner's request (11 findings, verdict "approve with fixes", all applied: 9.3b clicks the
  real control (`__test_editState` does not render); 11.3 waits for the `toggle`; `renderScenarioComparison()` also dispatches
  `card-lines-change`; Task 2's files; the Layout screen at 320 px in 10.2; the focus move guarded by `isPhone()`; the guidance
  card's flash already shows; 15a / 17 filter by `data-cat`; any section from Explore returns to it; the audited `tests/*.js`
  run in Task 4; check 7's toast measured from `#dashBar`).
