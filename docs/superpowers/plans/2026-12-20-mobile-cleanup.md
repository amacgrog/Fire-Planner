# Input rail: phone clean-up — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the four phone problems the owner found on 2026-12-20 (a duplicate button, an overflowing first-screen card,
a way out of a section screen that is easy to miss, no way from one section to the next without the grid), plus whichever
optional items the owner picks below.

**Architecture:** Markup and CSS changes in the shared partials and stylesheet, one removal in `plan-status-bar.js`, and a
small extension of `src/shared/ui/layout/mobile-view.js` (a fixed bottom bar on the section screen, beside the existing
"Edit inputs" machinery). No engine, state or undo change: switching section writes no autosave, as today.

**Tech Stack:** plain ES modules under `src/`, esbuild, Playwright root scripts.

**Spec:** the owner's findings of 2026-12-20 (in the session brief, restated under "What the owner asked" below); the
series design `docs/superpowers/specs/2026-12-19-input-rail-design.md` (5.6, the phone) and the PR 2 plan
`docs/superpowers/plans/2026-12-19-input-rail.md`. The phone's current behaviour is in
`docs/architecture/inputs-and-ui.md`, "The phone's screens".

**Status:** plan only, reviewed on Opus and then on Fable at the owner's request (2026-12-20, both applied). Not to be built until the owner answers the questions below and says go.

---

## Questions for the owner

**Answered 2026-12-20:** Q1 (a) the bottom bar; Q2 Results in the bottom bar only; Q3 back goes to the grid; Q8 O1 and
O2 go in this PR (as a Task 4b after Task 4, with their checks in `test_phone_inputs.js`), the rest not. Q4-Q7 not yet
answered: the plan follows their recommendations unless the owner says otherwise.

Each has a recommendation; the plan is written for the recommended answer, and the "if not" line says what changes.

**Q1. How do you move between sections? (item 4)**
- **(a) Recommended: a bottom bar on every section screen**, fixed at the bottom edge where "Edit inputs" sits on the
  dashboard: `‹ Income` · **Results** · `Housing ›` (the previous section, the way back to the dashboard, the next
  section). It is in thumb reach, it costs no height at the top (the sticky stack of status bar, section header and
  search box is already about 200 px of an 844 px screen), and it reuses the "Edit inputs" rules: hidden while the
  on-screen keyboard is up and while the review pill shows, and the toasts rise above it.
- (b) A row of section chips under the header, scrolling sideways. Any section in one tap, but it adds about 48 px to the
  sticky stack (or scrolls away with the page, and then it is not there when you want it).
- (c) "Previous / Next" buttons at the end of each section, in the page flow. Nothing fixed, but you only see them once
  you have scrolled to the end.
- If not (a): Task 4 changes shape; Tasks 1-3 and 5 stand.

