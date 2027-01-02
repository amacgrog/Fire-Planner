# Architecture reference

Detailed, chronological guidance for Claude Code (or any AI assistant) working
in this repo — the deep-dive companion to the root `CLAUDE.md`, which covers
commands and a condensed architecture summary. Consult this file for the full
history behind any gotcha it references. Sections are chronological, so the
file names and layout in older sections describe the code as it was then; the
current layout is in `CLAUDE.md` ("Files", "Modules and the extraction tool").

## What this is

Offline, single-file HTML FIRE (Financial Independence, Retire Early) calculators
for a couple or single person — one for the US, one for Canada. The source lives
in `src/` as ES modules; `npm run build` (esbuild) bundles each planner into one
self-contained `dist/Planner_US.html` / `dist/Planner_Canada.html` with the CSS
and JS inlined. The built file needs no server and no network, and CI publishes
`dist/` to GitHub Pages. See `README.md` for the full feature list from a user's
perspective and `CLAUDE.md` for the layout — this file is about how to work in
the code.

## Files

The full file list is `CLAUDE.md`'s "Files" section. This file adds one point:

- `test_*.js` (repo root) — a suite of Playwright scripts covering UI/feature
  behavior (scenarios, Monte Carlo, life expectancy, FHSA, income sources,
  hover tooltips, expenses, the historical backtest, etc). These are **not**
  run by `npm test` or CI — run them individually with `node test_foo.js`,
  after `npm run build` (they read whatever `dist/` holds).
  They open the built `dist/*.html` file with a headless Chromium
  (`playwright.chromium.launch()` + `file://` URL) and assert against live
  DOM/state, not against a mocked harness. When you add a feature, add or
  extend one of these rather than only relying on `tests/golden.js`, and
  actually run it — don't just eyeball the diff.

## Architecture, per planner file

> **Update (modular build, stages 0-4, 2026-10):** each planner is no longer one
> IIFE. The units below now live in modules under `src/<country>/core|ui/` and
> `src/shared/core|ui/`, and `main.js` only calls the start-up functions. Find a
> unit with `grep -rn "function X" src` or in
> `docs/superpowers/inventory/module-map.md`. The descriptions of what each unit
> does still hold unless a later section says otherwise; `CLAUDE.md`'s
> "Architecture, per planner file" is current.

Each planner was one big IIFE. The core shape:

- `defaults` — the full default state object (every input field's default
  value, including nested arrays like `loans`, `spendingTiers`,
  `incomeSources`, `oneTimeIncome`).
- `normalizeState(raw)` — merges a raw/partial state (autosave, imported
  scenario file, hand-edited) over `defaults`. This is what keeps old
  exported scenarios loading correctly after the tool changes shape: missing
  fields fall back to defaults, unknown fields are dropped. Any new enum-like
  field needs a guard here (see the `filingStatus`/`tenure`/`province`
  pattern) or a bad value can silently corrupt the simulation.
- `ids` — an array of plain-numeric input element IDs that get auto-wired:
  each gets an `input` listener that writes `state[id] = Number(...)`, and
  the MCP tool schema (`update_fire_assumptions`) spreads this array in as
  `{ type: 'number' }` properties "for free". Booleans, enums, and anything
  with side effects (like `singlePerson`) are wired by hand instead — see
  their own listeners further down.
- `simulate(retireAgeA, retireAgeB)` — the main year-by-year drawdown/
  compounding engine. Returns `{ rows, depletedAge, ... }` where `rows` is
  one object per projection year. This is what almost every chart/table/
  metric in the app is built from — it gets called multiple times per
  render (once for the current settings, again for each ±1yr/±3yr line,
  again per Monte Carlo path, again per sensitivity-analysis sweep, etc.),
  so it needs to stay reasonably cheap.
- `simulateHistorical(rowFn, retireAgeA, retireAgeB)` — a **near-duplicate**
  of `simulate()`, used by the historical-backtest and Monte Carlo views.
  Instead of one fixed nominal return, it takes a `rowFn(year)` that returns
  actual-historical `[calendarYear, stockReturn, inflation, bondReturn]` for
  that year, replayed from an embedded 1928–2025 dataset (or a randomly
  block-bootstrapped path, for Monte Carlo).
- `syncControls()` and `syncContributionControls()` — **two separate**
  functions that both push `state` back into the DOM (checkbox states,
  hidden/shown field groups, button `.active` classes, `<output>` text).
  Which one handles a given control is not obvious from the name — check
  where sibling/related controls already live before adding a new one. A
  common bug pattern in this codebase: writing a new field's DOM-sync line
  into the *wrong* one of these two functions, so the field's underlying
  `state` value updates correctly but its visibility/checked-state never
  refreshes. If a checkbox's own `.checked` reads correctly but a dependent
  field group's `.hidden` doesn't update, this is the first thing to check.
- `render()` — the main "redraw everything" function, called after every
  input change. Cheap-to-expensive: collapsible cards (tornado chart, Roth/
  RRSP bracket optimizer, cash-flow Sankey diagram) are only computed when
  `card.open` is true, gated inline in `render()`, with a matching `toggle`
  event listener that calls `render()` when the user expands the card. When
  adding a new expensive collapsible result, follow this pattern rather than
  computing it unconditionally on every keystroke.
- `mortgageSchedule()` (home mortgage) / `loanSchedules()` (each "Other
  loans" entry) — both compute a fixed level monthly payment via
  `mortgagePayment(principal, annualRate, years)` and then walk that
  payment forward against the current balance. The payment MUST be solved
  from the **original** principal and **original** term, never from the
  current remaining balance and however-many-years-the-user-thinks-are-
  left — a real loan's payment is fixed at origination and doesn't get
  smaller just because extra principal has been paid down since. Solving
  from (currentBalance, rate, yearsRemaining) instead silently
  under-charges the payment (since the same balance is being spread over
  the same number of years, ignoring that it started smaller than a fresh
  loan would have), which was an actual bug here until it was fixed: paying
  down half a mortgage early used to show *zero* change in projected
  payoff date, because the recalculated payment shrank to exactly offset
  the smaller balance. Both functions now take `originalPrincipal =
  (state.mortgagePrincipal / loan.principal) > 0 ? that : balance` — the
  fallback to `balance` matters for backward compatibility: it's what an
  older saved scenario (from before `mortgagePrincipal` existed, or one
  that simply left "Original principal" at 0) gets, which reproduces the
  old, only-wrong-if-you've-paid-extra behavior rather than silently
  producing a `$0` payment or a NaN. `term`/`mortgageYears` mean "the
  loan's original term" now, not "years remaining" — the actual remaining
  payoff time falls out naturally from walking the fixed payment against
  the current balance, so the user never has to know or calculate it
  themselves. The one place this pattern does NOT apply:
  `buildDeferredMortgage()` (used by `futureHomePurchase()` for the "Rent,
  then buy" transition) originates a brand-new loan at the full purchase
  price with a term from `state.buyTerm` (a manually-entered "Loan term
  (years)" field — originally a `buyTerm15` boolean toggling between a
  hardcoded 15 or 30 years, changed to a plain number so the person can
  enter whatever their actual term will be, e.g. 25 for the more
  Canada-typical amortization) from day one — there's no "remaining
  balance vs. original" ambiguity for a loan that hasn't started yet, so
  this one was already correct on the payment math and only needed the
  term itself to stop being hardcoded. Every
  downstream consumer (shelter cost, mortgage/loan payoff age, home equity,
  the Sankey diagram, the projection table's "Loan balances" column) reads
  `schedule.payments[year]`/`schedule.balances[year]` or
  `loans[i].payments[year]`/`loans[i].balances[year]` — never
  `state.mortgage`/`state.mortgageYears`/`loan.term` directly — so fixing
  these two functions was sufficient to correct every downstream number
  with no other call sites to update.
- `SENSITIVITY_LEVERS` / `computeSensitivity()` / `renderTornadoChart()` —
  the tornado chart. Levers live in one array (`id`, `label`, `run(endValue)`
  — mutate `state`, call `simulate()`, restore); which ones actually get
  swept is read fresh on every render from the checked `data-lever`
  checkboxes in `#sensLeverToggles`, not from `state` — this is a display
  choice for the chart, not a plan input, so it's not part of `defaults`/
  `normalizeState()`/scenario export, and there's a separate `change`
  listener on the toggle container (not the card's `toggle` event) that
  re-renders just this chart. Because the row count is no longer a fixed 5,
  `renderTornadoChart()` also resizes its own `.chart-wrap` (not just the
  canvas) to fit — that div has a fixed CSS height everywhere else in this
  file, so skipping this makes the canvas overflow its box and overlap
  whatever follows in the DOM once more than ~7 levers are checked at once.
  `computeSensitivity()`'s metric has a fallback for a plan that's already
  projected to deplete: reading `sim.rows.at(-1).total` (the final modeled
  year) floors at $0 for every lever once the current/baseline plan
  depletes before the end of the horizon, which would make every bar in
  the chart show an identical, uninformative $0-to-$0 range even though the
  levers clearly differ (one might deplete at 60, another at 89 — both
  read as "$0 either way" under the naive metric). The fix: decide once,
  from the baseline scenario only, whether to measure `finalValue` or
  `peakValue` (`Math.max` of every row's value) — `usePeak = finalValue(selected)
  <= 1` — and use that same metric for every lever's decrease/increase, so
  the whole chart is measuring one consistent thing. A healthy plan's peak
  is usually its final row anyway (assets still growing or flat at the
  end), so this only changes behavior in the depleted case. The switch is
  never silent: `#tornadoNote`'s text, the "Current (peak): $X" label on
  the chart itself, and the canvas's `aria-label` all flip in step with
  `usePeak`, computed and returned once from `computeSensitivity()` and
  read by `renderTornadoChart()` — don't let a future edit read `baseline`
  without also reading `usePeak`, or the label/note can go out of sync
  with what the bars are actually measuring.
- **Sidebar group order** — the `<details class="group">` blocks in the
  input panel are ordered most-basic-and-universal to most-niche-and-
  advanced, roughly: Scenarios (utility) → tax/province context → Timeline
  → Income → Retirement contributions → Pre-retirement healthcare →
  Household spending → Assets (renamed from "Portfolio composition") →
  Market assumptions → Housing → Retirement income & healthcare (SS/CPP,
  pensions, post-retirement healthcare, LTC) → Other loans → Bridge income
  → Additional income → Survivor planning → Withdrawal & tax strategy
  (smooth withdrawals, Guyton-Klinger, Roth conversion / RRSP meltdown
  ladder, Canada's pension income splitting). This is purely visual
  grouping — nothing in the JS depends on group order, and a field's id is
  the only thing that matters to `ids`/`normalizeState()`/scenario
  save-load, so groups can be freely reordered or renamed later without
  touching simulation logic. The old single `#partnerBFields` wrapper
  `<div>` (which used to bundle every Partner B field together under one
  `data-partner-b` attribute) was split apart when the fields it held moved
  into three different groups (Timeline/Income/Retirement contributions);
  each field now carries `data-partner-b` individually, matching the
  convention already used everywhere else in the sidebar (SS/pension/LTC/
  bridge-income B-fields). The `.single-person [data-partner-b]
  {display:none!important}` CSS rule and the `querySelectorAll('[data-
  partner-b]')` JS loop in `syncControls()` both already operate on the
  attribute wherever it appears, so splitting the wrapper needed no new
  code — only deleting the now-redundant `getElementById('partnerBFields')`
  line that pre-dated the CSS-attribute approach.
- `computeSankeyFlow()` / the old single-column layout (replaced in the 2026-11 redesign, see the end of this file; this bullet is superseded by that entry) / `renderSankey()` — the
  cash-flow Sankey diagram. This planner doesn't track which specific dollar
  funded which specific expense, so the diagram deliberately routes every
  source through a single neutral **hub** node (a thin bar between the two
  columns) rather than drawing direct source→expense ribbons — an earlier
  version drew one ribbon per (source, expense) pair based on where their
  stacked y-ranges happened to overlap, which produced meaningless tiny
  slivers (e.g. "Social Security → Healthcare: $80") and, at low opacity,
  visually blended into a single wash. The hub design draws exactly
  `sources.length + uses.length` ribbons (never N×M), each occupying its own
  non-overlapping vertical band, so nothing blends and nothing implies a
  pairing the data doesn't have. The hub's left-face and right-face y-
  partitions are each their own independent ordering (sorted by descending
  value) of the same categories — that's a pure layout choice (the hub
  retains no per-source identity past its edge) and is what gives the
  ribbons real diagonal curvature instead of flat rectangles. Node/category
  colors come from the `dataviz` skill's validated 8-hue categorical palette
  (`SANKEY_HUES`), reused across the two columns since they're spatially
  separated by the hub — only within-column neighbors need to stay visually
  distinct. Each node and ribbon is its own hover/focus target (a `#sankeyTooltip`
  div styled like the existing `#chartTooltip`), per the "mark is the hit
  target" rule for bar/cell-type marks (not a shared crosshair, which is
  reserved for the continuous ±1yr/±3yr/CAGR line charts).
  `simulate()` (not `simulateHistorical()` — the Sankey only ever reads
  `simulate()`'s rows) tracks `traditionalWithdrawn`/`taxableWithdrawn`
  alongside `rmd`: the total actually drawn from the traditional/taxable
  buckets that year, **folding in whatever came from the matching bond
  sub-account** (`bondTraditional`/`bondTaxable`) rather than leaving it
  buried in the "From portfolio" catch-all. This matters because RMDs (and
  any additional shortfall withdrawal) draw from `traditional` first and
  spill into `bondTraditional` only once that's exhausted (see the
  `rmdFromTraditional`/`fromBondTrad` lines) — so in a year where the equity
  sub-account has already hit zero but the bond reserve hasn't, the
  Sankey's "Traditional withdrawal" source would otherwise look artificially
  small (or the RMD would look inexplicably tiny) relative to what's really
  leaving the traditional-tax-status pool. When porting a change to this
  area, increment both accumulators at every `drawTaxable()`/binary-search
  withdrawal call site, not just the top-level `rmd` calc.
- MCP tool hooks (`read_fire_projection`, `update_fire_assumptions`) near
  the bottom of the script, registered if `window.mcp` exists — lets an
  agent read/drive the live projection. Keep the `execute` handler's
  allow-list (`if (k === 'foo' && ...) state.foo = v`) in sync with any new
  `ids`/boolean/enum state field.
- **Mobile swappable screens** — `#workspace`'s `data-mobile-view` attribute
  (`"inputs"` or `"dashboard"`, set by the `setupMobileTabs()` IIFE near the
  bottom of the script) plus two CSS rules scoped inside the existing
  `@media(max-width:820px)` block (`.workspace[data-mobile-view="dashboard"]
  .panel{display:none}` / `...="inputs"] .content{display:none}`) is what
  turns the one-long-scroll mobile layout into an Inputs/Dashboard tab
  switcher. The `.mobile-tabs` bar itself is `display:none` outside that
  media query, so desktop's two-column `.workspace` ignores the attribute
  entirely — no JS branching on viewport width is needed, only CSS. This is
  intentionally a pure display toggle, not a route or app state: it isn't
  part of `state`/scenario export, same reasoning as the tornado chart's
  lever checkboxes. The one thing that isn't free: canvas-based charts
  (`chart`, `tornadoChart`, `overlayChart`, the Sankey) measure their own
  container via `getBoundingClientRect()`, which returns a zero/stale width
  while `.content` is `display:none`, so `setMobileView()` calls `render()`
  whenever the target view is `"dashboard"` — switching to that tab always
  gets a fresh, correctly-sized render rather than whatever (non-)size was
  measured while hidden. When adding a new canvas-based result card, no
  extra wiring is needed as long as it's redrawn from `render()` (or a
  `card.open`-gated call inside it) — it'll get sized correctly the moment
  the Dashboard tab becomes visible, same as the existing charts. The
  mobile default is `"dashboard"`, not `"inputs"` — the plan is always
  fully computed (even on the generic example data, before a real edit),
  so a mobile visitor sees the actual results first rather than a form.
  `setMobileView('dashboard')` is also called when the wizard's `Done`
  button is clicked, for the same reason — "what's visible after the
  wizard is done" should be the plan, not the form they just filled in.
  Calling `setMobileView()` is always safe on desktop too (the attribute
  has no CSS effect there), so call sites don't need to branch on viewport
  width.
- **Plan status bar** (`#planStatusBar`, `renderPlanStatusBar()`) — a
  compact, sticky one-line summary ("Retire 60/55 · $1.1M at retirement ·
  lasts to 100+ · 94% historical success") that stays pinned to the top of
  the viewport as the page scrolls, so the model's current answer is never
  more than a glance away even 400+ lines down a long results page. Lives
  as a direct child of `<main>`, *before* `#firstRunBanner`/`#decisionCard`
  — same "outside `#workspace`, visible on both mobile tabs" reasoning as
  those two (see below), plus it needs `position:sticky` itself, which
  neither of those two uses.
  - Most of the line is free: retirement age(s), investable-at-retirement,
    and depletion age all come from the same `simulate()` call every
    `render()` already makes. The one expensive piece is the historical
    success rate (`runHistoricalCycles()`, the same ~70-90-cycle backtest
    the collapsed "Historical (S&P 500)" chart view uses) — computing that
    on every keystroke would add real typing lag, so it's **debounced**
    (`schedulePlanStatusHistRate()`, 500ms idle) rather than computed
    inline. `render()` calls `renderPlanStatusBar()` unconditionally (cheap
    parts update immediately); that function re-arms the debounce timer
    each time *unless* it was itself invoked by the debounce's own callback
    (`{ reschedule: false }`) — omitting that guard would have the callback
    immediately reschedule itself and recompute the backtest forever, once
    every 500ms, with nothing left to actually debounce against. Until the
    first debounced pass resolves (page load, or right after any edit), the
    success-rate clause is simply omitted rather than showing a stale or
    placeholder number.
  - The "Updated just now" pulse (`#planStatusUpdated.show`, 3s fade) fires
    whenever the bar's *text* actually changes — comparing against
    `planStatusLastText`, not against a "did render() run" flag, since
    render() runs on every keystroke regardless of whether anything the bar
    shows actually moved (e.g. toggling a checkbox unrelated to retirement
    math). Because the debounced historical-rate update lands ~500ms after
    an edit and appends a new clause to the text, it triggers its *own*
    "Updated just now" pulse, extending visibility a bit past the initial
    edit's 3s window — this is intentional, not a bug: the number
    genuinely did just change again.
  - Clicking the bar switches to the Dashboard tab if currently on Inputs
    (mobile), then smooth-scrolls to `.metrics` and briefly adds
    `.flash-highlight` (a blue outline pulse, `.metrics.flash-highlight`)
    so the click has a visible destination rather than just silently
    landing somewhere.
  - **Sticky-stacking gotcha, and the bug it uncovered**: the bar sits
    above the sidebar's sticky `.panel-title` and (on mobile) the sticky
    `.mobile-tabs` switcher, so all of them need coordinated `top` offsets
    or they visually overlap once more than one is simultaneously "stuck."
    `syncPlanStatusOffsets()` measures the bar's real height into
    `--plan-status-h` (used by `.mobile-tabs`' own sticky `top`) and the
    combined bar+tabs stack height into `--mobile-sticky-h` (used by
    `.panel-title`'s mobile `top` and the scroll-margin on cards a
    decision-question button scrolls to) — measured rather than
    hand-guessed, so a future copy or font change that alters either bar's
    rendered height doesn't quietly reopen the overlap. Building this
    exposed a real, pre-existing bug: `html,body{overflow-x:hidden}` (added
    to stop mobile horizontal overflow) forces the browser to compute
    `overflow-y` as `auto` too — a documented CSS quirk (an element can't
    have one axis "not visible" and the other "visible"; the visible one
    gets silently promoted to `auto`) — which makes `<body>` register as a
    scroll container without actually being a bounded/clipped one (it has
    no explicit height, so it never visibly scrolls on its own), and that
    combination broke `position:sticky` for **every** sticky element on the
    page (topbar, `.panel`, `.panel-title`, `.mobile-tabs` — not just the
    new bar) under real scrolling, even though it wasn't visually obvious
    without actually testing a scroll. Confirmed with Playwright: real
    mouse-wheel scrolling (not `window.scrollTo`, which can mask this) showed
    every sticky element scrolling away instead of pinning. Fixed by
    switching to `overflow-x:clip` instead of `overflow-x:hidden` on
    `html,body` — `clip` suppresses horizontal overflow the same way but,
    unlike `hidden`/`scroll`/`auto`, never establishes a scroll container in
    the first place, so it doesn't trigger the pairing quirk. If a future
    change reintroduces `overflow-x:hidden` (or any `hidden`/`scroll`/`auto`
    overflow) anywhere between a sticky element and the viewport, re-test
    sticky behavior with an actual scroll gesture, not just a
    `scrollWidth > clientWidth` overflow check — the overflow check would
    have passed the whole time this bug existed.
  - **A related gap, found later from real usage**: the base/desktop
    `scroll-margin-top` on `.metrics`/`#sensitivityCard,#mainChartCard` only
    accounted for `--topbar-h`, not the Plan Status Bar's own height
    (`--plan-status-h`) — the mobile media query's equivalents already
    correctly used `--mobile-sticky-h` (which folds the bar's height in),
    but the desktop/base rules predated the bar and were never updated once
    it started sitting `position:sticky` right below the topbar on desktop
    too. Result: clicking the bar to jump to `.metrics` via
    `scrollIntoView({block:'start'})` landed with the top of `.metrics`
    partially hidden behind the bar, needing a small manual scroll up to
    see the top row. Fixed by adding `+ var(--plan-status-h,0px)` to both
    desktop `calc()` expressions, reusing the variable `syncPlanStatusOffsets()`
    already computes unconditionally (not just on mobile) rather than adding
    a new one.
  - **Mobile text truncation, found from a phone screenshot**:
    `.plan-status-text` is `white-space:nowrap;overflow:hidden;text-overflow:
    ellipsis` — a deliberate safety net for the rare case the line is too
    long even on desktop — but at 390px-ish phone widths, the full line
    ("Retire 41/42 · $1.3M at retirement · lasts to 81+ · N% historical
    success") routinely doesn't fit on one row and was getting cut off after
    only the retirement-age clause, hiding the rest of the summary (the
    literal point of the bar) behind a "…". Fixed with a mobile-only
    override inside the existing `@media(max-width:820px)` block:
    `.plan-status-text{white-space:normal;overflow:visible;text-overflow:
    clip}` lets it wrap onto 2+ lines instead of truncating. No extra height
    plumbing was needed: `syncPlanStatusOffsets()` already reads the bar's
    real `offsetHeight` into `--plan-status-h`/`--mobile-sticky-h` on every
    `render()`, so a taller, wrapped bar is picked up automatically by
    every sticky-offset and scroll-margin calc() that already depends on
    those variables (the mobile-tabs bar's position, `.panel-title`'s
    sticky `top`, `.panel`'s own `syncPanelMaxHeight()`). Desktop keeps the
    single-line ellipsis behavior, since the bar has much more horizontal
    room there and truncation there would be a genuine edge case rather
    than the routine case mobile was hitting.
  - **First attempt at the wrap left a gap**: simply switching to
    `align-items:flex-start` (still `flex-direction:row`, the default) kept
    `.plan-status-text` and `.plan-status-right` as side-by-side flex items,
    so the text's own box only ever got `barWidth - rightColumnWidth` to
    wrap within — on *every* line, not just the first, even though the
    chevron/pulse only visually occupies the first line's height. That left
    a chevron-width strip of dead space down the right side of every
    wrapped line and pushed the text to wrap a line earlier than it needed
    to (a screenshot showed "success" alone on a 3rd line with obvious room
    beside it). Flexbox doesn't reflow text around a sibling item the way
    a float or CSS shape would; a flex item's box width doesn't shrink
    line-by-line just because the sibling next to it stopped needing space.
    Fixed by adding `flex-wrap:wrap` to `.plan-status-bar` and
    `flex:1 1 100%` to `.plan-status-text` — a `flex-basis:100%` item
    forces a wrap onto a new flex line in a wrapping flex container, so the
    text now gets the *entire* bar width to itself and `.plan-status-right`
    drops to its own line below (right-aligned there via
    `margin-left:auto`, since it's now alone on that line rather than
    sharing one with the text).
- **First-run banner** (`#firstRunBanner`, styled like `.shortfall-banner`
  but with `--blue` instead of `--amber`) and the **"Explore a question"
  menu** (`#decisionCard`) both live as direct children of `<main>`, *before*
  `#workspace`, not inside `.content` — they used to be the first two
  children of `.content` but that meant they vanished on mobile whenever the
  Inputs tab was active (`.content` is `display:none` in that state). Living
  above `#workspace` means they render once and are visible regardless of
  which mobile tab is active, and also regardless of `.panel`/`.content`
  being swapped in/out — no duplication, no per-tab-state tracking needed.
  On desktop this also makes them full-width above the two-column layout
  rather than confined to the right column, which reads better anyway. Both
  need their own `margin-bottom` now that they're outside `.workspace`'s
  grid `gap` (`.first-run-banner` already had one; `#decisionCard` needed
  one added). The page has no persistence across reloads (see the README's
  privacy note), so it always boots into the same fully-computed projection
  built from generic example numbers, which reads as someone else's
  finished plan rather than an invitation. The
  banner names that and links to the two real "make it yours" paths (the
  `#wizardBtn` — relabeled `✨ Get started` and given the `.cta-btn` accent
  style so it's the most visually prominent action in the topbar, not just
  another gray pill — or importing a scenario file). It self-dismisses via
  `dismissFirstRunBanner()`, wired to three signals: a real `input`/`change`
  event bubbling from anywhere in `.panel` (a `{ once: true, capture: true }`
  listener — programmatic init code sets `.value` directly without
  dispatching events, so this only fires on actual user interaction, not
  boot-time `syncControls()`), the wizard being opened (intent is clear the
  moment they click, whether they finish it or not), or a scenario file
  actually being imported. There's no flag to persist "seen it" across a
  real reload — consistent with the rest of the app, since nothing else
  persists either — so it will show again next load, which is fine since a
  fresh load always looks identical anyway.
- **"Explore a question" menu** (`DECISION_QUESTIONS`, `#decisionQuestions`,
  `#decisionAnswer`, `renderDecisionQuestionAnswer()`) — a v1 slice of the
  broader "reframe as a decision workflow, not a calculator" direction.
  Deliberately built as a thin UI layer over comparisons the app already
  knows how to run, not new modeling:
  - `retireTiming`, `buyVsRent`, and `rothLadder` are **`kind: 'compare'`**
    questions. `retireTiming` calls `simulate(altRetireAgeA, altRetireAgeB)`
    directly (the same override-params path the existing ±3yr chart and the
    `retireAge` sensitivity lever use, so there's no state mutation at all);
    `buyVsRent`/`rothLadder` follow `SENSITIVITY_LEVERS`' mutate/simulate/
    restore idiom instead (see the v2 note below). All three return
    `{ rows, sentence }`: `rows` renders through `renderDecisionCompareTable()`
    (styled like the existing scenario-compare table), `sentence` through
    `decisionDeltaPhrase()`, which special-cases the "both variants already
    fully depleted" case — once end assets are $0 either way, a dollar
    delta is meaningless noise, so it leads with the depletion-age
    difference instead.
  - A `survivor` question ("what if my spouse dies first?") existed
    briefly in v1 — same mutate/simulate/restore shape against
    `state.survivorEnabled` — and was removed at the user's request as too
    grim a framing for the question menu, even though the underlying
    survivor-planning feature itself (the sidebar's "Survivor planning"
    section, `state.survivorEnabled`/`survivorPartner`/`survivorDeathAge`/
    `survivorSpendingPct`) is untouched and still fully modeled — this only
    pulled it out of the quick-question menu. Don't re-add a decision
    question that leads with mortality without checking first.
  - `sensitivity` and `returns` are **`kind: 'open'`** questions — no new
    rendering, they just open/scroll to a card that already exists
    (`#sensitivityCard`, or `setChartView('hist')` on `#mainChartCard`).
    `returns` also has an optional `note()` for a one-line success-rate
    callout; `open` questions without a `note()` leave `#decisionAnswer`
    hidden rather than showing an empty card. Both call
    `switchToDashboardTab()` first — since the question row now lives above
    `#workspace` (visible on both mobile tabs, see above), a click can
    originate from the Inputs tab, and the target card lives in `.content`,
    which is `display:none` in that state. `switchToDashboardTab()` just
    calls `setMobileView('dashboard')` if `#workspace`'s current view is
    `'inputs'` — harmless to call on desktop too, where the attribute has no
    CSS effect. `setMobileView` itself is declared with `let` right next to
    `DECISION_QUESTIONS` (not left private inside the mobile-tabs setup
    block further down) specifically so these two closures can reach it;
    the mobile-tabs block assigns the real implementation to that same
    variable rather than declaring its own. Both cards also carry
    `scroll-margin-top` (topbar height + a buffer on desktop, a fixed value
    accounting for the sticky `.mobile-tabs` bar on mobile) so
    `scrollIntoView({block:'start'})` doesn't land with the card's own
    heading tucked under a sticky element above it.
  - **v2 (built):** `buyVsRent` and `rothLadder` follow the same
    mutate/simulate/restore idiom `SENSITIVITY_LEVERS` uses — directly against
    `state.tenure`/`state.rothConvEnabled` (Canada: `state.meltdownEnabled`),
    never through `setTenure()` (which permanently mutates state, calls
    `render()`, and persists via `saveInputs()` — fine for a real sidebar
    toggle, wrong for a non-destructive what-if). Turns out neither needs a
    mobile-tab flip: both are `kind: 'compare'`, so their answer renders
    into `#decisionAnswer`, which — like the rest of `#decisionCard` — sits
    above `#workspace` and is visible on both mobile tabs regardless
    (`switchToDashboardTab()` is only needed by the `kind: 'open'`
    questions, which scroll to a card that actually lives inside
    `.content`). `buyVsRent` always compares the two pure endpoints (`'own'`
    vs `'rent'`), labeling whichever matches `state.tenure` as "(current)";
    for `'rentThenBuy'` neither row matches, so the sentence adds a note
    that the real plan transitions rather than picking a pure endpoint.
    `rothLadder`/`meltdownEnabled` compares the ladder on vs. off using
    whatever window/bracket is already configured, same as `survivor`
    ignores the current `survivorEnabled` value.
  - Field-name differences to keep in mind if extending either: US
    `rothConvEnabled`/`rothConvStartAge`/`rothConvEndAge`/`rothConvBracket`
    vs. Canada `meltdownEnabled`/`meltdownStartAge`/`meltdownEndAge`/
    `meltdownBracket` — same shape, different keys and labels ("Roth
    conversion ladder" vs. "RRSP meltdown ladder"), same pattern as
    `SENSITIVITY_LEVERS`' `ss` lever already diverging between the two files.
  - **v3 (built):** `mortgagePayoff`, `ssTiming`, and `longevity` — three
    more `kind: 'compare'` questions (**`ssTiming` was later removed — see
    "`ssTiming` removed" below**), all following the same mutate/
    simulate/restore idiom (none of the three can use `retireTiming`'s
    override-params path, since `simulate()` only accepts retirement-age
    overrides).
    - `mortgagePayoff` toggles `state.extraPrincipal` between 0 and either
      its current value or a $500/mo stand-in (if the user has never set
      one — otherwise both rows would be identical). No extra modeling
      needed: the app already routes extra principal through
      `mortgageSchedule()`'s cash flow into reduced brokerage contributions,
      so mutating the one field is sufficient. The question button itself
      carries no `data-*` marker but is hidden by a plain
      `document.querySelector('[data-question="mortgagePayoff"]').hidden =
      state.tenure !== 'own'` line in `syncControls()` (right after the
      other tenure-conditional `.hidden` lines) — there's no current
      mortgage to accelerate under `'rent'`/`'rentThenBuy'`, so rather than
      showing a comparison that isn't really answerable, the button doesn't
      appear until `tenure === 'own'`.
    - `ssTiming` (REMOVED, see below) compared claim-age extremes (62 vs. 70 in the US) rather
      than a small offset, since Social Security/CPP/OAS claiming has hard
      legal bounds and the real question is "early vs. late," not a nudge.
      **US** is a single lever (`ssStartAgeA`/`B`, 62–70) so this is a
      straightforward 3-row table (early/current/late). **Canada** has two
      independent levers with different economics — CPP (60–70) has a
      *smaller* per-year deferral credit than OAS (65–70) — so a real,
      commonly-recommended strategy is to take CPP around 65 while
      deferring OAS to 70; bundling both levers into one "early/late" toggle
      (as a first draft of this question did) would hide that strategy
      entirely, since it only ever lets both move together. The Canada
      version is a 4-row table instead: both-early (CPP 60/OAS 65),
      current, CPP-65/OAS-70 (defer OAS only), and both-late (CPP 70/OAS
      70). If this ever needs a genuine full sweep, the real design space
      is a 2-D grid (CPP age × OAS age) — the 4 rows here are named,
      commonly-discussed strategies, not an exhaustive search.
    - `longevity` compares the current life expectancy setting against
      +10 years (capped at the slider's max of 110), applied to both
      partners in lockstep for couples — a relative offset rather than a
      fixed absolute age like 95 or 100, since both defaults are already
      100 and a fixed target could easily be *shorter* than what's already
      configured. Same offset idiom as `retireTiming`'s ±3 years.

- **`renderPlanHeadline(selected)` / `renderShortfallBanner(selected)`** —
  the dashboard's top-of-page callout is exactly one of these two, never
  both: both key off the same `selected.depletedAge` truthy/falsy value, so
  there's no separate coordination flag. `renderShortfallBanner()` (pre-
  existing) shows an amber warning when the plan depletes before the end of
  the horizon. `renderPlanHeadline()` is its positive counterpart — when
  the plan *doesn't* deplete, it says so plainly with real numbers (the end
  age and end assets) via a green-accented `.plan-headline` callout
  (`#planHeadlineBanner`, using the new `--green` CSS variable, themed the
  same way `--amber`/`--red` already are), rather than leaving the top of
  the dashboard silent for a healthy plan. Both are called back-to-back
  from `render()` (`renderPlanHeadline(selected)` immediately before
  `renderShortfallBanner(selected)`).

## Dashboard as home: the "Explore a question" bubble + collapsed methodology

The plan verdict (`#planHeadlineBanner`/`#shortfallBanner` + the Plan Status
Bar) is meant to be the first thing a person sees. Two things used to get in
the way of that even after the verdict itself was made prominent:

- **"Explore a question" (`#decisionCard`) used to render as a big,
  always-expanded 8-button menu.** In an earlier iteration it was moved to
  render *after* all Dashboard content (metrics, chart, sensitivity/Roth/
  Sankey cards, the full projection table, and several always-expanded
  explanation callouts) so it wouldn't compete with the verdict for
  attention — but that meant it landed at the literal bottom of a very long
  page, which was worse: effectively unreachable without a long scroll.
- **The methodology/tax/healthcare/backtest explanation callouts were
  always expanded**, adding a large wall of static text between the
  projection table and the footer on every load, pushing everything below
  them (previously including decisionCard) far down the page.

**Current design** (superseding the earlier order/sibling-selector
approach — that whole mechanism was removed):

- `#decisionCard` is now a `<details class="result-card">` — a small,
  collapsed-by-default "💡 Explore a question" pill/bubble — living
  **inside** `.content`, right after `#changeAssumptionsBtn` and *before*
  `.metrics`. It expands in place (native `<details>`/`<summary>`
  behavior — no JS needed) to reveal the same 8 question buttons and
  `#decisionAnswer`. Collapsed-state styling (`#decisionCard:not([open])`)
  strips the card's normal padding/border/shadow and re-applies them to
  just the `<summary>`, so a closed decisionCard reads as a compact pill,
  not a full-size empty card; a small `.caret` span flips 180° via
  `#decisionCard[open] .caret` for an open/closed indicator.
- Because it's a real child of `.content` now (not a sibling of
  `#workspace`), it automatically inherits `.content`'s existing behavior
  for free: **full width on mobile** (`.workspace{grid-template-columns:1fr}`
  under `@media(max-width:820px)` makes `.content` span the whole viewport
  there anyway — the old "confined to the results column" problem was
  desktop-only) and **Dashboard-tab-only** (`.workspace[data-mobile-view=
  "inputs"] .content{display:none}` already hides all of `.content`,
  decisionCard included — no dedicated sibling-selector rule needed
  anymore). On desktop it's column-width, not full-width above `#workspace`
  like before — an intentional trade against the earlier "desktop must stay
  full-width" constraint, accepted because a collapsed bubble reads fine at
  column width and the whole point now is that it's *not* a big visual
  block competing with the verdict.
- `<main>` no longer needs `display:flex;flex-direction:column` — that was
  only there to support the old `order`-based reorder trick for
  decisionCard, which no longer exists. If a future change reintroduces a
  need to visually reorder one of `<main>`'s direct children (`#planStatusBar`,
  `#firstRunBanner`, `#workspace`) without moving it in the DOM, the flex/
  `order` technique is still valid to bring back — just don't confuse it
  with how decisionCard works today.
- **The methodology/tax/healthcare/backtest callouts** now live inside their
  own collapsed-by-default `<details class="result-card" id="methodologyCard">`
  ("Methodology & assumptions"), split out from the "Selected retirement
  timeline" card (which now holds just the projection table). Same
  `<details class="result-card">` pattern as `sensitivityCard`/
  `rothOptimizerCard`/`sankeyCard` — no `toggle` listener needed since
  nothing inside it is computed lazily (it's all static explanatory text
  set once, not a chart/table built from `simulate()`).

A `.change-assumptions-btn` (`#changeAssumptionsBtn`) still sits right after
`#shortfallBanner`/`#planHeadlineBanner`, `display:none` by default and only
`display:inline-flex` inside the mobile media query — on desktop, the
Inputs/Dashboard split doesn't exist, so there's nothing for the button to
switch away from. Its click handler (`setMobileView('inputs')` +
`window.scrollTo({top:0,behavior:'smooth'})`, registered right after the
`#planStatusBar` click listener in both files) exists because switching
mobile tabs just swaps which of `.panel`/`.content` is displayed *in place*
— without the explicit scroll-to-top, someone who scrolled deep into a long
Dashboard would land partway down the (differently-sized) Inputs panel
instead of at its top. This is unchanged from before.

### Post-launch fixes to "Explore a question" (real-world feedback)

A round of feedback after the collapsed-bubble redesign above shipped turned
up a few more issues, all in `renderDecisionCompareTable()`/
`renderDecisionQuestionAnswer()`/`renderChartView()`'s `chartView === 'cagr'`
branch:

- **The CAGR sweep's "current" line was silently wrong**, not just
  imprecise: `simulateAtRealCagr(realCagrPct)` derives the nominal-return
  override, but the line meant to *highlight* the user's own assumption
  computed `Math.round(...)` to the nearest **whole** percent and clamped to
  `[0,7]` — so a 7% nominal / 2.5% inflation input (real ≈ 4.39%) got
  labeled "4% (current)", a number that isn't actually what's entered. Fixed
  by keeping the exact value to the tenths place
  (`Math.round(... * 1000) / 10`) and using it as one of the swept rates
  itself (`simulateAtRealCagr(currentReal)`) rather than only as a label on
  the nearest whole-percent line. The fixed `0..7` comparison set drops
  whichever integer is numerically closest to that exact value first (ties
  broken toward the lower integer, since the loop only updates `closestInt`
  on a *strictly* smaller distance while iterating ascending) — so a 4.39%
  real assumption shows `0%,1%,2%,3%,4.4% (current),5%,6%,7%`, not two
  near-duplicate lines (4% and 4.4%) crowding the same part of the chart.
  `fmtRate()` (`Number.isInteger(r) ? '${r}%' : '${r.toFixed(1)}%'`) keeps
  the whole-percent lines reading as plain integers while the current line
  gets its one decimal.
- **`renderDecisionCompareTable()`'s "Portfolio lasts to" column said
  "Never"** for a plan that doesn't deplete, which read as an error state
  rather than a healthy outcome, and was inconsistent with every other
  table in the app: `computeScenarioMetrics()` (the main scenario-compare
  table) and `renderRothOptimizer()` (the Roth conversion/RRSP meltdown
  table) both already use `` `Age ${maxLifeExpectancy}+` `` for the same
  "never depletes" case. Fixed by computing that same
  `Math.max(lifeExpectancyA, singlePerson ? 0 : lifeExpectancyB)` value
  once at the top of `renderDecisionCompareTable()` and reusing the same
  convention, plus wrapping the cell in the same `.table-status` pill
  (green/fail) the other two tables use, rather than plain text.
- **The compare-table answer didn't scroll into view.** With 8 questions
  now in the menu, clicking one near the bottom of the list — or reading it
  on mobile, where the button might be on the Inputs tab — could leave the
  resulting table off-screen with no visual cue anything happened.
  `renderDecisionQuestionAnswer()`'s `compare`-kind branch now calls the
  same `switchToDashboardTab()` the `open`-kind branch already used, then
  `answer.scrollIntoView({behavior:'smooth', block:'nearest'})` — `nearest`
  rather than `start`, since `#decisionAnswer` sits near the top of
  `.content` already (right below the question buttons) and a `start`
  scroll would over-scroll past content that's often already visible.
- **The compare table was wider than it needed to be** and always
  triggered `.table-wrap`'s horizontal scrollbar, because it inherited the
  generic `table{min-width:760px}` rule meant for the wide projection/
  scenario-compare tables, even though it only ever has 4 columns
  (Scenario/Investable/Lasts to/End assets) and 2-4 rows. Fixed with a
  dedicated `.decision-compare-table` class (`min-width:0`, tighter
  `8px 10px` cell padding and `.76rem` font vs. the generic `12px 13px`/
  `.8rem`) so it sizes to its actual column content and the card's own
  width instead of forcing a scrollbar — column headers were shortened to
  match ("Investable"/"Lasts to" instead of "Investable at retirement"/
  "Portfolio lasts to") since the narrower table has less room and the
  bubble's intro sentence already gives the full context.

## Home-screen redesign, round 2: fewer headline metrics, card-style questions, categorized wizard Step 2

Three ChatGPT-sourced UX suggestions, implemented on `home-screen-redesign`
without touching any modeling/simulation code:

1. **Dashboard headline shrunk from 9 metrics to 4, with the rest in a
   "More results" disclosure.** The old flat `.metrics` grid (Investable at
   retirement, Net worth, Portfolio lasts to, Bond ladder, FI number, FIRE
   number, Estimated early-retirement age, plus the chart-view-gated
   Historical/Monte Carlo success cards) is now split: a `.metrics
   .metrics-primary` block right after `#decisionCard` shows only
   Investable at retirement, Retirement age, Portfolio lasts to, and
   Historical success; everything else moved as-is (same ids, same
   `render()` call sites — nothing renamed) into a new `<details
   class="result-card" id="moreResultsCard">` right after it, following the
   same collapsed-by-default pattern as `#sensitivityCard`/
   `#rothOptimizerCard`/`#sankeyCard`. `#histSuccessCard`/`#mcSuccessCard`
   (chart-view-gated, unrelated to the new always-on tile below) still live
   inside `#moreResultsCard` and are untouched. `#moreResultsCard`'s caret
   icon reuses `#decisionCard`'s `.caret`/`[open] .caret` CSS rules (now
   scoped to both ids with a comma) rather than duplicating them, but does
   **not** reuse `#decisionCard`'s collapsed-pill styling
   (`#decisionCard:not([open]) summary{...border-radius:999px...}`) — that
   stays decision-card-specific; More Results uses the same plain
   `cursor:pointer` inline summary style every other collapsible result-card
   already uses.
   - **Retirement age tile** (`#dashRetireAge`/`#dashRetireAgeSub`) is new
     state, not a rename — it's set in `render()` right next to
     `#retireAssets`, from the same already-computed `retirement` row, so
     it costs nothing extra.
   - **Historical success tile** (`#dashHistSuccess`/`#dashHistSuccessSub`)
     deliberately does **not** run its own backtest. It piggybacks on the
     Plan Status Bar's existing debounced `runHistoricalCycles()` call
     (`planStatusHistRate`, `schedulePlanStatusHistRate()` — see "Plan
     status bar" above): `renderPlanStatusBar()` now also writes this
     tile's text/color (green/amber/red via the `positive`/`warning`/
     `negative` classes, same thresholds as the Monte Carlo success text)
     every time it updates the status bar string, including the debounced
     500ms-later update. Until the first debounced pass resolves, the tile
     shows "—" as its `<strong>` text, same as it always did before
     `render()`'s first pass — there's no separate loading state to keep in
     sync. If a future change ever needs a *different* historical-success
     number here than the status bar's (e.g. a different projection
     length), don't just copy the tile-writing block — the two would need
     to diverge in `renderPlanStatusBar()` itself or be split into two
     independent debounced timers, doubling the backtest cost.
2. **"Explore a question" → "What do you want to figure out?", buttons
   became bigger two-line cards.** All 8 `DECISION_QUESTIONS` buttons are
   unchanged in behavior (`data-question`, the click handler's
   `e.target.closest('button[data-question]')`, and the `.active`-class
   toggle in `renderDecisionQuestionAnswer()` all still key off the
   `<button>` element itself) — only their inner markup changed, from a
   single text node to `<span class="q-title">…</span><span
   class="q-desc">…</span>`, styled via new (non-minified, appended right
   before `</style>`) `.decision-questions button .q-title`/`.q-desc`
   rules. No consolidation of the 8 questions into fewer categories was
   done — ChatGPT's mockup showed 4 example buttons, but the underlying app
   already has 8 distinct, independently-tested comparisons wired to 8
   buttons; collapsing them into fewer visual categories would mean either
   inventing a two-tier click target (a category card that reveals
   sub-buttons) or actually dropping/merging questions, both bigger and
   riskier changes than what was asked for. The lower-risk interpretation —
   keep every question, just make each button visually bigger with a
   description — is what shipped.
3. **Wizard Step 2 reorganized into named categories.** `#wizardTitle`
   now reads "A few optional questions" (was "Customize modeled features")
   and `#wizardStepNote` opens with "these can make your projection more
   realistic. Skip anything you're unsure about." for step 2. The flat list
   of checkboxes inside `#wizardStep2` now has plain (non-collapsible)
   `<h3 class="wizard-subhead">` category headings inserted between groups
   — Healthcare, Income, Taxes & investing, Guardrails, Debt — matching the
   order and grouping ChatGPT proposed. This is markup-only: the wizard's
   proxy-field wiring (the `[wizardId, realId]` pairs array near the bottom
   of the script) reads fields by id regardless of DOM position, so
   reordering/grouping them needed no JS change. **US** has all 5
   categories (Healthcare: ACA + LTC; Income: bridge/part-time + additional
   income; Taxes & investing: Roth conversion ladder + mega backdoor Roth;
   Guardrails: Guyton-Klinger; Debt: other loans) — note ACA now sorts
   *before* LTC within Healthcare, a harmless field-order swap from the old
   list. **Canada** has no ACA or mega-backdoor-Roth equivalent, so
   Healthcare has only LTC and Taxes & investing has only the RRSP
   meltdown ladder — same 5 category headings still used (an empty
   category was avoided by construction, not by hiding one), same ordering
   otherwise (RRSP meltdown ladder is Canada's Roth-conversion-ladder
   analog, same as elsewhere in this file).

All three changes are presentation-only: no `defaults`, `normalizeState()`,
`ids`, `simulate()`/`simulateHistorical()`, or scenario-export shape
changed. Verified with `npm test`, a syntax check of both files, and
Playwright checks (both files, light+dark, desktop+390×844 mobile): the 4
primary tiles render with `#moreResultsCard` collapsed by default,
expanding it reveals the moved metrics under their original ids, all 8
decision-question buttons still open `#decisionAnswer` on click, wizard
Step 2 shows the 5 subheadings in order, and no horizontal overflow at
mobile width in either theme.

### Round 3: wizard readability + Step 2 checkbox flow

Two follow-up fixes to round 2's wizard Step 2, from trying it in the
browser:

- **Tiny text.** `#wizardModal label`/`small` were inheriting the dense
  sidebar's type scale (`.84rem`/`.76rem`) verbatim — fine in a 300px-wide
  sidebar field, cramped in the wizard's own wider, less-packed modal.
  Fixed by scoping a slightly larger scale to the wizard only:
  `#wizardModal label{font-size:.92rem}` and `#wizardModal
  small{font-size:.82rem;line-height:1.45}` — the sidebar's own type scale
  is untouched.
- **Step 2 fields squeezed into the left half of the modal.** The shared
  `.field{grid-template-columns:minmax(0,1fr) 116px}` template is built for
  a label-on-the-left / real-`<input>`-on-the-right row (that's what Step 1
  uses). But every Step 2 field is a single `<label>` wrapping its own
  checkbox — there's no second grid child — so that unused 116px column sat
  empty on the right, and the label (with its multi-line description) was
  confined to the narrower first column instead of using the full row.
  Fixed with `#wizardStep2 .field{grid-template-columns:1fr}` (each field
  now sizes to the full width of whichever grid cell it's in) plus making
  `#wizardStep2` itself a `display:grid;grid-template-columns:1fr 1fr` two-
  column flow (collapsing to one column under `@media(max-width:600px)`,
  independent of the existing ≤820px/≤520px breakpoints elsewhere in the
  app) so the category's checkboxes read left-to-right, top-to-bottom
  instead of stacking one-per-row all the way down. `.wizard-subhead` picks
  up `grid-column:1/-1` so each category heading still spans both columns
  rather than sitting in the left one only. A category with an odd number
  of items (Healthcare/Taxes & investing on Canada, Guardrails/Debt on
  both) simply leaves the second column of its last row empty — no special-
  casing needed, CSS grid handles it.
- **Modal widened 520px → 640px** (`#wizardModal`'s base `max-width`,
  edited in place rather than appended, so the existing
  `@media(max-width:520px){#wizardModal{max-width:100%;…}}` mobile override
  — which comes later in the stylesheet and must keep winning on narrow
  viewports — isn't accidentally shadowed by a later same-specificity rule)
  to give the new 2-column Step 2 layout (and Step 1's larger text) room to
  breathe; Step 1's existing label+input rows also read more comfortably at
  the wider size, so no Step-1-specific adjustment was needed.

Verified with `npm test`, a syntax check, and Playwright screenshots (both
files, desktop 1280px + mobile 390px): Step 2 renders as a clean 2-column
flow with full-width category headings at desktop widths, collapses to one
readable column on mobile, Step 1 is visually unaffected (still label+input
per row, just larger), and there's no horizontal overflow at either width.

**Follow-up fix, same round: Step 2 rendered stacked under Step 1 instead of
replacing it.** `renderWizardStep()` toggles visibility with the `hidden`
attribute (`document.getElementById('wizardStep2').hidden = wizardStep !==
2`), which relies on the browser's UA stylesheet rule `[hidden]{display:
none}`. The new `#wizardStep2{display:grid;...}` rule added above is an ID
selector (specificity 1,0,0), which beats that UA attribute-selector rule
(0,1,0) regardless of source order — so `display:grid` won even while
`hidden` was set, and both steps rendered at once (Step 2 appended below
Step 1), on both desktop and mobile. This is the exact same trap called out
in "Undo toast for Reset and Load scenario" above for `.undo-toast[hidden]`
— any new rule on an element that's also toggled via the `hidden` attribute
needs its own `#id[hidden]{display:none}` (or `.class[hidden]{...}`)
override, since a plain ID/class rule for the visible state doesn't
automatically defer to `[hidden]` the way relying on the UA default alone
would have. Fixed with `#wizardStep2[hidden]{display:none}` immediately
after the `display:grid` rule. Verified with Playwright: `getComputedStyle`
on both `#wizardStep1`/`#wizardStep2` confirms exactly one is
`display!=='none'` at a time, in both steps, both files, both desktop and
mobile widths.

### The `simulate()` / `simulateHistorical()` duplication trap

> **Update (Phase 2 and Batch 1):** both are now thin wrappers over one engine,
> `runProjection()`, and the historical run has the Roth conversion ladder, the
> ACA/IRMAA gating, the mix modes and the bond ladder (see "Phase 2 step 2A" and
> "Batch 1"). The only remaining difference is `bucketStrategy`. The caution below
> about not assuming a change to one applies to the other is historical.

These two functions share large near-identical blocks of logic (contribution
limits, RMD/RRIF math, tax profile construction, healthcare/LTC costs,
withdrawal waterfall, etc), but are **not** literally identical — each has
its own local variable names in places (e.g. `factor`/`limitFactor` differ
between them) and only one of them has certain features (e.g. only
`simulate()` models the Roth conversion ladder / RRSP meltdown ladder and
ACA/IRMAA gating; `simulateHistorical()` deliberately omits those). When a
new feature needs to touch both:

1. **Never assume a change to one automatically applies to the other** —
   port it deliberately, checking the parallel spot for structural
   differences first (a subagent/`Grep` pass to diff the two functions side
   by side before editing is worth the time on anything nontrivial).
2. The `Edit` tool's exact-string matching will frequently fail with
   "Found 2 matches" because the same code stretch exists verbatim in both
   functions. Either widen the `old_string` with enough unique surrounding
   context to disambiguate, or — for large multi-line blocks — use a
   precise Node.js line-range-replacement script (read the file, split into
   lines, assert the exact first/last line of the target range match an
   expected literal before splicing, write back) so you don't accidentally
   edit the wrong copy.
3. After editing, **syntax-check both files** before running anything else:

   > **Update (modular build, stages 0-4, 2026-10):** the snippet below is for
   > the old single-file layout. Today run `node --check` on each module you
   > edited (for example `node --check src/us/ui/results/render.js`; `src/` is plain ESM)
   > or `npm run build` (esbuild fails on a syntax error in any module), then load
   > the built file in Playwright and watch `pageerror`.

   ```bash
   node -e "
   const fs = require('fs');
   const html = fs.readFileSync('Planner_US.html', 'utf8');
   const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
   scripts.forEach((s, i) => { try { new Function(s); } catch (e) { console.log('SYNTAX ERROR', i, e.message); process.exit(1); } });
   console.log('syntax OK');
   "
   ```
   (swap the filename for the Canada planner too). This catches a mismatched
   brace/paren from a bad splice immediately, before you've spent time on
   Playwright debugging a problem that's actually just a parse error.

## US vs. Canada: same shape, different names and one fewer tax branch

The two planners share the same overall structure but are **not** simple
find-and-replace copies of each other — porting a feature from one to the
other requires re-deriving the equivalent, not just renaming variables:

- US: `ssMonthlyA/B` (Social Security) + `filingStatus` (`mfj`/`single`,
  with a `marryLater` transition age) + `rmdDivisor(age)`. Canada:
  `cppMonthlyA/B` + `oasMonthlyA/B` (with `oasClawback()` recovery tax) +
  `rrifMinPct(age)`, and there is no MFJ/single distinction or
  `marryLater` — Canada always taxes spouses as two individual returns.
- `taxFor(profile, gains, traditionalExtra)` has **3 branches** in the US
  file (`mfj` joint return / `singlePerson` / a "two separate filers" branch
  used only for the pre-marriage `marryLater` case) but only **2** in
  Canada (`singlePerson` / two individual `personTaxCA` calls) — don't
  assume the branch count or names carry over.
- Canada has pension income splitting (`pensionSplitEnabled`,
  `solvePensionSplit()`) with no US equivalent; the US has ACA subsidies,
  IRMAA, and Roth-conversion-ladder MAGI gating with no Canada equivalent
  (Canada's closest analog is the RRSP meltdown ladder, which has no
  income-tested healthcare cliff to gate against).
- Both `taxFor()`'s `singlePerson` branch reads **only** the `A`-slot
  profile fields (`otherA`, `wageA`, etc. in the US; just `otherA` in
  Canada) — this is why survivor modeling (one partner dies) has to
  actively remap the surviving partner's data into the `A` slot when it's
  Partner A who died, rather than just setting `profile.singlePerson = true`
  and leaving the data where it was.
- When asked to port a feature between the two files, do the research pass
  first (read both functions' relevant sections side by side) before
  writing any edits — the two files diverge in exactly the ways that make
  blind copy-paste silently wrong (double-counted tax, a feature gate that
  doesn't exist on the other side, a variable name that means something
  slightly different).

## Money-field in-field formatting (`class="money"`, `attachMoneyPreview`/`refreshMoneyPreviews`)

Every dollar-amount field carries `class="money"` and is converted, at
runtime, from `<input type="number">` to `<input type="text"
inputmode="decimal">` so it can display a comma/currency-formatted value
(`"$1,850,000"`) directly in the field itself — a plain number input can't
show that, since the browser strips anything that isn't a numeral from its
value. (An earlier version of this feature showed the formatted value in a
separate read-out below the field instead; that was changed because it put
the formatting somewhere other than where the person is actually typing.)
- `attachMoneyPreview(el)` does the type conversion once per element
  (`el.dataset.moneyBound`, so repeated calls — e.g. every `syncControls()`
  run, on reset/load/import — don't stack duplicate listeners) and installs
  an `input` listener that strips non-digits from the current value,
  reformats it with `Number(...).toLocaleString('en-US')` prefixed with
  `$`, and restores the caret to the same position *relative to the
  digits* (counts digits before the caret, reformats, then walks forward
  that many digits in the new string) so typing or inserting a character
  mid-value doesn't jump the cursor to the end. It always re-runs the
  reformat (not just the one-time binding) so a value written to the field
  by any other code path — `syncControls()`, the wizard proxy, the MCP
  tool — picks up the `$`-and-commas formatting too.
- `refreshMoneyPreviews(root)` just runs `attachMoneyPreview` over every
  `input.money` under `root` (defaults to the whole document).
- **Static sidebar/wizard fields**: bound once, document-wide, at the end of
  `syncControls()` — covers page load, Reset, Load scenario, and importing a
  scenario file, since all of those call `syncControls()`.
- **Dynamic per-row fields** (loans, spending-tier amounts, income-source
  amounts, one-time-income amounts): each of the four `render*Fields()`
  functions rebuilds its container's `innerHTML` from scratch on every call,
  so there's no stale-listener risk there — each one calls
  `refreshMoneyPreviews()` scoped to its own container at the end of the
  function, after the fresh `<input>` elements exist in the DOM.
- **Every parsing call site that reads a `.money` field's `.value` must
  strip non-digits first** (`e.target.value.replace(/[^0-9]/g, '')`) before
  `Number(...)`, since the field now holds `"$1,850,000"` rather than a bare
  number string. This applies to the generic `ids.forEach` listener, the
  shared loan-field handler, and the three per-row amount handlers
  (spending tiers, income sources, one-time income). Age/term/rate fields
  in those same rows are not money-classed and are untouched. The MCP tool
  (`update_fire_assumptions`) and the wizard proxy fields don't need this —
  the former sets `state[k] = v` directly rather than parsing DOM text, and
  the latter dispatches a real `input` event on the mirrored field, which
  runs through the same listener above.
- **A new dollar field must do two things**: add `class="money"` to its
  `<input type="number">` (it gets swapped to `type="text"` automatically),
  and strip non-digits at whatever call site reads its value. A field added
  without the `class` will stay a plain number input and won't format; a
  parsing site that forgets to strip non-digits will read `NaN` (via
  `Number("$1,850,000")`) and silently fall back to its `|| 0` default.
- CSS: `.field input[type=text]` gets the same right-aligned,
  tabular-numeral styling as `.field input[type=number]`, so a money field
  looks identical to a plain numeric one once converted.

## Sidebar group open/closed defaults

The `<details class="group">` open/closed default is a deliberate, ongoing
editorial call, not just whatever a group happened to ship with — see the
"Sidebar group order" note above for the basic→niche ordering these follow.
Currently open by default: Scenarios, Tax filing status (US) / Province of
residence (Canada), State income tax (US only), Timeline, Income, Household
spending, Assets, Housing, Retirement income & healthcare. Closed by
default: Retirement contributions, Pre-retirement healthcare, Market
assumptions, Other loans, Bridge/part-time income, Additional income,
Survivor planning, Withdrawal & tax strategy — these either have sensible
defaults that don't need immediate attention, or are opt-in features that
are off until enabled anyway. When adding a new group, or reconsidering an
existing one, ask whether a first-time person needs to look at it to get a
believable projection running (open) or can safely ignore it until they
want that specific feature (closed) — not whether it fits alphabetically or
chronologically into the file.

## Sidebar field search (`#fieldSearch`, `setupFieldSearch`)

A search box sits just below the panel title, above every `<details
class="group">`. It matches against each `.field`/`.range-field`'s
`<label>` text (case-insensitive substring, including whatever's inside a
nested `<small>` help blurb, since that's often where the more
jargon-specific term lives). A new field needs nothing extra to be
searchable as long as it sits inside a real `<label>` under a
`.field`/`.range-field` wrapper — the search has no field allow-list to
keep in sync.

- **Filters fields, not just groups.** Every matching field gets
  `.field-match` (the existing blue highlight); every *non*-matching one now
  also gets `.field-hidden` (`display:none`), so a search narrows the whole
  sidebar down to just the fields that matched rather than merely opening
  the groups that contain a match and leaving everything else inside them
  to scan past. With 100+ fields across ~18 groups, "a match exists
  somewhere in this group" wasn't narrow enough on its own.
- **A group's open state is derived fresh from its matches on every
  keystroke**, not accumulated across keystrokes: `panelDetails().forEach(d
  => d.open = d.querySelector('.field-match') !== null)` runs after
  classifying that keystroke's fields, for *every* `<details>` under
  `.panel` (top-level groups and the "Spending changes" sub-group nested
  inside Household spending — `querySelector` looks at all descendants
  regardless of depth, so an outer group opens correctly whenever its
  nested sub-group has a match, with no separate ancestor-walk needed). An
  earlier version only ever recorded/opened a group the first time a match
  appeared inside it, via an ever-growing `forcedOpen` map — so a group that
  matched an early, broad keystroke ("age") stayed open through later,
  narrower ones ("inflation") even once nothing inside it still matched,
  and groups only ever accumulated open across a revised search. Recomputing
  every group's state from scratch each keystroke means narrowing the query
  closes groups again immediately, not just once the box is fully cleared.
- **The original pre-search state is still snapshotted once**, the moment
  a search starts (`searchActive` flips false→true), into an `originalOpen`
  `Map` (`<details>` → its open state right then) — not per-match, so a
  group's snapshot reflects what it was doing *before the search touched
  anything*, not whatever state search itself last left it in. Clearing the
  query restores every snapshotted group to that state and removes
  `.field-match`/`.field-hidden` from every field, so the sidebar looks
  exactly as it did before the search began, whether or not the last
  keystroke had any matches.

### Dropdown navigator (`#fieldSearchResults`, `jumpToSearchField`)

On top of the filter above, the search box now also renders a dropdown of
up to 8 matching fields — a settings-navigator layer, not a replacement for
the filter (the filter stays exactly as-is; this is purely additive).

- Each result shows the field's own label text (via `mainLabelText()`,
  which reads only a `<label>`'s direct text nodes — skipping the nested
  `<small>` blurb, checkbox, and estimate badge that the *matching* logic
  still searches against) plus a group breadcrumb (`groupBreadcrumb()`,
  the **outermost** `details.group` ancestor — a field inside the nested
  "Spending changes" sub-group shows "Household spending", not the
  sub-group's own plain-text summary).
- Clicking a result (or arrowing to it with ArrowUp/ArrowDown and hitting
  Enter) calls `jumpToSearchField(fieldEl)`: opens every ancestor group
  (not just the nearest, in case of nesting), then reuses the exact
  landing-spot/flash-highlight idiom `jumpToEstimateField()` already
  established for the guided estimated-fields review (land the field ~30%
  down the viewport rather than dead-center, `.flash-highlight` for 2.6s,
  focus the real input/select). `selectResult()` also clears the search box
  and calls `endSearch()` **before** opening the target's ancestor groups —
  both happen synchronously in the same tick, so the "restore groups to
  their pre-search state" step never fights with "open the groups the
  clicked field actually needs."
- **Closing the dropdown without racing a result click**: a `focusout` on
  the input checks `resultsEl.contains(e.relatedTarget)` before hiding it —
  a mousedown on a `<button>` result moves focus to that button *before*
  its own `click` fires, so `relatedTarget` is the button itself, and the
  dropdown is correctly left alone until the click has run. Clicking
  anywhere else closes the dropdown but leaves the filter/highlight state
  untouched, same as any ordinary search-suggestions popover.
- `.field-search-results[hidden]{display:none!important}` — added
  defensively up front, following this file's own established pattern (see
  the `.undo-toast[hidden]`/`#wizardStep2[hidden]`/
  `#projectionSubToggle[hidden]` entries elsewhere in this file): the
  dropdown has no other author `display` rule that would conflict with
  `[hidden]`'s UA default today, but every other element in this codebase
  that's grown a conflicting rule *after* first shipping without one has
  been from exactly this trap, so the guard costs nothing to add now.
- Ported identically to both planners — the field-search markup/CSS/JS was
  already byte-identical between `Planner_US.html`/`Planner_Canada.html`
  before this change.

### Round 2: over-broad matching, mobile dropdown covering the form, and losing the filter on select

Real-world feedback, verbatim: "the search returns too many results (i think
it also searches the small text descriptors) for example, income returns
~20 results... the original functionality of removing items from the form
that didn't fit the search was great, however it only does that currently
when actively typing in the search box. in mobile, the search as navigator
dropdown covers most of the screen and you can't see the form as it is
simplifying it. when you click the search button, it takes you to the
first available option, but removes the search term and all of the
original form items come back, negating the usefulness of the search bar."
Four distinct problems, all in the same feature, fixed together:

1. **Matching searched the field's full `label.textContent`**, which
   includes the nested `<small>` help blurb (and the "Estimated ✓" badge)
   — deliberately broad at the time, on the theory that jargon often lives
   in the blurb, but in practice this made a common word absurdly
   over-broad: "income" matched ~20 fields because most field *descriptions*
   mention income somewhere, not because ~20 fields are actually about
   income. Fixed by matching against `mainLabelText(label)` (the label's
   own direct text nodes — already existed, previously used only for the
   dropdown's display text) everywhere, so what's searched is exactly what
   a person sees as the field's name. Confirmed with Playwright: "income"
   now matches 17 fields in the US file, all of them genuinely income
   fields (`Partner A/B income`, `bridge income`, `Income source 1-3`,
   `One-time income 1-3`, etc.) — none of the previous false-positive noise
   from an unrelated field's blurb happening to mention the word.
2. **The dropdown navigator (`#fieldSearchResults`) is now desktop-only**
   (`isMobileSearch()`, checking the same `(max-width:820px)` breakpoint
   used throughout this file). On a phone it used to render as a box up to
   `50vh` tall directly over the very fields it had just filtered down to —
   with the on-screen keyboard open, that's most of the visible viewport,
   hiding the simplified list a person could otherwise just scroll straight
   through. The field-hiding filter (`.field-match`/`.field-hidden`) is
   untouched and still runs identically on mobile — it's the part that was
   "great" per the feedback and never needed a dropdown to be useful on a
   small screen; narrowing 100+ fields down to a handful is enough on its
   own to scan directly. `runSearch()` (the old anonymous `input` listener,
   now a named function so it can be called from a second place — see
   point 4) skips building/showing `resultsEl` whenever `isMobileSearch()`
   is true, same as it already did for zero matches.
3. **`selectResult()` used to clear the search box and call `endSearch()`**
   — un-hiding every filtered-out field and restoring every group's
   pre-search open state — *before* jumping to the picked field. That threw
   away the narrowed view the person had just used to find that field,
   which is exactly the "negating the usefulness of the search bar"
   complaint. It now only closes the dropdown (`hideResults()`); the
   filter, the search term, and the match count are left exactly as they
   were. This was the "only removes items while actively typing" complaint
   too, from the other direction — the filter was never being removed
   *while* typing, it was being removed the moment you *stopped* (by acting
   on a result), which reads the same way from the outside: the simplified
   view doesn't survive the interaction it exists to support.
4. **A new complication from fix 3**: since the search term and filter now
   persist after picking a result, refocusing the search box afterward (to
   look at another match) showed a *stale, empty* dropdown rather than
   nothing happening — the dropdown only ever gets (re)built inside the
   `input` event's handler, and no `input` event fires from just clicking
   back into a box whose value hasn't changed. Fixed by extracting that
   handler into a named `runSearch()` function and adding a `focus`
   listener that calls it whenever the box regains focus with a non-empty
   query on desktop (`isMobileSearch()` guards this the same as the main
   path) — so tabbing away and back re-populates the same dropdown instead
   of requiring the query to be retyped.
- **Verified** with Playwright, both files: "income" now returns a materially
  smaller, entirely on-topic match set; the dropdown never renders at
  390×844 regardless of match count, while `.field-match`/`.field-hidden`
  still apply identically to the desktop behavior; clicking a dropdown
  result on desktop leaves the search box's value, the match count, and
  every other field's hidden/shown state completely unchanged, only closing
  the dropdown itself; refocusing the search box afterward reopens the
  dropdown with the same results, with no retyping needed; Escape still
  fully clears the query and restores every field/group to its pre-search
  state, exactly as before. `npm test` and a syntax check of both files
  also pass.

### Round 3: matching label-only text swapped one asymmetry for another — section-name fallback + drop the "keep typing" prompt

Real-world feedback right after round 2 shipped: "income" now behaves, but
"assets" — a whole sidebar section — returns **zero** matches, because none
of the individual fields inside "Assets" (`Stocks %`, `Cash reserve`, etc.)
literally contain the word "asset" in their own label; the section name is
only spelled out in the group's `<summary>`, not in any field name. And for
a query like "income" that still returns a double-digit match count (17-18,
all genuinely on-topic per round 2), the dropdown's old cap-and-hint
behavior — "+9 more — keep typing to narrow it down" — no longer made
sense: the person is already looking at exactly what they searched for,
and there's no more-specific word to type that would narrow it further.
Two fixes, in `runSearch()`:

1. **Section-name fallback, tried only when the direct pass finds
   nothing.** Matching still runs against each field's own `mainLabelText()`
   first, exactly as round 2 left it — this is what keeps "income" from
   reinflating back to ~20 fields. Only when that pass returns zero matches
   does a second pass check the field's own top-level group title
   (`groupBreadcrumb()`, already used for the dropdown's group-breadcrumb
   display) instead, surfacing every field in that section. "assets" now
   returns the 7 fields under "Assets" (`Taxable brokerage`, `Traditional
   retirement`, `Cash / HYSA`, `Bond pool size`, etc.) — none of which say
   "asset," but all of which live in the section named for it. This
   fallback is deliberately gated on *zero* direct matches, not blended
   into one combined pass: a query that already matches real field names
   (like "income") never reaches it, even though a compound group title
   like "Retirement income & healthcare" also contains "income" and would,
   if checked unconditionally, pull in every Social-Security/pension/ACA/
   LTC field in that unrelated section and reopen the exact over-matching
   round 2 just fixed.
2. **Dropped the `MAX_RESULTS` cap and its "+N more — keep typing to
   narrow it down" hint entirely.** The dropdown already scrolls (its own
   `max-height:320px;overflow-y:auto`), so capping the *rendered* list to 8
   and only reporting the rest as a count was never necessary for
   usability — it just added a prompt that made no sense once a query was
   already a precise, deliberately broad ask ("show me the income
   fields"/"show me the Assets section"). All matches are rendered now
   (`renderedMatches` holds every one), and the person scrolls if there
   are more than fit on screen.
- **Verified** with Playwright, both files: "assets" returns 7 on-topic
  matches (0 under the old label-only-only matching); "income" still
  returns its focused 17/18-field list with every one rendered as a
  dropdown button and no "+more" element present; no overflow at 390×844
  mobile width in either theme, where the same fallback logic applies to
  the field-hiding filter (no dropdown there either way, per round 2).
  `npm test` and a syntax check of both files also pass.

### Round 4: the zero-match gate on its own missed a real case — a few direct matches can still hide a whole section

Follow-up question, before this had come up as a live bug: is "the
section-title fallback only fires on literally zero direct matches" enough,
or can a query return a *small* number of direct matches while the section
it's really asking about has more? Yes — found a concrete instance while
checking: **"other loans"** matched exactly one field directly (the
`otherLoansEnabled` checkbox, labeled "Model other loans"), because none of
the actual per-loan fields say "other loans" in their own label — they're
just "Original principal," "Remaining balance," "Interest rate," "Loan term
(years)," "Extra monthly principal," repeated per loan slot. Round 3's
zero-match gate never triggered for this query (1 ≠ 0), so searching "other
loans" returned only the enable checkbox and hid all 25 of the fields it
actually turns on.

- **Fix**: added a second, *unconditional* matching pass (labeled "pass
  1.5" in the code, between the existing direct-label pass and the
  zero-match substring fallback) that unions in every field whose top-level
  group/section title **exactly** equals the query (case-insensitive,
  trimmed) — not merely *contains* it, and not gated on the direct pass
  coming back empty. "other loans" now returns all 26 fields (the
  checkbox plus every per-loan field across all 5 slots).
- **Why exact-title, not substring, and why still unconditional**: an
  *unconditional substring* check (matching, say, "Retirement income &
  healthcare" against the query "income") is exactly what round 2 fixed —
  it would pull in every Social Security/pension/ACA/LTC field just
  because the word "income" happens to sit inside a compound section name
  that's mostly about something else. Requiring the section title to
  **exactly** equal the query rules that out: "income" doesn't exactly
  equal "Retirement income & healthcare," so that section is left alone,
  while a query that *is* a section's whole name — "other loans," "assets,"
  the "Income" group itself — still gets the full section regardless of
  how many (if any) of its fields also happen to match directly. This is
  strictly narrower than round 3's substring fallback, which is why it's
  safe to run unconditionally rather than only on a literal zero — the two
  rules serve different roles: this one (exact title) catches "the query
  *is* a section name" whether or not a coincidental direct hit already
  happened; the older substring fallback (still zero-match-gated) catches
  a looser section-name-ish query only once nothing else matched at all.
- **A tried-and-discarded example while writing this**: the code comment
  originally illustrated the problem with "mortgage" (as in "Mortgage
  interest rate," inside the "Housing" section) — but that turned out to
  be wrong on inspection: "mortgage" isn't the *Housing* section's name,
  so the exact-title rule correctly does nothing for it, and "mortgage"
  still returns just the 1 literal field, same as before this round. That
  is expected, not a gap this round claims to close — solving "a query
  names a sub-topic within a larger, differently-named section" would
  need either a manually curated per-group keyword/alias list or a looser
  always-on substring match (which reopens round 2's problem), and neither
  was attempted here. "Other loans" is the one that's actually fixed,
  because the query and the section's own name are the same thing.
- **Verified**: `npm test`; a syntax check of both files; Playwright, both
  files — "other loans" now returns 26 matches (was 1); "assets" and
  "income" are unaffected (7 and 17/18 respectively, same as round 3);
  the round 2/3 behaviors (filter and query persisting after selecting a
  dropdown result, no dropdown on mobile, Escape fully clearing) all
  re-verified working.

## Default-value field marker (`markDefaultFields`, `.is-default`)

Every field in the `ids` array (see "Architecture, per planner file" above)
gets a small amber dot in front of its label, via `label::before`, whenever
`state[id] === defaults[id]` — i.e. it's still whatever the wizard/sidebar
booted with, not something the person actually entered. `markDefaultFields()`
runs at the top of `render()`, so it's always current without a dedicated
call site to remember. It intentionally only covers the `ids`-driven
plain number/range fields, not checkboxes/enums/radio-button-style choices
(`singlePerson`, `tenure`, `k401Type`, survivor/ACA/LTC toggles, etc.) or the
dynamic loan/spending-tier/income-source/one-time-income rows — those are
opt-in features already visually distinguished by their own enabled
checkbox, so a "still default" dot would be redundant there. This is a
narrower, *lasting* per-field version of the one-time `#firstRunBanner`
(which only flags the page as a whole, once, and disappears on the first
edit anywhere) — the two aren't related in code and don't need to stay in
sync with each other.

## Undo toast for Reset and Load scenario (`snapshotForUndo`, `#undoToast`)

(Superseded 2026-12-07: `snapshotForUndo` and the single slot were replaced by the edit module and the Undo history; see the last entry of this file.)

Reset and "Load" (on a saved scenario) are the two actions that silently
discard whatever is currently in `state` with no way back other than
re-entering it by hand — as opposed to importing a scenario file, which
only pushes onto the saved-scenarios list (`scenarios.push(...)`) and never
touches live `state`, so it's already non-destructive and doesn't need
this. Both call `snapshotForUndo(label)` *before* they overwrite `state`:
it deep-clones `state` (`JSON.parse(JSON.stringify(state))`) along with
`mode`/`logScale` into a module-level `undoSnapshot`, then shows
`#undoToast` (fixed-position bottom-of-screen bar, `#undoToastText` +
an "Undo" button) with that label and starts a 10-second auto-dismiss
timer. Clicking the button restores `state`/`mode`/`logScale` from the
snapshot and re-runs the same `syncControls()` / `syncContributionControls()`
/ `setMode()` / `render()` / `saveInputs()` sequence the original action
used, then hides the toast. Reset still keeps its own `confirm()` dialog on
top of this — the toast is a second, lower-friction safety net, not a
replacement for the confirmation. A new destructive action that replaces
the whole `state` object should call `snapshotForUndo('<description>')`
right before doing so, following the same pattern.
- `.undo-toast[hidden]{display:none}` matters: without it, the `.undo-toast`
  class's own `display:flex` (same specificity as the `[hidden]` attribute
  selector, but from an author stylesheet rather than the UA one) wins and
  the toast never actually hides even after `hidden` is set — this was
  caught during testing and is easy to reintroduce if the CSS is
  restructured without care.

## Sidebar height (`.panel`'s max-height, `syncPanelMaxHeight`)

`.panel` (the sidebar) is `position:sticky` with a `max-height` so it
scrolls internally (`overflow-y:auto`) instead of growing past the
viewport. That `max-height` used to be a pure CSS `calc()` sized only
against the sticky `top` offset the panel settles into *once scrolled* —
`calc(100vh - var(--topbar-h) - 44px)`. That undersold how much space is
actually needed: `.panel`'s natural (pre-scroll) position in the page flow
sits further down than its eventual stuck position, because the topbar,
the `.top-disclaimer` banner above it, the Plan Status Bar, and the
first-run banner (when shown) all stack above `#workspace` first. Since
`max-height` was sized for the *smaller* stuck-offset case, the sidebar's
actual rendered box came out taller than the room available before any
scrolling — its bottom edge sat below the fold, so seeing it required
scrolling the whole page, not just the sidebar's own internal scroll (the
`overflow-y:auto` only helps once the box itself already fits on screen).

Fixed with `syncPanelMaxHeight()` (same measure-real-heights-into-a-CSS-var
pattern as `syncTopbarHeight()`/`syncPlanStatusOffsets()` above): it sums
the actual `offsetHeight` (+ `margin-bottom`) of `.top-disclaimer`,
`.topbar`, `#planStatusBar` (only if not `.hidden`), `#firstRunBanner`
(only if not `[hidden]`), plus `main`'s own top padding, and sets
`--panel-max-h` to `window.innerHeight` minus that sum minus a small
margin. `.panel{max-height:var(--panel-max-h, calc(...))}` keeps the old
formula as a fallback for the first paint frame before any JS has run.

This deliberately measures the *leading elements* rather than `.panel`
itself: `.panel.getBoundingClientRect().top` would report its already-
pinned sticky position once scroll has engaged sticky (a fixed, small
number), not its true natural one — using that would undersize the needed
margin and reintroduce the overflow the moment the page is scrolled back to
the top. Summing the fixed elements above it is scroll-position-independent
by construction.

Call sites: inside `renderPlanStatusBar()` (so every `render()` keeps it
current, same cadence as `syncPlanStatusOffsets()`), the `resize` listener,
`dismissFirstRunBanner()` (its own explicit call, since hiding the banner
frees up space immediately and this needs to reflect that without waiting
for the next unrelated `render()`), and once at boot. Skipped entirely
under the 820px mobile breakpoint, where `.panel{position:static;
max-height:none;overflow-y:visible}` already removes the constraint (the
whole page scrolls there anyway, by design, per the mobile-tabs section
above).

The same missing-`--plan-status-h` pattern as the item-2 scroll-margin fix
elsewhere in this file also applied to `.panel`'s own sticky `top`: it only
accounted for `--topbar-h`, so once actually stuck the panel could render a
few pixels *under* the Plan Status Bar rather than cleanly below it. Fixed
alongside this by adding `+ var(--plan-status-h,0px)` to both the `top` and
the CSS fallback `max-height` calc(), same as the `.metrics`/
`#sensitivityCard` fix.

## Autosave to localStorage (`storage`, `hasPersonalizedData`, `writeStorageNow`)

The app went from fully ephemeral (state lived only in page memory for that
session) to persisting `state`/`mode` to this browser's `localStorage`, so a
reload or a later visit comes back to real numbers instead of the generic
example data. This was a restoration, not new infrastructure: `storageKey`/
`legacyStorageKey` and the boot-time `saved?.state`/`saved?.mode` read
(inside the `try{}catch{}` right after `theme` is set up) already existed —
`storage` had been hardcoded to `null`, and `saveInputs()` was a stub that
only updated the `#saveStatus` label text ("Not saved — offline mode"),
which is why re-enabling this took far less surface area than it might
sound like.

- **`storage`** is feature-detected, not just `window.localStorage`
  directly: it probes with a real `setItem`/`removeItem` inside a
  `try{}catch{}`, because some private-browsing modes throw on actual use
  even when the `localStorage` property itself is present and doesn't
  throw just by being read. Every read call site already used `storage?.`
  optional-chaining (written years before `storage` was actually `null`,
  apparently in anticipation of this), so re-enabling it needed no changes
  to those call sites.
- **`writeStorageNow()`** does the actual `storage.setItem(storageKey,
  JSON.stringify({ state, mode }))`, wrapped in its own `try{}catch{}`
  (quota exceeded, storage revoked mid-session, etc.) and updates
  `#saveStatus` to reflect what actually happened ("Saved on this device" /
  "Not saved — storage unavailable" / "Not saved — storage full or
  unavailable") rather than assuming success. **`saveInputs()`** — called
  from nearly every state-mutating code path in the file, including on
  every keystroke via the `ids` input listener — only *debounces* into
  `writeStorageNow()` (250ms idle) rather than writing synchronously, so
  typing doesn't fire a `JSON.stringify` of the whole state object per
  keystroke. `writeStorageNow` is also registered directly on `pagehide`,
  unconditionally, so the very last edit before a tab close/reload is
  never lost to a pending debounce timer that never got to fire.
- **`hasPersonalizedData`** is the guard that keeps this from
  auto-persisting the untouched generic example data on someone's very
  first visit. Without it: `setMode(mode)` runs unconditionally at boot →
  calls `saveInputs()` → 250ms later `writeStorageNow()` writes whatever
  `state` currently is (defaults, on a first visit) → the *next* reload
  would then see `saved?.state` and treat the visitor as "returning" with
  "real" data, permanently hiding the first-run banner for someone who
  never actually entered anything. `hasPersonalizedData` starts equal to
  `hadSavedState` (true only if a *previous* visit already had real data)
  and flips to `true` inside `dismissFirstRunBanner()` — reusing the exact
  same three signals that already dismiss that banner (a real edit
  anywhere in `.panel`, opening the wizard, or importing a scenario file),
  since those are precisely the moments the data stops being "generic
  example" and starts being the person's own. `writeStorageNow()` bails
  immediately if `!hasPersonalizedData`, so nothing is ever written to
  storage before one of those three signals has fired at least once in
  that session (or a previous session already had — `hadSavedState`).
- **The first-run banner is skipped entirely for a returning visitor**:
  `if (hadSavedState) dismissFirstRunBanner();` runs once at boot, right
  before the boot-time `syncControls()`/`setMode(mode)` sequence — there's
  nothing "first-run" about someone whose real numbers just loaded back in.
  A first-time visitor still sees it exactly as before.
- **Theme is deliberately still not persisted** — it's a display
  preference, not a plan input, and always starting from the current OS/
  browser preference (rather than freezing whatever it was at last save)
  is the intended behavior, not a gap left over from the old no-storage
  design. Don't "fix" this by folding `theme` into the same storage write
  without checking this reasoning first.
- **What still isn't persisted, on purpose, for now**: the named
  `scenarios` list (in-memory snapshots — still export/import-only, as
  before) and `logScale`/`chartView`/`mcPathCount` (display/view state, not
  plan inputs — same reasoning as theme). These are reasonable future
  follow-ups but were out of scope for this pass.
- **Reset's confirmation text was updated** to match: it used to say
  "nothing is saved," which stopped being true. It now says Reset "clears
  what's saved in this browser" — accurate, since Reset's `state = {
  ...defaults, ... }` followed by `setMode('real')` (which calls
  `saveInputs()`) means Reset itself overwrites the stored plan with the
  defaults, functioning as the de facto "clear saved data" action; there's
  no separate control for wiping storage without also resetting the visible
  form, which is fine since they're the same action.

## Mobile swipe between Inputs/Dashboard tabs — removed

A `touchstart`/`touchend` swipe gesture on `#workspace` (swipe left →
Dashboard, right → Inputs, as an alternative to tapping `.mobile-tabs`) was
built and then **removed** after real-world use: it kept firing accidentally
while someone was trying to scroll a wide table horizontally (the projection
table, the decision-compare tables), which reads as the whole page randomly
jumping to a different tab mid-scroll. Tapping the `.mobile-tabs` buttons is
now the only way to switch tabs on mobile. If swipe-to-switch is ever
reconsidered, it would need to coexist with horizontal-scrolling tables
specifically — e.g. ignoring touches that start inside `.table-wrap` the same
way the old implementation already ignored touches starting on
`input[type="range"]` — not just the generic horizontal-vs-vertical
dominance check it had before.

## Accessibility pass

An `axe-core` sweep (light + dark, both files, wizard modal open and closed)
turned up a few real issues, now fixed — worth knowing about if new UI is
added:
- **`--hint` (`#748195` in light mode) failed WCAG AA contrast** against
  every light-mode background it's used on (callouts, table headers,
  unselected segmented-control buttons, `.range-note`/`.footer-note` text) —
  it's `#5c6779` now, which clears 4.5:1 against all of them. Any new light
  helper/caption text should use `var(--hint)` or `var(--muted)` rather than
  inventing another one-off gray, since both are now contrast-checked.
- **`.reset` is a dark-on-dark-topbar button style** (light text, dark
  transparent-to-dark-hover background) that only works because the topbar
  itself is always dark (`--topbar-fg`, fixed regardless of theme). It was
  being reused on `var(--card)` backgrounds elsewhere (the Scenarios panel's
  Save/Import/Export buttons, the per-scenario Load/Export/Delete row, the
  wizard modal's Back/Next/Done) where the background actually changes with
  theme, making the text nearly invisible in light mode. Those now use a new
  `.btn-card` class (`var(--surface)`/`var(--ink2)`/`var(--surface-border)` —
  theme-aware) instead. Rule of thumb: `.reset` belongs only on the topbar;
  anything on `var(--card)` or `var(--surface)` should use `.btn-card`.
- **Two inline `color:#526174` labels** (the log-scale checkbox label, the
  Monte-Carlo "Paths:" label) were hardcoded for light mode and became
  low-contrast in dark mode against the dark card background. Changed to
  `color:var(--muted)`, which is contrast-checked in both themes. Any new
  inline `style="color:..."` should use a CSS variable rather than a literal
  hex, for the same reason.
- **`.table-wrap` (the scrollable wrapper around wide result tables) had no
  keyboard access** to its own scroll (WCAG 2.1.1) — a mouse/touch user
  could scroll it, a keyboard-only user couldn't. Fixed with a
  `makeTableWrapsFocusable()` call (adds `tabindex="0"`, `role="region"`,
  and an `aria-label` built from the table's first header cell) run once at
  load and again via a `MutationObserver` on `document.body`, so tables
  built later by a render function (scenario comparison, projection table,
  sensitivity, Roth optimizer) are covered without having to instrument
  each render function individually.
- All existing buttons, checkboxes, and charts already carried visible text
  labels or explicit `aria-label`s — there were no icon-only controls
  missing an accessible name at the time of this pass.

## Sidebar group state summaries (`renderGroupSummaries()`, `.group-state`)

Every sidebar `<details class="group">`'s `<summary>` now shows a one-line
state summary underneath its title, so the sidebar reads as "what's already
configured" instead of a blank form even when every group is collapsed.
Full design rationale lives in the claude.ai Project doc
`claude/sidebar-state-summaries-spec.md`; the essentials:

- **Two treatments, never a third.** 9 "always-on" groups (Timeline,
  Income, Retirement contributions, Pre-retirement healthcare, Household
  spending, Assets, Market assumptions, Housing, Retirement income &
  healthcare) always have a live, meaningful value — even at defaults — so
  they always show plain value text, no icon, e.g. `Retire 55 · plan to
  100`. 5 "hide-when-off" groups (Other loans, Bridge/part-time income,
  Additional income, Survivor planning, Withdrawal & tax strategy) are
  entirely optional features, so they show a `✓ <text>` in `--green` when
  on and a **completely empty string** — not the word "Off" — when off.
  Withdrawal & tax strategy has no single master flag (`guardrailsEnabled`
  OR `rothConvEnabled`/`meltdownEnabled` OR, Canada only,
  `pensionSplitEnabled` — off means all three are false), unlike the other
  four groups' one-checkbox gate.
- **Never render "Off."** This was a deliberate late change from the
  initial design (which had opt-in groups show a muted "Off" label): a
  first-time visitor who hasn't touched any advanced feature should see a
  sidebar that looks exactly as clean as it did before this feature
  existed, not five "Off" badges. A blank `.group-state` collapses to zero
  height, so a hide-when-off group's `<summary>` looks identical to a
  plain single-line title until something is actually turned on.
- **Markup**: `<summary>` went from a bare text node to
  `<summary><span class="group-summary-text"><span
  class="group-title">Timeline</span><span class="group-state"
  id="timelineGroupState"></span></span></summary>`. `.group summary` was
  already `display:flex;justify-content:space-between` to pin the `::after`
  chevron (`content:'▾'`, a pseudo-element, not a real DOM node) to the far
  right — wrapping title+state in one `.group-summary-text{display:flex;
  flex-direction:column}` flex child keeps that chevron positioning intact
  with no changes to the chevron CSS itself.
- **`renderGroupSummaries()`** is called from the top of `render()`, right
  next to `markDefaultFields()` — same cadence, same reasoning (always
  current, no dedicated call site to remember). It only does string
  formatting off already-live `state` (reusing `compact()` for money), no
  `simulate()` calls, so it needed no debouncing.
- **Field mapping deviations worth knowing**: Canada's "Retirement
  contributions" group has no account-type toggle or mega-backdoor
  equivalent (see "US vs. Canada" below), so its summary shows `X% RRSP ·
  Y% TFSA` instead of the US's `X% 401(k) · Traditional/Roth[, mega
  backdoor on]`. "Other loans" counts loans with a nonzero balance/
  principal and estimates the combined annual payment via the existing
  `mortgagePayment()` helper (× 12) rather than the more expensive
  `loanSchedules()`, since this is a display estimate, not a modeled cash
  flow. Pre-retirement healthcare premiums are stored per-paycheck but
  always converted to a `/mo` figure for display consistency, using
  `payFrequency`'s periods/year.
- **This is purely a display feature** — no changes to `ids`,
  `normalizeState()`, or scenario export shape. It's a `defaults` change
  (below) that's the actual behavior change; the summaries are read-only
  reflections of state that already existed.

## First-time defaults: five opt-in features flipped from on to off

Alongside the group summaries above, five feature-enable flags that
defaulted to `true` (with generic example data already populated) were
changed to `false`, because they were the real reason the sidebar looked
like a lot was already configured on a first visit — not just a display
problem the summaries alone could fix:

- US: `acaEnabled`, `ltcEnabled`, `bridgeEnabled`, `otherIncomeEnabled`,
  `otherLoansEnabled`.
- Canada: `ltcEnabled`, `pensionSplitEnabled`, `bridgeEnabled`,
  `otherIncomeEnabled`, `otherLoansEnabled`.

`survivorEnabled`, `guardrailsEnabled`, `rothConvEnabled`/
`meltdownEnabled`, and `megaBackdoor` were already `false` by default in
both files and were left untouched. Only the enable flags changed — the
dollar amounts/ages those features would use once re-enabled are still
present in `defaults`, so turning one back on (wizard Step 2 or the
sidebar) still shows sensible pre-filled numbers rather than zeros.
Verified before making this change that no test depends on the old
defaults: `tests/golden.js` sets `ltcEnabled` explicitly in the two
scenarios that use it (doesn't rely on the default), and no `test_*.js`
file references any of these ten flags.

This does change what the generic first-load example projection looks
like (no ACA subsidy, no bridge income, etc.) — intended, not a
regression: a simpler, core-only first impression was the explicit goal.

## Wizard close button (`#wizardXBtn`)

The wizard modal already closed on Escape and on a click outside the
modal (`wizardOverlay.addEventListener('click', ...)` checking
`e.target === wizardOverlay`), but Step 1 showed only a "Next" button —
`wizardBackBtn`/`wizardCloseBtn` are both `hidden` on step 1, so there was
no *visible* way to leave. Real-world consequence: someone who didn't want
to continue reached for the phone/browser back button, which — no history
entry was pushed for opening the modal — navigated away from the app
entirely to `index.html`, losing the whole planner rather than closing a
dialog. Fixed with a `✕` icon button (`#wizardXBtn`, `aria-label="Close"`),
absolutely positioned in the modal's top-right corner, visible on both
steps (not wired into the `wizardStep`-based show/hide logic that governs
Back/Next/Done), calling the exact same `wizardOverlay.classList.remove
('open')` the Escape/outside-click handlers already use. A third way out,
independent of the two-step Back/Next/Done flow.

## Mobile "Your assumptions" header overlapping the sidebar (another `overflow-x` sticky trap)

Real-world bug report: on mobile, the sticky "Your assumptions" panel-title
(and, underneath it, the search box) would render visually overlapping the
top of the first sidebar group (Scenarios), covering its text, both at the
top of the page (no scroll at all) and while scrolled. This is **the exact
same bug class already documented above** under "Plan status bar" →
"Sticky-stacking gotcha" (the `html,body{overflow-x:hidden}` fix), just
reproduced one level deeper, on `.panel` itself:

- `.panel`'s base rule sets `overflow-x:hidden` (for desktop, where it's a
  fixed-width sidebar column). The mobile media query overrides `position`,
  `max-height`, and `overflow-y` (to `static`/`none`/`visible`) but **left
  `overflow-x:hidden` untouched** — so on mobile, `.panel` had one axis
  explicitly `hidden` and the other explicitly `visible`. Per the same CSS
  quirk noted earlier (an element can't have one axis "not visible" and the
  other "visible" — the visible one gets silently promoted to `auto`),
  `.panel` became an unbounded-but-technically-scrolling container, which
  changes what "nearest scrolling ancestor" its sticky children
  (`.panel-title`, `.field-search-wrap`) resolve to for their `position:
  sticky` calculations. The visible symptom: both elements rendered
  offset **downward by their own sticky `top` value even with zero scroll
  and while not actually "stuck"** (confirmed with Playwright: forcing
  `.panel-title`/`.field-search-wrap` to `position:static`, or forcing
  `--mobile-sticky-h`/`--panel-title-h` to `0px`, or just setting `.panel`'s
  `overflow-x` to `clip` at runtime, all independently produced the
  correct, non-overlapping stack — isolating `overflow-x` as the actual
  cause, not the offset values or the elements' own CSS). Fixed by adding
  `overflow-x:clip` to `.panel`'s mobile override (`clip`, like the
  `html,body` fix, suppresses horizontal overflow without ever establishing
  a scroll container, unlike `hidden`/`scroll`/`auto`).
- **Separately**, `.field-search-wrap`'s sticky `top` was still a hardcoded
  desktop-only `53px` (correct there, where it just needs to clear
  `.panel-title`'s fixed `top:0` desktop position) with no mobile override
  at all — so once genuinely scrolled and stuck on mobile, it would stick
  53px from the viewport top regardless of how tall the Plan Status Bar +
  mobile tabs + panel-title stack actually was, overlapping them. Fixed by
  measuring `.panel-title`'s real height into a new `--panel-title-h` CSS
  var (in `syncPlanStatusOffsets()`, same measure-real-heights pattern as
  `--plan-status-h`/`--mobile-sticky-h`) and giving `.field-search-wrap` a
  mobile-only `top:calc(var(--mobile-sticky-h,0px) + var(--panel-title-h,0px))`
  rule, so it sticks directly below panel-title's actual rendered height
  instead of a stale hardcoded number.
- **Lesson for future sticky work in this file**: any element that is
  `position:sticky` needs its *entire* ancestor chain checked for a mixed
  `overflow-x:hidden`/`overflow-y:visible` (or vice versa) pairing, not
  just `html,body` — the same quirk can reproduce one level down on any
  container between the sticky element and the viewport. When adding a new
  sticky element or a new scrollable/clipped container, verify with a real
  scroll gesture and a zero-scroll screenshot both (this bug was visible
  even before any scrolling happened, which the existing sticky testing
  guidance below didn't explicitly call out).

## Scroll position lost when toggling a field-visibility checkbox

Real-world bug report: checking/unchecking a sidebar checkbox that shows or
hides other fields — `singlePerson` was the reported case, which hides
every `data-partner-b` field across several groups at once, but the same
applies to any opt-in checkbox (ACA, LTC, bridge, other income, other
loans, survivor, guardrails, Roth conversion/RRSP meltdown, mega backdoor)
— would immediately reflow the sidebar's height, jumping whatever the
person was looking at out from under them with no way to find their place
again.

Fixed generically, once, rather than per-checkbox: a single `change`
listener on `document`, registered with `capture:true` so it fires before
the specific checkbox's own `change` listener runs the actual show/hide,
records `event.target.getBoundingClientRect().top` for any checkbox/radio/
`<select>` inside `.panel` right before the mutation happens. Two
`requestAnimationFrame` callbacks later (letting the layout settle), it
re-measures the same element and scrolls whichever container actually
scrolls — `window` on mobile (`.panel` is `position:static` there) or
`.panel`'s own internal scroll on desktop — by the resulting delta. This
keeps the toggled control itself pinned at the same viewport position
across the reflow, which by construction also keeps everything below it
(wherever the person's eyes actually were) visually stable, without
needing to special-case `singlePerson` or any other individual field. New
checkboxes/selects that show/hide fields need no additional wiring — this
listener is delegated and field-agnostic.

## "Estimated" field badges + dashboard rollup + guided review (`.estimate-badge`, `state.dismissedEstimates`)

Full design spec lives in the claude.ai Project doc
`claude/estimated-fields-rollup-spec.md`. This sits on top of the existing
`markDefaultFields()`/`.is-default` dot (see "Default-value field marker"
above) rather than replacing it — the dot still covers every `ids` field
still at default, including generic modeling assumptions (return rate,
inflation, life expectancy) that are fine left alone for most people. This
feature adds a second, narrower layer only for fields that are personal
facts only the user can supply.

- **`ESTIMATE_ALWAYS_IDS`** — the `ids`-array fields that are always
  counted once still at default (ages, income, balances, mortgage terms,
  Social Security/CPP+OAS, etc.). **`ESTIMATE_GATED_GROUPS`** — fields that
  only count while their opt-in feature is currently on (mega backdoor,
  bridge income, survivor planning, Roth conversion ladder/RRSP meltdown,
  LTC, rent-then-buy, the US `marryLater` transition), same reasoning as
  the sidebar's hide-when-off group summaries. `isEstimateCountable(id)` /
  `computeCountedEstimateIds()` are the single source of truth for both the
  badges and the rollup count — never duplicate this classification logic
  at a second call site.
- **`state.dismissedEstimates`** — an array of field ids the person has
  explicitly said "this looks right, leave it," added to `defaults` as
  `[]` and guarded in `normalizeState()` exactly like `loans`/other array
  fields. It's real `state`, so it persists through the existing
  autosave/scenario export/import machinery automatically — no special
  plumbing needed there. The generic `ids.forEach(...)` input listener
  splices a field's id back out of `dismissedEstimates` on any real edit
  (regardless of the new value), so a dismissal only covers the specific
  value the person looked at, not the field forever.
- **`renderEstimateBadges()`** extends the `markDefaultFields()` idiom:
  for each counted field it ensures a `.estimate-badge` (amber pill, with
  a nested `.estimate-dismiss ✓` button) exists right after the field's
  `<label>` text; otherwise it removes one if present. `#estimatedRollupBanner`
  (styled like `.plan-headline`/`.shortfall-banner`) shows the live count
  and hides entirely at zero — computed in the same `render()` pass, right
  after `markDefaultFields()`/`renderGroupSummaries()`, from the same
  `computeCountedEstimateIds()` call that feeds the badges.
- **Contrast**: `--amber` (`#d97706` light / `#f0a949` dark) reads fine as
  a solid dot, but the badge's *text*, sitting on `rgba(217,119,6,.12)`
  amber-tinted background, only cleared ~2.7:1 in light mode against that
  blended background — well under WCAG AA. Added `--amber-text` (`#9a5209`
  light, ≈5.2:1; reuses the existing `--amber` in dark mode, already
  ≈7:1+) for the badge text and the "Review →" button specifically. Any
  future badge/pill using a tinted `--amber` background should use
  `--amber-text` for its foreground, not `--amber` directly — the dot's
  own contrast math (a solid small glyph, not text-on-tint) doesn't carry
  over to a text label on a tinted fill.
- **Guided "Review →" navigation** (`jumpToEstimateField()`,
  `reviewingFieldId`): clicking `#reviewEstimatesBtn` finds the first
  counted field in `ids` order, switches to the mobile Inputs tab if
  needed, opens its `<details class="group">` if closed, scrolls to it,
  applies the existing `.flash-highlight` treatment, and focuses it.
  `reviewingFieldId` tracks which field is being reviewed; every
  `renderEstimatedRollup()` call (i.e. every `render()`) checks whether
  that field dropped out of the counted set (edited away from default, or
  dismissed) and, if so, immediately jumps to whatever's now first — so
  reviewing reads as one continuous flow, not a click-per-field chore.
  Clicking "Review →" again later always resumes at whatever's currently
  first, since it never tries to remember where a previous review left
  off.
- **Gotcha: a button nested inside a `<label for="...">` steals focus
  back via the browser's native label-activation behavior.** The
  `.estimate-dismiss` button lives inside the field's own `<label>` (so it
  visually sits right next to the field name). Clicking it fires our own
  JS (which may synchronously move focus to a *different* field, e.g.
  during Review-mode auto-advance) — but afterward, the browser still runs
  its own default action for a click landing inside a `<label>`: activate/
  focus the label's associated control. That default action fires *after*
  all click listeners finish, so it silently overwrites whatever focus our
  own code just set, snapping focus back to the very field being
  dismissed. Symptom looked exactly like "auto-advance isn't working" —
  `jumpToEstimateField()` was demonstrably being called with the right
  next id (confirmed by instrumenting `HTMLElement.prototype.focus` in a
  Playwright script), yet `document.activeElement` a moment later was back
  on the original field regardless. Fixed with `e.preventDefault()` at the
  top of the `.estimate-dismiss` click handler, which suppresses the
  label's default action without needing to stop propagation or restructure
  the markup. Any future interactive control nested inside a field's
  `<label>` (rather than as a sibling) needs the same guard if it does
  anything with focus itself.

### Round 2: guided-review scroll position, mobile sticky footprint, condensed spending descriptor

Real-world feedback after using the feature on a phone, all fixed together:

- **`block:'center'` pushed a field's own `<small>` descriptor off the
  bottom of the screen.** Centering the *input* vertically means anything
  below it — including a multi-line descriptor, which is exactly the part
  someone reviewing an unfamiliar field most needs to read — gets pushed
  toward (or past) the bottom edge. `jumpToEstimateField()` no longer uses
  `scrollIntoView`'s `block` option at all; it computes the scroll delta
  itself (`rect.top - viewportHeight * 0.3`) so the field lands about 30%
  down the visible viewport instead of dead-center, leaving most of the
  screen free below it. Done via `window.scrollBy`/`.panel.scrollBy`
  (mobile scrolls `window`, desktop scrolls `.panel`'s own internal
  scroll — same split `syncPanelMaxHeight()` already uses), inside a
  `requestAnimationFrame` so the preceding `group.open = true` and
  `setMobileView('inputs')` calls' layout changes have settled before the
  target rect is measured. `el.focus({ preventScroll: true })` avoids the
  browser's own auto-scroll-into-view fighting with this.
- **"Review only ever visits number-box fields, not sliders" turned out to
  be a false read of a real symptom**: range fields *were* being visited
  (confirmed by instrumenting the click sequence directly) — a slider's
  native focus ring is just far less noticeable than a text input's, so
  landing on one read as "did nothing." No code change needed for
  targeting; the repositioning fix above (steadier landing spot, less
  scroll motion to parse) plus the existing `.flash-highlight` box-shadow
  makes it much more obvious when the target is a `.range-field`.
- **"Your assumptions" panel title no longer sticks on mobile.** It used
  to pin itself (via `position:sticky`) right below the Plan Status Bar +
  mobile-tabs stack, permanently eating vertical space for the rest of the
  Inputs scroll. The mobile override now sets `.panel-title{position:
  static}` — it scrolls away normally like any other content — while
  `.field-search-wrap` (previously stuck just *below* the title) takes over
  the sticky slot directly beneath the tabs (`top:var(--mobile-sticky-h,
  0px)`, no longer adding `--panel-title-h` on top of it), so the search
  box is still always reachable without the title's dead space. The
  `--panel-title-h` CSS var that measured the title's height is now
  unused (harmless — `syncPlanStatusOffsets()` still sets it) but nothing
  reads it anymore; a future cleanup could drop that measurement, but it
  wasn't worth the risk of touching working sticky-offset code for this
  pass.
- **Plan Status Bar shrunk on mobile**: `padding:12px 16px` → `9px 14px`,
  bottom `margin:16px` → `10px`, and `.plan-status-text`'s mobile font-size
  dropped to `.82rem` (from the shared `.92rem`) with `line-height:1.35` —
  the summary line still wraps onto 2 lines on a narrow phone (per the
  "Plan status bar" section above) but takes noticeably less vertical
  space doing it. Desktop's single-line ellipsis sizing is untouched.
- **Annual household spending's `<small>` descriptor condensed**, in both
  files: it used to spell out a long parenthetical list of included items
  (a full paragraph) before finally getting to what it excludes. Rewritten
  to lead with a short "everyday costs" summary and a **bolded "Excludes:"**
  clause naming the big-ticket things tracked elsewhere (housing, health/
  LTC premiums, retirement saving) — the part someone skimming actually
  needs, since the included-items list is mostly self-evident ("groceries,
  dining, utilities...") while what's *excluded* is the part that avoids
  double-counting. Canada's version keeps its extra sentence about
  provincial healthcare being universal (not itself an "excludes" item,
  just a clarifying note), unchanged in substance, just shortened
  alongside the rest.

### Round 3: further shrinking the Plan Status Bar, and an explicit "Next" for the estimated-fields review

More real-world mobile feedback, after round 2 above still left the bar
taller than it needed to be:

- **The chevron/pulse column was consuming its own full-width row.** Round
  2 kept `.plan-status-right` (the "Updated just now" pulse + the `▾`
  expand chevron) as a flex sibling of `.plan-status-text`, with
  `flex:1 1 100%` forcing the text onto its own line so the right column
  dropped to a second line, right-aligned. That second line's height (plus
  its own `margin-top`) was pure overhead — the chevron is a few pixels of
  content sharing a whole row. Fixed by taking `.plan-status-right` out of
  the flex flow entirely: `.plan-status-bar{position:relative}` and
  `.plan-status-right{position:absolute;top:8px;right:10px}`, with
  `.plan-status-bar`'s mobile padding widened on the right
  (`8px 34px 8px 14px`) so wrapped text never runs under the corner icon.
  `.plan-status-text` drops `flex:1 1 100%` (no longer needed — it's the
  only flex child left) in favor of a plain `width:100%`. Bar height on a
  2-line summary went from ~89px to ~51px. Font-size trimmed further too
  (`.82rem`→`.8rem`, `line-height` `1.35`→`1.3`) and bottom margin
  `10px`→`8px`.
- **An explicit "Next →" for the estimated-fields guided review.** The
  original design only auto-advanced past a field once it was edited or
  dismissed (see the "Guided 'Review →' navigation" note above) — there was
  no way to just look at a field and move on without doing either. The
  button (`#reviewEstimatesBtn`) now tracks two states: **"Review →"**
  before a review is in progress (or after the field it was on has left
  the counted set some other way), which jumps to the first counted field;
  and **"Next →"** once `reviewingFieldId` is set to a field that's *still*
  counted, which advances to whichever counted field comes after it in
  `ids` order (wrapping to the start past the last one) — a plain "skip
  this one for now" rather than requiring an edit or a dismiss first.
  `renderEstimatedRollup()` sets the button's label every time it runs (so
  it's always in sync after a real edit/dismiss triggers `render()`), but
  a **plain navigation click changes no state**, so nothing else would
  otherwise trigger a `render()` to flip the label — the click handler
  calls `renderEstimatedRollup(computeCountedEstimateIds())` itself right
  after `jumpToEstimateField()`, purely to refresh the label immediately.
  This label-refresh call is safe to make unconditionally: it recomputes
  the same already-cheap counted-set/badge logic `render()` always runs,
  and since the field just jumped *to* is by construction still in the
  counted set, the auto-advance check inside it never double-jumps.

### Round 4: floating review nav, dismiss-on-Next, badge tap-target clarity, status-bar overlap

A fourth round of real-mobile feedback, all fixed together:

- **Bug: "Review"/"Next" appeared to not switch to the Inputs tab.**
  `jumpToEstimateField()` did (and still does) call `setMobileView('inputs')`
  correctly — confirmed with Playwright that the very first click switches
  the tab fine. The real bug was one level up: `#reviewEstimatesBtn` lives
  inside `#estimatedRollupBanner`, which is part of `.content` — the
  Dashboard-tab-only half of the page on mobile. The moment
  `jumpToEstimateField()` switches to Inputs, `.content` (and the button
  the person just tapped) becomes `display:none`, so there is no way to
  tap "Next" again without first switching back to Dashboard by hand. From
  the outside this reads exactly like "review doesn't follow me to the
  input screen" — confirmed empirically: a Playwright loop that clicked
  `#reviewEstimatesBtn` a second time timed out because Playwright
  correctly refused to click a now-hidden element, the same thing a finger
  can't do on a real phone either.
  - **Fix**: a small floating pill (`#reviewNav`, `position:fixed`, bottom
    center, `z-index:40`) with its own "N fields left" count and a
    "Next →"/"Done ✓" button, plus a "✕" to exit the review. It's a
    sibling of `#undoToast` near the end of `<body>` (not inside
    `.content` or `.panel`), so it stays reachable regardless of which
    mobile tab is showing or how wide the viewport is. `syncReviewNav()`
    shows/hides and relabels it from the same `reviewingFieldId`/
    `computeCountedEstimateIds()` state the main banner button already
    uses, called from the end of `renderEstimatedRollup()` (single call
    site, same cadence as everything else in that function).
  - Both the banner's `#reviewEstimatesBtn` and the floating nav's
    `#reviewNavNext` now call the exact same `advanceReview()` function —
    two entry points, one action, no duplicated logic to keep in sync.
- **Behavior change: "Next" now dismisses the field it's leaving, not just
  skips past it.** Previously "Next" only advanced the guided-review
  cursor, leaving the field it left still counted/badged — a person had to
  separately tap the field's own ✓ to actually clear it. `advanceReview()`
  now calls the same `dismissEstimateField(id)` helper the per-field badge
  button uses (factored out of the old inline dismiss-click-handler body
  specifically so there's one push-to-`dismissedEstimates`-and-persist
  code path, not two) whenever it's leaving a still-counted field, then
  calls the full `render()` — whose existing auto-advance logic inside
  `renderEstimatedRollup()` notices `reviewingFieldId` just dropped out of
  the counted set and jumps to whatever's next *on its own*, so
  `advanceReview()` doesn't need to compute or jump to the next id itself
  in that branch. The very first click of a review (nothing dismissed yet,
  nothing to "leave") still just jumps to the first counted field without
  dismissing anything — there's nothing to confirm until the person has
  actually looked at one.
- **Badge tap-target clarity**: "Estimated ✓" used to render as one
  visually uniform pill, which read as if the whole pill (including the
  word "Estimated") might be what removes the field from the list, when
  only the small ✓ actually does. Split into a plain, non-interactive
  `<span class="estimate-badge-label">Estimated</span>` (`cursor:default`)
  followed by a visually distinct `.estimate-dismiss` — now its own filled
  circle (tinted background + border, `width/height:20px`, up from a bare
  16×16 text glyph with no background) so it unambiguously reads as a
  separate, tappable control rather than part of the label text. Kept the
  existing `aria-label` and added a matching `title` for hover/screen
  readers.
- **Highlight duration**: `jumpToEstimateField()`'s `.flash-highlight` on
  the landed field used to clear after 1.2s — often before the smooth
  scroll had even finished settling, so by the time someone actually
  looked at the field the highlight was already gone. Bumped to 2.6s. This
  is scoped to the guided-review jump only; the Plan Status Bar's
  `.metrics.flash-highlight` and the decision-question answer's own flash
  are unrelated call sites and were left at their existing durations.
- **Plan Status Bar: "Updated just now" overlapping the first line of
  wrapped text.** Round 3's fix took `.plan-status-right` (the pulse text +
  chevron) out of flex flow via `position:absolute;top:8px;right:10px` so
  it wouldn't force its own row — but that assumed the pulse's *rendered
  width* would fit inside the 34px of reserved right-padding, when
  "Updated just now" is really more like 110–120px wide. Whenever the main
  summary line wraps to 2 lines, the wide pulse text — anchored at a fixed
  `top:8px`, i.e. vertically aligned with line 1 — visually spilled left
  over line 1's own text rather than staying confined to the corner.
  - **Fix**: stopped trying to reserve horizontal space for the pulse text
    at all. `.plan-status-chevron` (a single glyph, genuinely small) is now
    the only thing absolutely positioned in the corner
    (`padding-right` trimmed 34px→30px accordingly, just enough for the
    chevron). `.plan-status-updated` moved out of the absolutely-positioned
    group entirely and back into normal document flow as its own
    full-width, right-aligned block *below* `.plan-status-text` — i.e.
    literally "on the 2nd line," per the request. `.plan-status-right`
    itself is set to `display:contents` on mobile so its two children
    (`.plan-status-updated`, `.plan-status-chevron`) participate in the
    parent's box model directly, without needing to change the HTML
    structure or the JS, which both still reference `#planStatusUpdated`/
    `.plan-status-chevron` by id/class regardless of DOM nesting.
  - Naively putting `.plan-status-updated` in normal flow would have
    permanently reserved an extra line of height on the bar (opacity:0
    still occupies box space) — exactly the regression round 3 was fixing.
    Avoided with `max-height:0;overflow:hidden` by default and
    `.show{max-height:18px;margin-top:3px}` — collapses to zero height
    for the ~97% of the time nothing was just updated, and only briefly
    grows for the 3s pulse window. `.plan-status-bar` switched from
    `display:flex` to plain `display:block` on mobile to make this
    block-stacking behavior the natural one, rather than fighting flex's
    row layout; desktop's single-line flex layout (where wrapping never
    happens and the old absolute-positioning trick was never actually a
    problem) is untouched.
  - Verified geometrically with Playwright (`getBoundingClientRect()` on
    `#planStatusText` vs `#planStatusUpdated` with `.show` forced on): the
    pulse's `top` now sits below the text block's `bottom` with no
    vertical overlap, confirmed at a width where the summary wraps to 2
    lines.
- **Persistence across scenario Load/import — verified, no code change
  needed.** `state.dismissedEstimates` already flows through the single
  `normalizeState()` choke point used by every load path — boot-time
  autosave restore, `loadScenario()` (the "Load" button on a saved
  scenario), and `importScenarioFile()` (both of which call
  `normalizeState(rawState)` before pushing onto `scenarios`, per the
  existing comment already in that code). Verified concretely with
  Playwright rather than trusting that comment alone: dismissed field A,
  saved a scenario, dismissed a *different* field B (simulating further
  edits made after the save), then clicked "Load" on the saved scenario —
  field A came back dismissed (no badge) and field B's badge reappeared
  (its post-save dismissal was correctly discarded, since it was never
  part of the loaded snapshot). A second check confirmed a real full page
  reload (not just a JS state swap) also preserves a dismissal via
  `localStorage`. No `normalizeState()`/scenario-shape change was needed —
  this round only added verification.

All fixes verified with `npm test`, a syntax check of both files, and
Playwright (both files, light+dark, 390×844 mobile): no horizontal
overflow after opening a review, the floating nav stays visible and
clickable across repeated "Next" clicks without ever needing to
manually flip back to the Dashboard tab, "Next" measurably decrements the
estimated-fields count each click, and the status-bar pulse no longer
overlaps wrapped summary text.

### Round 5: mobile Inputs-tab fields visibly "peeking" above the sticky search box mid-scroll

Real bug report, screenshot showed a slider handle and track appearing
briefly in a gap between the sticky Inputs/Dashboard tab switcher and the
sticky search box while scrolling the Inputs tab on mobile — described as
"a gap where you can see input fields, it is distracting."

- **Root cause, found by instrumenting real scroll positions (not just a
  before/after screenshot)**: `.mobile-tabs` and `.field-search-wrap` are
  two *independently* `position:sticky` elements, and — since round 2 —
  `.panel-title` ("Your assumptions") sits between them in the DOM as a
  plain `position:static` element that scrolls away normally. A sticky
  element only engages once the page has scrolled past *its own* natural
  document offset minus its own `top` value — and because `.mobile-tabs`
  sits much higher up the page than `.panel-title`/`.field-search-wrap`
  (which only start once `.panel` itself begins, well below `.workspace`'s
  first child), `.mobile-tabs` locks into its stuck position *long before*
  `.panel-title` has scrolled up out of the way. For the whole scroll
  distance in between, `.mobile-tabs` renders pinned to the viewport while
  `.panel-title` — and, if it's short, whatever real field sits right below
  it in `.panel` — is still scrolling normally through the now-uncovered
  band directly beneath the pinned tabs bar. Confirmed by scripting
  `window.scrollTo` in fixed steps across the whole transition and reading
  `getBoundingClientRect()` at each step (not just eyeballing a couple of
  scroll positions): the gap was as large as 85px and directly tracked
  `.panel-title`'s own un-stuck position for a good chunk of the scroll
  range, exactly matching the screenshot.
  - **Fix**: made `.panel-title` `position:sticky` again on mobile (round 2
    had deliberately made it `static` to reclaim permanent vertical space —
    that trade-off is superseded here by closing this bug), pinned directly
    below `.mobile-tabs` at `top:var(--mobile-sticky-h,0px)`. To avoid
    reintroducing round 2's "permanently eats space" complaint, it's now
    much more compact: padding trimmed to `9px 20px 7px`, and the "2026
    starting dollars" subtitle `<span>` is hidden on mobile entirely
    (`.panel-title span{display:none}`) — "Your assumptions" alone is
    enough context once it's a small permanent header rather than a
    full two-line block.
  - `.field-search-wrap`'s own sticky `top` moved from `var(--mobile-sticky-h,0px)`
    to `calc(var(--mobile-sticky-h,0px) + var(--panel-title-h,0px))` so it
    stacks directly below the now-sticky title instead of overlapping it.
    `--panel-title-h` already existed as a CSS var (`syncPlanStatusOffsets()`
    already measured `panelTitle.offsetHeight` into it, left over from
    before round 2 removed the code path that read it) — reviving its
    *consumer* was all that was needed here, no new measurement code.
  - **A second, independent bug surfaced while verifying this fix**:
    `--panel-title-h` measured `0px` even after the CSS change above,
    because `.panel` (and the `.panel-title` inside it) is `display:none`
    while the Dashboard tab is active — the mobile default — so the
    boot-time `syncPlanStatusOffsets()` call measures `offsetHeight` on a
    hidden element and gets 0, and nothing ever re-measured it afterward.
    `setMobileView('inputs')` — which is exactly the moment `.panel-title`
    *becomes* visible and therefore first becomes measurable — now calls
    `syncPlanStatusOffsets()` itself. Without this, `--panel-title-h` would
    stay frozen at 0 (silently reopening the same class of gap) until some
    unrelated edit happened to trigger a full `render()` first.
  - A small residual (~37px, matching `.workspace`'s own grid `gap` plus
    `.mobile-tabs`' own `margin-bottom`) transition window still exists
    between `.mobile-tabs` and `.panel-title` engaging their own stickiness
    a few pixels of scroll apart — but since nothing except `.panel`'s own
    plain card-colored background sits in that band (no field content,
    unlike the original bug), it reads as a harmless sliver of the same
    background color rather than a distracting content peek. Confirmed
    with a screenshot at the exact scroll offset where the old bug was
    worst — no field or slider visible, just the tabs, compact title, and
    search box in a clean stack.
- Verified with `npm test`, a syntax check of both files, and Playwright:
  a full stepped scroll (0 to 700px in 8px increments) through the Inputs
  tab on both files, both themes, with no horizontal overflow at any point;
  the estimated-fields guided-review flow (round 4) re-verified working
  end-to-end after this change, since it also depends on the mobile Inputs
  layout.

### Round 6: drop the "assumptions" title entirely on mobile, add a header-minimize toggle

Real-world feedback after round 5 shipped: "The summary ribbon is still
stuck to the top and not moving when scrolling. also with the assumptions
ribbon now visible all the time, it creates very little space to see the
field you are editing, especially when the number pad is open. could we
just get rid of the 'assumptions' ribbon? ... and could we add an option to
minimize the ribbons that are stuck at the top (not the summary ribbon, but
the search and input/dashboard ribbon)."

- **First pass on "the summary ribbon isn't there" was wrong — investigate,
  don't just test the literal words.** The first read of "still stuck to
  the top and not moving when scrolling" was that the user wanted the Plan
  Status Bar to stop being sticky; testing showed `#planStatusBar`'s mobile
  override was `position:relative;top:0` (not sticky) since round 3/4, so
  that first pass concluded there was nothing to fix and the report was
  probably a stale cached copy of the file. That was backwards: a follow-up
  screenshot after this "fix" shipped showed the status bar simply **absent**
  once scrolled — "stuck... not moving when scrolling" meant it stays
  behind at its original document position while everything sticky moves
  with the viewport, i.e. the opposite of what "stuck" usually means for a
  navbar. The tell that should have caught this sooner: `.mobile-tabs`'
  own sticky `top` is `calc(var(--plan-status-h,0px) + 10px)` — that
  formula only makes sense if something sticky is meant to occupy
  `--plan-status-h` worth of space above it. Every other measurement in
  this sticky stack (`--mobile-sticky-h`, the mobile-header-toggle's fixed
  `top`, `.panel`'s desktop sticky offset) was already built assuming the
  status bar is sticky. `position:relative` on mobile was a leftover from
  an earlier fix that needed *a* positioned ancestor for
  `.plan-status-chevron{position:absolute}` to anchor to, and used
  `relative` without noticing it clobbers `sticky` (they're mutually
  exclusive values of the same `position` property) — `position:sticky`
  serves exactly the same containing-block purpose for an absolutely
  positioned child, so switching back to it cost nothing.
  - **Fix**: `.plan-status-bar{top:0;position:relative;...}` → `top:0;
    position:sticky;...}` on mobile (both files). Left every other
    property (padding, margin, `display:block`) untouched.
  - **A second, more interesting bug surfaced immediately during
    verification**: with the bar now sticky, `.mobile-tabs` rendered
    overlapping its bottom edge by ~19px once both were stuck (`tabsTop:61`
    vs. `barBottom:70` — confirmed with a step-by-step real-scroll trace,
    not just an overflow check). Root cause: `--plan-status-h` was frozen
    at the bar's height from *before* the historical-success-rate clause
    was appended (`51px`, one line) rather than its real settled height
    once that clause pushes the summary onto a second line and lets the
    "Updated just now" pulse animate in (`70px`). `syncPlanStatusOffsets()`
    reads `bar.offsetHeight` synchronously right when `renderPlanStatusBar()`
    sets the new text and adds `.plan-status-updated`'s `.show` class — but
    on mobile, `.show` animates `max-height`/`margin-top` in over `.3s`
    (see its CSS) rather than jumping instantly, so that synchronous read
    catches the *pre-transition* height and never gets corrected once the
    animation actually finishes growing the bar. Nothing else re-measures
    afterward, so `--plan-status-h` (and everything downstream:
    `--mobile-sticky-h`, `.mobile-tabs`' sticky `top`) stayed wrong for as
    long as that render's text was current — which in practice is most of
    the time, since the historical-rate clause and its arrival pulse are
    normal, not edge cases.
  - **Fix**: schedule a second `syncPlanStatusOffsets()` call `320ms`
    after `.show` is added (past its `.3s` transition) and again after it's
    removed 3 seconds later (the pulse shrinking back down is the same
    animated-height problem in reverse). Confirmed with the same
    step-by-step scroll trace: `--plan-status-h` now settles to the bar's
    true `70px`, and `.mobile-tabs`/`.field-search-wrap` stack flush below
    it with no overlap and no gap (`barBottom:70` → `tabsTop:80` →
    `tabsBottom:130` → `searchTop:130`).
  - **Lesson for future sticky-stack work here**: when a JS height
    measurement feeds a sticky `top` offset, check every CSS transition on
    the measured element (and its children) for anything that changes
    layout-affecting properties (`max-height`, `margin`, `padding`,
    `height` — not just `opacity`/`transform`, which don't affect layout).
    A transition means the synchronous read at "the moment content
    changed" and the element's true settled state are two different
    numbers, and only one of them is usually being measured.
- **`.panel-title` ("Your assumptions") removed entirely on mobile**, going
  further than round 5's "keep it sticky but compact" — `.panel-title{
  display:none}` under `@media(max-width:820px)`, full stop. Rationale
  (the user's own): which tab you're on already reads as "Inputs" from the
  `.mobile-tabs` switcher itself, so a second "Your assumptions" header
  saying the same thing in different words was pure overhead, worst of all
  while the on-screen keyboard is open and every pixel of vertical space
  actually matters. This is a strictly better fix for round 5's original
  peeking-fields bug too, not just a space-reclaiming trade-off: with
  `.panel-title` gone, `.field-search-wrap` goes back to being the very
  first thing below `.mobile-tabs`, and its sticky `top` reverts to plain
  `var(--mobile-sticky-h,0px)` (dropping the `+ var(--panel-title-h,0px)`
  term round 5 added) — since there's no element left in the DOM to leave
  a "dead zone" gap for, the underlying bug class round 5 fixed doesn't
  have anywhere to reopen. `--panel-title-h` is still measured in
  `syncPlanStatusOffsets()` (harmless — reads `0` for a `display:none`
  element) but nothing reads it as an input to another `top` anymore;
  not worth ripping out for the sake of a no-op line. Desktop's
  `.panel-title` (sticky, full padding, "2026 starting dollars" subtitle
  visible) is completely untouched — this is a mobile-only override, same
  scoping as every other `@media(max-width:820px)` rule in this section.
- **New: a "minimize sticky header" toggle for the tabs+search stack only.**
  A small circular button (`#mobileHeaderToggle`, `︿`/`⌄`), `position:fixed`
  in the top-right corner just below the Plan Status Bar, added as a
  sibling of `.mobile-tabs` inside `#workspace` (base/desktop rule:
  `display:none`, same as `.mobile-tabs` itself). Tapping it toggles
  `body.mobile-header-collapsed`, and a single mobile-only rule —
  `body.mobile-header-collapsed .mobile-tabs,body.mobile-header-collapsed
  .field-search-wrap{display:none}` — hides both the Inputs/Dashboard
  switcher and the search box together. The Plan Status Bar is
  deliberately excluded, per the user's explicit "not the summary ribbon"
  — that one stays exactly as-is; this toggle only ever touches
  navigation/search chrome.
  - Using `position:fixed` (not `sticky`, and not nested inside either
    element it controls) means the toggle needs no sticky-offset math of
    its own and stays reachable regardless of collapsed state — there's
    no "how do I get back" dead end once collapsed, unlike fully removing
    a control would be.
  - This is a pure display toggle, not `state` — same reasoning as
    `logScale`/`chartView`/the mobile tab view itself: none of those
    persist across a reload either, and this doesn't need to.
  - While collapsed, `.mobile-tabs`' `offsetHeight` reads `0`
    (`display:none`), which would leave `--mobile-sticky-h` stale for
    `.field-search-wrap`'s sticky `top` if nothing re-measured it on
    re-expand — the toggle's click handler calls `syncPlanStatusOffsets()`
    itself on every click (collapse or expand) rather than only wiring it
    into the expand path, since it's cheap and one code path is simpler
    to reason about than two.
  - Collapsing hides `.mobile-tabs` entirely, including while on the
    Inputs tab — there's no way to tap over to Dashboard until it's
    re-expanded. This was a deliberate simplicity trade-off (one shared
    collapse state for both elements, matching the user's own framing of
    them as one thing to minimize) rather than trying to preserve
    Dashboard-switching some other way while collapsed.
- Verified with `npm test`, a syntax check of both files, and Playwright
  (both files): `.panel-title` computes to `display:none` on the mobile
  Inputs tab; no horizontal overflow on the Inputs tab in either
  light/dark theme; clicking `#mobileHeaderToggle` hides both `.mobile-tabs`
  and `.field-search-wrap` and flips the button's `aria-label` to "Show
  tabs and search"; clicking it again restores both to `display:flex`; a
  full 0–600px scroll sweep after collapsing shows no overflow; and the
  round-4 guided-review flow (`#reviewEstimatesBtn` → repeated
  `#reviewNavNext` clicks) still keeps `data-mobile-view` on `'inputs'`
  and the floating `#reviewNav` visible throughout, unaffected by the new
  toggle's presence.

## Mobile bug: a slider drag re-opens the keyboard on a field you already backed out of

Real-world bug report: focus a money field (opens the on-screen number pad),
press the phone's back button to dismiss the keyboard (Android's back
button hides the keyboard without blurring the underlying field — it stays
`document.activeElement`), then drag an unrelated slider elsewhere on the
page — and the number pad reopens on the original field.

- **Root cause**: several `ids`-array fields have clamping side effects on
  other fields (age vs. life expectancy, buy-down % vs. mortgage math,
  etc.), so their `input` listener calls `syncControls()` after updating
  `state` — see the hardcoded list (`ageA`, `ageB`, `lifeExpectancyA/B`,
  `retireAgeA/B`, `incomeA/B`, `cashReserve`, `extraPrincipal`,
  `buyDownPct`, `buyClosingPct`, `buyExtraPrincipal`) right before the
  `syncControls()` call in the generic `ids.forEach` listener — several of
  these (`retireAgeA/B`, `extraPrincipal`, `buyDownPct`, `buyClosingPct`)
  are sliders. `syncControls()` used to unconditionally do
  `el.value = state[id]` for **every** `ids` field, and its trailing
  `refreshMoneyPreviews()` call unconditionally re-ran `attachMoneyPreview`'s
  `reformat(null)` on every money field too — both blind writes, touching
  whatever field is currently focused even when its value hasn't changed.
  Programmatically setting `.value` on a still-focused input, even to an
  identical string, is exactly the kind of DOM mutation that makes some
  mobile browsers re-show the on-screen keyboard for it — which is why a
  slider drag having nothing to do with the money field would wake it back
  up. Confirmed by instrumenting the native `value` setter with a counter:
  before the fix, dragging `retireAgeA` fired the setter on a still-focused,
  *unrelated*, unchanged `spending` field twice (once from each call site);
  after the fix, zero times. (The actual "keyboard reopens" symptom itself
  is a mobile-only browser behavior that doesn't reproduce in headless
  desktop Chromium, so this write-count check — not a visible keyboard — is
  what verifies the fix.)
- **Fix, two call sites**:
  1. `syncControls()`'s `ids.forEach` loop now skips the write when the
     field is `document.activeElement` *and* its current numeric value
     (stripping `$`/commas the same way every other money-field read site
     does) already equals `state[id]`.
  2. `attachMoneyPreview`'s `reformat()` now skips the write whenever the
     field already shows the correctly-formatted target string — a general
     no-op guard, not focus-specific, since re-running `refreshMoneyPreviews()`
     (from `syncControls()`, or from any of the four dynamic
     loan/tier/income-source/one-time-income `render*Fields()` rebuilds) is
     routine, not just something that happens while a field is focused.
  Neither guard weakens the fields' actual job: Reset/Load/import/wizard-done
  still overwrite every field, since those calls are always changing the
  value to something different; live typing still reformats on every
  keystroke, since a freshly-inserted raw character essentially never
  already equals the fully-formatted target string.
- **Verified**: `npm test`; a syntax check of both files; typing into a
  money field still live-formats correctly (`$60,000` → `$600,005` after
  appending "5"); and the value-setter instrumentation above, both files.

### Follow-up: the fix above wasn't the whole story — dynamic-list fields were the real trigger

Real-world feedback after the fix above shipped: "The sliders are still
reverting back to having the number pad open and moving the screen back to
the field that has the text cursor." The `syncControls()`/`attachMoneyPreview`
guards were correct as far as they went, but they only covered the
top-level `ids`-array fields (static elements that live in the DOM
permanently and just get their `.value` written). They said nothing about
the four **dynamic list** render functions — `renderLoanFields()`,
`renderSpendingTierFields()`, `renderIncomeSourceFields()`,
`renderOneTimeIncomeFields()` — which is where a person is actually likely
to have "a field with the text cursor in it": loan balances, spending-tier
amounts, income-source amounts, one-time-income amounts are exactly the
kind of per-row money field someone would be mid-edit on.

- **Root cause, much more severe than the previous fix's**: all four
  `render*Fields()` functions unconditionally did
  `container.innerHTML = state.X.map(...).join('')` — a full destroy-and-
  recreate of every row's DOM — on *every single call*, including from
  their own field's own `input` listener (`state.incomeSources[i].amount =
  ...; render(); saveInputs();`). `render()` calls `syncContributionControls()`,
  which unconditionally calls all three of `renderSpendingTierFields()`/
  `renderIncomeSourceFields()`/`renderOneTimeIncomeFields()` on *every*
  render — i.e. on every keystroke anywhere in the app, not just within
  these lists. Confirmed with Playwright: typing a single digit into
  `incSrc0Amount` destroyed and recreated that very input's DOM node,
  dropping focus to `<body>` — this reproduced from typing into the field
  itself, with no slider involved at all. Dragging a completely unrelated
  slider (e.g. a 401(k) contribution %, which calls `syncContributionControls()`
  directly from its own `input` listener) did the same thing to whatever
  dynamic-list field happened to be focused elsewhere on the page. A
  destroyed-and-recreated `<input>` in the same visual position is
  precisely the kind of DOM churn that can make a mobile browser re-show
  its on-screen keyboard for the "new" element sitting where the old,
  keyboard-dismissed one used to be — which is why this reads on a real
  device as "the keyboard reopens on the field I was just in," even though
  the node isn't literally the same one anymore.
- **Why the earlier fix's own test suite didn't catch this**: the previous
  round's `check_typing_still_works.js`/value-setter instrumentation only
  ever exercised the `#spending` field — a static top-level `ids` field,
  never rebuilt via `innerHTML`. None of the verification for that round
  touched a loan/tier/income-source/one-time-income field, so the much
  bigger dynamic-list bug was sitting right next to the fix the whole time,
  untested.
- **Fix**: each `render*Fields()` function now guards its own rebuild with
  a structural signature check: `renderLoanFields()` skips the rebuild
  entirely when the container already contains the focused element *and*
  the row count hasn't changed (loans have no add/remove UI and no
  `enabled` toggle, so row count is the only thing that can structurally
  change). The other three additionally fold each row's `enabled` flag
  into the signature (`rowCount + ':' + enabledFlags.join('')`, stashed on
  `container.dataset.sig`), since toggling a row's own enabled checkbox
  needs to still show/hide its sibling fields correctly. Skipping only
  applies while focus is *inside* the container and the signature is
  unchanged — an explicit enabled-toggle (which always changes the
  signature) or any call from Reset/Load/import/wizard-done/boot (where
  nothing is focused inside the list yet) still does the full authoritative
  rebuild as before. While skipped, nothing is lost: the field's own
  `attachMoneyPreview`/plain `input` listener (still bound, since the node
  was never destroyed) already keeps its value and $-formatting current
  from the user's own typing — the skipped rebuild would have shown
  exactly the same thing, just via a destroyed-and-recreated node.
- **Verified**: `npm test`; a syntax check of both files; Playwright,
  both files — typing a digit into `incSrc0Amount` now keeps the exact
  same DOM node and focus (previously: destroyed, focus fell to `<body>`);
  dragging an unrelated `k401PctA` slider while `incSrc0Amount` is focused
  now leaves it untouched, same node, still focused (previously: same
  destroy-and-refocus-to-body failure); enabling a row via its own
  checkbox still correctly un-hides its sibling fields (the structural
  path still rebuilds); typing into a `loan0Balance` field still works and
  keeps focus. This is a considerably more likely explanation for the
  original bug report than the first fix's narrower mechanism, since it
  reproduces from typing alone, with no slider needed, and applies to
  every one of the four dynamic lists in both files, not just a handful
  of hardcoded top-level ids.

## Mobile bug: gap between the Plan Status Bar and the Inputs/Dashboard tabs shows sidebar content bleeding through

Real-world bug report (screenshot): a real device, scrolled partway down
the mobile Inputs tab, showed an actual sidebar group heading ("TAX FILING
STATUS") visible in a thin band between the sticky Plan Status Bar and the
sticky `.mobile-tabs` switcher below it — not a color mismatch, literal
foreground text bleeding through.

- **Root cause**: `.mobile-tabs`' sticky `top` was
  `calc(var(--plan-status-h,0px) + 10px)` — a **real 10px gap**, not
  padding, between the two sticky elements' own rectangles. A sticky
  element only covers its own box; whatever normal-flow content is
  scrolled to a screen position *between* two stuck siblings is not
  covered by either one and renders exactly as if nothing were sticky
  there at all. Round 5's "Sidebar group state summaries" line of
  reasoning ("nothing except `.panel`'s own plain card-colored background
  sits in that band") turned out to be true only by coincidence at the one
  scroll position that was actually tested — at any other scroll position,
  whatever text happens to be at that exact vertical band (a group
  heading, a field label) shows through it, exactly as the screenshot
  shows. Reproduced directly with Playwright: a real `page.mouse.wheel()`
  scroll on the mobile Inputs tab, screenshotted mid-scroll, shows the same
  sliver of sidebar content peeking through the gap.
- **Fix**: rather than leaving a bare unclipped gap between two sticky
  boxes, the breathing room now lives *inside* the status bar's own opaque
  box — `.plan-status-bar`'s bottom padding grew from `8px` to `18px`
  (i.e. the same 10px, just moved from being "space after the box" to
  "space inside the box"), and `.mobile-tabs`' sticky `top` changed to
  `var(--plan-status-h,0px)` (flush, no `+10`). Since `--plan-status-h` is
  measured from the bar's real `offsetHeight` (which now includes the
  extra padding automatically), nothing else needed to change to keep the
  two in sync — the JS `--mobile-sticky-h` computation's own `+10` term
  (which existed purely to account for this now-removed gap) was also
  dropped, in both files. `.mobile-header-toggle`'s fixed `top` shifted
  from `+6px` to `-4px` off `--plan-status-h` to keep the circular
  minimize button visually centered on the new, gap-free seam between the
  two bars.
- **A second, pre-existing, previously undetected instance of the same bug
  class, found while re-measuring this**: `Planner_Canada.html`'s
  `--mobile-sticky-h` formula had an *extra* `+ 14` term beyond the `+10`
  above (meant, per an existing code comment, to fold in `.mobile-tabs`'
  own CSS `margin-bottom:14px` into `.field-search-wrap`'s sticky offset).
  Measured with a real scroll gesture, this term was simply wrong: with it
  present, `.field-search-wrap` stuck a real 14px too *low*, opening the
  exact same class of gap between `.mobile-tabs` and the search box that
  this round fixed between the status bar and the tabs — confirmed via
  `getBoundingClientRect()` on the committed (pre-fix) code, not just a
  theoretical box-model argument. `Planner_US.html`'s equivalent formula
  never had this `+14` term and was already flush (confirmed to within
  0.3px). The term was removed from Canada's formula to match; the two
  files' `--mobile-sticky-h` formulas are now identical (`barH + tabsH`,
  no gap terms in either). This is a useful general lesson for this sticky
  stack: don't add a margin/gap term to a computed sticky offset on
  theoretical box-model grounds — measure the *actual* stuck rectangles
  with `getBoundingClientRect()` after a real scroll and let that decide,
  the same way this file's own testing-checklist item 6 already prescribes
  for sticky work generally.
- **Verified**: `npm test`; a syntax check of both files; a real
  `page.mouse.wheel()` scroll sweep (light+dark, both files, 390×844) with
  `getBoundingClientRect()` checks confirming a sub-pixel-flush stack
  (status bar → tabs → search box) once stuck, and a before/after
  screenshot at the exact scroll position the original bug reproduced at,
  confirming no sidebar content is visible in the seam; the
  `#mobileHeaderToggle` collapse/expand toggle still works and both
  `.mobile-tabs`/`.field-search-wrap` still hide/show together; the
  estimated-fields guided-review flow (`#reviewEstimatesBtn`/
  `#reviewNavNext`) re-verified working end-to-end, since it also depends
  on this mobile sticky stack.

## Mobile bug: keyboard still reopening on a slider drag after the DOM-write and dynamic-list fixes — a platform-level focus quirk, fixed by blurring proactively

Real-world feedback after both earlier keyboard-reopen fixes shipped: "mobile
text fields are still triggering the number pad when the text cursor is
still in the field, and a slider is manipulated." A comprehensive Playwright
sweep — every `input[type=range]` in both files (21 sliders in
`Planner_US.html`), against a focused static `ids` field and a focused
dynamic-list field, at both desktop and mobile (390px) viewport widths,
instrumenting the focused field's native `value` setter for spurious writes
and checking `document.activeElement` after each drag — found **zero**
remaining writes and **zero** focus loss anywhere. Both previous fixes (the
`syncControls()`/`attachMoneyPreview` no-op guards, and the dynamic-list
`render*Fields()` rebuild guards) hold up under this sweep; there is no
more DOM-mutation-based mechanism left in this file's own code that
explains the report.

- **Conclusion**: this is very likely a platform-level quirk rather than a
  remaining app bug — some mobile browsers/WebViews re-evaluate whether to
  show the on-screen keyboard whenever the page regains "input focus" from
  a touch gesture, even one aimed at a completely different control,
  purely because *some* element (the text field the person never
  explicitly blurred) still technically holds DOM focus. Android's back
  button dismissing the visual keyboard without calling `.blur()` on the
  underlying field (documented in the first keyboard-reopen section above)
  is exactly the kind of state that leaves this quirk able to fire later.
  This isn't something a DOM-write audit can rule out further — the
  browser can decide to reopen the keyboard for a focused-but-dismissed
  field on its own, without our script touching that field at all.
- **Fix**: rather than continuing to chase a specific write path, address
  the underlying stale-focus condition directly. A capture-phase
  `pointerdown` listener on `document` (in both files) checks whether the
  event target is a range slider and, if so, blurs `document.activeElement`
  whenever it's a *different* text/number-type input. `pointerdown` (not
  `input`, which only fires once a drag has already started moving the
  thumb) fires at the very first touch, before any keyboard-reopen
  animation the platform might otherwise trigger has a chance to begin. A
  field with no DOM focus gives the OS keyboard nothing to reopen for,
  regardless of the exact underlying platform mechanism — and it also
  matches ordinary expectations for a well-behaved page: touching a slider
  elsewhere is a clear signal the person's attention has moved on.
- **Verified**: `npm test`; a syntax check of both files; Playwright —
  dispatching a real `PointerEvent('pointerdown')` on a slider while a
  text field is focused blurs it (`document.activeElement` becomes
  `<body>`); clicking back into the field and typing afterward still works
  normally (`$600,000` → `$600,009` after appending a digit), confirming
  the blur doesn't interfere with the field's own subsequent use.

## Estimated-fields guided review was walking `ids` array order, not sidebar visual order

Real-world bug report: "the Next button on the estimated review seems to be
jumping around a lot instead of going in sequential order of the fields in
the assumptions menu."

- **Root cause**: `computeCountedEstimateIds()` filtered and returned
  candidates in `ids`-array order — but per "Sidebar group order" earlier
  in this file, `ids`' declaration order has never been tied to a field's
  actual position in the sidebar markup; fields get freely reordered and
  regrouped across rounds without anyone needing to (or being expected to)
  keep `ids` in sync, since nothing else in the app depends on that
  array's order. The guided review was the one consumer that silently
  *did* depend on it, and nobody had reason to notice until someone
  actually stepped through it field-by-field on a live sidebar.
- **Fix**: `computeCountedEstimateIds()` now sorts its filtered candidates
  with `Node.compareDocumentPosition()` against each field's live DOM
  position, rather than trusting the array's declaration order. This is
  self-maintaining — a future sidebar reorder automatically keeps the
  review in the right order too, with nothing to remember to update in a
  second place.
- **A related, pre-existing gap noticed while verifying this (not fixed,
  out of scope for this round)**: a field can be `ESTIMATE_ALWAYS_IDS`-
  countable while its own field row is actually hidden by an unrelated
  toggle — e.g. `rent` is unconditionally counted, but its row is only
  shown while `tenure === 'rent'`. `jumpToEstimateField()` doesn't
  currently check for this, so reviewing could land on a field that isn't
  visually reachable. Worth a future look, but distinct from the ordering
  bug this round fixes.
- **Verified**: `npm test`; a syntax check of both files; Playwright, both
  files — opened every sidebar group, then repeatedly clicked
  "Review →"/"Next →" and recorded which field was highlighted after each
  click; the resulting sequence's `getBoundingClientRect().top` values are
  monotonically non-decreasing (top-to-bottom, matching visual order)
  across all visible counted fields in both files.

## Historical/Monte Carlo success-rate boxes moved out of "More results" to live with their chart

Real-world feedback: "the historical success rate result box as well as the
monte carlo success rate box appear in the 'more results' menu. this is a
box that only appears when those 2 charts are being viewed. can this box be
moved outside of the 'more results' dropdown and make it visible whenever
the historical and monte carlo charts are viewed?"

- **What was wrong**: `#histSuccessCard`/`#mcSuccessCard` (see the "Home-
  screen redesign, round 2" section above) already correctly toggled their
  own `.hidden` based on `chartView` inside `renderChartView()` — the JS
  was never the problem. But their markup lived *inside*
  `#moreResultsCard`, a `<details>` collapsed by default. So switching the
  main chart to "Historical (S&P 500)" or "Monte Carlo" correctly un-hid
  the box, but it stayed invisible anyway unless the person separately
  expanded "More results" — defeating the point of a box that's supposed
  to appear automatically the moment its matching chart view is selected.
- **Fix**: moved both `<div class="metric" id="histSuccessCard">`/
  `id="mcSuccessCard">` out of `#moreResultsCard` and into `#mainChartCard`
  itself, right after the chart's own `.chart-note`, in both files. No JS
  changed — `renderChartView()`'s existing `histCard.hidden = chartView
  !== 'hist'`/`mcCard.hidden = chartView !== 'mc'` lines work exactly as
  before, just against a box that's now free to actually render as soon as
  it's un-hidden, rather than sitting behind a second, unrelated collapse
  state.
- **Verified**: `npm test`; a syntax check of both files; a mobile
  overflow sweep with both chart views selected; Playwright confirming, in
  both files: neither success card is a descendant of `#moreResultsCard`
  any more; clicking the "Historical (S&P 500)" chart-view button makes
  `#histSuccessCard` visible with `#moreResultsCard` still collapsed;
  switching to "Monte Carlo" shows `#mcSuccessCard` and re-hides
  `#histSuccessCard`, same as before the move.

## Floating review pill (`#reviewNav`) hidden behind the on-screen keyboard

Real-world bug report: "the Next button for the estimated review is covered
up by the number pad whenever it is up, so you can't click it when editing
a text field."

- **Root cause**: `#reviewNav` is `position:fixed;bottom:...`, anchored to
  the bottom of the *layout* viewport. When the on-screen keyboard opens for
  a focused text field, mobile browsers typically leave the layout
  viewport's height unchanged and only shrink the *visual* viewport (the
  part actually visible above the keyboard) — so a plain fixed-bottom
  element stays positioned at the bottom of the full layout viewport, which
  is now behind the keyboard rather than in the visible area. This doesn't
  reproduce in headless desktop Chromium (no real keyboard ever opens), so
  it wasn't caught by any of the earlier Playwright sweeps in this file —
  same category of "can't be seen without the real platform behavior" as
  the mobile keyboard-reopen quirk documented above.
- **Fix**: `syncKeyboardInset()` (in both files, defined right after
  `syncPlanStatusOffsets()`) reads `window.visualViewport` and sets a
  `--keyboard-inset` CSS var to `window.innerHeight - visualViewport.height
  - visualViewport.offsetTop` — the gap between the full layout viewport and
  what's actually visible, i.e. the keyboard's height once one is open (and
  `0` the rest of the time). `.review-nav`'s `bottom` on both the base rule
  and the mobile safe-area override now add `var(--keyboard-inset,0px)`, so
  the pill rides up above the keyboard instead of staying pinned under it.
  Wired to `window.visualViewport`'s own `resize`/`scroll` events (fired
  when the keyboard opens/closes, and also as it's being animated in/out on
  some platforms) plus one call at boot for the initial (no-keyboard) state.
  `window.visualViewport` is undefined only on very old browsers, guarded
  with `if (window.visualViewport)` around both the registration and inside
  the function itself.
- This is a general technique, not `#reviewNav`-specific — any other
  fixed-bottom control added later in this file should read the same
  `--keyboard-inset` var in its own `bottom` calc() rather than reinventing
  keyboard-avoidance, since `syncKeyboardInset()` already keeps the var
  current unconditionally.
- **Verified**: `npm test`; a syntax check of both files; a mobile overflow
  sweep; Playwright confirming the CSS wiring directly (setting
  `--keyboard-inset` to a simulated 300px keyboard height moves
  `#reviewNav`'s bounding rect up by exactly 300px, in both files) — a real
  `visualViewport` resize can't be triggered in headless Chromium without an
  actual on-screen keyboard, so this verifies the CSS/variable plumbing
  rather than the browser's own keyboard-open event, which is the part this
  fix has no control over anyway.

## Slider touch-target and row-spacing pass (accidental-drag mitigation, partial)

Following up on user feedback that "it's pretty easy to mess up slider fields
when scrolling (clicking anywhere on the bar immediately moves the knob)",
implemented the two lowest-risk, established mobile-UX recommendations for
this class of problem:

1. **Larger thumb touch target.** `input[type=range]` (both files) now sets
   `height:44px` on the element itself (Apple HIG / Material both recommend
   ≥44×44px / 48×48dp for a draggable control) — Chromium/WebKit/Firefox all
   keep the visible track thin and vertically center it within that box
   rather than stretching the track to fill it, so the *visual* size barely
   changes while the *invisible* touch-sensitive area around the thumb grows
   substantially. `::-webkit-slider-thumb`/`::-moz-range-thumb` are also
   explicitly sized to `26px` (up from each browser's own smaller default,
   typically ~16-20px) so the visible thumb itself is easier to see and grab
   precisely, not just easier to touch near. Neither change disables native
   `-webkit-appearance`/`accent-color` styling or requires a custom-drawn
   track — this is additive sizing on top of the existing native rendering,
   not a redesign.
2. **More vertical spacing between slider rows.** `.range-field`'s margin
   went from `13px 0 17px` to `17px 0 22px` (desktop/base) and gets an
   additional mobile-only bump to `22px 0 28px` inside the existing
   `@media(max-width:820px)` block — more breathing room around each slider
   means a scroll gesture that grazes the sidebar is less likely to land
   exactly on a slider's row in the first place.
- **What this does and doesn't fix**: both changes make an *intentional*
  drag easier and an *accidental* touch less likely to land on a slider at
  all — but they don't change the fundamental behavior a native
  `<input type=range>` has always had: any touch that *does* land on the
  track (accidental or not) still jumps the value to that position
  immediately, and the browser still has to guess from the initial touch
  direction whether a touch-and-move was meant as a drag or a page scroll.
  Fully solving "an accidental touch during scroll changes the slider's
  value" would need custom JS gesture-disambiguation (only start changing
  the value once a touch has moved a few pixels and stayed mostly
  horizontal, rather than committing to a value on `touchstart`) — a
  materially bigger, riskier change across every slider in both files,
  deliberately left out of this pass and worth a dedicated follow-up if the
  smaller mitigations above don't feel like enough in practice.
- **Verified**: `npm test`; a syntax check of both files; Playwright
  confirming `input[type=range]`'s rendered box height is `44px` on both
  desktop and mobile (Inputs tab) in both files, `.range-field`'s computed
  margin reflects the desktop/mobile values above, a slider still updates
  its paired `<output>`/state correctly after the CSS change, a mobile
  screenshot showing no visual regression (thin track, bigger blue thumb,
  clearly separated rows), and a light+dark mobile overflow sweep in both
  files with no horizontal scroll.

## Slider touch-vs-scroll gesture disambiguation (full fix, branch `slider-gesture-disambiguation`)

The pass above intentionally left the deeper problem alone: any touch that
lands on a slider's track still steals the gesture from the page, even when
the person meant to scroll. Before writing the real fix, this was scoped
with a throwaway diagnostic build (a `console.log` on `pointerdown`/
`pointermove`, no real logic) tested on real Android Chrome hardware via
`chrome://inspect` USB/wireless debugging — headless Chromium can't
reproduce this class of bug at all, since there's no real touchscreen to
generate ambiguous gestures. That test ruled out the naive approach
("just watch touch direction, never call `preventDefault()`, and let the
browser's own scrolling take over once it's clearly vertical") and revealed
what a native `<input type=range>` actually does on touch:

- **The value jumps to the touch point on the very first touch** — before
  any movement, before any JS even runs. This is the control's own default
  action for `pointerdown`/`touchstart`, not something the drag/scroll
  distinction can prevent after the fact.
- **Continued movement is split between dragging and scrolling**, with the
  scroll throttled to a fraction of the actual finger travel — the
  diagnostic logged a 10px vertical drag producing under 2px of page
  scroll. This is worse than either a clean drag or a clean scroll: it's a
  half-hearted compromise that satisfies neither.

Because of this, there's no way to fix the underlying complaint ("clicking
anywhere on the bar immediately moves the knob") without taking over the
entire touch gesture on these controls, not just observing it:

- **`input[type=range]{touch-action:none}`** (added to the shared CSS rule
  in both files) tells the browser not to run *any* of its own default
  touch/pen handling on range inputs — no jump-to-touch, no native drag, no
  native scroll-through. Mouse is unaffected (`touch-action` only governs
  touch/pen), so mouse dragging goes through the browser exactly as before.
- A capture-phase `pointerdown`/`pointermove`/`pointerup`/`pointercancel`
  listener set (in both files, right after the existing slider-focus-blur
  `pointerdown` listener from the "Mobile bug: a slider drag re-opens the
  keyboard" section) re-implements both interactions from scratch:
  - Tracks per-`pointerId` gesture state in a `Map` (not a single shared
    variable), since nothing rules out two fingers touching two different
    sliders, and `pointerId` is the correct key to disambiguate them.
  - Waits for **8px** of movement (`DRAG_THRESHOLD`) before committing to
    an interpretation — this matches the branch's scope doc's decision, and
    is deliberately not re-litigated per slider or per platform.
  - Classifies by comparing `|dx|` vs `|dy|` once the threshold is crossed:
    `|dy| > |dx|` → `'scroll'`, otherwise `'drag'`. This is a one-time
    decision for the life of the gesture — it does not re-evaluate on
    every subsequent move, so a gesture that starts vertical and later
    goes diagonal stays a scroll (matches how people actually scroll:
    the initial direction is the signal, not the path).
  - **Drag**: recomputes the slider's value from the pointer's X position
    against the track's own `getBoundingClientRect()` (`valueFromPointerX`)
    — this re-derives exactly the min/max/step math the browser's native
    default action would have done, since `touch-action:none` suppressed
    that math along with everything else. Sets `.value` and dispatches a
    real `input` event (`bubbles:true`), so every existing per-field
    listener (age/life-expectancy clamping, `syncControls()`, `$`-money
    formatting, etc.) runs exactly as it would from a real native drag —
    no new code path for downstream consumers to learn about.
  - **Scroll**: manually scrolls the correct container by the *incremental*
    per-move delta (not the total delta from gesture start, which would
    overcorrect on every event) — `window` on mobile or `.panel`'s own
    internal scroll on desktop, found generically by walking up from the
    slider for the first `overflow-y:auto|scroll` ancestor with real
    overflow, the same "which container actually scrolls" split already
    used elsewhere in this file (undo-toast auto-scroll, sticky-panel
    math), rather than hardcoding `.panel`.
  - **Plain tap** (movement never crosses the threshold): `pointerup`
    applies the same `valueFromPointerX` jump-to-position math the browser
    used to do for free — `touch-action:none` would otherwise silently
    remove tap-to-jump as a side effect of removing everything else, and
    the scope doc explicitly decided to preserve it.
  - **Pen is treated identically to touch** (`e.pointerType === 'touch' ||
    'pen'`) — `touch-action:none` suppresses the browser's native handling
    for pen input too, so without this a stylus would be unable to
    interact with these sliders at all once the CSS change landed.
- **Why not `touch-action:pan-y` instead** (letting native scrolling pass
  through for free, no manual `scrollBy` needed)? It was seriously
  considered and rejected: `touch-action` is a static, per-element
  declaration that browsers snapshot at the moment of touchdown, not a
  per-gesture negotiation — there's no reliable way to say "start as
  scroll-only, but switch to drag-only if the first few pixels turn out
  horizontal," because by the time JS could try to flip the CSS value the
  browser has often already committed to its touchdown-time interpretation
  for that gesture. `none` plus fully custom drag-or-scroll handling is the
  only approach that behaves identically across gestures and browsers,
  at the cost of the small amount of `scrollBy`/value-math code above.
- **Setup note for anyone continuing this work**: this class of bug is
  invisible to headless Chromium testing (Playwright *can* dispatch
  synthetic `PointerEvent`s with `pointerType:'touch'` and verify the JS
  logic responds correctly — see the drag/scroll/tap/mouse verification
  below — but it cannot reproduce the *native browser* touch-claiming
  behavior that motivated this fix in the first place, since there's no
  real touchscreen in a headless run). Confirming a hypothesis like "the
  native default action still wins" or "the scroll is throttled" requires
  actual on-device testing via remote debugging — Android via
  `chrome://inspect/#devices` (USB or `adb pair`/`adb connect` over
  Wireless debugging both work equally well once connected) is the
  practical option most people can reach even without an iOS device; this
  fix has not been verified on iOS Safari specifically, which is a known
  gap, though the Pointer Events / `touch-action` behaviors it relies on
  are part of the same cross-browser spec.
- **Verified**: `npm test`; a syntax check of both files; Playwright
  dispatching synthetic `PointerEvent`s (`pointerType:'touch'`) directly at
  a slider in both files — a purely-vertical drag leaves the slider's value
  unchanged and scrolls the page; a purely-horizontal drag changes the
  value and leaves scroll position unchanged; a tap with no movement jumps
  the value to the tapped position (tested at 80% along the track); a real
  mouse drag (`page.mouse`) still changes the value exactly as before,
  confirming `touch-action:none` didn't regress non-touch input; a
  light+dark mobile overflow sweep plus a desktop-width overflow check in
  both files with no horizontal scroll. The on-device throttled-scroll
  finding that motivated this fix (10px drag → <2px scroll) was observed
  and confirmed via the throwaway diagnostic build described above, on a
  real Android Chrome device, before this implementation was written.

### Follow-up: `touch-action:none` alone didn't actually block the native drag on real Android Chrome

The first version above shipped with only `touch-action:none` suppressing
the browser's own handling — no `preventDefault()` calls, per the reasoning
that `touch-action:none` was documented as suppressing "no jump-to-touch, no
native drag, no native scroll-through." On-device testing on the real
Samsung Galaxy S23 (Android Chrome) that this feature was scoped against
showed that reasoning was wrong in one specific way: `getComputedStyle(el)
.touchAction` correctly reported `"none"`, and the page correctly stopped
panning through the slider — but the slider's own knob still visibly
jumped/dragged on touch, exactly as before the fix. Headless Chromium's
synthetic `PointerEvent` tests never caught this because dispatching a
`PointerEvent` programmatically doesn't trigger a real browser's *native*
default-action pipeline for a form control at all (there's no actual
touchscreen driving it) — the synthetic tests could only confirm that *our
own* JS decision logic ran correctly, never that the browser had actually
stopped doing its own thing on top of it. This is the same category of gap
called out in the "Setup note" above (headless can't reproduce native
touch-claiming behavior), just one layer deeper: it also can't disprove a
*fix* for that behavior, only prove the JS side of it.

**Fix**: added `e.preventDefault()` in both the `pointerdown` and
`pointermove` handlers (touch/pen only, guarded by `e.cancelable`), on top
of the existing `touch-action:none` CSS — belt-and-suspenders, not a
replacement. `preventDefault()` on a pointer event is the spec-guaranteed,
authoritative way to cancel a default action outright; `touch-action` is
closer to a browser hint about pan/zoom gesture handling, and apparently
doesn't reliably extend to a native form control's own default action (its
built-in touch-drag/tap-to-jump behavior) on every browser. Both are worth
keeping: `touch-action:none` communicates intent declaratively and may
matter for browsers/versions where it *is* sufficient on its own, while
`preventDefault()` is what actually closed the gap on the device this was
tested against.

**Lesson for future work in this file on native-control touch behavior**:
don't treat `touch-action` as sufficient proof that a browser's own default
handling is fully suppressed, even once `getComputedStyle` confirms the
property applied — verify the actual *visible behavior* on a real device,
since a synthetic Playwright `PointerEvent` test can only confirm your own
JS ran, never that the browser didn't *also* do something on top of it.
`preventDefault()` inside the same touch-gated handler is the safer default
to reach for whenever a fix depends on suppressing a native control's touch
behavior, with `touch-action` layered on as a declarative hint rather than
the sole mechanism.

### Conclusive finding: neither `touch-action:none` nor `preventDefault()` actually works here — fixed with a touch-catcher overlay instead

Further on-device testing (same Samsung Galaxy S23 / Android Chrome, same
remote-debugging workflow) disproved the "lesson" above outright, not just
refined it. With `touch-action:none` confirmed applied
(`getComputedStyle(...).touchAction === "none"`) *and* `preventDefault()`
confirmed genuinely invoked — instrumenting `Event.prototype.preventDefault`
showed it firing once on `pointerdown` and repeatedly on every
`pointermove` during a real drag, against an event that itself reported
`cancelable: true` — the slider still visibly dragged **and** the page
still scrolled, simultaneously, exactly as before either fix. This rules
out every explanation short of the real one: on this browser, a native
`<input type=range>`'s own touch-drag/tap-to-jump is a default action that
is simply not governed by `touch-action` or cancelable by
`preventDefault()`, at the API level, at all. No amount of "make sure it's
*really* being called" debugging was going to close this gap, because the
gap isn't in this file's own code — both mechanisms were firing exactly as
documented and the native behavior still won.

**Fix: stop trying to suppress the native default action, and instead make
sure the real `<input>` never receives the touch that would trigger it.**
`setupRangeTouchCatchers()` (in both files, runs once at boot) wraps every
`input[type=range]` in a `<span class="range-touch-wrap">` and inserts an
absolutely-positioned, transparent `<div class="range-touch-catcher">`
sibling directly on top of it (`position:absolute;inset:0;z-index:1`),
storing a direct JS reference to the real input on the catcher element
(`catcher._rangeInput = input`, a plain property, not a DOM attribute).
The catcher is `pointer-events:none` by default and flips to
`pointer-events:auto` only inside `@media(pointer:coarse)` — i.e. only on a
touch-primary device does the catcher actually sit in the hit-testing path
at all; on an ordinary mouse-only desktop it's inert and every click goes
straight through to the real input exactly as before this change (verified:
`getComputedStyle` shows `pointer-events:none` and `(pointer:coarse)`
false in a plain desktop-viewport Playwright page with no `hasTouch`).

This is a fundamentally different, and much stronger, kind of fix than the
previous round: it doesn't ask an API to cancel a default action after the
fact, it structurally prevents the action's own triggering element from
ever being touched in the first place. A browser can't run a native
range-input touch-drag on an element that never received the touch — there
is no equivalent "but what if the browser ignores this too" risk the way
there was with `touch-action`/`preventDefault()`, because the mechanism
being relied on this time (CSS hit-testing via `pointer-events` and
`z-index`) is not the same category of thing as a default-action
suppression API; it's just normal DOM layering.

- **The catcher's own `touch-action` is `pan-y`, not `none`.** A plain
  `<div>` has no native default action worth suppressing (unlike the
  native range input), so there's nothing to fight: `pan-y` lets the
  browser's own compositor-thread scrolling handle a vertical gesture
  entirely natively (smooth, real momentum, zero JS), while still
  forbidding the catcher's default handling of anything else — so a
  horizontal drag has no competing native behavior, and the same
  `valueFromPointerX`/`setSliderValue`/drag-vs-scroll-threshold logic from
  the earlier round now runs unopposed instead of racing the browser. This
  also sidesteps the earlier "`touch-action` can't be flipped mid-gesture"
  problem entirely — it's never flipped, because native scrolling is now
  doing the *entire* scroll side of the decision, not just the part after
  JS gives up.
- **`resolveRangeTarget(e)`** distinguishes the catcher path (`e.target` is
  a `.range-touch-catcher`, resolved to its `_rangeInput`) from a fallback
  direct-input path (`e.target` is the real `<input type=range>` itself —
  an older browser without `pointer` media-feature support, or any gap in
  a catcher's sizing). The fallback path keeps the previous round's
  touch-action:none + `preventDefault()` + manual-scroll logic verbatim —
  belt-and-suspenders, not load-bearing, since the catcher is what actually
  carries the fix on the device this was validated against.
- **Mouse must not be silently swallowed on a coarse-pointer device.** CSS
  `pointer-events` doesn't filter by pointer type — only by whether the
  *device* matches `(pointer:coarse)` — so a touch-capable device that also
  has a mouse plugged in (a touchscreen laptop, say) would have mouse
  clicks land on the now-`pointer-events:auto` catcher too, not the real
  input underneath. The `pointerdown` handler therefore only gates on
  `isTouchLike(e)` for the **fallback** (direct-input) path — a mouse there
  is left untouched, since there's a real native input right there to drag
  natively. For the **catcher** path, every pointer type is handled
  (`if (!target.viaCatcher && !isTouchLike(e)) return;` — note the
  `viaCatcher` short-circuit), since the catcher isn't a form control and
  has no native fallback behavior of its own to fall back to. This was
  caught by a Playwright regression, not on-device: a synthetic mouse drag
  aimed at the real input silently did nothing once the catcher started
  intercepting mouse events too, on an emulated `hasTouch:true` page.
- **Testing note**: this design is actually verifiable in headless
  Playwright, unlike the previous round's fix — `newPage({ hasTouch: true
  })` makes `(pointer:coarse)` evaluate `true`, so a synthetic
  `PointerEvent({pointerType:'touch'})` dispatched at the catcher exercises
  the exact code path a real phone would. This doesn't contradict the
  "headless can't reproduce native touch-claiming behavior" lesson from the
  previous round — it's true for exactly the reason that lesson predicts:
  the fix no longer depends on suppressing a browser's native default
  action (the thing headless Chromium can't be trusted to model faithfully
  for a form control), it depends on ordinary CSS hit-testing and DOM
  event dispatch, which headless Chromium models exactly like any other
  browser. A `hasTouch:false` desktop-viewport page (no `hasTouch` in
  `newPage()`) is what verifies the *other* half — that the catcher is
  inert and mouse behavior is completely unaffected on an ordinary desktop.
- **Verified**: `npm test`; a syntax check of both files; Playwright, both
  files: a vertical `PointerEvent('touch')` drag on the catcher scrolls the
  page and leaves the slider's value unchanged; a horizontal one changes
  the value; a tap with no movement jumps the value to the tapped position;
  a synthetic mouse drag on a `hasTouch:true` (coarse-pointer) page changes
  the value via the catcher's own JS handling; a synthetic mouse drag on a
  plain desktop-viewport (`hasTouch` unset, fine-pointer) page confirms the
  catcher is `pointer-events:none` and `(pointer:coarse)` doesn't match, so
  the click reaches the real input exactly as before this feature existed;
  no horizontal overflow at mobile width in either theme. **Confirmed
  working on the actual S23** (Android Chrome, via `raw.githack.com`,
  checked visually rather than via console diagnostics this time): an
  intentional vertical swipe over a slider scrolls the page cleanly with no
  knob movement, and an intentional horizontal drag moves the slider
  without scrolling the page. Unlike the previous two rounds — each
  confirmed via on-device diagnostics only to be disproven by the *next*
  round of real usage — this is the first version of this fix where the
  actual reported complaint ("clicking anywhere on the bar immediately
  moves the knob") no longer reproduces on the device it was originally
  reported from. Treat the touch-catcher-overlay pattern established here
  as the correct approach for any future native-form-control touch-
  suppression need in this file — not `touch-action`/`preventDefault()`
  alone, which this whole investigation showed cannot be trusted to
  suppress a native control's own default action on every browser.

## Chart controls split into a primary View toggle + view-dependent sub-controls; dollar-mode dropdown; quieter top disclaimer

Three UX-review items implemented together on branch
`chart-controls-and-header-cleanup` (off `home-screen-redesign`), none of
which touch `simulate()`/`simulateHistorical()`/`state`/`defaults`/
`normalizeState()` — all three are display/markup-and-event-wiring changes
layered on top of state that already existed.

- **Chart controls (`chartView`, `CHART_GROUPS`, `lastProjectionView`)**:
  the previous single row of 5 buttons (`±3 yrs | ±1 yr | Real CAGR 0–7% |
  Historical (S&P 500) | Monte Carlo`) read as a control panel, not a
  chart. `chartView`'s underlying values (`'3yr'`, `'1yr'`, `'cagr'`,
  `'hist'`, `'mc'`) are **unchanged** — every downstream consumer
  (`renderChartView()`'s branching, the `['3yr','1yr','cagr'].includes
  (chartView)` check, `snapshotForUndo`) needed zero changes. What changed
  is purely the button markup and the functions that manage button
  active-state:
  - A new primary `#chartGroupToggle` (`Projection | Historical | Monte
    Carlo`) sits where the old 5-button row was. A `const CHART_GROUPS =
    {'3yr':'projection','1yr':'projection',cagr:'projection',hist:'hist',
    mc:'mc'}` map (declared once, next to the `chartView`/`mode`/etc.
    state-variable block) is the single source of truth for which group a
    given `chartView` value belongs to.
  - A new `#projectionSubToggle` row (`±1 yr | ±3 yrs | CAGR` — reordered
    per the review, and "CAGR" shortened from "Real CAGR 0–7%" since the
    range is still explained in the chart's own note/axis) holds the same
    three `chartView3Btn`/`chartView1Btn`/`chartViewCagrBtn` buttons as
    before, just moved into their own `<div>`, hidden/shown by
    `setChartView()` based on `CHART_GROUPS[chartView] === 'projection'`.
  - The pre-existing `#mcPathCountRow` (500/1,000/2,000 paths) is
    unchanged — it already only showed for `chartView === 'mc'`, which is
    exactly the "Monte Carlo" group; item 9 just moved it conceptually
    under the new Monte Carlo group button rather than under a "Monte
    Carlo" item in a flat 5-button row.
  - `lastProjectionView` (defaults to `'3yr'`, i.e. `chartView`'s own
    initial value) remembers which of the three projection sub-views was
    last active. Clicking the group-level "Projection" button calls
    `setChartView(lastProjectionView)` rather than a hardcoded default, so
    switching to Historical/Monte Carlo and back restores exactly where
    you left off. It's updated inside `setChartView()` itself
    (`if (CHART_GROUPS[next] === 'projection') lastProjectionView =
    next;`), not at the three click-handler call sites, so any future new
    call site that sets a projection sub-view can't forget to update it.
  - `setChartView()` now does three things instead of two: (1) updates the
    three sub-view buttons' active/aria-checked state (only meaningful
    while a projection view is selected, but harmless to update
    unconditionally — the row is hidden when not relevant), (2) updates the
    three group-level buttons' active/aria-checked state from
    `CHART_GROUPS[next]`, (3) toggles `#projectionSubToggle`'s `hidden`.
    `#mcPathCountRow`'s `hidden` is still set from inside `renderChartView()`
    (called every `render()`), not from `setChartView()` — left as-is since
    it already worked and there was no reason to duplicate that toggle in
    a second place.
  - Like `logScale`/`mcPathCount`/`chartView` itself, `lastProjectionView`
    is a plain module-level `let`, not part of `state`/`defaults`/
    `normalizeState()`/scenario export — it's chart-display state, not a
    plan input, same reasoning as everything else in that list.
- **Dollar-mode dropdown (`#dollarModeDd`/`#dollarModeBtn`/
  `#dollarModePanel`)**: replaces the topbar's `.view-toggle`
  segmented-button pair (`Real $` / `Nominal $`) with a button reading
  "2026 dollars ▾" (real) or "Future dollars ▾" (nominal) that opens a
  small absolutely-positioned panel with two labeled options ("Real
  dollars" / "Future dollars", each with a one-line explanation and a
  radio-style dot). The underlying `mode` state (`'real'`/`'nominal'`) and
  `setMode(next)` are **unchanged** in what they do to `state`/`render()`/
  `saveInputs()` — the same `#realBtn`/`#nominalBtn` element ids are
  reused (now living inside `#dollarModePanel` instead of a `.view-toggle`
  div), so every existing call site that toggles their `.active`/
  `aria-checked` state, plus the CSV/print-report code that reads `mode`,
  needed no changes. `setMode()` gained exactly one new line
  (`document.getElementById('dollarModeBtn').textContent = mode ===
  'real' ? '2026 dollars ▾' : 'Future dollars ▾'`).
  - The panel's own open/close state is managed by a small self-invoking
    `setupDollarModeDropdown()` IIFE (registered once, alongside the other
    click listeners): click the button to toggle `panel.hidden`; a
    document-level `click` listener closes it on any click outside
    `#dollarModeDd`; a document-level `keydown` listener closes it on
    Escape; and `#realBtn`/`#nominalBtn` each get their own `click`
    listener (in addition to the existing `setMode(...)` ones) that just
    closes the panel — a plain state change shouldn't leave the popover
    open. This mirrors the wizard modal's own outside-click/Escape pattern
    rather than inventing a new one.
  - The panel is `position:absolute` off a `position:relative` wrapper
    (`.dollar-mode-dd`), `z-index:30`, anchored `right:0` so it never
    overflows past the topbar's right edge regardless of viewport width —
    verified at 390px mobile width with the panel open, no horizontal
    scroll introduced. It's nested inside `.topbar` (itself `position:
    sticky;z-index:20`), which is an intentionally *lower* z-index — the
    panel only ever needs to stack above its own topbar siblings, never
    above anything else on the page, so no z-index arms race with the
    existing sticky stack (Plan Status Bar, mobile tabs, etc.) was needed.
  - New `.btn-card`-styled `#dollarModeBtn` reuses the existing
    theme-aware `.btn-card` class (see "Accessibility pass" above — the
    rule of thumb there: `.reset` is topbar-only dark-on-dark, `.btn-card`
    is for anything that needs to read correctly against a themed
    background) rather than introducing a fourth button style, even though
    it sits on the (always-dark) topbar — the button itself is fine either
    way since the topbar's background is fixed, and reusing `.btn-card`
    keeps one fewer button style to maintain.
- **Quiet top disclaimer + Limitations & disclaimer callout**: the old
  `.top-disclaimer` (`⚠ Planning estimate only — not tax, investment, or
  legal advice. This tool was built with AI assistance (Claude) and may
  contain mistakes; verify all figures independently before making
  financial decisions.`) is now `.top-disclaimer.quiet`, showing just
  "Planning estimate" plus a `<button class="link-btn" id=
  "disclaimerLinkBtn">· Learn about limitations</button>". The full text
  moved into a new `<div class="callout full" id="limitationsCallout">` as
  the **first** child of `#methodologyCard`'s `.assumptions` div (ahead of
  "How the model works"), so it's the first thing read once that section
  is expanded.
  - `#disclaimerLinkBtn`'s click handler opens `#methodologyCard` (`card.
    open = true` — a plain boolean property on a `<details>` element, no
    toggle-event dance needed), calls the existing `switchToDashboardTab()`
    helper first (since `#methodologyCard` lives inside `.content`, which
    is Dashboard-tab-only on mobile — same reasoning as every `kind:'open'`
    decision-question button), then inside a `requestAnimationFrame`
    (letting the `card.open = true` reflow settle first, same pattern used
    elsewhere for post-layout scrolling) calls `scrollIntoView({behavior:
    'smooth', block:'start'})` and applies the existing `.flash-highlight`
    treatment to `#limitationsCallout` for 2.6s (same duration as the
    estimated-fields guided-review's highlight, for the same reason: give
    someone long enough to actually notice it, not just the original
    1.2s). `.flash-highlight` previously only had CSS rules for
    `.field`/`.range-field`/`.metrics` — a new `.callout.flash-highlight`
    rule (added alongside the existing ones, same box-shadow/transition)
    was needed since a `<div class="callout">` wasn't a target the
    existing rule covered.
  - Shrinking `.top-disclaimer` did **not** need any change to
    `syncPanelMaxHeight()`/`syncTopbarHeight()`/`syncPlanStatusOffsets()` —
    all three already measure `.top-disclaimer`'s real `offsetHeight` at
    runtime rather than a hardcoded pixel value (see "Sidebar height"
    above), so the shorter banner's height flows through automatically.
    Verified this holds under a real scroll gesture (`page.mouse.wheel()`),
    not just an overflow check, per this file's own testing-checklist
    lesson: after scrolling, the Plan Status Bar / mobile tabs / search box
    stack sub-pixel-flush with no gap or overlap, in both files, matching
    the pre-existing sticky-stack behavior documented under "Mobile bug:
    gap between the Plan Status Bar and the Inputs/Dashboard tabs."
  - `.top-disclaimer`'s dark background (`#3a2a0f`) is unchanged; the new
    `.link-btn` inside it is styled with the same `#f3d38a` text color as
    the rest of the banner (underlined, so it reads as a link against the
    dark background) via a `.top-disclaimer .link-btn` override, while a
    theme-aware plain `.link-btn` rule (using `var(--blue)`) exists for any
    future reuse of the same class outside the disclaimer.
- All three items were ported to both `Planner_US.html` and
  `Planner_Canada.html` — the relevant markup, CSS, and JS
  (`setChartView`/`setMode`/the state-variable block/the event-listener
  registrations) are structurally identical between the two files for this
  particular surface (unlike, say, the tax-bracket logic), so this was a
  straightforward like-for-like port with matching element ids in both
  files.

### Follow-up fix, same round: both sub-rows stayed visually visible in every view — another `[hidden]` vs. an author `display` rule trap

Real-world bug report right after the above shipped: "the 1/3/cagr and
500/1000/2000 are still visible under historical, 1/3/cagr visible under
monte carlo, and 500/1000/2000 under projection" — i.e. `setChartView()`
was toggling both `#projectionSubToggle.hidden` and (via `renderChartView()`)
`#mcPathCountRow.hidden` correctly, but neither row actually disappeared in
any state.

- **Root cause, confirmed with `getComputedStyle()` rather than just
  reasoning about it**: `document.getElementById(...).hidden` was flipping
  correctly, but `getComputedStyle(...).display` stayed `'flex'`
  regardless. This is **the exact same bug class already documented above**
  under "Undo toast for Reset and Load scenario" (`.undo-toast[hidden]`)
  and "Step 2 rendered stacked under Step 1" (`#wizardStep2[hidden]`): the
  browser's own `[hidden]{display:none}` UA-stylesheet rule is only a
  *user-agent normal* declaration, and any *author* `display` declaration —
  whether from a class selector or an inline `style=""` attribute — outranks
  it in the CSS cascade regardless of selector specificity (author-normal
  beats user-agent-normal as a whole cascade *origin*, before specificity
  is even compared). `#projectionSubToggle` carries the `.chart-view-toggle`
  class (`display:flex` from an author stylesheet rule); `#mcPathCountRow`
  carries an inline `style="display:flex;..."` (inline is also "author
  normal," just with very high specificity within that bucket) — either
  way, both outrank `[hidden]`'s UA-normal `display:none`, so the elements
  never actually hid, no matter how correctly the JS was toggling the
  `hidden` property/attribute.
- **Fix**: `#projectionSubToggle[hidden],#mcPathCountRow[hidden]{display:
  none!important}`, added right after the `.chart-view-toggle` rule in both
  files. An author `!important` declaration is a higher-priority cascade
  origin than plain author-normal (which is what both the class rule and
  the inline style are), so this beats them regardless of selector
  specificity or the inline style's own high specificity — the same
  mechanism that made `.undo-toast[hidden]{display:none}` and
  `#wizardStep2[hidden]{display:none}` work as fixes earlier in this file.
- **Verified** by reading `getComputedStyle(...).display` (not just the
  `hidden` property, which was never the part that was actually broken)
  through all four view combinations in both files: Projection shows only
  the projection sub-row (`flex`/`none`), Historical shows neither
  (`none`/`none`), Monte Carlo shows only the path-count row (`none`/
  `flex`), and back to Projection restores the projection row. `npm test`,
  a syntax check of both files, and the full existing Playwright sweep for
  this round of changes all still pass.
- **Lesson reinforced**: whenever a *new* element gets both a `hidden`
  toggle and some other author-level `display` declaration (a class or an
  inline style), check `getComputedStyle().display` after toggling it, not
  just the `hidden` property/attribute value — the property/attribute can
  read correctly while the visual result is completely unaffected, exactly
  as it was here. This file already had two prior instances of this exact
  trap; a third slipping through in the same session that just fixed a
  header-cleanup round is a sign this check belongs in the standard
  post-change verification whenever a new `hidden`-toggled element is added
  in this codebase, not just something to remember after the fact.

## "Explore a question" inline delta previews

Each of the 6 `kind:'compare'` `DECISION_QUESTIONS` buttons (not the 2
`kind:'open'` ones, `sensitivity`/`returns` — there's no two-scenario
comparison to summarize for those) now shows a compact one-line delta right
on the button itself, e.g. `Own → Rent: -$257.1K end assets · lasts to age
72`, so the gist of the answer is visible at a glance without clicking in
first — the click still reveals the full sentence + comparison table as
before, unchanged.

- **`compactDecisionDelta(rows)`** (defined right after `decisionDeltaPhrase`,
  both files) reuses `rows[0]`/`rows.at(-1)` — the two most extreme rows a
  question's own `run()` already returns (for a 2-row question that's just
  both rows; for a 3-row question like `retireTiming` it skips
  the middle "current" row and shows the full swing between the two
  endpoints) — and formats them against the same `decisionEndAssets()`/
  `depletedAge` data `decisionDeltaPhrase()`/`renderDecisionCompareTable()`
  already use. This is deliberate: the preview and the full detail it
  expands into are reading the exact same numbers, so they can never
  disagree with each other. `stripCurrent()` trims only a trailing
  `" (current)"` annotation some labels carry (not any parenthetical —
  `rothLadder`'s/`meltdownEnabled`'s window-and-bracket detail is
  substantive and stays) since that tag is redundant noise once shown as
  a bare `A → B` on a button.
- **Deliberately does not show a success-rate delta** (a "+6pts"-style
  number, which was the original suggestion this feature came from) — that
  would need a full historical backtest (`runHistoricalCycles()`) per
  question, and the entire reason the Plan Status Bar's own backtest is
  debounced 500ms (see "Plan status bar" above) is that it's too expensive
  to run casually. End-assets and depletion age are already produced as a
  side effect of `run()`'s normal `simulate()` calls, so this preview costs
  nothing beyond what `run()` already does.
- **Lazily computed, same pattern as the tornado/Roth-optimizer/Sankey
  cards**: `renderDecisionQuestionPreviews()` (iterates `DECISION_QUESTIONS`,
  skips `kind:'open'`, writes into each button's `.q-delta` span) only runs
  while `#decisionCard` is expanded — gated both by a `render()` call
  (`if (document.getElementById('decisionCard').open)
  renderDecisionQuestionPreviews()`, right after the sensitivity/Roth/Sankey
  equivalents) and by `#decisionCard`'s own `toggle` listener (so expanding
  it populates the previews immediately, not just on the next unrelated
  edit). Up to 6 questions × 2-3 `simulate()` calls each is cheap
  individually but pointless work on every keystroke while the card is
  collapsed and invisible — same reasoning as those three cards.
- **Markup**: each compare-kind button's existing `.q-title`/`.q-desc` spans
  gained a third `<span class="q-delta" aria-hidden="true"></span>` (empty
  until `renderDecisionQuestionPreviews()` first runs). `aria-hidden` since
  the full sentence a screen-reader user reaches by actually clicking the
  button already says the same thing, just in prose rather than an
  abbreviated `A → B: delta` shorthand — the preview is a sighted-glance
  affordance, not new information. `.q-delta:empty{display:none}` keeps a
  not-yet-computed (or `kind:'open'`, which never gets one) button's layout
  identical to before this feature, rather than reserving dead space for a
  line that isn't there.
- Ported identically to both files — `DECISION_QUESTIONS`' shape (`run()`
  returning `{rows, sentence}`), `decisionEndAssets()`/`decisionDepletionLabel()`,
  and the button markup are already structurally identical between US and
  Canada for this surface (only the underlying `run()` bodies differ, e.g.
  `rothConvEnabled` vs. `meltdownEnabled` — irrelevant to
  `compactDecisionDelta()`, which only ever looks at the `rows` it's handed).
- **Verified**: `npm test`; a syntax check of both files; Playwright, both
  files — deltas are empty before `#decisionCard` is expanded, populate for
  all 6 compare buttons (and stay absent for `sensitivity`/`returns`) the
  moment it's expanded, update live after an input edit while the card
  stays open, survive a collapse/re-expand cycle, and clicking through to
  the full answer still works exactly as before; no horizontal overflow at
  either desktop or 390×844 mobile width, light or dark theme (screenshots
  confirm clean wrapping on mobile card width).

## Wizard bug: Step 2 opened scrolled to the bottom

Real-world bug report: clicking "Next" at the bottom of wizard Step 1 left
Step 2 rendered already scrolled all the way down, instead of starting at
its own top.

- **Root cause**: `#wizardModal` (not `#wizardStep1`/`#wizardStep2`
  individually) is the actual scrolling container — `overflow:auto` lives
  on the modal itself, and it's one persistent DOM element shared across
  both steps, toggled via `#wizardStep1`/`#wizardStep2`'s own `hidden`
  attribute rather than being torn down and recreated. Its `scrollTop`
  therefore carries straight over from whichever step was showing before.
  Step 1 is long, and the Next button sits at the very bottom of it, so the
  common path (scroll down to find Next, click it) leaves the modal's
  `scrollTop` near its maximum right as Step 2 becomes visible — Step 2
  then renders starting from that same scroll position, which for a
  shorter Step 2 can mean at or near its bottom.
- **Fix**: `renderWizardStep()` (called on open, Next, and Back — the
  single choke point for every step transition) now resets
  `document.getElementById('wizardModal').scrollTop = 0` every time it
  runs, right after the `hidden`/title/button-visibility updates. Resetting
  unconditionally (rather than only on the Next path) also fixes the
  reverse case for free: scrolling down on Step 2 and clicking "Back" used
  to leave Step 1 scrolled down too.
- **Verified**: `npm test`; a syntax check of both files; Playwright, both
  files — scroll the modal to the bottom on Step 1, click Next, confirm
  `scrollTop` is `0` on Step 2; scroll to the bottom on Step 2, click Back,
  confirm `scrollTop` is `0` back on Step 1.

## Surfacing unusual/important assumptions (`UNUSUAL_RANGES`, `.unusual-banner`, `#unusualToast`)

The last of the original ChatGPT-sourced UX suggestions not yet built. This
is a **second, independent layer** on top of the "Estimated" field badges
above — deliberately not merged into that feature, because the two flag
genuinely different things:

- The estimated-fields rollup flags a **personal fact** still sitting at
  its meaningless placeholder default (income, balances, ages) — the
  default itself is never wrong, it just isn't *this person's* number yet.
- This feature flags a **modeling assumption** whose current value —
  default or hand-typed, doesn't matter — sits outside a realistic
  real-world range. A 15% investment return or a 0% inflation rate are
  both allowed by the field's own wide HTML `min`/`max` (e.g. `returnRate`
  is `min="-10" max="20"` — nothing stops a browser from accepting either
  extreme), but neither is a sane planning assumption.

**Scope, decided with the user before writing any code** (three explicit
choices, each with a rejected alternative):
1. "Unusual" = **outside a curated realistic range** per field, not
   "far from this app's shipped default" (the latter would just be a
   second `markDefaultFields()`/`.is-default`, not a new signal).
2. "Important" = **quantify the impact** of the flagged value by comparing
   the current plan against the same plan with just that one field nudged
   back to the nearer edge of its realistic range — reusing the
   `SENSITIVITY_LEVERS`/`decisionDeltaPhrase()` mutate-simulate-restore
   idiom and wording (not a fixed hand-picked "these 3 assumptions always
   matter" list, and not literally pulling from `SENSITIVITY_LEVERS`
   itself, since most of the flaggable fields — `lifeExpectancyA/B`,
   `incomeGrowth`, `propertyTaxGrowth`, `homeInsuranceGrowth`,
   `rentGrowth`, `mortgageRate`, `bondYears` — have no matching lever in
   that array to begin with).
3. Placement is a **dashboard callout**, shown only while something is
   actually flagged (never an empty "0 unusual assumptions" card), easy to
   dismiss per-field, plus a brief pop-up toast so a person working
   elsewhere on the dashboard (or the Inputs tab, on mobile) still finds
   out about a *newly* flagged value — but a dismissal must **not**
   re-trigger just because the same field moves from one unusual value to
   a different unusual one.

**`UNUSUAL_RANGES`** — a flat array of `{ id, label, unit, min, max,
applicable? }`, reusing exactly the field-id set the estimated-fields spec
already classified as "Assumption, never counted" (`lifeExpectancyA/B`,
`incomeGrowth`, `inflation`, `bondYears`, `returnRate`, `bondReturn`,
`hysaRate`, `homeGrowth`, `propertyTaxGrowth`, `homeInsuranceGrowth`,
`rentGrowth`) plus `mortgageRate`, which that spec didn't need to classify.
Ages/retirement ages are **deliberately excluded** — this is a FIRE app, so
a 35-year-old retirement age is the expected case for a real slice of
users, not something to nag about; flagging it would undermine the exact
audience the tool is for. `propertyTaxGrowth`/`homeInsuranceGrowth`/
`mortgageRate` are gated on `state.tenure !== 'rent'` and `rentGrowth` on
`state.tenure !== 'own'` (both apply during `'rentThenBuy'`, since that
transition uses both halves at different points); `lifeExpectancyB` is
gated on `!state.singlePerson`. Field ids and every range value are
identical between `Planner_US.html`/`Planner_Canada.html` — no
US/Canada divergence was needed for this feature, unlike most of this
file's other US-vs-Canada notes.

**`computeUnusualAssumptions()`** filters `UNUSUAL_RANGES` down to
currently-out-of-range, not-dismissed items. It has one deliberate side
effect: the moment a field's value moves back **inside** its range, its id
is spliced out of `state.dismissedUnusualAssumptions` right there, rather
than waiting for a dedicated "un-dismiss" pass — so a *future* move back
out of range is treated as a fresh flag. This is the mechanism behind the
explicit "don't re-nag for a different unusual value on the same field"
requirement: dismissal is keyed to the field being out-of-range at all, not
to the exact value that was dismissed, and it only clears when the
value genuinely becomes normal again. This is the opposite of
`dismissedEstimates`'s own auto-undismiss rule (which clears on *any* edit,
regardless of the new value) — the two dismiss arrays look similar but
intentionally behave differently, matching what each feature is actually
guarding against.

**`unusualAssumptionImpact(item, currentSim)`** mutates `state[item.id]` to
the nearer range edge, re-runs `simulate()`, restores the field, and hands
both sims to the existing `decisionDeltaPhrase(fromSim, toSim)` helper
("Explore a question" already built) to get a ready-made sentence — "using
a typical value adds/costs $X in end assets[, and moves your depletion
point from A to B]" — rather than inventing a second delta phrasing that
could drift out of sync with the one "Explore a question" already uses.

**The toast (`#unusualToast`)** exists because the callout itself
(`#unusualAssumptionsBanner`, inside `.content`) is easy to miss if the
person is scrolled elsewhere on the Dashboard, or on the Inputs tab on
mobile. It's `position:fixed` (reusing the `.undo-toast` class/positioning,
offset above it via `#unusualToast{bottom:96px}` so the two never overlap
if both happen to be visible at once), so it's visible regardless of
scroll position or which mobile tab is active — same reasoning as
`#reviewNav`. It fires **only for newly-flagged items**
(`previousUnusualIds`, an in-memory `Set`, not persisted — compared each
render) and **never for the very first render** (`unusualToastArmed`),
so loading a saved plan with an already-unusual assumption never pops an
unsolicited toast the instant the page settles — only a value that
becomes newly unusual *during* the session does. It also skips a field
that's currently `document.activeElement` — if the person is mid-typing
into the very field that just became unusual, they're already looking
right at it, so a toast announcing it would be pure noise on top of what
they can already see; the toast is for a value that turns unusual as a
side effect while attention is elsewhere. Auto-dismisses after 8s or on
its own ✕/Review buttons.

**`jumpToUnusualField(id)`** is a near-duplicate of the existing
`jumpToEstimateField()` (open the field's group, land it ~30% down the
viewport, 2.6s flash-highlight, focus) with no `reviewingFieldId`-style
guided-review state to track — deliberately kept as its own small function
rather than sharing one with the estimated-fields feature, per this file's
own "`simulate()`/`simulateHistorical()` duplication trap" reasoning: two
independently-evolving features are safer kept separate than coupled
through a shared helper that either one might need to change out from
under the other later.

**Not done here**: no MCP tool schema change (`dismissedUnusualAssumptions`
is left out of `update_fire_assumptions`'s allow-list for the same reason
`dismissedEstimates` was — `loans`, an existing array field, isn't in that
allow-list either, so this stays consistent); no change to `ids`,
`normalizeState()`'s other fields, `simulate()`/`simulateHistorical()`, or
the sensitivity/tornado chart — this reuses their existing outputs without
touching either function's own internals.

**Verified**: `npm test`; a syntax check of both files; Playwright, both
files — the banner and toast are both hidden at boot; setting `returnRate`
to 18% (outside the flagged range) shows the banner with the impact
sentence and pops the toast (once attention is simulated as elsewhere, not
mid-edit on that exact field); nudging the same still-out-of-range field to
a different unusual value re-triggers neither the toast nor a new list
entry; dismissing the item removes it from the list and it stays dismissed
across further edits to other unusual values on that same field; returning
the value to a realistic number clears the banner and the dismissal
silently; pushing it out of range again afterward re-flags it as a fresh
item and re-pops the toast; the dismissal survives a real page reload
(`localStorage`); clicking either the toast's "Review →" button or a
banner item's own inline link opens the field's sidebar group, focuses it,
and applies the flash-highlight; no horizontal overflow at 390×844 mobile
width with the banner visible, in either theme.

### Follow-up: a third, Inputs-side layer — live field marker + blur-gated note

Real-world feedback: the toast/banner above are effectively Dashboard-
oriented signals — the toast is a one-shot pop-up and the banner lives in
`.content` (invisible on the mobile Inputs tab) — so a person could type an
unusual value directly into the sidebar and see nothing at all until they
happened to look at the Dashboard. The person's own request, verbatim: they
didn't notice a toast after setting `returnRate` to 20% and `inflation` to
0% back-to-back — only saw it once on the Dashboard — and reasoned through
the fix themselves: warning shouldn't fire the instant a value changes
(too naggy while still typing/dragging), firing on "navigating away from
the field" is the right moment, *except* for whichever field is the very
last one edited, since a blur may never happen for it.

That last caveat is exactly why this is a **third, independent layer**
rather than a tweak to the toast: a passive, always-current visual marker
right on the field itself, updated on every `render()` (same cadence as
`markDefaultFields()`'s amber dot) — so even the last field edited, with no
blur ever occurring, is correctly marked the instant its value goes out of
range. A second, separate mechanism — a brief "Unusual value" note — is
blur-gated per the person's own reasoning, since that part genuinely
shouldn't interrupt live typing/dragging.

- **`markUnusualFields(flaggedIds)`** (both files) walks `UNUSUAL_RANGES`
  and toggles a plain `.unusual-value` class on each field's `.field`/
  `.range-field` wrapper — `flaggedIds` is the same `Set` of currently-
  flagged-and-not-dismissed ids `renderUnusualAssumptions()` already
  computes via `computeUnusualAssumptions()`, so there's no second range
  check to keep in sync; `renderUnusualAssumptions()` calls it once, before
  its own early-return for "nothing flagged" (so the marker set correctly
  clears to empty in that case too, not just when something's flagged).
  CSS: `.unusual-value>input,>select` get a red border + inset box-shadow,
  a `.range-field.unusual-value input[type=range]` gets the same box-shadow
  (a native range track has no border to color), and both variants get a
  red underline on the field's own `<label>` — deliberately two visual
  treatments at once (border + underline), not just one, since the person
  listed both as candidate options and a field that's out of realistic
  range is worth making hard to miss.
- **The "Unusual value" note is the one blur-gated piece.** A single
  delegated `document.addEventListener('focusout', ...)` (not `blur`,
  which doesn't bubble) checks whether the event's target is one of the
  `UNUSUAL_RANGES` ids and is currently flagged, and if so injects (or
  reuses) a `.unusual-field-note` div right inside that field's wrapper,
  showing it via a `.show` class for 3s. This only fires once focus
  actually leaves the field — exactly the "navigating away" trigger the
  person asked for — so it never interrupts someone still typing or
  dragging a slider. Delegated on `document` rather than wired per-field,
  so no per-field listener registration is needed as `UNUSUAL_RANGES`
  grows.
- **Why the live marker (not the note) is what actually closes the "last
  field, never navigates away" gap**: the marker doesn't wait for any
  event at all — it's recomputed from scratch on every `render()`, which
  already fires on every keystroke via the existing `ids.forEach` input
  listener. So even a field that's never blurred (the very last thing
  someone touches before closing the tab, or before clicking a totally
  unrelated button that happens to not trigger `focusout` in a way this
  cares about) is still visibly marked the instant its own value crosses
  out of range — the passive visual cue has no "did they navigate away"
  precondition; only the transient text note does.
- **Verified**: `npm test`; a syntax check of both files; Playwright, both
  files — the field marker (`.unusual-value` class present, confirmed via
  the wrapper's classList) appears immediately while a field is still
  focused/mid-edit, with the "Unusual value" note staying hidden the whole
  time; moving focus to a different field pops the note on the
  now-unfocused, still-unusual field; nudging an already-flagged,
  currently-unfocused field to a *different* unusual value leaves the
  marker correctly still present (no flicker/clear); returning the value to
  a realistic number while still focused clears the marker immediately,
  with no blur required; no horizontal overflow at 390×844 mobile width
  with both the marker and the note visible, in either theme. The existing
  banner/toast Playwright suite (immediately above) was also re-run
  unchanged and still passes in full, confirming this addition didn't
  disturb that layer.

## Single-person checkbox moved from Timeline to Tax filing status / Province of residence

Real-world feedback (a tester trying the app cold): the "Single-person plan"
checkbox was hard to find, buried as the first field inside the Timeline
group alongside ages/retirement-age sliders — nothing about "Timeline"
suggests "this is where you say whether it's one person or a couple."
Moved to the first field inside `taxFilingGroup` ("Tax filing status" on
US) / the "Province of residence" group on Canada — both are short,
always-open, near-the-top groups, and singlePerson meaningfully affects tax
filing (MFJ vs. single-filer) anyway, so the pairing makes sense
conceptually too.

- **A real self-hiding bug this move would have introduced, caught before
  shipping**: `syncControls()` already had
  `document.getElementById('taxFilingGroup').hidden = !!state.singlePerson`
  — the whole group (MFJ/two-single-filers choice, the `marryLater`
  checkbox, `marriageAgeField`) is irrelevant once modeling a single
  person, so it collapses itself away. Moving the `singlePerson` checkbox
  *into* that same group without changing that line would mean checking it
  hides the entire group, including the checkbox itself — no way to uncheck
  it again from the UI. Fixed by wrapping just the three filing-status-
  specific fields in a new `<div id="filingStatusFields">` and retargeting
  the hide to that wrapper instead of `#taxFilingGroup`; the group
  `<details>` itself is never hidden anymore, only the fields inside it
  that stop being relevant. Canada has no equivalent hide-on-singlePerson
  logic for "Province of residence" (it's just the one `province` select,
  always relevant regardless of household size), so no analogous fix was
  needed there — the checkbox was simply added as that group's first field.
- **Verified with Playwright, not just visual inspection**: in both files,
  `#singlePerson` is visible on load, lives inside the correct group
  (`closest('details.group')`'s summary text), stays visible and checked
  immediately after checking it (US: with `#filingStatusFields` — not
  `#taxFilingGroup` — actually hidden), and can be unchecked again through
  a real UI click with no dead end. `npm test`, a syntax check of both
  files, and a 390×844 mobile overflow check all pass.

## Bug: US resident state (`stateTax`) never synced back into its `<select>` on scenario Load/import

Real-world bug report: "scenario files don't save the state / province tax
setting."

- **The underlying `state` object was never actually losing the value.**
  `state.stateTax` is a normal `state` field (in `defaults`, spread through
  by `normalizeState()` like everything else, and `cloneState()` —
  `JSON.parse(JSON.stringify(state))`, used by `saveScenario()` — is a full
  deep clone, not a field allow-list), so it was always present, correct,
  and round-tripping through save/export/import/autosave. The actual bug
  was one step downstream: `syncControls()` never wrote `state.stateTax`
  back into the `#stateTax` `<select>` element's `.value` anywhere. Every
  other hand-wired enum control in this file (`payFrequency`, the
  `mfjBtn`/`singleBtn` filing-status pair, `k401Type`/`iraType`/
  `pensionCoverage`, and — critically — Canada's directly analogous
  `#province` select, which already had this line) is written back inside
  `syncControls()`/`syncContributionControls()`; `#stateTax` was simply
  missing its own line, so after `loadScenario()` (or an autosave restore)
  the dropdown kept showing whatever the visitor had last picked by hand,
  even though `state.stateTax` — and every number actually computed from
  it — was already correct. This read exactly like "the state tax setting
  doesn't save," even though the save/export machinery itself had no bug.
- **Fix**: added `document.getElementById('stateTax').value = state.stateTax;`
  to `syncControls()`, immediately after the existing `payFrequency` sync
  line — the same spot, same pattern, as Canada's `#province` line.
- **Audited every other hand-wired (non-`ids`-array) `<select>`/checkbox
  control in both files** for the same "sets `state[x]` on change but is
  never written back to the DOM on load" gap, by cross-referencing every
  `addEventListener('change', ...)` registration against
  `syncControls()`/`syncContributionControls()`. `#stateTax` was the only
  gap found in either file — every other control (ACA, Roth conversion
  ladder/RRSP meltdown, survivor planning, mega backdoor, guardrails,
  bridge/other income/other loans, LTC, pension splitting, filing status,
  contribution-type toggles) already has a matching sync line.
- **Verified with Playwright, through the real UI** (not by poking
  module-scoped JS variables, which aren't exposed on `window`): picked a
  non-default `#stateTax` value, saved a named scenario via the real "Save
  current" button, changed the dropdown again, then clicked that
  scenario's real "Load" button — the `<select>`'s DOM value now correctly
  reflects the loaded value. Separately, clicked the scenario's real
  "Export" button and read the actual downloaded `.json` file (via
  Playwright's `download` event, not an in-page shortcut) to confirm
  `state.stateTax` is present and correct in the exported file. Re-ran the
  equivalent check against Canada's `#province` as a regression guard
  (already working; unaffected by this fix). `npm test`, a syntax check of
  both files, and a 390×844 mobile overflow check on both files all pass.

## Testing checklist for any change

1. `npm test` (golden math tests — must stay exact-to-the-cent).
2. For a single-script run, `npm run build` first (or keep `npm run dev`
   running), since `node tests/x.js` and `node test_foo.js`
   read whatever `dist/` holds.
3. Run the specific `test_*.js` file(s) relevant to what changed, plus a
   broad sweep of the rest if the change touches `simulate()`/
   `simulateHistorical()`, `syncControls()`/`syncContributionControls()`,
   or anything in the shared per-year loop (a change there can have
   non-obvious knock-on effects on unrelated features).
4. Mobile-width check for any new sidebar field or result card (390×844
   viewport, assert no horizontal overflow):
   ```js
   document.documentElement.scrollWidth > document.documentElement.clientWidth
   ```
5. If the feature has a UI toggle, verify with Playwright that toggling it
   actually changes `window.fireProjection` / the relevant DOM output —
   don't just check that the checkbox's own `.checked` state is correct;
   confirm the state change actually propagates through to a visible
   result. This is the single most common way a wiring bug slips through in
   this codebase (see the `syncControls()` vs. `syncContributionControls()`
   trap above).
6. If the feature touches anything `position:sticky` (a new sticky bar, a
   z-index/top-offset change), verify it with an actual scroll gesture —
   `page.mouse.wheel(x, y)` or an equivalent — and check
   `getBoundingClientRect()` afterward, not `window.scrollTo()` followed by
   an overflow check. `scrollWidth > clientWidth` only catches horizontal
   overflow; it says nothing about whether sticky positioning is actually
   engaging, which is exactly how the `overflow-x:hidden` sticky-breaking
   bug (see "Plan status bar" above) went unnoticed through every earlier
   mobile-width check this session.

## Real-world tester feedback batch: SS/CPP links, contribution-cap blurbs, rent wording, search caption, group-title clarity, version badge

Five small, independently-verified copy/markup fixes from two real testers
(Ellery, Fiorella) trying the app cold, done together as one low-risk batch
(branch `ux-feedback-quick-wins`) — none touch `state`/`defaults`/
`normalizeState()`/`simulate()`/`simulateHistorical()`, all are label/
`<small>`-text or attribute additions:

- **Social Security / CPP fields now link to where to actually look up the
  real number.** `ssMonthlyA`/`ssMonthlyB` (US) got a `<small>` pointing to
  `ssa.gov/myaccount`; `cppMonthlyA`/`cppMonthlyB` (Canada) got one pointing
  to the My Service Canada Account page. `oasMonthlyA`'s existing "Defaults
  to the 2026 maximum" note was left as-is — OAS doesn't need a lookup link
  the way an earnings-history-dependent benefit like SS/CPP does.
- **401(k)/RRSP contribution sliders clarify what "%" means.** A tester
  read `k401PctA`'s "Partner A 401(k) contribution" slider as a percentage
  of the federal contribution limit itself, when it's actually a percentage
  of pay that then gets capped by that limit (see `k401PctA`/`baseLimitA`
  math elsewhere in this file). Added a `<small>` to `k401PctA`/`k401PctB`
  (US) and the equivalent `rrspPctA`/`rrspPctB` (Canada, same
  percentage-of-pay-capped-by-annual-room mechanic) spelling this out —
  same `.range-head`-nested `<small>` pattern already used by `incomeA`/
  `catchupPctA`/etc. TFSA (`tfsaPctA`/`tfsaPctB`) has no equivalent cap
  mechanic worth calling out and was left untouched.
- **Household spending's "Excludes:" clause now names rent explicitly** (in
  both files) — it already said "housing" but a tester read that as
  mortgage-only and wasn't sure whether to also fold rent payments into
  the spending figure, risking double-counting against the `rent`/tenure
  fields. Now reads "housing (including rent or mortgage)".
- **Search box placeholder/title clarify what it searches.** Changed from
  a bare "Search fields…" to `Search fields — e.g. "income", "mortgage"…`
  plus a `title` attribute ("Find and jump to any assumption field by
  name") — a tester didn't understand what the box was for at a glance.
  Deliberately did **not** add a new caption `<div>`/`<p>` near the sticky
  search box — this file has a long history of gap/overlap bugs (see the
  several "Mobile bug: gap ... sticky ..." sections above) from adding
  elements into this exact sticky stack, so widening the existing
  placeholder/title text was the lower-risk way to add the same
  information without touching layout or the sticky-offset math at all.
- **"Retirement income & healthcare" group title now names what's in it**
  — US: `Retirement income & healthcare (Social Security, pensions)`;
  Canada: `Retirement income & healthcare (CPP, OAS, pensions)` — a tester
  didn't think to look in a group titled just "healthcare" for their
  pension field. This is the same string the field-search's exact-title
  match (`groupBreadcrumb()`, see "Round 4" under "Sidebar field search"
  above) and dropdown breadcrumbs read live from the DOM, so nothing needed
  updating in the search JS itself — confirmed no regression in the
  "income"/"assets"/"other loans" match counts documented in that section
  (still 17/18, 7, 26 respectively).
- **Version badge**: the topbar's hand-maintained `<span>V17</span>` (US) /
  `<span>V2</span>` (Canada) inside the `<h1>` — previously undocumented
  anywhere in this file, discovered only from a user screenshot — is a
  real, existing version indicator, just one that had gone stale/
  inconsistent (Canada's badge had drifted far behind US's despite most
  features in this file being "ported identically to both planners"). Bumped
  to V18/V3 as part of this batch. **Going forward, bump the relevant
  file's version badge in the same commit as any user-facing change to
  that file** — it's the one piece of on-page provenance a person (or a
  screenshot sent to Claude) can use to tell which build they're looking
  at, and it only works if it's kept current every time, not just when
  someone happens to remember.
- **Verified**: `npm test`; a syntax check of both files; Playwright, both
  files — the SS/CPP link and contribution-cap blurb are present and
  correctly worded, the spending helper text mentions rent, the group
  title reads correctly and doesn't introduce mobile overflow even
  expanded, the version badge shows the bumped value, and the "income"/
  "assets"/"other loans" field-search match counts are unchanged from the
  values already documented under "Sidebar field search" above (17/18, 7,
  26) — confirming the group-title change didn't alter search behavior.
- **Deliberately deferred, not part of this batch** (per the user's own
  scoping): restyling `#firstRunBanner`/`.cta-btn` so it reads as part of
  the app rather than "looks like an ad" (Fiorella's exact phrase), and
  defaulting the mobile view to Inputs specifically for first-time/
  non-personalized visitors rather than Dashboard. Both are bigger-scope,
  more subjective UI calls than the copy/markup fixes above and are
  planned as separate follow-up work.

## Follow-up: banner/CTA restyle + mobile default-view-for-first-time-visitors

The two bigger items deferred from the "Real-world tester feedback batch"
above, scoped with the user before implementing and done together on the
same branch (`ux-feedback-quick-wins`):

- **`.cta-btn` ("✨ Get started") restyled from an orange/red gradient pill
  to a flat app-blue rounded button.** Fiorella's "looks like an ad"
  complaint was traced to `.cta-btn` specifically, not `#firstRunBanner`
  itself — the banner already uses the app's plain `.callout` treatment
  (same family as the amber shortfall banner / green plan-headline), so it
  already read as part of the interface; the button was the outlier. Old:
  `background:linear-gradient(145deg,#fbbf24,#ea580c);...border-radius:
  999px;...box-shadow:0 3px 10px rgba(234,88,12,.35)` — a glossy gradient
  pill with a colored glow is the exact visual language of a "Buy Now"
  promo button, and nothing else in the app uses a gradient or a colored
  drop-shadow. New: `background:#2563eb;color:#fff;border-radius:9px;
  box-shadow:0 1px 3px rgba(0,0,0,.3)` — flat fill, the app's own existing
  accent blue (same hex as light-mode `--blue`), a neutral (not
  color-tinted) shadow, and the same `9px` corner radius `.reset`/
  `.btn-card` already use instead of a full pill — a pill shape reads more
  "badge/promo," a rounded rectangle reads more "ordinary toolbar button."
  **Deliberately hardcoded, not `var(--blue)`**: `.cta-btn` lives on the
  topbar, which — per the "Accessibility pass" section above — is *always*
  dark regardless of theme (`--topbar-fg`, fixed), same reasoning that
  already makes `.reset` use hardcoded colors instead of theme variables.
  Dark mode's `var(--blue)` is a lighter blue (`#5b8def`) meant for
  buttons/links that sit on a theme-following background; using it here
  would reduce white-text-on-blue contrast rather than improve anything,
  since the background it would render against (the topbar) never actually
  changes with theme. Confirmed with a screenshot in both themes that the
  button looks identical and correctly contrasted either way (expected,
  since the topbar itself doesn't change).
- **Mobile now defaults to the Inputs tab for a first-time visitor, and
  Dashboard for a returning one** (previously: always Dashboard,
  regardless). The one-line change is `setMobileView(hadSavedState ?
  'dashboard' : 'inputs')` in place of the old unconditional
  `setMobileView('dashboard')`, reusing the exact same `hadSavedState`
  boot-time signal (a real `localStorage` read, set before this line runs)
  that already decides whether to skip `#firstRunBanner` — so "first-time"
  is now treated consistently by both features instead of the banner
  correctly detecting a fresh visitor while the tab default didn't. The
  original reasoning for always defaulting to Dashboard ("the plan is
  already fully computed, show results first") was true but incomplete: on
  a first visit, what's computed is the generic example data, not the
  visitor's own plan, so "results first" was actually "a stranger's
  numbers first." A returning visitor's boot-time computed plan **is**
  their real data, so Dashboard-first is still correct and unchanged for
  them. Desktop is unaffected either way — `data-mobile-view` has no CSS
  effect above the 820px breakpoint, same as every other mobile-tab
  interaction in this file. The wizard's "Done" button (`#wizardCloseBtn`)
  still unconditionally calls `setMobileView('dashboard')` on its own
  click handler, so a first-time visitor who completes the wizard still
  lands on their results immediately afterward, same as before this change
  — confirmed with Playwright (open on Inputs → wizard Step 1 → Next →
  Done → view is `dashboard`).
- **Verified**: `npm test`; a syntax check of both files; Playwright, both
  files — a fresh browser context (no prior `localStorage`) boots to
  `data-mobile-view="inputs"` with no overflow; a context that's made one
  real edit and reloaded (so autosave has written real state) boots to
  `"dashboard"`; desktop is unaffected in either case; the wizard-Done path
  still ends on `"dashboard"` for a first-time visitor; `#wizardBtn`'s
  computed `background-color`/`box-shadow` confirm the flat blue fill and
  neutral shadow landed correctly in both files, with a visual screenshot
  of the topbar in both light and dark mode as a final sanity check.

## 10% early-withdrawal penalty, Rule of 55, and 72(t) SEPP (US only)

Investigating a user-reported scenario (retiring at 34 with a partner working
to 55, all 401(k)/IRA contributions maxed at Roth) surfaced that traditional
withdrawals well before age 59.5 were happening constantly with no
early-withdrawal penalty applied at all — `simulate()`/`simulateHistorical()`
only ever ran withdrawals through `taxFor()`. Added:

- **`singleLifeDivisor(age)`** (next to `rmdDivisor()`): the IRS Single Life
  Expectancy Table (Pub. 590-B, 2022+), ages 18–65, clamped at the edges. This
  is a *different* table from `rmdDivisor()`'s Uniform Lifetime Table (used
  for real RMDs) — the two are for different purposes and their divisors
  don't need to line up at any shared age (Single Life gives smaller
  divisors, since Uniform Lifetime assumes a hypothetical beneficiary 10
  years younger).
- **10% penalty on discretionary traditional/bondTraditional withdrawals**
  before 59.5, unless exempted. Computed once per year as `penalizedFraction`
  (0, 0.5, or 1) right before the withdrawal waterfall, using each partner's
  `age`/`ageB` vs. 59.5 and Rule of 55 eligibility. `traditional`/
  `bondTraditional` are a single pooled household balance (not split per
  partner), so when only one partner is exempt, `penalizedFraction = 0.5` —
  reusing the same 50/50 ownership assumption `traditionalShare` already uses
  for RMDs. The penalty is folded straight into each binary search's `net`
  formula (`net = mid - tax - mid * 0.1 * penalizedFraction`) so withdrawal
  sizing correctly grosses up for it, not applied as an afterthought on top
  of an already-sized withdrawal. Same change applied in parallel to all 5
  binary-search sites: `simulate()`'s smooth-withdrawals traditional draw,
  its non-smooth traditional draw, its bondTraditional draw, and
  `simulateHistorical()`'s `stepTraditional`/`stepBondTraditional`. Tracked
  per-year as `earlyPenalty` and folded into `totalTax` (and thus the Sankey,
  relabeled "Taxes & penalties") in `simulate()`; `simulateHistorical()` has
  no per-row tax breakdown at all (bucket-strategy backtest/Monte Carlo only
  cares about balances/depletion), so the penalty there only reduces net
  withdrawal proceeds, nothing to add to a row.
  *(Update, Batch 1: historical rows now carry the same tax/penalty columns as
  standard rows, including `earlyPenalty`.)*
- **`ruleOf55Enabled`** (checkbox): waives the penalty from age 55–59.5 for
  whichever partner retires at or after 55. Doesn't help a partner retiring
  younger than 55 — real Rule of 55 requires separating from service in the
  year you turn 55 or later.
- **`sepp72tEnabled`** (checkbox): models a mandatory 72(t) SEPP distribution
  via the "RMD method" for a partner retiring before 59.5, running from their
  retirement age through `max(retireAge + 5, 59.5)` (real 72(t) plans must
  run the *longer* of 5 years or until 59.5 — starting younger locks in a
  longer commitment, it doesn't cap out at retireAge+5). Implemented by
  computing `sepp72A`/`sepp72B` alongside `rmdA`/`rmdB` and folding them
  straight in (`rmdA += sepp72A`) *before* any downstream consumer
  (`otherA`/`otherB`, the `profile` object, the forced traditional/
  bondTraditional draw, `flow`) reads `rmdA`/`rmdB` — since SEPP income is
  ordinary income forced out of the account exactly like an RMD, this let
  the whole mechanism ride on RMD's existing plumbing with one edit block
  instead of threading a second variable through every downstream site. The
  un-merged `sepp72A + sepp72B` is still exposed separately as `row.sepp72`
  for display/debugging. Deliberately does **not** exempt further
  discretionary withdrawals beyond the SEPP schedule from the 10% penalty
  (`penalizedFraction`'s exemption check has no 72(t) case) — matches real
  IRS rules, where only the exact scheduled SEPP amount is protected; a
  partner drawing more than their SEPP payment in the same year is still
  penalized on the excess, same as if 72(t) were off. The 72(t)
  "recapture" rule (modifying/stopping a plan early retroactively penalizes
  *all* prior payments) is out of scope and disclosed as such in the
  checkbox's own tooltip, since nothing in this planner can actually trigger
  a stop/modification mid-plan.
- **Live-verified** against a real user scenario (`k401Type`/`iraType` both
  Roth at 100%, retiring at 34): baseline (`ruleOf55Enabled`/
  `sepp72tEnabled` both off) shows a real early-withdrawal penalty from the
  first year traditional actually gets drawn down for need; `ruleOf55Enabled`
  cuts the penalty roughly in half starting at the retiring partner's age 55
  (the other partner, retiring at 34, is never exempt, so `penalizedFraction`
  drops from 1 to 0.5, not to 0); `sepp72tEnabled` shows `sepp72` distributing
  from the day the early-retiring partner stops working, growing with the
  balance/divisor each year, *and* `earlyPenalty` still firing whenever
  discretionary need exceeds that year's SEPP amount — all as designed.
- **Canada has no equivalent to add.** RRSP/RRIF withdrawals carry no
  age-based penalty in Canada at any age — only withholding tax, which is a
  prepayment against the real tax bill already computed via `taxFor()`, not
  an additional cost. `Planner_Canada.html` is untouched; see the CLAUDE.md
  US-vs-Canada divergence list.
- **Verified**: `npm test` (unaffected — all new toggles default off); a
  Playwright run against the real reported scenario with each toggle
  combination showing the expected numbers above and zero `pageerror`
  events; a 390×844 mobile-viewport check confirms no horizontal overflow
  from the two new sidebar checkboxes.

## Post-retirement healthcare shouldn't apply while a spouse still works

A user with a real scenario (Partner B retires immediately at 34, Partner A
works to 55 at $155k) noticed the same 10% penalty investigation's numbers
still looked off even after that fix, and correctly guessed why:
`state.healthcare` ("annual post-retirement health insurance premium") was
being charged for a retired partner from the moment *they* stopped working,
independent of whether their spouse was still employed (and presumably had
group health coverage the retired partner could realistically be added to).
In the reported scenario this meant ~$9,000/yr (half of `state.healthcare`,
growing with inflation) was charged for the retired partner every year from
age 34 to 55 — 21 years — on top of everything the 10%-penalty fix already
found, compounding the premature taxable/traditional drain.

Root cause, in both `simulate()` and `simulateHistorical()`: the healthcare
cost formula (both the flat-premium branch and the ACA-net-cost branch) gated
each partner's own healthcare cost on *that partner's own* `workingA`/
`workingB` flag only — `(workingA ? 0 : state.healthcare/2) + (workingB ? 0
: state.healthcare/2)` — with no cross-check against the *other* partner's
employment. Fixed by introducing `bothRetired = !workingA && !workingB` and
gating the couple's (non-single, non-survivor) healthcare cost — and ACA
eligibility (`acaEligibleA`/`acaEligibleB`), and the Roth-conversion-cap's
separate `acaEligibleNow` check — on `bothRetired` instead of each partner's
individual status: as long as *either* partner still works, neither
partner's `state.healthcare` cost applies (their coverage is assumed to
ride on the working partner's own `healthPremiumA`/`healthPremiumB`, which
the person needs to size to include a non-working spouse if that's their
real premium). Single-person and survivor-period logic are unaffected —
there's no spouse's plan to fall back on in either case, so those branches
keep gating on the individual's own `workingA`/`workingB` exactly as before.

Both the `healthcare` and `healthPremiumA`/`healthPremiumB` field tooltips
were rewritten to state this assumption explicitly, since it's a real,
consequential modeling choice a user needs to know about, not just an
implementation detail — if a retired partner's spousal coverage costs more
than what's already reflected in the working partner's premium field, the
plan will understate healthcare cost during that stretch.

A separate, pre-existing (not introduced by this fix) quirk surfaced while
verifying this: with the ACA subsidy toggle on, `magiProxy` is computed
*before* the withdrawal waterfall runs each year, so it only reflects wages/
pension/RMD/Social Security/Roth-conversion income — a household funding
retirement mostly from discretionary taxable/traditional withdrawals (as in
the reported scenario, once both partners are retired) shows `magiProxy: 0`
and gets a fully-subsidized ACA premium (`healthcare: 0`), which is far more
generous than reality. This is the same known limitation the app's own
"Healthcare, ACA & IRMAA" callout already discloses for capital gains
("modeled brokerage capital gains are not included in this MAGI estimate")
— it just turned out to extend to traditional withdrawals too, and is worth
fixing in its own pass rather than folding into this one.

- **Verified**: `npm test` (both golden scenarios are `singlePerson: true`,
  so this couple-only code path is untouched by them — unaffected either
  way, confirmed passing); Playwright against the real reported scenario
  showing `healthcare: 0` for every year one partner still works, the flat
  premium correctly starting the year both retire when ACA is disabled
  (isolating the `bothRetired` gate from the separate MAGI quirk above);
  zero `pageerror` events; 390×844 mobile-overflow check unaffected (no new
  fields, tooltip text only).

## ACA/IRMAA MAGI proxy now includes a lagged estimate of realized withdrawal income

Follow-up to the spousal-healthcare fix above: verifying it surfaced that
with the ACA subsidy toggle on, a household funding retirement mostly from
discretionary taxable/traditional withdrawals showed `magiProxy: 0` forever
once both partners retired (confirmed live: `healthcare: 0` indefinitely in
the reported scenario once both stopped working) — a far larger subsidy than
reality, since `magiProxy` genuinely never counted that income at all. This
is the same limitation the in-app "Healthcare, ACA & IRMAA" callout already
disclosed for capital gains ("modeled brokerage capital gains are not
included in this MAGI estimate"); it turned out to extend to discretionary
traditional withdrawals too, which the callout hadn't mentioned.

The reason it was ever excluded: `magiProxy` is computed *before* the
withdrawal waterfall runs each year, because it's needed to size that same
year's ACA-subsidized `healthcare` cost, which is itself one of the expenses
that determines how much needs to be withdrawn — genuine circularity, not
an oversight. Fixed the same way a real ACA application handles it: `magiProxy`
now adds the *prior* year's realized `traditionalGross` (discretionary
traditional/bondTraditional withdrawals plus any Roth conversion) and
`taxableGainGross` (realized taxable-brokerage capital gains) as an
estimate, reconciled implicitly each year rather than exactly — the same
"estimate now, true up later via Form 8962" logic the real ACA program
uses. Implementation:

- `traditionalGross`/`taxableGainGross` were previously declared *inside*
  the withdrawal (`else`) branch in `simulate()` only, so they didn't exist
  in a surplus (contributing) year. Moved the declaration above the
  `if (flow >= 0)` check so both are always defined (as `conversionAmount`/
  `0` in a surplus year, or the fuller realized totals in a withdrawal
  year) — `simulateHistorical()` already declared them outside its
  if/else, so no equivalent move was needed there.
- Added `prevTraditionalGross`/`prevTaxableGainGross`, declared once before
  each function's per-year loop (both `simulate()` and
  `simulateHistorical()`), assigned from that year's final
  `traditionalGross`/`taxableGainGross` right after the `if (flow >= 0) {…}
  else {…}` block closes (covers both branches), and read by `magiProxy`
  and the Roth-conversion cap's `preConvMagi` at the top of the *next*
  year's iteration.
- Same lag pattern already existed in this codebase for a structurally
  identical reason — the Guyton-Klinger guardrail multiplier lags a year
  for the same "this year's own withdrawal isn't known yet" reason (see its
  comment a few lines above `prevTraditionalGross`'s declaration).
- `magiHistory[year]` (used for the 2-year IRMAA lookback) now inherits the
  lag automatically, since it's just `magiHistory[year] = magiProxy`, so
  IRMAA at year Y now effectively reflects withdrawal data from year Y-3
  (2-year lookback + 1-year MAGI lag) rather than Y-2 with withdrawals
  excluded outright — described accurately in the updated in-app callout
  rather than left implicit.
- `totalIncome` (the *display-only* running income total shown in the
  table/report, separate from `magiProxy`) was already corrected after the
  withdrawal waterfall runs each year with that *same* year's real
  `traditionalGross`/`taxableGainGross` — left untouched, since it has no
  circularity problem (nothing downstream depends on it to size a
  withdrawal) and was already accurate.
- Rewrote the in-app "Healthcare, ACA & IRMAA" callout and the README's ACA
  bullet to describe the lagged-estimate behavior precisely, rather than
  the flatly-incorrect "capital gains ... not included" line.

- **Verified**: `npm test`; Playwright against the real reported scenario
  shows `magiProxy`/`healthcare` correctly jumping to realistic non-zero
  values starting the year *after* both partners retire (the first
  post-retirement year still shows the old near-zero MAGI, by design — the
  lag needs one year of realized data to catch up); a default-scenario and
  Monte-Carlo-view smoke test (which calls `simulateHistorical()`
  repeatedly) both ran with zero `pageerror` events; mobile-overflow check
  unaffected (no new fields).

## A dedicated Medicare Part B/D + supplement line, split from the pre-65 healthcare premium

The pre-65 `state.healthcare` field (the "annual post-retirement health
insurance premium") was, before this change, doing double duty: pre-65 it
was the gross ACA/retiree premium netted against the ACA subsidy via
`acaNetCost()`; once both partners had aged past 65 it silently fell into
the non-ACA `else` branch and was charged again at *full, unsubsidized face
value*, forever, as a stand-in for Medicare — even though its own tooltip
said "applies once retired and under 65." Investigating a user question
about why healthcare cost jumped from a subsidized ~$1,934/yr at 63–64 back
up to the full $18,000/yr at 65 in a real scenario surfaced this: the jump
wasn't a subsidy phase-out, it was the same input being reused unmodified
as a "Medicare" cost with no relationship to actual Medicare pricing, and
gated on `bothRetired` alone (couple case) rather than on age at all, so a
still-working 66-year-old with a retired spouse would get $0 charged for
either era — clearly wrong once traced through.

Fix: added a second field, `state.medicareYearly` (default $10,000/yr
household, i.e. roughly Part B + Part D + a Medigap/supplement policy for
two people at 2026 prices — noticeably less than an $18,000 pre-65 ACA
family premium, which is realistic since Medicare is materially cheaper
than marketplace coverage), and split the "who pays what, when" logic
cleanly by age rather than by household retirement status:

- **Pre-65 branch** (`acaEligibleA`/`acaEligibleB`, unchanged trigger
  conditions: both partners retired AND that specific partner under 65):
  nets `state.healthcare` against the ACA subsidy when `acaEnabled`, or
  charges it flat otherwise. The flat (non-ACA) fallback branch was also
  rewritten to reuse `acaEligibleA`/`acaEligibleB` instead of `bothRetired`
  alone, so it now actually respects the age-65 cutoff its own tooltip
  always claimed, instead of continuing at full price for life.
- **New Medicare block**, evaluated unconditionally right after: for each
  partner, `age >= 65` (`ageB >= 65` for partner B) triggers their half of
  `state.medicareYearly` (the full amount for a single person), regardless
  of `workingA`/`workingB`/`bothRetired` — Medicare eligibility is purely
  age-based in real life, unlike ACA marketplace eligibility, which is why
  this deliberately does **not** reuse the `acaEligibleA`/`acaEligibleB`
  flags. It is never run through `acaNetCost()` (Medicare isn't
  ACA-subsidized), but the existing IRMAA surcharge block right below it
  (already gated on `age >= 65` per partner, already lag-aware) stacks on
  top unchanged — it was already forward-compatible with this addition.
- Net effect for a couple with a gap between the partners' ages: the
  younger, still-under-65 partner can keep drawing an ACA-subsidized
  premium (if retired) while the older, 65+ partner simultaneously draws
  Medicare — previously impossible, since the old code only had one
  household-wide `healthcare` number gated on both-retired-and-ACA-eligible
  vs. a single unconditional post-65 fallback.
- New `medicareYearly` field: plain `ids`-array money field (same pattern
  as `healthcare`), added to `ESTIMATE_ALWAYS_IDS` (always counted for the
  "still estimated" rollup, same as `healthcare`, since it's not gated
  behind a toggle), and given its own tornado-chart sensitivity lever
  (`medicare`, ±20%) alongside the existing `healthcare` lever — off by
  default, matching `healthcare`/`ltc`/`ss`.
- Rewrote the `#healthcare` field's tooltip (now explicitly "pre-65", with
  a pointer to the new field for coverage after that), added the new
  `#medicareYearly` field's own tooltip, and rewrote the in-app "Healthcare,
  ACA & IRMAA" methodology callout (now "Healthcare, ACA, Medicare &
  IRMAA") to describe both lines' separate trigger conditions precisely.
- `tests/golden.js`'s two shared helper functions (`testDrawdown`,
  `testCompounding` — both run against Planner_US.html AND
  Planner_Canada.html) zero every cost knob including `healthcare`, but
  didn't know about the new field; since one of the drawdown scenario's
  fixed inputs is `ageA: 65, retireAgeA: 65`, the new $10,000 default
  Medicare cost was silently being withdrawn from the very first
  projection year, breaking the golden Roth-balance assertion by exactly
  $10,000. Fixed by zeroing `medicareYearly` in both helpers too, guarded
  by a `document.getElementById('medicareYearly')` existence check so the
  same shared helper still runs cleanly against the Canada file, which has
  no such field (see the US-vs-Canada divergence note in CLAUDE.md — no
  Medicare equivalent exists to build for Canada's provincial coverage).

- **Verified**: `npm test` (after the golden-test fixture fix above, all
  four US/Canada × drawdown/compounding cases pass exact-to-the-cent);
  Playwright against the real reported scenario (partners 1 year apart in
  age) confirms the split works mid-transition — at the row where only the
  younger partner has reached 65, healthcare cost is exactly the older
  partner's still-subsidized ACA half plus the younger partner's new flat
  Medicare half; once both are 65+, cost settles at the full
  `medicareYearly` figure ($10,000) rather than the old, unrelated $18,000
  ACA figure; zero `pageerror` events; mobile-overflow check (390×844)
  unaffected.

## "Both together" / "Gap narrows/widens" shift mode for the ±1yr/±3yr comparison chart

The ±1yr/±3yr comparison chart (`renderChartView()`'s final `else`
branch) always shifted **both** partners' retirement ages by the same `N`
years in the same direction — lines literally labeled "Both −N"/"Both +N".
Raised by a user question: when the two partners retire in different
years, this comparison is effectively dominated by whichever partner
retires *later* — shifting the earlier-retiring partner's date by a year
or three barely moves the outcome (they're already not earning, or their
income is a small piece of the picture during that stretch), while
shifting the later-retiring partner's date moves it a lot. There was no
way to see the two dates converging or diverging without manually editing
one partner's slider and losing the three-line comparison.

Design process (worth preserving — several framings were considered and
rejected before landing here): a per-partner "vary A only / B only"
toggle was proposed first, but doesn't by itself frame the result as
"gap narrows/widens" (it answers "what if one partner's date moves in
isolation," not "what if the two dates move together toward/apart"). A
symmetric-around-the-midpoint approach (both partners move toward or away
from their shared midpoint by N/2 each) was considered next, but rejected
as too abstract — moving *both* dates for a "gap" concept doesn't map
to a single real decision the way "the earlier partner retires later/
earlier, the other partner's plan doesn't change" does. A 2D heatmap/grid
of outcomes across both partners' dates was also considered (and even
mocked up) but rejected in favor of staying a full age-by-age line chart,
consistent with every other chart view in the app.

Landed design: rather than a new, separate chart view, added a second
dimension to the *existing* ±1yr/±3yr chart — a small "Both together" /
"Gap narrows/widens" switch that changes how the `N`-year shift is split
between the two partners, reusing every other piece of that chart
unchanged (magnitude buttons, `renderChart()`, legend mechanics, hover,
colors, aria-labels):

- **Both together** (unchanged default): `deltaA = deltaB = ∓N`.
- **Gap narrows/widens**: only the partner who currently retires *earlier*
  has their date shifted (determined automatically by comparing
  `state.retireAgeA`/`state.retireAgeB` — no manual "pick the anchor
  partner" control); the later-retiring partner's date is held exactly
  fixed. "Closer (−N)" moves the earlier partner's date *later*, clamped
  at the other partner's own date (narrowing can close the gap to zero
  but never overshoots into flipping who's earlier); "Farther (+N)"
  moves it *earlier*, floored at that partner's current age (same floor
  the existing "Both −N" line already used).

Implementation:
- New closure variable `chartShiftMode` (default `'together'`), declared
  alongside `chartView`/`mode`/`logScale`/`mcPathCount` — same category:
  a **display preference, not part of `state`/scenario export**, resets
  on reload.
- New HTML row `#chartShiftModeRow` (mirrors the existing
  `#mcPathCountRow` pattern exactly: small label + a `chart-view-toggle`
  radiogroup), placed directly under the existing `#projectionSubToggle`
  row.
- Visibility/disabled state is recomputed on **every** `renderChartView()`
  call (not just on a view-button click), so it reacts live to
  slider/toggle edits, not just explicit view switches:
  - Hidden entirely when `chartView` isn't `'1yr'`/`'3yr'`, or when
    `state.singlePerson` is true (a "gap between two partners" has no
    meaning for a single-person plan).
  - The "Gap narrows/widens" button specifically disables itself (with an
    explanatory `title` tooltip) when `retireAgeA === retireAgeB` — no
    gap left to narrow — and if `chartShiftMode` was already `'gap'` when
    the dates become equal (e.g. the user just edited a slider), it's
    forced back to `'together'` automatically rather than silently
    rendering a would-be-identical "Closer" line next to "Selected."
- `updateChartShiftModeButtons()` only syncs the two buttons' visual
  state and never calls `render()` itself, specifically so it's safe to
  call from *inside* an in-progress `renderChartView()` pass (the live
  disabled/auto-revert check above) as well as from the click handlers,
  which call `render()` themselves afterward — avoids the recursive-render
  trap that would come from a naive "just call the same setter everywhere"
  approach.
- Legend swatch reuse: "Closer"/"Farther" reuse the exact same
  `.swatch.early`/`.swatch.late` CSS classes "Both −N"/"Both +N" already
  used (confirmed these are purely amber/cyan color classes, not
  semantically tied to "earlier retirement" in CSS) — no new color
  tokens needed.

- **Verified**: `npm test` (all four golden cases, unaffected — this
  feature touches only chart-rendering/UI state, never `simulate()`'s
  math); Playwright against the "Draining bonds" scenario (Partner A
  retires 55, Partner B retires 34 — a 21-year gap) confirms: the switch
  appears/hides correctly across view changes, single-person toggling,
  and the equal-dates auto-revert case; with Partner B's income set to $0
  (as in that scenario), the three Gap-mode lines were visually
  indistinguishable — correct, not a bug, since shifting B's retirement
  date changes nothing when B was never earning income to begin with;
  re-tested with a nonzero Partner B income (screenshot-verified) and the
  three lines diverge exactly as expected, with "Closer" (B retiring
  later) ending with more assets than "Selected" and "Farther" (B
  retiring earlier) ending with less. Zero `pageerror` events;
  mobile-overflow check (390×844) unaffected.

- **Rollout note**: built and verified on a feature branch
  (`retirement-gap-chart`) rather than merged straight to `main` — this
  one gets a visual review from the user first, since it's a new UI
  control rather than a backend calculation fix.

### Follow-up: explicit note text, and a manual "Vary: Partner A/B" picker

Two rounds of user feedback on the branch above, before merging:

1. **"Gap narrows/widens" read ambiguously.** The user's first reaction on
   seeing the feature described was to assume it meant *both* partners
   moving symmetrically toward/away from each other (the
   symmetric-around-the-midpoint design explicitly rejected during the
   design conversation) — when the actual behavior has only ever moved
   *one* partner while holding the other fixed. Fixed by adding explicit
   `noteEl.textContent` under the chart for both shift modes, computed
   from the actual resolved partner/ages each render: `"Only Partner B's
   date moves (currently the earlier of the two); Partner A's stays fixed
   at retirement age 55."` for Gap mode, `"Both partners' dates move
   together, by the same amount."` for Both mode. Words, not just the
   button name, now carry the precise meaning.
2. **Auto-picking "whichever partner is earlier" wasn't enough — the user
   wanted to explicitly choose** which partner is fixed vs. varying,
   independent of who currently retires earlier. Added a second small
   control, `#chartGapPartnerRow` ("Vary: Partner A / Partner B"), shown
   only while Gap mode is active and enabled. New closure variable
   `chartGapPartner` (`null` = auto-track the earlier partner, matching
   the original behavior; `'A'`/`'B'` = an explicit pick that sticks even
   against the grain — e.g. deliberately varying the *later*-retiring
   partner's date while the earlier-retiring partner's date stays fixed,
   which was never possible before this).

   This required generalizing the "Closer"/"Farther" math, which
   previously hard-coded the assumption that the moving partner is always
   the earlier one (so "closer" always meant "retire later," i.e. age
   goes up). With an explicit pick, the moving partner might now be the
   *later*-retiring one, in which case "closer" means the opposite —
   "retire earlier," age goes down. Resolved with a `sign` computed from
   `movingAge <= fixedAge`: `sign > 0` is the original earlier-partner
   case (closer = age + yrs, clamped at the fixed partner's date; farther
   = age − yrs, floored at that partner's current age); `sign < 0` is the
   new against-the-grain case (closer = age − yrs, clamped at the fixed
   partner's date; farther = age + yrs, capped at 70) — same clamp/floor
   bounds as before, just applied in the opposite direction. Both `early`/
   `late` `simulate()` calls read `movingIsA` to decide which argument
   slot gets the computed age and which gets the fixed partner's
   unchanged `state.retireAgeA`/`state.retireAgeB`.

   `updateChartGapPartnerButtons()` follows the same "visual sync only,
   no `render()`, safe to call mid-render-pass" pattern as
   `updateChartShiftModeButtons()` — both buttons always show a
   determinate active state (the explicit pick if there is one, otherwise
   the auto-detected earlier partner), so the picker never reads as
   "nothing selected."

- **Verified**: `npm test` (unaffected, chart/UI-only); Playwright against
  the "Draining bonds" scenario confirms: the partner-row shows/hides
  correctly with Gap mode, the auto-default correctly highlights Partner B
  (the earlier-retiring partner in that scenario), clicking "Partner A"
  switches the moving partner and note text correctly, the pick survives
  toggling back to "Both together" and back to "Gap" (sticky), and — the
  actual new capability — explicitly varying Partner A (the later-retiring
  partner at 55) while Partner B (34) stays fixed produces correctly
  *inverted* Closer/Farther lines relative to the auto-tracked case
  (screenshot-verified: "Closer" tracks lowest since A retiring earlier
  means fewer working years, "Farther" tracks highest). Zero `pageerror`
  events; mobile-overflow check (390×844) unaffected.

## CAGR sweep reorder, ±1yr/±3yr hover-order, and hiding the Gap row when there's no gap (three small follow-ups)

Three quick fixes/tweaks on top of the Gap shift-mode feature above, done in
one sitting after it shipped to `main`:

- **CAGR sweep legend/hover reordered high-to-low.** Was ascending (0% at
  top, 7% at bottom); now descending (7% at top, 0% at bottom), on request
  ("the list should go in order from top to bottom from 7% to 0%"). Colors
  are assigned by rank via a `ratesAsc`/`colorFor` map built *before* the
  final descending sort, not by post-sort array index — otherwise reversing
  display order would also reverse the red-(worst)-to-teal-(best) color
  scale's meaning. Also added: in "Future dollars" (nominal) display mode,
  each line's % label converts to its nominal-equivalent rate (real rate
  compounded with the entered inflation assumption) via a `toNominal()`
  helper, so the label matches what's actually driving the future-dollar
  values on screen — the underlying `simulateAtRealCagr(r)` calls are
  unchanged, only the displayed label.
- **±1yr/±3yr (both "Both together" and "Gap") legend/hover reordered to
  match**: "+N"/"Farther" first, "Selected" in the middle, "-N"/"Closer"
  last — same top-to-bottom convention as the CAGR change above. This is a
  static label-based order (matching the CAGR precedent), not a
  per-hover-point sort by actual value, since the two lines can cross
  depending on the scenario. The hover tooltip's line order comes directly
  from the `series` array passed to `renderChart()`/stored as
  `lastChart.series` (see `handleMove`'s `series.forEach` in
  `initChartHover()`), so reordering that one array reorders both the
  legend *and* the tooltip together — no separate tooltip-specific code
  path exists.
- **The whole `#chartShiftModeRow` (not just the "Gap" button) now hides**
  whenever both partners share a retirement year (or single-person mode),
  instead of showing "Gap narrows/widens" permanently greyed out. Root
  cause of a real "the button doesn't work" report from Android Chrome:
  turned out retireAgeA/B genuinely were equal in the tester's scenario, and
  a disabled-but-visible button read as broken rather than "not
  applicable." With nothing to narrow/widen, "Both together" is the only
  real choice anyway — identical to not having the switch at all — so
  hiding the whole row (the same treatment singlePerson already got) is
  more honest than a dead control. Extensive false-lead debugging happened
  first (slider touch-gesture code, `pointer:coarse` CSS, document-level
  capture-phase listeners, `.range-touch-catcher` overlay bounds — all
  ruled out via headless Playwright mobile emulation, including a full
  synthetic-touch-drag repro) before the person confirmed via manual
  testing that the ages were simply equal.
- **Verified**: `npm test` after each change; Playwright checks of legend
  text/order and hover-tooltip text/order in both real and nominal dollar
  modes; swatch `background-color` sampling confirmed the CAGR color scale
  stayed rank-ordered (teal top → red bottom) after the reorder; a
  mobile-viewport (390×844) overflow check for both the CAGR view and the
  row-hide states (ages equal → hidden, differing → visible, differing
  then equal again → hidden, confirming the existing auto-revert-to-"Both
  together" logic still fires).

## Traditional balance ownership split + independent per-partner 72(t) SEPP (US only)

A user with a real 4x-Roth/3x-Traditional skew between partners asked
whether the existing RMD/penalty/SEPP math's flat 50/50 pooled-balance
assumption (documented in the "10% early-withdrawal penalty" section above)
could meaningfully distort results for a lopsided household, then asked to
make the split itself configurable and to allow 72(t) SEPP to be elected
per partner rather than as one household-wide toggle — matching how a real
72(t) plan is elected on a specific IRA/account, not a whole household.

- **`state.traditionalSharePctA`** (0-100 slider, default 50, US-only,
  hidden via `data-partner-b` in single-person mode): Partner A's assumed
  ownership share of the pooled `traditional + bondTraditional` balance.
  The balance itself is still one pooled household total — this only
  controls how RMD sizing/timing, the 72(t)/early-withdrawal-penalty
  fraction, and 72(t) SEPP sizing divide it between partners. Clamped to
  0-100 in `normalizeState()` (`Number.isFinite` guard, not `|| 50`, since
  a legitimate 0% share is falsy and `||` would wrongly reset it to 50).
- **`traditionalShareA`/`traditionalShareB`** (computed once per loop year
  in both `simulate()`/`simulateHistorical()`, right where the old single
  `traditionalShare` used to be) replace it everywhere: `traditionalShareA
  = traditionalBeforeRmd * pctA`, `traditionalShareB = traditionalBeforeRmd
  * (1 - pctA)`, with `pctA = state.traditionalSharePctA / 100` hoisted
  once near the top of each function (it's a fixed input, doesn't change
  year to year, unlike `traditionalBeforeRmd`). During survivor period or
  single-person mode both collapse to the full pooled balance — the
  ownership split stops meaning anything once there's only one living
  partner — exactly matching the old `traditionalShare`'s
  `singlePerson || isSurvivorPeriod` branch; whichever RMD doesn't apply is
  still zeroed immediately after via the pre-existing
  `isSurvivorPeriod`/`deceasedIsA` guard, unchanged.
- **`sepp72tEnabledA`/`sepp72tEnabledB`** replace the old single
  `sepp72tEnabled` boolean — two independent checkboxes (Partner B's
  hidden via `data-partner-b` in single-person mode) rather than one
  household-wide toggle, so 72(t) can be elected for just one partner's
  account while the other partner's traditional balance is left alone by
  SEPP (real 72(t) plans work exactly this way — elected per IRA, not per
  household). `normalizeState()` migrates old saved scenarios: if `raw`
  has a boolean `sepp72tEnabled` and lacks *both* new fields, both A and B
  inherit that old value (preserves old on/off behavior exactly); if a
  scenario was already saved with the new fields (even picking just one
  partner), that's left alone rather than being re-merged back to "both."
- **`penalizedFraction`** (the 10% early-withdrawal-penalty split, in both
  `simulate()`/`simulateHistorical()`) changed from a hardcoded `0.5` when
  exactly one partner is exempt to `earlyExemptA ? 1 - pctA : pctA` — the
  *non-exempt* partner's real share is what's penalized, not an assumed
  half, so it now moves correctly with the ownership-split slider instead
  of always splitting 50/50 regardless of the real balance split.
- **UI**: a new range slider ("Traditional balance ownership split") added,
  `data-partner-b`-gated like the couple-only fields elsewhere, with a live
  `"NN% / MM%"` readout (`#traditionalSharePctAOut`, wired the same way
  `#basisRatioOut` already was — both the `syncControls()` full-refresh path
  and the per-input live-update path in the `ids.forEach` handler). The old
  single "72(t) SEPP payments" checkbox became two: "72(t) SEPP payments —
  Partner A" and "— Partner B," the latter `data-partner-b`-gated.
  **UI polish pass (V29→V30)**: the slider was moved from the "Withdrawal &
  tax strategy" group into "Assets" (directly under the "Traditional
  retirement" balance field it governs — the natural place to set an
  ownership split for a balance you're looking right at), and its `<small>`
  description was cut from a multi-sentence paragraph down to one short
  line. Both SEPP checkboxes' descriptions were similarly trimmed. `.range-
  value` gained `white-space:nowrap;flex-shrink:0` so the `"NN% / MM%"`
  readout chip can no longer wrap onto two lines when squeezed by a long
  label in the same flex row — a fix that applies to every range-value chip
  in the app, not just this one, since none of them were meant to wrap.
- **MCP tool schema**: `sepp72tEnabled: { type: 'boolean' }` in
  `update_fire_assumptions`'s schema/allow-list replaced with
  `sepp72tEnabledA`/`sepp72tEnabledB` entries;
  `traditionalSharePctA` needed no schema entry since it's a plain numeric
  `ids`-array field (auto-included). `read_fire_projection`'s row output
  (`rmd`, `sepp72: sepp72A + sepp72B`) was left as combined totals — no
  per-partner RMD/SEPP breakdown is exposed on the row today, on either
  side of this change.
- **Verified**: `npm test` (unaffected — defaults are still 50/50 pooling
  and both SEPP toggles off, identical to pre-feature behavior); a
  Playwright check confirming RMD scales *exactly* linearly with the
  slider when only one partner is RMD-eligible (pctA 20 vs. 80 → RMD ratio
  exactly 4.0, matching 80/20); a check confirming SEPP is fully
  independent per partner in a symmetric both-retired-early scenario (0 →
  enabling A alone → enabling both doubles it, confirming no hidden
  coupling between the two toggles); a legacy-scenario-import check
  confirming a saved file with the old boolean `sepp72tEnabled: true` and
  no new fields correctly migrates to both `sepp72tEnabledA`/`B` checked;
  the `data-partner-b` hide-in-single-person-mode check on the new slider;
  a 390×844 mobile-overflow check with the "Withdrawal & tax strategy"
  group expanded.

## Gap-mode "Closer/Farther" labels understated the requested ±1yr/±3yr when clamped by a small age gap

In `renderChartView()`'s 'gap' mode (the "Gap narrows/widens" shift mode
added in the "Both together"/"Gap narrows/widens" section above), the
`closerAge`/`fartherAge` computation was always correct — `closerAge`
clamps at the fixed partner's own retirement age so the moving partner's
date can't overshoot past it — but the legend/tooltip labels
(`Closer (−${label})`/`Farther (+${label})`) always displayed the
*requested* ±1yr/±3yr (`label`), not the *actual* number of years the
line moved. When the two partners' retirement ages were already closer
together than the requested window (e.g. 1 year apart on the ±3yr view),
"Closer" would clamp at a 1-year move but the legend/hover tooltip still
read "Closer (−3 yrs)" — nonsensical, since that line never actually
moved 3 years. Fixed by computing `closerYrs`/`fartherYrs` as
`Math.round(Math.abs(closerAge/fartherAge - movingAge))` and formatting
the label from that actual delta instead of the requested one; unclamped
cases (a normal-sized gap) are unaffected since the actual delta still
equals the requested one there. `ariaSuffix` changed from `"${label}
closer together and farther apart"` to `"up to ${label} closer..."` to
match. When "Closer" clamps short, an extra sentence is appended to the
Gap-mode note explaining why (`"Closer" stops at N yr(s) here since
that's as far as it can move before reaching <fixed partner>'s date.`) —
tested by setting retirement ages 1 year apart on the ±3yr view (legend
correctly reads "Closer (−1 yr)"/"Farther (+2 yrs)") and 5 years apart
(unclamped, reads "Closer (−3 yrs)"/"Farther (+3 yrs)" as before). The
"Both together" mode's own, much rarer clamping case (a partner starting
within ±yrs years of their own retirement date) has the same theoretical
label-accuracy issue but wasn't touched — not what was reported, and an
uneven per-partner clamp there doesn't reduce cleanly to one displayed
number the way the single-partner 'gap' case does.

Also added a pointer in "Both together" mode's note text (when the Gap
toggle is available: `!gapDisabled`) — `Switch to "Gap narrows/widens"
above to instead fix one partner's date and vary only the other's.` —
since a real user reported not knowing which chart/toggle let them fix
one partner's retirement date while varying the other's; the Gap mode's
own note already explained this once selected, but there was previously
no hint of its existence from the default "Both together" view.

## "Gap narrows/widens" renamed to "Fix one partner"; Closer/Farther legend labels name the moving partner

A real user hit the exact ambiguity the "Follow-up: explicit note text..."
section above was trying to head off, despite that fix already being in
place: seeing "Closer (−1 yr)" / "Farther (+1 yr)" in the legend, their
first guess was that *both* partners' dates move toward/away from each
other symmetrically (e.g. reading "Closer (−1 yr)" on a 47/50 scenario as
"48/49" instead of the actual "48/50, B unchanged"). The explanatory
`noteEl.textContent` sentence added previously was correct and already
answered this, but it turned out not to be enough on its own — a user
scanning the legend/tooltip first, before reading the note below the
chart, had nothing there to contradict the "both move" assumption, since
neither the button name ("Gap narrows/widens") nor the bare adjectives
("Closer"/"Farther") name a partner or show a concrete resulting age.

Two changes, both scoped to `renderChartView()`'s 'gap' branch and the
`#chartShiftGapBtn` button:

- **Button renamed** from "Gap narrows/widens" to "Fix one partner" (and
  its `title` attribute, and the two spots — the inline HTML and
  `shiftGapBtn.title` inside `render()` — that both set it, updated to
  match). "Gap narrows/widens" described what happens to an abstract
  quantity (the gap); "Fix one partner" describes what the person
  actually does, which was the part getting lost.
- **Legend/tooltip labels now name the moving partner and their actual
  resulting age** instead of the bare "Closer"/"Farther": `` `${movingLabel} → ${closerAge} (closer)` ``
  / `` `${movingLabel} → ${fartherAge} (farther)` `` — e.g. "Partner A
  → 48 (closer)" — computed from the same `movingLabel`/`closerAge`/
  `fartherAge` values already used to build the `note` sentence, just
  surfaced one level up into the legend/tooltip itself rather than only
  in the note underneath. Since the hover tooltip reads directly from
  each series' `.label` (`renderChartView` → `series` → the canvas
  `mousemove` handler in the chart-tooltip setup), this fix applies to
  both the legend and the hover tooltip with the one label-string change
  — no separate tooltip-formatting code to touch.
- The "Both together" mode's note also now points at the renamed button
  by name: `Switch to "Fix one partner" above to instead hold one
  partner's date and vary only the other's.` (unchanged behavior from
  the previous entry, just following the rename).
- `ariaSuffix` (feeds the canvas's `aria-label`) reworded from "up to
  {label} closer together and farther apart" to name the moving/fixed
  partners and the fixed partner's age explicitly, matching the same
  information now visible in the legend and note.

**Verified**: `npm test`; a 47/50 (±1yr view) scenario with `ageA`/`ageB`
set below both retirement ages (avoiding the degenerate case where a
default `ageA` above the requested retirement age masks the
farther-side clamp) shows "Partner A → 46 (farther)" / "Partner A → 48
(closer)" in both the legend and the canvas hover tooltip; the
"Both together" note correctly names the new button; 390×844
mobile-overflow check clean with the slightly longer button text.

## "Fix one partner" for every couple, the full years either way (US V351, Canada V209, 2027-01-02)

Replaces the closer/farther behavior described in the sections above. The Shift row was hidden for partners with the same
retirement *age* (even with different dates), and the moving partner's line stopped at the other's age. The owner wants to move one
partner with the other held fixed in every case. The row now hides only for one person or a couple retired without pay;
`partnerShift` (`src/shared/core/format/chart-labels.js`) moves the partner the full 1 or 3 years each way, limited by today's age
and 70, and `movingPartner` picks who moves without an explicit choice: the one still working, or whoever retires first by date.

US V352 / Canada V210 gave "Both together" the same limits (`shiftedAges`): somebody still paid past 70 was moved back to 70 and
labelled "-2 years later" (now the plan's line alone, `canShiftDates`), and part-year ages such as 61.1 read "Up to 3 years later"
for a full 3-year move, from the sum's last bits.

## Chart x-axis picker: Partner A age / Partner B age / calendar year (`chartXAxisMode`)

A user reading the ±1yr/±3yr chart with the two partners' retirement
dates apart found it hard to reason about a line in terms of whichever
partner *isn't* on the x-axis (the x-axis has always been Partner A's
age; Partner B's age at any point had to be worked out by hand from the
gap between them), and separately wanted to be able to read the chart in
calendar years instead of an age at all.

**The key insight that made this cheap**: every row every chart draws
from (`simulate()`/`simulateHistorical()`) already carries `.age`
(always Partner A's age) and `.year` (a 0-indexed offset from now,
`age = state.ageA + year`), and the two partners always age in lockstep
(`ageB = state.ageB + year`) — there's no scenario where the "gap"
between the partners' ages changes over the course of one simulate()
call. That means Partner B's age and the calendar year are both just an
**affine transform of the same internal `age`** already being used to
position every point on the x-axis (`x(age) = p.l + ((age - state.ageA)
/ (maxAge - state.ageA)) * (w - p.l - p.r)`, unchanged). So this didn't
need a second simulation, a second data model, or any change to how
points are positioned — only how the axis *labels* are formatted.

- **`chartXAxisMode`** (new closure variable, `'ageA'`/`'ageB'`/`'year'`,
  default `'ageA'`): display-only, same category as `chartView`/`mode`/
  `chartShiftMode` — not part of `state`/scenario export, resets to
  `'ageA'` on reload.
- **`CURRENT_YEAR = new Date().getFullYear()`** (new top-level constant,
  declared once near `chartAxisColor()`/`chartGridColor()`): computed
  from the device clock rather than hardcoded, unlike the existing
  "2026 dollars" real-dollar-mode label elsewhere in the app — a visibly
  wrong chart axis past this year would be a lot more obviously broken
  than a stale dollar-mode label, so this one didn't get to inherit that
  shortcut.
- **`xAxisLabel(age)`** (new helper, the only place that reads
  `chartXAxisMode`): `'ageB'` → `age - state.ageA + state.ageB`; `'year'`
  → `CURRENT_YEAR + (age - state.ageA)`; otherwise the age itself
  (rounded in all three branches). Called from the x-axis tick-drawing
  loop in both `renderChart()` and `renderMonteCarloChart()` (previously
  identical `ctx.fillText(age, x(age), ...)` code in each, now
  `ctx.fillText(xAxisLabel(age), x(age), ...)`) — `x(age)` itself, and
  every other use of `age` for pixel positioning (drawing the lines
  themselves, `drawRetirementMarker`), stays entirely in Partner-A-age
  space, untouched.
- **Deliberately NOT applied to `renderOverlayChart()`** (the saved-
  scenario comparison chart, a separate renderer): `computeOverlaySeriesFor`
  temporarily swaps in each saved scenario's own `state` to simulate it,
  so the ages plotted there aren't all relative to the *live* `state.ageA`
  the way a single chart's rows are — running them through `xAxisLabel()`
  (which reads live `state.ageA`/`state.ageB`) would silently mix each
  scenario's own timeline with whichever one is currently loaded. Left
  reading plain `age` as before, with a comment explaining why.
- **Hover tooltip header** (`renderChart`'s `mousemove` handler): always
  shows all three — `` `${calYear} · Partner A: ${age} · Partner B:
  ${ageBVal}` `` (or just `` `${calYear} · Age ${age}` `` in single-person
  mode) — computed inline the same way as `xAxisLabel()`, regardless of
  which one `chartXAxisMode` currently has on the axis. This was the
  other half of the request: not just letting the axis show a different
  value, but never making the person mentally convert to see the other
  two.
- **UI**: a new `#chartXAxisRow` ("X-axis: Partner A age / Partner B age
  / Year", same `.chart-view-toggle` segmented-button pattern as the
  existing "Shift:"/"Vary:"/"Paths:" rows) added above the ±1yr/±3yr/CAGR
  sub-toggle, visible for all three chart groups (Projection, Historical,
  Monte Carlo) since the x-axis applies to all of them, not just
  Projection. The old static `#chartAgeNote` ("Chart age refers to
  Partner A.") text was removed — the toggle's own active-button state
  now carries that information instead of a separate sentence.
  `updateChartXAxisButtons()` (same visual-sync-only, safe-to-call-mid-
  render pattern as `updateChartShiftModeButtons()`) hides the "Partner B
  age" button in single-person mode and falls back `chartXAxisMode` to
  `'ageA'` if it was `'ageB'` when single-person mode gets turned on —
  same shape as `chartShiftMode`'s `gapDisabled` fallback.
- **Verified**: `npm test`; a scenario with `ageA=40`/`ageB=42` shows tick
  labels 40/50/.../100 on the Partner A axis, 42/52/.../102 on Partner B
  (screenshot-verified, correctly offset by the 2-year gap), and
  2026/2036/.../2086 on Year (offset from `CURRENT_YEAR`); hover tooltip
  header cross-checked against the axis math (e.g. age 68 on the Partner
  B axis correctly showed "2054 · Partner A: 68 · Partner B: 70" in the
  header); toggling `#singlePerson` while on the Partner B axis correctly
  falls back to Partner A age and hides the Partner B button; 390×844
  mobile-overflow check clean, including the new row's own layout on the
  Dashboard tab.

## Chart x-axis picker ported to `Planner_Canada.html` (V4 → V5)

Straight port of the "Chart x-axis picker" section above — the feature
has no US-specific tax logic in it at all (it only reformats how the
existing `age`/`year` fields already on every row are labeled), so this
was a mechanical port once the US version was verified: the
`chartXAxisMode` closure variable, `CURRENT_YEAR`/`xAxisLabel()` next to
`chartZeroLineColor()`, the `xAxisLabel(age)` swap-in on the same two
`ctx.fillText(age, x(age), ...)` tick-drawing call sites in
`renderMonteCarloChart()`/`renderChart()` (Canada's overlay-comparison
chart has the identical third occurrence and was left alone for the same
reason), the hover-tooltip header rewrite, the `#chartXAxisRow` HTML
block (identical to the US markup), and `updateChartXAxisButtons()`/
`setChartXAxisMode()` wired the same way. The old `#chartAgeNote` element
and its `render()` assignment were removed in both files identically.

One structural difference from the US file worth noting for future
ports: Canada does **not** yet have the "Both together"/"Fix one
partner" gap-shift-mode feature (see below), so `renderChartView()`'s
Both/CAGR comparison-line logic in Canada is simpler than the US file's
(no `gapMode` branch) — this port didn't need to touch that logic at
all, since the x-axis picker only affects axis *labeling*, not which
comparison lines get computed.

**Verified**: `npm test` (both files); Playwright check confirming the
toggle buttons render, the default Partner A axis and Year axis produce
identical (correct) tooltip headers for the same hovered point, the
single-person fallback out of Partner B axis works, and no console
errors; 390×844 mobile-overflow check clean.

## Feature-parity audit: `Planner_US.html` vs `Planner_Canada.html` (as of V34/V5)

Prompted by the x-axis-picker port above — a check of what else has
landed in the US file since the two planners' last common commit
(`d616c58`) but never made it to Canada. Not everything is a gap: several
US commits are correctly US-only (documented in this file's "US vs.
Canada" section and in `CLAUDE.md`) because they model something Canada's
tax system doesn't have. Sorted into the two buckets:

**Correctly US-only, not a gap** — RRSP/RRIF withdrawals carry no
age-based penalty, so none of these have a Canadian equivalent to build:
- Traditional-balance ownership-split slider + independent per-partner
  72(t) SEPP (`traditionalSharePctA`, `sepp72tEnabledA`/`B`) — needs a
  US-style age-based mandatory-distribution penalty to matter at all.
- The 10% early-withdrawal penalty / Rule of 55 / 72(t) SEPP feature
  those build on.
- ACA/IRMAA MAGI-proxy lag fix — ACA and IRMAA are US-only concepts.
- Dedicated Medicare Part B/D + supplement cost line — same.
- The `stateTax` `<select>` DOM-sync bug fix — audited at the time
  against Canada's analogous `#province` select, which already had the
  sync line it was missing.

**Real gaps — generic features/fixes with no US-specific logic, not yet
ported**:
- **"Both together" / "Fix one partner" shift mode** for the ±1yr/±3yr
  chart, and everything built on top of it in the same run: the CAGR
  sweep's high-to-low reorder + nominal-mode % labels, the legend/hover-
  tooltip line-order convention (+N/Farther first, Selected middle,
  −N/Closer last), hiding the whole Shift row when both partners share a
  retirement year, the "Vary: Partner A/B" picker, and the "Fix one
  partner" rename with partner-named/resulting-age legend labels. None of
  this touches tax logic — it's chart UI only.
- **`.range-head label small{display:block}` CSS fix** — any range-field
  slider with an inline `<small>` description in its label (Canada has
  several: `incomeA`/`B`, `k401PctA`-equivalents, etc.) runs the
  description text into the end of the label with no line break, same as
  the US file had before that fix. Canada's `.range-head` CSS rule is
  presumably still missing the same line.
- **Post-retirement healthcare shouldn't apply while a spouse still
  works** — confirmed Canada has the *identical* bug: `healthcare` in
  Canada's `simulate()`/`simulateHistorical()` couple branches is gated
  per-partner independently (`workingA ? 0 : state.healthcare / 2` +
  `workingB ? 0 : state.healthcare / 2`) rather than on
  `bothRetired = !workingA && !workingB`, so a retired partner in Canada
  gets charged the full post-retirement healthcare premium even while
  their spouse still works — the exact bug the US fix addressed. Not
  fixed here; flagged for a follow-up pass.

Not yet asked whether to port these — they're bundled asks (one feature
plus its five follow-up refinement commits, one CSS one-liner, one
logic-bug fix), each worth its own verification pass rather than a
blind copy-paste, per this file's own "not a find-and-replace" guidance.

**Update (V7): all three real gaps above ported to Canada**, confirmed
via Playwright and `npm test`:
- The `.range-head label small{display:block}` CSS fix (bundled with the
  `.range-value{white-space:nowrap;flex-shrink:0}` fix from the same
  original US commit) — straight port, no logic involved.
- The healthcare "spouse still working" bug fix — same `bothRetired =
  !workingA && !workingB` gating applied to Canada's `simulate()`/
  `simulateHistorical()` couple branches (Canada has no ACA/IRMAA
  eligibility logic to touch, since that's US-only; only the
  `state.healthcare` cost calc itself needed the fix). Both
  `healthPremiumHint`/`healthcareHint` tooltips updated to state the
  both-retired assumption, matching the US wording adapted for Canada's
  "group benefits plan" terminology. Note: Canada's `projectedExpense()`
  helper (used only for the bond-ladder-tranche sizing and the "current
  expense" display figure, not the actual year-by-year simulation) still
  uses the older `ageA >= retireAgeA` per-partner-independent pattern —
  this is **not a Canada-specific gap**, since the US file's own
  `projectedExpense()` (~line 2950) has the identical unfixed pattern;
  the original US fix commit never touched that helper, only
  `simulate()`/`simulateHistorical()`. Left alone in both files
  consistently; a future pass could fix both at once if it matters.
- The full "Fix one partner" gap-shift-mode chart feature: `chartShiftMode`/
  `chartGapPartner` closure vars, the `#chartShiftModeRow`/
  `#chartGapPartnerRow` HTML (inserted after `#projectionSubToggle`,
  before `#mcPathCountRow`, same position as US), the `gapMode` branch in
  `renderChartView()`'s ±1yr/±3yr else-branch (moving/fixed partner
  detection, closer/farther clamping, actual-vs-requested-yrs label
  math), the late/selected/early legend-and-draw-order convention, the
  row-hides-when-dates-equal-or-single-person logic in `render()`, and
  `updateChartShiftModeButtons()`/`setChartShiftMode()`/
  `updateChartGapPartnerButtons()`/`setChartGapPartner()`. Verified: Vary:
  Partner A/B picker, the clamp-note wording when the partners' gap is
  narrower than the requested ±1/±3 yrs, the shift row correctly hiding
  in single-person mode, and no mobile overflow at 390×844.

## Historical backtest: identify which starting year a line is (`chartHoverEnabled`, V35/V8)

The historical backtest chart (`chartView === 'hist'`) draws one line per
replayed starting year (1928 through however many years back a full
projection-length run of data allows), colored red if that starting year
depleted the portfolio, teal if it survived — but the lines themselves
never said *which* starting year they were, only the color. Two changes,
requested together ("when viewing the red years it'd be interesting to
know which start years cause failures"):

- **`chartHoverEnabled()` now includes `'hist'`** (previously only
  `'3yr'/'1yr'/'cagr'`), and `initChartHover()`'s `handleMove()` branches
  on `chartView === 'hist'` before building the tooltip. The existing
  multi-series tooltip (one line per series, all series' values shown at
  once) doesn't scale to 30-70+ overlapping historical lines, so the hist
  branch instead finds the single line **vertically closest to the mouse**
  at the hovered age (`Math.abs(py - my)`, minimized across `series`) —
  the same "nearest curve" convention most multi-line charting libraries
  use — redraws just that one line bold on top of the others so it's
  visually unambiguous which line the tooltip describes, and shows its
  `startYear`, outcome (`Survived the full projection` / `Depleted at age
  N`), and value at that age. The 3yr/1yr/cagr tooltip path is unchanged
  (still shows every series at once, since there are only ever 2-3 lines
  there). Monte Carlo hover remains disabled — its bootstrapped paths
  don't correspond to a single identifiable historical starting year, so
  there'd be nothing meaningful to name.
- `clearChartHover()` needed no change: it already just calls
  `renderChart(lastChart.series, lastChart.valueFn)` on mouseleave, which
  redraws without the bold highlight since each `renderChart()` call
  starts from a clean canvas.

Implemented and verified in `Planner_US.html` (V35) first, then ported to
`Planner_Canada.html` (V8) — the code is byte-for-byte identical between
the two files at every site touched (`chartHoverEnabled()`, the hist
branch's `noteEl.textContent`, and `handleMove()`'s tooltip-building
block), since none of this touches tax/simulation logic, only chart
rendering that's already shared in shape between the two planners.

**Follow-up (V36/V9)**: the first pass (above) also listed every depleted
starting year by name in `noteEl`'s text. Dropped after feedback that a
rougher scenario — high spending, low returns, an aggressive retirement
age — can fail dozens of the ~40-70 replayed starting years, and a long
comma-separated year list crowds the note area under the chart (`.chart-
note`, outside the fixed-height `.chart-wrap` but still on-page real
estate) for little benefit once hovering any line already identifies it
directly. `noteEl` now just points at hover ("Hover over any line to see
its starting year, outcome, and value at that age.") without enumerating
years; the existing `sub.textContent` success-rate line above the chart
(`Portfolio survived to the end of the projection in X of Y historical
starting years`) already gives the count. The hover-identification
mechanism itself (`chartHoverEnabled()`, the nearest-line `handleMove()`
branch) is unchanged from the V35/V8 pass above.

## Expand-to-fullscreen chart view (V37/V10)

Requested after discussing the CAGR sweep's scale problem (0%/7% real
return lines differ by ~260x by the end of a long projection — see the
git log around this commit for the concrete numbers) and whether zoom/pan
would help; the conclusion there was that log scale (already existed) is
the better fix for a *multiplicative* spread, and zoom was tabled in
favor of this instead, which addresses a different problem: not enough
pixels on screen, especially on a phone.

**Deliberately a CSS-only fixed-position overlay, not the browser's
native Fullscreen API**, because the native API (`element.requestFullscreen()`)
doesn't work for arbitrary elements on iOS Safari — only `<video>` — so it
can't be the sole mechanism for a feature that needs to work identically
everywhere, including the phone this matters most for. `#mainChartCard`
gets a `.chart-expanded` class (`position:fixed;inset:0`, full-viewport,
`display:flex;flex-direction:column`) toggled by `setChartExpanded()`;
`body.chart-scroll-locked` (`overflow:hidden`) is toggled alongside it to
freeze background scroll. `#chartExpandBtn` (a small ⤢ button next to
`#chartLegend`, wrapped together in a flex div so `.result-head`'s
`justify-content:space-between` still only splits two groups — title vs.
legend+button — rather than spreading three items apart) opens it;
`#chartCollapseBtn` (an × pinned `position:absolute` top-right, `display:
none` outside `.chart-expanded`) and the Escape key both close it.

**Why no new canvas-sizing logic was needed**: `renderChart()` already
calls `canvas.getBoundingClientRect()` fresh on every draw and sizes the
canvas (with DPR scaling) to whatever box it's actually sitting in — the
same pattern the "Mobile layout" note above relies on for the Dashboard
tab switch. So entering/leaving the overlay just needs another `render()`
after the CSS class change has actually been painted — done via a
double `requestAnimationFrame` (the first rAF fires before the browser
has necessarily laid out the new size; the second one is scheduled after
that layout pass has happened) rather than a synchronous call, or the
canvas would measure its *old* box.

**Toolbar and content restyled smaller inside `.chart-expanded`**, per
request — all the same DOM elements (`.chart-view-toggle`,
`#chartXAxisRow`, `#chartShiftModeRow`, `#mcPathCountRow`), just tighter
padding/font-size and reduced margins, so the toolbar stays compact and
the canvas (`flex:1`) gets the bulk of the vertical space. `.result-head
p` (the descriptive subtitle) and `.metrics` (the histSuccessCard/
mcSuccessCard rate tiles) are hidden entirely while expanded — legend and
note stay, per explicit request; the subtitle/metrics didn't come up and
were dropped to save space, easy to bring back if that trade-off is
wrong.

**Mobile specifics, discussed before building**:
- `height:100vh;height:100dvh` (the second declaration wins where
  supported, a standard progressive-enhancement fallback pattern) is the
  actual fix for "the expanded chart is slightly taller than the screen
  and needs a small scroll" — that's a stale-viewport-height problem
  (`100vh` on mobile Safari/Chrome doesn't shrink live as the address bar
  collapses/expands), not real content overflow. `dvh` recalculates live.
- **True auto-rotate was investigated and found unreliable enough that
  it can't be the primary mechanism**: `screen.orientation.lock()` isn't
  supported at all on iOS Safari, and Chrome/Android only grants it while
  the page is in real Fullscreen. So instead: a `#chartRotateHint` banner
  ("↻ Rotate your phone for a better view") shows via a pure CSS media
  query (`@media(max-width:768px) and (orientation:portrait)`, scoped
  under `.chart-expanded`) whenever the phone is still in portrait —
  no JS polling needed, it tracks live as the device actually rotates.
  On top of that, `tryEnterLandscapeFullscreen()` opportunistically
  attempts real `requestFullscreen()` + `screen.orientation.lock('landscape')`
  together (chained, since Chrome's orientation lock requires fullscreen
  first) wrapped in try/catch — this succeeds on capable browsers (mainly
  Android Chrome), giving true address-bar-hiding fullscreen and
  auto-rotation, and silently no-ops everywhere else (notably iOS
  Safari), leaving the plain CSS overlay + rotate hint as the fallback
  that works unconditionally. A `fullscreenchange` listener catches the
  case where real fullscreen is exited by some other means (system back
  gesture, hardware Escape) than this page's own collapse button, and
  calls `setChartExpanded(false)` to keep the CSS overlay state in sync
  rather than leaving a stuck "collapsed-fullscreen-but-still-expanded-
  overlay" mismatch; `chartExpanded` is already `false` by the time that
  fires from `setChartExpanded()`'s own `tryExitLandscapeFullscreen()`
  call, so there's no re-entrant loop.
- Real-device verification of the Fullscreen/orientation-lock path
  wasn't possible in this environment (headless Chromium has no real
  screen to rotate); verified instead that it throws no errors and falls
  back cleanly (Playwright's headless context rejects both APIs, which is
  exactly the no-op path this is designed to hit), plus the CSS-overlay
  mechanics themselves (canvas resize, scroll lock, rotate-hint visibility
  tracking a simulated viewport rotation, no mobile overflow at 390×844).

**Found and fixed a real bug from the earlier gap-shift-mode Canada port
(V7) while touching this same CSS block**: `#chartShiftModeRow`/
`#chartGapPartnerRow` both have an inline `style="display:flex;..."`
*and* a `hidden` attribute in their markup. Inline `style` has higher
CSS specificity than the browser's default `[hidden]{display:none}`
user-agent rule, so without an explicit `#chartShiftModeRow[hidden],
#chartGapPartnerRow[hidden]{display:none!important}` override (present
in `Planner_US.html` from the original feature, but missed when porting
to Canada), setting `.hidden = true` in JS left the row visually showing
anyway (`getComputedStyle().display` stayed `'flex'` even though the
`hidden` IDL property correctly read `true`) — confirmed by directly
checking computed style, not just the JS property, in single-person mode
where the whole row is supposed to disappear. Added the missing selector
to Canada's `.chart-view-toggle` CSS rule (along with the also-missing
`.chart-view-toggle button:disabled{opacity:.4;cursor:not-allowed}` rule
the US file has), fixed in the same commit as this feature.

**Follow-up (V38/V11): reflow the toolbar rows horizontally in expanded
mode.** First-pass feedback: on a landscape phone especially, each toggle
row (view/x-axis/±1yr-3yr-CAGR/shift/path-count) still claimed a full
line top-to-bottom regardless of how little width its own buttons
actually needed, compressing the canvas vertically even though there was
spare width doing nothing beside each row.

Wrapped the toolbar rows (`#chartGroupRow` — newly given an id, it was
previously an anonymous `<div>` — through `#mcPathCountRow`) in a new
`#chartToolbar` container. `#chartToolbar{display:contents}` by default
makes the wrapper a complete no-op outside expanded mode: `display:
contents` removes the wrapper from the box-rendering tree entirely, so
its children lay out exactly as if it weren't there — no change to the
normal (non-expanded) view at all, and no need to duplicate any of that
view's existing CSS. Inside `.chart-expanded`, the same selector switches
to `display:flex;flex-wrap:wrap`: each toggle row is already its own
self-contained `display:flex` group (view buttons, or a label + button
group), so as flex *items* of this wrapping row they naturally sit side
by side and only drop to an additional line once they collectively run
out of horizontal room — verified this actually reduces the row count
(2 lines instead of 4-5 for a scenario with the "Fix one partner" shift
row showing, at a simulated 844×390 landscape phone size), which
measurably grew the canvas's available height in the same layout.

Also bumped `#chartExpandBtn` itself from 30×30px to 38×38px under the
existing `@media(max-width:520px)` breakpoint (already used elsewhere in
this file for other mobile-only sizing) — easier to hit reliably with a
thumb; unchanged at desktop widths.

## Bigger expand icon + toolbar-collapse toggle (V39/V12)

Two follow-ups from trying the reflowed toolbar above:

**The ⤢ glyph inside `#chartExpandBtn` looked tiny relative to its
button box.** The button had no `display:flex` centering and only a
`.9rem` font-size, so the glyph sat small and slightly off-center rather
than filling the button. Added `display:flex;align-items:center;
justify-content:center` and bumped the font-size to `1.15rem` (`1.35rem`
under the mobile breakpoint, up from `1.15rem`) — the same rule now also
covers the new `#chartToolbarToggleBtn` below, since both are small
square icon buttons that want identical sizing/centering.

**New `#chartToolbarToggleBtn`** ("⌃"/"⌄", toggling between "Hide chart
options"/"Show chart options") collapses `#chartToolbar` (the whole
view/x-axis/shift/path-count row group added earlier this session)
entirely out of the DOM's visual flow via `display:none!important`, on
top of whatever `display:contents`/`display:flex` state that same
element is already in from the reflow feature — "clear the way for
expanding the chart more vertically once the right settings are picked."
`chartToolbarCollapsed` is a new display-only closure var, independent
of `chartExpanded`.

**Scoped to only where it actually helps, via CSS conditions on both the
button's own visibility and the hiding effect — not JS logic.** On an
ordinary desktop-width, non-expanded view, `.chart-wrap` is a *fixed*
height (it's only `flex:1`, competing with the toolbar for space, inside
`.chart-expanded`), so collapsing the toolbar there wouldn't grow the
canvas at all — there's nothing to gain, so the button stays hidden
(`display:none` by default). It's shown, and the collapse actually has
an effect, under exactly two conditions, matching what was asked for:
`.chart-expanded` (any viewport — the canvas directly grows into
whatever space the toolbar frees up), and `@media(max-width:520px)`
(mobile width, even without expanding — the canvas itself doesn't grow
since `.chart-wrap` is still fixed-height there, but there's less to
scroll past above the chart card, and the expand button stays reachable
right next to it). Both the button's `display` and the
`.chart-toolbar-collapsed #chartToolbar{display:none!important}` hiding
rule use the *same* two conditions (`.chart-expanded.chart-toolbar-
collapsed` and the matching `@media` block), rather than one shared
`.chart-toolbar-collapsed` selector covering all cases — this was
deliberate, to close off a stuck-hidden trap: if the class merely
persisted (e.g. collapsed while expanded, then the person exits expanded
back onto a wide desktop window) but only the *hiding* rule ignored
context while the *button's* visibility rule respected it, the toolbar
could end up invisible with no remaining way to bring it back. As a second,
belt-and-suspenders layer against that same trap, `setChartExpanded(false)`
also explicitly calls `setChartToolbarCollapsed(false)` — so leaving
expanded mode always resets the collapsed flag outright, not just relying
on the CSS scoping alone.

Verified: toggle button hidden at desktop-width non-expanded; visible
and functional once expanded (canvas measurably grew after collapsing,
e.g. 592px → 640px tall in one test run); visible and functional at
390px-wide mobile portrait without expanding (toolbar hides, expand
button stays reachable, no horizontal overflow); collapsing then
exiting expanded mode via Escape correctly resets both the collapsed
class and the icon/toolbar back to their normal state, confirming no
stuck-hidden case. `npm test` unaffected (UI-only), identical behavior
ported to `Planner_Canada.html`.

## X-axis row moved under the chart; toolbar rows pack onto shared lines on desktop (V40/V13)

Two more layout follow-ups, both about giving the canvas more vertical
room without touching `simulate()`/`simulateHistorical()` or any math:

**`#chartXAxisRow` ("X-axis: Partner A age / Partner B age / Year") moved
out of `#chartToolbar` entirely**, from its old spot between
`#chartGroupRow` and `#projectionSubToggle` (above the canvas) to right
after `.chart-wrap` in the DOM, before `.chart-note` — i.e. genuinely
below the chart's x-axis, not just visually deprioritized above it. Its
buttons also shrank (`.78rem`/`5px 10px` padding → `.68rem`/`3px 8px`)
and the row is centered (`justify-content:center`) rather than
left-aligned, since it's reached far less often than the view/shift
toggles and doesn't need to draw the eye the way they do. This is a pure
DOM/CSS move — `chartXAxisMode` (the closure var it drives) and every
function that reads it are untouched, so nothing about which x-axis is
actually plotted changed. Because it's no longer inside `#chartToolbar`,
it's no longer part of that wrapper's `display:contents`/`display:flex`
switch (see the toolbar-reflow section above) or `#chartToolbarToggleBtn`'s
collapse target — it now stays visible under the chart even when the
rest of the toolbar is collapsed, which is correct: collapsing exists to
free up canvas height, and the x-axis row already only costs one thin
line below the chart, not above it competing for the same space as the
canvas. In expanded mode, `#mainChartCard.chart-expanded #chartXAxisRow`
gets a tighter `margin:4px 0 2px` to match the compact expanded spacing
used elsewhere in that view. `#chartToolbar`'s own doc comment and
`#chartToolbarToggleBtn`'s were both updated to drop "x-axis" from their
"(the view/x-axis/shift/path rows)" phrasing, since that's no longer
accurate.

**The remaining toolbar rows (`#chartGroupRow`, `#projectionSubToggle`,
`#chartShiftModeRow` — which already contains the "Vary: Partner A /
Partner B" picker as a nested span — and `#mcPathCountRow`) now pack onto
shared lines on desktop, not just while expanded.** Previously
`#chartToolbar{display:contents}` was a no-op at every width outside
`.chart-expanded`, so on an ordinary wide desktop window each row still
claimed its own full-width line even though there was plenty of
horizontal space to share. Added a `@media(min-width:821px)` block
(reusing the same ~820px breakpoint the rest of the app already uses for
its mobile/desktop switch — see `window.innerWidth <= 820` checks
elsewhere in the script) that applies the *identical* flex-wrap rule set
already used for expanded mode — `#chartToolbar{display:flex;flex-wrap:
wrap;align-items:center;gap:4px 18px}` plus `margin:0;flex:0 0 auto` on
each row — to `#mainChartCard:not(.chart-expanded)` at desktop widths.
Below 820px, `#chartToolbar` still falls through to its default
`display:contents`, so mobile keeps the original one-row-per-line stack
unchanged. `#chartGroupRow`'s own internal `justify-content:space-between`
(between its view-toggle buttons and the "Log scale" checkbox) still
applies inside the row itself; once the row is a shrink-to-fit flex item
rather than a full-width block, that just means the toggle and checkbox
sit directly adjacent with no forced gap between them, which reads fine.

Verified via Playwright at 1280×900: `#chartGroupRow` and
`#projectionSubToggle` land on the same `top` (935–937px, off by a
sub-pixel rounding difference) both in the default ±3yr view and after
switching to ±1yr (which is when `#chartShiftModeRow` would also join
the line, in couple mode with a retirement-age gap); `#chartXAxisRow`'s
top sits below `.chart-wrap`'s bottom edge in all three of normal
desktop, normal mobile (390px, rows still stack, confirmed by differing
`top` values), and expanded mode. `npm test` and the 390×844 mobile
overflow check (`document.documentElement.scrollWidth >
...clientWidth` stayed `false`) both passed. Identical change ported to
`Planner_Canada.html` in the same commit, verified with the same test
producing byte-identical results on both files.

## Toolbar-collapse toggle now also hides the X-axis row (V41/V14)

Follow-up to the X-axis-row move above, requested specifically for
mobile: "the x axis change buttons... take up a lot of the bottom of
the screen" in the expanded/fullscreen view. `#chartXAxisRow` lives
below the canvas (see the previous section), outside `#chartToolbar`,
so `#chartToolbarToggleBtn`'s existing collapse mechanism — which only
ever targeted `#chartToolbar` — didn't touch it; on a phone in landscape
fullscreen, that left the x-axis row as one of the only remaining things
still eating vertical space once the rest of the toolbar was already
collapsed.

Fix: added `#chartXAxisRow` as a second target, alongside `#chartToolbar`,
on both existing hiding-rule selectors — `#mainChartCard.chart-expanded.
chart-toolbar-collapsed #chartToolbar,#mainChartCard.chart-expanded.
chart-toolbar-collapsed #chartXAxisRow{display:none!important}` and the
matching `@media(max-width:520px)` block. No JS changes needed —
`setChartToolbarCollapsed()` only ever toggled the `.chart-toolbar-
collapsed` class and swapped the button icon; CSS was the only thing
that needed to know about the new target. Kept the *exact* same two
scoping conditions used for `#chartToolbar` (expanded at any width, or
`@media(max-width:520px)` even without expanding) rather than inventing
separate conditions for the x-axis row, for the same stuck-hidden-trap
reason documented in the toolbar-collapse section above: whatever
conditions govern the hiding effect must exactly match the conditions
that keep the toggle button itself visible, or a stale collapsed class
could leave a row hidden with no reachable button to bring it back.
`setChartExpanded(false)`'s existing explicit `setChartToolbarCollapsed(false)`
reset (belt-and-suspenders against that same trap) needed no changes
either, since it already un-collapses everything the class controls.

Verified at 390×844 (mobile) in expanded view: canvas height grew from
483px to 671px after collapsing (up from the ~48px gain the toolbar-only
collapse gave on a mobile-width canvas before this change, confirming
the x-axis row's height is now actually being reclaimed); toggling back
restored the row; collapsing then exiting expanded mode via Escape left
neither the collapsed class nor the row's hidden state stuck — both
reset cleanly, matching the desktop toolbar-only case verified
previously. `npm test` and the mobile-overflow check both passed;
identical change ported to `Planner_Canada.html`, verified with the same
test producing byte-identical results on both files.

## Right-justify the "Log scale" checkbox in the packed toolbar; !important-margin bugfix (V42/V15)

Follow-up to the desktop toolbar-packing feature (two sections up):
"Log scale" had lived inside `#chartGroupRow` since before this session,
laid out via that row's own `justify-content:space-between` against the
Projection/Historical/Monte Carlo toggle. That worked as long as
`#chartGroupRow` was a full-width block (the old, unpacked layout) — but
once it became a shrink-to-fit flex item of the packed `#chartToolbar`
(see two sections up), `space-between` had no leftover width inside the
row to distribute, so the checkbox ended up sitting immediately next to
the "Monte Carlo" button instead of pushed to the far right of the card.

Fix: pulled the checkbox out of `#chartGroupRow` into its own sibling
row, `#chartLogScaleRow` (`display:flex;justify-content:flex-end`),
placed *last* in `#chartToolbar`'s DOM order (after `#mcPathCountRow`)
rather than where it used to sit (between `#chartGroupRow` and
`#projectionSubToggle`). Order matters here: `margin-left:auto` on a
flex item pushes *itself and every sibling after it on that line* to the
right edge, not just itself — so putting it anywhere but last would have
shoved whichever rows followed it along too. With it last, only the
checkbox moves, landing flush against the right edge of whichever line
it ends up sharing (or alone on its own line if the preceding rows
already filled the width). On mobile/stacked layout (`#chartToolbar`
still `display:contents` there), `#chartLogScaleRow`'s own
`justify-content:flex-end` right-aligns it within its now-dedicated
full-width row — an improvement over the old behavior, where at narrow
widths the checkbox would wrap onto its own line but sit **left**-aligned
(no partner left for `space-between` to distribute against), which read
as arbitrary rather than intentional.

**Bug found and fixed in the same pass: the desktop/expanded margin
resets for every packed row had silently never been applying.** Each
row (`#chartGroupRow`, `#projectionSubToggle`, `#chartShiftModeRow`,
`#mcPathCountRow`, and the new `#chartLogScaleRow`) carries its own
inline `style="margin:..."` for its normal/stacked-layout spacing (e.g.
`margin:-6px 0 12px`), and the packed-layout CSS tried to reset that to
`margin:0` (or `margin:0 0 0 auto` for the log-scale row) via plain
ID-selector rules. Inline styles beat *any* external stylesheet
selector regardless of specificity (short of `!important`), so those
resets were dead code — confirmed via `getComputedStyle`:
`#projectionSubToggle`'s `marginTop` stayed `-6px` instead of resetting
to `0`, and critically `#chartLogScaleRow`'s `marginLeft` stayed `0px`
instead of becoming `auto`, which is why the right-justify fix above
didn't visibly work until this was also fixed. Small margins like
`-6px` were cosmetically forgiving enough that the packed rows still
looked roughly aligned in earlier screenshots, which is how this went
unnoticed through the two prior toolbar-packing commits — but
`margin-left:auto` failing silently is not forgiving at all, since the
entire right-justify mechanism depends on it. Added `!important` to
both margin resets (the `.chart-expanded` rule and the
`@media(min-width:821px)` rule) to actually win over the inline styles.

Verified via `getComputedStyle` before/after: `#chartLogScaleRow`'s
`marginLeft` went from `0px` (broken) to `auto`/a large computed pixel
value pushing it flush against the card's right edge, matching the
legend's right edge above it, in both expanded and desktop-normal
non-expanded modes. Screenshotted all four combinations (desktop
normal, desktop expanded, mobile normal, mobile expanded/landscape) to
confirm the checkbox lands flush right in every case. `npm test` and
the existing toolbar-packing/shift-mode/toolbar-collapse Playwright
checks from the prior two commits were re-run and still pass unchanged
(this was a CSS-only fix, no JS or DOM-id changes beyond moving
`#chartLogScaleRow`'s position in the markup). Identical fix ported to
`Planner_Canada.html`.

## Collapsible inputs panel on desktop (V43/V16)

First piece of a broader "give desktop more room to work with" ask —
the person also described wanting to hide/delete individual dashboard
cards (e.g. the estimated-fields banner) and drag-and-drop reorder them
with a lock toggle, but explicitly wanted to start with just the
sidebar since it's the lowest-risk, highest-value piece; the other two
are intentionally not built yet.

**Mechanism**: `.workspace` is already a two-column CSS grid
(`minmax(330px,410px) minmax(0,1fr)`, narrowing to a fixed `360px` under
`@media(max-width:1100px)`, and collapsing to a single `1fr` column on
mobile under `@media(max-width:820px)`). A new `#sidebarCollapseBtn`
lives inside `.panel-title` (now wrapping the existing `<h2>`+`<span>`
pair in their own `<div>` so `.panel-title`'s `justify-content:
space-between` has exactly two flex children — the text wrapper and the
button — instead of three, which would've spaced them evenly rather
than pushing the button to the far right). Clicking it toggles a
`.sidebar-collapsed` class on `#workspace`; a
`@media(min-width:821px){.workspace.sidebar-collapsed{grid-template-
columns:52px minmax(0,1fr)}}` rule shrinks the sidebar to a 52px rail,
and `.workspace.sidebar-collapsed .panel>*:not(.panel-title){display:
none}` hides everything in `.panel` except the title bar (so the button
itself, being inside `.panel-title`, always stays visible and
clickable — same "never end up stuck with no way back" principle used
for the chart-expand toolbar-collapse feature). `.workspace{transition:
grid-template-columns .22s ease}` (also desktop-only, and skipped
entirely under `@media(prefers-reduced-motion:reduce)`) animates the
column-width change; the panel's *contents* disappear instantly at the
start of that transition rather than fading with it, which is a
deliberate simplification for this first pass, not an oversight.

**Deliberately scoped to `@media(min-width:821px)`, not a bare
`.workspace.sidebar-collapsed` rule.** `#sidebarCollapseBtn`'s CSS has
no width/positioning of its own beyond the icon-button styling shared
with the chart toolbar's icon buttons, so nothing stops the class from
existing at any viewport width — but ID-selector specificity
(`#sidebarCollapseBtn`) beats the mobile `.panel-title{display:none}`
class rule where they'd otherwise conflict, and more importantly a
*bare* (non-media-scoped) `.workspace.sidebar-collapsed{grid-template-
columns:...}` rule has higher specificity than the mobile
`@media(max-width:820px){.workspace{grid-template-columns:1fr}}` rule
regardless of which is declared later, since two classes beats one —
so without the `@media(min-width:821px)` guard, a sidebar collapsed on
desktop and then viewed on a resized-down/mobile window would corrupt
the mobile single-column layout back into a broken two-column one. The
guard sidesteps the specificity question entirely by making the two
rules mutually exclusive on viewport width. (Mobile also already hides
`.panel-title` outright via its own `display:none`, which independently
makes `#sidebarCollapseBtn` unreachable there too — confirmed via
Playwright's `isVisible()`/bounding-rect checks, not just
`getComputedStyle().display`, since a hidden ancestor doesn't change a
descendant's own *computed* display value, only whether it's actually
painted — this is what the verification below means by "computed
display flex, but 0×0 and not interactable.")

**Persistence is a separate, ungated localStorage key
(`fireCouplePlanner.sidebarCollapsed.v1`), not folded into the existing
autosave blob** (`storageKey` → `{state, mode}`, written by
`writeStorageNow()`). `writeStorageNow()` no-ops entirely until
`hasPersonalizedData` is true (no point autosaving the generic example
data), but a layout preference should stick even on a browser that's
never had real numbers entered — same reasoning that already kept
`mode` inside the gated blob (a plan-shaping choice, saved alongside
the plan itself) distinct from `theme` (not persisted at all, always
re-reads the OS preference fresh). This is a third category: persisted,
but independently of plan data.

**Re-render on transition end, not immediately on click.** Charts size
their canvas from `getBoundingClientRect()` (see `render()`'s existing
DPR-scaling logic), so re-rendering the instant the class toggles would
measure the *old* grid width mid-animation. A `transitionend` listener
on `#workspace`, filtered to `e.propertyName === 'grid-template-
columns'` (the element has no other transitioning properties, but this
guards against ever adding one later), calls the same `render();
syncTopbarHeight(); syncPanelMaxHeight();` trio already used by the
`window resize` handler — reusing that exact function set rather than
inventing a new one, since a sidebar collapse/expand is functionally
just another "the available width changed" event.

Verified via Playwright: collapsing shrinks the panel from 410px to
52px and grows the main chart's canvas from 742px to 1100px wide; a
`<details>` group inside the panel goes to `display:none`; the button's
icon/aria-label/title swap («→»/"Collapse"→"Expand"); the choice
survives a full page reload; expanding restores both the 410px panel
width and the chart's original 742px width exactly. At 390px mobile
width, confirmed via `page.isVisible()` and a 0×0 bounding rect (not
just `getComputedStyle`) that the button is genuinely unreachable, and
`document.documentElement.scrollWidth > clientWidth` stayed `false`
(no overflow introduced). `npm test` passed unchanged (no math touched).
Identical implementation ported to `Planner_Canada.html`.

## Category rail for the inputs sidebar (V44/V17)

Second piece of the same "give desktop more room" request, and the
higher-risk direction the person explicitly chose over the smaller
recommended option: rather than just a jump-nav that scrolls to and
force-opens an existing `<details class="group">`, this actually
*hides* every group but the selected category, cutting down how far
you have to scroll through a long sidebar to reach e.g. "Advanced."
Hide/show of individual dashboard cards and drag-and-drop widget
reordering, both mentioned in the same original ask, remain unbuilt.

**Markup**: the sidebar's existing flat sequence of top-level
`<details class="group">` elements (17 in US, 16 in Canada, each tagged
with a `data-cat` attribute — `scenarios`/`profile`/`timeline`/
`income`/`spending`/`assets`/`housing`/`healthcare`/`extra`/`advanced`)
is now wrapped in `<div class="panel-body" id="panelBody"><nav
class="category-rail" id="categoryRail">` (one button per category,
plus an `all` button) `</nav><div class="category-fields"
id="categoryFields">...groups...</div></div>`, sitting below
`.field-search-wrap` and above where the groups used to start directly.
The one pre-existing *nested* `<details class="group"
id="spendingTiersGroup">` (inside "Household spending") is deliberately
left untagged — `setActiveCategory()` only ever queries direct children
of `#categoryFields` (`#categoryFields > details.group`), so a nested
group is never independently hidden/shown and just rides along with its
parent.

**Filtering is JS-driven `style.display` toggling, not CSS.** CSS has
no way to match one element's `data-cat` against a *different*
element's (the currently-active rail button) state, so
`setActiveCategory(cat)` does the work directly: sets `activeCategory`,
toggles `.active` on the matching rail button, and loops
`#categoryFields > details.group` setting `style.display = ''` (shown)
or `'none'` (hidden) per group, based on whether `cat === 'all'` or the
group's own `data-cat` matches. It also resets `.panel`'s `scrollTop` to
0 — clicking a category while scrolled halfway down the sidebar should
land you at the top of the new filtered set, not wherever the scroll
position happened to be.

**Desktop-only via the same viewport-width pattern already used for the
collapsible sidebar**, not a specificity fight: `#categoryRail{display:
none}` lives inside the existing `@media(max-width:820px)` block, and
`setActiveCategory()` itself checks `window.innerWidth > 820` before
ever hiding a group — so on mobile, no matter what `activeCategory`
currently is, every group always shows (`show = cat === 'all' ||
!isDesktop || group.dataset.cat === cat`). This mirrors the
collapsible-sidebar entry above's reasoning for scoping rather than
relying on CSS specificity, just enforced in JS here since the
filtering itself is JS, not CSS.

**A filter chosen on desktop can't strand a resized-down mobile view.**
The existing `window resize` handler (already calling `render()`,
`syncTopbarHeight()`, `syncPanelMaxHeight()`) now also calls
`setActiveCategory(activeCategory)` — re-running the same filter against
the new width's `isDesktop` check. Crossing down to mobile mid-session
(not just a hard reload) shows every group immediately, and crossing
back up to desktop restores whatever filter was active before, rather
than silently resetting it or leaving it stuck.

**`jumpToSearchField()` and `jumpToEstimateField()` both reset the
filter to `'all'` first**, before doing any of their existing
group-opening/scrolling/focusing work. Without this, a search hit or a
"Review →" jump for a field outside the currently-filtered category
would land inside a `display:none` group — the group would still get
force-opened via its own `<details open>` toggle, but the element stays
invisible and unreachable, and the scroll-into-view math would measure
a zero-size, off-screen target. Resetting to `'all'` first guarantees
the target group is always visible by the time the rest of the function
runs.

**Not persisted to localStorage**, unlike `sidebarCollapsed`. A category
filter is a "where am I looking right now" navigational state, not a
standing layout preference — it always starts at `'all'` on a fresh
load, deliberately, so a returning visitor is never stuck on a narrow
filter they've forgotten about from a previous session.

**Styling** reuses the app's existing small-pill visual language
(`.chart-view-toggle`'s look) rather than a new icon set — text labels
were chosen over icons since ~10 distinct financial categories
("Retirement & healthcare," "Other income," etc.) don't have obvious,
unambiguous pictograms, and this tool's users are already reading dense
text-heavy forms.

Verified via Playwright on both files: clicking a category pill shows
only that category's groups and hides the rest (group count checked via
`getComputedStyle().display`); the default "All" filter matches the
pre-feature behavior exactly (every group visible); a field search hit
and a "Review →" estimated-field jump each correctly reset an active
filter back to "All" and land on/highlight the right field even when it
belongs to a different category than the one previously selected;
resizing down to 390px mobile width shows every group regardless of the
selected filter and hides `#categoryRail` entirely (confirmed 0×0
bounding rect, not just `getComputedStyle`); resizing back up to desktop
restores the previously-active filter; `document.documentElement.
scrollWidth > clientWidth` stayed `false` at 390px. `npm test` passed
unchanged (no math touched). Identical implementation ported to
`Planner_Canada.html`, whose 16 top-level groups map onto the same ten
categories (its single "Province of residence" group takes the
`profile` slot that US splits across two groups; its "Pre-retirement
healthcare" and "Retirement income & healthcare (CPP, OAS, pensions)"
groups both take `healthcare`, mirroring US's ACA/Medicare split).

## Full-width layout on desktop (V45/V18)

Immediate follow-up to the category rail, from a screenshot showing a
~250px empty gap between the browser's left edge and the sidebar on a
wide monitor. Root cause: `main{width:min(1600px,100%);margin:auto;...}`
capped the whole app's content at 1600px and centered it — on anything
wider than that (most modern monitors), the leftover width became two
equal empty margins rather than being handed to the sidebar/dashboard.

**Fix**: dropped the `min(1600px,100%)` cap and the centering `margin:
auto` entirely — `main{width:100%;padding:24px clamp(16px,2.5vw,38px)
54px}` — so `main` always fills the actual viewport width, with only
the existing responsive side padding (already there for normal edge
breathing room at any width) separating content from the browser edge.
`.workspace`'s grid (`minmax(330px,410px) minmax(0,1fr)`) already caps
the *sidebar* at 410px regardless of how wide `.workspace` itself gets,
so the reclaimed width all flows into the dashboard column — the
metrics tiles/charts/tables spread out to fill it rather than the
sidebar stretching absurdly wide.

No other rule in either file referenced the removed `1600px` value (grepped
to confirm), and the `@media(max-width:1100px)` sidebar-width rule and the
`@media(max-width:820px)`/`@media(max-width:520px)` mobile rules are all
keyed to *viewport* width via `@media`, not to `main`'s own width, so none
of them needed touching.

Verified via Playwright at 1400px/1920px/2560px: the sidebar's left edge
sits at a constant ~35-38px from the browser edge at every width (just the
responsive padding) instead of growing with viewport width the way a
centered margin would; `document.documentElement.scrollWidth >
clientWidth` stayed `false` at all three plus 390px mobile; a full-page
screenshot at 2560px confirmed the dashboard's extra width reads as more
breathing room between metric tiles and a wider chart, not as anything
visually broken. `npm test` passed unchanged (no math touched). Identical
one-line change ported to `Planner_Canada.html`.

## Cap the dashboard column's width so widgets don't over-stretch (V46/V19)

Immediate follow-up to the full-width layout change above, from feedback
that the metric tiles and main chart looked "very stretched" on a wide
monitor once `main` itself stopped being capped — four metric tiles
splitting `repeat(4,minmax(0,1fr))` across the full extra width turned
into wide, sparse-looking boxes, and the chart's line data stretched
into a flatter, harder-to-read shape than before.

**Fix**: added `max-width:1400px` to the existing `.content{display:
grid;gap:18px;min-width:0}` rule (the grid column holding the metrics
row, the main chart card, and every other dashboard result-card).
`.content` is a grid item inside `.workspace`'s `minmax(0,1fr)` second
track; with the default `justify-items:stretch` and no `max-width`, it
grew to fill that entire track (all the reclaimed width from the
previous change). Adding the cap makes the browser stop stretching it
past 1400px and fall back to start-aligned positioning within the
track — confirmed empirically (not just assumed from spec reading) that
this lands `.content` flush against the sidebar's side of the dashboard
column, not centered within the remaining space, which is what keeps
this consistent with "the sidebar sits near the left edge" from the
previous change rather than reopening a left-side gap.

**Deliberately one shared cap on the whole column, not per-widget
tuning.** The metrics grid, the chart card, and every table/card below
all read their available width from the same `.content` box, so capping
it once fixes every widget's stretch at the same time — a tornado
chart, Sankey diagram, or any future card added to `.content` inherits
the same sane max-width automatically, rather than needing its own
special-cased rule.

**The expanded/fullscreen chart view is unaffected on purpose.**
`#mainChartCard.chart-expanded` uses `position:fixed;inset:0`, which
takes it out of `.content`'s box flow entirely (fixed positioning is
relative to the viewport, not any ancestor's content box) — confirmed
via Playwright that the expanded chart still measures the full 2560px
viewport width at that test size, not 1400px. Fullscreen is explicitly
meant to use all available screen space; capping it would have
defeated its purpose.

Verified via Playwright on both files at 1400px/1920px/2560px:
`.content`'s rendered width stays exactly 1400px at 1920px and 2560px
(and naturally narrower, unaffected by the cap, at 1400px where there's
no extra width to begin with); a 2560px screenshot showed metric tiles
and the chart back to a normal, readable proportion with the leftover
width appearing as plain empty space to the right of the dashboard
rather than distorting its widgets; the cap holds with the sidebar both
expanded and collapsed; the fullscreen chart still fills the whole
viewport; `document.documentElement.scrollWidth > clientWidth` stayed
`false` at 390px mobile. `npm test` passed unchanged (no math touched).
Identical one-line change ported to `Planner_Canada.html`.

## Per-year Roth conversion ladder optimizer (V47, US-only, `feature/roth-optimizer-per-year` branch)

The existing "bracket optimizer" (`computeRothOptimizer()`) picks one flat
bracket target for the whole conversion-ladder window and exhaustively
evaluates a handful of candidates, so it's already immune to local optima
by construction — but a single flat target can't respond to how MAGI
headroom under the ACA 400%-FPL cliff and the Medicare IRMAA tiers, and
the traditional balance itself, both change from year to year within the
window. This feature adds a second, opt-in optimizer that independently
picks each year's own bracket target instead.

**Override hook.** `solveRothConversion(profile, maxAvailable, yearIndex,
ageKey)` gained a 4th parameter and now checks a closure-level
`rothBracketOverrideByAge` map (keyed by age) before falling back to the
flat `state.rothConvBracket`. A mapped value of `0` is a distinct
sentinel for "skip conversion this year" and short-circuits to `return 0`
immediately — letting it fall through to `bracketCeilingReal` would
incorrectly resolve an unrecognized `0` to the top bracket instead. Only
`simulate()`'s call site passes `age` as `ageKey`; the near-identical
call inside `simulateHistorical()` was deliberately left unchanged,
matching the existing flat optimizer's scope (it also only drives
`simulate()`, never the historical/Monte Carlo path).

**Objective.** `rothScheduleCost(sim)` sums `r.tax + r.healthcare` (real
dollars, via `displayValue()`) across every row of the *entire*
projection, not just the ladder window — a conversion early in the
window can move later-year RMDs, IRMAA tier, and ACA subsidy, so the
cost has to be evaluated on the whole plan, not year-by-year in
isolation. Including `r.healthcare` (IRMAA surcharge + net ACA premium)
alongside tax is the actual gap this feature closes versus the flat
optimizer, whose cost function only ever summed `r.tax`.

**Algorithm: coordinate ascent with 3 structured multi-starts.**
`optimizeRothLadderPerYear(selected)` runs the same cyclic-coordinate-ascent
procedure from three different starting schedules (flat/all-zero/max
bracket), each pass sweeping every active year and, holding all other
years fixed, testing the same small candidate set the flat optimizer
uses (0% + a handful of bracket-fill percentages) and keeping a
candidate only if it strictly lowers `rothScheduleCost` *and* doesn't
shorten `depletedAge` versus `selected.depletedAge` (the plan as
actually configured right now — same reference semantics as the flat
optimizer's guardrail, not a freshly recomputed baseline). A pass that
changes nothing stops the run early; otherwise it's capped at
`ROTH_PER_YEAR_MAX_PASSES = 5`. This provably terminates on its own
(finite candidate grid, monotonically non-increasing cost per accepted
move) — the pass cap is defense-in-depth, not something correctness
depends on.

Plain single-start coordinate ascent can get stuck: two years can each
be individually optimal against the *other's current* value while a
different joint combination is strictly better (a classic 2-variable
trap). Running from 3 qualitatively different starting points is what
catches that — proven with a small synthetic (non-browser) test
reproducing exactly this trap, where single-start provably can't escape
it but the multi-start driver does. Deliberately *not* random restarts:
a financial-planning "recommendation" needs to be deterministic and
explainable, so all three starts are fixed, structured schedules chosen
to be about as far apart as candidates can get (nothing/flat/max),
rather than seeded randomly — confirmed via an idempotency test that
the same inputs always produce the identical output schedule.

**Performance budget.** Calibrated against an in-browser benchmark
(temporarily exposing `simulate` as `window.__bench_simulate` via a
scratch `sed` edit reverted afterward, never committed) measuring
**~0.87ms per `simulate()` call** worst-case (ACA on, MFJ, a wide
20-year window). Two independent caps protect against a pathological
input: `ROTH_PER_YEAR_MAX_WINDOW = 30` years hard-truncates a wider
requested ladder window and sets `truncated: true` on the result;
`ROTH_PER_YEAR_EVAL_BUDGET = 3000` total `simulate()` calls across the
whole multi-start run is a second, independent ceiling that returns the
best schedule found so far and sets `budgetExhausted: true` if hit —
verified by temporarily lowering the budget far below what a real run
needs and confirming it degrades gracefully (best-so-far result, no
hang, no crash) rather than failing silently.

**UI.** A "Per-year optimizer" button inside the existing
`#rothOptimizerCard` (only meaningful once the ladder is on), run on
demand rather than automatically, since a full multi-start run costs
noticeably more than the flat optimizer's single pass. The click
handler yields a frame (`requestAnimationFrame` + `setTimeout(…, 0)`)
before running the blocking coordinate-ascent loop, so the button's
"Optimizing…"/disabled state actually paints first. The result table
re-simulates once more with the winning schedule to read back each
year's real converted dollar amount; a year whose amount comes out
under $1 (the traditional balance already drained by other years'
conversions, so several candidates tie at $0) renders as `"—"` instead
of whichever bracket label the tie happened to land on first — the
initial version showed a specific bracket percentage next to a $0
amount, which read as a meaningful choice that wasn't actually made.

**Test-support exports.** A small, permanent set of `window.__test_*`
globals at the bottom of the IIFE (`__test_simulate`,
`__test_optimizeRothLadderPerYear`, `__test_rothScheduleCost`,
`__test_setRothOverride`, `__test_ROTH_PER_YEAR_CANDIDATES`) — following
the same precedent as the existing `window.fireProjectionRows`/
`window.mcp` tooling exposure — because the strongest correctness check
(brute-forcing every combination on a small 3-year window and
confirming the optimizer lands on the actual minimum-cost schedule)
can't be built through the DOM alone: the UI only ever sets one flat
bracket across a whole window, never a per-year schedule.

**Testing.** `test_roth_optimizer_per_year.js` (ad-hoc, repo root,
committed, run individually — not wired into `npm test`/CI):
- a pure-algorithm (no browser) test reproducing the 2-variable
  local-optimum trap described above, proving single-start coordinate
  ascent gets stuck on it while the 3-start driver escapes it
- a 3-year brute-force cross-check: every one of the 7³ combinations is
  evaluated directly against the real engine and compared to the
  optimizer's output, which must match the true minimum (within $1)
- a 1-year regression against the existing flat optimizer's recommended
  bracket, read from the real DOM
- a guardrail test under a stressed early-retirement scenario, confirming
  the optimizer never returns a schedule that depletes earlier than the
  currently-configured plan
- a determinism/idempotency test (same inputs → byte-identical schedule
  across repeated runs)
- a 20-year performance test asserting the run completes well inside the
  evaluation budget
- an empty-window edge case (ladder off, or zero active years)
- a 46-year edge case confirming the window truncates to 30 years and
  flags `truncated: true`

All 11 tests pass. `npm test` (golden math) and the existing mobile/UI
Playwright checks were re-run and remain green — this feature only adds
a new code path gated behind an explicit button click; it doesn't touch
any existing call site's default behavior.

`Planner_Canada.html` is intentionally untouched: Canada's RRSP meltdown
ladder has no ACA/IRMAA-style income-tested healthcare cliff to optimize
against (see "US vs. Canada" in `CLAUDE.md`), so there's no equivalent
gap for a per-year optimizer to close there.

This feature lives on the `feature/roth-optimizer-per-year` branch, not
yet merged to `main`.

## Multi-lever withdrawal & conversion optimizer: gain harvesting + smoothed withdrawals (V48, US-only, same branch)

Extends the per-year Roth optimizer above with two more independent
levers, generalizing `optimizeRothLadderPerYear()` into
`optimizeMultiLever(selected, { includeRoth, includeHarvest,
includeSmooth })` — each lever off by default, so a run with none checked
is a no-op and any subset can be tried alone or together. Motivated by
asking what ProjectionLab's "capital gain harvesting" and "withdrawal
shielding" features are actually for (see the chat that led here): the
existing engine already tracks per-year cost basis dynamically
(`state.taxableBasis`, updated every withdrawal via `drawTaxable()`'s
pro-rata gain/basis split) but never *managed* that basis on purpose, and
the withdrawal waterfall's taxable-vs-traditional split was either a
fixed order or the existing flat `state.smoothWithdrawals` toggle, never
searched.

**Capital-gain harvesting (`solveGainHarvest()`, `gainHarvestOverrideByAge`).**
Harvesting means selling an in-kind slice of the taxable brokerage
account and immediately buying the same position back: no change in
market exposure or account balance, but the realized gain is taxed now
(often at 0%, in the room under the 0% LTCG bracket) and that slice's
basis resets to today's price — permanently erasing the embedded gain
rather than deferring its tax to a future year that might land in a
higher bracket. Implemented as a second per-year override, mirroring
`rothBracketOverrideByAge`'s exact idiom: `gainHarvestOverrideByAge` is a
`Map<age, 'zero' | 'fifteen' | 0>`, consulted only in `simulate()` (not
`simulateHistorical()`, matching the Roth override's scope), null in
normal operation.

- *Sizing:* `solveGainHarvest()` computes the room under the 0% or 15%
  LTCG bracket ceiling (the same `zeroLimit`/`fifteenLimit`/`deduction`
  constants `longTermGainTax()` uses) net of this year's ordinary income
  and any Roth conversion already decided, capped by whatever MAGI room
  the conversion lever didn't already claim and by how much gain the
  taxable pool can actually supply (`taxablePool * gainRatio`). No
  separate size cap beyond those — "unlimited" per the explicit design
  discussion, since there's no downside to harvesting more within room
  that's already safe.
- *MAGI sharing:* the ACA-cliff/IRMAA-tier `magiCeiling` calculation that
  used to live inside `if (state.rothConvEnabled...)` was pulled out to
  compute unconditionally, so harvesting can use the same ceiling even in
  a plan where the Roth ladder itself is off. The conversion lever gets
  first claim on that shared room each year, harvest is sized off
  whatever's left — a fixed claim order, like every other withdrawal
  waterfall in this file, not a joint per-year optimization; the outer
  coordinate-ascent driver still reaches every achievable combination by
  varying each lever's own target across years independently.
- *Funding and basis update:* the harvested gain is folded into `tax`
  (`taxFor(profile, harvestGain, conversionAmount)`) the same way the
  Roth conversion's tax already is — known up front, unlike a real
  withdrawal's gain, which stays on the existing one-year MAGI lag. Its
  basis effect is one line, applied alongside the conversion's
  traditional→Roth transfer: `taxableBasis = Math.min(taxable,
  taxableBasis + harvestGain)` — the pool itself is untouched (in-kind
  sell/rebuy), only the basis rises by exactly the gain that was just
  taxed. `taxableGainGross` (which used to always start at `0` each year
  and get *overwritten* by the first regular withdrawal's own gain) now
  starts at `harvestGain` and the two withdrawal-branch assignment sites
  were changed from `=` to `+=` so a real withdrawal's gain adds to the
  harvest's rather than replacing it — and both `drawTaxable()` calls in
  that branch now pass `taxableGainGross` (the harvest amount) as
  `priorGains` instead of a hardcoded `0`, so the withdrawal's own
  incremental-tax bisection correctly sees that the harvest may have
  already used up some of the 0%/15% room.
- *A real, non-bug interaction found while verifying this:* forcing a
  harvest in a year that *also* has a real portfolio withdrawal can
  increase total cost, even though the harvest itself is taxed at 0%
  federal — because the harvest's dollar of 0%-bracket room is no longer
  available to the regular withdrawal's own gain that year, which gets
  pushed into a higher bracket instead. This isn't a flaw in the
  mechanism; it's exactly the tradeoff the optimizer exists to detect,
  and it does — `notWorseThanSelected` plus every coordinate always
  including a `0` ("don't harvest") candidate means a forced, unoptimized
  full-window harvest can underperform, but the *optimizer's own*
  recommendation never does (verified below). Confirmed with a favorable
  scenario (bridge income sized to exactly cover spending during the
  harvest window, so there's no same-year withdrawal competing for the
  0% room, and real withdrawals resume once the bridge ends to cash in
  the reset basis) that a genuine win is found and selected when one
  exists.

**Smoothed withdrawals (`includeSmooth`).** `state.smoothWithdrawals` is
a single household-wide toggle (draw taxable/traditional proportionally
to their balances instead of taxable-first), not a per-year choice, so
"optimizing" it doesn't add a per-year coordinate — it just runs the
whole multi-start coordinate-ascent search twice, once with the setting
forced `true` and once forced `false` (`runForSmooth()`), and keeps
whichever produces the lower cost. Doubles the eval budget consumption
of a run but not its structural complexity.

**Generalized driver.** `optimizeMultiLever()` replaces the old
single-Map coordinate-ascent loop with one over a combined coordinate
list — one entry per `(lever, age)` pair for whichever of Roth/harvest is
included this run — cycling through both levers' years together each
pass, so a move in one lever can be found and accepted alongside moves in
the other within the same pass. Five structured starting points (not
three, and not random) cover the corners a two-lever cliff-driven
landscape can create: today's flat Roth setting with no harvest (useful
on its own as "what would the flat optimizer recommend, scored on the
wider objective"), nothing at all, both levers maxed, and each lever
maxed *alone* — the last two specifically so a year where harvesting
alone beats converting (or vice versa) isn't missed just because the
other lever's aggressive start crowded out its MAGI room on the first
pass. The eval budget (`ROTH_PER_YEAR_EVAL_BUDGET`) was raised from 3000
to 6000 to accommodate the larger joint coordinate list and (when
`includeSmooth` is on) the doubled outer loop; benchmarked at a 20-year
window with all three levers on: ~2.3s with just Roth+harvest, ~3.5s
with all three (hits the budget cap and returns the best schedule found
so far) — both well inside "doesn't run for an incredibly long time."
`optimizeRothLadderPerYear()` is kept as a thin Roth-only wrapper around
the general driver (`optimizeMultiLever(selected, { includeRoth: true
})`, reshaping the field names back to the original single-lever shape)
so the existing flat-window card and its whole test suite needed zero
changes.

**UI.** A new, separate `#multiLeverOptimizerCard` — deliberately *not*
nested inside `#rothOptimizerCard` and not gated on
`state.rothConvEnabled`, since harvest-only or smooth-only runs need to
work whether or not the Roth ladder itself is on. Three checkboxes
(`#mlRothLever`/`#mlHarvestLever`/`#mlSmoothLever`), all unchecked by
default and not wired into `state`/scenario export — read directly from
the DOM at click time, the same "display choice, not state" pattern
`SENSITIVITY_LEVERS`' checkboxes already use. The results table's columns
are built dynamically around whichever per-year levers actually ran
(`Roth target`/`Conversion $` and/or `Harvest target`/`Harvest $`), and
hidden entirely when only the smooth lever ran (there's no per-year
schedule to show, just the on/off recommendation in the summary line).
Same async-yield-before-blocking-compute pattern as the per-year Roth
button (`requestAnimationFrame` + `setTimeout(...,0)` so the
"Optimizing…" disabled state actually paints).

**Testing.** `test_multi_lever_optimizer.js` (ad-hoc, committed, run
individually): `solveGainHarvest()` sizing verified against a
hand-computed 0%-bracket ceiling and the `0`-sentinel guard; an
end-to-end basis-correctness test proving a forced harvest schedule
lowers total cost in the favorable scenario described above; a
harvest-only optimizer test confirming it discovers that same win on its
own and never recommends worse than doing nothing; a guardrail test
under a stressed scenario; a monotonic-improvement test (Roth+harvest
together is never worse than either alone); a smooth-lever test
confirming the optimizer's pick matches whichever of forced-on/forced-off
is actually cheaper; a backward-compatibility test that the Roth-only
wrapper still matches the general driver exactly; a determinism test
under the full 3-lever search; a 20-year/all-3-levers performance test;
and a no-levers-checked edge case. All 17 pass, alongside the original
11-test Roth-only suite (still green — the wrapper is trivially
provably-equivalent, but re-run for real rather than assumed) and
`npm test`'s golden math (unaffected — this only adds new code paths
gated behind explicit overrides that default to null/unchecked).

**Bugfix (V49, same branch): display table showed $0/— for every row
despite a real, correctly-costed recommendation.** Reported by a user
whose plan had `rothConvEnabled: false` going in: the optimizer's summary
line correctly claimed real savings, but every row of the Roth columns
read "—"/"$0" regardless. Root cause: `optimizeMultiLever()` sets
`state.rothConvEnabled = true` (when `includeRoth`) only for the duration
of its internal search, then restores it to whatever it was before
returning — matching every other optimizer's no-side-effects precedent.
`renderMultiLeverOptimizer()` then re-simulates *once more*, after that
restore, purely to read each year's dollar amounts for display — but it
only saved/forced/restored `state.smoothWithdrawals` around that second
simulate() call, never `state.rothConvEnabled`. Since `simulate()` gates
the entire conversion-sizing call on `if (state.rothConvEnabled &&
age-in-window)` — a check independent of `rothBracketOverrideByAge` — a
plan with the ladder off going in silently produced `conversionAmount: 0`
for every row in that second, display-only simulate() call, even though
`gainHarvestOverrideByAge`/`rothBracketOverrideByAge` were both set
correctly and `opt.cost` (computed earlier, before the restore) was
correct the whole time. The harvest lever has no equivalent on/off gate
in `simulate()` (`gainHarvestOverrideByAge` alone controls it), so
harvest-only runs were never affected by this bug — only rows from a
`includeRoth` run where the ladder started off. Fixed by adding the same
save/force/restore around `state.rothConvEnabled` in the display
re-simulation that `state.smoothWithdrawals` already had. Verified by
reproducing against the user's exact uploaded scenario file (MA,
`rothConvEnabled: false`, ages 60–63 window): before the fix, all four
Roth rows read "—"/"$0"; after, they show the real recommended schedule
(`12%`/`12%`/`22%`/`22%`, non-zero dollar amounts) while correctly still
showing "—"/"$0" for harvest, since that scenario's 90% basis ratio,
Massachusetts state tax, and enhanced-ACA-subsidy stack genuinely leave
no harvest benefit (confirmed separately, not a symptom of this bug).
No test in the 17-test suite caught this, because all 17 check
`optimizeMultiLever()`'s returned schedule Map directly, never
`renderMultiLeverOptimizer()`'s own display re-simulation — the one place
the bug actually lived.

**Decoupled harvest window (V50, same branch): `gainHarvestStartAge`/
`gainHarvestEndAge`, independent of the Roth ladder's window.** Raised by
the same user, right after the bug report above: "shouldn't gain
harvesting be a life-long strategy?" — a fair critique of a shortcut taken
during the original V48 implementation, which reused
`rothConvStartAge`/`rothConvEndAge` as the harvest lever's active window
purely because both levers already needed the same MAGI-ceiling
machinery. There was never a real coupling reason: a 0%/15% LTCG-bracket
opportunity can exist in any low-income retirement year, whether or not a
Roth ladder is also running that year, so tying harvest to the ladder's
(often much narrower — 3-4 years is typical) window silently understated
its opportunity.

- *New state fields:* `gainHarvestStartAge` (default `55`, matching
  `retireAgeA`'s own default) and `gainHarvestEndAge` (default `100`,
  matching `lifeExpectancyA`'s own default) — i.e. the default window now
  spans a typical full retirement, not a narrow ladder window. Both are
  plain numeric fields added to the `ids` array (auto-wired to
  `state[id] = Number(...)` on input, auto-fed into the
  `update_fire_assumptions` MCP tool schema, no `normalizeState` guard
  needed — same treatment `rothConvStartAge`/`EndAge` already get). New
  sidebar inputs sit directly below the Roth ladder's own start/end age
  fields in "Withdrawal & tax strategy," **not** gated behind any
  checkbox — unlike the Roth fields (gated on `rothConvEnabled`), there is
  no "always apply harvesting to the live plan" toggle; harvesting only
  ever runs inside the multi-lever optimizer's search, so these fields
  are always visible, just inert until the harvest lever is checked and
  Optimize is run.
- *`optimizeMultiLever()` now tracks two independent year lists* instead
  of one shared `activeYears`: `rothYears` (from `rothConvStartAge`/
  `EndAge`) and `harvestYears` (from `gainHarvestStartAge`/`EndAge`),
  each independently capped at `ROTH_PER_YEAR_MAX_WINDOW` (30) with its
  own `rothTruncated`/`harvestTruncated` flag. The coordinate-ascent
  `coords` list and the five structured starting-point Maps
  (`flatRoth`/`zeroRoth`/`maxRoth` vs. `zeroHarvest`/`maxHarvest`) are
  each built from their own lever's year list rather than a shared one.
  `activeYears` is kept as a return field for backward compatibility
  (the "nothing to optimize" check, the results table's row list) but is
  now the **disjoint union** of `rothYears`/`harvestYears`, sorted — the
  two windows don't have to overlap at all, and in the common case
  (Roth ladder narrow, harvest wide) mostly won't.
- *Table display:* `renderMultiLeverOptimizer()`'s results table iterates
  `activeYears` (the union) as before, but a row's Roth/harvest cell pair
  now renders a dimmed "–" (not "—") for any age outside that specific
  lever's own window — distinct from "—", which still means "in-window,
  evaluated, the optimizer chose not to act that year." Conflating the
  two would read as the optimizer having considered and rejected a year
  it never actually searched.
- *`optimizeRothLadderPerYear()`'s wrapper is unaffected* — run with only
  `includeRoth`, `harvestYears` is always `[]`, so `activeYears` equals
  `rothYears` exactly as it did before this change; the original 11-test
  suite needed no changes.
- *Testing:* `test_multi_lever_optimizer.js` updated so every test that
  exercises the harvest lever now sets `gainHarvestStartAge`/`EndAge`
  explicitly (previously relying on `rothConvStartAge`/`EndAge` alone,
  which no longer scopes harvest) — `setupHarvestFavorable()`, the
  depletion-guardrail test, and the 20-year performance test. A new test
  #12 sets the two windows to disjoint age ranges and asserts
  `opt.rothYears`/`opt.harvestYears`/`opt.activeYears` each come back
  correct — the regression test the original 17 didn't have, since they
  never exercised two different windows. All 20 pass.

`Planner_Canada.html` is untouched for the same reason as the per-year
Roth optimizer above: no ACA/IRMAA-style MAGI cliff for gain harvesting
to be optimized against, and Canada's RRSP withdrawals carry no
age-based penalty needing a "smoothed" withdrawal order to protect
against either.

## Gain harvesting removed; replaced with an optimized per-year withdrawal mix (V51, US-only, same branch)

Raised by the same user who filed the V49/V50 reports above, this time as
a direct critique of the harvest lever's value rather than its
mechanics: "it feels like it doesn't really add anything in any
situation," plus the real underlying question the V48 section's harvest
design never actually answered — does `smoothWithdrawals` already
optimize the taxable/traditional/Roth mix, or is there a real optimizer
missing? Both turned out to be correct. `smoothWithdrawals` is (and
always was) a fixed heuristic: a single household-wide "split taxable
and traditional proportionally to balance" rule with no tax/ACA/IRMAA
awareness at all, and Roth only ever touched as a last-resort fallback
once both other buckets hit zero — never a considered lever. And gain
harvesting, despite the V48/V50 write-ups' honest account of a real but
narrow win condition, could not be made to matter in any scenario tried
beyond an engineered best case (bridge income sized to exactly cover
spending during the harvest window, so no same-year withdrawal competed
for the 0% bracket room) — and even that best case only found ~$2,783 of
benefit across a full projection, against ~$27k from the Roth ladder and
~$369k from smoothed withdrawals in the same test scenario. The reason
is structural, not a tuning problem: a real portfolio withdrawal already
realizes its own gain at whatever LTCG bracket applies that year, so a
low-income gap year's 0%/15% bracket room gets consumed "for free" by
ordinary withdrawals whether or not anyone deliberately harvests — there
is rarely unclaimed room left over for harvesting to find.

**Gain harvesting removed entirely.** `solveGainHarvest()`,
`gainHarvestOverrideByAge`, `gainHarvestStartAge`/`gainHarvestEndAge`
(state fields, `ids` entries, and sidebar inputs), `GAIN_HARVEST_CANDIDATES`,
the `includeHarvest` option and its coordinate-ascent branch inside
`optimizeMultiLever()`, the `#mlHarvestLever` checkbox and its table
columns in `renderMultiLeverOptimizer()`, and the `harvestAmount`/
`harvestGain` row fields and test hooks (`__test_setGainHarvestOverride`/
`__test_solveGainHarvest`/`__test_GAIN_HARVEST_CANDIDATES`) are all gone.
`simulate()`'s tax/MAGI/basis lines revert to their pre-V48 shape
(`taxFor(profile, 0, conversionAmount)`, no harvest term in `magiProxy`/
`totalIncome`, `taxableGainGross` starting at `0` again instead of at
`harvestGain`). The V48/V49/V50 sections above are left in place as
historical record per this file's "chronological log" convention, not
because any of that code still exists.

**New lever: optimized withdrawal mix (`withdrawalMixOverrideByAge`,
`WITHDRAWAL_MIX_CANDIDATES`, `withdrawalMixWeights()`).** Rather than
creating new discretionary income the way harvesting and Roth conversions
both do (and therefore needing MAGI-room accounting to avoid tipping an
ACA/IRMAA cliff), this lever is about *how* to fund a spending need that
is already mandatory that year — minimizing MAGI to dodge a cliff/tier is
exactly what the cost function (`rothScheduleCost()`) already scores for,
so no separate ceiling logic is needed the way harvesting required. Each
in-window age can be overridden to one of eight fixed candidates
(`0` sentinel = no override, plus `'taxable'`/`'traditional'`/`'roth'`
(100% from one bucket), `'taxTradHalf'` (50/50, no Roth), `'thirds'`
(even three-way split), `'balanced'` (proportional to all three current
balances), and `'smoothed'` — see below); `withdrawalMixWeights()` maps a
candidate plus the three current balances to a `[taxable, traditional,
roth]` weight triple, consulted inside `simulate()`'s withdrawal branch
ahead of both the `smoothWithdrawals` branch and the plain taxable-first
default. The `'taxable'`/`'traditional'` shares are funded through the
same bisection-for-net helpers the rest of the withdrawal waterfall
already uses (`drawTaxable()`'s pattern for taxable, the equivalent
gross-up-for-tax bisection for traditional); the Roth share, having no
tax gross-up to solve for, is a straight balance draw. Unlike the Roth
ladder, **Roth is a first-class, equally-weighted lever here** rather
than a fallback only reached once taxable and traditional are both
empty — directly answering the question that started this change.

**The `'smoothed'` candidate makes the superset claim provable, not just
observed.** The natural `'balanced'` candidate (all three balances,
Roth included) is *not* mathematically identical to `state
.smoothWithdrawals`'s own formula, which excludes Roth from its
proportional split — so "the mix lever can always find at least as good
an answer as smoothed withdrawals" would otherwise have been an
empirical claim, true in every scenario tried but not guaranteed. Adding
`'smoothed'` as its own candidate — reproducing `smoothWithdrawals`'s
exact two-way (taxable/traditional only, no Roth) formula — makes mix-
only search a literal superset of what `smoothWithdrawals` can find,
verified directly in `test_multi_lever_optimizer.js` (mix-only vs.
smooth-only, on the same scenario, mix-only never scores worse). Smoothed
withdrawals is kept as a normal, separate, coexisting option (the user's
explicit request, not a deprecation) — a fast, easy-to-reason-about
household-wide baseline for anyone who doesn't want to run the fuller
per-year search.

**Automatic window, unlike the Roth ladder's configurable one.** The
Roth ladder keeps its own dedicated `rothConvStartAge`/`rothConvEndAge`
sidebar fields, because converting is optional — there's a real "don't
convert this year" choice outside the window. Funding retirement
spending isn't optional in the same way: every year of retirement needs
*some* withdrawal mix, so there's no meaningful "off" window to expose as
a setting. `optimizeMultiLever()` instead derives the mix window itself:
`min(retireAgeA, retireAgeB)` through `max(lifeExpectancyA,
lifeExpectancyB)` (or just the `A` values in single-person mode), capped
at the same `ROTH_PER_YEAR_MAX_WINDOW` (30 years) safety rail the Roth
window already uses. This is deliberately independent of, and typically
much wider than, the Roth ladder's own window — verified in a dedicated
test (`retireAgeA`/`B` = 60/62, `lifeExpectancyA`/`B` = 75/75 → `mixYears`
= ages 60–75, 16 entries, regardless of a narrower 3-year Roth window set
in the same scenario).

**Driver changes.** `optimizeMultiLever()`'s per-lever option renamed
`includeHarvest` → `includeMix`; the starting-point set grew from five to
six structured (non-random) Maps to cover both levers' corners:
`[flatRoth, zeroMix]`, `[zeroRoth, zeroMix]`, `[maxRoth, zeroMix]`,
`[zeroRoth, balancedMix]`, `[zeroRoth, taxableMix]`, `[maxRoth,
balancedMix]`. `ROTH_PER_YEAR_EVAL_BUDGET` raised 6000 → 8000 to
accommodate the mix lever's larger per-age candidate set (8 candidates
vs. harvest's narrower size-only search) and its typically much wider
window (often full retirement vs. a several-year Roth ladder). Return
shape drops `harvestTruncated`/`harvestYears` in favor of `mixTruncated`/
`mixYears`/`includeMix`; `activeYears` remains the disjoint union of
`rothYears` and (now) `mixYears`.

**UI and display.** `#mlHarvestLever` replaced by `#mlMixLever`
("Optimized withdrawal mix (per-year taxable / traditional / Roth
split)"), with explanatory `<small>` text; `#mlSmoothLever`'s own
`<small>` now explicitly frames it as "the simple version... kept as a
fast, easy-to-reason-about baseline — the mix lever above is a strict
superset of what this can find." The card's intro paragraph explains the
Roth-window-vs-automatic-mix-window split and the "review annually"
framing (below). `renderMultiLeverOptimizer()`'s table replaces the old
"Harvest target"/"Harvest $" columns with "Mix"/"From taxable"/"From
traditional"/"From Roth" — the three dollar columns always show real
numbers straight from each row (`row.taxableWithdrawn`/
`traditionalWithdrawn`/`rothWithdrawn`), not dimmed to "–" outside the mix
window the way the Roth column is, since every year has *some* real
withdrawal mix whether or not the optimizer chose to override it that
year.

**Is this realistic for a retiree to actually do?** The user asked this
directly: can someone really figure out their exact expenses, ACA
subsidy/IRMAA exposure, and taxes for a given year, and pick an exact
withdrawal mix accordingly? Yes, in the same sense the pre-existing Roth
ladder already assumes — this isn't a 30-year plan decided today and
locked in. It models a retiree (or their advisor) reviewing this
annually with that year's actual, already-mostly-known numbers: income
already realized so far, actual ACA subsidy cliffs and IRMAA tier
thresholds as published for that tax year, and a much smaller forecasting
problem (the rest of one year's spending, not three decades of it). The
app is meant to be re-run periodically as a plan evolves, with each run's
recommendation reflecting that year's real situation — not a single
irrevocable schedule. This is exactly the assumption the Roth ladder
already made before this change; the mix lever doesn't introduce a new
one.

**Testing.** `test_multi_lever_optimizer.js` rewritten around a new ACA-
cliff scenario (`setupAcaCliffScenario()`, FL, both partners 45 retiring
at 55, large taxable/traditional/Roth balances, ACA enabled) in place of
the old `setupHarvestFavorable()`. 12 test blocks, 31 assertions, all
passing: `withdrawalMixWeights()` unit tests for every candidate; an
end-to-end test that forcing `'roth'` actually draws primarily from Roth
in the real simulation; mix-only finds a real improvement, respects the
never-worse-than-current-plan guardrail, and picks a non-default
candidate; mix-only is never worse than smooth-only (the superset
property); mix-only respects the depletion guardrail under a stressed
scenario; Roth+mix together is never worse than either alone; the
existing smooth-only A/B and backward-compatibility wrapper tests
(unchanged); determinism under all three levers; a performance test
(well under 15s); a no-levers-checked edge case; and the mix-window
independence test described above. `test_roth_optimizer_per_year.js`'s
original 11-test suite re-verified unaffected (11/11). Golden math
(`npm test`) unaffected.

`Planner_Canada.html` is untouched, for the same reason as every other
lever in this family: the mix lever exists to minimize tax/ACA/IRMAA
impact, and Canada has no ACA/IRMAA-style MAGI cliff for it to optimize
against (RRSP/RRIF withdrawals carry withholding tax already captured in
`taxFor()`, but no age-based penalty or income-tested healthcare cliff).

## Live withdrawal-order toggle: applying a safe subset of the mix lever to the actual plan (V52, US-only, same branch)

Follow-up from the same user, right after the V51 write-up above: could
the main projection actually *use* something like the withdrawal-mix
lever instead of it only existing as a separate what-if report? The
literal ask was a sidebar checkbox alongside `smoothWithdrawals`. The
blocker is cost: `optimizeMultiLever()` is a lifetime coordinate-ascent
search that calls `simulate()` thousands of times on its own, and
`simulate()` itself is already called dozens of times per `render()`
(current settings, ±1yr/±3yr lines, sensitivity sweeps, Monte Carlo
paths) — wiring the full search directly into every keystroke would turn
an instant UI into a multi-second one. Presented three options and the
user picked **"both"**: a new, cheap, always-on live toggle for everyday
use, *and* keep the existing heavier optimizer exactly as it was (an
on-demand report, applied by hand) — deliberately mirroring how the Roth
conversion ladder already offers both shapes (an always-on flat bracket
target, and a separate, heavier per-year optimizer that's a report
only).

**What shipped first was wrong, and the user's own test scenario caught
it — twice.** The first design scored all of `WITHDRAWAL_MIX_CANDIDATES`
(the same proportional-split menu `optimizeMultiLever()` searches) by
simulating each one's this-year-only tax and picking the cheapest. Asked
to compare it against the full optimizer on a real uploaded scenario, the
live toggle turned out to make the plan **~$900k more expensive than
doing nothing at all** — not a rounding difference, a fundamental break.
The bug: a Roth withdrawal is *always* tax-free this year, so a pure
"minimize this year's tax" comparison makes 100%-Roth look like the
free-est option every single year it's available, draining the Roth
balance almost immediately with no regard for whether some future year
actually needs it more. A first fix (only considering Roth-inclusive
candidates once a no-Roth candidate would breach the year's safe MAGI
room) closed that hole but was still **~$270k worse than doing nothing**
on the same scenario. The deeper problem: every candidate in
`WITHDRAWAL_MIX_CANDIDATES` is a fixed *proportional* split — each
bucket's share is sized against `need` independently, so if one bucket's
share exceeds what it actually holds, that shortfall does **not** roll
over into the other two buckets; it falls straight through to the
Roth/cash/bond/home fallback. That's perfectly safe for the full
lifetime search above, which evaluates the actual multi-year depletion
pattern each candidate produces and simply wouldn't pick one that
strands a large balance — but a one-year-only picker has no way to tell
"deliberately leave traditional untouched this year" (a real strategy
the full search does sometimes choose, e.g. to front-load cheap-bracket
traditional withdrawals in a different year) from "accidentally
stranding $433k of traditional while draining cash, bonds, and Roth to
cover a shortfall the untouched money could have covered." It can't
safely choose from that menu at all, full stop — no scoring tweak fixes
it, because the menu's shapes encode multi-year intent a single year
can't evaluate.

**The actual fix: compare *order*, not proportion.** `pickLiveWithdrawalMix()`
was deleted and replaced with `pickLiveWithdrawalOrder()`, which compares
exactly two choices — draw taxable first (falling through fully into
traditional for any shortfall) or draw traditional first (falling
through fully into taxable) — via a small `cascade(traditionalFirst)`
helper that sequences `drawTaxable()` then `solveTraditionalForNet()` (or
the reverse), threading the running `taxableGainGross`/`traditionalGross`
accumulators between the two steps the same way the old mix branch
already did. Both orders are guaranteed to satisfy `need` out of combined
taxable+traditional capacity whenever that combined capacity allows it —
there is no shape in which this can strand one bucket while draining
another, because whichever bucket goes second always absorbs the first's
shortfall. And because taxable-first *is* exactly what the plain default
branch already does, picking whichever of the two costs less this year
can only ever match or beat the default — it degrades gracefully to "no
different from today" rather than degrading catastrophically the way
both broken designs did. `remainingMagiRoom` (same `magiSafeRoom -
conversionAmount` ceiling described below, computed once per year from
the same machinery that sizes the Roth conversion's own room) is folded
into each order's cost via an `overage * 1e6` term, so an order that
would overshoot the year's safe MAGI room is preferred against only when
the other order overshoots it more. Roth is deliberately **not** part of
this decision — it's reached exactly as it always was, as the ordinary
shortfall fallback immediately after this whole branch, once combined
taxable+traditional genuinely can't cover the year.

In practice this makes the live toggle a fairly conservative optimizer:
on the real scenario that exposed both bugs (a 90%-cost-basis taxable
account, which already makes taxable-first the cheapest choice nearly
every year under federal law's flat, generous LTCG brackets), the live
toggle now reproduces the plain default bit-for-bit — genuinely correct,
not a missed opportunity, since taxable-first really is optimal there.
It does diverge in a real, verifiable case: a state with a full
retirement-income exemption (e.g. Illinois, which exempts traditional
withdrawals from state tax entirely but still taxes capital gains) with a
mostly-gain taxable account and a small-enough need to stay inside the
cheap federal ordinary brackets — there, traditional-first is genuinely
cheaper, and the live picker correctly finds it (confirmed via a direct
`pickLiveWithdrawalOrder()` unit test, not just eyeballing output).

**`solveTraditionalForNet()`: a real de-duplication, kept from the
original design.** The mix branch, the `smoothWithdrawals` branch, and
the plain taxable-first default each carried their own copy of the same
24-iteration bisection (solving for how much gross traditional withdrawal
nets a target amount after tax + early-withdrawal penalty) — three
near-identical ~20-line blocks that had already drifted slightly (the
default branch's search bracket started at `[need, need*6+1]`; the
mix/smooth branches used `[0, traditionalShare*3+1]`). Pulling this out
into one shared `solveTraditionalForNet(traditionalBal, targetNet,
taxableGainGross, traditionalGross, profile, penalizedFraction)` was a
prerequisite for the live picker either way (both the abandoned and the
final design need the same bisection), so all three existing call sites
were switched to call it too rather than leaving a fourth copy — this
part of the original design survived the rewrite intact. Standardized on
`[0, min(traditionalBal, targetNet*6+1)]` for every call site (a superset
of the old narrower bounds); verified bit-for-bit identical results
across `npm test`'s golden math, `test_roth_optimizer_per_year.js`
(11/11), and `test_multi_lever_optimizer.js` (31/31) after the refactor.

**Priority order.** The withdrawal branch resolves to (1) an explicit
optimizer-search override (`withdrawalMixOverrideByAge`, only ever set
transiently during an "Optimize" run or its display re-simulation) using
the full proportional-split menu, if one is set for this age; else (2)
`pickLiveWithdrawalOrder()`'s own order-based choice if
`state.withdrawalMixEnabled` and there's a real `need` this year; else
(3) `state.smoothWithdrawals`' 2-way proportional rule if that's on; else
(4) the plain taxable-first default. The sidebar's `smoothWithdrawals`
label notes "(has no effect while 'Optimized withdrawal order' below is
on)", since tier (2) always wins over tier (3) when both are checked.
`row.mixCandidate` reads `'live'` (a display-only marker, not a
`WITHDRAWAL_MIX_CANDIDATES` id) for a year tier (2) actually ran.

**Scope: `simulate()` only, not `simulateHistorical()`.** Same boundary
as the existing `withdrawalMixOverrideByAge`/`rothBracketOverrideByAge`
and `smoothWithdrawals` before it — the historical backtest and Monte
Carlo views keep their own bucket-strategy withdrawal order (cash → bond
reserve → taxable → traditional → Roth, sized for sequence-of-returns
protection), which this live toggle does not touch.

> **Update (Batch 1):** the live mix, smooth withdrawals and applied schedules now
> also apply to the historical backtest and Monte Carlo, in the stock-account step
> of the bucket order only (cash and bonds still go first in a down year). See
> "Batch 1 step 5".

**UI.** Checkbox `#withdrawalMixEnabled`, directly below
`#smoothWithdrawals` in "Withdrawal & tax strategy," off by default,
labeled "Optimized withdrawal order (live)" with `<small>` text explaining
the order-comparison/MAGI-room framing, that Roth isn't touched by it,
and pointing at the fuller optimizer below for anyone who wants more.
Synced in the same block as `smoothWithdrawals` (`syncControls()`) and
wired with its own plain `change` listener (`render()` + `saveInputs()`).
Added to the `update_fire_assumptions` MCP tool's schema and `execute()`
allow-list (boolean, alongside `rothConvEnabled`) — notably,
`smoothWithdrawals` itself was never added to that allow-list in any
earlier version; this new field gets it done correctly rather than
inheriting that pre-existing gap.

**Testing.** `test_live_withdrawal_mix.js` was rewritten from scratch
against the final design (the version written against the deleted
`pickLiveWithdrawalMix()` is gone): the checkbox is off by default; on
the real scenario that exposed both bugs, the live toggle never costs
more than the plain default (bit-for-bit, not just "close"); toggling on
then off reproduces the original plan exactly; a `pickLiveWithdrawalOrder()`
unit test confirms combined taxable+traditional capacity is always used
fully (the specific property the broken designs violated); a companion
test against Illinois confirms it genuinely can and does pick
traditional-first when that's real (not a permanent no-op); and a tiny-
`remainingMagiRoom` test confirms the order still resolves to a real,
fully-funded choice under a tight MAGI ceiling. All 6 pass.
`test_roth_optimizer_per_year.js` (11/11) and
`test_multi_lever_optimizer.js` (31/31) re-verified unaffected. Golden
math (`npm test`) unaffected. Mobile-width check (390×844) clean.

Since `test_live_withdrawal_mix.js` alone would not have stopped the
original broken design from shipping (ad-hoc `test_*.js` scripts aren't
wired into CI), two of its checks were promoted into `tests/golden.js`
as permanent, CI-run invariants: Roth stays at its exact starting balance
across 11 years when combined taxable+traditional comfortably cover
spending (directly encodes the "Roth looks free so it gets drained
immediately" failure mode), and the live toggle's lifetime tax+healthcare
cost matches the plain default's to the cent on the real scenario that
first exposed the bug (encodes "silently worse than doing nothing").
Verified these actually catch the regression: run against a checked-out
copy of the originally-shipped (broken) `pickLiveWithdrawalMix()`
commit, the Roth-untouched check fails immediately — Roth drops from
$500,000 to ~$71,585 instead of staying untouched — confirming the test
has real teeth, not just a passing assertion against current behavior.

`Planner_Canada.html` is untouched, for the same reason the mix lever
itself is US-only (see V51 above): no ACA/IRMAA-style MAGI cliff for a
live picker to avoid tipping.

## "Apply this schedule to my plan": the multi-lever optimizer finally writes back (V54, US-only, same branch)

**The report**, verbatim: a user ran the "Withdrawal & conversion
optimizer" card against a real saved scenario, with the live
`withdrawalMixEnabled` toggle (see V52/V53 above) already on, and
compared the "Selected retirement timeline" table's total-assets figure
at age 62/63 before and after clicking Optimize. It never moved — same
figure to the dollar, which seemed implausible for a dedicated
multi-year search to add literally nothing over the one-year-lookahead
live toggle.

**Root cause: the optimizer never wrote anything back, by design, and
nothing in the UI said so.** `optimizeMultiLever()`/
`renderMultiLeverOptimizer()` only ever set `rothBracketOverrideByAge`/
`withdrawalMixOverrideByAge` (the same transient module-level `let`s the
live toggle's priority-order code already reads) for the duration of one
`simulate()` call — purely to read each year's dollar amounts for the
optimizer card's own result table — then immediately reset both back to
`null`. The main dashboard's own `simulate()` call, a few lines later in
`render()`, never saw them. So "Optimize →" could never move the main
plan no matter what it found; it was a pure report, and the card's own
copy ("this never changes your plan unless you turn a lever on and click
Optimize") actively implied otherwise. Verified empirically before
concluding this was the explanation (not, say, a search bug returning
nothing useful): applying the found Roth-ladder + mix schedule by hand
via the `__test_*` hooks and re-simulating showed a real
**$132,548** (then, after a second confirmation pass with slightly
different inputs, **$128,481**) reduction in lifetime tax + healthcare
cost on the reported scenario — a genuine, non-trivial finding the main
table was silently missing.

**Fix: promote the found schedule into real, persisted state fields.**
`defaults.appliedRothSchedule`/`defaults.appliedMixSchedule` (both `null`
by default) are plain `{age: value}` objects — deliberately plain objects
rather than `Map`s, so they round-trip through `JSON.stringify`/
`localStorage`/scenario export/import exactly like every other state
field, unlike the pre-existing transient override `Map`s. `simulate()`'s
two existing override-read sites each gained one more fallback tier,
*inside the same function* rather than via some new sync step:
- `solveRothConversion()`'s bracket lookup: transient
  `rothBracketOverrideByAge` (if set) → `state.appliedRothSchedule[ageKey]`
  (if present) → flat `state.rothConvBracket`, unchanged.
- The `mixCandidate` line in `simulate()`'s withdrawal branch: transient
  `withdrawalMixOverrideByAge` → `state.appliedMixSchedule[age]` → `0`
  ("no override"), unchanged.

Both reads already only ever reached their per-year map from `simulate()`
proper, never `simulateHistorical()` — `solveRothConversion()` is called
from `simulateHistorical()` *without* the `ageKey` argument at all, so
`.has(undefined)`/`hasOwnProperty(appliedObj, undefined)` are reliably
false there, and the mix-candidate branch's whole withdrawal-order
if/else chain only exists once in the file, inside `simulate()`. So the
new fallback inherits the existing `simulate()`-only scope for free,
without needing a second copy or an explicit guard — same boundary as
the live `withdrawalMixEnabled` toggle and `smoothWithdrawals` before it.

This design means **no module-level sync step is needed anywhere state
gets reloaded** (initial load, localStorage restore, `loadScenario()`,
undo/redo) — every `simulate()` call reads `state.appliedRothSchedule`/
`state.appliedMixSchedule` fresh, so whatever's in `state` is what's
live, full stop. The only remaining moving part is writing to those
fields in the first place.

**`applyMultiLeverSchedule()`** (new): reads `lastMultiLeverRun` — the
`{ opt, options, savings }` from whichever `optimizeMultiLever()` run is
currently showing in the result table, set at the end of
`renderMultiLeverOptimizer()` so "Apply" always applies exactly what's on
screen, never a silently-re-run search. `snapshotForUndo()`s first (so
the existing Undo toast/Ctrl+Z path covers this like any other plan
edit), then: if `options.includeRoth`, turns `state.rothConvEnabled` on
and writes `state.appliedRothSchedule = Object.fromEntries(opt.rothSchedule)`;
if `options.includeMix`, writes `state.appliedMixSchedule` the same way;
if `options.includeSmooth`, sets `state.smoothWithdrawals =
opt.smoothWithdrawals`. Only touches the lever(s) that run actually
searched — applying a mix-only run afterward leaves an already-applied
Roth schedule from an earlier run alone, and vice versa (each is its own
independent field). `syncControls()`/`syncContributionControls()`/
`render()`/`saveInputs()` afterward, same as every other state-mutating
action in the file.

**"Apply" button hidden until a run completes, then disabled (not
re-hidden) when there's nothing worth applying** — `#multiLeverApplyBtn`
starts `hidden` in the markup (there's nothing to apply before the first
run), set visible by `renderMultiLeverOptimizer()` once a run actually
produces a result, and re-hidden by the two early-return paths (no
levers checked; a per-year lever checked but its window has zero active
years). From then on it stays visible but its `disabled` state tracks the
exact same `savings > 1` threshold the summary text's "recommended" vs.
"already as good as" branch already used, with `#multiLeverApplyNote`
explaining why when disabled — a later re-run with less promising levers
disables it again rather than hiding it, so it doesn't jump around.
**(V55 follow-up:** moved from its own row below the result table to sit
directly next to the "Optimize →" button — a person testing this found
it below the (often long) per-year schedule table genuinely hard to
find; now it's impossible to miss once a run finishes, right where the
button that triggered the run still is.)

**(V56 follow-up:** the button now hides itself immediately after being
clicked — `applyMultiLeverSchedule()` sets `#multiLeverApplyBtn.hidden =
true`, its note to `'Applied.'`, and `lastMultiLeverRun = null` as its
last steps before `render()`/`saveInputs()` — rather than sitting there
enabled, inviting a redundant re-click of a schedule that's already live.
It reappears, freshly evaluated, the next time Optimize produces a
result.)

**Why the applied schedule survives a knob round-trip, and why
re-running Optimize right after says "already as good as."** A person
applied a schedule, changed `retireAgeA`, changed it back to its original
value, and found the optimized numbers unchanged — then re-ran the
optimizer and got "already as good as anything these levers found,"
which read as suspicious (why would a dedicated search find nothing?).
Both are correct, not bugs, and follow directly from the V54 design:

- `state.appliedRothSchedule`/`appliedMixSchedule` are ordinary state
  fields now, exactly as sticky as every other checkbox/slider in the
  sidebar — `smoothWithdrawals` or `rothConvEnabled` don't un-check
  themselves when you nudge `retireAgeA` either. Reverting a knob to its
  *exact original value* makes `simulate()`'s output byte-identical to
  before the round trip (it's a pure function of `state`), so "the
  optimized values remain" after a round trip isn't the applied schedule
  surviving something that should have cleared it — it's just determinism
  working correctly: same inputs in, same outputs out, both before and
  after the detour.
- `optimizeMultiLever()`'s `selected` baseline — the thing its
  `currentCost`/"savings" comparison and its depletion guardrail are both
  measured against — has always been "the plan exactly as currently
  configured" (`simulate()` on live `state`), from before Apply existed:
  if someone manually checked `smoothWithdrawals` and ran the per-year
  optimizer, it would correctly search for something better than
  *smoothed withdrawals*, not better than the plain default. Apply just
  means that baseline can now also include a previously-applied optimizer
  schedule. So re-running Optimize with the same schedule still applied
  is asking "is there anything better than the schedule I already found
  and applied?" — and since that schedule either *is* the true optimum
  the search converges to, or is extremely close to it, the honest answer
  is "no, you're already there," not a sign the search silently failed to
  run.

One real, separate risk worth naming: the applied schedule is a frozen
per-age snapshot, not a live formula — if you change something the
original search result actually depended on (the Roth ladder's own
`rothConvStartAge`/`rothConvEndAge` window, ACA/IRMAA-relevant inputs,
account balances, `retireAgeA`/`B` *landing on a genuinely different
value*, not just round-tripped back), the previously-applied schedule
keeps using its original per-age values regardless, which may no longer
be the optimal choice for the new configuration — same staleness risk as
leaving `smoothWithdrawals` checked after a big assumption change, not a
new problem Apply introduced. There's no automatic invalidation; the
applied-status banner (see V54 above) is the standing reminder that a
schedule is active, and re-running Optimize + Apply after a meaningfully
different change is how to refresh it.

**`clearAppliedMultiLeverSchedule(which)`** (new, `which` one of
`'roth'`/`'mix'`/`'both'`): sets the corresponding applied-schedule
field(s) back to `null` and re-renders. Deliberately does *not* also
turn `state.rothConvEnabled` back off — Apply turning the ladder on
behaves exactly like the person checking that box by hand, and clearing
only undoes the *schedule*, not every checkbox Apply happened to flip
along the way; if they want the ladder off entirely they uncheck it
themselves, same as any other box. (Confirmed by test: post-clear state
matches a fresh scenario where the ladder box was checked by hand with
its flat default bracket, to the cent.)

**`renderMultiLeverAppliedStatus()`** (new, called from the main
`render()`, not gated on the card being open or a run having just
happened): an always-current `#multiLeverAppliedStatus` banner at the top
of the optimizer card reading "Applied from the optimizer below: a
per-year Roth conversion schedule (ages X–Y) `clear` and/or a per-year
withdrawal mix (ages X–Y) `clear`" whenever either field is non-null,
hidden otherwise. This exists specifically so a schedule applied in an
earlier session isn't silently invisible on a later page load — unlike
every other toggle in the sidebar, an applied schedule doesn't show up as
a checked checkbox anywhere; the only other sign it's active is the
numbers themselves quietly being different from what the visible
checkboxes alone would produce. The `clear` buttons are plain `.link-btn`
elements with `data-clear-applied="roth"|"mix"`, handled by one delegated
click listener on the banner container rather than per-button listeners
(the banner's own `innerHTML` gets fully rebuilt on every render, so
per-button listeners would need re-attaching every time anyway).

**Validation in `normalizeState()`.** Per this file's own standing rule
("any new enum-like field needs a guard here, or a bad value can
silently corrupt the simulation" — see `CLAUDE.md`), a hand-edited or
stale scenario export carrying a bogus `appliedRothSchedule`/
`appliedMixSchedule` value is sanitized rather than trusted: each key is
coerced to a number and dropped if not finite/in `[0, 120]`; each value
is dropped unless it's literally a member of the bracket-pct menu (`[0,
10, 12, 22, 24, 32, 35]`) or the mix-candidate menu (`[0, 'taxable',
'traditional', 'roth', 'balanced', 'smoothed', 'taxTradHalf',
'thirds']`). Those two allowed-value lists are duplicated inline inside
`normalizeState()` (rather than referencing
`ROTH_PER_YEAR_CANDIDATES`/`WITHDRAWAL_MIX_CANDIDATES`, declared much
later in the file) because `normalizeState()` runs — at module
initialization, before `defaults` is even fully consumed — well before
those `const`s exist; keep both copies in sync if the candidate menus
ever change.

**Layout bug fixed in the same pass: the lever checkboxes were silently
rendering as an auto-placed 2-column CSS grid.** The three lever
`<label>`s lived inside a `<div class="field" style="max-width:520px">`
— but `.field` is the shared *input-row* layout class
(`display:grid;grid-template-columns:minmax(0,1fr) 116px`), meant for a
label-plus-number-input pair, not a free-standing stack of checkboxes.
With three `<label>` children and no `display` override on the wrapper,
the grid's implicit auto-placement put label 1 in row 1's 1fr column,
label 2 in row 1's 116px column (overflowing it badly, since that
label's content — checkbox, text, and a `<small>` description — is far
wider than 116px), and label 3 back in row 2's 1fr column, producing the
enormous, inconsistent blank gaps a screenshot caught. Fixed by dropping
`class="field"` entirely and wrapping the three labels in a plain
`display:flex;flex-direction:column;gap:12px` div instead, and by
restructuring each label's own markup (`display:flex;align-items:
flex-start`, checkbox then a `<span>` holding the label text and a
`display:block` `<small>` on its own line beneath it) so a label's
description wraps under its own checkbox instead of becoming a sibling
flex item fighting for horizontal space. No other `.field`-classed
wrapper in the file holds more than one label, so this was a one-off
misuse, not a pattern needing a wider audit.

**Testing.** New `test_apply_optimizer_schedule.js` (17/17 passing):
`appliedRothSchedule`/`appliedMixSchedule` are `null` by default; Apply
is enabled after a run with real savings; clicking Apply actually moves
the main plan's own `simulate()` output (the exact failure mode
reported, re-created and shown fixed) and turns `rothConvEnabled` on;
both applied fields land as non-empty plain objects; the applied
schedule survives a full page reload via the ordinary `localStorage`
autosave path (and the banner is visible immediately on reload, not just
mid-session); clearing removes just the schedule fields (ladder checkbox
stays on, confirmed to match a hand-checked equivalent to the cent) and
hides the banner; applying only the mix lever on a second run leaves an
already-applied Roth schedule from an earlier run byte-for-byte
untouched; and `normalizeState()` drops a negative/non-numeric age, an
out-of-menu bracket value, and an unrecognized mix-candidate string from
a hand-edited imported scenario while keeping the valid entries
alongside them. `npm test` (golden math, including the two V53 live-mix
checks), `test_multi_lever_optimizer.js` (31/31), `test_live_withdrawal_
mix.js` (6/6), and `test_roth_optimizer_per_year.js` (11/11) all
re-verified unaffected — the two new `solveRothConversion()`/
`mixCandidate` fallback tiers are no-ops for every one of those existing
tests, since none of them ever populate `state.appliedRothSchedule`/
`state.appliedMixSchedule`. Mobile-width check (390×844) on the expanded
optimizer card clean. Visual check via Playwright screenshot confirmed
both the layout fix (labels now stack in one column, descriptions
wrapping underneath instead of off to the side) and the applied-status
banner/Undo-toast integration render correctly.

## Category rail now works on mobile, not just desktop (V57 US / V20 Canada, both files)

The sidebar's category filter rail (`#categoryRail`, the "All / Scenarios /
Profile & taxes / ... / Advanced" pills above the assumption groups,
`setActiveCategory()`) was desktop-only from the day it shipped — the
`@media(max-width:820px)` block had a flat `.category-rail{display:none}`
rule, and `setActiveCategory()` itself had `const isDesktop =
window.innerWidth > 820;` gating the actual group-hiding logic
(`show = cat === 'all' || !isDesktop || group.dataset.cat === cat`), so
even un-hiding the CSS alone would have produced a rail full of no-op
buttons. A user flagged this directly as "a huge improvement" they wanted
on mobile too, after already living with it on desktop.

Fix, applied identically to both planner files:

- CSS: replaced the mobile `.category-rail{display:none}` rule with
  `.category-rail{padding:10px 20px 2px;scroll-margin-top:calc(var(--mobile-sticky-h,0px)
  + var(--field-search-h,0px))}` — the padding matches the rail's existing
  desktop spacing, and the `scroll-margin-top` is what makes a
  programmatic `scrollIntoView()` land below the sticky
  status-bar/tabs/search stack instead of underneath it.
- `setActiveCategory()`: dropped the `isDesktop` gate entirely (filtering
  is now unconditional at every width) and added an opt-in `{scrollToRail
  = false}` second parameter. When true (mobile only), it calls
  `rail?.scrollIntoView({behavior:'smooth', block:'start'})` after
  filtering, since mobile's `.panel` has no independent scroll container
  (`position:static` there — see the max-width:820px rule) so tapping a
  pill partway down a filtered list would otherwise leave the rail itself
  scrolled off-screen with no visual feedback that anything happened.
  Desktop keeps the pre-existing `panel.scrollTop = 0` reset instead,
  unchanged.
- The opt-in shape matters: `setActiveCategory()` has three other callers
  besides the rail's own click handler — `jumpToEstimateField()` (the
  "Estimated" badge rollup's "Review →" links), the desktop search
  dropdown's `jumpToSearchField()`/`selectResult`, and the window resize
  listener's `setActiveCategory(activeCategory)` reapply-on-resize call.
  Each of those already scrolls to its own more specific target
  immediately after resetting the filter (the field itself, the search
  hit, or nothing at all for the resize case) — only the rail's own click
  handler was changed to pass `{scrollToRail: true}`; the other three
  correctly keep the default `false` and were left untouched.
- `syncPlanStatusOffsets()`: added a `--field-search-h` custom property,
  measured from `.field-search-wrap`'s `offsetHeight` on mobile only,
  alongside the existing `--mobile-sticky-h`/`--panel-title-h` properties
  it already sets — this is what the rail's `scroll-margin-top` above
  reads, so the computed scroll target accounts for the full sticky stack
  (status bar + tabs + search box) above the rail, not just the first two
  pieces.
- Comment block above the rail's CSS/JS rewritten from "desktop only" to
  describe availability at every width.

Verified with a new `test_mobile_category_rail.js` (14 checks, 7 per
planner file, parameterized rather than duplicated): rail visibility at
mobile width, tapping a pill filters correctly on mobile, "All" restores
everything, no horizontal overflow at 390×844, tapping a pill after
scrolling down brings the rail back into view, desktop filtering/scroll
behavior unaffected, and a mobile-chosen filter survives a resize up to
desktop width. `npm test` and the full existing ad-hoc suite
(`test_multi_lever_optimizer.js`, `test_live_withdrawal_mix.js`,
`test_apply_optimizer_schedule.js`, `test_roth_optimizer_per_year.js`) all
re-verified unaffected, since this change touches only sidebar-filter
display state, nothing `simulate()`/`simulateHistorical()` reads.

## Sidebar info bubbles (ⓘ) + shortened field descriptors (V58 US / V21 Canada, both files)

**What**: the sidebar's `<small>` descriptors under field labels had grown into
paragraphs (the Withdrawal & tax strategy group, survivor planning, the
pre-65/Medicare health fields, the loan rows). Each is now a one-line
descriptor, with the longer explanation moved into a small **ⓘ** button placed
in the label: `<button type="button" class="info-tip" aria-label="More info"
aria-expanded="false" data-tip="…">i</button>`.

**One shared bubble, one delegated listener.** `#infoBubble` (`.info-bubble`,
`role="tooltip"`) is created once and appended to `<body>` with
`position:fixed` — the sidebar's scroll container would clip an absolutely
positioned child. A single delegated `document` click handler opens/closes it
for any `.info-tip`; Escape, an outside click, a resize, or a scroll that
actually moves the button (>4px) closes it. The movement check matters: a
browser can fire a stray `scroll` right after a tap (focus/scroll-into-view),
and an unconditional close-on-scroll dismissed the bubble the tap had just
opened (seen in Playwright, plausible on real phones). Placement is below the
button, flipped above when it won't fit, clamped to the viewport. No hover
behavior on purpose — mobile has no hover, and click-only keeps desktop and
mobile identical.

**Gotchas worth knowing (reusable for any new control inside a field label):**
- The button sits **inside** `<label for="…">`, so the click handler calls
  `e.preventDefault()`; otherwise label activation would focus/toggle the
  control the label points at (same trap as the `.estimate-dismiss` button).
- The label's **last word and the button are wrapped together in
  `<span class="info-nw">` (`white-space:nowrap`)** so the ⓘ can never wrap
  onto a line of its own in narrow labels. `&nbsp;`/U+2060 glue was tried
  first and still orphaned the button at ~8% of widths in Chromium. Because
  that last word is no longer a direct text node of the label, `mainLabelText()`
  (field-search names/breadcrumbs) was extended to also read text nodes inside
  `.info-nw`; anything else that reads a label's direct text nodes must do the
  same. `renderEstimateBadges()` inserts its badge before the label's
  `<small>`, i.e. after the ⓘ, so the two coexist.
- Group `<summary>` elements get no bubbles (a click there toggles the group).
- Tooltips are static HTML attributes (escaped) or, for the five repeated loan
  rows, part of the JS template string in `renderLoanFields()` — there is no
  runtime decorator, so adding a bubble means adding the button in markup.
- The three housing hints whose text JS rewrites per tenure
  (`maintenanceHint`/`propertyTaxHint`/`homeInsuranceHint`) were left as-is;
  they were already short.

**Copy was written from the code, not from the old blurbs.** Checking each
claim against `simulate()` turned up three places where the old text didn't
match the math, so the tooltips describe what the model actually does:
- `k401PctA/B` (US) and `rrspPctA/B` (Canada) are a **share of the maximum
  contribution** — `Math.min(wage, limit) * pct` / `min(wage, rrspRoom) * pct`
  — not "a percentage of pay capped by the limit" as the previous blurb (and
  the earlier "clarify what % means" note in this file) said. 100% (the
  default) means contribute the full limit/room.
- `ssStartAgeA/B` (US) and `cppStartAgeA/B` / `oasStartAgeA/B` (Canada) only
  gate *when* the flat monthly amount begins; the amount is **not** adjusted
  for claiming early or late. The old Canada text ("earlier means a reduced
  benefit… deferring increases ~0.6%/month") implied an adjustment that isn't
  modeled. Same root cause made the "Social Security timing" decision
  question compare claim-at-62/70 using the *same* monthly benefit, so it
  couldn't answer an early-vs-late question — that question was removed
  (next section) rather than fixed.
- `tfsaPct`/`fhsaPct` (Canada) *are* a percentage of pay, capped at the annual
  limit — a different mechanic from the RRSP slider next to them.

**Verification**: `test_info_tips.js` (both files, 1280×900 and 390×844) —
bubble opens/closes via click, outside click, Escape, and scroll; clicking ⓘ
inside a checkbox or slider label does not toggle the checkbox or move the
slider; one bubble open at a time; bubble stays inside the viewport; no ⓘ
orphaned from its label's last word; field search names keep that last word;
no horizontal overflow; no page errors. `npm test` and the other `test_*.js`
scripts unchanged and passing.

## `ssTiming` decision question removed (V59 US / V22 Canada, both files)

The "How does Social Security timing change the picture?" (US) / "How does
CPP/OAS timing change the picture?" (Canada) entry in "What do you want to
figure out?" is gone: its `<button data-question="ssTiming">` and its
`DECISION_QUESTIONS.ssTiming` `run()` were deleted from both planners.
Reason: SS/CPP/OAS are deliberately a flat monthly amount that simply starts
at the chosen age (no early/late reduction or deferral credit is modeled), so
rerunning the plan at 62 vs. 70 only moved the start date of an identical
benefit and made early claiming look free. Claiming-age optimization is
better done outside this calculator; the person enters whatever monthly
figure their own estimate gives for the age they plan to claim. The
`ssStartAgeA/B` / `cppStartAgeA/B` / `oasStartAgeA/B` inputs, the `ss`
sensitivity lever, and everything else are untouched. Nothing else keyed off
the question id (the menu is plain markup plus the `DECISION_QUESTIONS`
object), so no other code needed changing; the remaining 7 questions were
re-verified in Playwright.

## Add-as-you-go lists + additional/one-time expenses (V60 US / V23 Canada, both files)

Branch `dynamic-additional-items`. User ask: additional expenses/income/loans
should start at zero with a "+" button, income and expenses get start/end
ages plus a checkbox to follow income growth / inflation or use their own
rate, and a new tab for one-time ("lumpy") expenses with optional repeat.

Decisions:
- Lists default to `[]`, cap 10, removal is undoable (`snapshotForUndo`).
- Age windows are Partner A's age (matches how the other sidebar
  windows work); growth runs from today, not from the start age, so "today's
  dollars" stays the convention everywhere.
- Extras are not scaled by the survivor-spending % or guardrail cuts (they are
  explicit user-entered items, not baseline spending).
- One-time expenses are excluded from guardrail needs, `firstWithdrawal`, and
  `bondTarget` so a spike doesn't trigger cuts or inflate the reserve;
  recurring extras ARE included in `projectedExpense()` for ladder sizing.
- Wizard step-2 checkboxes for loans/additional income removed (replaced by
  a note); category rail label renamed "Other items"; US MCP
  `otherLoansEnabled`/`otherIncomeEnabled` flags removed (Canada never had
  them).
- Rows render only when the row count changes (focus-preserving guard), so
  typing never loses the caret; a count change re-renders everything.
- Gotchas found in testing: money fields read back as "$777" (strip non-digits
  in tests); the Sankey slider value is an index from current age, not an age,
  and its max only updates after the card's toggle event fires; importing a
  scenario appends to the list, so tests must load the *last* `[data-load]`.
- Verified: legacy payload with enabled loan/stream/lump produces
  `fireProjectionRows` identical to main to the cent, both planners.

## Fixed-amount option; Bridge / part-time income removed (V61 US / V24 Canada, both files)

- One-time expenses and one-time income gained a "Fixed amount" checkbox
  (`flat`): exact dollars at that age, no inflation/growth (for repeating
  expenses, every occurrence). Checked hides the growth controls.
- The Bridge / part-time income section was redundant with additional income
  streams and was deleted (UI, defaults, `ids`, estimate-gating, summaries,
  both engines' `bridgeA/bridgeB`, wizard checkbox + empty "Income" subhead,
  US MCP flag). Legacy saves migrate to income streams (see CLAUDE.md).
- Intentional behavior differences for migrated bridge income: no payroll tax
  (FICA/CPP) is charged on it any more, it is no longer gated on "not
  working" (start is clamped to retirement age instead), it isn't zeroed
  individually for a deceased partner, and it isn't counted as earned wages
  in the tax profile. Wages are identical; tax and balances differ slightly.
- `normalizeState` keeps unknown keys, so removed fields must be deleted
  explicitly in `normalizeLists()` or they re-migrate (duplicating streams) on
  every scenario load — caught by `test_dynamic_lists.js`.

## Spending changes list, Additional expenses → Spending, nest-egg tiles (V62 US / V25 Canada)

Branch `spending-changes-and-fi-widgets` (off `dynamic-additional-items`).
- Spending changes became an add-as-you-go list (cap 10) with start/end age and
  inflation-or-own growth, replacing five fixed slots; see CLAUDE.md for the
  `baseSpendingNominal` rule and the legacy migration. Default new change:
  $60K, ages 65–110, follows inflation.
- Additional expenses moved to the Spending rail pill; one-time expenses stayed
  under Other items (not asked to move — easy to flip via `data-cat`).
- Dashboard: tiles are Investable at retirement / FI nest egg / FIRE nest egg /
  Investments last through. FI = today's spend ÷ SWR; FIRE = retirement-year
  spend ÷ SWR; both compare liquid assets only (the old numerator was already
  liquid-only — the label now says so). Retirement age became a small chip;
  Historical success moved into More results (the chart-adjacent success card
  is unchanged). The estimated-early-retirement-age row now uses the SWR-based
  FIRE number, so changing the rate moves it too. Layman names are headings
  only; "FI number"/"FIRE number" stay visible on each tile's second line.
- Printed/exported summary labels use the live multiplier and rate.

## Pill regrouping, retirement-age box, withdrawal-rate polish (V63 US / V26 Canada)

- Spending pill now holds Household spending, Additional expenses, One-time
  expenses, Other loans, Pre-retirement healthcare (DOM order matches, so the
  "All" view groups them too); Additional income moved to the Income pill.
- Retirement-age chip: `state.retireAgeA/B` ("A 55 · B 55"), moved to the
  top-right of the results. The old tile showed the sim's both-retired year
  (A's age when the later partner retires), which read as "60/55" for ages
  that were really 55/55.
- Rate boxes: spinner arrows removed (`appearance:textfield` + webkit
  spin-button reset); the hover `title` was dropped in favor of an ⓘ
  (shared `#infoBubble`) next to the label. The row wraps instead of clipping
  the input on narrow tiles.

## Headline row, tighter top spacing, 2x2 tile breakpoint (V64 US / V27 Canada)

- The retirement-age box (two lines: "Retire at" / "A 55 / B 55") now shares a
  `.headline-row` with the On-track banner. Don't make the banner itself
  `display:flex` — it splits "On track:" from its text into separate flex items.
- Vertical rhythm: `.content` gap 12px, and the banners/decision card lose
  their own bottom margins (they stacked on top of the grid gap, ~34px).
- The four headline tiles switch to 2x2 by a ResizeObserver on the tile row
  (`.two-col` when its width < 1000px), not by a viewport media query, because
  the sidebar takes a variable share of the window. The old 1100px viewport
  query still governs the other `.metrics` grids.

## Commit conventions

- Regular commits, no special attribution needed for local/manual edits.
- When Claude Code makes the commit, it appends its own attribution
  trailer automatically per the harness's standing instructions — don't
  hand-author that trailer yourself in a prompt or template.
- One feature (or tightly related group of changes) per commit; commit
  messages should explain *why*, not just restate the diff.
- **Docs are updated in the same batch of work as the code change, not as
  a separate later pass.** If a change is user-facing, update `README.md`'s
  feature list before/alongside committing (see git history for the
  pattern — e.g. the commit that documented the survivor-planning and
  cash-flow-Sankey features). If a change is architectural — a new shared
  helper, a new US/Canada divergence, a new gotcha worth knowing about —
  update the root `CLAUDE.md` (condensed summary) and/or this file (`docs/
  reference.md`, the detailed log) the same way. The repo may exist as
  multiple independent local clones with no shared remote between them
  (e.g. a disposable cloud-agent working copy alongside the person's own
  machine), so these docs, kept current in the repo itself, are what let
  a session with no memory of prior conversations — or a differently-synced
  copy of the repo — pick up accurately from the repo contents alone.
- **Bump the topbar version badge** (the `<span>` inside `<h1>` in each
  planner file — see "Real-world tester feedback batch" above) alongside
  any other user-facing change to that file, in the same commit — it's a
  cheap, always-visible way for a person (or a screenshot) to signal which
  build is running, and it only stays trustworthy if every batch bumps it,
  not just some.

## Tax-model refinements batch (branch `tax-model-refinements`)

- `taxIndexFactor(yearIndex)`: tax parameters index with the path's own CPI inside the historical engine (`histTaxFactors`); `simulateHistorical` is a wrapper around `simulateHistoricalCore`. Test: `tests/historical_tax_indexing.js` (real withdrawal is invariant to the inflation rate).
- Investment income: `investmentIncome()` (US) / `investmentIncomeCA()` (Canada) feed `taxFor` as ordinary/qualified (US) or grossed-up eligible dividends with `dtcA/dtcB` credit (Canada). Dividends raise basis (reinvested). Golden isolation scenarios set `dividendYield` to 0. Test: `tests/dividend_income.js`.
- `medicalGrowth(year)` = `(1+medicalInflation%)^year` applied on top of the CPI factor to healthcare, Medicare and LTC. Test: `tests/medical_inflation.js`.
- IRMAA uses `medicareEligibleA/B` (age >= 65), not `!working`. Test: `tests/irmaa_gating.js`.
- US Roth ledger (`rothLedgerNew/Season/Split/Apply`, `rothDraw`, `rothPenaltyFraction`): basis, conversions (seasoned after 5 years), earnings; earnings are ordinary income, penalty goes to `earlyPenalty`. `rothDraw` keeps the old behaviour of handing a negative target back to the Roth bucket (bisection overshoot refund). Canada has no equivalent (TFSA). Test: `tests/roth_early_access.js`.
- Gotcha fixed: `ordinaryTax` computed each slice as `min(taxable, ceiling - prev)` instead of `min(taxable - prev, ceiling - prev)`, so the 12%+ rates applied to the whole taxable amount. Canada's `progressiveTax` was already correct.

## Tax-schedule test (`tests/unit/us/tax-brackets.test.js` and `tests/unit/canada/tax-brackets.test.js`, Vitest, in `npm test`)

The Vitest files import these functions from the `core/` modules; the old Playwright script read them off `window.__test_tax`, which both planners still expose. US: `ordinaryTax`, `longTermGainTax`, `niitTax`, `taxableSocialSecurity`, `stateIncomeTax`, `taxFor` and `STATE_RULES`. Canada: `taxFor`, `federalTaxCA`, `provincialTaxCA`, `personTaxCA`, `oasClawback`, `ontarioHealthPremium` and `PROVINCE_RULES`. The test checks them three ways: hand-worked literals, a reference that sums per-bracket slices from explicit lower bounds (a different formulation from the engine's cap-based loop, which is how the `ordinaryTax` slicing bug slipped through), and invariants (non-negative, non-decreasing, no jumps, indexing scales tax linearly, MFJ never exceeds single on the same single-earner income). State and province checks read the planner's own tables, so adding or editing a state is covered automatically. Hand-written states (MA, CO, NC, NJ, WI, WA, SC, IL/PA/GA exclusions) have literal checks. When you add a state or change a schedule, run `npx vitest run tests/unit/us/tax-brackets.test.js tests/unit/canada/tax-brackets.test.js`; it was mutation-checked against the old slicing bug, an unindexed table, a wrong NIIT threshold and a mistyped state rate.

## Historical dataset: Treasury yield column

`HIST` rows are `[year, S&P %, CPI %, 10yr T-bond total return %, 10yr Treasury yield % at the start of the year]`. The yield is the prior December's Shiller long interest rate (monthly average from the datasets/s-and-p-500 mirror, not an exact year-end print), 2025 uses the December 2024 monthly figure (4.39, multpl.com) and 2024 uses January 2024 (4.06) since no December 2023 value was supplied. `simulateHistoricalCore` uses it as `yearBondYield` for taxable bond interest (the bond total return includes price change and is not interest); a null yield (none currently) falls back to `max(0, bond return)`. The historical engine no longer reads `state.bondReturn` for tax. Test: `tests/historical_bond_yield.js`. The S&P and bond-return columns were replaced with, and verified against, Damodaran's January 2026 histretSP.xls (the earlier S&P column differed in 97 of 98 years, mean +0.24 pts/yr, and looked like the older Ibbotson/SBBI figures; the bond column already matched). The CPI column is not in that file; it matches December-to-December US CPI-U (compared to Shiller's CPI 1928-2022: mean difference 0.000 points, max 0.02, 17.16x cumulative in both). 2023-2025 CPI values were not checked. Its original source is not recorded in the repo.

## RMD start age by birth year (US)

`rmdStartAge(currentAge)` returns 75 when `currentYear - round(currentAge) >= 1960`, else 73 (SECURE 2.0). Birth year is estimated because the planner only collects age; `currentYear` is a closure variable (`window.__test_setCurrentYear` pins it in tests). Both engines call it per partner with `state.ageA` / `state.ageB`. `rmdDivisor` gained 72-74 (27.4, 26.5, 25.5). Anyone born before 1951 is already past either start age, so the 73 branch covers them. Test: `tests/rmd_age.js`. The historical success-rate subtitle reports the window count and about `98 / projectionYears` independent periods. Not done from the "smaller items" list: itemizing (mortgage interest, SALT), Canada age/pension credits, and CPP/OAS timing adjustments (the start-age tips tell users to enter the benefit for their claim age).

## Phase 1 bug-fix batch (branch `claude/exciting-hopper-myw836`, V70+ US)

Plan lives in `docs/roadmap.md`. One subsection per fix.

### IRMAA startup MAGI and exact thresholds (V70, US only)

- `irmaaLookbackMagi(magiHistory, year)` is the single place the two-year lookback is read (both engines). Plan years 0 and 1 assess IRMAA on a return filed before the plan existed: when `state.irmaaPriorKnown` is set it returns `irmaaMagiPrior2` (year 0) / `irmaaMagiPrior1` (year 1); otherwise it falls back to the old stand-in (`magiHistory[0]`, the plan's own first-year MAGI). From year 2 it is always the simulation's own `magiHistory[year-2]`. The two inputs are nominal dollars, never inflated. They are deliberately not in `ESTIMATE_ALWAYS_IDS`/`ESTIMATE_GATED_GROUPS` (no "estimated" badge); `irmaaPriorKnown` is hand-wired like `acaEnabled` (DOM sync in `syncContributionControls()`, change handler, MCP allow-list).
- `irmaaTiers()` rows are `[bound, monthlySurcharge, inclusive]`. CMS lower tiers are "up to and including"; the top tier starts AT $500,000 / $750,000, so the second-highest tier's bound is exclusive. `irmaaTierCeiling()` returns `bound - 0.01` for an exclusive bound. The old `749999`/`499999` hard-codes (which were also scaled by the CPI factor, so the "one dollar" offset drifted) are gone. Bounds are still CPI-indexed from the 2026 base, a simplification (the CMS top thresholds are statutory and only begin indexing in 2028).
- Test: `tests/irmaa_startup.js` (boundaries via `window.__test_tax.irmaaSurcharge/irmaaTierCeiling`, plus start-at-67 with and without the prior-MAGI inputs).

### Additional Medicare Tax (V71, US only)

- `additionalMedicareTax(wagesA, wagesB, filing)` is added to `ficaTax` in both engines, on the same Medicare wages the existing `wageFica` uses (gross wage minus the pre-tax health premium; 401(k) deferrals are NOT subtracted, since they are Medicare wages). `filing === 'mfj'` measures combined wages against $250,000; `'single'` measures each person against their own $200,000, which also covers the pre-wedding two-filer `marryLater` case. The thresholds are statutory and unindexed, so they deliberately skip `taxIndexFactor`: in the historical backtest/Monte Carlo a high-inflation path pushes more wages over them, as in real life. Canada has no equivalent.
- Gotcha: the wage sliders cap at $350k (`#incomeA`/`#incomeB` `max`), so tests that need a larger wage must set `state` directly rather than the DOM.
- Test: `tests/additional_medicare_tax.js` (unit values for both filing shapes, plus marginal-rate integration checks at $300k single, $150k single, and a $150k+$150k couple).

### ACA coverage model (V72, US only)

- `acaEligibility({age, ageB, workingA, workingB, singlePerson, isSurvivorPeriod, deceasedIsA, deceasedIsB})` returns `[onMarketA, onMarketB]` and is the ONLY place that decides who pays the pre-65 `state.healthcare` premium. It replaced two near-duplicate inline expressions per engine (`acaEligibleNow` for the Roth-conversion cliff guard, and `acaEligibleA/B` for the cost) that had to be kept in step by hand. It is called once per year, before the guard block, and both the guard and the cost read the same result.
- A retired partner X under 65 is on the market when the other partner Y has also stopped working, or when Y's plan doesn't cover X: `state.employerCoversSpouseY === false`. The flags default to true, which reproduces the old "both retired" rule exactly (`npm test` and all golden values unchanged). `employerCoversSpouseA` means "A's employer plan covers B", so it only matters when A works and B is retired. Survivor and single-person cases ignore the flags.
- ACA math with one enrolled partner: `grossPremium` is just the enrolled partner's half of `state.healthcare`; household size and MAGI stay household-wide (2, and including the working spouse's wages), and the net cost is `min(grossPremium, expected contribution)`. That matches the law, where the expected contribution is a household share of income regardless of how many people enroll.
- `normalizeState` coerces both flags with `!== false` so a missing/odd value in an old save means "covered". Wiring: `syncControls()` (next to `ruleOf55Enabled`), one change handler for both, the MCP schema and allow-list. Both checkboxes carry `data-partner-b` (hidden for a single person).
- Known simplification left alone: `projectedExpense()` (used to size the bond-ladder target) still adds a retired partner's `healthcare/2` from their own retirement age, ignoring both this rule and the both-retired default.
- Test: `tests/aca_coverage.js`.

### ACA / IRMAA MAGI iteration (V73, US only)

Problem fixed: ACA MAGI, the 400%-FPL and IRMAA-tier conversion ceilings, and the IRMAA lookback used `prevTraditionalGross`/`prevTaxableGainGross`, last year's realized withdrawals, as a proxy for this year's. That also double-counted last year's Roth conversion in this year's pre-conversion MAGI (`traditionalGross` starts at `conversionAmount`), and in a retirement-year-0 or a first-withdrawal year it saw MAGI with no withdrawals at all, so a household could be charged a tiny premium (or no cliff) in the very year its sales put it over 400% FPL. Reproduction before the fix: single, 55, retired, $2M taxable at 50% basis, spending $50k, ACA on: year-0 cost $1,860 with MAGI $70,255 (above 400% FPL, where the correct cost is the full $12,000 premium).

Design (identical in `simulate()` and `simulateHistoricalCore()`):
- `magiBase = otherA + otherB + ss + inv.ordinary + inv.qualified` (income that doesn't depend on withdrawals). `estTrad`/`estGain` estimate the discretionary traditional withdrawals (Roth-conversion excluded: it's sized separately each pass) and taxable gains. ACA MAGI is `magiBase + conversionAmount + estTrad + estGain`; the conversion/live-mix headroom is `ceiling - (magiBase + estTrad + estGain)`.
- The body from `rothLedgerSeason` to `rows.push` runs inside `for (let iter...)`. Pass `iter > 0` first restores `yearSnapshot` (taxable, taxableBasis, bondTaxable, bondTaxableBasis, bondTraditional, bondRoth, traditional, roth, cash, home, mortgage, depletedAge, [firstWithdrawal in `simulate`], the four guardrail variables) plus `rothLedgerRestore`. After the withdrawal block, `realizedTrad = traditionalGross - conversionAmount`; if `estUsed` and `|realizedTrad - estTrad| + |gain - estGain| > MAGI_ITER_TOL ($1)` and passes remain, the estimate moves to the realized value (damped 0.5 from pass 4) and the loop `continue`s. `estUsed` is set only where the estimate is consumed (`acaNetCost` was called, or `magiCeiling < Infinity`), so a year with no ACA and no ceiling runs exactly once.
- After convergence `magiHistory[year] = magiBase + traditionalGross + taxableGainGross` (the year's actual MAGI) feeds the IRMAA two-year lookback, and `row.magiProxy` is that realized value (it now includes withdrawals; `tests/dividend_income.js` was updated from "dividends only" to "dividends + realized gain"). The in-body `magiHistory[year] = magiProxy` is provisional and is only read by `irmaaLookbackMagi` for year 0's stand-in when `irmaaPriorKnown` is off.
- The historical rows now carry `healthcare` so the identity "cost == acaNetCost(row MAGI)" can be asserted there too (`window.__test_HIST` / `__test_simulateHistorical` expose the path for tests).
- Multiple equilibria: around the 400% cliff there can be two self-consistent answers (low withdrawals/low premium below the cliff, or high withdrawals/full premium above it). Pass 0 is seeded from last year's regime, so the choice is path-dependent but stable; it does not search for the lower one. Choosing for the household (e.g. skipping a Roth conversion to stay under the cliff) is the optimizer's job, not the iteration's.
- Cost: with ACA on and a conversion ladder active, ~2x engine time (0.66 to 1.53 ms per `simulate()`, 0.57 to 1.14 ms per historical path on the dev box, couple retiring at 50); no change with ACA off.
- Tests: `tests/aca_magi_iteration.js` (cost-equals-own-MAGI in the projection, above the cliff, and along historical paths; IRMAA at 65 follows year 0's realized MAGI). Mutation check: setting `MAGI_ITER_MAX = 1` fails it at year 0 with the numbers above.
- Not changed (flagged): IRMAA's MAGI counts Social Security in full, while the real definition (AGI + tax-exempt interest) counts only the taxable part; ACA MAGI does count it in full, so ACA is right and IRMAA is slightly high for SS recipients.

### Survivor income when Partner A dies first (V74 US / V33 Canada)

- Suspected loose end, now confirmed and fixed. Canada: `totalB = (effectiveSingle ? 0 : otherB + cppB + oasGrossB) + ...` zeroed the surviving Partner B's wages/pension/RRIF, CPP and OAS from the tax profile whenever the household was effectively single, and `clawbackB = effectiveSingle ? 0 : ...` skipped B's OAS clawback. The remapped profile (`otherA: splitB`) therefore carried only B's investment income, so with A deceased the survivor owed ~$14 of tax where the mirror case (B deceased) owed ~$39k. Fix: `aliveA`/`aliveB` (a deceased partner's slot is 0; B-as-survivor gets `otherB + extraIncome + cppB + oasGrossB + investment share`) in both engines, and the clawback follows `aliveA`/`aliveB`.
- Both planners: household extra-income streams (`incomeSources`) are summed into Partner A's `otherA`/`extraIncome`. When A is deceased the survivor's profile (`otherA: otherB` in the US) dropped them, so they were paid out in the cash flow but never taxed (~$5k/year in the test scenario). The US profile is now `otherA: otherB + extraIncome`; Canada's `totalB` adds `extraIncome` when `invToB`.
- Rule for future survivor work: income that lives in the A slot (`extraIncome`, and anything else summed into `otherA`) must be re-attributed to the survivor explicitly when A dies.
- Invariant test: `tests/survivor_symmetry.js` runs two identical partners and requires A-dies and B-dies to give identical tax, income and balances from the death year on (US and Canada); it failed on both planners before the fixes.
- Still true and unchanged: a death modeled during a working year doesn't zero that year's payroll (the deceased partner's `wageA/wageB` still flows through `wages`), as the survivor tooltip already warns.



## Phase 2 refactor safety net (2026-10)

Baseline recorded before any refactor commit (branch `claude/tender-meitner-a3bo59`,
based on the Phase 1 merge, US V74 / Canada V33):

- `npm test` (the pre-existing tests) green, about 78 s. Root `test_*.js`
  Playwright scripts: all 8 exit 0 (not in CI).
- Exact-match engine snapshot (`tests/snapshot.js`): 435 US / 339 Canada
  scenarios. Mutation-checked: nudging one constant by 1e-7 (relative) in
  `simulate()` or `simulateHistoricalCore()` in either planner fails it.
  The clock is pinned (Playwright `page.clock`) because the engines key tax
  indexing off the current year; Monte Carlo paths use a seeded block
  bootstrap built in the test, never `Math.random`.
- Known today and therefore *encoded in the baseline*: the historical engine
  ignores `smoothWithdrawals`, `withdrawalMixEnabled` and the applied mix
  schedule (several scenario outputs are identical across those flags), has no
  pre-retirement ladder, and does not pass `age` to `solveRothConversion`. The
  follow-up behavior branch regenerates only the historical entries.
- Real crash-era paths exhaust the plain "R" portfolio before the 70s, so each
  non-default historical scenario also runs with a richer portfolio (`rich`)
  to reach survivor / RMD / late-life logic.
- UI snapshot (`tests/snapshot_ui.js`) records existing quirks as-is, e.g. a
  retirement age set below current age is clamped on reload, and money fields
  re-format after a reload.
- Dead-code tripwire: no top-level function in either planner is referenced
  only at its own definition (191 US / 157 Canada), so any later deletion is
  deliberate.

### Phase 2 rounding-only baseline changes

The engine snapshot is exact. Where sharing code between `simulate()` and
`simulateHistoricalCore()` forces one floating-point association order on both
(they previously summed the same terms in different orders), the engine whose
order changed moves by units in the 16th digit. Such a change is accepted only
after `node tests/snapshot.js --compare <old dump> <new dump> --tol 1e-9`
proves every differing number is within 1e-9 relative, and is recorded here.

- Shared `payrollTax()`: historical engine, 4 scenarios in working years
  (`hist default | real1929 / real2000 / crashFirst / mc1`, US): taxable,
  investable, total, bonds differ by about 1e-16 relative. Standard engine
  unchanged.
- Shared Canada `payrollTax()` (CPP): historical engine, 6 Canada scenarios in
  working years (`hist default | real1973 / real2000 / crashFirst / sawtooth /
  flat / mc2`) differ by about 1e-16 relative. Standard engine unchanged.

### Phase 2 step 1 result (per-year helpers, `bal`, withdrawal blocks)

All extractions kept the engine and UI snapshots exact except the two
payroll-tax association changes recorded above. Engine sizes (lines, from
function start to end): US `simulate()` 1066 -> 464 and `simulateHistoricalCore`
813 -> 349; Canada `simulate()` 686 -> 352 and historical 574 -> 268.
Micro-benchmark (400 runs, default early-retiree state, in-page): US standard
engine 0.69-0.76 -> 0.74-0.83 ms (about +5-8%); US historical 0.34-0.44 ->
0.33-0.34 ms; Canada standard 1.6 -> 1.05 ms; Canada historical 0.68-0.79 ->
0.58 ms. Helpers that are byte-identical in both planners (for the later
shared-region step): listAmountsForYear, pensionIncome, loanPaymentForYear,
nextGuardrailMultiplier, withdrawRequiredDistributions, sweepExcessCash,
rotateIntoBondLadder, refillBondReserve, takeCash/takeHomeEquity-shaped blocks.

### Phase 2 step 2A: one engine (`runProjection`)

`simulate()` and `simulateHistorical()` are now wrappers over `runProjection()`
(US and Canada). Findings worth keeping:

- **Summation order is part of the numbers.** The two engines summed the same
  cash-flow terms in different orders (`... - baseSpend - healthcare - ...`
  vs `... - totalExpense - ...`). The results differ by rounding, but the
  withdrawal bisection (24 fixed iterations, discrete comparisons) amplifies it:
  moving the bucket engine to the standard order changed 308 of 435 US
  historical scenarios and, at the worst, by more than 1e-3 relative. So the
  bucket mode keeps its own order, written out in one place in the engine
  (`const flow = mode.bucketStrategy ? ... : ...`). Unify it only as a
  deliberate numerics change with a regenerated baseline. (The payroll-tax
  association change recorded above stayed under 1e-9 and was accepted.)
- **The historical engine only evaluated the safe-MAGI ceiling inside the
  Roth-conversion window.** Computing it every year (as the standard engine does)
  marks the year as depending on the MAGI estimate and triggers extra
  rewind-and-rerun passes (years 63-69 in the benchmark path), with identical
  results but +30% `taxFor` calls. `usesMagiRoom` keeps the old behavior until
  the parity work lifts the ceiling in the bucket mode on purpose.
  *(Done in Batch 1 step 3: the switch is gone; the extra passes converged to
  identical results in all 794 scenarios.)*
- Row and result key order is preserved per mode (the UI snapshot hashes
  `window.fireProjectionRows` without sorting keys).
- Performance (best of 7 trials of 400 runs, default early-retiree state, vs the
  pre-refactor code): US standard +3% to +11% (avg about +5%); US historical
  +4% to +12% (avg about +9%); Canada standard about -35%; Canada historical
  about -12%. Most time is tax calculation (about 55% in `ordinaryTax` and
  `taxIndexFactor`), not the engine. Per-year allocations that mattered: a
  closure table rebuilt in every bucket withdrawal (now module-level) and string
  concatenation for balance keys (now a constant map).

### Phase 2 step 3: field registry (`FIELDS`)

Replaces the `ids` array, ~35 hand-written listener blocks, the field lines of
both sync functions, the MCP schema/allow-list and four enum guards in
`normalizeState`, in both planners (US: 78 numeric + 27 other entries; Canada:
75 + 14). The generic machinery (header comment, `syncFieldDom`, `syncFns`,
`MCP_FIELDS` helpers, the two listener loops) is byte-identical in both files.
Decisions worth keeping:

- **The two sync functions stay separate.** A registry entry names its owner
  (`sync`) and its listener's `resync` list, preserving the exact call pattern
  (e.g. singlePerson runs both; the contribution sliders run the contribution
  sync *after* `saveInputs`). Merging them would let a slider drag reformat a
  money field the user is typing in (see the focus guard in `syncControls`).
- **`defaults` is not owned by the registry.** Moving defaults would change the
  key order of `state` (and of exported/autosaved JSON). `tests/field_registry.js`
  asserts every registry key exists in state instead.
- **Registry order is behavior.** Numeric entries keep the old `ids` order and the
  non-numeric ones the old MCP order, so the MCP schema hash is unchanged
  (checked by the UI snapshot).
- **Enum guards only where they existed.** `fallback`/`values` were added only for
  `tenure`, `filingStatus`, `survivorPartner`, `payFrequency` (+ `province` in
  Canada); `k401Type`, `iraType`, `pensionCoverage`, `stateTax` still have no
  `normalizeState` guard. Adding one is a behavior change, not a refactor.
- Not in the registry on purpose: the wizard's numeric mirrors and `wizard*`
  numeric listeners, `fiWithdrawalRate` (two `.swr-input` boxes), the add-as-you-go
  DYN lists, chart/optimizer display toggles, the search box, the scenario name.
- Mutation-checked: an unregistered control, a removed entry and a bad `sync`
  value each fail `tests/field_registry.js`.

### Phase 2 step 4: shared regions between the planners

> **Update (modular build, stages 0-4, 2026-10):** superseded. The regions were
> dissolved into modules in stages 2-4, and `scripts/sync-shared.js` and the last
> marker were removed in Stage 4; `tests/no_markers.js` keeps markers out of
> `src/`. See `docs/superpowers/specs/2026-10-10-modular-build-design.md`. The
> engine decision below still holds: the two `runProjection` year loops stay
> per-country.
- `scripts/sync-shared.js` keeps byte-identical code in a single canonical copy
  (`shared/<name>.js|.css|.html`); each planner holds a copy between
  `@@shared:<name> begin/end` markers (comment style picks the type: `//`, `/* */`,
  `<!-- -->`). `--check` (first in `npm test`) fails on drift; `--pull <file>`
  adopts an in-place edit. 54 regions: 43 JS, the whole stylesheet, 10 markup.
- Cosmetic drift was removed first: comment-only differences were unified
  (country-specific wording kept per planner), which let adjacent runs merge.
  Gotcha: a shared comment must not name a country-specific thing (it would be
  wrong in the other file) or say "above"/"below" (the order differs per file).
- Canada's stylesheet had drifted from the US one (missing the mobile
  `.review-nav` safe-area/keyboard offset, two rules reordered); it now uses the
  shared sheet. Canada V34.
- Engine decision: only the stage helpers are shared (`newGuardrails`,
  `guardrailSpendingMultiplier`, `recordGuardrailWithdrawal`,
  `mortgageResultAges`, plus the earlier per-year helpers). The `runProjection`
  loops stay per-country: most lines differ, a hook object would rename ~100
  country-specific variables, add per-year allocation to a hot path and risk
  reordering pinned float operations. Revisit only with a timing benchmark.

## Batch 1: historical parity and gradual bond refill (PR #2, merged 2026-10-03)

Source: `docs/next-batches-plan.md` (Batch 1), `docs/phase2-refactor-plan.md`
Appendix A. Seven commits on `claude/batch-1-historical-parity`, merged into
`claude/tender-meitner-a3bo59` as `caa93f6`. US V75 -> V80, Canada V34 -> V38.

**What it did.** The historical-backtest and Monte Carlo run (`BUCKET_MODE`) now
executes the strategy the user configured instead of a reduced one. The mode
switches that existed only because the historical engine lacked a feature were
turned on one at a time and then deleted; `bucketStrategy` is the only switch
left in `STANDARD_MODE`/`BUCKET_MODE`. Rows and result fields are identical in
both modes (historical adds `cumFactor` and `startYear`). The bond reserve is
refilled gradually, and the pre-retirement ladder follows the same source order
in both engines.

**End state (rules as they stand after step 7).**
- Bucket cascade: down year = cash, bond taxable/traditional/Roth, `stocks`, home;
  up year = `stocks`, cash, bonds, home, then the refill. `stocks` is one grouped
  step that runs the user's mix mode (US: applied/override schedule, live mix,
  smooth; Canada: smooth only) or, with none on, taxable -> traditional -> Roth.
- Surplus years: surplus income refills the bond bucket up to the surplus and the
  `bondYears` target (`routeSurplus`), no extra cap.
- Up-year refill from stocks (`refillBondReserve(wd, bondTarget, { maxMove })`):
  at most one year of that year's non-lump expenses into bonds per year, traditional/
  RRSP first, then Roth/TFSA (reallocations: no income, no tax, no penalty, any
  age), then taxable only as a last resort (a real sale: gain into
  `wd.taxableGainGross`, tax from the proceeds). Never cash or home equity.
- Pre-retirement ladder (`rotateIntoBondLadder`, both engines): same source order,
  same taxable rule, returns the realized gain.
- Only the taxable bond bucket's interest is taxed each year (retirement-account
  bonds grow untaxed; checked, no change needed).

**Outcome: seeded success rates, start of Batch 1 -> end** (2000 paths, seed 7):

| Planner | Scenario | Historical | Monte Carlo |
|---|---|---|---|
| US | default | 82.9% -> 82.9% | 81.5% -> 84.5% |
| US | early retiree | 90.6% -> 86.8% | 87.2% -> 86.8% |
| Canada | default | 75.6% -> 78.0% | 74.3% -> 77.0% |
| Canada | early retiree | 88.7% -> 90.6% | 88.2% -> 88.3% |

Standard-engine numbers moved only in step 7 (112 of 114 standard scenarios); every
earlier step left all 114 standard scenarios byte-identical. The per-step sections
below record each change as it landed, so some tables describe behavior a later
step replaced (the ladder's half-and-half split from step 4 is superseded by step
7; the refill rules in step 6 were refined during the step).

**Process notes worth keeping.**
- Always compare against a worktree of the previous commit (`git worktree add`,
  `node tests/snapshot.js --root <worktree> --dump A --update-nothing`, then
  `--dump B`, then `--compare A B`), and regenerate snapshots only after the diff
  matches the intended change. In `npm run snapshot:update` the UI baseline also
  moves when rendered methodology text changes.
- Every new test was mutation-checked: temporarily break the rule in the planner
  and confirm the test fails. A mutation that breaks both engines the same way
  does not fail a parity test; that case needs a snapshot scenario.
- Background-job trap: a `pgrep -f '<pattern>'` wait loop also matches the shell
  that contains the pattern, so it never ends; likewise `pkill -f` can kill the
  invoking shell. Wait on a file or an exit status instead.

Tools added in this batch: `tests/unit/{us,canada}/historical-parity.test.js` and `tests/unit/{us,canada}/bond-refill.test.js`
(both in `npm test`), `tests/historical_rates.js [--root DIR]` (before/after
success-rate table, not in `npm test`), and four test hooks,
`window.__test_runHistoricalCycles`, `window.__test_runMonteCarlo`,
`window.__test_refillBondReserve` and `window.__test_rotateIntoBondLadder`. To see what a historical-engine change moved,
dump a worktree of the previous commit and the current tree
(`node tests/snapshot.js --root <worktree> --dump A --update-nothing`, then
`--dump B`) and compare; when the change only adds row columns, compare
field-wise (every key of A must equal B's) rather than with `--compare`.

**Success-rate baseline (before Batch 1; seeded Monte Carlo, 2000 paths, seed 7;
`node tests/historical_rates.js`).** "Early retiree" is ages 52/50 retired now,
life expectancy 95, $1.1M taxable, $1.4M traditional, $0.3M Roth, $80k cash,
$90k spending (US) with the planner's own defaults otherwise.

| Planner | Scenario | Historical | Monte Carlo |
|---|---|---|---|
| US | default | 82.9% (41 cycles) | 81.5% |
| US | early retiree | 90.6% (53 cycles) | 87.2% |
| US | early retiree, smooth / live mix | 90.6% | 87.2% (the modes are ignored by the historical engine) |
| US | default, bondYears 4 | 82.9% | 85.2% |
| Canada | default | 75.6% (41 cycles) | 74.3% |
| Canada | early retiree (plain and smooth) | 88.7% (53 cycles) | 88.2% |
| Canada | default, bondYears 4 | 75.6% | 77.1% |

### Batch 1 step 1, F7: detailed rows for historical (`26fa63e`)
- The `detailedRows` mode switch is removed rather than flipped on: both modes
  now build the same row and return the same fields (the old non-detailed
  branches were dead code once the bucket mode had it on). Historical rows add
  `cumFactor` (the real-dollar charts divide by it) and the result adds
  `startYear`; both are keyed off `source.startYear !== undefined`
  (`isHistorical`), so standard rows are byte-identical to before.
- The ladder plan (`makeProjectedExpense` + `planBondLadder`) is now sized on
  every run, because the result's `currentExpense`/`retirementExpense`/
 `ladderTarget` come from it. (A `usesBondLadder` switch decided only whether
  `rotateIntoBondLadder` moved money until step 4 turned it on and removed it.)
- The end-of-year `totalTax`/`totalIncome` correction runs on every withdrawal
  year in historical runs now (one extra `taxFor` per withdrawal year).
- Evidence: 774 scenarios dumped before and after: all 114 standard scenarios are
  identical, and in all 660 historical scenarios (both planners) every
  pre-existing row field and result field is unchanged; only the new columns
  appear. The snapshot baselines were regenerated for that reason alone (the
  hashes cover whole rows, so every historical hash moves when columns are added).
  Success rates are identical to the baseline table above.
- Cost: 150 historical runs of an early-retiree scenario, best of 9, before ->
  after: US 40-42 ms -> 41-44 ms (+3%); Canada 89-98 ms -> 110-112 ms (about
  +0.13 ms per run, so about +130 ms for a 1,000-path Monte Carlo). Canada pays
  more because its `taxFor` is heavier.
- `tests/unit/{us,canada}/historical-parity.test.js`: a constant-return path equal to the plan's own
  assumptions, `bondYears: 0`, compared with `simulate()` field by field.
  Tolerance is 2e-5 relative plus $2 absolute: the two engines sum cash flow in a
  different order and bisect from different brackets (CLAUDE.md, "Withdrawals"),
  and a 40-year chain turned a ~1e-7 difference into $0.59 on a $10k Roth balance
  at age 90. Scenario groups are enabled per step (`ENABLED`).

### Batch 1 step 2, F1: Roth-conversion age key (US, `ab71c2d`)
- Both engines now pass Partner A's age to `solveRothConversion`, so an applied
  Roth schedule (`state.appliedRothSchedule`, keyed by age) is honored by the
  historical and Monte Carlo runs. The `passConversionAge` switch is removed
  (always on), like `detailedRows`. The optimizer's transient
  `rothBracketOverrideByAge` is only set around `simulate()` calls, so it
  cannot leak into a historical run.
- Before, a historical run always filled the flat `rothConvBracket`, whatever
  the user had applied. Nothing in the snapshot grid used an applied Roth
  schedule in the historical engine, so the grid gained `R rothSchedule` (US
  hist, 10 series x plain/rich = 20 new scenarios). Every pre-existing scenario
  is byte-identical (774 files compared before and after); only those 20 are new.
  Example (sawtooth path): year-0 conversion 243,600 (flat 22% bracket) ->
  132,999 (the applied 12% target); year-0 tax 59,050 -> 27,554.
- Success rates for the baseline table scenarios are unchanged (none of them
  applies a Roth schedule).
- Parity test: group `conversion` is enabled. Mutation check: making only the
  historical engine drop the age makes `roth conversion applied schedule` fail
  (year-0 traditional 830,000 vs 719,400). Removing the age from both engines
  does not fail the test, since the two still agree; that is what the snapshot
  grid scenario is for.

### Batch 1 step 3, F2: safe-MAGI ceiling every year (US, `4ea70a2`)
- The safe-MAGI ceiling (`conversionMagiCeiling`, `magiSafeRoom`) is now computed
  every year in the historical engine, not only in a Roth-conversion year. The
  `usesMagiRoom` switch is removed (always on); the block is unconditional.
  Nothing in the historical engine read `magiSafeRoom` outside a conversion year
  until step 5 (the live mix reads it as `remainingMagiRoom`).
- Risk checked: computing the ceiling can set `estUsed` in years where a finite
  MAGI ceiling exists (ACA 400% FPL, IRMAA tier for a retiree 63+), which adds
  MAGI-iteration passes. Result: 794 scenarios dumped before and after, 0 differ
  (the grid includes ACA, ACA enhanced, conversions, IRMAA prior-known and
  retirees past 63 in the historical engine), so the extra passes converged to
  the same values to the bit. No snapshot update was needed and success rates are
  unchanged.

### Batch 1 step 4, F3: pre-retirement bond ladder in historical runs (`3cf25ef`)
- Both engines now call `rotateIntoBondLadder` every year; `usesBondLadder` is
  removed (always on), so the only mode switch left is `bucketStrategy`. The plan
  (`planBondLadder`) is sized once from `source.inflation` (the plan's assumed
  inflation, decision Q2); realized inflation only changes the executed dollars.
- What moves: any historical/Monte Carlo scenario with `bondYears > 0`. For a
  household already retired (`retirementYear` 0) the rotation window is the first
  `ceil(bondYears)` years, so the reserve is now built by the ladder (as of this
  step half taxable, half traditional/RRSP, ramped; step 7 changed the source
  order) rather than all at once from stocks by
  the first up-year refill. Of the 834 historical-and-standard scenario files in the
  grid (794 existing plus 40 new `R bondYears3 working` historical scenarios, 20
  per planner), 678 differ between the previous commit and this one. All 678 are
  among the 720 historical scenarios (the unchanged 42 have no bond reserve or
  no ladder window); all 114 standard scenarios are unchanged.
  A few differ only in the last bit (a sum in a different order).
- Before/after (seeded Monte Carlo, 2000 paths, seed 7):

| Planner | Scenario | Historical before -> after | Monte Carlo before -> after |
|---|---|---|---|
| US | default | 82.9% -> 82.9% | 81.5% -> 81.4% |
| US | early retiree (plain, smooth, live mix: still ignored) | 90.6% -> 90.6% | 87.2% -> 88.0% |
| US | default, bondYears 4 | 82.9% -> 82.9% | 85.2% -> 84.8% |
| Canada | default | 75.6% -> 70.7% | 74.3% -> 73.4% |
| Canada | early retiree | 88.7% -> 90.6% | 88.2% -> 88.7% |
| Canada | default, bondYears 4 | 75.6% -> 78.0% | 77.1% -> 76.4% |

  The Canadian default drops two of 41 historical cycles: the ladder parks about
  half of the reserve in RRSP bonds years before retirement, where it misses
  stock returns, and the bond reserve is no longer a single lump taken from
  taxable in the first up year.
- Parity test group `ladder`: it compares only the years before retirement, with
  `cashReserve: 1e8` and high wages so every surplus is absorbed by cash in both
  engines. Reason: the bucket strategy routes surplus cash into the bond reserve
  and refills it from stocks in a working-years deficit (intended differences B2
  and B3), so an unrestricted comparison measures the strategy, not the ladder.
  A guard fails the scenario if no ladder was built (vacuous), and a mutation
  check (historical engine skips rotation) fails the test.

### Batch 1 step 5, F4/F5/F6: mix modes inside the bucket strategy (`27ea356`)
- The stock-account step of the bucket cascade is now one grouped step,
  `BUCKET_STEP.stocks`; the shared order arrays (`BUCKET_DOWN_YEAR_ORDER`,
  `BUCKET_UP_YEAR_ORDER`) list `stocks` where they used to list taxable,
  traditional, Roth. Down year: cash, bond taxable/traditional/Roth, `stocks`,
  home. Up year: `stocks`, cash, bonds, home. Cash and the bond buckets keep their
  position (owner decision 1).
- US: `drawMixedStockAccounts(wd, { age, remainingMagiRoom, solver })` holds the
  three mix modes (explicit/applied mix, live mix, smooth), extracted from
  `withdrawStandard`, which now calls it; it returns false when no mode is on and
  the caller runs its own default. Canada: `drawSmoothStockAccounts(wd, solver)`
  (smooth only). Both are written against `takeTaxable`/`takeTraditional`/
  `takeRoth`, so the Batch 3A account model can change underneath them.
- With no mix mode on, `BUCKET_STEP.stocks` runs the original taxable ->
  traditional -> Roth steps, bit for bit, so every default-mix historical
  scenario is unchanged. Traditional draws in the bucket keep their own bisection
  bracket (`solveTraditionalForNetFromNeed`), also for the mix modes; the standard
  engine keeps `solveTraditionalForNet` (the two are ~1e-7 apart, kept on purpose).
- Evidence (dump of the previous commit vs this one, 834 scenarios): all 114
  standard scenarios and every historical scenario without a mix mode are
  unchanged; 114 historical scenarios moved: `R smooth` (US and Canada),
  `R mixLive`, `R mixApplied` (US) and `R everything` (which turns the mix modes
  on). Rendered-text snapshots changed only by the edited methodology text.
- Before/after (seeded Monte Carlo, 2000 paths, seed 7):

| Planner | Scenario | Historical before -> after | Monte Carlo before -> after |
|---|---|---|---|
| US | default, early retiree, bondYears 4 | unchanged | unchanged |
| US | early retiree, smooth withdrawals | 90.6% -> 86.8% | 88.0% -> 86.9% |
| US | early retiree, live mix | 90.6% -> 90.6% | 88.0% -> 88.0% |
| Canada | default, early retiree, bondYears 4 | unchanged | unchanged |
| Canada | early retiree, smooth withdrawals | 90.6% -> 86.8% | 88.7% -> 88.2% |

  Smooth now draws traditional/RRSP money earlier instead of draining taxable
  first, in an early-retirement plan where the stock accounts carry the first
  years. Live mix does not move this scenario because taxable-first is already
  the cheaper order there.
- User-facing text: the smooth-withdrawal and optimized-order info bubbles and the
  README no longer say the historical views "keep their own bucket-strategy
  withdrawal order"; the methodology callouts describe the grouped step.
- **Known gap: the safe-MAGI room into the live mix.** `remainingMagiRoom` is
  passed to the live mix by both engines, but no scenario was found where it
  changes the live mix's choice: 828 standard-engine scenarios (ages 52-62, ACA on
  and off, taxable 30k-600k, basis 0-70%, extra income 0-50k, single and married)
  gave identical results with the room forced to infinity. Reason: the room is
  `ceiling - preConvMagi` where `preConvMagi` already contains the MAGI iteration's
  estimate of this year's own discretionary draw, so it is small or zero at
  convergence, and the 1e6-per-dollar overage penalty then compares two orders
  that realize nearly the same income. Because behavior cannot prove the wiring,
  `tests/unit/us/historical-parity.test.js` checks the source: the standard call, the
  historical call and `BUCKET_STEP.stocks` must all carry the same remaining-room
  expression (mutation check: dropping it in `BUCKET_STEP.stocks` fails the test).
  The oddity that the room already contains the draw's own estimate is
  pre-existing and untouched; Batch 3C (safe-MAGI room on every withdrawal path)
  should look at it.
- Parity test group `mix`: smooth (US, Canada), live mix, live mix + ACA +
  conversion, applied mix schedule, all agreeing with `simulate()` year by year.
  Mutation check (bypass the mix in the bucket step) fails four scenarios.

### Batch 1 step 6: gradual bond refill (historical engine only, `51c00f0`)
- Owner rules (decided while building; they replace the Appendix A.2 draft, which
  also capped surplus years):
  1. *Surplus years:* surplus income refills the bond bucket as far as needed,
     limited only by the surplus (after the cash top-up) and by the `bondYears`
     target (`bondYears` x that year's expenses net of lump). No one-year cap.
     (`routeSurplus`, unchanged.)
  2. *Up-year refill from stocks* (`refillBondReserve`, after the draw): at most
     one year of that year's expenses net of lump expenses moves into bonds per
     year, in total.
  3. *Source order:* traditional (RRSP/RRIF), then Roth (TFSA), then taxable only
     when neither has anything left. Moves inside a retirement account are a
     reallocation: no income, no tax, no 10% early-withdrawal penalty, so age
     does not restrict them (an earlier draft gated them on the penalty; the
     owner corrected that). Cash and home equity are never a source.
  4. *Taxable is a real sale.* `drawTaxable` sells enough stock that, after the
     tax on the realized gain, the requested amount reaches the bonds; the gain is
     added to `wd.taxableGainGross`, so it counts in the year's tax, in MAGI (ACA,
     IRMAA) and in the MAGI iteration; the tax is paid from the proceeds; the new
     bonds have full basis. The live withdrawal mix does not plan for this gain
     (it decides before the refill), which is accepted.
- The pre-retirement ladder had the opposite behavior when this step landed
  (half taxable with basis carried, no gain realized); step 7 below brings it in
  line with these rules.
- Consequence of the order: households with traditional or Roth money refill
  without tax; households with only brokerage pay realized-gain tax each refill.
- Evidence: 643 of the 720 historical scenarios differ from the previous commit
  (every one with a bond reserve); all 114 standard scenarios are unchanged.
- Before/after (seeded Monte Carlo, 2000 paths, seed 7), previous commit -> this one:

| Planner | Scenario | Historical | Monte Carlo |
|---|---|---|---|
| US | default | 82.9% -> 82.9% | 81.4% -> 85.0% |
| US | early retiree | 90.6% -> 90.6% | 88.0% -> 87.9% |
| US | early retiree, smooth | 86.8% -> 90.6% | 86.9% -> 87.4% |
| US | early retiree, live mix | 90.6% -> 90.6% | 88.0% -> 87.9% |
| US | default, bondYears 4 | 82.9% -> 87.8% | 84.8% -> 86.4% |
| Canada | default | 70.7% -> 75.6% | 73.4% -> 76.4% |
| Canada | early retiree | 90.6% -> 90.6% | 88.7% -> 88.4% |
| Canada | early retiree, smooth | 86.8% -> 90.6% | 88.2% -> 88.1% |
| Canada | default, bondYears 4 | 78.0% -> 78.0% | 76.4% -> 78.7% |

  Gradual refill keeps more money in stocks after a bad start (one year of
  expenses per year rather than the whole target at once), which is why plans
  with a bond reserve tend to improve.
- Tests: `tests/unit/{us,canada}/bond-refill.test.js` (Vitest, in `npm test`): hand-computed unit cases (cap
  year by year, order, spill, taxable last resort with realized gain and tax
  equal to `taxFor`'s, never home or cash, no cap on `routeSurplus`) and engine
  checks (cap per year, a taxable-only household still refills, an under-59.5
  household refills from traditional/Roth, a high earner's surplus fills the
  whole 3-year target in year 0, a small surplus cannot, `bondYears` 0 builds
  nothing). Mutation checks: removing the cap, the taxable fallback, the gain, or
  the net-of-tax amount each fails the test.
- Test hook: `window.__test_refillBondReserve(wd, target, opts)`.
- `tests/historical_bond_yield.js` was rewritten for the gradual refill: it used to
  assume the whole 300k reserve was carved out in year 0. It now lets the reserve
  grow 30k a year (life expectancy 80) and measures the extra tax paid in year 10,
  when the reserve first holds 300k (the drop in taxable that year with the
  yield minus the drop without it). The US value is still exactly $1,420 on
  $30,000 of interest; the independence-from-the-bond-return-input and the
  yield-missing fallbacks are kept.

### Batch 1 step 7: the pre-retirement ladder uses the same source order (both engines; changes standard-engine numbers, `182a927`)
- Owner decision after step 6: the ladder funds from traditional/RRSP first, then
  Roth/TFSA, and from taxable only as a last resort. It used to move half of each
  year's ramp from taxable (basis carried, no gain realized) and half from
  traditional. `rotateIntoBondLadder(bal, params, profile, conversionAmount)` now
  moves what the ramp still needs (`ladderTarget x progress - current bonds`):
  traditional, then Roth, then a real taxable sale through `drawTaxable` (gain
  returned, tax paid from the proceeds, new bonds at full basis). The engine adds
  the returned gain to `wd.taxableGainGross` (so MAGI, ACA/IRMAA and the MAGI
  iteration see it) and, in a surplus year, to that row's `tax` and `income`.
- This is the one place in Batch 1 where **standard-engine numbers move**, by owner
  request. 112 of the 114 standard scenarios and 680 of the 720 historical
  scenarios changed (all with a bond reserve); snapshots regenerated. Why the
  numbers move: a reserve held in a retirement account no longer pays tax on its
  interest every year (a taxable reserve does), and the ladder no longer parks
  half of itself in taxable.
- Standard projection, previous commit -> this one (investable at retirement /
  at the end of the plan / depletion age):

| Planner | Scenario | Retirement | End of plan | Depletes at |
|---|---|---|---|---|
| US | default | 1,742,805 -> 1,815,962 | 1,469,425 -> 2,508,379 | none -> none |
| US | early retiree | 1,853,960 -> 1,853,960 | 0 -> 0 | 85 -> 87 |
| US | bondYears 3, working | 4,545,931 -> 4,547,696 | 28.3M -> 29.1M | none -> none |
| Canada | default | 1,682,113 -> 1,684,562 | 0 -> 0 | none -> none |
| Canada | early retiree | 1,875,279 -> 1,875,279 | 0 -> 0 | 96 -> none |
| Canada | bondYears 3, working | 4,487,429 -> 4,490,091 | 24.5M -> 25.8M | none -> none |

- Historical and Monte Carlo (seeded, 2000 paths, seed 7), previous commit -> this one:

| Planner | Scenario | Historical | Monte Carlo |
|---|---|---|---|
| US | default | 82.9% -> 82.9% | 85.0% -> 84.5% |
| US | early retiree | 90.6% -> 86.8% | 87.9% -> 86.8% |
| US | early retiree, smooth | 90.6% -> 83.0% | 87.4% -> 86.2% |
| US | early retiree, live mix | 90.6% -> 86.8% | 87.9% -> 86.8% |
| US | default, bondYears 4 | 87.8% -> 85.4% | 86.4% -> 86.2% |
| Canada | default | 75.6% -> 78.0% | 76.4% -> 77.0% |
| Canada | early retiree (plain, smooth) | 90.6% -> 90.6% | 88.4% -> 88.3% (88.1 -> 87.9 smooth) |
| Canada | default, bondYears 4 | 78.0% -> 78.0% | 78.7% -> 79.1% |

- **Caveat to remember:** a US early retiree (before 59.5) now holds the whole
  reserve in `bondTraditional`. Drawing it in a down year owes the 10% penalty
  (unless Rule of 55 or a 72(t) plan covers it), which is why the US early-retiree
  historical rates fall by about four points. Standard projections never draw the
  reserve until everything else is gone, so they gain from the tax deferral and
  show no matching cost. Batch 3B (penalty-aware withdrawals) should revisit
  whether the ladder and the refill should prefer Roth or taxable for a household
  that expects to draw the reserve before 59.5.
- Tests: `tests/unit/{us,canada}/bond-refill.test.js` gained hand-computed ladder cases (ramp 100k/200k/
  300k from traditional, nothing outside the window, spill to Roth, taxable last
  resort with the realized gain and the tax paid from the proceeds, Roth before
  taxable); test hook `window.__test_rotateIntoBondLadder`.

### Batch 1 open items (carried to later batches)

**The safe-MAGI room has no behavioral test.**
Both engines pass `remainingMagiRoom` into the live mix, but no scenario was found
where the room changes the live mix's choice (828 standard-engine scenarios, see
step 5), so `tests/unit/us/historical-parity.test.js` can only check the wiring by reading the
source. Resolve in Batch 3C: either build a scenario where the room binds (and
add it to the parity test with a mutation check), or fix the way the room is
computed (it is `ceiling - preConvMagi`, and `preConvMagi` already includes the
MAGI iteration's estimate of the same year's discretionary draw), then add the
behavioral test. Update this section with how it was resolved
when Batch 3C is consolidated.

### Batch 1 open items raised after the batch (tracked in the plan)

- **Early-retiree pre-retirement bond-bucket strategy (look at it with Batch 3B).**
  The ladder and the gradual refill now park the whole reserve in `bondTraditional`
  first. For a household retiring before 59.5 that forces the 10% early-withdrawal
  penalty whenever the reserve is drawn (a down year, or after taxable, cash and
  Roth are exhausted) unless Rule of 55 or a 72(t) plan covers it. Measured in
  Batch 1: the US early-retiree historical success rate fell from 90.6% to 86.8%
  when the ladder moved to traditional first. Options to evaluate: choose the
  source by the age the reserve will first be drawn (taxable or Roth first before
  59.5, traditional first otherwise), size the reserve differently before 59.5, or
  fund it from penalty-free money only. Update this section with the outcome.
- **Safe-MAGI room has no behavioral test** (see above; Batch 3C).
- **Retirement-account bond interest is not taxed yearly (checked, no action).**
  `investmentIncome()` / `investmentIncomeCA()` are called with `bal.bondTaxable`
  only; `bondTraditional`/`bondRoth` (and the Canadian RRSP/TFSA equivalents) grow at
  the bond return with no yearly tax, and tax appears when money leaves the account.

## Responsiveness PR A: seeded Monte Carlo, summary and result cache (2026-10-23; V131 US / V61 Canada)

Spec `docs/superpowers/specs/2026-10-23-responsiveness-a-design.md`; engine write-up in `docs/architecture/engine.md`. All
changes are in the store layer (`src/shared/core/projection/simulate.js`), no engine module.
- **The seed.** `runMonteCarlo` draws its blocks from a mulberry32 generator made per run, seeded by a 32-bit FNV-1a hash
  (`Math.imul` over UTF-16 units) of `taxYear|pathCount|canonical(inputs)`; `canonical` is JSON with keys sorted at every level,
  so key order does not move the figure. `dismissedEstimates` and `dismissedUnusualAssumptions` are left out of the seed.
  The same plan now always shows the same success rate. `Math.random` remains only in the scenario ids. This is an intended
  change to the Monte Carlo figures (they differed on every render before).
- **The summary.** The Monte Carlo view only ever used per-year percentiles (10/25/50/75/90, nominal and real) and the survived
  and path counts, so `monteCarloSummary(n)` keeps `{ successRate, survived, pathCount, projectionYears, bands }` (about 4 KB)
  and drops the paths (about 29 MB for 1,000 paths). The band arithmetic moved verbatim to
  `src/shared/core/format/monte-carlo-bands.js`. `runMonteCarlo` is unchanged and uncached.
- **The cache.** `simulate`, `runHistoricalCycles` and `monteCarloSummary` are cached in bounded LRU maps (64 / 8 / 16 entries).
  The key is `kind | args | taxYear | JSON.stringify(inputs)`, and an entry also stores and compares `planMode`, the plan JSON,
  the override maps and `ctx.test`. The `Map` trap: the optimizers pass `rothBracketByAge` / `withdrawalMixByAge` as `Map`s, and
  `JSON.stringify(new Map(...))` is `"{}"`, so plain JSON would make every override look empty (a wrong hit); they are
  serialized as their entries. The state is stringified on every call (about 3 us), not keyed on the state object, because an
  input handler mutates `state` in place before rendering. Not in the key: compiled rule flags and synthetic rule rows
  (tests that change them use the uncached functions). Results are shared, so nothing may write to one
  (`__test_freezeSimResults` deep-freezes them in the tests).
- **The uncached hooks.** `simulateFresh` / `runHistoricalCyclesFresh` back `__test_simulate`, `__test_simulateRaw`,
  `__test_runHistoricalCycles` and `__test_runMonteCarlo` (and the Vitest helper's `*Raw`): several tests reset an engine
  counter and read it after a hook call on a state already simulated, a hit would read zero, and the benches must time real runs.
- **Measured** (headless Chromium, 1280x900, one slider `input` event, medians of three runs, base `320f374`):

  | ms | US proj new / revisited / same | US MC | Canada proj | Canada MC |
  |---|---|---|---|---|
  | Base | 21.5 / 24.1 / 16.0 | 848 / 842 / 868 | 15.1 / 14.1 / 14.4 | 676 / 666 / 672 |
  | After | 18.5 / 13.4 / 10.0 | 874 / 11.6 / 9.7 | 13.3 / 9.4 / 9.5 | 647 / 9.4 / 8.9 |

  A revisited or repeated Monte Carlo value no longer reruns the paths; a new value still does (PR B defers that).

## Responsiveness PR B: deferred rendering (2026-10-23; V132 US / V62 Canada)

Spec `docs/superpowers/specs/2026-10-23-responsiveness-b-design.md`; write-up in `docs/architecture/inputs-and-ui.md`.
- **The split.** A typed field's `input` event (number fields, list-row boxes, the safe-withdrawal-rate box) calls
  `scheduleRender()` (`src/shared/ui/results/render-scheduler.js`): `render({ light: true })` skips the historical and Monte
  Carlo chart views and the open analysis cards (tornado, Roth / RRSP optimizer, Sankey, decision previews) and dims them
  (`stale`, `aria-busy`). `renderDeferred()` (each country, `seam-renderDeferred`) draws them on the field's `change` or after
  250 ms idle; the timer is armed only when something is stale. Every other caller keeps the full synchronous `render()`,
  which cancels a pending pass. The full render's order and output are unchanged (`renderMultiLeverAppliedStatus` moved ahead
  of the cards; it reads only `state`).
- **Synchronous light render, not per frame** (owner, 2026-10-23): Chromium delivers at most one slider `input` per frame, the
  light render costs about a frame, and some 35 test scripts read the DOM right after an input.
- **Tests:** `window.__test_flushRender()`; new `test_deferred_render.js`; `test_result_cache.js` flushes after its slider round
  trip (it would otherwise compare the stale text with itself). `snapshot_ui` unchanged (its page clock passes 400 / 600 ms).
- **Measured** (`tests/bench_input.js`, headless Chromium 1280x900, one step median / 20-step drag total, ms):

  | | US proj open | US hist | US MC | Canada proj open | Canada hist | Canada MC |
  |---|---|---|---|---|---|---|
  | Base | 48.6 / 984 | 70.4 / 1,282 | 910 / 18,747 | 38.4 / 799 | 42.1 / 897 | 656 / 12,587 |
  | After | 17.1 / 436 | 13.2 / 328 | 11.6 / 335 | 12.9 / 376 | 9.8 / 334 | 9.4 / 328 |

  Releasing the slider then runs the deferred work once (Monte Carlo 0.58-0.86 s, cards and backtest 25-70 ms).

## Minnesota 2026 and the California joint credit (2026-10-23; V133 US)

From the correctness spot-check (prep item 4, findings F3 and F4). Sources read: the Department of Revenue "Tax Year 2026
Inflation-Adjusted Amounts in Minnesota Statutes" (2025-12; its text layer is clean, the printed columns are misaligned),
https://www.revenue.state.mn.us/sites/default/files/2025-12/inflation-adjusted-amounts-2026.pdf; Minn. Stat. 290.0123 and
290.0132 (revisor.mn.gov); the FTB 2025 Form 540, line 7.
- **Minnesota.** The simplified Social Security subtraction phases out from 110,780 joint / 86,410 single and head of household
  (was 108,320 / 84,490), 10% per 4,000 or fraction. The 65+ additional standard deduction is 1,600 per married filer and 2,000
  single or head of household (was 1,300 for all): `seniorExemption.amount` may now be a number or one per column. The Child Tax
  Credit is 1,800 per child (statutory year 2025, so indexed: `creditAmountsIndexed` is now true) with phase-out thresholds
  38,770 joint / 32,680 other (were 1,750 unindexed, 37,910 / 31,950). With every family indexed, Minnesota joined the plain
  indexing-scaling check in `tests/unit/us/tax-brackets.test.js` (six more checks).
- **The straight-line child-credit phase-out no longer indexes its rate.** `childCredit` multiplied `phaseOut.rate` by the credit
  amount factor; a percentage of AGI (Minnesota 12%) must not grow with inflation, or an indexed credit phases out faster every
  year. Nothing showed it before: Utah, the only other `rate` row, is `fixed`, and Minnesota did not index its amount.
  `tests/state_child_credits.js` pins the year-10 case (1,800 f - 12% x (60,000 - 32,680 f)).
- **Not modeled, in the row's notes:** the standard deduction limitation (290.0123 subd. 5: the lesser of 3% of AGI between
  244,400 and 337,800 plus 10% above, or 80% of the deduction; 80% over 1,107,750) and the alternate Social Security subtraction
  (290.0132 subd. 26(e)-(h): up to 5,840 joint less 20% of provisional income over 88,630, not indexed).
- **California.** The joint personal exemption credit is 306 (2 x 153), not 307.
- **Figures.** Spot-check household H4 (joint, 75 and 73, AGI 116,608.41, taxable Social Security 48,960): Minnesota tax
  2,334.76 (was 2,635.13). `tests/state_7d_households.js` MN retiree: 3,373.85 (was 3,394.25). Snapshots move for MN and CA.

## Cash-flow Sankey redesign (2026-11-05; V163 US / V70 Canada)

Spec `docs/superpowers/specs/2026-11-05-cash-flow-sankey-redesign-design.md`. The Sankey card no longer routes everything
through one hub: it draws five bar columns for the chosen year (sources, the money pool, tax and spending groups, and so on, per
country in `src/<country>/ui/charts/`), with the layout math in `src/shared/core/format/sankey-layout.js` (the old
single-column `layoutSankeyColumn` is gone; `sankeyRibbonPath` stays) and a full-screen overlay for desktop and phones.
- **Names on list rows.** Every add-as-you-go list row (income streams, one-time income, extra expenses, spending tiers, one-time
  expenses) has a free-text `name`; the diagram shows it as its own band and as text. The two expense lists are told apart in field
  search by the labels "Expense name" and "One-time expense name". A long unbroken name wraps in the row title
  (`.dyn-row-head b{min-width:0;overflow-wrap:anywhere}`), or the × button leaves the screen at 390 px.
- **Display-only row fields.** The projection rows carry a few extra scalars for the diagram only; they feed no engine decision:
  the contribution split (US `contribTraditional`, `contribRoth`; Canada `contribRrsp`, `contribTfsa`, `contribFhsa`),
  `employerContrib` (US: the W-2 matches plus the W-2 profit sharing, as the engine adds to `bal.traditional`; Canada: `matchA +
  matchB`) and `payrollPremiums`. `tests/unit/{us,canada}/row-sankey-fields.test.js` checks that the split sums to `contributions`
  and that the fields are finite; money in equals money out per row is checked in `tests/unit/{us,canada}/sankey-columns.test.js`.
- **Where the diagram is built.** The five columns (items in, groups in, total, groups out, items out) are built per country in
  `src/<country>/core/income/sankey-columns.js` (`sankeyColumns(ctx, row)`); `src/shared/core/format/sankey-model.js` turns them
  into the drawn model, and `src/<country>/ui/charts/compute-sankey-flow.js` only wires the context and colours/converts.
- **Names are stripped from the Monte Carlo seed and the stored-plan fingerprint.** `withoutListNames`
  (`src/shared/core/inputs/lists.js`, over all six named lists: loans, income streams, one-time income, extra expenses, spending
  changes, one-time expenses) is used by `monteCarloSeed` (`src/shared/core/projection/simulate.js`) and the US stored-plan
  `fingerprintJson` (`src/us/ui/results/plan-optimizer.js`): a rename must not change a seed or invalidate a saved plan.
- **Label-text determinism rule.** A label's text and its fit decision depend only on the data and the width, never on measured
  text or on the order labels were laid out, so the same year always draws the same labels (`sankey-layout.test.js`).
- **Found and fixed separately:** a loan-rate engine bug turned up while checking the figures (other loans amortized at the rate in
  percent, so a 6% loan was paid off in year 0); fixed in its own commit (US V164, Canada V71, `tests/unit/shared/loan-schedule.test.js`).

## Methodology card rewrite (2026-11-06; V169 US / V76 Canada)

The "Methodology & assumptions" card (`#methodologyCard`, body in each shell after `<!-- @@include sankeyCard -->`) was audited
claim by claim against the engine and rewritten. The `.assumptions` grid of long callouts is gone: the body is one
`.method-body` div with an intro, the `#limitationsCallout` disclaimer (still first, still flashed by `#disclaimerLinkBtn`),
`<h3>` sections of short bullets, the generated `#stateTaxNote` inside the Taxes section, and a closing "Not modeled" list. Text is
larger (`.method-body` .9rem, its callouts .86rem; `.footer-note` .8rem, was .73rem).
- **Stale claims removed** (each had been contradicted by the code): US "taxable interest and dividends are not separately
  modeled", "Traditional IRA deductibility ... not modeled", "after-tax IRA basis ... not fully modeled", "medical expenses are not
  modeled", the 50/50 RMD and tax split (the account ledger is per partner), "five-year bond reserve", the single-bracket ladder
  (the cliff plan sizes years); Canada "up to three" streams and lumps, the meltdown's "net proceeds" (it moves the gross); both
  "up to five sequential changes" (10 rows with start and end ages).
- **Generated notes.** `STATE_TAX_NOT_MODELED_NOTE` and the state tooltip's common text now say circuit-breaker credits are not
  modeled (California's renter credit and Connecticut's property-tax credit are). `provinceTaxTreatmentNote` has a Quebec branch
  (pooled age/retirement/living-alone amounts, no spouse amount) and no longer points at a "federal tax total below".
- **Rules for the next edit.** Describe today's behavior only, from the code and `docs/architecture/`, never from older blurbs.
  `test_irmaa_appeal.js` reads the card's text for "form SSA-44"; `test_state_notes.js` reads `#stateTaxNote` for "Not modeled
  for any state".
- **Found, not fixed (engine):** the Canada meltdown is sized on Partner A's income (`solveMeltdown`) but taxed half on each
  return (`incomeTaxCA`, `tradA = traditionalExtra / 2`), so neither partner reaches the bracket; the FHSA $8,000 annual cap is
  multiplied by `limitFactor` (`retirementContributions`), though the real cap is not indexed. The Ontario row's `notes` in
  `province-rules.js` still calls its low-income reduction "not yet modeled".

## CSV export and printed report update (2026-11-06; V170 US / V77 Canada)

Plan: `docs/superpowers/plans/2026-11-06-export-and-report-update.md` (Opus plan review applied). The export had not changed since
before the cash-flow chart, the IRA basis, inherited accounts or the Canada benefits.

- **Bugs fixed:** the CSV's "Year index" column was always blank (it read `row.yearIndex`; rows carry `row.year`); the Canada
  CSV labelled RRSP/TFSA "Traditional retirement" / "Roth retirement"; the CSV ignored the dollar view (always future dollars);
  the report's "Income" note said brokerage gains were excluded, but deficit years add them.
- **The CSV** now has 65 US / 56 Canada columns (income by source, withdrawals by account, conversions, spending by category,
  taxes, saving, balances), money to the cent in the dollar view on screen, and a file name that names the view. Columns are
  per country (`csvColumns`, a 30th seam). Owner decision: per-partner accounts in the US only (the engine's existing
  `ACCOUNT_SLOTS` ledger, through the opt-in `accountLog` run option); Canada's engine pools RRSP/TFSA, so household totals.
- **Label traps the plan review caught** (the row fields are not what their names suggest): US `rmd` includes the 72(t)
  payments; US `traditionalWithdrawn` includes the inherited IRA draw; US `row.traditional` / `row.roth` include the inherited
  accounts and exclude bonds; `income` / `grossIncome` are before deductions; Canada `tax` is before the income-tested benefits
  and excludes the OAS recovery tax, which `ss` is net of; Canada `cash` includes the FHSA; `payrollPremiums` is outside
  `expenses`, and `expenses` is exactly its seven parts.
- **The report** adds a year-by-year cash-flow table (the chart's `cashFlowParts` and labels, all-zero parts dropped, headers
  wrapping so it fits the page: before that it measured 947 px US / 1,144 px Canada against an 816 px page), lifetime taxes and
  today's balances. A tiny engine residue (a TFSA draw of about -$0.01) printed as "-$0"; cells under 50 cents now print $0.
- Tests: `tests/unit/us/account-log.test.js`, `test_export_report.js`.

## Conversion start-age search (2026-11-08; V173 US)

Plan: `docs/superpowers/plans/2026-11-08-conversion-start-search.md` (Opus plan review applied). The problem: with a wide conversion
window the sizing pass proposes on a path that converts in years a later plan leaves alone, and accepts one age at a time, so a
run of `'none'` years that pays only together with the later targets is never accepted (household H of the tests, a made-up MFJ couple, A retiring at 55,
window 48-78, converted nothing). The fix is `rothConvStartSearch` (`'off'` | `'quick'` | `'thorough'`): re-walk the pass from
several start ages with `'none'` before each, keep a start only if it is no earlier and no lower than `'off'`'s plan (and, with the
levers, than toggle off's). Mechanism, rulings and toggle chain: [cliff-plan.md](architecture/cliff-plan.md), "Then the start-age search".

- **Measured:** household H (`tests/unit/helpers/start-search-household.json`) `'off'` 98,000,691, Quick and Thorough 99,135,221
  (start 64); at 2f42fc3, the 768-row scan grid: 0 rows earlier or lower on endValue, 15 improved, Thorough identical to Quick; lifetimeCost 4 rows with a
  lower end value (the objective's trade). Cost: conversions-on planning mean 501 -> 894 ms (Quick), the page's deferred refresh on
  household H about 200 -> 1,050 ms. A kept start clears `report.sized.noConvKept` (the summary otherwise said "Conversions: none"
  over a converting plan; final review).
- **The first converting age is a start** when the window begins before it (found by the owner on the built page, 2026-11-08: a
  window beginning in the working years kept the plain 10% fill in the first retired years, while the same window beginning at
  retirement found conversions just over the Medicaid line and ended higher). The plan had dropped the first converting age as a repeat of the pass's own proposal, true only when the window begins
  there: the pass's proposal for a window that begins in working years prices the first retired years on the path its working-year
  proposals left. With the fix the wider window reaches the narrower window's plan exactly; household H's Quick plan went from start 62
  (98,902,118) to 64 (99,135,221). Pinned in `conversion-start-search.test.js` ("the first converting age is a start ...").
- **Rulings:** the default is Quick (owner, 2026-11-08); the starts are the base plan's converting ages; the search runs last and is
  chained from today's finished plan (review C2); Thorough runs Quick's sequence first (I4), cap 16; Optimize runs one search (its
  sized re-plannings pass `'off'`); after review round 1 the toggle check drops toggle on's start first and reverts to toggle off's
  searched plan only when off's chain kept a start and on's `'off'` end does not stand against it.
- **Side effects:** the new key invalidates previously applied plans' fingerprints once (the 2026-10-29 precedent: no compatibility
  code); with Quick the UI snapshot "std R everything" historical success moved 77% -> 85%.
- Tests: `tests/unit/us/conversion-start-search.test.js`, `test_conversion_start_search.js`, `--start-search MODE` on
  `tests/conversion_sizing.js` and `tests/solver_scan.js`.

## Debounced light render (2026-11-08; V174 US / V80 Canada)

Reverses the PR B decision to keep the light render synchronous in the `input` event (owner, 2026-11-08): on a real plan a
light render costs far more than the default plan's 20-60 ms, so a retirement-age drag queued redraws and typing 120000 in a
money box redrew six times. `scheduleRender(el)` now only arms a timer: the light render runs once the field is still for
150 ms (a range slider, `el.type === 'range'`) or 400 ms (a typed box). The deferred pass keeps "250 ms after the last input",
at least 50 ms after the light render so its picture paints first. `flushRender()` (a field's `change`, printing, the hook)
runs a pending light render, then the deferred pass; the full `render()` cancels both. Every `input` now returns in 0-3 ms
(was 20-60 ms on the default plans). Test fallout: a test that sets a field and reads the page flushes first;
`window.__test_flushLightRender()` (new) runs only the light pass, for the checks of the state between the two passes
(`test_bracket_search.js`, `test_conversion_schedule.js`, `test_live_withdrawal_mix.js`, `test_plan_optimizer.js`);
`test_deferred_render.js` checks both pauses on the page clock.

## IRMAA stay-under: the next tier when the planned one is under the floor (2026-11-09; V175 US)

Found on an owner's scenario (figures not committed: public repo): a plan holding "stay under IRMAA tier 2" from 82 to 100
skipped one year (92) because that year's MAGI before any discretionary draw (RMD, Social Security, pension, dividends) was about
$2.2k nominal over the tier-2 line. `magiThresholds` keeps only the lines in (lo, hi], so the intent's line was absent and `apply`
ran the natural draw with no cap: smooth withdrawals put the whole need on brokerage, the realized gains took the year over tier 3
as well (tier 4), and the chart showed brokerage replacing Roth for that one year. The floor sat within a few thousand dollars of
the line every year; the big sale lowered the next year's dividends, which put 93 back under.
Fix: in `apply`, an absent IRMAA stay-under falls back to the lowest higher tier of the same return in reach (`nextIrmaaTier` in
`solver.js`, counted in `planStats.nextTier`), then runs the usual side and eligibility tests and the one trial. On the owner's
scenario age 92 now ends at 2,128,914 against the tier-3 line 2,128,915 (was 2,137,944): tier 3, not tier 4, with only about $11k
moving to Roth, since tier 3 is the line that binds. ACA and tax lines keep the natural year (staying under the next ACA line can
be the wrong direction). `apply(choose's intents)` is unchanged: `choose` records only lines in reach.
Test: `tests/unit/us/irmaa-next-tier.test.js`.

## Social Security start age past 70, if the law changes (2026-11-15; V180 US / V85 Canada)

Feedback B1 (`docs/superpowers/specs/2026-11-15-first-user-feedback-plan.md`; plan `docs/superpowers/plans/2026-11-15-feedback-b1.md`).
A switch, `ssLateStartEnabled` (default off), raises the start ages' limit from 70 to 75, for a law that raises the earliest
claiming age; a raised full retirement age is a benefit cut (B2), not this. The engine needed no change: `socialSecurityIncome`
already pays nothing before the start age and the entered amount from it, at any age.

- Before this, nothing clamped the start age: the box's `max="70"` did not stop a typed, saved or MCP 72, which was used as
  entered. Now `clampSsStartAges` lowers an age above the limit (only the top: the 62 minimum was never enforced, and a half-typed
  "7" must not jump to 62), in `normalizeState`, the start ages' `onInput`, the switch's new `onChange` and the MCP tool's hook
  pass. A save with no key and an age past 70 opens with the switch on, so its projection does not move, unless
  its age was above 75: any such save (a typo such as 700 once meant never paid) now pays from 75.
- Gotcha: a new `defaults` key changes every state's JSON, so the Monte Carlo seed and the stored plan's fingerprint would move
  (every applied plan would read "computed for different inputs"). The key is left out of both by name; the ages carry its effect.
- Gotcha: the MCP tool now runs each written field's `onInput` / `onChange` after all its writes (a rejected value runs none),
  so MCP writes of `ageA/B` and `lifeExpectancyA/B` get the life-expectancy clamp typing gets, in both planners (hence the
  Canada badge bump, V85; `test_ss_late_start.js` checks a Canada case). The MCP schema still says only `number`: an age
  outside 62-75 is ignored, and one past 70 with the switch off is clamped to 70, without a message.
- Baselines moved: every US hash of `tests/snapshots/legacy_state.json` (the normalized state carries the new key); in
  `tests/snapshots/ui_us.json` every wiring entry's `domHash` / `reloadDomHash` (the new markup), the MCP `schemaHash` /
  `propertyNames` / `executeStateHash`, three surfaces' `textHash` / `textLength`, and the new control's entry. No row,
  golden or Monte Carlo figure moved.

## Social Security benefit cut, a what-if (2026-11-15; V181 US)

Feedback B2 (`docs/superpowers/specs/2026-11-15-first-user-feedback-plan.md`; plan `docs/superpowers/plans/2026-11-15-feedback-b2.md`),
the Batch 6 item 5 spec pulled forward on its own. Batch 6's item moved here, so this is a feedback item outside the batch plan's
notes, and is logged here as B1 was. US only: the Batch 6 item is under "Social Security (US)", and Canada's CPP/OAS have no
trust-fund cut in the spec.

- Figures (checked 2026-11-15): the 2026 OASDI Trustees Report (June 2026) projects the OASI trust fund's reserves depleted
  in the fourth quarter of 2032, then about 78% of scheduled benefits payable (about 62% by 2100); combined OASDI
  (hypothetical) in the third quarter of 2034, then about 83%. Sources: SSA, 2026 Trustees Report sections II.D and II.E
  (ssa.gov/OACT/TR/2026/II_E_conclu.html; the page refused a direct fetch, the figures are from its search extract) and CRS
  IF13256, "Social Security: Selected Findings of the 2026 Annual Report" (2026-06-25). The preset is the OASI figure, a flat
  22% from 2033 (the first full year after a fourth-quarter 2032 depletion), in named constants with a revisit note.
- The cut is applied where the benefit is computed (`ssPaidShare`, times each benefit in `socialSecurityIncome`), so Pub. 915,
  the ACA and IRMAA MAGI, the state treatment and the survivor swap read the cut amount with no special case; the cliff plan's
  own estimates (`ssAt`, `ssOf`) take the same share. At 0 the share is exactly 1, and `x * 1 === x`, so no figure moved.
  `(100 - pct) / 100` gives the double nearest 0.78 for 22%, and 24,000 times it is exactly 18,720.
- Gotcha (as in B1): new `defaults` keys would move every Monte Carlo seed and every saved plan's fingerprint. Both keys are
  left out of the seed by name; the fingerprint drops them only while the percent is 0 (a cut makes an applied plan stale).
- Gotcha: a number box writes `Number(v) || 0`, so while a year box is empty the live run cuts from now; on `change` a blank box
  becomes 2033 and any other year is rounded up and clamped (2000-2200), as on load and after an MCP write, matching the
  engine's `>=` (2034.4 cuts from 2035 before and after a reload).
- Baselines moved: every US hash of `tests/snapshots/legacy_state.json`; in `tests/snapshots/ui_us.json` every wiring entry's
  `domHash` / `reloadDomHash`, the MCP `schemaHash` / `propertyNames` / `executeStateHash`, three surfaces' `textHash` /
  `textLength` (the new fields, B1's switch bubble, the methodology line), and the two new controls' entries. No row, golden or
  Monte Carlo figure moved (`us.json`, `canada.json` unchanged).

## Federal income-tax rate what-if (2026-11-22; V200 US)

Feedback C2 (`docs/superpowers/specs/2026-11-15-first-user-feedback-plan.md`; plan `docs/superpowers/plans/2026-11-22-feedback-c2.md`),
a feedback item outside the batch plan, logged here as B2 was. US only; Canada's federal table takes the same switch later.

- Owner decisions (2026-11-22): every ordinary bracket rate scaled by one percent from a calendar year on, rates only, never the
  thresholds; a gains box, ticked by default; one preset, "Rates rise 20% from 2030", a plain stress test that models no bill.
- The scale is applied in `ordinaryTax` / `longTermGainTax` (the only places a federal bracket or gain rate is applied); `taxFor`
  reads it once per call and passes it on. At 0 the scale is exactly 1, so no figure moved.
- Gotcha (the plan review): `lambdaEstimate` prices its samples on a profile whose `year` is this year, so it would not see a rise
  that starts later; the profile now carries `rateYear` (the sample's year) for the rates alone.
- Gotcha: the cap is +50, not +100: the engine's withdrawal bisection, `REACH_GROSS_UP` and the lambda clips assume rates well
  under 100% (us-federal-tax.md).
- Gotcha (as in B1 and B2): the three keys are left out of the Monte Carlo seed by name, and the fingerprint counts them only while
  the percent is not 0.

## Revolving debt in the loans list (2026-11-16; V182 US, V86 Canada)

Feedback B3 (`docs/superpowers/specs/2026-11-15-first-user-feedback-plan.md`; plan `docs/superpowers/plans/2026-11-16-feedback-b3.md`),
logged here as B1 and B2 were. A loan row's type: fixed-term (today's amortization) or a credit card or line of credit.

- The owner's decision (2026-11-16): each month pays the larger of the user's fixed amount and the card's minimum (a percent
  of the statement balance, at least a dollar floor), never more than the balance; 0 pays the minimum only.
- Figures (exact fractions, to the cent): $10,000 at 22% APR, 2% / $25, paid at the minimum takes 1,158 months (96 years 6
  months) and $81,039.69 of interest; at $400 a month, 34 months and $3,499.76. A 1% minimum is below the month's interest
  (101.83 against 183.33), so the balance grows; over 71 years that is about $22.6 million of interest, all real.
- Gotcha: four new keys on every loan row would change the Monte Carlo seed and every saved plan's fingerprint for each save
  with a loan. `withoutInertListKeys` drops a fixed-term row's revolving keys before hashing, and `normalizeLists` keeps the
  old keys first, because the fingerprint and the guidance memo stringify unsorted.
- Gotcha: raw rows (snapshot patches, Sankey tests) carry no `type` and no minimum keys: dispatch on `type === 'revolving'`
  and default each missing key as the normalizer does.
- Gotcha: the Sankey's `listItem` compares the label with the row title to set a sub-label; the title must be given the row
  too, or an unnamed card gets a spurious "Loan N" sub-label.

## The bracket card's "No conversions" row (2026-11-22; V198 US)

The owner's request (plan `docs/superpowers/plans/2026-11-22-bracket-card-no-conversions.md`): the Roth conversion bracket card
compares no conversions too, and picks it when not converting does better.

- Decision: the card only, not the cliff plan's bracket search. A whole-plan "off" there would stop the dashboard converting while
  the box says conversions are on; the per-year sizing already offers a no-conversion year (`report.sized.noConvKept`).
- Decision: the row runs `{ ...state, rothConvEnabled: false }` with its own plan (`ownPlanContextFor`), so it is the dashboard's
  run after the box is turned off (`test_bracket_search.js` checks it is equal). The kept converting plan's intents would not be.
  Planning the conversions-off inputs takes 4-10 ms on the gap cases (a converting plan 200-700 ms): no bracket search or sizing
  pass runs without conversions.
- Decision: the card has no Apply (a bracket is applied by changing the select), so the "No conversions" winner's sentence links
  the sidebar checkbox (`revealField`), as the convert goal's answer does; no new write to `state`.
- Gotcha: `pickFlatBracket`'s old tie-break, `reduce` on `b.bracket < a.bracket`, takes `null < 22` as true, so a null row
  would win every tie the current bracket is not in. The rule now prefers the lowest tied converting bracket; the row wins
  only when it is the one tied row.
- Figures (information, V198): 15 of the scan grid's 384 converting households pick "No conversions", by $1,244 to $11,773
  after tax at the end (today's dollars); the first, an MFJ couple at 58 with $250k + $250k in 401(k)s, $300k taxable and $60k
  spending, gains $11,774 at $6,002 more lifetime tax.
- Baselines moved: `tests/snapshots/ui_us.json`, the "std R everything" surface's `textHash` / `textLength` (the open card's
  intro sentence and its new first row); its projection and rows hashes did not move. (`out.rothOptimizer` of the shared hooks
  feeds `tests/analysis_parity.js`, a refactor comparison, not the snapshot.) No row, golden or Monte Carlo figure moved.

## Withdrawal timing default 'mid' (2026-11-28; V207 US)

- Follow-up A of the withdrawal timing feature (spec `docs/superpowers/specs/2026-11-28-withdrawal-timing-design.md`, plan
  `docs/superpowers/plans/2026-11-28-withdrawal-timing-default-mid.md`): the US `withdrawalTiming` default and its normalize
  fallback are `'mid'`. The owner decided it after comparing a test plan with another planner's monthly engine (not recorded).
- What moved at the default: every US projection (564 of 564 snapshot scenarios), the UI baseline (rows now carry
  `timingGrowth`; the copy, the markup's checked button, the MCP schema's fallback), the legacy corpus hashes. `'end'` checked
  bit-identical: every snapshot scenario forced to `'end'` matched the old `us.json` exactly, and the UI surfaces' projection and
  rows hashes at `'end'` matched the old `ui_us.json` (only text, markup and MCP hashes moved). Golden tests did not move.
- Saved plans: the fingerprint counts the key away from `'end'`, so the default is now in the hash, a deliberate break from the
  "no saved plan goes stale" rule for new keys: a plan applied before the flip reads "computed for different inputs" (the guard
  still compares it and uses it only if it still wins) and fresh again if End of year is picked. Same reasoning as the step-5
  decision (2026-10-29: no fingerprint compatibility code).
- Tests: a test whose subject is not the timing pins `'end'` (the scan grid's `timing` option, `plan-households.js`'s property
  households, per-test pins with a one-line reason); identities (the cash-flow balance, the replay of `choose` at PLAN_G58) run at
  the default.

## Nest egg tile and the end value with loans owed (2026-11-29; V210 US, V98 Canada)

- Spec `docs/superpowers/specs/2026-11-29-feedback-batch-design.md` (pieces 1 and 6), plan
  `docs/superpowers/plans/2026-11-29-pr1-nest-egg-end-loans.md` (reviewed by Opus before building).
- `result.retirementExpense` was `ladder.ladderTranches[0]`: undefined with `bondYears` 0 (the "Nest egg for your retirement"
  tile read $0 and 0% funded, the first-age tile "Beyond plan horizon") and half a year with 0.5. It is
  `projectedExpense(retirementYear)` in both planners; `bondYears >= 1` is unchanged to the cent. Snapshots: the
  `'R bondYears0'` scenarios moved in their non-row fields only (21 per planner).
- The US `afterTaxEndValueUS` never subtracted the Loans list's balances still owed in the last year (the mortgage was already
  out of `homeEquity`). `estate.loans` (the last row's `loanBalance`) now comes off. Canada's `afterTaxEstate` starts from the
  last row's `total`, which already subtracted it. The value shows in the Roth optimizer card, the plan card's objective
  breakdown and the claiming search; for a plan with a loan alive in its last year, the four relative-tolerance comparisons
  (`bracketCandidateBetter`, `bracketEvenBest`, the stored-plan verdict, Optimize's `better`) can choose differently.

## Home value follows each run's inflation (2026-11-29; V211 US, V99 Canada)

- Spec `docs/superpowers/specs/2026-11-29-feedback-batch-design.md` (piece 2), owner decision 2026-11-29: "home value appreciation should
  be tied to the inflation for that year". This reverses the home *value* half of C3 (2026-11-20); rent, property tax and insurance keep
  their own rates.
- Year sources return `yearInflation`; both engines grow the home by `homeGrowthForYear(homeGrowth, yearInflation, planInflation)`
  (`year-factors.js`). The input keeps its meaning (nominal growth at the plan's inflation). At the plan's inflation the helper returns the
  input itself, because the plain formula `(1 + g)(1 + i) / (1 + p) - 1` moves the last bit in 2,859 of 34,371 input pairs (8.3%, measured);
  the normal projection stays exact and no standard snapshot moved.
- A rent-then-buy purchase is re-priced at the buy year by `factor / Math.pow(1 + planInflation, buyYear)` when that ratio is not 1; the
  ladder and `retirementExpense` keep the plan-priced purchase (no lookahead). New field `buyPriceBasis` ('market' default, 'budget' keeps
  the price in today's dollars): at the default no plan's numbers, Monte Carlo seed or stored-plan fingerprint change.
- Snapshots: every historical / Monte Carlo entry moved (US 442 of 564, Canada 330 of 399), no standard one. Dashboard historical success
  moved: US default 82% to 87%, R 88% to 92%, R everything 81% to 88%; Canada default 82% to 87%, R everything 75% to 77%. The
  Home appreciation tip moved every `ui_*.json` surface's `textHash` / `textLength` only.
- PR 2b (2026-11-29, V212/V100): the bond ladder's build target, the US bridge target and the FI / FIRE numbers (`makeProjectedExpense`) count the Loans list's scheduled payments (never the death-year payoff) and leave out a rent-then-buy purchase's cash, so the build and the maintained reserve count the same items. Snapshots: 86 of 564 US and 86 of 399 Canada entries moved (`std R loans`, `survivor+loans`, `survivor mid-loan`, `all lists`, `everything`, `rentThenBuy` and the historical grid's `R loans` / `all lists` / `everything` / `rentThenBuy`); `std R everything` moved in `ui_*.json`.

## Faster draw solver (2026-12-05; V219 US, V103 Canada)

- Plan `docs/superpowers/plans/2026-12-05-faster-draw-solver.md`, reviewed by Opus before building. Section 11 holds the
  measurements and the classification of every plan change.
- What changed:
  - `solveNet` (`src/shared/core/withdrawals/net-solver.js`, safeguarded Illinois regula falsi) replaces the 24-step bisections
    in `drawTaxable`, the US traditional, split, Roth and inherited solvers and the Canada RRSP solvers.
  - Planning is about 1.95x faster (`bench_planning.js`). The US makes 3.7x fewer `taxFor` calls.
  - Figures move by cents. A cent-level move can change a near-tie in the plan search, and a few households keep another plan.
- Gotcha: **the US net can dip.** State all-or-nothing steps (Rhode Island's retirement and Social Security modifications, New
  York's recapture, Maryland, Oregon, Ohio, Connecticut) let a bracket top net short while a smaller draw covers.
  - A first version skipped the fallback bisection in the US on the strength of a Texas-only sample. On RI / PA / CA / NY it
    then drew whole balances where `main` drew a fraction (757 of 1.49M short tops).
  - `shortTopMayDip` now decides when the US runs the fallback. Canada always runs it (`DRAW_NET_MAY_DIP`).
  - Measure a solver change on households with a state tax, never on Texas alone.
- Gotcha: **the MAGI iteration's conversion-fill year has a line of fixed points.** At a MAGI ceiling, the conversion and the
  traditional draw (or a Roth draw's taxable earnings) trade one for one at the same MAGI and tax, and the converged split
  depends on cents.
  - On `main`, changing spending by $1 to $15 moves one traced year's conversion between $95k and $155k. In another case it
    decides whether a plan's ACA stay-under is eligible, and so whether a Monte Carlo path runs out at 94.
  - Any numeric change can expose this. It is a candidate for a deterministic tie-break, not yet built.

## Undo history, PR 1 of 4 (2026-12-07; V226 US, V108 Canada)

- Spec `docs/superpowers/specs/2026-12-07-undo-history-design.md`, plan `docs/superpowers/plans/2026-12-07-undo-history-pr1.md`. The single undo slot (`snapshotForUndo`, `clearUndo`) became `src/shared/core/edits.js`: 50 snapshot entries plus redo, a topbar Undo control with a menu, Ctrl/Cmd+Z and redo shortcuts. The nine former actions go through it; field edits move over in PRs 2-4 (item 6 of the roadmap, in progress). See `docs/architecture/inputs-and-ui.md`, "Undo history".
- The spec's ordering traps, one line each: (1) `snapshotForUndo` is deleted in PR 1, never built on; (2) entries open on the first write with a `merge` key, not at `change`; (3) clamps run inside `fn`, taking the state as an argument; (4) temporary swaps use `withTemporaryState`, unrecorded, same object; (5) the runtime state-writes check ships in report mode in PR 1 and throws in PR 4; (6) `applyEdit` neither renders nor autosaves, callers keep theirs; (7) view preferences are restored only when the entry's action changed them; (8) preview modes stash and restore the history instead of clearing it; (9) `applyEdit` mutates the live object, only `replaceState`, `swapState`, undo and redo assign a new one; (10) snapshot baselines change only in PR 1 (the topbar control); (11) the estimate prune during render writes with `record: false`; (12) groups and nesting exist from PR 1 so one action is one entry.
- Gotchas: a direct write is absorbed at the next render as an "Other changes" entry (so a hidden writer is undoable but shows in the report-mode summary); `__test_replaceState` clears the history, so it also hides the toast; Reset's confirm text now points to the Undo menu.

## Undo history, PR 2 of 4 (2026-12-08; V227 US, V109 Canada)

- Plan `docs/superpowers/plans/2026-12-08-undo-history-pr2.md`. What moved onto `src/shared/core/edits.js`: the number-field `input` listener (`applyEdit`, merge `field:<key>`), the DOM-wired choice fields (one `applyEdit` per `change`), the seven button-group modules, and the setup wizard (one `Setup wizard` group). Labels come from `src/shared/ui/inputs/field-edit.js` (`name: old → new`; the bare name when the formatted values are equal); every field name is unique (`__test_fieldNames()`). See `docs/architecture/inputs-and-ui.md`, "Undo history".
- Trap 11 (the close-then-flush order): a field's `change` handler runs `closeEdit('field:<key>')` and then `flushRender()`. A prune made by the flush after the close records nothing (a `record: false` write with no entry open moves the baseline), and undoing the field still restores the pruned dismissal because the entry's `before` is a whole-state copy taken before the edit (Playwright case "US: undoing a typed field restores a dismissal the edit pruned"). A prune made during an open entry (a light render after a typing pause) joins it (Vitest case in `edits.test.js`).
- Blur close (Review Focus 1): a box typed back to its old value fires `input` but no `change`, so the entry would stay open and swallow later direct writes. `blur` also calls `closeEdit`; the wizard's `closeWizard()` blurs a focused wizard control first so that entry closes inside the group before `endGroup`.
- Gotchas: a test that dispatches only `input` leaves the entry open and no "Other changes" entry is recorded while it is (later direct writes join it): dispatch `change` or blur. The start-year `change` rules of `ss-benefit-cut-button.js` and `fed-rate-change-button.js` are capture listeners on the box, so they run before the field's `change` closes its entry and join it; that is why they are not in the report (the spec's table expected them). They still move to `applyEdit` in PR 3. The toast is hidden when the wizard opens, and its Undo button, the topbar Undo, redo and menu do nothing while any modal is open (`modalOpen()`), so the wizard's group cannot end early.
- Deferred notes for PR 4: no `withTemporaryState` function may move focus or hide a focused field (the blur or `change` would call `closeEdit`, which throws inside it).
- Report-mode summary at the end of `npm run test:ui` (51 of 51 passed; keys with counts): list rows (`children`, `loans`, `extraExpenses`, `incomeSources`, `incomeChanges`, `lumpExpenses`, `oneTimeIncome`, `otherAssets`, `spendingTiers`), plan start keys (`planStartMonth`, `buyMonth`, `preStartIncomeA`, `preStartKindA`, `pensionWithheldA`, `cppOasWithheldA`, `ssWithheldA`), the survivor selects (`ssSurvivorStartAge`, `ssSurvivorCoupleStartAge`), headline tiles (`fiWithdrawalRate`), goal chips (`guidanceGoals`), dismissal clicks (`dismissedEstimates` 3, `dismissedUnusualAssumptions` 1), the sanctioned clamps (the field clamps of `inputs/clamps.js`, the life-expectancy clamps and the Social Security start-age clamp, e.g. `lifeExpectancyA` / `ssStartAgeA`). Also listed, from root test scripts and not from the app's own handlers (PR 4, the MCP tool and test hooks): `ssBenefitCutPct` / `ssBenefitCutStartYear` (`test_ss_benefit_cut.js`) and `fedRateChange*` (`test_fed_rate_change.js`), written through the `update_fire_assumptions` MCP tool; `ssStartAgeA`, `lifeExpectancyA` and `ssLateStartEnabled` (`test_ss_late_start.js`), through that tool or `__test_getState`; `spending` (`test_claiming_card.js`, `__test_getState().spending += 1000`); `ssSurvivorMonthlyFra` and `ssWidowed` (`test_ss_survivor.js`, `test_claiming_card.js`). The claiming card's own Apply goes through `applyEdit`. Also listed, all from root test scripts writing the state directly through `window.__test_getState()` (`Object.assign`) or similar test setup, which is PR 4 (test hooks): `ageA/B`, `incomeA/B`, `retireAgeA/B`, `iraPctA/B`, `k401PctA/B`, `k401TypeA/B`, `catchupPctB`, `tradIraA`, `tradIraBasisPctA`, `filingStatus`, `singlePerson`, `stateTax`, `ruleOf55B`, `sepp72t*`, `ssBenefitBasisA`, `ssCollectingA`. None comes from a field listener or a button group.

## Undo history, PR 3 of 4 (2026-12-08; V228 US, V110 Canada)

- Plan `docs/superpowers/plans/2026-12-08-undo-history-pr3.md`. What moved onto `src/shared/core/edits.js`: the list rows (`dynamic-list-editing.js`: add, every box, the name, remove; `listEditLabel` in `field-edit.js`), the plan start inputs (`plan-start-inputs.js`, `setPlanStartKey(s, key, value)`), the survivor start selects (`ss-survivor-inputs.js`), the headline withdrawal-rate boxes (`headline-tiles.js`), the start-year `change` rules of `ss-benefit-cut-button.js` and `fed-rate-change-button.js` (`settleStartYear`, merge `field:<key>`), the goal chips (`setGoal`: `Goal on: <goal>` / `Goal off: <goal>`) and the dismissal clicks (`Confirmed estimate: <field>`, `Dismissed warning: <card label>`). Nine files left `tests/state-writes.json`. See `docs/architecture/inputs-and-ui.md`, "Undo history", and `lists.md`.
- List rows: a typed box merges under `list:<listKey>:<i>:<field>`; `input` opens the entry (the row name box without rendering), `change` closes it before `flushRender()` (the name box closes with no flush: it renders only while `#sankeyCard` is open), and the container's `focusout` closes the entry of a non-checkbox row input. `focusout` also fires when the browser window loses focus, so typing more in the same box after coming back starts a second entry. A select, a check, add and remove are one entry each. `onSet` / `onRemove` run inside `fn`, so the US asset-loan unlink and remap undo with the row. Undo and redo force-redraw every list (`afterRestore` in `undo.js`), so a focused row never keeps stale boxes (the focused element's id inside a list is remembered and focused again after the redraw).
- Plan start labels: only the withheld boxes (the `'false'` / `'true'` kinds) are `<label>, <small>`, plus `, Partner A/B` from the key when the small text names no partner (the two `preStartWithheldA/B` boxes share their label and small); the month, money and `other` keys use `fieldName(key)`. `setPlanStartKey(s, key, value)` takes the state first; the MCP tool passes `state`, so its plan-start write is an alias the static guard (`tests/state_writes.js`) cannot see: left for PR 4.
- Open question for the owner: the unusual-assumption check mark also confirms that field's estimate (a double dismissal through a shared class that predates the undo history). Kept, as one entry `Dismissed warning: <the card's label>`; not changed.
- Test-script gotcha: `test_undo_history.js`'s `writeOutside` forces a render by clicking the active dollar-view button (a test-hook write alone is not absorbed until a render). A root script that dispatches only `input` on a list box leaves a merge entry open, and while one is open `absorbOutsideWrites` records nothing, so later test-hook writes in that page go unreported.
- Checks: `npm test` 89 of 89 steps (Vitest 227 files, 2170 passed, 37 skipped); `npm run test:ui` 51 of 51; `test_undo_history.js` 79 cases; mobile 390x844 with the menu open after a field edit and a list-row edit: no horizontal overflow.
- Report-mode summary at the end of `npm run test:ui` (keys with counts, all from root test scripts writing through the MCP tool or `window.__test_getState()`, none from an app handler): `ageA` 4, `ageB` 3, `catchupPctB` 1, `fedRateChangeGains` 1, `fedRateChangePct` 1, `fedRateChangeYear` 2, `filingStatus` 1, `incomeA` 5, `incomeB` 3, `incomeSources` 6 (`test_income_streams.js`), `iraPctA/B` 2 each, `k401PctA` 1, `k401PctB` 2, `k401TypeA/B` 1 each, `lifeExpectancyA` 1, `loans` 2 (`test_children.js`), `oneTimeIncome` 1 (`test_claiming_card.js`), `retireAgeA` 5, `retireAgeB` 3, `ruleOf55B` 1, `sepp72t*` 1 each, `singlePerson` 1, `spending` 4 (`test_claiming_card.js`, `test_undo_history.js`), `ssBenefitBasisA` 1, `ssBenefitCutPct` 1, `ssBenefitCutStartYear` 2, `ssCollectingA` 1, `ssLateStartEnabled` 1, `ssStartAgeA` 1, `ssSurvivorMonthlyFra` 1, `ssWidowed` 1, `stateTax` 1, `tradIraA` 2, `tradIraBasisPctA` 1; and the plan start keys `planStartMonth` 2, `preStartIncomeA` 2, `cppOasWithheldA` 1, `ssWithheldA` 1 (all `test_plan_start_month.js`, through the `update_fire_assumptions` MCP tool, the alias above).
- Left for PR 4: the MCP tool's writes (including the plan-start alias), the test hooks (`__test_getState()` and the replace-state hooks), the clamps reached from them, and turning the runtime check from report mode into a throw. The `list:<listKey>:<i>:<field>` merge key is index-based: safe today because every row add or remove is a non-merge write that closes an open entry first; if PR 4 lets the MCP tool add, remove or reorder rows, its write must also close (or not join) an open list-box entry. No `withTemporaryState` function may move focus or hide a focused field (PR 2 note, unchanged).

## Undo history, PR 4 of 4 (2026-12-08; V229 US, V111 Canada)

- Plan `docs/superpowers/plans/2026-12-08-undo-history-pr4.md`. What moved: the clamps take the state (`clampRetireAgeA(s)` / `B(s)`, the US life-expectancy clamps, Canada's local ones), the US start-year `onChange(s)`s and the loans hooks `onRemove(i, s)` / `onSet(it, prev, s)`; the MCP tool is one `applyEdit` per call (`Assistant changed: <name>: <old> → <new>`, names joined by `, ` and ` and <n> more` past three, `Assistant changed settings` when only a clamp moved; inside the wizard group it joins the group, during a preview it records into the preview's history; a call that accepts nothing makes no edit and no longer runs the two retire-age clamps); the scenario comparison, `__test_withState` and `__test_retirementContributions` use `withTemporaryState` (`__test_withState` now swaps in `{ ...cloneState(state), ...patch }`); `loadSavedState` uses `swapState` then `checkStateWrites()`; new `window.__test_editState(fn)`; 8 root scripts (test_children, test_claiming_card, test_contribution_limits, test_contribution_types, test_income_streams, test_ira_basis, test_rule55_sepp_fields, test_plan_optimizer) write through it. `tests/state-writes.json` now holds only the two `main.js` entries.
- Check mode: the runtime check throws (`CHECK_WRITES` in `edits.js`: absorb, `console.error`, throw); the preload `tests/helpers/check-state-writes.js` sets the check on in every page; `verdict({ code, signal, writes })` in `tests/ui_scripts.js` fails closed: it fails a script that wrote outside `applyEdit` even at exit 0, or that has no writes report; `tests/state_writes_runner.js` (guards group) checks that rule. `test_undo_history.js`'s `writeOutside` pages opt out with `open(..., { outsideWrites: true })`.
- Known gaps (accepted): a direct write while a merge entry or a group (the wizard) is open joins it unflagged; a write is caught only at the next render or edit-module call, so a write just before exit goes undetected; the `tests/*.js` Playwright checks are not under the runtime check.
- One-off start-up check (before the throw was on): the report-mode summary at the end of `npm run test:ui` listed 26 keys, every one from a root script; no app or start-up writer. After the moves it was `none`.
- Item 6 of `docs/roadmap.md` (centralized state writes) is closed: #154, #155, #156 and this PR.

## Bracket fill counts dividends and gains; the IRMAA cap's $1 margin (2026-12-09; V232 US)

- Plan `docs/superpowers/plans/2026-12-09-bracket-fill-dividends.md` (Opus review: approve with changes, taken). The Roth bracket fill
  (`solveRothConversionTop`) left out `profile.invOrd` (non-qualified dividends, bond and cash interest), which `taxFor` taxes as
  ordinary income, and left the year's gains out of the provisional income that sets taxable Social Security: it saw that income as
  bracket room and converted past the top. It now adds `invOrd` to ordinary income and `gainsBelow` (the pass's `estGain`; `choose`'s
  realized `gain`) + `invQual` + a lump year's gains to provisional income only, each when non-zero. Two filers stay one combined
  return against one single bracket in the fill (unchanged approximation); `taxFor` gives each return half of `invOrd` and the
  gains and its own lump gain, so the fill under-fills such a couple further (the safe side). `gainsBelow` defaults to 0. Canada's meltdown fill was checked: its `otherA`
  already carries the investment income (not this bug; it ignores the year's realized gains and partner B's income).
- Found by the change, fixed in its own commit: the IRMAA conversion cap sat at the tier line itself, without the ACA cap's $1 margin
  (S3 Task 8b), so a year converged within MAGI_ITER_TOL could land cents over its tier (the next tier's surcharge two years on).
  Scan-grid single person at 52 (401(k) 500k, taxable 2000k, spending 60k) at 67: $0.23 under its line before the fill fix, $0.70
  over after it. The cap is now `min(line, hold) - MAGI_ITER_TOL`, household and per return; CEIL_OUT keeps the line.
- Convergence census (the 384 conversions-on grid households, guard on and off, 28,032 years), main 1189d8ae -> this tree: forced
  years 83 -> 82, cap picks 30 -> 27, years at 8 or more passes 700 -> 651, passes 64,956 -> 65,035. A Social Security phase-in
  year whose fill moves with the gain converges unforced in 4 passes (`conversion-fill-income.test.js`).
- `conversion_sizing`: kept sized plans 148 -> 85 (78 lost, 15 gained; 63 of the lost have the $2,000k taxable account, where the
  old fill most overstated the room and sizing used to correct it); the never-earlier check still passes. The keep floor is re-based
  (owner, 2026-12-09): floor(0.9 x 85) = 76 (was 130).
- Fallout re-pinned (Vitest): the moved pins and the premise households re-found by the same sweeps (conv-held-by, conv-zero-by,
  conversion-apply, conversion-fill-draw, conversion-none, conversion-plan, conversion-choose, conversion-answer,
  conversion-start-search, stored-plan, order-lever, plan-search, split-order-floor, irmaa-magi, conversion-aca-ceiling); each test's
  comment says what moved. `cliff_plan.js` T6.10 now uses 'std G hoh 66 1966 household smooth' at the default 'mid' timing (no std
  scenario plans differently under 2026 and 2027 at the page's 'end' timing; this one does at 'mid'). `tests/golden.js` is unchanged; the US snapshot baseline moves on 63 of 564 scenarios (Canada
  exact).
- Fable review (2026-12-09): no correctness bug found. Taken: (f) in `irmaa-magi.test.js` now pins the $1 margin (its bounds
  admitted the pre-V232 figures), the `gainsBelow = 0` default, the two-filer notes above. Left: the stay-under probe that
  `conv-zero-by.test.js` dropped (stay-under years stay covered through the `heldMap` pins).

## Optimizer plan quality, PR 1: the no-conversion candidate (2026-12-08; V233 US, merged after V232)

- The automatic cliff plan's no-conversion candidate is now the household's own conversions-off planning (its stay-unders, orders and splits, with `'none'` at every sizable conversion age), not a bare conversions-off run; `noConvMemo` lets Optimize share the nested plannings (commits 1ce2d033, 48ee939e). Plan `docs/superpowers/plans/2026-12-08-pr1-full-no-conversion-candidate.md`.
- The flat-bracket card's tie (owner, 2026-12-10, after CI's `test_bracket_search.js` failed on #158): the MFJ 58 household's 22% plan now keeps the conversions-off planning, so its row converts nothing and ties the "No conversions" row to the cent; on main the card starred "No conversions" (it ended higher), with PR 1 alone it starred "22% (current)" and said the bracket "already left the highest". `pickFlatBracket` now gives such a tie to "No conversions" when the picked bracket's run converts nothing (`converts`), and the summary says the plan converts nothing at that bracket.
- Measured: `npm test` green with no snapshot movers (no `snapshot:update`). In a 99-household synthetic sample the automatic plan ends below conversions off (beyond the 0.1% keep tolerance) in 0 households, against 1 on main 1189d8ae (MFJ couple 58, 401(k) 250k + 250k, taxable 300k, spending 60k: 840,116 vs 851,890 real, 1.38%). Historical median and p10 counts unchanged. Speed: planning within +13 ms; Optimize within +15% except noise (two-return 75 re-measured +2.4%).

## Optimizer plan quality, PR 2 dropped: the deduction-only conversion target (2026-12-09; no version)

- Spec Part 2 (`docs/superpowers/specs/2026-12-08-history-ranking-design.md`) proposed `'b0'`, a per-year conversion target sized to the
  federal deduction alone. Plan `docs/superpowers/plans/2026-12-09-pr2-b0-deduction-only-target.md` (two Opus reviews). The owner dropped it
  after measuring; nothing reached main.
- The room: the spec's closed form (deduction less other ordinary income) overshoots whenever Social Security is taxable (each converted
  dollar adds up to 85 cents of taxable benefit), so the build bisected a cheap gap function mirroring `taxFor`'s three branches. It was
  exact against `taxFor` to the cent (commit 2eee3a24 on the local branch `claude/optimizer-plan-quality-pr2-c466db`, never pushed; the plan's Task 1 rebuilds it).
- Ranked as one more `choose` candidate, `'b0'` often scored best for a single year and took that year's shortlist slot from a target that
  served the whole run better: an RI household with its bonds held depleted at 92 instead of 93; a start-search household with a crash at
  63 ended 0.45% lower. Five premise pins in four guarantee suites moved.
- Walked after the existing walks instead (the proposal left byte-identical, each `'b0'` age kept only by `greedyAccepts`), each pass was
  never below its PR 1 pass, but the final plan is not guaranteed: the picks between passes (`userBracketStands`, `leverPassStands`, the
  no-conversion candidate, the start-search chain) are partial orders and can flip.
- Measured, 105 synthetic households, full automatic planning with and without `'b0'`: 101 unchanged; better MFJ 66 (401(k) 250k + 250k,
  taxable 300k, spending 60k) +11,008 (+0.335%) and MFJ 58 +3,979 (+0.187%); worse start-search H without a crash -92,265 (-0.092%: the
  walk improved start 61, so start 64 no longer beat it by the 0.1% keep margin); no depletion or first-home-draw age moved; median change 0,
  mean +0.006%. 33 households proposed a `'b0'` age; 6 ran out of the 24-run budget before the `'b0'` walk finished.
- Why so little: after #159 (V232) the fill counts dividends and gains, and the per-year sizing already offers `'none'`, the 10% top and the
  ACA and Medicaid lines, which cover the low-income years `'b0'` was for.

## Plan optimizer: the lifetime-cost goal removed (2026-12-10, US V234)

- The card's two goal radios (after-tax end value, lifetime tax + healthcare) are gone; Search always runs the end value (`DEFAULT_OBJECTIVE_ID`), and the intro says so.
- Why: in the spec's 192-household table the lifetime-cost goal ignores the tax still owed on traditional accounts at the end, and with conversions on it lowers the worst 10% of outcomes in 34 of 96 households.
- What stays: the registry objective (`US_OBJECTIVES.lifetimeCost`), `STORED_OBJECTIVE_IDS`, `isValidStoredPlan`, the guard (`storedPlanVerdict` on the plan's own objective) and `optimizePlan`'s `objective` option (tests, benches and `__test_optimizePlan('lifetimeCost')` use them). A plan applied earlier under it keeps working until cleared; its status line reads "Applied for lowest lifetime tax + healthcare (no longer offered); Clear to use the automatic plan.", and an end-value search that the automatic plan wins against it says so (SINGLE52 takes the `base` branch).
- Snapshot `tests/snapshots/ui_us.json`: the two radio entries removed, every `domHash` / `reloadDomHash` and `textHash` / `textLength` moved; no projection figure moved.

## Optimizer plan quality, Part 3: the history search (2026-12-10; V235 US)

Spec `docs/superpowers/specs/2026-12-08-history-ranking-design.md`; plan and decisions in `.superpowers/sdd/2026-12-10-history-search/` (not committed). The plan card gains two goals that rank plans on every historical start year: `histSurvive` (most start years that never run out, then the worst 10% of end values, then the median) and `histWorst` (worst 10% first). The search also tries, in this order, `bondYears`, `bondTradPct`, `bridgeBondYears` and conversions on or off. How it works: [cliff-plan.md](architecture/cliff-plan.md), "The history goals".

**Decisions that deviate from, or settle a question left open by, the spec**

- **Freshness (D1, D2, D4, D14, D16, D23-D25, D27).** A history plan is dropped in the engine (`computeCliffPlan`'s stored-plan block), not the planning adapter, so every planning sees it (the dashboard, Optimize's `current`, the variants). It carries `madeFor`, a fingerprint of the inputs as the engine sees them: key order sorted at every depth, not normalized (the live state is not a fixed point of `normalizeState`: a typed box writes an unrounded number, a UI-added row has another key order). It includes `marketScenario` (a scenario makes the plan stale; reverting brings it back) and `ssLateStartEnabled`. There is no score test: the guard is `historyPlanVerdict` (stale, depletes, home, kept). Apply is refused when the state differs from its normalized form, since a reload would then drop the plan (D25).
- **Material and fine comparisons (D9-D12, D20).** A candidate with other settings than the incumbent must be materially better (3% of the incumbent, at least $1,000, on the worst 10%; 3% on the median); candidates at the same settings (the automatic plan against the current one; Optimize's trials) are compared with the planner's tolerance (0.1%). Separately, no candidate may end below candidate 0 on the ranking's first key, so a chain of small steps cannot drift down. The budget (100 history runs) stops only the settings passes; the re-rank of Optimize's trials always finishes.
- **Contexts (D6).** The search builds its planning contexts as `optimizePlan` does, with no `contextFor`: a variant factory gives each variant its own kept plan, which is neither a planning context nor an apply context.
- **Bonds already held (D22, owner, 2026-12-10).** Under `bondStart 'held'` none of the bond fields is searched: they describe what the user says they hold, so changing them would rewrite the accounts with no sale and no tax. Only conversions on or off is searched. Follow-up for its own PR (owner, 2026-12-10): a partly held reserve (an amount held now, plus a target the plan builds toward), so the search can size the target while the held amount stays fixed.
- **`bondTradPct` (D19)** is searched when there is traditional money and Roth money or conversions on (conversions make Roth money).
- **Guidance and the claiming card (D17).** A variant planning has other inputs, so it drops a history plan: a guidance move's or a claiming cell's figure includes the switch to the automatic plan, which is what Try or Apply does. The claiming card says so; the moves card has no extra line.
- **End-value Search with a history plan applied (D18).** The history plan is measured on the end value; when it is in use and the search does not beat it, the card says the automatic plan does better on end value and offers no Apply.
- **Negative end values (D26).** A path's outcome is `max(0, value)`: a surviving path whose loans exceed its assets counts as nothing left, never below a depleted path.
- **Build deviations, accepted.** Optimize's trials carry `report` as well as `plan`, so a `'trial'` winner has its planning report (this also makes the end-value `lastPlanSearch` result bigger). The search's `done` and `estimate` count candidate plans, not steps. The result has `status: 'ok'`; the early statuses (`'scenario'`, `'off'`, `'noHistory'`) return null or empty fields, and every result carries `searched`. `__test_stepHistorySearch` is an extra hook. New card copy: the Apply lock notes, the two "ranks better" summaries, "bond split X% → Y% traditional". `tests/unit/us/ss-survivor.test.js`'s "one formula" scan allows `cliff-plan/plan-fingerprint.js`, which only names the survivor keys it leaves out of the fingerprint. `fnv1a32` moved to `src/shared/core/format/hash.js` (the engine may not import `simulate.js`).
- **Final-review fixes.** The result carries `isNow` (the winner is candidate 0): with no applied plan, an `'auto'` winner that changes nothing is what already runs, so the card says "Your plan already ranks best on this goal." with no plan text and no Apply (it used to say the automatic plan ranks better than "your applied plan"); with an applied plan the guard does not use, it says the applied plan is not in use and Apply clears it, and Apply reads "Clear the applied plan →". The job key and a result's `searchedFor` add the stored plan's JSON to the year and the fingerprint (an edit is in place and the fingerprint leaves the stored plan out, so a Clear or an undo of the applied plan alone went unseen); `madeFor` is unchanged (D2).

**Measured** (commit `70c2c9b6`; 99 synthetic grid households: every 4th conversions-on `scanHouseholds` household, 96, plus the 3 gap households at plan length 95; each searched once per ranking at the default budget with the re-rank on; plain Node, 6 parallel processes)

| | histWorst | histSurvive |
|---|---|---|
| Wall time, median / max (parallel, inflated) | 5.5 s / 29.4 s | 5.5 s / 25.7 s |
| Wall time, 5 households alone, each | 9.2, 4.4, 11.5, 5.4, 3.2 s (median 5.4 s) | not run |
| Searches that hit the budget | 0 of 99 | 0 of 99 |
| History runs ranked, median / max | 12 / 26 | 12 / 26 |
| Winner changes a setting | 93 | 93 |
| ... `bondYears` | 93 (every one to 0) | 93 (every one to 0) |
| ... `bondTradPct` | 0 | 0 |
| ... `bridgeBondYears` | 15 (14 to 2, 1 to 6) | 15 (14 to 2, 1 to 6) |
| ... conversions turned off | 6 | 7 |
| Winner kind: automatic plan / re-ranked trial | 46 / 53 | 47 / 52 |
| Worst 10% against candidate 0: higher / lower | 57 / 0 | 57 / 0 |
| Survived start years against candidate 0: more / fewer | 53 / 0 | 53 / 0 |
| Largest worst-10% gain (start-year dollars) | $5.77M | $5.77M |
| Median worst-10% gain, winners that change something | $1.16M | $1.16M |

- Conversions-off shortfalls: candidate 0's worst 10% is below the conversions-off plan's by more than max($1, 0.1%) in 23 households (the spec counted 19 with the standard pricing; the search prices each path in its own start-year dollars). All 23 close under both rankings; only 2 (histWorst) / 3 (histSurvive) close by turning conversions off, the rest through the bond change.
- 87 / 86 winners change only bond or bridge settings; their worst-10% gains are $0.7M-$5.8M in most cases (a few $0, where the gain shows only in survived start years: 7 to 25 more of about 55).
- **`bondYears` goes to 0 in 93 of 99 households.** It is not a search artifact: the planner's own historical view gives the same picture for a grid household (success 0.618 at 5 bond years, 0.745 at 0). It is a property of the market history, where stocks beat bonds. A history goal will often drop the reserve; whether the bond-reserve model undervalues bonds was examined afterwards: see "Bond settings off" below.
- Stop rule (Task 6): not tripped. 0% hit the budget (limit 10%); median single-process wall time 5.4 s (limit 40 s).
- Tests: the US Vitest project took about 152 s on the development machine before this branch (over CLAUDE.md's old "under two minutes", now corrected); the new suites add about 11 s. The snapshot baseline `tests/snapshots/ui_us.json` moves for the card's markup (every `domHash`, `textHash`, three new radio entries) and no projection figure; the owner updates it for this intended change (not done in this task).

**Bond settings off (2026-12-10, owner; bond reserve Step 0).** The history search ships without the bond settings: `HISTORY_BOND_SEARCH` is `false` (`history-search.js`), so it tries turning conversions off and re-ranks Optimize's trials. The 93-of-99 result above is why. A follow-up investigation (synthetic households) found three causes:
- **The market:** the cycles that fit a 29-43-year plan have their early years mostly in 1941-81, when 10-year Treasuries lost about 2% a year after inflation.
- **The model:** the reserve is held for life and refilled in any flat or up year; a retire-now `'build'` plan buys it after a crash; it is sized on gross expenses.
- **The test set and rankings:** no household draws 3.5-5%; most own the default home, so a history can last on the house; and both rankings score a history that runs out at 91 like one that runs out at 89.

The bond-setting code and its tests stay (the tests pass `bonds: true`), and roadmap Step 6 turns the switch back on after the reserve rules are fixed. Spec and roadmap: `docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md`.

**Part 2b ("buy the bonds now")**: the gate (only if Part 3 shows bond timing matters) is met, since bond settings move the worst 10% and the survived count in most households. (The bond settings are now off in the search, "Bond settings off" above; Part 2b waits for the bond reserve roadmap.) Whether Part 2b goes ahead is the owner's call.

## Default retirement bonds 2 years (US), 2026-12-10

`src/us/core/inputs/defaults.js` `bondYears` goes from 5 to 2 (US badge V236). Canada keeps 5 until its port (roadmap Step 6).

- **Why.** In the bond-model investigation's engine runs for a renter household (branch `bond-model-check`), a 2-year reserve held from the start was the only size whose success rate never fell below that of no reserve at a 3.5% or 3.9% draw; a 5-year reserve lowered the success rate from a 3.9% draw up (figures in the bond-model investigation notes, outside the repo).
- **Saved plans keep their value.** Autosave and saved scenarios store the full normalized state, `bondYears: 5` included, and `normalizeState` fills only missing fields. Only a save with no `bondYears` at all (hand-made or very old), a first visit, or Reset reads 2. A stored (applied) plan in a save with no `bondYears` now shows as computed for different inputs, since `fingerprintBody` (`plan-fingerprint.js`) always hashes `bondYears`. The amber "Still the generic example value" marker (`src/shared/ui/inputs/estimate-badges.js`) now marks 2, so an existing save still at 5 no longer shows it on Retirement bonds.
- **`getBondYears` fallback stays 5** (`year-factors.js:23`, shared with Canada) for a non-number; `normalizeState` always supplies a number, so only hand-built inputs reach it.
- **Tests pinned, not re-recorded.** Every household whose recorded figure moved has `bondYears: 5` written in: the Vitest helpers `scan-grid.mjs` and suite setups (plan-search, order-lever, conv-held-by, conversion-*, two-return-split, cash-flow-balance, se-settlement, spending-bands, projection-verdict, moves, ss-*, withdrawal-timing, plan-fingerprint and the seed-literal suites), `tests/snapshot_scenarios.js` (so `us.json` does not move), `survivor_symmetry.js`, `se_health.js`, the COUPLE62 raw save in `legacy_state.js`, and the root scripts test_conversion_schedule, test_guidance_answers, test_plan_optimizer_history and test_plan_verdict. `golden.js` is unaffected. Households whose checks pass at 2 were left on the default (for example SPLIT_H1 under `cliff_plan.js` / `replay_check.js`). No test was updated to 2. `tests/unit/shared/bond-default.test.js` checks the two defaults (US 2, Canada 5) and the shared fallback of 5.
- **Baselines updated, with the owner's OK.** `tests/snapshots/legacy_state.json` (72 of 75 US hashes move; the three COUPLE62 stored-plan cases are pinned at 5 and keep their meaning; Canada 0 of 19) and `tests/snapshots/ui_us.json` (the default household).
- **Measuring scripts.** `tests/yardstick.mjs`, `plan_mult_table.js` and the `bench_*` scripts build on the defaults, so they now measure a 2-year household; their figures recorded before this PR are not comparable.

## Bond reserve Step 1 (PR D): failed years and the draw-rate households (2026-12-11; US V237)

Spec: `docs/superpowers/specs/2026-12-10-bond-reserve-steps-0-1-design.md` ("Step 1", decisions O3 and O5). Measured with `node --conditions=us tests/history_draw_scan.mjs --jobs 4` (bonds searched, default budget 100, re-rank on). **Base** = `99b2eac8` (main after #163, US default `bondYears` 2; the measuring households pin `bondYears` 5 themselves); **head** = `20f5dada`. These are the figures Steps 2-6 report against. Bench figures recorded before #163 measured a 5-year default household and are not comparable.

- **The key.** `failedYears` (the years from each depleted path's first short year to the plan's end, summed over all start years) is the new key: `histSurvive` ranks survived, then failedYears, then worst 10%, then median; `histWorst` ranks worst 10%, then survived, then failedYears, then median. Fewer is better; material rule: at least max(1, 3% of the incumbent's); fine rule: any difference. The card has a row "Years short, all histories".
- **The households.** 48 synthetic households (`tests/unit/helpers/draw-households.mjs`): draw rates 3.5, 4, 4.5 and 5%, renters and owners, retiring now, in 3 and in 5 years, single and couple, bond reserve pinned at 5 years. Balances are calibrated (`node --conditions=us tests/history_draw_scan.mjs --calibrate`, 2026-12-11) so the first retired year draws the labelled `rate` on the standard projection; a later retiree's label holds only on that standard projection (not under a history). `rate` is the labelled draw; `netRate` is the draw net of Social Security and other income. Singles: `netRate` equals `rate` to within 0.0001 (for example 4.0% renter single now and in 5: 0.0399; 5.0% single in 3 and 5: 0.0501 and 0.0499). Couples' `netRate` 3.5% renter 0.0199-0.0205, owner 0.0184-0.0187; 4.0% renter 0.0236-0.0243, owner 0.0217-0.0221; 4.5% renter 0.0273-0.0283, owner 0.0252-0.0258; 5.0% renter 0.0313-0.0326, owner 0.029-0.0296 (the full list is in the scan's `rates` block).
- **Acceptance.** 35 of the 48 households have a depleted history at some bond size (needed at least 24). Met.
- **Cost.** Each run is 96 searches (48 households x 2 rankings): 83 s wall with `--jobs 4`; per search median 2.3 s (base) / 2.4 s (head), max 5.1 / 5.4 s; at most 15 (base) / 21 (head) plans ranked; no budget hit; every status `ok`.

Winners' `bondYears` by draw rate (12 households per rate; every winner was at 0, 2 or 3 years, none at 5, 7 or 8):

| Ranking, rate | base 0 | base 2 | base 3 | head 0 | head 2 | head 3 |
|---|---|---|---|---|---|---|
| histSurvive 3.5% | 11 | 1 | 0 | 10 | 2 | 0 |
| histSurvive 4.0% | 10 | 1 | 1 | 8 | 1 | 3 |
| histSurvive 4.5% | 12 | 0 | 0 | 11 | 1 | 0 |
| histSurvive 5.0% | 11 | 1 | 0 | 12 | 0 | 0 |
| histWorst 3.5% | 12 | 0 | 0 | 12 | 0 | 0 |
| histWorst 4.0% | 12 | 0 | 0 | 12 | 0 | 0 |
| histWorst 4.5% | 11 | 1 | 0 | 11 | 1 | 0 |
| histWorst 5.0% | 11 | 1 | 0 | 11 | 1 | 0 |

`histWorst` is unchanged by the key (it comes after worst 10%). Under `histSurvive` the reserve is still dropped to 0 in most households (head: 41 of 48 winners at 0 years; under `histWorst` 46 of 48), so the Step 1 key alone does not bring the reserve back; that is for Steps 2-6.

**Households where the key changed the winner** (6 of 96 lines; all `histSurvive`, all single households, all at equal survived; `failedYears` is lower by 2-6 and the worst 10% is lower, up to about two-thirds). That is the accepted behaviour of O3 and O5: with equal survived counts, fewer years short beats a better worst 10%. The owner confirmed it on these figures (2026-12-12): the history goals exist to cut the years short in the histories that fail; a history that lasts with a larger worst 10% does so by holding more invested assets and fewer stable ones (bonds, cash), so it is not preferred. The base has no `failedYears` (shown `-`); "base winner ranked on head" is the base winner's settings run through the head's ranking.

| Household | base winner | head winner | survived | failedYears base winner on head -> head | worst10 base -> head |
|---|---|---|---|---|---|
| 3.5% renter retires now single | bond 0y, trad 100% | bond 2y, trad 50% | 66/68 | 21 -> 19 | 3,023,583 -> 2,568,640 |
| 4.0% renter retires in 3 single | bond 2y, trad 100% | bond 3y, trad 100% | 63/65 | 29 -> 27 | 1,493,372 -> 1,153,128 |
| 4.0% owner retires now single | bond 0y, trad 100% | bond 2y, trad 50% | 66/68 | 8 -> 5 | 2,334,251 -> 1,953,074 |
| 4.0% owner retires in 3 single | bond 0y, trad 100% | bond 3y, trad 0% | 64/65 | 4 -> 2 | 2,568,917 -> 1,711,728 |
| 4.5% owner retires now single | bond 0y, trad 100% | bond 2y, trad 0% | 66/68 | 18 -> 14 | 1,389,515 -> 702,630 |
| 5.0% owner retires in 3 single | bond 2y, trad 100% | bond 0y, trad 100% | 59/65 | 30 -> 24 | 281,180 -> 91,631 |

(All winners: bridge 0y, conversions off.) In "3.5% renter retires now single" the base winner's own worst 10% (3,023,583) differs from its settings ranked on the head (2,754,694): the base winner was an Optimize trial plan, while `--at` ranks the automatic plan at those settings.

**The renters' plain historical figures** (the household's automatic plan at `bondYears` 0 / 2 / 5, no search; `survived/n, failedYears`):

| Household | 0y | 2y | 5y |
|---|---|---|---|
| 3.5% single, now | 66/68, 21 | 66/68, 20 | 65/68, 30 |
| 3.5% couple, now | 65/65, 0 | 65/65, 0 | 63/65, 20 |
| 3.5% single, in 3 | 64/65, 12 | 63/65, 20 | 63/65, 23 |
| 3.5% couple, in 3 | 62/62, 0 | 62/62, 0 | 62/62, 0 |
| 3.5% single, in 5 | 62/63, 3 | 62/63, 13 | 61/63, 26 |
| 3.5% couple, in 5 | 60/60, 0 | 60/60, 0 | 60/60, 0 |
| 4.0% single, now | 65/68, 35 | 65/68, 30 | 63/68, 60 |
| 4.0% couple, now | 65/65, 0 | 64/65, 10 | 63/65, 31 |
| 4.0% single, in 3 | 62/65, 27 | 63/65, 29 | 61/65, 45 |
| 4.0% couple, in 3 | 62/62, 0 | 62/62, 0 | 60/62, 14 |
| 4.0% single, in 5 | 62/63, 13 | 60/63, 29 | 59/63, 39 |
| 4.0% couple, in 5 | 60/60, 0 | 60/60, 0 | 59/60, 10 |
| 4.5% single, now | 62/68, 56 | 59/68, 77 | 57/68, 111 |
| 4.5% couple, now | 64/65, 13 | 63/65, 22 | 60/65, 53 |
| 4.5% single, in 3 | 61/65, 49 | 58/65, 57 | 54/65, 107 |
| 4.5% couple, in 3 | 62/62, 0 | 61/62, 11 | 59/62, 30 |
| 4.5% single, in 5 | 59/63, 28 | 58/63, 51 | 53/63, 105 |
| 4.5% couple, in 5 | 60/60, 0 | 59/60, 5 | 58/60, 26 |
| 5.0% single, now | 56/68, 120 | 56/68, 136 | 49/68, 200 |
| 5.0% couple, now | 63/65, 29 | 63/65, 30 | 60/65, 71 |
| 5.0% single, in 3 | 57/65, 93 | 53/65, 123 | 47/65, 188 |
| 5.0% couple, in 3 | 61/62, 13 | 60/62, 26 | 58/62, 50 |
| 5.0% single, in 5 | 56/63, 79 | 53/63, 101 | 48/63, 170 |
| 5.0% couple, in 5 | 60/60, 0 | 59/60, 14 | 57/60, 42 |

In the plain view a larger reserve rarely helps: failedYears is never lower at 5 years than at 0, and in every 4.5% and 5.0% renter household survived is lower at 5 years than at 0. The scan files (`base.txt`, `head.txt`, `compare.txt`, `summary.txt`) are in `.superpowers/sdd/2026-12-10-bond-reserve-steps-0-1/scan/` (not in the repo's tracked docs).

## Bond reserve Step 2 (PR C): the glide to stocks (2026-12-12; US V238)

Spec: `docs/superpowers/specs/2026-12-12-bond-reserve-step-2-glide-design.md`. A new input `bondGlideYears` (0-15, default 0 = the lifelong reserve) shrinks the retirement bond reserve's target evenly to 0 over N retired years from G0 (`glideF` on `bondTarget` and `stdBondTarget`); while gliding the bucket mode trims every year, down years included; the move is the existing pro-rata trim (a relabel, no tax). The history search learns (size, glide) as one coordinate, behind `HISTORY_BOND_SEARCH` (still off; glides tried `[0, 5]`).

Measured with `node --conditions=us tests/history_draw_scan.mjs --jobs 4`. **Base** = `995b6cc6` (main after #164), run in a scratch worktree with the head's scan script copied in, `--plain-only`. **Head** = `cf840862`, `--glide 0,3,5,10` with the searches (bonds searched, default budget 100, re-rank on). Then `--compare base.json head.json`.

- **AC1, nothing moves when off: met.** The compare: 0 of 48 households differ, 144 plain figures compared (keys `0g0`, `2g0`, `5g0`). `npm test` (90 steps: golden, `tests/snapshots/us.json`, every engine suite) passes; the only planned test edits are the switched-off search's expectations in `history-search.test.js` and the two baselines `legacy_state.json` and `ui_us.json` (owner's OK).
- **The 48-household baselines** (base run; these are what Steps 3-6 report against): 0 years 2,985 / 699; 2 years lifetime 2,958 / 944; 5 years lifetime 2,878 / 1,787 (histories lasting of 3,064 / failed years). They equal the spec's scratch figures.
- **AC2 (2 years, N 5): met.** 2,994 lasting (at least 2,958) and 660 failed years (at most 915); no household lasts fewer histories than at 2 years lifetime. Against no reserve (reported only): 9 more histories lasting, 39 fewer failed years; better in 15 households, worse in 8.
- **AC3 (5 years, N 5): met.** 796 failed years (at most 893). Against no reserve (reported only): 5 fewer lasting, 97 more failed years; better in 11, worse in 14, 11 of the 14 retiring now (the `'build'` reserve: Step 4).
- **AC4, the scratch reproduced: met exactly** at every N measured (3, 5 and 10, at 2 and 5 years), and the motivating household (5.0% renter single, now: 5 years glide 5 56/68 and 138 failed years; 4.5% renter single, now: 61/68 and 68 at N 5, 59/68 and 80 at N 10).
- **AC5: met.** `tests/unit/us/bond-glide.test.js` checks the schedule without the scan: standard mode, the reserve equals the glided target each glide year; bucket mode with no draw, the year-end reserve equals the glided target (the year's growth runs before the trim), down years included.

**The plain figures** (the household's automatic plan on every start year, no search; summed; histories lasting / failed years; `NgG` = N bond years, glide G, G 0 the lifelong reserve):

| Households | 0 years | 2y lifetime | 2y N 3 | 2y N 5 | 2y N 10 | 5y lifetime | 5y N 3 | 5y N 5 | 5y N 10 |
|---|---|---|---|---|---|---|---|---|---|
| all 48 (of 3,064) | 2,985 / 699 | 2,958 / 944 | 2,991 / 668 | 2,994 / 660 | 2,993 / 654 | 2,878 / 1,787 | 2,980 / 801 | 2,980 / 796 | 2,974 / 838 |
| renters 24 (of 1,532) | 1,476 / 591 | 1,454 / 804 | 1,476 / 575 | 1,478 / 571 | 1,477 / 568 | 1,399 / 1,451 | 1,471 / 659 | 1,469 / 653 | 1,467 / 697 |
| 4.5-5% renters 12 (of 766) | 721 / 480 | 702 / 653 | 719 / 472 | 721 / 470 | 721 / 469 | 660 / 1,153 | 718 / 518 | 715 / 521 | 713 / 565 |
| sum of medians, all 48 | $535.8M | $497.1M | $520.7M | $519.4M | $516.6M | $427.5M | $488.1M | $484.4M | $476.8M |

**Better / worse per household** (lasting first, then failed years):

| Key | against the same size, lifetime | against 0 years |
|---|---|---|
| 2y N 3 | 27 better, 1 worse | 16 better, 8 worse |
| 2y N 5 | 27 better, 1 worse | 15 better, 8 worse |
| 2y N 10 | 28 better, 1 worse | 16 better, 8 worse |
| 5y N 3 | 35 better, 0 worse | 9 better, 18 worse |
| 5y N 5 | 35 better, 0 worse | 11 better, 14 worse |
| 5y N 10 | 35 better, 0 worse | 10 better, 15 worse |

The one household worse than the 2-year lifetime reserve at every N is the 5.0% renter couple retiring now (63/65 either way; 31 failed years at N 5 against 30). At 2 years N hardly matters; at 5 years N 10 is worse than N 3 and 5, which is why the search tries only `[0, 5]` (G2).

**The search winners** (the search on, with the pair coordinate; 12 households per rate; `size/glide`). Every winner with a reserve glides (N 5); no winner keeps a lifelong reserve:

| Ranking, rate | PR D head 0 / 2 / 3 | Step 2: 0 | 2/5 | 3/5 | 5/5 | 7/5 | 8/5 |
|---|---|---|---|---|---|---|---|
| histSurvive 3.5% | 10 / 2 / 0 | 7 | 4 | 0 | 1 | 0 | 0 |
| histSurvive 4.0% | 8 / 1 / 3 | 6 | 4 | 1 | 0 | 0 | 1 |
| histSurvive 4.5% | 11 / 1 / 0 | 5 | 1 | 4 | 1 | 1 | 0 |
| histSurvive 5.0% | 12 / 0 / 0 | 8 | 2 | 2 | 0 | 0 | 0 |
| histWorst 3.5% | 12 / 0 / 0 | 7 | 3 | 2 | 0 | 0 | 0 |
| histWorst 4.0% | 12 / 0 / 0 | 7 | 2 | 2 | 1 | 0 | 0 |
| histWorst 4.5% | 11 / 1 / 0 | 5 | 2 | 2 | 2 | 1 | 0 |
| histWorst 5.0% | 11 / 1 / 0 | 9 | 1 | 1 | 0 | 1 | 0 |

Totals: `histSurvive` 26 of 48 at 0 years (PR D: 41), 22 with a glided reserve (2 years 11, 3 years 7, 5 years 2, 7 and 8 years 1 each); `histWorst` 28 of 48 at 0 (PR D: 46), 20 glided. The glide brings the reserve back in about half the households; Steps 3-6 change this again.

**Cost** (head, 96 searches): 134 s wall with `--jobs 4` (PR D: 83 s); per search median 3.3 s, max 8.4 s (PR D head: 2.4 s, 5.4 s); plans ranked median 17, max 30 (PR D: at most 21); no budget hit (budget 100); every status `ok`. The base plain-only run took 26 s. `npm test` 720.7 s (90 of 90), `npm run test:ui` 489.4 s (52 of 52).

The scan files (`base.json`, `base.txt`, `head.json`, `head.txt`, `compare.txt`) are in `.superpowers/sdd/2026-12-12-bond-reserve-step-2-glide/scan/` (not in the repo's tracked docs).

## Bond reserve Step 4 (PR A): the reserve in place on day one, and the bonds you own now (2026-12-12; US V239)

Spec: `docs/superpowers/specs/2026-12-12-bond-reserve-step-4-held-now-design.md` (revision 3, H1-H17, N1-N6); plan
`docs/superpowers/plans/2026-12-12-bond-reserve-step-4-held-now.md`. What was built (US only; Canada untouched): a retire-now Build
plan buys its reserve on day one inside the retirement accounts (a swap, no tax) and its yearly top-up never sells brokerage stock
(H11), the bridge takes the spare cash above the cash reserve (H13); three sliders say how much of each account is in bonds today
(`bondNowTradPct`, `bondNowRothPct`, `bondNowTaxablePct`, capped at the targets in today's dollars, N1); `bondBuyStart` ('retire' |
'now') and `bondBuyYears` say when a later retiree's Build plan buys (H14-H17); the history search learns the held glide coordinate
(behind the still-off `HISTORY_BOND_SEARCH`). The test-only switch `ctx.test.retireNowBuild` keeps the pre-Step 4 retire-now ramp
for the picked tests.

Measured with `node --conditions=us tests/history_draw_scan.mjs --jobs 4` (Node 24.21). **Base** = `main` at `d0d65fd9` (Step 2,
V238), run in a scratch worktree with the head's scan script and `tests/helpers/engine-node.mjs`, `--glide 0,3,5,10 --plain-only`.
**Head** = the branch at `b8ed55dc` (engine as at `57bb115f` + `4012bba8`), `--glide 0,3,5,10` with the searches (bonds searched,
budget 100, re-rank on); then `--compare base.json head.json`. The scan files are in
`.superpowers/sdd/2026-12-12-bond-reserve-step-4/scan/t6/` (and `early/` for AC6), not in the repo's tracked docs.

**The acceptance criteria**

- **AC1, nothing else moves: met.** The compare: the 32 households that retire later have identical plain figures at all 9 keys (288
  figures); the 16 retire-now households are identical at `0g0`; 16 of 48 households differ, all retire-now, at the reserve keys only.
  `golden.js` unchanged; `tests/snapshots/us.json`: the 420 moved scenarios are exactly the retire-now Build plans with a reserve or a
  bridge (no scenario whose run retires in year 1 or later, none held, none without a reserve and a bridge moves); Canada's snapshot,
  legacy hashes and suites unchanged. AC7's defaults (`bondBuyStart` 'retire', `bondBuyYears` 0) are inside this: the 32 are
  bit-identical.
- **AC2, the governing check: met exactly.** The 16 equal the spec's Step 4 column at every key (lasting / failed years / sum of the
  medians), and the 48 totals equal its column. The per-household counts reproduce too.
- **AC3, the rules: met** (Vitest): `tests/unit/us/bond-held-now.test.js` (28 cases, 142 checks), `tests/unit/canada/bond-held-now.test.js`,
  `tests/unit/us/bond-buy-start.test.js`, the Step 4 cases of `bridge.test.js` and `shared/bond-held.test.js` pass (147 tests in those
  files); the full shuffled run 2,376 passed (Task 5).
- **AC4, the floor: met.** On the 16, at 5 years no household is worse (lifelong: 15 better, glide 5: 13 better); at every key but
  `0g0` the failed years fall by more than max(1, 3%) (table below: by 29 to 391 against margins of 9.0 to 22.0).
- **AC5** and **AC6**, **AC7**: reported below.

**The 16 retire-now households** (histories lasting of 1,064 / failed years / sum of the medians; `NgG` = N bond years, glide G):

| Key | Base (Step 2) | Step 4 | Failed years down (AC4 margin) |
|---|---|---|---|
| 0 years | 1,028 / 331 / $161.8M | the same | - |
| 2 years, lifelong | 1,021 / 381 / $147.9M | 1,023 / 317 / $149.1M | 64 (11.4) |
| 2 years, glide 3 | 1,032 / 303 / $156.6M | 1,033 / 274 / $160.4M | 29 (9.1) |
| 2 years, glide 5 | 1,033 / 305 / $156.3M | 1,032 / 267 / $159.2M | 38 (9.2) |
| 2 years, glide 10 | 1,033 / 299 / $155.3M | 1,033 / 261 / $157.7M | 38 (9.0) |
| 5 years, lifelong | 989 / 733 / $133.7M | 1,016 / 342 / $127.0M | 391 (22.0) |
| 5 years, glide 3 | 1,020 / 473 / $146.5M | 1,038 / 183 / $154.8M | 290 (14.2) |
| 5 years, glide 5 | 1,022 / 472 / $145.5M | **1,043 / 158 / $151.4M** | 314 (14.2) |
| 5 years, glide 10 | 1,017 / 480 / $142.0M | 1,043 / 152 / $147.1M | 328 (14.4) |

Per household, Step 4 against the base (lasting first, then failed years): 5 years better in 15 / 13 / 13 / 12 (lifelong, glide 3, 5,
10), worse in none; 2 years lifelong better in 8, worse in 2 (5.0% renter single, 5.0% owner couple); 2 years gliding better in 4-5,
worse in 3 at each glide, each losing one lasting history (glide 5: 4.0% renter single, 4.5% renter single, 5.0% owner single).
Against no reserve within the 16: 2 and 5 years glide 5 better in 10, worse in none.

**All 48 households** (lasting of 3,064 / failed years / sum of the medians):

| Key | Base (Step 2) | Step 4 |
|---|---|---|
| 0 years | 2,985 / 699 / $535.8M | the same |
| 2 years, lifelong | 2,958 / 944 / $497.1M | 2,960 / 880 / $498.3M |
| 2 years, glide 3 | 2,991 / 668 / $520.7M | 2,992 / 639 / $524.4M |
| 2 years, glide 5 | 2,994 / 660 / $519.4M | 2,993 / 622 / $522.3M |
| 2 years, glide 10 | 2,993 / 654 / $516.6M | 2,993 / 616 / $519.0M |
| 5 years, lifelong | 2,878 / 1,787 / $427.5M | 2,905 / 1,396 / $420.8M |
| 5 years, glide 3 | 2,980 / 801 / $488.1M | 2,998 / 511 / $496.4M |
| 5 years, glide 5 | 2,980 / 796 / $484.4M | **3,001 / 482 / $490.3M** |
| 5 years, glide 10 | 2,974 / 838 / $476.8M | 3,000 / 510 / $481.9M |

Against no reserve, all 48: 2 years glide 5 better in 18, worse in 6 (Step 2: 15, 8); 5 years glide 5 better in 19, worse in 3 (Step
2: 11, 14), none of the 3 retiring now. With Step 4 a 5-year reserve gliding over 5 years beats no reserve over the 48 (16 more
histories lasting, 217 fewer failed years); with Step 2's build it lost (5 fewer, 97 more).

**The standard projection and Monte Carlo on the 16 retire-now households** (re-run on the build; the spec's table, "Saved plans
move"). The real after-tax end value summed, with no plan as the spec's scratch measured it, reproduces it exactly; with each
household's automatic plan applied (what the page shows), and Monte Carlo with that plan (500 paths, seed 1000 + household index, the
same paths for base and head):

| Key | No plan: base / Step 4 | With the plan: base / Step 4 (change; households lower) | Monte Carlo mean: base / Step 4 |
|---|---|---|---|
| 0 years | $55.01M / the same | $55.51M / the same | 0.930 / 0.930 |
| 2 years, lifelong | $50.65M / $50.26M | $51.22M / $50.82M (-0.8%; lower in all 16) | 0.927 / 0.930 |
| 2 years, glide 5 | $53.92M / $53.97M | $54.47M / $54.51M (+0.1%; lower in 1) | 0.930 / 0.931 |
| 5 years, lifelong | $44.72M / $42.85M | $45.62M / $43.83M (-3.9%; lower in 15) | 0.912 / 0.927 |
| 5 years, glide 5 | $51.66M / $52.38M | $52.27M / $52.97M (+1.3%; lower in none) | 0.928 / 0.936 |

The spec's Monte Carlo row (0.931 / 0.935 / 0.917 / 0.933 against 0.934 / 0.936 / 0.933 / 0.941) used other seeds; the direction is the
same (Step 4 higher at every key, most at 5 years lifelong). One household depletes in the standard projection at 5 years lifelong in
both (5.0% renter single, at 95 in the base, 94 with Step 4).

**The search winners** (head, the search on with bonds; 12 households per rate; `size/glide`; every winner with a reserve glides 5):

| Ranking, rate | Step 2: 0 / 2/5 / 3/5 / 5/5 / 7/5 / 8/5 | Step 4: 0 | 2/5 | 3/5 | 5/5 | 7/5 | 8/5 |
|---|---|---|---|---|---|---|---|
| histSurvive 3.5% | 7 / 4 / 0 / 1 / 0 / 0 | 6 | 3 | 0 | 1 | 2 | 0 |
| histSurvive 4.0% | 6 / 4 / 1 / 0 / 0 / 1 | 6 | 2 | 1 | 1 | 0 | 2 |
| histSurvive 4.5% | 5 / 1 / 4 / 1 / 1 / 0 | 4 | 0 | 3 | 2 | 2 | 1 |
| histSurvive 5.0% | 8 / 2 / 2 / 0 / 0 / 0 | 6 | 1 | 2 | 1 | 2 | 0 |
| histWorst 3.5% | 7 / 3 / 2 / 0 / 0 / 0 | 5 | 4 | 1 | 0 | 2 | 0 |
| histWorst 4.0% | 7 / 2 / 2 / 1 / 0 / 0 | 7 | 1 | 1 | 2 | 0 | 1 |
| histWorst 4.5% | 5 / 2 / 2 / 2 / 1 / 0 | 3 | 3 | 1 | 3 | 1 | 1 |
| histWorst 5.0% | 9 / 1 / 1 / 0 / 1 / 0 | 7 | 3 | 0 | 0 | 2 | 0 |

Totals: `histSurvive` 22 of 48 at 0 years (Step 2: 26), 26 with a glided reserve (2 years 6, 3 years 6, 5 years 5, 7 years 6, 8 years
3); `histWorst` 22 at 0 (Step 2: 28), 26 glided. Of the 16 retire-now households, 11 winners keep a reserve under each ranking (sizes 2
to 8). **The held glide** (H7): the 16 retire-now households run with `bondStart: 'held'` (`--start held`, their 5 reserve years, the
search on with `bonds: true`): every one of the 32 winners picks glide 5 (the only coordinate searched for held); their plain figures
equal the Build ones above (the reserves fit). **Cost:** the head's 96 searches 138 s wall with `--jobs 4` (Step 2: 134 s); per search
median 3.1 s, max 9.5 s; plans ranked median 17, max 32; every status `ok`, no budget hit. The held run: 32 searches, median 1.8 s,
max 3.9 s, at most 10 ranked. The base plain-only run: 49 s.

**AC5, the bonds you own now (reported).** `--own-years 1,2 --plain-only --glide 0,5`: each household's sliders set so it owns about Y
years of its reserve, traditional first (`bondNowTradPct` = round(100 x min(1, Y x `reserveYearToday` / traditional)), then Roth for any
rest; traditional held the whole amount for all 32, for example 9% at 2 years Y 1 and 20% at 5 years Y 2 for the 4.0% renter single
retiring in 5). The 32 later retirees (lasting of 2,000 / failed years / sum of the medians):

| Key | Sliders 0 | Own 1 year | Own 2 years | Better / worse (Y 1; Y 2) |
|---|---|---|---|---|
| 2 years, lifelong | 1,937 / 563 / $349.2M | 1,945 / 455 / $344.6M | 1,950 / 376 / $339.4M | 18 / 0; 18 / 0 |
| 2 years, glide 5 | 1,961 / 355 / $363.1M | 1,965 / 287 / $358.6M | 1,968 / 222 / $353.5M | 13 / 0; 11 / 2 |
| 5 years, lifelong | 1,889 / 1,054 / $293.8M | 1,896 / 974 / $290.2M | 1,902 / 876 / $287.7M | 19 / 0; 20 / 0 |
| 5 years, glide 5 | 1,958 / 324 / $338.9M | 1,962 / 306 / $337.5M | 1,969 / 264 / $336.5M | 11 / 0; 11 / 0 |

(Worse at 2 years glide 5, Y 2: 4.5% renter retiring in 3 single, 5.0% renter retiring in 5 single.) Owning part of the reserve early
helps the history view at every key (more lasting, fewer failed years) for a lower median: an early start of the reserve is a bond
tent that begins before retirement. The 16 retire-now households are unchanged by the sliders (the day-one purchase fills the same
reserve inside the same accounts).

**AC6, the 24 brokerage-heavy early retirees (H12; reported, decides the later PR).** Measured in Task 4b on `35639189` + the WIP
scan commit (the engine is unchanged since: `git diff 35639189 HEAD -- src/us/core src/shared/core` is empty). Households:
`tests/unit/helpers/early-brokerage-households.mjs` (single retiring at 50, couple at 52; now, in 1, in 3 years; traditional / Roth /
brokerage 20/10/70 and 5/0/95; 4% and 5% draws, calibrated as the 48; spending $40,000 / $70,000 all-in, basis 50%, ACA on, Texas, Social
Security from 67, no conversions, $20,000 spare cash). Keys `<by>g5b<bridge>`, variants V0 (none), V1 (as built), V1c (V1 without the
spare-cash bridge), V2 (Held: the upper bound, bonds on day one with no tax), V3 (the test switch: the pre-Step 4 ramp), V5 (V1 with
the top-up's brokerage sale on). The retire-now 8 (lasting of 432 / failed years / standard real end value summed):

| Key | V0 | V1 | V2 | V3 | V5 |
|---|---|---|---|---|---|
| 2g5b0 | 397 / 633 / $20.69M | 401 / 515 / $20.19M | 401 / 501 / $20.05M | 395 / 609 / $20.18M | 398 / 549 / $19.88M |
| 2g5b3 | | 401 / 535 / $19.91M | 413 / 291 / $16.86M | 391 / 929 / $17.75M | 397 / 559 / $19.59M |
| 2g5b5 | | 401 / 535 / $19.91M | 403 / 468 / $14.75M | 369 / 1,477 / $16.45M | 397 / 559 / $19.59M |
| 5g5b0 | | 401 / 486 / $19.68M | 411 / 328 / $18.97M | 378 / 1,164 / $18.33M | 397 / 551 / $18.77M |
| 5g5b3 | | 402 / 491 / $19.39M | 412 / 334 / $15.76M | 364 / 1,623 / $15.45M | 398 / 564 / $18.38M |
| 5g5b5 | | 402 / 491 / $19.39M | 398 / 581 / $13.73M | 355 / 1,920 / $14.25M | 398 / 564 / $18.38M |

All 24, V1 against V2 (lasting / failed years): 2g5b0 1,171 / 1,574 against 1,184 / 1,396; 5g5b0 1,166 / 1,657 against 1,194 / 1,194;
5g5b5 1,089 / 3,737 against 1,097 / 2,903. The retire-in-1 group, V1 (= V3 for them) against V2: 2g5b0 391 / 564 against 397 / 486;
5g5b0 391 / 558 against 402 / 367; 5g5b5 361 / 1,439 against 377 / 773. V1, V1c, V3 and V5 are identical on the 16 households
retiring later (96 household-keys), as designed. Full tables: `.superpowers/sdd/2026-12-12-bond-reserve-step-4-held-now/task-4b-results.md`.

What it shows, with the corrections of the Fable review of Task 4b (owner, 2026-12-12):
- **The stop condition** (V1 materially worse than V3) did not fire on AC4's failed-years margin anywhere. It fired only on the
  stricter "any lasting history lost", in the basis-80% sensitivity run, on 2 household-keys (5.0% 5/0/95 single 2g5b0: V1 43/53 and
  209 failed years against V3 45/53 and 218; the couple 2g5b3: 51/55 and 50 against 52/55 and 81), V1 with fewer failed years in both.
  The main set and California: not fired; V1 better than V3 in 6-8 households per key, worse in none.
- **The main driver is the ACA subsidy lost in the ramp's sale years**, not capital-gains tax (the Fable review's probes): a taxed
  brokerage sale (V3's ramp and top-up, V5's top-up) raises the MAGI of a pre-65 year and costs premium credits.
- **Decision rule step 1: V2 is materially better than V1** on the retire-now 8 at 4 of 6 keys (2g5b3, 2g5b5, 5g5b0, 5g5b3; not 2g5b0,
  14 fewer failed years against a margin of 15.4; not 5g5b5, where V2 is worse) and over all 24 at every key. **V2's win is having
  the reserve where V1 cannot hold it**: where the reserve fits in the retirement accounts V1 equals V2 (the 20/10/70 households at 2
  years with no bridge, and the 4.0% ones at 5 years); the gap is in the 5/0/95 households and at the bridge keys, where V1 buys no brokerage bonds. So step 2
  applies: the later PR builds V4 (a taxed day-one brokerage purchase) and compares V4, V5 and V3 with V1.
- **V2's standard end-value cost is -0.7% to -29% across the six keys** (retire-now 8, against V1: 2g5b0 -0.7%, 5g5b0 -3.6%, 2g5b3
  -15%, 5g5b3 -19%, 2g5b5 -26%, 5g5b5 -29%). That is the cost of holding the reserve (bonds earn less than stocks in the fixed-return
  projection), not of a sale, so the decision rule's "about 1-2% of end value" test cannot be passed by any purchase that delivers V2's
  gain. The later PR measures V4's cost against V2 and its benefit against V1.
- **V5** (the top-up sells brokerage over the years) keeps none of V2's gain: worse than V1 on the retire-now 8 at every key (5g5b0:
  397 / 551 against 401 / 486), never better per household, and lower end values. It fails the adoption test.
- **The retire-in-1 twins** (H12's discontinuity): the review's example compared different holdings (the retire-now V1 against the
  in-1 V1 hold different reserves). The clean figure is in-1 V1 against in-1 V2: V2 materially better at all 6 keys (78 to 666 fewer
  failed years, 6 to 20 more lasting), so the later PR should weigh widening the rule to later retirees.
- **The spare-cash bridge (H13)** is mixed where it acts: V1 worse than V1c in 2-3 retire-now households at the bridge keys (for
  example 5.0% 20/10/70 single 2g5b3: 40/53 and 243 failed years against 41/53 and 208), better in 2-3; a 3- and 5-year bridge give the
  same V1 figures (only the $20,000 of spare cash fills it).
- **The evidence rests on 3-4 households** (the 5.0% draw households and, at some keys, the 4.0% 5/0/95 single); the 4.0% couples do
  not move at all. The later PR's tests are listed in `docs/roadmap.md` ("Moving held brokerage bonds into the retirement accounts").
- A side finding (the ACA floor gap, on the roadmap): in a non-expansion state (Texas) a brokerage-heavy early retiree's income falls
  under 100% FPL in about 13% of pre-65 history years, where no premium credit applies, and no gain harvest lifts it.

**AC7, buying now (H14; reported; rerun 2026-12-13 on H16 option (b)).** `--buy-now 0,2,5 --plain-only --glide 0,5 --only "retires
in"` (the std-mc figures with the households' automatic plans; Monte Carlo 500 paths, seed 1000 + household index; 177 s): the 32
households retiring in 3 and 5 years, "now" at X = the reserve's length, 2 and 5 against "before retirement" (lasting of 2,000 / failed
years; better / worse per household against "before"). "Now" buys toward the targets in the prices of the window's end (option (b),
owner 2026-12-13; revision 3 bought toward today's dollars, figures below the table). The top-up is H16's last-working-year purchase
toward the nominal target, counted only in a year past the buy window (with X >= R the window and the top-up meet, and the last year
is the ramp's own step), in today's dollars: the standard projection summed over the households, and the mean per history path that
bought one (of 2,000 paths):

| Key | Buy | Lasting / failed | Median sum | Std real end | MC success | Better / worse | Top-up, std (sum) | Top-up, history (mean; paths) |
|---|---|---|---|---|---|---|---|---|
| 2y lifelong | before retirement | 1,937 / 563 | $349.2M | $104.2M | 92.27% | - | - | - |
| | now, X = 2 (= length) | 1,945 / 450 | $343.1M | $102.9M | 92.56% | 15 / 3 | $0 | $6,435; 792 |
| | now, X = 5 | 1,940 / 506 | $348.1M | $103.6M | 92.45% | 17 / 1 | (window meets) | - |
| 2y glide 5 | before retirement | 1,961 / 355 | $363.1M | $111.5M | 92.71% | - | - | - |
| | now, X = 2 (= length) | 1,968 / 259 | $356.2M | $110.2M | 92.88% | 13 / 0 | $0 | $6,435; 792 |
| | now, X = 5 | 1,963 / 301 | $360.3M | $110.9M | 92.78% | 12 / 1 | (window meets) | - |
| 5y lifelong | before retirement | 1,889 / 1,054 | $293.8M | $88.0M | 91.70% | - | - | - |
| | now, X = 5 (= length) | 1,887 / 1,059 | $294.2M | $88.0M | 91.63% | 0 / 3 | (window meets) | - |
| | now, X = 2 | 1,891 / 957 | $290.6M | $86.4M | 91.99% | 13 / 7 | $0 | $16,715; 792 |
| 5y glide 5 | before retirement | 1,958 / 324 | $338.9M | $106.2M | 93.13% | - | - | - |
| | now, X = 5 (= length) | 1,958 / 324 | $339.7M | $106.2M | 93.12% | 0 / 0 | (window meets) | - |
| | now, X = 2 | 1,965 / 277 | $332.2M | $104.5M | 93.29% | 8 / 3 | $0 | $16,715; 792 |

- "Now" with a gap before retirement (X < R) helps the history view at every key (2 years lifelong: 113 fewer failed years; 5 years
  glide 5 with X = 2: 47 fewer) for a lower median (-1.1% to -2.0%: -1.12% at 5 years lifelong, -1.96% at 5 years glide 5) and standard end value
  (-1.2% to -1.9%: -1.20% at 2 years glide 5, -1.85% at 5 years lifelong): the bonds earn the bond return for the
  extra years, and under option (b) the reserve is full when the window ends, so it holds more bonds in the gap than revision 3 did.
- With X >= R (the 5-year reserve here, R being 3 or 5) "now" buys over the same years toward the same
  nominal targets as "before": the standard projection is identical (5 years: $87,997,112 both; `bond-buy-start.test.js` asserts the
  run bit for bit), and history differs only by H17 (under "now" the bucket mode routes no working-year surplus into bonds): 0 / 3
  better / worse at 5 years lifelong (5 more failed years), 0 / 0 with the glide.
- **The top-up (H16) now buys nothing in any household's standard projection** (revision 3: in every one, $134,679 summed at 2 years
  and $349,807 at 5 years), as the spec expected: the reserve is full at the window's end in that year's prices and the bonds then
  outgrow inflation at the default rates (4% against 2.5%). In history it buys in 792 of 2,000 paths (revision 3: 1,384), the paths
  where the bond return trailed inflation over the gap, a mean of $6,435 a path at 2 years and $16,715 at 5 years (revision 3:
  $11,993 and $31,153), in today's dollars.
- By group, at 2 years lifelong: retiring in 3, 986 / 257 against 981 / 315; retiring in 5, 959 / 193 against 956 / 248.
- Revision 3 (today's-dollar targets, 2026-12-12), for the record: 2 years lifelong X = 2 1,943 / 454, $343.7M, $103.0M, 92.56%, 15 / 3;
  X = 5 1,940 / 511; 2 years glide 5 X = 2 1,965 / 263, X = 5 1,963 / 307; 5 years lifelong X = 5 1,889 / 1,069 ($88.3M, 3 / 9), X = 2
  1,892 / 960 ($86.6M, 12 / 7); 5 years glide 5 X = 5 1,959 / 327 (2 / 4), X = 2 1,964 / 275 ($104.8M, 9 / 2). Option (b) moves
  little in history (within 5 failed years at every key) and removes the top-up from the standard projection.

**Baselines moved (owner's OK, H5 and N4).** `tests/snapshots/us.json`: 420 of 564 US scenarios (every retire-now Build plan with a
reserve), plus 2 new scenarios (`std R bondNow`, `std R bondYears3 working bondNow`); `tests/snapshots/legacy_state.json`: 75 of 75 US
hashes (five new keys: the three sliders and the two H14 fields), Canada 0 of 19; `tests/snapshots/ui_us.json`: "std R" and "std R
everything", the default page's text (the new controls), the MCP schema (5 new properties) and every wiring entry's `domHash`.
`golden.js`, `canada.json` and `ui_canada.json` unchanged (the US method clause "(or from now, if you choose)" is inserted by the US
wiring, `insertBondBuyMethodClause()`, so the shared partial and Canada's DOM do not change).

**Triage of the moved tests** (Task 1 left 64 US Vitest cases failing in 23 files; the rule: a test about the retire-now build is
rewritten, a test whose household was picked for another property sets the switch): rewritten or extended, `shared/bond-held`,
`us/bond-glide` (G0 for a build plan retiring now is 0 and equals the held run), `us/bridge` (four retire-now cases under the switch, a
new Step 4 case for the spare-cash bridge and the brokerage slider); the switch in one runner, `shared/maintained-reserve`,
`helpers/bond-refill.js`; the switch for the whole file (`pickedWorld()`), the 18 picked files `bracket-search`, `cash-flow-balance`,
`conv-held-by`, `conv-zero-by`, `conversion-apply`, `conversion-fill-draw`, `conversion-none`, `conversion-plan`, `gains-capped`,
`order-lever`, `plan-search`, `plan-superset`, `scenario-plan`, `se-settlement`, `spending-bands`, `split-order-floor`, `stored-plan`,
`two-return-split`. Plain-Node: `cliff_plan.js`, `se_health.js`, `survivor_symmetry.js` (its self-employed precondition) and
`historical_bond_yield.js` set `__test_setRetireNowBuild(true)`; `conversion_sizing.js` passes unchanged. Root UI scripts:
`test_conversion_schedule.js` and `test_plan_optimizer.js` set the switch; `test_bond_reserve.js` is rewritten for Step 4 (the
retire-now note, the sliders, the H14 controls). New suites: `tests/unit/us/bond-held-now.test.js`, `tests/unit/canada/bond-held-now.test.js`,
`tests/unit/us/bond-buy-start.test.js`; `history-search.test.js` 85 -> 91 checks (the held glide coordinate). Full runs (Task 5):
`npm test` 91 of 91 steps (751 s), `npm run test:ui` 52 of 52 (521 s, no state writes outside `applyEdit`), `npx vitest run
--sequence.shuffle` 242 files, 2,376 passed.

## Bond reserve Step 3 (PR N1): the drawdown trigger (2026-12-13; US V240)

Spec: `docs/superpowers/specs/2026-12-13-bond-reserve-step-3-trigger-design.md` (decisions A-N, the recommendations); plan
`docs/superpowers/plans/2026-12-13-bond-reserve-step-3-trigger.md`. What was built (US only; Canada's engine, inputs and figures
untouched): a new input `bondDrawdownPct` (whole percent 0-50, default 0 = off). In the bucket mode (history, Monte Carlo, a market
scenario in the bonds-first order) a year is down when stocks, after inflation, ended last year more than X below their highest level
since the plan began (`bucketDown`; `mktLevel` / `mktPeak` advance after the passes). The three bucket sites read it: the draw order
and the refill (`opts.down`), the lifelong reserve's trim (the glide keeps its schedule, decision G) and the surplus into bonds. The
standard projection never reads it (decision F). The engine write-up is in [engine.md](architecture/engine.md) ("The down-market
trigger").

Measured with `node --conditions=us tests/history_draw_scan.mjs --jobs 4` (Node 24.21). **Base** = `main` at `ab5f2fc9` (Step 4 as
built, V239), run in a scratch worktree with the head's scan script, `--glide 0,5 --plain-only --std-mc`. **Head** = the branch at
`f5ece949` (the engine as at `6f862df7`, the field and copy at `cc37640b`, the scan's `--trigger` / `--timing` at `f5ece949`),
`--glide 0,5 --trigger 0,5,10,20 --plain-only --std-mc`; both again with `--timing mid`; then `--compare` for each pair. The scan
files are in `.superpowers/sdd/2026-12-13-bond-reserve-step-3-trigger/scan/`, not in the repo's tracked docs.

**The acceptance criteria**

- **AC1, nothing moves when off: met.** Both compares (`'end'` and `'mid'`): 0 of 48 households differ, 240 figures compared (keys
  `0g0`, `2g0`, `2g5`, `5g0`, `5g5`; each figure includes the standard end value and Monte Carlo). `npm test` 91 of 91 steps
  (`golden.js`, `tests/snapshots/us.json` and every engine suite unchanged); the only baseline moves are the two planned ones,
  `legacy_state.json` (Task 1) and `ui_us.json` (Task 4), with the owner's OK.
- **AC2, the standard projection never moves: met.** Task 2's scan: all 566 `us.json` scenarios' standard runs identical at X 10 and
  20. In this scan the standard end value of every trigger key equals its X 0 key's to the bit (the scan throws otherwise) for all 48
  at X 5, 10 and 20 under both timings; summed: `'mid'` $161.79M / $147.38M / $158.47M / $124.65M / $151.58M at every X. The stale
  history plan case is pinned in `tests/unit/us/bond-trigger.test.js`.
- **AC3, the governing check: met exactly.** At X 5, 10 and 20 (last year's close, the glide's schedule kept) every per-household
  figure (lasting, n, failed years, median, worst 10%) equals the spec's scratch JSONs: 0 mismatches of 4,800 at `'end'` and 4,800 at
  `'mid'` (X 0 included). The sums, medians and better / worse counts below are therefore the spec's rows, and the households worse at
  X 10 are the spec's (`0g0` 4.5% renter single in 5; `2g5` 4.0% renter single in 5, 5.0% renter single now and in 3; `5g5` 3.5%,
  4.0% and 4.5% renter singles in 5, `'end'`). AC4 (the floor if AC3 misses) is not needed; it holds anyway (below).
- **AC5, end value: met.** The sum of the history medians at X 10 is above Step 4's at every key under both timings (table). Per
  household, the median is higher / lower at X 10: `'end'` `0g0` 28 / 19, `2g0` 42 / 6, `2g5` 32 / 16, `5g0` 48 / 0, `5g5` 33 / 15;
  `'mid'` 34 / 13, 48 / 0, 45 / 3, 48 / 0, 47 / 1. Monte Carlo (`'mid'`, 500 paths, seed 1000 + household index, the same paths for
  base and head; every Monte Carlo figure at X 0 and 10 equals the scratch's), mean success of the 48, Step 4 -> X 10 (households higher / lower):
  `0g0` 92.06% -> 92.18% (19 / 1), `2g0` 91.17% -> 92.59% (43 / 1), `2g5` 92.04% -> 92.50% (39 / 2), `5g0` 90.43% -> 93.22% (41 / 3),
  `5g5` 92.40% -> 92.83% (35 / 1). Under `'end'` (reported): 92.72% -> 92.75%, 92.53% -> 93.20%, 92.85% -> 93.10%, 92.03% -> 93.75%,
  93.29% -> 93.49%.
- **AC6** (the bridge) and **AC8** (market scenarios): reported below. **AC7, the rules: met** (Task 3,
  `tests/unit/us/bond-trigger.test.js`, 134 counted checks, hand-computed).

**The plain figures, all 48** (the household's automatic plan on every start year, no search; lasting of 3,064 / failed years / sum of
the medians; in brackets the households better / worse than Step 4 at the same key, lasting first, then failed years):

| Timing, X | `0g0` (cash only) | `2g0` | `2g5` | `5g0` | `5g5` |
|---|---|---|---|---|---|
| `'end'`, X 0 (Step 4) | 2,985 / 699 / $535.8M | 2,960 / 880 / $498.3M | 2,993 / 622 / $522.3M | 2,905 / 1,396 / $420.8M | 3,001 / 482 / $490.3M |
| `'end'`, X 5 | 2,987 / 688 / $536.6M (8 / 2) | 2,988 / 664 / $513.4M (28 / 0) | 2,999 / 580 / $527.0M (13 / 5) | 2,978 / 670 / $454.5M (29 / 0) | 3,007 / 467 / $494.4M (11 / 5) |
| `'end'`, **X 10** | 2,988 / 678 / $536.4M (11 / 1) | **2,998 / 592 / $512.2M** (29 / 0) | **3,002 / 530 / $525.0M** (15 / 3) | **2,980 / 638 / $447.8M** (29 / 0) | **3,012 / 426 / $494.9M** (12 / 3) |
| `'end'`, X 20 | 2,991 / 663 / $532.6M (15 / 0) | 3,002 / 539 / $499.4M (29 / 0) | 3,004 / 523 / $519.7M (17 / 1) | 2,975 / 734 / $434.5M (29 / 0) | 3,012 / 423 / $487.7M (12 / 1) |
| `'mid'`, X 0 (Step 4) | 2,962 / 925 / $514.8M | 2,923 / 1,282 / $470.2M | 2,963 / 917 / $498.2M | 2,835 / 1,942 / $394.1M | 2,965 / 797 / $467.9M |
| `'mid'`, X 5 | 2,963 / 911 / $516.6M (8 / 0) | 2,962 / 869 / $496.2M (32 / 0) | 2,973 / 786 / $508.3M (23 / 0) | 2,953 / 856 / $439.0M (36 / 0) | 2,984 / 636 / $478.0M (20 / 0) |
| `'mid'`, **X 10** | 2,964 / 903 / $516.1M (12 / 0) | **2,967 / 788 / $494.6M** (32 / 0) | **2,978 / 719 / $506.5M** (25 / 0) | **2,956 / 826 / $432.2M** (36 / 0) | **2,988 / 589 / $477.9M** (20 / 0) |
| `'mid'`, X 20 | 2,964 / 891 / $512.1M (14 / 0) | 2,974 / 724 / $480.6M (32 / 0) | 2,977 / 733 / $498.4M (25 / 0) | 2,944 / 891 / $416.4M (36 / 0) | 2,987 / 596 / $469.3M (20 / 0) |

By group at X 10 (`'end'`; Step 4 in brackets): retiring now (16, of 1,064) 1,031 / 310, 1,042 / 192, 1,040 / 205, 1,043 / 134,
1,046 / 123 (1,028 / 331, 1,023 / 317, 1,032 / 267, 1,016 / 342, 1,043 / 158); retiring later (32, of 2,000) 1,957 / 368, 1,956 /
400, 1,962 / 325, 1,937 / 504, 1,966 / 303 (1,957 / 368, 1,937 / 563, 1,961 / 355, 1,889 / 1,054, 1,958 / 324). The `'mid'` groups
equal the spec's. **AC4's floor** (reported, AC3 met): at `2g0` and `5g0` failed years fall by 288 and 758 (`'end'`) and 494 and 1,116
(`'mid'`), far above max(1, 3%), with no household worse; at `2g5` and `5g5` lasting rises and failed years fall by 92 and 56 (`'end'`),
198 and 208 (`'mid'`). Against no reserve at X 10 (`'end'`): `2g5` better in 20, worse in 4; `5g5` better in 20, worse in 4 (Step 4:
18 / 6 and 19 / 3).

**The timing check (decision K).** `'end'` (the record comparable with Steps 1-4) and `'mid'` (the US default) both reproduce their
scratch rows; the trigger's gain is larger under `'mid'`, where no household is worse than Step 4 at any reserve key or X measured.

**AC6, the bridge (reported).** The 24 brokerage-heavy early retirees, V1 (as built), glide 5, `--trigger 0,10` (lasting of 1,264 /
failed years / sum of the medians; X 0 equals Step 4's AC6 V1 column; the standard end value equal at X 0 and 10 in every household,
so unchanged; Monte Carlo survivors of 12,000; per household better / worse at X 10):

| Key | X 0 | X 10 | Better / worse |
|---|---|---|---|
| `2g5b0` | 1,171 / 1,574 / $211.1M; MC 10,484 | 1,167 / 1,505 / $208.7M; MC 10,477 | 10 / 6 |
| `2g5b3` | 1,157 / 1,917 / $189.8M; MC 10,416 | 1,161 / 1,721 / $190.9M; MC 10,431 | 11 / 4 |
| `2g5b5` | 1,117 / 2,848 / $159.8M; MC 10,234 | 1,131 / 2,345 / $164.9M; MC 10,288 | 14 / 3 |
| `5g5b0` | 1,166 / 1,657 / $196.9M; MC 10,458 | 1,168 / 1,541 / $191.6M; MC 10,444 | 12 / 4 |
| `5g5b3` | 1,136 / 2,354 / $168.3M; MC 10,345 | 1,150 / 2,005 / $172.5M; MC 10,364 | 14 / 3 |
| `5g5b5` | 1,089 / 3,737 / $147.6M; MC 10,076 | 1,108 / 3,095 / $152.5M; MC 10,110 | 16 / 1 |

The larger the bridge, the more the trigger helps (failed years -4% and -7% with no bridge, -17% to -18% with 5 bridge years). Without a
bridge `2g5b0` loses 4 lasting histories, Monte Carlo is flat or slightly lower, and the sum of the medians falls at both no-bridge keys
(`2g5b0` $211.1M -> $208.7M, `5g5b0` $196.9M -> $191.6M); the households worse are mostly the 5.0% draws.
The 5.0% 5/0/95 single retiring now is worse at five of six keys (one or two lasting histories). Not a criterion: the bridge's
evidence rests on a few households (Step 4, AC6).

**AC8, market scenarios (reported).** The spec's stress grid re-run on the build (a scratch copy of the scratch script, its patches
dropped and `bondDrawdownPct` set in the inputs; 48 households, `'mid'`, each automatic plan made without a scenario; X 0, 10 and
20): all 72,000 runs equal the scratch's to the bit (end value, real end value, depletion age), so the spec's stress table and its
X 20 figures stand as written (X 10 against X 0, the 96-crash grid: `2g0` 3,576 / 317 better / worse, depleted 855 -> 710, +8.0%;
`5g0` 3,547 / 306, 1,028 -> 755, +16.6%; `2g5` +2.5%; `5g5` +3.4%; Japan-like at retirement `2g0` -23.4%, `5g0` -31.5%). The
`us.json` historical scenarios (the bucket mode; 442 runs, 10 series), X 0 against X 10, the real final investable balance: 356
move (none of `boom` and `flat`: a market that never falls below its real peak by more than 10%); better / worse 179 / 47; depleted
146 -> 134 runs (29 earlier, 46 later); summed +3.4%. By series: the real 1929, 1966, 1973 and 2000 starts gain (+23.9%, +10.2%,
+4.1%, +8.0%; 1966: 15 later depletions, none earlier); the two seeded random series gain (+24.8%, depleted 18 -> 5; +0.9%); the
two one-shot shapes lose, as the lag predicts: `crashFirst` (a 3-year fall from year 0, then a recovery) -0.8%, 12 earlier
depletions, and `sawtooth` (alternating -15% / +25%) -4.7%, 6 earlier, 23 worse: the trigger reads each -15% year's close only in the
following +25% year, so it spends bonds in the up years.

**The search winners at X 10** (the search on with bonds, as Step 4's table; every household with `bondDrawdownPct: 10`, so the
search ranks plans with the trigger set; the trigger itself is not searched, decision I; `size/glide`): `node --conditions=us
tests/history_draw_scan.mjs --jobs 4 --glide 0,5 --trigger 10 --search-trigger 10` (`--search-trigger` sets the searches' X;
`--trigger` only the plain keys). The same search at X 0 on the head reproduces Step 4's table exactly.

| Ranking, rate | Step 4 (X 0): 0 / 2/5 / 3/5 / 5/5 / 7/5 / 8/5 | X 10: 0 | 2/5 | 3/5 | 5/5 | 7/5 | 8/5 | lifelong |
|---|---|---|---|---|---|---|---|---|
| histSurvive 3.5% | 6 / 3 / 0 / 1 / 2 / 0 | 6 | 1 | 0 | 3 | 0 | 0 | 2/0 x2 |
| histSurvive 4.0% | 6 / 2 / 1 / 1 / 0 / 2 | 6 | 3 | 0 | 0 | 2 | 1 | - |
| histSurvive 4.5% | 4 / 0 / 3 / 2 / 2 / 1 | 2 | 2 | 3 | 3 | 1 | 1 | - |
| histSurvive 5.0% | 6 / 1 / 2 / 1 / 2 / 0 | 4 | 2 | 3 | 1 | 0 | 1 | 7/0 x1 |
| histWorst 3.5% | 5 / 4 / 1 / 0 / 2 / 0 | 5 | 2 | 1 | 2 | 0 | 0 | 2/0 x2 |
| histWorst 4.0% | 7 / 1 / 1 / 2 / 0 / 1 | 6 | 3 | 1 | 0 | 2 | 0 | - |
| histWorst 4.5% | 3 / 3 / 1 / 3 / 1 / 1 | 3 | 2 | 3 | 1 | 2 | 0 | 2/0 x1 |
| histWorst 5.0% | 7 / 3 / 0 / 0 / 2 / 0 | 5 | 1 | 2 | 0 | 2 | 1 | 2/0 x1 |

Totals: `histSurvive` 18 of 48 at 0 years (Step 4: 22), 27 glided, 3 lifelong; `histWorst` 19 at 0 (Step 4: 22), 25 glided, 4
lifelong (the first lifelong winners since the glide coordinate was added in Step 2: with the trigger a lifelong reserve can rank first, as decision N allows). 44 of 96
winners differ from X 0, mostly in size and the traditional share; 11 of 16 retire-now households keep a reserve under each ranking, as
at X 0. The winners summed (lasting / failed years): `histSurvive` 3,024 / 363 against 3,017 / 415 at X 0, `histWorst` 3,010 / 422
against 2,999 / 534.

**Cost.** The search at X 10: 96 searches, 126 s wall with `--jobs 4` (X 0 on the head: 123 s; Step 4: 138 s, in "Bond reserve Step 4 (PR A)" above); per search median 3.2
s, max 9.7 s; plans ranked median 18, max 30; every status `ok`, no budget hit. The trigger adds a few arithmetic operations per bucket
year when X > 0 and nothing in the standard mode. The plain runs (each with `--std-mc`, partly alongside `npm test`, so not a benchmark):
base 156 s (`'end'`) and 326 s (`'mid'`), head with four X 526 s and 435 s. `npm test` 91 of 91 steps (1,205 s), `npm run test:ui` 53
of 53 (507 s).

## Bond reserve Step 5 (PR B): net sizing and the cap (2026-12-13; US V241)

Spec: `docs/superpowers/specs/2026-12-13-bond-reserve-step-5-net-sizing-design.md` (owner decisions 1-15, every recommendation
taken); plan `docs/superpowers/plans/2026-12-13-bond-reserve-step-5-net-sizing.md`. What was built (US only; Canada's engine, inputs
and figures untouched): two inputs, both off by default. `bondSizing` (`'gross'` | `'net'`): under `'net'` each of the reserve's N
years is that year's spending less the Social Security and pensions the engine pays in it (`guaranteedIncomeAt`, through
`paidBenefitYearly` / `survivorBenefitYearly` and the shared `pensionTotal`), never below 0, summed over a forward window
(`fillReserveWindow` / `netReserveTarget` in `src/us/core/withdrawals/reserve-size.js`), with the survivor spending cut applied to
window years at or after a modeled death (decision 11); the build's tranches take the same net years; with no benefit and no cut in
the window the gross expression is used verbatim, so a household without benefits is a fixed point. `bondCapPct` (0-50, steps of 5):
the maintained target (after the glide; the build and the bridge never) is capped at that share of the investable portfolio at the
year's start (every account's stocks, bonds and cash, the bridge's bonds, open inherited accounts; not the home); the trim is a
relabel to stocks inside the same account, no tax. `reserveCappedAt` / `reserveCappedToday` give the readout its sentence. Both are in
the end-value and history fingerprints only away from their defaults with a reserve, and left out of `monteCarloSeed`. Not searched
(decision 9), not in the wizard or the guidance moves. The engine write-up is in [engine.md](architecture/engine.md) ("Net sizing and
the cap").

Measured with `node --conditions=us tests/history_draw_scan.mjs --jobs 3` (Node 24.21). **Base** = `main` at `1a7c4267` (Step 3 as
built, V240), run in a scratch worktree with the head's scan script and `tests/unit/helpers/income-households.mjs` copied in,
`--glide 0,5 --trigger 0,10 --plain-only --std-mc`, draw and income sets, `'end'` (the households' own timing) and `--timing mid`.
**Head** = the branch at `db431a28`, the same plus `--sizing gross,net --cap 0,20,25`; the cap levels again at `--cap 15,25,30`
(`'end'`, no `--std-mc`); then `--compare` for each base / head pair. The scan files are in
`.superpowers/sdd/2026-12-13-bond-reserve-step-5-net-sizing/scan/`, not in the repo's tracked docs. Monte Carlo: 500 paths, seed
1000 + household index, the same paths for every key.

**The acceptance criteria**

- **AC1, nothing moves when off: met.** The four `--compare` runs (draw and income, `'end'` and `'mid'`): 0 of 48 households differ,
  480 figures each (keys `0g0`, `2g0`, `2g5`, `5g0`, `5g5`, each at X 0 and 10; a figure includes the standard end value and Monte
  Carlo); a bit-exact field-by-field comparison of the same keys: 4,320 values per pair, 0 differ. `npm test` 91 of 91 steps (755 s, `--jobs 3`; `golden.js`,
  `tests/snapshots/us.json`, Canada's snapshot and every engine suite unchanged); the only baseline moves are the two planned ones,
  `legacy_state.json` (Task 1) and `ui_us.json` (Tasks 1 and 4), with the owner's OK.
- **AC2, the singles are a fixed point: met.** In the draw set's 24 singles (no Social Security) every `-net` key equals its gross
  twin in every field, cap or not: 576 of 576 keys at `'end'` and 576 of 576 at `'mid'`. Vitest pins it on one household
  (`tests/unit/us/bond-net-sizing.test.js`). The early set (AC7) is a second fixed point.
- **AC3, the governing check: met exactly.** Every per-household figure equals the spec's scratch JSONs (keys mapped: the scratch's
  `-win` is the build's `-net`, its `t0` no suffix, its `-c0` no suffix): draw `'end'` 16,800 values (50 keys: gross, net, caps 0 / 20
  / 25, X 0 and 10, the standard end value and depletion age included), income `'end'` 16,800, draw `'mid'` with Monte Carlo 18,144
  (42 keys), income `'mid'` 18,144, and the cap-level files (caps 15, 25, 30, gross and net) 9,600 per set: 0 differences. The couples
  included: the scratch's summed window of zero benefits gave the same doubles as the build's `S × N` in every household, so the
  last-bit allowance of the spec was not needed. The spec's tables are therefore the build's figures as written. (The scratch's
  "this year's net × N" and the capped day-one purchase were not built and have no build figures.)
- **AC4, the floor if AC3 misses** (not needed; it holds): net with cap 25 against Step 3, X 10, `'mid'`. Income set: `5g0` failed years
  1,696 -> 1,191 (-29.8%), lasting 2,949 -> 3,027; `5g5` 1,040 -> 865 (-16.8%), lasting 3,040 -> 3,052; reported: `2g0` 1,246 -> 1,179,
  lasting 3,015 -> 3,026; `2g5` 1,124 -> 1,168 (+3.9%), lasting 3,032 -> 3,023 (the size effect: 9 households better, 23 worse). Draw
  set: `2g0` 788 -> 751, `2g5` 719 -> 719, `5g0` 826 -> 748, `5g5` 589 -> 532 (none higher).
- **AC5, end value: met** (net with cap 25, income set, every key, both timings). The sum of the history medians and the standard real
  end value against Step 3: `'mid'` X 0 `2g0` $308.8M -> $321.6M (std $76.1M -> $80.5M), `2g5` $335.4M -> $340.0M ($87.8M -> $88.7M),
  `5g0` $227.1M -> $270.4M ($53.0M -> $65.2M), `5g5` $299.4M -> $313.1M ($80.0M -> $83.1M); X 10 $325.5M -> $333.6M, $341.0M -> $344.6M,
  $253.5M -> $287.2M, $304.2M -> $318.5M (the standard run does not read the trigger); `'end'` X 0 $328.9M -> $341.8M ($83.4M ->
  $87.9M), $353.8M -> $357.7M ($95.1M -> $96.0M), $248.8M -> $290.9M ($59.1M -> $71.8M), $317.9M -> $331.9M ($87.5M -> $90.6M); X 10
  $340.3M -> $348.3M, $356.0M -> $359.5M, $267.6M -> $301.8M, $320.0M -> $334.9M. Monte Carlo (`'mid'`) mean success, not lower at
  `5g0` and `5g5`: X 0 83.39% -> 87.64%, 88.14% -> 88.30%; X 10 88.19% -> 89.55%, 88.93% -> 89.01%. Reported: `2g0` 86.21% -> 86.85%,
  X 10 88.82% -> 88.74%; `2g5` 87.87% -> 87.88%, X 10 88.66% -> 88.52%.
- **AC6, the rules: met** (Tasks 2-3, `tests/unit/us/bond-net-sizing.test.js`, hand-computed). **AC7, the early set:** below.

**The governing combination and its parts, `'mid'` with Monte Carlo** (lasting / failed years / Monte Carlo mean success; the spec's
`'mid'` table, reproduced; in brackets households better / worse than Step 3 at the same key, lasting first, then failed years):

| Set, key | Step 3 (gross) | Net | Gross, cap 25 | Net, cap 25 |
|---|---|---|---|---|
| draw `2g0t10` | 2,967 / 788 / 92.59% | 2,967 / 774 / 92.60% (5/0) | 2,970 / 752 / 92.66% (15/1) | 2,971 / 751 / 92.65% (15/1) |
| draw `2g5t10` | 2,978 / 719 / 92.50% | 2,978 / 719 / 92.50% (0/0) | 2,978 / 719 / 92.50% (0/0) | 2,978 / 719 / 92.50% (0/0) |
| draw `5g0t10` | 2,956 / 826 / 93.22% | 2,957 / 814 / 93.11% (3/0) | 2,974 / 747 / 93.59% (15/8) | 2,974 / 748 / 93.46% (15/8) |
| draw `5g5t10` | 2,988 / 589 / 92.83% | 2,988 / 587 / 92.80% (1/0) | 2,995 / 532 / 92.89% (13/1) | 2,995 / 532 / 92.86% (13/1) |
| income `2g0t10` | 3,015 / 1,246 / 88.82% | 3,020 / 1,228 / 88.63% (23/14) | 3,031 / 1,164 / 88.95% (28/0) | 3,026 / 1,179 / 88.74% (29/10) |
| income `2g5t10` | 3,032 / 1,124 / 88.66% | 3,023 / 1,168 / 88.52% (9/23) | 3,032 / 1,119 / 88.66% (5/0) | 3,023 / 1,168 / 88.52% (9/23) |
| income `5g0t10` | 2,949 / 1,696 / 88.19% | 2,991 / 1,323 / 88.93% (30/8) | 2,997 / 1,480 / 89.65% (25/10) | 3,027 / 1,191 / 89.55% (32/5) |
| income `5g5t10` | 3,040 / 1,040 / 88.93% | 3,043 / 972 / 88.91% (20/11) | 3,056 / 884 / 89.15% (23/6) | 3,052 / 865 / 89.01% (23/9) |

The X 0 keys, the `'end'` tables, the cap levels and the reading are the spec's ("The measurement"), unchanged. In short: the cap is
the clear gain (at 25% it never raises failed years in total at any key, set or timing); net sizing alone lowers failed years at every
lifelong key and the 5-year glide but holds about 52-60% of the gross dollars at the same N, so it costs at 2 years with a glide
(income `2g5t10` 23 households worse) and Monte Carlo is slightly lower at five of the eight keys (three of them the gated 5-year keys); with the cap the two overlap, and Monte Carlo
prefers gross with the cap at most keys. Step 6 chooses the size and the unit together.

**AC7, the bridge and the early set (reported).** The 24 brokerage-heavy early retirees, V1, glide 5, bridge 0 / 3 / 5, X 0 and 10,
`--sizing gross,net --cap 0,10,25` (lasting of 1,264 / failed years / sum of the medians; Monte Carlo survivors of 12,000). **Net equals
gross to the bit** in all 864 net keys (every field): the early households retire at 50 (single) or 52 (couple) with Social Security
from 67 and no pension, and with the 5-year glide the reserve is gone by 55 / 57, so no window that sizes a non-zero reserve reaches a
benefit and the window takes the gross expression; the bridge's target is never netted or capped (Vitest pins it, case 7). The gross, uncapped columns equal Step 3's AC6
table. **The cap at 25 rarely binds**: with 2 reserve years it changes 1 household at bridge 0 (1 better) and none at bridge 3 and 5;
with 5 years it changes 18-19 households per key:

| Key | Uncapped | Cap 25 (better / worse) | Cap 10 (better / worse) |
|---|---|---|---|
| `5g5b0` | 1,166 / 1,657 / $196.9M; MC 10,458 | 1,170 / 1,651 / $198.8M; 10,466 (5/3) | 1,166 / 1,780 / $202.4M; 10,471 (7/9) |
| `5g5b3` | 1,136 / 2,354 / $168.3M; MC 10,345 | 1,139 / 2,232 / $170.8M; 10,363 (8/3) | 1,151 / 2,161 / $181.7M; 10,397 (12/6) |
| `5g5b5` | 1,089 / 3,737 / $147.6M; MC 10,076 | 1,095 / 3,557 / $148.4M; 10,108 (12/1) | 1,110 / 3,246 / $156.7M; 10,150 (15/3) |
| `5g5b0t10` | 1,168 / 1,541 / $191.6M; MC 10,444 | 1,174 / 1,452 / $194.4M; 10,466 (8/2) | 1,179 / 1,476 / $199.7M; 10,490 (11/3) |
| `5g5b3t10` | 1,150 / 2,005 / $172.5M; MC 10,364 | 1,157 / 1,937 / $175.5M; 10,388 (7/3) | 1,155 / 1,897 / $187.4M; 10,423 (6/8) |
| `5g5b5t10` | 1,108 / 3,095 / $152.5M; MC 10,110 | 1,114 / 2,935 / $154.4M; 10,150 (9/4) | 1,119 / 2,691 / $161.8M; 10,224 (7/8) |
| `2g5b0` / `2g5b0t10` | 1,171 / 1,574; 1,167 / 1,505 | 1,171 / 1,573; 1,167 / 1,504 (1/0 each) | 1,174 / 1,506; 1,173 / 1,411 (9/2; 11/1) |

Cap 10 binds in almost every household (20-24 per key) and lowers failed years at every key but `5g5b0` (1,657 -> 1,780); it is a
much smaller reserve, not a recommendation. Cap 25 never raises failed years on this set.

**The search at the chosen settings** (reported; the bond settings searched as built, neither new setting searched, decision 9):
`--glide 0,5 --trigger 10 --sizing net --cap 25 --search-trigger 10 --search-sizing net --search-cap 25` against the same search at
gross, uncapped (`--search-trigger 10`; on the draw set it reproduces Step 3's X 10 table exactly). Winners by size (0 years / glided /
lifelong) and the winners summed (lasting / failed years, each at its own settings):

| Set, ranking | Gross, X 10 | Net, cap 25, X 10 | Winners that differ |
|---|---|---|---|
| draw `histSurvive` | 18 / 27 / 3; 3,024 / 363 | 13 / 31 / 4; 3,027 / 351 | 41 of 96 (both rankings) |
| draw `histWorst` | 19 / 25 / 4; 3,010 / 422 | 14 / 29 / 5; 3,016 / 386 | |
| income `histSurvive` | 9 / 38 / 1; 3,111 / 564 | 7 / 36 / 5; 3,119 / 509 | 60 of 96 (both rankings) |
| income `histWorst` | 12 / 35 / 1; 3,088 / 653 | 10 / 34 / 4; 3,094 / 628 | |

Under net sizing with the cap the search picks more years (mean winning size, draw `histSurvive` 2.60 -> 3.46 years, income 3.35 ->
4.19; among the non-zero winners 4.17 -> 4.74 and 4.13 -> 4.90), as net years are smaller in dollars; more households keep a reserve
(draw: 0-year winners 18 -> 13 and 19 -> 14), and a few more lifelong winners appear (the cap bounds a lifelong reserve in a fall).
The winners summed improve slightly under both rankings in both sets. Every status `ok`; per search median 2.5-3.9 s, max 8.9 s;
plans ranked median 18-19, max 31 (gross: max 34); 96 searches 152-169 s wall per set at `--jobs 3`.

**Cost.** `guaranteedIncomeAt` returns a number and the window lives in two per-run `Float64Array(16)`s made only under `'net'`, so no
per-year allocation. Off (`'gross'`, cap 0) the run does a few more cheap operations and allocates nothing more: per year a
short-circuited `sizeNet && ...` at the year top and one more field (`reserveCappedAt`, null) in the MAGI iteration's scalar snapshot;
per pass the `windowG` ternaries of the two targets (`reserveCutD`, `bondBase` / `stdBase`, the same gross expressions) and one
`capF > 0` test; `pensionIncome` reads each partner through the shared `pensionOf` (once per year); and per run the ladder's
`reserveExpense` argument (`projectedExpense` itself) and the result's two new fields. The plain runs, income set, 18 keys at X 0
and 10, `--plain-only`, one after another on an otherwise idle scan queue: `--sizing gross` 49 s and 47 s, `--sizing net` 49 s and
49 s (within noise). The `--std-mc` scans: base 163-187 s per set and timing (10 keys), head 614-719 s (50 keys).

**The off-path bench (Task 6 and its fix round).** `node tests/bench_runs_interleaved.js` on the default household (base `1a7c4267`,
head this branch, the off path) first read as about 2-4% slower on `simulate()` (two runs, 11 and 21 rounds: -1.4% to +6.6% per
state, 11 of 12 not faster). A closer look found no regression beyond noise:
- The bench is biased by page order: the base tree against itself (`--base` = the same tree, 31 rounds) reads -3.7%, -1.6%, -2.2% and
  -0.7% on `simulate()` (mean of the six states per run), so one run's mean moves by about 3 points with nothing changed (single states by up to 5). Head against
  base, 31 rounds, three runs: +1.7%, -0.8%, +3.3% (and +1.5% in a fourth); the trees swapped (head as `--base`): base -3.7%, -0.9%,
  -2.8% against head. Averaging the two directions (+1.5% and -2.5%) cancels the order bias and puts head at about +2%, within the run-to-run spread.
- The bisect at 31 rounds (each tree against base, one run): Task 1 (`3d620b62`) -1.6%, Task 2 (`81b9b043`) +6.3%, its fix (`a1df5de6`)
  +1.2%, Task 4's fix (`4b3ec1e8`, the head's engine) -2.8%: no step that holds across runs (the Task 2 fix changed nothing on the off
  path, and the same engine reads +1.5% and -2.8%).
- The engine alone in plain Node, without the browser (a throwaway script: `runProjection` through `tests/helpers/engine-node.mjs`,
  the default household, 400 standard runs at retirement ages 55-62 per timing, 15 timings after warm-up; one process per tree and
  round, the order alternating, 12 rounds, nothing else running): base 360.9 ms, head 361.6 ms (median of the rounds' medians,
  +0.2%; per-round head / base -4.1% to +5.9%, median +0.6%). 120 historical bucket-mode runs (`historicalYearSource`, the
  `__test_HIST` rows) the same way: base 124.1 ms, head 125.1 ms (+0.8%; per round -7.2% to +7.6%, median +0.8%).
So no `src/` change: the engine's off path costs nothing measurable, and the browser bench's residual (about +2%) is within its own run-to-run spread. `npm run test:ui` 54 of 54 (487 s).

**Gotchas.**
- The scan's keys name only what differs from the default: `2g0t10-net-c25`, while the scratch wrote `2g0t10-win-c25` and `2g0t0-gross-c0`;
  a comparison maps them in a throwaway script, never in the committed scan.
- Net sizing at the same N is a smaller reserve (about 52-60% of the gross dollars on the income set), so comparing net and gross at
  the same N mixes the unit and the size; the size table in the spec compares them at a similar dollar size.
- A no-benefit household that sets `'net'` gets the same figures but a different fingerprint, so a saved cliff plan reads as stale
  (decision 14, accepted).

**The Fable review's fixes (2026-12-14).** A read-only second-opinion review found no engine issue. The fixes took no `src/` engine
change:
- I1, the tests: `tests/unit/us/bond-net-sizing.test.js` gained hand-computed runs for the rules only the scan's match with the
  scratch had guarded: the bucket mode's net target, the window at 3% inflation (G priced at the year's own level, not year t + k's
  or 1), the build's survivor tranches (`y >= deathYear`, A dying inside the ladder: 312,000), `reserveCappedToday` at a non-zero
  exponent, Partner B dying inside the window (A's pension kept), a `pia` couple with a spousal excess, and the cap's
  inherited-account term (162 to 198 checks). All passed on the first run except one assertion of the test's own: at 3% inflation a
  rising target is topped up by the surplus in brokerage bonds (`routeSurplus`), not in traditional, so that case reads the whole
  reserve.
- M1: the zero-ladder readout said "no reserve is bought", which can be false later (the maintained target is recomputed each year;
  long-term care, a death or a benefit cut can buy bonds later). It now reads "... cover your spending in the reserve's years from
  retirement: no reserve is bought at retirement (a later rise in spending or fall in benefits can still bring one)."
- M2: the cap's tip said "Once the reserve is built", but the cap starts in the first maintained year, `floor(rotationEndYear) + 1`,
  which is the retirement year for every plan retiring in year 1 or later (`rotationEndYear = retirementYear - 1`, also Held and
  Start buying Now, whose reserves are complete earlier) and year 0 for a plan retiring this year. The tip now says "From retirement
  on (from the start, for a plan that retires this year) ...; before retirement it is not capped".
- Decision 15: the claiming card says what the search holds fixed under net sizing (one last line under the grid; gross or no
  reserve: unchanged). The search runs every choice with the net sizing, so each choice's reserve follows its own benefits.
- Left for Step 6: M3 (`ssStreamKey` does not reach the window's years past the plan end; noted in `us-social-security.md`), M4
  (`survivorSpendingPct` above 100 handled differently by the ladder and the window), M5 (a fractional retirement year mixes two
  exponents in the capped readout), M6 (rename `survivorCut` to `survivorShare`), M7, M8 (the sizing tip omits the survivor cut).

## Bond reserve Step 6 (PR 1): the US defaults (2026-12-14 to 2026-12-15; US V242)

Spec: `docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md`; plan
`docs/superpowers/plans/2026-12-14-bond-reserve-step-6-pr1-defaults.md`. A new US plan and Reset start with a bond reserve of 4 years of
expenses, a 5-year glide to stocks, trigger 10, cap 20 and gross sizing (`bondYears` 4, `bondGlideYears` 5, `bondDrawdownPct` 10,
`bondCapPct` 20, `bondSizing` `'gross'`); a saved plan keeps what it has. Canada is untouched (D4; V111).

**The decisions.** D1: the default comes from the overlap of the two rankings' ranges (`histSurvive`, `histWorst`). D2: a saved plan
never moves: a save that lacks a key reads its pre-Step-6 value (`bondYears` 2, glide 0, trigger 0, cap 0; `bondYears` only when the key is
absent, the other three also when junk), through `migrateSaveBondDefaults` on the load paths only (`normalizeState(raw, { save: true })`;
`tests/normalize_state_sites.js` guards every call), and a note above Retirement bonds offers the new defaults once (Use, one undoable
edit, or Keep mine). D3: measure first, then two PRs (this one the defaults, PR 2 the search and card). D4: Canada's reserve is a later
series. D5: a default is a reserve near the best in US history that never clearly loses to no reserve elsewhere (US history sets the
range; Monte Carlo, the early set and the countries are guards). D6: the rule picked nothing, and the owner chose `4g5t10-c20`.

**The measurement (31 sources, 53.5 min; the checks 32 sources, 31 min).** The rule (`tests/step6_defaults_rule.mjs`) picks nothing at 10%
(nor 5% or 15%): the range on US history is `5g5t10-c25` alone (survive also admits `5g3`) and every key fails a guard, every failure of a
glided key in the countries. Monte Carlo (every chunk length, both sets) never fails a key; the cost guards fail only the lifelong 3-5-year
keys; the lifelong keys (glide 0) also fail the early set. Failed histories / failed years (of 3,064 US histories per set; the early set
of 1,264):

| Key (t10, c25, gross) | Countries behind (survive) | Draw `'mid'` | Income `'mid'` | Draw `'end'` | Income `'end'` | Early, bridge 0 |
|---|---|---|---|---|---|---|
| `0g0` (no reserve) | | 102 / 925 | 181 / 1,530 | 79 / 699 | 141 / 1,179 | 127 / 2,538 |
| `2g0` today (t0, c0) | | 141 / 1,282 | 283 / 2,326 | 104 / 880 | 203 / 1,595 | 207 / 4,412 |
| `1g3` | 0 | 95 / 806 | 162 / 1,276 | 68 / 595 | 123 / 945 | 124 / 2,313 |
| `2g3` | 0 | 90 / 748 | 159 / 1,180 | 66 / 553 | 113 / 846 | 116 / 2,197 |
| `3g3` | 0 | 82 / 687 | 151 / 1,056 | 61 / 516 | 100 / 746 | 119 / 2,099 |
| `4g3` | 2 (Netherlands 1947, UK) | 81 / 639 | 144 / 1,005 | 54 / 456 | 94 / 691 | 113 / 2,059 |
| `5g3` | 3 (+ Japan 1948) | 72 / 578 | 139 / 947 | 49 / 412 | 89 / 648 | 119 / 2,155 |
| `1g5` | 0 | 94 / 796 | 162 / 1,253 | 65 / 579 | 117 / 904 | 123 / 2,342 |
| `2g5` | 0 | 86 / 719 | 152 / 1,119 | 62 / 530 | 106 / 797 | 120 / 2,243 |
| `3g5` | 0 | 80 / 652 | 142 / 977 | 59 / 478 | 95 / 693 | 119 / 2,168 |
| `4g5` | 2 (Netherlands 1947, UK) | 76 / 591 | 133 / 910 | 51 / 429 | 86 / 644 | 115 / 2,098 |
| `5g5` | 3 (Japan 1948, Netherlands 1947, UK) | 69 / 532 | 128 / 884 | 47 / 380 | 88 / 606 | 126 / 2,209 |

Lifelong `1g0`-`5g0`: 0, 0, 3, 3, 3 countries behind; all behind no reserve on the early set. What fails the glided keys is the
worst-10% share in the countries (`2g5` 4 stretches, `3g5` 7, `4g5` 7, `5g5` 8 behind no reserve by more than 3 points; `1g3` and `1g5`
1, Norway), and that share is thin there: it leaves out every household whose best key fails in more than 10% of its histories (25-48 of 48 in
Belgium, France, both Italys, Norway, Portugal, Spain and Sweden), so in half the stretches it averages a handful of households. So the owner took the size and glide of `4g5` (2 of 18 stretches behind, the limit; within the margin of the US best on
three of the four US sources: draw `'mid'` 76 against 69, margin 6.9, out by 0.1). The alternatives offered were `3g5` (no stretch behind,
80 failed draw histories against 76) and a 1-year reserve (the only one the worst-share guard passes, 94 against no reserve's 102).

**The checks at the pick (`4g5t10-c25`).** Failed histories / failed years; "worst" is the worst-10% share against the pick, in points.

| Check | US draw `'mid'` | US draw `'end'` | US income `'mid'` | US income `'end'` | Early, bridge 0 | Reading |
|---|---|---|---|---|---|---|
| the pick `4g5t10-c25` | 76 / 591 | 51 / 429 | 133 / 910 | 86 / 644 | 115 / 2,098 | |
| trigger 0 (`4g5-c25`) | 96 / 808 | 63 / 503 | 177 / 1,363 | 107 / 846 | 130 / 2,432 | clearly worse everywhere; behind no reserve in 5 stretches |
| trigger 20 | 74 / 586 | 51 / 428 | 133 / 932 | 85 / 643 | 112 / 2,045 | even on US history; early bridge 5 200 against 180, income worst -6 points |
| cap 0 (`4g5t10`) | 81 / 619 | 53 / 452 | 145 / 1,042 | 100 / 750 | 122 / 2,220 | worse on the income set |
| **cap 20** | **73 / 580** | **49 / 416** | **132 / 918** | **85 / 656** | **114 / 2,059** | within the margin on every US source, slightly better almost everywhere |
| cap 30 | 78 / 607 | 53 / 443 | 135 / 929 | 89 / 659 | 119 / 2,153 | a little worse than 25 |
| net at 4 | 76 / 591 | 51 / 429 | 142 / 968 | 92 / 670 | 115 / 2,098 | as gross on the draw set, worse on the income set |
| net at 5 | 69 / 532 | 47 / 380 | 132 / 865 | 81 / 581 | 126 / 2,209 | better on US draw history; early bridge 5 198 against 180, behind no reserve in 3 stretches, standard end value -1.4% |

Cap 20 against cap 25 elsewhere: Monte Carlo a little lower failure at every chunk length (draw `'mid'` 5-year chunks 7.21% against
7.22%), income-set worst share +4.1 points, early bridge 0 worst share +7.7; the countries: Finland 7 against 8 failed histories,
Switzerland worst share +3.5, Norway -3.1, the same 2 stretches behind no reserve; medians equal or up to 1% higher. Every gap is inside
the margin on US history, but in one direction, so the owner chose cap 20 (D6). The pick's own figures reproduced the full run's exactly.

**AC3, reproduced on the built tree (2026-12-15).** `run-all.mjs <worktree> --keys 0g0,2g0,4g5t10-c20` over the 31 sources (20.0 min,
8 jobs; the scan pins all five settings, so the new defaults cannot move it) gave 99 key summaries; every `--summary-defaults` field
(failed histories and years, the worst-10% shares, the sum of the medians, and with Monte Carlo the standard end value, the failure rate and
the 10th percentiles) is identical to the earlier runs (`0g0` and `4g5t10-c20` against the checks run, `2g0` against the full run). The
tools themselves (the `--keys`, `--mc-block`, `--hist` and `--summary-defaults` options of `tests/history_draw_scan.mjs`, `step6_defaults_rule.mjs`,
`scripts/measurement/jst_stretches.py` and its checksums for the 18 country files, built from the Jordà-Schularick-Taylor R6 file) are in
[test-inventory.md](architecture/test-inventory.md); the run's driver and outputs are outside the repository.

**What moved and what did not.** Moved (the tests about the default household): `ui_us.json` (209 keys in `snapshot_ui`: `mcp`'s
schema hash, the three surfaces' text, and the `wiring` keys (all 205: 209 minus those four), which moved because every wiring probe starts from the default page, so its before-state (`bondYears` 2 -> 4, glide 0 -> 5, trigger 0 -> 10, cap 0 -> 20) and DOM differ; the projection and rows hashes
of the surfaces did not move; the baseline is updated only with the owner's OK), `tests/unit/shared/bond-default.test.js` (US 4),
`test_bond_reserve.js` (its method-clause check now drops hidden clause spans), and `us.json` gains one scenario, `std default bond
reserve (Step 6)`. Did not move: `legacy_state.json` (every case loads as a saved plan, so the migration pins the old values: US 75,
Canada 19 hashes), `golden.js`, every other `us.json` scenario (pinned at the old shape through `tests/helpers/pre-step6-bond.js`), and
`ui_canada.json`. The unpinned US and shared Vitest tests (most of the suite) now run at the new reserve shape and pass with no figure edited; the ones that exist for something else pin `PRE_STEP6_BOND`.
`tests/helpers/plan-households.js` pins only the glide, trigger and cap (its Step 0b consumers set their own `bondYears`).

**The note's behavior.** It shows when a loaded plan lacked a key whose default changed and the offered keys differ from `defaults`
(none at 0 years); the typical real old save is `{ bondYears: 2 }` plus whichever of the glide, trigger and cap its version lacked (before
V238, V240, V241), and Use writes each of the four still at its old value, so a value the user changed is kept. It is persisted, so a reload
before choosing keeps it (start-up autosaves at once, which completes the save); hidden during a market scenario or a move preview; not
shown for an imported file, nor when that file is opened (an import adds a scenario, not the plan); Use marks the applied plan stale
only when it would change the plan's fingerprint (the sentence about it appears only then: a trigger-only offer leaves an end-value
plan fresh); Undo after Use restores the values but not the note.

**The measuring tools after the change.** `tests/helpers/engine-node.mjs`'s `inputsOf` pins `PRE_STEP6_BOND`, so `yardstick.mjs` and
`fill_probe.mjs` stay on the old reserve; `bench_optimize.js` and `bench_planning.js` inject partial autosaves (`{ state: patch }`), which
the migration reads as lacking the keys, so they stay old too. The scripts that measure the new defaults are `bench_runs.js`,
`bench_runs_interleaved.js`, `bench_heavy.js` and `bench_input.js` (they load the default page), and the scan at `4g5t10-c20`.

**The bench (2026-12-15; main's defaults against the new defaults, so it measures mostly the default change; the base also lacks the rest of PR 1's code).** The base is
the plan's starting tree `40857b27` (the local `main` is 104 commits behind this branch's base `995b6cc6`, so a worktree of that ref was
used), the head the branch tip. `bench_runs_interleaved.js --warm-analysis`, 11 interleaved rounds, medians, 400 `simulate()` / 120
historical runs on the default household per state: tx 277 -> 269 ms (-2.9%) / 96 -> 89 (-7.3%); ca 340 -> 313 (-7.9%) / 111 -> 102
(-8.1%); ny 309 -> 314 (+1.6%) / 106 -> 105 (-0.9%); pa 256 -> 262 (+2.3%) / 88 -> 89 (+1.1%); ct 318 -> 323 (+1.6%) / 111 -> 107 (-3.6%);
wa 228 -> 228 (0.0%) / 77 -> 77 (0.0%). All within run-to-run noise; the +4% standard and +7% historical expected from the
reserve's extra work did not show on this household. `bench_heavy.js` (a slider move, then 100 Monte Carlo paths; three runs per tree,
medians, base -> new): slider 2-3 ms on both (all cards closed and open); Monte Carlo tx 271 -> 263 ms (-3%), ma 149 -> 214 (+44%), or 186
-> 239 (+28%), mo 184 -> 175 (-5%). The ma and or Monte Carlo increases were the same in all three runs (not noise within a run, the
trees ran alternately), so the new reserve shape costs those two states' simulations +28% (or) and +44% (ma) at 100 paths; no gate can fail
on time.

## Bond reserve Step 6 (PR 2): the US search and card (2026-12-15; US V243)

Spec: `docs/superpowers/specs/2026-12-14-bond-reserve-step-6-defaults-design.md`, "PR 2: the US search and card"; plan
`docs/superpowers/plans/2026-12-15-bond-reserve-step-6-pr2-search.md` (reviewed by Opus; the owner took every recommendation on
2026-12-15, then revised O3 the same day). The US history search (`HISTORY_BOND_SEARCH` true) searches the reserve's size and glide
again (the size and the glide as one pair, the split and the bridge as before), never below the bonds a Build plan owns now; its card
names the reserve shapes that held up about as well on the chosen goal; the bonds tile shows the capped reserve once retired. The
trigger, the sizing and the cap are not searched (S1). Canada is untouched (V111).

**The decisions.**
- **O1, the bonds tile (a).** Show what the reserve holds once retired. Before: the figure was the reserve at the end of the build
  (uncapped) and the line under it said "Capped at 20% of savings: 2.6 years of projected costs funded", so the figure and the line
  disagreed. Now, when the cap binds, the figure is that year's capped reserve (`reserveCappedAt`, nominal at the cap's first year,
  through `displayValue` with that year's row) and the line reads "Capped at 20% of savings: 2.6 of 4 years funded; $430.9K is built
  before retirement and the rest moves to stocks at retirement" ("is held until retirement" for a held plan retiring later; no clause
  for a plan retiring now). The default household (synthetic, measured 2026-12-15, today's dollars): **$277.3K capped against $430.9K
  built** ($565K nominal at 59). A later retiree on Build still sells brokerage stock to build bonds that the first retired year moves
  back; capping the build itself is an engine change, not in this PR (reported as a follow-up).
- **O2, the floor's measure (N6).** The smallest size in the size list (the listed sizes and the user's own, above 0) at which one
  standard run holds every owned bond as reserve or bridge (`ownedAbove` summing to at most $2, the slider readout's own rule); the
  user's own size when no listed size holds them all, never forced to 8; 0 unless Build, a reserve above 0 and a `bondNow*Pct` above 0.
  Candidate 0's own shape is exempt.
- **O3, the near shapes' reference (revised by the owner, 2026-12-15).** First built: the shapes not materially beaten by the winner.
  Revised after measuring: the reference is **the automatic plan at the winner's settings**, so every shape (the winner's own included) is
  ranked as that plan at the winner's other settings, and a shape is near when the reference does not beat it materially. Why: when the
  winner is a re-ranked trial plan or an applied plan it can beat every automatic-plan shape, which left the near list as the winner's own
  shape alone. Measured on the 48 draw households, both rankings (96 searches, 67 trial winners): **a second shape is named in 41 searches
  instead of 21.** The result's `nearRef` has kind `'winner'` (the winner is the automatic plan) or `'auto'`; with `'auto'` the card's
  next line adds "(each shape checked with the automatic plan at these settings)" because its counts can differ from the table, which
  shows the winner.
- **O4, cost.** The near phase runs outside `HISTORY_BUDGET` (at most the pair list, 13 at the defaults) and is almost all memo hits
  (the last pass with no change tried every pair at the final settings); skipped on a budget hit (`near: []`, `next: null`).
- **O5, copy.** Never "optimal", "best for you" or "recommended"; "held up about as well in market history on the goal ..."; a range of
  shapes as pairs, never a range sentence; plain counts for the next shape ("ran out in N more of the n histories", "fell short in N more
  years across the histories", "a worst 10% / median end value about P% lower"); a held plan's shapes are the glide alone; a winner of
  no reserve from a reserve above 0 adds "The starting reserve is a general shape; on this goal your plan did as well without one."; the
  Apply note appears only when more than one shape is near and Apply changes the size or glide; a held plan's note reads "Apply moves your reserve to stocks over G years; ..." ("Apply keeps your reserve for life; ..." at a glide of 0) instead of the clumsy "Apply sets your 5 years moved to stocks over 5"; "Every market history lasts with these
  plans." lost its tail about both goals ranking the same.
- **O6, a better shape found in the near phase is adopted** (it becomes the winner, as one more pass would, and the shapes are
  classified again). It never fired: see the measurement.

**Task 5, the measurement (2026-12-15).** Branch `claude/bond-step6-pr2-search-196a70` (search at 2808f2f9, scan at e733a7ca) against
`origin/main` fb159b0a (PR #169). Node 24.21.0, Windows, one process at a time (`--jobs 1`), the two sets of 48 synthetic households
(draw, income), both rankings (192 searches per side), the card's defaults (re-rank on, budget 100) at `--search-bond 4g5 --search-trigger
10 --search-cap 20 --search-sizing gross`. Three sides: the branch; main with the bond search on (the scan passes `bonds: true`, main
searches the bond settings without the floor and the near phase: the plan's and the spec's comparison); main with it off
(`--search-bonds-off`, main's default: what a user waits today). Every status `ok` and no `budgetHit` in all 192 searches on each side.

| Set | Ranking | n | Branch median / max (s) | main bonds on median / max | Branch - main on | main bonds off median / max | Branch - main off |
|---|---|---|---|---|---|---|---|
| draw | histSurvive | 48 | 2.61 / 5.63 | 2.41 / 5.81 | +0.20 | 0.95 / 2.22 | +1.67 |
| draw | histWorst | 48 | 2.21 / 4.07 | 2.19 / 4.02 | +0.01 | 0.84 / 1.59 | +1.37 |
| income | histSurvive | 48 | 2.56 / 5.07 | 2.60 / 5.53 | -0.04 | 0.81 / 1.71 | +1.75 |
| income | histWorst | 48 | 2.61 / 5.05 | 2.64 / 5.29 | -0.03 | 0.74 / 1.53 | +1.87 |
| all | both | 192 | 2.58 / 5.63 | 2.62 / 5.81 | -0.04 | 0.80 / 2.22 | +1.78 |

**Time, plainly.** The search is **+1.78 s median over main's bonds-off default** (2.58 s against 0.80 s pooled; 3 of the 4 cells above
the spec's 1.5 s), and **the same as main with the bond search on** (-0.04 s pooled, -0.04 to +0.20 s per cell). The cost is turning the
bond search on, not the floor or the near phase (the near phase is memo hits, the passes converged in every household). Against the spec's
baseline (main with bonds on, Step 4's 3.2 s at the old defaults) the acceptance criterion holds; against what the card runs today it does
not: reported to the owner with the PR for a decision. A search ranks about 20 plans (6 with the bond search off).

**What the card names** (branch, per set and ranking). Winners' shapes (0y is no reserve): draw histSurvive 0y 12, 2g0 1, 2g5 5, 3g5 3,
4g5 8, 5g0 2, 5g5 13, 7g5 2, 8g0 1, 8g5 1; draw histWorst 0y 11, 2g0 2, 2g5 3, 3g5 4, 4g5 12, 5g0 1, 5g5 8, 7g5 4, 8g5 3; income
histSurvive 0y 8, 2g5 9, 3g0 1, 3g5 4, 4g5 14, 5g5 7, 7g5 4, 8g5 1; income histWorst 0y 9, 2g0 1, 2g5 8, 3g5 4, 4g5 16, 5g5 6, 7g5 3, 8g5
1. Near-list length (median / max; length 1 / 2 / 3 / 4 / 5): draw histSurvive 1 / 5 (28, 12, 6, 1, 1); draw histWorst 1 / 3 (27, 15, 6);
income histSurvive 1 / 4 (36, 9, 1, 2); income histWorst 1 / 3 (39, 8, 1). The reference kind: winner 76, auto 116 of 192. The default
`4g5` is near in 55 of 192 searches (50 as the winner; 5 near without winning, all income set: 4.5% net owner retires in 3 couple
histSurvive, 5.0% net renter retires now single both rankings, 5.0% net renter retires in 5 single both rankings). 0 years wins in 40 of
192 (draw 12 + 11, income 8 + 9; 14 of the 40 name more than one near shape), where the card adds the general-shape line. A `next` shape
exists in 167 of 192 (the card's next line; absent in 25, 16 of them with a near list of one and every other shape ineligible or near;
22 of the 25 are on `histWorst`: 8 draw, 14 income). The key that decided the next shape: median / worst 10% /
failed years / survived counts of 20 / 15 / 7 / 6 (draw histSurvive), 14 / 17 / 3 / 6 (draw histWorst), 9 / 20 / 11 / 5 (income
histSurvive), 7 / 20 / 3 / 4 (income histWorst). Every `next` is materially beaten by the reference on its deciding key. The largest
distances: a worst 10% 42% lower (5.0% renter retires in 5 single, `histWorst`, next 7g5) and 48% lower (5.0% net owner retires now
single, `histSurvive`, next 8g5, decided on the worst 10% after survived and failed years tie); the survived distances are "ran out in 1
more" in 20 of 21 cases and "2 more" once.

**Known limits.**
- **The floor ignores the cap and the bridge.** It is measured at the user's own bridge (the bridge is searched without a floor, so a
  candidate with a smaller bridge pushes owned brokerage bonds above the reserve, counted as stocks) and the placement is uncapped (at cap
  20 the first retired year trims back, as the tile's readout already does).
- **No scan household sets the bond sliders**, so `floor` is 0 in all 192 searches: the floor is exercised only by the unit cases in
  `tests/unit/us/history-search.test.js`, never by the measurement.
- **O6 never fired in 192 searches**: the winner, its settings and the ranked count equal main's bond-on search in all 192.
- **`next` is often absent on `histWorst`** (the eligibility rules, histWorst's worst-10% floor against the current plan and the deterministic guard, leave few other shapes, and the rest are near; absent in 25 of 192 searches,
  mostly `histWorst`).
- At cap 20 the sizes 5, 7 and 8 can rank the same in the years the cap maintains, so a near list can name several large sizes; they
  differ only before retirement, and the card lists them as pairs.

**A pre-existing bug, found and not fixed.** With a fractional retirement age (for example `retireAgeA` 60.5) the bonds tile shows $0.
Confirmed on `origin/main` too, so it is not from this PR; reported as a loose end in `docs/roadmap.md`.

**What moved.** `tests/snapshots/ui_us.json`: the textHash / textLength of "std default", "std R" and "std R everything" (+128 characters, the Plan optimizer card's intro now names the bond settings the history goals try); no projection or rows hash moved; updated with the owner's OK, 2026-12-15, who also accepted the search time above; the history card's text
changes only where a result has shapes to name. Tests: `tests/unit/us/history-search.test.js` (the floor, the near phase, `nearRef`,
O6, the budget hit), `test_history_bond_range.js` (new, the card), `test_bond_reserve.js` (the tile), `test_bond_net.js` (the tile's
"N of Y years" wording), `test_plan_optimizer_history.js` (the bond settings searched by default); the scan gained `--search-bond`,
`--search-bonds-off` and the per-search `floor`, `near`, `next`, `nearRef`, `budgetHit` and `nextDecide` fields (see
[test-inventory.md](architecture/test-inventory.md)).

## Input rail PR 1: the sidebar sections regrouped and renamed (2026-12-19; US V256, Canada V121)

First PR of the input-rail series (design `docs/superpowers/specs/2026-12-19-input-rail-design.md`, plan
`docs/superpowers/plans/2026-12-19-input-rail.md`). Markup, copy and comments only: no JS behaviour, no engine change, no number
on the page changes. The pill row now names the eleven sections the rail (PR 2) will have, in its order.

**The sections.** "All", then Profile (`profile`), Timeline (`timeline`), Income (`income`), Spending (`spending`), Housing
(`housing`), Assets (`assets`), Markets (`markets`), Benefits (`benefits`), Strategy (`strategy`), Survivor (`survivor`),
Scenarios (`scenarios`). Housing now comes before Assets and Scenarios is last (it was second). What each holds is in
[inputs-and-ui.md](architecture/inputs-and-ui.md), "The category rail".

| Old key (pill) | New key (pill) | Groups |
|---|---|---|
| `healthcare` (Retirement & healthcare) | `benefits` (Benefits) | the pensions group, plus the pre-retirement healthcare group from `spending` |
| `extra` (Other items) | `survivor` (Survivor) | Survivor planning |
| `advanced` (Advanced) | `strategy` (Strategy) | Withdrawal & tax strategy |
| `assets` (part) | `markets` (Markets), new | Market assumptions |
| `profile` (Profile & taxes) | `profile` (Profile) | unchanged, Children now first |
| `scenarios` | `scenarios` | unchanged |

`scenarios` kept its key and label (the owner's call: the rail item will be "Scenarios", not "Plans"), so the stylesheet's
`.group[data-cat="scenarios"] .btn-card:disabled` rule needed no edit.

**The group renamed.** The US "Retirement income & healthcare (Social Security, pensions)" and Canada's "Retirement income &
healthcare (CPP, OAS, pensions)" are both titled "Benefits" (owner, 2026-12-19); the ids (`retireIncomeHealthGroupState`) stay.
The undo labels and search results that show the group title now say "Benefits"; a search for exactly "benefits" pulls the whole
group in (the exact-title pass), and a search for "healthcare" no longer matches this group's title (its fields still match by
their own labels). No group title has a trailing parenthetical any more (`crumbName()` in `field-edit.js` still strips one).

**Two group moves, two new partials.** Children moved from after Other loans (the end of `spendingTiersGroup.html`) to the first
Profile group: its four lines are now `src/shared/partials/childrenGroup.html`, included right after `fieldSearch`. The
pre-retirement healthcare group (US "Healthcare before Medicare", Canada "Pre-retirement healthcare") moved from Spending to
right after the Benefits group. That group is closed by `ltcEnabled.html`, which also used to open `#survivorGroup`, so the
survivor group's opening tag and summary became `src/shared/partials/survivorGroup.html`, included after the moved group. Canada's
Partner A premium tip pointed at "the post-retirement line below"; it now names "the post-retirement insurance line under Benefits,
above".

**Three `.group-title` spans.** Scenarios, US State income tax and Canada Province of residence had a plain-text `<summary>`; each
title is now wrapped in `<span class="group-title">`, so every top-level group has one (the membership test reads it; no stylesheet
rule names the class, so the headers look the same).

**What was checked for DOM-order dependence.** No selector picks a sidebar group by position except `.group:last-child` (still
Withdrawal & tax strategy); `layout-metrics.js` measures header parts only; no test picked a group by index except
`healthGroupUS` ("the first Spending group"), now rewritten. The estimate review walk and the "Fill these in next" tie-break
follow document order (`computeCountedEstimateIds()`, `guidance.js`), so the pre-retirement healthcare fields now come after the
pension fields, not before spending: intended. Tab order and search-result order change the same way. All 60 root UI scripts
passed without an order-dependent edit beyond the two scripts named below.

**The wizard.** The third step's last line said the extra lists were "under “Other items”" (already wrong); it now says
"under Spending, and additional income under Income".

**Pill rows, before and after** (both planners): at 1280 px, 3 rows before and 3 after; at 390 px, 4 rows before and 3 after
(the names are shorter). No horizontal overflow at 390x844 after tapping each of the twelve pills.

**What moved.** `tests/snapshots/ui_us.json` and `ui_canada.json` (the pill labels, the group order and the new title change
`main`'s text); the engine snapshots are unchanged. Tests: `test_mobile_category_rail.js` (the pill row, each section's groups
in order, the Benefits / Markets / Assets split, the per-pill overflow sweep) and `test_spending_and_fi_widgets.js` (the
pre-retirement healthcare group is `benefits`; `healthGroupUS` checks its new neighbours).

## Input rail PR 2: the icon rail, the docked panel and the phone's screens (2026-12-19; US V257, Canada V122)

Second PR of the input-rail series (design `docs/superpowers/specs/2026-12-19-input-rail-design.md`, plan
`docs/superpowers/plans/2026-12-19-input-rail-pr2.md`). The sidebar's pill row, its collapse button, the search bar's fold-away
button and the phone's Inputs / Dashboard tabs are gone. Above 820 px the eleven sections are an icon rail down the left edge
and one section at a time shows in a panel docked beside the results; at 820 px and under the results are the first screen and
a fixed "Edit inputs" button opens a grid of the sections. No engine change: the engine snapshots (`tests/snapshots/us.json`,
`canada.json`) are byte-identical, and in the UI baselines only the text and DOM hashes moved. The current description is in
[inputs-and-ui.md](architecture/inputs-and-ui.md), "The input rail and the docked panel" and "The phone's screens"; this section
is the record of what was decided and measured.

**The wrapper.** `.app-body` (`#appBody`) is new: a flex row of the rail and `<main>`, inside `.app` after the top bar. It is an
ancestor of every sticky element below the top bar, so it has no `overflow` at all (the trap at the top of CLAUDE.md's "UI
traps"); `.panel` keeps `overflow-x:clip` at 820 px and under. Print hides `.app`, so the printed report is unchanged, and the
CSV export reads no layout.

**The state model** (`src/shared/ui/inputs/category-rail.js`, which keeps its file name). `openSection` (a key or `null`, one
value for both widths), `lastSection` and `showAll` (a search query, or the tests' global), painted by `applySections()` and
written by `setOpenSection()`, which never touches `state`, the undo history or `render()`. "All" is not an item any more; the
state it stood for is `showAll`.

**What is saved.** `{ v: 1, section, last }` under `<storageKey>.layout` (`src/shared/ui/layout/layout-prefs.js`), outside the
plan, the undo history, the autosave gate and a scenario export; `saveLayoutPrefs` merges, so PR 3 can add a member. The old
`fireCouplePlanner.sidebarCollapsed.v1` key has no country in its name: it is read only when there is no `.layout` value (`'1'`
starts the panel closed), and neither planner writes or deletes it, because the other planner may not have loaded yet.
`src/shared/ui/layout/sidebar.js` is deleted. A plan saved on V256 loads on Profile with the panel open; a browser whose
sidebar was collapsed loads with the panel closed (`test_input_rail.js` checks 10 and 11).

**The reveal helper and the fault it fixed.** Before this PR four modules each had their own way to show a field, and the
unusual-assumption link's copy (`jumpToUnusualField`, `unusual-warnings.js`) never changed the pill filter: with a pill other
than All chosen, a "Worth a second look" link to a field of another section focused a field that was `display:none`, and
nothing appeared to happen. `revealField()` (`src/shared/ui/inputs/reveal-field.js`, step 1 of the build, red on the old code
with 4 failures) is now the only path: it clears a search query that hides the field, opens the field's section and every
ancestor group (the old copies opened one, so a field under Spending changes did not land), shows the phone's section screen,
lands the field in the upper third and focuses it. Its callers are the review walk, a search result, the goal answers' links,
the unusual links, the US claiming and Roth links and `__test_revealField`.

**The phone.** Three screens (`phoneScreen` in `src/shared/ui/layout/mobile-view.js`: dashboard, grid, section), not saved, so
every load starts on the dashboard. `#workspace[data-mobile-view]` stays the switch the CSS reads, which is why the twelve root
scripts that set it by hand keep working. Every screen change is synchronous, because the callers that go to the dashboard
scroll to a card in the same tick; the history is brought into line afterwards. History entries are `{ fp, depth, load }`:
`load` is a token per page load (`history.state` survives a reload, `phoneScreen` does not), and a step back by a button trims
with `history.go(-depth)` or a `replaceState`, **never `history.go(0)`**, which reloads the page (`test_phone_inputs.js`
detects a reload with a marker). `history.scrollRestoration` is `manual`.

**The bottom edge.** "Edit inputs" is fixed at the bottom of the dashboard. `syncEditInputsButton()` hides it under the review
pill, while the keyboard is up and above 820 px, and publishes `--edit-inputs-h` (its height plus 14 px, or 0), by which the
undo toast, the unusual toast and the dashboard's bottom padding rise (`test_phone_inputs.js` checks 7 and 8).

**The redraw under reduced motion.** The charts are redrawn at the new width on the workspace's `transitionend`. Under
`prefers-reduced-motion` there is no transition and so no event: that gap existed for the old sidebar collapse and is closed
here (closing the panel is now an everyday action) by an `input-section-change` listener in `layout-listeners.js` that redraws
when the panel went between closed and open and the computed transition duration is 0 (`test_input_rail.js` check 7, both
motions).

**Example mode.** The panel's first `input` or `change` ended example mode, and the search box is in the panel: typing a query
lifted the autosave gate and saved the untouched example, so the next load looked like a returning visitor's. The listener
(`endExampleOnPanelEdit`, `saved-plan.js`) now ignores a target inside `.panel-title` or `.field-search-wrap` and is no longer
`once` (a search keystroke would have spent it). Step 2 of the build, red on the old code.

**The show-all test global.** `globalThis.__testShowAllSections === true` (`tests/helpers/show-all-sections.js`) keeps every
section displayed. It exists because 39 root scripts load at a phone width or fill fields in several sections, and each would
otherwise wait 30 s on a field that is not displayed, or silently measure the dashboard's overflow instead of a sidebar
field's. `tests/ui_scripts.js` preloads it into every root script except `test_input_rail.js` and `test_phone_inputs.js`
(`SHOW_ALL_OFF`). `tests/snapshot_ui.js` sets it so its hash of `main`'s text keeps covering every section's fields rather than
Profile's alone; `tests/conversion_refine.js`, `deductions.js`, `oas_recovery.js` and `survivor_symmetry.js` require it too.

**Measured figures** (headless Chromium, so the layout width is the viewport width: a real 1280 / 1366 / 1440 px Windows window
with its 15 px scrollbar lays out at 1265 / 1351 / 1425 px).

*The tile row* (`.metrics-primary`; it is one row from 860 px, `headline-tiles.js`), US and Canada the same:

| Layout width | `main` (V256), sidebar shown | PR 2, panel open | `main`, sidebar collapsed | PR 2, panel closed |
|---|---|---|---|---|
| 1265 px | 769.8 px (2x2) | 775.8 px (2x2) | 1127.8 px (one row) | 1137.8 px (one row) |
| 1351 px | 851.5 px (2x2) | 857.5 px (2x2) | 1209.5 px (one row) | 1219.5 px (one row) |
| 1425 px | 921.8 px (one row) | 911.5 px (one row) | 1279.8 px (one row) | 1289.8 px (one row) |

`main` was measured on the tree at step 2 of this PR (commit 2b3d92b9: the reveal helper and the example-mode fix only, so
`main`'s layout), built in a scratch worktree, the branch on the final tree. The design's table (5.3) predicted about 775 /
855 / 907 px open and 1137 / 1219 / 1289 px closed. With the panel open the row is one row from a layout width of 1354 px;
on `main` it was 1360 px, so the switch moved 6 px earlier and no common window changes side: a 1366 px window (1351 px) is
2x2 before and after, a 1440 px window (1425 px) one row before and after. With the panel closed the row is one row at all
three widths, as it was with the sidebar collapsed.

*The rail's fit* (a 1351 px wide window, at scroll 0, where the disclaimer strip is still above the top bar; y in px): at 640 px
of height the first ten items span 113-493 and Scenarios 596-634; at 600 px Scenarios is at 556-594; at 560 px the
`max-height:599px` rule drops the names (items 32 px high) and Scenarios is at 522-554. Every item is on screen without a
scroll at all three (`test_input_rail.js` check 17).

*Icon set*: approved by the owner as built (2026-12-19).

*Contrast* (an idle rail icon and name on the rail's background; WCAG 1.4.3 asks 4.5:1 for the name): light `#94a3b8` on
`#1e293b` is 5.71:1. Dark was planned as `#6b7a8f` on `#0a1018`, which is 4.37:1, so it was lightened to `#74839a`, 4.96:1
(`test_input_rail.js` check 8 computes both).

**The plan's calls, as built.**

| # | Call | As built |
|---|---|---|
| C1 | One rail element or two | One: `#categoryRail` is the desktop rail and, at 820 px and under, the same `<nav>` as a four-column grid. |
| C2 | Module names | `category-rail.js` kept; new `inputs/reveal-field.js`, `inputs/rail-tooltip.js`, `layout/layout-prefs.js`; `layout/sidebar.js` deleted. |
| C3 | `#changeAssumptionsBtn` (phone, in the dashboard) | Kept; it opens the grid. The owner decided (2026-12-19) to remove it in a separate mobile clean-up series, not in this PR. Removed in the phone clean-up PR (US V260, Canada V125). |
| C4 | The grid screen | Replaces `<main>` (no status bar, no example card), with its own header: a back arrow and "Edit inputs". Since the phone first-screen PR B (US V262, Canada V127) the grid has eleven tiles; Layout is on Explore. |
| C5 | What "Edit inputs" opens | Always the grid, never the last section. |
| C6 | A desktop window narrowed to 820 px or under | Lands on the dashboard; the open section is kept and is the panel's again when the window widens. |
| C7 | Leaving a section screen for the grid | Does not clear the open section. On desktop only the ×, a second click and Ctrl+B close the panel. |
| C8 | What is saved | `{ v: 1, section, last }` under `storageKey + '.layout'`. |
| C9 | The toast for a change out of sight | A second sentence, "Changed in Strategy." for one or two sections; none for three or more. |
| C10 | A rail click while a query is typed | Clears the query and opens that section (a capture-phase listener in `field-search.js`). |
| C11 | Charts under `prefers-reduced-motion` | The open and close ask for the redraw directly. |
| C12 | The phone's wrapping top bar (M1) | Not in this PR; the top bar is untouched. Done in the phone first-screen PR A: one row, the ⋯ menu (US V261, Canada V126). |
| C13 | Tests that fill fields in closed sections | The preload global, with two scripts opted out. |
| C14 | Under the test global, what the toast says | Nothing extra, so the five scripts that read `#undoToastText` are unchanged. |
| C15 | Cmd+B on a Mac | The same as Ctrl+B. |
| C16 | The rail tooltip on touch | Not shown for a touch pointer, and not at 820 px and under. |
| C17 | `test_mobile_category_rail.js` | Deleted; its checks are in `test_input_rail.js` and `test_phone_inputs.js`. |
| C18 | A jump to a field a search query hides | `revealField` clears the query first. |
| C19 | A tile tap on the phone | Always opens; it never closes a section. |
| C20 | A fourth test hook | `__test_phoneScreen(screen)`, beside `__test_revealField`, `__test_openSection` and `__test_inputSection`. |
| C21 | Phone-width tests under the show-all global | A first visit starts on the inputs view and a resize does not switch to the dashboard, as before the rail. |
| C22 | The open item clicked while a query is typed | Clears the query; the panel stays open. |

**Decisions taken during the build** (beyond the plan):

- *The first-match scroll of a search* moves `.panel` by hand above 820 px (`scrollBy`), not `scrollIntoView`, which also
  scrolled the page in Canada while the panel was not yet stuck. It is instant, not smooth: a smooth one still running when a
  result was picked swallowed `revealField`'s landing in Chrome (Canada, reproducible: `scrollTop` stuck at 10), and smooth
  relative scrolls stack per keystroke. Cost: the match list jumps rather than glides while typing.
- *`revealField` lands with an absolute `scrollTo`* (`scrollTop + delta`), not `scrollBy`, for the same overlap reason.
- *`revealField`'s landing is skipped when the field is no longer displayed* a frame later (its rectangle is all zeros): on
  the phone a goal answer's card link or the status bar can leave the section screen in that frame, and scrolling by a zero
  rectangle cancelled the scroll to the card (found by `test_phone_inputs.js` check 4, fixed in step 4).
- *The dark idle icon colour* is `#74839a`, not the planned `#6b7a8f` (contrast, above).
- *The status bar has a ResizeObserver* that re-runs `syncPlanStatusOffsets()`: its "Updated just now" line animates the bar's
  height, and the phone's sticky section header read a stale `--mobile-sticky-h` (`test_phone_inputs.js` check 5, Canada).
- *Example mode and Reset.* The plan's check 14 said the card "is back" after Reset; Reset after example mode ended does not
  bring the card back (and `test_first_screen.js` pins that Reset keeps example mode), so the check runs Reset while example
  mode is on and asserts the card stays.
- *The phone's back at depth 0* is asserted as a `history.state` read, not a real `goBack` (which leaves the page).
- *The phone code landed with the desktop rail* (one commit): the tabs it replaces left in the same markup change.
- *`docs/superpowers/inventory/stage4-region-map.md`*: its rows naming `layout/sidebar.js` were edited to say the module was
  deleted in PR 2, because `tests/doc_paths.js` fails on a path to a deleted file.
- *The plan's "nothing left" grep for `category-rail`* matches the kept module's file name (`category-rail.js`; the plan
  keeps the module). It was read as: no pill markup or CSS remains.
- *Process.* Steps 1-3 were built inline, without a per-step review (the owner switched to implementer subagents with a
  review each from step 4); the final whole-branch review covered steps 1-3 too, and its findings are the fix wave below.

**The final review's fixes** (one wave, same badges; each has a check that failed on the build before it):

- *A saved one-group section reopened as one collapsed heading.* The start-up and the Ctrl+B reopen did not pass
  `openLone`, and the Strategy, Markets and Survivor groups have no `open` in the markup. Both pass it now
  (`test_input_rail.js` check 23).
- *The Survivor section was empty for a single person* (its group is hidden; the button and the tile stayed, and a saved
  `section: 'survivor'` kept the empty panel across reloads). A section whose top-level groups are all `hidden` now has no
  rail button or tile and cannot be the open section: Profile opens in its place, and the phone's section screen goes back
  to the grid. General (it reads the groups' `hidden` attribute through a MutationObserver), not Survivor-specific
  (`test_input_rail.js` check 24, `test_phone_inputs.js` check 11).
- *A desktop reload started at the top*: `history.scrollRestoration = 'manual'` was set at every width. It is `manual`
  only at 820 px and under now, `auto` above, re-set on a resize (check 25; phone check 9).
- *`syncEditInputsButton()`* read the layout and wrote `--edit-inputs-h` on every render and viewport scroll at every
  width. Above 820 px it returns early, and the property is written only when it changes (check 26).
- *`aria-expanded="true"` stayed on the phone grid's tile* of the last open section. It is set only while the panel is
  docked (phone checks 2 and 9).
- *A query typed on one phone section screen followed to the next* (the rail's capture listener skipped at 820 px and
  under). A tile tap and the section's back arrow clear it (phone check 12).

**Known small things left** (none changes a number or a saved value):

- `changedSectionsText` (`undo.js`) compares keys with `JSON.stringify`, not `edits.js`'s order-stable `stableJson`, so a nested
  object rewritten with its keys in another order counts as changed; and it assumes every `DYN` entry has a `container` (true
  in both countries today).
- The toast sentence skips a key with no element of the same id (`storedPlan`, a field drawn as a button group), so the plan
  optimizer's plain Apply adds no sentence.
- In `test_phone_inputs.js` the unusual toast is shown by unhiding it in the DOM rather than through the app's trigger, the
  walk loop can click `#reviewNavNext` after the review ended (a 30 s timeout instead of a clean failure), and four
  `waitForFunction(...).catch(() => {})` calls rely on the assertion after them.
- The `reveal-field.js` fix of step 4 (the landing skipped for a field no longer displayed) shares a commit with the test
  that found it. CLAUDE.md's rule 7 (report a bug, do not fix it in the test's commit) is a Vitest rule; noted, not redone.
- `test_input_rail.js` check 15 reads the toast after `__test_keepMove` without a `flushAll` first (it passes: the toast is
  shown by the edit itself, not by a render).
- *Phone history desync* (deferred from the final review; self-recovering): narrowing a window across 820 px shows the
  dashboard without trimming the entries this load pushed; a back press while a modal dialog shows pops an entry without
  changing the screen; after a reload on a section screen the old load's entries are dead back presses.
- `rail-tooltip.js`: a tooltip that is showing survives a resize to 820 px or under (deferred from the final review).
- A section left empty while it is the open one opens Profile and saves that, so switching back to a couple does not
  return to Survivor by itself; and with the panel closed, `lastSection` may still name the empty section (Ctrl+B then
  opens Profile).
- A headless wheel does not show a visual glitch: the sticky stack, the open and close while scrolled and the icons at 20 px
  in both themes are for the owner to look at once in a real window (screenshots go with the PR, not in the repository).

**What moved.** `tests/snapshots/ui_us.json` and `ui_canada.json`: the text and DOM hashes (the pills, the tabs and the
collapse buttons left `main`; the panel's title is the section's name), in step 3 only (the version badge is in the top bar,
outside `main`, so step 6 moved no baseline); every projection, rows, historical and reload field is unchanged. Tests: `test_input_rail.js` (checks 1-26; 23-26 from the final review's fixes) and
`test_phone_inputs.js` (checks 1-12; 11-12 likewise) are new and `test_mobile_category_rail.js` is deleted, so `npm run test:ui` runs 61
scripts; `tests/unit/shared/edits.test.js` gained the `entryBefore` case. Nine root scripts changed in step 6: the eight that
clicked `#mobileTabDashboard` / `#mobileTabInputs` now call `__test_phoneScreen(...)`, `test_collapsible_banners.js` lost its
search-and-pills block, `test_first_screen.js` its sidebar-collapse click (now check 19 of `test_input_rail.js`) and
`test_spending_and_fi_widgets.js` its pill clicks (check 3); `test_guidance_answers.js` also asserts that the spend link's
field is in the open section.

## The phone sticky-stack flake in `test_phone_inputs.js` check 5 (2026-12-20; test only, no badge)

Check 5 ("wheel step N: status bar at 0, header under it, search bar under the header") failed about 1 run in 7 on both
planners (seen on `Planner_Canada.html`: bar bottom 49.23 px, header top 47 px). **Cause: the test read the stack while the
bar was changing height, not a stale variable.** The status bar's "Updated just now" line animates its `max-height` over
0.3 s when the historical backtest changes the bar's text (after `settle()` has returned) and again when it goes 3 s later.
`--mobile-sticky-h` follows the bar through its ResizeObserver, which runs after layout and before paint, so every painted
frame lines up (a probe sampling between frames during a forced pulse: the gap between the bar's bottom and the header's top
stayed within ±0.5 px, the `offsetHeight` rounding). But a script that reads layout after the bar has changed and before
that frame's observers have run sees the old variable: a `requestAnimationFrame` callback saw up to −9.4 px, and the test's
`page.evaluate` reads fell in such windows. The first try, reading the three boxes in one evaluate instead of three, still
failed 1 run in 20 (bar 51.86 px, header 49 px, in one layout), which is what showed the window is not only between calls.
The check now waits, in one evaluate and for 3 s at most, until the bar has no running animation and `--mobile-sticky-h`
equals its `offsetHeight`, read in a task just after a frame, and then reads the three boxes (`stackBoxes()`). A stale
variable still fails: with the app changed to set the variable 5 px short, all six wheel checks failed. Before the change the script failed 1 run in 14 here; after it, 30 runs in a row passed. The app is
unchanged, so there is no badge bump. Rule for a new check of a stack that follows a measured height: wait for the
measured element to be at rest and read every box it compares in one evaluate.

## Input rail PR 3a: the result cards, the tool shelf and `revealCard()` (2026-12-19; US V258, Canada V123)

Third PR of the input-rail series (plan `docs/superpowers/plans/2026-12-19-input-rail-pr3.md`, part 3a). The owner chose two PRs:
3a (this one) has no preferences; 3b adds hide, pin, order, sizes and the Layout list. No engine change and no number on the page
changes. The current description is in [inputs-and-ui.md](architecture/inputs-and-ui.md), "The result cards"; this section is
the record of what was decided and found.

**What it does.** The analysis cards are small tiles on one tool shelf (the bracket search, Market scenario, the Cash flow
diagram and Methodology, plus, in the US, When to claim Social Security and the plan optimizer), each with a short state line.
The timeline table moved above the tools (it is `#timelineTableCard` now) so the tools share one shelf. Opening a tile moves
that card out of the shelf, full width, right after it. A link to a card goes through `revealCard()`.

**A tile that opens or closes out of view is scrolled into view.** Open members follow the shelf in run order (D4), so with
Market scenario open (long) the Cash flow diagram opens below its body, often below the fold, and closing the second open tool
puts its tile back above the first one's body. The toggle listener (the card's own toggle only, not a nested `<details>`)
calls `keepInView()` after `placeCards()`: an opened card whose top is above the bars or below the window is scrolled to
`block:'start'`, a closed one's tile out of the window to `block:'nearest'`; nothing moves when it is in view. Check 11 of
`test_result_cards.js` covers both.

**The toggle listener is a capture listener.** A shelf card's own `toggle` handler (the bracket search's, the Cash flow
diagram's, Market scenario's) renders the card. If the move ran after it, a canvas sized from its box would be drawn at the
shelf's width and again at the final one, and the two can differ by a subpixel track. At the target, capture listeners run
before the others, so `placeCards()` runs first whichever module added its handler earlier. The same reason makes
`.tool-shelf>details[open]{grid-column:1/-1}` load-bearing: the `toggle` event is queued, so for a frame the opened card is still
in the shelf, and it must not be a tile with its body inside.

**The gap is 12 px, not 18.** The plan said the first open tool sits 18 px below the card before it. `.content{gap:12px}` later
in the stylesheet overrides the grid's first rule, so the gap is 12 px, and `.tool-shelf` takes no room when every tool is open
(a `:not(:has(...))` rule hides it). Check 9 asserts the 12 px.

**The tile's height bound is computed from its own styles.** A fixed bound held on the Windows fonts and failed on CI (Ubuntu),
which renders the same text wider, so it wraps to more lines. The check now builds the bound from the tile's padding and borders,
a title of at most two lines (counted from the distinct tops of its text's line boxes), the line's margin and its two clamped
lines, plus 2 px, and fails a title that wraps to three.

**The catch-up after the fullscreen exit.** `placeCards()` does nothing while the chart is expanded, a card holds the browser's
fullscreen element, or the Sankey overlay is up. The chart's collapse calls it after `tryExitLandscapeFullscreen()` settles (a
promise), and the overlay's close calls it from the refocus that runs after `exitFullscreen()` settles, so the move never
happens while the element is still fullscreen.

**Links land below the bars.** Only `#mainChartCard` had a `scroll-margin-top`, so a card scrolled to with `block:'start'` landed
under the top bar and the status bar. `.result-card` and `.tool-shelf` have it now. The card flash had no rule (`flash-highlight`
drew only on fields, ranges, callouts and the tile row), so the old card flash drew nothing; `.result-card.flash-highlight` has the
tile row's look. The test waits for the page to move, and then for the card's top to be equal on two polls, before it asks where
the card is: an equal top before the smooth scroll starts would have passed too early. The disclaimer link's flash (2600 ms) is
looked for right after the click, not after the landing wait.

On the phone the shelf is not shown since the phone first-screen PR B; Explore lists its cards.

**Snapshots.** `snapshot:update` changed only `ui_us.json` and `ui_canada.json` (the text hash: the first-load placement and the
shelf lines change the page's text order); `us.json` and `canada.json` are byte-identical.

## Input rail PR 3b: the card preferences, the Layout list, pins and sizes (2026-12-20; US V259, Canada V124)

Fourth PR of the input-rail series (plan `docs/superpowers/plans/2026-12-19-input-rail-pr3.md`, part 3b, on 3a's branch). It adds
hide, pin, order and sizes for the result cards, the Layout item on the rail and its list. No engine change and no number on the
page changes. The current description is in [inputs-and-ui.md](architecture/inputs-and-ui.md), "The card preferences, the Layout
list, pins and sizes"; this section is the record of what was decided and found. The plan text said `PANEL_KEYS`; the build
changed that to `isPanelKey()` (below), and the plan was corrected.

**Where the preferences live.** Under the `cards` member of the `<storageKey>.layout` value, never in `state`, the undo history, the
autosave or an export. `saveLayoutPrefs` merges, so `section`, `last` and `cards` do not overwrite each other. A default layout is
saved as `cards: null`. Ctrl+Z undoes plan edits only, even while the Layout list has focus; the README and the topic file say so.

**`isPanelKey()`, not a spread.** The plan had `export const PANEL_KEYS = [...SECTION_KEYS, 'layout']`. A spread is a
computed module-level initializer, which the load-time guard (`tests/ui_cycles.js`) refuses in a `ui/` module without a
`// load-time:` comment. A function (`key === 'layout' || SECTION_KEYS.includes(key)`) has
no initializer and cannot drift from the section list. `lastSection` stayed an input section in the first build (D19:
`setOpenSection` and the start-up set it only for a key of `SECTION_KEYS`); the owner changed that in the Fable review (below).

**`moveCard` passes over cards that are not displayed (D12).** A swap with the neighbour in the order
list would make one Down press do nothing visible when the neighbour was an absent conditional card (the scenario comparison with
nothing compared) or a hidden one. A card now moves past the next *displayed* card of its group (in the page, `hidden` attribute not
set, not user-hidden) and the cards it passes keep their places relative to the others. `canMoveCard()` is the same test, so the
Layout list's arrows are disabled by the rule the move uses; with no displayed neighbour nothing is saved and no event fires.

**The list's observer returns early.** The MutationObserver on the cards' `hidden` attribute is how an absent conditional card's
row is greyed. Every render writes `hidden` on the conditional cards, the light render too, and a write of the same value still
makes a mutation record, so an observer that synced the rows on every record did work on every keystroke. It now returns unless
`#inputPanel`'s `data-open` is `layout`; opening the list syncs anyway.

**The rows are updated in place.** See the topic file: the scroll compensation reads the changed control's rect twice, and a
rebuilt row is a detached element with an all-zero rect. A focus rule goes with it: an arrow that became disabled by its own press
hands the focus to the other arrow, or to the pin when both are disabled.

**The autosave race in check 11.** Check 9's set-up edits (the goal click, the ladder checkbox) are saved 250 ms later by
`autosave.js`'s debounce. Check 11 compares the plan side (the undo history and the autosave text) before and after the layout
actions, so a save landing between the two reads changed the text and failed it now and then. The set-up now waits until the first
save has landed before it reads the plan side, and the check looks for a `cards` member in the saved plan rather than at text a
pending save may still rewrite.

**The sizes.** Two attributes, `data-width` and `data-height`, not one `data-size`. `.content.cards-wide` is a `ResizeObserver`'s
class, not a container query: container queries imply layout containment, which would make `.content` the containing block of the
position:fixed expanded chart and Sankey overlay. A flip renders once in the next frame only when a displayed Half card is a child
of `.content`. The canvases are at least 600 px wide, so a Half chart at a device pixel ratio of 1 is squeezed horizontally, as on a
phone today: about 18% at the narrowest wide layout (the wrap 509 px for the 600 px canvas at a `.content` of 1,114 px; the first
write-up said 10-15%, from an estimated 520-540 px; checked by eye, not fixed). The printed report copies the on-screen canvas, so a
Half or Compact chart prints at that size. Check 7 asserts the main chart's canvas was redrawn at its
wrap's width (`canvas.width` equals `max(600, rect.width * dpr)`, dpr capped at 2 as in `projection-chart.js`) after the panel
closes and after it opens, polled because the redraw is a frame after the flip.

**What is not shown on a phone.** At 820 px and under the size selects and their note are not displayed (no size step applies
there). The header pin is 38 x 38 px at 520 px and under, as the chart's own phone buttons are, with the title padding widened to
58 px so a title never runs under it. The Cash flow diagram's expand button sits left of the pin (`right:58px`) and is hidden by the
diagram's own phone layout.

**Stacking.** `.result-card{position:relative}` has `z-index:auto`, so no card is a stacking context. The status bar, the rail and
the top bar still paint above the cards, and the chart tooltip (z-index 6) above the next card. When `.content` is within a
scrollbar's width of 1,100 px, a scrollbar appearing could flip `cards-wide` and the layout and flip it back; not seen, not guarded.

**Start-up measurement (final review).** `cards-wide` was measured in `wireCardLayout()`, before `wireInputRail()` applied a saved closed panel, so a saved closed panel with a Half card rendered once without the class and a second time when the observer fired. `syncCardsWideNow()` measures and sets the class with no render and is called from both `main.js` right after `wireInputRail()`; it switches the workspace's column transition off for the read, since a transition started by the panel state would give a mid-way width. Check 7b covers it.

**Constant pin label (final review).** The header pin's `aria-label` is constant, "Pin <card title> to the top", and `aria-pressed` carries the state (the `title` tooltip says "Unpin <title>" while pinned), so a screen reader does not hear the name change as well as the state.

**Review fixes in this step.** The pin's check now asserts the card landed below the status bar (`r.top >= barBottom - 1`), the
"closed tile carries no pin" check asserts there are closed tiles, and the layout-prefs comment was rewrapped to the file's width.

**Fable review (2026-12-20).** A second review of the whole PR, with three owner decisions. What changed:
- *Ctrl+B reopens Layout* (owner, changes D19): `lastSection` is the last panel key opened, Layout included, and `last` is validated
  with `isPanelKey` at start-up, so Ctrl+B and a reload with the panel closed reopen Layout when it was the last thing open. A jump
  to a field still opens the field's section (it names it); nothing else read `lastSection`. `test_card_layout.js` check 1 and
  `test_input_rail.js` check 5 assert the new rule.
- *Repeated clicks on Up / Down* (owner: keep the pressed button under the pointer; no drag in PR 3): after a move from a mouse
  click (`detail > 0`) the list's scroll container (the docked panel; the window on the phone) scrolls by the button's change in
  top. Check 6m: two `page.mouse.click` calls at one point move More results two places at 1400 x 520 (the list overflows there),
  and Enter scrolls nothing.
- *The applied-plan hint* (owner): the plan optimizer hidden while a plan is applied shows "A plan is applied — show this card to
  clear it" in its row (the card holds the only Clear button), tied to the checkbox by `aria-describedby`, following
  `#planOptimizerStatus`'s `hidden` attribute (check 16, US).
- *Half that cannot take effect*: a Half row says so while `.content` is not `cards-wide` (a note beside the size select, the
  select described by it), updated by an observer on `.content`'s class; the general note moved above the rows. A Half More results
  shows its figures in two columns, and Half cards align to the top of their row.
- *Accessibility*: showing a hidden card and Reset turn `.content`'s `aria-live` off for a frame as a move does (`quietContent()`);
  a move's status says the place ("moved down, 3 of 11"), and a repeated text is cleared and set a frame later; the absent card's
  line describes its checkbox while shown; the phone's intro no longer promises sizes.
- *revealCard* checks the card's `hidden` attribute before it switches the phone to the dashboard, so a link to an absent card
  changes nothing.
- *Docs*: the squeeze figure above, the list's order (the stored order, not always the page's: an open tool sits after its shelf's
  tiles on the page), the setters as `placeCards()` callers, the panel's `aria-label` against its visible heading, the plan's
  "swaps" wording.
Left as they are (owner): two open tabs share the value with no sync, Reset asks for no confirmation, the snapshot's fixed scroll,
and the phone flake in `test_phone_inputs.js` (fixed in a separate PR).

### Cliff plan validation (2026-12-20)

The cliff plan was validated from inside FP plus outside benchmarks (`docs/validation/2026-12-20-cliff-plan-validation.md`; plan
`docs/superpowers/plans/2026-12-20-cliff-plan-validation.md`). On four made-up households it beats no conversions, FP's 10-24%
fills and a naive 12% / 22% fill that ignores the ACA line (+6% to +22% real end value over the best fill; equal in the
IRMAA-only household, where the plan is the 24% fill). A stay-under year checked by hand (MA, 61) keeps an $11,375 credit and is
right unless the money left in traditional accounts is later taxed above 36.7%; without the credit the break-even would be 19.4%.
FP's 2026 premium credit equals Rev. Proc. 2025-25 to the cent; Form 8962's truncation makes the form's figure up to $20.79 a year
lower. Gotchas found: FP's plain fill already stops at the 400% line (a naive fill needs a patched `src/`); the year checked by hand is
over the line before any conversion, so it trades draws (Roth for traditional), not a conversion; in the IRMAA-only household the
plan (the 24% fill) wins only on FP's end tax (about 39% on the balance left at 90) and loses to smaller fills at a flat 15-27%; a single household near the line
flips between a 10% and a 22% ladder under small nudges (near tie on the nudged inputs, 19% apart on the base); the search missed by
0.11-0.63% in at least 4 nudged plannings; household 2's 63 lists a stay-under the apply run falls back from.

## The nest eggs: debt counted once, one dollar basis, three headline tiles (2026-12-22; US V265, Canada V130)

An owner's scenario (retiring at 41 with a mortgage paid off about four years later) showed "Investable at retirement $2.2M" beside
a FIRE number of $4.1M while the verdict said Comfortable. Three causes, all in the tile and none in the engine:
- *Mixed dollars*: `retirementExpense` is nominal (2034 dollars there) and was shown as is in both dollar views, beside figures in
  today's dollars, and today's savings were divided by it. The same plan in today's dollars: $3.2M.
- *The mortgage times 25*: the year's expense holds the mortgage and Loans-list payments, which end. Now the ongoing cost is
  multiplied and the balance owed as the year opens is added: $73.2K x 25 + $237.3K = $2.1M.
- *`#fiRetireAge`* compared nominal balances of any year with that one figure (44 there; 40 now).
The today's-lifestyle nest egg moved to More results (three headline tiles). The printed reports use the same function; their
"Currently funded" now reads the FIRE number, and Canada's counts the FHSA as the tile does. Still left out: income taxes,
Social Security, pensions, and a home or loan that starts after the year. Detail: `docs/architecture/inputs-and-ui.md`,
"Dashboard tiles and the safe withdrawal rate".

## Wizard frame and chart labels: UI ideas Q9 to Q12 (2026-12-23; US V266, Canada V131)

The wizard has a step bar and a pinned footer, its spending help is an info bubble, the retirement markers' labels sit beside their
lines, and the ±1 / ±3 yr key reads "Your plan (55 / 55)", "3 years later", "3 years earlier" with a dash pattern per line.
- *The keyboard*: a fixed overlay is laid out against the layout viewport, so a pinned footer lands behind the on-screen keyboard. The
  open wizard takes the visual viewport's box while the keyboard is up. Checked with a faked viewport, not on a real phone.
- *Escape*: the first info bubble inside the wizard showed that one Escape closed both the bubble and the wizard.
- *"3 years later" can be untrue*: ages are held between today's age and 70, so the label counts the years really moved.
Detail: `docs/architecture/inputs-and-ui.md`, "The projection's lines", "The retirement markers" and "First-run wizard".

## Three errors found by the veracity checks (2026-12-25; US V300 and V301, no change in Canada)

The checks are in `docs/validation/`. Three of their findings were fixed; findings 2, 4, 5, 6 and 8 stay as they are.
- *Delaware (V300)*: the $12,500 exclusion from 60 left out interest, dividends and gains. `retirementExclusion.investmentMinAge` is the new key.
- *The growth an emptied account missed (V301)*: each balance was floored at 0 after the withdrawal timing, only to keep it from going
  negative, and the rest of the loss was dropped. Now it is charged to the next account that holds money, and what nobody holds is a shortfall.
  520 of 587 US snapshots moved; with the timing forced to `'end'` none did, which shows the whole change comes from this charge. Close calls
  can move further than the charge itself: the automatic plan may pick another conversion, or a guardrail step may fall in another year.
- *Not a number (V301)*: a total kept by subtraction ended a hair below zero (`inheritedSum`).
Detail: `docs/architecture/engine.md`, "Withdrawal timing", and `docs/architecture/inherited-accounts.md`.

## The Roth IRA income limit and the backdoor for a Roth contribution (2026-12-25; US V307)

A partner whose IRA type was Roth put the whole contribution in at any income. Now the 2026 income limit applies (IRC 408A(c)(3),
Notice 2025-67), and the existing backdoor box works for either IRA type; there is no second pro rata calculation.
- *Owner's choices*: with the box off the money over the limit stays in ordinary savings (not an after-tax traditional IRA), and an
  older save opens with the limit applied, the box left as saved, and a line under the IRA type that says so.
- *The width is not indexed*: only the start of the range rises with inflation; the $15,000 / $10,000 is in the statute.
- *A couple can cross the limit late*: Social Security and the gains of the bond build count, so $187,000 of pay can go over in a last
  working year.
Detail: `docs/architecture/us-accounts.md` and `us-federal-tax.md`, "The Roth IRA income limit".

## The page that froze on a part-year retirement age (2026-12-27; US V315, Canada V169)

A plan with a retirement age such as 60.5 that no later retirement fixed never finished loading, and since the plan is autosaved it could not be reopened.
- *Cause*: `retireShiftRange` returned fractional bounds (70 - 60.5 = 9.5). `firstTrueSteps` then bisected between 9 and 10.5, whose floored midpoint is 9 again,
  for ever; shift 9 was already known, so nothing was yielded either and the job's time slices could not stop it.
- *Fix*: whole shifts only, in both functions. Whole retirement ages give the same bounds, tests and sentences as before.
- *Also wrong before*: a fractional lower bound let the scan test one year too early (58 today, retiring at 60.5: "Comfortable from 57.5"), the fallback delay
  could read "Retire 4.5 years later", and 60.1 could read "Retire 4.999999999999993 years later" (`shiftAge`).
- *Testing an endless loop*: a cap on a generator's steps misses a loop that yields nothing; `tests/unit/helpers/endless-loop.js` watches the map it reads.
Detail: `docs/architecture/inputs-and-ui.md` (the moves card and the goal answers).

## Contributions as people know them, a rough benefit and the retired age (2026-12-28; US V326, Canada V180)

- *Contributions*: "Part of it" in the setup asked for a share of the maximum, so 10% typed from a payslip at $85,000 saved $2,450 instead of $8,500. It is now
  a percent of pay (401(k), RRSP) or dollars a year (IRA), held to the limit. Old plans keep the share: 1,200 random plans gave the same
  rows, history and seeds before and after.
- *Choices*: a percent of pay runs on into the catch-up by itself; a self-employed partner's is a percent of the profit; IRA dollars are today's
  dollars; an RRSP percent never reaches unused room (the catch-up amount does).
- *The retired age*: 62 typed as the retirement age at 68 was stored as typed and read "Retiring at 62"; the load raised it to 68. Only an edit of
  the age ran the clamp, never an edit of the retirement age. Both do now, the box says why, and the verdict, summaries, scenarios and
  report say "Retired now". Past 70 the clamp gave 70 where the load gives the age; it now gives the age.
Detail: `docs/architecture/inputs-and-ui.md` (the setup record), `us-accounts.md`, `canada-accounts.md`, `us-social-security.md`.

## A first-time user's budget (2026-12-28; US V328, Canada V181)

Five fixes after a review of the built pages as a new user. No projection of an old plan changed. Built from the owner's list; items 4, 5, 7 and 8 of it are not built.
- *Leftover pay*: the page said the projection assumes you "keep saving what you entered", while it also invests whatever pay is left over. A
  single person with $85,000 of pay and $30,000 of spending puts in about $10,000 a year more than they typed. The verdict now says how much,
  from the run's own row, and says a shortfall as plainly.
- *A month's figure in a yearly box*: $3,500 read as Comfortable with a huge margin. The monthly amount is shown and a warning comes under a tenth of the
  pay and $15,000. Both lines are the planner's own.
- *A tap that did nothing*: typing in Roth IRA and tapping "None in the ones left blank" shows the Roth basis row on leaving the box, which moved the button
  59 to 100 px between press and release. Fixed for every button in the setup.
- *Questions without pay*: no retirement age and no yearly saving asked. The unasked retirement age is the age now: with the slider's 55 a partner without pay
  counted as working and the plan gave them an employer's health cover. So such a new plan can show higher health costs than when 55 was typed.
Detail: `docs/architecture/inputs-and-ui.md` (the setup record; the yearly budget).

## A rough benefit from the best earning years, and one person's CSV (2026-12-28; US V331, Canada V184)

- *Best earning years (US)*: the rough Social Security estimate knew only today's pay: nothing for somebody retired, and far too little for somebody on a
  smaller income after a career. Two boxes now ask for the typical pay of the best earning years and the age they ended; the plan's pay counts after
  them. They serve the button only and are not stored, so no plan, seed or fingerprint changes. Owner: side income can be somebody's main job, so
  neither "retired" nor "main job" is the question; when to claim is a separate one.
- *CSV*: a single person's file had seven columns too many: six blank ones for Partner B (two in Canada) and "Any partner working", the same as
  "Working". They are left out (US 67 columns to 60, Canada 57 to 54). A couple's file is unchanged.
Detail: `docs/architecture/us-social-security.md` (the rough estimate), `inputs-and-ui.md` (CSV export).

## The nest egg beside the verdict, and a plan that spends the home (2026-12-28; US V332, Canada V185)

Wording only; no projection result changed. From a first-time user's review, the wording approved by the owner before it was built.
- *The nest egg*: "Comfortable" beside "At retirement $1.3M" and "Nest egg target $1.7M" read as a contradiction. The figure is the first retired year's costs
  times 25 plus debts, and leaves out Social Security, CPP, OAS, pensions, other income and income tax, all of which the verdict counts. It stays on the first screen,
  titled a rule of thumb, and says what it leaves out.
- *"Estimated early retirement age"* was never the first age the projection lasts (the help said so): it is the age a run that never stops working
  reaches that same figure. Renamed for what it is, and hidden once nobody works (a comfortable retired 63-year-old read "Age 88").
- *The home*: a plan whose savings ended at 65 read "your money lasts through age 100 ... you could spend $1K more a year". It now leads with the savings
  running out and gives the cut that keeps the home; the room, which would come out of the home too, is not offered.
- *The word stays Tight* (owner): Short would reverse the choice of 2026-12-25 and reach the moves, the goal and survivor answers and plans that need the home only
  in the last years.
Detail: `docs/architecture/inputs-and-ui.md` (the plan verdict; the tiles).

## Medicaid's work rule can be met with income (US V335, 2026-12-29)

Found by the validation rerun on the 2027 amounts (`docs/validation/2026-12-29-rerun-2027.md`, finding 1). Since Batch 7O the planner took a retired adult without a child
of 13 or younger to fail the 2027 rule, because it was unclear whether investment income counts. 42 CFR 435.552(f)(2) (91 FR, June 3, 2026, document 2026-11094) settles
it: the household's MAGI-based income, earned or not, at $580 a month.
- Now a MAGI of $6,960 a year meets it (`medicaidWorkIncome`); under it, without a young child, the full premium stays. The amount is not indexed.
- The cliff plan has a new line there, crossed from below. Example (single, 60, Washington, $12,000 premium, spending from basis): the plan takes $6,961 from the
  traditional account at 60 and 61 and pays nothing instead of $12,000 a year. At 55 with Roth money only, conversions do the same.
- Many low-MAGI early retirees in expansion states are now planned onto Medicaid by default, as they were for 2026. The plan's line says at which ages and how to turn it off.
- Tests that needed a full premium under the Medicaid line decline Medicaid instead: the same cost from 2027.
Detail: `docs/architecture/us-health.md`.

## New Jersey, Vermont, Virginia, Louisiana and the room as typed in (US V336, 2026-12-29)

From the validation work (`docs/validation/2026-12-28-state-tax-official-pages.md` and `2026-12-29-rerun-2027.md`, findings 2 and 3). All forms were opened on the states' sites on 2026-12-29.
- New Jersey: the unused retirement exclusion covers other income from 62 with at most $3,000 of pay; between $100,000 and $150,000 the share is of the whole pension, with no cap first.
- Vermont: 2026 amounts; no $10,000 off every pension (it is for government pensions outside Social Security); $5,000 of long-term gain free, to 40% of federal taxable income.
- Virginia: the spouse tax adjustment (at most $259) and the $800 exemption at 65. Louisiana: $12,838 / $25,676 (RIB 26-019).
- Against PolicyEngine, households of 24 within $5, before and after (2026): NJ 15 and 16 (24 with Medicare premiums), VT 0 and 24, VA 8 and 24. All 960: 692 and 733.
- Spending room: the search holds the plan on screen, but typing the amount makes the planner choose a new one. In one of 164 households that plan ran out in its last year at the shown
  $56,000. The guidance job now checks the shown amount under its own plan and lowers it (to $55,000, the next amount the card can show). It costs one plan search, so it is in the background job, not in `render()`.

## A couple's unused credits, Manitoba's credits and Ontario's minimum tax (Canada V187, 2026-12-29)

From the validation work (`docs/validation/2026-12-29-canada-tax-check.md`): 960 returns against TaxTips' calculators, 762 within $5 before and 844 after.
- The federal and provincial age and pension amounts one spouse cannot use go to the other (Schedules 2 and S2, all ten read). Up to $1,244 a year. Quebec's own transfer waits for its page.
- Manitoba: the family tax benefit (MB428-A) and the personal tax credit (MB479), missing until now, though the notes said its forms had no low-income reduction.
- Ontario's 2026 low-income reduction is 300 and 554 (it held 2025's 294 and 544); New Brunswick's is 818 over 22,358 (802 over 21,920 was 2025's), so its 2027 estimate moves too.
- Ontario's surtax applies to the minimum tax's share (Worksheet ON428, line 72), $3,223 on a $900,000 gain with $20,000 of other income; in every province a carryover comes off before the surtax and the low-income reductions.
- The pension split search used a plain ternary search under 65 and could miss the best split by up to about $360 a year (it did before this change too). It now scans a grid at every age.
Detail: `docs/architecture/canada-tax.md`.

## A partial OAS, the Canada Workers Benefit and the GIS of a worker (Canada V188, 2026-12-29)

From `docs/validation/2026-12-29-canada-benefits-check.md`, five gaps:
- The GIS now makes up a partial OAS: $4,575 a year for a person with 20 years in Canada (2026). The rule is worked out from ESDC's income limits, which fit it.
- The Canada Workers Benefit is new (2026: $1,665 alone, $2,869 for a family), with Alberta's and Quebec's versions. Quebec's four maxima of 2025 are its rate on pay up to the threshold of
  the Quebec work premium, to the cent, so the thresholds of 2026 and 2027 give the later ones; its income limits are raised in proportion.
- CPP and EI contributions no longer count as income for the GIS (up to about $740 a year for a worker with $25,000 of pay), and the work exemption is taken from the pay before RRSP contributions.
- The GIS tables of January 2027 (within $18 a year of every row) and the OAS of $765.55, also the field's new default. Ontario's sales tax credit: the limit of $37,273 for a couple with a partner of 64 or older.
Detail: `docs/architecture/canada-benefits.md`.

## What stays Comfortable, and Canada's bond reserve defaults (US V340 / Canada V196, 2026-12-30)

- The verdict of a Comfortable plan leads with the spending that keeps it Comfortable once typed in (margin, home, history and, in the US, that spending's own plan), then the most the money lasts with.
- A new Canadian plan starts with 4 years in bonds moved to stocks over 5, a 10% trigger and a 20% cap; it was 5 years for life. Over 6,128 past-market runs of 96 made-up households: 721 failures before, 231 now, 280 with no bonds.
- Measurement and rule: `docs/superpowers/specs/2026-12-30-comfortable-spending-and-canada-bonds-design.md`.

## Rhode Island's and Colorado's deductions at high incomes (US V346, 2026-12-31)

- Rhode Island: the standard deduction and every exemption lose a fifth for each $7,450, or part of it, of state income over $261,000 (2027: $7,700 over $269,550). Up to $1,971 a year was missing (2026).
- Colorado: with federal income over $300,000 at most $1,000 of the federal deduction ($2,000 joint), from 2026, not indexed. Up to $1,474 was missing.
- Against PolicyEngine, the 24 households of each state: 18 and 21 within $5 before, 24 and 24 now (2026). All 960: 733 and 742.
Detail: `docs/architecture/us-state-tax.md`.

## The pension split chosen with the year's own tax (Canada V211, 2027-01-02)

- The solver had its own copy of a couple's tax and missed Quebec's health contributions, the dividend credit, the home buyers' amount, the family reductions, Ontario's care-at-home credit and the minimum tax. It now prices each transfer with `incomeTaxCA`.
- Each year's split against the best of 201, mean (worst), before and now: Quebec $23.53 ($819) and $0.01 ($3), Ontario $12.03 ($610) and $0.01 ($3), low-income Ontario $35.77 ($1,280) and $0.01 ($5), British Columbia $5.14 ($203) and $0.
- After-tax estate, mean a couple: Quebec +$251, Ontario +$112, Manitoba +$30, New Brunswick +$48, British Columbia +$1, low-income Ontario +$809. A few end lower (at most $4,532), because the meltdown is sized from the first split and income lines and guardrails answer to it.
- Where several transfers cost the same, rounding used to pick one; now the one nearest no transfer is kept. The plan search takes as long as before.
Detail: `docs/architecture/canada-tax.md`.

## The help's "not checked yet" marks, checked (Canada V213 for two words on the page, 2027-01-02)

- 32 marks became 4. The rest have a check in the register of `docs/validation/README.md`, and what a check leaves out shows as "What this check leaves out" (`limit` on a formula), not as a gap.
- No yearly figure was wrong in ordinary plans. Three small errors were found, and corrected in US V355 and Canada V214: `AMT_PROVINCE_RATE` had 2025's shares for BC and NL (their laws: lowest provincial rate / 14% = 0.400 and 0.621), `afterTaxEstate` (Canada) left out the OAS paid back on the last return (about $5,000 too much left; now `estate.lastOas`), and a tested change of the tax rates (`fedRateChangePct`) without the gains' rates could overtax large gains (up to $8,816 with the rates halved; now `regularTax`'s cap and `amtTax`'s `gainScale`).
- The help's bond examples now use the 20% cap of a new plan, and about 45 sentences of the help that no longer fitted the planner were corrected.
Detail: `docs/validation/2027-01-02-help-not-checked-marks.md`, `docs/architecture/help.md`.
