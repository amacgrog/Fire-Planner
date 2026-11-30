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
  3. **US only, forced pass:** the `forced` household of `tests/unit/us/cash-flow-balance.test.js` (copy its patch; say so in a
     comment). Assert at least one row with `row.healthcare > 0`.
  For every row of the planned run (`e.simulate().rows`, read only):
  - `bands = cashFlowParts(row, null).spendingBands`; keys in order
    `['housing', 'healthcare', 'loans', 'everyday', 'other']` (`toStrictEqual` on `bands.map((b) => b.key)`, once per scenario).
  - `Math.abs(sum(bands) - row.expenses) < 0.005` → `toBe(true)` with a message naming the year.
  - each band ≥ 0 (`b.value >= 0` → `toBe(true)`).
  - `healthcare` band `toBe(row.healthcare + row.ltc)`, `loans` `toBe(row.loanPayment)`, `other`
    `toBe(row.extraExpense + row.lumpExpense)` (exact: the same addition the function does; this pins the definition).
  - `sankeyColumns(ctx, row)` (`ctx` from `w.ctx()` built after the last `setState`): `issues` is `[]` for every row, and its new
    `spendItems.loans` values sum to the Loans band within 0.005, `spendItems.other` to the Other band within 0.005 (step 4).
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
- Modify: `src/shared/core/format/charts.js` (colors)
- Modify: `src/us/ui/charts/cash-flow-labels.js`, `src/canada/ui/charts/cash-flow-labels.js` (labels)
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

- [ ] **Step 2: Labels.** Add to both `CASH_FLOW_LABELS` (same text in both countries):
  `bandHousing: 'Housing', bandHealthcare: 'Healthcare', bandLoans: 'Loans', bandEveryday: 'Everyday spending',
  bandOther: 'Other expenses'`. The chart maps band key `k` to `CASH_FLOW_LABELS['band' + k[0].toUpperCase() + k.slice(1)]`
  through one helper (Task 3).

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

- [ ] **Step 1: Imports and helpers.** Import `SPENDING_BAND_COLORS` from `../../core/format/charts.js` and `spendingBandItems`
  from `#country/ui/seam-spendingBandItems`. Add:

```js
  const BAND_ORDER = ['housing', 'healthcare', 'loans', 'everyday', 'other'];
  const bandColor = (key) => SPENDING_BAND_COLORS[key][isDarkTheme() ? 'dark' : 'light'];
  const bandLabel = (key) => CASH_FLOW_LABELS['band' + key[0].toUpperCase() + key.slice(1)];
```

- [ ] **Step 2: `displayRow`.** Add `bands`: `parts.spendingBands.map((b) => ({ key: b.key, value: dv(b.value) })).filter((b) =>
  counts(b.value))`, returned beside `spending`. Nothing else in `displayRow` changes (`spending`, `spendPlus`, `outTotal` keep
  the total: the Bars line, the Simple line and the axis scale are unchanged).

- [ ] **Step 3: In / out drawing.** Replace the out-side stack with one built from a drawn list: for each key of `OUT_ORDER`,
  `spending` expands to `d.bands` (each `{ key: 'band:' + b.key, value }`), every other key is its out item as today. Stack that
  list with a color function that reads `bandColor` for a `band:` key and `colorOf` otherwise. The reinvested hatch's top becomes
  the drawn list's sum (`drawnOut`), not `d.outTotal`: `hatch(i, -(drawnOut - d.reinvested), -drawnOut)`. The axis scale
  (`downMax`) keeps `d.outTotal` (the difference is under a few dollars; the scale has an 8% headroom). When `d.bands` is empty
  but `spending` counts (every band under a dollar, the total at or over one: only possible with several bands of cents), draw the
  one `spending` segment as today, so no money vanishes from the stack.