**Q2. Where does "Results" live? (item 3)** Recommended: **in the bottom bar only** (the middle, blue, like "Edit
inputs"), and the section header becomes `‹ All sections` plus the section's name. At 320 px the header has about 258 px:
"‹ All sections", the name and a Results button do not fit on one line without squeezing the name. If you want Results at
the top as well, the header becomes two rows (about 25 px taller, sticky).

**Q3. What does the phone's back gesture do after Next / Previous?** Recommended: **back to the grid**, as today. A
section-to-section move adds no history entry (that is already the rule in `showPhoneScreen`). The alternative, back to
the previous section, means one history entry per move, so three Nexts need three backs to reach the grid.

**Q4. The Layout tile (input rail PR 3b, not merged yet).** Recommended: the bar's order is the grid's tiles as shown,
so Layout comes after Scenarios when 3b is in. The order is read from the rail's buttons, so it needs no code change
either way.

**Q5. The grid's own back arrow** (top left of the grid, 34 px, "‹" only) has the same problem as the section's.
Recommended: make it `‹ Results` at 40 px in this PR (Task 3).

**Q6. Short screens.** A phone on its side under 820 px wide (667×375, say) has about 200 px of sticky stack plus
about 68 px of bar, leaving about 100 px for fields. Recommended: the bar hides under `max-height:500px` (Results is
still reachable through "‹ All sections" and the grid's "‹ Results"). Alternatives: a smaller bar there, or a bar that
hides while you scroll down and shows when you scroll up.

**Q7. The review walk.** While the review pill ("Next →") shows, the bar is hidden (both are fixed at the bottom), so the
ways back are "‹ All sections" and a tap on the status bar. Recommended: accept that (the walk has its own end), and do
O7 (a hint that the status bar goes to the results) only if you want it.

**Q8. Which optional items (O1-O8 at the end) go in this PR?** Recommended: O1 and O2 (touch sizes of the info buttons
and the group headings, CSS only); the rest later or not at all.

---

## What the owner asked (2026-12-20)

1. Remove `#changeAssumptionsBtn` ("Change assumptions →", phone only): it duplicates "Edit inputs". Decided 2026-12-19.
2. The example-household card's `.first-run-actions` is `white-space:nowrap`, so "import a saved scenario" runs past the
   card's padding and border. Make it wrap or put it on its own line on a phone. Check 320, 375 and 390 px.
3. The section header's "‹" and "Results" are easy to miss. Make the way out obvious ("‹ All sections", a clear way to the
   dashboard), touch size 38 px or more, the back gesture still working.
4. Move between sections without going back to the grid.

### Measured on `main` (36a6c379, US V258 / Canada V123), Chromium, both planners

- **Item 2 is worse than reported.** The actions span is 335 px wide and starts at the card's content edge (33 px), so its
  right edge is 368 px at every width: past the content edge at 390 px (360) and 375 px (345), and at 320 px it runs 64 px
  past the window, where `overflow-x:clip` cuts "import a saved scenario" off. The card shows on the dashboard **and on
  every section screen** (it is in `<main>`, outside `.content`), so the clipped link shows there too.
- Section header: back arrow 34×34, Results 70×35, title 23 px tall. Grid back arrow 34×34.
- Smaller than 38 px elsewhere on the phone (the optional items): the info buttons `.info-tip` 16×16 (25 of them on the US
  Income screen), the estimate ticks `.estimate-dismiss` 20×20, the nested group headings (`summary`, 21 px tall: Spending
  changes, Additional expenses, ...), the top bar's buttons (34-35 px, the undo menu 28 px wide), the chart toggles (30 px,
  the x-axis toggle 22 px), the banner collapse toggles 30×30, the safe-withdrawal-rate box 54×25.

## Global Constraints

- Phone means `max-width:820px`, as everywhere in the series. Nothing changes above 820 px except Task 1's removal (the
  button was already hidden there) and Task 2's rule, which is phone-only.
- Touch targets this PR adds or changes: **at least 38 px tall**; the bottom bar's buttons 44 px.
- Widths checked: 320, 375 and 390 px (and 844 px tall for the sticky and bottom-edge checks), both planners.
- Root UI scripts wait on conditions, never fixed times, and no assertion depends on a few pixels of slack: CI runs on
  Ubuntu, which renders text wider than the owner's Windows machine. Assert containment (`right <= containerRight`), not
  exact widths.
- `history.go(0)` is never called; a section-to-section move adds no history entry.
- Switching section never touches `state`, the undo history or `render()` (`setOpenSection` already holds this).
- Version badges: the next free numbers at build time (main is US V258 / Canada V123 now; PR 3b claims V259 / V124).
  Both planners change, so both badges move.
- Never commit real personal financial figures (public repo).
- Implementers on Sonnet or Opus, never Fable; every review on Opus.

## Review Focus

1. **The on-screen keyboard on a section screen.** Typing is what a section screen is for; the bar must hide while the
   keyboard is up (`--keyboard-inset > 0`) and come back after, or it sits on top of the field being typed in. Pinned in
   Task 4 (check 15c).
2. **A search query typed, then Next.** The query keeps `showAll` on; without clearing it the next section's screen shows
   every section's matches under the new name (the bug #panelBackBtn already fixes). Pinned in Task 4 (check 15e).
3. **A section that disappears while you are on its neighbour** (made single: no Survivor). Next from Strategy must go to
   Scenarios, and the labels must not name a hidden tile, even right after the change (the tiles' `hidden` is set by a
   MutationObserver callback after the render that would repaint the bar). Pinned in Task 4 (check 15d).
4. **The last fields of a long section under the bar.** The panel's bottom padding must clear the bar, or the last
   field cannot be scrolled above it; and that space must not collapse while the keyboard is up (the page would jump
   under the field being typed). Pinned in Task 4 (check 15f, the existing check 8 extended).
