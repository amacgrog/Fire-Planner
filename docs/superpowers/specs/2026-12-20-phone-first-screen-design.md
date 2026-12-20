# The phone's first screen: declutter and Explore (design)

**Status:** design, from the owner's ten decisions of 2026-12-20 (recorded below), written after the phone clean-up PR
(#189, US V260 / Canada V125) merged. Two PRs: **A, the declutter**, then **B, Explore**. Each PR gets its own plan
(`docs/superpowers/plans/`), reviewed on Opus before it is built. Open questions for the owner are at the end; each has a
recommendation the plans follow unless the owner says otherwise.

**Scope: the phone only** (the 820 px breakpoint and below, where `phoneScreen` exists). Above 820 px nothing changes,
unless Q1 says otherwise.

## What the owner asked (2026-12-20, from two screenshots of the live US V258 build on a phone)

- The top area (Get started, Light, Print report, Export CSV, Undo, Reset, dollars) should not take a third of the
  first screen.
- The "Comfortable" block (the verdict) should be the first thing that jumps out.
- The results, the charts, should not take so much scrolling to reach.
- A second button beside "Edit inputs" for goals, simulation, optimization and the rest: a menu like the inputs grid.
- The metric tiles (Investable at retirement, Nest egg for today's lifestyle, ...) should be smaller and more concise.

## Measured (US, 390×844, Chromium, after one edit, verdict expanded; V258, 2026-12-20)

| Element | Top (y) | Height |
|---|---|---|
| Disclaimer strip | 0 | 27 |
| Top bar | 27 | 212 (three rows; about 160 in two rows on the owner's phone) |
| Status bar | 263 | 45 (63 with "Updated just now") |
| Verdict | 334 | 149 |
| Retire-at chip, its own row | 495 | 61 |
| Guidance card (goal chips 237, heading 41, list 209, more) | 568 | 582 |
| Four metric tiles, one column | 1210 | 549 |
| More results | 1772 | 56 |
| `#mainChartCard` | 1840 | 751 (316 px of title, legend and toggles above the canvas) |

The chart card starts 2.2 screens down. (The clean-up PR removed "Change assumptions", 37 px; each plan re-measures on
its own base before it starts.)

## Target

At scroll 0 on a 390×844 phone, after one edit (not example mode), with no goal chosen:

- the verdict's word (`#planVerdictWord`) has its top at y ≤ 110;
- `#mainChartCard` starts on the first screen: `top < innerHeight` (the test's form, which leaves slack for Ubuntu's
  wider text; the estimate below is about 600).

Both hold at 320×640 for the verdict word; the chart card there may start below the fold.

## The owner's decisions (2026-12-20)

1. The second button is called **Explore**.
2. Print report, Export CSV, Light/Dark, Reset and the dollar mode go in a **top-bar "⋯" menu**; the top bar is one row
   (mark, title, Undo, ⋯). "Get started" (the wizard) is "Enter your numbers" in the first-run card for a new visitor and
   an item in the ⋯ menu for a returning one.
3. The status bar **hides while the verdict is on screen**, as on desktop; it shows on section screens.
4. The metric tiles become **2×2 compact** tiles; the working and the **two withdrawal-rate boxes go behind a tap on the
   tile**.
5. Goals: the chips **leave the dashboard**. The dashboard keeps the chosen goals' answer lines and a small **"Goals ✎"**
   button that opens a **pop-up** (like the wizard) to pick the goals; Explore has a Goals tile that opens the same pop-up.
6. "Fill these in next" becomes **one line** ("6 of 18 still estimated · Review →"); the list opens in place on tap.
7. The chart's secondary controls **collapse behind "Chart options"** on the phone; the view toggle stays, in one row.
8. Explore is a **full-screen grid** like the inputs grid ("‹ Results" header, the back gesture).
9. PR 3b's **Layout tile moves to Explore** on the phone, and the page's **tool shelf goes** on the phone (Explore
   replaces it). Until Explore ships, Layout stays in the inputs grid.
10. The verdict stays **collapsible, open by default** on the phone.

## PR A: the declutter

Mostly markup and CSS, plus three small behaviours (the ⋯ menu, the goals pop-up, the tile tap). Every existing button
id is kept, so the desktop wiring, the MCP tools and the tests that click them keep working; on the phone a moved
control is reached through its new place.

### A1. The top bar: one row

- On the phone the top bar is one row of about 50 px: the mark, the title (badge kept; the `<small>` tagline already
  hides at 520 px and hides at 820 px too), Undo (the `undoMenu` partial, unchanged) and a new **⋯** button
  (`#topbarMoreBtn`, `aria-haspopup="menu"`, at least 44×44).
- ⋯ opens `#topbarMoreMenu`, a menu anchored under the button, holding in this order:
  1. **Get started** (`#wizardBtn`), shown only for a returning visitor: hidden while the first-run card shows (its
     "Enter your numbers" is the way in);
  2. **Light / Dark** (`#themeToggleBtn`, its label as today);
  3. **Dollar view** (the `#dollarModeDd` choices, `#realBtn` / `#nominalBtn`, as two radio rows inside the menu);
  4. **Print report** (`#printReportBtn`), **Export CSV** (`#exportCsvBtn`);
  5. **Reset** (`#resetBtn`), last, after a separator.
- **How:** the buttons are moved, not copied. The menu is a container in the top bar's markup that, on the phone, is
  the buttons' home; above 820 px the same container is laid out inline as today (`display:contents`-style, or the
  buttons stay where they are and the phone CSS repositions the container). The plan picks the mechanism; the rule is one
  element per id, and no listener is rebound.
- The menu closes on an item's click (except the dollar rows, which close after the choice), on Escape (focus back to
  ⋯), on a click outside, and on a phone-screen change. It is a plain list of buttons with `role="menu"` /
  `menuitem`; Up/Down move between items.
- `#saveStatus` stays hidden on the phone (as at 520 px today).
- `--topbar-h` and the sticky offsets are measured as now (`syncTopbarHeight`, the ResizeObserver), so nothing else
  needs changing for the shorter bar.

### A2. The status bar hides while the verdict is on screen

- At 820 px and below the status bar is in flow today, so hiding it would move the page. It gets the desktop's
  treatment: it takes no flow space (the negative bottom margin of its own height, `--plan-status-h`) and
  `.verdict-in-view` hides it (opacity and visibility, as above 820 px).
- The observer (`syncStatusBarObserver`) already runs at every width; its root margin is the top bar's plus the bar's
  height, which on the phone is the sticky height the bar sits under. The plan checks the margin on the phone, where the
  top bar is not sticky (`position:relative` at 820 px).
- On a section screen the verdict is not displayed, so the bar shows, as today (decision 3). On the grid it shows too.
- A tap on the bar still scrolls to the metrics (as today).

### A3. The verdict: the hero, with the retire ages in it

- The verdict stays first, collapsible and open by default (decision 10; the collapse is `collapsible-banners.js`,
  unchanged).
- On the phone the **Retire-at chip's row goes** (`#dashRetireChip`, 61 px): its age moves into the verdict as a
  short line under the word ("Retire at 55 · 53"; Q2). The chip stays above 820 px.

### A4. Goals leave the dashboard: "Goals ✎" and a pop-up

- On the phone `#guidanceGoals` (the chips, 237 px) is not shown on the dashboard.
- A **"Goals ✎"** button (`#goalsEditBtn`) sits at the start of the goal answers (`#goalAnswers`), or, when no goal is
  chosen, as a one-line row in its place ("Pick your goals ✎"). It opens **the goals pop-up**.
- **The goals pop-up** (`#goalsDialog`): a modal like the wizard's (`#wizardOverlay`: the dimmed overlay, a card, a
  close ×, Escape and a click outside close it, focus is trapped and returns to the opener). It holds the goal chips,
  painted by the same `paintChips()` (the chips move into the dialog on the phone, or the dialog gets its own chip box
  painted by the same function; one writer, `setGoal`, either way), so the locked state (market scenario, move preview)
  and the single-person hiding work unchanged. The answers repaint behind it as a chip is toggled.
