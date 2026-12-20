# The phone's first screen: declutter and an "Explore" button (draft)

**Status:** draft for the owner's decisions (2026-12-20). Not a plan. Comes after the phone clean-up PR
(`docs/superpowers/plans/2026-12-20-mobile-cleanup.md`), which is not changed by it except as noted at the end.

## What the owner asked (2026-12-20, from two screenshots of the live US V258 build on a phone)

- The top area (Get started, Light, Print report, Export CSV, Undo, Reset, dollars) should not take a third of the
  first screen.
- The "Comfortable" block should be the first thing that jumps out.
- The user should not have to scroll so far to the results, the charts.
- Maybe a second button next to "Edit inputs" for goals, simulation, optimization and the rest, a menu like the inputs
  grid.
- The metric tiles (Investable at retirement, Nest egg for today's lifestyle, ...) could be more concise and smaller.

## Measured (US, 390×844, Chromium, after one edit, verdict expanded; Fable review, 2026-12-20)

| Element | Top (y) | Height |
|---|---|---|
| Disclaimer strip | 0 | 27 |
| Top bar | 27 | 212 (three rows; about 160 in two rows on the owner's phone) |
| Status bar | 263 | 45 (63 with "Updated just now") |
| Verdict | 334 | 149 |
| Retire-at chip, its own row | 495 | 61 |
| Guidance card (goal chips 237, heading 41, list 209, more) | 568 | 582 |
| "Change assumptions" (removed by the clean-up PR) | 1162 | 37 |
| Four metric tiles, one column | 1210 | 549 |
| More results | 1772 | 56 |
| `#mainChartCard` | 1840 | 751 (316 px of title, legend and toggles above the canvas) |
| Chart canvas | 2156 | 290 |

The chart card starts 2.2 screens down. In example mode it is at 1315; in Canada with the moves card at 1957.

## Target

At scroll 0 the verdict's word is at y ≤ 110 and `#mainChartCard` starts on the first screen (≤ about 600 px; a test
asserts `top < innerHeight`, which leaves slack for Ubuntu's wider text).

## Proposal, top down (savings estimated from the table)

| Element | Change | Saves |
|---|---|---|
| Top bar | One row of about 50 px: mark, title, Undo, "⋯" (the brainstorm's M1). The menu, or the Explore grid, holds Light/Dark, Print report, Export CSV, Reset and the dollar mode. Keep every button id. | 110-160 |
| Status bar | Hidden while the verdict is in view, as above 820 px (the phone's bar is in flow, so it needs the desktop's zero-height trick first). Stays on section screens. | 53-71 |
| Verdict | The hero: word, room, historical %, and the retire ages folded into it; the Retire-at chip's row goes. | 73 |
| Goals | The chosen goal's answer stays; the seven chips become one sideways-scrolling row, or move to Explore. | about 190 |
| "Fill these in next" | One line: "6 of 18 still estimated · Review →"; the list opens in place or from Explore. | about 250 |
| Metric tiles | 2×2 compact tiles, a short label and the figure ("At retirement $1.7M", "Today's lifestyle $4.2M · 23%", "Your retirement $5.3M · 19%", "Lasts to Age 93+"); the working (FI number × 33.3, "liquid assets only") on a tap or in More results; the two withdrawal-rate boxes move (to Markets or Strategy, or behind the tap). Or a one-row strip. | about 350 |
| Chart card head | The view toggle on one scrolling row; ±years, Shift and Log scale behind "Chart options". | about 190 |

Result: the chart card at about 610 px (about 500 with a tile strip).

## The second bottom button: "Explore"

- The dashboard's fixed bar becomes two equal buttons, `Edit inputs | Explore`.
- Explore opens a fourth phone screen at the grid's depth, through the same `showPhoneScreen` / `back()` path and back
  gesture, with the grid's "‹ Results" header.
- Its tiles come from `cardEntries()` (`card-layout.js`): a third view of `CARD_REGISTRY` beside the tool shelf and PR
  3b's Layout list, so Canada drops its missing cards by itself. A tap is `back('dashboard')` then `revealCard(id)`.
- Fixed tiles beside the cards: Goals, Fill in next, Layout (PR 3b's phone tile belongs here rather than in the inputs
  grid), and perhaps the page actions that would otherwise sit in the top bar's "⋯".
- On the phone the in-page tool shelf (310 px at the page's end) could then go.

## Sequencing

1. Ship the phone clean-up PR as planned.
2. Turn this draft into a spec with the owner's answers, then two PRs:
   - **A, the declutter** (the table above: mostly CSS and markup). Independent of PR 3b.
   - **B, Explore** (the button and its grid). After PR 3b, or 3b leaves its phone tile undecided.

The clean-up PR is ready for this: its `syncPhoneBar()` measures whichever `.phone-bar` is displayed, so a second
dashboard button needs no change to `--phone-bar-h` or the toasts, and its section-screen bar stays as it is.

## Questions for the owner

1. The button's name: Explore, Tools or More?
2. Its grid: a full screen with the back gesture (like the inputs grid) or a bottom sheet?
3. Print, Export CSV, Light/Dark, Reset and the dollar mode: a top-bar "⋯" or tiles in Explore? Where does "Get started"
   live for a returning user?
4. Is the status bar hidden on the phone while the verdict is on screen?
5. Goals: one scrolling row on the dashboard, or into Explore with only the chosen answers staying?
6. "Fill these in next": one line with Review, or off the dashboard entirely?
7. The four metric tiles: 2×2 compact, a one-row strip, or below the chart? Where do the two withdrawal-rate boxes go?
8. Should the chart's secondary controls (±years, Shift, Log scale) be collapsed on the phone?
9. PR 3b's Layout tile on the phone: inputs grid or Explore? Does the page's tool shelf stay on the phone?
10. Should the verdict stay collapsible on the phone? (It is collapsed in the screenshot.)