5. **The back gesture after Next.** One back must land on the grid, not leave the page or show a section twice. Pinned
   in Task 4 (check 15b).

---

## Files

- Modify: `src/us/index.html`, `src/canada/index.html` (remove the button; the version badges; include the new partial)
- Modify: `src/shared/partials/panelHeader.html`, `src/shared/partials/inputRail.html` (the header and grid buttons)
- Create: `src/shared/partials/sectionNav.html` (the bottom bar's markup; `scripts/build.js` reads every file in the
  partials folder, so nothing to register)
- Modify: `src/shared/styles/styles.css`
- Modify: `src/shared/ui/results/plan-status-bar.js` (remove the listener and, if unused, the `showPhoneScreen` import)
- Modify: `src/shared/ui/layout/mobile-view.js` (the bottom bar; `syncEditInputsButton` becomes `syncPhoneBar`)
- Modify: `src/shared/ui/layout/layout-listeners.js`, `src/shared/ui/inputs/estimate-review.js` (callers of the renamed
  function)
- Modify: `src/shared/ui/inputs/field-search.js` (the bar's Previous / Next clear a query, like the back arrow)
- Modify: `test_phone_inputs.js`, `test_input_rail.js` (check 26 reads the renamed property)
- Modify: `tests/snapshots/ui_us.json`, `tests/snapshots/ui_canada.json` (`npm run snapshot:update`: intended change)
- Modify: `docs/architecture/inputs-and-ui.md`, `docs/architecture/test-inventory.md`, `README.md`, `docs/reference.md`
  (the C3 row of the input rail table: the button is gone), `docs/superpowers/inventory/*` if `npm run analyze` changes
  them (a renamed export does)

---

### Task 1: Remove "Change assumptions →"

**Files:** both `index.html` (line 179 Canada, 284 US), `plan-status-bar.js:115-117`, `styles.css` (the
`.change-assumptions-btn` rule in line 220, `.content>.change-assumptions-btn` in line 118, `.change-assumptions-btn{display:inline-flex}`
in the 820 px block), `test_phone_inputs.js` (the "#changeAssumptionsBtn opens the grid too" check), `inputs-and-ui.md`
("The phone's screens": "Edit inputs and the dashboard's `#changeAssumptionsBtn`").

- [ ] **Step 1: Test.** In `test_phone_inputs.js`, delete the "#changeAssumptionsBtn opens the grid too" check
  (about lines 154-157) and add
  `ok('1. there is no "Change assumptions" button', (await page.locator('#changeAssumptionsBtn, .change-assumptions-btn').count()) === 0)`.
- [ ] **Step 2:** `npm run build` then `node test_phone_inputs.js`: the new check fails.
- [ ] **Step 3:** Remove the markup, the listener (and the now-unused import), the three CSS rules. Leave the selector
  `.content>.callout` in its rule.
- [ ] **Step 4:** Build, `node test_phone_inputs.js` passes; `grep -rn "changeAssumptions\|change-assumptions" src` is
  empty.
- [ ] **Step 5:** Commit ("Phone clean-up: remove the Change assumptions button (owner, 2026-12-19)").

### Task 2: The example card wraps on a phone

**Files:** `styles.css` (the 820 px block), `test_phone_inputs.js`.

Design: at 820 px and under, `.first-run-actions` becomes `display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px;
white-space:normal; margin-top:8px` (it starts on its own line under the sentence), "Enter your numbers"
is at least 38 px tall with no left margin (the selector inside the media block is
`.first-run-banner button.first-run-start`, to beat the existing `margin-left:6px` rule of the same weight), and "import a saved scenario" (`#firstRunImportBtn`) is
`display:inline-flex; align-items:center; min-height:38px` and may wrap its own words (`white-space:normal`). The bare
" or " text between them stays (an anonymous flex item). Above 820 px nothing changes (`nowrap` stays).

- [ ] **Step 1: Test (new check 13).** For widths 320, 375 and 390 (`page.setViewportSize({ width, height: 844 })` on a
  fresh first visit, both planners), on the dashboard and on one section screen: for each of `#firstRunGetStartedBtn`
  and `#firstRunImportBtn`, `rect.right <= cardContentRight` and `rect.left >= cardContentLeft`, where the content box
  is the card's rect less its computed border and padding; and each button's height `>= 38`. Plus, at 1280×900, the
  two buttons sit on one line (`Math.abs(centerYA - centerYB) < Math.min(hA, hB) / 2`). Labels:
  `13. the example card's actions stay inside the card at ${w} px` / `13. ... are 38 px or taller` /
  `13. above 820 px the actions stay on one line`. Containment, not page overflow: `html`, `body` and the phone's
  `.panel` are `overflow-x:clip`, so `scrollWidth` never sees this overflow (which is how it got past
  `test_first_screen.js`).
- [ ] **Step 2:** Build, run: the 320/375/390 containment checks fail.
- [ ] **Step 3:** Add the CSS.
- [ ] **Step 4:** Build, run: passes. Screenshot 320 px for the PR.
- [ ] **Step 5:** Commit.

### Task 3: A clear way out of a section and the grid

**Files:** `panelHeader.html`, `inputRail.html`, `styles.css`, `mobile-view.js` (only the `#panelResultsBtn` listener goes),
`test_phone_inputs.js`.

Design:
- `#panelBackBtn` becomes a labelled button: `<button type="button" id="panelBackBtn" class="panel-back"><span
  aria-hidden="true">‹</span> All sections</button>` (drop its `aria-label`; the visible text names it). In the 820 px
  block the shared `.rail-back,.panel-back` rule (`width:34px;height:34px;padding:0;font-size:1.3rem`) becomes
  `width:auto; height:40px; padding:0 12px; font-size:.85rem; font-weight:800; white-space:nowrap`, with the arrow span
  at the old 1.3rem; same surface styling as now.
- `#panelResultsBtn` leaves the header **in this task** (its replacement, `#sectionResultsBtn`, comes in Task 4; until
  then the status-bar tap and the grid's "‹ Results" lead back, and the tests that clicked it are retargeted, below). If
  the owner keeps Results at the top (Q2), the header becomes two rows instead: row 1 the two buttons, row 2 the name.
- The phone's `.panel-title` gets `justify-content:flex-start` (the desktop rule's `space-between` would push the title
  flush right once Results, whose `margin-left:auto` absorbed the space, is gone; `#panelCloseBtn` is `display:none`
  there).
- The title block (`h2` and "2026 starting dollars") keeps `min-width:0`; the subtitle may wrap.
- `#gridBackBtn` the same way: `<span aria-hidden="true">‹</span> Results`, 40 px, aria-label dropped; the grid's title
  "Edit inputs" stays.
- The back gesture is unchanged (no history change in this task).

- [ ] **Step 1: Tests (check 14).** At 320 and 390 px, both planners, on a section screen: `#panelBackBtn` is displayed,
  its text is "‹ All sections" (`textContent.replace(/\s+/g, ' ').trim()`), height `>= 38`, its rect and the title's
  inside the header's content box, and `h2.scrollWidth <= h2.clientWidth` for every tile's name (a long name
  such as Scenarios, and Layout once PR 3b is in; the title div's `min-width:0` lets the box shrink while the text
  spills, so the rect alone proves nothing). On the grid: `#gridBackBtn` text "‹ Results", height `>= 38`.
  `#panelResultsBtn` does not exist. The existing checks that click `#panelBackBtn` and
  `#gridBackBtn` (2 end, 4) keep passing unchanged: they prove the destinations and the history.
- [ ] **Step 2:** Build, run: check 14 fails.
- [ ] **Step 3:** Markup and CSS; remove `#panelResultsBtn` and its listener in `mobile-view.js`. Retarget its uses in
  `test_phone_inputs.js`: the `endExample()` helper (about line 83, used by everything after it) and the checks at about
  lines 170 and 300 go back to the dashboard with `page.click('#planStatusBar')` for now, which goes through `back()` and
  trims the history (not `__test_phoneScreen('dashboard')`, a bare `showPhoneScreen` that leaves the section's history
  entry, so check 4's `fp === 'dashboard' && depth === 0` and "one back lands on the dashboard" would fail); Task 4
  moves them to `#sectionResultsBtn`; check 3 (about line 124, "the header has Results") is rewritten to assert the
  header holds "‹ All sections" and the name only.
- [ ] **Step 4:** Build, run `node test_phone_inputs.js` and `node test_input_rail.js` (desktop: the header's back
  button stays hidden above 820 px): pass.
- [ ] **Step 5:** Commit.

### Task 4: The section screen's bottom bar (Previous · Results · Next)

**Files:** create `src/shared/partials/sectionNav.html`; both shells (include it immediately before the panel's `</aside>`, US
about line 275, Canada about 170: inside `.panel`, so it is in the panel's tab order after the fields and is not
displayed whenever the panel is not; not "after `#categoryFields`", where PR 3b inserts `#layoutList`);
`styles.css`; `mobile-view.js`; `field-search.js`; `layout-listeners.js`, `estimate-review.js` (the rename);
`category-rail.js` (export the empty-section test, below); `test_phone_inputs.js`, `test_input_rail.js`.

**Interfaces:**
- Produces (in `mobile-view.js`): `export function syncPhoneBar()` — the renamed `syncEditInputsButton()`: on the
  dashboard it does what that function does now; on a section screen it shows or hides `#sectionNav` by the same rules
  (hidden while `#reviewNav` shows or `--keyboard-inset > 0`; above 820 px hides both and writes `0px` once, and paints
  nothing) and, on a section screen only, repaints its labels (`paintSectionNav()`, below). It writes `--phone-bar-h`
  (renamed from `--edit-inputs-h`): `Math.ceil(window.innerHeight - rect.top) + 'px'` of whichever bar is displayed (both
  `#editInputsBtn` and `#sectionNav` carry the class `phone-bar`, and the function measures the displayed `.phone-bar`,
  so a later second dashboard button changes neither this nor the CSS that reads it), or `0px`; written only when the
  value changes. Every caller of the old name calls
  the new one (mobile-view.js, `layout-listeners.js` about lines 51 and 70, `estimate-review.js` about 46 and 50). Line 1 of
  `mobile-view.js` (the purpose comment the module map reads) names the bar too.
- `category-rail.js` exports `sectionEmpty(key)` (today module-private), and its `onGroupHidden()` dispatches the document
  event `input-section-shown-change` in the branch that only repaints (today it only calls `applySections()` there, so
  nothing else hears that a tile appeared or went); `mobile-view.js` listens for it and calls `paintSectionNav()`.
- Internal: `function sectionOrder()` — the `data-cat` of each `#categoryRail button[data-cat]` in DOM order (the grid's
  order; Layout last when PR 3b is in), **less those whose section is empty by `sectionEmpty(key)`** (the groups' own
  `hidden`, which is current; the buttons' `hidden` is only updated later by the observer callback). Layout, not a
  section of groups, is never empty: `sectionEmpty` must answer false for it (check on rebase).
- Internal: `function paintSectionNav()` — does nothing unless `phone()` and `phoneScreen === 'section'`. When
  `openSection` is null or not in `sectionOrder()`, both steps are hidden. Otherwise, for `openSection` at index `i`:
  `#sectionPrevBtn` hidden when `i === 0`, else its `.section-nav-name` is `sectionLabel(order[i-1])` and its `aria-label` "Previous section:
  <name>"; `#sectionNextBtn` the same with `i+1` and "Next section: <name>". Writes only what changed.
- Internal: `function stepSection(dir)` (`dir` is -1 or 1) — the target key from `sectionOrder()`; nothing when there is
  none; `setOpenSection(key, { openLone: true })`; `window.scrollTo(0, 0)`; `syncPlanStatusOffsets()`; `paintSectionNav()`;
  focus `#panelSectionTitle` with `preventScroll` (a screen reader hears the new name). **No history entry** and no
  `showPhoneScreen` call (the screen is already `'section'`). The canonical repaint is the `input-section-change`
  listener (`setOpenSection` dispatches it); the explicit call is harmless.
- `#sectionResultsBtn` click: `back('dashboard')` (what `#panelResultsBtn` did).
- `field-search.js`: a capture-phase click listener on `#sectionNav` that clears a typed query (`input.value = '';
  endSearch()`) when the click is on any of its three buttons (Results too: today `#panelResultsBtn` leaves the filter
  suspended), so the groups' pre-search open state is back
  before `stepSection` opens a lone group (the same reason the rail's listener is capture-phase).
- Consumes: `openSection`, `setOpenSection`, `sectionLabel` from `category-rail.js` (all three exported today), `syncPlanStatusOffsets` from `layout-metrics.js`.

Markup (`sectionNav.html`): `<nav class="section-nav" id="sectionNav" aria-label="Sections">` holding three buttons:
`#sectionPrevBtn.section-nav-step` (`<span aria-hidden="true">‹</span>` and `<span class="section-nav-name">`),
`#sectionResultsBtn.section-nav-results` ("Results") and `#sectionNextBtn.section-nav-step` (name then `›`).

CSS: `.section-nav{display:none}` outside the phone. At 820 px and under:
`.app-body[data-phone-screen="section"] .section-nav{display:grid}` with `grid-template-columns:minmax(0,1fr) auto
minmax(0,1fr)`, the three buttons pinned to columns 1, 2, 3 (so a hidden Previous leaves its slot empty), `position:fixed;
left:12px; right:12px; bottom:calc(env(safe-area-inset-bottom,0px) + 14px); z-index:35` (the "Edit inputs" layer and gap), gap
8px, a card background, border and shadow. Buttons `min-height:44px`; the steps' names `overflow:hidden;
text-overflow:ellipsis; white-space:nowrap` (a fallback: at 320 px each step has about 100 px for a name of at most nine
letters); Results blue like "Edit inputs". `.section-nav[hidden],.section-nav-step[hidden]{display:none!important}` (the steps have their own `display`,
which beats the browser's `[hidden]` rule, as `.edit-inputs-btn[hidden]` already needed). The panel's bottom clears the
bar with a **constant** space, not the live variable (which drops to 0 while the keyboard is up, and the page would jump
under the field being typed): `.app-body[data-phone-screen="section"] .panel{margin-bottom:84px}` (the bar's nominal
44 px buttons, its padding and gap; adjust to what check 15f needs), and `html:has(.app-body[data-phone-screen="section"]){scroll-padding-bottom:84px}`
(inside the 820 px block), so a field focused by Tab or a jump does not land under the bar. The live `--phone-bar-h` is
read by the toasts and the dashboard's `.content` padding only: rename all four sites (`styles.css` about lines 232, 233
twice, and the `.content{padding-bottom:…}` at the end of the 820 px block). Under `max-height:500px` the bar is not
displayed (Q6).

**Under the test-only show-all global** (`globalThis.__testShowAllSections === true`) the bar is not displayed. That
global already makes a 390 px first visit start on a section screen, so without this every one of the about 55 root
scripts that load at 390 px, and `snapshot_ui.js`'s mobile pass, would have a fixed bar over the bottom of the window.
The bar is tested where the global is off: `test_phone_inputs.js` (a `SHOW_ALL_OFF` script). `syncPhoneBar()` reads the
global at call time.

The CSS must not depend on `.panel` creating a containing block for `position:fixed` (it has no `transform` or
`filter`; `overflow-x:clip` does not make one). Check 15a's position assertion catches it if that changes.

- [ ] **Step 1: Tests (check 15), 390×844 unless said, both planners.** Every wait is a `waitForFunction` on the
  condition, never a fixed time.
  - 15a. On the Income screen: `#sectionNav` displayed, its bottom within 30 px of the window's bottom, every button
    `>= 44` px tall and inside the window; Previous names "Timeline", Next "Spending"; `--phone-bar-h` equals
    `Math.ceil(innerHeight - bar.getBoundingClientRect().top) + 'px'` (the same expression as the code). On Profile, Previous is not displayed; on the last displayed tile (Scenarios, or Layout
    once PR 3b is in), Next is not displayed. On the dashboard and the grid the bar is not displayed. At 1280×900 with a section open: not displayed,
    `--phone-bar-h` is `0px`.
  - 15b. From the grid, open Profile, then three times: open every `details` of the section, scroll to the document's
    end, wait for `scrollY > 0` (a fixed 400 is out of reach: Canada's Profile cannot scroll at all today), tap Next. The
    open section is Spending (`__test_inputSection().open`; profile → timeline → income → spending), the window's
    `scrollY` is 0 after each tap (wait for it), `document.activeElement.id === 'panelSectionTitle'`, `history.length`
    unchanged from right after the tile tap; then `page.goBack()`: the screen is the grid; another `goBack()`: the
    dashboard.
  - 15c. Fake the keyboard as check 7 does (override `visualViewport.height` and dispatch `resize`): the bar is not
    displayed, `--phone-bar-h` is `0px`, and the panel's bottom margin is unchanged; delete the override and dispatch
    `resize` again: the bar is back. While the review pill shows (start the review walk as check 7 does: on the dashboard,
    `__test_flushGuidance()`, the Review link; close it with `#reviewNavClose` after), the bar is not displayed. The undo
    toast on a section screen does not overlap the bar (toast bottom <= bar top): raise it as check 7 does (`#resetBtn`
    and its dialog) or unhide `#undoToast` by hand as check 7 does for `#unusualToast`; a field edit raises no toast. At 667×375 the bar is not displayed (Q6).
  - 15d. Made single (check 11's `setSingle(true)`), on Strategy: Next names "Scenarios" (wait for the label with
    `waitForFunction`) and goes there; on Scenarios, Previous names "Strategy". A couple again: Strategy's Next names
    "Survivor". And the stale-label case: on the Scenarios screen, make the household single with `setSingle(true)` (the
    checkbox path, which resyncs the groups and renders; `__test_editState` neither renders nor resyncs, so Survivor
    would never hide): Previous names "Strategy" with no screen change (wait for it), and tapping it opens Strategy.
  - 15e. On Income, type a query in `#fieldSearch` that matches a field outside Income (wait for `showAll`), tap Next:
    `__test_inputSection()`'s `open` is `'spending'` and its `showAll` false, `#fieldSearch` is empty, and every displayed
    top-level group has `data-cat="spending"`.
  - 15f. Check 8's "the last card clears the button", extended: on Spending with every group opened and the window
    scrolled to the end (wheel, then wait for `scrollY` to stop changing), the last displayed field's bottom is above the
    bar's top.
  - 15g. `#sectionResultsBtn` goes to the dashboard and trims the history: the `endExample()` helper and the checks
    Task 3 pointed at the status bar now click `#sectionResultsBtn`, keeping their
    assertions. With a query typed, Results clears it.
  - 15h. At 320 px on every displayed tile's screen, with every `details` of the section opened first (otherwise most sections
    display no `.field` and the check is vacuous): containment, not page overflow (`html`, `body` and the phone's
    `.panel` are `overflow-x:clip`): the header's children, the bar's buttons and each displayed `.field`'s right edge
    are at or left of the panel's content right.
  - Rename in `test_input_rail.js` check 26 (about lines 834-846, the only test that reads it): `--edit-inputs-h` →
    `--phone-bar-h`.
- [ ] **Step 2:** Build, run `node test_phone_inputs.js`: check 15 fails.
- [ ] **Step 3:** Implement as above. Wire the three buttons in `wirePhoneInputs()`. Call `paintSectionNav()` from
  `showPhoneScreen` when it shows `'section'` and from an `input-section-change` listener (a revealField jump or a
  start-up section change). `syncPhoneBar()` runs on every render already (through `syncReviewNav()`), which repaints the
  labels after a household change (Survivor shown or hidden); on the dashboard and above 820 px it reads nothing new.
  Remove `#panelResultsBtn` from `panelHeader.html` and its listener.
- [ ] **Step 4:** `npm run analyze` (the renamed and new exports); build; `node test_phone_inputs.js`,
  `node test_input_rail.js`, then the **full** `npm run test:ui` (the bar is off under the show-all global, so the other
  root scripts should be unaffected; a failure there is a bug in that rule). Pass.
- [ ] **Step 5:** Commit.

### Task 5: Docs, badges, snapshots, the full run

- [ ] `inputs-and-ui.md`, "The phone's screens": the section screen's header (`‹ All sections`), the bottom bar (order,
  hiding rules, no history entry, the search clear), `syncPhoneBar` / `--phone-bar-h`, the grid's `‹ Results`; remove
  `#changeAssumptionsBtn`; the example card's phone layout. "Search": the bar's steps clear a query too.
- [ ] `test-inventory.md`: the new checks 13-15 of `test_phone_inputs.js` (and that it now checks 320 and 375 px as
  well as 390, about lines 773-774), the renamed property in `test_input_rail.js`.
- [ ] `inputs-and-ui.md`: every `syncEditInputsButton` / `--edit-inputs-h` (about lines 801-808, 844, 855-857) renamed.
  `docs/reference.md`'s older mentions (about 8638-8639, 8753) stay: it is the chronological log.
- [ ] `README.md`: the phone line (around line 149): "Previous and Next at the bottom of each section, Results between
  them".
- [ ] `docs/reference.md`: the C3 row ("Kept; ... remove it in a separate mobile clean-up") gains "Removed in the phone
  clean-up PR (US V…, Canada V…)".
- [ ] Badges: the next free numbers on `main` at build time, both planners.
- [ ] Run `node tests/snapshot_ui.js`. Update the baselines (`npm run snapshot:update`) only if it differs, say so in the
  commit and explain the diff (expected: the mobile pass's text and `domMap()` for the header, the grid button and the
  bar; Task 1 alone likely changes nothing, the button being `display:none` at 1280 px with no `hidden` attribute).
  Above 820 px the bar must add no change: `paintSectionNav` does nothing there.
- [ ] `npm test` and `npm run test:ui` green; the 390×844 overflow check of the testing checklist holds on the dashboard,
  the grid and every section screen.
- [ ] On a real Android phone (Chrome; Firefox if available): typing in a field on a section screen hides the bar.
  Where a browser resizes the layout viewport for the keyboard instead (`--keyboard-inset` stays 0), the bar rides above
  the keyboard; "Edit inputs" has the same limit today. Note what was seen in the PR.
- [ ] Commit; open the PR against `main` with 320 / 375 / 390 px screenshots of the dashboard card and a section screen.

**Merge order with PR 3b.** Whichever merges second rebases: `test_phone_inputs.js` (3b's `RAIL_KEYS`; this PR's
checks read the displayed tiles, so Layout is the last step once 3b is in), `panelHeader.html` / `inputRail.html` (3b
adds the Layout button and its icon; this PR changes the two back buttons), the badges and the snapshots
(regenerate, never hand-merge).

---

## Optional items (other phone gaps of the same kind)

Each is independent and CSS-only unless said; each gets a check in `test_phone_inputs.js` ("every X is 38 px or
taller at 390 px").

- **O1. Info buttons and estimate ticks** (`.info-tip` 16×16, `.estimate-dismiss` 20×20): under `(pointer:coarse)`
  give each a transparent `::before` hit area, so the layout does not move. Not a centred 38×38: an `.info-tip` sits in
  a `<label for>` and a centred square would reach about 11 px into the field below and take taps meant for it; extend
  it up and sideways only (about 38 wide, 30 tall), and check that a tap at the field's top edge still focuses the field.
  Most-used small targets on a section screen.
- **O2. Nested group headings** (`details.group details > summary`, 21 px tall: Spending changes, Additional expenses,
  One-time expenses, Other loans): `min-height:38px; display:flex; align-items:center` at 820 px and under.
- **O3. (Superseded by the phone first-screen spec's one-row top bar; leave out.) The top bar's buttons** (Get started, Dark, Print report, Export CSV, Undo, the undo menu 28 px wide, Reset, the
  dollar-mode menu: 34-35 px): 38 px on the phone; or, larger, put Print report and Export CSV in a "More" menu. The top
  bar scrolls away on every screen, so this is lower value.
- **O4. Chart controls** (the chart group and view toggles 30 px, the x-axis toggle 22 px at 375-390 px): 38 px on the
  phone.
- **O5. Dashboard banner toggles** (30×30) and the `.link-btn` links (20 px): 38 px hit areas.
- **O6. The example card on section screens.** (Task 2 makes it about 30 px taller on a phone, which makes this more
  worth doing.) It sits above every section screen's header (about 110 px), because it
  is in `<main>` outside `.content`. It is useful as a reminder in example mode; hiding it on section screens would give
  the fields that space. Owner's call.
- **O8. Other small targets:** the guidance and goal chips (`.guidance-chip`, about 26 px tall), the list rows'
  remove buttons (`.dyn-remove`, 34×34), the range sliders' thumbs, the market scenario's crash remove link
  (`.ms-crash-remove`): 38 px on the phone.
- **O7. The status bar as a way out.** A tap on the status bar on a section screen already goes to the dashboard
  (`plan-status-bar.js`), with nothing saying so. Leave as is, or add a chevron hint. Low value once the bar has
  Results.