- Above 820 px the chips stay on the guidance card as today (Q1).
- Explore's Goals tile (PR B) opens the same pop-up.

### A5. "Fill these in next": one line

- On the phone the guidance card shows only its heading line: "Fill these in next (6 of 18 estimated) · Review →",
  with the list, "Show N more" and "Everything else" hidden.
- A tap on the heading text (not on Review) opens the list in place; a second tap closes it. This is a phone-only
  open state (`data-open` on the card), separate from the banner collapse: the banner's chevron still collapses the
  card to nothing but its headline, and its saved choice is kept.
- Review → is unchanged (it starts the review walk).
- "All your numbers are filled in." stays one line.

### A6. The metric tiles: 2×2 and compact

- On the phone `.metrics-primary` is two columns (it is one at 520 px today).
- Each tile shows its kicker, shortened on the phone, and its figure; the sub line shows only its first short part:

  | Tile | Phone kicker | Figure line |
  |---|---|---|
  | `#retireAssets` | At retirement | $1.7M |
  | `#fiNumber` | Today's lifestyle | $4.2M · 23% (the share already saved, as the sub line has it) |
  | `#fireNumber` | Your retirement | $5.3M · 19% |
  | `#lastsTo` | Lasts to | Age 93+ |

  The full kickers stay in the markup (screen readers and above 820 px); the short ones are `data-short` text shown by
  CSS on the phone, or a second span. The plan takes the figures' compact form from the existing money formatter
  (`compact()`), not a new one.
