# Full-screen chart: foldable key and notes, touch readout (design and plan)

Approved by the owner 2026-12-21 (phone feedback on V262 / V127). Both planners.

**Why.** On a phone the full-screen chart is mostly not chart: in Monte Carlo the notes take about 29% of the height and the plot
54%. The Cash flow readout stays after a tap and covers the bar that was touched.

## What it does

1. **Key and Notes buttons, full screen only** (every width, every chart view). Each shows or hides the key (`#chartLegend`) or
   the notes (`.chart-note`). On a phone the notes start hidden; the key starts showing. A choice lasts until reload.
2. **Double-tap in full screen** hides the key, notes, options (toolbar, x-axis row) and rotate hint; the title row stays. A
   second double-tap brings back what was showing. While everything is hidden, a header button brings back only its own part.
3. **Touch readout, full screen and normal view** (projection views, historical, Cash flow): shown while one finger is down, gone
   on release, on a page scroll or with a second finger.
4. **Placement under touch:** at the chart's edge away from the finger, never over the touched bar; it wraps to fit there.
5. The touched Cash flow bar is marked. The expand button is not shown in full screen.
6. The expand, chevron and close glyphs become drawn SVG icons (centered, sharp corners), the Sankey card's two included.

Unchanged: the mouse, the Sankey's tap behavior (its bands are too thin to hold), Monte Carlo has no readout.

## Approaches

- One button that folds everything: simplest, but the notes could not go while the key stays, and the bars need the key.
- **Picked: a button each, and double-tap for everything.**

## Plan

- `src/shared/ui/charts/chart-toolbar.js`: `setChartPart('key' | 'notes', show)`, the `plain` state, the double-tap. State is the
  classes `chart-key-hidden`, `chart-notes-hidden`, `chart-plain` on `#mainChartCard`, every rule scoped to `.chart-expanded`.
  `chart-plain` is its own class, so leaving it restores the rest with no saved copy.
- `src/shared/ui/charts/chart-readout.js` (new): `wireReadout(canvas, { show(point, touch), hide })` (pointer events for both
  readouts; drops the mouse events a browser sends after a touch) and `placeTouchReadout(tip, box)`.
- `chart-hover.js`, `cash-flow-chart.js`: use them. `#cashFlowMark` is a positioned element, so marking a bar redraws nothing.
- Test: `test_chart_fullscreen.js` (root, both planners); `test_cash_flow_chart.js`'s tap checks change to press and release.

## Review focus

- A vertical scroll that starts on the chart must not leave the readout stuck (Chrome sends no `touchcancel`: the scroll event hides it).
- A phone turned sideways is wider than 820 px: its defaults must still be the phone's.
- Closing full screen while everything is hidden, then reopening, must not open to a bare chart.
- A touch near the middle must not be covered by the readout at 390 px.
- The normal view must never lose its key or notes because of a full-screen choice.
