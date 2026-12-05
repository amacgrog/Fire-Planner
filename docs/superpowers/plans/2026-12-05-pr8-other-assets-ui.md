# PR 8: Other assets, what a user sees (US)

Spec: [other assets](../specs/2026-11-29-assets-design.md) ("UI", "Left to the builder"). Engine: PR 7
([2026-12-04-pr7-other-assets-engine.md](2026-12-04-pr7-other-assets-engine.md), merged as #140; its "Left out (PR 8)" list and
items (a)-(d) are this PR's). Index: [2026-11-29-feedback-and-assets-index.md](2026-11-29-feedback-and-assets-index.md). Branch
`claude/pr-8-chat-789446` from `main` (3872201e, #141 merged), targets `main`. Badge: US V218. Canada: behaviour unchanged; a few
shared modules and partials change (list-spec hooks Canada never sets, an id-less hidden column, a caption id), so no Canada badge
(PR 5's precedent).

Reviewed by Opus (2026-12-05) against the code; its thirteen findings are folded in below (R1-R13).

**Scope.** The sidebar list and its fields, the group summary, the link between an asset and a loan row (the loan boxes follow the
asset; removing or retyping a loan keeps the link valid), the projection table, CSV and print-report columns, the chart subtitle and
the net-worth caption, the Sankey and cash-flow labels, README and docs, a UI script. No engine change: every number of every plan
is unchanged to the cent (golden and the Vitest engine suites stay as they are; a plan with no asset shows no new column, line or
key). The one intended baseline move is `tests/snapshots/ui_us.json` (decision 17).

## What the code is today

- **The list renderer** (`src/shared/ui/inputs/dynamic-lists.js` `renderDynList`, `dynApplyVisibility`) draws a list from its `DYN`
  spec (`src/us/core/inputs/dyn.js`). Field kinds: `text`, `num`, `money`, `check`, `select` (static `options`; an option is
  selected when `String(item[f.key]) === v`, `dyn-fields.js:151`), `note` (a computed line). Field options used here: `showIf(item)`,
  `int`, `blank` (an empty box deletes the key), `blankTo` (an empty box reads as a value or a function of the row),
  `onSet(item, prev)` (a select or check that rewrites other fields; true redraws the row's boxes). The row header is
  `listRowLabel(spec, item, i)` (`dyn-fields.js`): the row title, then ` · name`.
- **The editing handlers** (`src/shared/ui/inputs/dynamic-list-editing.js`): a `select` stores `el.value` (a **string**); a typed
  number is stored with no min / max clamp (`:47-50`; the normalizer clamps on the next load); a name's edit returns early
  (`:33-37`); add pushes `spec.fresh()`; remove takes an undo snapshot of the whole state (`snapshotForUndo`, a JSON copy), splices,
  redraws that list only, renders and saves. No list is ever rebuilt from a `change` event today.
- **The asset row** (PR 7, `normalizeUsOtherAssets` in `src/us/core/inputs/list-rules.js`): `name`, `type` (`property` |
  `vehicle`), `owned`, `buyAge`, `price`, `paid`, `growth`, `depreciation`, `carry`, `sell` (`'keep'` or an age), `loan` (a loan row
  index or -1, a **number**; the engine compares with `===`: `assetNamingLoan`, `spending-and-loans.js:49`), `owner` (`A` | `B` |
  `joint`), `priceBasis` (`market` | `budget`). `defaults.otherAssets = []`. `LIST_ROW_TITLES.otherAssets` is "Asset N"; `NAMED_LISTS`,
  the seed, the fingerprint (`plan-optimizer.js:82`) and `reset-plan.js` already carry the key. No `DYN.otherAssets`, no markup.
- **Loans and assets.** `loanStartYearOf(inputs, i)` gives a loan named by an asset the asset's start (0 owned, the buy year
  bought, 0 for a past buy age: `assetBuyYear`'s `max(0, …)`); a loan named by a **bought** asset borrows its principal (today's
  dollars grown with inflation to the buy year) and never reads `balance` while it borrows. But with principal or term 0 it borrows
  nothing, and a year-0 death then reads `loans[i].balance` (`spending-and-loans.js:22`). The loan fields' visibility reads
  `loanStartsLater(it) = loanStartYear(it, state.ageA) > 0` (`dyn-fields.js`), which knows nothing of assets (item (c)).
  `DYN_LOAN_START_FIELD`, `DYN_LOAN_STARTED_NOTE` and `DYN_LOAN_TYPE_FIELD` are shared objects (both planners).
- **What the engine does with an asset** (`streams-and-lumps.js:107-127`, `run-projection.js:447, 497, 1564, 3393`, `other-assets.js`),
  for the copy: the sale's part up to the basis, less what goes to a linked loan, comes back as cash; the gain is income that year
  (in `wages`), on the owner's return (`gainA` / `gainB`, so the NIIT applies), counted for the ACA and IRMAA; a linked loan's
  balance at the sale is paid from the sale's untaxed part, and any rest is a one-time expense from savings; a kept row's loan runs
  its term; in a survivor run every loan is paid off in the death year and nothing more at a later sale; at a death the dead
  partner's share of the basis resets to the value then; the carrying cost is in `extraExpense` (spending: the guardrails' need and
  the bond reserve count it), the purchase in `lumpExpense` (left out of both); a kept asset counts in the end value at its value,
  untaxed.
- **Rows** (PR 7, only in a run with assets): `otherAssets` (held values at the year's end), `assetBuy`, `assetCarry`, `assetSale`,
  `assetGain`, `loanPayoff` (only when > 0), `assetSales` (a sale year's `{ i, value, gain, paid, rest }` list).
- **Results.** The projection table is shared: header in `src/shared/partials/sankeyCard.html:30`, cells in
  `src/shared/ui/results/projection-table.js` (a fixed key list). The US CSV columns (`src/us/ui/plans/csv-columns.js`) are a
  fixed list; `test_export_report.js:82` asserts 66 columns. The US print report (`src/us/ui/plans/print-report.js`) has a key
  assumptions table (`kv`) and a fixed year-by-year table (`:142`, header `:158`). The chart subtitle is
  `src/us/ui/charts/chart-view.js:266` ("Investments + cash + home equity, ..."); "Net worth at retirement" (`retireNW`,
  `src/us/ui/results/render.js:79`, `r.total`) has the fixed caption "Includes home equity" in the shared
  `src/shared/partials/retireAssets.html:9`.
- **Sankey / cash flow.** `src/us/core/income/sankey-columns.js` (PR 7): the sale is `{ label: 'Sold', sub: <asset label> }`; the
  carrying cost and the purchase are both `listItem(...)`, so both read as the asset's name (item (d)); an underwater rest is
  `'Loan payoff'`. `listItem` sets `sub` whenever the label differs from the row title (`:14-19`). The cash-flow tooltip names the
  Other expenses band's items by `label` only (`cash-flow-chart.js:148`). `tests/unit/us/sankey-columns.test.js:282, 288, 291`
  assert the labels and the `sub` rule.
- **UI snapshots.** `tests/snapshot_ui.js:78` hashes the id of every element with `hidden` set (every wiring probe, both planners), and
  `:269` hashes `innerText` of `<main>`, which holds the sidebar.

## Decisions

1. **Where.** A group `<details class="group" id="otherAssetsGroup" data-cat="assets">` with summary title "Other assets" and
   `<span class="group-state" id="otherAssetsGroupState">`, holding `<div id="otherAssetsFields"></div>`, in `src/us/index.html`
   right after the Housing group's `</details>` (`index.html:170`, before the "Retirement income & healthcare" group). It is in the
   Assets category (the spec) though it follows Housing on the page; not open by default (a hide-when-off group, as Other loans).
2. **The spec `DYN.otherAssets`** (US `dyn.js`, after `loans`): `container: 'otherAssetsFields'`, `prefix: 'asset'`,
   `noun: 'asset'`, `rowTitle: LIST_ROW_TITLES.otherAssets`, `addLabel: '+ Add an asset'`,
   `note: 'A second home, land, a car or a boat: bought and sold on your schedule, or kept.'`, `tip` (decision 9), `clampTyped: true`
   (decision 3), `linked: ['loans']` (decision 8), `rowStatus` (decision 4),
   `fresh: () => ({ name: '', type: 'property', owned: false, buyAge: state.ageA + 1, price: 0, paid: 0, growth: 0.5,
   depreciation: 0, carry: 0, sell: 'keep', loan: -1, owner: 'joint', priceBasis: 'market' })` (the normalizer's defaults, except
   the buy age: next year, not 60). Fields, in order:
   - `name` (text, label `Asset name`, placeholder `e.g. Lake house`).
   - `type` (select `[['property', 'Property'], ['vehicle', 'Vehicle']]`, label `Type`). `onSet(it, prev)`: `growth` and
     `depreciation` each move to the new type's default only while they still hold the old type's (0.5 / 0 property, 0 / 15
     vehicle); `true` when either moved (the row redraws). `owner` is kept as it is (hidden for a vehicle; only a property's gain
     reads it).
   - `owned` (check, label `I own it now`, short `Already owned: enter its value today`). `onSet: () => true` (the price label
     changes, decision 3).
   - `buyAge` (num, `int`, label `Buy at Partner A age`, min 0, max 120, `showIf: (it) => !it.owned`,
     `blankTo: () => state.ageA + 1`).
   - `price` (money, step 1000; label and short by `owned`, decision 3: `Value today` / `Price`; `In today's dollars` /
     `In today's dollars, including buying costs`).
   - `paid` (money, label `What you paid`, short `Plus improvements: the gain's basis`, step 1000,
     `showIf: (it) => it.owned && it.type === 'property'`).
   - `priceBasis` (select `[['market', 'Follows prices'], ['budget', 'Stays in my budget']]`, label `Price when I buy`, tip: the
     spec's wording, `showIf: (it) => !it.owned && Number(it.growth) !== 0`).
   - `growth` (num, label `Growth above inflation, %/yr`, short `Its price trend beyond inflation`, min -20, max 20, step 0.1).
   - `depreciation` (num, label `Depreciation, %/yr`, short `Loss of value from wear and age`, min 0, max 50, step 0.5).
   - `carry` (money, label `Yearly carrying cost`, short `Today's dollars: taxes, insurance, upkeep`, step 100).
   - `sell` (num, `int`, label `Sell at Partner A age`, short `Blank: keep it`, placeholder `Keep`, `blankTo: 'keep'`,
     min 0, max 120, decision 4).
   - `owner` (select `[['joint', 'Joint'], ['A', 'Partner A'], ['B', 'Partner B']]`, label `Owner`,
     `showIf: (it) => !state.singlePerson && it.type === 'property'`, a short tip: whose return the gain is on, and the basis step-up
     at a death).
   - `loan` (select, `numeric: true`, label `Paid with`, options `assetLoanOptions` (decision 5)).
   - `assetNote` (note, decision 6).
3. **Renderer and editing extensions** (shared, opt-in, no change for any existing field or list):
   - `dynFieldHtml` reads `f.label` and `f.short` through `typeof x === 'function' ? x(item) : x` (at draw time: an `onSet`
     returning true redraws). Field search reads the drawn labels, so it needs nothing.
   - A `select` field's `options` may be a function `(item, i) => [[value, label], ...]`. Option values are compared as strings,
     `String(item[f.key]) === String(v)` (R1: a numeric value is never selected today), in `dynFieldHtml` and in the in-place
     rebuild below.
   - `dynApplyVisibility` also rebuilds, in place, the `<option>`s of a select whose `options` is a function (keeping the value),
     so a linked list's options follow without a redraw (R2).
   - `numeric: true` on a select: the handler stores `Number(el.value)` (a new branch before the string branch).
   - `clampTyped: true` on a spec: the handler clamps a typed `num` to the field's `min` / `max` when it stores it (R12: a typed
     growth of 30 would otherwise run, and stale the plan's fingerprint, until a reload clamps it). The box keeps what was typed;
     on its `change` the box is rewritten to the stored value.
   - `listRowLabel` appends ` · ${spec.rowStatus(item)}` when the spec has a `rowStatus` (`dynApplyVisibility` already refreshes the
     header on every edit; `list-names.test.js` and `revolving-loan.test.js` call it for loans, which have none).
   - The number box's value rule becomes `(f.blank || f.blankTo !== undefined) && typeof item[f.key] !== 'number' ? '' :
     Number(item[f.key]) || 0` (every existing `blank` / `blankTo` field holds a number or nothing, so their boxes are unchanged).
4. **Keep vs. a sale age.** An empty `sell` box stores `'keep'` through the existing `blankTo` branch (the `change` handler's "show
   the value in use" rewrite runs only for a function `blankTo`, so the box stays empty) and the box shows `'keep'` as empty
   (decision 3). `rowStatus(it)`: `Kept` when `assetSaleYear(it, state.ageA)` is `Infinity` or the sale age
   (`state.ageA + year`) is past `planLastAge(state)` (`src/shared/core/inputs/plan-last-age.js`, R9: the engine's rule, a sale past
   the plan is a keep), else `Sold at ${age}`. So the header reads `Asset 1 · Lake house · Sold at 72`. A typed sale at or before the
   buy age (today's age for an owned row) shows the engine's year (`assetSaleYear`'s `max`), so the header never disagrees with the run.
5. **The loan link.** `assetLoanOptions(item, i)` (in `dyn.js`, core: it reads `state` only inside the arrow and imports `itemLabel`):
   `[['-1', 'Cash from savings']]`, then each loan row `j` that is fixed-term (`type !== 'revolving'`) and not named by another asset,
   `[String(j), 'Loan: ' + itemLabel('loans', loan, j)]`. The current value is always listed (a loaded link shows). Stored as a
   number (`numeric: true`).
6. **Notes** (wording from the engine, R4).
   - The asset's `assetNote` (kind `note`), first that applies:
     - a sale at or before the buy age (today's age when owned): `Sold the year after it is bought (age N).` (warn);
     - a linked loan, bought: `The loan starts when it is bought (this year | at age N) and borrows its original principal
       (today's dollars, rising with inflation). What is still owed at the sale is paid from the sale.` (with `keep`: `It runs its
       term.` in place of the last sentence);
     - a linked loan, owned: `The loan's balance is paid from the sale.` (with `keep`: `The loan runs its term.`);
     - cash, no eligible loan row and a price above 0: `To borrow for it, add a fixed-term loan under Other loans first.`;
     - else empty.
   - The loan row (US `DYN.loans`) gains `assetLoanNote` (kind `note`, US only) after `DYN_LOAN_START_FIELD`: for a loan an asset
     names, `Pays for ${asset label}: it starts when the asset is bought (this year | at age N) and ends when it is sold.` (owned:
     `Tied to ${asset label}, owned now: ...`; keep: `... and runs its term.`). It warns `Enter the amount to borrow and the term: it
     starts when ${asset label} is bought.` when the naming asset is bought and the principal or term is 0.
7. **Loan fields follow the asset (items (b), (c)).** `spending-and-loans.js` exports `assetNamingLoan` (today private; no logic
   change). `loanStartsLater(it)` becomes `loanStartYearOf(state, i) > 0` with `i = state.loans.indexOf(it)` when found (else the
   old rule). With `namedByAsset(it) = assetNamingLoan(state, state.loans.indexOf(it))` (null on −1 and in Canada, whose state has
   no `otherAssets`):
   - the shared start field and started note gain `&& namedByAsset(it) === null` in their `showIf`;
   - the `balance` box (US spec) hides for a loan named by a **bought** asset only while its principal and term are both above 0
     (R5: with either at 0 the loan borrows nothing and a year-0 death reads the balance, so the box stays visible beside the
     warning). Canada's loan rows are unchanged.
8. **Keeping the link valid (item (a)).** Two list-spec hooks in the shared editing handler, both opt-in:
   - `spec.onRemove(i)`, called after the splice and before the redraw.
   - `spec.linked` (other list names): after an add or a remove, `renderDynList(other, true)`; after any other edit (typed or not,
     the name's `change` included, placed before the text branch's `return`), `dynApplyVisibility(other)` (R2: a forced redraw on a
     `change` would rebuild the other list while a click is landing in it). `dynApplyVisibility` refreshes the notes, the `showIf`
     boxes, the headers and (decision 3) the function options, which is everything a link changes.
   US `DYN.loans`: `linked: ['otherAssets']`, `onRemove: (i) => remapAssetLoans(state.otherAssets, i)`, and its type field becomes
   `{ ...DYN_LOAN_TYPE_FIELD, onSet: (it) => { if (it.type === 'revolving') unlinkAssetLoan(state.otherAssets,
   state.loans.indexOf(it)); return false; } }`. `remapAssetLoans(assets, removed)` (a link to `removed` becomes -1, a link above
   it moves down by one) and `unlinkAssetLoan(assets, j)` are pure helpers in `src/us/core/inputs/list-rules.js`, added to CLAUDE.md's
   sanctioned state writes (R10). The remove's undo snapshot is taken before the splice, so Undo restores both lists. A load or an
   MCP write still goes through the normalizer, which already drops a bad link. The `// load-time:` comment above `DYN`
   (`dyn.js:17`) is updated for the spread of `DYN_LOAN_TYPE_FIELD` and the new arrows (R10).
9. **Tip copy** (from the engine, R4; the implementer checks each claim against the code again before committing, and a mismatch
   is fixed in the copy, never in the engine):
   > Property or a vehicle you own or plan to buy, held until a sale age or kept. Its value grows with inflation plus its growth,
   > less its depreciation, and counts in net assets apart from your investments: it never pays for spending before it is sold,
   > and it is not in "investments last through" or the success rate. A kept asset counts in the end value at its value, untaxed.
   > Buying takes the price from savings that year (a one-time expense, left out of the guardrails and the bond reserve), less what
   > a linked loan borrows (its original principal, in today's dollars); the loan's payments come after. The carrying cost is
   > yearly spending from the purchase until the year before the sale, rising with inflation. At a sale, a property's gain over
   > what was paid is a long-term capital gain on the owner's return that year: it pays its own federal and state tax, the 3.8% net
   > investment income tax, and counts toward the ACA and IRMAA income. The rest of the sale (what was paid) comes back as cash,
   > after paying off a linked loan; if the loan is larger, the difference comes from savings. A vehicle's sale is not taxed. A
   > kept asset's loan runs its term. With survivor modeling, every loan is paid off in the death year, and the basis of the dead
   > partner's share steps up to its value then. Enter selling costs by lowering the growth or the price; rent from it goes in
   > Additional income. Not modeled: depreciation recapture on a rental, the home-sale exclusion (this is never your main home:
   > use Housing for it), selling early to cover a shortfall.
10. **Group summary** (`src/us/ui/inputs/render-group-summaries.js`, a hide-when-off group as Other loans): with rows,
    `✓ N asset(s) · ${compact(sum of price)} today` (`price` is today's dollars for both kinds); else `''`, false.
11. **Rendering.** US `syncControls` adds `renderDynList('otherAssets')` beside the loans render. An asset's labels and options read
    `state.ageA`, `state.singlePerson` and the loans list; `ageA` and `singlePerson` already resync the controls
    (`fields.js` `resync: true`), and decision 8's `linked` covers the loans list.
12. **Table.** The shared header gets `<th data-col="otherAssets" hidden>Other assets</th>` after "Home equity", with **no id**
    (R3: an id on a hidden element moves every wiring hash of both planners). `renderTable` sets `withAssets =
    sim.rows.some((r) => r.otherAssets !== undefined)`, sets the header's `hidden = !withAssets` on every render (R11: removing the
    last asset hides it again), and puts `otherAssets` after `homeEquity` in the key list only then. Canada never has the key.
    `table-annotations.js` reads `cells[0]` only.
13. **CSV** (US): only when `state.otherAssets.length > 0` (so the 66-column check and every existing export stay as they are), six
    columns labeled as parts of existing ones (R7: no double counting): `Other assets` after `Home equity`; `Asset purchases (in
    one-time expenses)` (`assetBuy`), `Asset carrying costs (in other recurring expenses)` (`assetCarry`), `Asset sales (cash part in
    one-time income)` (`assetSale`), `Asset sale gains (in wages)` (`assetGain`), `Loan paid off from a sale` (`loanPayoff`). All
    money, `?? 0`. The implementer matches the parenthetical names to the CSV's actual column headers.
14. **Print report** (US): with assets, the year-by-year table gains `Other assets` after `Home equity` (header and cells), and the
    key assumptions one line per row, `Other asset: ${label}` →
    `${Property | Vehicle}, ${owned ? 'owned' : 'bought at ' + buyAge} for ${money(price)} (today's dollars), ${status}${loan ? ', with ' + loan label : ''}`,
    `status` the row header's (decision 4).
15. **Net-worth wording** (R8). The chart subtitle (US `chart-view.js:266`) reads `Investments + cash + home equity + other assets,
    ...` when `state.otherAssets.length > 0`. The "Net worth at retirement" caption in `retireAssets.html:9` gets an id
    (`retireNWSub`); the US `render.js` beside `retireNW` sets it to `Includes home equity and other assets` with assets, else
    `Includes home equity`. Canada leaves the static text (the element's id changes no hidden-element hash: it is not hidden).
16. **Sankey labels (item (d)).** Each asset item names the asset and its kind, so the cash-flow tooltip (labels only) tells them
    apart: carry `${label}: carrying cost`, purchase `${label}: purchase`, an underwater rest `${label}: loan payoff` (no
    "underwater": a low basis leaves a rest too), the sale `${label}: sale` (net of the loan), with `label = itemLabel('otherAssets',
    a, i)`. Built explicitly (R6: not through `listItem`, whose `sub` rule would give an unnamed row a `sub`): `sub` is the row title
    only when the row is named. Keys, values and `list` unchanged, so the reconcile and PR 7's no-issue tests hold. The assertions at
    `sankey-columns.test.js:282, 288, 291` are updated to the new labels.
17. **Snapshots** (R3). Nothing hidden gains an id, so Canada's baselines and the wiring hashes stay. The US sidebar gains the group's
    text, which `snapshot_ui.js:269` hashes in every US render scenario: one intended `npm run snapshot:update` for
    `tests/snapshots/ui_us.json`, said in the commit. Any other baseline that moves is a bug.

## Tasks

Implementers: Sonnet for 1, 4 and 5 (mechanical), Opus for 2 and 3; every review on Opus.

1. **Renderer and editing hooks** (decision 3, decision 8's hooks), shared, no list using them yet. Checks: a build, and
   `test_dynamic_lists.js`, `test_loan_start_age.js`, `test_children.js` (the `blank` / `blankTo` fields) and `test_revolving_debt.js`
   unchanged; `npx vitest run tests/unit/shared/list-names.test.js tests/unit/shared/revolving-loan.test.js`. The new options are
   tested through the asset list in task 4.
2. **The list and the loan link** (decisions 1, 2, 4-8, 10, 11): markup, `DYN.otherAssets`, the loans spec changes, the list-rules
   helpers, the `assetNamingLoan` export, `loanStartsLater`, the summary, `syncControls`, the CLAUDE.md sanctioned-writes line, then
   `npm run analyze` (new exports: the module map is stale until it runs). Vitest `tests/unit/us/other-assets-ui.test.js` (world
   helper, CLAUDE.md's rules): `remapAssetLoans` (remove below, at and above a link; several assets), `unlinkAssetLoan`;
   `loanStartsLater` through `w.setState` for a loan named by a bought asset at a future age (true), at a past age (false), by an owned
   asset (false), unnamed (its own start age); the type `onSet` (defaults move only while untouched); `rowStatus` (keep, a sale, a sale
   at the buy age, an owned row's sale at today's age, a sale past the plan); `assetLoanOptions` (revolving and other-named rows left
   out, the current value kept, string values); the `assetNote` / `assetLoanNote` texts for each branch. Run alone and shuffled.
3. **Results** (decisions 12-16): table, CSV, report, subtitle, caption, Sankey labels and their test updates. Then the snapshot step
   (decision 17).
4. **UI script** `test_other_assets.js` (root, US; Canada only for the absent group, the hidden column and the unchanged caption):
   - add an asset through the page and fill it; the header reads `Kept`, then `Sold at N` after a sale age; clearing the box shows
     it empty and `Kept`;
   - after `__test_flushRender()`, `window.fireProjectionRows` gains `otherAssets` and the sale year's `assetSale > 0`; the table
     column shows; removing the asset hides it again;
   - a type switch moves growth / depreciation while untouched; a typed growth of 30 is stored as 20 (`__test_getState()`);
   - `I own it now` hides the buy age, shows `What you paid` (property) and changes the price label;
   - add a fixed-term loan with a principal and term and pick it in `Paid with`: the loan's start-age box and started note hide, its
     asset note shows, its balance box hides (bought); setting its principal to 0 shows the balance box and the warning; the buy
     year's `loanCash` moves;
   - rename the loan: the asset's option label follows, with the link still selected; reload the page (`__test_replaceState` of the
     saved state): the select still shows the loan (R1);
   - switch the loan to a card: the asset's link reads cash;
   - add two loans, link the second, remove the first: the link follows (state via `__test_getState()`); Undo restores both lists
     and the link;
   - the CSV gains the six columns (72) with an asset and keeps 66 without (`test_export_report.js`'s helper pattern); the print
     report's column and assumption line; the net-worth caption;
   - the Sankey of the sale year draws with no issue (the `test_sankey.js` pattern);
   - the mobile check at 390×844 with two rows open.
   Exit 1 on any failure; no fixed waits.
5. **Docs and badge.** README feature list (Other assets), `lists.md` (the UI: fields, the loan link and its hooks, the CSV and
   report columns), `inputs-and-ui.md` (the renderer's new options: function labels and options, string option match, `numeric`,
   `clampTyped`, `rowStatus`, `linked`, `onRemove`), `test-inventory.md` (the new suite and script), `npm run analyze` again if
   anything moved. Badge US V218.
6. **Checks.** `npm run test:unit`, `npm test`, `npm run build` then `node tests/ui_scripts.js test_other_assets.js
   test_dynamic_lists.js test_loan_start_age.js test_revolving_debt.js test_export_report.js test_sankey.js test_cash_flow_chart.js
   test_children.js test_mobile_category_rail.js`, then `npm run test:ui`, then a final Opus review of the branch.

## Left out

- The Canada port (a separate spec: half-taxed gains, principal residence rules).
- Selling early to cover a shortfall; rental depreciation recapture (the spec's non-goals).
- A guidance item or estimate badge for assets (nothing asks for one).
- The year-0 death reading a loan's balance when its asset's purchase borrows nothing (principal or term 0): handled in the UI
  (decision 7 keeps the box visible, with a warning), not changed in the engine.

## As built (2026-12-05)

Where the code differs from the plan above (the code wins):

- The tip says "(up to what was paid)" where the plan's copy says "(what was paid)".
- An owned row's early-sale warning reads "Sold next year (age N)." (a bought row's: "Sold the year after it is bought (age N)."), and
  `assetNote` skips the warning when the sale age is past the plan's last age (the engine treats it as a keep).
- An owned asset's loan with balance 0 warns "Enter its remaining balance: the loan runs from it." (`assetLoanNote`, not in the plan).
- The Remaining balance box of a loan named by an asset bought in a **future** year stays hidden even at principal 0 (`loanStartsLater`:
  the engine never reads it); it is shown only for a buy this year with principal or term 0 (it borrows nothing, so a year-0 death reads
  it), beside the "Enter the amount to borrow and the term" warning.
- The asset-sales CSV header is "Asset sales (gross; the untaxed part, less a loan paid off, in one-time income, the gain in wages)" (not
  "(cash part in one-time income)"); the five flow columns sit together after "One-time expenses", and "Other assets" after "Home equity".
- The print report's line for an owned row reads "owned, worth $X today" (not "owned for $X", which reads as a price paid); a bought row keeps "bought at N for $X (today's dollars)".
- The print report says "bought this year" for a buy age at or below today's age (else "bought at N").
- Helper names as exported: `dyn.js` exports `assetRowStatus`, `assetLoanOptions`, `assetNote` and `assetLoanNote` (the plan's
  `assetSaleAge` / `assetBoughtWhen` are private); `list-rules.js` exports `remapAssetLoans` and `unlinkAssetLoan`; `dyn-fields.js`
  exports `dynOptionsHtml`, `loanStartsLater` and `namedByAsset`; `spending-and-loans.js` exports `assetNamingLoan`; `sankey-columns.js`
  builds asset items with its own `assetItem`.
- `dynApplyVisibility` leaves a focused select alone when it rebuilds a function-options select.