- [ ] **Step 4: Legend.** In `buildLegend`, `seen` records each counted band in In / out (`seen.add('band:' + b.key)` for
  `d.bands`) and drops `spending` there when any band was seen for that row. In the `inout` branch, `OUT_ORDER.forEach` becomes:
  for `spending`, add each `BAND_ORDER` key seen as `item(sq(bandColor(k)), bandLabel(k))`, then `spending` itself only if it was
  seen (the fallback of step 3); every other key as today. Bars and Simple legends are unchanged.

- [ ] **Step 5: Tooltip.** In `tooltipHtml`, a helper `bandLines(d, row, withSwatch)` returns the band lines under the Spending
  item: for each band of `d.bands` in order, a `<div class="cf-band" data-key="band:<key>" data-value="<value>"
  style="margin-left:16px">` with the swatch (In / out: `sw(bandColor(key))`; Bars: none), the label and `<b>${money(value)}</b>`,
  then at most one `sub(...)` line naming its items, built from `spendingBandItems(row)` called **once per tooltip** (only when
  `d.bands.length`), each item through `dv` and `counts`:
  - healthcare: both parts when both count ("Healthcare $X · Long-term care $Y"), else no sub line.
  - loans and other: the counted items, folded with `foldItems(items, 5)` (`../../core/format/sankey-fold.js`, the Sankey's own
    fold: four largest and "Other (n items)"), joined `label $X · label $Y`; no sub line when there is a single item whose label
    equals the band's label.
  - everyday: the tier name when not null (`esc`), e.g. "Go-go years".
  - housing: no sub line.
  Escape every label (`esc`). In In / out, the `spending` item stays as today (`cf-item`, key `spending`, its total) followed by
  `bandLines(d, row, true)`; in Bars, after the `spending` item, `bandLines(d, row, false)`. Simple: unchanged.

- [ ] **Step 6: Build and look at it.** `npm run build`, open `dist/Planner_US.html` and `dist/Planner_Canada.html` in the browser
  pane, load a household with loans, a tier, an extra expense and LTC (e.g. `__test_replaceState` with the Task 1 scenario 1
  patch), the Cash flow view, In / out and Bars + lines: the five shades stack under the axis, the legend names them, the
  tooltip lists them with their items, both themes. Check 390×844: no sideways scroll, the tooltip stays inside the card. Fix what
  is wrong before committing. **Commit:** "Cash-flow chart: spending in five bands (In / out stack, legend; tooltip breakdown in
  In / out and Bars + lines)".

## Task 4: the UI test, the test hook, docs and badges

**Files:**
- Modify: `src/shared/ui/install-test-hooks.js` (`__test_cashFlowParts` display gets `spendingBands`)
- Modify: `test_cash_flow_chart.js`
- Modify: `README.md`, `docs/architecture/inputs-and-ui.md`, `docs/architecture/test-inventory.md`,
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
  - No page errors. Keep it fast: locator waits, no fixed sleeps.
  Run `npm run build` then `node test_cash_flow_chart.js`.

- [ ] **Step 3: Docs.** README line 82 (the Cash flow chart bullet): In / out splits spending into housing, healthcare, loans,
  everyday spending and other expenses; the tooltip lists them (and each loan and expense) in In / out and Bars + lines.
  `inputs-and-ui.md` (the cash-flow chart section, ~:228-240): `spendingBands`, the band order and colors, the premiums deviation
  (one sentence), `spendingBandItems` through its seam, `.cf-band` vs `.cf-item`. `test-inventory.md`: the two new Vitest files
  and the extended UI script. The index's row 3: link this plan. Badges US V213, Canada V101.

- [ ] **Step 4: Full check.** `npm test` (no snapshot or golden entry may move: Global Constraints), then
  `node tests/ui_scripts.js test_cash_flow_chart.js test_sankey*.js` (the Sankey reads `sankeyColumns`; list the actual
  `test_sankey*` names with `ls`). **Commit:** "PR 3: cash-flow chart spending bands test, docs, badges V213/V101".
