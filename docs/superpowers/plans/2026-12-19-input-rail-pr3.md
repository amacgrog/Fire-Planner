# Plan: input rail PR 3 in full (the result cards: registry, tool shelf, hide, pin, order, sizes, the Layout list)

Date: 2026-12-19. Design: `docs/superpowers/specs/2026-12-19-input-rail-design.md` (section 5.9, the table in 8, the decisions
18, 27 and 30 in 12). Series plan: `docs/superpowers/plans/2026-12-19-input-rail.md`; PR 2's full plan, the model for this one:
`docs/superpowers/plans/2026-12-19-input-rail-pr2.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (implementers on Sonnet or Opus,
> each task reviewed on Opus, a final whole-branch review on Opus). Work through the build order at the end, one commit per
> step. Read the design's 5.9 first; this plan argues from it.

Built on PR 2 (`claude/input-rail-pr2-8ffa60`, open as #185, US V257 / Canada V122), which is not merged: this branch
(`claude/input-rail-pr3-fc78f8`) is cut from it and is rebased onto `main` once #185 merges. File and line references are to
the sources at `cae5dc04` (PR 2's head). No engine change and no number on the page changes.

The marks are the design's: **[owner]**, **[call, owner-approved]**, **[proposal]** (in the design, not yet confirmed by the
owner), and **[call]**: a choice the design leaves open, made here, with the recommendation taken.

**Goal.** Every result card below the headline tiles is in one registry; the closed analysis cards sit as small tiles on a
tool shelf; a person can hide, pin, reorder and size the cards from a Layout item on the rail; a link to a card always lands
on it. Nothing of it enters `state`, the undo history, the autosave blob or a scenario export.

**Architecture.** One new shared module, `src/shared/ui/layout/card-layout.js`, holds the registry, the card preferences and
`placeCards()`, which puts every card in its place by real DOM moves (so reading and tab order follow). A second,
`src/shared/ui/layout/layout-list.js`, draws the Layout list in the docked panel; the Layout item is a twelfth panel key of
PR 2's rail state model, so opening, closing, Ctrl+B, the phone tile and the saved section all work unchanged.

**Tech stack.** Plain ES modules under `src/`, esbuild, Playwright root scripts, no new dependency.

## Questions only the owner can answer

Answered by the owner (2026-12-19), each as recommended: **two PRs**, 3a then 3b (question 1); the main chart **cannot be
hidden** (2); the timeline table **moves up**, so the six tools share **one shelf** (3); **no pin on closed tiles** (5).
Question 4 (the tiles' copy) is built as written in Part A3 and shown to the owner with 3a.

Each had a recommendation:

1. **Two PRs or one? Recommended: two (3a, then 3b), and not the split the design sketches.** The design (5.9, last bullet)
   proposes 3a = the registry, the shelf, hide and pin; 3b = the Layout list, reorder and sizes. But a card hidden in 3a could
   not be shown again until 3b ships (the list is the only place a hidden card is listed), so 3a would need a throwaway
   "N hidden cards · show" line. This plan splits on "no preferences" against "preferences" instead:
   - **3a**: the registry, the timeline table's id, the tool shelf with its state lines, and `revealCard()` (every link to a
     card lands on it). It stores nothing and adds no control; it helps everyone (the design's own words on the shelf).
   - **3b**: the Layout item on the rail and its list, hide, pin (the list and a pin in each open card's header), reorder,
     the sizes, "Reset layout", the `cards` member of the saved key, the example-mode exclusion.
   3a is about a third of the work. 3b is built on 3a's branch. If the owner prefers one PR, the two are merged before review
   and take one pair of badges.
2. **Can the main chart be hidden? Recommended: no** (like Methodology). It carries the chart view the plan verdict's "see the
   bad ones" link switches to (`plan-verdict.js:266-271`), the historical and Monte Carlo success rates, and the expand
   button; a dashboard with its chart hidden has no graph at all. It can be pinned, moved and sized.
3. **One shelf or two? Recommended: move the timeline table up, so all six tools share one shelf.** In today's order the
   timeline table ("Selected retirement timeline") sits between the cash flow diagram and Methodology, so the shelf rule
   (below) gives two shelves: five tiles in one row, then Methodology as a lone tile after the table. The design says "one
   wrapping row". Moving the table's default place to just after the scenario overlay (before the tools) gives one shelf at
   the end of the results; the alternative keeps today's order and two shelves. Either way a person can reorder in 3b.
4. **The shelf tiles' state lines** (the design's section 10 leaves them to the builder). The copy proposed in Part A3 is
   user-facing text; the owner may want to word it.
5. **Can a closed tool be pinned from the page? Recommended: no, from the Layout list only.** The design says "a pin on each
   card's header" (5.9). A closed `<details>` renders only its `<summary>`, and a button inside a `<summary>` is a control
   nested in a control (the summary is the disclosure button): screen readers announce it badly and its click toggles the
   card unless cancelled. So this plan puts the pin on every card that shows its body (a div card, an open tool) and leaves
   tiles and closed bars clean; a closed tool is pinned from the list, or by opening it first. The alternative is a pin on
   each tile, beside the summary, outside it, which costs a wrapper around every shelf card.

Review (2026-12-19, Opus, against `cae5dc04`): four blocking and eight important findings, all applied below (the `#layoutList`
markup in the shells, the Sankey expand button under the pin, `snapshot:update` per commit, rows updated in place for the
scroll compensation, real field changes in the tests, the guidance hold, `scroll-margin-top` and a card flash, the
`cards-wide` render, the test `KEYS` lists, the overlay skipped while hidden, the canvas floor), and the minor ones as notes.

