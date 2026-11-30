# PR 3: spending bands in the cash-flow chart, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The cash-flow chart's single "Spending" amount is split into five bands (Housing, Healthcare, Loans, Everyday
spending, Other expenses): stacked segments in the In / out style, a breakdown under the Spending line's total in the Bars + lines
tooltip. Simple is unchanged.

**Architecture:** The five bands are row facts, not a new computation: `spendingBands(row)` in
`src/shared/core/format/cash-flow-parts.js` reads the seven terms both `runProjection`s add into `row.expenses`
(`baseSpend + healthcare + ltc + housing + loanPayment + extraExpense + lumpExpense`, US `run-projection.js:1466` and the forced
pass's `expenses -= refund` / `healthcare = realizedCost` at :2088-2093; Canada `run-projection.js:248`), and `cashFlowParts`
returns them as `spendingBands`. The chart draws from them (cheap: no context, no list recompute per row per render). The tooltip's
per-band item names (each loan, each extra / one-time expense, the active tier's name) come from the Sankey's own split,
`sankeyColumns(ctx, row)`, for the one hovered row only, through a new country function `spendingBandItems(row)` beside
`computeSankeyFlow` (same context) and a new seam facade.

**Tech Stack:** plain ESM in `src/`, Vitest (`tests/unit/`), Playwright (`test_cash_flow_chart.js`).

**Spec:** `docs/superpowers/specs/2026-11-29-feedback-batch-design.md`, piece 2. Order:
`docs/superpowers/plans/2026-11-29-feedback-and-assets-index.md`, row 3.

## Global Constraints

- Stacked on PR 2b (#134, `claude/pr-133-followup-9e93d3`, head b95135af): this branch (`claude/pr3-spending-bands`) starts from
  that head. Open the PR against `claude/pr-133-followup-9e93d3` while #134 is open; retarget to `main` once it merges (rebase if
  #134 changes first).
- **No engine change.** `runProjection`, the row shape and every number the engine writes stay as they are. `sankeyColumns` gains
  one returned field (below) and nothing else. So `npm test`'s golden and snapshot checks must not move a single entry; any moved
  entry is a bug: stop and report it.
- **Deviation from the spec, on purpose: payroll health premiums are not in the Healthcare band.** The spec lists Healthcare as
  "healthcare + payroll premiums + long-term care" (the Sankey's Essentials items). But the cash-flow chart's money in is wages net
  of the premiums (`cashFlowParts`' `income` is `row.wages`, while `sankeyColumns`' earned figure adds `row.payrollPremiums` back,
  `sankey-columns.js` US :103), and its money out is `row.expenses`, which never includes them. Adding them to a band would break
  the chart's money in = money out within $1 (`tests/unit/*/cash-flow-balance.test.js`). The Healthcare band is
  `row.healthcare + row.ltc`. State this in the PR body.
- `spendingBands` sums to `row.expenses` (Vitest, |sum − expenses| < 0.005 per row: floating addition order differs).
- The `spending` part of `cashFlowParts().out` stays (the total; the cash-flow table, the CSV, the print report, the tooltip test
  and `expectedItems` read it). The bands are an addition, never a replacement in the parts.
- The band threshold is the chart's one threshold: a band under one display dollar is not drawn, not in the legend and not in the
  tooltip (`counts`).
- Band order everywhere (stack from the axis down, legend, tooltip): Housing, Healthcare, Loans, Everyday spending, Other expenses.
- Labels and colors of the bands are shared literals in `charts.js` (`SPENDING_BAND_LABELS`, `SPENDING_BAND_COLORS`): the text
  is the same in both countries.
- The tooltip's band lines use their own class `cf-band` (never `cf-item`): `test_cash_flow_chart.js`' `readTooltip` /
  `expectedItems` match every `.cf-item` key to the parts, and a band is not a part.
- CLAUDE.md UI rules: line-1 purpose comments, a new name in shared UI code through a seam facade in both countries,
  `npm run analyze` after adding an export or a module, the money formatting helpers (`money`, `displayValue`).
- Vitest rules of CLAUDE.md: through `world()`, exact comparisons (a written-out tolerance for the float sum), a count in
  `afterAll`, expected values from the row itself (never a literal copied from an engine run).
- Never commit the owner's scenario file or its figures (public repo).
- Badges: US V212 → V213, Canada V100 → V101 (or the next free numbers when this lands).

## Review Focus

- The band identity: the seven terms and only them; the US forced-pass refund lowers `healthcare` and `expenses` together, so the
  identity holds there (the Vitest covers a forced year).
- The death-year loan payoff: `row.loanPayment` carries it (the Sankey's loan items already reconcile against it), so the Loans
  band includes it in the death year; the tooltip's loan items show the same value.
- The In / out stack and its hatch: the reinvested hatch is drawn at `-(outTotal − reinvested) .. -outTotal`, which only stays
  right if the bands' display values sum to the display `spending` they replace. They can differ by under a dollar per band
  dropped by `counts`; Task 3 draws the bands in place of `spending` and computes the stack from the drawn items, so the hatch
  must use the drawn total (see Task 3, step 3).

---

## Task 1: `spendingBands` in `cashFlowParts`, the Sankey's unfolded spending items (both planners)

**Files:**
- Modify: `src/shared/core/format/cash-flow-parts.js`
- Modify: `src/us/core/income/sankey-columns.js`, `src/canada/core/income/sankey-columns.js`
- Create: `tests/unit/us/spending-bands.test.js`, `tests/unit/canada/spending-bands.test.js`

- [ ] **Step 1: Write the failing tests.** One file per country, same shape (`world()`, `engine(w)`, `makeCounter`, `afterAll`
  count). Scenarios (each asserts its feature is non-zero in at least one row, so none passes vacuously):
  1. **lists:** two loans (one ending mid-run), a spending tier (named), an extra expense and a lump expense, LTC on, a rent-then-buy
     home purchase (US `futureBuy` / Canada equivalent field names: read `defaults` in each country's `core/inputs/defaults.js` and
     an existing list fixture, e.g. `tests/unit/*/sankey-columns.test.js`' household, and reuse it).
  2. **survivor mid-loan:** the survivor on, the death year inside a loan's term (the death-year payoff year: assert that row's
     Loans band equals `row.loanPayment` and that it is larger than the scheduled payment the year before).
  3. **US only, forced pass:** the `forced` household of `tests/unit/us/cash-flow-balance.test.js` (copy its patch, including the
     `withdrawalTiming: 'end'` pin, and its trace setup at :149-159; say so in a comment). Assert at least one year `k` with
     `trace[k].forcedPass && trace[k].forcedRefund > 0`, so the identity is checked on a year the refund happened.
  In scenario 2, give the loan a remaining balance larger than one year's payment, so the death-year row's `row.loanPayment` (the
  payoff) is larger than the scheduled payment the year before (assert that; the band equal to `row.loanPayment` is true by
  definition and is pinned once below).
  For every row of the planned run (`e.simulate().rows`, read only):
  - `bands = cashFlowParts(row, null).spendingBands`; keys in order
    `['housing', 'healthcare', 'loans', 'everyday', 'other']` (`toStrictEqual` on `bands.map((b) => b.key)`, once per scenario).
  - `Math.abs(sum(bands) - row.expenses) < 0.005` → `toBe(true)` with a message naming the year.
  - each band ≥ 0 (`b.value >= 0` → `toBe(true)`).
  - `healthcare` band `toBe(row.healthcare + row.ltc)`, `loans` `toBe(row.loanPayment)`, `other`
    `toBe(row.extraExpense + row.lumpExpense)` (exact: the same addition the function does; this pins the definition).
  - `sankeyColumns(ctx, row)` (`ctx` from `w.ctx()` built after the last `setState`): `issues` is `[]` for every row, and its new
    `spendItems.loans` values sum to the Loans band within 0.005, `spendItems.other` to the Other band within 0.005 (step 4).
    If a reconcile issue appears, that is a bug in `src/`: report it, do not fix `sankey-columns.js` in this commit (CLAUDE.md
    Vitest rule 7).
  Set `NEW_COUNT` after the first green run and state the count in the commit message.

- [ ] **Step 2: Run them; they fail** (`npx vitest run tests/unit/us/spending-bands.test.js tests/unit/canada/spending-bands.test.js`):
  `spendingBands` is undefined.

- [ ] **Step 3: Add `spendingBands`.** In `cash-flow-parts.js`, a named export used by `cashFlowParts`:

```js
// The year's spending (row.expenses) in the cash-flow chart's five bands: the seven terms runProjection adds into it. Payroll
// health premiums are not a band: the chart's money in is wages net of them, and row.expenses never holds them.
export function spendingBands(row) {
  return [
    { key: 'housing', value: row.housing },
    { key: 'healthcare', value: row.healthcare + row.ltc },
    { key: 'loans', value: row.loanPayment },
    { key: 'everyday', value: row.baseSpend },
    { key: 'other', value: row.extraExpense + row.lumpExpense },
  ];
}
```

  and in `cashFlowParts`' returned object, after `out: outParts,`: `spendingBands: spendingBands(row),`. Check both countries' row
  literals carry all seven fields (`housing`, `healthcare`, `ltc`, `loanPayment`, `baseSpend`, `extraExpense`, `lumpExpense`; US
  `run-projection.js` ~3050-3100, Canada ~370-420); if a field is missing on any row kind (a working year, a survivor year), stop
  and report it rather than defaulting it.

- [ ] **Step 4: `spendItems` in both `sankeyColumns`.** Add to the returned object (both countries):
  `spendItems: { loans: loanItems.filter((it) => it.value > 0), other: extraItems.filter((it) => it.value > 0) }` — the loan items
  as built (before the Essentials reconcile and fold) and the extra / one-time items after their reconcile (an "Other extra &
  one-time" rest item, or the one group item on an excess, is kept: it is what the Sankey shows), unfolded. Update the function's
  comment block to name the field ("the tooltip of the cash-flow chart's Loans and Other expenses bands reads them"). Nothing else
  in `sankeyColumns` changes.

- [ ] **Step 5: Run the new tests and the neighbors; they pass.** `npx vitest run tests/unit/us/spending-bands.test.js
  tests/unit/canada/spending-bands.test.js tests/unit/us/cash-flow-balance.test.js tests/unit/canada/cash-flow-balance.test.js
  tests/unit/us/sankey-columns.test.js tests/unit/canada/sankey-columns.test.js tests/unit/shared/cash-flow-parts.test.js`, then
  each new file alone with `--sequence.shuffle`.

- [ ] **Step 6: `npm run analyze`** (a new export) **and commit:** "Cash-flow parts: spendingBands (the year's spending in five
  bands), sankeyColumns' unfolded loan and extra items; Vitest, N checks per planner".

## Task 2: the band labels, colors and the tooltip's item source (both planners)

**Files:**
- Modify: `src/shared/core/format/charts.js` (colors and labels)
- Modify: `src/us/ui/charts/compute-sankey-flow.js`, `src/canada/ui/charts/compute-sankey-flow.js` (`spendingBandItems`)
- Create: `src/us/ui/seam-spendingBandItems.js`, `src/canada/ui/seam-spendingBandItems.js`

- [ ] **Step 1: Colors.** In `charts.js`, after `CASH_FLOW_COLORS`, a literal export (no load-time comment needed: a literal):

```js
  // The cash-flow chart's spending bands: shades of the spending slate (CASH_FLOW_COLORS.spending is the middle one), dark to
  // light from the axis, so Spending still reads as one block; the 1 px gaps between segments and the legend name each band.
  export const SPENDING_BAND_COLORS = {
    housing: { light: '#3d4a5c', dark: '#5d6e84' },
    healthcare: { light: '#4e5d73', dark: '#71839a' },
    loans: { light: '#5f6f86', dark: '#8497ad' },
    everyday: { light: '#7a899e', dark: '#9dadc0' },
    other: { light: '#97a4b6', dark: '#b8c4d2' },
  };
```

  Check each band's color differs from every other `CASH_FLOW_COLORS` value in its theme (the UI test counts pixels of a swatch's
  exact color: two keys sharing a color would make the count meaningless). `loans` equals `spending` by design: Spending is no
  longer drawn in In / out (Task 3), and Bars draws no spending segment, so no pixel count can confuse them; note this in the
  comment.

- [ ] **Step 2: Labels.** The text is the same in both countries, so one shared literal beside the colors in `charts.js`:
  `export const SPENDING_BAND_LABELS = { housing: 'Housing', healthcare: 'Healthcare', loans: 'Loans', everyday: 'Everyday
  spending', other: 'Other expenses' };` (the spec's names; the country `CASH_FLOW_LABELS` files are not touched).

- [ ] **Step 3: `spendingBandItems(row)`.** In each country's `compute-sankey-flow.js`, a second export using the same context as
  `computeSankeyFlow` (US `storeContext({ withPlan: false })`, Canada `storeContext()`; build it once into a local `const` per
  call, matching the existing line):

```js
  // The tooltip's items under the cash-flow chart's spending bands, for one row (raw nominal dollars, the Sankey's own split):
  // the Healthcare band's two parts, each loan, each extra / one-time expense, and the active spending tier's name (or null).
  export function spendingBandItems(row) {
    const cols = sankeyColumns(storeContext(/* as computeSankeyFlow */), row),
      everyday = cols.out.find((g) => g.key === 'everyday');
    return {
      healthcare: [
        { key: 'healthcare', label: 'Healthcare', value: row.healthcare },
        { key: 'ltc', label: 'Long-term care', value: row.ltc },
      ],
      loans: cols.spendItems.loans,
      other: cols.spendItems.other,
      tier: everyday?.items[0]?.sub ?? null,
    };
  }
```

  Update the module's line-1 purpose comment to cover both exports (e.g. "Works out the cash-flow diagram's five columns for one
  year, and the cash-flow chart tooltip's spending-band items"). Add the facades (one line each, as `seam-computeSankeyFlow.js`):
  `export { spendingBandItems } from './charts/compute-sankey-flow.js';`.

- [ ] **Step 4: `npm run analyze`, `npm run build`** (esbuild resolves the seams), `node tests/closure_names.js`,
  `node tests/ui_cycles.js`, `node tests/module_names.js`. **Commit:** "Cash-flow chart: band colors, labels and the tooltip's
  item source (spendingBandItems, both planners)".

## Task 3: draw the bands, legend and tooltip (shared chart)

**Files:**
- Modify: `src/shared/ui/charts/cash-flow-chart.js`

- [ ] **Step 1: Imports and helpers.** Import `SPENDING_BAND_COLORS` and `SPENDING_BAND_LABELS` from
  `../../core/format/charts.js` (extend the existing import), `foldItems` from `../../core/format/sankey-fold.js` and
  `spendingBandItems` from `#country/ui/seam-spendingBandItems`. Add:

```js
  const bandColor = (key) => SPENDING_BAND_COLORS[key][isDarkTheme() ? 'dark' : 'light'];
  const BAND = 'band:';
  // A drawn out item's color: a band's shade, else its part's color.
  const outColor = (key) => (key.startsWith(BAND) ? bandColor(key.slice(BAND.length)) : colorOf(key));
```

- [ ] **Step 2: `displayRow`.** Add, after `outItems`:
  - `bands`: `parts.spendingBands.map((b) => ({ key: b.key, value: dv(b.value) })).filter((b) => counts(b.value))`.
  - `outDrawn`: the In / out stack's list, built once: for each key of `OUT_ORDER`, `spending` becomes the bands
    (`{ key: BAND + b.key, value }` each) when `bands.length`, else the `spending` out item itself when it counts (every band under
    a dollar with the total at or over one: no money vanishes from the stack); every other key is its out item as today.
  - `drawnOut`: `sum(outDrawn)`.
  Return all three. Nothing else changes (`spending`, `spendPlus`, `outTotal` keep the total: the Bars line, the Simple line and
  the axis scale are unchanged).

- [ ] **Step 3: In / out drawing.** The out stack is `stack(i, d.outDrawn, -1, outColor)`; the reinvested hatch's top is the
  drawn sum: `hatch(i, -(d.drawnOut - d.reinvested), -d.drawnOut)`. The axis scale (`downMax`) keeps `d.outTotal` (the difference
  is under a few dollars; the scale has an 8% headroom).

- [ ] **Step 4: Legend.** In `buildLegend`, the In / out branch's out keys come from `d.outDrawn` (not `d.outItems`): `seen`
  gets each drawn key. The out half of the legend is, in order: for each `OUT_ORDER` key, if it is `spending`, each band key seen
  (`BAND + k`, in the band order) as `item(sq(bandColor(k)), SPENDING_BAND_LABELS[k])`, then `spending` if seen; every other key
  as today (`addKey`). No drop rule is needed. Bars and Simple legends are unchanged.

- [ ] **Step 5: Tooltip.** In `tooltipHtml`, a helper `bandLines(d, items, withSwatch, narrow)` returns the band lines under the
  Spending item: for each band of `d.bands` in order, a `<div class="cf-band" data-key="band:<key>" data-value="<value>"
  style="margin-left:16px">` with the swatch (In / out: `sw(bandColor(key))` with a light ring,
  `box-shadow:0 0 0 1px rgba(255,255,255,.35)`, since the tooltip's background is dark in both themes; Bars: none), the label
  (`SPENDING_BAND_LABELS`) and `<b>${money(value)}</b>`, then, unless `narrow`, at most one `sub(...)` line naming its items, each
  item through `dv` and `counts`:
  - healthcare: both parts when both count ("Healthcare $X · Long-term care $Y"), else no sub line.
  - loans and other: the counted items, folded with `foldItems(items, 5)` (the Sankey's own fold: four largest and "Other (n
    items)"), joined `label $X · label $Y`; no sub line when there is a single item whose label equals the band's label or is the
    Sankey group's own label ("Extra & one-time", the excess-reconcile item).
  - everyday: the tier name when not null, e.g. "Go-go years".
  - housing: no sub line.
  Escape every label (`esc`). `narrow` is the canvas's shown width under 520 px (the mobile chart is 290 px tall,
  `styles.css:245`: twenty lines would spill over the legend), read in `handleMove` and passed through `tooltipHtml`.
  **The items:** `spendingBandItems(row)` runs `sankeyColumns` (a fresh `storeContext`, every loan's schedule), so it is cached in
  the module: `let bandItemsCache = null` holding `{ rows, i, items }`; `tooltipHtml` reuses it when `rows` and `i` are the ones
  cached, else calls `spendingBandItems(rows[i])` (only when `d.bands.length`) and stores it. `renderCashFlowChart` sets the cache
  to null (new rows). The hover rebuilds the tooltip on every mouse move, so without the cache this would run at mouse-move rate.
  In In / out, the `spending` item stays (`cf-item`, key `spending`, its total) but its swatch becomes `sw('transparent')` (no
  Spending segment is drawn any more, and the Loans shade equals the old spending color), followed by
  `bandLines(d, items, true, narrow)`; in Bars, after the `spending` item, `bandLines(d, items, false, narrow)`. Simple: unchanged.

- [ ] **Step 6: Build and look at it.** `npm run build`, open `dist/Planner_US.html` and `dist/Planner_Canada.html` in the browser
  pane, load a household with loans, a tier, an extra expense and LTC (e.g. `__test_replaceState` with the Task 1 scenario 1
  patch), the Cash flow view, In / out and Bars + lines, both themes. Criteria, each written down in the task report: the five
  shades stack under the axis in the band order and each is readable on the card (the lightest against the white card, the
  darkest against the dark card) and told apart from its neighbor; the legend names them; the tooltip lists them with their items
  and every band swatch is visible on the tooltip's dark background. If a shade fails, adjust `SPENDING_BAND_COLORS` (keep it a
  dark-to-light slate run, every value distinct from every `CASH_FLOW_COLORS` value in its theme) and say which. Check 390×844: no
  sideways scroll, the In / out tooltip has no sub lines and stays inside `.chart-wrap`. Fix what is wrong before committing. **Commit:** "Cash-flow chart: spending in five bands (In / out stack, legend; tooltip breakdown in
  In / out and Bars + lines)".

## Task 4: the UI test, the test hook, docs and badges

**Files:**
- Modify: `src/shared/ui/install-test-hooks.js` (`__test_cashFlowParts` display gets `spendingBands`)
- Modify: `test_cash_flow_chart.js`
- Modify: `README.md`, `docs/architecture/inputs-and-ui.md`, `docs/architecture/module-system.md`, `docs/architecture/test-inventory.md`,
  `docs/superpowers/plans/2026-11-29-feedback-and-assets-index.md` (row 3's plan link), `src/us/index.html`,
  `src/canada/index.html` (badges)

- [ ] **Step 1: The hook.** In `__test_cashFlowParts`' `display`, add
  `spendingBands: raw.spendingBands.map((b) => ({ key: b.key, value: dv(b.value) }))`; extend its comment.

- [ ] **Step 2: The UI test.** A new `bandsRun(browser, file)` in `test_cash_flow_chart.js`, run for both files like the others:
  a household with a loan, a tier (named), an extra expense and LTC (US: the fixture couple plus those lists; Canada: `CA_COUPLE`
  plus them; set through `setPlan`). Then:
  - In / out: the legend contains "Housing", "Loans", "Everyday spending", "Other expenses" (each band present in the scenario)
    and not the word "Spending" as its own entry (match the legend items' texts, not a substring: "Everyday spending" contains
    it); the canvas has > 300 pixels of the Loans band's swatch color (the existing pixel count, on that swatch).
  - In / out tooltip at a retired bar with all bands counted: the `.cf-band` keys are the counted bands of
    `__test_cashFlowParts(i).display.spendingBands` in order, each `data-value` equal to the hook's value; the Loans line's sub
    names the loan; the Everyday line's sub is the tier name; the existing `.cf-item` checks still pass (bands are not `.cf-item`).
  - Bars + lines tooltip at the same bar: the same `.cf-band` keys and values, no swatch inside them; the legend unchanged
    ("Spending", "Spending + taxes").
  - Simple: no `.cf-band` in the tooltip.
  - At 390×844 (the mobile tab, as the existing Simple-fit check at :228-235 does): the In / out tooltip at that bar has its
    `.cf-band` lines but no `.cf-sub` under them, and its bottom is at or above `.chart-wrap`'s bottom.
  - No page errors. Keep it fast: locator waits, no fixed sleeps.
  Run `npm run build` then `node test_cash_flow_chart.js`.

- [ ] **Step 3: Docs.** README line 82 (the Cash flow chart bullet): In / out splits spending into housing, healthcare, loans,
  everyday spending and other expenses; the tooltip lists them (and each loan and expense) in In / out and Bars + lines.
  `inputs-and-ui.md` (the cash-flow chart section, ~:228-240): `spendingBands`, the band order and colors, the premiums deviation
  (one sentence), `spendingBandItems` through its seam and its per-bar cache, `.cf-band` vs `.cf-item`, and that during the
  light render's debounce a hover can pair the new state's item names with the old rows (harmless: it settles at the render).
  `module-system.md` (:121-122): the seam count 31 → 32 and `spendingBandItems` in the `ui/` list. A rent-then-buy buy year's
  Housing band holds the purchase cash with no sub line (left as is: the Sankey shows it the same way). `test-inventory.md`: the two new Vitest files
  and the extended UI script. The index's row 3: link this plan. Badges US V213, Canada V101.

- [ ] **Step 4: Full check.** `npm test` (no snapshot or golden entry may move: Global Constraints), then
  `node tests/ui_scripts.js test_cash_flow_chart.js test_sankey*.js` (the Sankey reads `sankeyColumns`; list the actual
  `test_sankey*` names with `ls`). **Commit:** "PR 3: cash-flow chart spending bands test, docs, badges V213/V101".