- **A tap on a tile opens its detail in place** (the tile spans both columns while open): the full kicker, the sub
  line, the basis line (`.metric-basis`: "FI number × 33.3", "liquid assets only") and, on the two nest-egg tiles, the
  withdrawal-rate box (`.swr-row`, the real input, unchanged). One tile is open at a time; a second tap closes it.
  The tile is a `button`-like control (`role="button"`, `aria-expanded`, Enter and Space), and a tap inside the open
  detail (the rate input, the info tip) does not close it.
- Above 820 px the tiles are as today.

### A7. The chart card: "Chart options"

- On the phone the view toggle (`#chartGroupRow`) stays visible, on one row that scrolls sideways if it must.
- Everything else in `#chartToolbar` (the ±years and CAGR row, the cash-flow style, Shift, the gap partner, the path
  count, Log scale) and `#chartXAxisRow` collapse behind **Chart options**, **collapsed by default on the phone**.
- This reuses the existing toggle (`#chartToolbarToggleBtn`, `chartToolbarCollapsed` in `chart-prefs.js`,
  `setChartToolbarCollapsed` in `chart-toolbar.js`), which today shows at 520 px and below and starts expanded. The
  changes:
  - it shows at 820 px and below;
  - on the phone it starts collapsed (a phone default, not saved; leaving expanded mode resets it as today);
  - it becomes a labelled button ("Chart options ▾" / "▴"), not a bare chevron, and sits under the view toggle row;
  - `#chartGroupRow` moves out of what it hides.