Second review (2026-12-19, Fable, at the owner's request): one blocking finding (D19 also needs the start-up line
`category-rail.js:111`, and check 1 contradicted it) and six important ones (the overlay's `hidden` writes kept while its
work is skipped, the shelf as a grid so a lone tile does not stretch, `aria-live` off around the moves and a
longest-increasing-subsequence move set, a real overlay draw counter, `wireLayoutList()`'s place in `main.js`, a header pin
scrolls its card into view), all applied, and the minor ones (stale question branches, D20's catch-up triggers, the phone's
size controls and scroll compensation, the storage's `v` and `Set`, the ResizeObserver guard, Ctrl+Z in the list).

## The calls made in this plan

| # | Choice | Recommendation |
|---|---|---|
| D1 | The split | 3a without preferences, 3b with them (question 1). |
| D2 | Which elements are cards | The `.result-card` elements after `.metrics-primary`: More results, Scenario comparison, the main chart, Scenario overlay, the bracket search, (US) When to claim and the plan optimizer, Market scenario, Cash flow diagram, the timeline table and Methodology. The verdict row, the moves card, the goal answers, the guidance card, the unusual banner, the two banners at the top, the tiles and the footer note are not cards and do not move. |
| D3 | Country differences | The registry is one shared list; an entry whose element is not in the page (the US-only claiming and plan optimizer cards in Canada) is skipped. Country wording (the bracket search's title, its state line, why it is absent) is in the markup as data attributes, so no new seam is needed. |
| D4 | The shelf rule | A **run** is a maximal sequence of consecutive shelf cards in the page order, pinned cards excluded. A run's closed members are tiles in one wrapping row (a `.tool-shelf` element made by the script); its open members follow that row, full width, in run order. |
| D5 | Which cards are shelf cards | The six the design names: the bracket search, When to claim, the plan optimizer, Market scenario, Cash flow diagram, Methodology. More results stays a full-width bar (it is the tiles' own continuation). |
| D6 | The shelf's look on a phone | The same tiles, two to a row at 390 px. |
| D7 | Moving a focused element | `placeCards()` restores the focus it took away (a DOM move blurs), with `preventScroll`. |
| D8 | A link to a card | One helper, `revealCard(id)`, for every link (goal answers' `card:` targets, the disclaimer link, the verdict's "see the bad ones"): shows the dashboard on a phone, un-hides a hidden card for good (saved), opens it, places it, scrolls to it and flashes it. |
| D9 | The Layout item | A twelfth panel key, `layout`, with a `button[data-cat="layout"]` after Scenarios at the bottom of the rail and a twelfth phone tile. The list is not a group in `#categoryFields` (a search would display it); it is `#layoutList`, a sibling in `.panel-body`. |
| D10 | Hide | The class `card-user-hidden` (never the `hidden` attribute, which the renderers own). Hiding an open `<details>` card closes it, so every existing `open` check (the renderers, the claiming search, the stale marks) stops drawing it with no new check. Of the three div cards that can hide, the timeline table is cheap and is still drawn while hidden; the scenario comparison and overlay run one projection per compared scenario (`scenario-comparison.js:52-55`), so their work is skipped while user-hidden, but not their `hidden` writes: in `renderScenarioComparison()` the `compareCard.hidden = …` line (`:133`) and the `renderOverlayChart(active)` call (`:134`) always run, and only `computeScenarioMetrics` and the rows are skipped while `#scenarioCompareCard` is user-hidden; in `renderOverlayChart()` the `card.hidden` writes (`:48-51`) always run, and only the series and the canvas are skipped while `#overlayCard` is user-hidden. (The `hidden` attribute must stay current: the list's absent rows and `revealCard` read it.) Un-hiding renders once. |
| D11 | Where pin lives | A pin button in the header of every card that is showing its body (a div card, an open `<details>`), and in the Layout list. Hide is in the list only, so a hide is undone where it was done. No control on a shelf tile or a closed bar. |
| D12 | Pin and order | Two lists: `order` (every card, the slot of a pinned one kept) and `pinned` (pin order). The page shows the pinned cards first, then the rest of `order`; Up and Down move a card within its group (among the pinned, or among the rest) past the next card of the group that is displayed now (`isCardDisplayed`: no `hidden` attribute, not user-hidden), by remove-and-insert, so the cards passed over keep their places (`[more, compare (absent), main]` and Down give `[compare, main, more]`); with no displayed neighbour nothing changes (as built in step 4, after review); unpinning returns it to its kept slot. |
| D13 | Sizes | Width Full or Half for the main chart, Scenario overlay, More results, Market scenario and Cash flow diagram (the tables stay full); Half takes effect only while `.content` is at least 1,100 px wide, and it applies to an open tool too (an open tool is a direct child of `.content`; "full width below the shelf" in D4 means its default). The main chart's height Compact (300 px), Standard (390 px, today's) or Tall (560 px), above 820 px only and never while the chart is expanded. Two attributes, `data-width` and `data-height`, in place of the design's one `data-size` (the two steps are independent). Known limit: the canvases are drawn at least 600 px wide (`projection-chart.js:16`, `scenario-comparison.js:63`), so at a device pixel ratio of 1 a Half chart is squeezed horizontally, as on a phone today: about 18% at the narrowest wide layout (the wrap 509 px for the 600 px canvas at a `.content` of 1,114 px; first estimated at 10-15%); checked by eye, not fixed here. The printed report copies the on-screen canvas, so a Half or Compact chart prints at that size. |
| D14 | Width detection | A ResizeObserver on `.content` toggles `.content.cards-wide`, not a container query (container queries imply layout containment, which would make `.content` the containing block of the expanded chart and the Sankey overlay, both `position:fixed`). |
| D15 | Conditional cards in the list | Listed with their controls working, greyed, with the reason while absent ("Shown while you compare scenarios"). |
| D16 | Reset layout | Clears the `cards` member only; the open section is kept. Not an edit (no undo entry, no toast). Like every layout change, it is not undone by Ctrl+Z, which undoes the last plan edit even while the Layout list has focus (documented in the README and `inputs-and-ui.md`). |
| D17 | The tooltip of the Layout item | "Layout", then one line: "2 hidden, 1 pinned" (or "Default layout"). |
| D18 | The test of the list | `test_card_layout.js`, in `SHOW_ALL_OFF`; `test_result_cards.js` (3a) runs under the preload. |
| D19 | Ctrl+B and Layout | **Changed by the owner, 2026-12-20 (Fable review):** `lastSection` is the last panel key opened, Layout included (`setOpenSection` sets it for any key; the start-up validates `last` with `isPanelKey`). So Ctrl+B and a reload with the panel closed reopen Layout when Layout was the last thing open; a reload with Layout open reopens Layout (`section` is saved as is). A jump to a field still opens the field's own section. (First build: `lastSection` stayed an input section.) |
| D20 | A card is moved while expanded | Never: `placeCards()` returns at once while `#mainChartCard` has `chart-expanded`, while `document.fullscreenElement` is inside a card, or while `#sankeyOverlay` is not `hidden` (moving an element that holds the fullscreen element exits fullscreen). The next placement catches up. |

## Global constraints

- State writes: no card change calls `applyEdit` or touches `state` (`tests/state_writes.js`; the runtime check of
  `npm run test:ui` throws on a direct write). The preferences live in `<storageKey>.layout` through `saveLayoutPrefs`, which
  merges members (`layout-prefs.js:44-51`).
- Nothing new in the light render: the shelf lines refresh in the full render and the deferred pass only.
- UI state is a module-level `let`, written only in its own module, exposed through `assign…` / setter functions.
- `card-layout.js` imports `layout/mobile-view.js` and the render seam, so it joins the render cycle: no computed module-level
  initializer (the registry is an array literal of object literals of literals, which the load-time guard accepts).
- Test hooks only in `src/shared/ui/install-test-hooks.js`; `main.js` keeps its shape (`tests/main_entry.js`).
- A new module has a line-1 purpose comment; `npm run analyze` after adding it.
- No ancestor of a sticky element gets `overflow-x:hidden`; `.tool-shelf` and `.content` get no `overflow`.
- 390x844 overflow check for every new piece of chrome; a new root `test_*.js` per PR; no fixed waits.
- `#changeAssumptionsBtn` is left alone (the mobile clean-up series removes it).
- Each PR bumps both badges, taking the next free numbers at build time: 3a **US V258, Canada V123**; 3b **US V259,
  Canada V124** (`src/us/index.html:17`, `src/canada/index.html:17`).
- README, `docs/architecture/inputs-and-ui.md`, `docs/reference.md` and the test inventory are updated in each PR's own
  commits.
- Never commit the owner's real scenario figures (the repository is public): the tests use the example plan and synthetic edits.

## Review focus

The five conditions no named check would otherwise cover, most likely first; each has its check in the PR that owns the code.

1. **A link to a card while it is on the shelf, hidden, or on a phone section screen** must land on it open and in view, not
   on the tile's old spot (the `toggle` event that moves a card is asynchronous). `test_result_cards.js` check 7,
   `test_card_layout.js` check 9.
2. **Keyboard focus on a tile that moves** when it opens (a DOM move blurs). `test_result_cards.js` check 8.
3. **A saved `cards` value that is old, corrupt or from a later build** (an unknown id, a missing one, a US id in Canada, a bad
   size): the page loads with the defaults for what is bad and keeps the rest, with no error. `test_card_layout.js` check 12.
4. **A hidden card that keeps computing**: hiding the open claiming card or Cash flow diagram stops its drawing.
   `test_card_layout.js` check 4.
5. **The expanded chart and the Sankey full screen** with the main chart pinned, Half and Tall: both still cover the window.
   `test_card_layout.js` check 8.

---

# PR 3a: the registry, the tool shelf, `revealCard()`

## Files (3a)

| File | Change |
|---|---|
| `src/shared/ui/layout/card-layout.js` | **New.** The registry, `placeCards()`, `revealCard()`, `refreshShelfLines()`, `wireCardLayout()`. |
| `src/shared/partials/sankeyCard.html` | The timeline table's card gets `id="timelineTableCard"`; `data-shelf-line` on the two shelf summaries. |
| `src/shared/partials/marketScenarioCard.html` | `data-shelf-line` on its summary. |
| `src/shared/partials/overlayCard.html` | `data-card-when` on `#overlayCard`. |
| `src/shared/partials/retireAssets.html` | `data-card-when` on `#scenarioCompareCard`. |
| `src/us/index.html`, `src/canada/index.html` | `data-shelf-line` / `data-card-when` on the bracket search's summary (both) and the claiming and plan optimizer summaries (US); the badge. |
| `src/shared/styles/styles.css` | The shelf and its tiles. |
| `src/us/ui/results/render.js`, `src/canada/ui/results/render.js` | `refreshShelfLines()` in the full branch and in `renderDeferred()`. |
| `src/shared/ui/results/guidance-answers.js`, `src/shared/ui/layout/disclaimer-link.js`, `src/shared/ui/results/plan-verdict.js` | Their card links call `revealCard()`. |
| `src/shared/ui/install-test-hooks.js` | `__test_cardLayout`, `__test_revealCard`. |
| `src/us/main.js`, `src/canada/main.js` | Import and call `wireCardLayout()`. |
| `test_result_cards.js` | **New** root script. |
| Docs | README, `inputs-and-ui.md`, `module-system.md`, `test-inventory.md`, `reference.md`, the series plan. |

## Part A1: the registry (`card-layout.js`)

Line 1: `// The result cards: the registry, their places on the page, the tool shelf and showing a card a link points at`.

```js
export const CARD_REGISTRY = [
  { id: 'moreResultsCard',    title: 'More results',         shelf: false, hide: true,  widths: ['full', 'half'] },
  { id: 'scenarioCompareCard', title: 'Scenario comparison', shelf: false, hide: true,  widths: ['full'] },
  { id: 'mainChartCard',      title: 'Main chart',           shelf: false, hide: false, widths: ['full', 'half'], heights: ['compact', 'standard', 'tall'] },
  { id: 'overlayCard',        title: 'Scenario overlay',     shelf: false, hide: true,  widths: ['full', 'half'] },
  { id: 'timelineTableCard',  title: 'Retirement timeline table', shelf: false, hide: true, widths: ['full'] },   // moved up: one shelf (owner)
  { id: 'rothOptimizerCard',  title: null,                   shelf: true,  hide: true,  widths: ['full'] },
  { id: 'claimingCard',       title: 'When to claim Social Security', shelf: true, hide: true, widths: ['full'] },
  { id: 'planOptimizerCard',  title: 'Plan optimizer',       shelf: true,  hide: true,  widths: ['full'] },
  { id: 'marketScenarioCard', title: 'Market scenario',      shelf: true,  hide: true,  widths: ['full', 'half'] },
  { id: 'sankeyCard',         title: 'Cash flow diagram',    shelf: true,  hide: true,  widths: ['full', 'half'] },
  { id: 'methodologyCard',    title: 'Methodology & assumptions', shelf: true, hide: false, widths: ['full'] },
];
export function cardEntries() {}   // the entries whose element is in this planner's page, in registry order, each with `el` and `title`
```

- The array order is the default order. The timeline table's place in it is new (owner, question 3): `placeCards()` moves
  it above the tools on the first load, so the six tools share one shelf.
- `title: null` reads the text of the card's `<summary>` (the bracket search is "Roth conversion bracket search" in the US,
  "RRSP meltdown bracket search" in Canada). `cardEntries()` resolves it once, on its first call, and caches the list in a
  module `let` (a computed initializer is not allowed in a cycle member). `wireCardLayout()` calls it **before** it appends
  the `.shelf-line` spans, so the title never picks up the line (and the read skips `.shelf-line` anyway).
- `widths` and `heights` are used from 3b; `hide` from 3b. They are in the 3a registry so the design's "one entry: title,
  whether it can be hidden, its size options, its default order" is complete in one place.
- **The timeline table's id.** `sankeyCard.html:28` `<div class="result-card">` becomes
  `<div class="result-card" id="timelineTableCard">`. Grep `tests/` and `src/` for selectors that reach it by position
  (`.result-card:nth-…`, "Selected retirement timeline"): none at `cae5dc04`.
- **Markup attributes [call D3].** `data-shelf-line="…"` on each shelf card's `<summary>` (the static state line, Part A3);
  `data-card-when="…"` on each conditional card (the reason it is absent, used by the 3b list): on the `<summary>` of a
  `<details>` card, on the element itself for a div card. The country controls the summary of the bracket search
  (`src/us/index.html:292`, `src/canada/index.html:187`; the `<details>` tag is shared, `overlayCard.html:6`), so its text is
  per country. Values:

| Card | `data-card-when` |
|---|---|
| `scenarioCompareCard`, `overlayCard` | "Shown while you compare scenarios (Scenarios, in the inputs)" |
| `rothOptimizerCard` (US) | "Shown while Roth conversions are on (Strategy)" |
| `rothOptimizerCard` (Canada) | "Shown while the RRSP meltdown is on (Strategy)" |
| `claimingCard` (US) | "Shown while someone has Social Security still to claim" |

## Part A2: placing the cards

```js
export function placeCards() {}   // puts every registered card in its place; moves only what is out of place
```

The page order is `pinnedIds()` (empty in 3a) followed by the entries of `orderIds()` (the registry order in 3a) that are not
pinned. In that sequence, each **run** of consecutive shelf cards that are not pinned (D4) becomes: a `.tool-shelf` element
holding the run's closed members in run order, then the run's open members, in run order. Everything else is placed as
itself. The resulting list of elements is put right after `.metrics-primary`, in order, with the footer note and anything
else after the cards untouched.

- **The shelf elements** are `<div class="tool-shelf" role="group" aria-label="Tools">`, made when needed, one per run, reused
  by index (`data-shelf="0"`, `"1"`); one left over by a layout with fewer runs is removed. A shelf whose every member is
  absent (`hidden`) or (3b) user-hidden must take no room: `.tool-shelf:not(:has(> details:not([hidden]):not(.card-user-hidden))){display:none}`.
  (`:has` is in every current engine; in an older one an empty shelf only adds the grid's 18 px gap.)
- **Minimal moves.** Read the current order of the elements to place (their index among `.content`'s children; inside a
  shelf, among its children). Keep in place the longest subsequence of the desired list that is already in increasing
  current order (a longest increasing subsequence, n is at most 12), and move only the others, each with `prev.after(el)`
  (or `anchor.after(el)` for the first), walking the desired list. So unpinning the first card or moving one down moves that
  one card, not every card ahead of it: a moved `.table-wrap` (`overflow:auto`) loses its inner scroll, and every move is a
  change in a live region. An unchanged layout moves nothing.
- **The live region.** `.content` is `aria-live="polite"` (`src/us/index.html:277`, Canada `:172`), and a removed and
  re-inserted card counts as an addition: a screen reader could read all of Methodology on every tile opened. `placeCards()`
  sets `aria-live="off"` on `.content` before its moves and restores `polite` in the next animation frame (after the
  mutation records are delivered). One screen-reader check by hand (Verification 7).
- **Focus [call D7].** Before moving, keep `document.activeElement`; after, if it is still connected and is no longer
  `document.activeElement`, call `.focus({ preventScroll: true })` on it. A focused input inside a moved card (Market
  scenario's number boxes) is blurred by the move and may fire `change` and `focusout` before focus is restored; that is the
  same as a click elsewhere and is accepted (say so in the function's comment).
- **Never while expanded** (D20): the guard is the first statement. Two triggers catch up after it: the chart's collapse
  (`chart-toolbar.js:83-96`, where `chart-expanded` is removed) and the Sankey overlay's close (`sankey-fullscreen.js:103`)
  each call `placeCards()` once.
- **When it runs**: once in `wireCardLayout()`, on every shelf card's `toggle` event, and from `revealCard()`. The `toggle`
  listener is the card's own (a listener on each shelf card, added in `wireCardLayout()`; listeners from other modules are
  unaffected, a moved element keeps them).
- **Before the `toggle` event arrives** (it is queued; a script can set `open = true` and read the card in the same task) the
  opened card is still in the shelf: `.tool-shelf>details[open]{grid-column:1/-1}` (A3) draws it full width there for that frame,
  never as a small tile with its body inside.

## Part A3: the tiles and their state lines

**CSS** (shared stylesheet; edit inside the long lines, do not reflow):

- `.tool-shelf` is a grid, not a wrapping flex row, so a tile alone on the last row (five US tools at about 910 px of
  results, or one left after a hide) keeps its column width instead of stretching to the full row:
  `.tool-shelf{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}` (a child of the `.content`
  grid, so the grid's 18 px gap is around it), and `.tool-shelf>details[open]{grid-column:1/-1}`.
  `.tool-shelf>details.result-card:not([open]){padding:12px 14px;border-radius:14px}`, and its summary
  `font-size:.92rem!important` (the summaries carry inline styles). At 520 px and under the column minimum is 150 px, two to
  a row at 390 px **[call D6]**.
- `.shelf-line{display:none}`; `.tool-shelf>details:not([open]) .shelf-line{display:block;font-weight:500;font-size:.78rem;color:var(--muted);margin-top:4px}`.
- **Landing below the sticky bars.** Today only `#mainChartCard` has a `scroll-margin-top` (`styles.css:13`), so a card
  scrolled to with `block:'start'` lands under the top bar and the status bar. Give `.result-card` and `.tool-shelf` the same
  `scroll-margin-top:calc(var(--topbar-h, 82px) + var(--plan-status-h,0px) + 20px)` (at 820 px and under the main chart's
  phone rule, `--mobile-sticky-h`, applies to `.result-card` too).
- **The card flash.** `flash-highlight` has rules for `.field`, `.range-field`, `.callout` and `.metrics` only, so today's
  card flash draws nothing. Add `.result-card.flash-highlight` with the `.metrics` flash's look.

**The line.** `wireCardLayout()` appends one `<span class="shelf-line">` to each shelf card's `<summary>`.

```js
export function refreshShelfLines() {}   // writes each tile's line; a write only when the text changed
```

The text is the card's dynamic line when it has one, else its `data-shelf-line`:

| Card | Dynamic line | `data-shelf-line` (static) |
|---|---|---|
| Bracket search | none | US "Which bracket to fill with Roth conversions"; Canada "Which bracket the RRSP meltdown should fill" |
| When to claim (US) | `#claimingStatusLine`'s text while `#claimingStatus` is not `hidden` (it is painted on every render, `claiming-card.js:98-104`) | "Which claiming ages suit your plan best" |
| Plan optimizer (US) | `#planOptimizerStatusText`'s text while `#planOptimizerStatus` is not `hidden` (an applied plan) | "Search for the plan that best fits your goal" |
| Market scenario | none | "Try a crash, an inflation spell or a past market" |
| Cash flow diagram | none | "One year's money in and where it goes" |
| Methodology | none | "What the projection calculates and leaves out" |

The lines are short so a tile stays one or two lines tall. The copy is owner question 4.

**Callers.** US `render.js`: after `renderOpenCards(selected)` at `:324` (the full branch) and after `renderOpenCards(selected)`
at `:378` (`renderDeferred`). Canada `render.js`: after `:167` and after `:202`. Not in the light branch (global constraints).
Also once at the end of `wireCardLayout()`.

## Part A4: `revealCard()` and the links

```js
export function revealCard(id, { flash = true } = {}) {}   // returns the card element, or null
```

In order: find the element (return `null` if none); (3b: if user-hidden, un-hide it, saved, and `render()`)
`setMobileView('dashboard')` (a no-op above 820 px; synchronous, PR 2's rule); if it is a `<details>` and closed, `open =
true`; `placeCards()` (synchronous: the `toggle` event's own placement later finds nothing to move); `scrollIntoView({ block:
'start', behavior: 'smooth' })`; when `flash`, add `flash-highlight` and remove it after 2600 ms. A card whose `hidden`
attribute is set (a conditional card that is absent) is scrolled to nowhere: return `null` after the dashboard switch.

| Site | Today | From 3a |
|---|---|---|
| `guidance-answers.js:361-377` (`followLink`, `card:` targets: `card:mainChartCard`, US `card:rothOptimizerCard` and `card:moreResultsCard`, Canada `card:rothOptimizerCard`) | `setMobileView`, `open = true`, `scrollIntoView`, flash | `revealCard(id)`; its `setMobileView` import goes if unused |
| `disclaimer-link.js:5-15` (Methodology, then the limitations callout flashes) | `switchToDashboardTab`, `open = true`, scroll in a frame | `revealCard('methodologyCard', { flash: false })`, then the callout's flash as today |
| `plan-verdict.js:266-271` ("see the bad ones") | `setChartView('hist')`, `scrollIntoView` | `setChartView('hist')`, then `revealCard('mainChartCard', { flash: false })` |

## Part A5: wiring, hooks

```js
export function wireCardLayout() {}   // cardEntries(), the shelf-line spans, the toggle listeners, placeCards(), refreshShelfLines()
```

`main.js` (both): import and call `wireCardLayout()` right after `wireMarketScenarioCard()` (US `:111`, Canada `:87`), before
`wireInputRail()`; the cards are all in the markup by then and nothing reads their places earlier. The other cards' own
`toggle` listeners are added later (US `wireRothOptimizerControls`, `wirePlanOptimizer`, `wireClaimingCard`, `wireSankeyCard`,
`:126-129`), so on a toggle the move runs before their `render()` for those four and after it for Market scenario. Both orders
are safe only because an opened card is already full width inside the shelf before it moves (the `grid-column:1/-1` rule
above): that rule is load-bearing, not cosmetic; say so in the CSS comment.

Hooks (`install-test-hooks.js`):

```js
window.__test_cardLayout = () => ({ ids: cardEntries().map((e) => e.id), placed: /* registered ids in DOM order */, shelves: /* per .tool-shelf, the ids inside */ });
window.__test_revealCard = (id) => !!revealCard(id);
```

## Tests (3a)

**New: `test_result_cards.js`** (root, both planners, under the show-all preload; it acts on no sidebar field):

1. The registry: `__test_cardLayout().ids` is the eleven ids in the US and nine in Canada (no `claimingCard`, no
   `planOptimizerCard`), in registry order; `#timelineTableCard` exists.
2. The default page at 1400x900: `placed` equals `ids`; every closed shelf card that is not `hidden` is inside a `.tool-shelf`;
   with the bracket search shown, its tile is in the shelf. To show it, change the real field: check `#rothConvEnabled` (US) /
   `#meltdownEnabled` (Canada) with a click (it dispatches `change`, which renders; `__test_editState` alone does not render,
   and `__test_flushRender()` only flushes pending timers). One shelf (owner, question 3).
3. The tiles: each displayed tile is under 100 px tall and narrower than half of `.content`; its `.shelf-line` is displayed
   and not empty; tiles of one shelf have at most two distinct `top` values at 1400x900 with the panel open.
4. Open a tile by clicking its summary: after the `toggle` (wait on `__test_cardLayout`, no fixed wait) the card is outside
   the shelf, directly after it (or after the earlier open members of its run), and as wide as `.content`; the Cash flow
   diagram's `#sankeySvg` has drawn paths. Close it: back in the shelf, in run order.
5. `document.getElementById('sankeyCard').open = true` from a script: after the `toggle`, the same placement as check 4.
6. A dynamic line (US): with a plan whose `#claimingStatus` shows (the builder finds the cheapest such plan), the claiming
   tile's line equals `#claimingStatusLine`'s text. Canada: every line equals its `data-shelf-line`.
7. Links land: a goal answer's `card:rothOptimizerCard` link (US and Canada). Its setup: end example mode with one edit,
   choose the "convert" goal (the `convert` chip in `#guidanceGoals`), turn the ladder / meltdown on (as in check 2), then
   `__test_flushRender()` and `__test_flushGuidance()` (the script is held: it is not in `tests/ui_scripts.js`'s `HOLD_OFF`,
   so the goal answers are measured only by the flush); the link is in `#goalAnswers` (`country-answers.js`, US `:31`, Canada `:18`). With the card closed on the
   shelf, following the link leaves it open, out of the shelf, and once the smooth scroll settles (wait on its rect) its top
   is at or below the bottom of the status bar (`#planStatusBar`'s rect) and inside the window: not under the sticky bars.
   The disclaimer link (`#disclaimerLinkBtn`) does the same for Methodology and flashes `#limitationsCallout`. At 390x844, from
   a section screen (`__test_openSection('income')`), `__test_revealCard('sankeyCard')` shows the dashboard with the card
   in view and below the stuck status bar.
8. Focus: Tab to a tile's summary, press Enter: focus is still on that summary after the move (`document.activeElement`).
9. With every shelf card open, no `.tool-shelf` is displayed, and the gap between the card before the shelf and the first
   open tool is the grid's 18 px (no empty row).
10. At 390x844 on the dashboard (under the preload a first visit at 390 px starts on the inputs view, `mobile-view.js:125`:
    call `__test_phoneScreen('dashboard')` first): tiles two to a row, no horizontal overflow (`scrollWidth > clientWidth` is false). No page
    errors.

**Existing scripts.** Run `npm run test:ui`: a script that reads a card's position or its parent (`.content > …`) is fixed to
read the card by id. `tests/snapshot_ui.js` opens every `<details>` (`:262`) before its second pass, so all tools leave the
shelf there; its DOM and text hashes change once (the shelf element, the lines): `npm run snapshot:update`, said in the
commit; `tests/snapshots/us.json` and `canada.json` byte-identical.

## Docs (3a)

- `README.md`: the dashboard paragraph gains the tool shelf (closed tools as small tiles with a one-line state; opening one
  draws it full width below the shelf).
- `docs/architecture/inputs-and-ui.md`: a new subsection "The result cards" after "The first screen": the registry, the run
  rule, `placeCards()` and its minimal moves and focus rule, the shelf lines and where they refresh, `revealCard()` and its
  callers, the markup attributes, the `aria-live` note.
- `docs/architecture/module-system.md`: the render cycle's member list and counts (`layout/card-layout.js` joins; recount
  with `node tests/ui_cycles.js`); the `layout/` folder line ("the result cards' places").
- `docs/architecture/test-inventory.md`: `test_result_cards.js`.
- `docs/reference.md`: a dated section "Input rail PR 3a" with the decisions as built and any measured figure.
- CLAUDE.md, Inputs invariants, one line: a link that shows a result card goes through `revealCard()`
  (`src/shared/ui/layout/card-layout.js`), never its own `open = true` and scroll.
- The series plan: one line under PR 3 pointing at this file.
- `npm run analyze` (module map, closures).

---

# PR 3b: the Layout list, hide, pin, order, sizes

## Files (3b)

| File | Change |
|---|---|
| `src/shared/ui/layout/card-layout.js` | The card preferences: load, validate, save; hide, pin, move, size, reset; the header pins; `.content.cards-wide`. |
| `src/shared/ui/layout/layout-list.js` | **New.** The list in the panel. |
| `src/shared/ui/inputs/category-rail.js` | `isPanelKey()` (the Layout key); the Layout key in `applySections()`. |
| `src/shared/ui/inputs/rail-tooltip.js` | The Layout item's summary line. |
| `src/shared/partials/inputRail.html` | `i-layout` symbol and the Layout button. |
| `src/us/index.html`, `src/canada/index.html` | `<div class="layout-list" id="layoutList"></div>` between the closing tag of `#categoryFields` and that of `.panel-body` (US `:273-274`, Canada `:168-169`: `fieldSearch.html` only opens the two, the shells close them); the badge. |
| `src/shared/ui/plans/scenario-comparison.js` | `renderScenarioComparison()` and `renderOverlayChart()` skip their work while their card is user-hidden (D10). |
| `src/shared/ui/plans/saved-plan.js` | The example-mode listener ignores `#layoutList`. |
| `src/shared/styles/styles.css` | The list, the header pin, hidden cards, the sizes, the Layout panel state. |
| `src/shared/ui/install-test-hooks.js` | `__test_cardLayout` gains the preferences. |
| `src/us/main.js`, `src/canada/main.js` | `wireLayoutList()`, right after `wireCardLayout()` (the preferences are loaded there) and before `wireInputRail()` (US `:119`, Canada `:95`): that call fires `input-section-change` at start-up, and a reload with `section: 'layout'` must find the rows built. `wireLayoutList()` also syncs the rows once itself. |
| `test_card_layout.js` | **New** root script, in `SHOW_ALL_OFF`. |
| `test_input_rail.js`, `test_phone_inputs.js`, `tests/ui_scripts.js` | Twelve rail items and tiles; the opt-out. |
| Docs, badges | As 3a. |

## Part B1: the Layout item on the rail (`category-rail.js`, `inputRail.html`)

- `inputRail.html`: an `i-layout` symbol (four rounded squares, the set's stroke style:
  `<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>`),
  and after the Scenarios button
  `<button type="button" data-cat="layout" aria-label="Layout" aria-expanded="false" aria-controls="inputPanel">…<use href="#i-layout"/>…<span class="rail-name" aria-hidden="true">Layout</span></button>`.
- `category-rail.js`: `export function isPanelKey(key) { return key === 'layout' || SECTION_KEYS.includes(key); }` (`SECTION_KEYS` stays
  the eleven input sections; a function, not a spread `[...SECTION_KEYS, 'layout']`, which is a computed module-level initializer the
  load-time guard refuses). `setOpenSection` (`:58`) and `wireInputRail` (`:106`, `:109`) validate with `isPanelKey`. `sectionEmpty('layout')`
  is false (no groups), unchanged code.
- `applySections()` (`:38-53`) also sets `#inputPanel.dataset.open = openSection ?? ''`. One mechanism, CSS only:
  `#layoutList{display:none}`, `#inputPanel[data-open="layout"] #layoutList{display:block}`, and
  `#inputPanel[data-open="layout"] #categoryFields, #inputPanel[data-open="layout"] .field-search-wrap, #inputPanel[data-open="layout"] .panel-title span{display:none}`
  (the fields, the search box and "2026 starting dollars" are not shown with the Layout list, under the test global too,
  whose `showAll` would otherwise display every group).
- **[call D19]** `setOpenSection` sets `lastSection` only when the key is in `SECTION_KEYS` (today `:62`, `if (to)`), and
  so does the start-up: `wireInputRail()`'s `lastSection = start ?? prefs.last` (`:111`) becomes
  `lastSection = SECTION_KEYS.includes(start) ? start : prefs.last`, and `prefs.last` is validated against `SECTION_KEYS`
  (`:106`), not `isPanelKey`. **Changed in the Fable review (owner, 2026-12-20):** `setOpenSection` sets `lastSection` for any
  key (`if (to)`), the start-up line is `lastSection = start ?? prefs.last` and `prefs.last` is validated with `isPanelKey`.
- Everything else of PR 2 works on the new key with no change: a rail click and Ctrl+B open and close it, it is saved as
  `section: 'layout'`, the phone shows a twelfth tile and its section screen, `revealField()` from it opens the field's own
  section (`sectionOf(field)` differs), and the search's capture listener clears a query on a click of any `button[data-cat]`.
- The rail's fit (design 5.2's table, 476 px with Layout): confirm by `test_input_rail.js` check 17 at 1351x640 and 1351x560.
- `rail-tooltip.js`: for `layout`, after the name, one line from `cardLayoutSummary()` **[call D17]**.

## Part B2: the card preferences (`card-layout.js`)

**Stored** under the `cards` member of the `.layout` value (`layout-prefs.js` merges it; `{ v: 1, section, last, cards }`):

```json
{ "order": ["moreResultsCard", "…"], "pinned": ["sankeyCard"], "hidden": ["overlayCard"],
  "size": { "mainChartCard": { "w": "full", "h": "tall" }, "sankeyCard": { "w": "half" } } }
```

```js
export let cardPrefs = null;                       // { order, pinned, hidden: Set, size } after loadCardPrefs(); saved with hidden as an array (JSON.stringify of a Set is {})
export function loadCardPrefs() {}                 // from layoutPrefs().cards, validated
export function isCardHidden(id) {}
export function setCardHidden(id, hidden) {}       // ignores a card whose entry has hide: false
export function setCardPinned(id, pinned) {}
export function isCardDisplayed(id) {}             // in the page, no `hidden` attribute, not user-hidden
export function canMoveCard(id, dir) {}            // a displayed neighbour in its group exists (the list's Up / Down use it)
export function moveCard(id, dir) {}               // dir -1 | 1, past the next displayed card of its group (D12); returns whether it moved
export function setCardSize(id, { w, h }) {}       // values outside the entry's widths / heights are ignored
export function resetCardLayout() {}
export function cardLayoutSummary() {}             // "2 hidden, 1 pinned" | "Custom layout" (moved or sized only) | "Default layout"
```

- **Validation** (in `loadCardPrefs`, called from `wireCardLayout()` before the first `placeCards()`; it builds new arrays and
  objects and never writes into `layoutPrefs().cards`, which is the stored object behind a shallow copy): a missing or non-object
  `cards` gives the defaults. `order`: strings that are ids of `cardEntries()`, first occurrence kept; every entry missing
  from it is inserted after the nearest entry before it in registry order that is present (or first). `pinned`: valid ids,
  no repeats. `hidden`: valid ids whose entry has `hide: true`. `size`: per valid id, `w` in its `widths` and `h` in its
  `heights`, else dropped. A US-only id in a Canada value (the keys differ by country, so only by hand) is simply not an
  entry there. No error is thrown or logged.
- **Every setter**: updates `cardPrefs`, `saveLayoutPrefs({ cards })` (an all-default layout saves `cards: null`, which keeps
  the value small), applies the classes and attributes (below), `placeCards()`, and dispatches `card-layout-change` on
  `document`. `setCardHidden(id, false)` and `setCardSize` then call `render()` (the card is drawn at its new size or for the
  first time since it was hidden). Never `applyEdit`, never `state`.
- **Hide [call D10]**: the class `card-user-hidden` (`display:none!important`, so it also beats `#mainChartCard`'s rules).
  Hiding an open `<details>` sets `open = false` first.
- **Pin**: `pinnedIds()` (A2) returns `cardPrefs.pinned`; the page order follows at once. `orderIds()` returns
  `cardPrefs.order`. Unpinning removes the id from `pinned` only (its slot in `order` was kept).
- **Order [call D12]**: `moveCard(id, dir)` finds the next card of the id's group (the pinned, or the rest of `order`, pinned
  slots passed over) that `isCardDisplayed`, removes the id and puts it in again right after (Down) or before (Up) that card;
  the cards passed over (absent, user-hidden) keep their places. No displayed neighbour: `false`, no save, no event. A setter
  that changes nothing does nothing.
- **Sizes [call D13]**: `data-width="half"` on a card whose saved `w` is `half` (no attribute for full);
  `data-height="compact"|"tall"` on `#mainChartCard` (none for standard). CSS:
  `.content.cards-wide{grid-template-columns:repeat(2,minmax(0,1fr))}`, `.content.cards-wide>*{grid-column:1/-1}`,
  `.content.cards-wide>.result-card[data-width="half"]{grid-column:auto}`; inside `@media(min-width:821px)`:
  `#mainChartCard[data-height="compact"]:not(.chart-expanded) .chart-wrap{height:300px}` and `…[data-height="tall"]…{height:560px}`.
- **`.content.cards-wide` [call D14]**: a ResizeObserver on `.content` (in `wireCardLayout()`, guarded on
  `window.ResizeObserver` like `plan-status-bar.js:81`; during the panel's column transition it may flip once mid-animation
  and render before the `transitionend` render, harmless, say so in a comment) toggles the class at a width of
  1,100 px or more. When the class flips **and** a displayed card has `data-width="half"`, it asks for one `render()` in the
  next frame (coalesced), since the charts measure their wrap; with no Half card the flip changes no width and renders
  nothing (so a load with the panel closed costs no extra render). Two halves in a row sit side by side; a half followed by
  a full card leaves the right cell empty (accepted).
- **`revealCard`** gains its un-hide step (A4): `setCardHidden(id, false)` when hidden. Its `render()` and the card's own
  `toggle` render (Market scenario, Cash flow diagram, ...) then both run: a harmless double render, noted in the comment.

## Part B3: the header pin (`card-layout.js`) [call D11]

`wireCardLayout()` adds to each registered card a `<button type="button" class="card-pin" aria-pressed="false"
aria-label="Pin <card title> to the top">` (an inline pin icon, `stroke="currentColor"`), kept in step with `cardPrefs.pinned`
(`aria-pressed`; the label is constant, only the `title` tooltip says "Unpin <title>" while pinned):

- A div card (the main chart, the comparison, the overlay, the timeline table): appended to its `.result-head`'s right-hand
  part (the main chart's is the flex `div` holding the legend and the toolbar buttons, `src/us/index.html:287`; give the
  builder freedom to place it there so that it overlaps nothing).
- A `<details>` card: the first child after its `<summary>`, absolutely positioned at the card's top right
  (`.result-card{position:relative}`; `details.result-card[open]>summary{padding-right:44px}`). A closed `<details>` does not
  render it, so tiles and closed bars carry no control (owner question 5).
- **The Cash flow diagram's expand button** is already at that corner: `#sankeyCard{position:relative}` and
  `#sankeyCard>.sankey-year .sankey-expand-btn{position:absolute;top:16px;right:18px}` (`styles.css`). The pin takes the
  corner and the in-card expand button moves left of it (`right:58px` in that one selector; the overlay's own rules, which
  apply once `sankey-fullscreen.js` has moved `.sankey-year` into `#sankeyOverlay`, are untouched), and `#sankeyCard[open]>summary`
  gets `padding-right:92px`. Test: the two buttons' rects do not intersect (check 5).
- Stacking: `.result-card{position:relative}` keeps `z-index:auto`, under the status bar (14), the rail (13) and the top bar
  (20); the builder confirms that the verdict's gauge and `#chartTooltip` still paint above the next card.
- With Layout open the panel keeps its name ("Projection assumptions") and the × its label ("Close the inputs panel"):
  accepted, noted in `inputs-and-ui.md`.
- Under other states: `#mainChartCard.chart-expanded .card-pin{display:none}`; the stale dimming rule
  `details.result-card.stale>:not(summary)` (`styles.css:217`) becomes `…>:not(summary):not(.card-pin)`, so the pin is not
  dimmed while a card waits for the deferred pass.
- Click: `setCardPinned(id, !pinned)`; focus stays on the button (it moves with its card; A2's focus rule). Because the card
  jumps to the top (or back to its slot) and the focus is restored with `preventScroll`, a header pin then scrolls the card
  into view with `scrollIntoView({ block: 'nearest' })` (the scroll margin of A3 keeps it below the sticky bars); a pin from
  the Layout list does not scroll the page. Test: `test_card_layout.js` check 5.

## Part B4: the Layout list (`layout-list.js`, new)

Line 1: `// The Layout list: every result card as a row to show or hide, pin, move up or down and size`.

```js
export function wireLayoutList() {}   // builds #layoutList; rebuilds rows on card-layout-change and when the Layout section opens
```

One row per entry of `cardEntries()`, in page order (pinned first, then the rest), each a
`<div class="layout-row" data-card="<id>">` (not `.field`, so the field search never matches a row):

- `<label><input type="checkbox" class="layout-show"> Title</label>`: checked while shown. For an entry with `hide: false`,
  `disabled`, and a `<small>` reason: Methodology "Always shown: it holds the limitations"; the main chart "Always shown".
- A pin button (`aria-pressed`, `aria-label="Pin <title> to the top"`).
- Up and Down buttons (`aria-label="Move <title> up"` / `down`), disabled when the row's card has no displayed neighbour in its group
  that way (`canMoveCard`, D12).
- Size: a `<select class="layout-width" aria-label="<title> width">` with Full and Half when the entry has both widths; for
  the main chart also `<select class="layout-height" aria-label="Main chart height">` with Compact, Standard, Tall. A note
  under the list: "Half width applies while the results are at least 1,100 px wide (close the inputs panel to make room)."
  At 820 px and under the size selects and this note are not displayed (no size step applies on a phone, D13).
- While the card's `hidden` attribute is set (a conditional card absent now): the row has the class `is-absent` (greyed) and
  a `<small>` with its `data-card-when` **[call D15]**; its controls keep working. A MutationObserver on the registered cards'
  `hidden` attribute re-marks the rows.
- Foot: `<button type="button" class="btn-card" id="layoutResetBtn">Reset layout</button>` → `resetCardLayout()`.
- `<p class="layout-status" aria-live="polite">` (visually hidden) says what the last action did ("Cash flow diagram moved
  up", "Market scenario hidden").
- **Rows are built once and updated in place**, never rebuilt: `wireLayoutList()` makes one row per entry; on
  `card-layout-change` and on opening the Layout section a `syncRows()` sets each row's checked, pressed, disabled and
  selected values and moves the existing row elements into page order. The reason: the scroll compensation
  (`input-gestures.js:21-44`) reads the changed checkbox's rect in the capture phase and again two frames later; a rebuilt row
  would leave it a detached element with an all-zero rect and scroll the panel by minus its old top. Reset is the same
  sync, not a rebuild. The arrows and the pin are buttons, which the compensation ignores, so a row moving
  after Up or Down does not trigger it.
- **Focus after a move** stays on the pressed button (the row element moved with it; A2's focus rule restores it); an arrow
  that became disabled hands focus to the other arrow of that row.
- The list is built with `textContent` and `createElement`, not `innerHTML` with titles in it.

**Example mode [design 5.7, decision 27].** `saved-plan.js:84`: the selector becomes
`'.panel-title, .field-search-wrap, #layoutList'`. The scroll compensation acts on the list's checkboxes and selects inside
`.panel` and keeps them in place, given the in-place rows above; checked by test (check 13).

**Hooks.** `__test_cardLayout()` gains `prefs` (a copy of `cardPrefs`, `hidden` as a sorted array) and `wide`
(`.content.cards-wide`).

## Tests (3b)

**New: `test_card_layout.js`** (root, both planners, 1400x900 unless said; in `tests/ui_scripts.js`'s `SHOW_ALL_OFF`):

1. The rail: twelve buttons, Layout last after Scenarios, its `<use>` resolves; clicking it shows "Layout" in the header,
   `#layoutList` displayed, `#categoryFields` and `.field-search-wrap` not displayed; a reload reopens Layout (`section:
   'layout'` saved); a second click closes the panel, and Ctrl+B then reopens Layout, the last open (D19 as changed by the
   owner, 2026-12-20; first build: the last input section), also after that reload.
2. The rows equal `cardEntries()` in page order with their titles; Methodology's and the main chart's checkboxes are
   disabled with their reasons; with no scenario compared, the comparison and overlay rows are `is-absent` with the reason.
3. Hide: unchecking More results hides `#moreResultsCard` (not displayed, `hidden` attribute untouched), the value under
   `<storageKey>.layout` has it in `cards.hidden`, a reload keeps it hidden and unchecked; checking it shows it again.
4. Hide stops drawing: open the Cash flow diagram, hide it: it is closed, and after a real field change (fill a sidebar money
   field such as the spending, then dispatch `change`; `__test_editState` alone renders nothing) and `__test_flushRender()`,
   its `#sankeySvg` markup is unchanged. US: the claiming card, opened and then hidden: after the same edit,
   `__test_claimingCard().searches` is unchanged (a hidden or closed card parks its job, `claiming-card.js:155-166`, so
   `pending` may stay true; the count of searches run is what must not move). The overlay, hidden with two scenarios
   compared: a draw counter the builder exposes in `__test_cardLayout()` (`overlayDraws`) does not move after the edit, and
   `#overlayCard` and `#scenarioCompareCard` keep their `hidden` attribute right (un-compare one scenario, then the other:
   `hidden` follows while the cards are user-hidden).
5. Pin: pinning the Cash flow diagram from the list puts it right after `.metrics-primary`; pinning Market scenario next puts
   it second; the header pin of the open main chart pins it third; unpinning the Cash flow diagram returns it to its slot;
   `aria-pressed` in the header and the list agree. With the Cash flow diagram open, its pin's rect and `#sankeyExpandBtn`'s
   do not intersect, nor the main chart's pin and any other button in its `.result-head`.
6. Order: Down on More results moves it past the next displayed unpinned card on the page and in the list; focus is on the same row's
   Down button; Up at the top of its group is disabled.
7. Sizes: with the panel closed (`.content` at least 1,100 px), Half on the main chart and on the overlay (with two scenarios
   compared) puts them side by side (same `top`, different `left`); with the panel open (narrower than 1,100 px) both are full
   width; Tall makes `#mainChartCard .chart-wrap` 560 px high and the canvas's drawn height follows (its `height` attribute
   over the device pixel ratio equals the wrap's height); Compact 300 px.
8. Expanded: with the main chart pinned, Half and Tall, the expand button makes it cover the window (its rect equals the
   viewport); the Cash flow diagram, Half and pinned, opens its full screen overlay over the whole window.
9. A hidden card a link points at: hide the bracket search, follow a goal answer's `card:rothOptimizerCard` link: shown, open,
   in view, and no longer in `cards.hidden`.
10. Reset layout: every card back in registry order, none hidden or pinned, no `data-width` / `data-height`, `cards` absent
    from (or `null` in) the stored value, the open section still Layout.
11. Not the plan: after every action above, `__test_undoHistory()` is unchanged and the autosave key's value has no `cards`;
    on a first visit (example mode) hiding, pinning, moving, sizing and Reset leave `#firstRunBanner` visible and nothing
    under the autosave key.
12. Bad saved values: `cards` set to `"x"`, to `{ order: ['nope', 'sankeyCard'], hidden: ['methodologyCard', 'mainChartCard'],
    size: { sankeyCard: { w: 'huge' } } }` and to a value missing half the ids: each loads with no page error, the bad parts
    at their defaults (`methodologyCard` and `mainChartCard` shown, no size) and the valid parts kept. The second value gives
    the registry order again (by the insertion rule More results, with no present entry before it, goes first and the rest
    follow it); `sankeyCard` first among the unpinned is checked on the third value, whose order starts with `sankeyCard` and
    has More results present (as built in step 4).
13. The scroll compensation: in the docked panel, unchecking a row's checkbox leaves it within 1 px of its place and
    `window.scrollY` unchanged; at 390x844 on the Layout section screen (the page scrolls there, `input-gestures.js:35-36`),
    the same within 1 px.
14. The tooltip: hovering the Layout item shows "Layout" and "Default layout"; after one hide, "1 hidden".
15. Phone, 390x844: the grid has twelve tiles (rows of 4, 4 and 4); the Layout tile shows the list on a section screen with
    the back arrow and "Results"; no horizontal overflow there or on the dashboard with a pinned Half card. No page errors.

**Changed scripts.**

| Script | Change |
|---|---|
| `test_input_rail.js` check 2 (`:141`) | The rail is the eleven sections then Layout (twelve buttons): compare against a separate `RAIL_KEYS` / `RAIL_LABELS` (`[...KEYS, 'layout']`). `KEYS` itself is **not** changed: it drives check 3 (`:143`, against `SECTIONS[file][key]`) and check 24 (`:756`), which are about input sections. Check 17 covers twelve items at 640 and 560 px. Check 5 (Ctrl+B) gains: open Layout, close, Ctrl+B reopens Layout (D19 as changed by the owner, 2026-12-20; first build: the last input section). |
| `test_phone_inputs.js` check 2 | Twelve tiles in rows of 4, 4 and 4, with the same separate list; `KEYS` (used at `:205`, `:295`, `:314`) unchanged. Check 10's overflow loop adds the Layout screen. |
| `tests/ui_scripts.js:25` | `SHOW_ALL_OFF` gains `test_card_layout.js`. |

Then the full `npm run test:ui`, and `npm run snapshot:update` once (the rail's twelfth item is outside `main`; the list's
container and the header pins are inside it), said in the commit; the engine snapshots byte-identical.

## Docs (3b)

- `README.md`: the dashboard and "Ease of use" lists gain the Layout item (show or hide, pin, order, sizes, Reset layout;
  saved in the browser, not in the plan).
- `inputs-and-ui.md`, "The result cards": the preferences and their validation, hide (the class, and closing), the pins, the
  list, the sizes and the `cards-wide` class (and why not a container query), `isPanelKey` and the Layout panel state in "The
  input rail and the docked panel", the example-mode selector.
- `module-system.md`: `layout/layout-list.js` (and whether it joins the render cycle; recount).
- `test-inventory.md`: `test_card_layout.js`, the `SHOW_ALL_OFF` list.
- `reference.md`: a dated section "Input rail PR 3b", with the D-calls as built.
- CLAUDE.md, Inputs invariants: a user's hide of a result card is the class `card-user-hidden`, never the `hidden` attribute.

---

## Build order

Each commit leaves `npm test` green. `npm test` runs `tests/snapshot_ui.js` against the UI baselines, so a commit that changes
`main`'s DOM or text (the shelf, the lines, the list's container, the pins) runs `npm run snapshot:update` in that same commit
and says so in its message; the engine snapshots never move.

3a, one PR, three commits:

1. **The registry and the shelf**: A1 to A3 and A5, with checks 1 to 6, 8 to 10 of `test_result_cards.js`; `npm run analyze`;
   `snapshot:update` (the shelf and the lines).
2. **`revealCard()` and the links**: A4 (with the `scroll-margin-top` and the card flash), with check 7.
3. **The sweep**: `npm run test:ui` green, the docs, the badges (V258 / V123).

3b, a second branch from 3a's head (`claude/input-rail-pr3b-…`), one PR, four commits:

4. **The preferences**: B2 (no UI yet) and the two skips in `scenario-comparison.js`, with `__test_cardLayout().prefs` and a
   test-only `__test_cardLayoutSet(name, ...args)` that calls a setter (kept and documented: the list's tests also use it for
   setup); checks 3 (storage, by the hook), 10 and 12.
5. **The Layout item and the list**: B1, B4, with checks 1, 2, 3, 6, 9 to 11, 13 to 15; the changed scripts; `npm run analyze`;
   `snapshot:update` (the list's container in `main`).
6. **Pins and sizes**: B3, the size CSS and `cards-wide`, with checks 4, 5, 7, 8; `snapshot:update` (the pins).
7. **The sweep**: as step 3, badges V259 / V124.

3a and 3b are two PRs (owner, question 1).

## Verification

1. `npm run build`, then `node test_result_cards.js` (and in 3b `node test_card_layout.js`); a single run of
   `test_result_cards.js` needs `node -r ./tests/helpers/show-all-sections.js test_result_cards.js` only if it touches a
   sidebar field (it should not).
2. `npm test` (builds; the guards, among them `ui_cycles`, `closure_names`, `main_entry`, `module_map`, `doc_paths`,
   `state_writes`; Vitest; golden; `snapshot_ui` against the updated UI baselines). The engine snapshots must not move.
3. `npm run test:ui`: 62 root scripts after 3a, 63 after 3b; the state-writes report says "none".
4. 390x844, both planners: the dashboard with the shelf, the Layout screen: no horizontal overflow.
5. Sticky: nothing new is sticky; the rail's fit with twelve items is checked at 640 and 560 px of height. A wheel check of
   the status bar over the results with a pinned card (`test_input_rail.js` check 19 still passes).
6. Toggles change the output (CLAUDE.md checklist item 4): every list control is asserted on the cards' DOM (display, place,
   width, height), not on the control's own state.
7. By eye, both planners, light and dark, 1280x900, 1440x900, 390x844: the shelf, a tile opening below it, the header pins,
   the list, Half side by side (and how much the 600 px canvas floor squeezes a Half chart, D13, and how the main chart's
   toolbar wraps at about 540 px, its rule being keyed to the viewport, `styles.css:169`), the three chart heights.
   A screen reader pass is not planned; moves inside the `aria-live` region `.content` may be announced (noted in the
   docs). Screenshots for the owner with each PR, not committed.
8. Print preview and a CSV export: unchanged (print hides `.app`; neither reads the layout).

## Out of scope

- PR 4: dragging cards on the page, resizing by dragging, expanding a card in place (C5).
- A hide control in the cards' headers, a "Show" link for hidden cards on the dashboard.
- Saving a card's open or closed state (it stays page-only, as today).
- The verdict row, the guidance and moves cards, the banners and the headline tiles: not cards, never moved.
- `#changeAssumptionsBtn` (the mobile clean-up series).
- Any engine change, any change to a number on the page.
