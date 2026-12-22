# Phone first screen PR B, addendum: a card opens on its own screen; no Layout on the phone

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** On the phone (820 px and under), a card tile on Explore opens that card on a screen of its own over Explore (a
full-screen, scrollable pop-up with a sticky "‹ Explore" head), instead of switching to the dashboard and scrolling down to
it; the Layout tile leaves Explore. Above 820 px nothing changes.

**Why (owner, 2026-12-21, after trying PR #192 on a phone):** "the layout selection is kind of useless for mobile"; "not a
fan of it scrolling all the way down on the results page whenever I select a card. Can it just be a scrollable pop-up? I
think this only makes sense for mobile. Eventually on desktop I'll want to move around / rearrange the cards but that's not
practical for mobile."

**Builds on:** `docs/superpowers/plans/2026-12-21-phone-explore.md` (D1-D14, Tasks 1-5, built as PR #192). This addendum
replaces D10 (Layout from Explore), D12 and D13 (a tile goes to the dashboard) and narrows D6 (hidden cards); everything else
stands. Same PR, same badges (US V262 / Canada V127: #192 is not merged).

**Status:** reviewed on Opus twice (rework, then approve with fixes; all applied); to be built.

## Decisions

- **E1, a fifth phone screen, `card`.** It shows one result card alone, with no DOM move: every registry card is a direct
  child of `.content` once open and placed (a closed shelf card sits in `.content > .tool-shelf`), so `placeCards()`, the
  renderers and every id keep working.
  - **Markup** (both shells, the first child of `<section class="content">`, before the banners' includes; `placeCards` only
    touches what comes after `.metrics-primary`, so this is safe; a sticky grid item of `.workspace` would not stick): `<div class="card-screen-head" id="cardScreenHead"><button
    type="button" class="rail-back" id="cardBackBtn" aria-label="Back to Explore">‹ Explore</button><h2 id="cardScreenTitle"
    tabindex="-1"></h2></div>`. It is `display:none` everywhere except the card screen (the base rule outside every media
    query, the show rule inside `@media(max-width:820px)`).
  - **CSS (the appended phone block, all inside `@media(max-width:820px)`):** on `.app-body[data-phone-screen="card"]`:
    `#workspace` shows its dashboard view (`data-mobile-view="dashboard"`); `.content > :not(.phone-card-shown):not(#cardScreenHead)`,
    `.plan-status-bar`, `#dashBar` and `.explore-screen` are `display:none`; `#cardScreenHead` is `display:flex;
    flex-wrap:nowrap; align-items:center; gap:10px; position:sticky; top:var(--mobile-sticky-h,0px); z-index:5`, the page
    background, padding as `.panel-title`; `#cardScreenTitle` `min-width:0; overflow:hidden; text-overflow:ellipsis;
    white-space:nowrap; margin:0`, the panel title's size (`--mobile-sticky-h` is 0 on this screen: `syncPlanStatusOffsets`
    reads the hidden status bar, which is intended). `.app-body[data-phone-screen="card"]
    .phone-card-shown.card-user-hidden{display:block!important}` (it must beat `.card-user-hidden{display:none!important}`,
    styles.css:372; a card the person hid on the desktop is shown here without changing the preference, E6). The two renderers
    that skip a hidden card (`scenario-comparison.js:57` and `:154`) skip it only when it is not also `phone-card-shown`
    (`showCardScreen` adds the class before its `render()`, so the card draws). Nothing uses `overflow-x:hidden` (UI trap).
  - **`mobile-view.js`:** module state `let cardShown = null` (an id). Exports:
    - `showCardScreen(id, name)`: `cardShown = id`, writes `#cardScreenTitle`, adds `phone-card-shown` to the element, then
      `showPhoneScreen('card')`. `mobile-view.js` imports `quietContent` from `card-layout.js` (already in a cycle with it: call
    it only inside functions, never at load).
    - `cardScreenId()`: returns `cardShown`.
    - `closeCardScreen()`: `if (phoneScreen === 'card') back('explore')`.
  - **`showPhoneScreen` additions:** `'card'` with `cardShown === null` becomes `'explore'` (the twin of `section` without
    `openSection` becoming `grid`; it covers a forward popstate and `__test_phoneScreen('card')`). Depth: a `card` entry is
    depth 2. **Leaving `card`** (`from === 'card'`, before the `!phone()` return): `const left = cardShown`; remove
    `phone-card-shown`; `cardShown = null`; call `quietContent()` (`card-layout.js`, already exported: `.content` is
    `aria-live`) on entering and leaving; the `phone-screen-change` detail carries `card: left` (entering: `card: cardShown`).
    Arriving on `card` calls `render()` (as for the dashboard: charts measure 0 while hidden), `window.scrollTo(0, 0)`, then
    focuses `#cardScreenTitle`. Back on Explore from `card`, the focus goes to `#exploreTiles [data-explore="<left>"]`. Back on
    the dashboard from `card` (a status-bar tap, a toast, a `revealCard` link: `setMobileView('dashboard')` → `back('dashboard')`
    → `go(-2)`), the focus goes to `#exploreBtn` (treat `from === 'card'` like `'explore'`).
  - **A section opened from the card screen** (a guidance row, Review → the walk, the claiming card's "Go to the field →", the
    bracket search's reveal buttons: `revealField` → `setMobileView('inputs')` → `showPhoneScreen('section')` from `'card'`):
    `sectionFrom = 'explore'` (line 54's `from === 'explore'` becomes `from === 'explore' || from === 'card'`), and the card's
    entry is **replaced** (the `pushState` at line 67 becomes a `replaceState` when `from === 'card'`) by the section's (`history.replaceState({ fp: 'section',
    depth: 2, load })`, no push), so the stack is dashboard(0), explore(1), section(2): "‹ Explore" goes back one step and
    Results two, as from any section opened from Explore. The leaving cleanup runs as usual.
  - **The card side (`card-layout.js`, no new import cycle: it already imports `mobile-view.js`):** a `phone-screen-change`
    listener: on leaving `card` (`detail.from === 'card'`) for the card `detail.card`, a `<details>` shelf card (`entry.shelf`)
    that is not pinned is closed (`el.open = false`), which returns it to the hidden shelf; any other card is left as it is.
    By then `phoneScreen` is no longer `'card'`, so its own `toggle` (below) does nothing, `closedOffPage` returns
    (`phoneScreen !== 'dashboard'` or the card has no rects), and `keepInView` is skipped (no rects).
  - **The card closed by its own summary on the card screen:** in the `toggle` listener, when `isPhone()`, `phoneScreen ===
    'card'`, `ev.target.id === cardScreenId()` and the card is now closed → `closeCardScreen()`.
  - **The shown card goes away** (Undo or Reset in the top bar flip its `hidden`, or put the page back in example mode for
    Fill): `explore.js`'s `card-lines-change` / `guidance-change` listener, when `phoneScreen === 'card'`, calls
    `closeCardScreen()` if the shown element has its `hidden` attribute set, or is `#guidanceCard` while
    `#workspace.example-mode` is set.
  - **Widening past 820 px on the card screen:** `layout-listeners.js`'s crossing listener, going to the desktop with
    `phoneScreen === 'card'`, calls `showPhoneScreen('dashboard', { push: false, focus: false })` (the cleanup runs; the stale
    history entry is the known crossing hole of Review Focus 1, as for every screen). Going to the desktop is `!wasDocked &&
    docked` at `layout-listeners.js:46-47`; it imports `phoneScreen` and `showPhoneScreen` from `mobile-view.js`.
  - The top disclaimer link stays visible on the card screen; with Methodology shown, a tap leaves the card screen (the card
    closes) and `revealCard` reopens it on the dashboard at once: accepted.
- **E2, the card tiles.** `act(tile)` for a card key: a `<details>` card is opened (`el.open = true`) and `placeCards()` is
  called at once, as `revealCard` does, so the card is a direct child of `.content` before `showCardScreen(id, name)` (while
  `expandedNow()` is true `placeCards()` does nothing: Explore cannot be reached then, so this is noted, not handled). No
  `revealCard`, no scroll, no flash, no preference change.
- **E3, Fill these in next.** `setGuidanceListOpen(true)`, then `showCardScreen('guidanceCard', 'Fill these in next')`. The
  list shows because `data-open` is set (no CSS override). The head's toggle does nothing on the card screen: `guidance.js`'s
  click listener (line 380; `phoneToggle` turns Enter and Space into clicks) returns at once when `phoneScreen === 'card'`, and
  CSS hides only the head's ▾ (`::after`) under `[data-phone-screen="card"]`. Leaving keeps `data-open` (the dashboard shows
  the list open).
- **E4, Goals** is unchanged (its pop-up).
- **E5, no Layout on the phone.** `paintExplore`'s keys lose `layout`; `act`'s Layout branch and the Explore focus rule's
  Layout branch go. The Layout section stays off the grid (PR B Task 3's CSS). Its phone-only code in `layout-list.js` (the
  phone intro, the hidden size selects) stays as it is (unreachable by a person on the phone, still reachable by
  `__test_openSection('layout')` + `__test_phoneScreen('section')`, which `test_card_layout.js` uses). `sectionFrom` stays
  (check 10.8). Stale comments in `mobile-view.js` (lines 8-16, 123-124) and `explore.js` (line 1, the tile order) updated.
- **E6, hidden cards (narrows D6).** On the phone Explore lists every registry card less the main chart and More results,
  hidden by the person or not; the tap shows it (E1's CSS) without changing the preference, so a phone tap never unhides it
  on the desktop. The tile's dimmed state still follows the card's own `hidden` attribute (D7).
- **E7, above 820 px:** nothing is displayed or called; `showCardScreen` is only reached from Explore's phone-only handler.

## Global constraints (unchanged from PR #192)

PR A's rulings (behaviour, not px slack, for CI fonts; wait on the state a listener writes; no `checkVisibility` in `src/`;
every new element `display:none` above 820 px); CLAUDE.md (docs in the same commit, `npm run analyze` after export changes;
nothing here writes `state`).

## Review focus

1. **History:** Explore → card → back gesture → Explore → back gesture → dashboard, `history.length` stable over two rounds;
   `#cardBackBtn` the same; a section opened from the card screen (13.9).
2. **The card really alone:** nothing else of `.content`, no `#dashBar`, no `#planStatusBar`; no overflow at 320 and 390.
3. **Leaving restores the dashboard:** a shelf card closed and back on the hidden shelf; the timeline table and a pinned card
   still displayed there.
4. **A chart card draws:** Market scenario's charts have width > 0 on the card screen.
5. **820 px crossing on the card screen:** the desktop unchanged.

---

### Task 6: the card screen (E1-E4)

**Files:** `mobile-view.js`, `explore.js`, `card-layout.js`, `layout-listeners.js`, both shells, `styles.css`,
`test_phone_first_screen.js`, `test_card_layout.js`, `test_phone_inputs.js` (labels), docs, `npm run analyze`.

- [ ] **Step 1: Checks 13.x** (new `check13`, both planners; one page at 390 after `endExample`, a fresh page for 13.3):
  - 13.1 Explore → the Cash flow diagram tile: `screenIs('card')`, `entryIs('card')`, `history.state.depth === 2`;
    `#sankeyCard` open and displayed, `#sankeyPhoneBtn` displayed (on the phone the diagram is behind "View full screen");
    `#cardScreenHead` displayed, `#cardScreenTitle` text equals the tile's name; not displayed: `#planVerdict`,
    `.metrics-primary`, `#mainChartCard`, `#dashBar`, `#planStatusBar`; `scrollY === 0`; focus on `#cardScreenTitle`; no
    overflow.
  - 13.2 `#cardBackBtn`: `screenIs('explore')`, `entryIs('explore')`, focus on the `sankeyCard` tile; `#sankeyCard` closed and
    not displayed; no `.phone-card-shown`.
  - 13.3 The back gesture (fresh page): Explore → Market scenario → `goBack()` → Explore (focus on its tile) → `goBack()` →
    dashboard; again; `history.length` equal after both rounds.
  - 13.4 Market scenario's card screen (no scenario running, so `#msPreview` is not `hidden`): after `__test_flushRender()`,
    each of `#msMarketChart` and `#msPortfolioChart` was drawn at its displayed width: `canvas.width ===
    Math.round(Math.max(200, canvas.getBoundingClientRect().width) * Math.min(2, devicePixelRatio))` (a draw while hidden
    leaves 200 × dpr; at 390 the card is wider than 200 px).
  - 13.5 The timeline table (a div card): alone on its screen; back to Explore, then `#exploreBackBtn`: the dashboard displays
    `#timelineTableCard`. A pinned shelf card (`__test_cardLayoutSet('setCardPinned', 'methodologyCard', true)`): its screen,
    back: still displayed on the dashboard; reset after.
  - 13.6 Fill these in next: `screenIs('card')`, `#guidanceCard` and `#guidanceList` displayed; a click on `#guidanceHeadText`
    and an Enter on it leave `data-open` set, `aria-expanded="true"` and the list displayed; back to Explore.
  - 13.7 A card closed by its own summary on the card screen: `screenIs('explore')`, `entryIs('explore')`.
  - 13.8 At 320×844, the plan optimizer's (US) / market scenario's (Canada) card screen: no overflow; `#cardBackBtn` and
    `#cardScreenTitle` on one line (equal tops ± 2 px), `#cardScreenTitle.scrollWidth <= clientWidth` or ellipsis (behaviour);
    after `page.mouse.wheel(0, 1500)` the head's top is still within 1 px of its top before (sticky).
  - 13.9 A section from the card screen: the Fill screen → `__test_revealField('<a field of another section>')` (or a click on
    the first guidance row): `screenIs('section')`, `history.state.depth === 2`, `#panelBackBtn` reads "‹ Explore"; its click:
    `screenIs('explore')`, `entryIs('explore')`; again to the section, then `#sectionResultsBtn`: `screenIs('dashboard')`,
    `entryIs('dashboard')`, `depth === 0`.
  - 13.10 The shown card goes away: on the bracket search's card screen (US; Canada the meltdown card),
    `page.evaluate(() => document.getElementById('rothConvEnabled').click())` (Canada `meltdownEnabled`; a scripted click works
    on the hidden panel's checkbox, never a Playwright `page.click`, which would wait 30 s; `__test_editState` alone does not
    render; its `change` runs the full render, as 9.3b does) then `__test_flushRender()`: `screenIs('explore')`; put it back by
    a second scripted click.
  - 13.11 Widening to 1280 on the card screen: `#cardScreenHead` not displayed, no `.phone-card-shown`, the shelf displayed;
    back to 390: `screenIs('dashboard')`.
- [ ] **Step 2:** Build, run: 13.x fail.
- [ ] **Step 3:** Implement E1-E4. Retarget in `test_phone_first_screen.js`: 9.5 and 9.6 (a card tile and Fill went to the
  dashboard, scrolled and flashed: now the card screen, its focus, the tile's focus on the way back); 11.3's reopen from its
  tile (now the card screen; the later `marketScenarioCard.open = false` happens after leaving it, on the dashboard: back to
  Explore by `#cardBackBtn`, then Results, first).
- [ ] **Step 4:** Build; `npm run analyze`; `node tests/ui_scripts.js test_phone_first_screen.js test_card_layout.js
  test_result_cards.js test_phone_inputs.js`: pass.
- [ ] **Step 5: Docs (this commit):** `inputs-and-ui.md`, "The phone's screens": five screens, the card screen (E1-E3),
  history (incl. a section from it), focus, the crossing; PR B's D12/D13 text replaced. `test-inventory.md`: 13.x and the
  retargets. README's mobile paragraph: a card opens on its own screen from Explore.
- [ ] **Step 6:** Commit ("Phone first screen PR B: a card opens on its own screen from Explore").

### Task 7: no Layout on the phone; hidden cards listed (E5, E6)

**Files:** `explore.js`, `mobile-view.js` (the Explore focus rule, comments), `test_phone_first_screen.js`,
`test_card_layout.js`, `test_phone_inputs.js` (labels), docs, CLAUDE.md's phone sentence.

- [ ] **Step 1: Checks:**
  - 9.1 / 9.9: `KEYS` ends with `methodologyCard` (no `layout`); 9.1's label "Layout last" → "Methodology & assumptions last".
  - 9.2: the `layout` line assertion is removed.
  - 9.7 (hidden card): replaced: `__test_cardLayoutSet('setCardHidden', 'sankeyCard', true)`: Explore still lists
    `sankeyCard`; a tap shows its card screen (`#sankeyCard` displayed); back: `__test_cardLayout().prefs.hidden` still holds
    it (the preference unchanged), and on the dashboard it is not displayed; reset after.
  - 9.7b: with a comparison running (as 9.x's comparison checks set it up), hide `#overlayCard` by the preference: its card
    screen draws (the overlay draw counter the existing checks read goes up); reset after.
  - 10.1, 10.7, 10.8 stay; 10.2-10.5 (the Layout screen from Explore, `openLayoutTile`) are replaced by 10.2' "Explore has no
    `layout` tile"; 10.6's label loses "after Layout from Explore"; 10.8's comment loses the Layout-tile focus.
  - 12.2: the last tile is Methodology & assumptions.
  - `test_card_layout.js` `checkPhone` (451-497) and its other phone checks that need the Layout screen (check 13 phone, "no
    size selects", "phone intro", "link to an absent card"): reach it by `__test_openSection('layout')` then
    `__test_phoneScreen('section')` instead of Explore's tile; check 15's back text assertion ("‹ Explore") is replaced by "the
    Layout section is not on the grid or on Explore".
  - `test_phone_inputs.js`: the labels "(no Layout: it is on Explore)" (lines 2, 18, 505) → "(no Layout: not on the phone)".
- [ ] **Step 2:** Build, run: 10.2', the new 9.7 fail.
- [ ] **Step 3:** Implement E5, E6.
- [ ] **Step 4:** Build; the four scripts of Task 6; then `npm test` and `npm run test:ui` (background): pass.
  `npm run snapshot:update` only if `domHash` moves (`#cardScreenHead` is display:none at 1280, so none is expected; any other
  change: stop and report).
- [ ] **Step 5: Docs:** `inputs-and-ui.md` (Layout is desktop-only; Explore lists hidden cards on the phone), CLAUDE.md's
  phone sentence ("…and Layout is not on the inputs grid (Explore's Layout tile)" → "and Layout is not shown on the phone"),
  README (Layout under Explore removed), `test-inventory.md`.
- [ ] **Step 6:** Commit ("Phone first screen PR B: no Layout on the phone; Explore lists hidden cards").

## History

- 2026-12-21: written from the owner's feedback on PR #192 on a real phone. Reviewed on Opus ("rework", 12 findings, all
  applied: a section opened from the card screen replaces its entry; `placeCards()` after opening; the widening cleanup; the
  Sankey's phone button instead of a drawing; the exports `cardScreenId` / `closeCardScreen` and the card-side cleanup by
  event (no new cycle); the shown card going away; the named retargets; the sticky head's CSS; Fill's head inert; the dashboard
  focus from `card`; a hidden card shown without changing the preference; `quietContent` and the stale comments).
- 2026-12-21: re-reviewed on Opus ("approve with fixes", 6 findings, all applied: the head is `.content`'s first child (a
  sticky grid item would not stick); `!important` to beat `.card-user-hidden` and the two renderers that skip a hidden card;
  Fill's head inert in `guidance.js`, not by CSS; 13.4 checks the drawn width; 13.10 by a scripted click (the field is hidden; `__test_editState` does not render); wording).