- The chart's title and subtitle (`#chartTitle`, `#chartSub`) keep their text; on the phone `#chartSub` is one line,
  cut with an ellipsis, its full text on tap (or in the title's info tip: the plan picks one).
- The expand button (`#chartExpandBtn`) stays.

### A8. Not changed by PR A

The disclaimer strip, the first-run card (the clean-up PR's wrapped version), the banners (market scenario, move
preview), the moves card, "Worth a second look", More results, the cards below the chart, and the bottom bar.

### Estimated result (390×844)

| | Before | After |
|---|---|---|
| Top bar | 212 | about 50 |
| Status bar | 45 | 0 (hidden, no flow space) |
| Retire-at chip | 61 | 0 (in the verdict, about +20) |
| Guidance card | 582 | about 50 (no goal chosen; a chosen goal adds its answer lines) |
| Metric tiles | 549 | about 170 |
| Chart card head | 316 | about 130 |

`#mainChartCard` starts at about 560-620 px.

## PR B: Explore

### B1. The dashboard's bottom bar: two buttons

- The fixed bar on the dashboard becomes two equal buttons, **Edit inputs** (`#editInputsBtn`, as now) and
  **Explore** (`#exploreBtn`), in one `.phone-bar` container. `syncPhoneBar()` already measures whichever `.phone-bar` is
  displayed, so `--phone-bar-h`, the toasts and the page's bottom padding need no change.

### B2. The Explore screen

- A fourth phone screen, `phoneScreen === 'explore'`, at the grid's depth (1), through the same `showPhoneScreen` /
  `back()` path, history entry and back gesture as the inputs grid. Its header copies the grid's: **"‹ Results"**
  (`#exploreBackBtn`) and the title "Explore" (`#exploreTitle`, focused on arrival).
- Its tiles, in a two-column grid styled like the inputs grid (an icon and a name; the line under the name from the
  card's `data-shelf-line`, as the tool shelf shows it):
  1. **Goals**: opens the goals pop-up (A4) over the Explore screen; closing it stays on Explore.
  2. **Fill these in next**: goes to the dashboard and opens the guidance list in place (A5), scrolled to it.
  3. Every card `cardEntries()` (`card-layout.js`) lists that the page shows, but the main chart (it is on the
     dashboard) and More results (Q4): the scenario overlay, the timeline table, the bracket search, the claiming card,
     the plan optimizer, the market scenario, the cash-flow diagram, Methodology. A card the country does not have
     (Canada: claiming, plan optimizer) is skipped by the registry itself; a card that is hidden by the situation (the
     bracket search while Roth conversions are off, `data-card-when`) shows its tile dimmed with that line, as the
     shelf does today.
  4. **Layout**: PR 3b's Layout panel (decision 9). It leaves the inputs grid on the phone (and the clean-up PR's
     Previous/Next order) and opens from here; its back returns to Explore (Q5).
- **A card tile:** `back('dashboard')`, then `revealCard(id)` (which opens and scrolls to it, as the shelf does).
- On the phone the **tool shelf** (`.tool-shelf`) is not shown: its cards are reached from Explore. Open cards stay
  where they are on the page; a closed shelf card is not drawn on the phone at all.

### B3. Not changed by PR B

The inputs grid (but the Layout tile), section screens and their bottom bar, the ⋯ menu (PR A), above 820 px.

## Tests (both PRs)

- **A new root UI script, `test_phone_first_screen.js`** (PR A creates it, PR B extends it), run without the show-all
  preload (it goes in `SHOW_ALL_OFF` in `tests/ui_scripts.js`), for both planners:
  - the target at 390×844 (the verdict word's top ≤ 110, `#mainChartCard` top < `innerHeight`), and the verdict word at
    320×640;
  - no horizontal overflow at 320, 375 and 390 px (`scrollWidth <= clientWidth`), and in the ⋯ menu, the goals pop-up
    and an open metric tile;
  - every moved control still works from its new place: each ⋯ item does what its button did (theme flips, the dollar
    mode changes `fireProjectionRows`' basis, Reset's confirm opens, Get started opens the wizard for a returning
    visitor and is hidden in example mode);
  - a goal toggled in the pop-up changes `state.guidanceGoals` and the answers behind it; the pop-up's focus returns to
    "Goals ✎";
  - the guidance heading opens and closes the list; Review → still starts the walk;
  - a tile tap opens its detail with the rate input, and a typed rate changes the tile's figure (through
    `__test_flushRender()`);
  - Chart options starts collapsed on the phone, the view toggle stays visible, and a toggle flip still changes the chart;
  - at 1280 px: the top bar's buttons, the chips and the four full tiles are as before (no ⋯, no Goals ✎).
  - PR B: Explore's grid lists the expected tiles per country, a tile reveals its card, the back gesture returns to the
    dashboard, Layout opens and returns to Explore, the shelf is gone on the phone and present at 1280 px.
- Existing scripts that click a moved control on the phone (the top bar's buttons, the chips, the shelf's tiles at
  820 px and below) are retargeted to the new place, or run at desktop width; the plan lists them.
- `tests/snapshot_ui.js`: the phone baselines change on purpose (an intended behaviour change, said in the commit).

## Docs

`docs/architecture/inputs-and-ui.md` ("the phone's screens" and the dashboard sections), `test-inventory.md`, README's
phone line, `docs/reference.md`'s C3 row; each PR bumps both badges (PR A: US V261 / Canada V126 unless taken; PR B the
next pair).

## Questions for the owner (with the plans' default)

1. **Phone only?** The ⋯ menu, the goals pop-up, the compact tiles and Chart options apply at 820 px and below; the
   desktop keeps its top bar, its chips and its full tiles. *Default: phone only.*
2. **The retire ages in the verdict** on the phone, and the Retire-at chip's row gone (61 px)? *Default: yes.*
3. **The chart's subtitle** on the phone: one line with an ellipsis (tap for the rest), or dropped? *Default: one
   line.*
4. **Explore's tiles:** Goals, Fill these in next, every result card but the main chart and More results, then Layout.
   Is More results a tile too? *Default: no (it stays under the tiles on the dashboard).*
5. **Layout from Explore:** its back returns to Explore (not the inputs grid)? *Default: yes.*

## History

- 2026-12-20: drafted after the phone clean-up plan (`docs/superpowers/plans/2026-12-20-mobile-cleanup.md`); measured
  by a Fable review; the owner's ten decisions recorded; written up as this design after #189 merged.
